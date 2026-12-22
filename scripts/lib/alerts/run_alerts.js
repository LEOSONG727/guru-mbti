// ─────────────────────────────────────────────────────────────
// v9: 13F 알림 메일 발송 오케스트레이션 (의존성 주입, 테스트 가능)
//
//   1) 가장 최근 분기 공시를 낸 기관 중 아직 어떤 요약(alert_digests)에도 들어가지 않은 곳을 찾는다.
//   2) 있으면 요약 1건을 만든다 (같은 기관은 한 분기에 한 번만 메일에 실린다).
//   3) 최근 7일 안에 만든 요약을, 그 요약보다 먼저 신청한 사람에게 보낸다.
//      이미 보낸 사람은 건너뛰고, 실패는 최대 3번까지 다음 실행 때 다시 보낸다.
//   테스트: testTo 를 주면 그 주소 한 곳에만 미리보기를 보내고 DB 에는 아무것도 쓰지 않는다.
//   미리보기: preview 를 주면 메일을 만들기만 하고 보내지도, DB 에 쓰지도 않는다.
// ─────────────────────────────────────────────────────────────
import { buildDigest, buildGuruSection, buildWatchSection, renderHtml, renderText, unsubscribeUrlFor, withGuruSection, withWatchSection } from './digest.js';
import { periodToQuarter } from '../sec/filings.js';

export const ALERT_LIMITS = { resendWindowDays: 7, maxAttempts: 3 };

const DAY = 86400000;
const toTime = (v) => (v ? new Date(v).getTime() : 0);

async function loadContent(db, gurus, guruIds, period, siteUrl) {
  const set = new Set(guruIds);
  const rows = gurus.filter((g) => set.has(g.id));
  const holdings = rows.length ? await db.listAlertHoldings(rows.map((g) => g.id)) : [];
  return { digest: buildDigest({ quarter: periodToQuarter(period), gurus: rows, holdings, siteUrl }), gurus: rows, holdings };
}

async function contentFor(db, gurus, guruIds, period, siteUrl) {
  return (await loadContent(db, gurus, guruIds, period, siteUrl)).digest;
}

/**
 * 구독자가 고른 것부터 메일 맨 위에 붙인다: 구루 화면에서 신청했으면 그 구루(v21.1 guru_id), 관심 종목이 있으면 그 종목(v16 tickers).
 * 요약 본문은 최대 8곳만 싣기 때문에, 이게 없으면 신청한 구루가 메일에 빠질 수 있다.
 */
export function personalDigest(content, subscriber, siteUrl) {
  const tickers = Array.isArray(subscriber?.tickers) ? subscriber.tickers : [];
  const digest = withGuruSection(content.digest, buildGuruSection({ guruId: subscriber?.guru_id, gurus: content.gurus, holdings: content.holdings, siteUrl }));
  if (!tickers.length) return digest;
  return withWatchSection(digest, buildWatchSection({ tickers, gurus: content.gurus, holdings: content.holdings, siteUrl }));
}

function message(digest, unsubscribeUrl) {
  return {
    subject: digest.subject,
    html: renderHtml(digest, { unsubscribeUrl }),
    text: renderText(digest, { unsubscribeUrl }),
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` },
  };
}

/**
 * @param deps { db, mailer (없으면 요약만 기록하고 발송은 건너뜀), logger }
 * @param opts { siteUrl, now, dryRun, testTo, limits }
 */
export async function runAlerts({ db, mailer = null, logger = console }, { siteUrl, now = new Date(), dryRun = false, testTo = null, preview = false, limits = ALERT_LIMITS } = {}) {
  const gurus = await db.listAlertGurus();
  const period = gurus.map((g) => g.period_of_report).filter(Boolean).sort().pop();
  if (!period) {
    logger.log('[ALERT] 공시 데이터가 없어 건너뜀');
    return { status: 'no-data' };
  }
  const filed = gurus.filter((g) => g.period_of_report === period);
  const digests = await db.listDigests(period);
  const covered = new Set(digests.flatMap((d) => d.guru_ids || []));
  const fresh = filed.filter((g) => !covered.has(g.id));

  // ── 미리보기: 최신 분기 요약을 그대로 만들어 돌려준다 (발송·DB 쓰기 없음) ──
  if (preview) {
    const ids = (fresh.length ? fresh : filed).map((g) => g.id);
    const digest = await contentFor(db, gurus, ids, period, siteUrl);
    const msg = message(digest, unsubscribeUrlFor(siteUrl, 'preview'));
    logger.log(`[ALERT][PREVIEW] ${msg.subject}`);
    return { status: 'preview', digest, ...msg };
  }

  // ── 테스트 발송: 지정한 주소 1곳, DB 쓰기 없음 ──
  if (testTo) {
    if (!mailer) throw new Error('테스트 발송에는 RESEND_API_KEY 가 필요합니다.');
    const ids = (fresh.length ? fresh : filed).map((g) => g.id);
    const digest = await contentFor(db, gurus, ids, period, siteUrl);
    const msg = message(digest, unsubscribeUrlFor(siteUrl, 'test-preview'));
    const res = await mailer.send({ ...msg, to: testTo, subject: `[테스트] ${msg.subject}` });
    logger.log(`[ALERT] 테스트 메일 발송: ${testTo} (${res.id || 'id 없음'})`);
    return { status: 'test-sent', to: testTo, subject: msg.subject, providerId: res.id };
  }

  // ── 새 요약 만들기 ──
  let created = null;
  if (fresh.length) {
    const digest = await contentFor(db, gurus, fresh.map((g) => g.id), period, siteUrl);
    if (dryRun) {
      const msg = message(digest, unsubscribeUrlFor(siteUrl, 'dry-run'));
      logger.log(`[ALERT][DRY-RUN] 새 요약 (${fresh.length}곳): ${msg.subject}`);
      return { status: 'dry-run', digest, ...msg };
    }
    created = await db.insertDigest({ quarter: digest.quarter, period_of_report: period, guru_ids: fresh.map((g) => g.id), subject: digest.subject });
    logger.log(`[ALERT] 새 요약 #${created.id}: ${digest.subject}`);
  } else {
    logger.log(`[ALERT] ${period} 새로 공시한 기관 없음`);
  }
  if (dryRun) return { status: 'dry-run', digest: null };

  if (!mailer) {
    logger.warn('[ALERT] 메일 발송 설정(RESEND_API_KEY)이 없어 발송은 건너뜀 — 요약 기록만 남김');
    return { status: 'no-mailer', created };
  }

  // ── 발송 ──
  const nowT = now.getTime();
  const recent = (await db.listDigests(period)).filter((d) => nowT - toTime(d.created_at) <= limits.resendWindowDays * DAY);
  if (!recent.length) return { status: 'nothing-to-send', created, sent: 0, failed: 0 };
  const subscribers = await db.listActiveSubscribers();
  const sends = await db.listSends(recent.map((d) => d.id));
  const prevOf = new Map(sends.map((s) => [`${s.digest_id}:${s.subscriber_id}`, s]));
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const d of recent) {
    const targets = subscribers.filter((s) => toTime(s.created_at) <= toTime(d.created_at));
    const pending = targets.filter((s) => {
      const p = prevOf.get(`${d.id}:${s.id}`);
      return !p || (p.status !== 'sent' && (p.attempts || 0) < limits.maxAttempts);
    });
    skipped += targets.length - pending.length;
    if (!pending.length) continue;
    const content = await loadContent(db, gurus, d.guru_ids, period, siteUrl);
    for (const s of pending) {
      const prev = prevOf.get(`${d.id}:${s.id}`);
      const attempts = (prev?.attempts || 0) + 1;
      try {
        const digest = personalDigest(content, s, siteUrl);
        const res = await mailer.send({ ...message(digest, unsubscribeUrlFor(siteUrl, s.unsubscribe_token)), to: s.email, idempotencyKey: `13f-digest-${d.id}-${s.id}` });
        await db.recordSend({ digest_id: d.id, subscriber_id: s.id, status: 'sent', attempts, provider_id: res.id, error: null });
        sent += 1;
      } catch (err) {
        await db.recordSend({ digest_id: d.id, subscriber_id: s.id, status: 'failed', attempts, provider_id: null, error: String(err.message).slice(0, 500) });
        failed += 1;
        logger.warn(`[ALERT] 발송 실패 (요약 #${d.id}, 신청 #${s.id}, ${attempts}회째): ${err.message}`);
      }
    }
  }
  logger.log(`[ALERT] 발송 ${sent}건 · 실패 ${failed}건 · 이미 보냄/한도 ${skipped}건`);
  return { status: 'done', created, sent, failed, skipped };
}

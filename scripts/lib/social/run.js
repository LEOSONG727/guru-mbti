// ─────────────────────────────────────────────────────────────
// v24 자동 게시 실행 (의존성 주입). 창구마다 따로 계획한다 — 나중에 켠 창구에도 지난 글이 쏟아지지 않는다.
//   실패한 글은 다음 실행 때 다시 시도한다 (최대 3번). '올리는 중'에 끊긴 글은 이미 올라갔을 수 있어 다시 올리지 않는다.
// ─────────────────────────────────────────────────────────────
import { composeWeekly, planFilings, TOPIC, weeklyKey } from './compose.js';
import { todayKst } from '../../../src/lib/season.js';

export const REFRESH_DAYS = 7;
export const QUIET_HOURS = 48; // 공시 글을 올린 지 이틀이 안 됐으면 주간 글은 쉰다
const DAY = 86400000;

/** 저장해 둔 토큰이 있으면 그것을, 없으면 비밀값을 쓴다. 7일마다 새로 받아 저장한다 */
export async function readyThreadsToken({ envToken, store, createClient, now = new Date(), logger = console }) {
  const saved = await store.getToken('threads');
  const token = saved?.token || envToken;
  if (!token) return null;
  const client = createClient(token);
  if (!saved || now.getTime() - new Date(saved.refreshedAt).getTime() > REFRESH_DAYS * DAY) {
    try {
      await store.saveToken('threads', await client.refresh(now.getTime()), now);
      logger.log('[social] 스레드 토큰을 새로 받았습니다 (60일)');
    } catch (err) {
      // 만든 지 24시간이 안 된 토큰은 갱신되지 않는다. 쓰던 토큰으로 계속한다
      logger.warn(`[social] 스레드 토큰 갱신 건너뜀: ${err.message}`);
      if (saved && envToken && envToken !== saved.token && new Date(saved.expiresAt || 0) < now) return createClient(envToken);
    }
  }
  return client;
}

export function planPosts({ mode, posted, gurus, holdings, data, tm, season, now, rand }) {
  const today = todayKst(now);
  const live = posted.filter((p) => p.status !== 'failed');
  if (mode === 'filings') return planFilings({ gurus, holdings, posted: live, today });
  if (live.some((p) => p.post_key === weeklyKey(today))) return [];
  if (live.some((p) => p.kind !== 'weekly' && now.getTime() - new Date(p.created_at).getTime() < QUIET_HOURS * 3600000)) return [];
  const weekly = composeWeekly({ data, tm, season, now, rand, history: live.filter((p) => p.kind === 'weekly') });
  return weekly ? [weekly] : [];
}

/**
 * @param channels 켜진 창구들. 비어 있으면 미리보기만 만든다
 * @param preview  (post, png) => void 미리보기 저장
 */
export async function runSocial({ mode, channels = [], store = null, render, source, preview = null, dryRun = false, now = new Date(), rand = Math.random, logger = console }) {
  const input = { mode, ...source, now, rand };
  if (dryRun || !channels.length) {
    const posts = planPosts({ ...input, posted: [] });
    for (const post of posts) await preview?.(post, await render(post.card));
    logger.log(`[social] 미리보기 ${posts.length}편 (게시하지 않음${channels.length ? '' : ' — 연결된 계정 없음'})`);
    return { posted: 0, failed: 0, previewed: posts.length };
  }
  let posted = 0;
  let failed = 0;
  const images = new Map(); // 창구가 여럿이어도 이미지는 한 번만 그린다
  for (const ch of channels) {
    const posts = planPosts({ ...input, posted: await store.listPosts(ch.name) });
    if (!posts.length) logger.log(`[social] ${ch.name}: 올릴 글이 없습니다`);
    for (const post of posts) {
      const slot = await store.claim(ch.name, post);
      if (!slot) continue;
      try {
        if (!images.has(post.key)) images.set(post.key, { png: await render(post.card), url: null });
        const img = images.get(post.key);
        if (ch.needsImageUrl) img.url ||= await store.uploadImage(post.key, img.png);
        const { id } = await ch.post({ text: ch.name === 'x' ? post.xText : post.text, imageUrl: img.url, png: img.png, alt: post.alt, topic: TOPIC });
        posted += 1;
        logger.log(`[social] ${ch.name} 게시: ${post.key}`);
        await store.finish(slot.id, { status: 'posted', external_id: String(id), posted_at: now.toISOString(), error: null });
      } catch (err) {
        failed += 1;
        logger.error(`[social] ${ch.name} 실패: ${post.key} (${slot.attempts}회째): ${err.message}`);
        await store.finish(slot.id, { status: 'failed', error: String(err.message).slice(0, 400) });
      }
    }
  }
  return { posted, failed, previewed: 0 };
}

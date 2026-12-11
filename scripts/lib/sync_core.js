// ─────────────────────────────────────────────────────────────
// Dataroma → Supabase 동기화 오케스트레이션 (의존성 주입으로 테스트 가능)
//
// 안전 원칙
//   1) 수집(네트워크) → 2) 전체 검증 → 3) 쓰기   — 3단계가 엄격히 분리된다.
//      1~2단계에서 하나라도 실패하면 DB 쓰기 함수는 단 한 번도 호출되지 않는다.
//   2) 쓰기는 "새 스냅샷 insert → 이전 스냅샷 delete" 순서.
//      insert 가 실패하면 기존 데이터가 그대로 남는다.
// ─────────────────────────────────────────────────────────────
import {
  parseManagersHtml,
  validateManagers,
  parseHoldingsHtml,
  validateHoldings,
  parseActivityExitsHtml,
  SyncGuardError,
  DEFAULT_LIMITS,
} from './dataroma_parser.js';

export const DATAROMA_BASE = 'https://www.dataroma.com/m';
export const urls = {
  home: () => `${DATAROMA_BASE}/home.php`,
  holdings: (code) => `${DATAROMA_BASE}/holdings.php?m=${encodeURIComponent(code)}`,
  activity: (code) => `${DATAROMA_BASE}/m_activity.php?m=${encodeURIComponent(code)}&typ=a`,
};

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {object} deps
 * @param {(url:string)=>Promise<string>} deps.fetchHtml  재시도 포함 HTML fetcher
 * @param {object|null} deps.db   DB 어댑터 (dryRun 이면 읽기만, null 이면 DB 비교 생략)
 * @param {object} [opts]
 */
export async function runSync(deps, opts = {}) {
  const { fetchHtml, db, logger = console, sleep = defaultSleep } = deps;
  const {
    limits = DEFAULT_LIMITS,
    delayMs = 3000,
    onlyGuru = null,
    dryRun = false,
    withExits = true,
    allowShrink = false,
    shrinkRatio = 0.7,
    runId = cryptoRandomId(),
    now = new Date(),
  } = opts;

  // ── 0. 스키마 사전 점검 (쓰기 전, 마이그레이션 적용 여부) ──
  if (!dryRun && db) await db.assertSchemaReady();

  // ── 1. 수집 + 즉시 검증 ─────────────────────────────────
  logger.log(`[SCRAPE] 매니저 목록 수집: ${urls.home()}`);
  const managers = validateManagers(parseManagersHtml(await fetchHtml(urls.home())), limits);
  logger.log(`[SCRAPE] 매니저 ${managers.length}명 확인`);

  const targets = onlyGuru ? managers.filter((m) => m.id === onlyGuru) : managers;
  if (onlyGuru && targets.length === 0) {
    throw new SyncGuardError(`"${onlyGuru}" 는 Dataroma 매니저 목록에 없습니다.`);
  }

  const snapshots = [];
  let i = 0;
  for (const mgr of targets) {
    i += 1;
    logger.log(`[SCRAPE ${i}/${targets.length}] ${mgr.id} (${mgr.code})`);
    const parsed = parseHoldingsHtml(await fetchHtml(urls.holdings(mgr.code)), { guruId: mgr.id });
    validateHoldings(mgr.id, parsed, limits); // 실패 시 throw → 쓰기 미진입

    let exits = [];
    if (withExits) {
      try {
        if (delayMs) await sleep(delayMs);
        const act = parseActivityExitsHtml(await fetchHtml(urls.activity(mgr.code)));
        const held = new Set(parsed.holdings.map((h) => h.ticker));
        // 최근 분기가 보유 페이지의 분기와 같을 때만 사용
        if (!parsed.meta.quarter || !act.quarter || act.quarter === parsed.meta.quarter) {
          exits = act.exits.filter((e) => !held.has(e.ticker));
        }
      } catch (err) {
        logger.warn(`[WARN] ${mgr.id} 전량매도 내역 수집 실패(보조 데이터, 계속 진행): ${err.message}`);
      }
    }
    snapshots.push({ manager: mgr, meta: parsed.meta, holdings: parsed.holdings, exits });
    if (delayMs && i < targets.length) await sleep(delayMs);
  }

  // ── 2. 전체 단위 검증 (기존 DB 대비 급감 방지) ────────────
  let existing = { guruIds: [], gurusWithHoldings: 0 };
  if (db) existing = await db.getExistingState();
  if (!onlyGuru && !allowShrink && existing.gurusWithHoldings > 0) {
    const min = Math.floor(existing.gurusWithHoldings * shrinkRatio);
    if (snapshots.length < min) {
      throw new SyncGuardError(
        `수집된 구루 수(${snapshots.length})가 기존 DB(${existing.gurusWithHoldings}명)의 ${Math.round(shrinkRatio * 100)}% 미만입니다. 중단합니다 (--allow-shrink 로 강제 가능).`,
      );
    }
  }

  const summary = {
    runId,
    managers: managers.length,
    gurus: snapshots.length,
    holdings: snapshots.reduce((s, x) => s + x.holdings.length, 0),
    exits: snapshots.reduce((s, x) => s + x.exits.length, 0),
    quarter: mostCommon(snapshots.map((s) => s.meta.quarter).filter(Boolean)),
    dryRun,
  };

  if (dryRun || !db) {
    logger.log(`[DRY-RUN] 검증 통과. DB 쓰기를 생략합니다. ${JSON.stringify(summary)}`);
    return { summary, snapshots };
  }

  // ── 3. 쓰기 (여기부터만 DB 변경) ─────────────────────────
  const syncedAt = now.toISOString();
  try {
    const existingIds = new Set(existing.guruIds);
    const newGurus = snapshots
      .filter((s) => !existingIds.has(s.manager.id))
      .map(({ manager: m }) => ({
        id: m.id,
        name_en: m.nameEn,
        name_kr: m.nameEn, // 한글명은 수동 큐레이션 전까지 영문명
        firm_name: m.firmName,
        cik: `DR_${m.code.toUpperCase()}`,
        mbti_type: 'FCVS', // classify_gurus.js 에서 재분류
        description: `Dataroma에 등록된 해외 투자 거장 ${m.nameEn} (${m.firmName})의 13F 공시 포트폴리오를 추적합니다.`,
      }));
    if (newGurus.length) {
      logger.log(`[DB] 신규 구루 ${newGurus.length}명 등록`);
      await db.insertGurus(newGurus);
    }

    for (const snap of snapshots) {
      const { manager: m, meta } = snap;
      const rows = toPortfolioRows(snap, { runId, syncedAt });
      await db.insertHoldings(rows); // 실패 시 기존 데이터 유지
      await db.deleteHoldingsExceptRun(m.id, runId);
      await db.updateGuru(m.id, {
        dataroma_code: m.code,
        quarter: meta.quarter,
        portfolio_date: toIsoDate(meta.portfolioDate),
        holdings_count: snap.holdings.length,
        portfolio_value_usd: meta.portfolioValue,
        last_synced_at: syncedAt,
      });
      logger.log(`[DB] ${m.id}: ${snap.holdings.length}종목 + 청산 ${snap.exits.length}건 반영`);
    }
    await db.logRun({ id: runId, status: 'success', ...pickRunStats(summary), finished_at: new Date().toISOString() });
  } catch (err) {
    try {
      await db.logRun({ id: runId, status: 'failed', error: String(err.message).slice(0, 500), ...pickRunStats(summary), finished_at: new Date().toISOString() });
    } catch {
      /* 로그 실패는 무시 */
    }
    throw err;
  }
  return { summary, snapshots };
}

export function toPortfolioRows(snap, { runId, syncedAt }) {
  const guruId = snap.manager.id;
  const quarter = snap.meta.quarter || null;
  const held = snap.holdings.map((h, idx) => ({
    ...h,
    guru_id: guruId,
    is_teaser: idx === 0,
    quarter,
    sync_run_id: runId,
    synced_at: syncedAt,
  }));
  const exits = snap.exits.map((e) => ({
    guru_id: guruId,
    ticker: e.ticker,
    company_name: e.company_name,
    weight: 0,
    shares_held: 0,
    value_usd: 0,
    change_type: '청산',
    change_percent: 100,
    reported_price: null,
    is_teaser: false,
    quarter,
    sync_run_id: runId,
    synced_at: syncedAt,
  }));
  return [...held, ...exits];
}

const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
export function toIsoDate(s) {
  const m = String(s || '').match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/);
  if (!m || !MONTHS[m[2].toLowerCase()]) return null;
  return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`;
}

function mostCommon(arr) {
  const c = {};
  let best = null;
  for (const x of arr) {
    c[x] = (c[x] || 0) + 1;
    if (!best || c[x] > c[best]) best = x;
  }
  return best;
}

function pickRunStats(s) {
  return { gurus_count: s.gurus, holdings_count: s.holdings, exits_count: s.exits, quarter: s.quarter };
}

function cryptoRandomId() {
  return globalThis.crypto?.randomUUID?.() ?? `run-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

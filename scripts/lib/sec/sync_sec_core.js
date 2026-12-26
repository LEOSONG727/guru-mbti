// ─────────────────────────────────────────────────────────────
// SEC EDGAR 13F → Supabase 동기화 오케스트레이션 (의존성 주입, 테스트 가능)
//
//   1) 수집: submissions → 최근 2개 분기 13F-HR(/A) → primary_doc + 정보표 XML
//   2) 검증: 기관명 대조, 표지 합계 대조, CUSIP 매핑률, 기존 DB 대비 급감
//   3) 쓰기: (검증 전부 통과 시에만) insert(new run) → delete(old run)
// ─────────────────────────────────────────────────────────────
import { SyncGuardError } from '../dataroma_parser.js';
import { detectThousandsScale, parseInfoTableXml, aggregatePositions, parsePrimaryDoc, validateAgainstSummary } from './infotable.js';
import {
  groupFilersByPeriod,
  planPeriodFilings,
  pickInfoTableFile,
  filingIndexUrl,
  filingFileUrl,
  filingDirJsonUrl,
  periodToQuarter,
  quartersBetween,
} from './filings.js';
import { diffQuarters, top5Weight, CHANGE_KR } from './diff.js';
import { createCusipResolver } from './openfigi.js';
import { computePositionHistory } from './history.js';
import { findCusipRenames, applyCusipRenames, securityLabel, shareRenames, tickerForCusip } from './cusipRename.js';
import { applyFilingFix, findPriceOutliers } from './filingFixes.js';
import { applySplits, buildSplitTable, fetchSplits, findSuspects, priceSteps, splitCandidates } from './splits.js';
import { verifySecName } from '../../sec_gurus_cik.js';

export const submissionsUrl = (cik) => `https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`;

export const SEC_LIMITS = {
  maxUnresolvedValueRatio: 0.25, // 현물 보유액 중 티커 미확인 비율 상한
  staleQuarters: 2, // 최신 분기보다 2분기 이상 오래되면 stale (컨센서스 제외)
  shrinkRatio: 0.7,
};

/** 신고 주체 한 곳의 한 분기 정보표들을 받아 합친 뒤 검증 */
async function loadFilerPeriod(sec, guru, group, logger) {
  const { cik } = group;
  const label = `${guru.id} ${group.period}`;
  // 정정 유형을 알기 위해 이 분기의 모든 공시 표지를 읽는다 (보통 1건)
  for (const f of group.filings) {
    try {
      const primary = await sec.getText(filingFileUrl(cik, f.accessionNumber, 'primary_doc.xml'));
      Object.assign(f, parsePrimaryDoc(primary));
    } catch (err) {
      if (err.status !== 404) throw err;
      logger.warn(`[SEC] ${label} ${f.accessionNumber} primary_doc.xml 없음 — 표지 검증 생략`);
    }
  }
  const plan = planPeriodFilings(group.filings);
  if (!plan) throw new SyncGuardError(`[${label}] 적용 가능한 13F-HR(원본/RESTATEMENT)이 없습니다.`);

  const applied = [plan.base, ...plan.additions];
  const allRows = [];
  const filingRecords = [];
  for (const f of applied) {
    const dir = await sec.getJson(filingDirJsonUrl(cik, f.accessionNumber));
    const file = pickInfoTableFile(dir);
    if (!file) throw new SyncGuardError(`[${label}] ${f.accessionNumber} 공시에 정보표 XML 이 없습니다.`);
    const url = filingFileUrl(cik, f.accessionNumber, file);
    const parsed = parseInfoTableXml(await sec.getText(url), { filingDate: f.filingDate, label: `${label} ${f.accessionNumber}` });
    validateAgainstSummary(`${label} ${f.accessionNumber}`, aggregatePositions(parsed), f, f.filingDate); // 표지 합계와는 원래 단위로 대조
    // 2023년 이후에도 천 달러 단위로 낸 공시 보정 (주당 환산가 중앙값 < $1)
    const scale = f.filingDate >= '2023-01-03' ? detectThousandsScale(parsed) : 1;
    if (scale !== 1) logger.warn(`[SCALE] ${label} ${f.accessionNumber}: value 가 천 달러 단위로 보여 ×${scale} 보정`);
    const scaled = scale === 1 ? parsed : parsed.map((r) => ({ ...r, value: r.value * scale }));
    const rows = scaled.map((r) => {
      const fixed = applyFilingFix(f.accessionNumber, r); // v31: 신고한 쪽이 잘못 적은 줄 (확인한 것만)
      if (fixed !== r) logger.log(`[FIX] ${label} ${f.accessionNumber} ${r.nameOfIssuer} ${r.cusip}: ${r.shares}주 ${r.value}달러 → ${fixed.shares}주 ${fixed.value}달러`);
      return fixed;
    });
    allRows.push(...rows);
    filingRecords.push({
      cik,
      accession_number: f.accessionNumber,
      form_type: f.form,
      amendment_type: f.amendmentType || null,
      period_of_report: group.period,
      filing_date: f.filingDate,
      filing_url: filingIndexUrl(cik, f.accessionNumber),
      info_table_url: url,
      entry_count: rows.length,
      total_value_usd: Math.round(rows.reduce((s, r) => s + r.value, 0)),
    });
  }
  return {
    filingDate: plan.effective.filingDate,
    filingUrl: filingIndexUrl(cik, plan.effective.accessionNumber),
    rows: allRows,
    totalValue: allRows.reduce((s, r) => s + r.value, 0),
    filingRecords,
  };
}

/**
 * 한 분기의 모든 신고 주체(보통 1곳, extraFilers 가 있으면 여러 곳)를 합친 스냅샷.
 * 화면에 거는 공시 링크는 그 분기에 보유액을 가장 많이 신고한 쪽을 쓴다.
 */
async function loadPeriod(sec, guru, group, logger) {
  const parts = [];
  for (const g of group.filers) parts.push(await loadFilerPeriod(sec, guru, g, logger));
  const main = parts.reduce((best, p) => (p.totalValue > best.totalValue ? p : best));
  if (parts.length > 1) logger.log(`[MERGE] ${guru.id} ${group.period}: 신고 주체 ${parts.length}곳 합산 (CIK ${group.filers.map((g) => g.cik).join(', ')})`);
  const agg = aggregatePositions(parts.flatMap((p) => p.rows));
  return {
    period: group.period,
    filingDate: main.filingDate,
    filingUrl: main.filingUrl,
    positions: agg.positions,
    prnCount: agg.prnCount,
    totalValue: agg.totalValue,
    filingRecords: parts.flatMap((p) => p.filingRecords),
  };
}

/**
 * @param deps { sec, figiFetch, splitFetch (없으면 분할 기록 조회를 건너뛰고 KNOWN_SPLITS 만 씀), db, logger, sleep }
 * @param opts { gurus, dryRun, onlyGuru, noFigi, openFigiKey, allowShrink, runId, now, limits }
 */
export async function runSecSync(deps, opts) {
  const { sec, figiFetch = globalThis.fetch, splitFetch = null, db = null, logger = console, sleep } = deps;
  const {
    gurus,
    dryRun = false,
    onlyGuru = null,
    noFigi = false,
    openFigiKey = null,
    allowShrink = false,
    historyQuarters = 6, // v4: 최근 4~6개 분기 (현재+직전은 필수, 그 이전은 최선 노력)
    runId = globalThis.crypto.randomUUID(),
    now = new Date(),
    limits = SEC_LIMITS,
  } = opts;

  if (!dryRun && db) await db.assertSecSchemaReady();

  const targets = onlyGuru ? gurus.filter((g) => g.id === onlyGuru) : gurus;
  if (!targets.length) throw new SyncGuardError(`대상 구루가 없습니다 (${onlyGuru || '목록 비어 있음'}).`);

  // ── 1. 수집 ───────────────────────────────────────────
  const snapshots = [];
  const nameChecks = [];
  let i = 0;
  for (const guru of targets) {
    i += 1;
    logger.log(`[SEC ${i}/${targets.length}] ${guru.id} (CIK ${guru.cik})`);
    const filers = [{ cik: guru.cik, secNameIncludes: guru.secNameIncludes }, ...(guru.extraFilers || [])];
    const fetched = [];
    for (const filer of filers) {
      const subs = await sec.getJson(submissionsUrl(filer.cik));
      const check = { id: guru.id, cik: filer.cik, ...verifySecName(subs?.name, filer.secNameIncludes) };
      nameChecks.push(check);
      if (!check.ok) logger.warn(`[NAME ✗] ${guru.id}: SEC="${check.actual}" 기대 키워드 누락=${check.missing.join(', ')}`);
      fetched.push({ filer, subs, ok: check.ok });
    }
    if (fetched.some((f) => !f.ok)) continue; // 다른 구루도 모두 점검한 뒤 한꺼번에 보고
    const { subs } = fetched[0];
    const groups = groupFilersByPeriod(
      fetched.map((f) => ({ cik: f.filer.cik, submissions: f.subs })),
      Math.max(2, historyQuarters),
    );
    if (!groups.length) throw new SyncGuardError(`[${guru.id}] 13F-HR 공시가 없습니다.`);
    const loaded = [];
    for (let k = 0; k < groups.length; k += 1) {
      try {
        loaded.push(await loadPeriod(sec, guru, groups[k], logger));
      } catch (err) {
        if (k < 2) throw err; // 현재·직전 분기는 엄격
        logger.warn(`[HISTORY] ${guru.id} ${groups[k].period} 이전 히스토리 생략: ${err.message}`);
        break; // 오래된 분기 문제는 히스토리만 잘라낸다
      }
    }
    const [curr, prev = null] = loaded;
    const history = computePositionHistory(loaded.map((l) => ({ period: l.period, positions: l.positions })));
    const snap = {
      guru,
      secName: subs.name,
      curr,
      prev,
      loaded,
      history,
      rows: diffQuarters(curr.positions, prev?.positions || null),
      top5: top5Weight(curr.positions),
      prevTop5: prev ? top5Weight(prev.positions) : null,
      fullHoldingsCount: curr.positions.filter((p) => p.positionType === 'STOCK' && p.value > 0).length,
    };
    snapshots.push(guru.holdingsCap ? capSnapshot(snap, guru.holdingsCap) : snap);
    if (guru.holdingsCap) logger.log(`[CAP] ${guru.id}: 보유 ${snap.fullHoldingsCount}종목 중 상위 ${guru.holdingsCap}개 + 그 범위의 전량 매도만 저장`);
  }

  // ── 2. 검증 ───────────────────────────────────────────
  const badNames = nameChecks.filter((c) => !c.ok);
  if (badNames.length) {
    throw new SyncGuardError(
      `SEC 기관명 불일치 ${badNames.length}건 — CIK 매핑을 확인하세요:\n` +
        badNames.map((c) => `  - ${c.id} (CIK ${c.cik}): SEC name="${c.actual}", 누락 키워드=[${c.missing.join(', ')}]`).join('\n'),
      { badNames },
    );
  }

  const maxPeriod = snapshots.map((s) => s.curr.period).sort().pop();
  for (const s of snapshots) {
    s.isStale = (quartersBetween(s.curr.period, maxPeriod) ?? 0) >= limits.staleQuarters;
  }

  // CUSIP → 티커
  let figi = { map: new Map(), newRows: [], requested: 0, cacheHits: 0 };
  if (!noFigi) {
    const resolver = createCusipResolver({ fetchImpl: figiFetch, apiKey: openFigiKey, cache: db, sleep, logger, now: () => now.getTime() });
    figi = await resolver(snapshots.flatMap((s) => s.history.quarterRows.map((r) => r.cusip)));
    if (figi.newRows.length) {
      const sample = figi.newRows.slice(0, 40).map((r) => `${r.cusip}→${r.ticker || '미확인'}(${r.exch_code || '-'})`);
      logger.log(`[OpenFIGI] 새로 매핑 ${figi.newRows.length}건 (확인 ${figi.newRows.filter((r) => r.ticker).length}건): ${sample.join(', ')}`);
    }
    const stockRows = snapshots.flatMap((s) => s.rows.filter((r) => r.positionType === 'STOCK' && r.value > 0));
    const total = stockRows.reduce((a, r) => a + r.value, 0) || 1;
    const unresolved = stockRows.filter((r) => !figi.map.get(r.cusip)?.ticker).reduce((a, r) => a + r.value, 0);
    if (unresolved / total > limits.maxUnresolvedValueRatio) {
      throw new SyncGuardError(`티커 미확인 비율이 ${((unresolved / total) * 100).toFixed(1)}% 입니다 (상한 ${limits.maxUnresolvedValueRatio * 100}%). OpenFIGI 장애 의심.`);
    }
  }

  // CUSIP 만 바뀐 종목(같은 티커 예: 엑슨모빌 재편, 같은 발행사·같은 주식 종류 예: 테바 ADR→보통주)은
  // 한 포지션으로 묶어 '전량 매도 + 신규 매수' 로 두 번 잡히지 않게 한다. 보통주↔우선주는 별개 증권이라 묶지 않는다.
  const tickerOf = (c) => tickerForCusip(c, figi.map.get(c)?.ticker || null);
  // v31: 바뀌기 전에 이미 판 거장에게도 같은 변경을 적용한다 (같은 종목이 기관마다 다른 티커·단위로 남지 않게)
  const shared = shareRenames(snapshots.map((s) => ({ loaded: s.loaded, renames: findCusipRenames(s.loaded, tickerOf) })));
  for (let k = 0; k < snapshots.length; k += 1) {
    const s = snapshots[k];
    const renames = shared[k];
    if (!renames.size) continue;
    snapshots[k] = rebuildSnapshot(s, applyCusipRenames(s.loaded, renames));
    const cusipOf = (key) => key.split('|')[0];
    const pairs = [...new Set([...renames].map(([from, to]) => `${cusipOf(from)}→${cusipOf(to)}(${tickerOf(cusipOf(to)) || '티커 미확인'})`))];
    logger.log(`[CUSIP] ${s.guru.id}: CUSIP 변경 ${pairs.length}건을 같은 종목으로 묶음 ${pairs.join(', ')}`);
  }

  // 분기 사이의 주식 분할·병합: 예전 주식 수를 새 단위로 환산한다 (4:1 분할이 '+300% 추가 매수'로 보이지 않게)
  const steps = priceSteps(snapshots);
  let yahoo = new Map();
  if (splitFetch) {
    const candidates = splitCandidates(steps, tickerOf);
    const got = await fetchSplits(candidates, { fetchImpl: splitFetch, sleep });
    yahoo = got.splits;
    logger.log(`[SPLIT] 분할 기록 조회 ${candidates.length}종목 (실패 ${got.failed.length}${got.failed.length ? `: ${got.failed.slice(0, 30).join(', ')}` : ''})`);
    if (got.failed.length > candidates.length * 0.2) logger.warn('::warning::[SPLIT] 분할 기록을 많이 읽지 못했습니다. 최근 분할 종목의 증감률이 틀릴 수 있습니다.');
  }
  const { table, rejected } = buildSplitTable(steps, { tickerOf, yahoo });
  const nameOf = (c) => `${tickerOf(c) || '티커 미확인'} ${c}`;
  for (const [cusip, list] of table) {
    const who = steps.filter((st) => st.cusip === cusip && list.some((sp) => st.from < sp.date && sp.date <= st.to));
    logger.log(`[SPLIT] ${nameOf(cusip)}: ${list.map((sp) => `${sp.date} ${sp.ratio.join(':')}`).join(', ')} · 단가 ×${who[0]?.priceRatio.toFixed(3)} · ${who.map((st) => `${st.guruId} ${((st.shareRatio / list.filter((sp) => st.from < sp.date && sp.date <= st.to).reduce((f, sp) => f * sp.factor, 1) - 1) * 100).toFixed(1)}%`).join(', ')}`);
  }
  for (const r of rejected) logger.warn(`[SPLIT ✗] ${nameOf(r.cusip)}: ${r.date} ${r.ratio.join(':')} 은 실제 단가와 맞지 않아 적용하지 않음 (×${r.fit.toFixed(2)})`);
  if (table.size) {
    for (let k = 0; k < snapshots.length; k += 1) {
      const s = snapshots[k];
      if (s.loaded.some((l) => l.positions.some((p) => table.has(p.cusip)))) snapshots[k] = rebuildSnapshot(s, applySplits(s.loaded, table));
    }
  }
  // 보정 뒤에도 분할처럼 보이는 것: 고치지 않고 알리기만 한다. 확인되면 splits.js 의 KNOWN_SPLITS 에 적는다
  for (const x of findSuspects(priceSteps(snapshots).filter((st) => !table.has(st.cusip)))) {
    logger.warn(`::warning::[SPLIT?] ${nameOf(x.cusip)} ${x.period}: 분할·병합으로 보이지만 기록이 없음 (보유 ${x.holders}곳, 주식 수 ×${x.shareRatio.toFixed(3)}, 단가 ×${x.priceRatio.toFixed(3)})`);
  }

  // v31: 다른 기관의 단가와 크게 다른 줄 (신고 실수 의심). 고치지 않고 알리기만 한다. 확인되면 filingFixes.js 에 적는다
  for (const x of findPriceOutliers(snapshots.flatMap((s) => s.loaded.map((l) => ({ guruId: s.guru.id, period: l.period, positions: l.positions }))))) {
    logger.warn(`::warning::[PRICE?] ${x.guruId} ${x.period} ${x.name} ${x.cusip}: 주당 ${x.price.toFixed(4)}달러, 다른 기관은 ${x.median.toFixed(2)}달러${x.swapped ? ' (주식 수와 금액이 뒤바뀐 것으로 보임)' : ''}`);
  }

  let existing = { guruIds: [], cikToId: {}, secGurusWithHoldings: 0 };
  if (db) existing = await db.getExistingSecState();
  for (const s of snapshots) {
    const owner = existing.cikToId[s.guru.cik];
    if (owner && owner !== s.guru.id) {
      throw new SyncGuardError(`CIK ${s.guru.cik} 가 DB 에서 이미 다른 구루(${owner})에 연결돼 있습니다 (현재 매핑: ${s.guru.id}).`);
    }
  }
  if (!onlyGuru && !allowShrink && existing.secGurusWithHoldings > 0 && snapshots.length < Math.floor(existing.secGurusWithHoldings * limits.shrinkRatio)) {
    throw new SyncGuardError(`수집 구루 수(${snapshots.length})가 기존 SEC 구루(${existing.secGurusWithHoldings})의 ${limits.shrinkRatio * 100}% 미만입니다.`);
  }

  const syncedAt = now.toISOString();
  const portfolioRows = new Map(snapshots.map((s) => [s.guru.id, toPortfolioRows(s, figi.map, { runId, syncedAt })]));
  const quarterlyRows = new Map(snapshots.map((s) => [s.guru.id, toQuarterlyRows(s, figi.map, { runId, syncedAt })]));
  const summary = {
    runId,
    dryRun,
    gurus: snapshots.length,
    stale: snapshots.filter((s) => s.isStale).map((s) => `${s.guru.id}(${s.curr.period})`),
    latestPeriod: maxPeriod,
    quarter: periodToQuarter(maxPeriod),
    holdings: [...portfolioRows.values()].reduce((a, rows) => a + rows.filter((r) => r.weight > 0 && r.position_type === 'STOCK').length, 0),
    options: [...portfolioRows.values()].reduce((a, rows) => a + rows.filter((r) => r.position_type !== 'STOCK' && r.weight > 0).length, 0),
    soldOut: [...portfolioRows.values()].reduce((a, rows) => a + rows.filter((r) => r.change_code === 'SOLD').length, 0),
    cusips: { cacheHits: figi.cacheHits, requested: figi.requested, unresolved: figi.newRows.filter((r) => !r.resolved).length },
    history: {
      quarterlyRows: [...quarterlyRows.values()].reduce((a, r) => a + r.length, 0),
      quartersPerGuru: Object.fromEntries(snapshots.map((s) => [s.guru.id, s.loaded.length])),
    },
    nameChecks: nameChecks.map((c) => `${c.id}: ${c.actual}`),
  };

  if (dryRun || !db) {
    logger.log(`[DRY-RUN] 검증 통과 — DB 쓰기 생략.\n${JSON.stringify(summary, null, 2)}`);
    return { summary, snapshots, portfolioRows, quarterlyRows };
  }

  // ── 3. 쓰기 ───────────────────────────────────────────
  try {
    if (figi.newRows.length) await db.upsertCusipMap(figi.newRows);
    const existingIds = new Set(existing.guruIds);
    const newGurus = snapshots
      .filter((s) => !existingIds.has(s.guru.id))
      .map(({ guru: g }) => ({ id: g.id, name_en: g.nameEn, name_kr: g.nameKr, firm_name: g.firm, cik: g.cik, mbti_type: 'FCVS', description: g.description }));
    if (newGurus.length) await db.insertGurus(newGurus);

    for (const s of snapshots) {
      const rows = portfolioRows.get(s.guru.id);
      await db.insertHoldings(rows);
      await db.deleteHoldingsExceptRun(s.guru.id, runId);
      await db.insertQuarterlyHoldings(quarterlyRows.get(s.guru.id));
      await db.deleteQuarterlyExceptRun(s.guru.id, runId);
      await db.upsertSecFilings(
        [...s.curr.filingRecords, ...(s.prev?.filingRecords || [])].map((f) => ({ ...f, guru_id: s.guru.id, sync_run_id: runId })),
      );
      await db.updateGuru(s.guru.id, {
        cik: s.guru.cik,
        sec_name: s.secName,
        category: s.guru.category,
        quarter: periodToQuarter(s.curr.period),
        portfolio_date: s.curr.period,
        period_of_report: s.curr.period,
        filing_date: s.curr.filingDate,
        filing_url: s.curr.filingUrl,
        holdings_count: s.fullHoldingsCount ?? rows.filter((r) => r.position_type === 'STOCK' && r.weight > 0).length,
        portfolio_value_usd: Math.round(s.curr.positions.filter((p) => p.positionType === 'STOCK').reduce((a, p) => a + p.value, 0)),
        top5_weight: s.top5,
        prev_top5_weight: s.prevTop5,
        prev_portfolio_value_usd: s.prev ? Math.round(s.prev.positions.filter((p) => p.positionType === 'STOCK').reduce((a, p) => a + p.value, 0)) : null,
        history_quarters: s.loaded.length,
        is_stale: s.isStale,
        last_synced_at: syncedAt,
      });
      logger.log(`[DB] ${s.guru.id}: ${rows.length}행 (${s.curr.period}${s.isStale ? ', stale' : ''})`);
    }
    await db.logRun({ id: runId, status: 'success', quarter: summary.quarter, gurus_count: summary.gurus, holdings_count: summary.holdings, exits_count: summary.soldOut, finished_at: new Date().toISOString() });
    await refreshSnapshot(db, logger);
  } catch (err) {
    try {
      await db.logRun({ id: runId, status: 'failed', error: String(err.message).slice(0, 500), quarter: summary.quarter, gurus_count: summary.gurus, finished_at: new Date().toISOString() });
    } catch {
      /* ignore */
    }
    throw err;
  }
  return { summary, snapshots, portfolioRows, quarterlyRows };
}

/** v9: 첫 화면 스냅샷 갱신. 실패해도 동기화 자체는 성공으로 두고(화면은 기존 조회로 동작) 경고만 남긴다 */
export async function refreshSnapshot(db, logger = console) {
  if (!db?.refreshDatasetSnapshot) return null;
  try {
    const n = await db.refreshDatasetSnapshot();
    logger.log(`[SNAPSHOT] 첫 화면 스냅샷 갱신: 보유 ${n}행`);
    return n;
  } catch (err) {
    logger.warn(`[SNAPSHOT] 스냅샷 갱신 실패 (화면은 테이블 직접 조회로 동작): ${err.message}`);
    return null;
  }
}

const clamp = (n, max) => (n === null || n === undefined ? null : Math.max(-max, Math.min(max, n)));
const titleCase = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Inc|Corp|Co|Ltd|Plc|Lp|Llc|Sa|Nv|Ag|Se)\b\.?/g, (m) => m.replace(/^./, (c) => c.toUpperCase()));

/**
 * 초대형 퀀트·인덱스형 기관(수천 종목)은 저장 행 수를 제한한다.
 * - 이번 분기 평가액 상위 cap 개 포지션 + 직전 분기 상위 cap 안에 있었던 전량 매도만 남긴다.
 * - 보유 종목 수 · 총액 · Top5 비중은 자르기 전 전체 포지션으로 계산한다 (snapshot 의 top5 / fullHoldingsCount).
 * - 분기 히스토리도 남긴 포지션 키로만 제한해 CUSIP→티커 변환 요청 수를 줄인다.
 */
export function capSnapshot(snapshot, cap) {
  const topKeys = (positions) => new Set([...(positions || [])].sort((a, b) => b.value - a.value).slice(0, cap).map((p) => p.key));
  const currTop = topKeys(snapshot.curr.positions);
  const prevTop = topKeys(snapshot.prev?.positions);
  const keep = new Set([...currTop, ...[...prevTop].filter((k) => !snapshot.curr.positions.some((p) => p.key === k))]);
  return {
    ...snapshot,
    rows: snapshot.rows.filter((r) => keep.has(r.key)),
    history: { ...snapshot.history, quarterRows: snapshot.history.quarterRows.filter((r) => keep.has(r.key)) },
    capped: { cap, kept: keep.size },
  };
}

/** 분기별 포지션(loaded)을 바꾼 뒤 증감·연속 매매 지표를 다시 계산한다 */
function rebuildSnapshot(s, loaded) {
  const [curr, prev = null] = loaded;
  const rebuilt = {
    ...s,
    loaded,
    curr,
    prev,
    history: computePositionHistory(loaded.map((l) => ({ period: l.period, positions: l.positions }))),
    rows: diffQuarters(curr.positions, prev?.positions || null),
  };
  delete rebuilt.capped;
  return s.guru.holdingsCap ? capSnapshot(rebuilt, s.guru.holdingsCap) : rebuilt;
}

export function toQuarterlyRows(snapshot, figiMap, { runId, syncedAt }) {
  const { guru, loaded, history } = snapshot;
  const urlByPeriod = Object.fromEntries(loaded.map((l) => [l.period, l.filingUrl]));
  return history.quarterRows.map((r) => {
    const m = figiMap.get(r.cusip);
    return {
      guru_id: guru.id,
      period_of_report: r.period,
      quarter: periodToQuarter(r.period),
      cusip: r.cusip,
      ticker: tickerForCusip(r.cusip, m?.ticker) || r.cusip,
      company_name: `${titleCase(r.nameOfIssuer || m?.name || r.cusip)}${securityLabel(r.titleOfClass)}`.slice(0, 200),
      position_type: r.positionType,
      shares: Math.round(r.shares),
      value_usd: Math.round(r.value),
      weight: r.weight,
      change_code: r.changeCode,
      change_percent: r.changeCode === null ? null : r.changeCode === 'NEW' || r.changeCode === 'SOLD' ? 100 : clamp(Math.abs(r.changePct || 0), 99999.99),
      filing_url: urlByPeriod[r.period] || null,
      sync_run_id: runId,
      synced_at: syncedAt,
    };
  });
}

export function toPortfolioRows(snapshot, figiMap, { runId, syncedAt }) {
  const { guru, curr, rows } = snapshot;
  const metrics = snapshot.history?.metrics || new Map();
  let teaserSet = false;
  return rows.map((r) => {
    const m = figiMap.get(r.cusip);
    const ticker = tickerForCusip(r.cusip, m?.ticker) || r.cusip;
    const isTeaser = !teaserSet && r.positionType === 'STOCK' && r.weight > 0;
    if (isTeaser) teaserSet = true;
    return {
      guru_id: guru.id,
      ticker,
      company_name: `${titleCase(r.nameOfIssuer || m?.name || ticker)}${securityLabel(r.titleOfClass)}`.slice(0, 200),
      weight: r.weight,
      shares_held: Math.round(r.shares),
      value_usd: Math.round(r.value),
      change_type: CHANGE_KR[r.changeCode],
      change_code: r.changeCode,
      change_percent: r.changeCode === 'NEW' || r.changeCode === 'SOLD' ? 100 : clamp(Math.abs(r.changePct || 0), 99999.99),
      reported_price: r.shares > 0 && r.positionType === 'STOCK' ? clamp(Math.round((r.value / r.shares) * 100) / 100, 99999999) : null,
      is_teaser: isTeaser,
      position_type: r.positionType,
      cusip: r.cusip,
      prev_shares: Math.round(r.prevShares || 0),
      prev_value_usd: Math.round(r.prevValue || 0),
      quarter: periodToQuarter(curr.period),
      period_of_report: curr.period,
      filing_date: curr.filingDate,
      filing_url: curr.filingUrl,
      source: 'sec',
      sync_run_id: runId,
      synced_at: syncedAt,
      ...streakColumns(metrics.get(r.key)),
    };
  });
}

function streakColumns(m) {
  if (!m) return {};
  return {
    buying_streak: m.buyingStreak,
    selling_streak: m.sellingStreak,
    holding_quarters: m.holdingQuarters,
    first_held_quarter: m.firstHeldQuarter,
    first_held_before_window: m.firstHeldBeforeWindow,
    peak_weight: m.peakWeight,
    peak_weight_quarter: m.peakWeightQuarter,
    history_quarters: m.historyQuarters,
  };
}

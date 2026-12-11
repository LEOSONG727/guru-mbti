// ─────────────────────────────────────────────────────────────
// 최근 4~6개 분기 히스토리 → 포지션별 연속 매매·장기 보유 지표 (순수 함수)
//
//  buying_streak      최신 분기부터 거슬러 연속으로 NEW/ADD 인 분기 수
//  selling_streak     최신 분기부터 거슬러 연속으로 REDUCE/SOLD 인 분기 수
//  holding_quarters   최신 분기부터 거슬러 연속으로 보유(주식 수 > 0)한 분기 수
//  first_held_quarter 현재 연속 보유가 시작된 분기 (수집 창 시작부터 보유 중이면 before_window=true)
//  peak_weight        수집 창 안에서의 역대 최고 비중 (+ 그 분기)
//
// 가장 오래된 분기는 비교할 직전 분기가 없으므로 매수/매도 판정에서 제외(streak 를 끊음).
// ─────────────────────────────────────────────────────────────
import { diffQuarters, classifyChange } from './diff.js';
import { periodToQuarter } from './filings.js';

/**
 * @param periods  최신→과거 순 [{ period:'2026-09-30', positions:[aggregatePositions().positions] }]
 * @returns {{ quarterRows: Array, metrics: Map<key, metrics> }}
 *   quarterRows: 분기별 diff 행 (period 포함, 가장 오래된 분기는 changeCode=null)
 */
export function computePositionHistory(periods) {
  if (!periods.length) return { quarterRows: [], metrics: new Map() };

  // 1) 분기별 diff (직전 분기와 비교)
  const quarterRows = [];
  const byPeriod = periods.map((p, i) => {
    const older = periods[i + 1] || null;
    const rows = diffQuarters(p.positions, older ? older.positions : null).map((r) => ({
      ...r,
      period: p.period,
      changeCode: older ? r.changeCode : null,
      changePct: older ? r.changePct : null,
    }));
    quarterRows.push(...rows);
    return new Map(rows.map((r) => [r.key, r]));
  });

  // 2) 최신 분기에 등장하는(보유 or 이번에 SOLD) 포지션별 지표
  const metrics = new Map();
  const n = periods.length;
  for (const [key] of byPeriod[0]) {
    const shareAt = (i) => byPeriod[i]?.get(key)?.shares || 0; // 없는 분기 = 0주
    const weightAt = (i) => byPeriod[i]?.get(key)?.weight || 0;

    let buyingStreak = 0;
    for (let i = 0; i < n - 1; i += 1) {
      const { code } = classifyChange(shareAt(i + 1), shareAt(i));
      if (code === 'NEW' || code === 'ADD') buyingStreak += 1;
      else break;
    }
    let sellingStreak = 0;
    for (let i = 0; i < n - 1; i += 1) {
      const { code } = classifyChange(shareAt(i + 1), shareAt(i));
      if (code === 'REDUCE' || code === 'SOLD') sellingStreak += 1;
      else break;
    }
    let holdingQuarters = 0;
    while (holdingQuarters < n && shareAt(holdingQuarters) > 0) holdingQuarters += 1;

    let firstHeldQuarter = null;
    let firstHeldBeforeWindow = false;
    if (holdingQuarters > 0) {
      firstHeldQuarter = periodToQuarter(periods[holdingQuarters - 1].period);
      firstHeldBeforeWindow = holdingQuarters === n; // 창 시작 분기에도 보유 → 실제 최초 매수는 그 이전
    }

    let peakWeight = 0;
    let peakWeightQuarter = null;
    for (let i = n - 1; i >= 0; i -= 1) {
      const w = weightAt(i);
      if (w > peakWeight) {
        peakWeight = w;
        peakWeightQuarter = periodToQuarter(periods[i].period);
      }
    }

    metrics.set(key, {
      buyingStreak,
      sellingStreak,
      holdingQuarters,
      firstHeldQuarter,
      firstHeldBeforeWindow,
      peakWeight,
      peakWeightQuarter,
      historyQuarters: n,
    });
  }
  return { quarterRows, metrics };
}

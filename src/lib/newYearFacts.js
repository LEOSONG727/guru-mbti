// v24 새해 카드의 '도와줄 거장' 실제 공시 요약 (newYear.js 에 두면 seo.js 와 순환하므로 따로 둔다)
import { quarterLabelKr } from './consensus.js';
import { companyRows } from './predict.js';

/** 도와줄 거장이 지난 분기에 실제로 한 일 (공시 숫자만) */
export function helperFacts(data, guruId) {
  const g = data?.gurusById?.[guruId];
  const rows = companyRows(data?.holdingsByGuru?.[guruId]);
  const held = rows.filter((r) => r.held && r.weight > 0);
  if (!g || g.isStale || !held.length) return null;
  const fresh = held.filter((r) => r.isNew);
  return { name: g.nameKr, quarter: quarterLabelKr(data.quarter), top: held[0], fresh: fresh.length, freshTop: fresh[0] || null };
}

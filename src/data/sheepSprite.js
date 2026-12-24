// v24 붉은 양 (2027 정미년) — 직접 그린 픽셀 그림. 화면(SVG)·스토리 이미지(캔버스)·공유 카드(Pillow)가 같은 격자를 쓴다.
export const SHEEP_ROWS = [
  '..................',
  '......RRRRR.......',
  '..HH.RPPRRRRRR....',
  '.HRRHPPRRRRRRRRR..',
  '.HRRRPRRRRRRRRRRR.',
  '.SSSSRRRRRRRRRRRRR',
  'SSSSSSRRRRRRRRRRRR',
  'SKSSSSRRRRRRRRRRRD',
  'SSSSSSRRRRRRRRRRRD',
  '.SSSSRRRRRRRRRRRD.',
  '..SS.DRRRRRRRRRDD.',
  '......DDDRDDDDDD..',
  '......KK.KK.KK.KK.',
  '......KK.KK.KK.KK.',
];
export const SHEEP_COLORS = { R: '#E11D48', P: '#FDA4AF', D: '#9F1239', S: '#FFE4D6', K: '#18181B', H: '#D97706' };

/** 격자 → [{ x, y, fill }] (빈칸 제외) */
export function sheepCells() {
  return SHEEP_ROWS.flatMap((row, y) => [...row].map((c, x) => (SHEEP_COLORS[c] ? { x, y, fill: SHEEP_COLORS[c] } : null)).filter(Boolean));
}
export const SHEEP_W = SHEEP_ROWS[0].length;
export const SHEEP_H = SHEEP_ROWS.length;

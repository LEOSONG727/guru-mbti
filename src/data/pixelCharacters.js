// ─────────────────────────────────────────────────────────────
// 24×24 멀티컬러 RPG/오락실 캐릭터 초상 (구루·기관 1:1 전용)
//
// 각 캐릭터는 공통 몸통·얼굴 틀 위에 전용 헤어/모자 · 눈 · 표정 · 소품을 얹어 그린다.
// 실루엣 바깥에는 #18181B 아웃라인을 자동으로 두르고, 의상 포인트는 성향 컬러(F)로 칠한다.
// 결과는 24×24 색 격자 → SVG(crispEdges) 로 렌더링한다 (components/GuruPixelCharacters.jsx).
// ─────────────────────────────────────────────────────────────

export const SIZE = 24;
const K = '#18181B';
const C = {
  K,
  skin: '#F2C9A0', skin2: '#D9A57A', tan: '#C68B59', tan2: '#A06A3E',
  W: '#FFFFFF', w: '#E4E4E7', G: '#A1A1AA', g: '#52525B', d: '#3F3F46',
  Y: '#FACC15', y: '#CA8A04', R: '#DC2626', r: '#991B1B', B: '#3B82F6', b: '#1E3A8A',
  Cy: '#22D3EE', E: '#22C55E', e: '#166534', N: '#8B5A2B', n: '#C08850', P: '#7C3AED', p: '#C4B5FD',
  O: '#F97316', M: '#F472B6', T: '#E7D7B8', glass: '#BAE6FD', mouth: '#9F1239',
};

function shade(hex, f = 0.68) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

// ── 캔버스 ───────────────────────────────────────────────────
function canvas() {
  const g = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const inb = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  const api = {
    g,
    px(x, y, c) {
      if (inb(x, y) && c) g[y][x] = c;
      return api;
    },
    rect(x0, y0, x1, y1, c) {
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) api.px(x, y, c);
      return api;
    },
    h(x0, x1, y, c) {
      return api.rect(x0, y, x1, y, c);
    },
    v(x, y0, y1, c) {
      return api.rect(x, y0, x, y1, c);
    },
    /** 아스키 스프라이트: '.' 투명, 나머지는 map 의 색 */
    sprite(lines, x, y, map) {
      lines.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && api.px(x + dx, y + dy, map[ch] || C[ch] || ch)));
      return api;
    },
    /** 실루엣 바깥 1px 아웃라인 */
    outline(color = K) {
      const marks = [];
      for (let y = 0; y < SIZE; y += 1)
        for (let x = 0; x < SIZE; x += 1) {
          if (g[y][x]) continue;
          if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && g[y + dy][x + dx] && g[y + dy][x + dx] !== color)) marks.push([x, y]);
        }
      marks.forEach(([x, y]) => (g[y][x] = color));
      return api;
    },
  };
  return api;
}

// ── 공통 몸통 · 얼굴 ─────────────────────────────────────────
const HEAD_SPANS = { 6: [8, 15], 7: [7, 16], 8: [6, 17], 9: [6, 17], 10: [6, 17], 11: [6, 17], 12: [6, 17], 13: [6, 17], 14: [7, 16], 15: [8, 15] };

function body(c, { outfit, outfit2 = shade(outfit), shirt = C.W, tie = null, skin = C.skin, skin2 = C.skin2, collar = true }) {
  c.rect(4, 19, 19, 23, outfit).h(6, 17, 18, outfit);
  c.v(4, 19, 23, outfit2).v(19, 19, 23, outfit2);
  c.rect(10, 16, 13, 17, skin2);
  if (collar) {
    c.h(9, 14, 18, shirt).h(10, 13, 19, shirt).h(11, 12, 20, shirt);
    if (tie) c.v(11, 19, 22, tie).v(12, 19, 22, tie).h(11, 12, 18, tie);
  }
  Object.entries(HEAD_SPANS).forEach(([y, [a, b]]) => c.h(a, b, Number(y), skin));
  c.px(5, 11, skin).px(5, 12, skin2).px(18, 11, skin).px(18, 12, skin2); // 귀
  c.h(9, 14, 16, skin2); // 턱 그림자
}

const HAIR = {
  short: (c, col) => c.h(8, 15, 5, col).h(7, 16, 6, col).h(6, 17, 7, col).v(6, 8, 9, col).v(17, 8, 9, col),
  slick: (c, col) => c.h(8, 15, 5, col).h(7, 16, 6, col).h(6, 17, 7, col).px(6, 8, col).px(17, 8, col).h(12, 16, 8, col),
  side: (c, col) => c.rect(5, 8, 6, 11, col).rect(17, 8, 18, 11, col),
  bob: (c, col) => c.h(8, 15, 4, col).h(7, 16, 5, col).h(6, 17, 6, col).h(6, 17, 7, col).rect(5, 7, 6, 15, col).rect(17, 7, 18, 15, col).h(7, 11, 8, col),
  mop: (c, col) => c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 8, col).px(8, 9, col).px(11, 9, col).px(14, 9, col).v(6, 9, 10, col).v(17, 9, 10, col),
  wavy: (c, col) => c.h(7, 16, 4, col).rect(6, 5, 17, 7, col).px(5, 6, col).px(18, 6, col).rect(5, 7, 6, 10, col).rect(17, 7, 18, 10, col).px(9, 8, col).px(14, 8, col),
  buzz: (c, col) => c.h(8, 15, 6, col).h(7, 16, 7, col).px(6, 8, col).px(17, 8, col),
  long: (c, col) => c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 7, col).rect(5, 7, 6, 17, col).rect(17, 7, 18, 17, col),
};

const EYES = {
  dot: (c) => c.px(9, 11, K).px(14, 11, K),
  happy: (c) => c.h(8, 10, 11, K).h(13, 15, 11, K),
  sharp: (c) => c.h(8, 10, 11, K).px(10, 10, K).h(13, 15, 11, K).px(13, 10, K),
  round: (c, col = K) =>
    c.rect(7, 10, 11, 12, col).rect(12, 10, 16, 12, col).rect(8, 11, 10, 11, C.glass).rect(13, 11, 15, 11, C.glass).px(9, 11, K).px(14, 11, K).px(6, 11, col).px(17, 11, col),
  square: (c, col = K) => c.rect(7, 10, 11, 12, col).rect(12, 10, 16, 12, col).h(8, 10, 11, C.W).h(13, 15, 11, C.W).px(9, 11, K).px(14, 11, K),
  monocle: (c) => c.px(9, 11, K).rect(12, 9, 16, 13, C.Y).rect(13, 10, 15, 12, C.glass).px(14, 11, K).v(16, 14, 17, C.y),
  visor: (c, col) => c.rect(6, 10, 17, 12, col).h(7, 16, 11, shade(col, 1.5)),
  goggles: (c, col = C.N) => c.h(5, 18, 9, col).rect(7, 9, 11, 12, col).rect(12, 9, 16, 12, col).rect(8, 10, 10, 11, C.Cy).rect(13, 10, 15, 11, C.Cy).px(8, 10, C.W).px(13, 10, C.W),
  closed: (c) => c.h(8, 10, 11, K).h(13, 15, 11, K).px(8, 10, K).px(15, 10, K),
};

const MOUTH = {
  smile: (c) => c.h(10, 13, 14, K).px(9, 13, K).px(14, 13, K),
  grin: (c) => c.h(10, 13, 14, K).h(10, 13, 13, C.W).px(9, 13, K).px(14, 13, K),
  flat: (c) => c.h(10, 13, 14, K),
  smirk: (c) => c.h(11, 13, 14, K).px(14, 13, K),
  open: (c) => c.rect(11, 13, 12, 14, C.mouth).h(11, 12, 12, K),
  frown: (c) => c.h(10, 13, 14, K).px(9, 15, K).px(14, 15, K),
};

const FACIAL = {
  beard: (c, col) => c.rect(7, 13, 16, 15, col).h(8, 15, 16, col).h(9, 14, 17, col).h(10, 13, 14, C.mouth),
  goatee: (c, col) => c.rect(10, 15, 13, 17, col),
  mustache: (c, col) => c.h(9, 14, 13, col).px(8, 14, col).px(15, 14, col),
  stubble: (c, col) => [7, 9, 11, 13, 15].forEach((x) => c.px(x, 15, col).px(x + 1, 14, col)),
};

const brows = (c, col = K, angry = false) => (angry ? c.h(8, 10, 9, col).px(10, 10, col).h(13, 15, 9, col).px(13, 10, col) : c.h(8, 10, 9, col).h(13, 15, 9, col));
const blush = (c) => c.px(8, 13, C.M).px(15, 13, C.M);

// ── 소품 스프라이트 (몸통 앞/옆) ─────────────────────────────
const P = {
  staffBolt: (c) => c.v(21, 6, 23, C.N).sprite(['.Y.', 'YYY', '.Yy', 'Yy.', 'y..'], 20, 1, {}).px(22, 5, C.Y),
  sword: (c, blade = C.w) => c.v(21, 4, 17, blade).v(22, 5, 16, C.G).h(19, 23, 18, C.y).v(21, 19, 21, C.N).px(21, 3, blade),
  shield: (c, F, mark = C.Y) => c.rect(0, 15, 5, 21, F).h(1, 4, 22, F).h(2, 3, 23, F).v(2, 16, 21, mark).h(1, 4, 17, mark),
  book: (c, cover, page = C.T) => c.rect(7, 19, 16, 23, cover).rect(8, 20, 11, 22, page).rect(12, 20, 15, 22, page).v(12, 19, 23, shade(cover)),
  gem: (c) => c.sprite(['.YYY.', 'YWYyY', 'yYYYy', '.yYy.', '..y..'], 18, 17, {}),
  clock: (c) => c.rect(0, 14, 5, 19, C.Y).rect(1, 15, 4, 18, C.W).v(2, 15, 17, K).h(2, 3, 17, K).v(2, 20, 22, C.y).rect(1, 22, 3, 23, C.Y),
  maple: (c) => c.rect(5, 18, 11, 23, C.W).sprite(['..R..', 'RRRRR', '.RRR.', 'R.R.R', '..r..'], 6, 19, {}),
  castle: (c, F) => c.sprite(['W.W.W', 'WWWWW', 'WKWKW', 'WWWWW'], 6, 20, {}).h(6, 10, 23, F),
  scope: (c) => c.h(14, 23, 20, C.g).rect(15, 19, 18, 21, C.d).px(23, 19, C.G).px(14, 21, C.d).px(19, 22, C.N).px(20, 22, C.N),
  globe: (c, x = 18, y = 17) => c.rect(x, y + 1, x + 4, y + 4, C.B).h(x + 1, x + 3, y, C.B).h(x + 1, x + 3, y + 5, C.B).px(x + 1, y + 2, C.E).px(x + 2, y + 2, C.E).px(x + 3, y + 4, C.E).px(x + 1, y + 4, C.E),
  ledger: (c) => c.rect(15, 18, 21, 23, C.e).rect(16, 19, 20, 22, C.T).h(16, 20, 20, C.G).h(16, 20, 22, C.G).v(18, 19, 22, C.R),
  megaphone: (c) => c.sprite(['....RR', '..RRWR', 'RRRWWR', 'RRRWWR', '..RRWR', '....RR'], 17, 14, {}).v(19, 20, 22, C.d),
  flag: (c, F) => c.v(1, 4, 23, C.N).rect(2, 4, 6, 8, F).px(4, 6, C.W),
  penSword: (c) => c.v(21, 5, 18, C.b).v(22, 6, 17, C.B).px(21, 4, C.Y).px(21, 3, C.y).h(19, 23, 19, C.Y).v(21, 20, 22, C.K),
  compass: (c) => c.rect(17, 18, 22, 23, C.Y).rect(18, 19, 21, 22, C.W).px(19, 20, C.R).px(20, 21, C.b),
  chartUp: (c) => c.rect(15, 18, 22, 23, C.W).px(16, 22, C.E).px(17, 21, C.E).px(18, 21, C.E).px(19, 20, C.E).px(20, 19, C.E).px(21, 19, C.E),
  coin: (c, x = 18, y = 18) => c.rect(x, y + 1, x + 4, y + 3, C.Y).h(x + 1, x + 3, y, C.Y).h(x + 1, x + 3, y + 4, C.y).v(x + 2, y + 1, y + 3, C.y),
  umbrella: (c) => c.sprite(['..RRRRR..', '.RRWRRWR.', 'RRRRRRRRR', 'R...K...R'], 15, 1, {}).v(19, 5, 10, C.K),
  laptop: (c) => c.rect(7, 19, 16, 21, C.g).rect(8, 19, 15, 20, C.Cy).h(6, 17, 22, C.G).h(6, 17, 23, C.d),
  key: (c) => c.sprite(['YYY.', 'Y.Y.', 'YYY.', '.Y..', '.YY.', '.Y..', '.YY.'], 19, 15, {}),
  brush: (c) => c.v(21, 10, 21, C.N).rect(20, 7, 22, 9, C.G).rect(20, 5, 22, 6, C.R).px(21, 4, C.R),
  hourglass: (c) => c.h(17, 22, 16, C.N).h(17, 22, 23, C.N).sprite(['YYYY', '.YY.', '..Y.', '.yy.', 'yyyy', 'yyyy'], 18, 17, {}),
  magnifier: (c) => c.rect(17, 14, 21, 18, C.y).rect(18, 15, 20, 17, C.glass).v(20, 19, 22, C.N).v(21, 20, 23, C.N),
  scroll: (c) => c.rect(7, 19, 16, 22, C.T).v(6, 19, 22, C.n).v(17, 19, 22, C.n).h(8, 15, 20, C.N).h(8, 13, 21, C.N),
  sigma: (c, col = C.Cy) => c.sprite(['CCCC', 'C...', '.C..', 'C...', 'CCCC'], 10, 19, { C: col }),
  gemChest: (c) => c.rect(14, 19, 21, 23, C.N).h(14, 21, 21, C.Y).px(17, 21, C.R).px(18, 21, C.R),
  circuit: (c) => c.h(7, 16, 21, C.Cy).v(9, 19, 23, C.Cy).v(14, 19, 23, C.Cy).px(9, 21, C.W).px(14, 21, C.W),
  wing: (c, col) => c.sprite(['..G', '.GG', 'GGG', 'GG.', 'G..'], 0, 13, { G: col }).sprite(['G..', 'GG.', 'GGG', '.GG', '..G'], 21, 13, { G: col }),
  tartanTie: (c) => c.v(11, 18, 22, C.R).v(12, 18, 22, C.e).px(11, 20, C.e).px(12, 21, C.R),
  wrench: (c) => c.v(21, 9, 21, C.G).sprite(['G.G', 'GGG'], 20, 7, {}),
  pine: (c) => c.sprite(['..e..', '.eee.', 'eeeee', '.eee.', 'eeeee', '..N..'], 6, 18, {}),
  star: (c, x, y, col = C.Y) => c.px(x, y, col).px(x - 1, y + 1, col).px(x + 1, y + 1, col).px(x, y + 1, col).px(x, y + 2, col),
};

// ── 모자 · 헤드기어 ───────────────────────────────────────────
const HAT = {
  crown: (c) => c.sprite(['Y..Y..Y..Y', 'YY.YY.YYYY', 'YYYYYYYYYY', 'yRyyByyRyy'], 7, 2, { R: C.R, B: C.B }),
  hood: (c, col) => c.h(8, 15, 3, col).h(7, 16, 4, col).rect(6, 5, 17, 8, col).rect(4, 7, 6, 17, col).rect(17, 7, 19, 17, col).h(5, 18, 18, col),
  wizard: (c, col, star = C.Y) =>
    c.px(15, 0, col).h(13, 15, 1, col).h(12, 14, 2, col).h(11, 14, 3, col).h(10, 14, 4, col).h(9, 15, 5, col).h(5, 18, 6, col).h(4, 19, 7, shade(col)).px(12, 3, star).px(11, 4, star).px(13, 4, star),
  fedora: (c, col, band = C.K) => c.h(8, 15, 3, col).rect(7, 4, 16, 5, col).h(7, 16, 6, band).h(4, 19, 7, col).px(11, 3, shade(col)).px(12, 3, shade(col)),
  topHat: (c, col, band) => c.rect(8, 0, 15, 5, col).h(8, 15, 5, band).h(5, 18, 6, col).h(5, 18, 7, shade(col)),
  knight: (c, col, plume) =>
    c.h(8, 15, 3, col).h(7, 16, 4, col).rect(6, 5, 17, 9, col).rect(5, 8, 6, 15, col).rect(17, 8, 18, 15, col).h(7, 16, 9, shade(col)).v(11, 0, 2, plume).v(12, 1, 2, plume).px(13, 2, plume),
  viking: (c, col) =>
    c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 8, col).h(6, 17, 8, C.y).px(9, 6, C.Y).px(14, 6, C.Y).sprite(['W...', 'W...', 'WW..', '.WW.'], 2, 2, {}).sprite(['...W', '...W', '..WW', '.WW.'], 18, 2, {}).v(11, 4, 8, shade(col)),
  space: (c) => c.h(7, 16, 2, C.W).h(5, 18, 3, C.W).rect(4, 4, 19, 16, C.W).rect(6, 5, 17, 15, C.glass).h(6, 9, 5, C.W).px(6, 6, C.W),
  pilot: (c, col) => c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 8, col).rect(4, 9, 6, 14, col).rect(17, 9, 19, 14, col),
  tiger: (c) =>
    c.h(8, 15, 3, C.O).h(7, 16, 4, C.O).rect(6, 5, 17, 8, C.O).px(7, 2, C.O).px(8, 2, C.O).px(15, 2, C.O).px(16, 2, C.O).px(9, 5, K).px(9, 6, K).px(12, 4, K).px(12, 5, K).px(14, 5, K).px(14, 6, K).px(7, 7, K).px(16, 7, K),
  general: (c) => c.h(8, 15, 3, C.G).h(7, 16, 4, C.G).rect(6, 5, 17, 8, C.G).h(4, 19, 9, C.g).h(6, 17, 8, C.g).px(11, 4, C.Y).px(12, 4, C.Y).px(11, 5, C.Y).px(12, 5, C.Y).v(11, 1, 3, C.R).v(12, 2, 3, C.R),
  ranger: (c) => c.h(8, 15, 3, C.e).h(7, 16, 4, C.e).rect(6, 5, 17, 7, C.e).rect(5, 7, 6, 16, C.e).rect(17, 7, 18, 16, C.e).px(14, 2, C.e).px(15, 1, C.e),
  captain: (c, col) => c.h(7, 16, 4, C.W).rect(6, 5, 17, 6, C.W).h(6, 17, 7, col).h(5, 18, 8, K).px(11, 7, C.Y).px(12, 7, C.Y),
  alchemist: (c, col) => c.h(9, 14, 2, col).h(8, 15, 3, col).rect(7, 4, 16, 6, col).h(6, 17, 7, shade(col)).px(11, 1, C.Y).px(12, 1, C.Y).px(11, 4, C.Y).px(12, 5, C.Y),
  beanie: (c, col) => c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 8, col).h(6, 17, 8, shade(col)).px(11, 3, col).px(12, 3, col),
  headset: (c) => c.h(8, 15, 4, C.d).v(5, 5, 11, C.d).v(18, 5, 11, C.d).rect(4, 10, 6, 13, C.d).rect(17, 10, 19, 13, C.d).h(7, 9, 14, C.d).px(7, 13, C.d),
  helmVisor: (c, col) => c.h(8, 15, 3, col).h(7, 16, 4, col).rect(6, 5, 17, 9, col).rect(5, 8, 6, 14, col).rect(17, 8, 18, 14, col).px(12, 2, C.Y).px(12, 1, C.Y),
  cap: (c, col, brim) => c.h(8, 15, 4, col).h(7, 16, 5, col).rect(6, 6, 17, 7, col).h(4, 17, 8, brim).px(11, 5, C.W).px(12, 5, C.W),
  ghutra: (c) => c.h(8, 15, 3, C.W).h(7, 16, 4, C.W).rect(5, 5, 18, 7, C.W).rect(4, 7, 6, 18, C.W).rect(17, 7, 19, 18, C.W).h(6, 17, 5, K).h(6, 17, 7, K).px(5, 6, C.w).px(18, 6, C.w),
  beret: (c, col) => c.h(8, 16, 3, col).h(6, 17, 4, col).rect(5, 5, 17, 6, col).h(6, 16, 7, shade(col)).px(12, 2, col),
  mortar: (c) => c.h(3, 20, 3, K).h(5, 18, 2, K).rect(7, 4, 16, 6, C.r).h(7, 16, 7, K).v(19, 4, 8, C.Y).px(19, 9, C.Y).px(20, 9, C.Y),
  swiss: (c) => c.h(8, 15, 3, C.R).h(7, 16, 4, C.R).rect(6, 5, 17, 8, C.R).rect(11, 4, 12, 8, C.W).rect(9, 6, 14, 6, C.W).h(5, 18, 9, C.r),
  tower: (c) => c.sprite(['G.G.G.G.G.G', 'GGGGGGGGGGG', 'GgGGGgGGGgG', 'GGGGGGGGGGG'], 6, 3, {}).h(6, 16, 7, C.g),
  robot: (c) => c.rect(6, 4, 17, 8, C.G).v(11, 1, 3, C.G).px(11, 0, C.R).h(6, 17, 8, C.g).px(8, 6, C.Cy).px(15, 6, C.Cy),
  tam: (c) => c.h(7, 16, 4, C.e).rect(5, 5, 18, 6, C.e).h(6, 17, 7, C.R).px(8, 5, C.R).px(11, 5, C.R).px(14, 5, C.R).px(11, 3, C.R).px(12, 3, C.R).px(12, 2, C.R),
  dragon: (c) =>
    c.h(8, 15, 4, C.E).h(7, 16, 5, C.E).rect(6, 6, 17, 8, C.E).h(6, 17, 8, C.e).sprite(['Y..', 'YY.', '.YY'], 4, 2, {}).sprite(['..Y', '.YY', 'YY.'], 17, 2, {}).px(9, 6, C.Y).px(11, 6, C.Y).px(13, 6, C.Y),
  cowboy: (c, col) => c.h(8, 15, 2, col).rect(7, 3, 16, 5, col).px(11, 2, shade(col)).px(12, 2, shade(col)).h(7, 16, 5, C.K).h(3, 20, 6, col).px(3, 5, col).px(20, 5, col),
  laurel: (c) => c.sprite(['E.E......E.E', '.EEE....EEE.', '..E......E..'], 6, 5, {}),
};

// ── 캐릭터 레시피 (전원 1:1) ─────────────────────────────────
// 반환: { title, draw(c, F, f) }
const R = {
  // ── 실사 9명의 전용 fallback ──
  'warren-buffett': ['오마하의 현인', (c) => { body(c, { outfit: C.b, tie: C.R }); HAIR.side(c, C.W); HAIR.buzz(c, C.w); P.coin(c, 17, 18); c.outline(); EYES.square(c); brows(c, C.W); MOUTH.grin(c); }],
  'cathie-wood': ['혁신 로켓 선장', (c, F) => { body(c, { outfit: F, shirt: C.W }); HAIR.bob(c, '#F5D06F'); P.star(c, 21, 2); P.chartUp(c); c.outline(); EYES.round(c, C.r); MOUTH.smile(c); blush(c); }],
  'ray-dalio': ['올웨더 우산 현자', (c, F) => { body(c, { outfit: C.g, tie: F }); HAIR.side(c, C.G); HAIR.buzz(c, C.G); P.umbrella(c); c.outline(); EYES.dot(c); brows(c, C.g); MOUTH.flat(c); }],
  'bill-ackman': ['메가폰 행동대장', (c, F) => { body(c, { outfit: C.b, shirt: C.W, tie: F }); HAIR.slick(c, C.G); P.megaphone(c); c.outline(); EYES.sharp(c); MOUTH.smirk(c); }],
  'george-soros': ['파운드 파괴 마법사', (c, F) => { body(c, { outfit: C.d, tie: F }); HAIR.wavy(c, C.W); P.coin(c, 0, 17); c.outline(); EYES.square(c); brows(c, C.G); MOUTH.smirk(c); }],
  'carl-icahn': ['기업 사냥꾼', (c) => { body(c, { outfit: C.K, shirt: C.W, tie: C.R }); HAIR.side(c, C.G); P.magnifier(c); c.outline(); EYES.sharp(c); FACIAL.mustache(c, C.G); MOUTH.flat(c); }],
  'seth-klarman': ['안전마진 방패병', (c, F) => { body(c, { outfit: C.b, tie: C.G }); HAIR.short(c, '#6B4F3A'); P.shield(c, F, C.W); c.outline(); EYES.round(c); MOUTH.flat(c); }],
  'david-tepper': ['역발상 승부사', (c, F) => { body(c, { outfit: F, shirt: C.W }); HAIR.side(c, '#5B4636'); HAIR.buzz(c, '#5B4636'); P.coin(c, 18, 18); c.outline(); EYES.happy(c); MOUTH.grin(c); FACIAL.stubble(c, C.skin2); }],
  'mohnish-pabrai': ['단도 코인 수행자', (c) => { body(c, { outfit: C.e, shirt: C.T, skin: C.tan, skin2: C.tan2 }); HAIR.short(c, C.K); P.coin(c, 18, 18); c.outline(); EYES.square(c); FACIAL.mustache(c, C.K); MOUTH.smile(c); }],

  // ── 사진 없는 기존 24명 ──
  nps: ['황금 왕관 수호기사', (c) => { body(c, { outfit: C.b, shirt: C.W, tie: C.R }); HAT.crown(c); P.shield(c, C.b, C.Y); c.outline(); EYES.dot(c); brows(c); MOUTH.smile(c); }],
  'michael-burry': ['빅쇼트 탐정', (c) => { body(c, { outfit: C.d, collar: false }); HAT.hood(c, C.d); c.outline(); EYES.visor(c, C.R); MOUTH.flat(c); FACIAL.stubble(c, C.skin2); }],
  'stanley-druckenmiller': ['매크로 번개 마법사', (c, F) => { body(c, { outfit: C.b, shirt: C.W }); HAT.wizard(c, F, C.Y); P.staffBolt(c); c.outline(); EYES.sharp(c); MOUTH.smirk(c); }],
  'li-lu': ['동양 현자', (c) => { body(c, { outfit: C.R, shirt: C.Y }); HAIR.short(c, C.K); P.book(c, C.r); c.outline(); EYES.round(c); MOUTH.smile(c); }],
  'terry-smith': ['모노클 영국 신사', (c, F) => { body(c, { outfit: C.K, shirt: C.W, tie: F }); HAT.fedora(c, C.d, F); c.outline(); EYES.monocle(c); FACIAL.mustache(c, C.g); MOUTH.flat(c); }],
  'chuck-akre': ['복리 보석 연금술사', (c) => { body(c, { outfit: C.P, shirt: C.p }); HAT.alchemist(c, C.P); P.gem(c); c.outline(); EYES.happy(c); FACIAL.goatee(c, C.G); MOUTH.smile(c); }],
  'howard-marks': ['사이클 시계 장로', (c, F) => { body(c, { outfit: C.g, tie: F }); HAIR.side(c, C.W); P.clock(c); c.outline(); EYES.round(c, C.g); FACIAL.beard(c, C.W); }],
  'prem-watsa': ['단풍 신사', (c) => { body(c, { outfit: C.r, shirt: C.W, skin: C.tan, skin2: C.tan2 }); HAT.topHat(c, C.K, C.R); P.maple(c); c.outline(); EYES.dot(c); FACIAL.mustache(c, C.K); MOUTH.smile(c); }],
  'tom-gayner': ['성벽 기사', (c, F) => { body(c, { outfit: C.G, shirt: C.g }); HAT.knight(c, C.G, C.R); P.castle(c, F); P.sword(c); c.outline(); EYES.dot(c); MOUTH.flat(c); }],
  'glenn-greenberg': ['스코프 스나이퍼', (c) => { body(c, { outfit: C.e, collar: false }); HAT.beanie(c, C.e); P.scope(c); c.outline(); EYES.closed(c); c.px(14, 11, C.R); MOUTH.flat(c); }],
  'thomas-russo': ['지구본 수집가', (c) => { body(c, { outfit: C.N, shirt: C.T }); HAT.crown(c); HAIR.side(c, C.G); P.globe(c); c.outline(); EYES.happy(c); MOUTH.smile(c); }],
  'donald-yacktman': ['장부 회계 현자', (c) => { body(c, { outfit: C.e, tie: C.y }); HAIR.side(c, C.G); HAIR.buzz(c, C.G); P.ledger(c); c.outline(); EYES.square(c, C.N); MOUTH.flat(c); }],
  'joel-greenblatt': ['마법공식 마법사', (c) => { body(c, { outfit: C.P, shirt: C.p }); HAT.wizard(c, C.P, C.Cy); P.book(c, C.b, C.T); c.px(9, 21, C.P).px(13, 21, C.P).px(14, 20, C.P); c.outline(); EYES.round(c); FACIAL.beard(c, C.G); }],
  'christopher-hohn': ['번개 검 행동주의 검사', (c, F) => { body(c, { outfit: F, shirt: C.K }); HAT.helmVisor(c, C.b); P.sword(c, C.Y); c.outline(); EYES.visor(c, C.Cy); MOUTH.flat(c); }],
  'nelson-peltz': ['깃발 개혁가', (c, F) => { body(c, { outfit: C.b, tie: C.R }); HAIR.slick(c, C.W); P.flag(c, F); P.megaphone(c); c.outline(); EYES.dot(c); MOUTH.open(c); }],
  'daniel-loeb': ['만년필 검 전략가', (c, F) => { body(c, { outfit: C.K, shirt: C.W, tie: F }); HAIR.slick(c, C.g); P.penSword(c); c.outline(); EYES.sharp(c); MOUTH.smirk(c); }],
  'paul-singer': ['철갑 투구 장군', (c) => { body(c, { outfit: C.g, shirt: C.Y }); HAT.general(c); c.h(6, 9, 20, C.Y).h(14, 17, 20, C.Y); c.outline(); EYES.dot(c); brows(c, K, true); FACIAL.mustache(c, C.W); }],
  'chase-coleman': ['호랑이 파일럿', (c, F) => { body(c, { outfit: F, shirt: C.O }); HAT.tiger(c); c.outline(); EYES.visor(c, C.O); MOUTH.grin(c); }],
  'stephen-mandel': ['소나무 레인저', (c) => { body(c, { outfit: C.e, collar: false }); HAT.ranger(c); P.pine(c); c.outline(); EYES.dot(c); brows(c); MOUTH.smile(c); }],
  'philippe-laffont': ['우주 로켓 파일럿', (c, F) => { body(c, { outfit: C.W, shirt: F, collar: true }); HAT.space(c); c.rect(7, 20, 9, 22, F); c.outline(); EYES.happy(c); MOUTH.grin(c); }],
  'andreas-halvorsen': ['바이킹 전사', (c, F) => { body(c, { outfit: C.N, shirt: C.n }); HAT.viking(c, C.G); FACIAL.beard(c, '#E0A458'); P.shield(c, F, C.W); c.outline(); EYES.sharp(c); }],
  'brad-gerstner': ['고도계 비행사', (c) => { body(c, { outfit: C.N, shirt: C.W }); HAT.pilot(c, C.N); P.compass(c); c.outline(); EYES.goggles(c, C.n); MOUTH.grin(c); }],
  'ken-fisher': ['나침반 항해사', (c) => { body(c, { outfit: C.b, shirt: C.W }); HAT.captain(c, C.b); FACIAL.beard(c, C.W); P.chartUp(c); c.outline(); EYES.dot(c); }],
  'bill-gates': ['픽셀 지구본 자선가', (c) => { body(c, { outfit: C.B, shirt: C.W }); HAIR.mop(c, '#8B6B4A'); P.globe(c, 18, 17); c.outline(); EYES.round(c, C.N); MOUTH.smile(c); }],

  // ── v6 신규 기관 ──
  'saudi-pif': ['사막의 국부 수호자', (c) => { body(c, { outfit: C.W, shirt: C.T, skin: C.tan, skin2: C.tan2 }); HAT.ghutra(c); FACIAL.goatee(c, C.K); FACIAL.mustache(c, C.K); P.coin(c, 18, 18); c.outline(); EYES.dot(c); }],
  temasek: ['사자 도시 투자관', (c) => { body(c, { outfit: C.R, shirt: C.W }); HAT.beret(c, C.R); c.px(8, 4, C.W).px(10, 4, C.W).px(9, 5, C.W); P.coin(c, 0, 18); c.outline(); EYES.dot(c); MOUTH.smile(c); blush(c); }],
  kic: ['태극 외환 항해사', (c) => { body(c, { outfit: C.b, shirt: C.W, tie: C.R }); HAT.captain(c, C.R); P.globe(c, 18, 17); P.coin(c, 0, 18); c.outline(); EYES.happy(c); MOUTH.smile(c); blush(c); }],
  'harvard-management': ['크림슨 학자', (c) => { body(c, { outfit: C.r, shirt: C.W }); HAT.mortar(c); P.scroll(c); c.outline(); EYES.round(c); MOUTH.smile(c); }],
  'swiss-national-bank': ['알프스 금고지기', (c) => { body(c, { outfit: C.R, shirt: C.W }); HAT.swiss(c); P.key(c); c.outline(); EYES.dot(c); FACIAL.mustache(c, C.N); MOUTH.flat(c); }],
  renaissance: ['수학자 퀀트 마스터', (c) => { body(c, { outfit: C.d, shirt: C.W }); HAIR.side(c, C.W); FACIAL.beard(c, C.W); c.sprite(['W.W', '.W.', 'W.W'], 1, 3, {}).sprite(['WWW', '.W.', 'WWW'], 19, 3, {}); P.sigma(c, C.Y); c.outline(); EYES.square(c); }],
  citadel: ['요새 사령관', (c, F) => { body(c, { outfit: C.b, tie: F }); HAT.tower(c); P.shield(c, C.g, C.W); c.outline(); EYES.sharp(c); MOUTH.flat(c); }],
  point72: ['야구모자 트레이더', (c) => { body(c, { outfit: C.b, shirt: C.O }); HAT.cap(c, C.b, C.O); P.brush(c); c.outline(); EYES.happy(c); MOUTH.grin(c); }],
  'two-sigma': ['시그마 안드로이드', (c) => { body(c, { outfit: C.G, collar: false, skin: '#CBD5E1', skin2: '#94A3B8' }); HAT.robot(c); P.sigma(c, C.Cy); c.outline(); EYES.visor(c, C.Cy); MOUTH.flat(c); }],
  millennium: ['모래시계 지휘관', (c, F) => { body(c, { outfit: C.K, shirt: C.W, tie: F }); HAIR.short(c, C.G); P.hourglass(c); c.outline(); EYES.dot(c); brows(c); MOUTH.flat(c); }],
  'baillie-gifford': ['타탄 장기 투자자', (c) => { body(c, { outfit: C.e }); P.tartanTie(c); HAT.tam(c); P.chartUp(c); c.outline(); EYES.happy(c); FACIAL.mustache(c, '#E0A458'); }],
  'situational-awareness': ['AI 인프라 해커', (c) => { body(c, { outfit: C.K, collar: false }); HAIR.short(c, '#C9A15A'); HAT.headset(c); P.circuit(c); c.outline(); EYES.dot(c); MOUTH.smile(c); }],
  dragoneer: ['드래곤 기수', (c) => { body(c, { outfit: C.e, shirt: C.Y }); HAT.dragon(c); P.wing(c, C.E); c.outline(); EYES.sharp(c); MOUTH.grin(c); }],
  'dell-foundation': ['텍사스 노트북 자선가', (c) => { body(c, { outfit: C.B, shirt: C.W }); HAT.cowboy(c, C.N); P.laptop(c); c.outline(); EYES.dot(c); MOUTH.smile(c); }],
};

/** 레시피가 없는 구루(레거시 Dataroma 등)용 기본 캐릭터 */
function genericRecipe(c, F) {
  body(c, { outfit: F, tie: C.K });
  HAIR.short(c, C.g);
  c.outline();
  EYES.dot(c);
  MOUTH.smile(c);
}

export const CHARACTER_IDS = Object.keys(R);
export const hasCharacter = (id) => Object.prototype.hasOwnProperty.call(R, id);
export const characterTitle = (id) => (hasCharacter(id) ? R[id][0] : null);

const cache = new Map();
/** 24×24 색 격자 (null = 투명) */
export function characterGrid(id, familyColor = '#2563EB') {
  const key = `${id}|${familyColor}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas();
  const draw = hasCharacter(id) ? R[id][1] : genericRecipe;
  draw(c, familyColor, shade(familyColor));
  cache.set(key, c.g);
  return c.g;
}

/** 같은 행·같은 색 픽셀을 가로로 합친 사각형 목록 (SVG rect 수 절감) */
export function gridToRuns(grid) {
  const runs = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < SIZE) {
      const col = row[x];
      if (!col) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < SIZE && row[x + w] === col) w += 1;
      runs.push({ x, y, w, c: col });
      x += w;
    }
  });
  return runs;
}

export const gridSignature = (grid) => grid.map((r) => r.map((v) => v || '.').join(',')).join('|');
export const colorCount = (grid) => new Set(grid.flat().filter(Boolean)).size;

// v21.2: 주식 분할·병합은 매매가 아니다 — 확인된 비율로만 환산하고, 모르는 것은 고치지 않고 알린다
import { describe, it, expect } from 'vitest';
import { applySplits, buildSplitTable, cleanRatio, fetchSplits, findSuspects, KNOWN_SPLITS, parseYahooSplits, priceSteps, splitCandidates } from '../scripts/lib/sec/splits.js';
import { computePositionHistory } from '../scripts/lib/sec/history.js';
import { diffQuarters } from '../scripts/lib/sec/diff.js';

const P = (cusip, shares, price, extra = {}) => ({ cusip, positionType: 'STOCK', key: `${cusip}|${extra.positionType || 'STOCK'}`, nameOfIssuer: 'X', shares, value: shares * price, ...extra });
const Q = ['2026-09-30', '2026-06-30', '2026-03-31'];
const snap = (id, ...positions) => {
  const loaded = positions.map((ps, i) => ({ period: Q[i], positions: ps }));
  return { guru: { id }, loaded, history: computePositionHistory(loaded) };
};
const yahooBody = (...splits) => ({ chart: { result: [{ events: { splits: Object.fromEntries(splits.map(([date, numerator, denominator]) => [date, { date: Date.parse(`${date}T13:30:00Z`) / 1000, numerator, denominator }])) } }] } });
const CRWD = '22788C105';
const NONE = { tickerOf: () => null, yahoo: new Map() };

describe('환산', () => {
  it('크라우드스트라이크 4:1: 국민연금은 보유 수준, 캐시 우드는 +198% 매수가 아니라 26% 축소 (실제 공시 숫자)', () => {
    const s = [snap('nps', [P(CRWD, 2095192, 264.75)], [P(CRWD, 519230, 763.14)]), snap('cathie-wood', [P(CRWD, 281295, 264.75)], [P(CRWD, 94500, 190.79)])];
    const { table } = buildSplitTable(priceSteps(s), NONE);
    expect(table.get(CRWD)).toMatchObject([{ date: '2026-07-02', factor: 4 }]);
    const row = (x) => {
      const l = applySplits(x.loaded, table);
      return diffQuarters(l[0].positions, l[1].positions)[0];
    };
    expect(row(s[0])).toMatchObject({ prevShares: 2076920, changePct: 0.88 });
    expect(row(s[1])).toMatchObject({ prevShares: 378000, changeCode: 'REDUCE', changePct: -25.58 });
    expect(row(s[1]).prevValue).toBeCloseTo(94500 * 190.79); // 평가액은 그대로
  });

  it('CUSIP 이 바뀐 1:8 병합(랠리바이오)은 주가로 짐작한 1:13 이 아니라 1:8 로 — 그대로 보유', () => {
    const c = '75120L209';
    const loaded = [
      { period: '2026-03-31', positions: [P(c, 524347, 8.97)] },
      { period: '2025-12-31', positions: [P(c, 4194777, 0.69, { renamedFrom: '75120L100' })] },
      { period: '2025-09-30', positions: [P(c, 4194777, 0.5, { renamedFrom: '75120L100' })] },
    ];
    const { table } = buildSplitTable(priceSteps([{ guru: { id: 'v' }, loaded, history: computePositionHistory(loaded) }]), NONE);
    expect(applySplits(loaded, table).map((l) => l.positions[0].shares)).toEqual([524347, 524347, 524347]);
  });

  it('여러 번 나뉘면 곱해서, 가장 최근 분기 이후의 분할은 적용하지 않는다. 옵션도 같은 단위로', () => {
    const table = new Map([['A', [{ date: '2026-05-01', factor: 2 }, { date: '2026-07-10', factor: 3 }, { date: '2026-11-01', factor: 10 }]]]);
    const loaded = [
      { period: Q[0], positions: [P('A', 600, 1)] },
      { period: Q[1], positions: [P('A', 200, 3), P('A', 100, 3, { positionType: 'CALL' })] },
      { period: Q[2], positions: [P('A', 100, 6)] },
    ];
    const out = applySplits(loaded, table);
    expect(out.map((l) => l.positions.map((p) => p.shares))).toEqual([[600], [600, 300], [600]]);
    expect(loaded[1].positions[0].shares).toBe(200); // 원본은 그대로
  });

  it('병합 때 현금으로 받는 단수주 1주 차이는 매매로 보지 않는다', () => {
    const table = new Map([['A', [{ date: '2026-07-10', factor: 0.1 }]]]);
    const out = applySplits([{ period: Q[0], positions: [P('A', 100, 10)] }, { period: Q[1], positions: [P('A', 1009, 1)] }], table);
    expect(out[1].positions[0].shares).toBe(100);
  });
});

describe('분할 기록', () => {
  it('Yahoo 응답을 읽고, 분사 때의 가격 조정(1066:1000)은 분할로 보지 않는다', () => {
    expect(parseYahooSplits(yahooBody(['2026-07-02', 4, 1], ['2026-06-29', 1066, 1000]))).toEqual([{ date: '2026-07-02', ratio: [4, 1] }]);
    expect(parseYahooSplits({ chart: { result: [{}] } })).toEqual([]);
    expect(cleanRatio(10, 20)).toEqual([1, 2]);
    expect(cleanRatio(8, 9)).toEqual([8, 9]);
    expect(cleanRatio(1, 1)).toBeNull();
    expect(cleanRatio(1.5, 1)).toBeNull();
  });

  it('단가가 크게 내렸거나 CUSIP 이 바뀐 종목만 조회한다', () => {
    const steps = priceSteps([snap('g', [P('DOWN', 1, 50), P('SAME', 1, 100), P('NEWC', 1, 100)], [P('DOWN', 1, 100), P('SAME', 1, 90), P('NEWC', 1, 100, { renamedFrom: 'OLDC' })])]);
    expect(splitCandidates(steps, (c) => c)).toEqual(['DOWN', 'NEWC']);
  });

  it('없는 종목(404)은 빈 기록, 오류는 한 번 더 시도한 뒤 failed', async () => {
    const calls = {};
    const fetchImpl = async (url) => {
      const t = url.match(/chart\/([^?]+)/)[1];
      calls[t] = (calls[t] || 0) + 1;
      if (t === 'GONE') return { ok: false, status: 404 };
      if (t === 'DOWN') return { ok: false, status: 500 };
      if (t === 'FLAKY' && calls[t] === 1) throw new Error('timeout');
      return { ok: true, status: 200, json: async () => yahooBody(['2026-07-02', 4, 1]) };
    };
    const { splits, failed } = await fetchSplits(['GONE', 'DOWN', 'FLAKY'], { fetchImpl, sleep: async () => {} });
    expect(splits.get('GONE')).toEqual([]);
    expect(splits.get('FLAKY')).toHaveLength(1);
    expect(failed).toEqual(['DOWN']);
  });

  it('확인해 둔 기록과 Yahoo 가 며칠 다르게 같은 사건을 적어도 한 번만 적용한다', () => {
    const steps = priceSteps([snap('g', [P(CRWD, 400, 250)], [P(CRWD, 100, 760)])]);
    const { table } = buildSplitTable(steps, { tickerOf: () => 'CRWD', yahoo: new Map([['CRWD', [{ date: '2026-07-01', ratio: [4, 1] }]]]) });
    expect(table.get(CRWD)).toHaveLength(1);
  });

  it('기록이 실제 단가와 크게 어긋나면(티커가 다른 회사로 넘어간 경우 등) 적용하지 않는다', () => {
    const steps = priceSteps([snap('g', [P('A', 100, 100)], [P('A', 100, 100)])]);
    const { table, rejected } = buildSplitTable(steps, { tickerOf: () => 'A', yahoo: new Map([['A', [{ date: '2026-08-01', ratio: [1, 20] }]]]) });
    expect(table.size).toBe(0);
    expect(rejected).toHaveLength(1);
  });

  it('3:2 기록은 단가까지 맞을 때만: 스타이펠은 적용, 분사 조정인 아납티스바이오는 적용하지 않는다', () => {
    const yahoo = new Map([['SF', [{ date: '2026-08-01', ratio: [3, 2] }]], ['ANAB', [{ date: '2026-08-01', ratio: [3, 2] }]]]);
    const steps = priceSteps([snap('g', [P('SF', 150, 59), P('ANAB', 45, 67.5)], [P('SF', 100, 100), P('ANAB', 100, 55.46)])]);
    const { table, rejected } = buildSplitTable(steps, { tickerOf: (c) => c, yahoo });
    expect([...table.keys()]).toEqual(['SF']);
    expect(rejected.map((r) => r.cusip)).toEqual(['ANAB']);
  });

  it('적어 둔 비율은 모두 정수 비율이고 날짜 형식이 맞다', () => {
    for (const list of Object.values(KNOWN_SPLITS)) {
      for (const s of list) {
        expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(cleanRatio(...s.ratio)).toEqual(s.ratio);
      }
    }
  });
});

describe('기록 없는 분할 의심', () => {
  it('세 곳 이상이 같은 정수배로 늘고 단가가 그만큼 내렸으면 알리기만 한다', () => {
    const g = (id, n) => snap(id, [P('A', n * 5, 21)], [P('A', n, 100)]);
    expect(findSuspects(priceSteps([g('a', 10), g('b', 200), g('c', 33)]))).toMatchObject([{ cusip: 'A', period: Q[0], holders: 3 }]);
  });
  it('3:2 도 알아본다', () => {
    const g = (id, n) => snap(id, [P('A', n * 1.5, 67)], [P('A', n, 100)]);
    expect(findSuspects(priceSteps([g('a', 10), g('b', 200), g('c', 34)]))).toHaveLength(1);
  });
  it('주가만 내렸거나 한 곳만 두 배로 산 것은 의심하지 않는다', () => {
    expect(findSuspects(priceSteps([snap('a', [P('A', 10, 40)], [P('A', 10, 100)]), snap('b', [P('B', 200, 50)], [P('B', 100, 100)])]))).toEqual([]);
  });
});

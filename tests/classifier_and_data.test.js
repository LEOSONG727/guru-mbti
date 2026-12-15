import { describe, it, expect } from 'vitest';
import { computeMbtiMetrics, classifyGuru } from '../src/lib/mbtiClassifier.js';
import { planClassification } from '../scripts/classify_gurus.js';
import { buildFallbackDataset } from '../src/lib/fallbackDataset.js';
import { finalizeDataset, loadGuruDataset } from '../src/lib/dataSource.js';
import { parseHash, parseRoute, buildPath, legacyHashToPath } from '../src/lib/router.js';
import { GURUS_LIST } from '../src/data/gurusList.js';
import { GURU_REPORTS } from '../src/data/guruReports.js';
import { TYPES } from '../src/data/mbtiData.js';

describe('MBTI 분류기 (4축 근거 수치)', () => {
  it('테크 집중 포트폴리오 → FTGS', () => {
    const m = computeMbtiMetrics([
      { ticker: 'NVDA', weight: 30 },
      { ticker: 'TSLA', weight: 25 },
      { ticker: 'PLTR', weight: 20 },
      { ticker: 'KO', weight: 25 },
    ]);
    expect(m).toMatchObject({ holdingsCount: 4, top5Weight: 100, techRatio: 0.75, axes: { MF: 'F', TC: 'T', GV: 'G', SA: 'S' }, code: 'FTGS' });
  });

  it('분산·매크로·ETF → M?V A, 청산 행(weight 0)은 제외', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ ticker: `X${i}`, weight: 2 }));
    rows.push({ ticker: 'SPY', weight: 10 }, { ticker: 'IVV', weight: 10 }, { ticker: 'GONE', weight: 0 });
    const m = computeMbtiMetrics(rows);
    expect(m.holdingsCount).toBe(32);
    expect(m.etfCount).toBe(2);
    expect(m.axes.MF).toBe('M');
    expect(m.axes.SA).toBe('A');
  });

  it('옵션(PUT/CALL) 포지션은 성향 계산에서 제외 (버리 풋옵션 회귀 테스트)', () => {
    const m = computeMbtiMetrics([
      { ticker: 'MOH', weight: 30, positionType: 'STOCK' },
      { ticker: 'PLTR', weight: 66, positionType: 'PUT' },
      { ticker: 'NVDA', weight: 20, position_type: 'PUT' },
    ]);
    expect(m).toMatchObject({ holdingsCount: 1, top5Weight: 30, techRatio: 0 });
  });

  it('수동 큐레이션이 우선, 데이터 없으면 default', () => {
    expect(classifyGuru('warren-buffett', [{ ticker: 'NVDA', weight: 100 }])).toMatchObject({ code: 'FCVS', source: 'manual' });
    expect(classifyGuru('nobody', [])).toMatchObject({ code: 'FCVS', source: 'default' });
  });

  it('분류 결과는 항상 앱의 16개 유형 중 하나', () => {
    for (const code of ['FCVS', 'MTGA', computeMbtiMetrics([{ ticker: 'SPY', weight: 50 }, { ticker: 'QQQ', weight: 50 }]).code]) {
      expect(TYPES[code], code).toBeTruthy();
    }
  });

  it('planClassification: 변경 필요한 구루만, 보유 없으면 기존값 유지', () => {
    const changes = planClassification(
      [
        { id: 'warren-buffett', mbti_type: 'FCVS' },
        { id: 'new-guy', mbti_type: 'FCVS' },
        { id: 'empty', mbti_type: 'MTGA' },
      ],
      [{ guru_id: 'new-guy', ticker: 'NVDA', weight: 60 }, { guru_id: 'new-guy', ticker: 'MSFT', weight: 40 }],
    );
    expect(changes.map((c) => [c.id, c.to])).toEqual([['new-guy', 'FTGS']]);
  });
});

describe('데이터 소스', () => {
  it('fallback 은 실제 종목이 명시된 정적 리포트만 사용 (가짜 포트폴리오 생성 금지)', () => {
    const { gurus, holdings } = buildFallbackDataset(GURUS_LIST, GURU_REPORTS);
    expect(gurus.length).toBeGreaterThan(5);
    const ids = new Set(gurus.map((g) => g.id));
    expect(holdings.every((h) => ids.has(h.guruId))).toBe(true);
    const buffettAapl = holdings.find((h) => h.guruId === 'warren-buffett' && h.ticker === 'AAPL');
    expect(buffettAapl).toMatchObject({ kind: 'reduce', pct: 35 });
  });

  it('Supabase 미설정 → fallback + 명확한 에러 메시지', async () => {
    const d = await loadGuruDataset({ client: null, configured: false });
    expect(d).toMatchObject({ status: 'ready', source: 'fallback' });
    expect(d.error).toMatch(/VITE_SUPABASE_URL/);
  });

  it('Supabase 쿼리 실패 → fallback + 원인 노출', async () => {
    const fail = { order: () => ({ range: async () => ({ data: null, error: { message: 'JWT expired' } }) }) };
    const client = { from: () => ({ select: () => ({ ...fail, eq: () => fail }) }) };
    const d = await loadGuruDataset({ client, configured: true });
    expect(d.source).toBe('fallback');
    expect(d.error).toMatch(/JWT expired/);
  });

  it('Supabase 정상 → live 데이터셋 (페이지네이션 포함)', async () => {
    const tables = {
      gurus: [{ id: 'a', name_en: 'A', name_kr: '에이', firm_name: 'F', mbti_type: 'FCVS', quarter: '2025-Q3' }],
      guru_portfolios: Array.from({ length: 1500 }, (_, i) => ({
        id: i, guru_id: 'a', ticker: i === 0 ? 'NVDA' : `T${i}`, company_name: 'x', weight: 0.06, change_type: i === 0 ? '신규' : '유지',
      })),
      sync_runs: [{ finished_at: '2025-11-17T00:10:00Z', quarter: '2025-Q3' }],
    };
    const eqCalls = [];
    const client = {
      from: (t) => {
        const q = {
          select: () => q, order: () => q, eq: (c, v) => (eqCalls.push([t, c, v]), q), limit: async () => ({ data: tables[t], error: null }),
          range: async (from, to) => ({ data: tables[t].slice(from, to + 1), error: null }),
        };
        return q;
      },
    };
    const d = await loadGuruDataset({ client, configured: true });
    expect(d.source).toBe('live');
    expect(d.holdings).toHaveLength(1500);
    expect(d.quarter).toBe('2025-Q3');
    expect(d.lastSyncedAt).toBe('2025-11-17T00:10:00Z');
    expect(d.stocks.find((s) => s.ticker === 'NVDA').newCount).toBe(1);
    // v7: 보유 행은 SEC 공식 공시만 서버에서 걸러 받는다 (옛 Dataroma 행은 내려받지 않음)
    expect(eqCalls).toContainEqual(['guru_portfolios', 'source', 'sec']);
  });

  it('finalizeDataset: 보유 종목 없는 구루는 목록에서 제외', () => {
    const d = finalizeDataset({ gurus: [{ id: 'a' }, { id: 'b' }], holdings: [{ guruId: 'a', ticker: 'KO', weight: 1, kind: 'hold' }] }, 'live');
    expect(d.gurus.map((g) => g.id)).toEqual(['a']);
    expect(d.allGurus).toHaveLength(2);
  });
});

describe('라우터 (v10 실제 경로 + 옛 해시 주소 호환)', () => {
  it('parse / build 왕복', () => {
    expect(parseHash('')).toMatchObject({ name: 'home', params: [] });
    expect(parseHash('#/guru/nps/stock/NVDA')).toMatchObject({ name: 'guru', params: ['nps', 'stock', 'NVDA'] });
    expect(parseHash('#/guru/warren-buffett')).toMatchObject({ name: 'guru', params: ['warren-buffett'] });
    expect(parseHash('#/search?q=%EC%97%94%EB%B9%84%EB%94%94%EC%95%84')).toMatchObject({ name: 'search', query: { q: '엔비디아' } });
    expect(buildPath('stock', ['BRK.B'])).toBe('/stock/BRK.B');
    expect(buildPath('search', [], { q: '' })).toBe('/search');
    expect(buildPath('home')).toBe('/');
    expect(buildPath('search', [], { q: '엔비디아' })).toBe('/search?q=%EC%97%94%EB%B9%84%EB%94%94%EC%95%84');
    expect(parseRoute('/', '')).toMatchObject({ name: 'home', params: [], path: '/' });
    expect(parseRoute('/guru/nps/stock/BRK.B', '')).toMatchObject({ name: 'guru', params: ['nps', 'stock', 'BRK.B'], path: '/guru/nps/stock/BRK.B' });
    expect(parseRoute('/search', '?q=%EC%97%94%EB%B9%84%EB%94%94%EC%95%84')).toMatchObject({ name: 'search', query: { q: '엔비디아' } });
    expect(parseRoute('/guru/warren-buffett/', '')).toMatchObject({ name: 'guru', params: ['warren-buffett'], path: '/guru/warren-buffett' });
  });
  it('옛 해시 링크는 같은 실제 주소로 바꾸고, 로그인 콜백 해시는 건드리지 않는다', () => {
    expect(legacyHashToPath('#/guru/warren-buffett')).toBe('/guru/warren-buffett');
    expect(legacyHashToPath('#/search?q=NVDA')).toBe('/search?q=NVDA');
    expect(legacyHashToPath('#/unsubscribe?t=abc')).toBe('/unsubscribe?t=abc');
    expect(legacyHashToPath('#/')).toBe('/');
    expect(legacyHashToPath('#access_token=xyz&type=bearer')).toBeNull();
    expect(legacyHashToPath('')).toBeNull();
  });
});

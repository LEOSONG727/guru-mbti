// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SEC_GURUS, verifySecName } from '../scripts/sec_gurus_cik.js';
import { capSnapshot } from '../scripts/lib/sec/sync_sec_core.js';
import { GURU_STYLES, STYLE_FILTERS, ACTION_FILTERS, isBroadQuantOrIndex } from '../src/data/guruStyles.js';
import { CHARACTER_IDS, characterGrid, gridSignature, colorCount, characterTitle, hasCharacter } from '../src/data/pixelCharacters.js';
import { GuruPixelCharacter } from '../src/components/GuruPixelCharacters.jsx';
import { matchesStyle, matchesAction, filterDex, buildActionFeed, latestFilings, inConsensus, sortGurus } from '../src/lib/filters.js';
import { buildRanking, RANKING_TABS, newBuySummary } from '../src/lib/rankings.js';
import { consensusHoldings } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { GuruDexGrid } from '../src/components/GuruDex.jsx';
import { RankingView } from '../src/components/RankingView.jsx';

afterEach(cleanup);

// ── 1. 신규 기관 CIK · 기관명 ─────────────────────────────────
// 2026-12-12 SEC submissions API(data.sec.gov/submissions/CIK##########.json) 의 실제 name
const VERIFIED_SEC_NAMES = {
  'saudi-pif': ['0001767640', 'PUBLIC INVESTMENT FUND'],
  temasek: ['0001021944', 'Temasek Holdings (Private) Ltd'],
  'harvard-management': ['0001082621', 'HARVARD MANAGEMENT CO INC'],
  'swiss-national-bank': ['0001582202', 'Swiss National Bank'],
  renaissance: ['0001037389', 'RENAISSANCE TECHNOLOGIES LLC'],
  citadel: ['0001423053', 'CITADEL ADVISORS LLC'],
  point72: ['0001603466', 'Point72 Asset Management, L.P.'],
  'two-sigma': ['0001179392', 'TWO SIGMA INVESTMENTS, LP'],
  millennium: ['0001273087', 'MILLENNIUM MANAGEMENT LLC'],
  'baillie-gifford': ['0001088875', 'BAILLIE GIFFORD & CO'],
  'situational-awareness': ['0002045724', 'Situational Awareness LP'],
  dragoneer: ['0001602189', 'Dragoneer Investment Group, LLC'],
  'dell-foundation': ['0001599858', 'Michael & Susan Dell Foundation'],
  // 2026-12-17 EDGAR 13F-HR 공시의 기관명
  kic: ['0001441689', 'Korea Investment CORP'],
};

describe('v6 신규 기관 (SEC 검증)', () => {
  it('검증된 기관이 모두 등록되고 CIK 가 SEC 확인값과 같다', () => {
    for (const [id, [cik, secName]] of Object.entries(VERIFIED_SEC_NAMES)) {
      const g = SEC_GURUS.find((x) => x.id === id);
      expect(g, id).toBeTruthy();
      expect(g.cik, id).toBe(cik);
      expect(verifySecName(secName, g.secNameIncludes).ok, `${id}: ${secName}`).toBe(true);
    }
  });

  it('전체 목록: CIK 10자리 · id/CIK 중복 없음 · 47곳', () => {
    expect(SEC_GURUS).toHaveLength(47);
    expect(new Set(SEC_GURUS.map((g) => g.id)).size).toBe(47);
    expect(new Set(SEC_GURUS.map((g) => g.cik)).size).toBe(47);
    for (const g of SEC_GURUS) expect(g.cik, g.id).toMatch(/^\d{10}$/);
  });

  it('다른 기관명은 키워드 검증에서 걸러진다 (잘못된 CIK 방지)', () => {
    expect(verifySecName('CITADEL SECURITIES LLC', ['CITADEL ADVISORS']).ok).toBe(false);
    expect(verifySecName('TWO SIGMA ADVISERS, LP', ['TWO SIGMA INVESTMENTS']).ok).toBe(false);
  });

  it('초대형 퀀트·인덱스 플래그가 수집 설정과 프런트 성향 표에서 일치하고, 저장 행 수 상한을 가진다', () => {
    for (const g of SEC_GURUS) {
      expect(GURU_STYLES[g.id], `${g.id} 성향 태그 누락`).toBeTruthy();
      expect(Boolean(g.isBroadQuantOrIndex), g.id).toBe(isBroadQuantOrIndex(g));
      if (g.isBroadQuantOrIndex) expect(g.holdingsCap, g.id).toBeGreaterThan(0);
    }
    expect(SEC_GURUS.filter((g) => g.isBroadQuantOrIndex).map((g) => g.id).sort()).toEqual(['citadel', 'millennium', 'point72', 'renaissance', 'swiss-national-bank', 'two-sigma']);
  });
});

describe('초대형 기관 저장 상한 (capSnapshot)', () => {
  const pos = (key, value) => ({ key, cusip: key, positionType: 'STOCK', value, shares: value });
  const curr = { positions: [pos('A', 500), pos('B', 400), pos('C', 300), pos('D', 10)] };
  const prev = { positions: [pos('A', 450), pos('Z', 900), pos('C', 20), pos('Y', 5)] };
  const rows = ['A', 'B', 'C', 'D', 'Z', 'Y'].map((key) => ({ key }));
  const snap = { curr, prev, rows, top5: 99.5, fullHoldingsCount: 4, history: { quarterRows: rows.map((r) => ({ ...r, period: 'p' })), metrics: new Map() } };

  it('이번 분기 상위 N + 직전 상위 N 중 전량 매도만 남기고, 전체 지표는 유지한다', () => {
    const capped = capSnapshot(snap, 2);
    expect(capped.rows.map((r) => r.key).sort()).toEqual(['A', 'B', 'Z']);
    expect(capped.history.quarterRows.map((r) => r.key).sort()).toEqual(['A', 'B', 'Z']);
    expect(capped.top5).toBe(99.5);
    expect(capped.fullHoldingsCount).toBe(4);
    expect(capped.capped).toEqual({ cap: 2, kept: 3 });
  });
});

// ── 공통 픽스처 ──────────────────────────────────────────────
const G = (id, o = {}) => ({
  id,
  nameKr: o.nameKr || id,
  nameEn: id,
  firmName: `${id} firm`,
  category: o.category || 'guru',
  filingDate: o.filingDate ?? '2026-11-14',
  periodOfReport: o.period || '2026-09-30',
  portfolioValueUsd: o.value ?? 1e9,
  prevPortfolioValueUsd: o.prev ?? 1e9,
  top5Weight: o.top5 ?? 40,
  isStale: Boolean(o.stale),
  filingUrl: 'https://www.sec.gov/x',
});
const H = (guruId, ticker, kind, o = {}) => ({
  guruId,
  ticker,
  companyName: ticker,
  weight: o.weight ?? (kind === 'sell' ? 0 : 5),
  valueUsd: o.value ?? 5e7,
  prevValueUsd: o.prevValue ?? (kind === 'new' ? 0 : 4e7),
  kind,
  pct: null,
  positionType: o.type || 'STOCK',
  source: 'sec',
  syncedAt: 's1',
});

function fixture() {
  const gurus = [
    G('warren-buffett', { nameKr: '워런 버핏', value: 3e11, prev: 2.8e11, top5: 70, filingDate: '2026-11-14' }),
    G('nps', { nameKr: '국민연금', category: 'institution', value: 1.1e11, prev: 1.2e11, top5: 22, filingDate: '2026-11-13' }),
    G('saudi-pif', { nameKr: 'PIF', category: 'institution', value: 2e10, prev: 1e10, top5: 90, filingDate: '2026-11-16' }),
    G('citadel', { nameKr: '시타델', value: 5e11, prev: 5.5e11, top5: 8, filingDate: '2026-11-12' }),
    G('cathie-wood', { nameKr: '캐시 우드', value: 1.4e10, prev: 1.3e10, top5: 38, filingDate: '2026-11-10' }),
    G('bill-ackman', { nameKr: '빌 애크먼', value: 1.2e10, prev: null, top5: 80, filingDate: '2026-05-10', period: '2026-03-31', stale: true }),
  ];
  const holdings = [
    H('warren-buffett', 'AAPL', 'reduce', { weight: 20, prevValue: 7e10 }),
    H('warren-buffett', 'OXY', 'add'),
    H('warren-buffett', 'UNH', 'new', { weight: 1 }),
    H('warren-buffett', 'KO', 'hold'),
    H('warren-buffett', 'VZ', 'sell', { prevValue: 1e9 }),
    H('nps', 'NVDA', 'add'),
    H('nps', 'AAPL', 'hold'),
    H('saudi-pif', 'UBER', 'hold'),
    H('saudi-pif', 'LCID', 'new'),
    H('citadel', 'NVDA', 'new'),
    H('citadel', 'AAPL', 'new'),
    H('cathie-wood', 'TSLA', 'hold'),
    H('cathie-wood', 'NVDA', 'new', { type: 'CALL' }),
    H('bill-ackman', 'CMG', 'hold'),
  ];
  return finalizeDataset({ gurus, holdings }, 'live');
}

// ── 2. 픽셀 캐릭터 ──────────────────────────────────────────
describe('24×24 커스텀 픽셀 캐릭터', () => {
  it('SEC 목록의 모든 구루·기관(실사 9명 fallback 포함)이 전용 캐릭터를 가진다', () => {
    for (const g of SEC_GURUS) expect(hasCharacter(g.id), g.id).toBe(true);
    expect(CHARACTER_IDS).toHaveLength(47);
  });

  it('전원 고유 렌더링 — 같은 성향 컬러로 그려도 픽셀 격자가 서로 겹치지 않는다', () => {
    const sigs = CHARACTER_IDS.map((id) => gridSignature(characterGrid(id, '#2563EB')));
    expect(new Set(sigs).size).toBe(CHARACTER_IDS.length);
    expect(new Set(CHARACTER_IDS.map(characterTitle)).size).toBe(CHARACTER_IDS.length);
  });

  it('기본 도형이 아닌 멀티컬러: 24×24, 5색 이상, #18181B 아웃라인 포함', () => {
    for (const id of CHARACTER_IDS) {
      const grid = characterGrid(id, '#D97706');
      expect(grid).toHaveLength(24);
      expect(grid.every((r) => r.length === 24)).toBe(true);
      expect(colorCount(grid), id).toBeGreaterThanOrEqual(5);
      expect(grid.flat().includes('#18181B'), id).toBe(true);
    }
  });

  it('성향 컬러 포인트가 실제 픽셀에 반영된다', () => {
    expect(characterGrid('cathie-wood', '#2563EB').flat()).toContain('#2563EB');
    expect(characterGrid('cathie-wood', '#E11D48').flat()).toContain('#E11D48');
  });

  it('SVG 는 crispEdges 로 렌더링된다', () => {
    render(<GuruPixelCharacter id="nps" color="#D97706" title="국민연금" />);
    const svg = screen.getByRole('img', { name: '국민연금' });
    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.querySelectorAll('rect').length).toBeGreaterThan(40);
  });
});

// ── 3. 컨센서스 순도 ─────────────────────────────────────────
describe('거장 확신 매수 컨센서스 (초대형 퀀트 분리)', () => {
  const data = fixture();
  it('기본 집계에서 시타델 같은 초대형 퀀트·기관·stale 은 빠진다', () => {
    const ids = new Set(consensusHoldings(data.holdings, data.gurusById).map((h) => h.guruId));
    expect([...ids].sort()).toEqual(['cathie-wood', 'warren-buffett']);
  });
  it('토글을 켜면 초대형 퀀트만 추가된다 (기관은 여전히 제외)', () => {
    const ids = new Set(consensusHoldings(data.holdings, data.gurusById, { includeBroad: true }).map((h) => h.guruId));
    expect([...ids].sort()).toEqual(['cathie-wood', 'citadel', 'warren-buffett']);
    expect(inConsensus(data.gurusById.citadel)).toBe(false);
    expect(inConsensus(data.gurusById.citadel, { includeBroad: true })).toBe(true);
  });
  it('NVDA 신규 매수: 기본 0명(시타델 제외) → 토글 시 1명', () => {
    const nvda = (list) => list.find((s) => s.ticker === 'NVDA');
    expect(nvda(data.consensusStocks)?.newCount || 0).toBe(0);
    expect(nvda(data.consensusStocksWithBroad).newCount).toBe(1);
    expect(data.broadCount).toBe(1);
  });
});

// ── 4. 성향 × 액션 중첩 필터 ─────────────────────────────────
describe('성향 × 이번 분기 액션 중첩 필터', () => {
  const data = fixture();
  it('성향 11종 · 액션 6종', () => {
    expect(STYLE_FILTERS.map((s) => s.label)).toEqual(['전체', '최신 제출', '인기 기관', '거장 투자자', '가치 투자자', '초집중 투자자', '기술·AI 투자자', '행동주의', '연기금·국부펀드', '퀀트·헤지펀드', '패밀리 오피스']);
    expect(ACTION_FILTERS.map((a) => a.key)).toEqual(['all', 'action', 'buy', 'new', 'sell', 'sold']);
  });

  it('HOLD 는 액션 필터에서 항상 빠지고, 옵션은 현물 액션 필터에 들어가지 않는다', () => {
    const hold = H('x', 'KO', 'hold');
    for (const a of ['action', 'buy', 'new', 'sell', 'sold']) expect(matchesAction(hold, a), a).toBe(false);
    expect(matchesAction(hold, 'all')).toBe(true);
    expect(matchesAction(H('x', 'NVDA', 'new', { type: 'CALL' }), 'new')).toBe(false);
    expect(matchesAction(H('x', 'VZ', 'sell'), 'sell')).toBe(true);
    expect(matchesAction(H('x', 'AAPL', 'reduce'), 'sold')).toBe(false);
  });

  it('초집중(Top5 ≥ 55%) · 최신 제출(최신 분기만) · 태그 성향', () => {
    expect(matchesStyle(data.gurusById['warren-buffett'], 'concentrated')).toBe(true);
    expect(matchesStyle(data.gurusById.nps, 'concentrated')).toBe(false);
    expect(matchesStyle(data.gurusById['bill-ackman'], 'latest', { latestPeriod: data.latestPeriod })).toBe(false);
    expect(matchesStyle(data.gurusById.citadel, 'hedge')).toBe(true);
    expect(matchesStyle(data.gurusById['saudi-pif'], 'sovereign')).toBe(true);
  });

  it('교집합: 연기금·국부펀드 × 신규 매수 → PIF 만, 카드 종목도 신규만', () => {
    const r = filterDex(data, { style: 'sovereign', action: 'new' });
    expect(r.map((x) => x.guru.id)).toEqual(['saudi-pif']);
    expect(r[0].holdings.map((h) => h.ticker)).toEqual(['LCID']);
  });

  it('교집합: 가치 투자자 × 매도만 → 버핏의 축소·청산 2건', () => {
    const r = filterDex(data, { style: 'value', action: 'sell' });
    expect(r.map((x) => x.guru.id)).toEqual(['warren-buffett']);
    expect(r[0].holdings.map((h) => h.ticker).sort()).toEqual(['AAPL', 'VZ']);
  });

  it('stale(오래된 공시) 구루의 매매는 "이번 분기 액션" 에서 빠진다', () => {
    const d = fixture();
    d.holdingsByGuru['bill-ackman'] = [H('bill-ackman', 'HHH', 'new')];
    expect(filterDex(d, { style: 'all', action: 'new' }).some((x) => x.guru.id === 'bill-ackman')).toBe(false);
    expect(buildActionFeed(d, { action: 'new' }).some((x) => x.guru.id === 'bill-ackman')).toBe(false);
    expect(filterDex(d, { style: 'all', action: 'all' }).some((x) => x.guru.id === 'bill-ackman')).toBe(true);
  });

  it('빈 결과: 행동주의 × 신규 매수 → 0곳', () => {
    expect(filterDex(data, { style: 'activist', action: 'new' })).toEqual([]);
  });

  it('최신 제출 순 정렬이 기본', () => {
    expect(filterDex(data).map((x) => x.guru.id).slice(0, 3)).toEqual(['saudi-pif', 'warren-buffett', 'nps']);
    expect(latestFilings(data.gurus, 3).map((g) => g.id)).toEqual(['saudi-pif', 'warren-buffett', 'nps']);
    expect(sortGurus(data.gurus, 'value')[0].id).toBe('citadel');
  });

  it('액션 피드: HOLD 제외 · 성향 교집합 · 비중 변화 큰 순', () => {
    const all = buildActionFeed(data, { style: 'all', action: 'all' });
    expect(all.some((x) => x.kind === 'hold')).toBe(false);
    expect(all.every((x) => (x.holding.positionType || 'STOCK') === 'STOCK')).toBe(true);
    const sovereignNew = buildActionFeed(data, { style: 'sovereign', action: 'new' });
    expect(sovereignNew.map((x) => `${x.guru.id}:${x.ticker}`)).toEqual(['saudi-pif:LCID']);
    const byDelta = buildActionFeed(data, { style: 'value', action: 'action', sort: 'delta' });
    expect(byDelta[0].ticker).toBe('AAPL'); // 25% → 20% (-5%p)
    expect(byDelta[0].weightDelta).toBeCloseTo(-5, 1);
  });
});

// ── 5. 랭킹 ──────────────────────────────────────────────────
describe('RANKING 5개 탭 정렬', () => {
  const data = fixture();
  const ids = (tab, o) => buildRanking(data, tab, o).map((r) => r.guru.id);
  it('6개 탭', () => expect(RANKING_TABS.map((t) => t.key)).toEqual(['aum', 'latest', 'growth', 'concentration', 'newbuys', 'return1y']));
  it('최신 공시 순', () => expect(ids('latest')).toEqual(['saudi-pif', 'warren-buffett', 'nps', 'citadel', 'cathie-wood', 'bill-ackman']));
  it('운용 규모 TOP + QoQ', () => {
    const r = buildRanking(data, 'aum');
    expect(r.map((x) => x.guru.id)).toEqual(['citadel', 'warren-buffett', 'nps', 'saudi-pif', 'cathie-wood', 'bill-ackman']);
    expect(r[0].qoq).toBeCloseTo(-9.1, 1);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('분기 성장률 TOP (stale·직전값 없음 제외)', () => expect(ids('growth')).toEqual(['saudi-pif', 'cathie-wood', 'warren-buffett', 'nps', 'citadel']));
  it('초집중 몰빵 TOP', () => expect(ids('concentration')).toEqual(['saudi-pif', 'bill-ackman', 'warren-buffett', 'cathie-wood', 'nps', 'citadel']));
  it('신규 매수 활발 TOP + 대표 신규 티커 2개', () => {
    const r = buildRanking(data, 'newbuys');
    expect(r.map((x) => x.guru.id)).toEqual(['citadel', 'saudi-pif', 'warren-buffett']);
    expect(r[0].newBuys).toEqual({ count: 2, tickers: ['NVDA', 'AAPL'] });
    expect(newBuySummary([H('x', 'NVDA', 'new', { type: 'CALL' })]).count).toBe(0);
  });
  it('성향 칩 중첩: 연기금·국부펀드 × 운용 규모', () => expect(ids('aum', { style: 'sovereign' })).toEqual(['nps', 'saudi-pif']));
});

// ── 6. UI ────────────────────────────────────────────────────
describe('UI: 도감 필터 · 랭킹', () => {
  it('성향 칩 → 한 줄 설명 · 조합 배지 · 빈 결과 안내 · 필터 초기화', () => {
    render(<GuruDexGrid data={fixture()} />);
    fireEvent.click(screen.getByRole('button', { name: '행동주의' }));
    expect(screen.getByTestId('style-desc').textContent).toContain('경영 개선');
    fireEvent.click(screen.getByRole('button', { name: '신규 매수(NEW)' }));
    expect(screen.getByTestId('combo-badge').textContent).toBe('행동주의 × 신규 매수 · 0곳');
    expect(screen.getByTestId('dex-empty')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /필터 초기화/ }));
    expect(screen.getByTestId('combo-badge').textContent).toContain('전체 × 전체 액션');
  });

  it('연기금·국부펀드 × 신규 매수 → 카드 1장, 카드 안 리스트도 신규 매수만', () => {
    render(<GuruDexGrid data={fixture()} />);
    fireEvent.click(screen.getByRole('button', { name: '연기금·국부펀드' }));
    fireEvent.click(screen.getByRole('button', { name: '신규 매수(NEW)' }));
    expect(screen.getAllByTestId('dex-card')).toHaveLength(1);
    expect(screen.getByTestId('card-action-filter').textContent).toContain('1건');
  });

  it('액션 모아보기 뷰 전환', () => {
    render(<GuruDexGrid data={fixture()} />);
    fireEvent.click(screen.getByRole('button', { name: '액션 모아보기' }));
    expect(screen.getByTestId('action-feed')).toBeTruthy();
    expect(screen.getByTestId('combo-badge').textContent).toBe('전체 × 액션만 · 8건'); // 버핏 4 + 국민연금 1 + PIF 1 + 시타델 2 (HOLD·옵션 제외)
  });

  it('랭킹 페이지: 운용 규모 탭이 기본, 탭 전환 시 순위가 바뀐다', () => {
    render(<RankingView data={fixture()} />);
    expect(RANKING_TABS[0].key).toBe('aum');
    expect(screen.getByRole('tab', { name: /운용 규모 TOP/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByTestId('ranking-row')[0].textContent).toContain('시타델');
    fireEvent.click(screen.getByRole('tab', { name: /최신 공시 순/ }));
    expect(screen.getAllByTestId('ranking-row')[0].textContent).toContain('PIF');
    expect(screen.getByLabelText('1위 GOLD 메달')).toBeTruthy();
    expect(screen.getByTestId('ranking-trophy').getAttribute('src')).toBe('/portraits/bonus-ranking-trophy.png');
  });
});

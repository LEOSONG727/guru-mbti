// @vitest-environment jsdom
// v7 최종 폴리싱: 구 데이터 제거 · 상위 5종목 집중도 · 매수/매도 수 일치 · MBTI 리포트 · 아바타 스택
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';
import { TYPES } from '../src/data/mbtiData.js';
import { LOCAL_PORTRAIT_IDS } from '../src/data/guruPortraits.js';
import { ROLE_MODEL, oppositeCode, axisStats, insightsFor, similarGurus, quarterPicks, roleModelFor, oppositeGuruFor, AXES } from '../src/lib/mbtiReport.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { ArcadeReport } from '../src/components/MbtiReport.jsx';
import { AvatarStack } from '../src/components/AvatarStack.jsx';
import { GuruDexGrid, GuruDexCard, SegmentGauge, CONCENTRATION_HELP } from '../src/components/GuruDex.jsx';

afterEach(cleanup);

const G = (id, mbti, o = {}) => ({
  id,
  nameKr: o.nameKr || id,
  nameEn: id,
  firmName: `${id} firm`,
  mbtiType: mbti,
  category: o.category || 'guru',
  filingDate: '2026-11-14',
  periodOfReport: '2026-09-30',
  portfolioValueUsd: o.value ?? 1e9,
  prevPortfolioValueUsd: 1e9,
  top5Weight: o.top5 ?? 40,
  isStale: Boolean(o.stale),
});
const H = (guruId, ticker, kind, o = {}) => ({
  guruId,
  ticker,
  companyName: ticker,
  weight: o.weight ?? (kind === 'sell' ? 0 : 5),
  valueUsd: 5e7,
  prevValueUsd: kind === 'new' ? 0 : 4e7,
  kind,
  pct: null,
  positionType: o.type || 'STOCK',
  source: o.source || 'sec',
  syncedAt: 's1',
});

function fixture() {
  const gurus = [
    G('warren-buffett', 'FCVS', { nameKr: '워런 버핏', value: 3e11 }),
    G('li-lu', 'FCVS', { nameKr: '리 루' }),
    G('michael-burry', 'FCVS', { nameKr: '마이클 버리', stale: true }),
    G('chuck-akre', 'FCVA', { nameKr: '척 아크레' }),
    G('cathie-wood', 'FTGS', { nameKr: '캐시 우드' }),
    G('nps', 'FTGA', { nameKr: '국민연금', category: 'institution' }),
    G('old-dataroma', 'FCVS', { nameKr: '옛 구루' }),
  ];
  const holdings = [
    H('warren-buffett', 'OXY', 'add'),
    H('warren-buffett', 'UNH', 'new'),
    H('warren-buffett', 'AAPL', 'reduce'),
    H('warren-buffett', 'KO', 'hold'),
    H('li-lu', 'UNH', 'add'),
    H('li-lu', 'GOOGL', 'hold'),
    H('li-lu', 'NVDA', 'new', { type: 'CALL' }),
    H('michael-burry', 'MOH', 'new'),
    H('chuck-akre', 'V', 'new'),
    H('cathie-wood', 'TSLA', 'add'),
    H('nps', 'NVDA', 'add'),
    H('old-dataroma', 'XYZ', 'new', { source: 'dataroma' }),
  ];
  return finalizeDataset({ gurus, holdings }, 'live');
}

// ── 1. 구 데이터 완전 제거 ────────────────────────────────────
describe('구 데이터(Dataroma) 완전 제거', () => {
  it('데이터셋에 옛 구루·행이 없고, 도감 어디에도 "구 데이터" 토글이 없다', () => {
    const d = fixture();
    expect(d.gurusById['old-dataroma']).toBeUndefined();
    expect(d.stocks.some((s) => s.ticker === 'XYZ')).toBe(false);
    const { container } = render(<GuruDexGrid data={d} limit={60} />);
    expect(container.textContent).not.toMatch(/구 데이터|Dataroma/);
    expect(screen.getAllByTestId('dex-card')).toHaveLength(6);
  });
});

// ── 2. 상위 5종목 집중도 · 매수/매도 수 일치 ──────────────────
describe('상위 5종목 집중도 라벨 · 툴팁', () => {
  it('데스크톱 "상위 5종목 집중도" · 모바일 "상위5 집중도" 라벨과 설명 툴팁', () => {
    render(<SegmentGauge value={71.24} color="#15803D" />);
    expect(screen.getByTestId('gauge-label').textContent).toBe('상위 5종목 집중도');
    expect(screen.getByText('상위5 집중도')).toBeTruthy();
    expect(screen.queryByText('TOP5')).toBeNull();
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '상위 5종목 집중도 설명' }));
    expect(screen.getByRole('tooltip').textContent).toBe('전체 포트폴리오 중 가장 큰 5개 종목이 차지하는 비율');
    expect(CONCENTRATION_HELP).toBe('전체 포트폴리오 중 가장 큰 5개 종목이 차지하는 비율');
    expect(screen.getByRole('meter', { name: '상위 5종목 집중도' }).getAttribute('title')).toBe(CONCENTRATION_HELP);
  });

  it('카드 요약 문구와 TOP 3 매수/매도 버튼 숫자가 같고, 옵션은 따로 안내한다', () => {
    const guru = G('michael-burry', 'FCVS', { nameKr: '마이클 버리', top5: 80 });
    const holdings = [
      ...['A', 'B', 'C', 'D'].map((t) => H('michael-burry', t, 'new')),
      ...['E', 'F', 'G', 'H', 'I'].map((t) => H('michael-burry', t, 'sell')),
      H('michael-burry', 'PLTR', 'new', { type: 'PUT' }),
      H('michael-burry', 'NVDA', 'new', { type: 'PUT' }),
      H('michael-burry', 'LULU', 'new', { type: 'CALL' }),
      H('michael-burry', 'PFE', 'add', { type: 'CALL' }),
    ];
    render(<GuruDexCard guru={guru} holdings={holdings} />);
    const card = screen.getByTestId('dex-card');
    expect(card.textContent).toContain('4종목 사고 5종목 팔았어요');
    const [buyTab, sellTab] = within(card).getAllByRole('tab');
    expect(buyTab.textContent).toMatch(/매수\s*4$/);
    expect(sellTab.textContent).toMatch(/매도\s*5$/);
    expect(screen.getByTestId('option-note').textContent).toContain('옵션(콜·풋) 4건 별도 집계');
  });
});

// ── 3. MBTI 리포트 로직 ──────────────────────────────────────
describe('투자 DNA 리포트 로직', () => {
  it('16유형 롤모델이 모두 다른 SEC 46곳 거장이고 초상 PNG 가 있다', () => {
    const codes = Object.keys(TYPES);
    expect(codes).toHaveLength(16);
    const ids = codes.map((c) => ROLE_MODEL[c].id);
    expect(new Set(ids).size).toBe(16);
    const sec = new Set(SEC_GURUS.map((g) => g.id));
    for (const id of ids) {
      expect(sec.has(id), id).toBe(true);
      expect(LOCAL_PORTRAIT_IDS.includes(id), id).toBe(true);
    }
  });

  it('정반대 유형: 4축 모두 뒤집고 두 번 뒤집으면 원래대로', () => {
    expect(oppositeCode('FCVS')).toBe('MTGA');
    for (const c of Object.keys(TYPES)) {
      expect(oppositeCode(oppositeCode(c))).toBe(c);
      expect(TYPES[oppositeCode(c)]).toBeTruthy();
    }
    expect(oppositeGuruFor('FCVS', null).guru.nameKr).toBe('국민연금');
  });

  it('4축 스탯: 사용자 라벨 순서 · 답변 점수 → 퍼센트 · 점수가 없으면 유형 기준 추정', () => {
    expect(AXES.map((a) => `${a.left.label}(${a.left.letter}) vs ${a.right.label}(${a.right.letter})`)).toEqual([
      '거시(M) vs 종목(F)',
      '추세(T) vs 역발상(C)',
      '성장(G) vs 가치(V)',
      '집중(S) vs 분산(A)',
    ]);
    const s = axisStats('FCVS', { M: 1, F: 2, T: 0, C: 3, G: 1, V: 2, S: 3, A: 0 });
    expect(s.map((x) => [x.winnerLabel, x.pct, x.leftPct])).toEqual([
      ['종목', 67, 33],
      ['역발상', 100, 0],
      ['가치', 67, 33],
      ['집중', 100, 100],
    ]);
    expect(s.every((x) => !x.estimated)).toBe(true);
    const est = axisStats('MTGA', {});
    expect(est.every((x) => x.estimated && x.pct === 67)).toBe(true);
    expect(est.map((x) => x.winnerLetter).join('')).toBe('MTGA');
  });

  it('강점 2줄 · 함정 2줄: 가장 뚜렷한 축 기준 + 유형 고유 함정', () => {
    const r = insightsFor('FCVS', { M: 1, F: 2, T: 0, C: 3, G: 1, V: 2, S: 3, A: 0 }, '가치 함정 위험');
    expect(r.dominant).toEqual(['C', 'S']);
    expect(r.strengths).toHaveLength(2);
    expect(r.strengths[0]).toContain('두려워할 때');
    expect(r.pitfalls).toEqual(['가치 함정 위험', expect.stringContaining('떨어지는 칼날')]);
  });

  it('함정이 같은 말을 두 번 하지 않는다 (실화면: 유형 함정 "가치 함정" + 가치 축 함정 "가치 함정" 중복)', () => {
    const r = insightsFor('FCVS', { M: 1, F: 2, T: 1, C: 2, G: 0, V: 3, S: 3, A: 0 }, TYPES.FCVS.weakness);
    expect(r.dominant).toEqual(['V', 'S']);
    expect(r.pitfalls[0]).toBe(TYPES.FCVS.weakness);
    expect(r.pitfalls[1]).not.toContain('가치 함정');
    expect(r.pitfalls[1]).toContain('비중');
  });

  it('이번 분기 픽: 함께 산 거장 수 → 가장 크게 담은 비중 순, 티커 미확인(CUSIP) 종목 제외', () => {
    const d = finalizeDataset(
      {
        gurus: [G('a', 'FCVS'), G('b', 'FCVS')],
        holdings: [H('a', 'SMALLNEW', 'new', { weight: 2 }), H('a', 'BIGADD', 'add', { weight: 80 }), H('b', 'T19377109', 'new', { weight: 50 }), H('a', 'BOTH', 'add', { weight: 1 }), H('b', 'BOTH', 'new', { weight: 1 })],
      },
      'live',
    );
    expect(quarterPicks(d, ['a', 'b']).map((p) => p.ticker)).toEqual(['BOTH', 'BIGADD', 'SMALLNEW']);
  });

  it('닮은 거장: 같은 유형(stale 제외) 먼저 → 부족하면 1축 차이 · 이번 분기 픽은 현물 신규/추가만', () => {
    const d = fixture();
    const sim = similarGurus(d, 'FCVS', 3);
    expect(sim.map((x) => [x.guru.id, x.match])).toEqual([
      ['warren-buffett', 'same'],
      ['li-lu', 'same'],
      ['chuck-akre', 'near'],
    ]);
    expect(sim[2].diffAxis.key).toBe('SA');
    const picks = quarterPicks(d, sim.map((x) => x.guru.id));
    expect(picks.map((p) => p.ticker)).toEqual(['UNH', 'V', 'OXY']); // UNH 2명 매수, NVDA 콜옵션·KO 유지·AAPL 축소 제외
    expect(roleModelFor('FCVS', d).nameKr).toBe('워런 버핏');
  });
});

// ── 3-UI. 결과 리포트 화면 ───────────────────────────────────
describe('결과 리포트 화면', () => {
  it('롤모델 초상 PNG · 4축 스탯 바 · 강점/함정 · 닮은 거장 · 이번 분기 픽 · 반대 성향 거장', () => {
    const d = fixture();
    const result = { code: 'FCVS', scores: { M: 1, F: 2, T: 0, C: 3, G: 1, V: 2, S: 3, A: 0 }, ...TYPES.FCVS };
    render(<ArcadeReport result={result} data={d} />);
    const portrait = screen.getByTestId('role-model-portrait');
    expect(portrait.getAttribute('src')).toBe('/portraits/warren-buffett.png');
    expect(portrait.getAttribute('loading')).toBeNull(); // 공유 이미지 저장 시 빠지지 않도록 즉시 로드
    expect(within(screen.getByTestId('share-card')).getAllByTestId('axis-bar')).toHaveLength(4);
    expect(screen.getByTestId('share-card').textContent).not.toMatch(/[🎯🌍]/u);
    expect(screen.getByTestId('insights').textContent).toContain('조심할 함정');
    expect(within(screen.getByTestId('similar-gurus')).getByText('리 루')).toBeTruthy();
    expect(screen.getByTestId('quarter-picks').textContent).toContain('UNH');
    expect(screen.getByTestId('opposite-guru').textContent).toContain('국민연금');
    expect(screen.getByTestId('opposite-guru').textContent).toContain('MTGA');
  });
});

// ── 4. 아바타 스택 ───────────────────────────────────────────
describe('MBTI 배너 아바타 스택', () => {
  it('버핏 · 캐시 우드 · 버리 · 국민연금 초상 4장을 겹쳐 놓는다', () => {
    render(<AvatarStack size={40} />);
    const stack = screen.getByTestId('avatar-stack');
    expect(stack.getAttribute('aria-label')).toBe('워런 버핏 · 캐시 우드 · 마이클 버리 · 국민연금 초상');
    const imgs = stack.querySelectorAll('img');
    expect([...imgs].map((i) => i.getAttribute('src'))).toEqual([
      '/portraits/warren-buffett.png',
      '/portraits/cathie-wood.png',
      '/portraits/michael-burry.png',
      '/portraits/nps.png',
    ]);
    expect(imgs[1].style.marginLeft).toBe('-13px');
  });
});

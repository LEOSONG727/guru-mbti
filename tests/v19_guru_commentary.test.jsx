// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { GuruCommentary } from '../src/components/GuruDetailV4.jsx';
import { buildGuruCommentary, GURU_INTROS, concentrationText, stockLabel } from '../src/lib/guruCommentary.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { guruBody } from '../scripts/lib/seo/render.js';
import { GURUS_LIST } from '../src/data/gurusList.js';

const COLS = ['guru_id', 'ticker', 'company_name', 'weight', 'shares_held', 'value_usd', 'change_code', 'change_percent', 'position_type', 'prev_value_usd', 'buying_streak', 'holding_quarters', 'first_held_before_window', 'history_quarters'];
const row = (arr) => mapHoldingRow(Object.fromEntries(COLS.map((c, i) => [c, arr[i]])));

const buffett = mapGuruRow({
  id: 'warren-buffett', name_en: 'Warren Buffett', name_kr: '워런 버핏', firm_name: 'Berkshire Hathaway', category: 'guru',
  period_of_report: '2026-09-30', filing_date: '2026-11-16', top5_weight: 68.5, portfolio_value_usd: 304196581325, prev_portfolio_value_usd: 299253556246, is_stale: false,
});
const buffettHoldings = [
  ['warren-buffett', 'AAPL', 'Apple Inc', 24.95, 227917808, 75901188420, 'HOLD', 0, 'STOCK', 65950296923, 0, 6, true, 6],
  ['warren-buffett', 'AXP', 'American Express Co', 15.16, 151610700, 46104813870, 'HOLD', 0, 'STOCK', 51282319275, 0, 6, true, 6],
  ['warren-buffett', 'KO', 'Coca Cola Co', 11.32, 400000000, 34432000000, 'HOLD', 0, 'STOCK', 32508000000, 0, 6, true, 6],
  ['warren-buffett', 'GOOGL', 'Alphabet Inc', 8.91, 78791167, 27110464741, 'HOLD', 0, 'STOCK', 28157599351, 0, 5, false, 6],
  ['warren-buffett', 'BAC', 'Bank Of Amer Corp', 8.16, 455860908, 24812509222, 'REDUCE', 5.7, 'STOCK', 27543790975, 0, 6, true, 6],
  ['warren-buffett', 'DAL', 'Delta Air Lines Inc', 1.77, 64450000, 5378997000, 'ADD', 12.44, 'STOCK', 5368591200, 3, 3, false, 6],
  ['warren-buffett', 'BSP', 'Bending Spoons Spa', 0.23, 20689655, 689379305, 'NEW', 100, 'STOCK', 0, 1, 1, false, 6],
  ['warren-buffett', 'HLT', 'Hilton', 0, 0, 0, 'SOLD', 100, 'STOCK', 869983734, 0, 0, false, 6],
].map(row);

describe('v19.1 구루 해설', () => {
  it('데이터로 포트폴리오 해설 문단을 만든다', () => {
    const c = buildGuruCommentary(buffett, buffettHoldings, { profile: GURUS_LIST.find((g) => g.id === 'warren-buffett') });
    const text = c.analysis.join('\n');
    expect(c.quarterLabel).toBe('2026년 3분기');
    expect(text).toContain('워런 버핏은 2026년 3분기 말 기준 미국 주식 7종목을 보고했고, 상위 5종목 비중은 68.5%입니다.');
    expect(text).toContain('집중형 포트폴리오');
    expect(text).toMatch(/비중이 가장 큰 종목은 .*\(AAPL\) 25\.0%/);
    expect(text).toContain('2,993억 달러에서 3,042억 달러로 1.7% 늘었습니다');
    expect(text).toContain('주가 등락도 함께');
    expect(text).toContain('주식 수를 늘린 종목(신규 1·추가 1)은 2개, 줄인 종목(축소 1·전량 매도 1)은 2개');
    expect(text).toContain('(BSP)로, 평가액 6.9억 달러');
    expect(text).toContain('직전 평가액은 8.7억 달러였습니다');
    expect(text).toMatch(/최근 6개 분기 내내/);
    expect(text).toMatch(/\(DAL\)[은는] 3개 분기 연속/);
    expect(c.intro.length).toBeGreaterThan(0);
  });

  it('공시 날짜·45일·13F 한계·투자 권유 아님을 적는다', () => {
    const c = buildGuruCommentary(buffett, buffettHoldings);
    expect(c.reading[0]).toContain('2026년 9월 30일 기준 보유 내역을 2026년 11월 16일에 제출한 13F입니다(분기 말 뒤 47일)');
    expect(c.reading.join(' ')).toContain('공매도');
    expect(c.note).toContain('투자 권유가 아닙니다');
  });

  it('소개가 없던 구루·기관 20곳에 사람이 쓴 소개가 있다', () => {
    const missing = ['andreas-halvorsen', 'baillie-gifford', 'brad-gerstner', 'citadel', 'david-tepper', 'dell-foundation', 'dragoneer', 'harvard-management', 'kic', 'michael-burry', 'millennium', 'nps', 'philippe-laffont', 'point72', 'renaissance', 'saudi-pif', 'situational-awareness', 'swiss-national-bank', 'temasek', 'two-sigma'];
    for (const id of missing) expect(GURU_INTROS[id]?.length, id).toBeGreaterThan(80);
  });

  it('유형별 주의점: 초대형 퀀트, 기관, 행동주의, 오래된 공시', () => {
    const cit = buildGuruCommentary(mapGuruRow({ id: 'citadel', name_kr: '시타델', top5_weight: 11.9 }), [row(['citadel', 'NVDA', 'Nvidia', 1.5, 1, 1e9, 'HOLD', 0, 'STOCK', 1e9, 0, 6, true, 6])]);
    expect(cit.analysis[0]).toContain('수천 종목');
    expect(cit.reading.join(' ')).toContain('위험을 상쇄');
    const nps = buildGuruCommentary(mapGuruRow({ id: 'nps', name_kr: '국민연금', category: 'institution', top5_weight: 25.1 }), [row(['nps', 'NVDA', 'Nvidia', 7.3, 1, 1e9, 'ADD', 0.4, 'STOCK', 1e9, 1, 6, true, 6])]);
    expect(nps.reading.join(' ')).toContain('연기금');
    expect(nps.intro[0]).toContain('국민연금공단');
    const ack = buildGuruCommentary(mapGuruRow({ id: 'bill-ackman', name_kr: '빌 애크먼', is_stale: true, period_of_report: '2026-03-31', top5_weight: 78 }), [row(['bill-ackman', 'AMZN', 'Amazon', 17, 1, 1e9, 'ADD', 19, 'STOCK', 1e9, 2, 4, false, 6])]);
    expect(ack.reading.join(' ')).toContain('13D');
    expect(ack.reading.join(' ')).toContain('2026년 1분기 이후 새 13F가 확인되지 않아');
    expect(ack.analysis[0]).toContain('초집중형');
  });

  it('상위 종목을 모두 오래 들고 있으면 한 문장으로 말한다', () => {
    const h = ['A', 'B', 'C'].map((t, i) => row(['z', t, t, 30 - i, 1, 1e9, 'HOLD', 0, 'STOCK', 1e9, 0, 6, true, 6]));
    const c = buildGuruCommentary(mapGuruRow({ id: 'z', name_kr: '테스트' }), h);
    expect(c.analysis.join(' ')).toContain('비중 상위 3종목은 모두 이 사이트가 추적하는 최근 6개 분기 내내');
  });

  it('옵션이 있으면 명목 금액 주의를 붙인다', () => {
    const h = [row(['x', 'SPY', 'SPY', 3, 1, 1e9, 'ADD', 5, 'PUT', 1e9, 1, 6, true, 6]), row(['x', 'AAPL', 'Apple', 2, 1, 1e9, 'HOLD', 0, 'STOCK', 1e9, 0, 6, true, 6])];
    const c = buildGuruCommentary(mapGuruRow({ id: 'x', name_kr: '테스트' }), h);
    expect(c.analysis.join(' ')).toContain('옵션 1건(콜옵션 0건, 풋옵션 1건)');
  });

  it('보유 종목이 없으면 해설 문단을 만들지 않는다', () => {
    const c = buildGuruCommentary(mapGuruRow({ id: 'y', name_kr: '빈 곳' }), []);
    expect(c.analysis).toEqual([]);
    expect(c.reading.length).toBeGreaterThan(0);
  });

  it('조사와 라벨', () => {
    expect(stockLabel({ ticker: '881624209', companyName: 'Teva' })).toBe('Teva');
    expect(concentrationText(80)).toContain('초집중');
    expect(concentrationText(10)).toContain('지수에 가깝게');
  });

  it('검색용 구루 페이지 HTML에 해설이 들어간다', () => {
    const html = guruBody(buffett, buffettHoldings, { stockPages: new Map(), profile: GURUS_LIST.find((g) => g.id === 'warren-buffett'), allGurus: [] });
    expect(html).toContain('워런 버핏은 어떤 투자자인가');
    expect(html).toContain('2026년 3분기 포트폴리오 해설');
    expect(html).toContain('이 13F를 읽을 때 알아둘 점');
    expect(html).toContain('투자 권유가 아닙니다');
  });

  it('화면의 구루 해설 카드에도 같은 해설이 보인다 (오른쪽 투자 스타일 문장은 한 번만)', () => {
    const { getByTestId } = render(<GuruCommentary guru={buffett} holdings={buffettHoldings} />);
    const card = getByTestId('guru-commentary');
    expect(card.textContent).toContain('워런 버핏은 어떤 투자자인가');
    expect(card.textContent).toContain('2026년 3분기 포트폴리오 해설');
    expect(card.textContent).toContain('13F를 읽을 때 알아둘 점');
    expect(card.textContent).toContain('네브래스카주 오마하 출신');
  });
});

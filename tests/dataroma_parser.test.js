import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseManagersHtml,
  validateManagers,
  parseHoldingsHtml,
  validateHoldings,
  parseActivityExitsHtml,
  SyncGuardError,
} from '../scripts/lib/dataroma_parser.js';
import { parseDataromaActivity } from '../src/lib/activity.js';

const fx = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

describe('parseManagersHtml', () => {
  it('정상 home.php 에서 매니저 목록·핵심 id 매핑·Updated 라벨 제거', () => {
    const managers = parseManagersHtml(fx('dataroma_home.html'));
    expect(managers).toHaveLength(25); // 사이드바 중복 링크는 dedupe
    const brk = managers.find((m) => m.code === 'BRK');
    expect(brk).toMatchObject({ id: 'warren-buffett', nameEn: 'Warren Buffett', firmName: 'Berkshire Hathaway', updated: '14 Nov 2025' });
    // 매핑에 없는 매니저는 slug id
    expect(managers.find((m) => m.code === 'SAM').id).toBe('michael-burry');
    // " - " 가 없는 이름은 이름=회사명
    expect(managers.find((m) => m.code === 'GFT').id).toBe('bill-gates');
  });

  it('구루 20명 미만이면 SyncGuardError', () => {
    expect(() => validateManagers(parseManagersHtml('<html><body>maintenance</body></html>'))).toThrow(SyncGuardError);
    const few = parseManagersHtml(fx('dataroma_home.html')).slice(0, 19);
    expect(() => validateManagers(few)).toThrow(/19명 < 20명/);
  });
});

describe('parseHoldingsHtml', () => {
  it('정상 보유 테이블: 티커/회사명/비중/활동/수량/가격/금액 파싱', () => {
    const { meta, holdings } = parseHoldingsHtml(fx('holdings_brk.html'), { guruId: 'warren-buffett' });
    expect(meta).toMatchObject({ period: 'Q3 2025', quarter: '2025-Q3', portfolioDate: '30 Sep 2025', stockCount: 18, portfolioValue: 267334501000 });
    expect(holdings).toHaveLength(18);
    expect(holdings[0]).toEqual({
      ticker: 'AAPL',
      company_name: 'Apple Inc.',
      weight: 22.69,
      shares_held: 238212764,
      reported_price: 254.63,
      value_usd: 60656116000,
      change_type: '축소',
      change_percent: 14.92,
    });
    expect(holdings.find((h) => h.ticker === 'AXP').change_type).toBe('유지');
    expect(holdings.find((h) => h.ticker === 'UNH')).toMatchObject({ change_type: '신규', change_percent: 100 });
    expect(holdings.find((h) => h.ticker === 'GOOGL')).toMatchObject({ change_type: '추가', change_percent: 16.98 });
    expect(holdings.find((h) => h.ticker === 'BRK.B').company_name).toBe('Berkshire Hathaway CL B');
    expect(() => validateHoldings('warren-buffett', { meta, holdings })).not.toThrow();
  });

  it('HTML 구조 깨짐(table#grid 없음) → throw', () => {
    expect(() => parseHoldingsHtml(fx('holdings_broken.html'), { guruId: 'warren-buffett' })).toThrow(SyncGuardError);
  });

  it('빈 테이블 → 검증 단계에서 throw (DB 덮어쓰기 차단)', () => {
    const parsed = parseHoldingsHtml(fx('holdings_empty.html'), { guruId: 'x' });
    expect(parsed.holdings).toHaveLength(0);
    expect(() => validateHoldings('x', parsed)).toThrow(/0건/);
  });

  it('열 순서가 바뀌어 비중 합계가 비정상이면 throw', () => {
    const parsed = parseHoldingsHtml(fx('holdings_shifted.html'), { guruId: 'x' });
    expect(() => validateHoldings('x', parsed)).toThrow(/비중 합계/);
  });

  it('표기 종목 수 대비 파싱 결과가 너무 적으면 throw', () => {
    const parsed = parseHoldingsHtml(fx('holdings_brk.html'));
    parsed.meta.stockCount = 120;
    expect(() => validateHoldings('x', parsed)).toThrow(/표기된 종목 수/);
  });
});

describe('parseDataromaActivity', () => {
  it.each([
    ['Buy', 'new', null],
    ['New', 'new', null],
    ['Add 12.34%', 'add', 12.34],
    ['Reduce 5.6%', 'reduce', 5.6],
    ['Reduce 100.00%', 'sell', 100],
    ['Sell 100.00%', 'sell', 100],
    ['', 'hold', null],
  ])('%s → %s', (text, kind, pct) => {
    expect(parseDataromaActivity(text)).toEqual({ kind, pct });
  });
});

describe('parseActivityExitsHtml', () => {
  it('가장 최근 분기의 전량 매도(Sell)만 추출', () => {
    const { quarter, exits } = parseActivityExitsHtml(fx('activity_brk.html'));
    expect(quarter).toBe('2025-Q3');
    expect(exits.map((e) => e.ticker)).toEqual(['VZ', 'TMUS']); // Q2 의 NU 는 제외
  });
  it('테이블이 없으면 빈 결과 (보조 데이터라 throw 하지 않음)', () => {
    expect(parseActivityExitsHtml('<html></html>')).toEqual({ quarter: null, exits: [] });
  });
});

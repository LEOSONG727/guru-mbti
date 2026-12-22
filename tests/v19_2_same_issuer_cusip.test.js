// v19.2 — 한 종목이 '신규 매수'와 '전량 매도'에 동시에 나오던 문제 (버리 브루커, 테바 ADR→보통주 등)
import { describe, it, expect } from 'vitest';
import {
  findCusipRenames,
  normalizeIssuerName,
  shareClassOf,
  preferredLabel,
  isPreferredTitle,
} from '../scripts/lib/sec/cusipRename.js';

const pos = (cusip, name, title, positionType = 'STOCK') => ({ cusip, positionType, key: `${cusip}|${positionType}`, nameOfIssuer: name, titleOfClass: title });
const quarters = (...qs) => qs.map((positions) => ({ positions }));
const TICKERS = { '116794108': 'BRKR', M8769Q102: 'TEVA', G2646Y104: 'DMRA', '46434G822': 'EWJ', '464286871': 'EWH', '92189F676': 'SMH', '92189F106': 'GDX' };
const tickerOf = (c) => TICKERS[c] || null;

describe('발행사명으로 CUSIP 변경 찾기', () => {
  it('테바: ADR(티커 미확인) → 보통주 직상장은 한 종목으로 묶는다', () => {
    const loaded = quarters([pos('M8769Q102', 'TEVA PHARMACEUTICAL INDS LTD', 'SHS')], [pos('881624209', 'Teva Pharmaceutical Industries', 'SPONSORED ADS')]);
    expect(findCusipRenames(loaded, tickerOf)).toEqual(new Map([['881624209', 'M8769Q102']]));
  });

  it('다모라(옛 갈렉토): 재설립으로 바뀐 CUSIP 도 묶는다', () => {
    const loaded = quarters([pos('G2646Y104', 'DAMORA THERAPEUTICS INC', 'ORD SHS')], [pos('36322Q206', 'DAMORA THERAPEUTICS INC', 'COM NEW')]);
    expect(findCusipRenames(loaded, tickerOf)).toEqual(new Map([['36322Q206', 'G2646Y104']]));
  });

  it('브루커: 보통주를 팔고 우선주를 산 것은 실제 매매라 묶지 않는다', () => {
    const loaded = quarters([pos('116794207', 'BRUKER CORP', '6.375 PREF SER A')], [pos('116794108', 'BRUKER CORP', 'COM')]);
    expect(findCusipRenames(loaded, tickerOf).size).toBe(0);
  });

  it('같은 운용사의 다른 ETF, 워런트, 다른 클래스는 묶지 않는다', () => {
    expect(findCusipRenames(quarters([pos('46434G822', 'ISHARES INC', 'MSCI JAPAN ETF NEW')], [pos('464286871', 'ISHARES INC', 'MSCI HONG KONG ETF')]), tickerOf).size).toBe(0);
    expect(findCusipRenames(quarters([pos('92189F676', 'VANECK ETF TRUST', 'SEMICONDUCTR ETF')], [pos('92189F106', 'VANECK ETF TRUST', 'GOLD MINERS ETF')]), tickerOf).size).toBe(0);
    expect(findCusipRenames(quarters([pos('683712137', 'OPENDOOR TECHNOLOGIES INC', '*W EXP 05/26/203')], [pos('683712103', 'OPENDOOR TECHNOLOGIES INC', 'COM')]), tickerOf).size).toBe(0);
    expect(findCusipRenames(quarters([pos('C1', 'LIBERTY MEDIA CORP', 'COM SER C')], [pos('A1', 'LIBERTY MEDIA CORP', 'COM SER A')]), tickerOf).size).toBe(0);
  });

  it('둘 다 티커가 확인됐는데 서로 다르면 이름이 같아도 묶지 않는다', () => {
    const t = (c) => ({ X1: 'GOOGL', X2: 'GOOG' })[c] || null;
    expect(findCusipRenames(quarters([pos('X1', 'ALPHABET INC', 'CAP STK CL A')], [pos('X2', 'ALPHABET INC', 'CAP STK CL A')]), t).size).toBe(0);
  });

  it('같은 분기에 둘 다 있으면 별개 증권일 수 있어 묶지 않는다', () => {
    const loaded = quarters([pos('M8769Q102', 'TEVA PHARMACEUTICAL INDS LTD', 'SHS'), pos('881624209', 'TEVA PHARMACEUTICAL INDS LTD', 'SPONSORED ADS')], [pos('881624209', 'TEVA PHARMACEUTICAL INDS LTD', 'SPONSORED ADS')]);
    expect(findCusipRenames(loaded, tickerOf).size).toBe(0);
  });

  it('현물과 옵션은 섞지 않는다', () => {
    const loaded = quarters([pos('M8769Q102', 'TEVA PHARMACEUTICAL INDS LTD', 'SHS', 'CALL')], [pos('881624209', 'TEVA PHARMACEUTICAL INDS LTD', 'SPONSORED ADS')]);
    expect(findCusipRenames(loaded, tickerOf).size).toBe(0);
  });

  it('티커 단계(엑슨모빌)와 발행사명 단계는 함께 동작한다', () => {
    const t = (c) => ({ A1: 'XOM', B2: 'XOM', M8769Q102: 'TEVA' })[c] || null;
    const loaded = quarters(
      [pos('B2', 'EXXONMOBIL HOLDINGS CORP', 'COM'), pos('M8769Q102', 'TEVA PHARMACEUTICAL INDS LTD', 'SHS')],
      [pos('A1', 'EXXON MOBIL CORP', 'COM'), pos('881624209', 'TEVA PHARMACEUTICAL INDS LTD', 'SPONSORED ADS')],
    );
    expect(findCusipRenames(loaded, t)).toEqual(new Map([['A1', 'B2'], ['881624209', 'M8769Q102']]));
  });
});

describe('주식 종류 판별과 표시', () => {
  it('우선주 표기', () => {
    expect(isPreferredTitle('6.375 PREF SER A')).toBe(true);
    expect(isPreferredTitle('PFD CONV SER A')).toBe(true);
    expect(isPreferredTitle('COM')).toBe(false);
    expect(preferredLabel('6.375 PREF SER A')).toBe(' (우선주)');
    expect(preferredLabel('SHS')).toBe('');
  });

  it('발행사명 정규화와 주식 종류', () => {
    expect(normalizeIssuerName('TEVA PHARMACEUTICAL INDS LTD')).toBe(normalizeIssuerName('Teva Pharmaceutical Industries'));
    expect(shareClassOf('SPONSORED ADS', 'TEVA PHARMACEUTICAL')).toBe('COMMON');
    expect(shareClassOf('CL A', 'PALANTIR')).toBe('COMMON:A');
    expect(shareClassOf('6.375 PREF SER A', 'BRUKER CORP')).toBe('PREF:A');
    expect(shareClassOf('MSCI JAPAN ETF', 'ISHARES INC')).toBeNull();
    expect(shareClassOf('*W EXP 05/26/203', 'OPENDOOR')).toBeNull();
  });
});

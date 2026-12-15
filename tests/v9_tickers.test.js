// v9: 해외 발행사(CINS) 티커 · 해외 거래소 티커 정리
import { describe, it, expect, vi } from 'vitest';
import {
  createCusipResolver,
  pickFigiRecord,
  usTickerFromRecord,
  mirrorToUsTicker,
  isCins,
  isUsExchCode,
  RESOLVER_SOURCE,
} from '../scripts/lib/sec/openfigi.js';

const silent = { log: () => {}, warn: () => {} };

/** idType 별로 다른 응답을 돌려주는 가짜 OpenFIGI */
function figi(byType) {
  return vi.fn(async (_url, init) => ({
    ok: true,
    status: 200,
    json: async () =>
      JSON.parse(init.body).map((j) => {
        const data = byType[j.idType]?.[j.idValue];
        return data ? { data } : { warning: 'No identifier found.' };
      }),
  }));
}

describe('미국 티커 고르기', () => {
  it('CINS 판별: 첫 글자가 영문이면 해외 발행사 코드', () => {
    expect(isCins('N07059210')).toBe(true); // ASML
    expect(isCins('H1467J104')).toBe(true); // 처브
    expect(isCins('037833100')).toBe(false); // 애플
  });

  it('미국 거래소 코드: US 와 개별 거래소(UN, UW, UA …)', () => {
    expect(['US', 'UN', 'UW', 'UA', 'UP'].every(isUsExchCode)).toBe(true);
    expect(['GR', 'MM', 'ER', null].some(isUsExchCode)).toBe(false);
  });

  it('미러 시장 티커의 접미사를 떼서 미국 티커로 (WBD*, MASIEUR, LEG1)', () => {
    expect(mirrorToUsTicker('WBD*')).toBe('WBD');
    expect(mirrorToUsTicker('MASIEUR')).toBe('MASI');
    expect(mirrorToUsTicker('APLSUSD')).toBe('APLS');
    expect(mirrorToUsTicker('LEG1')).toBe('LEG');
    expect(mirrorToUsTicker('25718EUR')).toBeNull();
    expect(mirrorToUsTicker('2655787D')).toBeNull();
  });

  it('독일·스위스 등 자체 코드 시장 티커(7XP, K7X)는 버린다', () => {
    expect(usTickerFromRecord({ ticker: '7XP', exchCode: 'TH' })).toBeNull();
    expect(usTickerFromRecord({ ticker: 'K7X', exchCode: 'GR' })).toBeNull();
    expect(usTickerFromRecord({ ticker: 'BRK/B', exchCode: 'US' })).toBe('BRK.B');
    expect(usTickerFromRecord({ ticker: 'ROKU*', exchCode: 'MM' })).toBe('ROKU');
  });

  it('여러 레코드 중 US > 개별 미국 거래소 > 미러 시장 > 기타 순', () => {
    const rec = pickFigiRecord([
      { ticker: 'K7X', exchCode: 'GR', marketSector: 'Equity' },
      { ticker: 'BN*', exchCode: 'MM', marketSector: 'Equity' },
      { ticker: 'BN', exchCode: 'UN', marketSector: 'Equity' },
    ]);
    expect(rec.exchCode).toBe('UN');
  });
});

describe('createCusipResolver v2', () => {
  it('ID_CUSIP 로 못 찾은 CINS 는 ID_CINS 로 다시 조회해 ASML 을 찾는다', async () => {
    const fetchImpl = figi({
      ID_CUSIP: { '037833100': [{ ticker: 'AAPL', exchCode: 'US', marketSector: 'Equity', figi: 'BBG000B9XRY4' }] },
      ID_CINS: {
        N07059210: [
          { ticker: 'ASML', exchCode: 'NA', marketSector: 'Equity' },
          { ticker: 'ASML', exchCode: 'US', marketSector: 'Equity', name: 'ASML HOLDING NV-NY REG SHS', figi: 'BBG000K6MRN4' },
        ],
      },
    });
    const out = await createCusipResolver({ fetchImpl, sleep: async () => {}, logger: silent })(['037833100', 'N07059210']);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual([{ idType: 'ID_CINS', idValue: 'N07059210' }]);
    expect(out.map.get('N07059210')).toMatchObject({ ticker: 'ASML', exch_code: 'US', resolved: true, source: RESOLVER_SOURCE });
    expect(out.map.get('037833100').ticker).toBe('AAPL');
  });

  it('숫자로 시작하는 미확인 CUSIP 은 CINS 재조회를 하지 않는다', async () => {
    const fetchImpl = figi({});
    const out = await createCusipResolver({ fetchImpl, sleep: async () => {}, logger: silent })(['999999999']);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(out.map.get('999999999')).toMatchObject({ ticker: null, resolved: false });
  });

  it('v1 캐시의 미확인·해외 거래소 행은 다시 요청하고, 정상 미국 행은 그대로 쓴다', async () => {
    const now = Date.parse('2026-12-15T00:00:00Z');
    const cache = {
      getMany: async () =>
        new Map([
          ['037833100', { cusip: '037833100', ticker: 'AAPL', exch_code: 'US', resolved: true, source: 'openfigi' }],
          ['934423104', { cusip: '934423104', ticker: 'WBD*', exch_code: 'MM', resolved: true, source: 'openfigi' }],
          ['H1467J104', { cusip: 'H1467J104', ticker: null, resolved: false, source: 'openfigi', mapped_at: '2026-12-11T00:00:00Z' }],
          ['G0000000X', { cusip: 'G0000000X', ticker: null, resolved: false, source: RESOLVER_SOURCE, mapped_at: '2026-12-11T00:00:00Z' }],
        ]),
    };
    const fetchImpl = figi({
      ID_CUSIP: { '934423104': [{ ticker: 'WBD*', exchCode: 'MM', marketSector: 'Equity' }] },
      ID_CINS: { H1467J104: [{ ticker: 'CB', exchCode: 'US', marketSector: 'Equity' }] },
    });
    const out = await createCusipResolver({ fetchImpl, cache, sleep: async () => {}, now: () => now, logger: silent })([
      '037833100',
      '934423104',
      'H1467J104',
      'G0000000X',
    ]);
    expect(out.cacheHits).toBe(2); // AAPL(v1 정상) + v2 미확인(30일 안 됨)
    expect(out.requested).toBe(2);
    expect(out.map.get('934423104').ticker).toBe('WBD');
    expect(out.map.get('H1467J104').ticker).toBe('CB');
  });
});

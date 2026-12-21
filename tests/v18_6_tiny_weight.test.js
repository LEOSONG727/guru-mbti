import { describe, it, expect } from 'vitest';
import { mapHoldingRow, buildStockIndex, TINY_HELD_WEIGHT } from '../src/lib/consensus.js';
import { stockBody } from '../scripts/lib/seo/render.js';

// 2026-12 실사례: 켄 피셔의 테슬라 3,758만 달러어치가 비중 0.00% 로 저장돼
// 테슬라 페이지 명단에서 '이번 분기 전량 매도'로 보이고, 요약줄은 '청산 0'으로 나와 서로 달랐다.
const row = (o) => ({ guru_id: 'g', ticker: 'TSLA', company_name: 'Tesla', position_type: 'STOCK', source: 'sec', ...o });

describe('v18.6 비중이 0.00% 로 반올림된 보유 종목', () => {
  it('청산이 아니고 주식 수·평가액이 있으면 아주 작은 양수 비중으로 본다', () => {
    expect(mapHoldingRow(row({ weight: '0.00', change_code: 'ADD', shares_held: 37587, value_usd: 13336371 })).weight).toBe(TINY_HELD_WEIGHT);
    expect(mapHoldingRow(row({ weight: '0.00', change_code: 'HOLD', shares_held: 0, value_usd: 500 })).weight).toBe(TINY_HELD_WEIGHT);
  });
  it('전량 매도 행과 실제로 0주인 행은 0 그대로, 원래 비중은 그대로', () => {
    expect(mapHoldingRow(row({ weight: '0.00', change_code: 'SOLD', shares_held: 0, value_usd: 0 })).weight).toBe(0);
    expect(mapHoldingRow(row({ weight: '0.00', change_code: 'HOLD', shares_held: 0, value_usd: 0 })).weight).toBe(0);
    expect(mapHoldingRow(row({ weight: '6.94', change_code: 'NEW', shares_held: 10, value_usd: 10 })).weight).toBe(6.94);
  });
  it('종목 페이지: 그런 기관은 보유 명단에 들고, 전량 매도 명단과 요약줄 청산 수가 같다', () => {
    const holdings = [
      mapHoldingRow(row({ guru_id: 'ken-fisher', weight: '0.00', change_code: 'ADD', change_percent: 6.1, shares_held: 37587, value_usd: 13336371 })),
      mapHoldingRow(row({ guru_id: 'cathie-wood', weight: '8.10', change_code: 'ADD', change_percent: 22.17, shares_held: 9, value_usd: 9 })),
      mapHoldingRow(row({ guru_id: 'old-fund', weight: '0.00', change_code: 'SOLD', shares_held: 0, value_usd: 0 })),
    ];
    const [stock] = buildStockIndex(holdings);
    expect(stock.holderCount).toBe(2);
    expect(stock.exitCount).toBe(1);
    const gurusById = {
      'ken-fisher': { id: 'ken-fisher', nameKr: '켄 피셔' },
      'cathie-wood': { id: 'cathie-wood', nameKr: '캐시 우드' },
      'old-fund': { id: 'old-fund', nameKr: '올드 펀드' },
    };
    const html = stockBody(stock, { gurusById, quarter: '2026-Q3', related: [] });
    const exitsPart = html.split('이번 분기 전량 매도')[1] || '';
    expect(html).toContain('보유 거장 2곳');
    expect(html).toContain('청산 1');
    expect(exitsPart).toContain('올드 펀드');
    expect(exitsPart).not.toContain('켄 피셔');
  });
});

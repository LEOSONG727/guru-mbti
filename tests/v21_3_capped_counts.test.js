// v21.3: 상위 포지션만 저장하는 초대형 기관의 '보고한 종목 수'
import { describe, it, expect } from 'vitest';
import { buildGuruSummary, reportedCount } from '../src/lib/krFormat.js';
import { buildGuruCommentary } from '../src/lib/guruCommentary.js';
import { guruMeta } from '../src/lib/seo.js';
import { isBroadQuantOrIndex } from '../src/data/guruStyles.js';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

const hold = (ticker, weight, kind = 'add') => ({ ticker, companyName: ticker, positionType: 'STOCK', weight, valueUsd: weight * 1e9, kind, pct: 5, historyQuarters: 6, holdingQuarters: 6 });
const live = [hold('NVDA', 2.1), hold('AAPL', 1.8), hold('MSFT', 1.5, 'new')];
const citadel = { id: 'citadel', nameKr: '시타델', category: 'institution', holdingsCount: 6418, portfolioValueUsd: 1.2e11, top5Weight: 8.4, periodOfReport: '2026-09-30' };
const buffett = { id: 'warren-buffett', nameKr: '워런 버핏', category: 'guru', holdingsCount: 3, portfolioValueUsd: 5.4e9, top5Weight: 100, periodOfReport: '2026-09-30' };

describe('보고한 종목 수', () => {
  it('저장분보다 신고 수가 많을 때만 일부로 본다', () => {
    expect(reportedCount(citadel, 13)).toEqual({ total: 6418, shown: 13, partial: true });
    expect(reportedCount(buffett, 3)).toEqual({ total: 3, shown: 3, partial: false });
    expect(reportedCount({}, 7)).toEqual({ total: 7, shown: 7, partial: false });
    expect(reportedCount({ id: 'nps', holdingsCount: 553 }, 426).partial).toBe(false); // 상위만 저장하는 곳이 아니면 저장분이 전부다
    expect(reportedCount(citadel, 0).partial).toBe(false);
  });

  it('상위 포지션만 저장하는 기관(holdingsCap)과 초대형 기관(broad) 목록이 같다', () => {
    expect(SEC_GURUS.filter((g) => g.holdingsCap).map((g) => g.id).sort()).toEqual(SEC_GURUS.filter(isBroadQuantOrIndex).map((g) => g.id).sort());
  });

  it('시타델: 해설·요약·검색 설명이 6,418종목으로 적고, 매매는 상위 포지션 기준이라고 밝힌다', () => {
    const c = buildGuruCommentary(citadel, live);
    const text = c.analysis.join(' ');
    expect(text).toContain('미국 주식 6,418종목을 보고했고');
    expect(text).toContain('평가액 상위 포지션만');
    expect(text).not.toContain('업종으로 묶어 보면'); // 저장분이 전체의 5%뿐이라 섹터를 말하지 않는다
    const s = buildGuruSummary({ ...citadel, quarterLabel: '2026년 3분기' }, live);
    expect(s).toHaveLength(3);
    expect(s[0]).toContain('6,418개 종목');
    expect(s[0]).toContain('상위 포지션만 본 것');
    expect(guruMeta(citadel, live).description).toContain('6,418개');
  });

  it('다른 구루는 문구가 그대로다', () => {
    const text = buildGuruCommentary(buffett, live).analysis.join(' ');
    expect(text).toContain('미국 주식 3종목을 보고했고');
    expect(text).not.toContain('상위 포지션만');
    expect(buildGuruSummary(buffett, live)[0]).not.toContain('상위 포지션만');
    expect(guruMeta(buffett, live).description).not.toContain('상위 포지션 중');
  });
});

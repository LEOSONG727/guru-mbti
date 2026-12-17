// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { KOREA_FUNDS, KOREA_FUNDS_PATH, fundSummary, sharedHoldings, koreaFundsMeta } from '../src/lib/koreaFunds.js';
import { routeMeta } from '../src/lib/seo.js';
import { KoreaFundsView } from '../src/components/KoreaFundsView.jsx';
import { koreaFundsBody, buildSeoPages } from '../scripts/lib/seo/render.js';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

afterEach(cleanup);

const h = (ticker, weight, kind = 'hold', extra = {}) => ({ ticker, companyName: `${ticker} INC`, weight, valueUsd: weight * 1e8, kind, positionType: 'STOCK', ...extra });
const guru = (id, nameKr) => ({ id, nameKr, nameEn: id, category: 'institution', periodOfReport: '2026-09-30', filingDate: '2026-11-13', filingUrl: 'https://www.sec.gov/Archives/edgar/data/1/x.htm', holdingsCount: 3, portfolioValueUsd: 9e9 });
const DATA = {
  status: 'ready',
  gurus: [guru('nps', '국민연금'), guru('kic', '한국투자공사 (KIC)')],
  gurusById: { nps: guru('nps', '국민연금'), kic: guru('kic', '한국투자공사 (KIC)') },
  holdingsByGuru: {
    nps: [h('NVDA', 6, 'add'), h('AAPL', 5), h('PLTR', 1, 'new'), h('INTC', 0, 'sell', { prevValueUsd: 3e8 }), h('PLTR', 0, 'sell', { prevValueUsd: 9e8 }), h('69331C108', 0, 'sell', { companyName: 'PLTR INC', prevValueUsd: 8e8 })],
    kic: [h('AAPL', 7), h('NVDA', 4), h('MSFT', 3)],
  },
  stocks: [],
  allGurus: [],
  quarter: null,
};

describe('v14 국민연금·한국투자공사 페이지', () => {
  it('KIC가 수집 대상에 있고 CIK가 맞다', () => {
    const kic = SEC_GURUS.find((g) => g.id === 'kic');
    expect(kic.cik).toBe('0001441689');
    expect(kic.category).toBe('institution');
    expect(KOREA_FUNDS.map((f) => f.id)).toEqual(['nps', 'kic']);
  });

  it('기관 요약은 비중 순 상위, 신규·확대·매도, 기준일·제출일을 낸다', () => {
    const s = fundSummary(DATA, KOREA_FUNDS[0]);
    expect(s.top.map((x) => x.ticker)).toEqual(['NVDA', 'AAPL', 'PLTR']);
    expect(s.newBuys.map((x) => x.ticker)).toEqual(['PLTR']);
    expect(s.adds.map((x) => x.ticker)).toEqual(['NVDA']);
    expect(s.exits.map((x) => x.ticker)).toEqual(['INTC']);
    expect(s.period).toBe('2026-09-30');
    expect(s.filingDate).toBe('2026-11-13');
    expect(s.quarterLabel).toContain('3분기');
    expect(fundSummary({ status: 'ready', gurusById: {}, holdingsByGuru: {} }, KOREA_FUNDS[1])).toBeNull();
  });

  it('두 기관이 함께 담은 종목만 비중 합 순으로', () => {
    expect(sharedHoldings(DATA).map((r) => r.ticker)).toEqual(['AAPL', 'NVDA']);
    expect(sharedHoldings({ holdingsByGuru: { nps: DATA.holdingsByGuru.nps } })).toEqual([]);
  });

  it('검색 제목·설명은 한국어, 최신 분기와 제출일을 담는다', () => {
    const m = koreaFundsMeta(DATA);
    expect(m.path).toBe(KOREA_FUNDS_PATH);
    expect(m.title).toContain('국민연금');
    expect(m.title).toContain('미국주식');
    expect(m.title).toBe('국민연금·한국투자공사 미국주식 보유 종목 (2026년 3분기 13F) | 13F ARCADE');
    expect(m.description).toContain('2026.11.13');
    expect(m.description.length).toBeLessThanOrEqual(160);
    expect(koreaFundsMeta(null).title).toBe('국민연금·한국투자공사 미국주식 보유 종목 (13F) | 13F ARCADE');
    expect(routeMeta({ name: 'korea-funds', params: [] }, DATA).path).toBe('/korea-funds');
    expect(routeMeta({ name: 'korea-funds', params: ['x'] }, DATA).index).toBe(false);
  });

  it('화면은 기준일·제출일, 실시간이 아니라는 안내, 투자 권유 아님을 보여 준다', () => {
    render(<KoreaFundsView data={DATA} />);
    const root = screen.getByTestId('korea-funds');
    expect(root.textContent).toContain('2026.11.13');
    expect(root.textContent).toContain('실시간');
    expect(root.textContent).toContain('투자 권유가 아닌');
    expect(screen.getByTestId('fund-card-nps')).toBeTruthy();
    expect(screen.getByTestId('fund-card-kic')).toBeTruthy();
  });

  it('데이터가 아직 없어도 화면이 깨지지 않는다', () => {
    render(<KoreaFundsView data={{ status: 'ready', gurusById: {}, holdingsByGuru: {} }} />);
    expect(screen.getByTestId('korea-funds').textContent).toContain('월요일');
  });

  it('검색 로봇용 HTML과 사이트맵에 /korea-funds 가 들어간다', () => {
    const body = koreaFundsBody(DATA);
    expect(body).toContain('국민연금');
    expect(body).toContain('SEC 제출 2026.11.13');
    expect(body).toContain('투자 권유가 아닌');
    const tpl = fs.readFileSync('index.html', 'utf8');
    const out = buildSeoPages(DATA, tpl, { siteUrl: 'https://13farcade.com' });
    const page = out.files.find((f) => f.file === 'korea-funds.html');
    expect(page.html).toContain('FAQPage');
    expect(page.html).toContain('SEC 제출 2026.11.13');
    expect(out.urls.map((u) => u.path)).toContain('/korea-funds');
    expect(out.files.find((f) => f.file === 'index.html').html).toContain('href="/korea-funds"');
  });

  it('배포 설정에 /korea-funds 경로가 있다', () => {
    const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    expect(vercel.rewrites.some((r) => r.source === '/korea-funds')).toBe(true);
    expect(fs.readFileSync('src/App.jsx', 'utf8')).toContain('case "korea-funds"');
  });
});

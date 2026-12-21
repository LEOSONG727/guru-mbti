// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SEOHAK_LISTS, SEOHAK_PATH, buildSeohak, guruSideFor, guruOnlyPicks, seohakMeta, verdict, rankText } from '../src/lib/seohak.js';
import { buildStockIndex } from '../src/lib/consensus.js';
import { routeMeta } from '../src/lib/seo.js';
import { SeohakView } from '../src/components/SeohakView.jsx';
import { seohakBody, buildSeoPages } from '../scripts/lib/seo/render.js';

afterEach(cleanup);

const h = (guruId, ticker, weight, kind = 'hold') => ({ guruId, ticker, companyName: `${ticker} INC`, weight, valueUsd: weight * 1e8, kind, positionType: 'STOCK', source: 'sec' });
const g = (id, nameKr) => ({ id, nameKr, nameEn: id, category: 'investor', periodOfReport: '2026-09-30' });
const holdings = [
  h('buffett', 'GOOGL', 4),
  h('buffett', 'AAPL', 20),
  h('ackman', 'GOOG', 10),
  h('ackman', 'GOOGL', 5),
  h('ackman', 'AAPL', 3),
  h('burry', 'NVDA', 2, 'new'),
  h('burry', 'AAPL', 1),
  h('druck', 'MSFT', 9),
  h('druck', 'AAPL', 2),
];
const gurus = [g('buffett', '워런 버핏'), g('ackman', '빌 애크먼'), g('burry', '마이클 버리'), g('druck', '드러켄밀러')];
const DATA = {
  status: 'ready',
  gurus,
  gurusById: Object.fromEntries(gurus.map((x) => [x.id, x])),
  holdingsByGuru: {},
  stocks: buildStockIndex(holdings),
  consensusStocks: buildStockIndex(holdings),
  allGurus: gurus,
  quarter: '2026-Q3',
};

describe('v19 서학개미 vs 구루', () => {
  it('서학개미 목록은 기사 출처·날짜를 갖고, 기사에 없는 순위를 만들지 않는다', () => {
    for (const l of SEOHAK_LISTS) {
      expect(l.source.url).toMatch(/^https:\/\//);
      expect(l.source.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(l.asOfLabel).toBeTruthy();
      const ranks = l.items.map((i) => i.rank).filter(Boolean);
      expect(new Set(ranks).size).toBe(ranks.length);
      for (const i of l.items) expect(Object.keys(i)).not.toContain('amountUsd'); // 금액은 싣지 않음
    }
    expect(rankText(null)).toBe('상위권');
    expect(rankText(2)).toBe('2위');
  });

  it('알파벳은 두 주식 종류를 합쳐 구루 한 곳으로 센다', () => {
    const side = guruSideFor({ tickers: ['GOOGL', 'GOOG'], kind: 'stock' }, DATA);
    expect(side.holderCount).toBe(2);
    expect(side.holders[0].guru.id).toBe('ackman');
    expect(side.holders[0].weight).toBe(15);
  });

  it('판정: 많이·일부·없음 (ETF 는 따로 설명)', () => {
    const many = verdict({ holderCount: 2 }, { kind: 'stock' }, 4);
    expect(many.tone).toBe('many');
    expect(verdict({ holderCount: 1 }, { kind: 'stock' }, 10).tone).toBe('some');
    const etf = verdict({ holderCount: 0 }, { kind: 'etf' }, 10);
    expect(etf.tone).toBe('none');
    expect(etf.text).toContain('ETF');
  });

  it('구루만 많이 담은 종목은 서학개미 목록 종목을 뺀다', () => {
    const picks = guruOnlyPicks(DATA).map((s) => s.ticker);
    expect(picks[0]).toBe('AAPL');
    expect(picks).not.toContain('NVDA');
    expect(picks).not.toContain('GOOGL');
    expect(picks).toContain('MSFT');
  });

  it('데이터가 없으면 구루 보유를 "없음"으로 단정하지 않는다', () => {
    const s = buildSeohak({ status: 'ready', gurus: [], consensusStocks: [] });
    expect(s.ready).toBe(false);
    expect(s.lists[0].rows.every((r) => r.verdict === null)).toBe(true);
  });

  it('제목·설명·주소', () => {
    const m = seohakMeta(DATA);
    expect(m.path).toBe(SEOHAK_PATH);
    expect(m.title).toContain('서학개미');
    expect(m.title).toContain('2026년 3분기');
    expect(m.description.length).toBeLessThanOrEqual(160);
    expect(routeMeta({ name: 'seohak', params: [] }, DATA).path).toBe('/seohak');
    expect(routeMeta({ name: 'seohak', params: ['x'] }, DATA).index).toBe(false);
  });

  it('화면: 두 목록, 출처 줄, 투자 권유 아님 문구', () => {
    render(<SeohakView data={DATA} />);
    expect(screen.getByTestId('seohak')).toBeTruthy();
    expect(screen.getAllByTestId('seohak-row')).toHaveLength(SEOHAK_LISTS.reduce((n, l) => n + l.items.length, 0));
    expect(screen.getByTestId('seohak-source-custody').textContent).toContain('디지털타임스');
    expect(screen.getByTestId('seohak').textContent).toContain('투자 권유가 아닌');
    expect(screen.getAllByTestId('seohak-guru-only-row').length).toBeGreaterThan(0);
  });

  it('검색용 HTML 과 sitemap 에 들어간다', () => {
    const body = seohakBody(DATA);
    expect(body).toContain('서학개미 vs 월가 구루');
    expect(body).toContain('dt.co.kr');
    const template = fs.readFileSync('index.html', 'utf8');
    const { files, urls } = buildSeoPages(DATA, template, { siteUrl: 'https://13farcade.com' });
    const f = files.find((x) => x.file === 'seohak.html');
    expect(f.html).toContain('<link rel="canonical" href="https://13farcade.com/seohak"');
    expect(urls.map((u) => u.path)).toContain('/seohak');
  });

  it('vercel 주소 연결', () => {
    const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    expect(v.rewrites.some((r) => r.source === '/seohak' && r.destination === '/seohak.html')).toBe(true);
  });
});

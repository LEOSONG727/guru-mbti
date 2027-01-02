// @vitest-environment jsdom
// v32 13F 피드(/feed): 검색용 HTML 과 화면에 거장별 실제 매매가 들어 있는지 지킨다
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { buildSeoPages, buildSitemap } from '../scripts/lib/seo/render.js';
import { FEED_OPEN_ROWS, buildGuruMoves, feedDescription, vanishedTickers } from '../src/lib/feed.js';
import { STATIC_PAGES, staticPageMeta } from '../src/lib/seo.js';
import { GuruMoves } from '../src/components/GuruMoves.jsx';

afterEach(cleanup);
const SITE = 'https://13farcade.com';
const template = readFileSync(path.join(import.meta.dirname, '..', 'index.html'), 'utf8');

const guru = (id, nameKr, extra = {}) => ({ id, nameKr, nameEn: '', firmName: '', category: 'guru', quarter: '2026-Q3', periodOfReport: '2026-09-30', filingDate: '2026-11-16', portfolioValueUsd: 1e9, isStale: false, source: 'sec', ...extra });
const row = (guruId, ticker, kind, weight, extra = {}) => ({ guruId, ticker, companyName: `${ticker} INC`, kind, pct: null, weight, valueUsd: weight * 1e7, prevValueUsd: kind === 'sell' ? 5e7 : null, positionType: 'STOCK', source: 'sec', ...extra });

const make = (more = []) =>
  finalizeDataset(
    {
      gurus: [
        guru('chuck-akre', '척 아크레'),
        guru('nps', '국민연금', { category: 'institution', filingDate: '2026-11-12' }),
        guru('warren-buffett', '워렌 버핏'),
        guru('nelson-peltz', '넬슨 펠츠'),
        guru('michael-burry', '마이클 버리', { periodOfReport: '2025-09-30', filingDate: '2025-11-03', isStale: true }),
      ],
      holdings: [
        row('warren-buffett', 'DAL', 'add', 3, { pct: 12.4 }),
        row('warren-buffett', 'BSP', 'new', 1),
        row('warren-buffett', 'AAPL', 'hold', 25),
        row('warren-buffett', 'BAC', 'reduce', 8, { pct: 5.7 }),
        row('nps', 'SNDK', 'new', 0.1),
        row('nps', 'TYL', 'sell', 0),
        row('nps', 'IONQ', 'sell', 0),
        row('nps', 'NVDA', 'new', 9, { positionType: 'PUT' }),
        row('nelson-peltz', 'TYL', 'sell', 0),
        row('nelson-peltz', 'BAC', 'sell', 0),
        row('chuck-akre', 'SNDK', 'new', 2),
        row('chuck-akre', '99999A101', 'new', 1, { companyName: 'Unlisted   Co' }),
        row('michael-burry', 'MOH', 'new', 9),
        ...more,
      ],
    },
    'live',
  );

const pagesOf = (data) => {
  const out = buildSeoPages(data, template, { siteUrl: SITE, lastmod: '2026-12-01T00:00:00Z' });
  return { html: out.files.find((f) => f.file === 'feed.html').html, urls: out.urls };
};

describe('v32 거장별 매매 계산', () => {
  it('많이 찾는 거장부터, 신규를 먼저 놓고 옵션과 유지는 뺀다', () => {
    const { rows, late } = buildGuruMoves(make());
    expect(rows.map((r) => r.guru.id)).toEqual(['warren-buffett', 'nps', 'nelson-peltz', 'chuck-akre']);
    expect(rows[0].up.map((m) => [m.ticker, m.change])).toEqual([['BSP', '신규'], ['DAL', '추가 +12.4%']]);
    expect(rows[0].down.map((m) => m.change)).toEqual(['축소 -5.7%']);
    expect(rows[1].up.map((m) => m.ticker)).toEqual(['SNDK']); // 풋옵션 NVDA 는 산 종목이 아니다
    expect(late.map((r) => r.guru.id)).toEqual(['michael-burry']); // 지난 공시의 매매를 이번 분기로 보여 주지 않는다
  });
  it('티커를 못 찾은 증권은 코드 대신 회사 이름만 적는다', () => {
    const akre = buildGuruMoves(make()).rows.find((r) => r.guru.id === 'chuck-akre');
    expect(akre.up[1]).toMatchObject({ ticker: null, label: 'Unlisted Co' });
  });
  it('별표는 들고 있던 두 곳 이상이 모두 신고에서 뺀 종목에만 붙는다', () => {
    expect([...vanishedTickers(make())]).toEqual(['TYL']); // IONQ 는 한 곳, BAC 는 버핏이 아직 보유
    expect([...vanishedTickers(make([row('chuck-akre', 'TYL', 'hold', 1)]))]).toEqual([]);
    const nps = buildGuruMoves(make()).rows.find((r) => r.guru.id === 'nps');
    expect(Object.fromEntries(nps.down.map((m) => [m.ticker, m.gone]))).toEqual({ TYL: true, IONQ: false });
  });
  it('회사 공시로 확인한 인수(일렉트로닉 아츠)는 줄인 종목에도 별표에도 나오지 않는다 (v33)', () => {
    const ea = { cusip: '285512109', periodOfReport: '2026-09-30' };
    const data = make([row('nps', 'EA', 'sell', 0, ea), row('nelson-peltz', 'EA', 'sell', 0, ea)]);
    expect([...vanishedTickers(data)]).toEqual(['TYL']);
    expect(buildGuruMoves(data).rows.flatMap((r) => r.down.map((m) => m.ticker))).not.toContain('EA');
  });
});

describe('v32 검색용 HTML', () => {
  it('본문에 거장 링크, 매매 종목, 제출일, 읽는 법이 들어 있다', () => {
    const { html } = pagesOf(make());
    const body = html.slice(html.indexOf('<div id="root">'));
    expect(body).toContain('<a href="/guru/warren-buffett">워런 버핏</a>');
    expect(body).toMatch(/델타항공 \(DAL\)(<\/a>)? 추가 \+12\.4%/);
    expect(body).toMatch(/\(TYL\)(<\/a>)? 청산\*/);
    expect(body).toMatch(/\(IONQ\)(<\/a>)? 청산[^*]/);
    expect(body).toContain('2026.11.12');
    expect(body).toContain('/read/spinoff-looks-like-new-buy');
    expect(body).toMatch(/공시가 없는 곳: <a href="\/guru\/michael-burry">/);
    expect(body).not.toContain('MOH');
  });
  it('설명문은 이번 분기 숫자로 만들고, 같은 종목을 두 번 적지 않으며, 순서를 잘못 말하지 않는다', () => {
    const d = feedDescription(make());
    expect(d).toContain('4곳이 2026년 3분기 13F에서');
    expect(d).toContain('국민연금 샌디스크');
    expect(d.match(/샌디스크/g)).toHaveLength(1);
    expect(staticPageMeta('feed', make()).description).toBe(d);
    expect(STATIC_PAGES.feed.description).not.toContain('시간순');
    expect(pagesOf(make()).html).toContain(`<meta name="description" content="${d}" />`);
  });
  it('데이터가 없어도 페이지는 만들어진다', () => {
    const empty = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
    expect(feedDescription(empty)).toBeNull();
    expect(pagesOf(empty).html).toContain(STATIC_PAGES.feed.description);
  });
  it('사이트맵의 고친 날짜가 이번에 고친 날이다 (네이버·빙 알림이 이 날짜를 본다)', () => {
    expect(buildSitemap(pagesOf(make()).urls, SITE)).toMatch(/\/feed<\/loc><lastmod>2027-01-02</);
  });
});

describe('v32 화면', () => {
  it('화면과 검색용 HTML 의 거장 순서가 같고, 모두 진짜 링크다', () => {
    const data = make();
    render(<GuruMoves data={data} />);
    const shown = screen.getAllByTestId('guru-move').map((li) => within(li).getAllByRole('link')[0].getAttribute('href'));
    const { html } = pagesOf(data);
    const table = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'));
    expect(shown).toEqual([...table.matchAll(/<tr><td[^>]*><a href="([^"]+)"/g)].map((m) => m[1]));
    expect(screen.getByText('델타항공').getAttribute('href')).toBe('/stock/DAL');
  });
  it('거장이 많으면 나머지는 접어 두되 문서에는 남긴다', () => {
    const ids = Array.from({ length: FEED_OPEN_ROWS + 3 }, (_, i) => `g${i}`);
    const data = finalizeDataset({ gurus: ids.map((id) => guru(id, `거장 ${id}`)), holdings: ids.map((id) => row(id, 'AAPL', 'add', 5, { pct: 1 })) }, 'live');
    const { container } = render(<GuruMoves data={data} />);
    expect(screen.getByText('나머지 3곳 모두 보기')).toBeTruthy();
    expect(container.querySelectorAll('details li')).toHaveLength(3);
  });
});

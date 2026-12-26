// @vitest-environment jsdom
// v16 디자인 시스템 통일 · 네비/푸터 개편 · 홈 쇼케이스 · 신규 라우팅 & SEO
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { AppShell } from '../src/components/AppShell.jsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { HomeView } from '../src/components/GuruDex.jsx';
import { ConsensusView } from '../src/components/ConsensusView.jsx';
import { StockSearchView } from '../src/components/StockSearchView.jsx';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { parseRoute } from '../src/lib/router.js';
import { routeMeta, STATIC_PAGES } from '../src/lib/seo.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { POPULAR_MATCHUPS } from '../src/lib/guruVs.js';
import { THEMES } from '../src/lib/themes.js';
import { buildSeoPages } from '../scripts/lib/seo/render.js';
import { datasetFromPayload } from '../scripts/prerender_seo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

beforeEach(() => {
  window.localStorage?.clear?.();
});

afterEach(() => {
  cleanup();
});

function buildFixtureDataset() {
  const gurus = [
    {
      id: 'warren-buffett',
      nameEn: 'Warren Buffett',
      nameKr: '워런 버핏',
      firmName: 'Berkshire Hathaway',
      category: 'guru',
      mbtiType: 'FCVS',
      quarter: '2026-Q3',
      periodOfReport: '2026-09-30',
      filingDate: '2026-11-14',
      portfolioValueUsd: 3e11,
      prevPortfolioValueUsd: 2.9e11,
      top5Weight: 72,
      isStale: false,
    },
    {
      id: 'cathie-wood',
      nameEn: 'Cathie Wood',
      nameKr: '캐시 우드',
      firmName: 'ARK Invest',
      category: 'guru',
      mbtiType: 'FTGS',
      quarter: '2026-Q3',
      periodOfReport: '2026-09-30',
      filingDate: '2026-11-12',
      portfolioValueUsd: 1.5e10,
      prevPortfolioValueUsd: 1.4e10,
      top5Weight: 42,
      isStale: false,
    },
  ];
  const holdings = [
    {
      guruId: 'warren-buffett',
      ticker: 'AAPL',
      companyName: 'Apple Inc',
      weight: 25,
      sharesHeld: 1000000,
      valueUsd: 200000000,
      reportedPrice: 200,
      kind: 'add',
      pct: 10,
      buyingStreak: 3,
      holdingQuarters: 6,
      positionType: 'STOCK',
      source: 'sec',
      syncedAt: '2026-11-15T00:00:00Z',
    },
    {
      guruId: 'warren-buffett',
      ticker: 'OXY',
      companyName: 'Occidental Petroleum',
      weight: 6,
      sharesHeld: 100000,
      valueUsd: 6000000,
      reportedPrice: 60,
      kind: 'new',
      pct: null,
      buyingStreak: 2,
      holdingQuarters: 2,
      positionType: 'STOCK',
      source: 'sec',
      syncedAt: '2026-11-15T00:00:00Z',
    },
    {
      guruId: 'cathie-wood',
      ticker: 'AAPL',
      companyName: 'Apple Inc',
      weight: 4,
      sharesHeld: 50000,
      valueUsd: 10000000,
      reportedPrice: 200,
      kind: 'reduce',
      pct: -15,
      positionType: 'STOCK',
      source: 'sec',
      syncedAt: '2026-11-15T00:00:00Z',
    },
    {
      guruId: 'cathie-wood',
      ticker: 'NVDA',
      companyName: 'Nvidia Corp',
      weight: 8,
      sharesHeld: 100000,
      valueUsd: 12000000,
      reportedPrice: 120,
      kind: 'new',
      pct: null,
      buyingStreak: 4,
      holdingQuarters: 4,
      positionType: 'STOCK',
      source: 'sec',
      syncedAt: '2026-11-15T00:00:00Z',
    },
    {
      guruId: 'cathie-wood',
      ticker: 'TSLA',
      companyName: 'Tesla Inc',
      weight: 3.5,
      sharesHeld: 50000,
      valueUsd: 15000000,
      kind: 'new',
      pct: null,
      positionType: 'PUT',
      source: 'sec',
      syncedAt: '2026-11-15T00:00:00Z',
    },
  ];
  return finalizeDataset({ gurus, holdings }, 'live');
}

const PRICES_FIXTURE = {
  status: 'ready',
  updatedAt: '2026-12-18',
  benchmarks: { SPY: { p: 600, r1y: 12.5 }, QQQ: { p: 520, r1y: 18.2 } },
  prices: {
    AAPL: { p: 170, d1: -1.2, r1y: 8.4 },
    NVDA: { p: 145, d1: 2.1, r1y: 42.0 },
    OXY: { p: 51, d1: -0.5, r1y: -4.2 },
  },
};

describe('13F ARCADE 디자인 시스템 통일', () => {
  const TARGET_FILES = [
    'src/components/MbtiScreens.jsx',
    'src/components/ui.jsx',
    'src/components/ErrorBoundary.jsx',
    'src/components/AppShell.jsx',
    'src/components/GuruDex.jsx',
    'src/components/ConsensusView.jsx',
    'src/components/StockSearchView.jsx',
  ];

  it('대상 컴포넌트에 레거시 slate-* · rounded-[24/32px] · shadow-sm/2xl 클래스가 0건이다', () => {
    for (const file of TARGET_FILES) {
      const src = read(file);
      expect(src, `${file}: slate- class`).not.toMatch(/\b(?:bg|text|border|divide|from|to|via|ring|placeholder|hover:bg|hover:text|hover:border|focus:border)-slate-/);
      expect(src, `${file}: rounded-[20/24/28/32px]`).not.toMatch(/rounded-\[(?:20|24|28|32)px\]/);
      expect(src, `${file}: shadow-sm/xl/2xl`).not.toMatch(/\bshadow-(?:sm|xl|2xl)\b/);
    }
  });

  it('index.css 는 .arcade-bar · .arcade-subbar 를 정의하고 .glow-accent 를 제거했다', () => {
    const css = read('src/index.css');
    expect(css).toContain('.arcade-bar');
    expect(css).toContain('.arcade-subbar');
    expect(css).not.toContain('.glow-accent');
  });

  it('ErrorBoundary 오류 화면은 .arcade-card · SYSTEM ERROR .arcade-bar · .arcade-btn 으로 렌더링된다', () => {
    const origError = console.error;
    console.error = () => {};
    try {
      function Bomb() {
        throw new Error('test boom');
      }
      const { container } = render(
        <ErrorBoundary resetKey="/err">
          <Bomb />
        </ErrorBoundary>,
      );
      expect(screen.getByText('SYSTEM ERROR')).toBeTruthy();
      expect(screen.getByText('화면을 불러오는 중 문제가 생겼어요')).toBeTruthy();
      expect(container.querySelector('.arcade-card')).toBeTruthy();
      expect(container.querySelector('.arcade-bar')).toBeTruthy();
      expect(screen.getByRole('button', { name: '새로고침' }).className).toContain('arcade-btn');
      expect(screen.getByRole('button', { name: '홈으로' }).className).toContain('arcade-btn');
    } finally {
      console.error = origError;
    }
  });
});

describe('AppShell 네비게이션 및 푸터 디렉토리', () => {
  const theme = { textStrong: '#18181B' };

  it('상단 네비 10개 메뉴, 오른쪽 퀴즈·MBTI CTA, 전체 허브 푸터 링크를 렌더링한다', () => {
    render(
      <AppShell theme={theme} route={parseRoute('/radar')} user={null} onLogOut={() => {}} savedMbti="FCVS">
        <div>body</div>
      </AppShell>,
    );

    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    const navLinks = within(desktopNav).getAllByRole('link');
    expect(navLinks.map((a) => a.textContent.trim())).toEqual([
      '홈',
      '구루 도감',
      '읽을거리',
      '타임머신',
      '예측',
      '레이더',
      '순위',
      '컨센서스',
      'VS 대결',
      '내 종목',
    ]);
    expect(within(desktopNav).getByRole('link', { name: '레이더' }).getAttribute('aria-current')).toBe('page');

    // 우측 CTA: /quiz 링크 + MBTI 버튼
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: '30초 구루 퀴즈' }).getAttribute('href')).toBe('/quiz');
    expect(within(header).getByRole('button', { name: '내 유형 FCVS' })).toBeTruthy();

    // 푸터 디렉토리 링크 전체 확인
    const footerNav = screen.getByRole('navigation', { name: '전체 허브 디렉토리' });
    const expectedPaths = [
      '/radar',
      '/ranking',
      '/consensus',
      '/themes',
      '/vs',
      '/match',
      '/season',
      '/search',
      '/feed',
      '/korea-funds',
      '/quiz',
      '/guide',
      '/about',
      '/privacy',
      '/styles',
      '/duo',
      '/predict',
      '/timemachine',
    ];
    const hrefs = within(footerNav).getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const p of expectedPaths) {
      expect(hrefs, `footer link ${p}`).toContain(p);
    }
  });

  it('컨센서스 메뉴는 /themes·/season·/feed 에서 활성화되고, 내 종목 메뉴는 /stock/NVDA 에서 활성화된다', () => {
    const { rerender } = render(
      <AppShell theme={theme} route={parseRoute('/themes/m7')} user={null} onLogOut={() => {}}>
        <div />
      </AppShell>,
    );
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    expect(within(desktopNav).getByRole('link', { name: '컨센서스' }).getAttribute('aria-current')).toBe('page');

    rerender(
      <AppShell theme={theme} route={parseRoute('/stock/NVDA')} user={null} onLogOut={() => {}}>
        <div />
      </AppShell>,
    );
    expect(within(desktopNav).getByRole('link', { name: '내 종목' }).getAttribute('aria-current')).toBe('page');
  });
});

describe('홈 쇼케이스 & 허브 연동 (HomeView · StockSearchView · ConsensusView)', () => {
  it('HomeView 는 WatchlistStrip 과 TODAY\'S ARCADE RADAR(할인·연속매집·옵션·허브 링크)를 렌더링한다', () => {
    const data = buildFixtureDataset();
    render(<HomeView data={data} savedMbti="FCVS" prices={PRICES_FIXTURE} />);

    expect(screen.getByTestId('watchlist-strip-empty')).toBeTruthy();
    const radar = screen.getByTestId('home-radar-spotlight');
    expect(radar).toBeTruthy();
    expect(radar.textContent).toContain("TODAY'S ARCADE RADAR");
    expect(radar.textContent).toContain('-15.0%'); // AAPL 현재 $170 vs 보고 $200
    expect(radar.textContent).toContain('4Q COMBO'); // NVDA 4분기 연속 매집
    expect(radar.textContent).toContain('PUT'); // TSLA 풋옵션

    const hrefs = within(radar).getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const p of ['/radar', '/vs', '/themes', '/quiz', '/season', '/korea-funds']) {
      expect(hrefs).toContain(p);
    }
  });

  it('StockSearchView 상세는 관심 등록 버튼 · 현재가 vs 거장 추정 보고가 배지 · 종목 맞춤 알림을 렌더링한다', () => {
    const data = buildFixtureDataset();
    render(<StockSearchView data={data} prices={PRICES_FIXTURE} ticker="AAPL" />);

    expect(screen.getByTestId('watchlist-btn-ticker-AAPL')).toBeTruthy();
    const badge = screen.getByTestId('stock-price-badge');
    expect(badge.textContent).toContain('$170.00');
    expect(badge.textContent).toContain('$200.00');
    expect(badge.textContent).toContain('-15.0% 할인');
    expect(screen.getByTestId('alert-signup').textContent).toContain('TICKER ALERT');
  });

  it('ConsensusView 는 .arcade-subbar 와 /themes·/radar·/feed·/season·/quarters 퀵바를 렌더링한다', () => {
    const data = buildFixtureDataset();
    const { container } = render(<ConsensusView data={data} savedMbti="FCVS" />);
    expect(container.querySelector('.arcade-subbar')).toBeTruthy();
    const quickBar = screen.getByTestId('consensus-quick-bar');
    const hrefs = within(quickBar).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/themes', '/radar', '/feed', '/season', '/quarters']);
  });
});

describe('v16 라우팅 · Vercel rewrites · Analytics · SEO 메타 및 프리렌더링', () => {
  it('App.jsx 는 useMarketPrices() 와 4개 신규 lazy 라우트(radar·vs·themes·quiz)를 연결한다', () => {
    const app = read('src/App.jsx');
    expect(app).toContain('useMarketPrices()');
    for (const comp of ['RadarView', 'GuruVsView', 'ThemesView', 'ArcadeQuizView']) {
      expect(app).toContain(`const ${comp} = lazy(`);
    }
    for (const routeName of ['"radar"', '"vs"', '"themes"', '"quiz"']) {
      expect(app).toContain(`case ${routeName}:`);
    }
  });

  it('vercel.json 은 radar|vs|themes|quiz 및 /vs/:pair, /themes/:slug rewrites 를 SPA fallback 앞에 둔다', () => {
    const vercel = JSON.parse(read('vercel.json'));
    const fallbackIdx = vercel.rewrites.findIndex((r) => r.source === '/((?!assets/|data/).*)');
    const vsIdx = vercel.rewrites.findIndex((r) => r.source === '/vs/:pair' && r.destination === '/vs/:pair.html');
    const themesIdx = vercel.rewrites.findIndex((r) => r.source === '/themes/:slug' && r.destination === '/themes/:slug.html');
    expect(vsIdx).toBeGreaterThan(-1);
    expect(themesIdx).toBeGreaterThan(-1);
    expect(vsIdx).toBeLessThan(fallbackIdx);
    expect(themesIdx).toBeLessThan(fallbackIdx);

    const staticPages = vercel.rewrites[2].source.match(/^\/:page\(([^)]+)\)$/)?.[1].split('|') || [];
    expect(staticPages).toEqual(expect.arrayContaining(['radar', 'vs', 'themes', 'quiz']));
  });

  it('analyticsRoute 는 /vs/[pair] 와 /themes/[slug] 를 정규화한다', () => {
    expect(analyticsRoute(parseRoute('/radar'))).toBe('/radar');
    expect(analyticsRoute(parseRoute('/quiz'))).toBe('/quiz');
    expect(analyticsRoute(parseRoute('/vs'))).toBe('/vs');
    expect(analyticsRoute(parseRoute('/vs/warren-buffett-vs-cathie-wood'))).toBe('/vs/[pair]');
    expect(analyticsRoute(parseRoute('/themes'))).toBe('/themes');
    expect(analyticsRoute(parseRoute('/themes/m7'))).toBe('/themes/[slug]');
  });

  it('seo.js 는 radar·vs·themes·quiz 와 VS/테마 동적 메타데이터를 반환한다', () => {
    for (const k of ['radar', 'vs', 'themes', 'quiz']) {
      expect(STATIC_PAGES[k]?.index).toBe(true);
      expect(routeMeta(parseRoute(`/${k}`), null)).toMatchObject({ path: `/${k}`, index: true });
    }
    const data = buildFixtureDataset();
    const vsM = routeMeta(parseRoute('/vs/warren-buffett-vs-cathie-wood'), data);
    expect(vsM).toMatchObject({ path: '/vs/warren-buffett-vs-cathie-wood', index: true });
    expect(vsM.title).toContain('워런 버핏 vs 캐시 우드');

    const themeM = routeMeta(parseRoute('/themes/m7'), data);
    expect(themeM).toMatchObject({ path: '/themes/m7', index: true });
    expect(themeM.title).toContain('매그니피센트 7');

    expect(routeMeta(parseRoute('/themes/unknown-slug'), data).index).toBe(false);
  });

  it('buildSeoPages 는 radar/vs/themes/quiz, VS 20선, 테마 6종(FAQ JSON-LD 포함) HTML 을 생성한다', () => {
    const payload = JSON.parse(read('tests/fixtures/seo/snapshot.json'));
    const template = read('index.html');
    const { data, lastmod } = datasetFromPayload(payload);
    const { files } = buildSeoPages(data, template, { siteUrl: 'https://13farcade.com', lastmod });
    const byFile = Object.fromEntries(files.map((f) => [f.file, f.html]));

    for (const f of ['radar.html', 'vs.html', 'themes.html', 'quiz.html']) {
      expect(byFile[f], f).toBeTruthy();
    }
    for (const m of POPULAR_MATCHUPS) {
      expect(byFile[`vs/${m.slug}.html`], m.slug).toBeTruthy();
      expect(byFile[`vs/${m.slug}.html`]).toContain(`https://13farcade.com/vs/${m.slug}`);
    }
    for (const t of THEMES) {
      const html = byFile[`themes/${t.slug}.html`];
      expect(html, t.slug).toBeTruthy();
      expect(html).toContain('"@type":"FAQPage"');
      expect(html).toContain(`https://13farcade.com/themes/${t.slug}`);
    }
  });

  it('prerender_seo.js 는 dist/vs·dist/themes 를 정리하되 dist/data/prices.json 은 지우지 않는다', () => {
    const src = read('scripts/prerender_seo.js');
    expect(src).toContain("path.join(DIST, 'vs')");
    expect(src).toContain("path.join(DIST, 'themes')");
    expect(src).toContain("path.join(DIST, 'data', 'snapshot.json')");
    expect(src).not.toMatch(/rm\(path\.join\(DIST,\s*['"]data['"]\)/);
  });
});

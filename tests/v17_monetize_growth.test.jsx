// @vitest-environment jsdom
// v17: 수익화 Phase 1~2 (AdSlot·/privacy·/guide·/about·도서 제휴·share.js·일일 퀴즈·통합 공유 바)
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { AD_CONFIG, AD_PLACEMENTS, PROMO_CONFIG, pickAd } from '../src/lib/ads.js';
import { AdSlot } from '../src/components/AdSlot.jsx';
import { GuidePage, PrivacyPage, ServiceAboutPage } from '../src/components/InfoPages.jsx';
import { GURU_BOOKS, COUPANG_DISCLOSURE, GENERIC_AFFILIATE_DISCLOSURE, isValidAffiliateUrl, affiliateProvider } from '../src/data/guruBooks.js';
import { GuruBooks } from '../src/components/GuruBooks.jsx';
import { buildShareUrl, shareNative, openXShare, copyShareText } from '../src/lib/share.js';
import { ArcadeQuizView, dailyKstSeed } from '../src/components/ArcadeQuizView.jsx';
import { ThemesView } from '../src/components/ThemesView.jsx';
import { GuruVsView } from '../src/components/GuruVsView.jsx';
import { KoreaFundsView } from '../src/components/KoreaFundsView.jsx';
import { buildQuizRound } from '../src/lib/arcadeQuiz.js';
import { buildStockIndex, consensusHoldings } from '../src/lib/consensus.js';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

afterEach(() => {
  cleanup();
  document.head.querySelectorAll('script[data-ad-loader]').forEach((s) => s.remove());
  delete window.adsbygoogle;
  vi.restoreAllMocks();
});

const h = (guruId, ticker, weight, extra = {}) => ({
  guruId,
  ticker,
  companyName: ticker,
  weight,
  valueUsd: weight * 1e7,
  prevValueUsd: weight * 0.9e7,
  positionType: 'STOCK',
  kind: 'hold',
  pct: null,
  source: 'sec',
  ...extra,
});

const g = (id, nameKr, firmName, extra = {}) => ({
  id,
  nameKr,
  nameEn: id,
  firmName,
  category: 'guru',
  mbtiType: 'FCVS',
  periodOfReport: '2026-09-30',
  quarter: '2026-Q3',
  portfolioValueUsd: 50e9,
  top5Weight: 60,
  isStale: false,
  isLegacy: false,
  isBroad: false,
  ...extra,
});

function fixtureData() {
  const gurus = [
    g('warren-buffett', '워런 버핏', 'Berkshire Hathaway', { portfolioValueUsd: 300e9, top5Weight: 72.5 }),
    g('cathie-wood', '캐시 우드', 'ARK Investment', { portfolioValueUsd: 12e9, top5Weight: 42.0 }),
    g('nps', '국민연금', '국민연금공단', { category: 'institution', portfolioValueUsd: 110e9, top5Weight: 24.5 }),
    g('kic', '한국투자공사 (KIC)', '한국투자공사', { category: 'institution', portfolioValueUsd: 40e9, top5Weight: 22.0 }),
  ];
  const holdingsByGuru = {
    'warren-buffett': [
      h('warren-buffett', 'AAPL', 26, { kind: 'reduce', pct: 10 }),
      h('warren-buffett', 'AXP', 16, { kind: 'hold' }),
      h('warren-buffett', 'KO', 11, { kind: 'hold' }),
      h('warren-buffett', 'NVDA', 0, { kind: 'sell', pct: 100 }),
    ],
    'cathie-wood': [
      h('cathie-wood', 'TSLA', 14, { kind: 'add', pct: 15 }),
      h('cathie-wood', 'NVDA', 11, { kind: 'new' }),
      h('cathie-wood', 'AAPL', 4, { kind: 'add', pct: 20 }),
      h('cathie-wood', 'MSFT', 3.5, { kind: 'new' }),
    ],
    nps: [
      h('nps', 'AAPL', 7.5, { kind: 'add', pct: 3 }),
      h('nps', 'MSFT', 6.8, { kind: 'add', pct: 4 }),
      h('nps', 'NVDA', 6.4, { kind: 'add', pct: 8 }),
    ],
    kic: [
      h('kic', 'AAPL', 6.5, { kind: 'hold' }),
      h('kic', 'MSFT', 6.2, { kind: 'add', pct: 2 }),
      h('kic', 'NVDA', 5.8, { kind: 'add', pct: 6 }),
    ],
  };
  const holdings = Object.values(holdingsByGuru).flat();
  const gurusById = Object.fromEntries(gurus.map((x) => [x.id, x]));
  return {
    status: 'ready',
    source: 'live',
    gurus,
    allGurus: gurus,
    gurusById,
    holdings,
    holdingsByGuru,
    stocks: buildStockIndex(holdings),
    consensusStocks: buildStockIndex(consensusHoldings(holdings, gurusById)),
    npsId: 'nps',
    quarter: '2026-Q3',
    latestPeriod: '2026-09-30',
  };
}

describe('v17 광고 설정 및 AdSlot 안전성', () => {
  it('AD_PLACEMENTS 9개 슬롯이 확장되고 모든 실제 ID는 빈 문자열 유지', () => {
    expect(AD_PLACEMENTS).toEqual(['guru', 'stock', 'guide', 'korea-funds', 'theme', 'vs', 'consensus', 'ranking', 'radar']);
    expect(AD_CONFIG.adsense.client).toBe('');
    for (const p of AD_PLACEMENTS) {
      expect(AD_CONFIG.adfit[p]).toBe('');
      expect(AD_CONFIG.adsense.slots[p]).toBe('');
      expect(pickAd(p, AD_CONFIG)).toBeNull();
    }
    expect(PROMO_CONFIG.x.handle).toBe('13FArcade');
  });

  it('AdSense 컨테이너는 중립 스타일(비 .arcade-card)·w-full·min-h-[250px]·ins.width=100%', () => {
    const config = {
      adfit: {},
      adsense: { client: 'ca-pub-1234567890123456', slots: { guide: '9876543210' } },
    };
    render(<AdSlot placement="guide" pageKey="guide" config={config} />);
    const aside = screen.getByTestId('ad-slot-guide');
    expect(aside.className).not.toContain('arcade-card');
    expect(aside.className).toContain('border-zinc-300');
    expect(aside.className).toContain('bg-arcade-cream/80');

    const label = screen.getByText('광고');
    expect(label.className).toContain('text-zinc-600');

    const inner = aside.querySelector('div[class*="w-full"]');
    expect(inner).toBeTruthy();
    expect(inner.className).toContain('block');
    expect(inner.className).toContain('min-h-[250px]');

    const ins = aside.querySelector('ins.adsbygoogle');
    expect(ins.style.width).toBe('100%');
    expect(ins.style.display).toBe('block');
  });

  it('IntersectionObserver 지원 환경에서는 뷰포트 진입 시에만 push({}) 호출', () => {
    let ioCallback = null;
    const disconnect = vi.fn();
    const observe = vi.fn();
    const origIO = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      constructor(cb) {
        ioCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
    };
    try {
      const config = {
        adfit: {},
        adsense: { client: 'ca-pub-1234567890123456', slots: { vs: '1122334455' } },
      };
      render(<AdSlot placement="vs" pageKey="a-vs-b" config={config} />);
      expect(observe).toHaveBeenCalledTimes(1);
      expect(window.adsbygoogle).toBeUndefined();

      ioCallback([{ isIntersecting: false }]);
      expect(window.adsbygoogle).toBeUndefined();

      ioCallback([{ isIntersecting: true }]);
      expect(window.adsbygoogle).toHaveLength(1);
      expect(disconnect).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.IntersectionObserver = origIO;
    }
  });
});

describe('v17 안내 페이지 (/privacy · /about · /guide)', () => {
  it('/privacy: Google DART 쿠키·정책/옵트아웃 링크·조건부 쿠팡 제휴 문구 포함, 광고 없음', () => {
    render(<PrivacyPage />);
    const text = document.body.textContent;
    expect(text).toContain('Google DART 쿠키');
    expect(text).toContain('표시되는 경우 쿠팡 파트너스');
    expect(screen.queryByTestId('ad-slot-privacy')).toBeNull();
    expect(screen.queryByTestId('promo-slot-privacy')).toBeNull();

    const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://policies.google.com/technologies/ads');
    expect(hrefs).toContain('https://www.aboutads.info/choices/');
    expect(hrefs).toContain('https://adssettings.google.com');
  });

  it('/about: 기관 수(47개)가 제목과 주간 동기화 문구에서 일치하고 광고 없음', () => {
    render(<ServiceAboutPage />);
    const text = document.body.textContent;
    expect(text).toContain(`${SEC_GURUS.length}개 기관 선정 기준`);
    expect(text).toContain(`${SEC_GURUS.length}개 기관의 최신 13F-HR`);
    expect(text).not.toContain('46개 기관');
    expect(screen.queryByTestId('ad-slot-about')).toBeNull();
    expect(screen.queryByTestId('promo-slot-about')).toBeNull();
  });

  it('/guide: 세금·수수료 기초 및 ETF 비교 섹션과 guide 광고 슬롯 배치', () => {
    render(<GuidePage />);
    expect(screen.getByRole('heading', { name: '미국주식 13F 투자자 세금·수수료 기초' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ETF vs 거장 13F 포트폴리오 활용법' })).toBeTruthy();
    const text = document.body.textContent;
    expect(text).toContain('250만 원');
    expect(text).toContain('15%');
    expect(text).toContain('45일 지연');
    expect(screen.getByTestId('promo-slot-guide')).toBeTruthy();
  });
});

describe('v17 도서 제휴 확장 (guruBooks · GuruBooks)', () => {
  it('25명 이상 구루에 실존 도서가 채워져 있고 모든 affiliateUrl 은 빈 문자열', () => {
    const keys = Object.keys(GURU_BOOKS);
    const validIds = new Set(SEC_GURUS.map((x) => x.id));
    expect(keys.length).toBeGreaterThanOrEqual(25);
    for (const id of keys) {
      expect(validIds.has(id), id).toBe(true);
      for (const b of GURU_BOOKS[id]) {
        expect(b.affiliateUrl).toBe('');
      }
    }
  });

  it('교보문고·예스24·링크프라이스 HTTPS 도메인 허용 및 불량 URL 차단', () => {
    expect(isValidAffiliateUrl('https://product.kyobobook.co.kr/detail/S000001')).toBe(true);
    expect(isValidAffiliateUrl('https://www.yes24.com/Product/Goods/123')).toBe(true);
    expect(isValidAffiliateUrl('https://ac.linkprice.com/click?a=1')).toBe(true);
    expect(isValidAffiliateUrl('http://www.yes24.com/Product/Goods/123')).toBe(false);
    expect(isValidAffiliateUrl('https://evil.com/kyobobook.co.kr')).toBe(false);
    expect(isValidAffiliateUrl('javascript:alert(1)')).toBe(false);

    expect(affiliateProvider('https://www.kyobobook.co.kr/book').label).toBe('교보문고에서 보기');
    expect(affiliateProvider('https://www.yes24.com/book').label).toBe('예스24에서 보기');

    render(
      <GuruBooks
        guruId="warren-buffett"
        books={{
          'warren-buffett': [
            { title: '테스트 도서', author: '저자', reason: '이유', affiliateUrl: 'https://www.yes24.com/Product/Goods/1' },
          ],
        }}
      />,
    );
    expect(screen.getByRole('link', { name: /예스24에서 보기/ }).getAttribute('rel')).toContain('sponsored');
    expect(screen.getByTestId('coupang-disclosure').textContent).toBe(GENERIC_AFFILIATE_DISCLOSURE);
    expect(COUPANG_DISCLOSURE).toBe('이 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.');
  });
});

describe('v17 통합 공유 유틸 (src/lib/share.js)', () => {
  it('buildShareUrl 이 통일된 UTM 쿼리를 생성한다', () => {
    const u = buildShareUrl('/vs/warren-buffett-vs-cathie-wood', {
      source: 'x',
      campaign: 'guru_vs',
      content: 'pair_1',
    });
    const parsed = new URL(u);
    expect(parsed.origin).toBe('https://13farcade.com');
    expect(parsed.pathname).toBe('/vs/warren-buffett-vs-cathie-wood');
    expect(parsed.searchParams.get('utm_source')).toBe('x');
    expect(parsed.searchParams.get('utm_medium')).toBe('share');
    expect(parsed.searchParams.get('utm_campaign')).toBe('guru_vs');
    expect(parsed.searchParams.get('utm_content')).toBe('pair_1');

    const u2 = buildShareUrl('themes/m7', { source: 'native', campaign: 'themes' });
    expect(u2).toContain('https://13farcade.com/themes/m7?utm_source=native&utm_medium=share&utm_campaign=themes');
    expect(u2).not.toContain('utm_content=');
  });

  it('shareNative · openXShare · copyShareText 안전 동작', async () => {
    const shareFn = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', { value: shareFn, configurable: true });
    expect(await shareNative({ title: 'T', text: 'B', url: 'https://13farcade.com/quiz' })).toBe(true);
    expect(shareFn).toHaveBeenCalledWith({ title: 'T', text: 'B', url: 'https://13farcade.com/quiz' });

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const intent = openXShare({ text: '안녕 #13F', url: 'https://13farcade.com/quiz' });
    expect(intent).toContain('https://x.com/intent/post?');
    expect(openSpy).toHaveBeenCalledWith(intent, '_blank', 'noopener,noreferrer');

    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    expect(await copyShareText('hello')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });
});

describe('v17 일일 퀴즈 · 공유 바 · 무광고 불변식', () => {
  it('dailyKstSeed 가 UTC -> KST 날짜 전환을 정확히 계산한다', () => {
    expect(dailyKstSeed(new Date('2026-12-18T14:59:59Z'))).toBe(20261218); // KST 23:59:59
    expect(dailyKstSeed(new Date('2026-12-18T15:00:00Z'))).toBe(20261219); // KST 00:00:00
  });

  it('ArcadeQuizView 에 광고가 전혀 없고, 결과 화면에 시맨틱 링크·알림 CTA·공유 바가 있다', () => {
    const quizSrc = read('src/components/ArcadeQuizView.jsx');
    expect(quizSrc).not.toMatch(/<AdSlot\b/);

    const data = fixtureData();
    const round = buildQuizRound(data, { seed: 7, count: 5 });
    render(<ArcadeQuizView data={data} initialSeed={7} />);

    expect(screen.getByTestId('quiz-daily-badge').textContent).toContain('오늘의 13F 퀴즈');
    for (const q of round) {
      fireEvent.click(screen.getByTestId(`quiz-choice-${q.answerIndex}`));
      fireEvent.click(screen.getByTestId('quiz-next'));
    }

    expect(screen.getByTestId('quiz-grade-card')).toBeTruthy();
    expect(screen.getByTestId('quiz-share-native')).toBeTruthy();
    expect(screen.getByTestId('quiz-share-x')).toBeTruthy();
    expect(screen.getByTestId('quiz-copy-link')).toBeTruthy();
    expect(screen.getByTestId('alert-signup')).toBeTruthy();

    const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/mbti');
    expect(hrefs).toContain('/vs');
  });

  it('ThemesView · GuruVsView · KoreaFundsView 에 공유 바·시맨틱 링크·안전 광고 슬롯 배치', () => {
    const data = fixtureData();

    const t = render(<ThemesView data={data} slug="m7" />);
    expect(screen.getByTestId('theme-share-bar')).toBeTruthy();
    expect(screen.getByTestId('promo-slot-theme')).toBeTruthy();
    t.unmount();

    const v = render(<GuruVsView data={data} pair="warren-buffett-vs-cathie-wood" />);
    expect(screen.getByTestId('vs-share-native')).toBeTruthy();
    expect(screen.getByTestId('promo-slot-vs')).toBeTruthy();
    expect(document.querySelector('a[href="/stock/AAPL"]')).toBeTruthy();
    v.unmount();

    render(<KoreaFundsView data={data} />);
    expect(screen.getByTestId('korea-funds-share-bar')).toBeTruthy();
    expect(screen.getByTestId('promo-slot-korea-funds')).toBeTruthy();
    expect(document.querySelector('a[href="/stock/AAPL"]')).toBeTruthy();
  });
});

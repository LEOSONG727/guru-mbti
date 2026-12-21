// @vitest-environment jsdom
// v18 LIVE SIGNAL — SEC 13D/Form 4 · Google News RSS · Gemini 요약 · UI 매칭 검증
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import {
  SIGNAL_GURUS,
  unwrapBingNewsUrl,
  parseBingNewsRss,
  parseGoogleNewsRss,
  extractTickersFromText,
  fetchSecRealTimeSignals,
  fetchGuruNewsSignals,
  summarizeSignalsWithGemini,
  mergeSignals,
  syncSignals,
} from '../scripts/lib/signals.js';
import {
  loadGuruSignals,
  resetGuruSignalsCache,
  signalsForGuru,
  signalsForTicker,
  matchSignalTo13F,
} from '../src/lib/signalSource.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { RadarView } from '../src/components/RadarView.jsx';
import { GuruDetailV4 } from '../src/components/GuruDetailV4.jsx';
import { StockSearchView } from '../src/components/StockSearchView.jsx';
import { HomeView } from '../src/components/GuruDex.jsx';
import { SignalCard } from '../src/components/SignalCard.jsx';
import { buildSeoPages } from '../scripts/lib/seo/render.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

afterEach(() => {
  cleanup();
  resetGuruSignalsCache();
});

function makeFixture() {
  const gurus = [
    mapGuruRow({
      id: 'michael-burry',
      name_en: 'Michael Burry',
      name_kr: '마이클 버리',
      firm_name: 'Scion Asset Management',
      category: 'guru',
      mbti_type: 'FCVA',
      portfolio_value_usd: 150000000,
      quarter: '2026-Q3',
      period_of_report: '2026-09-30',
      filing_date: '2026-11-16',
    }),
    mapGuruRow({
      id: 'bill-ackman',
      name_en: 'Bill Ackman',
      name_kr: '빌 애크먼',
      firm_name: 'Pershing Square Capital',
      category: 'guru',
      mbti_type: 'FCVA',
      portfolio_value_usd: 12000000000,
      quarter: '2026-Q3',
      period_of_report: '2026-09-30',
      filing_date: '2026-11-16',
    }),
  ];
  const holdings = [
    mapHoldingRow({
      guru_id: 'bill-ackman',
      ticker: 'GOOGL',
      company_name: 'Alphabet',
      weight: 14.2,
      value_usd: 1700000000,
      change_code: 'HOLD',
      position_type: 'STOCK',
      quarter: '2026-Q3',
      period_of_report: '2026-09-30',
    }),
    mapHoldingRow({
      guru_id: 'michael-burry',
      ticker: 'NVDA',
      company_name: 'NVIDIA',
      weight: 25.0,
      value_usd: 37500000,
      change_code: 'NEW',
      position_type: 'PUT',
      quarter: '2026-Q3',
      period_of_report: '2026-09-30',
    }),
    mapHoldingRow({
      guru_id: 'bill-ackman',
      ticker: 'AAPL',
      company_name: 'Apple',
      weight: 5.0,
      value_usd: 600000000,
      change_code: 'NEW',
      position_type: 'STOCK',
      quarter: '2026-Q3',
      period_of_report: '2026-09-30',
    }),
  ];
  return finalizeDataset({ gurus, holdings, lastSyncedAt: '2026-12-15T00:00:00Z' }, 'live');
}

const SAMPLE_SIGNALS = {
  status: 'ready',
  updatedAt: '2026-12-19T00:00:00.000Z',
  signals: [
    {
      id: 'sig-1',
      guruId: 'bill-ackman',
      guruNameKr: '빌 애크먼',
      type: 'interview',
      stance: 'bullish',
      titleKr: '빌 애크먼, CNBC서 알파벳 AI 인프라 긍정 평가',
      summaryKr: '인터뷰에서 알파벳의 검색·클라우드 AI 투자 효율을 강조하며 장기 보유 기조를 재확인했습니다.',
      tickers: ['GOOGL', 'TSLA'],
      sourceName: 'CNBC',
      url: 'https://www.cnbc.com/example-ackman',
      publishedAt: '2026-12-18T14:00:00.000Z',
      aiSummarized: true,
    },
    {
      id: 'sig-2',
      guruId: 'michael-burry',
      guruNameKr: '마이클 버리',
      type: 'x_post',
      stance: 'bearish',
      titleKr: '마이클 버리, X에서 AI 반도체 밸류에이션 경고',
      summaryKr: '반도체 과열과 설비투자 피크 가능성을 언급하며 신중한 접근이 필요하다는 견해를 밝혔습니다.',
      tickers: ['NVDA'],
      sourceName: 'Reuters',
      url: 'https://www.reuters.com/example-burry',
      publishedAt: '2026-12-17T09:00:00.000Z',
      aiSummarized: true,
    },
    {
      id: 'sig-3',
      guruId: 'bill-ackman',
      guruNameKr: '빌 애크먼',
      type: 'sec_13d',
      stance: 'neutral',
      titleKr: '빌 애크먼 · SEC 13D/A 정정 공시 제출',
      summaryKr: 'Pershing Square가 SEC EDGAR에 13D/A 정정 공시를 제출했습니다.',
      tickers: ['GOOGL'],
      sourceName: 'SEC EDGAR (SC 13D/A)',
      url: 'https://www.sec.gov/Archives/edgar/data/1336528/example.htm',
      publishedAt: '2026-12-16T12:00:00.000Z',
      aiSummarized: false,
    },
  ],
};

describe('v18 신호 수집 파이프라인 (scripts/lib/signals.js)', () => {
  it('SIGNAL_GURUS 는 20명의 주요 구루를 포함한다', () => {
    expect(SIGNAL_GURUS.length).toBe(20);
    expect(SIGNAL_GURUS.some((g) => g.id === 'michael-burry')).toBe(true);
    expect(SIGNAL_GURUS.some((g) => g.id === 'bill-ackman')).toBe(true);
  });

  it('parseGoogleNewsRss 는 CDATA·엔티티·언론사 접미사를 깨끗이 파싱한다', () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item>
        <title><![CDATA[Bill Ackman says Alphabet &amp; AI look cheap - CNBC]]></title>
        <link>https://news.google.com/rss/articles/abc</link>
        <pubDate>Fri, 18 Dec 2026 14:00:00 GMT</pubDate>
        <source url="https://cnbc.com">CNBC</source>
      </item>
      <item>
        <title>Bad link skipped</title>
        <link>javascript:alert(1)</link>
        <pubDate>Fri, 18 Dec 2026 14:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
    const items = parseGoogleNewsRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Bill Ackman says Alphabet & AI look cheap');
    expect(items[0].sourceName).toBe('CNBC');
    expect(items[0].publishedAt).toBe('2026-12-18T14:00:00.000Z');
  });

  it('unwrapBingNewsUrl 과 parseBingNewsRss 는 원문 직링크와 요약을 추출한다', () => {
    const wrapped = 'https://www.bing.com/news/apiclick.aspx?ref=FexRss&url=https%3A%2F%2Fseekingalpha.com%2Fnews%2F4683643-burry&mkt=en-US';
    expect(unwrapBingNewsUrl(wrapped)).toBe('https://seekingalpha.com/news/4683643-burry');
    expect(unwrapBingNewsUrl('https://www.cnbc.com/direct')).toBe('https://www.cnbc.com/direct');

    const xml = `<?xml version="1.0"?><rss><channel><item>
      <title>Michael Burry buys Nvidia calls</title>
      <link>${wrapped.replace(/&/g, '&amp;')}</link>
      <description>Burry closed puts on $NVDA and bought calls.</description>
      <pubDate>Thu, 17 Dec 2026 04:18:00 GMT</pubDate>
      <News:Source>Seeking Alpha</News:Source>
    </item></channel></rss>`;
    const items = parseBingNewsRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0].link).toBe('https://seekingalpha.com/news/4683643-burry');
    expect(items[0].sourceName).toBe('Seeking Alpha');
    expect(items[0].description).toContain('$NVDA');
  });

  it('fetchGuruNewsSignals 는 Bing 우선, 실패 시 Google RSS fallback 한다', async () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const calls = [];
    const fetchMock = vi.fn(async (url) => {
      calls.push(url);
      if (url.includes('bing.com')) return { ok: false, status: 503 };
      return {
        ok: true,
        text: async () => `<rss><channel><item>
          <title>Bill Ackman discusses $GOOGL stake on CNBC - CNBC</title>
          <link>https://news.google.com/rss/articles/ackman</link>
          <pubDate>Fri, 18 Dec 2026 10:00:00 GMT</pubDate>
          <source>CNBC</source>
        </item></channel></rss>`,
      };
    });
    const res = await fetchGuruNewsSignals([SIGNAL_GURUS[2]], { fetchImpl: fetchMock, delayMs: 0, now });
    expect(calls[0]).toContain('bing.com/news/search');
    expect(calls[1]).toContain('bing.com/news/search'); // v18.2: 이름만으로 한 번 더
    expect(calls[2]).toContain('news.google.com/rss/search');
    expect(res).toHaveLength(1);
    expect(res[0].feed).toBe('google');
    expect(res[0].tickers).toContain('GOOGL');
    expect(res[0].rawType).toBe('interview');
  });

  it('syncSignals 는 Gemini 키가 있으면 기존 aiSummarized=false 항목을 백필하고 irrelevant 는 제거한다', async () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const existingData = {
      version: 1,
      signals: [
        {
          id: 'old-keep',
          guruId: 'michael-burry',
          guruNameKr: '마이클 버리',
          type: 'news',
          stance: 'neutral',
          titleKr: 'Burry sees risk for Nvidia',
          summaryKr: 'Burry warns about NVDA valuation.',
          tickers: ['NVDA'],
          sourceName: 'Yahoo',
          url: 'https://finance.yahoo.com/1',
          publishedAt: '2026-12-18T10:00:00.000Z',
          aiSummarized: false,
        },
        {
          id: 'old-drop',
          guruId: 'warren-buffett',
          guruNameKr: '워런 버핏',
          type: 'news',
          stance: 'neutral',
          titleKr: 'Random clickbait listicle',
          summaryKr: 'Unrelated generic article.',
          tickers: [],
          sourceName: 'Blog',
          url: 'https://example.com/spam',
          publishedAt: '2026-12-18T09:00:00.000Z',
          aiSummarized: false,
        },
      ],
    };
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify([
                    { idx: 0, relevant: true, titleKr: '버리, 엔비디아 리스크 지적', summaryKr: '엔비디아 밸류에이션 리스크를 경고했습니다.', tickers: ['NVDA'], stance: 'bearish', type: 'news' },
                    { idx: 1, relevant: false, titleKr: '제외', summaryKr: '제외', tickers: [], stance: 'neutral', type: 'news' },
                  ]),
                }],
              },
            }],
          }),
        };
      }
      if (url.includes('data.sec.gov')) return { ok: true, json: async () => ({ filings: { recent: { form: [] } } }) };
      return { ok: false, status: 503 };
    });

    const out = await syncSignals({ existingData, gurus: [SIGNAL_GURUS[1]], apiKey: 'k', fetchImpl: fetchMock, delayMs: 0, now });
    expect(out.signals).toHaveLength(1);
    expect(out.signals[0]).toMatchObject({ id: 'old-keep', aiSummarized: true, titleKr: '버리, 엔비디아 리스크 지적', stance: 'bearish' });
  });

  it('extractTickersFromText 는 $TICKER · 거래소 표기 · 기업명을 추출하고 불용어를 제외한다', () => {
    expect(extractTickersFromText('SEC CEO buys $NVDA and (NASDAQ: GOOGL) plus Berkshire Hathaway')).toEqual(
      expect.arrayContaining(['NVDA', 'GOOGL', 'BRK.B']),
    );
    expect(extractTickersFromText('SEC AI CEO CFO CNBC')).toEqual([]);
  });

  it('fetchSecRealTimeSignals 는 최근 13D/13G·Form 4 만 필터링해 EDGAR URL 을 만든다', async () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const secClient = {
      getJson: vi.fn(async () => ({
        filings: {
          recent: {
            form: ['13F-HR', 'SC 13D/A', '4', 'SC 13D'],
            filingDate: ['2026-12-15', '2026-12-10', '2026-12-05', '2025-01-01'],
            accessionNumber: ['0001-26-000001', '0001-26-000002', '0001-26-000003', '0001-25-000009'],
            primaryDocument: ['f13.xml', 'sc13da.htm', 'xslF345X05/form4.xml', 'old.htm'],
          },
        },
      })),
    };
    const res = await fetchSecRealTimeSignals([SIGNAL_GURUS[2]], { secClient, maxAgeDays: 45, now });
    expect(res).toHaveLength(2);
    expect(res[0].rawType).toBe('sec_13d');
    expect(res[0].url).toContain('sc13da.htm');
    expect(res[1].rawType).toBe('sec_form4');
    expect(res[1].url).toContain('form4.xml');
    // v18.2: 사람이 여는 링크는 SEC 가 표로 보여 주는 xsl 버전
    expect(res[1].url).toContain('xslF345X05/form4.xml');
  });

  it('summarizeSignalsWithGemini: 정상 JSON 요약, irrelevant 필터링, 키 부재/실패 fallback', async () => {
    const raw = [
      {
        id: 'n1',
        guruId: 'michael-burry',
        guruNameKr: '마이클 버리',
        guruNameEn: 'Michael Burry',
        firm: 'Scion',
        rawType: 'x_post',
        sourceName: 'Reuters',
        rawTitle: 'Michael Burry posts warning on $NVDA on X',
        url: 'https://reuters.com/1',
        publishedAt: '2026-12-18T00:00:00Z',
        tickers: ['NVDA'],
      },
      {
        id: 'n2',
        guruId: 'bill-ackman',
        guruNameKr: '빌 애크먼',
        guruNameEn: 'Bill Ackman',
        firm: 'Pershing Square',
        rawType: 'news',
        sourceName: 'Tabloid',
        rawTitle: 'Bill Ackman plays tennis charity match',
        url: 'https://example.com/tennis',
        publishedAt: '2026-12-18T00:00:00Z',
        tickers: [],
      },
    ];

    const fetchOk = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify([
                { idx: 0, relevant: true, titleKr: '버리, 엔비디아 과열 경고 발언', summaryKr: 'X를 통해 AI 반도체 밸류에이션 부담을 지적했습니다.', tickers: ['NVDA'], stance: 'bearish', type: 'x_post' },
                { idx: 1, relevant: false, titleKr: '제외', summaryKr: '제외', tickers: [], stance: 'neutral', type: 'news' },
              ]),
            }],
          },
        }],
      }),
    }));

    const aiRes = await summarizeSignalsWithGemini(raw, { apiKey: 'test-key', fetchImpl: fetchOk });
    expect(aiRes).toHaveLength(1);
    expect(aiRes[0]).toMatchObject({
      id: 'n1',
      titleKr: '버리, 엔비디아 과열 경고 발언',
      stance: 'bearish',
      type: 'x_post',
      tickers: ['NVDA'],
      aiSummarized: true,
    });

    // 키 없음 fallback (키워드 기반 warning -> bearish)
    const fbRes = await summarizeSignalsWithGemini([raw[0]], { apiKey: '' });
    expect(fbRes).toHaveLength(1);
    expect(fbRes[0].aiSummarized).toBe(false);
    expect(fbRes[0].stance).toBe('bearish');

    // API 오류 fallback
    const fetchFail = vi.fn(async () => ({ ok: false, status: 500 }));
    const errRes = await summarizeSignalsWithGemini([raw[0]], { apiKey: 'test-key', fetchImpl: fetchFail });
    expect(errRes).toHaveLength(1);
    expect(errRes[0].aiSummarized).toBe(false);
  });

  it('mergeSignals 는 중복 제거 시 AI 요약 버전을 보존하고 60일 초과 항목을 제외한다', () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const existing = [
      { id: 'a', aiSummarized: true, titleKr: 'AI 요약', publishedAt: '2026-12-10T00:00:00Z' },
      { id: 'old', aiSummarized: true, titleKr: '오래됨', publishedAt: '2026-09-01T00:00:00Z' },
    ];
    const incoming = [
      { id: 'a', aiSummarized: false, titleKr: 'fallback', publishedAt: '2026-12-10T00:00:00Z' },
      { id: 'b', aiSummarized: false, titleKr: '신규', publishedAt: '2026-12-18T00:00:00Z' },
    ];
    const merged = mergeSignals(existing, incoming, { maxAgeDays: 60, maxItems: 60, now });
    expect(merged.map((s) => s.id)).toEqual(['b', 'a']);
    expect(merged[1].titleKr).toBe('AI 요약');
  });
});

describe('v18 signalSource 로더 및 "말 vs 실제 13F" 매칭', () => {
  it('loadGuruSignals 가 /data/signals.json 을 로드하고 정규화한다', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => SAMPLE_SIGNALS,
    }));
    const res = await loadGuruSignals(mockFetch);
    expect(res.status).toBe('ready');
    expect(res.signals).toHaveLength(3);
  });

  it('matchSignalTo13F 는 보유 비중 · 풋옵션 · 미보유 상태를 정확히 구분한다', () => {
    const data = makeFixture();
    const m1 = matchSignalTo13F(SAMPLE_SIGNALS.signals[0], data);
    expect(m1[0]).toMatchObject({ ticker: 'GOOGL', holdingStatus: 'held', label: '13F 보유 14.2%' });
    expect(m1[1]).toMatchObject({ ticker: 'TSLA', holdingStatus: 'none', label: '최신 13F 미보유' });

    const m2 = matchSignalTo13F(SAMPLE_SIGNALS.signals[1], data);
    expect(m2[0]).toMatchObject({ ticker: 'NVDA', holdingStatus: 'put', label: '13F 풋옵션' });

    expect(signalsForGuru(SAMPLE_SIGNALS.signals, 'bill-ackman')).toHaveLength(2);
    expect(signalsForTicker(SAMPLE_SIGNALS.signals, 'nvda')).toHaveLength(1);
  });
});

describe('v18 LIVE SIGNAL UI 연동 및 SEO RSS', () => {
  it('RadarView: LIVE 탭 및 필터 버튼(SEC 공시 · 약세) 동작', () => {
    const data = makeFixture();
    render(<RadarView data={data} signals={SAMPLE_SIGNALS} initialTab="live" />);
    const panel = screen.getByTestId('radar-live-panel');
    expect(within(panel).getAllByTestId('signal-card')).toHaveLength(3);

    fireEvent.click(within(panel).getByRole('button', { name: 'SEC 공시' }));
    expect(within(panel).getAllByTestId('signal-card')).toHaveLength(1);

    fireEvent.click(within(panel).getByRole('button', { name: '약세' }));
    expect(within(panel).getAllByTestId('signal-card')).toHaveLength(1);
    expect(panel.textContent).toContain('마이클 버리');
    expect(panel.textContent).toContain('13F 풋옵션');
  });

  it('HomeView, GuruDetailV4, StockSearchView 에 LIVE SIGNAL 섹션이 노출된다', () => {
    const data = makeFixture();
    const { unmount: u1 } = render(<HomeView data={data} signals={SAMPLE_SIGNALS} />);
    expect(screen.getByTestId('home-live-signals')).toBeTruthy();
    expect(screen.getByTestId('home-live-signals').textContent).toContain('빌 애크먼');
    u1();

    const { unmount: u2 } = render(<GuruDetailV4 data={data} guruId="bill-ackman" signals={SAMPLE_SIGNALS} />);
    expect(screen.getByTestId('guru-live-signals')).toBeTruthy();
    expect(screen.getByTestId('guru-live-signals').textContent).toContain('13F 보유 14.2%');
    u2();

    render(<StockSearchView data={data} ticker="NVDA" signals={SAMPLE_SIGNALS} />);
    expect(screen.getByTestId('stock-live-signals')).toBeTruthy();
    expect(screen.getByTestId('stock-live-signals').textContent).toContain('AI 반도체 밸류에이션 경고');
  });

  it('SignalCard 는 아케이드 카드로 그려지고, 원문 링크는 새 창 + noopener 로 연다', () => {
    const data = makeFixture();
    const { container } = render(<SignalCard signal={SAMPLE_SIGNALS.signals[0]} data={data} />);
    const card = container.querySelector('article');
    expect(card.className).toContain('arcade-card');
    expect(card.className).not.toMatch(/\bslate-|\bshadow-(?:sm|2xl)\b/);
    expect(container.querySelector('.break-keep')).toBeTruthy();
    const source = within(card).getByRole('link', { name: /원문 보기/ });
    expect(source.getAttribute('target')).toBe('_blank');
    expect(source.getAttribute('rel')).toContain('noopener');
  });

  it('buildSeoPages 는 /radar 정적 HTML 및 rssItems 에 LIVE SIGNAL 을 포함한다', () => {
    const data = makeFixture();
    const template = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const out = buildSeoPages(data, template, {
      siteUrl: 'https://13farcade.com',
      lastmod: '2026-12-15T00:00:00Z',
      signals: SAMPLE_SIGNALS,
    });
    const radarHtml = out.files.find((f) => f.file === 'radar.html')?.html || '';
    expect(radarHtml).toContain('최근 구루 실시간 발언 · SEC 속보');
    expect(radarHtml).toContain('빌 애크먼, CNBC서 알파벳 AI 인프라 긍정 평가');
    expect(out.rssItems.some((it) => String(it.guid || '').startsWith('signal:'))).toBe(true);
  });
});

describe('v18.3 속보 동기화 일정 (KST 평일 아침·저녁)', () => {
  it('KST 월~금 08:05 = UTC 일~목 23:05, KST 월~금 21:05 = UTC 월~금 12:05', () => {
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/sync-signals.yml'), 'utf8');
    expect(wf).toContain("cron: '5 23 * * 0-4'");
    expect(wf).toContain("cron: '5 12 * * 1-5'");
    // 예전 일정은 UTC 요일 1-5 로 23시를 잡아 KST 월요일 아침이 빠졌다
    expect(wf).not.toContain("'0 12,23 * * 1-5'");
  });
});

// v18.5 속보 원문 링크: Google News 중계 주소 → 언론사 원문 주소
import { describe, it, expect, vi } from 'vitest';
import {
  isGoogleNewsUrl,
  googleNewsArticleId,
  decodeLegacyGoogleNewsId,
  parseDecodingParams,
  parseBatchExecuteResponse,
  resolveGoogleNewsUrl,
  resolveGoogleNewsLinks,
  syncSignals,
  SIGNAL_GURUS,
} from '../scripts/lib/signals.js';
import { buildBatchExecuteBody } from '../scripts/lib/signals/googleNews.js';

const legacyId = (url) => {
  const body = Buffer.from(url, 'utf8');
  return Buffer.concat([Buffer.from([0x08, 0x13, 0x22, body.length]), body, Buffer.from([0xd2, 0x01, 0x00])])
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};
// 실제 signals.json 에 있던 지금 형식 id (AU_yqL… 토큰)
const NEW_ID = 'CBMi8AFBVV95cUxPb1BtdWtIUjVkV19ONVlIeGhDeWdNUzFPT2h4aTQ3bUgwU1dqX1k2cWxvRGg0cWZCNGJISGVuRmdrLS1GYUtjTkl5YXNsbGFFdkdfMXA4akpjeTNET3pqMmw3aUFDSEt5SjVCWWlOemRiSXVLWkN5OUQyY1VocUFhUkNKT2ZSWkNlZndCRFc0SEFuYkxnXy1kUlh4VjZEbnlueXFtSllIc3FMUTR2ODY2NW4yOUFKa3FvWENjMWtCUnIyVWFM';
const NEW_URL = `https://news.google.com/rss/articles/${NEW_ID}?oc=5`;
const ARTICLE = 'https://247wallst.com/investing/2026/12/18/cathie-wood-amd/';

const page = '<c-wiz><div jscontroller="aLI87" data-n-a-id="x" data-n-a-ts="1766100000" data-n-a-sg="AZ5r3eSig_123"></div></c-wiz>';
const batchResponse = (url) =>
  `)]}'\n\n123\n${JSON.stringify([['wrb.fr', 'Fbv4je', JSON.stringify(['garturlres', url, 1]), null, null, null, 'generic'], ['di', 42]])}\n25\n[["e",4,null,null,190]]\n`;

const okText = (text) => ({ ok: true, status: 200, text: async () => text });

describe('Google News 주소 알아보기', () => {
  it('기사 주소에서 id 를 꺼내고, 다른 주소는 건너뛴다', () => {
    expect(isGoogleNewsUrl(NEW_URL)).toBe(true);
    expect(isGoogleNewsUrl('https://www.cnbc.com/a')).toBe(false);
    expect(googleNewsArticleId(NEW_URL)).toBe(NEW_ID);
    expect(googleNewsArticleId('https://news.google.com/articles/abc_DEF-1')).toBe('abc_DEF-1');
    expect(googleNewsArticleId('https://news.google.com/rss/search?q=x')).toBe('');
    expect(googleNewsArticleId('https://evil.example/rss/articles/abc')).toBe('');
  });

  it('예전 형식 id 는 네트워크 없이 원문 주소를 꺼낸다', () => {
    expect(decodeLegacyGoogleNewsId(legacyId(ARTICLE))).toBe(ARTICLE);
  });

  it('지금 형식(AU_yqL) id 와 구글 주소는 직접 풀지 않는다', () => {
    expect(decodeLegacyGoogleNewsId(NEW_ID)).toBeNull();
    expect(decodeLegacyGoogleNewsId(legacyId('https://news.google.com/x'))).toBeNull();
    expect(decodeLegacyGoogleNewsId('!!!')).toBeNull();
  });

  it('기사 페이지의 서명·시각과 batchexecute 응답을 읽는다', () => {
    expect(parseDecodingParams(page)).toEqual({ signature: 'AZ5r3eSig_123', timestamp: 1766100000 });
    expect(parseDecodingParams('<html></html>')).toBeNull();
    expect(parseBatchExecuteResponse(batchResponse(ARTICLE))).toBe(ARTICLE);
    expect(parseBatchExecuteResponse(batchResponse('https://news.google.com/loop'))).toBeNull();
    expect(parseBatchExecuteResponse(')]}\'\n\n[["er",null]]')).toBeNull();
  });

  it('요청 본문에 id · 시각 · 서명이 들어간다', () => {
    const body = decodeURIComponent(buildBatchExecuteBody(NEW_ID, { signature: 'SIG', timestamp: 17 }).slice('f.req='.length));
    const outer = JSON.parse(body);
    expect(outer[0][0][0]).toBe('Fbv4je');
    const inner = JSON.parse(outer[0][0][1]);
    expect(inner[0]).toBe('garturlreq');
    expect(inner.slice(2)).toEqual([NEW_ID, 17, 'SIG']);
  });
});

describe('원문 주소 찾기', () => {
  it('기사 페이지 → batchexecute 순서로 원문 주소를 받는다', async () => {
    const calls = [];
    const fetchImpl = vi.fn(async (url, opts = {}) => {
      calls.push([url, opts.method || 'GET']);
      if (url.includes('batchexecute')) return okText(batchResponse(ARTICLE));
      return okText(page);
    });
    const r = await resolveGoogleNewsUrl(NEW_URL, { fetchImpl });
    expect(r).toEqual({ url: ARTICLE, method: 'batch' });
    expect(calls[0]).toEqual([`https://news.google.com/articles/${NEW_ID}`, 'GET']);
    expect(calls[1][1]).toBe('POST');
  });

  it('첫 페이지에 서명이 없으면 rss 기사 페이지를 한 번 더 본다', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('batchexecute')) return okText(batchResponse(ARTICLE));
      if (url.includes('/rss/articles/')) return okText(page);
      return { ok: false, status: 404, text: async () => '' };
    });
    expect((await resolveGoogleNewsUrl(NEW_URL, { fetchImpl })).url).toBe(ARTICLE);
  });

  it('막히거나 오류가 나면 null 을 돌려준다 (예외를 던지지 않는다)', async () => {
    const blocked = vi.fn(async () => ({ ok: false, status: 429, text: async () => '' }));
    expect(await resolveGoogleNewsUrl(NEW_URL, { fetchImpl: blocked })).toMatchObject({ url: null, reason: 'no-params' });
    const boom = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await resolveGoogleNewsUrl(NEW_URL, { fetchImpl: boom })).toMatchObject({ url: null, reason: 'error' });
  });

  it('목록에서 구글 주소만 바꾸고, 연속 실패하면 그 회차는 멈춘다', async () => {
    const sigs = [
      { id: 'a', url: 'https://www.cnbc.com/a' },
      { id: 'b', url: `https://news.google.com/rss/articles/${legacyId(ARTICLE)}` },
      ...Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, url: NEW_URL })),
    ];
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 429, text: async () => '' }));
    const { signals, stats } = await resolveGoogleNewsLinks(sigs, { fetchImpl, delayMs: 0, maxFailures: 3, logger: { warn() {} } });
    expect(signals[0].url).toBe('https://www.cnbc.com/a');
    expect(signals[1].url).toBe(ARTICLE);
    expect(signals[2].url).toBe(NEW_URL);
    expect(stats).toMatchObject({ googleLinks: 7, resolved: 1, failed: 3, skipped: 3, left: 6 });
  });

  it('syncSignals 는 저장된 예전 항목의 구글 주소도 원문으로 바꾼다', async () => {
    const now = new Date('2026-12-21T00:00:00Z');
    const existingData = {
      signals: [{
        id: 'news:cathie-wood:1', guruId: 'cathie-wood', type: 'news', stance: 'bullish', titleKr: '캐시 우드, AMD 추가 매수',
        summaryKr: 'ARK 가 AMD 를 더 샀습니다.', tickers: ['AMD'], tickersVerified: true, sourceName: '24/7 Wall St.',
        url: NEW_URL, publishedAt: '2026-12-18T10:00:00.000Z', aiSummarized: true,
      }],
    };
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('batchexecute')) return okText(batchResponse(ARTICLE));
      if (url.includes('news.google.com/articles/')) return okText(page);
      if (url.includes('data.sec.gov')) return { ok: true, status: 200, json: async () => ({ filings: { recent: { form: [] } } }), text: async () => '' };
      return { ok: false, status: 503, text: async () => '' };
    });
    const gurus = [SIGNAL_GURUS.find((g) => g.id === 'cathie-wood')];
    const out = await syncSignals({ existingData, gurus, apiKey: '', fetchImpl, delayMs: 0, now, logger: { warn() {}, log() {} } });
    expect(out.signals[0].url).toBe(ARTICLE);
    expect(out.stats.googleLinks).toEqual({ resolved: 1, left: 0 });
  });
});

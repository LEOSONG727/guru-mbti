// ─────────────────────────────────────────────────────────────
// Track B: 구루 뉴스 RSS 수집 (Bing 우선 → Google News 대체)
// ─────────────────────────────────────────────────────────────
import { SIGNAL_GURUS, cleanXmlText, extractTickersFromText, shortHash, inferNewsType } from './common.js';

/** Bing News apiclick URL → 원문 퍼블리셔 직링크 추출 (실패 시 원본 반환) */
export function unwrapBingNewsUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (/(^|\.)bing\.com$/i.test(u.hostname) && u.pathname.includes('/news/apiclick')) {
      const target = u.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    /* ignore invalid URL */
  }
  return s;
}

/** Bing News RSS XML → [{ title, description, link, pubDate, publishedAt, sourceName }] */
export function parseBingNewsRss(xml) {
  const src = String(xml || '');
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(src)) !== null) {
    const block = m[1];
    const tag = (name) => {
      const r = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
      return r ? cleanXmlText(r[1]) : '';
    };
    const title = tag('title');
    const description = tag('description');
    const link = unwrapBingNewsUrl(tag('link'));
    const pubDate = tag('pubDate');
    const sourceName = tag('News:Source') || tag('source') || 'News';
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, description, link, pubDate, publishedAt, sourceName });
  }
  return items;
}

/** Google News RSS XML → [{ title, link, pubDate, publishedAt, sourceName }] */
export function parseGoogleNewsRss(xml) {
  const src = String(xml || '');
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(src)) !== null) {
    const block = m[1];
    const tag = (name) => {
      const r = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
      return r ? cleanXmlText(r[1]) : '';
    };
    let title = tag('title');
    const link = tag('link');
    const pubDate = tag('pubDate');
    let sourceName = tag('source');
    if (sourceName && title.endsWith(` - ${sourceName}`)) {
      title = title.slice(0, -(sourceName.length + 3)).trim();
    } else if (!sourceName) {
      const idx = title.lastIndexOf(' - ');
      if (idx > 20 && title.length - idx < 45) {
        sourceName = title.slice(idx + 3).trim();
        title = title.slice(0, idx).trim();
      }
    }
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, link, pubDate, publishedAt, sourceName: sourceName || 'News' });
  }
  return items;
}

/** Track B: Bing News RSS 우선 수집(클라우드 IP 안정) → 실패/빈 결과 시 Google News RSS fallback */
export async function fetchGuruNewsSignals(
  gurus = SIGNAL_GURUS,
  { fetchImpl = globalThis.fetch, maxAgeDays = 14, perGuruLimit = 3, delayMs = 150, now = new Date(), logger = console } = {},
) {
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const seenTitles = new Set();
  const seenLinks = new Set();
  const results = [];
  const headers = { 'User-Agent': 'Mozilla/5.0 (compatible; 13FArcadeBot/1.0; +https://13farcade.com)' };

  const fetchOneRss = async (url, parser, label) => {
    try {
      const res = await fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
      });
      if (!res || !res.ok) {
        logger.warn?.(`[signals:rss] ${label} HTTP ${res?.status ?? 'ERR'}`);
        return [];
      }
      const xml = await res.text();
      return parser(xml);
    } catch (err) {
      logger.warn?.(`[signals:rss] ${label} 실패: ${err.message}`);
      return [];
    }
  };

  for (let gi = 0; gi < gurus.length; gi += 1) {
    const g = gurus[gi];
    if (gi > 0 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    const q = `(${g.query}) (stock OR portfolio OR bet OR short OR interview OR CNBC)`;
    const bingUrl = (query) => `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=en-US`;
    let feed = 'bing';
    let parsed = await fetchOneRss(bingUrl(q), parseBingNewsRss, `${g.id}:bing`);
    // v18.2: 괄호·OR 이 겹친 긴 검색어는 Bing RSS 가 빈 결과를 주는 경우가 있어, 이름만으로 한 번 더 찾는다
    if (!parsed.length) parsed = await fetchOneRss(bingUrl(g.query), parseBingNewsRss, `${g.id}:bing-simple`);

    if (!parsed.length) {
      feed = 'google';
      const gq = `(${g.query}) (stock OR portfolio OR bet OR short OR stake OR interview OR CNBC OR tweet OR X OR letter OR memo)`;
      const googleUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(gq)}&hl=en-US&gl=US&ceid=US:en`;
      parsed = await fetchOneRss(googleUrl, parseGoogleNewsRss, `${g.id}:google`);
    }

    let count = 0;
    for (const it of parsed) {
      if (count >= perGuruLimit) break;
      if (!it.publishedAt) continue;
      const ts = Date.parse(it.publishedAt);
      if (Number.isNaN(ts) || ts < cutoffMs) continue;
      const normTitle = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!normTitle || seenTitles.has(normTitle) || seenLinks.has(it.link)) continue;
      seenTitles.add(normTitle);
      seenLinks.add(it.link);

      const snippet = it.description || '';
      results.push({
        id: `news:${g.id}:${shortHash(it.title + '|' + it.publishedAt.slice(0, 10))}`,
        guruId: g.id,
        guruNameKr: g.nameKr,
        guruNameEn: g.nameEn,
        firm: g.firm,
        rawType: inferNewsType(`${it.title} ${snippet}`, it.sourceName),
        sourceName: it.sourceName,
        rawTitle: it.title,
        rawSummary: snippet,
        url: it.link,
        publishedAt: it.publishedAt,
        tickers: extractTickersFromText(`${it.title} ${snippet}`),
        feed,
      });
      count += 1;
    }
  }
  return results;
}


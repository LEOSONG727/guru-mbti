// ─────────────────────────────────────────────────────────────
// v18 LIVE SIGNAL 수집 · 정제 파이프라인 (순수 함수 + fetch 주입 가능)
//
// Track A: SEC EDGAR Form 13D/13G (5%+ 지분 변동) · Form 4 (내부자 거래)   → signals/sec.js
// Track B: Bing·Google News RSS (스타 구루 20명 X · 방송 · 인터뷰 · 주주서한 기사) → signals/news.js
// Track C: Gemini AI (노이즈 필터 · 한국어 1~2줄 요약 · 티커 추출 · 스탠스 태깅)    → signals/ai.js
//          API 키가 없거나 실패해도 규칙 기반 한국어 fallback 으로 안전하게 완료된다.
// 이 파일은 병합·오케스트레이션만 하고, 예전 import 경로를 위해 각 트랙 함수를 다시 내보낸다.
// ─────────────────────────────────────────────────────────────
import { createSecClient, DEFAULT_SEC_UA } from './sec/client.js';
import { sanitizeSignal } from '../../src/lib/signalTickers.js';
import { SIGNAL_GURUS, SEC_BY_ID } from './signals/common.js';
import { fetchSecRealTimeSignals, buildSecSignal } from './signals/sec.js';
import { fetchGuruNewsSignals } from './signals/news.js';
import { REVIEW_VERSION, originalTitle, summarizeSignalsWithGemini, urlWords } from './signals/ai.js';
import { resolveGoogleNewsLinks } from './signals/googleNews.js';

export {
  SIGNAL_TYPES,
  SIGNAL_STANCES,
  SIGNAL_GURUS,
  isValidSignalTicker,
  cleanXmlText,
  extractTickersFromText,
  inferNewsType,
  inferStance,
} from './signals/common.js';
export { unwrapBingNewsUrl, parseBingNewsRss, parseGoogleNewsRss, fetchGuruNewsSignals } from './signals/news.js';
export { parseSecFilingParties, isGurusOwnFiling, secIssuerLabel, fetchSecRealTimeSignals, buildSecSignal } from './signals/sec.js';
export { buildFallbackSignal, summarizeSignalsWithGemini } from './signals/ai.js';
export {
  isGoogleNewsUrl,
  googleNewsArticleId,
  decodeLegacyGoogleNewsId,
  parseDecodingParams,
  parseBatchExecuteResponse,
  resolveGoogleNewsUrl,
  resolveGoogleNewsLinks,
} from './signals/googleNews.js';

/** 기존 시그널과 신규 시그널 병합 (중복 제거 · 기간 만료 정리 · 최신순 정렬) */
export function mergeSignals(existingSignals = [], incomingSignals = [], { maxAgeDays = 60, maxItems = 60, now = new Date() } = {}) {
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const map = new Map();

  for (const it of existingSignals || []) {
    if (!it || !it.id) continue;
    map.set(it.id, it);
  }
  for (const it of incomingSignals || []) {
    if (!it || !it.id) continue;
    const prev = map.get(it.id);
    if (prev && prev.aiSummarized && !it.aiSummarized) continue;
    map.set(it.id, it);
  }

  return Array.from(map.values())
    .filter((it) => {
      const ts = Date.parse(it.publishedAt || '');
      return !Number.isNaN(ts) && ts >= cutoffMs;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, maxItems);
}

const countBy = (list, key) => list.reduce((acc, x) => ({ ...acc, [key(x)]: (acc[key(x)] || 0) + 1 }), {});

/**
 * v25: 저장해도 되는 결과인지. 안 되면 이유, 되면 null.
 * SEC·뉴스 모두 0건이면 새 소식이 없는 게 아니라 수집이 막힌 것이다 → 갱신 시각만 새로 찍지 않는다.
 */
export function signalSyncProblem(stats) {
  return stats?.secFetched || stats?.newsFetched ? null : 'SEC·뉴스 어느 쪽도 받지 못했습니다';
}

/** 전체 오케스트레이터: Track A(SEC) + Track B(RSS) + Track C(Gemini) + 병합 */
export async function syncSignals({
  existingData = null,
  gurus = SIGNAL_GURUS,
  apiKey = '',
  secUserAgent = DEFAULT_SEC_UA,
  fetchImpl = globalThis.fetch,
  delayMs = 150,
  now = new Date(),
  logger = console,
} = {}) {
  const hasApiKey = Boolean(String(apiKey || '').trim());
  const existing = Array.isArray(existingData?.signals) ? existingData.signals : [];
  // v34: 예전 규칙으로 요약한 소식은 한 번 다시 묻는다 (키가 없으면 그대로 둔다)
  const isDone = (s) => Boolean(s.aiSummarized) && (!hasApiKey || s.reviewed === REVIEW_VERSION);
  const existingAiIds = new Set(existing.filter((s) => s && isDone(s)).map((s) => s.id));
  const guruById = new Map(gurus.map((g) => [g.id, g]));

  const secClient = createSecClient({ fetchImpl, userAgent: secUserAgent, logger });
  const [secRaw, newsRaw] = await Promise.all([
    fetchSecRealTimeSignals(gurus, { secClient, maxAgeDays: 45, perGuruLimit: 2, now, logger }),
    fetchGuruNewsSignals(gurus, { fetchImpl, maxAgeDays: 14, perGuruLimit: 2, delayMs, now, logger }),
  ]);

  // v18.2: SEC 공시는 AI 없이 대상 회사가 들어간 고정 문구로 매번 다시 만든다 (원문에서 확인한 사실만)
  const secSignals = secRaw.map((r) => buildSecSignal(r));
  const isSecType = (s) => s && (s.type === 'sec_13d' || s.type === 'sec_form4');

  const combinedRaw = [...secRaw, ...newsRaw];
  const combinedIds = new Set(combinedRaw.map((r) => r.id));

  // 이미 AI 요약된 id 는 재호출 생략 (Gemini 할당량 절약)
  const needsProcess = newsRaw.filter((r) => !existingAiIds.has(r.id));

  // API 키가 있을 때는 기존 aiSummarized=false 항목과 예전 규칙으로 요약한 항목도 백필 큐에 넣어 AI 요약/노이즈 필터 적용
  if (hasApiKey) {
    for (const s of existing) {
      if (!s || !s.id || isDone(s) || combinedIds.has(s.id) || isSecType(s)) continue;
      const g = guruById.get(s.guruId) || SEC_BY_ID.get(s.guruId);
      needsProcess.push({
        id: s.id,
        guruId: s.guruId,
        guruNameKr: s.guruNameKr || g?.nameKr || s.guruId,
        guruNameEn: g?.nameEn || s.guruId,
        firm: g?.firm || '',
        rawType: s.type || 'news',
        sourceName: s.sourceName || 'News',
        rawTitle: s.aiSummarized ? urlWords(s.url) || s.titleKr : originalTitle(s), // 요약이 끝난 소식은 영어 제목을 남기지 않으므로 주소에서 되살린다
        rawSummary: s.aiSummarized ? s.summaryKr : s.rawTitle ? '' : urlWords(s.url), // 저장된 요약은 우리가 만든 문구라 원문 정보가 아니다. 제목이 잘렸을 수 있으면 주소로 보충한다
        url: s.url || '',
        publishedAt: s.publishedAt || now.toISOString(),
        tickers: Array.isArray(s.tickers) ? s.tickers : [],
      });
    }
  }

  // 같은 구루의 소식을 한 묶음에 모으고, 먼저 나온 것을 앞에 둔다 (겹친 소식은 뒤의 것이 빠진다)
  needsProcess.sort((a, b) => a.guruId.localeCompare(b.guruId) || String(a.publishedAt).localeCompare(String(b.publishedAt)));
  const recent = {};
  for (const s of existing) if (s && isDone(s) && !isSecType(s) && now - Date.parse(s.publishedAt) < 10 * 86400 * 1000) (recent[s.guruId] ||= []).unshift(s.titleKr);

  const aiReport = {};
  const processed = await summarizeSignalsWithGemini(needsProcess, {
    apiKey,
    fetchImpl,
    logger,
    retryDelayMs: delayMs > 0 ? 4000 : 0,
    report: aiReport,
    recent,
  });
  const dropped = new Set(aiReport.dropped || []);
  delete aiReport.dropped;

  // API 키가 있을 때는 백필에서 relevant:false 로 탈락한 기존 non-AI 항목이 남지 않도록 AI 완료분만 유지
  let baseExisting = hasApiKey ? existing.filter((s) => s && !dropped.has(s.id) && (s.aiSummarized || isSecType(s))) : existing;
  // SEC 를 이번에 읽어 왔으면 예전 SEC 항목(대상 회사 없는 문구)은 새 것으로 바꾼다. 못 읽었으면 그대로 둔다
  if (secSignals.length) baseExisting = baseExisting.filter((s) => !isSecType(s));
  // 예전에 저장된 뉴스 항목도 근거 없는 종목 태그·단위 빠진 금액을 정리한다
  baseExisting = baseExisting.map((s) => (isSecType(s) ? s : sanitizeSignal(s)));
  const mergedRaw = mergeSignals(baseExisting, [...secSignals, ...processed], { maxAgeDays: 60, maxItems: 60, now });
  // v18.5: Google News 중계 주소는 원문 주소로 바꿔 저장한다 (예전 항목도 조금씩 채움, 못 풀면 그대로)
  const { signals: merged, stats: linkStats } = await resolveGoogleNewsLinks(mergedRaw, {
    fetchImpl,
    delayMs: delayMs > 0 ? Math.max(delayMs, 300) : 0,
    logger,
  });
  const aiCount = merged.filter((s) => s.aiSummarized).length;

  return {
    version: 1,
    updatedAt: now.toISOString(),
    stats: {
      secFetched: secRaw.length,
      newsFetched: newsRaw.length,
      processed: processed.length,
      newsSources: countBy(newsRaw, (r) => r.feed || 'unknown'),
      googleLinks: { resolved: linkStats.resolved, left: linkStats.left },
      total: merged.length,
      aiSummarized: aiCount,
      ai: { ...aiReport, dropped: dropped.size },
      from13F: merged.filter((s) => s.from13F).length,
    },
    signals: merged,
  };
}


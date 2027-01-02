// ─────────────────────────────────────────────────────────────
// Track C: Gemini 한국어 요약 · 노이즈 필터 (키가 없거나 실패하면 규칙 기반 문구)
// ─────────────────────────────────────────────────────────────
import { getStockMeta, normalizeTicker } from '../../../src/data/koreanStockMeta.js';
import { tickerHasEvidence, fixNames, hasImplausibleAmount, stripImplausibleAmount } from '../../../src/lib/signalTickers.js';
import { SIGNAL_TYPES, SIGNAL_STANCES, isValidSignalTicker, extractTickersFromText, inferNewsType, inferStance, clipText } from './common.js';
import { buildSecSignal } from './sec.js';

/**
 * v26: 요약하지 못하고 저장한 소식의 원래 제목.
 * 전에는 규칙 문구로 줄인 제목을 다시 원문처럼 넘겨, 실패할 때마다 '캐시 우드 시장 소식 · 캐시 우드 시장 소식 · …'로 겹치고 뒤가 잘려 나갔다.
 */
export function originalTitle(s) {
  if (s?.rawTitle) return s.rawTitle;
  const fromSummary = String(s?.summaryKr || '').match(/^.{1,60}? 보도: (.+?)(?:\. 원문.*|\. 원…|…)?$/)?.[1];
  const prefix = /^(?:\S+(?: \S+){0,3} (?:X 발언|방송·인터뷰|서한·메모|시장 소식) · )+/;
  return (fromSummary || String(s?.titleKr || '')).replace(prefix, '').replace(/…$/, '').trim();
}

/** 기사 주소의 제목 부분 → 낱말 ('/2026/12/23/cathie-wood-buys-more-tsmc.html' → 'cathie wood buys more tsmc'). 잘린 제목을 보충한다 */
export function urlWords(url) {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
    const words = last.replace(/\.\w+$/, '').split('-').filter((w) => w && !/^\d{5,}$/.test(w));
    return words.length >= 4 ? words.join(' ') : '';
  } catch {
    return '';
  }
}

/**
 * v34: 요약 규칙의 판. 규칙을 고쳐 올리면 다음 동기화 때 저장된 소식도 새 규칙으로 한 번 다시 묻는다.
 * 2: 지난 13F 를 다시 쓴 기사 표시(basis), 겹친 소식·종목 이름 없는 낚시 기사 빼기, 이름 표기
 */
export const REVIEW_VERSION = 2;

/** Gemini 키 미설정·실패 시 규칙 기반 한국어 fallback */
export function buildFallbackSignal(raw) {
  const isSec = raw.rawType === 'sec_13d' || raw.rawType === 'sec_form4';
  const type = SIGNAL_TYPES.includes(raw.rawType) ? raw.rawType : inferNewsType(raw.rawTitle, raw.sourceName);
  const tickers = Array.isArray(raw.tickers) && raw.tickers.length
    ? raw.tickers.filter(isValidSignalTicker).slice(0, 4)
    : extractTickersFromText(raw.rawTitle);

  if (isSec) return buildSecSignal(raw, type);

  const stance = inferStance(raw.rawTitle);
  const typeLabel = type === 'x_post' ? 'X 발언' : type === 'interview' ? '방송·인터뷰' : type === 'letter' ? '서한·메모' : '시장 소식';
  return {
    id: raw.id,
    guruId: raw.guruId,
    guruNameKr: raw.guruNameKr,
    type,
    stance,
    titleKr: clipText(`${raw.guruNameKr} ${typeLabel} · ${raw.rawTitle}`, 45),
    rawTitle: clipText(raw.rawTitle, 240), // 다음 실행에서 다시 요약할 때 쓰는 원래 제목
    summaryKr: clipText(`${raw.sourceName} 보도: ${raw.rawTitle}. 원문 기사에서 상세 발언과 맥락을 확인할 수 있습니다.`, 140),
    tickers,
    sourceName: raw.sourceName,
    url: raw.url,
    publishedAt: raw.publishedAt,
    aiSummarized: false,
    tickersVerified: true,
  };
}

/** 매매를 13F 말고도 스스로 알리는 구루: ARK 는 날마다 공개하고, 버리는 블로그, 애크먼은 X 와 방송으로 말한다 */
const SELF_PUBLISHERS = new Set(['cathie-wood', 'michael-burry', 'bill-ackman']);
const TRADE_WORDS = /매수|매입|매도|매각|편입|취득|처분|지분[^.]{0,12}(확대|축소|늘|줄)|신규 투자/;

/** v34: 이미 공시된 13F 매매를 다시 쓴 기사인가. AI 가 근거를 못 고르면, 13F 로만 매매를 밝히는 구루의 매매 기사를 지난 공시로 본다 */
function isRecap(raw, ai, titleKr) {
  if (/\b13F\b/i.test(raw.rawTitle || '')) return true;
  if (raw.guruId === 'cathie-wood') return false;
  if (ai.basis === 'quarterly_13f') return raw.guruId !== 'michael-burry';
  const noSource = !['own_words', 'sec_event', 'daily'].includes(ai.basis);
  return noSource && !SELF_PUBLISHERS.has(raw.guruId) && TRADE_WORDS.test(titleKr);
}

/** 힌트 티커의 사이트 표기 { PLTR: '팔란티어' } */
function siteNames(tickers = []) {
  const out = {};
  for (const t of tickers) {
    const nameKr = getStockMeta(t)?.nameKr;
    if (nameKr) out[t] = nameKr;
  }
  return out;
}

/** @param recent 이미 실은 소식의 한국어 제목 { guruId: [제목] } (겹친 소식을 가려낸다) */
export function buildGeminiPrompt(batch, { recent = {} } = {}) {
  const known = {};
  for (const it of batch) if (recent[it.guruId]?.length) known[it.guruNameKr] = recent[it.guruId].slice(-10);
  const payload = batch.map((it, idx) => ({
    idx,
    guru: `${it.guruNameKr} (${it.guruNameEn}, ${it.firm})`,
    rawType: it.rawType,
    source: it.sourceName,
    date: String(it.publishedAt || '').slice(0, 10),
    title: it.rawTitle,
    ...(it.rawSummary ? { snippet: clipText(it.rawSummary, 220) } : {}),
    hintTickers: it.tickers || [],
    names: siteNames(it.tickers),
  }));
  return [
    'You are a Korean financial editor for 13F ARCADE.',
    'Analyze each item about a famous Wall Street investor and output a strict JSON array.',
    'Rules:',
    '- Return JSON array only, same indices `idx` as input.',
    '- `relevant`: true ONLY if genuinely about stock positions, short bets, portfolio moves, macro market outlook, shareholder letters/memos, SEC 13D/13G/Form 4 filings, or investing interviews/X posts. Set false for unrelated politics, celebrity gossip, sports, or generic clickbait listicles. Also false when the story depends on a stock that the title/snippet never names ("these 2 stocks", "this AI landlord", "one Amazon rival").',
    '- `relevant` is also false when the investor is only a hook: an article about a stock that borrows their quote or rule, a look back at a trade from years ago, or a list of dividends their holdings pay.',
    '- `basis`: how the trade or position in the story became public. "quarterly_13f" = known from the quarterly 13F filing. This is the normal case for "bought / opened / doubled / trimmed / sold / eliminated / piled into / portfolio" stories, even when the article is new and does not mention the 13F. "own_words" = the investor said it now in an interview, letter, blog, or X post. "sec_event" = Form 4 or 13D/13G. "daily" = Cathie Wood / ARK daily trades. "none" = the story is not about a trade or position of theirs. Michael Burry closed his fund and files no 13F, so his new positions are "own_words".',
    '- `dupOf`: if an earlier item in this list (same investor) tells the same story, its idx; if a title in Already published tells the same story, "published"; otherwise null. Same story = same investor and same subject, even if the numbers or the angle differ (two articles on the gas station stake, two on the Palantir short). A different stock or a different day of ARK trading is not the same story.',
    '- `titleKr`: concise original Korean headline (<= 42 chars). Do NOT copy English sentences verbatim.',
    '- `summaryKr`: 1-2 factual original Korean sentences (<= 130 chars). Polite formal endings (~습니다/~했습니다). Neutral tone, NO investment advice, NO fabricated numbers not present in the input.',
    '- Money: convert units correctly ($5 billion = 50억 달러, $300 million = 3억 달러, $1.2 trillion = 1.2조 달러). If unsure, omit the amount.',
    '- Use the investor name exactly as given in `guru` (Korean part).',
    '- Company names: use `names` when given. If you are not sure of the common Korean name, keep the English name as written (Flex, not 렉스). Firm names: Coatue = 코투, Third Point = 서드포인트, Pershing Square = 퍼싱스퀘어, Tiger Global = 타이거글로벌, Altimeter = 알티미터. Translate ordinary words (gas station = 주유소).',
    '- `tickers`: up to 4 uppercase US stock tickers of companies NAMED in the title/snippet (e.g. ["NVDA","TSLA"]). Do not guess unnamed companies. Return [] if none.',
    '- `stance`: the investor\'s own view of the named stock or the market: "bullish" | "bearish" | "neutral". Warnings are never bullish. Use neutral for stories about the past, the fund\'s own results, or when unclear.',
    '- `type`: "sec_13d" | "sec_form4" | "x_post" | "interview" | "letter" | "news". (Preserve sec_13d / sec_form4 for SEC filings.)',
    'Schema: [{"idx":0,"relevant":true,"titleKr":"...","summaryKr":"...","tickers":["NVDA"],"stance":"bullish","type":"interview","basis":"own_words","dupOf":null}]',
    ...(Object.keys(known).length ? [`Already published:\n${JSON.stringify(known)}`] : []),
    `Items:\n${JSON.stringify(payload)}`,
  ].join('\n');
}

function parseGeminiJsonArray(text) {
  const raw = String(text || '').trim();
  const fenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(fenced);
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * v25: 앞에서부터 차례로 시도한다. 예비 모델이던 gemini-2.0-flash 는 2026-06-01 에 종료됐고,
 * 2.5-flash 가 503(혼잡)일 때는 예비로 넘어가지도 않아 9번 중 4번은 요약 없이 저장됐다.
 * v26: 실제 키로 모델마다 세 번 넘게 물어 고른 순서 (2026-12-24, --check-models).
 *   2.5-flash 6/6 · 3.1-flash-lite 3/3 · 3.5-flash-lite 3/6 (나머지 503, 1초 안에 답함)
 *   3.6-flash 1/3 (22초) · gemini-helium 0/3 (60초 시간 초과) · 3.8-flash 0/4 (503) 는 뺐다
 *   3.1-flash-lite 는 이르면 2027-05-07 에 종료된다고 공지됐다. 종료되면 자동으로 다음 모델로 넘어간다.
 */
export const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 한 모델에 한 번 묻는다. @returns {{ rows: Array|null, retry: boolean, error: string|null }} */
export async function askGemini(model, prompt, { key, fetchImpl = globalThis.fetch, timeoutMs = 60000 } = {}) {
  // Gemini 3 부터는 temperature 를 쓰지 않는다
  const generationConfig = { responseMimeType: 'application/json', ...(/^gemini-2/.test(model) ? { temperature: 0.2 } : {}) };
  try {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) return { rows: null, retry: RETRY_STATUS.has(res.status), error: `HTTP ${res.status}` };
    const json = await res.json();
    // 생각 과정이 섞여 올 수 있어 답 부분만 잇는다
    const text = (json?.candidates?.[0]?.content?.parts || []).filter((p) => p?.text && !p.thought).map((p) => p.text).join('');
    const rows = parseGeminiJsonArray(text);
    return rows.length ? { rows, retry: false, error: null } : { rows: null, retry: false, error: '답이 비어 있습니다' };
  } catch (err) {
    return { rows: null, retry: false, error: err?.message || String(err) };
  }
}

/** Track C: Gemini AI 배치 정제 및 한국어 요약 (실패 시 fallback) */
export async function summarizeSignalsWithGemini(
  rawItems,
  {
    apiKey = '',
    fetchImpl = globalThis.fetch,
    models = GEMINI_MODELS,
    batchSize = 12,
    retryDelayMs = 0,
    logger = console,
    report = {},
    recent = {},
  } = {},
) {
  Object.assign(report, { asked: 0, failed: 0, models: {} });
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
  const key = String(apiKey || '').trim();
  if (!key) return rawItems.map(buildFallbackSignal);

  const out = [];
  const published = Object.fromEntries(Object.entries(recent).map(([id, titles]) => [id, [...titles]]));
  const drop = (id) => (report.dropped ||= []).push(id); // 이미 실린 소식을 다시 물었을 때 목록에서도 뺀다
  let first = 0; // 마지막으로 성공한 모델부터 시작한다 (막힌 모델을 묶음마다 다시 기다리지 않게)

  for (let start = 0; start < rawItems.length; start += batchSize) {
    const batch = rawItems.slice(start, start + batchSize);
    const prompt = buildGeminiPrompt(batch, { recent: published });
    let parsed = null;
    report.asked += batch.length;

    for (let m = first; m < models.length && !parsed; m += 1) {
      for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) {
        const r = await askGemini(models[m], prompt, { key, fetchImpl });
        parsed = r.rows;
        if (parsed) {
          first = m;
          report.models[models[m]] = (report.models[models[m]] || 0) + batch.length;
          break;
        }
        logger.warn?.(`[signals:gemini] ${models[m]} 실패: ${String(r.error).split(key).join('***')}`);
        if (!r.retry) break;
        if (attempt === 0 && retryDelayMs > 0) await sleep(retryDelayMs);
      }
    }
    if (!parsed) report.failed += batch.length;

    if (!parsed) {
      out.push(...batch.map(buildFallbackSignal));
      continue;
    }

    const byIdx = new Map();
    for (const row of parsed) {
      if (row && typeof row.idx === 'number') byIdx.set(row.idx, row);
    }

    const kept = new Set();
    const hadPublished = new Set(Object.keys(published).filter((id) => published[id].length));
    for (let i = 0; i < batch.length; i += 1) {
      const raw = batch[i];
      const ai = byIdx.get(i);
      if (!ai) {
        out.push(buildFallbackSignal(raw));
        continue;
      }
      const isSec = raw.rawType === 'sec_13d' || raw.rawType === 'sec_form4';
      // 겹쳤다는 말은 앞의 소식이 정말로 실렸을 때만 믿는다 (둘 다 사라지지 않게)
      const dup = ai.dupOf === 'published' ? hadPublished.has(raw.guruId) : Number.isInteger(ai.dupOf) && ai.dupOf < i && kept.has(ai.dupOf) && batch[ai.dupOf].guruId === raw.guruId;
      if (!isSec && (ai.relevant === false || dup)) {
        drop(raw.id);
        continue;
      }
      kept.add(i);
      // v18.2: AI 가 붙인 티커는 원문 제목·스니펫·한국어 요약에 이름이 실제로 나올 때만 남긴다
      const evidence = [raw.rawTitle, raw.rawSummary, ai.titleKr, ai.summaryKr];
      const tickers = [
        ...(Array.isArray(ai.tickers) ? ai.tickers : []),
        ...(Array.isArray(raw.tickers) ? raw.tickers : []),
      ]
        .map(normalizeTicker)
        .filter((t, idx, arr) => isValidSignalTicker(t) && arr.indexOf(t) === idx && tickerHasEvidence(t, evidence))
        .slice(0, 4);

      const type = isSec
        ? raw.rawType
        : SIGNAL_TYPES.includes(ai.type)
          ? ai.type
          : raw.rawType;
      const stance = SIGNAL_STANCES.includes(ai.stance) ? ai.stance : 'neutral';
      const titleKr = clipText(fixNames(ai.titleKr || buildFallbackSignal(raw).titleKr), 48);
      // 단위가 빠진 금액("5달러 규모")은 원문 billion/million 을 잘못 옮긴 것이라 지운다
      const aiSummary = hasImplausibleAmount(ai.summaryKr) ? stripImplausibleAmount(ai.summaryKr) : ai.summaryKr;
      const summaryKr = clipText(fixNames(aiSummary || buildFallbackSignal(raw).summaryKr), 150);
      const from13F = type === 'news' && isRecap(raw, ai, titleKr);
      (published[raw.guruId] ||= []).push(titleKr);

      out.push({
        id: raw.id,
        guruId: raw.guruId,
        guruNameKr: raw.guruNameKr,
        type,
        stance,
        titleKr,
        summaryKr,
        tickers,
        sourceName: raw.sourceName,
        url: raw.url,
        publishedAt: raw.publishedAt,
        aiSummarized: true,
        tickersVerified: true,
        reviewed: REVIEW_VERSION,
        ...(from13F ? { from13F: true } : {}),
      });
    }
  }
  return out;
}


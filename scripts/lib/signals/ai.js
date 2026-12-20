// ─────────────────────────────────────────────────────────────
// Track C: Gemini 한국어 요약 · 노이즈 필터 (키가 없거나 실패하면 규칙 기반 문구)
// ─────────────────────────────────────────────────────────────
import { normalizeTicker } from '../../../src/data/koreanStockMeta.js';
import { tickerHasEvidence, hasImplausibleAmount, stripImplausibleAmount } from '../../../src/lib/signalTickers.js';
import { SIGNAL_TYPES, SIGNAL_STANCES, isValidSignalTicker, extractTickersFromText, inferNewsType, inferStance, clipText } from './common.js';
import { buildSecSignal } from './sec.js';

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
    summaryKr: clipText(`${raw.sourceName} 보도: ${raw.rawTitle}. 원문 기사에서 상세 발언과 맥락을 확인할 수 있습니다.`, 140),
    tickers,
    sourceName: raw.sourceName,
    url: raw.url,
    publishedAt: raw.publishedAt,
    aiSummarized: false,
    tickersVerified: true,
  };
}

function buildGeminiPrompt(batch) {
  const payload = batch.map((it, idx) => ({
    idx,
    guru: `${it.guruNameKr} (${it.guruNameEn}, ${it.firm})`,
    rawType: it.rawType,
    source: it.sourceName,
    date: String(it.publishedAt || '').slice(0, 10),
    title: it.rawTitle,
    ...(it.rawSummary ? { snippet: clipText(it.rawSummary, 220) } : {}),
    hintTickers: it.tickers || [],
  }));
  return [
    'You are a Korean financial editor for 13F ARCADE.',
    'Analyze each item about a famous Wall Street investor and output a strict JSON array.',
    'Rules:',
    '- Return JSON array only, same indices `idx` as input.',
    '- `relevant`: true ONLY if genuinely about stock positions, short bets, portfolio moves, macro market outlook, shareholder letters/memos, SEC 13D/13G/Form 4 filings, or investing interviews/X posts. Set false for unrelated politics, celebrity gossip, sports, or generic clickbait listicles.',
    '- `titleKr`: concise original Korean headline (<= 42 chars). Do NOT copy English sentences verbatim.',
    '- `summaryKr`: 1-2 factual original Korean sentences (<= 130 chars). Neutral tone, NO investment advice, NO fabricated numbers not present in the input.',
    '- Money: convert units correctly ($5 billion = 50억 달러, $300 million = 3억 달러, $1.2 trillion = 1.2조 달러). If unsure, omit the amount.',
    '- Use the investor name exactly as given in `guru` (Korean part).',
    '- `tickers`: up to 4 uppercase US stock tickers of companies NAMED in the title/snippet (e.g. ["NVDA","TSLA"]). Do not guess unnamed companies. Return [] if none.',
    '- `stance`: "bullish" | "bearish" | "neutral".',
    '- `type`: "sec_13d" | "sec_form4" | "x_post" | "interview" | "letter" | "news". (Preserve sec_13d / sec_form4 for SEC filings.)',
    'Schema: [{"idx":0,"relevant":true,"titleKr":"...","summaryKr":"...","tickers":["NVDA"],"stance":"bullish","type":"interview"}]',
    `Items:\n${JSON.stringify(payload)}`,
  ].join('\n');
}

function parseGeminiJsonArray(text) {
  const raw = String(text || '').trim();
  const fenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(fenced);
  return Array.isArray(parsed) ? parsed : [];
}

/** Track C: Gemini AI 배치 정제 및 한국어 요약 (실패 시 fallback) */
export async function summarizeSignalsWithGemini(
  rawItems,
  {
    apiKey = '',
    fetchImpl = globalThis.fetch,
    model = 'gemini-2.5-flash',
    fallbackModel = 'gemini-2.0-flash',
    batchSize = 12,
    logger = console,
  } = {},
) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
  const key = String(apiKey || '').trim();
  if (!key) return rawItems.map(buildFallbackSignal);

  const out = [];
  const modelsToTry = model === fallbackModel ? [model] : [model, fallbackModel];

  for (let start = 0; start < rawItems.length; start += batchSize) {
    const batch = rawItems.slice(start, start + batchSize);
    const prompt = buildGeminiPrompt(batch);
    let parsed = null;

    for (const mdl of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
        });
        if (!res.ok) {
          logger.warn?.(`[signals:gemini] ${mdl} HTTP ${res.status}`);
          if (res.status === 404 || res.status === 400) continue;
          break;
        }
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        parsed = parseGeminiJsonArray(text);
        break;
      } catch (err) {
        logger.warn?.(`[signals:gemini] ${mdl} 실패: ${err.message}`);
      }
    }

    if (!parsed) {
      out.push(...batch.map(buildFallbackSignal));
      continue;
    }

    const byIdx = new Map();
    for (const row of parsed) {
      if (row && typeof row.idx === 'number') byIdx.set(row.idx, row);
    }

    for (let i = 0; i < batch.length; i += 1) {
      const raw = batch[i];
      const ai = byIdx.get(i);
      if (!ai) {
        out.push(buildFallbackSignal(raw));
        continue;
      }
      if (ai.relevant === false && raw.rawType !== 'sec_13d' && raw.rawType !== 'sec_form4') {
        continue;
      }
      const isSec = raw.rawType === 'sec_13d' || raw.rawType === 'sec_form4';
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
      const titleKr = clipText(ai.titleKr || buildFallbackSignal(raw).titleKr, 48);
      // 단위가 빠진 금액("5달러 규모")은 원문 billion/million 을 잘못 옮긴 것이라 지운다
      const aiSummary = hasImplausibleAmount(ai.summaryKr) ? stripImplausibleAmount(ai.summaryKr) : ai.summaryKr;
      const summaryKr = clipText(aiSummary || buildFallbackSignal(raw).summaryKr, 150);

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
      });
    }
  }
  return out;
}


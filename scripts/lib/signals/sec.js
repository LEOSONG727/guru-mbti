// ─────────────────────────────────────────────────────────────
// Track A: SEC 13D/13G · Form 4 속보 수집 + 대상 회사 확인 (AI 없이 고정 문구)
// ─────────────────────────────────────────────────────────────
import { getStockMeta, normalizeTicker } from '../../../src/data/koreanStockMeta.js';
import { josa } from '../../../src/lib/krFormat.js';
import { findTickersInText, OWN_FIRM_TICKERS } from '../../../src/lib/signalTickers.js';
import { SIGNAL_GURUS, cleanXmlText, isValidSignalTicker, clipText } from './common.js';

const SEC_FORM_RULES = [
  { match: /^(?:SC 13D|SCHEDULE 13D)(?:\/A)?$/i, type: 'sec_13d', label: '13D 지분 공시' },
  { match: /^(?:SC 13G|SCHEDULE 13G)(?:\/A)?$/i, type: 'sec_13d', label: '13G 대량 보유 공시' },
  { match: /^4(?:\/A)?$/i, type: 'sec_form4', label: 'Form 4 내부자 거래' },
];

function classifySecForm(form) {
  const f = String(form || '').trim().toUpperCase();
  return SEC_FORM_RULES.find((r) => r.match.test(f)) || null;
}

/** SEC 공시 원문(XML)에서 대상 회사·보고자를 읽는다 (Form 4 · 13D/13G XML 공통, 없으면 빈 값) */
export function parseSecFilingParties(xml) {
  const src = String(xml || '');
  const tagRe = (name) => new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'gi');
  const first = (names) => {
    for (const n of names) {
      const m = tagRe(n).exec(src);
      const v = m ? cleanXmlText(m[1]) : '';
      if (v) return v;
    }
    return '';
  };
  const all = (names) => {
    const out = [];
    for (const n of names) for (const m of src.matchAll(tagRe(n))) {
      const v = cleanXmlText(m[1]);
      if (v && !out.includes(v)) out.push(v);
    }
    return out;
  };
  const digits = (v) => String(v || '').replace(/\D/g, '');
  return {
    issuerName: first(['issuerName', 'nameOfIssuer']),
    issuerCik: digits(first(['issuerCik', 'issuerCIK'])),
    issuerTicker: first(['issuerTradingSymbol']).toUpperCase(),
    ownerNames: all(['rptOwnerName', 'reportingPersonName', 'nameOfReportingPerson']),
  };
}

/**
 * 구루 CIK 의 공시 목록에는 구루가 '제출한' 공시뿐 아니라 구루 회사가 '대상'인 공시도 섞일 수 있다
 * (예: 버크셔 임원의 Form 4, 다른 운용사의 버크셔 13G). 구루 회사가 대상인데 보고자가 구루 본인이 아니면 뺀다.
 */
export function isGurusOwnFiling(parties, guru) {
  const issuerCik = parties?.issuerCik ? String(Number(parties.issuerCik)) : '';
  if (!issuerCik || issuerCik !== String(Number(guru?.cik || 0))) return true;
  const surname = String(guru?.nameEn || '').trim().split(/\s+/).pop().toUpperCase();
  return Boolean(surname) && (parties.ownerNames || []).some((n) => String(n).toUpperCase().includes(surname));
}

/** "OCCIDENTAL PETROLEUM CORP /DE/" → "옥시덴탈 페트롤리엄"(종목 사전) 또는 "Occidental Petroleum Corp" */
export function secIssuerLabel(issuerName, issuerTicker = '') {
  const t = normalizeTicker(issuerTicker || '');
  const fromTicker = t ? getStockMeta(t)?.nameKr : null;
  if (fromTicker) return { label: fromTicker, ticker: t };
  const name = String(issuerName || '')
    .replace(/\s*\/[A-Z]{2,3}\/?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const guess = findTickersInText(name, { max: 1 })[0] || (isValidSignalTicker(t) ? t : '');
  const kr = guess ? getStockMeta(guess)?.nameKr : null;
  const titled = name.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Inc|Corp|Co|Ltd|Plc|Lp|Llc)\b\.?/g, (m) => m.replace(/^./, (c) => c.toUpperCase()));
  return { label: kr || titled, ticker: guess || '' };
}

/** Track A: SEC EDGAR submissions API 에서 최근 13D/13G · Form 4 속보 수집 (+ 원문에서 대상 회사 확인) */
export async function fetchSecRealTimeSignals(
  gurus = SIGNAL_GURUS,
  { secClient, maxAgeDays = 45, perGuruLimit = 3, now = new Date(), logger = console, readDocs = true } = {},
) {
  if (!secClient) throw new Error('secClient is required');
  const cutoffMs = now.getTime() - maxAgeDays * 86400 * 1000;
  const results = [];

  for (const g of gurus) {
    try {
      const cik = String(g.cik || '').padStart(10, '0');
      const intCik = String(Number(cik));
      const sub = await secClient.getJson(`https://data.sec.gov/submissions/CIK${cik}.json`);
      const recent = sub?.filings?.recent;
      if (!recent || !Array.isArray(recent.form)) continue;

      let count = 0;
      for (let i = 0; i < recent.form.length && count < perGuruLimit; i += 1) {
        const rule = classifySecForm(recent.form[i]);
        if (!rule) continue;
        const filingDate = recent.filingDate?.[i];
        const acc = recent.accessionNumber?.[i];
        const doc = String(recent.primaryDocument?.[i] || '');
        if (!filingDate || !acc) continue;
        const dt = new Date(`${filingDate}T12:00:00Z`);
        if (Number.isNaN(dt.getTime()) || dt.getTime() < cutoffMs) continue;

        const accNoDash = String(acc).replace(/-/g, '');
        const base = `https://www.sec.gov/Archives/edgar/data/${intCik}/${accNoDash}`;
        const rawDoc = doc.replace(/^xsl[^/]+\//i, '');
        // 사람이 읽는 링크는 SEC 가 표로 보여 주는 xsl 버전, 기계가 읽는 건 원본 XML
        const url = doc ? `${base}/${doc}` : `${base}/${acc}-index.htm`;
        const rawDocUrl = rawDoc ? `${base}/${rawDoc}` : '';

        let parties = null;
        if (readDocs && rawDocUrl && /\.xml$/i.test(rawDocUrl) && typeof secClient.getText === 'function') {
          try {
            parties = parseSecFilingParties(await secClient.getText(rawDocUrl));
          } catch (err) {
            logger.warn?.(`[signals:sec] ${g.id} 원문 읽기 실패: ${err.message}`);
          }
        }
        if (parties && !isGurusOwnFiling(parties, g)) continue; // 구루 회사가 '대상'일 뿐인 남의 공시

        const formName = String(recent.form[i]).trim();
        const issuer = parties?.issuerName ? secIssuerLabel(parties.issuerName, parties.issuerTicker) : null;
        results.push({
          id: `sec:${cik}:${acc}`,
          guruId: g.id,
          guruNameKr: g.nameKr,
          guruNameEn: g.nameEn,
          firm: g.firm,
          rawType: rule.type,
          form: formName,
          sourceName: `SEC EDGAR (${formName})`,
          rawTitle: `${g.nameEn} filed SEC ${formName}${issuer ? ` on ${parties.issuerName}` : ''}`,
          rawSummary: '',
          issuerName: issuer?.label || '',
          issuerTicker: issuer?.ticker || '',
          url,
          publishedAt: dt.toISOString(),
          tickers: issuer?.ticker && !(OWN_FIRM_TICKERS[g.id] || []).includes(issuer.ticker) ? [issuer.ticker] : [],
        });
        count += 1;
      }
    } catch (err) {
      logger.warn?.(`[signals:sec] ${g.id} 실패: ${err.message}`);
    }
  }
  return results;
}

/**
 * SEC 공시 시그널 (AI 를 거치지 않는 고정 문구): 누가 · 어느 회사 · 어떤 공시인지.
 * 공시 메타데이터는 AI 가 더할 내용이 없고, 숫자·종목을 잘못 쓸 위험만 있다.
 */
export function buildSecSignal(raw, type = raw.rawType) {
  const form = String(raw.form || '').toUpperCase();
  const is13g = form.includes('13G');
  const amend = form.endsWith('/A') ? ' 정정' : '';
  const kind = type === 'sec_13d' ? (is13g ? `13G 대량보유${amend}` : `13D 5% 이상 지분${amend}`) : `Form 4 내부자 거래${amend}`;
  const dateStr = String(raw.publishedAt || '').slice(0, 10);
  const who = raw.firm ? `${raw.guruNameKr}(${raw.firm})` : raw.guruNameKr;
  const issuer = raw.issuerName || '';
  const titleKr = issuer ? `${raw.guruNameKr} · ${issuer} ${kind} 공시` : `${raw.guruNameKr} · SEC ${kind} 공시`;
  const what =
    type === 'sec_form4'
      ? `${issuer ? `${issuer} ` : ''}주식 거래를 SEC에 신고(Form 4)했습니다.`
      : `${issuer ? `${issuer} ` : ''}지분 ${is13g ? '대량보유' : '5% 이상 보유'} 공시(${raw.form})를 SEC에 제출했습니다.`;
  const summaryKr = `${josa(who, '이', '가')} ${dateStr} ${what}${issuer ? '' : ' 대상 회사와 지분 변동은 원문에서 확인하세요.'}`;
  return {
    id: raw.id,
    guruId: raw.guruId,
    guruNameKr: raw.guruNameKr,
    type,
    stance: 'neutral',
    titleKr: clipText(titleKr, 48),
    summaryKr: clipText(summaryKr, 150),
    tickers: Array.isArray(raw.tickers) ? raw.tickers.filter(isValidSignalTicker).slice(0, 4) : [],
    ...(issuer ? { issuerName: issuer } : {}),
    ...(raw.issuerTicker ? { issuerTicker: raw.issuerTicker } : {}),
    sourceName: raw.sourceName,
    url: raw.url,
    publishedAt: raw.publishedAt,
    aiSummarized: false,
    tickersVerified: true,
  };
}


// v18.2 LIVE SIGNAL 정확도: 종목 태그 근거 확인 · 단위 빠진 금액 · SEC 대상 회사
import { describe, it, expect, vi } from 'vitest';
import {
  findTickersInText,
  tickerHasEvidence,
  sanitizeSignal,
  hasImplausibleAmount,
  stripImplausibleAmount,
} from '../src/lib/signalTickers.js';
import {
  SIGNAL_GURUS,
  extractTickersFromText,
  parseSecFilingParties,
  isGurusOwnFiling,
  fetchSecRealTimeSignals,
  buildSecSignal,
  summarizeSignalsWithGemini,
  syncSignals,
} from '../scripts/lib/signals.js';
import { normalizeSignalPayload, weightLabel } from '../src/lib/signalSource.js';

const buffett = SIGNAL_GURUS.find((g) => g.id === 'warren-buffett');

describe('종목 태그는 단어 경계를 지킨다', () => {
  it('이름 일부만 겹치는 단어로 종목을 잡지 않는다 (실제 오인 사례)', () => {
    expect(extractTickersFromText('Seth Klarman says')).not.toContain('KLAC');
    expect(extractTickersFromText('Ken Fisher on Deere')).not.toContain('FIS');
    expect(extractTickersFromText('Ray Dalio warns of currency devaluation and inflation')).not.toContain('ATI');
    expect(findTickersInText('좋은 아이디어와 미디어 산업')).not.toContain('DE');
    expect(findTickersInText('Microsoft MS Dhoni')).toEqual(['MSFT']);
  });

  it('정상 이름은 띄어쓰기가 달라도 잡는다', () => {
    expect(findTickersInText('드러켄밀러, 3분기 웨스턴 디지털 신규 매수')).toEqual(['WDC']);
    expect(findTickersInText('Druckenmiller bought Western Digital')).toEqual(['WDC']);
    expect(findTickersInText('디어(Deere) 지분')).toContain('DE');
    expect(findTickersInText('KLA Corp and FIS rally')).toEqual(expect.arrayContaining(['KLAC', 'FIS']));
  });

  it('AI 가 붙인 티커는 글 안에 근거가 있을 때만 남는다', () => {
    expect(tickerHasEvidence('MU', ['Stanley Druckenmiller bought Western Digital', '웨스턴 디지털 신규 매수'])).toBe(false);
    expect(tickerHasEvidence('WDC', ['웨스턴 디지털 신규 매수'])).toBe(true);
    expect(tickerHasEvidence('NVDA', ['Burry posts warning on $NVDA'])).toBe(true);
    expect(tickerHasEvidence('PANW', ['Burry is shorting 2 cybersecurity giants'])).toBe(false);
  });
});

describe('예전에 저장된 시그널 정리 (화면·검색 페이지)', () => {
  it('근거 없는 티커를 빼고 한국어 제목·요약의 회사로 바로잡는다', () => {
    const fixed = sanitizeSignal({ guruId: 'stanley-druckenmiller', titleKr: '드러켄밀러, 3분기 웨스턴 디지털 신규 매수', summaryKr: '', tickers: ['MU'] });
    expect(fixed.tickers).toEqual(['WDC']);
    const dalio = sanitizeSignal({ guruId: 'ray-dalio', titleKr: '레이 달리오, 부채 국가의 통화 가치 절하 전망', summaryKr: '인플레이션', tickers: ['ATI'] });
    expect(dalio.tickers).toEqual([]);
  });

  it('구루 자신의 회사 이름은 종목 신호로 붙이지 않는다 (버핏 → 버크셔)', () => {
    const s = sanitizeSignal({ guruId: 'warren-buffett', titleKr: '버크셔 해서웨이 5% 지분 공시', summaryKr: '', tickers: [] });
    expect(s.tickers).toEqual([]);
  });

  it('수집 때 확인한 티커는 그대로 둔다', () => {
    const s = sanitizeSignal({ guruId: 'michael-burry', titleKr: 'x', summaryKr: 'y', tickers: ['SPNT'], tickersVerified: true });
    expect(s.tickers).toEqual(['SPNT']);
  });

  it('단위가 빠진 펀드 규모("5달러 규모")는 지우고, 정상 금액은 둔다', () => {
    const bad = '바우포스트 그룹이 5달러 규모 포트폴리오의 약 38%를 3개 종목에 투자합니다.';
    expect(hasImplausibleAmount(bad)).toBe(true);
    expect(stripImplausibleAmount(bad)).toBe('바우포스트 그룹이 포트폴리오의 약 38%를 3개 종목에 투자합니다.');
    expect(hasImplausibleAmount('50억 달러 규모 포트폴리오')).toBe(false);
    expect(hasImplausibleAmount('주당 120달러에 샀습니다')).toBe(false);
  });

  it('normalizeSignalPayload 가 정리를 적용한다', () => {
    const out = normalizeSignalPayload({
      signals: [{ id: 'a', url: 'https://x.test', titleKr: '레이 달리오, 통화 가치 절하', summaryKr: '', tickers: ['ATI'], guruId: 'ray-dalio' }],
    });
    expect(out.signals[0].tickers).toEqual([]);
  });

  it('0.1% 미만 비중은 0.0% 대신 "0.1% 미만"으로 보인다', () => {
    expect(weightLabel(0.04)).toBe('0.1% 미만');
    expect(weightLabel(2.345)).toBe('2.3%');
  });
});

describe('AI 요약 단계 검증', () => {
  it('AI 가 근거 없이 붙인 티커는 빼고, 단위 빠진 금액은 지운다', async () => {
    const raw = [
      {
        id: 'n1', guruId: 'stanley-druckenmiller', guruNameKr: '스탠리 드러켄밀러', guruNameEn: 'Stanley Druckenmiller', firm: 'Duquesne',
        rawType: 'news', sourceName: '24/7 Wall St.', rawTitle: 'Stanley Druckenmiller Bought Western Digital in Q3', rawSummary: '',
        url: 'https://example.test/a', publishedAt: '2026-12-18T00:00:00Z', tickers: ['WDC'],
      },
      {
        id: 'n2', guruId: 'seth-klarman', guruNameKr: '세스 클라만', guruNameEn: 'Seth Klarman', firm: 'Baupost',
        rawType: 'news', sourceName: '24/7 Wall St.', rawTitle: 'Seth Klarman has 38% of his $5 billion portfolio in 3 stocks', rawSummary: '',
        url: 'https://example.test/b', publishedAt: '2026-12-09T00:00:00Z', tickers: [],
      },
    ];
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify([
          { idx: 0, relevant: true, titleKr: '드러켄밀러, 웨스턴 디지털 신규 매수', summaryKr: '웨스턴 디지털을 새로 샀습니다.', tickers: ['MU', 'WDC'], stance: 'bullish', type: 'news' },
          { idx: 1, relevant: true, titleKr: '클라만, 상위 3종목 집중', summaryKr: '바우포스트가 5달러 규모 포트폴리오의 38%를 3종목에 담았습니다.', tickers: ['KLAC'], stance: 'neutral', type: 'news' },
        ]) }] } }],
      }),
    }));
    const out = await summarizeSignalsWithGemini(raw, { apiKey: 'k', fetchImpl, logger: { warn() {} } });
    expect(out[0].tickers).toEqual(['WDC']);
    expect(out[1].tickers).toEqual([]);
    expect(out[1].summaryKr).not.toContain('5달러');
    expect(out.every((s) => s.tickersVerified)).toBe(true);
  });
});

describe('SEC 공시: 대상 회사 확인', () => {
  const form4 = (issuerCik, issuerName, symbol, owner) => `<?xml version="1.0"?><ownershipDocument>
    <issuer><issuerCik>${issuerCik}</issuerCik><issuerName>${issuerName}</issuerName><issuerTradingSymbol>${symbol}</issuerTradingSymbol></issuer>
    <reportingOwner><reportingOwnerId><rptOwnerCik>0000315090</rptOwnerCik><rptOwnerName>${owner}</rptOwnerName></reportingOwnerId></reportingOwner>
  </ownershipDocument>`;

  it('Form 4 · 13D XML 에서 대상 회사와 보고자를 읽는다', () => {
    const p = parseSecFilingParties(form4('0000797468', 'OCCIDENTAL PETROLEUM CORP /DE/', 'oxy', 'BERKSHIRE HATHAWAY INC'));
    expect(p).toMatchObject({ issuerName: 'OCCIDENTAL PETROLEUM CORP /DE/', issuerCik: '0000797468', issuerTicker: 'OXY' });
    const d13 = parseSecFilingParties(`<edgarSubmission xmlns="http://www.sec.gov/edgar/schedule13D"><formData><coverPageHeader><issuerInfo>
      <issuerCIK>0001376139</issuerCIK><issuerName>CVR ENERGY INC</issuerName></issuerInfo></coverPageHeader>
      <reportingPersons><reportingPersonInfo><reportingPersonName>ICAHN CARL C</reportingPersonName></reportingPersonInfo></reportingPersons></formData></edgarSubmission>`);
    expect(d13).toMatchObject({ issuerName: 'CVR ENERGY INC', issuerCik: '0001376139', ownerNames: ['ICAHN CARL C'] });
  });

  it('구루 회사가 대상일 뿐인 남의 공시는 빼고, 구루 본인 공시는 남긴다', () => {
    const other = parseSecFilingParties(form4('0001067983', 'BERKSHIRE HATHAWAY INC', 'BRK.A', 'SMITH JOHN'));
    expect(isGurusOwnFiling(other, buffett)).toBe(false);
    const own = parseSecFilingParties(form4('0001067983', 'BERKSHIRE HATHAWAY INC', 'BRK.A', 'BUFFETT WARREN E'));
    expect(isGurusOwnFiling(own, buffett)).toBe(true);
    const target = parseSecFilingParties(form4('0000797468', 'OCCIDENTAL PETROLEUM CORP', 'OXY', 'BERKSHIRE HATHAWAY INC'));
    expect(isGurusOwnFiling(target, buffett)).toBe(true);
  });

  it('fetchSecRealTimeSignals 가 대상 회사를 붙이고, 남의 공시는 건너뛴다', async () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const secClient = {
      getJson: vi.fn(async () => ({
        filings: { recent: {
          form: ['4', '4'],
          filingDate: ['2026-12-18', '2026-12-17'],
          accessionNumber: ['0001193125-26-000001', '0001193125-26-000002'],
          primaryDocument: ['xslF345X05/ownership.xml', 'xslF345X05/ownership.xml'],
        } },
      })),
      getText: vi.fn(async (url) =>
        url.includes('000119312526000001')
          ? form4('0000797468', 'OCCIDENTAL PETROLEUM CORP /DE/', 'OXY', 'BERKSHIRE HATHAWAY INC')
          : form4('0001067983', 'BERKSHIRE HATHAWAY INC', 'BRK.A', 'SMITH JOHN'),
      ),
    };
    const res = await fetchSecRealTimeSignals([buffett], { secClient, now, logger: { warn() {} } });
    expect(res).toHaveLength(1);
    expect(res[0].tickers).toEqual(['OXY']);
    expect(secClient.getText.mock.calls[0][0]).not.toContain('xslF345X05');
    const sig = buildSecSignal(res[0]);
    expect(sig.titleKr).toContain('옥시덴탈');
    expect(sig.summaryKr).toMatch(/^워런 버핏\(Berkshire Hathaway\)이 2026-12-18 옥시덴탈/);
  });

  it('syncSignals 는 SEC 를 AI 없이 새 문구로 바꾸고, 예전 SEC 항목은 교체한다', async () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('data.sec.gov/submissions/CIK0001067983')) {
        return { ok: true, status: 200, json: async () => ({ filings: { recent: {
          form: ['4'], filingDate: ['2026-12-18'], accessionNumber: ['0001193125-26-000001'], primaryDocument: ['xslF345X05/ownership.xml'],
        } } }), text: async () => '' };
      }
      if (url.includes('ownership.xml')) {
        const body = form4('0000797468', 'OCCIDENTAL PETROLEUM CORP', 'OXY', 'BERKSHIRE HATHAWAY INC');
        return { ok: true, status: 200, text: async () => body, json: async () => ({}) };
      }
      if (url.includes('data.sec.gov')) return { ok: true, status: 200, json: async () => ({ filings: { recent: { form: [] } } }), text: async () => '' };
      return { ok: false, status: 503 };
    });
    const existingData = { signals: [{ id: 'sec:old', guruId: 'warren-buffett', type: 'sec_form4', titleKr: '워런 버핏 Form 4 내부자 거래 공시', summaryKr: '', tickers: [], url: 'https://www.sec.gov/x', publishedAt: '2026-12-10T12:00:00Z', aiSummarized: true }] };
    const out = await syncSignals({ existingData, gurus: [buffett], apiKey: '', fetchImpl, delayMs: 0, now, logger: { warn() {}, log() {} } });
    const sec = out.signals.filter((s) => s.type === 'sec_form4');
    expect(sec).toHaveLength(1);
    expect(sec[0].titleKr).toContain('옥시덴탈');
    expect(out.stats.newsSources).toBeDefined();
  });
});

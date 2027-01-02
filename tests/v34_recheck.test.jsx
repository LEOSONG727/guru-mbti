// @vitest-environment jsdom
// v34 2027-01-02 점검: 지난 13F 를 다시 쓴 기사 · 겹친 소식 · 이름 표기 · 도감 카드의 범위 · 바닥글 연도
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { REVIEW_VERSION, buildGeminiPrompt, summarizeSignalsWithGemini } from '../scripts/lib/signals/ai.js';
import { syncSignals } from '../scripts/lib/signals.js';
import { fixNames, sanitizeSignal } from '../src/lib/signalTickers.js';
import { freshSignals, matchSignalTo13F, recapLabel, signalsForGuru } from '../src/lib/signalSource.js';
import { dexOneLiner } from '../src/lib/dex.js';
import { SignalCard } from '../src/components/SignalCard.jsx';
import { AppShell } from '../src/components/AppShell.jsx';

afterEach(cleanup);
const quiet = { log() {}, warn() {}, error() {}, info() {} };
const reply = (rows) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(rows) }] } }] }) });
const raw = (id, guruId, rawTitle, extra = {}) => ({ id, guruId, guruNameKr: guruId, guruNameEn: guruId, firm: 'F', rawType: 'news', sourceName: 'News', rawTitle, url: `https://a.test/${id}`, publishedAt: '2027-01-01T00:00:00Z', tickers: [], ...extra });
const row = (idx, more = {}) => ({ idx, relevant: true, titleKr: `제목 ${idx}`, summaryKr: '요약입니다.', tickers: [], stance: 'neutral', type: 'news', basis: 'none', dupOf: null, ...more });
const ask = (items, rows, more = {}) => summarizeSignalsWithGemini(items, { apiKey: 'k', logger: quiet, fetchImpl: async () => reply(rows), ...more });

describe('v34 지난 13F 를 다시 쓴 기사', () => {
  it('뉴스에만 표시하고, 날마다 매매를 공개하는 ARK 와 인터뷰에는 표시하지 않는다', async () => {
    const out = await ask(
      [raw('a', 'stanley-druckenmiller', 'Druckenmiller increased his stakes'), raw('b', 'cathie-wood', 'ARK bought TSMC'), raw('c', 'bill-ackman', 'Ackman says stocks are cheap'), raw('d', 'li-lu', 'Himalaya Capital 13F Portfolio')],
      [row(0, { basis: 'quarterly_13f' }), row(1, { basis: 'quarterly_13f' }), row(2, { basis: 'quarterly_13f', type: 'interview' }), row(3)],
    );
    expect(out.map((s) => Boolean(s.from13F))).toEqual([true, false, false, true]); // 제목에 13F 가 있으면 AI 가 놓쳐도 잡는다
    expect(out.every((s) => s.reviewed === REVIEW_VERSION)).toBe(true);
  });

  it('AI 가 근거를 고르지 못한 매매 기사는 13F 로만 매매를 밝히는 구루일 때 지난 공시로 본다', async () => {
    const t = (idx, titleKr, more) => row(idx, { titleKr, ...more });
    const items = [raw('a', 'david-tepper', 'x'), raw('b', 'michael-burry', 'x'), raw('c', 'david-tepper', 'x'), raw('d', 'brad-gerstner', 'x'), raw('e', 'michael-burry', 'x')];
    const out = await ask(items, [t(0, '테퍼, 유틸리티주 250만 주 매수'), t(1, '버리, 브로드컴 신규 투자'), t(2, '테퍼, AI 지출 경고'), t(3, '거스트너, 코어위브 매수 재개', { basis: 'own_words' }), t(4, '버리, 팔란티어 공매도', { basis: 'quarterly_13f' })]);
    expect(out.map((s) => Boolean(s.from13F))).toEqual([true, false, false, false, false]);
  });

  it('홈·구루 상세에서는 빼고, 홈은 구루마다 최신 한 건만 고른다', () => {
    const list = [
      { id: '1', guruId: 'a' },
      { id: '2', guruId: 'b', from13F: true },
      { id: '3', guruId: 'a' },
      { id: '4', guruId: 'c' },
    ];
    expect(freshSignals(list, 3, { onePerGuru: true }).map((s) => s.id)).toEqual(['1', '4']);
    expect(freshSignals(list, 2).map((s) => s.id)).toEqual(['1', '3']);
    expect(signalsForGuru(list, 'b')).toEqual([]);
    expect(freshSignals(null)).toEqual([]);
  });

  it('이름표는 기사보다 먼저 나온 공시의 분기만 적는다', () => {
    const guru = { periodOfReport: '2026-09-30', filingDate: '2026-11-16' };
    const sig = { id: 's', guruId: 'g', type: 'news', titleKr: '제목', url: 'https://a.test', publishedAt: '2027-01-01T00:00:00Z', from13F: true };
    expect(recapLabel(sig, guru)).toBe('3분기 13F 기사');
    expect(recapLabel({ ...sig, publishedAt: '2026-11-01T00:00:00Z' }, guru)).toBe('지난 13F 기사');
    expect(recapLabel(sig, { ...guru, isStale: true })).toBe('지난 13F 기사');
    expect(recapLabel(sig, undefined)).toBe('지난 13F 기사');
    render(<SignalCard signal={sig} data={{ gurusById: { g: guru } }} />);
    expect(screen.getByText('3분기 13F 기사')).toBeTruthy();
    expect(screen.queryByText('속보·보도')).toBeNull();
  });
});

describe('v34 겹친 소식', () => {
  it('같은 구루의 앞선 소식이 실렸을 때만 뒤의 것을 뺀다', async () => {
    const items = [raw('a', 'daniel-loeb', 'x'), raw('b', 'daniel-loeb', 'y'), raw('c', 'bill-ackman', 'z'), raw('d', 'bill-ackman', 'w')];
    const report = {};
    const out = await ask(items, [row(0), row(1, { dupOf: 0 }), row(2, { dupOf: 0 }), row(3, { dupOf: 'published' })], { report });
    expect(out.map((s) => s.id)).toEqual(['a', 'c', 'd']); // 다른 구루의 소식, 실린 적 없는 소식과는 겹칠 수 없다
    expect(report.dropped).toEqual(['b']);
    const both = await ask(items.slice(0, 2), [row(0, { relevant: false }), row(1, { dupOf: 0 })]);
    expect(both.map((s) => s.id)).toEqual(['b']);
    const again = await ask([items[0]], [row(0, { dupOf: 'published' })], { recent: { 'daniel-loeb': ['이미 실린 제목'] } });
    expect(again).toEqual([]);
  });

  it('이미 실린 제목과 사이트의 종목 이름을 함께 알려 준다', () => {
    const p = buildGeminiPrompt([raw('a', 'daniel-loeb', 'x', { tickers: ['PLTR'] })], { recent: { 'daniel-loeb': ['이미 실린 제목'], 'bill-ackman': ['남의 제목'] } });
    expect(p).toContain('이미 실린 제목');
    expect(p).not.toContain('남의 제목');
    expect(p).toContain('"PLTR":"팔란티어"');
  });

  const stored = (id, title, at, more = {}) => ({ id, guruId: 'daniel-loeb', guruNameKr: '대니얼 로브', type: 'news', stance: 'bullish', titleKr: title, summaryKr: '요약입니다.', tickers: [], sourceName: 'News', url: `https://a.test/2026/12/29/${id}-loeb-buys-gas-station-chain.html`, publishedAt: at, aiSummarized: true, tickersVerified: true, ...more });
  const sync = (signals, gemini) =>
    syncSignals({ existingData: { signals }, gurus: [], apiKey: 'k', delayMs: 0, now: new Date('2027-01-02T00:00:00Z'), logger: quiet, fetchImpl: async (url, init) => (String(url).includes('generativelanguage') ? gemini(init) : { ok: false, status: 404, text: async () => '', json: async () => ({}) }) });
  const old = [stored('new', '나중 소식', '2026-12-29T09:00:00Z'), stored('old', '먼저 소식', '2026-12-29T01:00:00Z')];

  it('예전 규칙으로 요약한 소식은 한 번 다시 묻고, 겹친 것은 먼저 나온 것만 남긴다', async () => {
    const prompts = [];
    const first = await sync(old, (init) => {
      prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
      return reply([row(0, { basis: 'quarterly_13f' }), row(1, { dupOf: 0 })]);
    });
    expect(prompts[0].indexOf('"title":"old loeb buys gas station chain"')).toBeGreaterThan(-1);
    expect(first.signals).toHaveLength(1);
    expect(first.signals[0]).toMatchObject({ id: 'old', from13F: true, reviewed: REVIEW_VERSION });
    expect(first.stats.ai.dropped).toBe(1);
    await sync(first.signals, () => {
      throw new Error('다시 묻지 않아야 한다');
    }).then((second) => expect(second.stats.ai.asked).toBe(0));
  });

  it('다시 묻기에 실패하면 예전 한국어 요약을 그대로 둔다', async () => {
    const out = await sync(old, () => ({ ok: false, status: 500 }));
    expect(out.signals.map((s) => s.titleKr)).toEqual(['나중 소식', '먼저 소식']);
  });
});

describe('v34 이름 표기', () => {
  it('자주 틀리는 이름만 고치고 일반 낱말은 두며, 저장된 소식에도 쓴다', () => {
    expect(fixNames('필리프 라퐁의 코투 마이닝이 팰런티어를 샀습니다')).toBe('필리프 라퐁의 코투 매니지먼트가 팔란티어를 샀습니다');
    expect(fixNames('대만반도체 지분, 대만 반도체 업계')).toBe('TSMC 지분, 대만 반도체 업계');
    expect(fixNames(undefined)).toBeUndefined();
    expect(sanitizeSignal({ titleKr: '써드포인트, 가스 스테이션 체인 투자', summaryKr: '', tickers: [], tickersVerified: true }).titleKr).toBe('서드포인트, 주유소 체인 투자');
  });
  it('자기 회사는 13F 에 없어도 미보유라고 적지 않는다', () => {
    const data = { holdingsByGuru: { 'warren-buffett': [{ ticker: 'KO', weight: 11.3, kind: 'hold', positionType: 'STOCK' }] } };
    expect(matchSignalTo13F({ guruId: 'warren-buffett', tickers: ['BRK.B', 'KO', 'NVDA'] }, data).map((m) => [m.ticker, m.holdingStatus])).toEqual([['KO', 'held'], ['NVDA', 'none']]);
  });
});

describe('v34 도감 카드 · 바닥글', () => {
  const h = (ticker, kind, weight) => ({ ticker, kind, weight, positionType: 'STOCK' });
  it('상위 종목만 저장한 초대형 기관은 범위를 밝히고, 다른 곳은 문구가 그대로다', () => {
    const hs = [h('A', 'add', 3), h('B', 'add', 2), h('C', 'reduce', 1)];
    expect(dexOneLiner({ id: 'citadel', holdingsCount: 6416 }, hs)).toBe('상위 3종목 기준 2종목 사고 1종목 팔았어요');
    expect(dexOneLiner({ id: 'citadel', holdingsCount: 6416 }, hs.slice(0, 2))).toBe('상위 2종목 기준 2종목 샀어요');
    expect(dexOneLiner({ id: 'warren-buffett', holdingsCount: 30 }, hs)).toBe('2종목 사고 1종목 팔았어요');
  });
  it('바닥글 연도는 올해다', () => {
    render(<AppShell route={{ name: 'home', params: [], query: {} }}>본문</AppShell>);
    expect(document.querySelector('footer').textContent).toContain(`© ${new Date().getFullYear()} 13F ARCADE`);
  });
});

// v21.1: 신청 화면이 약속한 대로 — 고른 구루를 메일 맨 위에 · 관심 종목 '그 밖에 N개'가 HTML 에도 · 재신청 안내 · 신청 표시 지우기
import { describe, it, expect } from 'vitest';
import { buildDigest, buildGuruSection, renderHtml, renderText, withGuruSection, MAX_GURUS_IN_MAIL } from '../scripts/lib/alerts/digest.js';
import { personalDigest } from '../scripts/lib/alerts/run_alerts.js';
import { ALERT_MESSAGES, subscribeAlert } from '../src/lib/alerts.js';
import { SUBSCRIBED_KEY, clearSubscribed, hasSubscribed } from '../src/lib/alertCta.js';

const SITE = 'https://13farcade.com';
const U = { unsubscribeUrl: `${SITE}/unsubscribe?t=x` };
const total = MAX_GURUS_IN_MAIL + 3;
const gurus = Array.from({ length: total }, (_, i) => ({ id: `g${i}`, name_kr: `기관${i}`, category: 'guru', portfolio_value_usd: 1e9, prev_portfolio_value_usd: 1e9 }));
const holdings = gurus.map((g, i) => ({ guru_id: g.id, ticker: `TK${String.fromCharCode(65 + i)}`, company_name: `Company ${i}`, change_code: 'NEW', value_usd: 1e7, weight: 20 - i, shares_held: 10, position_type: 'STOCK' }));
const content = { digest: buildDigest({ quarter: '2026-Q4', gurus, holdings, siteUrl: SITE }), gurus, holdings };
const LAST = `g${total - 1}`; // 8곳 한도에 밀리는 구루

describe('구루 화면에서 신청한 사람의 메일', () => {
  it('한도에 밀려 빠질 구루도 맨 위에 나오고, 나머지 수는 1 줄어든다', () => {
    expect(content.digest.gurus.some((g) => g.id === LAST)).toBe(false);
    const d = personalDigest(content, { guru_id: LAST, tickers: null }, SITE);
    expect(d.moreGurus).toBe(content.digest.moreGurus - 1);
    const text = renderText(d, U);
    expect(text.indexOf(`내가 고른 구루: 기관${total - 1}`)).toBeLessThan(text.indexOf('■ 비중을 크게'));
    expect(text).toContain(`Company ${total - 1}`);
    const html = renderHtml(d, U);
    expect(html.indexOf('MY GURU')).toBeGreaterThan(0);
    expect(html.indexOf('MY GURU')).toBeLessThan(html.indexOf('STAGE 1'));
    expect(d.preheader.startsWith(`기관${total - 1}의 새 공시가 있어요.`)).toBe(true);
  });

  it('원래 실리던 구루는 아래 목록에서 빠져 두 번 나오지 않는다', () => {
    const first = content.digest.gurus[0].id;
    const d = personalDigest(content, { guru_id: first }, SITE);
    expect(d.gurus.some((g) => g.id === first)).toBe(false);
    expect(d.moreGurus).toBe(content.digest.moreGurus);
  });

  it('그 구루의 새 공시가 없는 주에는 없다고 알려 준다', () => {
    const d = personalDigest(content, { guru_id: 'warren-buffett' }, SITE);
    expect(d.mine).toMatchObject({ name: '워런 버핏', filed: false });
    expect(renderText(d, U)).toContain('이번 메일에는 새 공시가 없어요');
    expect(renderHtml(d, U)).toContain('이번 메일에는 새 공시가 없어요');
    expect(d.preheader).toBe(content.digest.preheader);
  });

  it('공시는 했지만 큰 매매가 없으면 그렇게 적는다', () => {
    const mine = buildGuruSection({ guruId: 'q', gurus: [{ id: 'q', name_kr: '조용한 구루' }], holdings: [], siteUrl: SITE });
    expect(renderText(withGuruSection(content.digest, mine), U)).toContain('비중이 큰 매매는 없었어요');
  });

  it('고른 구루가 없거나 모르는 id 면 메일이 그대로다', () => {
    expect(personalDigest(content, { guru_id: null }, SITE)).toBe(content.digest);
    expect(personalDigest(content, { guru_id: 'no-such-guru' }, SITE)).toBe(content.digest);
  });

  it('구루와 관심 종목을 같이 고르면 둘 다 나온다', () => {
    const text = renderText(personalDigest(content, { guru_id: LAST, tickers: ['TKA'] }, SITE), U);
    expect(text).toContain('내가 고른 구루');
    expect(text).toContain('■ 내 관심 종목');
  });
});

describe('메일 본문', () => {
  it("관심 종목이 한도를 넘으면 '그 밖에 N개'가 텍스트와 HTML 양쪽에 있다", () => {
    const d = personalDigest(content, { tickers: holdings.slice(0, 7).map((h) => h.ticker) }, SITE);
    expect(d.watch.moreTickers).toBe(2);
    expect(renderText(d, U)).toContain('그 밖에 2개 종목');
    expect(renderHtml(d, U)).toContain('그 밖에 2개 종목');
  });

  it('수신 거부는 버튼까지 눌러야 끝난다고 적는다', () => {
    expect(renderHtml(content.digest, U)).toContain('수신 거부하기');
    expect(renderHtml(content.digest, U)).not.toContain('누르면 이메일 주소가 바로 삭제돼요');
  });
});

describe('이미 신청된 주소로 다시 신청', () => {
  const dup = { from: () => ({ insert: async () => ({ error: { code: '23505' } }) }) };
  it('구루·종목을 골랐으면 추가되지 않았다고 알려 준다', async () => {
    for (const extra of [{ sourcePage: 'stock', ticker: 'NVDA' }, { sourcePage: 'guru', guruId: 'warren-buffett' }]) {
      const r = await subscribeAlert({ client: dup, email: 'me@example.com', ...extra });
      expect(r).toEqual({ status: 'duplicate', message: ALERT_MESSAGES.duplicateKept });
    }
  });
  it('고른 게 없으면 예전 안내 그대로', async () => {
    const r = await subscribeAlert({ client: dup, email: 'me@example.com' });
    expect(r.message).toBe(ALERT_MESSAGES.duplicate);
  });
});

describe('신청 표시', () => {
  it('지우면 다시 안내가 나올 수 있다', () => {
    const m = new Map([[SUBSCRIBED_KEY, '1']]);
    const storage = { getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k) };
    expect(hasSubscribed(storage)).toBe(true);
    clearSubscribed(storage);
    expect(hasSubscribed(storage)).toBe(false);
    expect(() => clearSubscribed({ removeItem: () => { throw new Error('x'); } })).not.toThrow();
  });
});

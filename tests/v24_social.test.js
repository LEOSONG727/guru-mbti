// v24 스레드·X 자동 게시: 글 만들기 · 이미지 · 계획 · 창구 · 기록(PGlite) · 워크플로
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { FIRST_SEASON } from '../src/data/predictSeasons.js';
import { X_LIMIT, THREADS_LIMIT, WEEKLY_ORDER, composeFiling, composeWeekly, fitLines, planFilings, weeklyKey, xLength } from '../scripts/lib/social/compose.js';
import { buildCardSvg, textWidth, wrap } from '../scripts/lib/social/card.js';
import { createThreadsClient, createXClient, oauthHeader, xKeysFromEnv } from '../scripts/lib/social/clients.js';
import { createSocialStore, seal, unseal } from '../scripts/lib/social/store.js';
import { planPosts, readyThreadsToken, runSocial } from '../scripts/lib/social/run.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const Q = '2026-12-31';
const guru = (id, extra = {}) => ({ id, name_kr: null, name_en: id, category: 'guru', period_of_report: Q, filing_date: '2027-02-15', portfolio_value_usd: 1000, prev_portfolio_value_usd: 1000, ...extra });
const hold = (guru_id, ticker, change_code, weight, extra = {}) => ({
  guru_id, ticker, company_name: ticker, change_code, weight: change_code === 'SOLD' ? 0 : weight, value_usd: change_code === 'SOLD' ? 0 : weight * 10, prev_value_usd: change_code === 'NEW' ? 0 : weight * 10, shares_held: change_code === 'SOLD' ? 0 : 150, prev_shares: change_code === 'NEW' ? 0 : 100, position_type: 'STOCK', ...extra,
});
const buffett = [hold('warren-buffett', 'AAPL', 'HOLD', 25), hold('warren-buffett', 'BSP', 'NEW', 3), hold('warren-buffett', 'DAL', 'ADD', 6), hold('warren-buffett', 'V', 'SOLD', 2), hold('warren-buffett', 'KO', 'REDUCE', 8)];
const quietLogger = { log: () => {}, warn: () => {}, error: () => {} };

describe('공시 글', () => {
  const post = composeFiling({ guru: guru('warren-buffett'), holdings: buffett });
  it('숫자는 공시에서만 오고, 링크에는 유입 표시가 붙는다', () => {
    expect(post.key).toBe('filing:2026-12-31:warren-buffett');
    expect(post.text).toContain('워런 버핏의 2026년 4분기 매매가 공개됐어요');
    expect(post.text).toContain('새로 산 종목(비중): 벤딩 스푼스 3.0%');
    expect(post.text).toContain('전부 판 종목: 비자');
    expect(post.text).toContain('주식 수를 늘린 종목: 델타항공 +50%');
    expect(post.text).toContain('일부 줄인 종목: 1개');
    expect(post.text).toContain('가장 크게 담은 종목: 애플 25.0%');
    expect(post.text).toContain('투자 권유 아님');
    expect(post.text).toContain('https://13farcade.com/guru/warren-buffett?utm_source=threads&utm_medium=social&utm_campaign=filing');
    expect([...post.text].length).toBeLessThanOrEqual(THREADS_LIMIT);
  });
  it('X 글에는 주소가 없고(링크 요금), 한글을 2로 세어 280을 넘지 않는다', () => {
    expect(post.xText).not.toMatch(/https?:|13farcade\.com/);
    expect(xLength(post.xText)).toBeLessThanOrEqual(X_LIMIT);
    expect(xLength('가a')).toBe(3);
  });
  it('조각조각 담는 기관은 종목 대신 몇 개를 사고팔았는지 말한다', () => {
    const rows = [hold('nps', 'NVDA', 'HOLD', 7.3), hold('nps', 'AAA', 'NEW', 0.05), hold('nps', 'BBB', 'ADD', 0.1), hold('nps', 'CCC', 'SOLD', 0.02)];
    const p = composeFiling({ guru: guru('nps'), holdings: rows });
    expect(p.text).toContain('새로 산 종목 1개, 더 산 종목 1개, 전부 판 종목 1개');
    expect(composeFiling({ guru: guru('nps'), holdings: [hold('nps', 'NVDA', 'HOLD', 7)] }).text).toContain('사고판 종목이 없었어요');
  });
  it('한도를 넘으면 덜 중요한 줄부터 뺀다', () => {
    expect(fitLines(['머리', { t: '빼도 됨' }, '꼭'], 6)).toBe('머리\n꼭');
    expect(fitLines(['가'.repeat(20)], 10)).toBe(`${'가'.repeat(9)}…`);
  });
});

describe('어떤 공시를 올릴지', () => {
  const ids = ['nps', 'warren-buffett', 'cathie-wood', 'bill-ackman', 'chuck-akre', 'seth-klarman', 'terry-smith'];
  const gurus = ids.map((id) => guru(id));
  const holdings = ids.flatMap((id) => [hold(id, 'NVDA', 'NEW', 5), hold(id, 'AAPL', 'HOLD', 20)]);
  const plan = (posted = [], today = '2027-02-16', list = gurus) => planFilings({ gurus: list, holdings, posted, today });
  it('많이 찾는 거장 셋은 따로, 나머지는 한 편으로 묶는다', () => {
    expect(plan().map((p) => p.key)).toEqual(['filing:2026-12-31:warren-buffett', 'filing:2026-12-31:nps', 'filing:2026-12-31:cathie-wood', 'roundup:2026-12-31:2027-02-16']);
    expect(plan().at(-1).guruIds).toEqual(['chuck-akre', 'seth-klarman', 'terry-smith']);
  });
  it('이미 올린 거장은 빼고, 밀린 거장은 다음 날 올린다', () => {
    const posted = plan().map((p) => ({ post_key: p.key, guru_ids: p.guruIds }));
    expect(plan(posted, '2027-02-17').map((p) => p.key)).toEqual(['filing:2026-12-31:bill-ackman']);
  });
  it('오래된 공시는 올리지 않는다 (처음 켠 날 지난 분기가 쏟아지지 않게)', () => {
    expect(plan([], '2027-03-10')).toEqual([]);
    expect(plan([], '2027-02-16', [guru('warren-buffett', { filing_date: '2026-11-16', period_of_report: '2026-09-30' }), guru('nps')]).map((p) => p.guruIds[0])).toEqual(['nps']);
  });
  it('묶을 곳이 한두 곳뿐이면 며칠 기다렸다가 따로 올린다', () => {
    const one = [guru('chuck-akre')];
    expect(plan([], '2027-02-16', one)).toEqual([]);
    expect(plan([], '2027-02-21', one).map((p) => p.key)).toEqual(['filing:2026-12-31:chuck-akre']);
  });
});

const tm = {
  status: 'ready', dates: ['2025-12-23', '2026-12-23'], spy: [100, 107.94], qqq: [100, 109],
  gurus: { 'ray-dalio': { filed: [100, 105.97], instant: [100, 124.17], coverage: 90 }, 'warren-buffett': { filed: [100, 108.2], instant: [100, 109], coverage: 100 }, 'cathie-wood': { filed: [100, 98], instant: [100, 99.5], coverage: 90 } },
};
const people = ['warren-buffett', 'ray-dalio', 'cathie-wood', 'bill-ackman', 'li-lu', 'david-tepper'];
const data = finalizeDataset(
  {
    gurus: people.map((id) => mapGuruRow({ id, name_kr: { 'ray-dalio': '레이 달리오', 'warren-buffett': '워런 버핏' }[id] || id, name_en: id, category: 'guru', period_of_report: '2026-09-30', filing_date: '2026-11-16', portfolio_value_usd: 1e9 })),
    holdings: people.flatMap((id, i) => ['META', 'NVDA', 'TSM'].map((t) => mapHoldingRow({ guru_id: id, ticker: t, company_name: t, weight: 5, value_usd: 5e6, shares_held: 10, change_code: t === 'META' && i > 2 ? 'REDUCE' : 'ADD', change_percent: 10, position_type: 'STOCK', period_of_report: '2026-09-30', source: 'sec' }))),
  },
  'live',
);
const now = new Date('2026-12-29T03:17:00Z');

describe('공시가 없는 주의 글', () => {
  const at = (history = [], over = {}) => composeWeekly({ data, tm, season: FIRST_SEASON, history, now, rand: () => 0.4, ...over });
  it('틀을 차례로 돌고, 모두 한도 안이며 X 글에는 주소가 없다', () => {
    const history = [];
    const seen = [];
    for (let i = 0; i < WEEKLY_ORDER.length; i += 1) {
      const p = at(history);
      seen.push(p.template);
      history.push({ template: p.template });
      expect([...p.text].length).toBeLessThanOrEqual(THREADS_LIMIT);
      expect(xLength(p.xText)).toBeLessThanOrEqual(X_LIMIT);
      expect(p.xText).not.toMatch(/https?:/);
      expect(p.text).toContain('utm_campaign=weekly');
      expect(p.text).not.toMatch(/undefined|NaN|null/);
    }
    expect(seen).toEqual(WEEKLY_ORDER);
  });
  it('타임머신 글: 화면의 두 금액을 빼면 적어 둔 차이와 같다', () => {
    const p = at();
    expect(p.text).toContain('레이 달리오를 1년 동안 그대로 따라 샀다면?');
    expect(p.text).toContain('1,000만 원 → 1,060만 원');
    expect(p.text).toContain('1,242만 원');
    expect(p.text).toContain('182만 원이에요');
  });
  it('쓸 수 없는 틀은 건너뛴다 (타임머신 데이터 없음 · 마감 뒤 · 설 지난 뒤)', () => {
    const late = new Date('2027-03-03T03:00:00Z');
    expect(at([], { tm: null, now: late }).template).toBe('topBuys');
    expect(at([{ template: 'tmLag' }], { now: late }).template).toBe('topBuys');
  });
  it('한 주에 두 칸뿐이다', () => {
    expect(weeklyKey('2026-12-29')).toBe('weekly:2026-12-28:a');
    expect(weeklyKey('2027-01-01')).toBe('weekly:2026-12-28:b');
    expect(weeklyKey('2027-01-04')).toBe('weekly:2027-01-04:a');
  });
  it('이번 칸을 이미 올렸거나 공시 글을 올린 지 이틀이 안 됐으면 쉰다', () => {
    const p = (posted) => planPosts({ mode: 'weekly', posted, data, tm, season: FIRST_SEASON, now });
    expect(p([])).toHaveLength(1);
    expect(p([{ post_key: 'weekly:2026-12-28:a', kind: 'weekly', status: 'posted', created_at: now }])).toEqual([]);
    expect(p([{ post_key: 'weekly:2026-12-28:a', kind: 'weekly', status: 'failed', created_at: now }])).toHaveLength(1);
    expect(p([{ post_key: 'filing:x', kind: 'filing', status: 'posted', created_at: '2026-12-28T10:00:00Z' }])).toEqual([]);
  });
});

describe('이미지', () => {
  it('내용을 안전하게 넣고 줄을 맞춘다', () => {
    const svg = buildCardSvg({ accent: '#18181B', kicker: 'A&B', code: '<x>', title: '제목\n두 줄', sub: '설명', rows: [{ tag: '신규', label: '가'.repeat(80), value: '3.0%' }], faces: [] });
    expect(svg).toContain('A&amp;B');
    expect(svg).toContain('&lt;x&gt;');
    expect(svg).toContain('…');
    expect(svg).not.toMatch(/NaN|undefined/);
    expect(wrap('워런 버핏은 새 종목을 몇 개 샀을까?', 60, 400, 3).every((l) => textWidth(l, 60) <= 400)).toBe(true);
  });
});

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('스레드 창구', () => {
  it('컨테이너를 만들고, 준비되면 게시한다', async () => {
    const calls = [];
    let polls = 0;
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push([init.method || 'GET', String(url).split('?')[0], init.body ? Object.fromEntries(init.body) : null]);
      if (url.includes('/me')) return reply({ id: '77', username: '13farcade' });
      if (url.endsWith('/77/threads')) return reply({ id: 'c1' });
      if (url.includes('/c1')) return reply({ status: (polls += 1) < 2 ? 'IN_PROGRESS' : 'FINISHED' });
      return reply({ id: 'p9' });
    });
    const c = createThreadsClient({ token: 'SECRET', fetchImpl, sleep: async () => {} });
    expect(await c.post({ text: '글', imageUrl: 'https://img/x.png', alt: '설명', topic: '미국주식' })).toEqual({ id: 'p9' });
    expect(calls[1]).toEqual(['POST', 'https://graph.threads.net/v1.0/77/threads', { media_type: 'IMAGE', text: '글', image_url: 'https://img/x.png', alt_text: '설명', topic_tag: '미국주식', access_token: 'SECRET' }]);
    expect(calls.at(-1)).toEqual(['POST', 'https://graph.threads.net/v1.0/77/threads_publish', { creation_id: 'c1', access_token: 'SECRET' }]);
  });
  it('오류 문구에 토큰이 새지 않고, 준비가 안 되면 게시하지 않는다', async () => {
    const c = createThreadsClient({ token: 'SECRET', fetchImpl: async () => reply({ error: { message: '권한 없음' } }, 400), sleep: async () => {} });
    await expect(c.post({ text: 'x' })).rejects.toThrow(/권한 없음/);
    await expect(c.post({ text: 'x' })).rejects.not.toThrow(/SECRET/);
    const stuck = createThreadsClient({ token: 't', polls: 2, sleep: async () => {}, fetchImpl: async (u) => (u.includes('/me') ? reply({ id: '1' }) : u.includes('threads_publish') ? reply({ id: 'NO' }) : reply({ id: 'c', status: 'IN_PROGRESS' })) });
    await expect(stuck.post({ text: 'x' })).rejects.toThrow(/끝나지 않았습니다/);
  });
  it('토큰은 이레마다 새로 받아 저장하고, 갱신에 실패해도 쓰던 토큰으로 올린다', async () => {
    const saved = [];
    const client = (token) => ({ token, refresh: async () => ({ token: `${token}+`, expiresAt: 'later' }) });
    const store = (row) => ({ getToken: async () => row, saveToken: async (ch, t) => saved.push([ch, t.token]) });
    const at = new Date('2027-01-20T00:00:00Z');
    expect((await readyThreadsToken({ envToken: 'env', store: store(null), createClient: client, now: at, logger: quietLogger })).token).toBe('env');
    expect(saved).toEqual([['threads', 'env+']]);
    expect((await readyThreadsToken({ envToken: 'env', store: store({ token: 'db', refreshedAt: '2027-01-18T00:00:00Z' }), createClient: client, now: at, logger: quietLogger })).token).toBe('db');
    expect(saved).toHaveLength(1);
    const bad = (token) => ({ token, refresh: async () => { throw new Error('too new'); } });
    expect((await readyThreadsToken({ envToken: 'env', store: store(null), createClient: bad, now: at, logger: quietLogger })).token).toBe('env');
  });
});

describe('X 창구', () => {
  const keys = { apiKey: 'xvz1evFS4wEEPTGEFPHBog', apiSecret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw', accessToken: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb', accessSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE' };
  it('OAuth 1.0a 서명이 X 문서의 예시와 같다', () => {
    const header = oauthHeader({ method: 'POST', url: 'https://api.twitter.com/1.1/statuses/update.json', keys, nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg', timestamp: 1318622958, params: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!', include_entities: 'true' } });
    expect(decodeURIComponent(header.match(/oauth_signature="([^"]+)"/)[1])).toBe('hCtSmYh+iHYCEqBWrE7C7hYmtUk=');
  });
  it('이미지를 올린 뒤 그 번호로 글을 올린다', async () => {
    const fetchImpl = vi.fn(async (url) => (url.endsWith('/media/upload') ? reply({ data: { id: '55' } }) : reply({ data: { id: '99' } })));
    expect(await createXClient({ keys, fetchImpl }).post({ text: '글', png: Buffer.from('png') })).toEqual({ id: '99' });
    expect(fetchImpl.mock.calls[0][1].body.get('media_category')).toBe('tweet_image');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({ text: '글', media: { media_ids: ['55'] } });
    expect(xKeysFromEnv({ X_API_KEY: 'a' })).toBeNull();
  });
});

// ── 메모리 Supabase (social_posts 에 쓰는 만큼만) ──
function fakeSupabase() {
  const rows = [];
  const from = () => {
    const q = { filters: [], op: 'select' };
    const run = () => {
      const hit = rows.filter((r) => q.filters.every(([k, v]) => r[k] === v));
      if (q.op === 'insert') {
        if (rows.some((r) => r.channel === q.row.channel && r.post_key === q.row.post_key)) return { data: null, error: { code: '23505', message: 'dup' } };
        rows.push({ id: rows.length + 1, created_at: now.toISOString(), ...q.row });
        return { data: [rows.at(-1)], error: null };
      }
      if (q.op === 'update') hit.forEach((r) => Object.assign(r, q.row));
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (row) => { q.op = 'insert'; q.row = row; return api; },
      update: (row) => { q.op = 'update'; q.row = row; return api; },
      eq: (k, v) => { q.filters.push([k, v]); return api; },
      then: (ok, no) => Promise.resolve(run()).then(ok, no),
    };
    return api;
  };
  return { rows, from, storage: { from: () => ({ upload: async () => ({ data: {}, error: null }), getPublicUrl: (n) => ({ data: { publicUrl: `https://cdn/${n}` } }) }) } };
}

describe('실행', () => {
  const source = { gurus: [guru('warren-buffett', { filing_date: '2026-12-28' })], holdings: buffett, data, tm, season: FIRST_SEASON };
  const setup = (post) => {
    const sb = fakeSupabase();
    const channel = { name: 'threads', needsImageUrl: true, post: vi.fn(post) };
    const go = (mode = 'filings', extra = {}) => runSocial({ mode, channels: [channel], store: createSocialStore(sb, { secret: 's' }), render: async () => Buffer.from('png'), source, now, logger: quietLogger, ...extra });
    return { sb, channel, go };
  };
  it('한 번 올린 글은 다시 실행해도 올라가지 않는다', async () => {
    const { sb, channel, go } = setup(async () => ({ id: 1 }));
    expect(await go()).toEqual({ posted: 1, failed: 0, previewed: 0 });
    expect(await go()).toEqual({ posted: 0, failed: 0, previewed: 0 });
    expect(channel.post).toHaveBeenCalledTimes(1);
    expect(channel.post.mock.calls[0][0].imageUrl).toBe('https://cdn/filing_2026-12-31_warren-buffett.png');
    expect(sb.rows[0]).toMatchObject({ status: 'posted', external_id: '1', guru_ids: ['warren-buffett'] });
  });
  it('실패하면 세 번까지만 다시 시도한다', async () => {
    const { sb, channel, go } = setup(async () => { throw new Error('잠시 오류'); });
    for (let i = 0; i < 5; i += 1) await go();
    expect(channel.post).toHaveBeenCalledTimes(3);
    expect(sb.rows).toHaveLength(1);
    expect(sb.rows[0]).toMatchObject({ status: 'failed', attempts: 3, error: '잠시 오류' });
  });
  it('올리다 끊긴 글(sending)은 이미 올라갔을 수 있어 건드리지 않는다', async () => {
    const { sb, channel, go } = setup(async () => ({ id: 1 }));
    sb.rows.push({ id: 1, channel: 'threads', post_key: 'filing:2026-12-31:warren-buffett', kind: 'filing', guru_ids: ['warren-buffett'], status: 'sending', attempts: 1, created_at: now.toISOString() });
    await go();
    expect(channel.post).not.toHaveBeenCalled();
  });
  it('연결된 계정이 없거나 미리보기면 아무것도 올리지 않는다', async () => {
    const seen = [];
    const preview = async (p) => seen.push(p.key);
    const { channel, go } = setup(async () => ({ id: 1 }));
    expect(await go('weekly', { channels: [], preview })).toEqual({ posted: 0, failed: 0, previewed: 1 });
    expect(await go('filings', { dryRun: true, preview })).toEqual({ posted: 0, failed: 0, previewed: 1 });
    expect(channel.post).not.toHaveBeenCalled();
    expect(seen).toEqual(['weekly:2026-12-28:a', 'filing:2026-12-31:warren-buffett']);
  });
  it('토큰은 암호화해 두고, 키가 다르면 풀리지 않는다', () => {
    const box = seal('THAA-token', 'service-key');
    expect(box).not.toContain('THAA');
    expect(unseal(box, 'service-key')).toBe('THAA-token');
    expect(unseal(box, 'other')).toBeNull();
    expect(unseal('garbage', 'service-key')).toBeNull();
  });
});

describe('DB (PGlite)', () => {
  it('재실행해도 안전하고, 방문자는 게시 기록·토큰을 볼 수 없으며, 새해 카드 횟수를 센다', async () => {
    const db = new PGlite();
    await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
    await db.exec(read('supabase/migrations/20261224010000_growth_games_v23.sql'));
    const m = read('supabase/migrations/20261225010000_newyear_autopost_v24.sql');
    await db.exec(m);
    await db.exec(m);
    await db.exec('SET ROLE service_role');
    const ins = () => db.query("INSERT INTO public.social_posts (channel, post_key, kind, body) VALUES ('threads', 'k', 'weekly', 'b')");
    await ins();
    await expect(ins()).rejects.toThrow(/social_posts_channel_key/);
    await db.exec('RESET ROLE; SET ROLE anon');
    await expect(db.query('SELECT * FROM public.social_posts')).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT * FROM public.social_tokens')).rejects.toThrow(/permission denied/);
    await db.query("SELECT public.arcade_count('newyear_draw')");
    await db.query("SELECT public.arcade_count('duo_open')");
    await db.query("SELECT public.arcade_count('made_up')");
    await db.exec('RESET ROLE');
    expect((await db.query('SELECT event FROM public.arcade_event_daily ORDER BY 1')).rows.map((r) => r.event)).toEqual(['duo_open', 'newyear_draw']);
  });
});

describe('워크플로', () => {
  it('PR 과 미리보기에는 게시 비밀값을 넘기지 않고, 계정이 없으면 건너뛴다', () => {
    const weekly = read('.github/workflows/social-weekly.yml');
    const [before, post] = weekly.split('      - name: Post\n');
    expect(before).not.toContain('THREADS_ACCESS_TOKEN');
    expect(post).toContain("env.IS_DRY != 'true'");
    const sync = read('.github/workflows/sync-sec-13f.yml');
    expect(sync).toMatch(/Post new filings[\s\S]{0,260}IS_DRY != 'true'[\s\S]{0,120}THREADS_ACCESS_TOKEN != ''/);
    expect(sync.indexOf('Post new filings')).toBeGreaterThan(sync.indexOf('sync_sec_13f.js "${ARGS'));
  });
});

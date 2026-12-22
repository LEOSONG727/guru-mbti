// v20: 알림 신청 웰컴 메일 — 내용 · 발송 처리(한 번만) · DB 트리거와 권한
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { buildWelcomeEmail, nextFilingSeason, SUBJECT, FEATURED_GURUS, SITE_URL as MAIL_SITE_URL } from '../supabase/functions/alert-welcome/email.js';
import { createHandler, RESEND_URL, DEFAULT_REPLY_TO, DEFAULT_FROM } from '../supabase/functions/alert-welcome/handler.js';
import { SITE_URL, CONTACT_EMAIL } from '../src/lib/site.js';
import { filingDeadline } from '../src/lib/season.js';
import { STATIC_PAGES } from '../src/lib/seo.js';
import { ALERT_MESSAGES } from '../src/lib/alerts.js';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const TOKEN = '3f2b6c1e-8a4d-4e7f-9b1a-2c3d4e5f6a7b';
const NOW = new Date('2026-12-22T01:00:00Z');
const mail = (o = {}) => buildWelcomeEmail({ unsubscribeToken: TOKEN, now: NOW, ...o });

describe('웰컴 메일 내용', () => {
  it('제목·보내는 시점·수신 거부가 HTML 과 텍스트 양쪽에 있다', () => {
    const m = mail();
    expect(m.subject).toBe(SUBJECT);
    for (const body of [m.html, m.text]) {
      expect(body).toMatch(/공시가 올라온 주의 월요일/);
      expect(body).toMatch(/새 공시가 없는 주에는 메일을 보내지 않아요/);
      expect(body).toMatch(/2027년 2월 중순/);
      expect(body).toMatch(/투자 권유가 아니며/);
      expect(body).toContain(`${SITE_URL}/unsubscribe?t=${TOKEN}`);
      expect(body).not.toMatch(/undefined|null|NaN/);
    }
    expect(m.headers['List-Unsubscribe']).toBe(`<${SITE_URL}/unsubscribe?t=${TOKEN}>`);
  });

  it('사이트 주소와 안내하는 페이지가 실제로 있는 곳이다', () => {
    expect(MAIL_SITE_URL).toBe(SITE_URL);
    const paths = [...mail().text.matchAll(/https:\/\/13farcade\.com(\/[a-z]+)/g)].map((x) => x[1]).filter((p) => p !== '/guru');
    const known = Object.values(STATIC_PAGES).map((p) => p.path);
    expect(paths).toEqual(['/mbti', '/consensus', '/unsubscribe']);
    for (const p of paths) expect(known).toContain(p);
  });

  it('관심 종목·구루로 신청하면 그 내용을 넣고, 구루 화면이라도 구루별 알림이라고 약속하지 않는다', () => {
    const stock = mail({ tickers: ['NVDA', 'BRK.B', 'A', 'B', 'C', 'D', 'E'] });
    expect(stock.html).toContain(`${SITE_URL}/stock/NVDA`);
    expect(stock.text).toMatch(/관심 종목/);
    expect(stock.text).toMatch(/외 2개/);
    const guru = mail({ guruId: 'warren-buffett', guruName: '워런 버핏' });
    expect(guru.html).toMatch(/1P SELECTED[\s\S]*워런 버핏/);
    expect(guru.html.match(/mail\/guru\/warren-buffett\.jpg/g)).toHaveLength(1); // 고른 구루는 아래 6명에 또 나오지 않는다
    expect(guru.html.match(/mail\/guru\//g)).toHaveLength(7);
    expect(guru.text).not.toMatch(/관심 종목|버핏의 (새|다음)/);
    expect(mail().html).not.toMatch(/관심 종목|1P SELECTED/);
    expect(mail({ guruId: 'x', guruName: null }).html).not.toMatch(/1P SELECTED/);
  });

  it('구루 캐릭터 그림이 모두 있고(JPG), 그림이 꺼져도 이름과 링크가 글자로 남는다', () => {
    for (const g of SEC_GURUS) expect(fs.existsSync(path.join(root, 'public/mail/guru', `${g.id}.jpg`)), g.id).toBe(true);
    const { html, text } = mail();
    const srcs = [...html.matchAll(/<img src="([^"]+)"/g)].map((x) => x[1]);
    expect(srcs).toHaveLength(7);
    for (const src of srcs) {
      expect(src).toMatch(/^https:\/\/13farcade\.com\/mail\/.+\.jpg$/); // 메일 앱이 못 그리는 svg·webp 는 쓰지 않는다
      expect(fs.statSync(path.join(root, 'public', new URL(src).pathname)).size).toBeLessThan(250 * 1024);
    }
    const noImages = html.replace(/<img[^>]*>/g, '');
    for (const g of FEATURED_GURUS) {
      expect(SEC_GURUS.some((x) => x.id === g.id), g.id).toBe(true);
      expect(noImages).toContain(g.name);
      expect(text).toContain(`${SITE_URL}/guru/${g.id}`);
    }
    expect(html.length).toBeLessThan(100 * 1024); // Gmail 은 102KB 를 넘으면 메일을 자른다
  });

  it('DB 값에 HTML 이 섞여도 그대로 실행되지 않는다', () => {
    const { html } = mail({ guruId: 'a', guruName: '<script>x</script>' });
    expect(html).not.toContain('<script>');
  });

  it('다음 공시철은 실제 마감일의 달과 같고, 마감이 지나면 다음 분기로 넘어간다', () => {
    for (const p of ['2026-12-31', '2027-03-31', '2027-06-30', '2027-09-30', '2027-12-31', '2028-03-31']) {
      const deadline = filingDeadline(p);
      const [y, m, d] = deadline.split('-').map(Number);
      expect(d).toBeGreaterThanOrEqual(14);
      expect(d).toBeLessThanOrEqual(18);
      expect(nextFilingSeason(new Date(`${deadline}T00:00:00Z`))).toBe(`${y}년 ${m}월 중순`);
      expect(nextFilingSeason(new Date(Date.UTC(y, m - 1, 19)))).not.toBe(`${y}년 ${m}월 중순`);
    }
    expect(nextFilingSeason(new Date('2026-11-25T00:00:00Z'))).toBe('2027년 2월 중순');
  });

  it('신청 완료 안내와 개인정보처리방침에도 환영 메일이 적혀 있다', () => {
    expect(ALERT_MESSAGES.success).toMatch(/환영 메일/);
    expect(ALERT_MESSAGES.duplicate).not.toMatch(/환영 메일/);
    expect(read('src/components/InfoPages.jsx')).toMatch(/신청 확인\(환영\) 메일 1회/);
  });
});

describe('발송 처리', () => {
  const ENV = { RESEND_API_KEY: 'k', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's' };
  const res = (status, body) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
  function setup({ env = ENV, resend = [res(200, { id: 're_1' })], rows = [{ email: 'a@example.com', unsubscribe_token: TOKEN, tickers: [], guru_id: null, guru_name: null }] } = {}) {
    const calls = [];
    const logs = [];
    const queue = [...resend];
    const fetchImpl = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body, headers: init.headers });
      if (url.endsWith('/alert_welcome_claim')) return res(200, rows);
      if (url.endsWith('/alert_welcome_finish')) return res(200);
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next;
    };
    const log = (...a) => logs.push(a.join(' '));
    const handle = createHandler({ env: (k) => env[k], fetchImpl, sleep: async () => {}, now: () => NOW, logger: { log, warn: log, error: log } });
    return { handle, calls, logs, mails: () => calls.filter((c) => c.url === RESEND_URL), finish: () => calls.find((c) => c.url.endsWith('/alert_welcome_finish'))?.body };
  }
  const post = (body, secret = 'secret') =>
    new Request('https://fn.test', { method: 'POST', headers: secret ? { 'x-alert-secret': secret } : {}, body: JSON.stringify(body) });

  it('신청자 1명에게 한 통 보내고 결과를 기록한다', async () => {
    const t = setup();
    const r = await t.handle(post({ id: 7 }));
    expect(await r.json()).toEqual({ status: 'sent' });
    expect(t.calls[0].body).toEqual({ p_secret: 'secret', p_id: 7 });
    expect(t.mails()).toHaveLength(1);
    const { body, headers } = t.mails()[0];
    expect(body.to).toEqual(['a@example.com']);
    expect(body.from).toBe(DEFAULT_FROM);
    expect(body.reply_to).toBe(DEFAULT_REPLY_TO);
    expect(DEFAULT_REPLY_TO).toBe(CONTACT_EMAIL);
    expect(headers['Idempotency-Key']).toBe(`13f-welcome-7-${TOKEN}`);
    expect(t.finish()).toEqual({ p_id: 7, p_provider_id: 're_1', p_error: null });
  });

  it('이미 보냈거나 비밀값이 틀리면(행을 못 잡으면) 보내지 않는다', async () => {
    const t = setup({ rows: [] });
    expect(await (await t.handle(post({ id: 7 }))).json()).toEqual({ status: 'noop' });
    expect(t.mails()).toHaveLength(0);
  });

  it('형식이 틀린 요청은 DB 도 부르지 않는다', async () => {
    const t = setup();
    for (const req of [post({ id: 'x' }), post({ id: -1 }), post({}), post({ id: 7 }, null)]) expect((await t.handle(req)).status).toBe(400);
    expect((await t.handle(new Request('https://fn.test'))).status).toBe(405);
    expect(t.calls).toHaveLength(0);
  });

  it('Resend 키가 없으면 신청을 잡지 않아 나중에 다시 보낼 수 있다', async () => {
    const t = setup({ env: { ...ENV, RESEND_API_KEY: '' } });
    expect((await t.handle(post({ id: 7 }))).status).toBe(503);
    expect(t.calls).toHaveLength(0);
  });

  it('일시 오류는 같은 키로 다시 보내고, 영구 오류는 바로 실패로 기록한다', async () => {
    const t = setup({ resend: [res(429, {}), new TypeError('network'), res(200, { id: 're_2' })] });
    expect((await t.handle(post({ id: 7 }))).status).toBe(200);
    expect(new Set(t.mails().map((m) => m.headers['Idempotency-Key'])).size).toBe(1);
    expect(t.finish().p_provider_id).toBe('re_2');

    const bad = setup({ resend: [res(422, { name: 'validation_error', message: 'a@example.com is bad' })] });
    expect((await bad.handle(post({ id: 7 }))).status).toBe(502);
    expect(bad.mails()).toHaveLength(1);
    expect(bad.finish().p_error).toBe('Resend HTTP 422 validation_error');
    expect(bad.logs.join('\n')).not.toContain('a@example.com');
  });
});

describe('DB 트리거와 권한 (PGlite 실제 Postgres)', () => {
  const MIGRATION = read('supabase/migrations/20261222010000_alert_welcome_v20.sql');
  let db;
  const one = async (q) => (await db.query(q)).rows[0];
  const asAnon = async (q) => {
    await db.exec('SET ROLE anon');
    try {
      return await db.query(q);
    } finally {
      await db.exec('RESET ROLE');
    }
  };

  beforeAll(async () => {
    db = new PGlite();
    // Supabase 의 역할·Vault·pg_net 을 흉내 낸다 (net.http_post 는 호출 기록만 남김)
    await db.exec(`
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
      CREATE TABLE public.gurus (id varchar(100) PRIMARY KEY, name_kr varchar(100));
      INSERT INTO public.gurus VALUES ('warren-buffett', '워런 버핏');
      CREATE SCHEMA vault;
      CREATE TABLE vault.secrets (name text UNIQUE, secret text);
      CREATE VIEW vault.decrypted_secrets AS SELECT name, secret AS decrypted_secret FROM vault.secrets;
      CREATE FUNCTION vault.create_secret(text, text, text) RETURNS void LANGUAGE sql AS $$ INSERT INTO vault.secrets VALUES ($2, $1) $$;
      CREATE SCHEMA net;
      CREATE TABLE net.calls (url text, body jsonb, headers jsonb);
      CREATE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}', params jsonb DEFAULT '{}', headers jsonb DEFAULT '{}', timeout_milliseconds int DEFAULT 5000)
        RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.calls VALUES ($1, $2, $4); SELECT 1::bigint $$;
    `);
    await db.exec(read('supabase/migrations/20261215000000_alert_subscribers_v8.sql'));
    await db.exec(read('supabase/migrations/20261217000000_alert_delivery_v9.sql'));
    await db.exec(read('supabase/migrations/20261219010000_v16_ticker_alerts.sql'));
    await db.exec("INSERT INTO public.alert_subscribers (email) VALUES ('old@example.com')");
    await db.exec(MIGRATION);
    await db.exec(MIGRATION); // 재실행 안전
  });

  it('기존 신청에는 보내지 않고, 새 신청 1건에 한 번만 요청한다 (중복 신청은 요청 없음)', async () => {
    expect((await one('SELECT count(*)::int n FROM net.calls')).n).toBe(0);
    await asAnon("INSERT INTO public.alert_subscribers (email, source_page, guru_id) VALUES ('a@example.com', 'guru', 'warren-buffett')");
    await expect(asAnon("INSERT INTO public.alert_subscribers (email) VALUES ('a@example.com')")).rejects.toThrow(/duplicate/);
    const { rows } = await db.query('SELECT * FROM net.calls');
    expect(rows).toHaveLength(1);
    expect(rows[0].url).toMatch(/\/functions\/v1\/alert-welcome$/);
    expect(rows[0].headers['x-alert-secret']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('비밀값이 맞을 때 한 번만 잡히고, 결과가 기록된다', async () => {
    const { id } = await one("SELECT id FROM public.alert_subscribers WHERE email = 'a@example.com'");
    const secret = (await one('SELECT secret FROM vault.secrets')).secret;
    expect((await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', ['wrong', id])).rows).toHaveLength(0);
    const got = (await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', [secret, id])).rows;
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ email: 'a@example.com', guru_name: '워런 버핏', tickers: [] });
    expect((await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', [secret, id])).rows).toHaveLength(0);
    await db.query('SELECT public.alert_welcome_finish($1, $2, $3)', [id, 're_1', null]);
    expect(await one(`SELECT welcome_status, welcome_provider_id FROM public.alert_subscribers WHERE id = ${id}`)).toEqual({ welcome_status: 'sent', welcome_provider_id: 're_1' });
    expect((await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', [secret, id])).rows).toHaveLength(0);
  });

  it('anon 은 새 함수도 새 열도 쓸 수 없다', async () => {
    for (const q of [
      'SELECT public.alert_welcome_request(1)',
      "SELECT * FROM public.alert_welcome_claim('x', 1)",
      "SELECT public.alert_welcome_finish(1, 'x', NULL)",
      "INSERT INTO public.alert_subscribers (email, welcome_status) VALUES ('b@example.com', 'sent')",
      'SELECT email FROM public.alert_subscribers',
    ]) {
      await expect(asAnon(q)).rejects.toThrow(/permission denied/);
    }
  });

  it('한꺼번에 많이 들어오면 신청은 받되 웰컴 메일은 건너뛴다', async () => {
    const before = (await one('SELECT count(*)::int n FROM net.calls')).n;
    await asAnon("INSERT INTO public.alert_subscribers (email) SELECT 'flood' || g || '@example.com' FROM generate_series(1, 40) g");
    expect((await one('SELECT count(*)::int n FROM net.calls')).n).toBe(before);
    expect((await one("SELECT count(*)::int n FROM public.alert_subscribers WHERE welcome_status = 'skipped'")).n).toBe(40);
  });

  it('메일 요청이 실패해도 신청은 저장된다', async () => {
    await db.exec("DELETE FROM public.alert_subscribers WHERE email LIKE 'flood%'");
    await db.exec('DROP FUNCTION net.http_post(text, jsonb, jsonb, jsonb, int)');
    await asAnon("INSERT INTO public.alert_subscribers (email) VALUES ('c@example.com')");
    expect((await one("SELECT count(*)::int n FROM public.alert_subscribers WHERE email = 'c@example.com'")).n).toBe(1);
  });
});

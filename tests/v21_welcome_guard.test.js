// v21: 웰컴 메일 보강 — 한도 우회(수신 거부 반복·별칭) 막기, 멈춘 발송 다시 보내기, 기록 실패 처리
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createHandler, RESEND_URL, DEFAULT_REPLY_TO } from '../supabase/functions/alert-welcome/handler.js';
import { buildWelcomeEmail } from '../supabase/functions/alert-welcome/email.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sql = (name) => fs.readFileSync(path.join(root, 'supabase/migrations', name), 'utf8');
const TOKEN = '3f2b6c1e-8a4d-4e7f-9b1a-2c3d4e5f6a7b';

describe('DB: 웰컴 메일 한도와 재시도 (PGlite)', () => {
  let db;
  const one = async (q, p) => (await db.query(q, p)).rows[0];
  const requested = async () => (await one('SELECT count(*)::int n FROM net.calls')).n;
  const asAnon = async (q) => {
    await db.exec('SET ROLE anon');
    try {
      return await db.query(q);
    } finally {
      await db.exec('RESET ROLE');
    }
  };
  const signup = (email) => asAnon(`INSERT INTO public.alert_subscribers (email) VALUES ('${email}')`);
  const unsubscribe = async (email) => {
    const { t } = await one('SELECT unsubscribe_token t FROM public.alert_subscribers WHERE email = $1', [email]);
    await asAnon(`SELECT public.alert_unsubscribe('${t}')`);
  };

  beforeEach(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
      CREATE TABLE public.gurus (id varchar(100) PRIMARY KEY, name_kr varchar(100));
      CREATE SCHEMA vault;
      CREATE TABLE vault.secrets (name text UNIQUE, secret text);
      CREATE VIEW vault.decrypted_secrets AS SELECT name, secret AS decrypted_secret FROM vault.secrets;
      CREATE FUNCTION vault.create_secret(text, text, text) RETURNS void LANGUAGE sql AS $$ INSERT INTO vault.secrets VALUES ($2, $1) $$;
      CREATE SCHEMA net;
      CREATE TABLE net.calls (url text, body jsonb, headers jsonb);
      CREATE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}', params jsonb DEFAULT '{}', headers jsonb DEFAULT '{}', timeout_milliseconds int DEFAULT 5000)
        RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.calls VALUES ($1, $2, $4); SELECT 1::bigint $$;
    `);
    for (const f of [
      '20261215000000_alert_subscribers_v8.sql',
      '20261217000000_alert_delivery_v9.sql',
      '20261219010000_v16_ticker_alerts.sql',
      '20261222010000_alert_welcome_v20.sql',
      '20261222020000_alert_welcome_guard_v21.sql',
      '20261222020000_alert_welcome_guard_v21.sql', // 재실행 안전
    ]) await db.exec(sql(f));
  });

  it('신청과 수신 거부를 반복해도 1시간 30통을 넘지 않고, 신청은 계속 받는다', async () => {
    for (let i = 0; i < 35; i += 1) {
      await signup('loop@example.com');
      if (i < 34) await unsubscribe('loop@example.com');
    }
    expect(await requested()).toBe(30);
    expect((await one("SELECT welcome_status s FROM public.alert_subscribers WHERE email = 'loop@example.com'")).s).toBe('skipped');
  });

  it('한 건씩 들어와도 31번째부터 건너뛴다', async () => {
    for (let i = 1; i <= 31; i += 1) await signup(`u${i}@example.com`);
    expect(await requested()).toBe(30);
  });

  it('같은 메일함의 별칭으로는 웰컴 메일이 한 통만 간다', async () => {
    for (const e of ['victim@gmail.com', 'victim+1@gmail.com', 'v.ictim@gmail.com', 'victim+x@googlemail.com']) await signup(e);
    expect(await requested()).toBe(1);
    await signup('name.a@example.com');
    await signup('namea@example.com'); // 지메일이 아니면 점이 다른 주소는 다른 사람이다
    expect(await requested()).toBe(3);
  });

  it('메일 기록에는 이메일이 없고, anon 은 읽을 수 없다', async () => {
    await signup('a@example.com');
    const { rows } = await db.query("SELECT column_name c FROM information_schema.columns WHERE table_name = 'alert_welcome_log' ORDER BY 1");
    expect(rows.map((r) => r.c)).toEqual(['id', 'requested_at', 'subscriber_id']);
    for (const q of ['SELECT * FROM public.alert_welcome_log', 'SELECT public.alert_welcome_retry()', 'SELECT public.alert_welcome_has_room()']) {
      await expect(asAnon(q)).rejects.toThrow(/permission denied/);
    }
  });

  it('종목 기호가 아닌 글은 DB 가 받지 않는다', async () => {
    const add = (t) => asAnon(`INSERT INTO public.alert_subscribers (email, tickers) VALUES ('t@example.com', ARRAY['${t}'])`);
    await expect(add('긴급: https://evil.example')).rejects.toThrow(/alert_subscribers_tickers_check/);
    await expect(add('A'.repeat(500))).rejects.toThrow(/alert_subscribers_tickers_check/);
    await add('BRK.B');
  });

  it('신청이 한 시간에 100건을 넘으면 받지 않는다', async () => {
    await asAnon("INSERT INTO public.alert_subscribers (email) SELECT 'f' || g || '@example.com' FROM generate_series(1, 100) g");
    await expect(signup('late@example.com')).rejects.toThrow(/busy/);
    await db.exec("UPDATE public.alert_subscribers SET created_at = now() - interval '2 hours'");
    await signup('late@example.com');
  });

  it('멈춘 발송·실패·요청 유실은 10분 뒤 다시 시도하고, 한 신청에 3번까지만 한다', async () => {
    await signup('stuck@example.com');
    const { id } = await one('SELECT id FROM public.alert_subscribers');
    const { secret } = await one('SELECT secret FROM vault.secrets');
    const claim = async () => (await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', [secret, id])).rows.length;
    expect(await claim()).toBe(1);
    expect(await claim()).toBe(0); // 보내는 중에는 다시 못 잡는다
    expect((await one('SELECT public.alert_welcome_retry() n')).n).toBe(0);

    const age = () => db.exec("UPDATE public.alert_subscribers SET created_at = now() - interval '1 hour', welcome_at = now() - interval '11 minutes'");
    await age();
    expect((await one('SELECT public.alert_welcome_retry() n')).n).toBe(1);
    expect(await claim()).toBe(1);
    await db.query('SELECT public.alert_welcome_finish($1, NULL, $2)', [id, 'Resend HTTP 500']);
    await age();
    expect((await one('SELECT public.alert_welcome_retry() n')).n).toBe(1);
    await age();
    expect((await one('SELECT public.alert_welcome_retry() n')).n).toBe(0); // 처음 1번 + 재시도 2번
    expect(await requested()).toBe(3);
  });

  it('이미 보냈거나 오래된 신청은 다시 보내지 않는다', async () => {
    await signup('sent@example.com');
    await db.exec("UPDATE public.alert_subscribers SET welcome_status = 'sent', welcome_at = now() - interval '1 hour', created_at = now() - interval '1 hour'");
    await signup('old@example.com');
    await db.exec("UPDATE public.alert_subscribers SET welcome_status = 'sending', welcome_at = now() - interval '2 days', created_at = now() - interval '2 days' WHERE email = 'old@example.com'");
    expect((await one('SELECT public.alert_welcome_retry() n')).n).toBe(0);
    const { id } = await one("SELECT id FROM public.alert_subscribers WHERE email = 'old@example.com'");
    const { secret } = await one('SELECT secret FROM vault.secrets');
    expect((await db.query('SELECT * FROM public.alert_welcome_claim($1, $2)', [secret, id])).rows).toHaveLength(0);
  });
});

describe('Edge Function: 결과 기록과 시간 제한', () => {
  const res = (status, body) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
  function setup({ finish, env = {} }) {
    const calls = [];
    const queue = [...finish];
    const fetchImpl = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), signal: init.signal });
      if (url.endsWith('/alert_welcome_claim')) return res(200, [{ email: 'a@example.com', unsubscribe_token: TOKEN, tickers: [], guru_id: null, guru_name: null }]);
      if (url.endsWith('/alert_welcome_finish')) return res(queue.shift());
      return res(200, { id: 're_1' });
    };
    const all = { RESEND_API_KEY: 'k', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's', ...env };
    const handle = createHandler({ env: (k) => all[k], fetchImpl, sleep: async () => {}, logger: { error() {} } });
    const run = () => handle(new Request('https://fn.test', { method: 'POST', headers: { 'x-alert-secret': 'x' }, body: '{"id":7}' }));
    return { run, calls, mails: () => calls.filter((c) => c.url === RESEND_URL) };
  }

  it('결과 기록이 잠깐 실패하면 다시 기록하고, 메일은 한 통만 보낸다', async () => {
    const t = setup({ finish: [503, 200] });
    expect(await (await t.run()).json()).toEqual({ status: 'sent' });
    expect(t.mails()).toHaveLength(1);
  });

  it('끝내 기록하지 못하면 성공이라고 답하지 않는다', async () => {
    const t = setup({ finish: [503, 503, 503] });
    const r = await t.run();
    expect(r.status).toBe(500);
    expect(t.mails()).toHaveLength(1);
  });

  it('모든 외부 호출에 시간 제한이 있고, 빈칸뿐인 회신 주소는 무시한다', async () => {
    const t = setup({ finish: [200], env: { ALERT_REPLY_TO: '  ' } });
    await t.run();
    expect(t.calls).toHaveLength(3);
    for (const c of t.calls) expect(c.signal).toBeInstanceOf(AbortSignal);
    expect(t.mails()[0].body.reply_to).toBe(DEFAULT_REPLY_TO);
  });

  it('메일에는 종목 기호만 들어간다', () => {
    const m = buildWelcomeEmail({ unsubscribeToken: TOKEN, tickers: ['긴급 https://evil.example', 'NVDA', null] });
    expect(m.text).toContain('/stock/NVDA');
    expect(m.html + m.text).not.toContain('evil.example');
  });
});

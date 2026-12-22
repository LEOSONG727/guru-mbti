// @vitest-environment jsdom
// v12: 신청 칸 바로가기(#subscribe) · 발송 시점 문구 통일 · 신청 유입 경로(utm) 기록
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import {
  cleanUtm,
  referrerHost,
  attributionFromLocation,
  captureAttribution,
  readAttribution,
  sanitizeAttribution,
  ATTRIBUTION_KEY,
  ATTRIBUTION_TTL_MS,
} from '../src/lib/attribution.js';
import { buildSubscriberRow, subscribeAlert, isSubscribeHash, ALERT_MESSAGES, isMissingColumnError } from '../src/lib/alerts.js';
import { AlertSignup } from '../src/components/AlertSignup.jsx';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

// ── 1. 유입 경로 정리 ─────────────────────────────────────
describe('유입 경로(utm) 정리', () => {
  it('utm 값은 소문자·허용 문자만, 이상한 값은 버린다', () => {
    expect(cleanUtm(' X ')).toBe('x');
    expect(cleanUtm('daily post')).toBe('daily_post');
    expect(cleanUtm('2026-12-22_13f')).toBe('2026-12-22_13f');
    expect(cleanUtm('<script>')).toBeNull();
    expect(cleanUtm('a'.repeat(65))).toBeNull();
    expect(cleanUtm('')).toBeNull();
    expect(cleanUtm(null)).toBeNull();
  });

  it('이전 사이트는 도메인만 남기고, 우리 사이트·이상한 주소는 버린다', () => {
    expect(referrerHost('https://t.co/abc?x=1', '13farcade.com')).toBe('t.co');
    expect(referrerHost('https://www.google.com/search?q=13f', '13farcade.com')).toBe('google.com');
    expect(referrerHost('https://13farcade.com/guru/a', '13farcade.com')).toBeNull();
    expect(referrerHost('https://www.13farcade.com/', '13farcade.com')).toBeNull();
    expect(referrerHost('javascript:alert(1)', '13farcade.com')).toBeNull();
    expect(referrerHost('', '13farcade.com')).toBeNull();
  });

  it('주소에서 utm·도메인·경로를 뽑고, 아무 신호도 없으면 null', () => {
    expect(
      attributionFromLocation({ search: '?utm_source=X&utm_medium=social&utm_campaign=daily&q=nvda', pathname: '/', referrer: 'https://t.co/z', ownHost: '13farcade.com' }),
    ).toEqual({ utm_source: 'x', utm_medium: 'social', utm_campaign: 'daily', referrer_host: 't.co', landing_path: '/' });
    expect(attributionFromLocation({ search: '', pathname: '/guru/a', referrer: '', ownHost: '13farcade.com' })).toBeNull();
    expect(sanitizeAttribution({ landing_path: '/' })).toBeNull(); // 경로만으로는 기록하지 않는다
  });

  it('첫 방문만 30일 보관하고(first touch), 만료되면 새 방문을 기록한다', () => {
    const storage = memoryStorage();
    const t0 = 1_800_000_000_000;
    const first = captureAttribution({ location: { search: '?utm_source=x&utm_campaign=a', pathname: '/' }, storage, ownHost: '13farcade.com', now: t0 });
    expect(first).toMatchObject({ utm_source: 'x', utm_campaign: 'a' });
    // 나중 방문은 덮어쓰지 않는다
    captureAttribution({ location: { search: '?utm_source=threads', pathname: '/' }, storage, now: t0 + 1000 });
    expect(readAttribution(storage, t0 + 2000)).toMatchObject({ utm_source: 'x', utm_campaign: 'a' });
    // 직접 방문(신호 없음)은 아무것도 남기지 않는다
    const empty = memoryStorage();
    expect(captureAttribution({ location: { search: '', pathname: '/' }, storage: empty, now: t0 })).toBeNull();
    expect(empty._m.size).toBe(0);
    // 만료
    expect(readAttribution(storage, t0 + ATTRIBUTION_TTL_MS + 1)).toEqual({});
    captureAttribution({ location: { search: '?utm_source=threads', pathname: '/' }, storage, now: t0 + ATTRIBUTION_TTL_MS + 1 });
    expect(readAttribution(storage, t0 + ATTRIBUTION_TTL_MS + 2)).toMatchObject({ utm_source: 'threads' });
  });

  it('저장소 값이 망가졌거나 조작돼도 허용 값만 읽는다', () => {
    const storage = memoryStorage();
    storage.setItem(ATTRIBUTION_KEY, '{not json');
    expect(readAttribution(storage, 1)).toEqual({});
    storage.setItem(ATTRIBUTION_KEY, JSON.stringify({ at: 1, data: { utm_source: 'x', email: 'a@b.com', referrer_host: 'evil host', landing_path: 'http://x' } }));
    expect(readAttribution(storage, 2)).toEqual({ utm_source: 'x' });
  });
});

// ── 2. 신청 행 ───────────────────────────────────────────
describe('신청 행에 유입 경로를 붙인다', () => {
  it('정리된 값만 행에 넣고, 없으면 기존 행 모양 그대로', () => {
    expect(buildSubscriberRow({ email: 'A@B.com ', sourcePage: 'home', attribution: { utm_source: 'x', utm_campaign: 'daily', bogus: 'y' } })).toEqual({
      email: 'a@b.com',
      source_page: 'home',
      guru_id: null,
      utm_source: 'x',
      utm_campaign: 'daily',
    });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'home' })).toEqual({ email: 'a@b.com', source_page: 'home', guru_id: null });
  });

  it('DB 에 새 열이 아직 없으면 유입 정보 없이 다시 넣어 신청은 성공시킨다', async () => {
    const inserted = [];
    const client = {
      from: () => ({
        insert: async (row) => {
          inserted.push(row);
          if ('utm_source' in row) return { error: { code: 'PGRST204', message: "Could not find the 'utm_source' column of 'alert_subscribers' in the schema cache" } };
          return { error: null };
        },
      }),
    };
    const r = await subscribeAlert({ client, email: 'a@b.com', attribution: { utm_source: 'x' } });
    expect(r.status).toBe('success');
    expect(inserted).toHaveLength(2);
    expect(inserted[1]).toEqual({ email: 'a@b.com', source_page: 'home', guru_id: null });
    expect(isMissingColumnError({ code: '23505' })).toBe(false);
  });
});

// ── 3. 발송 시점 문구 ────────────────────────────────────
describe('발송 시점 문구는 실제 발송(새 공시가 있던 주의 월요일)과 같다', () => {
  it('신청 완료·중복 안내도 월요일 기준이고, "다음 분기" 표현은 남지 않는다', () => {
    for (const m of [ALERT_MESSAGES.success, ALERT_MESSAGES.duplicate]) {
      expect(m).toMatch(/월요일/);
      expect(m).not.toMatch(/다음 분기/);
    }
    const workflow = read('.github/workflows/sync-sec-13f.yml');
    expect(workflow).toMatch(/cron: '0 0 \* \* 1'/); // 월요일 00:00 UTC = 09:00 KST
    expect(read('src/components/AlertSignup.jsx')).toMatch(/새 13F 공시가 올라온 주에만 월요일 아침/);
    expect(read('src/components/InfoPages.jsx')).toMatch(/새 공시가 올라온 주의 월요일 아침/);
  });
});

// ── 4. 신청 칸 바로가기 ──────────────────────────────────
describe('#subscribe 바로가기', () => {
  it('해시 판별', () => {
    expect(isSubscribeHash('#subscribe')).toBe(true);
    expect(isSubscribeHash('#Subscribe')).toBe(true);
    expect(isSubscribeHash('#/guru/a')).toBe(false);
    expect(isSubscribeHash('')).toBe(false);
  });

  it('주소 끝이 #subscribe 면 신청 칸으로 스크롤하고 이메일 칸에 커서를 둔다', async () => {
    window.history.replaceState(null, '', '/?utm_source=x#subscribe');
    const scroll = vi.fn();
    const orig = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scroll;
    try {
      render(<AlertSignup client={null} readAttribution={() => ({})} />);
      expect(document.getElementById('subscribe')).not.toBeNull();
      await waitFor(() => expect(scroll).toHaveBeenCalled());
      expect(document.activeElement).toBe(screen.getByLabelText('이메일 주소'));
      expect(window.location.search).toBe('?utm_source=x'); // utm 은 그대로
    } finally {
      window.HTMLElement.prototype.scrollIntoView = orig;
    }
  });

  it('해시가 없으면 스크롤·커서 이동을 하지 않는다', () => {
    const scroll = vi.fn();
    const orig = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scroll;
    try {
      render(<AlertSignup client={null} readAttribution={() => ({})} />);
      expect(scroll).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(screen.getByLabelText('이메일 주소'));
    } finally {
      window.HTMLElement.prototype.scrollIntoView = orig;
    }
  });

  it('신청하면 저장된 유입 경로가 행에 같이 들어간다', async () => {
    const inserted = [];
    const client = { from: () => ({ insert: async (row) => (inserted.push(row), { error: null }) }) };
    render(<AlertSignup client={client} readAttribution={() => ({ utm_source: 'x', utm_campaign: 'daily', referrer_host: 't.co', landing_path: '/' })} />);
    fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
    await screen.findByText(ALERT_MESSAGES.success);
    expect(inserted[0]).toEqual({ email: 'me@example.com', source_page: 'home', guru_id: null, utm_source: 'x', utm_campaign: 'daily', referrer_host: 't.co', landing_path: '/' });
  });
});

// ── 5. 마이그레이션 ──────────────────────────────────────
describe('유입 경로 열 · 집계 뷰 마이그레이션 (PGlite)', () => {
  const MIG = 'supabase/migrations/20261218000000_alert_attribution_v12.sql';
  async function setup() {
    const db = new PGlite();
    await db.exec(`
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
    `);
    await db.exec(read('supabase/migrations/20261215000000_alert_subscribers_v8.sql'));
    await db.exec(read('supabase/migrations/20261217000000_alert_delivery_v9.sql'));
    await db.exec("INSERT INTO public.alert_subscribers (email) VALUES ('before@example.com')");
    await db.exec(read(MIG));
    await db.exec(read(MIG)); // 재실행 안전
    return db;
  }
  const asRole = async (db, role, q) => {
    await db.exec(`SET ROLE ${role}`);
    try {
      return await db.query(q);
    } finally {
      await db.exec('RESET ROLE');
    }
  };

  it('비파괴이고, 익명 사용자는 새 열을 넣을 수만 있다', async () => {
    const sql = read(MIG).replace(/--.*$/gm, '');
    expect(sql).not.toMatch(/\bDROP\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\b/i);
    const db = await setup();
    await asRole(
      db,
      'anon',
      "INSERT INTO public.alert_subscribers (email, source_page, utm_source, utm_medium, utm_campaign, utm_content, referrer_host, landing_path) VALUES ('x@example.com','home','x','social','daily','post1','t.co','/')",
    );
    await expect(asRole(db, 'anon', 'SELECT utm_source FROM public.alert_subscribers')).rejects.toThrow(/permission denied/);
    await expect(asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, utm_source) VALUES ('y@example.com', 'Bad Value')")).rejects.toThrow(/check constraint/);
    await expect(asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, landing_path) VALUES ('z@example.com', 'https://evil')")).rejects.toThrow(/check constraint/);
    const before = await db.query("SELECT utm_source FROM public.alert_subscribers WHERE email = 'before@example.com'");
    expect(before.rows).toEqual([{ utm_source: null }]);
    await db.close();
  }, 60000);

  it('집계 뷰는 서버(service_role)만 읽고, 캠페인별로 센다', async () => {
    const db = await setup();
    await db.exec(`INSERT INTO public.alert_subscribers (email, utm_source, utm_medium, utm_campaign) VALUES
      ('a@example.com','x','social','daily'), ('b@example.com','x','social','daily'), ('c@example.com','x','social','weekly_top5')`);
    await db.exec("INSERT INTO public.alert_subscribers (email, referrer_host) VALUES ('d@example.com','google.com')");
    for (const role of ['anon', 'authenticated']) {
      await expect(asRole(db, role, 'SELECT * FROM public.alert_signup_attribution')).rejects.toThrow(/permission denied/);
    }
    const r = await asRole(db, 'service_role', 'SELECT source, medium, campaign, signups FROM public.alert_signup_attribution ORDER BY source, campaign');
    expect(r.rows).toEqual([
      { source: '(direct)', medium: '-', campaign: '-', signups: 1 },
      { source: 'ref:google.com', medium: '-', campaign: '-', signups: 1 },
      { source: 'x', medium: 'social', campaign: 'daily', signups: 2 },
      { source: 'x', medium: 'social', campaign: 'weekly_top5', signups: 1 },
    ]);
    await db.close();
  }, 60000);
});

// @vitest-environment jsdom
// v8: 유입 추적 · 애드센스 심사 페이지 · 필독서 제휴 슬롯 · 13F 알림 이메일 수집
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';
import { GURU_BOOKS, COUPANG_DISCLOSURE, visibleGuruBooks, isValidAffiliateUrl } from '../src/data/guruBooks.js';
import { GuruBooks } from '../src/components/GuruBooks.jsx';
import { AlertSignup } from '../src/components/AlertSignup.jsx';
import { GuidePage, PrivacyPage, ServiceAboutPage } from '../src/components/InfoPages.jsx';
import { validateEmail, normalizeEmail, buildSubscriberRow, subscribeAlert, isDuplicateError, ALERT_MESSAGES } from '../src/lib/alerts.js';
import { analyticsPath, analyticsRoute, toAnalyticsUrl, beforeSendAnalytics } from '../src/lib/analytics.js';
import { parseHash } from '../src/lib/router.js';

afterEach(cleanup);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const MIGRATION = 'supabase/migrations/20261215000000_alert_subscribers_v8.sql';
const LINK = 'https://link.coupang.com/a/abc123';

// ── 1. alert_subscribers 마이그레이션 + RLS ─────────────────
describe('alert_subscribers 마이그레이션 (PGlite 실제 Postgres)', () => {
  async function setup() {
    const db = new PGlite();
    // Supabase 와 같은 역할 + 기본 권한(anon 에게 전부 허용)을 재현해서, 마이그레이션이 그걸 걷어내는지 본다
    await db.exec(`
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      CREATE TABLE public.katalk_love_meter (id int primary key, v text);
      INSERT INTO public.katalk_love_meter VALUES (1, 'keep me');
      ALTER TABLE public.katalk_love_meter ENABLE ROW LEVEL SECURITY;
    `);
    const sql = read(MIGRATION);
    await db.exec(sql);
    await db.exec(sql); // 재실행 안전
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

  it('비파괴(다른 테이블 언급·DROP·DELETE 없음)이고 재실행해도 정책이 하나뿐이다', async () => {
    const sql = read(MIGRATION).replace(/--.*$/gm, '');
    expect(sql).not.toMatch(/\bDROP\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|katalk|guru_portfolios|profiles/i);
    const db = await setup();
    const pol = await db.query("SELECT policyname, cmd FROM pg_policies WHERE tablename = 'alert_subscribers'");
    expect(pol.rows).toEqual([{ policyname: 'alert_subscribers_insert_only', cmd: 'INSERT' }]);
    const keep = await db.query('SELECT v FROM public.katalk_love_meter');
    expect(keep.rows).toEqual([{ v: 'keep me' }]);
    const rls = await db.query("SELECT relrowsecurity FROM pg_class WHERE relname = 'alert_subscribers'");
    expect(rls.rows[0].relrowsecurity).toBe(true);
    await db.close();
  }, 30000);

  it('anon: INSERT 허용 / SELECT·UPDATE·DELETE 전면 차단', async () => {
    const db = await setup();
    await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, source_page, guru_id) VALUES ('a@example.com','guru','warren-buffett')");
    await asRole(db, 'authenticated', "INSERT INTO public.alert_subscribers (email) VALUES ('b@example.com')");

    for (const role of ['anon', 'authenticated']) {
      await expect(asRole(db, role, 'SELECT * FROM public.alert_subscribers')).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, 'SELECT count(*) FROM public.alert_subscribers')).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, "UPDATE public.alert_subscribers SET email = 'x@example.com'")).rejects.toThrow(/permission denied/);
      await expect(asRole(db, role, 'DELETE FROM public.alert_subscribers')).rejects.toThrow(/permission denied/);
      // RETURNING 으로 남의 행을 읽는 우회도 막힌다
      await expect(asRole(db, role, "INSERT INTO public.alert_subscribers (email) VALUES ('c@example.com') RETURNING email")).rejects.toThrow(/permission denied/);
      // id·created_at 위조 불가 (INSERT 는 email, source_page, guru_id 컬럼만)
      await expect(asRole(db, role, "INSERT INTO public.alert_subscribers (email, created_at) VALUES ('d@example.com', '2000-01-01')")).rejects.toThrow(/permission denied/);
    }

    const all = await db.query('SELECT email, source_page, guru_id FROM public.alert_subscribers ORDER BY id');
    expect(all.rows).toEqual([
      { email: 'a@example.com', source_page: 'guru', guru_id: 'warren-buffett' },
      { email: 'b@example.com', source_page: 'home', guru_id: null },
    ]);
    await db.close();
  }, 30000);

  it('RLS 정책 자체도 SELECT 를 허용하지 않는다 (GRANT 가 실수로 열려도 0행)', async () => {
    const db = await setup();
    await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email) VALUES ('a@example.com')");
    await db.exec('GRANT SELECT, UPDATE, DELETE ON public.alert_subscribers TO anon');
    expect((await asRole(db, 'anon', 'SELECT * FROM public.alert_subscribers')).rows).toEqual([]);
    expect((await asRole(db, 'anon', "UPDATE public.alert_subscribers SET guru_id = 'x'")).affectedRows).toBe(0);
    expect((await asRole(db, 'anon', 'DELETE FROM public.alert_subscribers')).affectedRows).toBe(0);
    expect((await db.query('SELECT count(*)::int AS n FROM public.alert_subscribers')).rows[0].n).toBe(1);
    await db.close();
  }, 30000);

  it('email unique(중복 → 23505), 형식·정규화·source_page·guru_id 제약', async () => {
    const db = await setup();
    await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email) VALUES ('a@example.com')");
    const dup = await asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email) VALUES ('a@example.com')").catch((e) => e);
    expect(dup.code).toBe('23505');
    for (const bad of ["'A@Example.com'", "' a@example.com'", "'not-an-email'", "'a@b'"]) {
      await expect(asRole(db, 'anon', `INSERT INTO public.alert_subscribers (email) VALUES (${bad})`)).rejects.toThrow(/check constraint/);
    }
    await expect(asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, source_page) VALUES ('z@example.com','admin')")).rejects.toThrow(/check constraint/);
    await expect(asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, guru_id) VALUES ('y@example.com','<script>')")).rejects.toThrow(/check constraint/);
    await db.close();
  }, 30000);
});

// ── 2. 필독서 제휴 슬롯 ─────────────────────────────────────
describe('필독서 데이터 · 노출 규칙', () => {
  const ids = new Set(SEC_GURUS.map((g) => g.id));

  it('요청한 대표 거장 8명 이상이 있고, 모든 키는 실제 구루 id 이며 필드가 채워져 있다', () => {
    for (const id of ['warren-buffett', 'howard-marks', 'ray-dalio', 'joel-greenblatt', 'seth-klarman', 'ken-fisher', 'george-soros', 'mohnish-pabrai']) {
      expect(GURU_BOOKS[id]?.length, id).toBeGreaterThan(0);
    }
    for (const [id, books] of Object.entries(GURU_BOOKS)) {
      expect(ids.has(id), id).toBe(true);
      for (const b of books) {
        expect(b.title && b.author && b.reason).toBeTruthy();
        expect(b).toHaveProperty('affiliateUrl');
      }
    }
  });

  it('기본 상태(affiliateUrl 전부 비어 있음)에서는 아무 책도 노출되지 않는다', () => {
    for (const id of Object.keys(GURU_BOOKS)) expect(visibleGuruBooks(id)).toEqual([]);
    expect(visibleGuruBooks('unknown')).toEqual([]);
    expect(visibleGuruBooks('constructor')).toEqual([]);
  });

  it('https 쿠팡 링크만 유효하다', () => {
    expect(isValidAffiliateUrl(LINK)).toBe(true);
    expect(isValidAffiliateUrl('https://www.coupang.com/vp/products/1')).toBe(true);
    for (const bad of ['', '   ', 'http://link.coupang.com/a/x', 'javascript:alert(1)', 'https://evil.com/?coupang.com', 'https://coupang.com.evil.com/a', 'not a url', null]) {
      expect(isValidAffiliateUrl(bad), String(bad)).toBe(false);
    }
  });

  it('링크가 채워진 책만 카드로 보이고, 공정위 문구가 자동으로 함께 나온다', () => {
    const books = {
      'warren-buffett': [
        { title: '책 A', author: '저자', reason: '이유 A', affiliateUrl: LINK },
        { title: '책 B', author: '저자', reason: '이유 B', affiliateUrl: '' },
        { title: '책 C', author: '저자', reason: '이유 C', affiliateUrl: 'javascript:alert(1)' },
      ],
    };
    render(<GuruBooks guruId="warren-buffett" guruName="워런 버핏" books={books} />);
    expect(screen.getByText('이 거장의 필독서')).toBeTruthy();
    expect(screen.getByText('책 A')).toBeTruthy();
    expect(screen.queryByText('책 B')).toBeNull();
    expect(screen.queryByText('책 C')).toBeNull();
    const link = screen.getByRole('link', { name: /책 A 쿠팡에서 보기/ });
    expect(link.getAttribute('href')).toBe(LINK);
    expect(link.getAttribute('rel')).toContain('sponsored');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getByTestId('coupang-disclosure').textContent).toContain(COUPANG_DISCLOSURE);
    expect(COUPANG_DISCLOSURE).toBe('이 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.');
  });

  it('노출할 책이 없으면 섹션도 공정위 문구도 렌더링하지 않는다', () => {
    const { container } = render(<GuruBooks guruId="warren-buffett" />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByText(COUPANG_DISCLOSURE)).toBeNull();
  });
});

// ── 3. 이메일 검증 · 신청 처리 ──────────────────────────────
describe('이메일 검증', () => {
  it('정상 주소는 소문자·공백 제거로 정규화된다', () => {
    expect(validateEmail('  Kim.Lee+13f@Example.co.kr ')).toEqual({ ok: true, email: 'kim.lee+13f@example.co.kr' });
    expect(normalizeEmail(' A@B.COM ')).toBe('a@b.com');
  });
  it('잘못된 주소를 거른다', () => {
    expect(validateEmail('').reason).toBe('empty');
    expect(validateEmail('   ').reason).toBe('empty');
    for (const bad of ['abc', 'a@', '@b.com', 'a@b', 'a@b.c', 'a b@c.com', 'a@@b.com', '.a@b.com', 'a.@b.com', 'a..b@c.com', 'a@-b.com', 'a@b..com', `${'a'.repeat(65)}@b.com`, `a@${'b'.repeat(250)}.com`, 'a@b.com<script>']) {
      expect(validateEmail(bad).ok, bad).toBe(false);
    }
  });
  it('DB 행은 허용 값만 담는다', () => {
    expect(buildSubscriberRow({ email: ' A@B.com ', sourcePage: 'guru', guruId: 'warren-buffett' })).toEqual({ email: 'a@b.com', source_page: 'guru', guru_id: 'warren-buffett' });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'evil', guruId: 'x' })).toEqual({ email: 'a@b.com', source_page: 'home', guru_id: null });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'guru', guruId: '<script>' }).guru_id).toBeNull();
  });
});

function mockClient(result) {
  const insert = vi.fn(async () => (typeof result === 'function' ? result() : result));
  return { client: { from: vi.fn(() => ({ insert })) }, insert };
}

describe('신청 처리 (subscribeAlert)', () => {
  it('성공: alert_subscribers 에 .select() 없이 insert 한다', async () => {
    const { client, insert } = mockClient({ error: null });
    const r = await subscribeAlert({ client, email: 'A@b.com', sourcePage: 'guru', guruId: 'ray-dalio' });
    expect(r.status).toBe('success');
    expect(client.from).toHaveBeenCalledWith('alert_subscribers');
    expect(insert).toHaveBeenCalledWith({ email: 'a@b.com', source_page: 'guru', guru_id: 'ray-dalio' });
  });
  it('중복(23505 / 409)은 친절 안내', async () => {
    expect((await subscribeAlert({ client: mockClient({ error: { code: '23505', message: 'duplicate key value' } }).client, email: 'a@b.com' })).status).toBe('duplicate');
    expect(isDuplicateError({ status: 409 })).toBe(true);
    expect(isDuplicateError({ code: '42501' })).toBe(false);
  });
  it('형식 오류·미동의·클라이언트 없음·네트워크 오류는 DB 호출 없이 또는 안전하게 처리', async () => {
    const { client, insert } = mockClient({ error: null });
    expect((await subscribeAlert({ client, email: 'nope' })).status).toBe('invalid');
    expect((await subscribeAlert({ client, email: 'a@b.com', consent: false })).status).toBe('consent');
    expect(insert).not.toHaveBeenCalled();
    expect((await subscribeAlert({ client: null, email: 'a@b.com' })).status).toBe('unavailable');
    const boom = mockClient(() => {
      throw new Error('network');
    });
    expect((await subscribeAlert({ client: boom.client, email: 'a@b.com' })).status).toBe('unavailable');
    expect((await subscribeAlert({ client: mockClient({ error: { code: '42501' } }).client, email: 'a@b.com' })).status).toBe('unavailable');
  });
});

describe('알림 신청 폼 (AlertSignup)', () => {
  const fill = (v) => fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: v } });
  const submit = () => fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
  const consent = () => fireEvent.click(screen.getByRole('checkbox'));

  it('형식 오류 → 안내, 미동의 → 안내, 정상 → 완료 후 입력 비움', async () => {
    const { client, insert } = mockClient({ error: null });
    render(<AlertSignup client={client} sourcePage="guru" guruId="howard-marks" guruName="하워드 막스" />);
    expect(screen.getByText('새 13F 공시, 매주 월요일 아침 요약 받기')).toBeTruthy();
    fill('abc');
    submit();
    expect(await screen.findByText(ALERT_MESSAGES.invalid)).toBeTruthy();
    fill('me@example.com');
    submit();
    expect(await screen.findByText(ALERT_MESSAGES.consent)).toBeTruthy();
    consent();
    submit();
    expect(await screen.findByText(ALERT_MESSAGES.success)).toBeTruthy();
    expect(insert).toHaveBeenCalledWith({ email: 'me@example.com', source_page: 'guru', guru_id: 'howard-marks' });
    expect(screen.getByLabelText('이메일 주소').value).toBe('');
  });

  it('중복 신청은 친절 안내', async () => {
    const { client } = mockClient({ error: { code: '23505' } });
    render(<AlertSignup client={client} />);
    fill('me@example.com');
    consent();
    submit();
    await waitFor(() => expect(screen.getByText(ALERT_MESSAGES.duplicate)).toBeTruthy());
  });
});

// ── 4. 안내 페이지 · 라우트 · 정적 파일 ─────────────────────
describe('애드센스 심사용 안내 페이지', () => {
  it('#/guide: 필수 주제를 모두 다룬다', () => {
    render(<GuidePage />);
    for (const h of ['13F 공시 완벽 가이드', '13F가 뭔가요?', '45일 지연 공시 이해하기', '콜·풋 옵션 해석 주의점', '상위 5종목 집중도 읽는 법', '연속 매수(Streaks) 읽는 법', '자주 묻는 질문']) {
      expect(screen.getByRole('heading', { name: h })).toBeTruthy();
    }
    expect(document.body.textContent.length).toBeGreaterThan(2500);
  });
  it('#/privacy: 쿠키·광고, 이메일 수집·보관·철회, SEC 출처, 투자 조언 아님 명시', () => {
    render(<PrivacyPage />);
    const t = document.body.textContent;
    for (const s of ['Google AdSense', '애드핏', '쿠키', '수신 거부', '보관', 'SEC', '13F-HR', '투자 조언이 아닙니다', '쿠팡 파트너스']) expect(t).toContain(s);
  });
  it('#/about: 기획 의도, 46개 기관 선정 기준(합계가 실제 목록과 일치), 주간 동기화', () => {
    render(<ServiceAboutPage />);
    expect(screen.getByRole('heading', { name: '기획 의도' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: `${SEC_GURUS.length}개 기관 선정 기준` })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '주간 자동 동기화 방식' })).toBeTruthy();
    const wf = read('.github/workflows/sync-sec-13f.yml');
    expect(wf).toContain("cron: '0 0 * * 1'"); // 페이지의 "매주 월요일 오전 9시(KST)" 와 일치
    expect(document.body.textContent).toContain('매주 월요일 오전 9시');
  });
  it('푸터에서 세 페이지로 갈 수 있고, 라우터가 경로를 인식한다', () => {
    const shell = read('src/components/AppShell.jsx');
    for (const r of ['/guide', '/privacy', '/about']) expect(shell).toContain(`href="${r}"`);
    const app = read('src/App.jsx');
    for (const r of ['"guide"', '"privacy"', '"about"']) expect(app).toContain(`case ${r}`);
    expect(parseHash('#/privacy').name).toBe('privacy');
  });
  it('ads.txt 자리와 index.html 확인 메타태그 자리가 있다', () => {
    const ads = read('public/ads.txt');
    // 실제 판매자 줄은 애드센스 한 줄뿐
    expect(ads.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'))).toEqual([
      'google.com, pub-7363278953620379, DIRECT, f08c47fec0942fa0',
    ]);
    const html = read('index.html');
    expect(html).toContain('<!-- SITE-VERIFICATION:START -->');
    expect(html).toContain('naver-site-verification');
    expect(html).toContain('google-adsense-account');
    expect(html).not.toContain('ca-pub-0000000000000000');
    // 애드센스 사이트 연결: 메타태그와 코드가 표시 구간 안에 있고, ads.txt 와 같은 게시자 ID 다
    const block = html.split('<!-- SITE-VERIFICATION:START -->')[1].split('<!-- SITE-VERIFICATION:END -->')[0];
    expect(block).toContain('<meta name="google-adsense-account" content="ca-pub-7363278953620379" />');
    expect(block).toContain('adsbygoogle.js?client=ca-pub-7363278953620379');
  });
});

describe('Vercel Analytics 경로 정리', () => {
  it('해시 라우트를 페이지 경로·템플릿으로 바꾼다', () => {
    expect(analyticsPath(parseHash(''))).toBe('/');
    expect(analyticsPath(parseHash('#/guru/warren-buffett'))).toBe('/guru/warren-buffett');
    expect(analyticsRoute(parseHash('#/guru/warren-buffett'))).toBe('/guru/[id]');
    expect(analyticsRoute(parseHash('#/guru/a/stock/NVDA'))).toBe('/guru/[id]/stock/[ticker]');
    expect(analyticsRoute(parseHash('#/stock/NVDA'))).toBe('/stock/[ticker]');
    expect(analyticsRoute(parseHash('#/search?q=NVDA'))).toBe('/search');
    expect(analyticsRoute(parseHash('#/mbti/result'))).toBe('/mbti/result');
    expect(analyticsRoute(parseHash('#/'))).toBe('/');
  });
  it('전송 URL: 해시 경로를 실제 경로로, 해시 쿼리는 버리고 utm 은 유지', () => {
    expect(toAnalyticsUrl('https://13farcade.com/?utm_source=x#/guru/a?tab=1')).toBe('https://13farcade.com/guru/a?utm_source=x');
    expect(toAnalyticsUrl('https://13farcade.com/#/')).toBe('https://13farcade.com/');
    expect(toAnalyticsUrl('https://13farcade.com/')).toBe('https://13farcade.com/');
    expect(toAnalyticsUrl('not a url')).toBe('not a url');
    expect(beforeSendAnalytics({ type: 'pageview', url: 'https://13farcade.com/#/guide' })).toEqual({ type: 'pageview', url: 'https://13farcade.com/guide' });
  });
  it('App 루트에 <Analytics /> 가 붙어 있다', () => {
    const app = read('src/App.jsx');
    expect(app).toContain('from "@vercel/analytics/react"');
    expect(app).toMatch(/<Analytics\b/);
  });
});

// @vitest-environment jsdom
// v16: 로컬 워치리스트 · 종목/워치리스트 맞춤 알림 · SQL 마이그레이션(PGlite) · 내 포트폴리오 건강검진 · 구루 상세 리텐션 액션
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import {
  WATCHLIST_KEY,
  MAX_WATCH_TICKERS,
  MAX_WATCH_GURUS,
  readWatchlist,
  toggleWatchTicker,
  toggleWatchGuru,
  saveWatchTickers,
} from '../src/lib/watchlist.js';
import { WatchlistButton } from '../src/components/WatchlistButton.jsx';
import { WatchlistStrip } from '../src/components/WatchlistStrip.jsx';
import {
  sanitizeAlertTickers,
  buildSubscriberRow,
  subscribeAlert,
  ALERT_MESSAGES,
} from '../src/lib/alerts.js';
import { AlertSignup } from '../src/components/AlertSignup.jsx';
import { analyzePortfolioHealth } from '../src/lib/portfolioHealth.js';
import { GuruMatchView } from '../src/components/GuruMatchView.jsx';
import { GuruDetailV4 } from '../src/components/GuruDetailV4.jsx';
import { finalizeDataset } from '../src/lib/datasetCore.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function buildHealthDataset() {
  const g = (id, nameKr, extra = {}) => ({
    id,
    nameKr,
    nameEn: id,
    firmName: `${nameKr} 운용`,
    category: 'guru',
    mbtiType: 'FCVS',
    periodOfReport: '2026-09-30',
    quarter: '2026-Q3',
    filingDate: '2026-11-14',
    portfolioValueUsd: 5e10,
    top5Weight: 62,
    isStale: false,
    ...extra,
  });
  const h = (guruId, ticker, weight, kind = 'hold', extra = {}) => ({
    guruId,
    ticker,
    companyName: ticker,
    weight,
    valueUsd: weight * 1e8,
    reportedPrice: 100,
    kind,
    pct: kind === 'add' || kind === 'reduce' ? 15 : null,
    positionType: 'STOCK',
    source: 'sec',
    syncedAt: '2026-11-14T00:00:00Z',
    ...extra,
  });

  const gurus = [
    g('warren-buffett', '워런 버핏'),
    g('bill-ackman', '빌 애크먼'),
    g('stanley-druckenmiller', '스탠리 드러켄밀러'),
    g('howard-marks', '하워드 막스'),
    g('nps', '국민연금', { category: 'institution' }),
    g('citadel', '시타델', { isBroad: true }),
  ];

  const holdings = [
    // NVDA: 3명 매수(hot_buy), 보고가 150
    h('warren-buffett', 'NVDA', 12, 'new', { reportedPrice: 150 }),
    h('bill-ackman', 'NVDA', 8, 'add', { reportedPrice: 150 }),
    h('stanley-druckenmiller', 'NVDA', 10, 'new', { reportedPrice: 150 }),
    // AAPL: 매도 3명 > 매수 1명 (sell_warning)
    h('warren-buffett', 'AAPL', 20, 'reduce', { reportedPrice: 220 }),
    h('bill-ackman', 'AAPL', 0, 'sell', { reportedPrice: 220 }),
    h('stanley-druckenmiller', 'AAPL', 5, 'reduce', { reportedPrice: 220 }),
    h('howard-marks', 'AAPL', 4, 'add', { reportedPrice: 220 }),
    // MSFT: 매수 1, 매도 1 (mixed)
    h('warren-buffett', 'MSFT', 10, 'add', { reportedPrice: 400 }),
    h('howard-marks', 'MSFT', 6, 'reduce', { reportedPrice: 400 }),
    // KO: 매수 1, 매도 0 (buy)
    h('warren-buffett', 'KO', 15, 'add', { reportedPrice: 60 }),
    // NPS: AAPL + NVDA 보유
    h('nps', 'AAPL', 9, 'hold', { reportedPrice: 220 }),
    h('nps', 'NVDA', 7, 'add', { reportedPrice: 150 }),
    // 초대형 퀀트는 제외되어야 함
    h('citadel', 'TSLA', 30, 'sell'),
  ];

  return finalizeDataset({ gurus, holdings }, 'live');
}

// ── 1. 로컬 워치리스트 & 컴포넌트 ──────────────────────────────
describe('로컬 워치리스트 (watchlist.js · WatchlistButton · WatchlistStrip)', () => {
  it('티커·구루 저장/토글 및 최대 한도(종목 20 · 구루 12)를 지킨다', () => {
    expect(readWatchlist()).toEqual({ tickers: [], gurus: [] });

    toggleWatchTicker('nvda');
    toggleWatchTicker('brk-b');
    toggleWatchGuru('Warren-Buffett');
    expect(readWatchlist()).toEqual({ tickers: ['NVDA', 'BRK.B'], gurus: ['warren-buffett'] });

    // 중복 해제
    toggleWatchTicker('NVDA');
    expect(readWatchlist().tickers).toEqual(['BRK.B']);

    // 최대 20 티커 제한
    const many = Array.from({ length: 25 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
    saveWatchTickers(many);
    expect(readWatchlist().tickers).toHaveLength(MAX_WATCH_TICKERS);
    expect(readWatchlist().gurus).toEqual(['warren-buffett']); // 기존 구루 보존
    toggleWatchTicker('EXTRA');
    expect(readWatchlist().tickers).toHaveLength(MAX_WATCH_TICKERS);

    // 최대 12 구루 제한
    for (let i = 1; i <= 15; i += 1) toggleWatchGuru(`guru-${i}`);
    expect(readWatchlist().gurus).toHaveLength(MAX_WATCH_GURUS);
  });

  it('localStorage 접근이 차단되거나 JSON이 깨져도 크래시하지 않는다', () => {
    window.localStorage.setItem(WATCHLIST_KEY, '{broken json');
    expect(readWatchlist()).toEqual({ tickers: [], gurus: [] });

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => readWatchlist()).not.toThrow();
    expect(readWatchlist()).toEqual({ tickers: [], gurus: [] });
    expect(() => toggleWatchTicker('NVDA')).not.toThrow();
  });

  it('WatchlistButton 두 인스턴스가 arcade:watchlistchange 이벤트로 동기화된다', () => {
    render(
      <div>
        <WatchlistButton kind="ticker" id="NVDA" label="엔비디아" />
        <WatchlistButton kind="ticker" id="NVDA" label="엔비디아" compact />
      </div>,
    );
    const buttons = screen.getAllByRole('button', { name: /관심 등록/ });
    expect(buttons).toHaveLength(2);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(buttons[0]);
    const activeButtons = screen.getAllByRole('button', { name: /관심 중/ });
    expect(activeButtons).toHaveLength(2);
    expect(activeButtons[0].getAttribute('aria-pressed')).toBe('true');
    expect(activeButtons[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('WatchlistStrip: 빈 상태 퀵핀 → 등록 상태 매수/매도·할인 배지·구루·알림 CTA·삭제', () => {
    const data = buildHealthDataset();
    const prices = {
      status: 'ready',
      prices: { NVDA: { p: 120, p1y: 100, r1y: 20, d1: 1.5 } },
    };

    render(<WatchlistStrip data={data} prices={prices} />);
    expect(screen.getByTestId('watchlist-strip-empty')).toBeTruthy();

    // 빈 상태 퀵핀 버튼 6종 확인 후 NVDA 클릭
    for (const t of ['NVDA', 'AAPL', 'TSLA', 'MSFT']) {
      expect(screen.getByTestId(`quick-pin-ticker-${t}`)).toBeTruthy();
    }
    expect(screen.getByTestId('quick-pin-guru-warren-buffett')).toBeTruthy();
    expect(screen.getByTestId('quick-pin-guru-nps')).toBeTruthy();

    fireEvent.click(screen.getByTestId('quick-pin-ticker-NVDA'));
    expect(screen.getByTestId('watchlist-strip')).toBeTruthy();

    // 삭제하면 다시 빈 상태로 돌아오고, 거기서 구루 퀵핀도 테스트
    fireEvent.click(screen.getByLabelText('NVDA 관심 해제'));
    expect(screen.getByTestId('watchlist-strip-empty')).toBeTruthy();
    fireEvent.click(screen.getByTestId('quick-pin-guru-warren-buffett'));
    act(() => {
      toggleWatchTicker('NVDA');
    });

    const tickerCard = screen.getByTestId('watchlist-ticker-NVDA');
    expect(tickerCard.textContent).toContain('매수 4');
    expect(tickerCard.textContent).toContain('매도 0');
    expect(tickerCard.textContent).toContain('$120.00');
    expect(tickerCard.textContent).toContain('보고가 대비 -20.0%');

    const guruCard = screen.getByTestId('watchlist-guru-warren-buffett');
    expect(guruCard.textContent).toContain('워런 버핏');
    expect(guruCard.textContent).toContain('2026년 3분기');
    expect(guruCard.textContent).toContain('추가 KO');

    // 빠른 알림 CTA 열기
    fireEvent.click(screen.getByTestId('watchlist-alert-cta'));
    expect(screen.getByTestId('watchlist-inline-alert')).toBeTruthy();
    expect(screen.getByText('내 관심 종목(1개) 13F 변동 알림 받기')).toBeTruthy();

    // 삭제하면 다시 빈 상태로
    fireEvent.click(screen.getByLabelText('NVDA 관심 해제'));
    fireEvent.click(screen.getByLabelText('워런 버핏 관심 해제'));
    expect(screen.getByTestId('watchlist-strip-empty')).toBeTruthy();
  });
});

// ── 2. 종목·워치리스트 맞춤 알림 & 폴백 ───────────────────────
describe('종목/워치리스트 맞춤 알림 (alerts.js · AlertSignup)', () => {
  it('sanitizeAlertTickers: 대문자 정규화·검증·중복 제거·최대 20개', () => {
    expect(sanitizeAlertTickers([' nvda ', 'NVDA', 'brk-b', 'brk.b', '<bad>', '123', 'a'.repeat(13)])).toEqual([
      'NVDA',
      'BRK-B',
      'BRK.B',
    ]);
    const list = Array.from({ length: 24 }, (_, i) => `st${i}`);
    expect(sanitizeAlertTickers(list)).toHaveLength(20);
    expect(sanitizeAlertTickers(null)).toEqual([]);
  });

  it('buildSubscriberRow: 기존 home/guru 모양을 100% 보존하고, tickers는 비어 있지 않을 때만 포함한다', () => {
    expect(buildSubscriberRow({ email: 'A@B.com', sourcePage: 'home' })).toEqual({
      email: 'a@b.com',
      source_page: 'home',
      guru_id: null,
    });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'stock', tickers: ['nvda', 'NVDA'] })).toEqual({
      email: 'a@b.com',
      source_page: 'stock',
      guru_id: null,
      tickers: ['NVDA'],
    });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'watchlist', tickers: [] })).toEqual({
      email: 'a@b.com',
      source_page: 'watchlist',
      guru_id: null,
    });
    expect(buildSubscriberRow({ email: 'a@b.com', sourcePage: 'unknown' })).toEqual({
      email: 'a@b.com',
      source_page: 'home',
      guru_id: null,
    });
  });

  it('v16 마이그레이션 전 DB 오류(42501 / 23514 / PGRST204) 시 attribution을 유지하며 호환 행으로 재시도한다', async () => {
    for (const code of ['42501', '23514', 'PGRST204', '42703']) {
      const calls = [];
      const client = {
        from: () => ({
          insert: async (row) => {
            calls.push(row);
            if ('tickers' in row || row.source_page === 'stock' || row.source_page === 'watchlist') {
              return { error: { code, message: `simulated ${code}` } };
            }
            return { error: null };
          },
        }),
      };
      const res = await subscribeAlert({
        client,
        email: 'user@example.com',
        sourcePage: 'stock',
        tickers: ['NVDA', 'AAPL'],
        attribution: { utm_source: 'x', utm_campaign: 'radar' },
      });
      expect(res.status, code).toBe('success');
      expect(calls).toHaveLength(2);
      expect(calls[0]).toEqual({
        email: 'user@example.com',
        source_page: 'stock',
        guru_id: null,
        tickers: ['NVDA', 'AAPL'],
        utm_source: 'x',
        utm_campaign: 'radar',
      });
      expect(calls[1]).toEqual({
        email: 'user@example.com',
        source_page: 'home',
        guru_id: null,
        utm_source: 'x',
        utm_campaign: 'radar',
      });
    }
  });

  it('AlertSignup: sourcePage="stock" 에서 종목명·티커 맞춤 제목·배지 칩을 표시하고 tickers를 전송한다', async () => {
    const inserted = [];
    const client = {
      from: () => ({
        insert: async (row) => {
          inserted.push(row);
          return { error: null };
        },
      }),
    };
    render(<AlertSignup client={client} sourcePage="stock" ticker="NVDA" stockName="엔비디아" readAttribution={() => ({})} />);
    expect(screen.getByText('엔비디아(NVDA) 거장 매매 변동 시 메일 받기')).toBeTruthy();
    expect(screen.getByTestId('alert-ticker-chips').textContent).toContain('NVDA');

    fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'nvda@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
    await waitFor(() => expect(screen.getByText(ALERT_MESSAGES.success)).toBeTruthy());
    expect(inserted[0]).toEqual({
      email: 'nvda@example.com',
      source_page: 'stock',
      guru_id: null,
      tickers: ['NVDA'],
    });
  });
});

// ── 3. Supabase 마이그레이션 PGlite 검증 ───────────────────────
describe('20261219010000_v16_ticker_alerts.sql 마이그레이션 (PGlite)', () => {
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
    await db.exec(read('supabase/migrations/20261218000000_alert_attribution_v12.sql'));
    await db.exec("INSERT INTO public.alert_subscribers (email) VALUES ('legacy@example.com')");

    const v16Sql = read('supabase/migrations/20261219010000_v16_ticker_alerts.sql');
    await db.exec(v16Sql);
    await db.exec(v16Sql); // 재실행 안전(idempotency)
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

  it('재실행 안전하고 anon INSERT (tickers + source_page=stock/watchlist) 및 최대 20개 제약을 검증한다', async () => {
    const db = await setup();

    // 기존 행은 빈 배열 기본값
    const prev = await db.query("SELECT tickers FROM public.alert_subscribers WHERE email = 'legacy@example.com'");
    expect(prev.rows[0].tickers).toEqual([]);

    // anon 은 stock / watchlist + tickers INSERT 가능
    await asRole(
      db,
      'anon',
      "INSERT INTO public.alert_subscribers (email, source_page, tickers) VALUES ('s@example.com', 'stock', ARRAY['NVDA'])",
    );
    await asRole(
      db,
      'authenticated',
      "INSERT INTO public.alert_subscribers (email, source_page, tickers) VALUES ('w@example.com', 'watchlist', ARRAY['NVDA', 'AAPL'])",
    );

    // SELECT 는 여전히 차단됨
    await expect(asRole(db, 'anon', 'SELECT tickers FROM public.alert_subscribers')).rejects.toThrow(/permission denied/);

    // 21개 이상 티커 거부
    const twentyOne = Array.from({ length: 21 }, (_, i) => `'T${i}'`).join(',');
    await expect(
      asRole(db, 'anon', `INSERT INTO public.alert_subscribers (email, source_page, tickers) VALUES ('max@example.com', 'watchlist', ARRAY[${twentyOne}])`),
    ).rejects.toThrow(/alert_subscribers_tickers_limit/);

    // 허용되지 않은 source_page 거부
    await expect(
      asRole(db, 'anon', "INSERT INTO public.alert_subscribers (email, source_page) VALUES ('bad@example.com', 'admin')"),
    ).rejects.toThrow(/alert_subscribers_source_page_check/);

    const saved = await db.query("SELECT email, source_page, tickers FROM public.alert_subscribers WHERE email IN ('s@example.com', 'w@example.com') ORDER BY email");
    expect(saved.rows).toEqual([
      { email: 's@example.com', source_page: 'stock', tickers: ['NVDA'] },
      { email: 'w@example.com', source_page: 'watchlist', tickers: ['NVDA', 'AAPL'] },
    ]);
    await db.close();
  }, 60000);
});

// ── 4. Feature ⑩ 포트폴리오 건강검진 & UI 통합 ─────────────────
describe('내 포트폴리오 건강검진 (portfolioHealth.js · GuruMatchView · GuruDetailV4)', () => {
  it('analyzePortfolioHealth: 컨센서스 온도계·매도 경고·할인율·NPS 겹침·섹터 균형을 계산한다', () => {
    const data = buildHealthDataset();
    const picks = [
      { ticker: 'NVDA', level: 'high' },
      { ticker: 'AAPL', level: 'mid' },
      { ticker: 'MSFT', level: 'low' },
      { ticker: 'ZZZZ', level: 'low' },
    ];
    const prices = { prices: { NVDA: { p: 120 }, AAPL: { p: 250 } } };
    const h = analyzePortfolioHealth(data, picks, prices);

    const byKey = Object.fromEntries(h.items.map((x) => [x.key, x]));
    expect(byKey.NVDA.status).toBe('hot_buy');
    expect(byKey.NVDA.buyCount).toBe(3);
    expect(byKey.NVDA.discountPct).toBe(-20);

    expect(byKey.AAPL.status).toBe('sell_warning');
    expect(byKey.AAPL.sellCount).toBe(3);
    expect(byKey.AAPL.buyCount).toBe(1);
    expect(byKey.AAPL.discountPct).toBeNull(); // 현재가(250) > 보고가(220)

    expect(byKey.MSFT.status).toBe('mixed');
    expect(byKey.ZZZZ.status).toBe('no_holders');

    // 매도 경고 목록
    expect(h.warnings.map((w) => w.key)).toEqual(['AAPL']);

    // 국민연금(NPS) 겹침 (겹침 큰 순 정렬)
    expect(h.npsMatch.hasNpsData).toBe(true);
    expect(h.npsMatch.sharedTickers).toEqual(['AAPL', 'NVDA']);
    expect(h.npsMatch.overlapPct).toBeGreaterThan(0);

    // 섹터 비교 & 진단 피드백
    expect(h.sectorBreakdown[0].sector).toBe('정보기술');
    expect(h.sectorBreakdown[0].userPct).toBeGreaterThan(60);
    expect(h.feedback.some((line) => line.includes('정보기술'))).toBe(true);
    expect(h.feedback.some((line) => line.includes('국민연금'))).toBe(true);
  });

  it('GuruMatchView: 워치리스트 불러오기/저장 + 건강검진 패널 + 맞춤 알림을 렌더링한다', () => {
    const data = buildHealthDataset();
    saveWatchTickers(['NVDA', 'AAPL']);

    render(<GuruMatchView data={data} prices={{ prices: { NVDA: { p: 120 } } }} />);
    const loadBtn = screen.getByTestId('match-load-watchlist');
    fireEvent.click(loadBtn);

    expect(screen.getByTestId('match-results')).toBeTruthy();
    expect(screen.getByTestId('portfolio-health-panel')).toBeTruthy();
    expect(screen.getByTestId('health-warnings').textContent).toContain('애플');
    expect(screen.getByTestId('health-nps').textContent).toContain('국민연금(NPS)');
    expect(screen.getByTestId('health-thermometer').textContent).toContain('보고가 대비 -20.0%');
    expect(screen.getByTestId('alert-signup').textContent).toContain('내 관심 종목(2개) 13F 변동 알림 받기');

    // 결과에서 워치리스트 저장 버튼 동작
    fireEvent.click(screen.getByTestId('match-save-watchlist'));
    expect(screen.getByTestId('match-save-watchlist').textContent).toContain('워치리스트에 저장됨');
  });

  it('GuruDetailV4: 히어로 액션 스트립에 관심 등록 버튼과 VS 대결 링크를 렌더링한다', () => {
    const data = buildHealthDataset();
    render(<GuruDetailV4 data={data} guruId="warren-buffett" />);

    const watchBtn = screen.getByTestId('watchlist-btn-guru-warren-buffett');
    expect(watchBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(watchBtn);
    expect(watchBtn.getAttribute('aria-pressed')).toBe('true');

    const vsLink = screen.getByTestId('guru-vs-link');
    expect(vsLink.getAttribute('href')).toBe('/vs/warren-buffett-vs-cathie-wood');
  });
});

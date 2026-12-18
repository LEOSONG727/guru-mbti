// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, renderHook } from '@testing-library/react';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { Icon } from '../src/components/ui.jsx';
import { buildCompactSnapshot, expandCompactSnapshot, finalizeDataset } from '../src/lib/datasetCore.js';
import { fetchSnapshotDataset, fetchStaticSnapshot } from '../src/lib/dataSource.js';
import { mapGuruRow, mapHoldingRow, latestSnapshotOnly } from '../src/lib/consensus.js';
import { useDocumentMeta } from '../src/lib/useDocumentMeta.js';
import { parseRoute } from '../src/lib/router.js';

const seoOverride = vi.hoisted(() => ({ current: null }));
vi.mock('../src/lib/seo.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    routeMeta: (route, data) => (seoOverride.current ? seoOverride.current(route, data) : actual.routeMeta(route, data)),
  };
});

afterEach(() => {
  cleanup();
  seoOverride.current = null;
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

describe('ErrorBoundary', () => {
  it('자식 렌더링 오류 시 한국어 안내 UI를 보여주고 resetKey 변경 시 복구한다', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onHome = vi.fn();
    function Bomb({ explode }) {
      if (explode) throw new Error('boom');
      return <div data-testid="ok">정상 화면</div>;
    }

    const { rerender } = render(
      <ErrorBoundary resetKey="/guru/a" onHome={onHome}>
        <Bomb explode />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('화면을 불러오는 중 문제가 생겼어요')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    expect(onHome).toHaveBeenCalledTimes(1);

    // onHome 후 다시 에러가 발생한 상태에서 resetKey(경로)가 바뀌면 복구
    rerender(
      <ErrorBoundary resetKey="/guru/a" onHome={onHome}>
        <Bomb explode />
      </ErrorBoundary>,
    );
    expect(screen.getByText('화면을 불러오는 중 문제가 생겼어요')).toBeTruthy();

    rerender(
      <ErrorBoundary resetKey="/guru/b" onHome={onHome}>
        <Bomb explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('ok').textContent).toBe('정상 화면');
    errSpy.mockRestore();
  });

  it('새로고침 버튼을 누르면 window.location.reload() 를 호출한다', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...origLocation, reload },
    });

    function Crash() {
      throw new Error('chunk load failed');
    }

    render(
      <ErrorBoundary resetKey="/x">
        <Crash />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }));
    expect(reload).toHaveBeenCalledTimes(1);

    Object.defineProperty(window, 'location', { configurable: true, value: origLocation });
    errSpy.mockRestore();
  });
});

describe('compact v2 스냅샷 압축 및 복원', () => {
  const seoFixture = JSON.parse(read('tests/fixtures/seo/snapshot.json'));

  it('SEC 보유 구루만 남기고 반복 필드를 추출해 바이트를 줄이며 finalizeDataset 결과가 동일하다', () => {
    const v1 = {
      version: 1,
      builtAt: '2026-12-15T00:27:30Z',
      lastRun: { finished_at: '2026-12-15T00:27:23.465+00:00', quarter: '2026-Q3' },
      gurus: [
        {
          id: 'warren-buffett',
          name_en: 'Warren Buffett',
          name_kr: '워런 버핏',
          firm_name: 'Berkshire Hathaway',
          category: 'guru',
          quarter: '2026-Q3',
          period_of_report: '2026-09-30',
          filing_url: 'https://www.sec.gov/Archives/edgar/data/1067983/000095012325008342/44376.xml',
          is_stale: false,
        },
        {
          id: 'legacy-no-sec',
          name_en: 'Legacy Guru',
          name_kr: '레거시 구루',
          firm_name: 'Old Fund',
          category: 'guru',
          quarter: '2024-Q1',
          is_stale: true,
        },
      ],
      holdingCols: [
        'guru_id',
        'ticker',
        'company_name',
        'weight',
        'shares_held',
        'value_usd',
        'quarter',
        'synced_at',
        'period_of_report',
        'filing_url',
        'source',
        'buying_streak',
      ],
      holdings: [
        ['warren-buffett', 'AAPL', 'Apple Inc', 22.1, 300000000, 67000000000, '2026-Q3', '2026-12-15T00:18:54Z', '2026-09-30', 'https://www.sec.gov/Archives/edgar/data/1067983/000095012325008342/44376.xml', 'sec', null],
        ['warren-buffett', 'KO', 'Coca-Cola Co', 9.0, 400000000, 27000000000, '2026-Q3', '2026-12-15T00:18:54Z', '2026-09-30', 'https://www.sec.gov/Archives/edgar/data/1067983/000095012325008342/44376.xml', 'sec', null],
        ['warren-buffett', 'NVDA', 'Nvidia Corp', 1.0, 10000000, 3000000000, '2026-Q3', '2026-12-15T00:18:54Z', '2026-09-30', 'https://www.sec.gov/Archives/edgar/data/1067983/000095012325008342/override.xml', 'sec', 2],
      ],
    };

    const compact = buildCompactSnapshot(v1);
    expect(compact.version).toBe(2);
    expect(compact.gurus.map((g) => g.id)).toEqual(['warren-buffett']);
    expect(compact.holdingCols).not.toContain('filing_url');
    expect(compact.holdingCols).not.toContain('synced_at');
    expect(compact.holdingCols).not.toContain('source');
    expect(compact.holdingCols).not.toContain('quarter');
    expect(compact.holdingCols).not.toContain('period_of_report');
    expect(compact.guruDefaults['warren-buffett']).toEqual({ synced_at: '2026-12-15T00:18:54Z', source: 'sec' });
    expect(compact.holdingOverrides).toEqual({
      2: { filing_url: 'https://www.sec.gov/Archives/edgar/data/1067983/000095012325008342/override.xml' },
    });

    const enc = new TextEncoder();
    const v1Bytes = enc.encode(JSON.stringify(v1)).length;
    const v2Bytes = enc.encode(JSON.stringify(compact)).length;
    expect(v2Bytes).toBeLessThan(v1Bytes);

    const expV1 = expandCompactSnapshot(v1);
    const expV2 = expandCompactSnapshot(compact);
    expect(expV2.holdings).toEqual(expV1.holdings);

    const ds1 = finalizeDataset(
      { gurus: expV1.gurus.map(mapGuruRow), holdings: latestSnapshotOnly(expV1.holdings.map(mapHoldingRow)), lastSyncedAt: expV1.lastSyncedAt },
      'live',
    );
    const ds2 = finalizeDataset(
      { gurus: expV2.gurus.map(mapGuruRow), holdings: latestSnapshotOnly(expV2.holdings.map(mapHoldingRow)), lastSyncedAt: expV2.lastSyncedAt },
      'live',
    );
    expect(ds2.gurus).toEqual(ds1.gurus);
    expect(ds2.holdings).toEqual(ds1.holdings);
    expect(ds2.stocks).toEqual(ds1.stocks);
    expect(ds2.consensusStocks).toEqual(ds1.consensusStocks);
    expect(ds2.consensusStocksWithBroad).toEqual(ds1.consensusStocksWithBroad);
    expect(ds2.quarter).toBe(ds1.quarter);
    expect(ds2.latestPeriod).toBe(ds1.latestPeriod);
  });

  it('SEO fixture 왕복 시 보유 없는 구루를 제외하고 바이트가 감소한다', () => {
    const enc = new TextEncoder();
    const compact = buildCompactSnapshot(seoFixture);
    expect(compact.gurus.map((g) => g.id)).not.toContain('no-holdings');
    expect(compact.gurus).toHaveLength(4);
    expect(enc.encode(JSON.stringify(compact)).length).toBeLessThan(enc.encode(JSON.stringify(seoFixture)).length);

    const exp1 = expandCompactSnapshot(seoFixture);
    const exp2 = expandCompactSnapshot(compact);
    expect(exp2.holdings).toEqual(exp1.holdings);
  });

  it('fetchSnapshotDataset 과 fetchStaticSnapshot 모두 compact v2 스냅샷을 읽는다', async () => {
    const compact = buildCompactSnapshot(seoFixture);
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: { payload: compact }, error: null }),
    };
    const dbSnap = await fetchSnapshotDataset({ from: () => chain });
    expect(dbSnap.gurus).toHaveLength(4);
    expect(dbSnap.holdings.length).toBeGreaterThan(0);

    const okFetch = vi.fn(async () => ({ ok: true, json: async () => compact }));
    const staticSnap = await fetchStaticSnapshot(okFetch);
    expect(okFetch).toHaveBeenCalledWith('/data/snapshot.json');
    expect(staticSnap.gurus).toHaveLength(4);
    expect(staticSnap.holdings).toEqual(dbSnap.holdings);

    const failFetch = vi.fn(async () => ({ ok: false, status: 404 }));
    expect(await fetchStaticSnapshot(failFetch)).toBeNull();
    const htmlFetch = vi.fn(async () => ({ ok: true, json: async () => { throw new SyntaxError('Unexpected token <'); } }));
    expect(await fetchStaticSnapshot(htmlFetch)).toBeNull();
  });
});

describe('지연 consensusStocksWithBroad getter', () => {
  it('enumerable/configurable getter 로 정의되고 최초 접근 시 계산 후 메모이제이션된다', () => {
    const data = finalizeDataset(
      {
        gurus: [
          mapGuruRow({ id: 'warren-buffett', name_en: 'Warren Buffett', name_kr: '워런 버핏', category: 'guru' }),
          mapGuruRow({ id: 'citadel', name_en: 'Citadel Advisors', name_kr: '시타델 (켄 그리핀)', category: 'guru' }),
        ],
        holdings: [
          mapHoldingRow({ guru_id: 'warren-buffett', ticker: 'AAPL', company_name: 'Apple', weight: 20, change_code: 'HOLD', source: 'sec' }),
          mapHoldingRow({ guru_id: 'citadel', ticker: 'NVDA', company_name: 'Nvidia', weight: 3, change_code: 'NEW', source: 'sec' }),
        ],
      },
      'live',
    );

    const desc = Object.getOwnPropertyDescriptor(data, 'consensusStocksWithBroad');
    expect(desc.enumerable).toBe(true);
    expect(desc.configurable).toBe(true);
    expect(typeof desc.get).toBe('function');

    expect(data.consensusStocks.find((s) => s.ticker === 'NVDA')).toBeUndefined();
    const first = data.consensusStocksWithBroad;
    const second = data.consensusStocksWithBroad;
    expect(first).toBe(second);
    expect(first.find((s) => s.ticker === 'NVDA')?.newCount).toBe(1);
  });
});

describe('useDocumentMeta 이미지 변경 감지', () => {
  beforeEach(() => {
    document.head.innerHTML = '<title>init</title><meta name="description" content="init">';
  });

  it('제목·설명이 같고 meta.image 만 바뀌어도 og:image 와 twitter:image 를 갱신한다', () => {
    let img = 'https://13farcade.com/og/first.png';
    seoOverride.current = () => ({
      title: '고정 제목',
      description: '고정 설명',
      path: '/season',
      index: true,
      image: img,
    });

    const route = parseRoute('/season');
    const data = { status: 'ready' };
    const { rerender } = renderHook(({ r, d }) => useDocumentMeta(r, d), {
      initialProps: { r: route, d: data },
    });

    expect(document.head.querySelector('meta[property="og:image"]').getAttribute('content')).toBe('https://13farcade.com/og/first.png');
    expect(document.head.querySelector('meta[name="twitter:image"]').getAttribute('content')).toBe('https://13farcade.com/og/first.png');

    img = 'https://13farcade.com/og/second.png';
    rerender({ r: { ...route }, d: { ...data } });

    expect(document.head.querySelector('meta[property="og:image"]').getAttribute('content')).toBe('https://13farcade.com/og/second.png');
    expect(document.head.querySelector('meta[property="og:image:secure_url"]').getAttribute('content')).toBe('https://13farcade.com/og/second.png');
    expect(document.head.querySelector('meta[name="twitter:image"]').getAttribute('content')).toBe('https://13farcade.com/og/second.png');
  });
});

describe('vercel.json 보안 헤더 및 /data/ 라우팅', () => {
  const vercel = JSON.parse(read('vercel.json'));

  it('SPA fallback rewrite 에서 assets/ 와 data/ 를 제외한다', () => {
    expect(vercel.rewrites.at(-1)).toEqual({
      source: '/((?!assets/|data/).*)',
      destination: '/app.html',
    });
  });

  it('전역 보안 헤더와 /data/ 캐시 헤더를 포함한다', () => {
    const globalRule = vercel.headers.find((h) => h.source === '/(.*)');
    expect(globalRule).toBeTruthy();
    const map = Object.fromEntries(globalRule.headers.map((h) => [h.key, h.value]));
    expect(map['X-Content-Type-Options']).toBe('nosniff');
    expect(map['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(map['X-Frame-Options']).toBe('DENY');
    expect(map['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()');

    const dataRule = vercel.headers.find((h) => h.source === '/data/(.*)');
    expect(dataRule).toBeTruthy();
    expect(dataRule.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    });
  });
});

describe('번들 최적화 가드 (ui.jsx named import · App.jsx lazy/safeStorage)', () => {
  it('ui.jsx 는 lucide-react 네임스페이스 import 없이 아이콘을 렌더링한다', () => {
    const src = read('src/components/ui.jsx');
    expect(src).not.toContain('import * as Icons');
    const { container } = render(
      <>
        <Icon name="shield-check" />
        <Icon name="non-existent-icon" />
      </>,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });

  it('App.jsx 는 ErrorBoundary 와 safeStorage 를 사용한다', () => {
    const app = read('src/App.jsx');
    expect(app).toContain('<ErrorBoundary resetKey={route.path}');
    expect(app).toContain('safeStorage.getItem');
    expect(app).toContain('safeStorage.setItem');
    expect(app).toContain('safeStorage.removeItem');
    // raw localStorage 접근은 safeStorage 헬퍼 내부 3곳에만 존재해야 한다
    expect(app.match(/\blocalStorage\.(getItem|setItem|removeItem)\(/g) || []).toHaveLength(3);
  });
});

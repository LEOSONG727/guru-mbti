// @vitest-environment jsdom
// v32: 데이터가 '첫 렌더와 effect 사이'에 도착해도 화면이 '불러오는 중'에서 멈추지 않는다
//   /feed 처럼 화면 코드를 나중에 받는 페이지에서 스냅샷이 그 틈에 도착하면 영영 멈췄다 (휴대폰 폭 200번 중 17번).
import React, { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const payload = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures/seo/snapshot.json'), 'utf8'));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('렌더 뒤, effect 전에 받은 데이터로도 화면이 바뀐다', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://fake.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'fake');
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false); // act 는 effect 를 바로 돌려 틈이 생기지 않는다
  let arrive;
  vi.stubGlobal('fetch', () => new Promise((r) => { arrive = () => r({ ok: true, json: () => Promise.resolve(payload) }); }));
  vi.resetModules();
  const { getGuruDataset, useGuruDataset } = await import('../src/lib/dataSource.js');
  const loading = getGuruDataset(); // 앱이 먼저 받기 시작한다
  expect(arrive).toBeTypeOf('function');

  const statuses = [];
  function LateScreen() {
    const data = useGuruDataset();
    statuses.push(data.status);
    useLayoutEffect(() => arrive(), []); // 화면이 붙은 직후, useEffect 가 돌기 전에 도착
    return <p>{data.status}</p>;
  }
  const el = document.createElement('div');
  const root = createRoot(el);
  root.render(<LateScreen />);
  await loading;
  await new Promise((r) => setTimeout(r, 50));
  expect(statuses[0]).toBe('loading');
  expect(el.textContent).toBe('ready');
  root.unmount();
});

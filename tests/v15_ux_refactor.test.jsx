// @vitest-environment jsdom
// v15: WebP 초상화(<picture>) · GuruDetailV4 50건 증분 페이징 · DataromaViews 모듈 분할 · CI/패키지 정리
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const { signUpMock, fromMock } = vi.hoisted(() => ({
  signUpMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('../src/utils/supabase.js', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      signUp: signUpMock,
      signInWithPassword: vi.fn(),
      signInWithOAuth: vi.fn(),
    },
    from: fromMock,
  },
  fallbackAuth: {
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    getUser: vi.fn(() => null),
    getProfile: vi.fn(() => null),
    updateProfileMbti: vi.fn(),
  },
}));

import { LOCAL_PORTRAIT_IDS, GURU_PORTRAITS } from '../src/data/guruPortraits.js';
import { PortraitFrame } from '../src/components/Portrait.jsx';
import { GuruDetailV4 } from '../src/components/GuruDetailV4.jsx';
import { AuthScreen } from '../src/components/MbtiScreens.jsx';
import ConsensusViewDefault, { ConsensusView } from '../src/components/ConsensusView.jsx';
import StockSearchViewDefault, { StockSearchView } from '../src/components/StockSearchView.jsx';
import { LoadingBlock, DataStatusBanner, MbtiEvidence } from '../src/components/SharedViews.jsx';
import * as DataromaBarrel from '../src/components/DataromaViews.jsx';
import { finalizeDataset } from '../src/lib/datasetCore.js';

beforeEach(() => {
  signUpMock.mockReset();
  fromMock.mockReset();
});

afterEach(cleanup);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portraitDir = path.join(root, 'public', 'portraits');

function buildLargeGuruDataset(totalRows = 120) {
  const guru = {
    id: 'warren-buffett',
    nameKr: '워런 버핏',
    nameEn: 'Warren Buffett',
    firmName: 'Berkshire Hathaway',
    category: 'guru',
    mbtiType: 'FCVS',
    filingDate: '2026-11-14',
    periodOfReport: '2026-09-30',
    portfolioValueUsd: 3e11,
    prevPortfolioValueUsd: 2.9e11,
    top5Weight: 68,
    isStale: false,
    filingUrl: 'https://www.sec.gov/example',
  };
  const holdings = Array.from({ length: totalRows }, (_, i) => ({
    guruId: 'warren-buffett',
    ticker: `T${String(i + 1).padStart(3, '0')}`,
    companyName: `Company ${i + 1}`,
    weight: Number((5 - i * 0.03).toFixed(2)),
    valueUsd: (totalRows - i) * 1e7,
    prevValueUsd: (totalRows - i) * 9e6,
    kind: i < 20 ? 'new' : 'hold',
    pct: i < 20 ? 100 : null,
    positionType: 'STOCK',
    source: 'sec',
    syncedAt: '2026-11-14T00:00:00Z',
  }));
  return finalizeDataset({ gurus: [guru], holdings }, 'live');
}

describe('WebP 초상화 & PortraitFrame <picture>', () => {
  it('48개 PNG 각각에 대응하는 더 작은 WebP 파일이 존재한다', () => {
    const expectedIds = [...LOCAL_PORTRAIT_IDS, 'bonus-ranking-trophy'];
    expect(expectedIds).toHaveLength(48);
    const webpFiles = fs.readdirSync(portraitDir).filter((f) => f.endsWith('.webp')).sort();
    expect(webpFiles).toHaveLength(48);

    for (const id of expectedIds) {
      const pngPath = path.join(portraitDir, `${id}.png`);
      const webpPath = path.join(portraitDir, `${id}.webp`);
      expect(fs.existsSync(webpPath), `${id}.webp 누락`).toBe(true);
      const pngBytes = fs.statSync(pngPath).size;
      const webpBytes = fs.statSync(webpPath).size;
      expect(webpBytes, `${id}.webp(${webpBytes}) < ${id}.png(${pngBytes})`).toBeLessThan(pngBytes);
    }
  });

  it('로컬 초상화는 <picture><source type="image/webp" srcSet="...webp" /><img src="...png" /></picture> 로 렌더링된다', () => {
    const { container } = render(<PortraitFrame guru={{ id: 'citadel', nameKr: '시타델' }} size={72} />);
    const picture = container.querySelector('picture');
    expect(picture).not.toBeNull();
    const source = picture.querySelector('source');
    expect(source).not.toBeNull();
    expect(source.getAttribute('type')).toBe('image/webp');
    expect(source.getAttribute('srcset') || source.getAttribute('srcSet')).toBe('/portraits/citadel.webp');
    const img = picture.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe('/portraits/citadel.png');
    expect(img.getAttribute('alt')).toBe('시타델');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
  });

  it('외부 Commons 실사 URL은 <picture> 로 감싸지 않는다', () => {
    GURU_PORTRAITS['commons-only'] = { ...GURU_PORTRAITS['warren-buffett'] };
    try {
      const { container } = render(<PortraitFrame guru={{ id: 'commons-only', nameKr: '실사' }} size={72} />);
      expect(container.querySelector('picture')).toBeNull();
      expect(screen.getByRole('img', { name: '실사' })).toBeTruthy();
    } finally {
      delete GURU_PORTRAITS['commons-only'];
    }
  });
});

describe('GuruDetailV4 점진적 페이징 (15 → +50 → 접기)', () => {
  it('120종목: 15 → 65 → 115 → 120 → 접기로 15복귀 · 필터 변경 시 15로 초기화', () => {
    const data = buildLargeGuruDataset(120);
    render(<GuruDetailV4 data={data} guruId="warren-buffett" />);

    const countRows = () => screen.getAllByText('추이 보기').length;

    expect(countRows()).toBe(15);
    expect(screen.queryByRole('button', { name: '접기' })).toBeNull();

    // 15 -> 65
    fireEvent.click(screen.getByRole('button', { name: '더 보기 (50 / 남은 105종목)' }));
    expect(countRows()).toBe(65);
    expect(screen.getByRole('button', { name: '접기' })).toBeTruthy();

    // 65 -> 115
    fireEvent.click(screen.getByRole('button', { name: '더 보기 (50 / 남은 55종목)' }));
    expect(countRows()).toBe(115);

    // 115 -> 120
    fireEvent.click(screen.getByRole('button', { name: '더 보기 (5종목)' }));
    expect(countRows()).toBe(120);
    expect(screen.queryByRole('button', { name: /더 보기/ })).toBeNull();

    // 접기 -> 15
    fireEvent.click(screen.getByRole('button', { name: '접기' }));
    expect(countRows()).toBe(15);
    expect(screen.queryByRole('button', { name: '접기' })).toBeNull();
    expect(screen.getByRole('button', { name: '더 보기 (50 / 남은 105종목)' })).toBeTruthy();

    // 확장 상태에서 필터 탭 변경 -> 15로 초기화
    fireEvent.click(screen.getByRole('button', { name: '더 보기 (50 / 남은 105종목)' }));
    expect(countRows()).toBe(65);
    fireEvent.click(screen.getByRole('tab', { name: /신규 매수/ }));
    expect(countRows()).toBe(15);
    expect(screen.getByRole('button', { name: '더 보기 (5종목)' })).toBeTruthy();
  }, 20000);
});

describe('DataromaViews 분할 모듈 & 호환 배럴', () => {
  it('ConsensusView · StockSearchView · SharedViews · DataromaViews 배럴이 모두 정상 export 된다', () => {
    expect(ConsensusView).toBe(ConsensusViewDefault);
    expect(StockSearchView).toBe(StockSearchViewDefault);
    expect(DataromaBarrel.ConsensusView).toBe(ConsensusView);
    expect(DataromaBarrel.StockSearchView).toBe(StockSearchView);
    expect(DataromaBarrel.LoadingBlock).toBe(LoadingBlock);
    expect(DataromaBarrel.DataStatusBanner).toBe(DataStatusBanner);
    expect(DataromaBarrel.MbtiEvidence).toBe(MbtiEvidence);

    const data = buildLargeGuruDataset(5);
    const { unmount } = render(<ConsensusView data={data} savedMbti="FCVS" />);
    expect(screen.getByText(/월가 구루들이/)).toBeTruthy();
    unmount();

    render(<StockSearchView data={data} query="T001" />);
    expect(screen.getByText('T001')).toBeTruthy();
    expect(screen.getAllByText('Company 1').length).toBeGreaterThanOrEqual(1);
  });
});

describe('CI · Node 24 · package.json 의존성 정리', () => {
  it('CI 워크플로와 4개 기존 워크플로가 Node 24를 사용한다', () => {
    const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(ci).toContain('node-version: 24');
    expect(ci).toContain('npm run verify');
    for (const wf of ['sync-sec-13f.yml', 'sync-dataroma.yml', 'alert-preview.yml', 'alert-test-send.yml']) {
      const content = fs.readFileSync(path.join(root, '.github/workflows', wf), 'utf8');
      expect(content, wf).toContain('node-version: 24');
      expect(content, wf).not.toContain('node-version: 22');
    }
  });

  it('스크립트 전용 패키지는 devDependencies에만 있고 sharp는 추가되지 않았다', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    for (const dep of ['axios', 'cheerio', 'fast-xml-parser']) {
      expect(pkg.dependencies[dep]).toBeUndefined();
      expect(pkg.devDependencies[dep]).toBeTruthy();
    }
    expect(pkg.dependencies.sharp).toBeUndefined();
    expect(pkg.devDependencies.sharp).toBeUndefined();
  });
});

describe('MbtiScreens 지연 검색 & AuthScreen 안전 가입', () => {
  const theme = { surface: '#FFFFFF', accent: '#111827', textStrong: '#111827', textMute: '#6B7280' };

  it('Live13fScreen이 useDeferredValue를 사용하고 AuthScreen이 비인증 profiles 직접 update를 호출하지 않는다', async () => {
    const mbtiSrc = fs.readFileSync(path.join(root, 'src/components/MbtiScreens.jsx'), 'utf8');
    expect(mbtiSrc).toContain('useDeferredValue');
    expect(mbtiSrc).not.toMatch(/\.from\(['"]profiles['"]\)/);

    // 1) 이메일 인증 필요(session === null): 안내 문구 표시, onLogin 미호출, profiles update 미호출
    signUpMock.mockResolvedValueOnce({ data: { user: { id: 'u1', email: 'confirm@example.com' }, session: null }, error: null });
    const onLogin = vi.fn();
    const { unmount } = render(<AuthScreen onLogin={onLogin} onBack={() => {}} theme={theme} result={{ code: 'FCVS' }} />);
    fireEvent.change(screen.getByPlaceholderText('investor@domain.com'), { target: { value: 'confirm@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /무료 회원가입하고 리포트 보기/ }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('확인 메일');
    expect(onLogin).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalled();
    unmount();

    // 2) 즉시 세션 발급(session !== null): onLogin 호출, profiles 직접 update 없음
    signUpMock.mockResolvedValueOnce({
      data: { user: { id: 'u2', email: 'ready@example.com' }, session: { access_token: 'tok', user: { id: 'u2', email: 'ready@example.com' } } },
      error: null,
    });
    render(<AuthScreen onLogin={onLogin} onBack={() => {}} theme={theme} result={{ code: 'FCVS' }} />);
    fireEvent.change(screen.getByPlaceholderText('investor@domain.com'), { target: { value: 'ready@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /무료 회원가입하고 리포트 보기/ }));

    await waitFor(() => expect(onLogin).toHaveBeenCalledWith('email', expect.objectContaining({ id: 'u2', email: 'ready@example.com' })));
    expect(fromMock).not.toHaveBeenCalled();
  });
});

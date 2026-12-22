// @vitest-environment jsdom
// v19: 알림 신청을 보이는 자리로 — 상단 안내 줄 · 모바일 하단 바 · 바로가기 · 신청 후 숨김 · 배치 순서
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import {
  SUBSCRIBED_KEY,
  BAR_DISMISS_KEY,
  alertCtaCopy,
  shouldShowStickyBar,
  hasSubscribed,
  markSubscribed,
  jumpToSubscribe,
  isBarDismissed,
  dismissBar,
} from '../src/lib/alertCta.js';
import { AlertCtaStrip, AlertStickyBar } from '../src/components/AlertCta.jsx';
import { AlertSignup } from '../src/components/AlertSignup.jsx';
import { ALERT_MESSAGES } from '../src/lib/alerts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('alertCta.js (순수 함수 · 저장소)', () => {
  it('페이지별 문구: 구루·종목은 이름을 넣고, 이름이 없으면 홈 문구', () => {
    expect(alertCtaCopy({ sourcePage: 'guru', guruName: '워런 버핏' }).line).toBe('워런 버핏의 다음 매매, 월요일 아침 메일로 받아 보세요');
    expect(alertCtaCopy({ sourcePage: 'stock', stockName: '엔비디아', ticker: 'NVDA' }).line).toBe('구루가 엔비디아를 사고팔면 월요일 아침 메일로 알려 드려요');
    expect(alertCtaCopy({ sourcePage: 'stock', stockName: '애플', ticker: 'AAPL' }).line).toContain('애플을');
    expect(alertCtaCopy({ sourcePage: 'stock', ticker: 'NVDA' }).bar).toBe('NVDA 거장 매매 알림');
    expect(alertCtaCopy({ sourcePage: 'guru' }).bar).toBe('13F 새 공시 알림');
  });

  it('하단 바 표시 조건', () => {
    expect(shouldShowStickyBar({ scrollY: 0 })).toBe(false);
    expect(shouldShowStickyBar({ scrollY: 500 })).toBe(true);
    expect(shouldShowStickyBar({ scrollY: 500, formVisible: true })).toBe(false);
    expect(shouldShowStickyBar({ scrollY: 500, dismissed: true })).toBe(false);
    expect(shouldShowStickyBar({ scrollY: 500, subscribed: true })).toBe(false);
  });

  it('신청 표시·바 닫기는 저장소에 남고, 저장소 오류는 삼킨다', () => {
    const local = memStorage();
    const target = new EventTarget();
    const heard = vi.fn();
    target.addEventListener('arcade:alert-subscribed', heard);
    expect(hasSubscribed(local)).toBe(false);
    markSubscribed(local, target);
    expect(local.getItem(SUBSCRIBED_KEY)).toBe('1');
    expect(hasSubscribed(local)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);

    const session = memStorage();
    dismissBar(session);
    expect(session.getItem(BAR_DISMISS_KEY)).toBe('1');
    expect(isBarDismissed(session)).toBe(true);

    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(hasSubscribed(broken)).toBe(false);
    expect(() => markSubscribed(broken, null)).not.toThrow();
  });

  it('바로가기: 첫 신청 칸으로 스크롤하고 이메일 칸에 커서, 칸이 없으면 false', () => {
    expect(jumpToSubscribe(document)).toBe(false);
    render(<AlertSignup client={null} readAttribution={() => ({})} />);
    const section = document.getElementById('subscribe');
    section.scrollIntoView = vi.fn();
    expect(jumpToSubscribe(document)).toBe(true);
    expect(section.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('이메일 주소'));
  });
});

describe('AlertCtaStrip · AlertSignup', () => {
  it('안내 줄의 "알림 받기"를 누르면 신청 칸 이메일로 이동한다', () => {
    render(
      <>
        <AlertCtaStrip sourcePage="guru" guruName="하워드 막스" />
        <AlertSignup client={null} sourcePage="guru" guruId="howard-marks" guruName="하워드 막스" readAttribution={() => ({})} />
      </>,
    );
    expect(screen.getByTestId('alert-cta-strip').textContent).toContain('하워드 막스의 다음 매매');
    document.getElementById('subscribe').scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole('button', { name: /알림 받기/ }));
    expect(document.activeElement).toBe(screen.getByLabelText('이메일 주소'));
  });

  it('신청 칸에 무료·발송 시점·수신 거부 안내가 보이고, 미동의 제출 시 동의 칸을 강조한다', async () => {
    render(<AlertSignup client={null} readAttribution={() => ({})} />);
    const chips = screen.getByTestId('alert-value-chips').textContent;
    for (const t of ['무료', '새 공시가 나온 주', '언제든 수신 거부']) expect(chips).toContain(t);
    fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
    expect(await screen.findByText(ALERT_MESSAGES.consent)).toBeTruthy();
    expect(screen.getByRole('checkbox').closest('label').className).toContain('ring-arcade-rose');
  });

  it('신청에 성공하면 안내 줄이 사라지고, 다음 방문에도 숨긴다', async () => {
    const insert = vi.fn(async () => ({ error: null }));
    const client = { from: () => ({ insert }) };
    render(
      <>
        <AlertCtaStrip sourcePage="home" />
        <AlertSignup client={client} readAttribution={() => ({})} />
      </>,
    );
    expect(screen.getByTestId('alert-cta-strip')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
    await waitFor(() => expect(screen.queryByTestId('alert-cta-strip')).toBeNull());
    cleanup();
    render(<AlertCtaStrip sourcePage="home" />);
    expect(screen.queryByTestId('alert-cta-strip')).toBeNull();
  });

  it('중복 신청 안내를 받아도 안내 줄을 숨긴다', async () => {
    const client = { from: () => ({ insert: async () => ({ error: { code: '23505' } }) }) };
    render(<AlertSignup client={client} readAttribution={() => ({})} />);
    fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /알림 신청/ }));
    await screen.findByText(ALERT_MESSAGES.duplicate);
    expect(window.localStorage.getItem(SUBSCRIBED_KEY)).toBe('1');
  });
});

describe('AlertStickyBar (모바일 하단 바)', () => {
  function scrollTo(y) {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  }
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb();
      return 0; // 동기 실행 흉내: 다음 스크롤도 받게 0 을 돌려준다
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });

  it('맨 위에선 숨기고, 내려 읽으면 보이고, 닫으면 이번 방문 동안 숨긴다', () => {
    render(<AlertStickyBar sourcePage="stock" stockName="엔비디아" ticker="NVDA" />);
    expect(screen.queryByTestId('alert-sticky-bar')).toBeNull();
    act(() => scrollTo(600));
    expect(screen.getByTestId('alert-sticky-bar').textContent).toContain('엔비디아 거장 매매 알림');
    fireEvent.click(screen.getByRole('button', { name: '알림 바 닫기' }));
    expect(screen.queryByTestId('alert-sticky-bar')).toBeNull();
    expect(window.sessionStorage.getItem(BAR_DISMISS_KEY)).toBe('1');
  });

  it('신청 칸이 화면에 보이면 숨긴다', () => {
    render(
      <>
        <AlertStickyBar sourcePage="home" />
        <AlertSignup client={null} readAttribution={() => ({})} />
      </>,
    );
    const form = screen.getByTestId('alert-signup');
    form.getBoundingClientRect = () => ({ top: 100, bottom: 400 });
    act(() => scrollTo(900));
    expect(screen.queryByTestId('alert-sticky-bar')).toBeNull();
    form.getBoundingClientRect = () => ({ top: -900, bottom: -600 });
    act(() => scrollTo(1500));
    expect(screen.getByTestId('alert-sticky-bar')).toBeTruthy();
  });

  it('첫 화면 안내 줄이 보이는 동안에도 겹쳐 띄우지 않는다', () => {
    render(
      <>
        <AlertStickyBar sourcePage="guru" guruName="워런 버핏" />
        <AlertCtaStrip sourcePage="guru" guruName="워런 버핏" />
      </>,
    );
    const strip = screen.getByTestId('alert-cta-strip');
    strip.getBoundingClientRect = () => ({ top: 200, bottom: 300 });
    act(() => scrollTo(400));
    expect(screen.queryByTestId('alert-sticky-bar')).toBeNull();
    strip.getBoundingClientRect = () => ({ top: -300, bottom: -200 });
    act(() => scrollTo(900));
    expect(screen.getByTestId('alert-sticky-bar').textContent).toContain('워런 버핏 새 매매 알림');
  });

  it('이미 신청한 브라우저에선 띄우지 않는다', () => {
    window.localStorage.setItem(SUBSCRIBED_KEY, '1');
    render(<AlertStickyBar sourcePage="home" />);
    act(() => scrollTo(900));
    expect(screen.queryByTestId('alert-sticky-bar')).toBeNull();
  });
});

describe('배치: 신청 칸이 페이지 맨 아래가 아닌 앞쪽에 있다', () => {
  const before = (src, a, b) => src.indexOf(a) > -1 && src.indexOf(b) > -1 && src.indexOf(a) < src.indexOf(b);
  it('구루 상세: 보유 종목 표 다음, 크로스셀·광고·필독서보다 앞 + 첫 화면 안내 줄', () => {
    const src = read('src/components/GuruDetailV4.jsx');
    expect(before(src, '<AlertCtaStrip sourcePage="guru"', '{/* 2. 3줄 요약')).toBe(true);
    expect(before(src, '<AlertSignup sourcePage="guru"', 'data-testid="guru-cross-sell"')).toBe(true);
    expect(before(src, '<AlertSignup sourcePage="guru"', '<AdSlot placement="guru"')).toBe(true);
    expect(src).toContain('<AlertStickyBar sourcePage="guru"');
  });
  it('종목 상세: 보유 구루 목록 다음, 속보·크로스셀보다 앞 + 첫 화면 안내 줄', () => {
    const src = read('src/components/StockSearchView.jsx');
    expect(before(src, '<AlertCtaStrip sourcePage="stock"', '보유 구루 &amp; 이번 분기 변동')).toBe(true);
    expect(before(src, '<AlertSignup sourcePage="stock"', 'data-testid="stock-cross-sell"')).toBe(true);
    expect(src).toContain('<AlertStickyBar sourcePage="stock"');
  });
  it('홈: 긴 구루 도감보다 앞', () => {
    const src = read('src/components/GuruDex.jsx');
    const home = src.slice(src.indexOf('export function HomeView'));
    expect(before(home, '<AlertSignup sourcePage="home"', '<GuruDexGrid')).toBe(true);
  });
});

// @vitest-environment jsdom
// v11: 광고 자리 (애드핏 · 애드센스) — 설정값이 없으면 아무것도 안 그린다
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { AD_CONFIG, PROMO_CONFIG, pickAd, isValidAdfitUnit, isValidAdsenseClient, isValidAdsenseSlot, isValidXHandle } from '../src/lib/ads.js';
import { AdSlot } from '../src/components/AdSlot.jsx';

afterEach(() => {
  cleanup();
  document.head.querySelectorAll('script[data-ad-loader]').forEach((s) => s.remove());
  delete window.adsbygoogle;
});

const EMPTY = { adfit: { guru: '', stock: '' }, adsense: { client: '', slots: { guru: '', stock: '' } } };
const ADFIT = { ...EMPTY, adfit: { guru: 'DAN-AbC123xyz', stock: '' } };
const BOTH = { adfit: { guru: 'DAN-AbC123xyz', stock: 'DAN-Stock999' }, adsense: { client: 'ca-pub-1234567890123456', slots: { guru: '1234567890', stock: '' } } };

describe('광고 설정값 검사', () => {
  it('저장소 기본값은 비어 있어 광고가 안 나온다', () => {
    expect(pickAd('guru', AD_CONFIG)).toBeNull();
    expect(pickAd('stock', AD_CONFIG)).toBeNull();
  });
  it('형식 검사', () => {
    expect(isValidAdfitUnit('DAN-AbC123xyz')).toBe(true);
    expect(isValidAdfitUnit('DAN-')).toBe(false);
    expect(isValidAdfitUnit('<script>')).toBe(false);
    expect(isValidAdsenseClient('ca-pub-1234567890123456')).toBe(true);
    expect(isValidAdsenseClient('ca-pub-0000')).toBe(false);
    expect(isValidAdsenseSlot('1234567890')).toBe(true);
    expect(isValidAdsenseSlot('abc')).toBe(false);
  });
  it('애드센스가 채워진 자리는 애드센스, 아니면 애드핏', () => {
    expect(pickAd('guru', BOTH)).toEqual({ provider: 'adsense', client: 'ca-pub-1234567890123456', slot: '1234567890' });
    expect(pickAd('stock', BOTH)).toEqual({ provider: 'adfit', unit: 'DAN-Stock999' });
    expect(pickAd('unknown', BOTH)).toBeNull();
  });
});

describe('AdSlot 렌더', () => {
  it('설정값이 없으면 빈 박스도 없다', () => {
    const { container } = render(<AdSlot placement="guru" config={EMPTY} promo={{ x: { handle: "" } }} />);
    expect(container.innerHTML).toBe('');
  });
  it('애드핏: 광고 표시 + kakao_ad_area 와 스크립트를 넣는다', () => {
    const { getByTestId } = render(<AdSlot placement="guru" pageKey="warren-buffett" config={ADFIT} />);
    const slot = getByTestId('ad-slot-guru');
    expect(slot.textContent).toContain('광고');
    const ins = slot.querySelector('ins.kakao_ad_area');
    expect(ins.getAttribute('data-ad-unit')).toBe('DAN-AbC123xyz');
    expect(slot.querySelector('script[data-ad-loader="adfit"]').src).toBe('https://t1.daumcdn.net/kas/static/ba.min.js');
  });
  it('애드센스: 스크립트는 한 번만, 광고 요청 push', () => {
    render(<AdSlot placement="guru" config={BOTH} />);
    render(<AdSlot placement="guru" pageKey="x" config={BOTH} />);
    expect(document.head.querySelectorAll('script[data-ad-loader="adsense"]').length).toBe(1);
    expect(document.head.querySelector('script[data-ad-loader="adsense"]').src).toContain('client=ca-pub-1234567890123456');
    expect(window.adsbygoogle.length).toBe(2);
    expect(document.querySelector('ins.adsbygoogle').getAttribute('data-ad-slot')).toBe('1234567890');
  });
});

describe('v11 X 홍보 배너 (광고 코드 없을 때)', () => {
  it('기본 설정: 광고 코드는 비어 있고 @13FArcade 배너가 나온다', () => {
    expect(PROMO_CONFIG.x.handle).toBe('13FArcade');
    render(<AdSlot placement="guru" />);
    expect(screen.getByTestId('promo-x-follow').getAttribute('href')).toBe('https://x.com/13FArcade');
  });

  it('핸들도 비어 있으면 아무것도 그리지 않는다', () => {
    const { container } = render(<AdSlot placement="guru" promo={{ x: { handle: '' } }} />);
    expect(container.innerHTML).toBe('');
  });

  it('핸들 형식 검사', () => {
    expect(isValidXHandle('13farcade')).toBe(true);
    expect(isValidXHandle('@13farcade')).toBe(true);
    expect(isValidXHandle('bad handle')).toBe(false);
    expect(isValidXHandle('a'.repeat(16))).toBe(false);
    expect(isValidXHandle('')).toBe(false);
  });

  it('광고 코드가 없고 핸들이 있으면 X 팔로우 배너를 그린다', () => {
    const promo = { x: { handle: '@arcade_test' } };
    render(<AdSlot placement="stock" config={{ adfit: {}, adsense: {} }} promo={promo} />);
    const link = screen.getByTestId('promo-x-follow');
    expect(link.getAttribute('href')).toBe('https://x.com/arcade_test');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.textContent).toContain('@arcade_test');
    expect(screen.getByTestId('promo-slot-stock')).toBeTruthy();
  });

  it('광고 코드가 들어오면 배너 대신 광고를 그린다', () => {
    const promo = { x: { handle: 'arcade_test' } };
    const config = { adfit: { guru: 'DAN-abcdef123' }, adsense: {} };
    render(<AdSlot placement="guru" config={config} promo={promo} />);
    expect(screen.queryByTestId('promo-slot-guru')).toBeNull();
    expect(screen.getByTestId('ad-slot-guru').dataset.adProvider).toBe('adfit');
  });
});

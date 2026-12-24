// @vitest-environment jsdom
// v21.1: 신청 칸·수신 거부 화면·개인정보처리방침 (화면과 정적 HTML 이 같은 말을 하는지)
import React from 'react';
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { AlertSignup } from '../src/components/AlertSignup.jsx';
import { UnsubscribePage } from '../src/components/UnsubscribePage.jsx';
import { PrivacyPage } from '../src/components/InfoPages.jsx';
import { privacyStaticHtml } from '../scripts/lib/seo/render.js';
import { SUBSCRIBED_KEY } from '../src/lib/alertCta.js';
import { PRIVACY_NOTICES, privacyTimeline } from '../src/lib/site.js';

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('신청 칸', () => {
  it('방침 링크는 새 탭으로 열려 입력한 주소가 남고, 동의 칸도 바뀌지 않는다', () => {
    render(<AlertSignup client={null} />);
    const input = screen.getByLabelText('이메일 주소');
    fireEvent.change(input, { target: { value: 'me@example.com' } });
    const a = screen.getByRole('link', { name: '개인정보처리방침' });
    expect(a.getAttribute('href')).toBe('/privacy');
    expect(a.getAttribute('target')).toBe('_blank');
    fireEvent.click(a);
    expect(input.value).toBe('me@example.com');
    expect(screen.getByRole('checkbox').checked).toBe(false);
  });

  it('매주 온다고 적지 않고, 새 공시가 올라온 주에만 온다고 적는다', () => {
    for (const props of [{}, { sourcePage: 'guru', guruName: '워런 버핏' }, { sourcePage: 'stock', ticker: 'NVDA', stockName: '엔비디아' }, { sourcePage: 'watchlist', tickers: ['NVDA'] }]) {
      render(<AlertSignup client={null} {...props} />);
      const text = screen.getByTestId('alert-signup').textContent;
      expect(text).toContain('올라온 주에만');
      expect(text).not.toMatch(/매주|주 1회|46개/);
      cleanup();
    }
  });

  it('한 화면에 두 개여도 #subscribe 는 하나', () => {
    render(<><AlertSignup client={null} anchor={false} sourcePage="watchlist" /><AlertSignup client={null} /></>);
    expect(document.querySelectorAll('#subscribe')).toHaveLength(1);
  });
});

describe('수신 거부 화면', () => {
  it('끝나면 이 브라우저의 신청 표시도 지운다', async () => {
    window.localStorage.setItem(SUBSCRIBED_KEY, '1');
    const client = { rpc: async () => ({ data: true, error: null }) };
    render(<UnsubscribePage client={client} token="11111111-2222-4333-8444-555555555555" />);
    fireEvent.click(screen.getByRole('button', { name: '수신 거부하기' }));
    await waitFor(() => expect(window.localStorage.getItem(SUBSCRIBED_KEY)).toBeNull());
  });
});

describe('개인정보처리방침', () => {
  it('변경 예고와 환영 메일 안내가 화면과 정적 HTML 양쪽에 있다', () => {
    render(<PrivacyPage />);
    const page = document.body.textContent;
    const box = document.createElement('div');
    box.innerHTML = privacyStaticHtml();
    for (const text of [page, box.textContent]) {
      // v25: 날짜가 지나면 '변경 예고'가 '적용된 변경'으로 바뀐다 (내용은 그대로 남는다)
      for (const n of privacyTimeline().notices) expect(text).toContain(n.title);
      for (const item of PRIVACY_NOTICES.flatMap((n) => n.items)) expect(text).toContain(item);
      expect(text).toContain('신청 확인(환영) 메일 1회');
    }
  });
});

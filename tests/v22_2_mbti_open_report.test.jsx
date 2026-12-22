// @vitest-environment jsdom
// v22.2: MBTI 결과 화면의 전체 리포트는 가입 없이 바로 열린다
import React from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('투자 MBTI 전체 리포트', () => {
  it('"전체 리포트 무료로 보기" 를 누르면 가입 화면 없이 리포트가 열린다', async () => {
    window.localStorage.setItem('guru_mbti_result', 'FCVS');
    window.history.replaceState(null, '', '/mbti/result');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /전체 리포트 무료로 보기/ }, { timeout: 8000 }));
    await waitFor(() => expect(window.location.pathname).toBe('/mbti/report'));
    expect(await screen.findByText('INVESTMENT THESIS', {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText('AUTHENTICATION')).toBeNull();
  }, 20000);
});

// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useCountUp } from '../src/lib/useCountUp.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.matchMedia;
});

it('첫 프레임 시각이 시작 시각보다 일러도 마이너스가 보이지 않고, 끝에는 정확한 값이 된다', () => {
  window.matchMedia = () => ({ matches: false });
  let frame = null;
  vi.stubGlobal('requestAnimationFrame', (fn) => ((frame = fn), 1));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(performance, 'now').mockReturnValue(1000);
  function Money() {
    return <p data-testid="v">{useCountUp(1090, 700)}</p>;
  }
  render(<Money />);
  const value = () => Number(screen.getByTestId('v').textContent);
  act(() => frame(960)); // 시작보다 40ms 이른 프레임
  expect(value()).toBe(0);
  act(() => frame(1350));
  expect(value()).toBeGreaterThan(0);
  expect(value()).toBeLessThan(1090);
  act(() => frame(1800));
  expect(value()).toBe(1090);
});

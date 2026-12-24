// @vitest-environment jsdom
// v24 새해 투자 카드: 내용 · 뽑기 · 주소 · 화면 · 홈 띠
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { TYPE_CODES } from '../src/lib/duo.js';
import {
  MISSIONS, WATCH, dealThree, loadDraw, missionPool, newYearCard, newYearMeta, newYearPhase, newYearShareText, newYearShareUrl, rememberNewYearReturn, takeNewYearReturn,
} from '../src/lib/newYear.js';
import { helperFacts } from '../src/lib/newYearFacts.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { SHEEP_ROWS, SHEEP_W } from '../src/data/sheepSprite.js';
import { NewYearView } from '../src/components/NewYearView.jsx';
import { NewYearBanner } from '../src/components/NewYearBanner.jsx';
import { newYearBody } from '../scripts/lib/seo/render.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
beforeEach(() => {
  window.localStorage.clear();
  window.scrollTo = vi.fn();
});
afterEach(cleanup);

describe('내용', () => {
  it('16유형 모두 도와줄 거장(자기 자신이 아님)과 조심할 습관이 있다', () => {
    expect(Object.keys(WATCH).sort()).toEqual([...TYPE_CODES].sort());
    for (const c of TYPE_CODES) {
      const k = newYearCard(c);
      expect(k.helper.code).not.toBe(c);
      expect(k.watch.length).toBeGreaterThan(8);
      expect(fs.existsSync(path.join(root, `public/og/newyear/${c}.png`))).toBe(true);
    }
    expect(fs.existsSync(path.join(root, 'public/og/newyear.png'))).toBe(true);
  });
  it('수익률·전망·매수 권유를 말하지 않는다', () => {
    const all = [...Object.values(MISSIONS).flatMap((m) => [m.title, m.text, m.why]), ...Object.values(WATCH), ...TYPE_CODES.map((c) => newYearCard(c).helpText)].join('\n');
    expect(all).not.toMatch(/수익률|대박|오를 거|오릅니다|추천|사세요|매수하|\d+%/);
    expect(new Set(Object.values(MISSIONS).map((m) => m.title)).size).toBe(24);
  });
  it('카드 세 장은 그 유형의 글자에서 나오고 서로 다른 습관이다', () => {
    for (let s = 0; s < 40; s += 1) {
      let x = s * 7919 + 1;
      const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      const three = dealThree('FCVS', rand);
      expect(three).toHaveLength(3);
      expect(new Set(three.map((id) => id[0])).size).toBe(3);
      expect(three.every((id) => missionPool('FCVS').includes(id))).toBe(true);
    }
    expect(dealThree('nope')).toEqual([]);
  });
  it('설 다음 주까지만 시즌이다', () => {
    expect(['2026-12-23', '2026-12-24', '2027-02-14', '2027-02-15'].map(newYearPhase)).toEqual(['before', 'on', 'on', 'after']);
  });
  it('양 그림 격자의 줄 길이가 같다', () => {
    expect(SHEEP_ROWS.every((r) => r.length === SHEEP_W)).toBe(true);
  });
});

describe('주소', () => {
  it('공유 주소에 유형과 미션이 들어가고, 대표 주소만 색인한다', () => {
    const card = newYearCard('FTGS', 't1');
    const u = new URL(newYearShareUrl(card, 'kakao'));
    expect(u.pathname + u.search).toMatch(/^\/newyear\/FTGS\?m=t1&utm_source=kakao/);
    expect(newYearShareText(card)).toContain('브레이크의 카드');
    expect(newYearMeta().index).toBe(true);
    expect(newYearMeta('FTGS')).toMatchObject({ index: false, path: '/newyear/FTGS' });
    expect(newYearMeta('zzzz')).toMatchObject({ index: false, path: null });
    expect(routeMeta(parseRoute('/newyear/FTGS'), null).image).toContain('/og/newyear/FTGS.png');
    expect(newYearBody('FTGS')).toContain('데이비드 테퍼');
    const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    expect(vercel.rewrites.some((r) => r.destination === '/newyear/:code.html')).toBe(true);
  });
  it('테스트를 마치면 카드로 돌아올 표시는 하루만, 한 번만 쓴다', () => {
    rememberNewYearReturn(window.localStorage, 1000);
    expect(takeNewYearReturn(window.localStorage, 2000)).toBe(true);
    expect(takeNewYearReturn(window.localStorage, 2000)).toBe(false);
    rememberNewYearReturn(window.localStorage, 1000);
    expect(takeNewYearReturn(window.localStorage, 1000 + 2 * 86400000)).toBe(false);
  });
});

describe('화면', () => {
  it('유형을 골라 카드를 뽑으면 결과가 저장되고, 다시 와도 그대로다', async () => {
    render(<NewYearView />);
    fireEvent.click(screen.getByTestId('newyear-know'));
    fireEvent.click(screen.getByText('FCVS').closest('button'));
    fireEvent.click(screen.getByTestId('newyear-card-0'));
    await waitFor(() => screen.getByTestId('newyear-result'));
    const draw = loadDraw(window.localStorage);
    expect(draw.code).toBe('FCVS');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(MISSIONS[draw.mission].title);
    expect(screen.getByText('도와줄 거장: 하워드 막스')).toBeTruthy();
    cleanup();
    render(<NewYearView savedCode="FTGS" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(MISSIONS[draw.mission].title);
    fireEvent.click(screen.getByTestId('newyear-again'));
    expect(screen.getByTestId('newyear-draw')).toBeTruthy();
    expect(loadDraw(window.localStorage)).toBeNull();
  });
  it('이미 유형이 있으면 바로 카드 세 장, 친구 링크면 친구 카드와 내 카드 뽑기 버튼', () => {
    render(<NewYearView savedCode="FTGS" />);
    expect(screen.getByText(/캐시 우드형\(FTGS\)을 위한 카드 세 장/)).toBeTruthy();
    cleanup();
    render(<NewYearView slug="MCVS" mission="c1" savedCode="FTGS" />);
    expect(screen.getByText('하워드 막스형 친구가 뽑은 투자 카드')).toBeTruthy();
    expect(screen.queryByTestId('newyear-share')).toBeNull();
    expect(screen.getByTestId('newyear-draw-mine')).toBeTruthy();
  });
  it('홈 띠는 시즌에만 보인다', () => {
    const { container, rerender } = render(<NewYearBanner now={new Date('2027-01-05T00:00:00Z')} />);
    expect(screen.getByTestId('newyear-banner').getAttribute('href')).toBe('/newyear');
    rerender(<NewYearBanner now={new Date('2027-03-01T00:00:00Z')} />);
    expect(container.innerHTML).toBe('');
  });
  it('도와줄 거장의 공시 요약은 보유 중인 종목만, 오래된 공시는 쓰지 않는다', () => {
    const rows = [{ ticker: 'AAPL', companyName: 'Apple', weight: 25, kind: 'hold', positionType: 'STOCK' }, { ticker: 'BSP', companyName: 'BSP', weight: 1, kind: 'new', positionType: 'STOCK' }, { ticker: 'V', companyName: 'Visa', weight: 0, kind: 'sell', positionType: 'STOCK' }];
    const data = { quarter: '2026-Q3', gurusById: { a: { nameKr: '가' }, old: { nameKr: '나', isStale: true } }, holdingsByGuru: { a: rows, old: rows } };
    expect(helperFacts(data, 'a')).toMatchObject({ name: '가', quarter: '2026년 3분기', fresh: 1 });
    expect(helperFacts(data, 'old')).toBeNull();
    expect(helperFacts(data, 'none')).toBeNull();
  });
});

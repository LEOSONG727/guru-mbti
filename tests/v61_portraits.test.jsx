// @vitest-environment jsdom
// v6.1: public/portraits/<guru_id>.png 46장 + 보너스 아트
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { LOCAL_PORTRAIT_IDS, portraitFor, BONUS_ART } from '../src/data/guruPortraits.js';
import { PortraitFrame } from '../src/components/Portrait.jsx';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

afterEach(cleanup);
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'portraits');
const pngSize = (file) => {
  const b = fs.readFileSync(file);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe('일러스트 초상 파일', () => {
  it('SEC 46곳과 1:1 — 빠진 파일·남는 파일 없음', () => {
    expect([...LOCAL_PORTRAIT_IDS].sort()).toEqual(SEC_GURUS.map((g) => g.id).sort());
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png') && !f.startsWith('bonus-'));
    expect(files.map((f) => f.replace(/\.png$/, '')).sort()).toEqual([...LOCAL_PORTRAIT_IDS].sort());
  });

  it('모두 유효한 정사각 PNG (256×256) · 랭킹 트로피 · (v7) 게임기 마스코트 삭제', () => {
    for (const id of LOCAL_PORTRAIT_IDS) expect(pngSize(path.join(dir, `${id}.png`)), id).toEqual([256, 256]);
    expect(pngSize(path.join(dir, 'bonus-ranking-trophy.png'))).toEqual([256, 256]);
    expect(fs.existsSync(path.join(dir, 'bonus-mbti-mascot.png'))).toBe(false);
    expect(BONUS_ART).toEqual({ trophy: '/portraits/bonus-ranking-trophy.png' });
  });
});

describe('초상 우선순위: 로컬 PNG → (실패 시에만) SVG 픽셀 캐릭터', () => {
  it('46곳 전원이 /portraits/<id>.png 를 먼저 쓴다', () => {
    for (const g of SEC_GURUS) expect(portraitFor(g), g.id).toMatchObject({ kind: 'local', src: `/portraits/${g.id}.png` });
  });

  it('PNG 는 원본 컬러 그대로 (필터·틴트 없음) + 굵은 테두리 + 은은한 스캔라인, lazy 로드', () => {
    render(<PortraitFrame guru={{ id: 'citadel', nameKr: '시타델' }} size={72} />);
    const img = screen.getByRole('img', { name: '시타델' });
    expect(img.getAttribute('src')).toBe('/portraits/citadel.png');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.style.filter).toBe('');
    expect(img.className).toContain('object-cover');
    expect(screen.queryByTestId('portrait-tint')).toBeNull();
    const frame = screen.getByTestId('portrait-frame');
    expect(frame.style.border).toBe('2px solid rgb(24, 24, 27)');
    expect(screen.getByTestId('portrait-scanlines').style.backgroundImage).toContain('0.05');
  });

  it('로드 실패 시에만 같은 슬롯에서 그 구루 전용 픽셀 캐릭터로 바뀐다', () => {
    render(<PortraitFrame guru={{ id: 'nps', nameKr: '국민연금', category: 'institution' }} size={72} />);
    expect(screen.queryByTestId('pixel-character')).toBeNull();
    fireEvent.error(screen.getByRole('img', { name: '국민연금' }));
    expect(screen.getByTestId('portrait-frame').dataset.variant).toBe('character');
    expect(screen.getByTestId('pixel-character').dataset.character).toBe('nps');
    expect(screen.getByTestId('portrait-frame').style.width).toBe('72px');
  });

  it('한 구루의 실패가 다른 구루로 바뀐 같은 슬롯에 남지 않는다', () => {
    const { rerender } = render(<PortraitFrame guru={{ id: 'nps', nameKr: '국민연금' }} size={48} />);
    fireEvent.error(screen.getByRole('img', { name: '국민연금' }));
    rerender(<PortraitFrame guru={{ id: 'citadel', nameKr: '시타델' }} size={48} />);
    expect(screen.getByRole('img', { name: '시타델' }).getAttribute('src')).toBe('/portraits/citadel.png');
  });
});

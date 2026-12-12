// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, fireEvent, cleanup, screen } from '@testing-library/react';
import { GURU_PORTRAITS, validatePortraitEntry, portraitFor, photoMatchesSource, creditLine } from '../src/data/guruPortraits.js';
import { PortraitFrame, PortraitCredit } from '../src/components/Portrait.jsx';
import { SegmentGauge } from '../src/components/GuruDex.jsx';
import { liveLabel } from '../src/lib/dex.js';
import { guruClassTitle, concentrationSegments, FAMILIES } from '../src/lib/guruFamily.js';
import { SEC_GURUS } from '../scripts/sec_gurus_cik.js';

afterEach(cleanup);

const CC_ENTRY = {
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Example_portrait.jpg',
  credit: { author: 'Example Author', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Example_portrait.jpg' },
};

describe('초상 데이터 스키마 (guruPortraits)', () => {
  it('등록된 모든 항목이 검증을 통과한다 (사진이 있으면 Commons 경로 + 라이선스 + 출처 필수)', () => {
    for (const [id, entry] of Object.entries(GURU_PORTRAITS)) {
      const v = validatePortraitEntry(entry);
      expect(v.ok, `${id}: ${(v.errors || []).join(', ')}`).toBe(true);
    }
  });

  it('등록된 id 는 모두 SEC 구루 목록에 존재한다', () => {
    const ids = new Set(SEC_GURUS.map((g) => g.id));
    for (const id of Object.keys(GURU_PORTRAITS)) expect(ids.has(id), id).toBe(true);
  });

  it('Commons 경로 · CC/PD 라이선스 · 출처 페이지가 모두 있으면 사진을 사용한다', () => {
    expect(validatePortraitEntry(CC_ENTRY)).toMatchObject({ ok: true, usePhoto: true });
    expect(validatePortraitEntry({ ...CC_ENTRY, credit: { ...CC_ENTRY.credit, license: 'Public domain' } }).usePhoto).toBe(true);
  });

  it('Commons 가 아닌 경로·추측성 URL은 거부한다', () => {
    for (const url of ['https://en.wikipedia.org/wiki/File:X.jpg', 'http://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg', 'https://upload.wikimedia.org/wikipedia/en/a/ab/X.jpg', 'https://example.com/x.jpg']) {
      const v = validatePortraitEntry({ ...CC_ENTRY, photoUrl: url });
      expect(v.ok, url).toBe(false);
      expect(v.usePhoto).toBe(false);
    }
  });

  it('라이선스·작가·출처가 빠지거나 비자유 라이선스면 거부한다', () => {
    expect(validatePortraitEntry({ ...CC_ENTRY, credit: null }).ok).toBe(false);
    expect(validatePortraitEntry({ ...CC_ENTRY, credit: { ...CC_ENTRY.credit, license: 'All rights reserved' } }).ok).toBe(false);
    expect(validatePortraitEntry({ ...CC_ENTRY, credit: { ...CC_ENTRY.credit, author: '' } }).ok).toBe(false);
    expect(validatePortraitEntry({ ...CC_ENTRY, credit: { ...CC_ENTRY.credit, source: 'https://flickr.com/x' } }).ok).toBe(false);
  });

  it('사진이 없으면 엠블럼으로: 기관은 building, 인물은 bust, 지정 엠블럼 우선', () => {
    expect(portraitFor({ id: 'nps', nameKr: '국민연금', category: 'institution' })).toMatchObject({ photoUrl: null, emblem: 'building', initial: '국' });
    expect(portraitFor({ id: 'someone', nameKr: '워런 버핏', category: 'guru' })).toMatchObject({ photoUrl: null, emblem: 'bust', initial: '워' });
    expect(portraitFor({ id: 'philippe-laffont', nameKr: '필립 라퐁' }).emblem).toBe('rocket');
    expect(portraitFor({ id: 'x', category: 'institution' }).emblem).toBe('building');
  });
});

describe('PortraitFrame 로드 실패 fallback', () => {
  const guru = { id: 'test-guru', nameKr: '테스트 구루', category: 'guru', mbtiType: 'ISTJ' };

  it('사진이 없으면 깨진 이미지 없이 픽셀 캐릭터를 그린다 (레시피 없는 구루는 기본 캐릭터)', () => {
    const { container } = render(<PortraitFrame guru={guru} size={72} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByTestId('pixel-character').getAttribute('shape-rendering')).toBe('crispEdges');
    render(<PortraitFrame guru={guru} size={72} showInitial />);
    expect(screen.getByText('테')).toBeTruthy();
  });

  it('사진은 lazy + no-referrer + object-top 정사각 프레임으로, onError 시 엠블럼으로 즉시 전환된다', () => {
    GURU_PORTRAITS['test-guru'] = { emblem: 'bust', ...CC_ENTRY };
    try {
      render(<PortraitFrame guru={guru} size={96} />);
      const img = screen.getByRole('img', { name: '테스트 구루' });
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(img.className).toContain('object-cover');
      expect(img.className).toContain('object-top');
      const frame = screen.getByTestId('portrait-frame');
      expect(frame.style.border).toBe('2px solid rgb(24, 24, 27)');
      expect(frame.style.width).toBe('96px');
      expect(frame.style.height).toBe('96px');

      fireEvent.error(img);
      expect(screen.queryByRole('img', { name: '테스트 구루' })).toBeNull();
      expect(screen.getByTestId('pixel-character')).toBeTruthy();
    } finally {
      delete GURU_PORTRAITS['test-guru'];
    }
  });

  it('검증 실패한 사진 URL은 아예 요청하지 않는다', () => {
    GURU_PORTRAITS['test-guru'] = { photoUrl: 'https://example.com/guess.jpg', credit: null };
    try {
      const { container } = render(<PortraitFrame guru={guru} size={64} />);
      expect(container.querySelector('img')).toBeNull();
    } finally {
      delete GURU_PORTRAITS['test-guru'];
    }
  });
});

const PHOTO_IDS = ['warren-buffett', 'cathie-wood', 'ray-dalio', 'bill-ackman', 'george-soros', 'carl-icahn', 'seth-klarman', 'david-tepper', 'mohnish-pabrai'];
const EMBLEM_IDS = ['nps', 'bill-gates', 'andreas-halvorsen', 'philippe-laffont', 'brad-gerstner'];

describe('실사 초상 9명 (운영자 확인 Commons 목록)', () => {
  it('Commons 9명 항목은 검증을 통과한 채 보존되고, 화면에는 로컬 일러스트(/portraits/<id>.png)가 우선한다 (v6.1)', () => {
    for (const id of PHOTO_IDS) {
      expect(GURU_PORTRAITS[id].photoUrl, id).toMatch(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^\s()[\]]+$/);
      expect(validatePortraitEntry(GURU_PORTRAITS[id]).usePhoto, id).toBe(true);
      expect(portraitFor({ id })).toMatchObject({ kind: 'local', src: `/portraits/${id}.png`, credit: null });
    }
    for (const id of EMBLEM_IDS) expect(portraitFor({ id }).kind, id).toBe('local');
    expect(Object.keys(GURU_PORTRAITS)).toHaveLength(14);
  });

  it('사진 경로 파일명과 출처 페이지 파일명이 같은 파일을 가리킨다 (마크다운 링크 잔여물·오타 방지)', () => {
    for (const id of PHOTO_IDS) {
      expect(photoMatchesSource(GURU_PORTRAITS[id]), id).toBe(true);
      expect(GURU_PORTRAITS[id].credit.source, id).not.toMatch(/[[\]\s]/);
    }
  });

  it('출처 표기 한 줄: Commons 실사를 실제로 쓰는 구루(로컬 초상 없음)에만 그린다', () => {
    expect(creditLine(GURU_PORTRAITS['cathie-wood'].credit)).toBe('사진: Steve Jurvetson · CC BY 2.0 · Wikimedia Commons');
    // 로컬 일러스트를 쓰는 테퍼는 사진 출처 표기가 필요 없다
    const { container } = render(<PortraitCredit guru={{ id: 'david-tepper', nameKr: '데이비드 테퍼' }} />);
    expect(container.innerHTML).toBe('');
    GURU_PORTRAITS['commons-only'] = { ...GURU_PORTRAITS['david-tepper'] };
    try {
      render(<PortraitCredit guru={{ id: 'commons-only', nameKr: '테스트' }} />);
      const link = screen.getByRole('link');
      expect(link.getAttribute('href')).toBe('https://commons.wikimedia.org/wiki/File:David_Tepper_01.jpg');
      expect(link.textContent).toContain('CC BY-SA 3.0');
    } finally {
      delete GURU_PORTRAITS['commons-only'];
    }
  });

  it('엠블럼 구루는 출처 표기를 그리지 않는다', () => {
    const { container } = render(<PortraitCredit guru={{ id: 'nps', category: 'institution' }} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('캐릭터 선택창 통일 프레임', () => {
  const photoGuru = { id: 'warren-buffett', nameKr: '워런 버핏', category: 'guru', mbtiType: 'ISTJ' };

  it('사진·픽셀 캐릭터 슬롯이 같은 크기·테두리·스캔라인을 가진다', () => {
    render(
      <>
        <PortraitFrame guru={photoGuru} size={72} />
        <PortraitFrame guru={{ id: 'lee-ainslie', nameKr: '리 에인슬리' }} size={72} />
      </>,
    );
    const [photo, character] = screen.getAllByTestId('portrait-frame');
    expect(photo.dataset.variant).toBe('portrait');
    expect(character.dataset.variant).toBe('character'); // 로컬 초상이 없는 레거시 구루
    expect(character.querySelector('[data-testid=pixel-character]').dataset.character).toBe('lee-ainslie');
    for (const f of [photo, character]) {
      expect(f.style.width).toBe('72px');
      expect(f.style.height).toBe('72px');
      expect(f.style.border).toBe('2px solid rgb(24, 24, 27)');
      expect(f.querySelector('[data-testid=portrait-scanlines]')).toBeTruthy();
    }
  });

  it('일러스트 초상은 필터·틴트 없이 원본 컬러, Commons 실사만 듀오톤', () => {
    render(<PortraitFrame guru={photoGuru} size={72} />);
    const img = screen.getByRole('img', { name: '워런 버핏' });
    expect(img.getAttribute('src')).toBe('/portraits/warren-buffett.png');
    expect(img.style.filter).toBe('');
    expect(screen.queryByTestId('portrait-tint')).toBeNull();
    expect(screen.getByTestId('portrait-frame').getAttribute('title')).toBeNull();
    cleanup();
    GURU_PORTRAITS['commons-only'] = { ...GURU_PORTRAITS['warren-buffett'] };
    try {
      render(<PortraitFrame guru={{ id: 'commons-only', nameKr: '실사' }} size={72} />);
      expect(screen.getByRole('img', { name: '실사' }).style.filter).toContain('grayscale(1)');
      expect(screen.getByTestId('portrait-tint').style.mixBlendMode).toBe('color');
      expect(screen.getByTestId('portrait-frame').getAttribute('title')).toContain('Public Domain');
    } finally {
      delete GURU_PORTRAITS['commons-only'];
    }
  });

  it('실사 사진 로드 실패 → 같은 슬롯 안에서 그 구루 전용 픽셀 캐릭터로 바뀌고 틴트는 사라진다', () => {
    render(<PortraitFrame guru={photoGuru} size={72} />);
    fireEvent.error(screen.getByRole('img', { name: '워런 버핏' }));
    const frame = screen.getByTestId('portrait-frame');
    expect(frame.dataset.variant).toBe('character');
    expect(screen.queryByTestId('portrait-tint')).toBeNull();
    expect(screen.getByTestId('pixel-character').dataset.character).toBe('warren-buffett');
    expect(screen.getByTestId('portrait-scanlines')).toBeTruthy();
    expect(frame.style.width).toBe('72px');
  });
});

describe('아케이드 도감 헬퍼', () => {
  it('클래스 칭호: 기관=연기금 보스, 가치/성장/행동주의 계열 칭호', () => {
    expect(guruClassTitle({ category: 'institution' })).toBe('연기금 보스');
    expect(Object.values(FAMILIES).map((f) => f.title)).toEqual(expect.arrayContaining(['가치 거장', '성장 개척자', '초집중 스나이퍼']));
    expect(guruClassTitle({ id: 'bill-ackman', category: 'guru' })).toBe('초집중 스나이퍼');
  });

  it('Top5 집중도 → HP 바 10칸 (0이면 빈 칸, 아주 작아도 1칸, 100% 넘으면 10칸)', () => {
    expect(concentrationSegments(null)).toBe(0);
    expect(concentrationSegments(0)).toBe(0);
    expect(concentrationSegments(2)).toBe(1);
    expect(concentrationSegments(54.6)).toBe(5);
    expect(concentrationSegments(87)).toBe(9);
    expect(concentrationSegments(130)).toBe(10);
  });

  it('SegmentGauge 는 meter 역할과 수치(tabular)를 노출한다', () => {
    render(<SegmentGauge value={62.34} color="#15803D" />);
    const m = screen.getByRole('meter', { name: '상위 5종목 집중도' });
    expect(m.getAttribute('aria-valuenow')).toBe('62.34');
    expect(screen.getByText('62.3%').className).toContain('font-stat');
  });

  it('LIVE 라벨: 기준일 → "Q3 2026 LIVE"', () => {
    expect(liveLabel('2026-09-30')).toBe('Q3 2026 LIVE');
    expect(liveLabel(null)).toBe('SEC LIVE');
  });
});

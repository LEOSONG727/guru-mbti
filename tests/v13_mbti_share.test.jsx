// @vitest-environment jsdom
// v13 투자 MBTI 결과 공유: 유형별 공유 주소 · X 글쓰기 · 유형별 카드 이미지(og:image) · 공유받은 페이지
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { TYPES } from '../src/data/mbtiData.js';
import { ROLE_MODEL } from '../src/lib/mbtiReport.js';
import {
  normalizeTypeCode,
  typeShareUrl,
  typeShareText,
  xIntentUrl,
  typeShareMeta,
  typeOgImageUrl,
  mbtiShareTypes,
  SHARE_SOURCES,
} from '../src/lib/mbtiShare.js';
import { cleanUtm } from '../src/lib/attribution.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { analyticsRoute } from '../src/lib/analytics.js';
import { applyDocumentMeta } from '../src/lib/useDocumentMeta.js';
import { buildSeoPages, applyHead, buildSitemap } from '../scripts/lib/seo/render.js';
import { ArcadeReport } from '../src/components/MbtiReport.jsx';
import { MbtiShareView } from '../src/components/MbtiShareView.jsx';

afterEach(cleanup);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';
const template = read('index.html');
const EMPTY = { status: 'ready', gurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };
const CODES = Object.keys(ROLE_MODEL);

describe('공유 주소 · 글', () => {
  it('유형 코드는 대소문자·공백을 정리하고, 유형이 아니면 null', () => {
    expect(normalizeTypeCode(' fcvs ')).toBe('FCVS');
    expect(normalizeTypeCode('result')).toBeNull();
    expect(normalizeTypeCode('XXXX')).toBeNull();
    expect(normalizeTypeCode(null)).toBeNull();
  });

  it('공유 링크는 유형 페이지 + utm (사이트가 받아 주는 값만)', () => {
    const u = new URL(typeShareUrl('FCVS', 'x'));
    expect(`${u.origin}${u.pathname}`).toBe('https://13farcade.com/mbti/FCVS');
    expect(Object.fromEntries(u.searchParams)).toEqual({ utm_source: 'x', utm_medium: 'share', utm_campaign: 'mbti_share', utm_content: 'fcvs' });
    for (const src of Object.keys(SHARE_SOURCES)) {
      for (const v of new URL(typeShareUrl('MTGA', src)).searchParams.values()) expect(cleanUtm(v)).toBe(v);
    }
    expect(new URL(typeShareUrl('MTGA', 'native')).searchParams.get('utm_source')).toBe('share_sheet');
    expect(new URL(typeShareUrl('MTGA', 'copy')).searchParams.get('utm_source')).toBe('copy_link');
  });

  it('X 글쓰기 창: 유형 이름·롤모델·참여 유도 문구 + 공유 링크, 280자 안', () => {
    const u = new URL(xIntentUrl('FCVS'));
    expect(u.origin + u.pathname).toBe('https://x.com/intent/post');
    expect(xIntentUrl('FCVS')).not.toContain('+'); // 공백은 %20
    const text = u.searchParams.get('text');
    expect(text).toContain('냉철한 가치 스나이퍼');
    expect(text).toContain('워런 버핏');
    expect(text).toContain('12문항');
    expect(u.searchParams.get('url')).toBe(typeShareUrl('FCVS', 'x'));
    // X 가중치: 한글 2 · 링크 23. 모든 유형이 280 안에 들어가야 한다
    for (const c of CODES) {
      const t = typeShareText(c);
      const weight = [...t].reduce((s, ch) => s + (ch.codePointAt(0) > 0x10ff ? 2 : 1), 0) + 1 + 23;
      expect(weight).toBeLessThanOrEqual(280);
    }
  });

  it('16유형 모두 카드 이미지 파일이 있다 (1200×630 PNG)', () => {
    expect(mbtiShareTypes()).toHaveLength(16);
    for (const c of CODES) {
      const buf = fs.readFileSync(path.join(root, 'public', 'og', 'mbti', `${c}.png`));
      expect(buf.subarray(1, 4).toString()).toBe('PNG');
      expect(buf.readUInt32BE(16)).toBe(1200);
      expect(buf.readUInt32BE(20)).toBe(630);
    }
    expect(typeOgImageUrl('FCVS')).toMatch(/^https:\/\/13farcade\.com\/og\/mbti\/FCVS\.png\?v=\d+$/);
  });
});

describe('공유 페이지 메타 (검색·X 카드)', () => {
  it('/mbti/FCVS 는 유형 제목·카드 이미지, /mbti/result 는 예전처럼 색인 안 함', () => {
    const m = routeMeta(parseRoute('/mbti/FCVS'), null);
    expect(m).toMatchObject({ path: '/mbti/FCVS', index: true, image: typeOgImageUrl('FCVS') });
    expect(m.title).toContain('냉철한 가치 스나이퍼');
    expect(m.title).toContain('워런 버핏');
    expect(m.description).toContain('투자 권유 아님');
    expect(routeMeta(parseRoute('/mbti/fcvs'), null).path).toBe('/mbti/FCVS');
    expect(routeMeta(parseRoute('/mbti/MTGA'), null)).toEqual(typeShareMeta('MTGA'));
    expect(routeMeta(parseRoute('/mbti/result'), null).index).toBe(false);
    expect(routeMeta(parseRoute('/mbti'), null).image).toBeUndefined();
  });

  it('빌드 때 유형 16개 HTML 을 만들고, X 가 읽을 og/twitter 이미지가 유형 카드로 바뀐다', () => {
    const { files, urls } = buildSeoPages(EMPTY, template, { siteUrl: SITE });
    const byFile = Object.fromEntries(files.map((f) => [f.file, f.html]));
    for (const c of CODES) expect(byFile[`mbti/${c}.html`]).toBeTruthy();
    const html = byFile['mbti/MCGS.html'];
    const img = typeOgImageUrl('MCGS');
    expect(html).toContain(`<meta property="og:image" content="${img}" />`);
    expect(html).toContain(`<meta name="twitter:image" content="${img}" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<link rel="canonical" href="https://13farcade.com/mbti/MCGS" />');
    expect(html).toContain('<meta property="og:url" content="https://13farcade.com/mbti/MCGS" />');
    expect(html).toContain('스탠리 드러켄밀러');
    expect(html).toContain('href="/mbti/test"'); // 테스트로 이어지는 링크
    expect(html).toContain('투자 권유 아님');
    expect(html.match(/og:image" content/g)).toHaveLength(1);
    // 다른 페이지는 사이트 기본 이미지 그대로
    expect(byFile['index.html']).toContain('<meta property="og:image" content="https://13farcade.com/og-image.png" />');
    expect(buildSitemap(urls, SITE)).not.toContain('/mbti'); // v30: 심사 동안 검색에는 내놓지 않는다 (공유 링크는 그대로)
  });

  it('이미지 주소의 특수문자는 이스케이프된다', () => {
    const html = applyHead(template, { title: 't', description: 'd', path: '/x', index: true, image: 'https://a/b.png?v=1&x="y"', imageAlt: '<b>' }, SITE);
    expect(html).toContain('content="https://a/b.png?v=1&amp;x=&quot;y&quot;"');
    expect(html).toContain('<meta name="twitter:image:alt" content="&lt;b&gt;" />');
  });

  it('브라우저에서 화면이 바뀌면 카드 이미지도 따라 바뀌고, 다른 화면에선 기본 이미지로 돌아간다', () => {
    applyDocumentMeta(routeMeta(parseRoute('/mbti/FCVS'), null));
    expect(document.head.querySelector('meta[property="og:image"]').getAttribute('content')).toBe(typeOgImageUrl('FCVS'));
    expect(document.head.querySelector('meta[name="twitter:image"]').getAttribute('content')).toBe(typeOgImageUrl('FCVS'));
    applyDocumentMeta(routeMeta(parseRoute('/mbti'), null));
    expect(document.head.querySelector('meta[property="og:image"]').getAttribute('content')).toBe('https://13farcade.com/og-image.png');
  });

  it('방문 집계는 유형 페이지를 /mbti/[type] 으로 묶는다', () => {
    expect(analyticsRoute(parseRoute('/mbti/FCVS'))).toBe('/mbti/[type]');
    expect(analyticsRoute(parseRoute('/mbti/result'))).toBe('/mbti/result');
  });

  it('vercel.json: /mbti/<유형> 은 미리 만든 HTML 로, 다른 /mbti/* 는 앱으로', () => {
    const rw = JSON.parse(read('vercel.json')).rewrites;
    const i = rw.findIndex((r) => r.source === '/mbti/:code([MF][TC][GV][SA])');
    expect(rw[i].destination).toBe('/mbti/:code.html');
    expect(i).toBeLessThan(rw.length - 1); // 앱 대체 규칙보다 먼저
  });
});

describe('결과 화면 공유 버튼', () => {
  const result = { code: 'FTGS', scores: { M: 0, F: 3, T: 2, C: 1, G: 3, V: 0, S: 2, A: 1 }, ...TYPES.FTGS };

  it('X에 공유: 새 창으로 X 글쓰기 (유형 링크 + utm_source=x)', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<ArcadeReport result={result} data={EMPTY} />);
    fireEvent.click(screen.getByTestId('share-x'));
    expect(open).toHaveBeenCalledWith(xIntentUrl('FTGS'), '_blank', 'noopener,noreferrer');
    open.mockRestore();
  });

  it('결과 공유하기(공유창 없는 PC): 글 + 유형 링크를 복사', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ArcadeReport result={result} data={EMPTY} />);
    fireEvent.click(screen.getByText('결과 공유하기'));
    expect(writeText).toHaveBeenCalledWith(`${typeShareText('FTGS')}\n${typeShareUrl('FTGS', 'copy')}`);
    expect(await screen.findByText('클립보드에 복사됨!')).toBeTruthy();
  });
});

describe('공유받은 유형 페이지', () => {
  it('친구의 유형 카드(점수 막대 대신 성향 글자) + 나도 진단하기', () => {
    render(<MbtiShareView code="FCVS" />);
    const card = screen.getByTestId('share-card');
    expect(card.textContent).toContain('친구의 투자 DNA');
    expect(card.textContent).toContain('냉철한 가치 스나이퍼');
    expect(card.textContent).toContain('투자 권유 아님');
    expect(within(card).queryAllByTestId('axis-bar')).toHaveLength(0);
    expect(within(card).getByTestId('trait-chips').textContent).toContain('역발상');
    expect(screen.getByTestId('share-cta').textContent).toContain('나도 진단하기');
    expect(screen.queryByText(/내 결과 보기/)).toBeNull();
  });

  it('이미 진단한 방문자에겐 내 결과 보기도 보여 준다', () => {
    render(<MbtiShareView code="FCVS" savedCode="MTGA" />);
    expect(screen.getByText(/내 결과 보기/).textContent).toContain('MTGA');
  });
});

// 대표 도메인 13farcade.com — OG 메타태그 · 공유 링크 · 공유 이미지 워터마크
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SITE_URL, SITE_HOST, OG_IMAGE_URL } from '../src/lib/site.js';

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));

describe('대표 도메인 13farcade.com', () => {
  it('사이트 상수', () => {
    expect([SITE_URL, SITE_HOST, OG_IMAGE_URL]).toEqual(['https://13farcade.com', '13farcade.com', 'https://13farcade.com/og-image.png']);
  });

  it('index.html: canonical · OG · Twitter 카드가 모두 https://13farcade.com 절대 주소', () => {
    const html = read('index.html');
    const meta = (attr, key) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]+)"`))?.[1];
    expect(html).toContain('<link rel="canonical" href="https://13farcade.com/" />');
    expect(meta('property', 'og:url')).toBe('https://13farcade.com/');
    expect(meta('property', 'og:image')).toBe(OG_IMAGE_URL);
    expect(meta('property', 'og:image:width')).toBe('1200');
    expect(meta('property', 'og:image:height')).toBe('630');
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(meta('name', 'twitter:image')).toBe(OG_IMAGE_URL);
    for (const k of ['og:title', 'og:description', 'og:site_name']) expect(meta('property', k), k).toBeTruthy();
  });

  it('OG 이미지 파일: 1200×630 PNG', () => {
    const b = fs.readFileSync(path.join(root, 'public', 'og-image.png'));
    expect(b.subarray(1, 4).toString()).toBe('PNG');
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('robots.txt · sitemap.xml 도 대표 도메인 (v10: 빌드 때 생성)', async () => {
    const { buildRobots, buildSitemap } = await import('../scripts/lib/seo/render.js');
    const { SITE_URL } = await import('../src/lib/site.js');
    expect(buildRobots(SITE_URL)).toContain('Sitemap: https://13farcade.com/sitemap.xml');
    expect(buildSitemap([{ path: '/' }], SITE_URL)).toContain('<loc>https://13farcade.com/</loc>');
  });

  it('앱 코드·HTML 어디에도 guru-mbti.vercel.app 이 남아 있지 않고, 공유 링크는 접속 주소가 아니라 SITE_URL', () => {
    const files = [...walk(path.join(root, 'src')), path.join(root, 'index.html')];
    for (const f of files) expect(fs.readFileSync(f, 'utf8'), path.relative(root, f)).not.toContain('guru-mbti.vercel.app');
    // v13: 공유 링크는 유형 페이지 주소 (typeShareUrl) — 기본값이 SITE_URL 이고, 접속 주소(window.location)는 쓰지 않는다
    const report = read('src/components/MbtiReport.jsx');
    expect(report).toContain('typeShareUrl(');
    expect(report).not.toContain('window.location');
    expect(report).toContain('{SITE_HOST}');
    const share = read('src/lib/mbtiShare.js');
    expect(share).toContain("typeShareUrl(code, source = 'copy', siteUrl = SITE_URL)");
  });
});

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('네이버 서치어드바이저 소유 확인', () => {
  it('index.html head 의 SITE-VERIFICATION 블록에 naver-site-verification 메타가 1줄 있다', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const block = html.split('<!-- SITE-VERIFICATION:START -->')[1].split('<!-- SITE-VERIFICATION:END -->')[0];
    const tags = block.match(/<meta name="naver-site-verification" content="([0-9a-f]+)" \/>/g) || [];
    expect(tags).toHaveLength(1);
    expect(block).toContain('content="ef5c7497d33b4b8ccca43029b29336217ae2e504"');
    expect(html.indexOf('naver-site-verification')).toBeLessThan(html.indexOf('</head>'));
  });
});

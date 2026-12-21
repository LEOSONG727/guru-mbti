// v18.5 버핏 한글 표기: 화면은 '워런', 검색 별칭으로만 '워렌'
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { searchName, searchAliases, nameWithAliases } from '../src/lib/seo.js';
import { guruBody } from '../scripts/lib/seo/render.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const walk = (dir) =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );

describe('워런 버핏 표기 통일', () => {
  it("화면에 나오는 코드·데이터에는 '워렌'이 없다 (검색 별칭 표는 예외)", () => {
    const files = [...walk('src'), 'scripts/og/match_gurus.json', 'index.html'].filter((f) => /\.(js|jsx|json|html)$/.test(f));
    const hits = files.filter((f) => f !== path.join('src', 'lib', 'seo.js') && read(f).includes('워렌'));
    expect(hits).toEqual([]);
  });

  it("DB 이름이 '워런 버핏'이 되어도 검색 설명문에는 '워렌 버핏'이 별칭으로 남는다", () => {
    const g = { id: 'warren-buffett', nameKr: '워런 버핏', nameEn: 'Warren Buffett', firmName: 'Berkshire Hathaway' };
    expect(searchName(g)).toBe('워런 버핏');
    expect(searchAliases(g)).toEqual(['워렌 버핏', '버크셔 해서웨이', 'Warren Buffett']);
    expect(nameWithAliases(g)).toBe('워런 버핏(워렌 버핏·버크셔 해서웨이·Warren Buffett)');
  });

  it("구루 페이지 제목 옆에도 '워렌 버핏'이 남는다 (DB 를 고친 뒤)", () => {
    const g = { id: 'warren-buffett', nameKr: '워런 버핏', nameEn: 'Warren Buffett', firmName: 'Berkshire Hathaway' };
    const html = guruBody(g, [], { stockPages: new Map(), profile: null, allGurus: [] });
    expect(html).toContain('워런 버핏 포트폴리오 <small>(워렌 버핏 · Warren Buffett)</small>');
    const other = guruBody({ id: 'cathie-wood', nameKr: '캐시 우드', nameEn: 'Cathie Wood' }, [], { stockPages: new Map(), profile: null, allGurus: [] });
    expect(other).toContain('<small>(Cathie Wood)</small>');
  });

  it('DB 표기 정리 마이그레이션은 워렌만 바꾸고 다시 돌려도 같다', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE public.gurus (id text primary key, name_kr text, description text);
      INSERT INTO public.gurus VALUES
        ('warren-buffett', '워렌 버핏', '가치투자의 살아있는 전설.'),
        ('terry-smith', '테리 스미스', '영국의 워렌 버핏.'),
        ('cathie-wood', '캐시 우드', NULL);`);
    const sql = read('supabase/migrations/20261221230649_warren_spelling_v18_5.sql');
    await db.exec(sql);
    await db.exec(sql);
    const { rows } = await db.query('SELECT id, name_kr, description FROM public.gurus ORDER BY id');
    expect(rows).toEqual([
      { id: 'cathie-wood', name_kr: '캐시 우드', description: null },
      { id: 'terry-smith', name_kr: '테리 스미스', description: '영국의 워런 버핏.' },
      { id: 'warren-buffett', name_kr: '워런 버핏', description: '가치투자의 살아있는 전설.' },
    ]);
    await db.close();
  });
});

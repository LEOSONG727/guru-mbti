// ─────────────────────────────────────────────────────────────
// v10 검색 노출: `vite build` 다음에 실행 (npm run build 에 포함)
//
//   1) Supabase 공개 스냅샷(dataset_snapshots 'latest', 익명 읽기 가능)을 받는다
//   2) dist/ 에 구루·종목·안내 페이지 HTML, sitemap.xml, robots.txt 를 쓴다
//
// 스냅샷을 못 받으면(키 없음·네트워크 오류) 안내 페이지만 만들고 빌드는 계속한다 (사이트가 멈추면 안 되므로).
// 로컬 테스트: SEO_SNAPSHOT_FILE=스냅샷.json (payload 객체 또는 [{payload}] 배열) 로 파일에서 읽을 수 있다.
// ─────────────────────────────────────────────────────────────
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapGuruRow, mapHoldingRow, latestSnapshotOnly } from '../src/lib/consensus.js';
import { buildCompactSnapshot, expandCompactSnapshot, finalizeDataset } from '../src/lib/datasetCore.js';
import { SITE_URL } from '../src/lib/site.js';
import { GURUS_LIST } from '../src/data/gurusList.js';
import { buildSeoPages, buildSitemap, buildRobots, buildRss, collectCards } from './lib/seo/render.js';
import { renderOgCards } from './lib/ogcards.js';
import { ARCHIVE_GURUS, normalizeGuruArchive, normalizeQuarterIndex, normalizeStockHistory } from '../src/lib/quarters.js';
import { normalizeSignalPayload } from '../src/lib/signalSource.js';
import { readJsonIfExists } from './lib/jsonFile.js';
import { normalizeTimeMachine } from '../src/lib/timeMachine.js';
import { mapSeasonRow } from '../src/lib/predict.js';
import { SEASONS_QUERY } from '../src/lib/predictApi.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

async function loadEnvLocal() {
  // vite 와 같은 규칙: .env, .env.local (이미 있는 환경변수는 덮지 않음)
  for (const f of ['.env', '.env.local']) {
    try {
      const txt = await readFile(path.join(ROOT, f), 'utf8');
      for (const line of txt.split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    } catch {
      /* 파일 없음 */
    }
  }
}

export function datasetFromPayload(p) {
  if (!p || (p.version !== 1 && p.version !== 2) || !Array.isArray(p.gurus)) throw new Error('스냅샷 형식이 맞지 않습니다');
  const expanded = expandCompactSnapshot(p);
  if (!expanded) throw new Error('스냅샷에 보유 종목이 없습니다');
  return {
    data: finalizeDataset(
      { gurus: expanded.gurus.map(mapGuruRow), holdings: latestSnapshotOnly(expanded.holdings.map(mapHoldingRow)), lastSyncedAt: expanded.lastSyncedAt },
      'live',
    ),
    lastmod: p.lastRun?.finished_at || p.builtAt || null,
  };
}

/** 공개 읽기 테이블을 받는다 (세 번까지) */
async function fetchRows(query, label) {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 없습니다');
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/${query}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      console.warn(`[seo] ${label} 받기 실패 (${attempt}/3): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastErr;
}

async function fetchPayload() {
  if (process.env.SEO_SNAPSHOT_FILE) {
    const j = JSON.parse(await readFile(process.env.SEO_SNAPSHOT_FILE, 'utf8'));
    return Array.isArray(j) ? j[0]?.payload : j.payload || j;
  }
  const rows = await fetchRows('dataset_snapshots?id=eq.latest&select=payload', '스냅샷');
  if (!rows?.[0]?.payload) throw new Error('스냅샷 행이 없습니다');
  return rows[0].payload;
}

/** v25: 예측 게임의 최근 시즌. 못 받으면 빈 목록 (화면이 서버에서 직접 읽는다) */
async function fetchSeasons() {
  try {
    return await fetchRows(SEASONS_QUERY, '예측 시즌');
  } catch (err) {
    console.warn(`[seo] 예측 시즌 없이 만듭니다: ${err.message}`);
    return [];
  }
}

export const MIN_GURUS_FOR_PRODUCTION = 20;
/**
 * v25: 운영 배포는 데이터가 있어야만 한다. 전에는 배포하는 순간 Supabase 가 응답하지 않으면
 * 구루·종목 페이지가 모두 빠진 빈 사이트가 그대로 공개됐다 → 빌드를 실패시켜 Vercel 이 지금 사이트를 유지하게 한다.
 */
export function assertPublishable(data, env = process.env) {
  if (env.VERCEL_ENV !== 'production') return;
  const n = data?.gurus?.length || 0;
  if (n < MIN_GURUS_FOR_PRODUCTION) throw new Error(`운영 배포를 멈춥니다: 13F 데이터를 받지 못했습니다 (구루 ${n}곳). 지금 열려 있는 사이트는 그대로 유지됩니다.`);
}

/** v27: 저장소에 쌓아 둔 분기 기록·종목 추이. 없으면 그 부분만 빠진다 */
export async function loadHistory(dir = path.join(ROOT, 'public', 'data')) {
  const read = (f) => readJsonIfExists(path.join(dir, f), { label: f });
  const gurus = {};
  for (const id of ARCHIVE_GURUS) {
    const a = normalizeGuruArchive(await read(path.join('quarters', `${id}.json`)));
    if (a) gurus[id] = a;
  }
  return { gurus, index: normalizeQuarterIndex(await read(path.join('quarters', 'index.json'))), stocks: normalizeStockHistory(await read('stock-history.json')) };
}

const EMPTY = { status: 'ready', gurus: [], allGurus: [], gurusById: {}, holdingsByGuru: {}, stocks: [], quarter: null };

async function main() {
  await loadEnvLocal();
  const template = await readFile(path.join(DIST, 'index.html'), 'utf8');

  let data = EMPTY;
  let lastmod = null;
  let rawPayload = null;
  try {
    const payload = await fetchPayload();
    ({ data, lastmod } = datasetFromPayload(payload));
    rawPayload = payload;
  } catch (err) {
    console.warn(`[seo] ⚠️ 데이터 없이 안내 페이지만 만듭니다: ${err.message}`);
  }
  assertPublishable(data);
  const seasonRows = await fetchSeasons();

  const profiles = Object.fromEntries(GURUS_LIST.map((g) => [g.id, g]));
  // 주가·시그널 스냅샷이 없으면 레이더·1Y 요약은 안내 텍스트로 폴백 (깨진 파일이면 경고를 남긴다)
  const prices = await readJsonIfExists(path.join(ROOT, 'public', 'data', 'prices.json'), { label: 'prices.json' });
  const rawSignals = await readJsonIfExists(path.join(ROOT, 'public', 'data', 'signals.json'), { label: 'signals.json' });
  const timeMachine = normalizeTimeMachine(await readJsonIfExists(path.join(ROOT, 'public', 'data', 'timemachine.json'), { label: 'timemachine.json' }));
  let signals = null;
  if (rawSignals) {
    // v18.2: 화면과 같은 정리(근거 없는 종목 태그 제거 등)를 검색용 페이지에도 적용
    const norm = normalizeSignalPayload(rawSignals);
    signals = norm.status === 'ready' ? { ...rawSignals, signals: norm.signals } : null;
  }
  const history = await loadHistory();
  await rm(path.join(DIST, 'og', 'c'), { recursive: true, force: true });
  const ogImages = process.env.SKIP_OG === '1' ? new Map() : await renderOgCards(collectCards(data, { history }), { root: ROOT, dist: DIST });
  const { files, urls, rssItems } = buildSeoPages(data, template, { siteUrl: SITE_URL, profiles, lastmod, prices, signals, timeMachine, season: mapSeasonRow(seasonRows[0]), history, ogImages });

  await rm(path.join(DIST, 'guru'), { recursive: true, force: true });
  await rm(path.join(DIST, 'stock'), { recursive: true, force: true });
  await rm(path.join(DIST, 'mbti'), { recursive: true, force: true }); // public/og/mbti 이미지는 dist/og/mbti 라 안전
  await rm(path.join(DIST, 'duo'), { recursive: true, force: true }); // public/og/duo 이미지는 dist/og/duo 라 안전
  await rm(path.join(DIST, 'newyear'), { recursive: true, force: true }); // public/og/newyear 이미지는 dist/og/newyear 라 안전
  await rm(path.join(DIST, 'match'), { recursive: true, force: true }); // public/og/match 이미지도 dist/og/match 라 안전
  await rm(path.join(DIST, 'vs'), { recursive: true, force: true });
  await rm(path.join(DIST, 'themes'), { recursive: true, force: true });
  await rm(path.join(DIST, 'quarters'), { recursive: true, force: true });
  await rm(path.join(DIST, 'read'), { recursive: true, force: true });
  await rm(path.join(DIST, 'data', 'snapshot.json'), { force: true }); // public/data/prices.json 은 유지
  for (const f of files) {
    const out = path.join(DIST, f.file);
    if (!out.startsWith(DIST + path.sep)) throw new Error(`잘못된 파일 경로: ${f.file}`);
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, f.html);
  }
  if (rawPayload) {
    const v1Bytes = Buffer.byteLength(JSON.stringify(rawPayload), 'utf8');
    const compact = rawPayload.version === 2 ? rawPayload : buildCompactSnapshot(rawPayload);
    const compactJson = JSON.stringify(compact);
    const v2Bytes = Buffer.byteLength(compactJson, 'utf8');
    const snapOut = path.join(DIST, 'data', 'snapshot.json');
    await mkdir(path.dirname(snapOut), { recursive: true });
    await writeFile(snapOut, compactJson);
    const savedPct = v1Bytes ? (((v1Bytes - v2Bytes) / v1Bytes) * 100).toFixed(1) : '0.0';
    console.log(`[seo] 정적 스냅샷 dist/data/snapshot.json (${(v1Bytes / 1024).toFixed(1)}KB -> ${(v2Bytes / 1024).toFixed(1)}KB, -${savedPct}%)`);
  }
  // v25: 첫 화면의 D-day 와 서버를 못 읽을 때의 예비 문제가 언제나 지금 시즌을 따르게 한다
  if (seasonRows.length) {
    await mkdir(path.join(DIST, 'data'), { recursive: true });
    await writeFile(path.join(DIST, 'data', 'predict.json'), JSON.stringify(seasonRows));
  }
  await writeFile(path.join(DIST, 'sitemap.xml'), buildSitemap(urls, SITE_URL));
  await writeFile(path.join(DIST, 'robots.txt'), buildRobots(SITE_URL));
  await writeFile(path.join(DIST, 'rss.xml'), buildRss(rssItems, SITE_URL, { buildDate: lastmod })); // v14: 네이버 RSS 제출용

  const gurus = files.filter((f) => /^guru\/[^/]+$/.test(f.file)).length;
  const quarterPages = files.filter((f) => /^guru\/[^/]+\/|^quarters\//.test(f.file)).length;
  const stocks = files.filter((f) => f.file.startsWith('stock/')).length;
  const types = files.filter((f) => f.file.startsWith('mbti/')).length;
  const matches = files.filter((f) => f.file.startsWith('match/')).length;
  const vsPages = files.filter((f) => f.file.startsWith('vs/')).length;
  const themePages = files.filter((f) => f.file.startsWith('themes/')).length;
  const reads = files.filter((f) => f.file.startsWith('read/')).length;
  console.log(`[seo] 페이지 ${files.length}개 (구루 ${gurus} · 종목 ${stocks} · 투자 MBTI 유형 ${types} · 닮은 구루 공유 ${matches} · VS ${vsPages} · 테마 ${themePages} · 분기 기록 ${quarterPages} · 읽을거리 ${reads}) · sitemap 주소 ${urls.length}개 · RSS ${Math.min(rssItems.length, 50)}개`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[seo] 실패:', err);
    process.exit(1);
  });
}

#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v24 스레드·X 자동 게시
//   node scripts/run_social.js filings            # 새로 올라온 13F (SEC 동기화 뒤)
//   node scripts/run_social.js weekly             # 공시가 없는 주의 글 한 편 (화·금)
//   node scripts/run_social.js weekly --dry-run   # 올리지 않고 scripts/out/social/ 에 글·이미지만 저장
//   node scripts/run_social.js filings --sample   # 최신 분기 공시를 오늘 나온 것처럼 만들어 미리보기 (항상 dry-run)
//
//   켜는 법: 저장소 비밀값에 THREADS_ACCESS_TOKEN 을 넣으면 스레드, X_API_KEY·X_API_SECRET·X_ACCESS_TOKEN·X_ACCESS_SECRET 을 넣으면 X.
//   끄는 법: 저장소 변수 SOCIAL_PAUSED=true (비밀값은 그대로 두고 멈춘다)
//   이미지 도구(@resvg/resvg-js)와 글꼴은 워크플로가 SOCIAL_TOOLS_DIR 에 설치한다.
// ─────────────────────────────────────────────────────────────
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIRST_SEASON } from '../src/data/predictSeasons.js';
import { mapGuruRow, mapHoldingRow, latestSnapshotOnly } from '../src/lib/consensus.js';
import { expandCompactSnapshot, finalizeDataset } from '../src/lib/datasetCore.js';
import { mapSeasonRow } from '../src/lib/predict.js';
import { todayKst } from '../src/lib/season.js';
import { normalizeTimeMachine } from '../src/lib/timeMachine.js';
import { createRenderer } from './lib/social/card.js';
import { createThreadsClient, createXClient, xKeysFromEnv } from './lib/social/clients.js';
import { readyThreadsToken, runSocial } from './lib/social/run.js';
import { createSocialStore } from './lib/social/store.js';
import { createSupabaseDb, getSupabaseFromEnv, loadEnv, parseArgs } from './lib/runtime.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'scripts', 'out', 'social');

async function loadSource(db, supabase, { sample, now }) {
  const must = ({ data, error }, what) => {
    if (error) throw new Error(`${what}: ${error.message}`);
    return data;
  };
  let gurus = await db.listAlertGurus();
  if (sample) {
    const last = gurus.map((g) => g.period_of_report).filter(Boolean).sort().pop();
    gurus = gurus.map((g) => (g.period_of_report === last ? { ...g, filing_date: todayKst(now) } : g));
  }
  const holdings = await db.listAlertHoldings(gurus.map((g) => g.id));
  const e = expandCompactSnapshot(must(await supabase.from('dataset_snapshots').select('payload').eq('id', 'latest').single(), 'dataset_snapshots').payload);
  if (!e) throw new Error('스냅샷 형식이 맞지 않습니다');
  const data = finalizeDataset({ gurus: e.gurus.map(mapGuruRow), holdings: latestSnapshotOnly(e.holdings.map(mapHoldingRow)), lastSyncedAt: e.lastSyncedAt }, 'live');
  const row = must(await supabase.from('predict_seasons').select('*').order('period', { ascending: false }).limit(1), 'predict_seasons')[0];
  let tm = null;
  try {
    const raw = normalizeTimeMachine(JSON.parse(await readFile(path.join(ROOT, 'public', 'data', 'timemachine.json'), 'utf8')));
    // 닷새 넘게 갱신되지 않은 수익률은 쓰지 않는다
    if (raw && now.getTime() - new Date(raw.updatedAt).getTime() < 5 * 86400000) tm = { status: 'ready', ...raw };
  } catch {
    /* 파일이 없으면 타임머신 글은 건너뛴다 */
  }
  return { gurus, holdings, data, tm, season: mapSeasonRow(row) || FIRST_SEASON };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.positional[0];
  if (!['filings', 'weekly'].includes(mode)) throw new Error('사용법: node scripts/run_social.js <filings|weekly> [--dry-run] [--sample]');
  const env = loadEnv();
  const sample = args.has('--sample');
  let dryRun = args.has('--dry-run') || sample;
  if (!dryRun && String(env.SOCIAL_PAUSED).toLowerCase() === 'true') {
    console.log('[social] SOCIAL_PAUSED=true — 게시를 쉽니다');
    return;
  }
  const xKeys = xKeysFromEnv(env);
  if (!dryRun && !env.THREADS_ACCESS_TOKEN && !xKeys) {
    console.log('[social] 연결된 계정이 없어 미리보기만 만듭니다');
    dryRun = true;
  }
  const now = new Date();
  const supabase = getSupabaseFromEnv(env);
  const db = createSupabaseDb(supabase);
  const store = createSocialStore(supabase, { secret: env.SUPABASE_SERVICE_ROLE_KEY });
  const channels = [];
  if (!dryRun) {
    // 비밀값을 지우면 저장해 둔 토큰이 있어도 올리지 않는다
    if (env.THREADS_ACCESS_TOKEN) channels.push(await readyThreadsToken({ envToken: env.THREADS_ACCESS_TOKEN, store, createClient: (token) => createThreadsClient({ token }), now }));
    if (xKeys) channels.push(createXClient({ keys: xKeys }));
  }
  const tools = path.resolve(env.SOCIAL_TOOLS_DIR || path.join(ROOT, 'node_modules'));
  const { Resvg } = createRequire(path.join(tools, 'x.js'))(path.join(tools, '@resvg', 'resvg-js'));
  const render = await createRenderer({
    root: ROOT,
    ResvgClass: Resvg,
    fontDirs: [path.join(tools, 'pretendard', 'dist', 'public', 'static'), path.join(tools, '@expo-google-fonts', 'chakra-petch', '700Bold')],
  });
  if (dryRun) await mkdir(OUT, { recursive: true });
  const result = await runSocial({
    mode,
    channels,
    store,
    render,
    source: await loadSource(db, supabase, { sample, now }),
    dryRun,
    now,
    preview: async (post, png) => {
      const base = path.join(OUT, post.key.replace(/[^a-z0-9-]+/gi, '_'));
      await writeFile(`${base}.png`, png);
      await writeFile(`${base}.txt`, `── 스레드 ──\n${post.text}\n\n── X ──\n${post.xText}\n`);
      console.log(`\n${post.text}\n`);
    },
  });
  console.log(`[social] 게시 ${result.posted} · 실패 ${result.failed} · 미리보기 ${result.previewed}`);
  if (result.failed) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[social] 중단: ${err.message}`);
    process.exit(1);
  });
}

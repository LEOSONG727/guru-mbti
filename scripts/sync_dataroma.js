#!/usr/bin/env node
// Dataroma 13F → Supabase 동기화 (운영 스크립트)
//
// 사용법
//   node scripts/sync_dataroma.js                 # 전체 동기화
//   node scripts/sync_dataroma.js warren-buffett  # 특정 구루만
//   node scripts/sync_dataroma.js --dry-run       # 수집·검증만 (DB 쓰기 없음, scripts/out/ 에 JSON 저장)
//   옵션: --no-exits (전량매도 내역 생략)  --allow-shrink (구루 수 급감 가드 해제)
import fs from 'node:fs';
import path from 'node:path';
import { runSync } from './lib/sync_core.js';
import { loadEnv, getSupabaseFromEnv, createSupabaseDb, createFetchHtml, parseArgs } from './lib/runtime.js';

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const env = loadEnv();

  let db = null;
  try {
    db = createSupabaseDb(getSupabaseFromEnv(env));
  } catch (err) {
    if (!dryRun) throw err;
    console.warn(`[DRY-RUN] Supabase 미설정 — DB 비교 없이 수집·검증만 수행합니다. (${err.message})`);
  }

  const { summary, snapshots } = await runSync(
    { fetchHtml: createFetchHtml(), db },
    {
      dryRun,
      onlyGuru: args.positional[0] || null,
      withExits: !args.has('--no-exits'),
      allowShrink: args.has('--allow-shrink'),
      delayMs: Number(env.SYNC_DELAY_MS || 3000),
    },
  );

  if (dryRun) {
    const outDir = path.resolve('scripts/out');
    fs.mkdirSync(outDir, { recursive: true });
    const file = path.join(outDir, `dataroma_snapshot_${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify({ summary, snapshots }, null, 2));
    console.log(`[DRY-RUN] 스냅샷 저장: ${file}`);
  }
  console.log(`=== 동기화 완료 === ${JSON.stringify(summary)}`);
}

main().catch((err) => {
  console.error(`\n[FATAL] ${err.name}: ${err.message}`);
  console.error('기존 Supabase 데이터는 변경되지 않았거나(검증 단계 실패), 구루 단위로 일관성이 유지됩니다.');
  process.exit(1);
});

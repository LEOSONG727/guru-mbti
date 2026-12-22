#!/usr/bin/env node
// SEC EDGAR 공식 13F-HR → Supabase 동기화 (운영 스크립트, v3)
//
//   node scripts/sync_sec_13f.js                  # 전체 동기화
//   node scripts/sync_sec_13f.js warren-buffett   # 특정 구루만
//   node scripts/sync_sec_13f.js --dry-run        # 수집·검증만 (DB 쓰기 없음, scripts/out/ 에 JSON 저장)
//   옵션: --no-figi (CUSIP→티커 변환 생략)  --allow-shrink
// 환경변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEC_USER_AGENT, OPENFIGI_API_KEY(선택)
import fs from 'node:fs';
import path from 'node:path';
import { runSecSync } from './lib/sec/sync_sec_core.js';
import { createSecClient, DEFAULT_SEC_UA } from './lib/sec/client.js';
import { SEC_GURUS } from './sec_gurus_cik.js';
import { loadEnv, getSupabaseFromEnv, createSupabaseDb, parseArgs } from './lib/runtime.js';

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const env = loadEnv();

  let db = null;
  try {
    db = createSupabaseDb(getSupabaseFromEnv(env));
  } catch (err) {
    if (!dryRun) throw err;
    console.warn(`[DRY-RUN] Supabase 미설정 — CUSIP 캐시·DB 비교 없이 수집·검증만 합니다. (${err.message})`);
  }

  const userAgent = env.SEC_USER_AGENT || DEFAULT_SEC_UA;
  if (userAgent === DEFAULT_SEC_UA) console.warn('[SEC] SEC_USER_AGENT 미설정 — 기본값 사용. 실제 연락 가능한 이메일로 설정하세요.');

  const { summary, snapshots, portfolioRows, quarterlyRows } = await runSecSync(
    { sec: createSecClient({ userAgent }), splitFetch: globalThis.fetch, db },
    {
      gurus: SEC_GURUS,
      dryRun,
      onlyGuru: args.positional[0] || null,
      noFigi: args.has('--no-figi'),
      openFigiKey: env.OPENFIGI_API_KEY || null,
      allowShrink: args.has('--allow-shrink'),
      historyQuarters: Number(env.SEC_HISTORY_QUARTERS || 6),
    },
  );

  if (dryRun) {
    const outDir = path.resolve('scripts/out');
    fs.mkdirSync(outDir, { recursive: true });
    const file = path.join(outDir, `sec13f_snapshot_${Date.now()}.json`);
    const perGuru = snapshots.map((s) => ({
      id: s.guru.id,
      secName: s.secName,
      period: s.curr.period,
      prevPeriod: s.prev?.period || null,
      filingUrl: s.curr.filingUrl,
      stale: s.isStale,
      top5: s.top5,
      rows: portfolioRows.get(s.guru.id),
      historyQuarters: s.loaded.length,
      quarterlyRowCount: quarterlyRows.get(s.guru.id).length,
    }));
    fs.writeFileSync(file, JSON.stringify({ summary, perGuru }, null, 2));
    console.log(`[DRY-RUN] 스냅샷 저장: ${file}`);
  }
  console.log(`=== SEC 13F 동기화 완료 ===\n${JSON.stringify(summary, null, 2)}`);
}

main().catch((err) => {
  console.error(`\n[FATAL] ${err.name}: ${err.message}`);
  console.error('검증 단계에서 중단되었다면 DB 는 변경되지 않았습니다.');
  process.exit(1);
});

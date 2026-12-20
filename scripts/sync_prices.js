#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// Yahoo Finance v8 일일 주가 스냅샷 동기화 → public/data/prices.json
// 실행: node scripts/sync_prices.js
// ─────────────────────────────────────────────────────────────
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncPrices } from './lib/prices.js';
import { readJsonIfExists } from './lib/jsonFile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'prices.json');
const LOCAL_SNAPSHOT = path.join(ROOT, 'public', 'data', 'snapshot.json');

async function readExisting(filePath) {
  return readJsonIfExists(filePath, { label: path.basename(filePath) });
}

export async function main() {
  const existingData = await readExisting(OUT_FILE);
  const { payload, stats } = await syncPrices({
    existingData,
    localSnapshotPath: LOCAL_SNAPSHOT,
    logger: console,
  });

  if (stats.total < 10 || !payload.benchmarks?.SPY || !payload.benchmarks?.QQQ) {
    throw new Error(`유효한 주가 수집 결과가 부족합니다 (total=${stats.total}, SPY=${Boolean(payload.benchmarks?.SPY)}, QQQ=${Boolean(payload.benchmarks?.QQQ)})`);
  }

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `[prices] 저장 완료: ${OUT_FILE} (총 ${stats.total}개 티커 · 신규수집 ${stats.fetched} · 캐시유지 ${stats.cached} · 실패 ${stats.failed})`,
  );
  return { payload, stats };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('[prices] 동기화 실패:', err);
    process.exit(1);
  });
}

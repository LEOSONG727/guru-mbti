#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// Yahoo Finance v8 일일 주가 스냅샷 동기화 → public/data/prices.json
// 실행: node scripts/sync_prices.js
// ─────────────────────────────────────────────────────────────
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { priceSyncProblem, syncPrices } from './lib/prices.js';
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

  // v25: 대부분 예전 값이면 저장하지 않는다 (날짜만 새것인 옛 주가가 올라가지 않게). 사이트에는 지난 파일이 그대로 남는다
  const problem = priceSyncProblem(stats);
  if (problem) throw new Error(`${problem} — 기존 주가 파일을 그대로 둡니다`);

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

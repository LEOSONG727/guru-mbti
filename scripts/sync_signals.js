#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v18 구루 실시간 발언 · SEC 13D/Form 4 속보 동기화 → public/data/signals.json
// 실행: node scripts/sync_signals.js
// ─────────────────────────────────────────────────────────────
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncSignals } from './lib/signals.js';
import { readJsonIfExists } from './lib/jsonFile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'signals.json');

async function loadEnvLocal() {
  for (const f of ['.env', '.env.local']) {
    try {
      const txt = await readFile(path.join(ROOT, f), 'utf8');
      for (const line of txt.split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] === undefined) {
          process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
        }
      }
    } catch {
      /* 파일 없음 */
    }
  }
}

async function readExisting(filePath) {
  return readJsonIfExists(filePath, { label: path.basename(filePath) });
}

export async function main() {
  await loadEnvLocal();
  const existingData = await readExisting(OUT_FILE);
  const apiKey = process.env.GEMINI_API_KEY || '';
  const secUserAgent = process.env.SEC_USER_AGENT || '13FArcade 13farcade@gmail.com';

  const payload = await syncSignals({
    existingData,
    apiKey,
    secUserAgent,
    logger: console,
  });

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `[signals] 저장 완료: ${OUT_FILE} (총 ${payload.stats.total}건 · SEC ${payload.stats.secFetched} · RSS ${payload.stats.newsFetched} · AI요약 ${payload.stats.aiSummarized} · GeminiKey=${Boolean(apiKey)})`,
  );
  return payload;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('[signals] 동기화 실패:', err);
    process.exit(1);
  });
}

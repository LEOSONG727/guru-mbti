#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v18 구루 실시간 발언 · SEC 13D/Form 4 속보 동기화 → public/data/signals.json
// 실행: node scripts/sync_signals.js
//       node scripts/sync_signals.js --dry-run       # 모아서 결과만 출력 (파일을 쓰지 않음)
//       node scripts/sync_signals.js --check-models  # 요약에 쓰는 AI 모델이 하나씩 응답하는지 확인
// ─────────────────────────────────────────────────────────────
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { signalSyncProblem, syncSignals } from './lib/signals.js';
import { GEMINI_MODELS, askGemini } from './lib/signals/ai.js';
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

async function checkModels(key) {
  if (!key) throw new Error('GEMINI_API_KEY 가 없습니다');
  let ok = 0;
  for (const model of GEMINI_MODELS) {
    const r = await askGemini(model, 'Return exactly this JSON array and nothing else: [{"idx":0,"relevant":true}]', { key });
    if (r.rows) ok += 1;
    console.log(`[signals:gemini] ${model}: ${r.rows ? '정상' : `실패 (${r.error})`}`);
  }
  if (!ok) throw new Error('응답하는 AI 모델이 하나도 없습니다');
}

export async function main(argv = process.argv.slice(2)) {
  await loadEnvLocal();
  if (argv.includes('--check-models')) return checkModels(process.env.GEMINI_API_KEY || '');
  const dryRun = argv.includes('--dry-run');
  const existingData = await readExisting(OUT_FILE);
  const apiKey = process.env.GEMINI_API_KEY || '';
  const secUserAgent = process.env.SEC_USER_AGENT || '13FArcade 13farcade@gmail.com';

  const payload = await syncSignals({
    existingData,
    apiKey,
    secUserAgent,
    logger: console,
  });

  const problem = signalSyncProblem(payload.stats);
  if (problem) throw new Error(`${problem} — 기존 파일을 그대로 둡니다`);
  if (!dryRun) {
    await mkdir(path.dirname(OUT_FILE), { recursive: true });
    await writeFile(OUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }
  console.log(`[signals] AI 요약 요청 ${payload.stats.ai.asked}건 · 실패 ${payload.stats.ai.failed}건 · 사용한 모델 ${JSON.stringify(payload.stats.ai.models)}`);
  console.log(
    `[signals] ${dryRun ? '미리보기' : '저장 완료'}: ${OUT_FILE} (총 ${payload.stats.total}건 · SEC ${payload.stats.secFetched} · RSS ${payload.stats.newsFetched} · AI요약 ${payload.stats.aiSummarized} · GeminiKey=${Boolean(apiKey)})`,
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

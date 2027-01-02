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
import { GEMINI_MODELS, askGemini, buildGeminiPrompt } from './lib/signals/ai.js';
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

// 모델을 견줄 때 쓰는 실제 기사 제목 (2026년 12월). 셋째는 투자와 무관해 걸러져야 한다
const SAMPLES = [
  { guruNameKr: '브래드 거스트너', guruNameEn: 'Brad Gerstner', firm: 'Altimeter Capital', rawType: 'interview', sourceName: 'CNBC', publishedAt: '2026-12-23', rawTitle: 'Altimeter’s Gerstner got back into buying Nvidia and CoreWeave after stocks got ‘too cheap to ignore’' },
  { guruNameKr: '체이스 콜먼', guruNameEn: 'Chase Coleman', firm: 'Tiger Global', rawType: 'news', sourceName: '24/7 Wall St.', publishedAt: '2026-12-23', rawTitle: 'Coatue and Tiger Global Own $3 Billion of Broadcom. After a 6-Month Downturn, Baird Says 76% Returns Are Coming' },
  { guruNameKr: '스탠리 드러켄밀러', guruNameEn: 'Stanley Druckenmiller', firm: 'Duquesne Family Office', rawType: 'news', sourceName: 'Duquesne University', publishedAt: '2026-12-23', rawTitle: 'Duquesne\'s New Pittsburgh Promise Plus Full-Tuition Guarantee Program' },
];

/** 모델마다 같은 기사를 요약시켜 응답 여부·걸린 시간·결과를 나란히 보여 준다 */
async function checkModels(key) {
  if (!key) throw new Error('GEMINI_API_KEY 가 없습니다');
  let ok = 0;
  for (const model of GEMINI_MODELS) {
    const results = [];
    for (let i = 0; i < 3; i += 1) {
      const started = Date.now();
      const r = await askGemini(model, buildGeminiPrompt(SAMPLES), { key });
      results.push({ ...r, sec: ((Date.now() - started) / 1000).toFixed(1) });
    }
    const good = results.find((r) => r.rows);
    if (good) ok += 1;
    console.log(`[signals:gemini] ${model}: ${results.map((r) => (r.rows ? `정상 ${r.sec}초` : `실패 ${r.error} ${r.sec}초`)).join(' · ')}`);
    for (const row of good?.rows || []) console.log(`    ${row.relevant === false ? '제외' : '채택'} | ${row.titleKr || '-'} | ${row.summaryKr || '-'} | ${(row.tickers || []).join(',')} | ${row.stance}`);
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
  if (dryRun) {
    for (const s of payload.signals) console.log(`  ${String(s.publishedAt).slice(0, 10)} | ${s.guruNameKr} | ${s.from13F ? '지난 13F' : s.type} | ${s.stance} | ${s.titleKr} | ${(s.tickers || []).join(',')}`);
  } else {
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

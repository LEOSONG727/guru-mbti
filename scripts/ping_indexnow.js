#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v27 바뀐 주소를 네이버·빙에 알린다 (indexnow.yml 이 매일 실행)
//   node scripts/ping_indexnow.js --dry-run   # 보내지 않고 몇 개가 바뀌었는지만
//   node scripts/ping_indexnow.js [--wait]    # --wait: 방금 올린 배포가 열릴 때까지 기다린다 (열쇠 파일 기준)
//   기억 파일(.indexnow/state.json)은 GitHub Actions 캐시에 둔다. 사라지면 전체를 한 번 더 알릴 뿐이다.
// ─────────────────────────────────────────────────────────────
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL } from '../src/lib/site.js';
import { INDEXNOW_KEY, notifyAll, parseSitemap } from './lib/indexnow.js';
import { readJsonIfExists } from './lib/jsonFile.js';
import { MIN_SITEMAP_URLS } from './lib/ops/health.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_FILE = process.env.INDEXNOW_STATE || path.join(ROOT, '.indexnow', 'state.json');
const MIN_URLS = MIN_SITEMAP_URLS; // 반쯤 된 배포의 sitemap 으로 '사라진 주소'를 잘못 알리지 않게
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': '13farcade-indexnow' }, signal: AbortSignal.timeout(20000) });
    return { status: res.status, text: await res.text() };
  } catch (err) {
    return { status: 0, text: '', error: err.message };
  }
};

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const deadline = Date.now() + (args.has('--wait') ? 15 * 60000 : 0);
  const keyUrl = `${SITE_URL}/${INDEXNOW_KEY}.txt`;
  let keyOk = false;
  for (;;) {
    keyOk = (await get(keyUrl)).text.trim() === INDEXNOW_KEY;
    if (keyOk || dryRun || Date.now() >= deadline) break;
    await sleep(20000);
  }
  if (!keyOk && !dryRun) throw new Error(`열쇠 파일이 열리지 않습니다: ${keyUrl}`);

  const map = await get(`${SITE_URL}/sitemap.xml`);
  const current = parseSitemap(map.text, SITE_URL);
  const n = Object.keys(current).length;
  if (map.status !== 200 || n < MIN_URLS) throw new Error(`sitemap 을 읽지 못했습니다 (HTTP ${map.status}, 주소 ${n}개)`);

  const { state, results } = await notifyAll({ state: (await readJsonIfExists(STATE_FILE)) || {}, current, siteUrl: SITE_URL, dryRun });
  for (const r of results) {
    const what = !r.count ? '바뀐 주소 없음' : dryRun ? `알릴 주소 ${r.count}개 (보내지 않음)` : r.ok ? `주소 ${r.count}개 접수 (HTTP ${r.status})` : `거절 (HTTP ${r.status}) ${r.detail}`;
    console.log(`[indexnow] ${r.name}: ${what}`);
    if (!r.ok) console.log(`::warning::IndexNow ${r.name} 가 알림을 받지 않았습니다 (HTTP ${r.status}). 다음 실행에서 다시 보냅니다.`);
  }
  if (!dryRun) {
    await mkdir(path.dirname(STATE_FILE), { recursive: true });
    await writeFile(STATE_FILE, JSON.stringify(state));
  }
  if (results.every((r) => !r.ok)) throw new Error('모든 검색엔진이 알림을 받지 않았습니다');
}

main().catch((err) => {
  console.error(`[indexnow] 실패: ${err.message}`);
  process.exit(1);
});

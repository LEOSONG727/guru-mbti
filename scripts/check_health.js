#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v25 운영 사이트 점검 (ops-watch.yml 이 매일 실행)
//   node scripts/check_health.js           # 점검하고 결과만 출력
//   node scripts/check_health.js --issue   # 문제가 있으면 이슈를 열고, 없으면 닫는다
// ─────────────────────────────────────────────────────────────
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL } from '../src/lib/site.js';
import { readJsonIfExists } from './lib/jsonFile.js';
import { createIssueClient, syncIssue } from './lib/ops/issues.js';
import { MIN_SITEMAP_URLS } from './lib/indexnow.js';
import { LIVE_PAGES, deliveryProblems, freshnessProblems, healthReport, pageProblems, predictProblems, signalProblems } from './lib/ops/health.js';
import { getSupabaseFromEnv, loadEnv, parseArgs } from './lib/runtime.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = '13farcade-health-check';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 잠깐의 끊김으로 이슈가 열리지 않게 세 번까지 본다 */
async function get(url, { tries = 3, waitMs = 5000 } = {}) {
  let last = null;
  for (let i = 0; i < tries; i += 1) {
    if (i) await sleep(waitMs);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      last = { status: res.status, text: await res.text() };
      if (res.status === 200) return last;
    } catch (err) {
      last = { status: 0, text: '', error: err.message };
    }
  }
  return last;
}

async function checkPages(base) {
  const pages = [];
  let home = '';
  for (const p of LIVE_PAGES) {
    const r = await get(`${base}${p.path}`);
    if (p.path === '/') home = r.text;
    pages.push({ path: p.path, status: r.status, error: r.error, missing: r.status === 200 ? p.must.filter((m) => !r.text.includes(m)) : [] });
  }
  // 첫 화면이 가리키는 실행 파일이 실제로 있는지 (배포가 반쯤 된 상태)
  const script = home.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  const js = script ? await get(`${base}${script}`) : { status: 0, error: '첫 화면에 실행 파일이 없습니다' };
  pages.push({ path: script || '/assets', status: js.status, error: js.error });
  // v27: 거장 페이지의 공유 이미지가 열리는지 (배포 때 그림을 못 만들면 기본 이미지라 여기서는 문제로 보지 않는다)
  const guru = await get(`${base}/guru/warren-buffett`);
  const card = guru.text.match(/<meta property="og:image" content="([^"]+)"/)?.[1]?.replace(/^https?:\/\/[^/]+/, '');
  const img = card ? await get(`${base}${card.replace(/&amp;/g, '&')}`) : { status: 0, error: '공유 이미지 주소가 없습니다' };
  pages.push({ path: card?.split('?')[0] || '공유 이미지', status: img.status, error: img.error, missing: img.status === 200 && !img.text.includes('PNG') ? ['그림 파일'] : [] });
  const map = await get(`${base}/sitemap.xml`);
  const urls = (map.text.match(/<loc>/g) || []).length;
  pages.push({ path: '/sitemap.xml', status: map.status, error: map.error, missing: urls < MIN_SITEMAP_URLS ? [`주소 ${urls}개`] : [] });
  // v30: 없는 주소가 홈 화면으로 200 을 돌려주면 검색 로봇이 빈 페이지로 본다
  const none = await get(`${base}/no-such-page-health-check`);
  pages.push({ path: '없는 주소', status: none.status === 404 ? 200 : none.status || 0, error: none.status === 404 ? null : `404 대신 HTTP ${none.status}` });
  return pages;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = loadEnv();
  const base = env.HEALTH_SITE_URL || SITE_URL;
  const now = new Date();
  const problems = pageProblems(await checkPages(base));

  const live = {};
  for (const name of ['prices', 'timemachine', 'signals', 'snapshot']) {
    const r = await get(`${base}/data/${name}.json`);
    try {
      live[name] = JSON.parse(r.text);
    } catch {
      live[name] = null;
    }
  }
  const updated = { prices: live.prices?.updatedAt, timemachine: live.timemachine?.updatedAt, signals: live.signals?.updatedAt, snapshot: live.snapshot?.lastRun?.finished_at };
  const repo = {};
  for (const name of ['prices', 'timemachine', 'signals']) repo[name] = (await readJsonIfExists(path.join(ROOT, 'public', 'data', `${name}.json`)))?.updatedAt;
  problems.push(...freshnessProblems(updated, repo, now), ...signalProblems(live.signals?.signals, now));

  try {
    const db = getSupabaseFromEnv(env);
    const since = new Date(now.getTime() - 8 * 86400000).toISOString();
    const must = ({ data, error, count }, what) => {
      if (error) throw new Error(`${what}: ${error.message}`);
      return data ?? count ?? 0;
    };
    const seasons = must(await db.from('predict_seasons').select('id, period, status').order('period', { ascending: false }).limit(4), 'predict_seasons');
    const mailFailed = must(await db.from('alert_sends').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('updated_at', since), 'alert_sends');
    const socialFailed = must(await db.from('social_posts').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('created_at', since), 'social_posts');
    const tokens = must(await db.from('social_tokens').select('channel, expires_at'), 'social_tokens');
    problems.push(...predictProblems(seasons, now), ...deliveryProblems({ mailFailed, socialFailed, tokens }, now));
  } catch (err) {
    problems.push({ key: 'db', text: `데이터베이스에 연결하지 못했습니다 (${err.message})` });
  }

  console.log(`[health] 화면 ${LIVE_PAGES.length + 3}곳 · 데이터 갱신 ${JSON.stringify(updated)}`);
  console.log(problems.length ? problems.map((p) => `✗ ${p.text}`).join('\n') : '✓ 이상 없음');
  if (args.has('--issue')) {
    const url = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : '';
    const result = await syncIssue(createIssueClient({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY }), healthReport(problems, url));
    console.log(`[health] 이슈: ${result}`);
  }
  if (problems.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`[health] 점검 자체가 실패했습니다: ${err.message}`);
  process.exit(1);
});

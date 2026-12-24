#!/usr/bin/env node
// 13F 새 공시 알림 메일 (운영 스크립트, v9) — SEC 동기화 뒤에 실행한다.
//
//   node scripts/send_13f_alerts.js                    # 새 공시 요약을 만들고 신청자에게 발송
//   node scripts/send_13f_alerts.js --dry-run          # 요약만 만들어 scripts/out/ 에 저장 (DB 쓰기·발송 없음)
//   node scripts/send_13f_alerts.js --to me@example.com  # 그 주소 1곳에만 미리보기 발송 (DB 쓰기 없음)
//   node scripts/send_13f_alerts.js --preview          # 최신 분기 메일을 scripts/out/ 에 HTML·텍스트로만 저장 (발송·DB 쓰기 없음)
// 환경변수: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, ALERT_FROM_EMAIL, ALERT_REPLY_TO(선택, 비우면 사이트 문의 주소)
//   RESEND_API_KEY 가 없으면 요약 기록만 남기고 발송은 건너뛴다 (동기화 워크플로는 실패하지 않음).
import fs from 'node:fs';
import path from 'node:path';
import { runAlerts } from './lib/alerts/run_alerts.js';
import { createResendMailer, replyToFromEnv } from './lib/alerts/mailer.js';
import { loadEnv, getSupabaseFromEnv, createSupabaseDb } from './lib/runtime.js';
import { SITE_URL } from '../src/lib/site.js';

export const DEFAULT_FROM = '13F ARCADE <alerts@13farcade.com>';

function argValue(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] || null : null;
}

async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const testTo = argValue(argv, '--to');
  const preview = argv.includes('--preview');
  const env = loadEnv();
  const db = createSupabaseDb(getSupabaseFromEnv(env));
  const mailer = !preview && env.RESEND_API_KEY
    ? createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.ALERT_FROM_EMAIL || DEFAULT_FROM, replyTo: replyToFromEnv(env) })
    : null;

  const result = await runAlerts({ db, mailer }, { siteUrl: SITE_URL, dryRun, testTo, preview });
  if ((dryRun || preview) && result.html) {
    const outDir = path.resolve('scripts/out');
    fs.mkdirSync(outDir, { recursive: true });
    const base = path.join(outDir, preview ? 'alert_preview' : `alert_preview_${Date.now()}`);
    fs.writeFileSync(`${base}.html`, result.html);
    fs.writeFileSync(`${base}.txt`, result.text);
    console.log(`[${preview ? 'PREVIEW' : 'DRY-RUN'}] 미리보기 저장: ${base}.html / .txt`);
  }
  console.log(`=== 알림 메일: ${result.status} ===`);
  // v25: 일부만 실패해도 실행 결과에 드러나게 한다 (못 보낸 메일은 재시도 한도 안에서 다음 실행 때 다시 보낸다)
  if (result.failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`\n[FATAL] ${err.name}: ${err.message}`);
  process.exit(1);
});

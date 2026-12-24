#!/usr/bin/env node
// v25: 자동 작업 하나가 끝났을 때 실패면 이슈를 열고, 성공이면 닫는다 (ops-watch.yml). 설치한 패키지 없이 돈다.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createIssueClient, syncIssue } from './lib/ops/issues.js';

const WHAT = {
  'Sync Market Prices': '주가·따라사기 타임머신 갱신',
  'Sync Live Signals': '거장 소식(레이더) 갱신',
  'Sync SEC 13F': '13F 공시 동기화(예측 게임 채점·알림 메일 포함)',
  'Social weekly post': '스레드/X 주간 글 게시',
  CI: '코드 검사(main)',
};
const BAD = new Set(['failure', 'timed_out', 'startup_failure']);

/** @returns syncIssue 에 넘길 값, 건너뛸 결과(취소 등)면 null */
export function runReport({ name, conclusion, url }) {
  const title = `[자동 점검] ${WHAT[name] || name} 실패`;
  if (conclusion === 'success') return { title };
  if (!BAD.has(conclusion)) return null;
  return {
    title,
    signature: conclusion,
    body: [
      `**${WHAT[name] || name}** 작업이 실패로 끝났습니다. 사이트는 지난 데이터로 계속 열립니다.`,
      `실행 기록: ${url}`,
      '한 번의 실패는 다음 예약 실행 때 저절로 풀리는 일이 많습니다. 다음 실행이 성공하면 이 이슈는 스스로 닫힙니다. 하루가 지나도 열려 있으면 실행 기록의 빨간 단계를 확인해 주세요.',
    ].join('\n\n'),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const report = runReport({ name: env.RUN_NAME, conclusion: env.RUN_CONCLUSION, url: env.RUN_URL });
  if (!report) console.log(`[ops] ${env.RUN_NAME}: ${env.RUN_CONCLUSION} — 할 일 없음`);
  else console.log(`[ops] ${env.RUN_NAME}: ${env.RUN_CONCLUSION} → 이슈 ${await syncIssue(createIssueClient({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY }), report)}`);
}

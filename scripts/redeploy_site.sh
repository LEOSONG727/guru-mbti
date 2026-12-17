#!/usr/bin/env bash
# 데이터 동기화 뒤 Vercel 운영 사이트를 다시 배포한다 (sync-sec-13f.yml 마지막 단계).
# VERCEL_DEPLOY_HOOK_URL: Vercel 프로젝트 Settings → Git → Deploy Hooks 에서 main 브랜치로 만든 URL.
set -euo pipefail
if [ -z "${VERCEL_DEPLOY_HOOK_URL:-}" ]; then
  echo "VERCEL_DEPLOY_HOOK_URL 미설정 — 사이트 재배포를 건너뜁니다."
  exit 0
fi
code=$(curl -sS -X POST --retry 3 --retry-delay 10 -o /tmp/redeploy_resp.json -w '%{http_code}' "$VERCEL_DEPLOY_HOOK_URL")
echo "Vercel 재배포 요청: HTTP $code"
if [ "$code" -lt 200 ] || [ "$code" -ge 300 ]; then
  echo "재배포 요청 실패" >&2
  exit 1
fi

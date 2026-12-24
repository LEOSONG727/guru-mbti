#!/usr/bin/env bash
# v25: 동기화가 만든 데이터 파일을 main 에 올린다 (sync-prices.yml · sync-signals.yml 공용).
#   사용법: bash scripts/ci/push_data.sh "커밋 메시지" 파일...
#   다른 동기화가 같은 순간에 main 에 올리면 push 가 거절된다. 예전에는 한 번 거절되면 그날 데이터가 버려졌다
#   → 최신 main 위에 다시 얹어 최대 5번 시도한다.
set -euo pipefail
message="$1"; shift

for f in "$@"; do
  [ -f "$f" ] || continue
  # 깨진 JSON 은 올리지 않는다 (올라가면 화면이 그 데이터를 통째로 못 읽는다)
  node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$f" || { echo "JSON 형식 오류: $f" >&2; exit 1; }
  git add -- "$f"
done
if git diff --cached --quiet; then
  echo "바뀐 데이터가 없습니다"
  exit 0
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -m "$message"

for attempt in 1 2 3 4 5; do
  if git pull --rebase origin main && git push origin HEAD:main; then
    exit 0
  fi
  git rebase --abort 2>/dev/null || true
  echo "push 실패 ($attempt/5) — 잠시 뒤 다시 시도합니다"
  sleep "$((attempt * ${PUSH_RETRY_SECONDS:-5}))"
done
echo "main 에 올리지 못했습니다" >&2
exit 1

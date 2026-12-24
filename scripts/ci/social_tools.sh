#!/usr/bin/env bash
# v24 게시 이미지 도구와 글꼴 설치 (사이트 의존성에는 넣지 않는다 — Vercel 빌드가 무거워지지 않게)
set -euo pipefail
DIR="${RUNNER_TEMP:-/tmp}/social-tools"
mkdir -p "$DIR"
npm install --prefix "$DIR" --no-save --no-audit --no-fund --ignore-scripts \
  @resvg/resvg-js@2.6.2 pretendard@1.3.9 @expo-google-fonts/chakra-petch@0.4.1

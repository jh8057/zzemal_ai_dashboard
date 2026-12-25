#!/bin/bash
# 내 컴퓨터에서 실제 보관함으로 대시보드를 돌리는 스크립트.
#   npm run local        (web/ 에서) 통계를 새로 만들고 로컬 모드로 대시보드 실행
#   npm run local:data   통계만 새로 만들기
#   npm run local:web    통계는 그대로 두고 로컬 모드로 대시보드만 실행
#   npm run local:report 지난달 월보고 노트를 보관함에 만들기 (다른 달: npm run local:report -- --month 2026-12)
#
# 경로는 저장소 루트의 .env.local 에서 읽어요(.gitignore 로 커밋 제외). 예시는 .env.example.
#   VAULT   보관함 경로 (필수)
#   PYTHON  파이썬 3.11 이상 (기본: python3.12 → python3 순으로 찾아요)
#   RULES   규칙 파일 (기본: agent/rules.local.toml)
#   REPORT_FOLDER  보관함 안의 월보고 폴더 (기본: 01-Daily/월간 보고, 규칙의 exclude 에도 적어요)
#   REPORT_GITHUB  1이면 월보고에 내 GitHub 저장소별 PR·커밋 수를 넣어요 (gh auth login 필요)
#   VAULT_PRIVATE_DIR  결과 폴더 (기본: 저장소의 private/)
# 실제 경로를 이 파일에 적어서 커밋하지 마세요.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
MODE="${1:-all}"

# .env.local 읽기 (이미 셸에 있는 값이 우선)
if [ -f "$REPO/.env.local" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|\#*) continue ;; esac
    key="${line%%=*}"; val="${line#*=}"
    val="${val%\"}"; val="${val#\"}"; val="${val%\'}"; val="${val#\'}"
    if [ -z "${!key:-}" ]; then export "$key=$val"; fi
  done < "$REPO/.env.local"
fi

fail() { echo "✗ $*" >&2; exit 1; }

PRIVATE="${VAULT_PRIVATE_DIR:-$REPO/private}"
export VAULT_PRIVATE_DIR="$PRIVATE"

prepare() {
  : "${VAULT:?저장소 루트 .env.local 에 VAULT=보관함 경로 를 넣어 주세요 (예시: .env.example)}"
  VAULT="${VAULT/#\~/$HOME}"
  [ -d "$VAULT" ] || fail "보관함 폴더가 없어요: VAULT 값을 확인해 주세요"
  find "$VAULT" -name '*.md' -not -path '*/.*' -print -quit | grep -q . \
    || fail "보관함 폴더에 .md 파일이 없어요: VAULT 값을 확인해 주세요"

  if [ -z "${PYTHON:-}" ]; then
    for p in /opt/homebrew/bin/python3.12 python3.12 python3; do
      if command -v "$p" >/dev/null 2>&1; then PYTHON="$p"; break; fi
    done
  fi
  "$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null \
    || fail "파이썬 3.11 이상이 필요해요. .env.local 에 PYTHON=경로 를 넣어 주세요"

  RULES="${RULES:-$REPO/agent/rules.local.toml}"
  [ -f "$RULES" ] || fail "규칙 파일이 없어요. cd agent && $PYTHON -m vault_agent.cli init <보관함> --out rules.local.toml"

}

make_data() {
  prepare
  mkdir -p "$PRIVATE"
  cd "$REPO/agent"
  echo "→ 규칙 검사"
  "$PYTHON" -m vault_agent.cli check-rules --rules "$RULES" --vault "$VAULT"
  echo "→ 통계"
  "$PYTHON" -m vault_agent.cli stats "$VAULT" --rules "$RULES" \
    --out "$PRIVATE/stats.local.json" --review-out "$PRIVATE/review.local.json" \
    --notes-out "$PRIVATE/notes.local.json"
  echo "→ 주간·월간 회고, 기록 알림, frontmatter 빈칸"
  "$PYTHON" -m vault_agent.cli weekly "$VAULT" --rules "$RULES" --out "$PRIVATE/weekly.local.json"
  "$PYTHON" -m vault_agent.cli monthly "$VAULT" --rules "$RULES" --out "$PRIVATE/monthly.local.json"
  "$PYTHON" -m vault_agent.cli nudge "$VAULT" --rules "$RULES" --out "$PRIVATE/nudge.local.json"
  "$PYTHON" -m vault_agent.cli gaps "$VAULT" --rules "$RULES" --out "$PRIVATE/gaps.local.json"

  total="$("$PYTHON" -c 'import json,sys; print(json.load(open(sys.argv[1]))["total"])' "$PRIVATE/stats.local.json")"
  [ "$total" -gt 0 ] || fail "분류된 노트가 0개예요. VAULT 경로와 규칙 파일을 확인해 주세요"
  echo "✓ 노트 ${total}개, 결과는 private/ 에만 저장했어요"
}

# 이 명령만 보관함에 파일을 써요. 이미 있는 보고서와 적어 둔 답은 지우지 않아요.
make_report() {
  prepare
  cd "$REPO/agent"
  if [ "${REPORT_GITHUB:-}" = 1 ]; then set -- --github "$@"; fi
  "$PYTHON" -m vault_agent.cli monthly-note "$VAULT" --rules "$RULES" \
    --folder "${REPORT_FOLDER:-01-Daily/월간 보고}" --html-dir "$PRIVATE/월간 보고" "$@"
}

run_web() {
  cd "$REPO/web"
  [ -d node_modules ] || npm install
  echo "→ 로컬 모드로 대시보드 실행 (http://localhost:3000)"
  VAULT_LOCAL=1 exec npx next dev
}

case "$MODE" in
  all)  make_data; run_web ;;
  data) make_data ;;
  web)  run_web ;;
  report) shift; make_report "$@" ;;
  *) fail "사용법: scripts/local.sh [all|data|web|report]" ;;
esac

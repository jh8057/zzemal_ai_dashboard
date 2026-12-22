#!/bin/bash
# 맥미니 자동 실행 스크립트 (launchd가 하루 한 번 불러요).
# - 실제 보관함은 읽기만 하고, 결과는 커밋되지 않는 private/ 에만 써요.
# - 본문은 읽지 않아요(stats, weekly, monthly, nudge 모두 경로·frontmatter만 봐요).
# - 노트 목록(notes.local.json)에는 노트 경로가 들어 있어요. private/ 밖으로 옮기지 마세요.
# - 경로는 환경 변수로 받아요. 실제 경로를 이 파일에 적어서 커밋하지 마세요.
#   VAULT: 보관함 경로 (필수)
#   REPO: 저장소 경로 (기본: 이 스크립트 기준 두 단계 위)
#   PYTHON: 파이썬 3.11 이상 (기본: /opt/homebrew/bin/python3.12)
set -euo pipefail

REPO="${REPO:-$(cd "$(dirname "$0")/../.." && pwd)}"
PYTHON="${PYTHON:-/opt/homebrew/bin/python3.12}"
: "${VAULT:?VAULT 환경 변수에 보관함 경로를 넣어 주세요}"

cd "$REPO"
mkdir -p private
RULES="agent/rules.local.toml"
if [ ! -f "$RULES" ]; then
  echo "agent/rules.local.toml 이 없어요. 맥미니 작업 가이드 2장을 먼저 해 주세요." >&2
  exit 1
fi

echo "== $(date '+%Y-%m-%d %H:%M') =="
# 코드만 최신으로 (내 변경이 있으면 건너뛰어요)
git pull --ff-only -q || echo "git pull 을 건너뛰었어요(로컬 변경이 있거나 네트워크 문제)."

cd agent
"$PYTHON" -m vault_agent.cli check-rules --rules rules.local.toml
"$PYTHON" -m vault_agent.cli stats "$VAULT" --rules rules.local.toml \
  --out ../private/stats.local.json --review-out ../private/review.local.json \
  --notes-out ../private/notes.local.json
"$PYTHON" -m vault_agent.cli weekly "$VAULT" --rules rules.local.toml --out ../private/weekly.local.json
"$PYTHON" -m vault_agent.cli monthly "$VAULT" --rules rules.local.toml --out ../private/monthly.local.json
"$PYTHON" -m vault_agent.cli nudge "$VAULT" --rules rules.local.toml --notify --out ../private/nudge.local.json

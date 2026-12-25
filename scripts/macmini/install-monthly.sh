#!/bin/bash
# 월보고 자동 실행을 등록하거나 지워요.
#   scripts/macmini/install-monthly.sh             등록 (다시 실행하면 새로 등록해요)
#   scripts/macmini/install-monthly.sh uninstall   지우기 (만들어진 보고서는 그대로 둬요)
#
# 데스크탑·문서 폴더는 macOS가 자동 실행의 접근을 막아요. bash 전체에 디스크 접근을 주는 대신,
# local.sh report 만 실행하는 작은 앱(~/Applications/월보고.app)을 만들고 그 앱에만 허용해요.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
LABEL="com.vault-agent.monthly"
APP="$HOME/Applications/월보고.app"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
if [ "${1:-}" = uninstall ]; then
  rm -f "$PLIST"
  rm -rf "$APP"
  echo "✓ 월보고 자동 실행을 지웠어요"
  exit 0
fi
case "$REPO" in *[\"\\\&\|\<]*) echo "✗ 저장소 경로에 쓸 수 없는 글자가 있어요" >&2; exit 1 ;; esac

mkdir -p "$HOME/Applications" "$HOME/Library/LaunchAgents" "$REPO/private"
rm -rf "$APP"
# 켠 직후 인터넷이 안 되는 것처럼 실패하면 30분 간격으로 여섯 번까지 다시 해요.
osacompile -o "$APP" - <<SCRIPT
set repo to "$REPO"
set cmd to "export PATH=/opt/homebrew/bin:/usr/bin:/bin LANG=ko_KR.UTF-8; cd " & quoted form of repo & " && { date; /bin/bash scripts/local.sh report --notify --open; } >> private/monthly-note.log 2>&1"
repeat 6 times
  try
    do shell script cmd
    exit repeat
  on error
    delay 1800
  end try
end repeat
SCRIPT
INFO="$APP/Contents/Info.plist"
# 시스템 설정의 로그인 항목에는 실행 파일 이름이 보여요. 알아볼 수 있게 '월보고'로 바꿔요.
mv "$APP/Contents/MacOS/applet" "$APP/Contents/MacOS/월보고"
plutil -replace CFBundleExecutable -string "월보고" "$INFO"
plutil -replace CFBundleName -string "월보고" "$INFO"
plutil -replace CFBundleIdentifier -string "$LABEL.app" "$INFO"
plutil -replace LSUIElement -bool true "$INFO"
plutil -replace NSDesktopFolderUsageDescription -string "저장소에서 월보고를 만들어요." "$INFO"
plutil -replace NSDocumentsFolderUsageDescription -string "보관함 노트의 날짜와 속성을 읽고 월보고 노트를 넣어요." "$INFO"
codesign --force --sign - "$APP" 2>/dev/null

sed -e "s|__APP__|$APP|g" "$REPO/scripts/macmini/$LABEL.plist.example" > "$PLIST"
plutil -lint -s "$PLIST"
launchctl bootstrap "$DOMAIN" "$PLIST"
echo "✓ 등록했어요. 폴더 접근을 묻는 창이 뜨면 허용을 눌러 주세요."
echo "  결과 확인: cat \"$REPO/private/monthly-note.log\""

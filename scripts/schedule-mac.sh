#!/bin/zsh
# 이 Mac에서 crawl.py 를 매시간 자동 실행하도록 등록/해제합니다. (launchd 사용)
#
#   zsh scripts/schedule-mac.sh install     # 등록 (매시 7분에 실행)
#   zsh scripts/schedule-mac.sh run         # 지금 한 번 바로 실행
#   zsh scripts/schedule-mac.sh status      # 등록 상태와 최근 로그
#   zsh scripts/schedule-mac.sh uninstall   # 해제
#
# 로그: data-crawl/cron.log   결과: data-crawl/prices-*.json / .csv
set -e

LABEL="com.hanjangkap.crawl"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"
MINUTE="${MINUTE:-7}"   # 매시 몇 분에 돌릴지 (MINUTE=30 zsh scripts/schedule-mac.sh install)

# 가상환경(.venv)이 있으면 그 파이썬을, 없으면 지금 쓰는 python3 를 씁니다.
if [[ -x "$REPO/.venv/bin/python" ]]; then PY="$REPO/.venv/bin/python"; else PY="$(command -v python3)"; fi

case "$1" in
  install)
    [[ -n "$PY" ]] || { echo "python3 를 찾지 못했어요."; exit 1; }
    "$PY" -c "import playwright" 2>/dev/null || {
      echo "playwright 가 없어요. 먼저 실행: $PY -m pip install playwright && $PY -m playwright install chromium"; exit 1; }
    mkdir -p "$REPO/data-crawl" "$HOME/Library/LaunchAgents"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$PY</string>
    <string>$REPO/scripts/crawl.py</string>
    <string>--headless</string>
  </array>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>StartCalendarInterval</key>
  <dict><key>Minute</key><integer>$MINUTE</integer></dict>
  <key>StandardOutPath</key><string>$REPO/data-crawl/cron.log</string>
  <key>StandardErrorPath</key><string>$REPO/data-crawl/cron.log</string>
  <key>EnvironmentVariables</key>
  <dict><key>PYTHONUNBUFFERED</key><string>1</string></dict>
</dict>
</plist>
EOF
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    launchctl bootstrap "$DOMAIN" "$PLIST"
    echo "등록했어요: 매시 ${MINUTE}분마다 실행됩니다."
    echo "  파이썬: $PY"
    echo "  로그:   $REPO/data-crawl/cron.log"
    echo "Mac이 잠자기에 들어가면 그동안은 실행되지 않아요. (시스템 설정 → 배터리/에너지에서 잠자기 방지)"
    ;;
  run)
    launchctl kickstart -k "$DOMAIN/$LABEL" && echo "실행을 시작했어요. 진행 상황: tail -f data-crawl/cron.log"
    ;;
  status)
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
      echo "등록됨 ($LABEL)"
      launchctl print "$DOMAIN/$LABEL" | grep -E "state =|last exit code" || true
    else
      echo "등록되어 있지 않아요."
    fi
    [[ -f "$REPO/data-crawl/state.json" ]] && { echo "--- 차단 후 쉬는 상태"; cat "$REPO/data-crawl/state.json"; }
    [[ -f "$REPO/data-crawl/cron.log" ]] && { echo "--- 최근 로그"; tail -n 15 "$REPO/data-crawl/cron.log"; }
    ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "해제했어요."
    ;;
  *)
    echo "사용법: zsh scripts/schedule-mac.sh install|run|status|uninstall"; exit 1 ;;
esac

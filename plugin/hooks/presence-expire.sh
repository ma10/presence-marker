#!/usr/bin/env bash
# Copyright (c) 2026 Masafumi NAKANE
# SPDX-License-Identifier: MIT

# 更新が止まったマーカーを消す PreToolUse フック。
# マーカーが残ると Claude Code が通知を送信しないままになるので、通知より先に動くツールの呼び出しの前に消す。
# ツールの実行を止めず、出力も解釈されないよう、何が起きても何も出力せず、終了コード 0 で終わる。
# （LC_ALL のロケールが無いときの警告は、このスクリプトでなく、bash が起動時に stderr に出す）

# 変えるときは、vscode-extension/ の presence.js の EXPIRE_MS と、extension.js の INTERVAL_MS も合わせる
max_age=60

marker="${CLAUDE_CLIENT_PRESENCE_FILE:-}"
[ -n "$marker" ] && [ -f "$marker" ] || exit 0

# GNU (Linux / Git Bash) と BSD (macOS) の stat
mtime=$(stat -L -c %Y -- "$marker" 2>/dev/null || stat -L -f %m -- "$marker" 2>/dev/null) || exit 0
age=$(($(date +%s) - mtime))

# 負の値は、時計が戻ってマーカーが未来の日時になった場合。待っても期限が来ないので消す
if [ "$age" -gt "$max_age" ] || [ "$age" -lt 0 ]; then
  rm -f -- "$marker" 2>/dev/null
fi
exit 0

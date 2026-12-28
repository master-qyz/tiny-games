#!/bin/bash
# 把手感样片单独发布到 GitHub Pages 的 docs/hookwave-ride/，正式版 docs/hookwave/ 和别的游戏都不碰。
# 用法：bash tools/publish-ride.sh "提交说明"          只打包、摆好、列出改动，不推
#       bash tools/publish-ride.sh "提交说明" --push   再推上去（公开可见，先问过用户）
set -euo pipefail
cd "$(dirname "$0")/.."; B=claude/festive-wozniak-c154ue; W=$(mktemp -d); trap 'git worktree remove --force "$W/site" 2>/dev/null || true; rm -rf "$W"' EXIT
git fetch -q origin "$B"; npx tsc --noEmit; npx vite build --config ride/vite.config.ts --outDir "$W/out" --emptyOutDir | tail -1
git worktree add -q --detach "$W/site" "origin/$B"; D="$W/site/docs/hookwave-ride"; mkdir -p "$D"; cp "$W/out/index.html" "$W/out/v.txt" "$D/"
{ cat pages/licenses.txt; printf '\n\n=== Font: Smiley Sans (subset, renamed) ===\n\nCopyright (c) 2022-2024 atelierAnchor. All rights reserved.\nLicensed under the SIL Open Font License, Version 1.1 (full text above).\n'; } > "$D/licenses.txt"
sed -i 's#<meta name="theme-color"#<link rel="license" href="./licenses.txt">\n&#' "$D/index.html"
cd "$W/site"; git add -A docs/hookwave-ride; git diff --cached --stat; git diff --cached --quiet && { echo '没有变化'; exit 0; }
[ "${2:-}" = --push ] || { echo '只是预演，没有推送'; exit 0; }
git commit -q -m "$1"; git push origin "HEAD:$B"

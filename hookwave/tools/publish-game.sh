#!/bin/bash
# 把正式游戏发布到 GitHub Pages 的 docs/hookwave-game/。手感样片（hookwave-sea、hookwave-haul）、老的正式版（hookwave）、首页都不碰。
# 用法：bash tools/publish-game.sh "提交说明"          只打包、摆好、列出改动，不推
#       bash tools/publish-game.sh "提交说明" --push   再推上去（公开可见；2027 年 1 月 2 日用户答应：做好一批，测过就直接发）
#       前面加 OUT=目录 就直接用那里打好的包
set -euo pipefail; DIR=hookwave-game OUT=${OUT:-}
cd "$(dirname "$0")/.."; B=claude/festive-wozniak-c154ue; W=$(mktemp -d); trap 'git worktree remove --force "$W/site" 2>/dev/null || true; rm -rf "$W"' EXIT
git fetch -q origin "$B"; if [ -z "$OUT" ]; then npx tsc --noEmit; OUT="$W/out"; npx vite build --config game/vite.config.ts --mode production --outDir "$OUT" --emptyOutDir | tail -1; fi
[ -f "$OUT/index.html" ] && [ -f "$OUT/v.txt" ] || { echo '包不完整'; exit 1; }
git worktree add -q --detach "$W/site" "origin/$B"; D="$W/site/docs/$DIR"; mkdir -p "$D"; rm -rf "${D:?}/models"; cp -r "$OUT/." "$D/"
{ cat pages/licenses.txt; printf '\n\n=== Font: Noto Sans SC Black (subset, narrowed, renamed) ===\n\nCopyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name "Source".\nLicensed under the SIL Open Font License, Version 1.1 (full text above).\n'; } > "$D/licenses.txt"
sed -i 's#<meta name="theme-color"#<link rel="license" href="./licenses.txt">\n&#' "$D/index.html"
cd "$W/site"; git add -A "docs/$DIR"; git diff --cached --stat; git diff --cached --quiet && { echo '没有变化'; exit 0; }
[ "${2:-}" = --push ] || { echo '只是预演，没有推送'; exit 0; }
git commit -q -m "$1"; git push origin "HEAD:$B"

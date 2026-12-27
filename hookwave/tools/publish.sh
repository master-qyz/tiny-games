#!/bin/bash
# 发布到 GitHub Pages：网站内容在 claude/festive-wozniak-c154ue 分支的 docs/，这里只换 docs/hookwave/ 一个目录，别的游戏不碰。
# 用法：bash tools/publish.sh "提交说明"          只打包、摆好、列出改动，不推
#       bash tools/publish.sh "提交说明" --push   再推上去（公开可见，先问过用户）
# 带哪些语言看 src/i18n/packs/：先 npx tsx tools/i18n.ts pack，不想带的包删掉再跑。
set -euo pipefail
cd "$(dirname "$0")/.."; B=claude/festive-wozniak-c154ue; W=$(mktemp -d); trap 'git worktree remove --force "$W/site" 2>/dev/null || true; rm -rf "$W"' EXIT
git fetch -q origin "$B"; npx tsc --noEmit; npx vite build --mode pages --outDir "$W/out" --emptyOutDir | tail -1
echo "语言包：$(ls src/i18n/packs | tr '\n' ' ')"
git worktree add -q --detach "$W/site" "origin/$B"; mkdir -p "$W/site/docs/hookwave"; rm -rf "${W:?}/site/docs/hookwave/"*; cp "$W"/out/* "$W/site/docs/hookwave/"
cd "$W/site"; git add -A docs/hookwave; git diff --cached --stat; git diff --cached --quiet && { echo '没有变化'; exit 0; }
[ "${2:-}" = --push ] || { echo '只是预演，没有推送'; exit 0; }
git commit -q -m "$1"; git push origin "HEAD:$B"

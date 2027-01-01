#!/bin/bash
# write.sh 说明.txt 结果.md [型号] ：让 Gemini 写稿、提意见、挑毛病，不碰任何文件。几分钟，长的放后台跑。
# 型号用 agy models 看，默认 gemini-4-carbon-high（谷歌说的最强那个，开到它的最高档）
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH" GEMINI_FORCE_FILE_STORAGE=true
t=$(realpath "$1"); o=$(realpath -m "$2"); m=${3:-gemini-4-carbon-high}; d=$(mktemp -d); cd "$d"
timeout 1500 agy -p "$(cat "$t")" --model "$m" --mode plan > "$o" 2> err.txt || { tail -c 600 err.txt >&2; exit 1; }
rm -rf "$d"; wc -c "$o"

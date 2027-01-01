#!/bin/bash
# draw.sh 名字 说明.txt [参考图…] ：让 Gemini 出一张图，存成 名字.jpg（放在当前目录）。约 1～2 分钟，可并行 4 张。
# 名字只用英文字母、数字、横线。要先装好并登录，见 README.md
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH" GEMINI_FORCE_FILE_STORAGE=true
n=$1; t=$(realpath "$2"); shift 2; out=$PWD; id="${n//-/_}_$RANDOM"; d=$(mktemp -d)
i=0; refs=""; for r in "$@"; do i=$((i+1)); cp "$r" "$d/ref$i.${r##*.}"; refs="$refs ref$i.${r##*.}"; done
p="Generate exactly ONE image with your image generation tool. Use ImageName \"$id\". Do nothing else. Do not write code or other files."
[ -n "$refs" ] && p="$p Use these files in the current directory as image inputs:$refs."
cd "$d"; printf '%s\n\n%s\n' "$p" "$(cat "$t")" > ask.txt
timeout 900 agy -p "$(cat ask.txt)" --model "${M:-gemini-4-carbon-high}" --mode accept-edits --add-dir "$d" > say.txt 2> err.txt || true
f=$(find "$HOME/.gemini/antigravity-cli/brain" -name "${id}_*" -not -path '*tempmedia*' -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)
if [ -z "$f" ]; then echo "没出来。它说：" >&2; tail -c 600 say.txt >&2; tail -c 600 err.txt >&2; exit 1; fi
cp "$f" "$out/$n.jpg"; rm -rf "$d"; ls -la "$out/$n.jpg"

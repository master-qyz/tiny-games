#!/bin/bash
# draw-gpt.sh 名字 说明.txt [参考图…] ：跟 draw.sh 一样的用法，换成 GPT 出图，存成 名字.png。约 80 秒，可并行。要先 codex login --device-auth
set -euo pipefail
n=$1; t=$(realpath "$2"); shift 2; out=$PWD; d=$(mktemp -d); a=(); i=0
for r in "$@"; do i=$((i+1)); cp "$r" "$d/ref$i.${r##*.}"; a+=(-i "$d/ref$i.${r##*.}"); done
cd "$d"
{ cat "$t"; echo; echo "The attached images are ref1, ref2, … in order. Generate exactly one image with your image generation tool, then copy the final PNG to ./$n.png in the current directory. Do nothing else."; } \
  | timeout 900 codex exec -m gpt-6.3-astra -c model_reasoning_effort="\"${E:-max}\"" -c approval_policy='"never"' -s workspace-write --skip-git-repo-check "${a[@]}" -o say.md - > log.txt 2>&1 || true
[ -s "$n.png" ] || { echo "没出来。它说：" >&2; tail -c 800 log.txt >&2; exit 1; }
cp "$n.png" "$out/"; rm -rf "$d"; ls -la "$out/$n.png"

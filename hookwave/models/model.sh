#!/bin/bash
# model.sh 名字 说明.txt [参考图…]：让 GPT 写 Blender 脚本、自己渲染自己看、改到像为止。当前目录得到 名字.py 名字.glb 名字.png
# 要先：python3 -m venv v && v/bin/pip install bpy==5.3.1，再 export BPY=…/v/bin/python；GPT 要先 codex login --device-auth。可以几个一起跑，机器四核，别超过三个
set -euo pipefail
K=$(cd "$(dirname "$0")" && pwd); n=$1; t=$(realpath "$2"); shift 2; out=$PWD; d=$(mktemp -d); a=(); i=0; cp "$K/kit.py" "$d/"
for r in "$@"; do i=$((i+1)); cp "$r" "$d/ref$i.${r##*.}"; a+=(-i "$d/ref$i.${r##*.}"); done
cd "$d"
{ cat <<X
You are modelling a game asset with Blender's Python API (bpy, headless). Read ./kit.py first and build everything with its helpers.
Write ./$n.py, run it with: $BPY $n.py
It must end with done('$n') (or done('$n', limit=NNNN) if the brief gives a triangle budget), which exports $n.glb and renders $n.png with four views.
Then LOOK at $n.png (view the image), compare it with the brief and the reference images, and fix what is off. Repeat at least three times, until it reads well even when the whole model is only 60 pixels tall.
House style: bright sunny cartoon adventure, chunky simple rounded shapes, clean flat colours, no outlines, no textures, no text. Few big readable shapes beat many small ones. Nothing may float or poke through by accident. Every moving part named in the brief needs its own pivot() with exactly that English name.
Do not touch anything outside this directory. Do not install anything. Brief (Chinese):
X
cat "$t"; } | timeout 1500 codex exec -m gpt-6.3-astra -c model_reasoning_effort="\"${E:-high}\"" -c approval_policy='"never"' -s workspace-write --skip-git-repo-check "${a[@]}" -o say.md - > log.txt 2>&1 || true
[ -s "$n.glb" ] || { echo "没出来。它说：" >&2; tail -c 800 log.txt >&2; exit 1; }
cp "$n.py" "$n.glb" "$n.png" "$out/"; cat say.md 2>/dev/null | tail -12; rm -rf "$d"; ls -la "$out/$n.glb"

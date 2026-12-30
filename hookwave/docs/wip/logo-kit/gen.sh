#!/bin/bash
# gen.sh 目录/名字 参考图… ：总则（环境变量 G，默认 细则.txt）＋ 名字.txt 拼成一道题，GPT 出一张 名字.png，约 80 秒，可并行 8 张。要先登录过 codex
U="$(cd "$(dirname "$0")" && pwd)"; n=$1; shift; a=(); for i in "$@"; do a+=(-i "$U/$i"); done; d="$U/$(dirname "$n")"; b=$(basename "$n"); G=${G:-细则.txt}
cd "$d"; { cat "$U/$G" "$b.txt"; echo; echo "After generating, copy the final PNG to ./$b.png in the current directory. Generate exactly one image. Do nothing else."; } | timeout 560 codex exec -m gpt-6.3-astra -c model_reasoning_effort='"medium"' -c approval_policy='"never"' -s workspace-write --skip-git-repo-check "${a[@]}" -o "$b.md" - > "$b.log" 2>&1; ls -la "$b.png"

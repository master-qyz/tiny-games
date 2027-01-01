#!/bin/bash
# write-gpt.sh 说明.txt 结果.md [档位] ：让 GPT 写稿、提意见、挑毛病，不碰任何文件。默认最强型号 gpt-6.3-astra、最高档 ultra，要等很久，放后台跑。
# 型号和档位看 ~/.codex/models_cache.json：low medium high xhigh max ultra（ultra＝max 再加自己分头干）
set -euo pipefail
t=$(realpath "$1"); o=$(realpath -m "$2"); e=${3:-ultra}; d=$(mktemp -d); cd "$d"
timeout 3400 codex exec -m gpt-6.3-astra -c model_reasoning_effort="\"$e\"" -c approval_policy='"never"' -s read-only --skip-git-repo-check -o "$o" - < "$t" > log.txt 2>&1 || { tail -c 800 log.txt >&2; exit 1; }
rm -rf "$d"; wc -c "$o"

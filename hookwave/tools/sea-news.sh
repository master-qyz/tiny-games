#!/bin/bash
# 手感样片 sea/ 自从抄进 game/ 以后又改了哪些，列出来好往 game/ 搬。搬完把 game/.sea 里的提交号改成最新的。
# 用法：bash tools/sea-news.sh          只列文件和提交
#       bash tools/sea-news.sh --diff   连改动一起看
set -euo pipefail; cd "$(dirname "$0")/.."; A=$(cat game/.sea)
git log --oneline "$A"..HEAD -- sea; git diff --stat "$A" HEAD -- sea
[ "${1:-}" = --diff ] && git diff "$A" HEAD -- sea || true

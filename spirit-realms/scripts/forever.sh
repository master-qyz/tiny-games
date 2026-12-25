#!/bin/sh
# 守着服务器：异常退出（崩溃、内存耗尽、被看门狗结束）就地重启；正常退出或收到停机信号则一并结束。
# 有的托管平台只肯自动重启有限几次，用它就不必依赖平台。用法：sh scripts/forever.sh [node 参数]
cd "$(dirname "$0")/.." || exit 1
pid=; gap=1
stop() { trap '' TERM INT; if [ -n "$pid" ]; then kill -TERM "$pid" 2>/dev/null; wait "$pid"; fi; exit 0; }
trap stop TERM INT
while :; do
  start=$(date +%s); node "$@" dist-server/server.mjs & pid=$!
  wait "$pid"; code=$?; pid=
  [ "$code" -eq 0 ] && exit 0
  # 跑满一分钟才崩的立刻重启；接连崩溃则越等越久，最多半分钟
  if [ $(($(date +%s) - start)) -ge 60 ]; then gap=1; else gap=$((gap * 2)); [ "$gap" -gt 30 ] && gap=30; fi
  echo "[守护] 服务器异常退出（代码 $code），$gap 秒后重启" >&2; sleep "$gap" & wait $!
done

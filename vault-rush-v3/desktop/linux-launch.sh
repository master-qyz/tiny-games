#!/bin/sh
# Steam 的启动项填这个文件。页面全是自己的、外网全拦，所以关掉 Chromium 的沙箱：在 Steam 的容器里它多半起不来
cd "$(dirname "$0")" && exec ./flatbrokebandits --no-sandbox "$@"

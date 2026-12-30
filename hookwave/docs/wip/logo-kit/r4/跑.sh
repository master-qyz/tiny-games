#!/bin/bash
# 在 logo-kit 目录里跑：bash r4/跑.sh。先出中文，再拿中文那张当参考出英文；最多同时 8 对
one(){ n=$1; [ -f "$n中.png" ] || G=r4/细则中.txt ./gen.sh "$n中" r4/笔画.png ref/start-screen.webp r4/游戏素材.png; [ -f "$n中.png" ] && G=r4/细则英.txt ./gen.sh "$n英" "$n中.png" ref/start-screen.webp r4/游戏素材.png; }
export -f one; ls r4/*中.txt | grep -v 细则 | sed 's/中\.txt$//' | xargs -P 8 -I{} bash -c 'one "{}"'; ls r4/*[中英].png | wc -l

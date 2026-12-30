#!/bin/bash
# 在 logo-kit 目录里跑：bash r6/跑.sh。先中文（照底稿精修），再拿中文出英文
one(){ n=$1; b=${n##*/}; d=$(printf '%s' "$b" | tr -dc 27); [ -f "$n中.png" ] || G=r6/细则中.txt ./gen.sh "$n中" "r6/底$d.jpg" r6/笔画.png r6/船.png; [ -f "$n中.png" ] && G=r6/细则英.txt ./gen.sh "$n英" "$n中.png" r6/船.png; }
export -f one; printf '%s\n' r6/2甲 r6/2乙 r6/7甲 r6/7乙 | xargs -P 4 -I{} bash -c 'one "{}"'; ls r6/*[中英].png

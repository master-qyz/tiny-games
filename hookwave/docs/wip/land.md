# 地形与植被（terrain / land / flora / rocks / seabed / dev/scene.ts）

## 已落地
- world/terrain-grid.ts（噪声、岩层表 BEDS、网格底座）、terrain-stack.ts（横纹岩柱四种剪影 pillar/mush/cake/butte 与平顶拱）、terrain-mono.ts（其余岩体）。
- 群柱岛：高宽比 2:1~4:1、每岛一座贯通拱在来向侧翼。群岛：白沙湾、礁石拱、蘑菇礁。
- 着色：岩层色带查 uStr（与几何同一张表），九种地貌新调色板。
- 植被：松竹梅桃全删；新树在 parts/plants2.ts；花瀑 parts/cascade.ts；替身图集扩到 32 格。
- dev/scene.ts：默认 view=hero（ART §5 商店页机位，自动避开迎光/背光）；旧机位 view=boat 还在。

## 正在改
- 看图校色；海床珊瑚园。

## 给同事
- IslandCtx 追加 own?: Own（岩体网格与顶缘 grid=[列,行,顶缘行]）。faceDir(def) 是岛的「来向」。
- MonoMesh.grid 行向：行号越大越高，顶缘行往下减就是沿岩面往下走。

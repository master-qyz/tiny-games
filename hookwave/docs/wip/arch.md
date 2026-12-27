# 建筑港口与人物（parts/{harbor,home,kit,landmark,npc,fx,arch,atlas}）
状态：进行中。九站港口的新版式已接进 `buildHarbor`（归岛暂走 harbor-old.ts → home.ts 旧版）。
## 已有
- `arch.ts` 建筑材质（32 种程序面）、`atlas.ts` 招牌图集、`kit-style.ts` 九站配色、`kit-house.ts` 楼房、`kit-props.ts` 器物、`kit-build.ts` 烘焙成网格/灯/会动件。
- `harbor-town.ts` 九站版式 + `harbor-hero.ts` 主楼；`harbor.ts` 总装。
- 离线预览：`npx tsx .shots/ar/t.ts r=neon:2 n=1`（不开浏览器，2 秒看版式；材质以真截图为准）。
## 接下来
home-*（Backbeat 十座建筑 × 0–5 级）→ landmark-*（19 种）→ npc-*（人与猫、路人）→ 删旧文件（kit/home/landmark-made/landmark-stone/signs/styles/assemble/harbor-old）→ 五轮真截图打磨。
## 接口
`buildHarbor / buildLandmark / createNpc` 签名不变。

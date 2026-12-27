# 建筑港口与人物（parts/{harbor*,home-*,kit-*,landmark*,npc*,fx,arch,atlas}）
状态：造型全部换新并接进正式接口，旧文件（kit/home/landmark-made/landmark-stone/signs/styles/assemble/harbor-old）已删。正在做真截图打磨。
## 已有
- `arch.ts` 建筑材质、`atlas.ts` 招牌图集、`kit-style.ts` 配色、`kit-house.ts` 楼房、`kit-props.ts` 器物、`kit-build.ts` 烘焙成网格/灯/会动件。
- 港口：`harbor.ts` 总装 → `harbor-town.ts` 九站版式 + `harbor-hero.ts` 主楼 + `harbor-street.ts` 码头营生（餐车、集市、烤摊）；归岛 `home-town.ts` + `home-shops.ts` 十座建筑 0–5 级。
- 地标 19 种：`landmark.ts` → `landmark-wild.ts` / `landmark-big.ts`，公用件在 `landmark-site.ts`。
- 人：`npc-looks.ts`（有名有姓的造型表 + 路人随机衣装，新旧 face 词汇都认）→ `npc-body.ts` / `npc-head.ts` 捏形 → `npc-face.ts` 表情贴图与着色器；猫 `npc-cat.ts`；单人 `npc.ts`；整港路人合成一张网格 `npc-crowd.ts`，站位由 `harbor-folk.ts` 在空地上自动找。
- 离线预览（不开浏览器）：`npx tsx .shots/ar/t.ts r=neon:2 f=1`、`.shots/ar/hm.ts lv=0,5`、`.shots/ar/lm.ts l=bell:rustwater`、`.shots/ar/np.ts l=all`。
## 02:50 接力（第二位）
正在做：合景（dev/scene.html view=harbor/street）九站逐张打磨；编译通过。批量截图用 `.shots/ar/all.sh 日志名 "页参数" 前缀 sunny:9.5 …`。
## 接下来
真截图五轮（日/夜/黄昏、街面近景、合景 scene.html），收三角，定稿图进 `.shots/final/arch/`。
## 接口
`buildHarbor / buildLandmark / createNpc` 签名不变。`createNpc(...).top` 为名牌高度；`talk>0.05` 时自动对口型。

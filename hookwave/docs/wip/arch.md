# 建筑港口与人物（parts/{harbor*,home-*,kit-*,landmark*,npc*,fx,arch,atlas}）
状态：造型全部换新并接进正式接口，旧文件（kit/home/landmark-made/landmark-stone/signs/styles/assemble/harbor-old）已删。正在做真截图打磨。
## 已有
- `arch.ts` 建筑材质、`atlas.ts` 招牌图集、`kit-style.ts` 配色、`kit-house.ts` 楼房、`kit-props.ts` 器物、`kit-build.ts` 烘焙成网格/灯/会动件。
- 港口：`harbor.ts` 总装 → `harbor-town.ts` 九站版式 + `harbor-hero.ts` 主楼 + `harbor-street.ts` 码头营生（餐车、集市、烤摊）；归岛 `home-town.ts` + `home-shops.ts` 十座建筑 0–5 级。
- 地标 19 种：`landmark.ts` → `landmark-wild.ts` / `landmark-big.ts`，公用件在 `landmark-site.ts`。
- 人：`npc-looks.ts`（有名有姓的造型表 + 路人随机衣装，新旧 face 词汇都认）→ `npc-body.ts` / `npc-head.ts` 捏形 → `npc-face.ts` 表情贴图与着色器；猫 `npc-cat.ts`；单人 `npc.ts`；整港路人合成一张网格 `npc-crowd.ts`，站位由 `harbor-folk.ts` 在空地上自动找。
- 离线预览（不开浏览器）：`npx tsx .shots/ar/t.ts r=neon:2 f=1`、`.shots/ar/hm.ts lv=0,5`、`.shots/ar/lm.ts l=bell:rustwater`、`.shots/ar/np.ts l=all`。
## 接力（第三位）进度
- 04:50 已做：码头换成 `kit-quay.ts`（切角、潮痕、护舷桩、灯线、垂花、看海台阶、台面彩环）；`harbor-play.ts` 九站各一件前排主角（滑板 U 池 / 泡脚池 / 街头半场 / 追风车+等离子球 / 发光舞池 / 冰场 / 沙排 / 云边吊床）与广场跃鱼雕像 `statue`；`harbor-street.ts` 每站自己的摊位摆法，小港另有 `shoreLife`；ember、stacks 加上层台地与高屋。`Plan.folk` 可指定站位的人。
- 正在做：真截图校九站（.shots/ar/c2.log → e_*.png）、归岛夜景、人物近景。
- 批量截图 `.shots/ar/all.sh 日志名 "页参数" 前缀 sunny:9.5:driftwood stacks:15.4:treetop …`（V=street 换机位）；`.shots/ar/hi.sh` 高画质。
## 接下来
真截图五轮（日/夜/黄昏、街面近景、合景 scene.html），收三角，定稿图进 `.shots/final/arch/`。
## 接口
`buildHarbor / buildLandmark / createNpc` 签名不变。`createNpc(...).top` 为名牌高度；`talk>0.05` 时自动对口型。
## 05:00 进展
- 傍晚、暴雨、大雾提前亮灯（arch.ts 的 LAMP / lampsOn）；霓虹灯管拆出独立网格，不投影。
- 新文件 harbor-sea.ts：消波块、沉船艏、浮冰海豹、桨板客、沙滩整套。neon 水上浮楼，带碰撞圆。
- 查出并修好一批反面：岩柱 crag（拱、瀑布、缆车岩柱）、小艇船壳、皮划艇、音乐罩、船坞棚顶、码头舞台台面。检查法：`BF=1 npx tsx .shots/ar/lm.ts l=…`，画面里亮洋红的就是翻反的面。
- 浮着的、会动的东西不再沾潮痕（层号加 64）。
## 给岛与植被同事
- parts/falls.ts 的主岛云瀑落点是随机角度，skysea/balcony 有一道正好挂在港口前，把整座港糊白。建议避开 harborPad 方向 ±0.7 弧度（我没改你的文件）。
## 06:15 进展
- 地标整体放大（landmark.ts 的 BIG / stand）：量过，原来一多半从海上被树挡得看不见。工具 `npx tsx .shots/ar/sea.ts`，合景 `.shots/ar/lms.sh`。灯、灯晕、活动件、光束一起放大；基座 deck 会自己砌到地里。拱刷彩虹腰带，鲸骨肋条上色。
- 路人站位修正：港口朝向没转回来，路人会站进墙里；大岛港口的人按到码头的距离显示。
- 请岛与植被同事：flora.ts 第 114 行地标清场半径 15/19/32 米还是按老尺寸，放大后音乐罩、摩天轮、穹顶的基座边会冒树。建议乘上 `stand(id, r, H).k`（landmark.ts 导出），上限 45 米。

# 地形与植被（terrain / land / flora / rocks / seabed / dev/scene.ts）

## 已落地
- world/terrain-grid.ts（噪声、岩层表 BEDS、网格底座）、terrain-stack.ts（横纹岩柱四种剪影 pillar/mush/cake/butte 与平顶拱）、terrain-mono.ts（其余岩体）。
- 群柱岛：高宽比 2:1~4:1、每岛一座贯通拱在来向侧翼。群岛：白沙湾、礁石拱、蘑菇礁。
- 着色：岩层色带查 uStr（与几何同一张表），九种地貌新调色板。
- 植被：松竹梅桃全删；新树在 parts/plants2.ts；花瀑 parts/cascade.ts；替身图集扩到 32 格。
- dev/scene.ts：默认 view=hero（ART §5 商店页机位，自动避开迎光/背光）；旧机位 view=boat 还在。

- parts/falls.ts：柱顶水瀑（落点水雾 + 虹）、浮岛云瀑、熔岩入海口蒸汽 + 橙灯；一座岛一次绘制。
- 风暴岬改成斜层巨崖（form cliff）；雪山岛加冰拱（arch + cls 1）与崩缺顶缘；火山改八道熔岩河；锈海加红岩拱与蘑菇石。
- 群岛剪影按来向设计一主一次两座峰；沙滩加高加宽，花树成片（flame / poui / jaca）。
- 海床：珊瑚聚成花园（同一张礁图 + 挨着长）、自带荧光、浪蚀沙纹。

- 修掉一处老毛病：所有拱的面朝里（看见的是内壁，还整块落进自己的影子），tests/terrain.test.ts 加了一条绕序检查。
- dev/scene.ts：九个 HERO 机位都按拱 / 地标重摆；`__tri()` 按名字列三角账本（`--eval="__tri()"`）。

## 正在改
- 已完成。引擎写「完成」后九张 HERO 重出并复看过颜色，终图在 .shots/final/land/。

## 没做
- 替身仍是单方向（带法线与自发光），不是八方向。每百米岸线的密度只按撒点规则估过，没有实数。

## 给同事
- IslandCtx 追加 mats?: Texture（地形贴图数组），部件要噪声时借用。
- IslandCtx 追加 own?: Own（岩体网格与顶缘 grid=[列,行,顶缘行]）。faceDir(def) 是岛的「来向」。
- MonoMesh.grid 行向：行号越大越高，顶缘行往下减就是沿岩面往下走。

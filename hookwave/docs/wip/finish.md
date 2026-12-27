# 港口与船鱼收尾
状态：11:10 更新。接手 arch / boat / fish / fx 四份，不重做，只收口。

## 做完
- 九站日 / 黄昏 / 夜都看过，挑了三站改：voltage（三台会转的风机、霓虹电门、追风看台带观众、道旗、地面大闪电、彩箱）、aurora（坡屋顶换成有厚度的雪被，原来着色器噪声像迷彩）、skysea（彩虹门骑在栈桥根上、风车花，云海漫上来也有前景）。新文件 `parts/harbor-extra.ts`，雪被在 `kit-house.ts snowRoof`。
- 人脸瞳仁加大一圈。
- 鱼：出水后背脊不再被天光冲灰（`skin.ts` AMB / FINAL）；整身发光的三种鱼（auroraribbon 等）夜里不再是白剪纸（`look.ts`）；水下机位改到斜侧后方，看得见侧面。
- 跃水镜头：鱼离得近又大时少推一截，保证 56 度内装得下整条鱼（`fightview.ts` 的 need）。
- 灯晕贴水时下半截渐隐，不再被海面一刀切平（`parts/fx.ts halos`、`boat/skin.ts haloMaterial`）。
- fx：Floodgates（flow）中间立一枚大浪标，剪影认得出；天海的海面环与柱原来整圈埋在云里，改成抬高并只和入水前的深度比（`kit.cloud`、`decals.ts over`）。
- 人不进平面反射（`npc.ts`、`npc-crowd.ts` userData.reflect = false）。

## 数字（mid，绘制 / 万三角）
- 港口：voltage 76/77、aurora 62/88、hush 131/89、ember 70/69、rustwater 97/78、stacks 104/89、skysea 91/49、归岛满级黄昏 117/107。搏鱼 50~71 / 20~32。low：sunny 62/31、neon 72/33。
- **neon 大港超标**：画倒影的那一帧 116/124.6，不画的那帧约 84（中档隔帧画）。倒影一遍 40.2 万，其中岩体 19.1 万、港口 11、船 4。

## 要别人配合
- 地形那边：`land/parts/rocks.ts` 的主网格在平面反射里占 19 万，设 `userData.reflect = false` 或倒影里换用已有的粗版索引段，neon 就能回到 110 万以内。

## 工具
- `.shots/fin/run.mjs 批次.json 宽 高`：一个浏览器连拍，页内换景，逐张打印绘制与三角。

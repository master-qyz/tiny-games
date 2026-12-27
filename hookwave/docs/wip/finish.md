# 港口与船鱼收尾
状态：11:36 收工。接手 arch / boat / fish / fx 四份，不重做，只收口。

## 做完
- 九站日 / 黄昏 / 夜都看过，挑了三站改：voltage（三台会转的风机、霓虹电门、追风看台带观众、道旗、地面大闪电、彩箱）、aurora（坡屋顶换成有厚度的雪被，原来着色器噪声像迷彩）、skysea（彩虹门骑在栈桥根上、风车花，云海漫上来也有前景）。新文件 `parts/harbor-extra.ts`，雪被在 `kit-house.ts snowRoof`。
- 人脸瞳仁加大一圈。
- 鱼：出水后背脊不再被天光冲灰（`skin.ts` AMB / FINAL）；整身发光的三种鱼（auroraribbon 等）夜里不再是白剪纸（`look.ts`）；水下机位改到斜侧后方，看得见侧面。
- 跃水镜头：鱼离得近又大时少推一截（`fightview.ts` 的 need），中小鱼整条在画里，贴船的大鱼还没解决，见下。
- 灯晕贴水时下半截渐隐，不再被海面一刀切平（`parts/fx.ts halos`、`boat/skin.ts haloMaterial`）。
- fx：Floodgates（flow）中间立一枚大浪标，剪影认得出。贴花池满了先丢最旧的水纹与碎沫（`decals.ts add`）：原来几处水花一溅，二三十个小圈就把绝技的大环全挤掉，crew 与 flow 的环一直没画出来。天海的环与柱另外抬高、不和云面比深度（`kit.cloud`、`decals.ts over`）。
- 人不进平面反射（`npc.ts`、`npc-crowd.ts` userData.reflect = false）。

## 数字（mid，绘制 / 万三角）
- 港口：voltage 76/77、aurora 62/88、hush 131/89、ember 70/69、rustwater 97/78、stacks 104/89、skysea 91/49、归岛满级黄昏 117/107。搏鱼 50~71 / 20~32。low：sunny 62/31、neon 72/33。
- **neon 大港仍超标**：画倒影的那一帧原来 124.6，人不进倒影之后复测 118.8（上限 110；期间别人也在改地形，降幅不全算这一条）；不画的那帧约 84（中档隔帧画）。倒影一遍里岩体占 19.1 万。

## 要别人配合
- 地形那边：`land/parts/rocks.ts` 的主网格在平面反射里占 19 万，设 `userData.reflect = false` 或倒影里换用已有的粗版索引段，neon 按账面能回到 100 万上下（没试过）。
- 界面那边：`tests/text.test.ts` 在 11:34 有一条不过，`src/ui/part-names.ts:12` 的 t() 里不是字面量。

## 没做完 / 没验证
- 大鱼贴着船跃水（gianttrevally）：鱼身仍被画面右缘切掉，换个时刻又压在钓手身上。`fightview.ts` 的 need 只多退了一点，没解决。
- neon 与 hush 只有夜、skysea 只有一张；ember 日、五站黄昏与五艘船夜景是 800×450。
- look.py 没有黄昏档：voltage / ember / stacks / 归岛的黄昏亮度 78~81，低于日间下限 95。hush 港与夜市 66~67，上限 65。drop_crew 彩度 44、亮度 182，天海底色太亮。

## 工具
- `.shots/fin/run.mjs 批次.json 宽 高`：一个浏览器连拍，页内换景，逐张打印绘制与三角。

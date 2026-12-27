# 港口与船鱼收尾
状态：10:50 更新。接手 arch / boat / fish / fx 四份，不重做，只收口。
## 做完
- 九站日 / 黄昏 / 夜都看过，挑了三站改：voltage（三台会转的风机、霓虹电门、追风看台带观众、道旗、地面大闪电、彩箱）、aurora（坡屋顶换成有厚度的雪被，原来着色器噪声像迷彩）、skysea（彩虹门骑在栈桥根上、风车花，云海漫上来也有前景）。新文件 `parts/harbor-extra.ts`，雪被在 `kit-house.ts snowRoof`。
- 人脸瞳仁加大一圈。
- 鱼：出水后背脊不再被天光冲灰（`skin.ts` AMB / FINAL）；整身发光的三种鱼（auroraribbon 等）夜里不再是白剪纸（`look.ts`）；水下机位改到斜侧后方，看得见侧面（`fightview.ts`，左右方向不变）。
## 正在做
- 复拍鱼与港口（.shots/fin/b6.json）、六船夜景、动作拼图、low / iPad。
## 工具
- `.shots/fin/run.mjs 批次.json 宽 高`：一个浏览器连拍，页内换景，逐张打印绘制与三角。

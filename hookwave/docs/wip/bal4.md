# 平衡与文档（第四轮）
名下：src/sim/*（named/call.ts 除外）、src/data/* 的数字、tools/{playtime,economy,balance,fightlab,namedlab,expedition,soak}.ts、docs/{BALANCE,DESIGN,ART,ARCHITECTURE,BIBLE}.md、README.md。
## 做完
- 量法：namedlab 的流派样板原来拿 10.35 阶装备打 9.5 阶的鱼，比游戏里容易近一阶；改成跟着装备走（游戏就是 `装备 + d`）。新加 `--matrix`（鱼 × 八派全表）、`--cal`（自动校准 hurt / stam）。
- 机器人：Legends 的 coach 写了 hand 或 quiet 时不再乱 Strike。这就是从前 `--hush` 干的事，ember_1、rustwater_2、yx_heavymetal 的 0% 全是它。
- 物理：大鱼贴着船时被船身往外顶，线却锁着，两手都松开也会绷断。yx_feedback 四派 0% 的根子。现在轮子会让线。
- nm_stacks_2：圈挪近（它冲船、翻白之后十米外够不着，逾时又冲，越欠越多）；技能拖拽拉不动它；冻住时计时放慢。yx_mirrorball 第一段同样不许技能拖拽，贴船就自己退开。
- Legends 的失手弦伤随 Line 剩多少走（sim.ts 的 grip）：满时 1.5 倍，见底 .5 倍，压窄流派之间的差。
- 存档：时辰在 23.999~24 之间时读回来会丢几秒，已修（save.ts）。
- tools/soak.ts 长跑稳定性；balance.ts 新加 mash（28 种 Mashup 对比）、casts（技能放得出几次）。
- Skysea 掌柜定为 nimbus（各海分店都是本地猫）；改了一句英文：`The boss told me to sweep. Sweep WHAT? It's all cloud.`（shop.ts skysea hello 第三句）。
## 正在做
- 27 + 8 条 Legends 用 --cal 校准。
## 下一步
- mash / casts / fightlab → 调；playtime / economy / expedition 重跑；BALANCE、ART §4、ARCHITECTURE、README 重写；旧断言。

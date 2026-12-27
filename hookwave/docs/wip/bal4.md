# 平衡与文档（第四轮）
名下：src/sim/*（named/call.ts 除外）、src/data/* 的数字、tools/{playtime,economy,balance,fightlab,namedlab,expedition,soak}.ts、docs/{BALANCE,DESIGN,ART,ARCHITECTURE,BIBLE}.md、README.md。
## 做完
- 量法：namedlab 的流派样板原来拿 10.35 阶装备打 9.5 阶的鱼，比游戏里容易近一阶；改成跟着装备走（游戏就是 `装备 + d`）。新加 `--matrix`（鱼 × 八派全表）、`--cal`（自动校准 hurt / stam）。
- 机器人：Legends 的 coach 写了 hand 或 quiet 时不再乱 Strike。这就是从前 `--hush` 干的事，ember_1、rustwater_2、yx_heavymetal 的 0% 全是它。
- 物理：大鱼贴着船时被船身往外顶，线却锁着，两手都松开也会绷断。yx_feedback 四派 0% 的根子。现在轮子会让线。
- nm_stacks_2：圈挪近（它冲船、翻白之后十米外够不着，逾时又冲，越欠越多）；技能拖拽拉不动它；冻住时计时放慢。yx_mirrorball 第一段同样不许技能拖拽，贴船就自己退开。
- Legends 的失手弦伤看拉锯（sim.ts 的 grip）：`1 + 2.6 ×（Line 剩余 − Stamina 剩余）`，夹在 .25~3；单下封顶四成 Line。新旋钮 `pace`（规矩时窗）；`TOLL` 摊平八派。
- 存档：时辰在 23.999~24 之间时读回来会丢几秒，已修（save.ts）。
- tools/soak.ts 长跑稳定性；balance.ts 新加 mash（28 种 Mashup 对比）、casts（技能放得出几次）。
- Skysea 掌柜定为 nimbus（各海分店都是本地猫）；改了一句英文：`The boss told me to sweep. Sweep WHAT? It's all cloud.`（shop.ts skysea hello 第三句）。
- **真毛病：Braid 在 Backbeat 和 The Stacks 买不到。**线 Smoothie 的装备编号叫 `silk`，和材料 Braid 撞了，货架按编号去重把材料挤没了；主线 m5_7 盖 Recording Studio 要 2 份 Braid，手里没有就卡几个小时（推演种子 3 卡了 5.9 小时）。装备编号改 `silkline`，旧存档读档时换过来；tests/shelf.test.ts 守着。
- Drop：Heavy、Flow、Volt、Crew 的费用 80 → 60（原来一场放不出一次）；Flow 的 Floodgates 机器人永远不放，已修。五条 Mashup 加强（Cold Hard Rock、Ice Fishing、Robot Fish、Wind-Up Toys、Drum Machine）；Frost 的 Slow and Sorry 加强，Crew 得势加成收一点。
- DESIGN 整篇重写；ART §4 阴影表；ARCHITECTURE 后期次序与 Quality 字段；README 重写。
- tests/quests.test.ts 178 行改按人物 id 取名。integration.md 点名的 species-rustwater done() 早已不在。
- playtime 种子 1、3 全收集重跑过（.shots/bal4/ptc1.txt、ptc3.txt）：55.5、58.2 小时。
## 正在做（第三棒）
- Legends：第二轮微调后仍有 91 格 / 280 超出 92%（量在 .shots/bal4/m5.txt）。原因：中手一场只失手一两回、每回封顶四成，领先的流派断不了。改法：`sim.ts` 新加 `rush / hurry`——你越领先它越急（出招更密、时窗更紧，时窗最紧 .65，Chill 不管），`kit.ts` 里 `ease` 变成动态；新旋钮 `rush`、`bias`（逐派微调）；`--cal` 重写成五个旋钮一起校准，输出 JSON 行。
- 五旋钮校准跑完（.shots/bal4/k2.txt）并已抄回 data/named 与 kit.ts 的 TOLL（put.py，逐派偏差收七成半）。全表复核：.shots/bal4/v1.txt（mx.sh v1 16 2000）。复核完再对出格的格子修 bias，最后换种子跑一张 n≥24 的验收表。
- 船价：Skimmer 36000 → 32000，Mainstage 140000 → 120000（5_1、7_1 两处全程最空的一段都是攒船钱）。Wind-Up Toys 加强（28 种 Mashup 里最弱，胜率 58%）。s3_hj 不再限定海域（满级回 Ember 怎么磨也陪不满两分钟，后面五件支线跟着卡）。
- v1 表：出格 91 → 40 格，全是压线的（n=16）。nudge.py 推了一步，正在跑 v2（.shots/bal4/v2.txt，只跑动过的 26 条）；之后 `nudge.py v2.json 16`，再跑验收表 `mx.sh v9 30 5000`。
- playtime 重跑完：.shots/bal4/pf1.txt、pf3.txt（种子 3 是 57.8 小时，支线 145/145）。Freestyle 的 Encore 5 原来 13%、20 原来 92%，把 3 / 8 / 12 三级的强度改了，新数在 exp3.txt（25% / 88%）。
- BALANCE 一条命令生成：`python3 .shots/bal4/fill2.py .shots/bal4/v9.json .shots/bal4/pf1.txt .shots/bal4/pf3.txt .shots/bal4/exp3.txt .shots/bal4/soak2.txt`。
- 之后：BALANCE 定稿（草稿 .shots/bal4/BAL.1.md + fill1.py，差 MASH / CASTS / NAMED / PLAY / COIN / GATEKEEP / EXP / T1~T8 / TITAN / SOAKN）；README 的 {{HOURS}}；全量测试。
## 请求
- 译文：shops.skysea.hello.2 换了一句英文，三种译文要跟着重译（keys.json 已重抽）。
- integration.md 里这几条做完了，请主控打勾：Skysea 市场掌柜；species-rustwater 等旧断言；ART §4 / ARCHITECTURE / Quality。
- tools/scripts 里手写存档要是用了装备编号 `silk`，读档会自动换成 `silkline`，不用改。

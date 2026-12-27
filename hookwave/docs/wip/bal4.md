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
- Legends 验收：`sim.ts` 新加 `rush / hurry`（你越领先它越急、Line 越难养，Chill 与触屏放宽时不管），五个旋钮用 `namedlab --cal` 校准，逐派再调 `bias`。35%~92% 之外的格子 91 → 11 / 280，最低 38%，11 格全是偏容易。表在 BALANCE「Legends」。
- nm_rustwater_1 改了规矩：收线不管是不是在招式里都记账，1.6 秒一笔，漏盖一章更疼（原来几派几乎不欠账，等于没有规矩）。英文没动。
- 主线 m5_4「Match it: 4 links」种子 1 卡 229 分钟：Bottle Rocket 在 `src/data/species/voltage.ts` 写明 `pow: 7`（原来按 8 阶算成 8），同一颗种子降到半小时上下。
- 船价 Skimmer 32000、Mainstage 120000；Wind-Up Toys 加强；s3_hj 不再限定海域（五件支线跟着卡）；Freestyle 的 Encore 3 / 8 / 12 三级强度重分。
- playtime 两个种子重跑：全收集 51.7、57.1 小时，支线 145/145。种子 1 没到 54 的目标，过了 50 的底线。
- soak 400 场 0 毛病；「一步太慢」改按处理器时间算，免得机器忙时误报。
- BALANCE 重写完，README 的时长改成「五十二到五十七小时」。
## 没做完
- 还有 11 格偏容易，其中 Laundry Day × Heavy、Put It on My Tab × Drift、Number One Hundred × Remix、Shut the Door × Frost / Remix 两组种子都是 100%。`bias` 快顶到头，要改规矩本身。
- playtime 与 Freestyle 是在最后一次逐派微调（19 格 bias）之前跑的，没有再跑。
- Sample 与破格方案这一轮没有重测。
- 复测：`.shots/bal4/mx.sh 名字 局数 起始种子 [鱼…]`；重出 BALANCE：`python3 .shots/bal4/fill2.py .shots/bal4/final.json .shots/bal4/pg1.txt .shots/bal4/pg3.txt .shots/bal4/exp3.txt .shots/bal4/soak3.txt`。
## 请求
- index.html 第 60 行带了汉字，tests/text.test.ts「没有中文」不过（清单里只许 0 处）。不是我名下的，没动；请负责的同事改写成转义或进清单。
- 译文：shops.skysea.hello.2 换了一句英文，三种译文要跟着重译（keys.json 已重抽）。
- integration.md 里这几条做完了，请主控打勾：Skysea 市场掌柜；species-rustwater 等旧断言；ART §4 / ARCHITECTURE / Quality。
- src/world/ecology.ts（不是我名下的，我中途试改过一个数，已原样改回）：`predators` 里「至少来一条打得过的」按装备 +1.45 截，再加每环 .2，连到第三四环其实已经是搏命。Voltage Bay 的坑我在数据里填了；别的海若也有「能吃这一级的只有一条硬鱼」，请负责的同事考虑收到 +1.1 左右（试过，种子 1 的 m5_4 由 224 分钟降到 11 分钟；只改数据那一版是 28 分钟，world.eco 23 条照过）。
- tools/scripts 里手写存档要是用了装备编号 `silk`，读档会自动换成 `silkline`，不用改。

- 【主控转告】`bottlerocket` 写了 pow: 7 之后 tests/species-rustwater.test.ts 会挂，我已在测试里加了具名例外 SOFT，别再改。

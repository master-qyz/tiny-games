# 架构与分工

```
src/shared/   类型契约、公式、物理、世界生成、内容数据、灵阵编译（纯函数，sim/client 共用）
src/sim/      权威模拟：Game(一局/房间) → World(世界实例) → System(玩法系统)；20Hz
src/server/   Node：静态资源 + WebSocket 房间
src/client/   three.js 客户端；单机时在 Worker/主线程内运行同一份 sim
tests/        vitest；helpers.boot(n) 可直接跑一局无界面游戏
```
## 不可破坏的约定
1. `src/shared/types.ts`、`protocol.ts`、`sim/{ents,services,events,world,game,registry,views}.ts` 是公共契约。确有必要时可**追加**可选字段/服务（保持向后兼容、改动最小），不要改名、不要改语义、不要重排格式。
2. 只修改自己名下的文件；需要别人的能力就通过 `svc.xxx`、事件总线 `game.bus`、`registry.ts` 调用。
3. sim 与 shared 禁止使用 DOM / Node API（要同时跑在浏览器和 Node）。随机用 `w.rng`；世界生成用确定性 `Rng/hash`。
4. 玩家命令一律视为不可信：校验索引、距离、数量(正整数)、所有权、冷却。
5. 改了实体的可见字段要 `w.touch(e)`；改了玩家私有数据要 `game.dirty(p, 'bag' | ...)`。单位位置/hp 自动同步，无需 touch；单位的 name/statuses/gauges/shield/mood 等变化需要 touch（状态剩余时间变化不用）。
6. 新实体用 `w.add({...})` 创建；移除置 `e.dead = true`（tick 末清理）或 `w.remove(e)`；临时实体设 `expire = w.time + 秒`。
7. 世界内坐标 y 向上，朝向 rot：`dir=(sin rot, cos rot)`。
8. 界面与内容文本为简体中文。代码紧凑、少量关键注释；不写无用抽象。
9. tick 内避免 O(n²)，用 `w.each / w.unitsIn / w.nearest`。

## 模拟层文件归属
| 文件 | 负责 | 命令 | 服务 |
|---|---|---|---|
| shared/morph/compile.ts, morph/facility.ts, data/resonances.ts, data/weapons.ts, data/traits.ts | 灵阵编译 | — | — |
| sim/combat/*, data/reactions.ts | 战斗引擎：ops 执行、投射物、区域、召唤物、状态、元素附着与反应、buff、面板刷新、灵力/体力/冷却/真气与变身 | attack cast dodge | makeCtx castOps castSkill basicAttack hit hurt heal addShield applyStatus clearStatus hasStatus applyElement addBuff refreshStats hostile recompile addUlt |
| systems/beasts, ai, spawn, raiders | 灵兽个体、灵阵装配、随行、野生 AI、Boss、捕捉、掠夺者 AI | loadout preset beast command | newInst giveBeast spawnBeast spawnRaider tryCapture refreshCompanions addBeastXp addMastery unitDied slotUnlocked |
| systems/player, items, gather, quests, misc | 移动校验、生存、经验、死亡复活、背包、掉落、箱子、手工制作、商店、资源点、任务、NPC 对话、科技、图鉴悟性、聊天、队伍、作弊命令 | move inv hot useItem tool chest craft talk quest tech shop respawn reviveAlly chat emote ping3d tutorial cheat | give take count spawnDrop addXp addJade spawnNode regrowNodes toast connOf respawn downPlayer |
| shared/ride.ts, systems/ride | 坐骑：上下马、动手先下来、摔下来；每只怎么走、多快写在 shared/ride.ts，服务器与客户端共用 | ride | unride |
| systems/build, farm, facility, ranch | 建造、种田、灵枢柱/纹柱/工坊队列/供电、牧场繁育 | build demolish station breed hatch | enqueueCraft sowArea facilityBoost |
| shared/worldgen.ts, shared/worldgen/*, sim/reseat.ts, systems/home/salvage.ts, data/worlds.ts, data/nodes.ts, systems/worlds, realm | 地形（浮岛见 WORLDGEN 1.1）、老存档搬上浮岛、八界、天气、星门/祭坛/解锁、POI 布置、秘境搜打撤 | travel way offer attune realm safe | travel unlockWorld openChest setWeather reveal realmPlayerDied rollLoot |
| data/items, recipes, buildings, crops, tech, quests | 内容 | — | — |
| data/wear.ts, shared/wear.ts, sim/systems/progress/wear.ts | 自己的装备：九代数据与配方、玩家底子 `heroBase`、穿脱、阵谱换兵器、老存档补发 | wear wearLook | — |
| data/species/a..d | 灵兽内容 | — | — |

- 实体交互：`onInteract('chest'|'npc'|'bld:gate'..., fn)`；生活作用：`onWorldHit('node'|'plot'|'bld'|'drop'|'chest', fn)`、`onGroundFx(fn)`；物品使用：`onItemUse('plant', fn)`。归属：node/drop/npc/grave/player→items/gather/player 系统；plot→farm；bld:door/bed/chest/station/pillar/runepillar/ranch/nest/trough/healer/market/plot→build/farm/facility/ranch；bld:gate/altar/riftgate 与 portal/extract/chest(宝箱与秘境容器)→worlds/realm；beast(投喂/抚摸/骑乘无)→beasts。`throw`→beasts(契符)，`plant`/`fert`→farm，`eat`/`revive`/`recall`/`learn`→items，`seal`/`heal`→beasts。

## 关键流程约定
- **战斗 op 命中非战斗实体**：引擎对 op 覆盖范围内的 node/plot/bld/drop/chest 调 `svc.worldHit(w, src, e, fx, ctx)`，并对地面调一次 `svc.groundFx`。只有玩家方（player/随行/其召唤物）与设施的技能产生生活作用；野兽不砍树。玩家普攻（`ctx.idle`，连同它引出的召唤物与追加）不带砍凿割翻四样，见 `combat/life.ts` 的 `calmFx`；挥工具走 `progress/use.ts` 的 `swing`，不经战斗引擎，打中资源后由 `svc.toolStruck` 引出幻技挂在身上的追加。
- **死亡**：引擎在 hp<=0 时调 `svc.unitDied(w, u, killer)`（beasts 系统实现；玩家转 `svc.downPlayer`，掠夺者/野兽掉落 loot、发 bus 'kill'）。玩家 hp<=0：若有 rebirth 状态由引擎先处理；否则倒地 `p.downed=20`(单人且无队友在线 → 3 秒)，归零后主世界 `svc.respawn`，秘境 `svc.realmPlayerDied`。跌出岛外由 `progress/move.ts` 看着，往下掉满 `PLUNGE` 秒（或先到虚空线）就交给 `death.ts` 的 `plunge`：带 `p.fell` 的死亡，队友救不了，歇一口气便 `svc.respawn`。
- **捕捉**：useItem(throw) → 投掷 0.4s 后命中 → fx capture throw/shake×n/ok|fail。契符在途、摇动与刚挣脱的 0.8 秒里目标打不死（`ai.mercy`，伤害结算收手）。客户端一键收服：判断在 `client/input/snare.ts`（纯函数，阈值都在 `SNARE`），取数与投掷在 `input/catcher.ts`，结果发布为 `ctl.hud.snare`，触屏按键 `ui/hud/snare.tsx`、键鼠提示 `render/ents/labels.ts` 只读它。hp 越低、睡眠/泡牢/冻结越容易；tame(投喂)达到 100 可直接「结缘」无需契符。Boss 被击败后不消失，进入 60 秒「臣服」状态(mood 'sleep'，hp 1)，可用契符结契，base 概率按 capture.base；失败可再试直到超时；并必掉界核（首次）与宝箱。
- **变身**（规矩见 MORPH 第 3 节，系数全在 `constants.ts` 的 `MORPH` 与 `QI`）：`p.ultOn` 一有，`recompile` 就带 `{ult:true}` 重编，各主位的 `ult.mods` 只进自己那一位，冷却与灵力在编译时折好；`compiled.ult` 是领头那只的开场一击与合计加成，四主位不足两只时没有它，也就不攒真气。期间照常普攻、采集、用工具，不要再为它开特例。开头那套动作由 `p.ultOn.rise`（还要多久触地）计着：触地才放开场一击、才开始算剩余秒数；`pinned(w, p)` 为真时走动、闪避与 `holds()` 列的命令一概不受理，攻击与幻技排队。夺宝者走同一套（`systems/raiders.ts`）。
- **骑乘**：`p.ride={uid,sp,shiny,at}`，`at` 前是上马的半秒。命令一律先过 `game.before`，动手的先 `svc.unride` 再交给原来的处理，所以各系统不必过问骑没骑。移动校验在 `progress/move.ts`：只有 `riding(p)`（坐稳了，或刚下来的 `RIDE.grace` 秒）才按坐骑的快慢、跳高、离地高度放宽，悬空时水平仍按疾跑算，骑着也飞不到别的岛。
- **装备**：穿着的只存在 `save.wear`，不进行囊；遍历行囊的卖、存、丢、整理、献供都碰不到它，新写这类代码时别去读 `wear`。玩家编译灵阵一律传 `opts.wear`（空对象也要传，表示空手），不传就是没有装备的旧算法：底子用 `playerBase`、普攻用灵兽自带的兵形，留给夺宝者。直接要玩家的底子用 `heroBase` 或 `bodyOf(等级, wear)`，不要用 `playerBase`。
- **随行**：f1/f2 在非秘境与秘境均可出战；被击倒 30 秒后重生；`command` 模式 gather 时会自动用其 work 对应方式采集附近资源点。
- **驻守**：`station` 命令把灵兽从囊中放进柱/牧场：inst.at='bld:<存档内建筑 uid>'，灵兽仍在 save.beasts 中；上阵中的灵兽不能驻守。建筑实体 `core={inst,owner}`；牧场可多只，存 data._beasts。BldEnt 的稳定 id 用 `data.uid`(字符串，建造时生成)，实体 id 每次启动会变。
- **工坊**：`craft` 命令 station 省略=手工(瞬时完成)；有 station → `svc.enqueueCraft`。产出存在 data.out，交互 act='collect' 领取。
- **世界解锁**：全房间共享 save.worlds / save.tech / save.bossKills；背包、灵兽、任务、等级为个人。
- **秘境**：World key = `realm:<id>:<tier>:<n>`，w.tier=阶位；玩家 p.realm 存在。give() 在秘境中进入 p.realm.bag。捕获的灵兽先进 p.realm.beasts，撤离成功才入囊。

## 设施 data 字段（客户端据此显示；以 _ 开头的键不同步）
- door `{open}`；bed `{owner}`；chest `{n}`(已用格数)，内容通过 `{m:'open',ui:'chest',id,data:{items,slots}}` 发送，变化时重发。
- station `{queue:[{r,n,left,total}], out:[ItemStack], speed, hot?}`；打开：ui 'station'。
- pillar `{uid, sp, work, opts:WorkKind[], r, eff, runes:string[], name?}`，act='work' arg=工种 切换；runepillar `{uid, sp, runes:string[], r}`；打开：ui 'pillar' / 'runepillar'。
- ranch `{beasts:[{uid,sp,lv,mood,hunger}], out:[ItemStack], slots}`；nest `{a?,b?,egg?:{sp,left,total,shiny?}}`；trough `{feed:[ItemStack]}`；plot(种植床) 由独立 plot 实体(bld=建筑 id)承载。
- gate/altar/riftgate：ui 'gate' / 'altar' / 'rift'；data `{world:true}` 表示天然遗迹不可拆。market ui 'market'；healer ui 'healer'。
- powered 设施 `{on:boolean}`。
- extract `{state:'open'|'locked'|'timed', note, prog}`；chest(容器) 搜索时 `{m:'open',ui:'search',id,data:{items:(ItemStack|null|'?')[],left,total}}`，act='take' arg=格 / 'takeAll'。
- grave：未使用则忽略。
## 自检
`npx tsc --noEmit 2>&1 | grep <你的文件>` 只看自己的错误（其他人同时在改）。`npx vitest run tests/<你的>.test.ts`。每个模块必须有自己的测试文件，覆盖主要路径。

# 试玩脚本与工具（随改随更新）
名下：tools/play.mjs、tools/scripts/*.mjs、tools/{gallery,audiocheck}.mjs、tools/{playtime,economy,balance,fightlab,namedlab,expedition}.ts；新加 tools/sheet.py（拼图）。

## 怎么用
- `node tools/play.mjs open misc sail`：多个剧本共用一个浏览器，各自重新载入、清空存档；单个剧本的参数写冒号后，值里的逗号写分号：`named:id=nm_sunny_1,at=8;20`。
- 现在会排队（与 shot.mjs 同一把锁），占位子超过 8 分钟就在剧本之间、`await turn()` 处让一次位。
- 找按钮只认 data-f / 类名：页面里有 `__H`（click tap key quiet leave fight over all said）。`__H.said` 是最近一次对话的原样，选项里哪条是接任务、哪条是退路由它说。
- `expect(条件, '说明')` 没成立会打 `!! 没到：…`，剧本接着跑，最后退出码 2。

## 进度
- 做完：play.mjs 重写；全部剧本去掉按中文找按钮；新加 harbor、walls、panels。
- 做完：离线工具六个去掉旧用语。playtime 原先靠认中文「缺 / 钱 / 料」分辨「差钱」，英文化以后永远认不出，等于不会补料打造，已改成「钱料管够时还做不做得成」。
- 做完：audiocheck 目标响度表按新曲目重写，删 --fit（它会把线性倍数写进现在用分贝的 trim.ts）。
- 跑通（零控制台错误、关键状态到达）：boot、open、misc、sail、harbor。
- story 停在 m1_7 找旧船：剧本没先收竿，海上的拾取物只在航行状态出现；已修，排队重跑。
- playtime：一号种子在 Nebula 卡死。原因不在数值，在推演的人：五连败后只认「装备再长四分之一阶」才肯再去，而好竿要的铁和丝铺子一天只上八九份，它从不攒。改为两小时后也再去试，手头宽裕时顺手带走当日的木铁丝。重跑中。
- audiocheck tracks：38 段全部无削波无静音；目标表按实测校准（作曲把全部曲子校到约 -17）。hush 主歌 -19.1，偏轻是有意的。
- 跑通（续）：cine、roll、end（end 头一眼看得太早，已改成等对白出来）。
- playtime 又补三处推演者的毛病：要养的鱼靠港就被它卖了；鱼缸满了不会放；明说「别敲」的 Legend 它照敲（输一次后改为不主动 Strike）。
- namedlab 加 `--schools`（八派满级样板各打一遍）与 `--hush`（不主动 Strike）。
- 正在跑：playtime 种子 1、3 全收集重跑；剧本 story misc named night giant 在排队；下一批 touch tour voyage wake cost castcheck；再后面 walls、panels。

## 数
- 主线加支线：种子 1 是 39.2 小时，种子 3 是 38.4（旧表 32.0 / 35.4）。
- 全收集合计：63.6、62.5 小时（目标 54，最低 50，过线；旧表 45.8、46.8 是没有 Legends 的时候）。支线 145/145，图鉴 156/156，Headliner 与 Titan 16/16，67 点。通关后每小时新东西多在 5~13 件，最稀的一小时种子 1 有 2 件、种子 3 有 1 件。
- Freestyle（每档 8 局，样本小）：Encore 1 / 5 / 10 / 15 / 20 通关率 63 / 13 / 88 / 88 / 50%，旧表 50 / 25 / 91 / 75 / 75%；一到二十阶各通一次约 21.7 小时。
- balance gate / heat：白板与八派中位时长 0.80~0.96 倍标准，胜率 90~96%，与 docs/BALANCE.md 一致。
- expedition：Encore 1 中等机器人通关 48%（旧表 50%），通关局 30~40 分钟。
- namedlab（白板，24 局）：35 条里高手全过；中手偏高（>85%）九条，最高 nm_hush_3 96%；nm_rustwater_1、nm_voltage_3 的 Chill 胜率不到 20%。

## 我动过的别人的文件
- src/sim/giants/whiteout.ts（三处）、atlas.ts（一处）：`g.move!.id` 改 `g.move?.id`。出招当帧就被打断时 move 已经没了，搏 Titan 会直接抛错停帧。重现：改之前 `npx tsx tools/playtime.ts --seed 2 --side 0`，在 Whiteout 处崩。行为不变。

## 请求
### 给 Legends（src/sim/named、src/data/named）
- `npx tsx tools/namedlab.ts --schools`：八派满级样板打同一条鱼差得很开。只是机器人不读「别敲」的（nm_ember_1、nm_rustwater_2、yx_heavymetal，加 `--hush` 就都过）不算。下面几条加了也不行，中等机器人胜率：
  - nm_stacks_2：Flow 0%、Volt 17%、Frost 33%，其余 50~100%。流派把鱼收得太快，待不进圈里。看 `--trace nm_stacks_2 --flow`。
  - yx_mirrorball：Flow 0%、Drift 25%、Frost 50%，其余 75~100%。
  - yx_feedback：Flow、Frost、Remix 0%，Volt 50%，其余 88~100%。
### 给界面（src/ui）
- [已改] 右上角一排圆钮（hud-sail.ts 的 `.corner .rbtn`）没有 data-f；请加 `data-f=id`。
- [已改] `iconBtn`（dom-kit.ts）的 data-f 用的是译过的字，换语言就变；请改用传入的图标名或另给 id。
- harbor 点开 home、pond、board、expedition、chart，标题仍是旧中文（见下面 panels 结果）。
### 给文档
- docs/BALANCE.md 还是旧世界的流派名与时长表；README.md 里 `--r=qianyu` 是旧海域 id。

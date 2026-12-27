# 新手前十分钟
随改随更新。
## 进度
- 10:40 开工：读完 loop.md、UI.md §4、tutor / prologue / angling / input / practice。发现：练习场只有界面，`practice:` 没人接；Split View、水深没有逐个出现；开场是两条沙丁，与 §4 的时间表对不上。
- 下一步：剧本 tools/scripts/first10.mjs（真按键、真手指）→ 开场改成一条沙丁走完全表 → 练习场接真模拟 → 断弦后的逐个出现。
- 10:42 写完（编译过、测试过，还没看图）：`game/coach.ts`（开场一条沙丁走完 §4 的表，旁听模块）、`game/tutor.ts` 重写（停、慢、代做、逐个露面）、`game/drill.ts`（练习场接真模拟，16 手都跑通）、`tests/first10.test.ts` 21 条、剧本 `tools/scripts/first10.mjs`。
- 修了一个大的：免扣模块一挂上，`chain.ts` 就以为有剧本接管，整个游戏的 Go Live 都亮不起来。给 `FightModule` 加了可选的 `light`（旁听），`sim.ts owned` 只认接管的。
- 在排队：`.shots/first10-key.log`、`-phone.log`、`-pad.log`。
- 10:57 iPad 1180×820 真手指走完全表（70 秒到吞舟）。看图改了：影子贴近水面、专用机位（`Coach.shot`）；`live` 那一刻屏上只剩 Go Live（`#ui.only-live`）；触屏高屏的 Go Live 钮往上挪 28，不再压弦韧数字（`ui/touch.ts` 一个数）；键鼠第一竿的键帽自己一按一松。半路剪线再来不从头教。`story.ts` 头一次有点数时自动摆出三张大卡。`tests/loop.test.ts` 四条按新教法改过。
- 在排队：键鼠、手机两跑重来（上一次剧本自己提前退了，不是游戏的错）；剧本 `reveal.mjs`（逐个出现、练习场、三张大卡）写好没跑。
- 11:12 键鼠、手机、iPad 三跑全到片名与归岛，零报错；字换方块的一跑也到了；什么都不按 144 秒到片名。`reveal.mjs`：六样逐个出现、断线卡 → Sound Check → 打满 8 下带成绩回来、港里开练剪线回港、三张大卡自己摆出来，全过。
- 正在：大影子另画一片（`game/loom.ts`），键鼠头一回的 Go Live 大钮；乱按、一直失手两跑在排队。
- 11:26 九跑全过、零报错：键鼠 57 秒 / 手机 66 秒 / iPad 66 秒到吞舟；字换方块；什么都不按 144 秒；乱按 102 秒（先前会卡在 Go Live：一下一下点的人圈永远满不了，已修，并进了测试）；一直做反 113 秒。旧剧本 `open.mjs` 在新开场上也走得通。全量测试 912 条过 911，剩一条不是这边的（见请求）。
- 12:12 手机上 `first10 --to=end` 走通：片名 → 归岛 → 电台 → 照相 → 三张大卡自己摆出来 → 选一派，点数花掉。
## 怎么跑
`node tools/play.mjs first10 [--mobile=… --vw= --vh=] how=follow|idle|mash|fail blocks=1 to=cine|home|end only=名字`；`node tools/play.mjs reveal [only2=1]`（断弦之后与练习场）。
## 改了别人的文件
- `sim/fight/api.ts`、`chain.ts`、`sim.ts`：`FightModule.light` 与 `Sim.owned`。旁听的模块不算接管，不然 Go Live 永远不亮。
- `ui/touch.ts`：高屏上 Go Live 的 y 从 238 改 266，原来压着弦韧数字。
- `ui/ghost.css` 末尾一段：只露 Go Live、键鼠头一回的大钮、逐个露面的一圈亮、手机字幕让位、断线卡下不透字幕。
- `tests/loop.test.ts`：教学那四条按新教法改。
## 请求
- 流派面板：三张大卡上「CHANGE ANYTIME」写在底栏，`UI.md` §4 要的是卡角，每张卡角上放一个小签（`ui/panels/school-pick.ts`）。
- `src/ui/part-names.ts:12` 的 `t(ITEMS[…] ?? '')` 抽不出字面量，`tests/text.test.ts` 因此挂一条。
- 多语言：新句子「Finish this fish first. Then practice all you like.」要抽进词典。
- 12:14 手机搏鱼时字幕只留字、不带电波牌（会盖住 STRIKE）。这一条 CSS 改完没再截图。

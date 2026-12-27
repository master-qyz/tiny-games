# 新手前十分钟
随改随更新。
## 进度
- 10:40 开工：读完 loop.md、UI.md §4、tutor / prologue / angling / input / practice。发现：练习场只有界面，`practice:` 没人接；Split View、水深没有逐个出现；开场是两条沙丁，与 §4 的时间表对不上。
- 下一步：剧本 tools/scripts/first10.mjs（真按键、真手指）→ 开场改成一条沙丁走完全表 → 练习场接真模拟 → 断弦后的逐个出现。
- 10:42 写完（编译过、测试过，还没看图）：`game/coach.ts`（开场一条沙丁走完 §4 的表，旁听模块）、`game/tutor.ts` 重写（停、慢、代做、逐个露面）、`game/drill.ts`（练习场接真模拟，16 手都跑通）、`tests/first10.test.ts` 21 条、剧本 `tools/scripts/first10.mjs`。
- 修了一个大的：免扣模块一挂上，`chain.ts` 就以为有剧本接管，整个游戏的 Go Live 都亮不起来。给 `FightModule` 加了可选的 `light`（旁听），`sim.ts owned` 只认接管的。
- 在排队：`.shots/first10-key.log`、`-phone.log`、`-pad.log`。

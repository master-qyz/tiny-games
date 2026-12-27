# 面板·装备构筑（panels/{fishshop,gear,loadout,school,soul,ship,shared,practice} 与 gear-art / ship-art / stock-art / school-pick）
随改随更新。
- 八个面板与全部子页都看过图、改过六轮：1180×820、1440×900、960×540、844×390，1920×1080 抽查 Loadout 与 Boatyard，`?lang=xx` 查过 1180×820 全部与 844×390 四屏。成片在 `.shots/final/ui/gear-<宽>-*.png`。
- `node .shots/pg-act.mjs` 真点一遍：练习开始、换预设、装采样、三选一、买与装、一键最好、淬炼、改装、换漆、卖鱼，命令都生效、无报错。
- 没做完：手机与 960 宽的调音台旋钮只有约 45×41，够不到 48；伪语言在手机 Workshop 说明区会挤（页签折成两行时）；真词典、实体手柄、真触屏没试。
- 给别人的提醒：`gl()` 小图标的宽高是写在元素上的 em，CSS 里写 width 不管用，要改 `font-size`。

## 接口
- Sound Check 面板 id：`soundcheck`。`arg` = 手法名，或成绩 `{ tech, speed, hits, tries, best }`（打完再打开时带上，会显示这一轮几对几）。开始时关掉所有面板并发 `act('practice:<手法>:<slow|mid|full>')`，陪练由主控接。
- Styles：`arg` = 流派 id / 节点 id / Mashup id / `'bond'` / `'song'` / `'pick'`（三选一；一个点都没投时自动先出）。选定后按 `PLANS` 把手上的点投进去并装好。
- Samples：`arg` = 鱼种 id 或槽位号。Loadout：`arg` = `{ slot: 'bait' }`。Market：`arg` = `sell | bait | mat`。Boatyard：`arg` = `ship | mod | paint`。Workshop：`arg` = 槽位或 `{ at: 'mirage' }`。
- `shared.ts` 新增 `redraw(c, ...kids)`、`real(...)`、`asDeltas`；`schoolInk()` 返回 `var(--s-…)`。`soul.ts` 仍导出 `clue`，`ship.ts` 仍导出 `shipShape / shipSvg`。
- `town.css` 已删（只有鱼市引过它）。旧面板在用的 `.cols .btns .foot-l .lab .txt .dim` 还在 `shared.css` 里。
- 拍图：`node .shots/pg.mjs 1180x820 名字 "p=gear" …`，走同一把排队锁，自带小字、截断、热区、出屏检查。

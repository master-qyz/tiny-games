# 面板·装备构筑（panels/{fishshop,gear,loadout,school,soul,ship,shared,practice} 与 gear-art / ship-art / stock-art / school-pick）
随改随更新。
- 代码都写完一遍、编译过：Workshop / Tuning（gear.ts）、Loadout（loadout.ts，从 soul.ts 拆出）、Styles 调音台与三选一（school.ts、school-pick.ts）、Samples 打击垫（soul.ts）、Boatyard 唱机（ship.ts）、Market 冰桶（fishshop.ts）、Sound Check 踏板（practice.ts）。
- 正在做：逐张拍图、每轮挑三处改（截图排队中，还没有看过图的面板不算完）。
- 下一步：四种尺寸与 `?lang=xx`；成片放 `.shots/final/ui/`。

## 接口
- Sound Check 面板 id：`soundcheck`。`arg` = 手法名，或成绩 `{ tech, speed, hits, tries, best }`（打完再打开时带上，会显示这一轮几对几）。开始时关掉所有面板并发 `act('practice:<手法>:<slow|mid|full>')`，陪练由主控接。
- Styles：`arg` = 流派 id / 节点 id / Mashup id / `'bond'` / `'song'` / `'pick'`（三选一；一个点都没投时自动先出）。选定后按 `PLANS` 把手上的点投进去并装好。
- Samples：`arg` = 鱼种 id 或槽位号。Loadout：`arg` = `{ slot: 'bait' }`。Market：`arg` = `sell | bait | mat`。Boatyard：`arg` = `ship | mod | paint`。Workshop：`arg` = 槽位或 `{ at: 'mirage' }`。
- `shared.ts` 新增 `redraw(c, ...kids)`、`real(...)`、`asDeltas`；`schoolInk()` 返回 `var(--s-…)`。`soul.ts` 仍导出 `clue`，`ship.ts` 仍导出 `shipShape / shipSvg`。
- `town.css` 已删（只有鱼市引过它）。旧面板在用的 `.cols .btns .foot-l .lab .txt .dim` 还在 `shared.css` 里。

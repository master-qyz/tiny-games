# 面板·装备构筑（panels/{fishshop,gear,loadout,school,soul,ship,shared,practice} 与 gear-art / ship-art / stock-art / school-pick）
随改随更新。
- 1180×820 八个面板与全部子页都看过图、改过三轮；844×390 看过一轮并改过，正在看 1440×900、960×540、`?lang=` 长文字。
- 这一轮改掉的：Workshop 说明搬到左边暗处、不再盖住竿与轮（各件镜头远近不同，见 `ZOOM`）；Loadout 牌子不压竿；三选一换成满色三条；唱机放大、船伸出水面；冰桶里的鱼与猫放大；Sound Check 屏幕有海、一打开就在演示。
- 下一步：成片放 `.shots/final/ui/gear-*.png`。

## 接口
- Sound Check 面板 id：`soundcheck`。`arg` = 手法名，或成绩 `{ tech, speed, hits, tries, best }`（打完再打开时带上，会显示这一轮几对几）。开始时关掉所有面板并发 `act('practice:<手法>:<slow|mid|full>')`，陪练由主控接。
- Styles：`arg` = 流派 id / 节点 id / Mashup id / `'bond'` / `'song'` / `'pick'`（三选一；一个点都没投时自动先出）。选定后按 `PLANS` 把手上的点投进去并装好。
- Samples：`arg` = 鱼种 id 或槽位号。Loadout：`arg` = `{ slot: 'bait' }`。Market：`arg` = `sell | bait | mat`。Boatyard：`arg` = `ship | mod | paint`。Workshop：`arg` = 槽位或 `{ at: 'mirage' }`。
- `shared.ts` 新增 `redraw(c, ...kids)`、`real(...)`、`asDeltas`；`schoolInk()` 返回 `var(--s-…)`。`soul.ts` 仍导出 `clue`，`ship.ts` 仍导出 `shipShape / shipSvg`。
- `town.css` 已删（只有鱼市引过它）。旧面板在用的 `.cols .btns .foot-l .lab .txt .dim` 还在 `shared.css` 里。
- 拍图：`node .shots/pg.mjs 1180x820 名字 "p=gear" …`，走同一把排队锁，自带小字、截断、热区、出屏检查。

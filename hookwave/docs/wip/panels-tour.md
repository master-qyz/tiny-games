# 面板·巡演与图鉴（panels/{chart,quest,dex,named,records}.*）
随改随更新。
- 代码都写完一遍、编译过：Chart（chart.ts 海报与信息卡 + chart-map.ts 图面）、Quests（quest.ts 歌单）、Gigs（quest-board.ts 灯柱传单）、Fish-dex（dex.ts 画本 + dex-doodle.ts 蜡笔画）、Records（records.ts 金唱片墙，从 dex.ts 拆出）、Legends（named.ts 通行证墙，长在 Fish-dex 的第三个页签）。
- 正在做：逐张拍图改细节。成片放 `.shots/final/ui/tour-*.png`。

## 接口
- Quests：`arg` = 任务 id 或 `'board'`。Chart：`arg` = `Dest`（quest.ts 导出）或 `{ region }`。Fish-dex：`arg` = 鱼种 id / 海域 id / `'chain'` / `'named'` / `'named:<id>'`。Records：`arg` = `rec | ach | size`。
- `quest.ts` 导出 `destOf goButton rewardChips conds times busyNow`；`dex.ts` 导出 `photo(c, sp, w, h, { bg, shadow, gold })`（带底的真立绘，没接渲染器时退回扁平鱼像）；`dex-doodle.ts` 导出 `doodle(sp)` → `{ svg, say }`（Pip 的画与她的一句话，别处要用也行）。
- `dev/panels.html` 新增 `flags=named_open,nm_sunny_1:2`。

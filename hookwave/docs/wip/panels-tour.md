# 面板·巡演与图鉴（panels/{chart,quest,dex,named,records}.*）
- **做完了**：Chart、Quests、Gigs、Fish-dex（Fish / Chains / Legends）、Records（Gold Discs / Awards / Sizes）全部重写；1180×820、1440×900、960×540、844×390 与伪语言 `lang=xx` 都拍图看过，改了六轮。成片在 `.shots/final/ui/tour-*.png`。
- **没做**：拖动、双指、滚轮和键盘走位没有真机试过（只看过截图）；没有在真实游戏流程里走一遍；中日韩字体下的排版没有拍图。
- **下一步**：在真实流程里点一遍 Chart 的 Sail there / Set course / Follow the light；伪语言下 Quests、Chart 底栏按钮很长时会压到歌单与海报的边，真译文若也这么长再收。
- `src/ui/rubbing.ts` 已删（没有人再引用）。

## 文件
- `chart.ts` 海报、信息条、去哪儿；`chart-map.ts` 图面、标记、手势；`chart.css`（`ch-` / `mp-`）
- `quest.ts` 歌单（`ql-`）；`quest-board.ts` 灯柱传单（`gg-`）
- `dex.ts` 画本与 Chains（`dx-`）；`dex-doodle.ts` Pip 的蜡笔画与她的话；`named.ts` 通行证墙（`nb-`）；`records.ts` 金唱片墙（`rc-`）

## 接口
- Quests：`arg` = 任务 id 或 `'board'`。Chart：`arg` = `Dest`（quest.ts 导出）或 `{ region }`。Fish-dex：`arg` = 鱼种 id / 海域 id / `'chain'` / `'named'` / `'named:<id>'`。Records：`arg` = `rec | ach | size`。
- `quest.ts` 导出 `destOf goButton rewardChips conds times busyNow`；`dex.ts` 导出 `photo(c, sp, w, h, { bg, shadow, gold })`（没接渲染器时退回扁平鱼像）；`dex-doodle.ts` 导出 `doodle(sp)` → `{ svg, say }`；`chart-map.ts` 导出 `chartMap(opt)`、`mapInk(region)`。
- Fish-dex 里点手法打开面板 `'soundcheck'`（practice.ts），传手法 id。
- `dev/panels.html` 新增 `flags=named_open,nm_sunny_1:2`。

## 要别人配合
- `src/sim/named/call.ts` 的条件句写死了米（「No deeper than 12 m」），鱼册别处按英尺显示，两种单位并排。

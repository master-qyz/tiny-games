# 构筑与肉鸽（data/schools/*、songs、bonds、gear、baits、shipmods、boons，sim/build，sim/expedition）
**做完了**：八个 Style 全部（心法、技能、变招、被动、绝技、路线）、14 首 Riff。
**做完**：28 个 Mashup。
**正在做**：gear → baits → shipmods → sim/build → boons → expedition → 测试。
## 给界面同事
- 技能说明里有占位小图标 `{reel} {give} {lean} {strike} {off} {line} {guard} {stam} {hype}`，请过 `rich()`。流派的 motto / desc / fear、Riff 说明里也有。
- 入门说明（`core.desc`）一行一件事，用换行分开：请给它 `white-space: pre-line`，或按 `\n` 切成列表。
- 变招（lv 3 / 4）说明 = 基础效果 + 变招那句，总长 ≤160 字符；其余 ≤110。变招名只在 `forms` 里，说明里不再重复。
- `Riff` 说明末尾自带指法图标串，别的地方不用再写一遍。
- `pct()` 留一位小数（+1.2%、+1.6% 以前都显示成 2%）。

# 奇遇与成长（data/encounters、home、shop、unlocks，sim/progress 除 board*，src/game 的字，sim/fight 的字）
随改随更新。

## 进度
- 奇遇 encounters.ts：前任已重写完，从头念过，保留。
- 做完：home.ts、shop.ts、unlocks.ts、sim/progress/*、sim/fight/api.ts 的脾气、src/game/*（含照相字标）。cjk 为 0，自己的路径 tsc 无错。
- 看过图：航行、照相界面、归岛港口、存下来的照片（右下角字标在）。没看过：漂流瓶信、奇遇卡、触屏提示、云存档提示、重温。
- 全量测试 862 过 3 败，都不在这一摊：named.test（nm_sunny_1 旧长度 26）、text.test 两条（ui/lead.ts 的标点正则、expedition/events.ts 15 条超 60）。
- 动过一处别人名下的：tools/scripts/misc.mjs 的选择器 .nd-photo 改成 .hw-photo，跟类名走。

## 说法（别处请沿用）
- 淬炼 = **Tune up**（+1 … +10）；重斫 = **Rebuild**（把 Tier 往上提）；方案 = **Loadout 1~5**；存档册 = tape；谱点 = Style Point(s)。
- 果汁吧（juicebar）的掌柜改成 **pip**（旧 rook）：照 Nana 的柠檬水配方卖喝的，有一行字湿了，她自己补。每日一杯的八种饮料在 `TEAS`，id 没动，第八种叫 The Green One。Rook 只在第五级说明里付了一次钱。
- 各海分店名：Biscuit's Market, Upstairs / Extra Hot / Secondhand / Indoors / Open Late / On Ice / North / Top Floor。
- 脾气的词与 hud-fight.ts 同：Wild / Jumpy / Heavy / Proud / Sleepy（`MOOD_INFO[x].ch` 已是译文，直接显示）。

## 给界面同事
- `panels/home.ts` 饮料页写死了 `keeper(c, 'rook', …)`，请改成 `HOME_MAP.get('juicebar')!.keeper`。`HomeDef.ch` 现为一到两个大写字母，有图标就用图标。
- `P.can(...)` 返回的是一整句话（差什么、去哪弄），可直接放在灰按钮下面或 toast，别再加前后缀。
- 方案名现在最长 20 个字符（`panels/soul.ts` 的 maxlength 还是 8）。
- 涂装 `PAINTS` 的 hull / trim / sail 换了新配色，可直接喂 `boat.setPaint({ hull, trim, a: sail })`；主循环还没接。
- 照相模式的类名 nd-photo → hw-photo，用的是 theme.css 的变量；右下角字标用 `logoSvg('wide', { plate: true })`。

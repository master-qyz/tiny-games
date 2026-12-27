# 设计系统：给做面板与 HUD 的同事（随改随更新）

看样子：`node tools/shot.mjs "dev/ui.html?view=kit&page=buttons" .shots/x.png --w=1180 --h=820`，page = buttons lists numbers forms strings type；
示范面板 `?view=panel&size=full|free|wide|side|small&tabs=4`；`view=` dialog(line=pick|off|you|narr|air|enc) banner(kind=) toast unlock confirm loading。背景用 `&bg=/.shots/now-sunny.png`。
源码示例在 dev/ui.kit.ts，抄它。`&grow=1` 把所有字加长 45% 查溢出，`&font=2` 特大字，`&shapes=1` 色弱，`&calm=1` 减弱动态，`&touch=1` 触屏。`await __check()`（截图时 `--eval="__check()"`）查出界、字小、钮小。

## 已就位（能编译、看过图）
theme.css 变量 · string.ts 弦 · rich() · dom-kit 部件 · dom-panel 框架 · dom-pad 手柄补充（方向与 A/B 由 game/input.ts 翻成键盘事件，别再翻一遍） · toast 队列/横幅/解锁/字幕/载入 · dialog 对话。

## 三十秒写一个面板
```ts
import { registerPanel } from '../dom-panel';
import { btn, deltas, price, rich, row, rows } from '../dom-kit';
import { T, P, t } from '../../i18n';
registerPanel('soul', (c) => {
  c.title(t('Samples'), t('Passive powers from fish'));          // 标题牌：大字 + 一句白话（行话必写）
  const draw = () => { c.body.replaceChildren(…); c.foot.replaceChildren(btn(t('Equip'), () => c.run({…}) && draw(), { kind: 'main', off: c.progress.can({…}) })); c.focus(); };
  draw(); return { size: 'free', veil: 0.4, refresh: draw };
});
```
- `size: 'free'`：内容铺满整屏，页头浮在上面，自己让开 `var(--pt)`（页头弦的高度）与 `var(--pb)`（底栏高度）。**做「实物」面板用这个**。`full` 内容在页头底栏之间并自动滚动；`wide` 限宽居中；`side` 右侧抽屉；`small` 小窗。`veil` 0~1 是遮场景的墨浓度。
- 页头那根弦是 `c.string`：成交、换件、解锁时 `c.string.pluck(0.7, 1.2)`。
- `c.tabs()` 是挂在弦上的钩，挤不下会自己另起一行；Q E / LB RB 换页，手柄、键盘、焦点都不用管，只要可点元素带 `data-f`（稳定 id）。
- 主行动放 `c.foot`（右下），每屏至多一个 `kind: 'main'`，底栏并排按钮 ≤2。

## 变量（theme.css / dom-kit.css）
- 颜色：`--ink --ink2 --ink3 --foam --mute --coral --sun --aqua --volt --grape`；`--live` = 当前海域主色（弦、标题牌、姓名）；`--sea-shallow --sea-deep --sea-zenith --sea-horizon --sea-a --sea-b` 海域调色；`--r1…--r5` 稀有度；`--s-heavy…--s-remix` 流派；`--lift --lift2` 块底；`--hair` 细分隔线；`--veil2` 压在场景上的墨底；`--foam2` 长段落淡一档；`--soft` foam 底上的次要字；`--disc` 圆盘底。**不许写死色值**；画布里用 `theme.ts` 的 `C`（色弱时会变，现读，别存成常量）。
- 字号：`--t1`(14) `--t2`(16) `--t3`(20) `--t4`(28) `--t5`(44) `--t6`(72) `--t7`(120)，已乘字号三档；标题体再乘 `var(--head-k)`，hero 体乘 `var(--logo-k)`（中日韩等视觉大小）。
- 字体类：`.tt` 标题体全大写 · `.lb` 小标 · `.hero` 只给 ≤10 个字符的大字与章节数字 · `.n` 等宽数字 · `.mute` · `.live`。
- 版心：`--gut` 左右留白、`--sl --sr --st --sb` 安全区、`--hit` 热区下限、`--tan8`。1rem = 10px × 缩放，尺寸一律 rem。
- 断点类（根上恰有一个）：`.bp-phone .bp-small .bp-pad .bp-desk .bp-xl`；`.is-short` 等于 bp-phone；`.is-cjk .is-calm .is-shapes .is-lefty`；设备 `.in-keys .in-mouse .in-pad .in-touch`。
- 闪白类效果的不透明度乘 `var(--flash)`（跟设置走：1 / .25 / 0）。
- 动画名：up from-l from-r show gone slam draw shake；缓动 `--pop --out`，时长 `--in`。

## 部件（dom-kit.ts）
| 函数 | 用在哪 |
|---|---|
| `btn(label, on, { kind: 'main'｜'line'｜'quiet'｜'danger', icon, off, note, key: ['Space','A'], id })` | danger 自带长按（键盘手柄变成按两次）；off 给原因 |
| `row / rows` | 文字为主的列表；选中翻白；`col` 左缘流派色条 |
| `card / cards` | 只给图是主角的东西，别铺卡片墙 |
| `deltas([{ name, from, to, less }])` | 换件对比，自动只列会变的 ≤3 行 |
| `bar(p)` `meter(label, v, max, { to, seg })` | 进度弦；`to` 画预览段 |
| `pips(n, max, { label })` `odds(0~4)` | 格数；胜算五档 |
| `rarity(1~5)` `stars(n)` `fresh()` `chip()` | 角标点、星、列表里的「新」、小签 |
| `sticker('new'｜'record'｜'xxl'｜'golden')` | 贴纸，一屏最多一张 |
| `price(cost, save)` `wallet()` `plate(text)` `cap('E','X')` | 价、钱袋、标题牌、键帽 |
| `toggle segs slider stepper option` | 表单 |
| `split(left, right)` | 左列表右详情，**只许 Settings / Saves / Help** |
| `blank(text, btn)` `tip(el, '[重点] 文字')` `fishPic / c.fish()` | 空状态、说明浮层、鱼图 |
| `live(opts)` `rule()` `loader()` `hooks()` | 弦、静态分隔弦、载入、单独用的钩页签 |
| `rich('Hold {reel}')` `gl('clam')` | 文字里的图标。部件的 name/note/label 收字符串时已自动 rich |
数字：`num lenText massText depthText speedText spanText pctText clock`（dom.ts，自动按语言与公制英制）。

## 新增的 ui 接口
`ui.unlock({ title, text, icon, tag, big, demo })` 解锁，demo 用 `unlock-demo.ts` 的 `discs([[图标, 颜色]…], (i, t) => [x%, y%, 缩放, 不透明])` 几行就能写一段；主色跟着 `ui.sail` 的 region 自动换，别的场合 `ui.sea(region)`；`ui.loading(p | null, 文字)`；`ui.device`；`banner(…, 'lord')` 9 阶登场；设置多了 `flashes: full｜soft｜off` 与 `units`。

## 禁忌
- CSS 类名必须带自己面板的前缀（如 `sm-…`、`ch-…`），不许写 `.panel p`、`.scroll > …`、`.up`、`.gl` 这种全局选择器，旧面板就是这样互相踩的。
- 8° 斜切只有主按钮与标题牌；不描边、不投影、不发光、圆角只有 .6rem；coral 在菜单里只给主按钮；缺钱缺料用 sun。
- 不用 emoji，不用省略号截字，不写 `text-overflow`。不自己开 rAF：面板用 `tick(dt)`，弦用 live()。
- 旧变量（--paper --cin --gold-ink …）与 `.nd` 已删；重写时把用到的旧 CSS 文件整个换掉。`C.paper`、`BRUSH`、`KAI`、`cn()`、`shichen()` 只是旧名垫片，别再用。

## 现状与接手点
- 看过图：1180×820、1440×900、960×540、844×390 的面板、对话、奇遇卡、横幅、提示、解锁、确认、载入、各部件页；特大字、色弱、减弱动态各抽查过一两屏；`grow=1` 加长 45% 查过面板、对话、确认、解锁、按钮。
- 真浏览器里试过：方向键焦点、Q/E 换页签、Esc、对话点按补完/下一句/长按快进、数字选项、危险按钮长按与键盘按两次、解锁收起。用假手柄数据接真 `game/input.ts` 试过：下键一次一格、RB 一次一页、A/B、危险按钮按两次。**没试过**实体手柄、真触屏、`?lang=` 真词典、整局游戏里跑。
- 九片海的主色在 `theme.ts` 的 `LIVE` 表（neon 用 a 洋红、stacks 用 shallow 绿，免得和 sunny 分不清）；`r=neon` 等参数可看任一片。
- 单测 `tests/ui-kit.test.ts`：主色对比度与两两色差、断点、单位、数字。
- 四位数不分组（4200 与 38,000 同列）是 `num()` 与 i18n 共同的 `min2` 写法，要改两处一起改。
- 还是旧样子、等各自的人重做：`dom-settings.ts`（设置要露出 flashes、units、语言）、`panels/*`、`hud-*`、标题画面。
- 别处要跟上：`src/render/named.ts` 169 行仍按 `.nd` 找界面根，要改 `.hw`；`src/game/photo.ts` 还在用旧字体名与宋楷；闪白特效要读 `settings.flashes`。

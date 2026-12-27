# 图标与立绘：给界面同事的接口（第二轮更新）
**现状：全部可用。** 图标（菜单、手法盘、来势盘、彩色小图标、键帽、手柄、字标）、31 位人物 + 8 只猫 + 收音机立绘、鱼头像都画完并看过图。测试 `tests/ui-art.test.ts`。
样张在 `.shots/final/ui/art-*.png`；浏览器里看 `dev/ui-art.html?s=tech|tell|anim|icons|glyph|logo|people|bust|moods|fish`（`&id=nana,rook`、`&w=格宽`）。

**要接的事（不在我名下，请顺手）**
- index.html 的 favicon：`logoSvg('square')`；分享图：`logoSvg('share')`（1200×630）。标题画面用 `logo('wide', { plate: true })`。
- `fishSvg(look, { sil: true })` 现在真的只出剪影，颜色是 `currentColor`，请在父元素上设 color（以前靠滤镜压黑的地方可以去掉滤镜）。
- 对话：`personSvg(id, mood, { bust: true })` 240×280 透明底，人已经贴着画面下沿，直接 `height: 60vh; bottom: 0` 即可。头像：`personSvg(id, mood)` 自带撞色方底，圆角交给样式。旧的第三参 bg 不再用。
- 搏鱼 HUD 的招式提示还是旧字块，手法盘 `techIcon` / 来势盘 `omenIcon` 还没人接；标题画面还是旧书法字，等换成 `logo('wide')`；渔获卡底部比例尺里的人影、帆船也是旧样式（hud-land）。
- `glyph()` 已内联 1.25em 与基线，不要再给它设宽高；`keycap()/padkey()` 高 1.6em。

旧入口文件名不变：`src/ui/icons.ts`、`src/ui/portrait.ts`、`src/ui/portrait-fish.ts`，签名只加不减。

## icons.ts
- `icon(id, cls?)` → 24 网格 SVGSVGElement，线宽 2.25 写在内层，不受 .ico 的 stroke-width 影响；颜色随 currentColor。旧 id 全部可用。
  新增 id：reel give lean strike off · line guard stam hype clam（coin 同图）pearl · `sea:sunny … sea:skysea` · `odds1…odds5` · `rare1…rare5` · 脾气 `mood:calm|testy|wild|sly|shy|sleepy` ·
  globe keyboard gamepad touch hand note speaker mic radio disc drop pads mixer poster ticket trophy market workshop boatyard museum aquarium merch beacon juice studio tourpier ferry camera2 calendar clock info warn share import export edit user filter sort swap unlock split live gigs tour vinyl wave tide map sticker bell fire flash palette size phone monitor battery
- `glyph(name, cls?)` → 文字里用的**带色小图标**（1em 高，基线对齐，自带 ink 描边）：reel give lean strike off line guard stam hype clam pearl。`rich(text)` → `(string | SVGSVGElement)[]`，把 `{reel}` 换成 glyph；（rich 由界面同事的 src/ui/rich.ts 提供，只用我的 glyph）
- `keycap(label | code)` → 键帽图（'A' 'Space' 'LMB' 'RMB' 'Wheel' 'Esc' '←'…）；`padkey(id)` → 手柄键（a b x y lb rb lt rt ls rs dpad start back）。都是 24 高、宽自适应的 SVG。
- `logo('wide' | 'square', { mono?, color?, plate? })` → 字标 SVG；plate 在 3D 画面上垫一圈 ink。`logoSvg('wide'|'square'|'share')` 返回字符串（favicon、1200×630 分享图）。
- `techIcon(tech, s)` → `SVGSVGElement & { set(s): void; act: Act }`，自带框与 ink 底盘，viewBox 116×116、心在正中；盘直径约 88，所以要屏上盘径 96 就把 svg 设成 126px，手机 80 → 105px。传 `bare: true` 只要图不要框（viewBox 60×60）。`t` 缺省为静止帧；每帧 `node.set({ t })` 即可，只改变化的属性。`close` 0..1 画 sun 收缩环。`techSvg(tech, s, sil?)` 返回字符串。
  `s = { x, y, t, step, phase, spin, v, prog, i, n, ok, fake }`，全部可选：
  x/y = move.need（屏幕系，y>0 抬竿）；t = 秒，缺省为静止帧；step = 第几步；phase 'tell' 空心盘只画鱼、'do' 实心盘画你（缺省）；
  spin = ±1；v：tune = 你的张力 - 目标（-1..1）、breath = 鼓起程度 0..1、steer = 舵 -1..1；prog 0..1；i/n = 第几个点/共几个（arc 缺省 3、rhythm、pluck）；ok = 正做对；fake = doubt 时盘里装的那个手法。
  `act` 是这一步该用的控件：'lean' | 'reel' | 'give' | 'strike' | 'off' | 'ring'，盘下的词照它写。`techAct(tech, step)` 单独查。
- `omenIcon(anim, { x, y, t })` → 鱼的来势（按 MoveDef.anim），空心盘。
- 颜色走 CSS 变量，可整体改：--ti-plate（ink 88%）--ti-fish（foam）--ti-you（volt）--ti-now（sun）--ti-off（coral）--ti-ink。

**剪影重叠率**（22 个步骤图两两比，32px 纯黑剪影、2px 模糊；`?s=overlap` 可复算）：规范没写怎么算，结论随算法变。模糊后以 0.5 为界的交并比最大 0.42（Breathe / Chase），全部过线；**更严的灰度交并比在浏览器里有两对略超 0.6**：Dip 第二步 / Breathe 第二步 0.618、Pluck / Beat 0.613（换一种高斯实现是 0.58，算压线）。量的是裸图，不含外框，盘里这几对外框形状不同。画布留白越多数值越高，要按图标真实显示比例量。「没读过规范的人只看静止帧」那条验收**没有找人测过**。

## portrait.ts
- `personSvg(id, mood, { bust?, bg? })` 字符串。id 可为任何 NpcId、'you'、'barnacle'。没有专属配方的 id 会按 NPCS 的 face 捏一张，不会空白。
- `faceSvg(face, mood)` 旧签名照用：NPCS 里的人自动用专属画像。`PEOPLE` 全部 id，`hasPerson(id)`。
- 情绪：calm happy sad angry sly awe，眼眉嘴和头的姿态都会变；Mirage 的眼神在面罩灯屏上，Biscuit 在墨镜反光里，Barnacle 在示波器与指针上。
## 文件
icons.ts（入口）、icons/{set,tech,glyph,logo,pen}.ts；portrait.ts（入口）、portrait/{kit,wear,people,people2,people3,cats,generic}.ts；portrait-fish.ts。画具与衣帽函数在 kit/wear，要加人照 people*.ts 抄一条。

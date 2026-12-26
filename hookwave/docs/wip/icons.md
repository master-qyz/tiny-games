# 图标与立绘：给界面同事的接口（第二轮更新）
**现状**：图标全部可用（菜单、手法盘、来势盘、彩色小图标、键帽、手柄、字标）；立绘与鱼头像正在画，旧 faceSvg 仍可用。
看样张：`.shots/final/ui/`。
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
  spin = ±1；v：tune = 你的张力 - 目标（-1..1）、breath = 鼓起程度 0..1、steer = 舵 -1..1；prog 0..1；i/n = 第几个点/共几个（arc、rhythm、pluck）；ok = 正做对；fake = doubt 时盘里装的那个手法。
  `act` 是这一步该用的控件：'lean' | 'reel' | 'give' | 'strike' | 'off' | 'ring'，盘下的词照它写。`techAct(tech, step)` 单独查。
- `omenIcon(anim, { x, y, t })` → 鱼的来势（按 MoveDef.anim），空心盘。
- 颜色走 CSS 变量，可整体改：--ti-plate（ink 88%）--ti-fish（foam）--ti-you（volt）--ti-now（sun）--ti-off（coral）--ti-ink。

## portrait.ts
- `faceSvg(face, mood, bg?)` 字符串，160×160，签名不变（认得 NPCS 里的人就用他的专属画像）。新增 `personSvg(id, mood, { bust?: boolean, bg?: boolean })`：id 可为任何 NpcId、'you'、'barnacle'；bust=true 给对话用的高立绘 240×280，透明底。
- 情绪：calm happy sad angry sly awe。

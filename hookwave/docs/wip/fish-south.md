# 鱼·前四海（sunny / stacks / ember / rustwater 的物种、Samples，加 moves / clans / statuses / TECH_INFO）
## 做完（编译过，测试过）
- TECH_INFO（16）、moves（49 招）、statuses、clans：英文源文；`ch` 是两位大写缩写兜底；单词名带语境（`Counter|~technique`、`Chill|~status`、`Silvers|~fish family`）。
- 四片海 71 种鱼：epithet / tactic / lore / look 全换；71 个 Samples 的名字与说明；`souls/index.ts` 的「底子」句改成 `Always on: …`（全书共用）。
- 双关名旁边都有 `/* tl: … */`。
- 看过图：四片海的图鉴表都看过（小图、只有侧面），颜色鲜明，没再改色。
- 改过的测试：species-sunny、species-rustwater（文案新规：无中文、无禁词、长度上限）；fight、world.eco 里按中文名找鱼、找钓点的两处改成按 id。
## 没做完
- species-rustwater.test 里 `done()` 现在只对 rustwater 查新文案规则；voltage / neon 换完英文后请改成恒真。
- 同一个测试的「大小、斤两、颜色」现在红在 neon：dipperray 与 nebula 的体型、花纹、尾巴、背色撞了，改其中一条即可。
- 打法一句的上限是 230 字符（text.test 的 limitOf）。
## 给同事的接口
- 状态名统一用这些词：Chill · Frozen · Charge · Rattled · Tangled · Dizzy · Stage Fright · Marked · Heated · Winded；玩家身上的：Hot Line · Holed Up · Line Twist · Iced Line · Numb Hands · Weedy。
- 族类名：Silvers · Reef Kids · Hunters · Swords · Eels · Rays · Bottom Dwellers · Hard Shells · Inkers · Jellies · Deep Ones · Whales · Old Timers · Oddballs。
- 后几片海的 Samples 照这个写法：`soul('id', 'Name', /* tl: … */ …, (lv, x3) => T\`主句 ${数}…\` + x3(t('三阶那句')), …)`，空格由 `join3`（souls/sunny.ts）处理。钩子里的 buff / res 名字用 `t('…')`。
- 做鱼模型的同事：新花纹 `eq` / `waveform` / `graffiti` / `panels` 已经在这些鱼上用了，现在 bake.glsl 里还没实现，画出来是素的。
  eq：trumpetfish mako ziplineeel firepoker hammerhead overdrive barracuda；waveform：mackerel snook paddlefish heaterray monkfish giantsquid；panels：gulliver confettijelly snapturtle alligatorgar mossback inkjet mantaray；graffiti：graffitisole heavymetal。
  它们大多配 `glow.kind: 'pattern'`，请让花纹本身发光并跟 `U.uBeat` 走。remora 的 `crest` 想当头顶吸盘用，现在画出来是一排尖刺，要改模型；giantsquid 的 `whiskers` 是两条长触腕。
  不再用的：koi 体型、barbel / beard / antler / horn / lantern 部件（这四片海里已清空）。
- 用 `TECH_INFO[x].ch` 当提示字的地方（sim/named/hush、lords、ui/panels/dex、help）请改用 `.name` 或手法图标，`ch` 现在是 CO / GV 这样的缩写。

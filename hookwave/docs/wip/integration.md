# 集成清单（主控用；各同事报告里要别人配合的事都记在这里，做完打勾）
## 主循环 src/game
- [x] 每帧 `audio.bands?.()` → `U.uBeat.value.set(...)`；`audio.beat?.()` 供节拍判定；抛竿等口 `audio.calm(true)`；夜市场景 `audio.scene('afterparty')`。
- [x] `engine.cut()`：换海、瞬移、切镜头；`engine.final.flashes = settings.flashes`；`U.uBeat` 在静音时也要有温和脉动。
- [x] `ocean.cym?.(x, z, {note,k,style,col})` 每帧；PERFECT `{ring:1}`，BREAK `{bloom:1}`。
- [x] `ui.fight(s, ev, pts, dt)` 的 pts 补 head / parts / spot；`ui.fightStart({parts})`、`ui.hudParts`、`ui.ghost` 新手引导。
- [x] `ui.system('lost'|'stale'|'full')` 换掉 game.ts 手写卡片与两处存档 toast；`ui.sea(region)`、`ui.unlock`、`ui.loading`。
- [x] `setLook`（主角肤色发型）、（`game/voyage.ts` 已改用 GIANT_ZONE）
- [x] `src/game/photo.ts`：旧字体名、类名、水印。
- [x] `render/named.ts` 169 行 `.nd.is-calm` → `.hw.is-calm`。
- [x] 换语言在沙盒里会丢进度，先提醒（ui 侧 lang 面板 + main.ts）。
- [x] tools/play.mjs、tools/scripts/named.mjs 的旧类名（.ncard .lossc → .nc .ls）。
- [x] tools/audiocheck.mjs 的目标响度表按新曲目重写或删 --fit。
- [x] 开场 `g.sub('opening_radio')`（Barnacle 三句），现在没人调用。
- [x] `boat.setPaint({hull,trim,a:sail})` 没人调用，买了涂装船不变色。
- [ ] `ui/panels/quest.ts` 委托条子用 `gigText(b)`；71 行 MOOD 拼句；`panels/home.ts` 42 行饮料页掌柜改 `HOME_MAP.get('juicebar')!.keeper`；`panels/soul.ts` 方案名 maxlength 20。
- [x] `render/named.ts` 的 Glyphs：记号现在是词（最长 8 字母，译文更长），要量宽缩放、换标题字体。
- [x] `render/fish/bake.ts` 21 行：体长 15 米以上自动长绿苔，改成只认 extras 的 moss（Feedback 发绿）。
- [ ] Skysea 市场掌柜：nimbus 的头衔与 FISH_KEEPER.skysea / SHOPS.skysea.keeper=biscuit 对不上，二选一。
## 按中文认字的代码（换语言会失灵）
- [x] ui/panels/quest.ts 52、54；ui/index.ts 126（切章名）；panels/fishshop.ts 24；sim/expedition/deck.ts 84；panels/school.ts 84；expedition-cards.ts 68；soul.ts 的 TEMPER 排序表（STAT_INFO.group 现为 Power/Safety/Control/Luck）。用 `npx tsx tools/i18n.ts bare` 复查。（09:45 复查 bare 只剩 4 处，都不碍换语言）
- [x] TECH_INFO[x].ch 当提示字用的地方改 .name 或图标：sim/named/hush.ts、lords.ts、sim/progress/board.ts。
- [x] tools/textrules.ts：events 的结果文字按 160 查。
- [x] src/data/chains.ts 改英文、ui/lead.ts 与 ui/dialog.ts 的标点转义。
## 鱼与外观
- [ ] 花纹 eq / waveform / graffiti / panels 的着色器分支；remora 头顶吸盘。
- [ ] tests/species-rustwater.test.ts 的 done() 改恒真；build / quests / world.life 等旧断言。
## 文档与契约
- [ ] ART §4 阴影表补 mid 的 56 米级；ARCHITECTURE 后期次序景深 25；Quality 新字段。
- [ ] index.html 的 `<meta name="claude:search">` 去留（是平台约定的标签，保留内容英文即可）。
- [ ] 交付前删 docs/wip。
## 验收时要重点看
- 菜单与面板四尺寸；长文字 lang=xx；左手模式；字幕；连钓横幅；解锁屏；闪光 soft/off；ultra 档；水下发光纹拖影；TAA 下细杆断线。

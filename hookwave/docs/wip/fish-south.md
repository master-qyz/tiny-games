# 鱼·前四海（sunny / stacks / ember / rustwater 的物种、Samples，加 moves / clans / statuses / TECH_INFO）
## 做完（编译过）
- TECH_INFO、moves（49 招）、statuses、clans 全部英文；`ch` 改成两位大写缩写兜底，单词名带语境（`Counter|~technique` 等）。
## 正在做
- 四片海的 epithet / tactic / lore / look（先 sunny），再写 Samples，最后改 tests/species-sunny、species-rustwater。
## 给同事的接口
- 状态名统一用这些词：Chill · Frozen · Charge · Rattled · Tangled · Dizzy · Stage Fright · Marked · Heated · Winded；玩家身上的：Hot Line · Holed Up · Line Twist · Iced Line · Numb Hands · Weedy。
- 族类名：Silvers · Reef Kids · Hunters · Swords · Eels · Rays · Bottom Dwellers · Hard Shells · Inkers · Jellies · Deep Ones · Whales · Old Timers · Oddballs。
- 新花纹 `eq` / `waveform` / `graffiti` / `panels` 已在 PatternKind 里，等 render/fish 的 bake.glsl 实现；配 `glow.kind: 'pattern'` 时整条纹发光、跟 uBeat 跳。
- （更新）四片海 71 种鱼的文字、配色与 Samples 全部写完，测试通过；`souls/index.ts` 的「底子」句也改成了 `Always on: …`。Samples 主句用 T`…`，三阶那句用 `x3(t('…'))`，拼接由 `join3` 处理，后几片海照这个写法来就行。
- 正在：看图校色，第二遍改稿。

# Legends 与 Titan（data/named、sim/named、sim/giants、quests/side10~12、achievements、docs/POSTGAME.md）
## 进度：全部写完
- [x] `src/data/named/*`：27 条 Legends + 8 位 (Deluxe)。`seal` 不再写，通行证直接用 `name`。
- [x] `src/data/quests/side10.ts` `side11.ts` `side12.ts`：全部重写；id、旗标、目标、数值没动。
- [x] `src/sim/named/*`、`src/sim/giants/*`：部位、小标题、提示都是英文短语；Titan 与 (Deluxe) 收到三个词上下。
- [x] `src/data/achievements.ts`：名字像歌名或梗，条件一句话。
- [x] 测试：`tests/named.test.ts` 换成新要求；`tests/progress.data.test.ts` 加了一条成就文案检查。
- [x] `docs/POSTGAME.md`：按新世界写，含 27 条名单与各自规矩。
## 旗标白名单
`tests/quests.test.ts` 31 项原样通过，**不用给 side10~12 加新旗标**。
## 名单（别处要提就用这些名字）
见 `docs/POSTGAME.md` 第 2、3 节的两张表。八位再来一次的名字一律「<Headliner> (Deluxe)」。
## 给同事
- **画面，`src/render/named.ts` 的 `Glyphs.get`**：`glyph` 记号的 `ch` 从前是一个汉字，现在是箭头、数字，或一个词（`STRIKE`、`KNOCK`、`Counter`、`Fake-out`，最长 8 个字母，换语言后可能更长）。现在写死 58/98 px 与旧毛笔字体，词会被 128 的格子裁掉。要换标题字体，并用 `measureText` 量宽后缩到约 112 px 以内；第 136 行兜底的 `'？'` 改成 `'?'`。
- **界面，`src/ui/panels/named.ts`**：还是旧中文版，用的 `sealOf` 与鱼拓可以拿掉，改用 `pass.ts` 的通行证。`call.ts` 的 `parts()` 给的已是整句，直接显示。
- **接口**：`src/sim/named/kit.ts` 新增 `Hand`、`HAND`、`sides()`；规矩内部一律比 `Hand` 的 id，不比显示的字。`giants/atlas.ts` 的 `ITEMS`、`giants/nebula.ts` 的星座名由 `src/i18n/tables.ts` 换语言。
## 没做的
- 没开浏览器看图：记号里的词要等 `render/named.ts` 改完才有得看。

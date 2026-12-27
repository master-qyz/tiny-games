# 通关之后：Legends

结局（旗标 `ending`）之后的一整段内容。实测主线加支线 32~35 小时，全收集约 46 小时，而通关后第 6~10 小时几乎没有新东西。这里补的是**新事**，不是重复：每一条 Legend 有自己的来历、自己的规矩、自己的打法，只打一次就够。

- 目标：全收集（不含 Freestyle、得 Sample、链名、Backbeat 满级）**≥ 54 小时**；通关后任意一小时至少 3 件新东西。
- 不许做的：加价、加条数、加随机等待、同一条鱼要反复钓。

## 1. 故事

Dr. Quill 把 *Things That Are Not in the Sea* 重写成 *Things That Are in the Sea*。鱼种全写完了，Pip 说他漏了：**有些鱼是有名字的**。不是种的名字，是那一条的名字。码头边那条指挥两百条沙丁的，本地人都叫得出来，书上没有。

他膝盖不好，你去。每片海三条，本地人各说一段闲话，像都市传说：谁见过、它干过什么、规矩是什么。三条都见过了，那片海的 Headliner 会换个样子再来一次，名字后面多一个 (Deluxe)：你们上回见面之后，它也有了自己的后来。

九片海写完，书还剩最后一页。Dr. Quill 把笔递过来，那一页是你的。

语气照 `docs/BIBLE.md`：短句、口语、好笑在前、动人在后，不解释。每条都要有具体的东西（一只左脚的袜子、十个舔干净的碗），不写空泛的诗意句。字数上限以 `tools/textrules.ts` 为准：对白每句 ≤90 个字符，说明与书页 ≤110，一次对话任一分支 ≤7 句。

## 2. 一条 Legend

一条 = 一件支线（`line: 'Legends'`，任务名就是它的名字）加一份名册条目。支线三到四步：**听说 → 一件小事（找到一样东西 / 看它练一会儿 / 问一个人）→ 会它 → 回去说一声**。最后那一步要让说起它的人想起自己的一件小事。会它那一步各条文字一样，线索只写在 Legends 的那一页上，任务里不抄。

数据形状见 `src/data/named/types.ts`（以代码为准）：`name` 名字、`epithet` 外号、`by` 谁说起它、`clue` 线索、`rule` 一句话规矩、`tip` 第一次输了补的一句、`meet` 初见、`after` 见成之后、`page` 书页上那一段。`seal` 是旧字段，不再写，通行证直接用 `name`。

- 什么都不死，不流血。拉到船边即算见过，自动放归，**不进舱、不卖钱、不占图鉴纪录**，记 `flags['nm_…']`。
- 鲸与鲸鲨不上钩：Table for Eight、Laundry Day、Tiptoe、Checkers、Where Was I? 都是它自己过来陪你走一段（叼着浮子、并排游、唱半句等你接），文案里不写「钓上来」。
- 请它的条件里不许有概率。条件对了，第一竿就来；没对，提示缺哪一样。
- 输了不罚：不跑远，条件还在就能立刻再来；第一次输了补 `tip`。
- **规矩**由一份 `Rule` 实现（`src/sim/named/<海域>.ts`，公共件在 `kit.ts`）。规矩必须：① 改变「怎么溜」，不是加血加伤；② 画面上看得见，静音也懂；③ 用现有手法的组合或变体，不发明新按键；④ 一句话说得清；⑤ 触屏、Chill Mode、长按代连点都打得过。

### 名单

小的刁、中的怪、大的吓人。三条之间、九片海之间不许撞规矩。

| 海 | 名字 | 底子 | 体长 | 谁说的 | 规矩 |
| --- | --- | --- | --- | --- | --- |
| Sunny Cay | The Manager | Sardine | 0.38 | Pip | 一条领着两百条。整群换位，看清哪条带着线，竿指过去再 STRIKE |
| Sunny Cay | Knock Knock | Triggerfish | 1.3 | Pip | 三道锁。一次 PERFECT 开一道，GOOD 开半道，没开完怎么收都是白收 |
| Sunny Cay | Table for Eight | Whale Shark | 27 | Tunde | 不跟你打，它散步。张力留在 Sweet Spot，拐弯时跟着倾 |
| The Stacks | So Close | Hurdle Mullet | 2.6 | Hollis | 三跳，一跳久过一跳。飞着时压低竿，落水那一下 STRIKE |
| The Stacks | Neighborhood Watch | Sweetfish | 0.9 | Wren | 守着两块石头。把它引进亮的圈里，进去就 HANDS OFF |
| The Stacks | Front of the Line | Zipline Eel | 48 | Tomás | 弯子从头那边一节节传过来，传到亮的那节，往那边倾 |
| Ember Coast | Draft 81 | Scorch Octopus | 4.5 | Dante | 它画你刚做的三样，总有一笔画错。错的那一笔上 STRIKE，都对就别动 |
| Ember Coast | Three Bangs and a Nap | Hammerhead | 13 | Freya | 三锤一停。锤上 STRIKE，停时 REEL，线红了 GIVE |
| Ember Coast | Laundry Day | Gray Whale | 36 | Salma | 它憋气你按住 REEL，松紧用竿子抬压；它上来喷气你才松手 |
| Rustwater | Put It on My Tab | Inkjet | 1.6 | Marigold | 失手不当场算，记账；月底欠几笔 STRIKE 几下 |
| Rustwater | Roll Call | Night Watch | 2.2 | Ash | 它敲几下你就 STRIKE 几下，多一下不行。最后点名，十一个 |
| Rustwater | Plus Nine | Giant Squid | 41 | Clank | 十条胳膊各要各的，竿指着谁就照谁头上的字办 |
| Voltage Bay | Left Sock | Kite Ray | 3.2 | Watts | 绷着线把电攒上去，云一亮就 GIVE，让它自己挨 |
| Voltage Bay | After You | Swordfish | 8.5 | Captain Thirteen | 谁先动谁输。它忍不住刺过来，到船边那一下 STRIKE |
| Voltage Bay | One More Time | Bottle Rocket | 33 | Fuzz | 反过来：不拉它，送它。压竿 GIVE 助跑，起跳时抬竿 STRIKE |
| Neon Gulf | Number One Hundred | Pixelfish | 1.1 | Lumi | 一片灯里只有一盏跟着你的线亮，试出来，指住它 REEL |
| Neon Gulf | One String Short | Harpfish | 3.8 | Mr. Tick | 它弹一句你弹回去，高音 REEL，低音 GIVE，拨音 STRIKE |
| Neon Gulf | Tiptoe | Sperm Whale | 38 | Glowstick | 陪它往下走，看着那口气，算好了回头 |
| Aurora Shelf | Shut the Door | Halibut | 5.5 | Maple | 贴死在底。哪边翘起来往哪边倾着 REEL |
| Aurora Shelf | Five More Minutes | Greenland Shark | 10 | Mr. Inch | 打呼时 REEL，静下来 HANDS OFF，梦游时 GIVE。吵醒了另打一场硬的 |
| Aurora Shelf | Checkers | Orca | 9.5 | Kit | 两头轮着来。应完一头，松着线把竿扫给另一头 |
| The Hush | Copycat | Shadow Ray | 6 | Dr. Quill | 它学你的竿，慢半拍、反着来。两根竿叠上时 STRIKE |
| The Hush | Where Was I? | Quiet Whale | 24 | Juno | 它画半句停下，剩下半句你用竿画完 |
| The Hush | Show of Hands | The Choir | 60 | Pip | 每次两三个提案，落槌时倾着谁就办谁的 |
| Skysea | Is This Seat Taken? | Firebird | 4 | Puff | 抬竿给它当枝，手别动；坐稳了再 GIVE，永远别 REEL |
| Skysea | Good for Nothing | Blimp | 22 | Odile | 船坐在它背上，往哪边滑就往反边倾，稳了才 REEL |
| Skysea | All the Way Up | Updraft | 120 | Old Sweep | 一层换一种风：一面风、转圈的风、没有风 |

## 3. (Deluxe)：Headliner 再来一次

一片海三条 Legend 都见过之后，那片海的 Headliner 换个样子再来（Sunny Cay 到 The Hush，共八位）。一件支线（`line: 'Deluxe'`）：先有人说它又来了、不太一样，去原来的地方，开打，回来说一声。

- 走 `FightModule`，三段，中等手 210~300 秒，`d` 0.6~1.0，保留检查点再战。
- 新样子要对得上它在主线里的结局，并且**把原来的打法反过来**：

| Headliner | 外号 | 从前 → 现在 |
| --- | --- | --- |
| Gulliver | Now with free delivery | 它拖着你跑 → 它叼着船头，你指哪它送到哪 |
| Fog Machine | No fog. Nowhere to hide. | 信弦不信眼 → 一片大晴天，只认影子 |
| Overdrive | The unplugged version | 跟着它的风箱收放 → 火要灭了，你来当风箱 |
| Heavy Metal | Much smaller than it sounds | 你敲它的壳 → 新漆别敲，掰钉子；壳卸完了它来敲你的船 |
| Kickdrum | Now in stereo | 一声一雷 → 两声，一虚一实，看鳍的颜色 |
| Mirrorball | Testing, testing | 它唱你和 → 你起音，它学 |
| Icebreaker | The spring edit | 躲它 → 躲在冰后头，冰越用越少 |
| Feedback | All your best moves, in one fish | 专挑你手生的 → 专用你最拿手的，连起来就是它的名字 |

- 战斗里的字：部位、小标题、机制提示 **≤ 3 个词**，扫一眼就懂（`You steer!`、`Find the shadow!`、`Fake. Reel!`）。完整的一句话规矩在开场的 `rule` 里。Titan 剧本（`src/sim/giants/*`）同一条规矩。
- 放走之后：信物换成 Deluxe 款，纯外观，不加数值。

## 4. Afterwards

每片海两件支线，共 18 件，`line: 'Afterwards'`，结局之后开放。收主线、支线里真实留着的尾巴：某个人后来怎样了，某件东西后来归了谁。先读 `docs/BIBLE.md` 与该海已有支线再写，**不许与已有结局打架，不许复活、不许反转、不许新添世界级秘密**。每件 6~12 分钟，至少一步是「做一件没做过的事」，不许是「钓 N 条」。出处写在 `side12.ts` 各件上方的注里；办完立起的旗标由 `npcs.ts` 的闲话接着说。

## 5. 收尾

`s10_open`（Things That Are in the Sea，开门）、`s10_last`（The Last Page，二十七条、八位都见过之后）。最后一页写什么由你选，四句之一，落在 Legends 扉页上，以后翻开都在（`side11.ts` 的 `LAST_PAGE`，下标即 `book_last` 的值）。到 Rainbow Spine 念一遍，弦响三下：Nana 喊吃饭。

## 6. 界面

图鉴面板的 Legends 页是一面**通行证墙**：没见过是剪影加线索，条件逐项写明缺哪样（时间、天气、饵、深浅，文字由 `call.ts` 的 `parts()` 给整句，界面直接显示）；见过是一张 All Access 通行证（`src/ui/pass.ts`）：名字、外号、`page`、谁说的、体长、用时、第几次见成。(Deluxe) 单列一组。扉页写进度与最后一页的字。

## 7. 验收

- 机器人：同阶装备，中等手（1 档）胜率 45~85%，高手（2 档）≥ 80%，新手（0 档）+ Chill Mode ≥ 20%；只按住 REEL 或只按住 GIVE ≤ 10%。时长中位在 `sec` 的 0.75~1.35 倍。规矩要机器人照顾时写 `n.st.coach`，由 `bot.ts` 照着做，不许给机器人开后门数值。
- 规矩真的起作用：同一条鱼带与不带模块，打法指标要有明显差别；写成测试。
- 任务：从 `ending` 存档出发，53 件新支线与两件首尾全部能办完，不卡、不重、断线能续、存档读档不丢。
- 文字：`tests/named.test.ts` 查无中文、无禁词、长度；`npx tsx tools/cjk.ts src/sim/named src/sim/giants --list` 为 0。
- `tools/playtime.ts` 把这些算进全收集，数字写进 `docs/BALANCE.md`，时间假设 `T` 不许动。
- 每条 Legend 与每位 (Deluxe) 在浏览器里至少截三张：咬钩前、规矩生效时、放归后。

## 8. 落地：谁在哪里

| 件 | 文件 |
| --- | --- |
| 数据 | `src/data/named/nm-<海域>.ts`、(Deluxe) 在 `lords.ts`；登记在 `index.ts`，每条自动成为独立的 `Species`，不进 `SPECIES` |
| 规矩 | `src/sim/named/<海域>.ts`、`lords.ts`；公共件 `kit.ts`；样板 `sunny.ts`（三种写法各一例） |
| 请它来 | `src/sim/named/call.ts` 纯判断；`src/game/named.ts` 接主循环：抛竿时提示缺哪样，齐了下一竿必来 |
| 记账 | `progress.arrive({ kind: 'named', id, ok, v: 用时, q })` → `flags[id]`、`s.named[id] = { n, tries, sec, q }`，首次发奖励 |
| 画面 | `src/render/named.ts` 按 `s.named.marks / echoes` 通用渲染，规矩里不碰 three |
| 界面 | `src/ui/hud-named.ts`（gauges、say）、`src/ui/named-card.ts` 与 `src/ui/pass.ts`（通行证）、图鉴面板的 Legends 页 |
| 任务 | `src/data/quests/side10.ts`（27 条）、`side11.ts`（首尾与 Deluxe）、`side12.ts`（Afterwards）；会它那一步的目标写 `{ g: 'flag', id: 'nm_…' }` |
| 试打 | `npx tsx tools/namedlab.ts [id 前缀] [--n 局数] [--g 阶] [--bare]`、`--lazy`、`--trace <id>` |

旗标：`named_open` 开门（`s10_open` 的报酬立起）；`nm_…` / `yx_…` 见成次数；`named_again` 想再见的那条在 `ALL_NAMED` 里的次序加一；`book_last` 最后一页写了哪一句（1 起）。

写规矩要知道的几件事：

- `n.ease` 是放宽倍数（Chill Mode 1.4，触屏 1.2，平常 1）。规矩自己开的时窗、宽限、撤销惩罚都要乘它或照它放宽；`punish()` 与失手伤害已经替你放宽过。
- 手上的五样用 `Hand`（`'reel' | 'give' | 'strike' | 'left' | 'right'`）来比，要显示时取 `HAND[...]`；鱼与你轮流用 `sides()`。**逻辑里不许拿显示的字作比较**，换了语言就失灵。
- 规矩文件里 `t`、`T`、`P` 多半已是时间、张力、招数的局部变量，所以 i18n 一律起别名引入：`import { P as PP, T as TT, t as tr } from '../../i18n'`。
- `glyph` 记号的 `ch` 是一个箭头、一两个数字或一个词（`REEL`、`KNOCK`、手法名），画的一侧负责缩进 128 的格子。
- `coach` 只写「此刻手上该怎么做」，跟玩家从画面上看得到的一样多：没给玩家看见的，不许写进去。`k` 换了就是新的一回，机器人会重新反应一次，也可能看漏。
- 平衡旋钮依次是：规矩里的数、`stat`、`hurt`（失手多疼）、`stam`（打多久）。`d` 留在 0.2~0.8。
- `step` 返回 true 时鱼不再自己选招，要出招得自己 `n.play()`。
- `n.fx(id)` 同时管特效和声音，id 写成 `元素.形状`；只要声音就用 `src/audio/sfx.ts` 里的名字（`splash.m`、`note.0`~`note.4` 等）。
- 试跑浏览器：`flock .shots/gl.lock node tools/play.mjs named --id=<id> --solo --q=low --at=8,20,40 --out=.shots/<自己的目录>`，一次只许一个人开浏览器。

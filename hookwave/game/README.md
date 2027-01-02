# 正式游戏《乘舟钓浪》

`game/` 是正式游戏，`sea/` 是只测手感的样片，两份代码、两个链接、两份存档。做成什么样看 `claude/gameplay-plan` 分支的 `SEA1.md`（一场一场怎么演）、`BUILD1.md`（怎么做、怎么算过关）。

- 打包：`npm run build:game`（出到 `dist-game/`，模型在 `game/public/models/`，分开放、边玩边载）
- 发布：`bash tools/publish-game.sh "说明" --push`（先打好包；`OUT=目录` 可以用现成的包）
- 字体：改了对白、界面文字以后跑 `tools/game-font.py`
- 样片又改了手感，看哪些要搬：`bash tools/sea-news.sh --diff`
- 从哪一格开始：网址后面加 `?at=9:45`

## 一帧怎么走

`main.ts` 每帧：收手指 → `Game.tick`（规则 `Sea1` ＋ 分镜机往下演一步，改 `show`，记 `cues`）→ 画面照 `show` 摆 → 镜头 → 渲染 → 界面、声音。

| 层 | 文件 | 说明 |
|---|---|---|
| 规则 | `sim.ts`（样片那套，留了口子）→ `sea1.ts`（第一片海的子类）；`chart.ts` 海图；`kit.ts` 一局一份的常数 | 不碰画面、不写剧情，能在 node 里跑 |
| 分镜机 | `story/types.ts` 舞台说明书；`story/game.ts` 分镜机和写戏用的词；`story/part*.ts` 一格一格的戏；`story/hand.ts` 机器人的手 | 纯逻辑，能在 node 里跑 |
| 画面 | 下表 | 只读 `Game`，不许改 `show` |
| 界面、声音 | `ui/`、`audio.ts` | 界面只许往 `show.spots[i]` 写 `k`、`p`、`done` |

## 画面、界面、声音各块的样子

每块一个类，构造时拿 `(st: Stage, g: Game, …)`，每帧 `place(f: FrameInfo)`。画面按这个次序叫（`st.engine.addPre` 那一下里）：

| 次序 | 类 | 文件 | 管什么 |
|---|---|---|---|
| 1 | `Shore` | `world/shore.ts` | 家岛、礁石滩、街上、时辰天色。`prep()` 载入前叫；`depthOf()` 给规则的水深（node 里也能用：`world/depth.ts`） |
| 2 | `Sea` 浪墙、雾、白花花的海面、小银鱼 | `world/waves.ts` ＋ `set-sea.ts` | 先报浪，后头摆东西才踩得准海面 |
| 3 | `HullView` 你的船、阿浪、竿、线、漂 | `hull*.ts`、`rod.ts`、`float.ts`、`who/hero.ts` | `show.hull / age / toss / actors.hero`，装备换了样子跟着换 |
| 4 | `FishesView` | `fishes*.ts`、`fish-stock.ts` | 照 `FishState.sp` 认鱼 |
| 5 | `Things` | `things.ts` | `show.props`。`frame(on)` 给别人问「坐在它上头」的矩阵 |
| 6 | `Cast` | `who/cast.ts` | `show.actors` 里除 hero 以外的人 |
| — | `Ui` | `ui/` | 小脸、罐子、气泡、要点要拖的、拇指、游戏名、收尾牌、转手机 |
| — | `Audio1` | `audio.ts` | `cues` 和 `show.music / boom / power / crowd` |
| — | `Shots` | `shots.ts` | `show.cam` |

模型：`who/glb.ts` 的 `glb(名字)`，载入前先有占位，载不到也不许卡住游戏。

## 规矩

- 整根线发金光、大键变金，只有一个意思：能提了。平时拽对了，只有线芯跑一道淡金；跟动次搭上伙（3:12）以前连这道淡金也不出。红只有一个意思：太紧。别处不许发光成这两种颜色（东西本身是红的、黄的不算）。
- 小银鱼不出水，只有一道银光、叼着一点红。
- 你不推，船头不许自己拐。动次一句话不说，脸不变。
- 存档名一律 `game.` 开头。`sea/`、`src/`、`ride/` 一个字不许动。
- 代码、提交里不写模型名字。

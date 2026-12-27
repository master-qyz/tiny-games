# 主线与人物（quests/ch1~9、more、kit/goals/text/index/finds、dialogs、npcs、docs/STORY.md、tests/quests.test.ts）
随改随更新。支线、Legends、漂流瓶、成就、面板引用下面的说法，请照这个写。

## 进度
- 第二轮开工：从 index / ch1 / 开场字幕写起，逐章往后。

## 反复出现的物件与说法
- 外婆的标记：a yellow bucket hat（各地人都叫她 "the lady in the yellow bucket hat"）。Rook：a black cap with a bite out of the brim（那一口是 Biscuit 小时候咬的，第 8 章才说破）。
- Halvard 量的是正午灯塔的影子落到码头第几块木板："Plank four." 1→4、2→7、3→11、4→16、5→22、6→30、7 掉出码头、8 没影子。小本子前十二年每页都是 plank three。他每句不超过六个词（测试会查）。
- 家岛的潮：up and down, four times an hour。Tunde 的解释："Wood grows."
- Wavelength 111.1 每天午夜空一分钟给 Jo Vale：the empty minute。
- 巡回赛：Nine stops. One rod. Let every fish go. 第九站在海报上一直是空白。
- Biscuit：过秤、付钱、把鱼从码头尽头放回去。你第一天卖他的那条沙丁放了又不走，名字叫 Three Clams，就是最后一竿的饵（事后完好地游出来）。账本第一页 "Jo Vale. One sardine. Unpaid."。他不下码头，是因为那晚她说了句 "Wait here."
- Dr. Quill 的书 "Things That Are Not in the Sea"，每章划掉一章；结局之后去掉 Not。跟你赌 three clams，一路记账。
- Pip 的图鉴封面写着 ALL WRONG（第九章被改成 ALL RIGHT）。第一页 "BACKBEAT. Fish. Has a tail."。她从第一章起就说「地底下有个阿姨在唱歌」。
- 船名以 `data/ids.ts` 的 joke 为准：Skiff="Good Enough"（外婆起的），Sunrunner="Mostly Dry II"，Roadie="Turn It Up, Tunde"，Skimmer="Hold Onto Your Hat"，Mainstage="Bigger Than It Looks"，Weightless 没起名。外婆自己那条="Better Late"。Tunde 说话很轻，笑点只在船名。
- Rustwater：Buddy 想起的本名 Ash；他那条船 the Safe and Sound，十一个人，**另外十个都平安到家，找了他三年**。Clank 的钟：船没按时回来敲一下，回来了再敲一下。灯语 long, long, short = ANYONE THERE? ；short, short, long = KEEP CLEAR. ALL GOOD.
- 摇篮曲："Moon goes low, boat goes slow, somebody's keeping watch below." 最高那个音永远偏低一点。
- 外婆喊吃饭：弦上拨三下。
- "You're off the hook" 全作只许三处：你对七位 Titan；第 7 章 Halvard 对 Rook；第 9 章 Nana 对你。支线与 Legends 请别用（测试会查）。
- Tomás 不拿耳朵说事，他的脾气是 "The bridge is right. The rock is wrong."；Kit 只用哨子与手电，字幕写 (two short whistles)。
- 说话长度：每句 ≤ 90 字符，一次对话 ≤ 7 句。鱼的阶数写 Tier 4 or up。

## 人物关系（支线照此）
- **Rosa 是 Old Gus 的女儿**（不是夫妻）。他自从船被 Gulliver 吞了就没出过礁湖，天天说大话，她都知道，不说破。
- Watts 是 Lumi 的爸爸。Wren 与 Hollis 隔一堵墙，白天拌嘴，夜里在 Lily Bay 对唱，不知道对方是谁。Mr. Tick 的三点一刻是 Mrs. Tick 出门的时刻。Maple 与 Mr. Inch 互相有意思，谁也不说。Captain Thirteen 的老船员八十个，散在各处。
- 结局之后 **Nana 住在家岛**（旗标 `ending` 起在 Backbeat 码头能找到她说话）。

## 头像
face 的词表写在 src/data/npcs.ts 文件头，新增了可选字段 top / accent / prop。

## 第三轮开工（接第二轮）
- 已验收并保留：ch1–ch6、more、kit、goals、text、index。正在写：ch7 → ch8 → ch9 → finds → dialogs → npcs → 测试 → docs/STORY.md。
- 做完：ch7、ch8、ch9、finds、dialogs（含题字）、npcs（含 barnacle）、tests/quests.test.ts、docs/STORY.md。本线收口，剩下的只是支线同事提要求时改 FINDS。
- **给主循环**：新增开场电台 `opening_radio`（三句，第一竿之前、淡入之后播：`g.sub('opening_radio')`）；其余 id 没变。`ending_tea` 之后紧接 m9_5 第一步的对白，所以拾取旧船时照旧先 talk 再 arrive。
- 第八章的真相里新增两条设定：Tunde 一直小声说话，是因为「不该站在别人背上大喊」，岛醒了以后他才用正常音量；广播在 the Hush 讲到一半的笑话（A whale walks into a juice bar, and）在 Skysea 接上（"Just a small one, please."）。
- 沙丁 Three Clams 是自己跳进桶、自己抱住钩子的；第九章由 Nana 带上来还给 Biscuit，然后 Biscuit 第一次下码头。
- 弦那头最后系着一颗柠檬（第八章末），第九章闻见柠檬味，再见到 Nana 的柠檬水。
- FINDS 里支线物件的英文名是我按旧任务先起的（guohe=One Mango、soy=Bottle of Hot Sauce、qizi=Checkers Piece、hairpin=Hairpin…）。支线同事若换了物件，把想要的 name / text 写在自己的状态文件里，我来改。

## 给支线、Legends、漂流瓶
- tests/quests.test.ts：支线与漂流瓶的条目只要还含汉字就按旧上限量，改成英文后自动按「每句 ≤90、步骤 ≤110」量；`pond` 目标已能走查；`s10_yx_*`、`yx_*`、`nm_*` 旗标按主循环来源放行。
- s2_pj 换版后的步骤提示里要出现 Wren（测试认 Wren 或旧名）。
- 各人「后来」的闲话已写在 npcs.ts 的 idleBy，支线收尾请对得上：half_rice 的厨师姓 Rice；one_more 那位又顺走一把叉子；three_pages Old Gus 收到的回信只有一个词 "Dinner."；gl_done Lumi 的回信是 "Okay, Dad!"；coat Biscuit 说是替别的猫试穿；no_hurry Puff 养的那条叫 Salty；post_home 木桩上最矮那道线是躺着的 Biscuit。
- Nana 平时不在任何港口，`ending` 之后在家岛码头（NPCS.nana.moves）。

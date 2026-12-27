# 故事：谁都攥着一根绳子

> 一句话：十二年前，Nana 请整片海帮了一个忙，却没回来说「可以停了」。你以为自己在打巡回赛，其实一路都在替她去说这句话。

世界、命名、用语以 `BIBLE.md` 为准；这份讲剧情怎么走、哪句话在哪儿放、主循环要替剧情做什么。正文是英文，写在 `src/data/dialogs.ts`、`src/data/npcs.ts`、`src/data/quests/`。

## 1. 真相（写给同事，玩家第 8 章才知道全部）

家岛 Backbeat 原来在最北边，Aurora Shelf 与 the Hush 之间，86 个人，墙厚，窗小，屋顶陡，那是给雪住的房子。十三年前 Nana Jo（Josephine Vale）看出一场大风暴要来，独自**由北往南**开了一年船，替全岛找新地方。她在每片海都托了一件事，说好「等我回来说一声就可以停了」：

| 海 | 她托付的事 | 那一位十二年来一直在做的 |
|---|---|---|
| Aurora Shelf | 跟鲸学了一支摇篮曲 | **Whiteout** 趴在 Backbeat 的旧码头上等人，不敢翻身，怕压坏它 |
| Neon Gulf | 「替我记着北边在哪」 | **Nebula** 伏在水底当星图，多出来的那颗就是北 |
| Voltage Bay | 「风暴追过来就拦一拦」 | **Longwave** 用身子把那场风暴捆住，自己也打了结 |
| Rustwater | 「你亮着，别张嘴」 | **The Lighthouse** 一直亮着，跟 Halvard 学会了一句灯语：ANYONE THERE? |
| Ember Coast | 「岛要从你头上过，先别喘气」 | **Caldera** 憋了十二年的气 |
| The Stacks | 看见 Odile 住在龟背上，才想出搬岛的法子 | **Mossback** 四十年没下过潜，怕打湿 Odile 晾的床单 |
| Sunny Cay | 选中了这里：暖，浅，风进不来 | **Gulliver** 嘴里那条旧船 TOO SOON 是她塞的，好让它咬不紧 |

风暴那夜她把自己的弦一截两段。一段留在竿上给你；一段拴着灯塔，下海系在 Atlas 的鳞上，用赊来的一条沙丁请动了它。Rook（Halvard 的儿子，那年十七）在船尾拉绳，她喊 "Let go"，他松了，再浮上来时岛已经不见。他以为是自己松手害了全岛。

Atlas 背着岛睡在 Sunny Cay。总得有人哼歌它才不翻身，Nana 就在它耳后那个干爽的气泡洞里住了十二年：有灯，有吊床，有一台收音机，你的每场比赛她都听了。你第一次抛竿那天，两段弦同时响了。她知道你长大了，就不哼了。Atlas 半醒，跟着弦声往家游：**你以为是自己一路北上，它以为是她在叫它回家。**

大人们只知道岛在一条鱼背上，以为 Nana 没回来；谁也不敢说破，怕一说破岛就掉下去。Tunde 说话那么轻，就是因为「不该站在别人背上大喊」。底下有人在唱歌，只有 Pip 知道，她说了八章，没人信。

第 8 章必须当面道歉（`m8_2`）："Twelve years. Nobody told me." / "We were scared. We were wrong." 第 9 章 Nana 开完玩笑要说一句真话（`m9_5`）："I should've found a way to tell you. I'm sorry, Minnow."
玩家会当场问的「她为什么不上来」，她自己答："Somebody had to steer. You try parking a whale."

## 2. 三条暗线，从头到尾只演不讲

- **大小**：Nana 叫你 Minnow。Dr. Quill 三十年用越来越大的饵（有一回是一架钢琴），都没成。钓最大的鱼，用最小的饵：第一天卖给 Biscuit 的那条沙丁，它放生了又不肯走，名叫 Three Clams。
- **倒叙**：九站找到的信是她旅程的倒放。第 7 章 Mr. Inch 按日期一排才发现；最后一封就在自家井里，日期是昨天。
- **放手**：每位 Titan 都攥着一个过了期的约定。你赢了以后只说一句 "Okay. You're off the hook."。最后一竿的最后一下不是收，是**放**。弦松了，岛没掉。弦从来没绷紧过，它是愿意的。

**"You're off the hook" 的规矩**：全作只在三处说。你对七位 Titan；第 7 章 Halvard 对 Rook（"You're off the hook, son."）；第 9 章 Nana 对你。支线、Legends、闲话、漂流瓶一律不用，测试会查。

鲸从头到尾只听、只唱、只醒来：没有鱼钩碰过它们，没有血，没有谁死。

## 3. 人物

- **你**：话极少，一句几个字。不设性别。
- **Nana Jo**：信里和第 9 章的声音。爽快，爱说笑，绝不诉苦。叫你 Minnow。喊吃饭是在弦上拨三下。写字母 S 总是反的（TOO SOON、BACKBEAT 的木牌都认得出是她画的）。各地人记得的是 a lady in a yellow bucket hat。结局之后住回家岛（旗标 `ending`）。
- **DJ Barnacle**：Wavelength 111.1，只闻其声。开场三句话讲清巡回赛；断线后损你一句，不带脏字。每天午夜空放一分钟，是给 Jo Vale 的；结局那天她自己打进电台要唱。
- **Halvard**：守灯人，每句不超过六个词（测试会查）。两只盘子、两只马克杯，一只永远干净，蓝的那只有个缺口，是 Rook 七岁磕的。每天正午看灯塔的影子落到第几块木板。
- **Juno**：调音师，嘴利，耳朵是全岛第二好（第一是 Pip）。听见底下有哼声，以为是水管。
- **Tunde**：船匠，说话轻，做事准，对自己起的船名一本正经地骄傲。第 8 章岛醒了，他才第一次用正常音量说话。
- **Biscuit**：橘猫，鱼市老板。压价、记账，说到一半去舔爪子；付完钱把鱼从码头尽头放回海里。从不下码头：那晚 Nana 对他说了句 "Wait here."。账本第一页 "Jo Vale. One sardine. Unpaid."，第二页是你。Rook 帽檐那个缺口是他四个月大时咬的。
- **Dr. Quill**：找这条鱼找了三十年，在它背上住了三年，没人告诉他（"You never asked."）。书名 Things That Are Not in the Sea，每章划掉一章，最后把 Not 划掉。跟你赌 three clams。
- **Pip**：八岁，风暴后出生。图鉴封面写着 ALL WRONG，页页应验；第一页 BACKBEAT. Fish. Has a tail.，第二页是「地底下唱歌的阿姨」。第 9 章封面改成 ALL RIGHT。
- **Rook**：卫冕冠军，二十九岁，总先到一步，因为你每晚回家，他不回。听见 Backbeat 就走。第 7 章回家。
- 各地本地人：Rosa、Old Gus（父女，不是夫妻）；Tomás（"The bridge is right. The rock is wrong."）、Wren、Hollis、Odile；Freya、Dante、Salma；Marigold、Buddy（想起本名叫 Ash，船是 the Safe and Sound，十一个人，另外十个早平安到家，找了他三年）、Clank；Watts（Lumi 的爸爸）、Captain Thirteen（八十个老船员散在各处）；Mr. Tick（三点一刻是 Mrs. Tick 出门的时刻）、Lumi；Maple 与 Mr. Inch（互相有意思，谁也不说）、Kit（they，只吹哨、打手电，字幕写在括号里，多半由 Mr. Inch 翻译）；Puff（they）、Old Sweep。
- Mossback 走后 Odile 也跟着走了，她没交完的事由 **Wren** 代收：东西照收，话由 Wren 转述。写 Odile 的后续时按这个来。
- 各港鱼市都是 Biscuit 的分店：Noodle、Soot、Rivet、Fuzz、Glowstick、Mochi、Nimbus。**Mirage** 只在雾里开张。

头像与小人的造型词汇表写在 `src/data/npcs.ts` 文件头。

## 4. 九章起伏

| 章 | 小故事 | 新手法 | 凑到的东西 | 能跟朋友讲的那个画面 | Nana 的新线索 |
|---|---|---|---|---|---|
| 1 Half a String | 弦断了；Driftwood 丢了十一条船 | Lean / Give / Dip / Lift，Go Live | **String**，接回来多一个结 | Gulliver 十二年来第一次合上嘴，又合了一次，只为感觉一下 | "Found the spot. Tomorrow I'm going back to fetch the house." 哪栋房子？ |
| 2 The Island That Moves | Odile 家的门每天朝不同方向 | Pluck / Pump / Weave | **Tip** | 房子扎成筏。它四十年不下潜，怕打湿床单；她四十年不搬走，怕它孤单 | 她问过：住在鱼背上睡得着吗 |
| 3 Hold Your Breath | 全镇的炉子灭了十九天 | 灼线（Dip）、Breathe | **Hook**，没有倒刺 | 一座山憋着气，像捉迷藏里最后那个小孩 | 她忘了回来说可以喘了 |
| 4 Anyone There? | 假灯塔；不记得名字的 Buddy | Track / Fake-out | **Lamp** | 三百盏灯一起回答它：从来没有人先跟它打过招呼 | 另一位「守灯人」是条鱼 |
| 5 The Storm That Stayed | 十二年前的风暴没走 | Steer / Wait | **Knot**，活扣 | 风暴被放出来，发现没人可追，就只是下雨 | Rook 拉过那根绳 |
| 6 Borrowed Moon | 月亮没了，潮停了，只有 Backbeat 的潮还在 | Tune / Beat | **Note** | 有人含着月亮，像端一杯太满的水 | 曲子的前半支；底下有人在哼，跑调 |
| 7 The Island That Isn't There | 旧海图上 Backbeat 本来在这儿 | Spin / 冰 | **Song**，倒着放是叫醒 | 所有的鲸都在同一个音上跑调：是一个不会唱歌的人教的 | 信是倒着读的 |
| 8 Under Our Feet | 往北开三天，一回头家就在身后，有人在煎洋葱 | 全部、Chase | **Bait**，一条沙丁 | 弦那头想了一会儿，拨回来三下 | 她还在，昨天刚写的信 |
| 9 South | 云上，没人再攥着什么 | 没有 | 没有 | Biscuit 十二年来第一次下码头。"…Damp." | 柠檬水还是凉的 |

每章一句真话：1 "Leave it. You're not ready for that one."（他等你）；2 "So you've both just been… polite?"；3 "Then she forgot to go back and say stop."；4 "We all saw it. Nobody answered."；5 "You didn't lose anything, kid. You did your job."；6 "I have been wrong about almost everything. I have never counted wrong."；7 "Took you long enough." "It was windy." "Eat."；8 "We were scared. We were wrong."；9 "What do you feel like doing?"

## 5. 伏笔与回收

| 伏笔 | 埋 | 收 |
|---|---|---|
| Halvard 数木板：Plank four、seven、eleven、sixteen、twenty-two、thirty，第 7 章影子掉出码头，第 8 章没影子，第 9 章影子落在云上 | 每章末 | 8：小本子前十二年每页都是 plank three。Nana 交代过 "count every day" |
| 潮汐一小时涨落四次 | 1 Tunde 抱怨；3 Salma："Then you've got a mountain too. Have you looked?"；6 别处潮都停了，只有 Backbeat 还在 | 8 是呼吸 |
| 码头桩子每年要锯短，"Wood grows." | 6 | 8 "Wood doesn't grow. What's under it breathes." |
| 井水微咸、地是暖的 | 4、7 `home_ch*` | 8 瓶子从井里浮上来 |
| 鸟不迁徙 | 1 支线、3 `home_ch3`："But we're already going."、6 闲话 | 9 `home_ch9`："They said we're here!" |
| Pip 的图鉴全是错的 | 每章一页：岛有脚、山会喘气、灯塔有牙、桥是一条鱼、星星会游泳、冰山有眼睛 | 每章的 Titan 应验；8 第一页、第二页也对；Atlas 的翅膀画在第一页背面 |
| Biscuit 不下水、账本第一页 | 1、2、5、6 | 8 那条沙丁是请 Atlas 的饵；9 还上了，他走进云里 |
| 房子是给雪住的，Tunde 家有件冬衣（"…Sunburn."） | 1、7 | 7 旧海图；`home_ch7` 雪落地就化 |
| Rook 总先到，听见家名就走 | 1 到 6 | 5 松手的事；7 回家 |
| 两副盘子、两只马克杯 | 1、4 | 7 "What color?" "Blue. There's a chip in it." |
| Halvard 夜里跟远处一位同行打灯语 | 1、2 闲话 | 4 "A fish is fine." |
| 弦自己跳三下，都说是回音 | 每位 Titan 之后；第 6 章第四下 | 8 "An echo doesn't stop to think first." |
| 高音永远偏低一点 | 6 摇篮曲 | 7 鲸全跑调；8 有人在底下倒着哼，还是跑调 |
| 另一头是松的 | 1 Juno：半根弦不该自己响 | 8 "It was never tight." |
| 午夜一分钟空白 | `first_night` | `ending_roll`，她自己打进来唱 |
| Barnacle 讲到一半的笑话 | `region_enter_hush` | `region_enter_skysea`："Just a small one, please." |
| 第一条沙丁 | 1 | 8 最后的饵；9 "He looks well. He has a story to tell." |
| Rook 带着的绳子 | `rook_sea_voltage`、5 | 8 他站在绳头："I let go when you say it."  |

## 6. 结局

第 8 章：全岛八十七个人抓着一根绳，Biscuit 坐在绳上压着，Rook 在绳头。你站在自家灯塔上，挂没有倒刺的钩、一条沙丁，喊一声 "Dinner!"，往脚下抛。它醒了，看你的眼神像看闹钟。最后一段提示是 Let go。弦松了，岛还在。它跃出海面，水落下来用了很久，鳍张开成了翅膀。收线，没有鱼，没有钩，活扣里系着一颗柠檬。

第 9 章：Crescendo 往南飞，你不用钓它，跟着飞就行。云边一条旧划艇，两只杯子，很多冰。"You're late. Sit. Lemonade's still cold." Nana 道歉，你把一整杯喝完才开口。她把 Three Clams 还给 Biscuit，Biscuit 划掉第一页，走上云。最后她对你说那句话，你问接下来干什么，她问你想干什么。你想了想，又抛了一竿。

## 7. 节点对白清单（主循环按此触发）

取词：`say(id): Line[]`（`src/data/dialogs.ts`），没有就是空数组，等于沉默。题字：`BANNERS[id]` → `ui.banner(title, sub, kind)`。`BANNERS['region_*']` 由 `data/regions` 生成，不要两边各写一份。

两种放法：
- **对话框**（停下来，逐句点）：`story.talk(id)`。条件句、分支、置旗标由 `playLines` 处理。
- **字幕**（不停战，浮在画面下缘，每句约 2.2 秒）：`story.sub(id)`。下表标「字」的都是，每条不超过三句。

`barnacle` 说的话画成电台声波，不写名字，不出头像。每个 id 除 `lose_*`、`mirage_*`、`quill_bet` 与各 `*_lose_*` 外只放一次，用旗标 `seen:<id>` 记。

| id | 何时 | 放法 |
|---|---|---|
| `opening_radio` | **新增**。淡入之后、第一竿之前：三句话把巡回赛讲完（Nine stops. One rod. Let every fish go.） | 字 |
| `opening_bite` | 第一口咬钩 | 字 |
| `opening_sardine` | 沙丁到手 | 字 |
| `opening_hold` | 第二条沙丁翻白，提示长按 Go Live | 字 |
| `opening_shadow` | 三道影子围上来 | 字 |
| `opening_give` / `opening_bow` | 鲯鳅第一次冲刺 / 第一次跃水 | 字 |
| `opening_rise` | 鲯鳅翻白，海面隆起 | 字 |
| `opening_glow` | Gulliver 拖船狂奔到第 6 秒，弦发光 | 字 |
| `opening_snap` | 弦断，黑场；随后出片名 | 字 |
| `opening_home` | 淡入 Backbeat 码头。放完置旗标 `opening_done`，任务自己往下走 | 对话框 |
| `region_enter_<海域>` | 头一次驶入该海；先出 `BANNERS['region_<海域>']` | 对话框 |
| `home_ch2` … `home_ch9` | 旗标 `ch2`…`ch9` 置起后，头一次停靠家岛 | 对话框 |
| `rook_sea_<海域>` | 该章主线过半、在任一钓点遇见 Rook 的船（Skysea 没有；Voltage Bay 限 `hj_saved` 之前） | 对话框 |
| `lord_intro_<Headliner>` | 咬钩前，镜头给水下影子；同时 `BANNERS['lord_<id>']` | 对话框 |
| `lord_phase_<Headliner>_2` / `_3` | 进入第 2 / 3 段 | 字 |
| `lord_lose_<Headliner>` | 断线 | 字 |
| `lord_after_<Headliner>` | 制服之后、放归之前；再出 `BANNERS['done_<id>']` | 对话框 |
| `giant_intro_<Titan>` | 开战前；随后 `BANNERS['giant_<id>']` | 对话框 |
| `giant_phase_<Titan>_<n>` | 进入第 n 段。普通 Titan 与 crescendo n=1..3，atlas n=1..6 | 字 |
| `giant_lose_<Titan>` | 断线 / 掉队 | 字 |
| `giant_after_<Titan>` | 放手之后；末尾弦自己跳三下（配三声拨弦），再出 `BANNERS['done_<id>']` | 对话框 |
| `ending_release` | Atlas 第 6 段，玩家松开一切输入。此刻音乐停一拍 | 字，每句 3 秒 |
| `ending_leap` | 紧接着，手按灯塔的墙；说完起跳，之后二十秒不出字 | 字 |
| `ending_sky` | 水落、鳍成翼、天换边；再出 `BANNERS.done_atlas`，然后才是 `giant_after_atlas` | 字 |
| `ending_tea` | 第九章靠近旧划艇、拾取之前。紧接 `m9_5` 第一步（Nana 本人） | 对话框 |
| `ending_three` | `m9_6` 抛竿入水之后；三声拨弦，停三秒，近旁三声 | 字，每句 3 秒 |
| `ending_hat` | BETTER LATE 抢到前面，黄帽子扬到天上 | 字 |
| `ending_roll` | 片尾，一句一屏，配玩家钓过的鱼从云里游过。有条件句，仍走 `playLines`；末两句是电台 | 字，每句 4 秒 |
| `tech_<手法>` | 该手法首次出现的教学慢动作里 | 字 |
| `first_perfect` `first_free` `first_escape` `first_scar` `first_gold` `first_chain3` `first_song` `first_lord_sign` | 头一次：完美拆招、放生、断线、老相识再咬钩、金鳞、接到三环、奏成曲、看见 Headliner 影子 | 字 |
| `first_night` `first_storm` `first_bottle` `first_mirage` `first_pond` `first_expedition` | 头一次：海上过夜、遇暴风雨、捡瓶、遇 the Afterparty、养鱼入塘、开远航 | 对话框 |
| `lose_1` … `lose_8` | 普通断线，随手取一句，别连着重复；3 与 7 是 Rook 说的，`hj_home` 之后才进池子 | 字 |
| `mirage_1` … `mirage_5` | 再遇 the Afterparty | 对话框 |
| `quill_bet` | 与 Dr. Quill 说话，每章至多一次 | 对话框 |

任务对白不在此表：引擎发 `PEvent{k:'dialog', id:'<任务>:intro|<步号>|outro'}`，用 `progress.dialog(id)` 取词。

顺序：Titan、Headliner 的结算里，`*_after_*` 先于任务步骤对白（先海上、后陆上）。第 8 章末：`giant_phase_atlas_6` → `ending_release` → `ending_leap` → `ending_sky` → `giant_after_atlas` → `region_enter_skysea`。

## 8. 主循环要替剧情做的几件事

- **开场电台**：`opening_radio` 是新 id，主循环要在第一竿之前播 `sub('opening_radio')`；不播，新玩家不知道自己在参加巡回赛。
- **找东西**（`find`）：当前步的 `at.zone` 圆内摆 `FINDS[id]`（`n` 大于一就散开摆；`at` 是港口时摆在码头边），靠近按拾取 → `arrive({ kind: 'find', id })`。外形看 `look`。有 `goal.hours` 的只在那个时辰显形；秘境钓点（`secret`）以秘境自己的时辰为准。
- **只看不钓**（`watch`）：船在该钓点圆内、航速低于 0.6、没有抛竿时，每秒 `arrive({ kind: 'find', id: 'watch:<钓点>', v: 1 })`，提示条走进度。
- **鱼咬钩不 Strike**（`free` / `left`）：`addCatch` 时把咬钩那条补在 `at.fish`。
- **Headliner 会不会来**：`BiteQuery.flags` 必须传 `progress.seaFlags()`，不能直接传 `s.flags`。剧情在打赢之后才置 `lord_<id>`，直接传会使它永远不上钩，主线卡死。
- **人在哪**：任务的谈话步骤一律用 `npcAt(NPCS[goal.npc], flags)` 定位，`at` 只是首选提示；返回空表示此人暂时不在任何港口。`talkable()` 之前先用它过滤该港人物。`nana` 平时 `voice: true`、不在任何港口，`ending` 立起后由 `moves` 放到家岛；`barnacle` 与 `mirage` 永远不在港里。
- **家岛换位置**：`home` / `home_n` / `home_s` 是同一座岛，比较用 `sameHarbor()`。旗标 `home_north` 之后家岛在 the Hush，`ch9` 之后在 Skysea；Sunny Cay 原处应只剩一圈浅滩。
- **漂流瓶**：遇瓶时先 `nextBottle(region, flags)`，有就给信，捡完了再走 `encounters.ts` 的奇遇；两种交替更好。领取用 `arrive({ kind: 'find', id: 'bottle:' + b.id })`。
- **章名**：每章第一个主线任务出现时 `CHAPTERS[n-1]` 出字；当前章用 `chapterOf(flags)`。
- **隐藏的 Legends**：`s10_yx_*`、`yx_*`、`nm_*` 由主循环立，任务数据里没有来处，测试按白名单放过。

## 9. 旗标

- 章：`ch2`…`ch9`、`sky_open`、`ending`。
- Headliner `lord_<id>`，Titan `giant_<id>`（引擎对九级以上都会置 `giant_`，判 Headliner 请用 `lord_`）。
- 凑齐的八样（旗标名沿用旧稿）：`part_xian` String、`part_ganshao` Tip、`part_gou` Hook、`part_deng` Lamp、`part_jie` Knot、`part_yin` Note、`part_qu` Song、`part_er` Bait。
- 人：`name_ash` Buddy 想起名字、`hj_saved` Rook 获救、`hj_home` Rook 回家、`home_north` 家岛现身 the Hush、`taps` 那头回了三下、`debt_paid` Biscuit 销账。
- 支线收尾：`lt_done` Old Gus、`gd_done` Hollis 与 Wren、`yl_done` Salma、`dg_done` Marigold、`gl_done` Watts、`ss_done` Captain Thirteen、`ls_done` Mr. Tick、`cx_done` Mr. Inch、`an_home`、`bell_back`、`fish_named`、`star_named`、`wished`。
- 玩家起的名字与选择（只影响口吻）：`pick_heavy` / `pick_flow` / `pick_volt` 开场的脾气、`name_feedback`（1 Feedback、2 Almost、3 Me），其余由各支线自带。
- 结局之后：`named_open` 开门（`s10_open`），`nm_<海域>_<1|2|3>` / `yx_<Headliner>` 见成次数（主循环置，不由任务置），`named_again` 再会，`book_last` 最后一页写了哪一句（1~4，句子在 `quests/side11.ts` 的 `LAST_PAGE`，下标即旗标值，0 空着）。
- 「后来」各件收尾（各管一两组闲话，见 `npcs.ts` 的 `idleBy`）：`seed_home` 果核种在家岛院里、`three_pages` Old Gus 的三页信、`chain_bell` 铁链打成铃、`coat` Biscuit 的小外套、`good_hook` Dante 的钩上了墙、`salt_snow` Soot 见过「雪」、`half_rice` the Safe and Sound 那顿饭（厨师姓 Rice）、`many_lamps` 灯下挂起十几盏灯、`two_homes` Watts 单日双日两头住、`one_more` 最抠门的那位回来了、`bicker` Tick 夫妇接着拌嘴、`window_open` 怕黑的萤火虫、`post_home` 桩子立回家岛、`pot_moved` 汤锅挪了一步半、`letter_read` 写给 Atlas 的信、`mooring` the Hush 的浮桩、`no_hurry` Puff 养着 Salty、`bit_it` Old Sweep 六十年前那一口。

## 10. 支线分组

长线：Old Gus 的谎（1）、Lily Bay 夜里的对唱（2，Hollis 与 Wren）、Salma 的舌头（3）、没人来赎的东西（4）、第一万声雷（5）、八十副碗（5→7）、三点一刻（6）、差一指（7）、两本全是错的书（9）。
贯穿各章：Pip 的图鉴、Biscuit 的账本、Rook 的较量（不失手 → 慢 → 停 → 替他钓 → 静 → 不比 → 不比了，钓鱼）、Dr. Quill 的 three clams。
结局之后：
- **Legends，有名字的鱼**（`side10.ts` 二十七件，加 `side11.ts` 首尾 `s10_open`、`s10_last`）：听说 → 弄明白它在的办法 → 会它 → 回去说一声。每条鱼让说起它的人想起自己的一件小事。
- **后来的它们**（`side11.ts` 八件，`s10_yx_<Headliner>`）：那片海三条都见过了才来。
- **后来**（`side12.ts` 十八件，每海两件）：只收正文里真实留着的尾巴。

支线写作的共同底子（人物关系、口头禅、禁用的那句话）以第 2、3 节为准。

# 支线 side1~9、漂流瓶 bottles、委托 boardText / board

## 进度：写完
- side1~9（90 件）、bottles（71 封）、boardText + board 全部重写为英文源文，已从头通读一遍。more.ts 只校对，没改。
- id、旗标、目标、need、later、报酬都没动。

## 界面同事要接的
- `src/ui/panels/quest.ts` 的 slips 现在显示 `b.text`。请改成 `gigText(b)`（从 `src/sim/progress/board` 引入），换语言后旧条子会跟着换。旧档里没有 `say` 的条子会照 `b.text` 原文显示，三到五天后过期。
- 条子的话里不再写要什么鱼、几条、什么条件，全靠界面的签条显示，签条不能省。
- Kit 的条子写在括号里，是哨声和图画，不要当成说话的声音处理。

## 系列名（line 字段，后面接着写请沿用）
Dad's Big Catch / ALL WRONG, by Pip / Biscuit's Books / Dr. Quill Disagrees / You and Rook / Juno's Ears / Tunde Names Boats / Halvard's Light / Lily Bay / Salma's Tongue / Never Picked Up / Number Ten Thousand / Eighty Bowls / A Quarter Past Three / One Finger / Two Books, All Wrong

## 已经写进正文的事实（side10~12 请对上）
- Rosa 是 Old Gus 的女儿。他写给她的信说有三页，其实只有一个词 "Hello."，贴在炸锅上方。
- Nana 在 Sunny Cay 沙洲上种了一颗芒果核（w_302）。信的称呼是 "Minnow:"。
- Biscuit 每晚梦游，把一条沙丁鱼带到码头尽头等人（s1_pj）。
- Odile 给 Noodle 做的小外套是蓝色（s2_pj）；side12 给 Biscuit 的那件按 npcs.ts 是橙色，是另一件，不冲突。
- Hollis 与 Wren 之间的墙没了，对外说是 termites。
- 大喇叭是 Clank 的；左右两只靴子是 Watts 的；Marigold 是 Old Coil 的账房 "Numbers"，Thirteen 说是她让走的，因为妈妈病了。
- 碗上的字：Six（Maple）、Numbers（Marigold）、NOT YOURS（走时带走了自己的叉子）、Thirteen。请帖写的是 "Bring your own fork."。晚饭那天来了四个人，Drum Catfish 在浴缸里打鼓。
- Lumi 是 Watts 的女儿，回信两个词 "Okay, Dad!"。
- Mr. Tick 的妻子提着箱子回来了，在 next town 住了四年（s6_ls4，瓶子 n_wife 是她写的）。
- Dr. Quill 与玩家赌的一直是同三个蛤蜊，s7_ice 结清。他的朋友有一台修坏的收音机。
- "Sure, Gary." 是 Dr. Quill 的梦（s6_zz）。
- Ash 的外婆在 Cold Bell，喊的是 "ASHIE! DINNER!"；船名 the Safe and Sound（瓶子 h_an、h_will）。
- Mochi 用雪水当墨，九十张白纸，烤一烤才有字（s7_pj）。
- 码头上的小铃铛找回来了（旗 bell_back）。
- Pip 与 Puff 的两本书合成了一本，两头都能读（s9_yy2）。
- Freya 的老师傅存了一句 "it's good" 没说（瓶子 c_will）。Forge Town 左手第二家的人想知道雪长什么样（c_ash）。Dr. Quill 三十年前的信一直没拆（b_quill）。
- Milo：六岁扔的瓶子 q_man，十八岁又扔了一只 b_man。

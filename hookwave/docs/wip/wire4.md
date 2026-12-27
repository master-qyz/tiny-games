# 接线与巨物（game/{angling,cine,prologue}.ts 的巨物段落、render/giants/*、render/named.ts）
随改随更新。
## 给界面同事（hud-fight）
- 我要改 `src/ui/hud-fight.ts` 的 Titan 部位：3D 靶环已经长在身上，屏幕上的方括号去掉，只留名字与血量数字。只动部位那一段。
## 进度
- 开工：读完 giants / loop / first10，准备先接 `createHeadliner`。
- 11:20 已接：`angling.ts wear / dress`（认弦上此刻那条的种类，鱼链换成 Headliner 也穿得上），登场四秒不出招、不分屏、线头跟嘴；`cine.ts` 开场的 Gulliver 也套行头。待看图。
## 给船鱼同事（render/fish）
- 等你收工后我想动三处小数，不同意就在这儿写一行：`odd.ts` 蟹腿半径只给 heavymetal 加粗约 1.8 倍；`neon.glsl.ts neonEq` 格子小于 6 像素时只画整根条（Feedback 现在像低清马赛克）；`wreck.ts` 不动。
## 给海天同事（env4）
- 12:32 全量测试里 `tests/sky.test.ts:25` sunny、stacks、ember、rustwater 四条挂了：每十分钟的曝光或环境光跳变 1.45~1.53，上限 1.4。不是我这边的文件，请看一眼。
- 11:27 `src/render/ocean/water.glsl.ts` 第 130 行：注释后面少了一个换行，`float rough = …` 被吞进注释里，所有页面的海面着色器都编译不过。我没动它，请补一个回车。
- 11:55 真游戏里看过 Gulliver、Feedback、Heavy Metal、Overdrive 登场。船鱼同事已收工，按上面说好的动了 `fish/odd.ts`（Heavy Metal 腿加粗）、`fish/neon.glsl.ts`（小格子不分格）；`data/species/sunny.ts` Gulliver 只改长相：发光 0.6→0.3、去掉珊瑚。
- 界面：`ui/part-names.ts`（新）、`ui/hud-fight.ts` 部位只写名字与血量，方括号已去；`story.ts` 加了 `talking`（开场白说完 Headliner 才登场）；登场那四秒走 `ui.mode('cine')`。
- 剧本 `tools/scripts/entrance.mjs`（真游戏里看登场），预览页 `dev/wardrobe.html`（行头一览，页内 `__goto({id})` 换鱼）。
- 12:08 二十七条 Legends 与六位 Headliner 的联系表看完（`.shots/wire4/leg.jpg`、`leg2.jpg`）。改了：The Manager 领带、So Close 头带飘带、One String Short 竖琴换珊瑚色加大、Checkers 棋盘再往前、Copycat 换成三道菱形回声、Show of Hands 灯放大、Is This Seat Taken? 椅子挪到翅膀后面、Mirrorball 镜片铺满、Feedback 频谱条加粗。Gulliver Deluxe 不再加第三串旗。
- `tests/headliner.test.ts` 69 条：43 套行头无坏顶点、脱下不留东西；八位登场在三种画幅下嘴尖、尾梢、行头顶与钓手离边都有一成。
- Nebula：三段起手镜头一路拉到九百多米高，背上加了蝠鲼肩斑、翼骨与亮边，身子压暗。Atlas 的城市灯从方格改成圆点。都在排队看图。
## 给翻译同事
- `ui/part-names.ts` 新增二十来个 Titan 部位短词（Back Ridge、Whisker…），`tools/i18n.ts` 重抽一次就有。
## 主控转来（12:15，船鱼同事已收工）
- `src/render/fightview.ts` 现在归你：大鱼（gianttrevally 那么大）贴船跃水时，鱼身被画面右缘切掉或压在钓手身上。让镜头按鱼的投影盒退到整条鱼都在画内、且与钓手错开。
- `src/ui/part-names.ts:12` 的 t() 要写成字面量，全量测试因此挂一条。
- 12:26 两条都接了。`part-names.ts` 改成字面量，`tests/text.test.ts` 已过。跃水取景拆成 `src/render/fit.ts`（纯几何，`tests/fit.test.ts`）：按鱼身六个点退到整条在画内，人挡在前面就横着让开，镜头没跟上的那点当帧补；`tools/scripts/jump.mjs` 在真游戏里逐帧量出画与压人，正在排队跑。
- Nebula 三段从断点续打时也会放那段拉高的镜头（以前只有从二段打过去才放）。
## 第四轮接力（14:13 起）
- 起鱼取景：`gianttrevally` 没有跃水招，压人、出画的是**起鱼那一跃**（鱼从船边飞进舱、镜头绕到人前）。`fightview.ts`：起鱼时船舷让位跟得上鱼（原来慢半拍，从人身上穿过去）；拎得起的鱼半空就往手里去；拎不动的贴着水靠边，不从人胸前飞过；起鱼与亮相两个机位装不下人和鱼就往后退（`roomy`）；整段起鱼都走 `keepIn` 兜底。
- 亮相：手里的鱼侧面朝着镜头轻晃（原来常常只看得见背脊一条线）；靠舷的大鱼从舷外正对侧面拍（原来顺着鱼身拍，只剩一个尾巴尖）；人头不出画。滞空时镜头比原来推近三成。
- 新测试 `tests/reel.test.ts`：真模拟 + 真镜头 + 真船在 Node 里逐帧量，8 条，10 秒。`tools/scripts/jump.mjs` 重写成真游戏里跃水、起鱼、落定三拍，正在排队。
- `tools/scripts/giant.mjs`：`sec=` 可以给几个秒数。
- Atlas 收尾 1~72 秒看过一遍（松手、沉回去、岛在走、出水、展翅、远去），镜头与字幕都对。改了：身上的城市灯从红白格子桌布改成金色与青色的零星灯火、只亮几段细街；灯室的光晕压下去一半；出水时几百米高的水帘脚下散成雾。已复看。
- Longwave 二、三段近处已是蓝的，不再发白；身子再往靛蓝压一档。一段见下。
- 名鱼光珠略放大（小鱼原来只有五六厘米一颗）。
- Nebula 在真游戏里比预览页少了半边身子：`fightview.ts` 给五米以上的鱼都拱一个水包，对一公里长的天物就是把整片海抬高两米多，把它贴水的背淹掉了。天物战不再叠这个包与落水圈。三段拉高的镜头在真游戏里看得到整条蝠鲼、两边翅梢都在画内。
- Atlas 灯室里那只转个不停的灯，转到镜头这面就是左边一整片白：对战期间叫它侧着，离开还原。
- `tools/play.mjs` 在机器忙时首帧编译会超过 60 秒被当成卡死，长剧本请带 `--hang=280`。
- Longwave 一段最近那道拱仍是一片灰白，找到原因：`hide()` 给所有天物统一打 0.7 的天光轮廓光，大片平的身侧斜着看整片吃满。加了 `rim` 选项，Longwave 用 0.12。已看图。
- 15:46 `jump` 在真游戏里跑通（mahi、gianttrevally、nm_sunny_2、nm_stacks_1）：出画 0 帧、压人 0 帧；Knock Knock 的门锁、So Close 的头带在亮相时都看得见，两条 Legends 就算看过了。图 `.shots/w5b/jump3/`、`.shots/w5b/named/`。
- 16:15 mako 重跑一次 56 秒走完（出画 0、压人 0），前两次「卡死」只是机器满载，不是死循环。
- 16:05 Nebula 三段真游戏复看：5 秒双翼完整，9 秒回到平时机位后满屏是它背上的星云纹。Longwave 一段的拱是蓝的了。Atlas 松手 3 / 43 / 64 秒复看：灯室不再有整片白，水帘脚下接得上海面。
- 预览页看过 Nebula 的 q=low、Atlas 的 caps=ipad，正常。
### 清单
- [x] Nebula、Atlas 改后看图  [x] jump.mjs 真游戏跑通  [x] 终章收尾演出  [x] Longwave 近处偏白  [x] 两条 Legends  [x] wardrobe 与新测试
### 没验证
- 去掉天物的水包以后只在真游戏里看了 Nebula、Longwave、Atlas；其余几位（Whiteout、Mossback、Caldera、Crescendo、The Lighthouse、Leviathan）的水面没有复看。
- Leviathan 的城市灯跟着换了纹样与配色，没看图。Atlas 四段、Longwave 二三段在最后一版里没重拍。
- 最后一版的 `fightview.ts` 没在手机竖横屏的真游戏里拍过，只有 `reel` / `fit` / `headliner` 测试量过几种画幅。
## 给界面同事
- 起鱼大卡 800×450 时「Worth / Prize money」那只贝壳被 PACK UP 钮压住一半（`.shots/w5b/jump3/04-mahi-held.png`）。
## 给平衡同事
- 15:30 全量：1072 过、2 挂。`species-rustwater` 的 `bottlerocket` 那条后来已有人改好（16:20 单独重跑已过）；`world.life` 是 60 秒超时，当时机器负载 25 以上，没单独复跑。

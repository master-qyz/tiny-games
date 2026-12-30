# 客户端架构与分工

`src/client/app.ts` 装配所有模块并驱动主循环；模块之间只通过 `contract.ts` 的接口与 `ctx`(App) 互访。数据来自 `state.ts` 的 Store（signals + 事件），命令经 `ctx.send(cmd)` 发出。
模拟层对每个界面/实体提供的字段见 `docs/PROTOCOL.md`（联调工程师编写的权威说明）、`docs/FX.md`（特效事件参数）、`docs/WORLDGEN.md`（构件/资源点/植被 id）。

| 文件（占位已存在，保持导出签名不变，可拆子文件） | 负责 |
|---|---|
| render/engine.ts, render/world/* | 引擎、画质分级、后期、地形、水、天空昼夜、植被、天气、遗迹构件 solids |
| render/models/beast.ts, beast/*, render/portrait.ts(灵兽部分) | 52 灵兽程序化建模与动画、头像 |
| render/models/human.ts, gear.ts, human/*, gear/*, portrait.ts(装备部分) | 主角/NPC/夺宝者模型动画、自己的兵器与衣装、灵甲外观与显隐、幻化演出 |
| render/ents/mount.ts, render/models/saddle.ts | 坐骑：52 只的鞍点与坐姿、上下马、步子跟上骑速 |
| render/models/props.ts, props/*, render/icons.ts, icons-wear.ts | 资源点、建筑、作物、箱子、掉落、门户、平台、墙、撤离点；物品、装备与元素图标 |
| render/fx/*, | 技能/反应/命中/捕捉/变身/骑乘 特效、伤害数字、预警 |
| audio/* | 程序化音乐、环境音、音效 |
| input/*, render/entities.ts | 角色控制器(预测)、镜头、键鼠/触屏、交互、建造放置、实体显示管理与头顶信息 |
| ui/index.tsx, ui/hud/*, ui/title.tsx, ui/theme.css | 界面路由、标题/联机大厅/设置、HUD、地图、对话、秘境 HUD、教学 |
| ui/panels/array.tsx, beasts.tsx, codex.tsx | 灵阵、灵兽、图鉴 |
| ui/panels/role.tsx, role.css, role/info.ts, role/power.ts | 角色界面；info 是每个 StatKey 的名称、图标与大白话解释（写的是引擎里真实的作用，新增 StatKey 必须在此补一条），power 估算普攻与幻技的每秒伤害 |
| ui/panels/live/wear.tsx, wear.css | 自己的装备在四处共用的件：`Five` 身上五格，`WearPop` 从行囊里挑、比较、脱下，`Compare` 换上之后各项前后对照（`trial` 用 `sheetOf` 整套重算，和角色界面同一口径），`BladeNote` 兵位详情里“手里是什么兵器、刃由谁化”，`putOn` 穿脱的唯一入口。打开某处：`ui.open('role', { wear: 'hand' })`；去打造某处：`ui.open('craft', { wear: 'hand' })`，停在下一代那张配方上。兵位灵兽的图 `GearPic` 传 `wear` 就照手里那把画（全套实物保留，灵兽光刃叠在外面），名字用 `shared/data/blades.ts` 的 `bladeName(灵兽, 种类)`；图鉴、灵兽囊不传，仍是它本来的兵形 |
| ui/panels/{bag,craft,build,tech,quests,chest,station,pillar,ranch,nest,gate,altar,rift,market,healer}.tsx | 其余面板 |

## 攻击键的情境判断
- `input/act.ts` 是一组纯函数，唯一决定攻击键此刻做什么：`input/index.ts` 的 `survey()` 打量四周凑成 `Scene`，`decide(scene)` 得出 `Act`（do=动作、label=两三个字的动作名、note=补充说明、warn/stuck=阶位不足或做不成）。结果写进 `ctl.hud.act`，出手、攻击键图标（`hud/skills.tsx` 的 `ActMark`，元素 class 为 `act`，`data-do` 为动作）、快捷栏上的提示行、脚下的田格框与焦点提示全读这一份，不得另写判断。
- 界面长什么样看 `docs/UI.md`：颜色、圆角、描边、窗口与小框的写法都在那里，`tests/ui.test.ts` 把关。
- 触屏随手键（`ui/hud/quick.tsx`）：食物、药物常在，第三枚按情境冒出（田边的种子、正对野兽时的契符、手里拿着的东西）。递上哪样、何时亮是 `ui/hud/pick.ts` 的纯函数，测试在 `tests/pick.test.ts`；点一下直接发 `useItem`，不经快捷栏。种子与契符要拿在手上，借快捷栏的一格来装（`takeUp`）。`settings.quick` 关掉换回八格快捷栏（`.hud.bar8`）。功能键横握时收成一枚（`index.tsx` 的 `Dock`，`settings.fan`，`.hud.fans/.spread`），竖握一直摆着。
- 移动预测在 `input/body.ts`。岛缘：`curb` 用脚尖前探与落点两处采样，正对虚空站住、斜着走沿岸滑，顶住 `LEAN` 秒放行 `PASS` 秒，其间松手或转向立刻收回；冲量用 `ashore` 收在岸上，与服务器同一个函数。坠海（`Vitals.fell`）时镜头停在岛沿高度往下看（`input/index.ts` 的 `sunk`）。
- 骑乘：`Intent.ride`（`RideDef`）给了 `body.ts` 就按坐骑的脚力走——`rein` 管起步与转向的惯性，`floor` 把落脚处抬到离地、离水面的高度，悬空时水平只有疾跑那么快，`curb` 照旧管岛缘。`ctl.press('ride')` 是唯一入口（键盘 H、触屏骑乘键都走它），`ctl.hud.ride = {on, sp, why}`：`why` 为空才能骑，非空就是给玩家看的原因。骑着时按攻击、幻技、闪避、交互等，本地当场先下来，不等服务器回话；明知放不出来的（`hint()`：真气、灵力、体力不够或被沉默）只提示，不下来也不发命令。镜头再退开 1.7 米、按坐骑身高抬起一点（`camera.ts` 的 `far`、`lift`）。
- 变身时人站定：`input/index.ts` 的 `pin` 从按下那刻起压住走动、起跳、闪避、骑乘与用东西（`Body.halt` 收住余速），等到 `ult` 事件再照 `RISE.free` 算到几时放开，与服务器的 `pinned` 同一条时间轴，不会走两步被拉回(等满一秒没答复、或服务器回了句做不成，就提前放开)；期间约每 0.2 秒把准星补报一次（再发一次 `cast ult`），开场一击才放得准。镜头 `CameraRig.rise`：蓄力推近两成、压低一点，展开时视场外扩约 6 度，触地后 0.3 秒还原，不动 `yaw`、`pitch`。
- 地图数据在 `ui/hud/mapdata.ts`：虚空格透明，岛轮廓由 `terrain.shores` 描（`shore`）；传送石的明暗由 `withWays(places, world, store.ways)` 决定，点选与传送在 `ui/panels/map.tsx`。
- `follow(grip, now, own)` 管按住不放：按下那刻认准一件活计，采尽即歇，松手再按才接下一个；田里的活可以沿垄做过去；干活时被盯上会转为应战。
- 装备的算法全在 `shared/wear.ts`：能不能穿 `wearBlock`、行囊里有哪几件能放这一处 `wearables`、比身上那件差多少 `wearDiff`、说明文字 `describeWear`、刃由谁化 `bladeInfo`。界面算面板用 `sheetOf(…, wear)`，开来源账传 `wear`，账里 `kind:'wear'` 的行带 `item`（物品 id）。
- 工具的阶位、速度、加成、提示语全在 `shared/kit.ts`，模拟层与界面共用；面板里的展示组件在 `ui/toolkit.tsx`（`ToolBelt` 五件一排、`ToolFacts` 单件说明、`ToolSoul` 兵位灵兽的加成）。
- 手里拿的是什么由 `EntView.hold` 说了算（自己与旁人一样）；`models/human/tools.ts` 的 `held(id, 元素)` 给带灵兽的工具染刃口、加亮箍与光屑，拖尾在 `fx/magic.ts` 的 `toolArc`。

## 人身上的四样东西
规则总契约是 `docs/MORPH.md`，这里只说画面怎么搭。
- **兵器** `gear/arms.ts`：`createArm(种类, 代, 灵兽|null)`，十六种实物完整构建，九代按 `TIERS` 换材质与小装饰。兵位有灵兽时，`gear/soul-edge.ts` 在原物外叠光，贴刃轮廓与实物共用断面，光弦、鞭节、扇、环和伞共用活动骨骼。青叶狐的专属刃由 `shell-leafox-blade.ts` 建形。薄光和展开的刃片合成一份透明网格，双持也合画，`uOpen` 跟着兵位幻技和变身收展，`bladeOk` 为假时展开通用元素光层。人物、立绘与兵位图标共用这套实物，图标不把光刃垫实。掉落物沿用物品自身的分代图标，不带持有人的灵兽。
- **法器环绕** 由世界人物和角色立绘传入 `AnimState.orbit`。头像、单件图标不传。设置 `settings.orbit` 为全部、只留器、关。世界里 `entities.ts` 按本人到其他玩家的距离挑最近三位，三十米内其余只显示器。冷却用本人 HUD 同源的 `vit.cd`。图案大小按到镜头的远近补偿，环的大小不变。镜头避让同时看头骨和屏幕上的准星位置。采集和农活看实际出手与动作，忽略路过时的提示。
  - `gear/orbit-ink.ts` 把甲徽、遁形、器形、坐骑令画在一张图集上。红、绿、蓝通道分别记光膜、亮边和金纹。遁按挂点及轮板标记选形，器用原模型静态投影，笛单独刻孔和穗。颜色取各位的灵甲光色。换装或换骨架时重建，卸下时释放。
  - `human/drift.ts` 是一件法器的身子：世界坐标、速度、走过的路。弹簧按 1/120 秒细分，各种帧率走同一条路；绕开人体也在这里。
  - `human/orbit.ts` 管环、飞进飞出、拖尾、闪光。`root` 挂在人物 `inner` 下只为外发光取景，世界矩阵锁成单位阵，顶点全是世界坐标，别给它设位置。每件在环上、飞入途中、身上三态之间换，进度读 `human.ts` 同一份显现进度(`ARRIVE` 是飞到的那一刻)，变身用 `human/rise.ts` 的四拍时刻，施法不依赖渲染。骑着时要等人摆上鞍再叫 `alignOrbit`。闪光贴图 `orbit-flash.png` 四格：星芒、光环、向心旋流、散光。法器、拖尾、闪光共享一份动态网格，主画面一遍、现有外发光一遍，站着 140 个四边形，跑动带拖尾约 200，上限 760。只亮环绕小件时省掉身体遮光和脚下地光。
- **灵甲** 登记在 `gear/shells.ts` 的 `SHELLS`：`{ armor, step, relic, blade }`，有专属的用专属，没有的用旧外观套灵体画法(`gear/ghost.ts`)过渡。给一只灵兽做专属灵甲＝写一个 `shell-<灵兽>.ts` 再在表里加一行，别处不用动。显隐走 `HumanModel.reveal(slot, 秒)`、`hold(slot, on)`、`setMorph(领头灵兽|null)`；完全散去的件 `visible=false`，不占绘制。
  - **灵纹贴图** 可选。照着 `tools/leafox-rune.py` 写一份生成脚本，用带 NumPy 和 Pillow 的 Python 运行。青叶狐在仓库根目录执行 `python3 tools/leafox-rune.py`，输出两张 RGBA PNG 到 `src/client/render/models/gear/`，用 Vite 导入到 `{ full, half }`。全图 512×512，低档 256×256，缩小时四通道独立取均值，禁用预乘和 sRGB 校正。以左上角为原点，每格 128 像素，四周留 14 像素，长刃、裙摆各纵跨两格。图集布局见 `shell-leafox-rune.ts`。
  - 用 `stroke(半宽, (x0, y0), (x1, y1), …)` 画折线，格内坐标 0 到 100。R 存白芯有向距离，线内为正，0.5 是笔画边，距离 ±6 像素映到 0 和 1。G 控制本色柔光和原有棱线，0.5 保持原状，转角提高，断口压到 0。B 是金色覆盖率，`gold=1` 给笔画着金，大片收口直接画 B。A 调甲面浓淡，0.75 保持原状，中心降低。先在大形上留出透衣的空白，再画内框，避免与已有铭文重叠。
  - 在 `piece` 回调的最后调用 `b.mapUV((p, s, i) => [u, v])`。输入是镜像前的绑定坐标、显现进度和顶点编号，输出为整张图的 0 到 1 坐标。对称整甲沿中线取绝对值，成对的甲片用 `.both()`，弯刃沿横断面和根尖进度展开。给 `b.build(undefined, { full, half })` 传图，`pick` 会保留。省去第二参即沿用无图材质。表面与外发光各采样一次，贴图跟骨骼走，流光沿 s 前进，远处按屏幕导数淡出。加测时参考 `tests/shell-rune.test.ts`，再看草地、夜景、低档移动镜头的断线和串色。
  - 青叶狐刃轮的 1～9 号尾共用第 7 格，横向按截面宽度展开，纵向 0～64% 为青段，后面是镂空金尖。10 号折线框用第 15 格的横坐标调线宽，11 号为刃间菱片。改图集布局时同步更新 `shell.ts` 中折线框的 U 换算。合甲时每片首次到位触发 0.42 秒扫光，常驻再放幻技由 `reveal` 触发，同一笔的表面与光晕共用进度。
- **外发光** `render/glow.ts`：灵甲、光刃外面那圈宽而柔的光，三档画质同一套，不靠高画质的辉光后期。主画面之前，把正在发光的人画进一张 512×256 的小画布(一人一格，自己 256 见方，另四人各 128)，用的是只出光的材质(光料)，身体只写深度当遮光板；借画布的多级缩小图合成宽窄几层的柔光，再由主场景里两层四边形贴回来：后层立在人身后，退到头、手、脚都让开的地方(`Lamp.reach`，每帧量)，光只从轮廓外溢出来，弯腰、张腿、扭身时不会横切过身子，脚下贴着地面铺开；前层只有很窄的一圈，叠在最前。后层的不透明度封顶在七成，前层盖住多过加亮，白衣上才不冲成一片白。没人发光时整条流程不走。
  - 让一件东西发光：`beamMat` 起一份光料、`beamMesh` 照原网格挂一个只在 `GLOW` 图层露面的替身，亮度写在光料自己的 `uE`；它的主人有一盏 `Lamp`，每帧 `set(亮度)`，为 0 就退出。灵甲与光刃都已接好：`ShellInst`、`Inst` 的 `worn` 为真就自带光料，`GearModel.soul(k, gain)` 顺带定亮度(`glow` 可读)，所以显现、散去、变身加亮时光晕自己跟着涨落；平时的兵器 `gain=1`，不发，只有刃自己微亮。
  - 光色只有一个来源：专属灵甲写 `ShellPal.beam`，其余按元素取 `ghost.ts` 的 `BEAM`。`beamColor` 会把它提纯到一个分量顶满，所以别拿暗色去“压”暗系，暗系是亮紫。
  - 光跟着变身动作走，曲线都在 `human/rise.ts`：`coreLit` 蓄力时聚在胸口的一团(`coreLight` 起的小球，只画进小画布，从背后看是身子四周透出来的一圈)，`armLit` 腾起转身那一圈兵器最亮，`burst` 四肢张开那一瞬整身光晕最强、最宽(`Lamp.wide` 连取景一起放宽)，两三帧就退，触地后全落回常亮。离了地，脚下的地光自动收掉；光面退得远的时候(蹲低、跃起)，贴地那一截渐渐收掉，免得被草丛切出毛边。
  - 每片甲扣上的那一刻边线闪一下白、约 0.16 秒落稳，甲面不闪：`ShellInst.update` 自己看每片越过八成就点亮 `uP.z`，变身、平常放幻技都走这一条，新灵甲不用管；过渡画法的件用 `uPop`(整件)与 `uCut`(自下而上合拢时最上面一道白边)。图标与单独陈列不闪。
  - 甲面分两种画法，看 `userData.film`(`uK.z`)：1 是罩在衣服上的，先铺淡青绿压暗再画亮线，`thin` 越大越不着色(裙甲、腿甲)；小于 1 是悬在身外的，中间近乎全透。灵甲显现保留衣帽、鞋腕、配饰和衣服上的贴花，帽檐旁的甲片按帽型外移。人在屏幕上小的时候(一个像素超过一厘米)里面的线淡掉，只留每件外轮廓，线宽不低于一个半像素。
  - 过渡画法(`ghost.ts`)的亮线只有整件的外轮廓：`line` 那一遍把背面沿平均法线往外撑一两个像素，藏在 `depth` 后面只露一圈，每件多一次绘制，低画质与远处省掉。
  - 开销：自己一人变身多 9 次绘制、约 1.8 万三角，离屏连缩小图约 31 万像素，三档一样；人多时只收画面上最大的五位(`SEATS`)，32 米外不收，没排上的改用几何外晕(`ShellInst.cheap`)，四人同时变身多 27 次。
  - 金光(刃尖、铭文、光核)在光料的 a 里另记一份，合光时金、绿分开算：金的只取窄的几级，金光浓的地方绿的让开，叠不出黄绿。脚下的光贴地铺，出了鞋尖抬到草尖上面，只加亮、少盖住；与绿草相冲的紫、粉、橙自动收小收淡，才不发灰。人在屏幕上矮于两百来像素时光晕按比例放宽(`Lamp` 的取景跟着放大)，不跟着人一起缩成一条细边。隐身、镜头贴近、受击闪白时光跟着减弱(`uFade`、不透明度、`uFlash`)。
  - 身体轮廓受光在 `avatar-mat.ts` 的 `uAura`(xyz 光色 w 强弱)，由 `human.ts` 的 `shine` 每帧填。
  - 高画质先画进线性的浮点画布，同样的不透明度叠出来更亮更灰，着色器里用 `linOut()` 分辨并折一下；改光膜浓淡后三档都要看。
  - 每台渲染器各要一个 `Glow`，在画主场景之前 `draw`：主画面在 `engine.ts`，立绘在 `ui/stage.tsx`，陈列页在 `dev/shell.ts`。图标走 `portrait.ts`，不发光，灵体太透，`GearModel.plate` 给它垫一层底。
- **变身那套动作** `human/rise.ts`：一张按秒排的全身关键姿势表（根、胯、胸、头、两脚、两手），`Animator` 把它盖在站立、下落、泅水的底子上，收势时让回。`AnimState.rise = {t, at}` 由 `render/entities.ts` 推进：自己按下当场先做（`EntityView.rise`，停在蓄力里等答复），收到 `ult` 事件后在蓄力那段里慢慢与服务器对齐。兵器一律按右手写，左手持的整套镜像；长杆、琴在半空另有拿法，杆尾自动绕开身子，尖、尾、枪口离地太近就抬平。改姿势后用 `dev/shell.ts` 的 `strip(套装, 时刻表, 机位表)` 出分解条看，`tests/rise.test.ts` 查连贯、滑脚、转满一圈、触地。灵甲的先后由同一文件的 `gate(秒, 第几拍)`、`beatOf(高低)` 与 `pop(秒, 第几片)` 给出，经 `GearModel.rise(秒|null)` 落到 `ShellInst.stage(f)`：专属灵甲按每片站姿时的高低归进四拍(小臂归最后一拍)，从自己的 `out` 方向半米外飞来，新做的灵甲不用另写先后；过渡画法的整件甲按三角高低从下往上露出来。
- **衣装** `human/garb.ts`：`garbOf(EntView.gear.wear)` 读出四件的代数，`dress` 把它们换算成现成的捏脸模块加配色；某处没穿就照捏脸，所以 `plain`(服务器不下发四件)自然是捏脸原样。帽子在 `human/hats.ts`(笠、发带、冠、盔)，每款给一个 `press`，把钻进帽子的发丝顶点收进去。款式表 `hat-kinds.ts` 与图标共用。
- **坐骑** `ents/mount.ts` 的 `Mount`：从 `EntView.ride` 建出灵兽，按 `rideOf().height` 缩放(身长、翼展过大的再收一收)，`seat()` 把人挂到鞍点。鞍点表是 `models/saddle.ts` 的 `S`：坐姿(跨坐/侧坐/栖坐/盘坐/站立)、跟哪根骨头、前后与高低；新增灵兽必须补一行，`tests/mount.test.ts` 会查。骑着时兵器收在背上，灵兽步频由实际速度推出来，脚不滑；脚掌和腿差不多长的几只(雪魈、炉心傀、饕餮、熔岩鼹)与小腿僵的(机兵、炎犀)在 `beast/anim.ts` 里走“放平脚掌”那条路，`tests/mount.test.ts` 查每条腿踏地钉住、不铲进土里。改鞍点用 `dev/gear.html?v=ride` 看图、`v=probe` 量离背多远。

## 美术方向
- 低多边形 + 柔和卡通渲染（MeshLambert/Toon + 顶点色 + 渐变 fog），青绿山水的色彩层次；轮廓圆润、可爱又有灵气，不写实、不塑料。强光元素用自发光 + 加色 sprite，后期可选 bloom（仅 high）。要让人身上的东西发出看得见的光晕，用 `render/glow.ts`，别靠 bloom：白天草地上纯加色看不出来，得带一点覆盖。
- 一切模型程序化生成，不加载外部资源。几何体尽量合并、实例化、复用材质；静态物件 castShadow 只在 mid/high。
- 性能目标：中端集显 60fps(mid)；draw call < 350；三角形 < 60 万。low 画质给手机/软件渲染。资源点的远景简模按种类换（`props/node.ts` 的 `LOD`，low 再乘 0.42）：新做的模型 `g.lo` 时要真的省，菌子、草药这类小东西尤其要——出生点附近一次能看见几十丛。
- 光、空气与影子都有唯一出处，不要在各材质里另写一套：`world/shading.ts` 统一 Lambert 色阶、出图曲线（`CustomToneMapping`，含分离色调）与空气函数 `srAir`；要让自定义 ShaderMaterial 融进景里，用 `AIR_GLSL` + 共享的 `uni`。想让某元素恰好显示成某个颜色，用 `unTone` 反解。各界的天色、阳光、天光、岚气在 `world/look.ts` 调。
- 低档没有阴影贴图：静物投影来自 `world/shade.ts` 的影图（走远 7 米、日头偏移或物件增减时才重画），角色投影是 `ents/marks.ts` 里顺光拖长的柔影；中高档用影图补阴影贴图范围以外的远处。
- 属性来源只有一份账：`shared/morph/compile.ts` 的 `gains` 既喂给编译，也喂给 `shared/morph/ledger.ts` 的 `openLedger`；界面要显示“这个数从哪来”就用它，别另算。取整用 `tidy`，保证各条之和等于显示的总数。`tests/ledger.test.ts` 逐键对照模拟层。
- 全身立绘用 `ui/stage.tsx` 的 `HumanStage`（全局共用一台渲染器，同一时刻只画一处；卸下时撤画布、释放人物）。触屏与低画质传 `calm`：约 20 帧、至多 1.5 倍像素。
- UI 用 `ui/kit.tsx` 与 `ui/theme.css` 的变量和组件，不另起一套；不用 emoji 当图标；正文 ≥13px。
- **浮岛的画法**（`render/world/`；`terrain.void` 为 null 的秘境图不走这一套）：
  - `field.ts` 的 `edge` 是到岸线的有向距离（米，岛内为正，零线就是断口），地面、水面、草木、岛身都照它裁切，断口才对得齐；架空桥面查 `onDeck`。
  - `ground.ts` 近处是 64 米细块，远处换成 128 米一片的粗片；细块走近才建、走远就放掉。`solids.ts` 同理：2×2 格都进了简模距离就并成一张网格。
  - `isle.ts` 画岛身：沿岸线放样出唇口、岩层与倒锥岛底，垂藤冰棱、悬浮碎岩与它同一批画（碎岩没有碰撞：离岸 16 米内只放压得低的小石块，不铺草皮，免得被当成落脚的台子）；`terrain.falls` 之类的落水按岸线逐点判定（岸内有水或熔岩即成瀑布），全图一张网格；云絮水雾一次实例绘制。背对镜头的岸段整段不画。
  - `sea.ts` 是云海，不占网格，画在天穹的下半边。岛底、远岛、瀑布脚沉进去时算同一个 `srSea`，所以没有交界线；凡是会伸到云顶（虚空线以下 26 米）的东西都要照做。配色在 `SEA`，雾天沙暴与夜里的压暗走 `uSeaF`。
  - `farisle.ts` 摆远处的浮岛群，`backdrop.ts` 负责着色与起伏。最近的也要离岸 90 米以上，别让人以为走得到；各界布置写在 `KIND`。
  - 岛身、云海、远岛、瀑布合起来的绘制次数不超过二十五次上下，三角形只在眼前那一两段用足。
## 自检方式
- `npx vite --port <自选端口> --strictPort` 起开发服务器（用完务必关闭自己的进程），用已装好的 Playwright（`require('playwright')`，chromium.launch() 无需参数，WebGL 走软件渲染 SwiftShader，很慢：视口用 960×540，画质 low/mid）截图到 `系统临时目录/shots/<模块>/`，**用 Read 工具亲自看图**并反复改到好看为止。
- 建议做一个只在开发时用的陈列页 `dev/<模块>.html`（放项目根 dev/ 目录，不进入正式构建）来单独展示模型/特效/界面，便于截图与后续回归。
- 机器只有 4 核，多人同时在跑：一次只开一个浏览器，用完即关；不要跑长时间录屏。

标题页点「试玩变身」即可用 20 级角色反复变身和骑乘，变身结束约 3 秒后真气回满，退出或刷新即结束，不存档。

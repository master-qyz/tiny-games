# 客户端架构与分工

`src/client/app.ts` 装配所有模块并驱动主循环；模块之间只通过 `contract.ts` 的接口与 `ctx`(App) 互访。数据来自 `state.ts` 的 Store（signals + 事件），命令经 `ctx.send(cmd)` 发出。
模拟层对每个界面/实体提供的字段见 `docs/PROTOCOL.md`（联调工程师编写的权威说明）、`docs/FX.md`（特效事件参数）、`docs/WORLDGEN.md`（构件/资源点/植被 id）。

| 文件（占位已存在，保持导出签名不变，可拆子文件） | 负责 |
|---|---|
| render/engine.ts, render/world/* | 引擎、画质分级、后期、地形、水、天空昼夜、植被、天气、遗迹构件 solids |
| render/models/beast.ts, beast/*, render/portrait.ts(灵兽部分) | 52 灵兽程序化建模与动画、头像 |
| render/models/human.ts, gear.ts, human/*, gear/*, portrait.ts(装备部分) | 主角/NPC/夺宝者模型动画、208 种幻化装备外观、幻化演出 |
| render/models/props.ts, props/*, render/icons.ts | 资源点、建筑、作物、箱子、掉落、门户、平台、墙、撤离点；物品与元素图标 |
| render/fx/*, | 技能/反应/命中/捕捉/真身 特效、伤害数字、预警 |
| audio/* | 程序化音乐、环境音、音效 |
| input/*, render/entities.ts | 角色控制器(预测)、镜头、键鼠/触屏、交互、建造放置、实体显示管理与头顶信息 |
| ui/index.tsx, ui/hud/*, ui/title.tsx, ui/theme.css | 界面路由、标题/联机大厅/设置、HUD、地图、对话、秘境 HUD、教学 |
| ui/panels/array.tsx, beasts.tsx, codex.tsx | 灵阵、灵兽、图鉴 |
| ui/panels/role.tsx, role.css, role/info.ts, role/power.ts | 角色界面；info 是每个 StatKey 的名称、图标与大白话解释（写的是引擎里真实的作用，新增 StatKey 必须在此补一条），power 估算普攻与幻技的每秒伤害 |
| ui/panels/{bag,craft,build,tech,quests,chest,station,pillar,ranch,nest,gate,altar,rift,market,healer}.tsx | 其余面板 |

## 攻击键的情境判断
- `input/act.ts` 是一组纯函数，唯一决定攻击键此刻做什么：`input/index.ts` 的 `survey()` 打量四周凑成 `Scene`，`decide(scene)` 得出 `Act`（do=动作、label=两三个字的动作名、note=补充说明、warn/stuck=阶位不足或做不成）。结果写进 `ctl.hud.act`，出手、攻击键图标（`hud/skills.tsx` 的 `ActMark`，元素 class 为 `act`，`data-do` 为动作）、快捷栏上的提示行、脚下的田格框与焦点提示全读这一份，不得另写判断。
- 界面长什么样看 `docs/UI.md`：颜色、圆角、描边、窗口与小框的写法都在那里，`tests/ui.test.ts` 把关。
- 触屏随手键（`ui/hud/quick.tsx`）：食物、药物常在，第三枚按情境冒出（田边的种子、正对野兽时的契符、手里拿着的东西）。递上哪样、何时亮是 `ui/hud/pick.ts` 的纯函数，测试在 `tests/pick.test.ts`；点一下直接发 `useItem`，不经快捷栏。种子与契符要拿在手上，借快捷栏的一格来装（`takeUp`）。`settings.quick` 关掉换回八格快捷栏（`.hud.bar8`）。功能键横握时收成一枚（`index.tsx` 的 `Dock`，`settings.fan`，`.hud.fans/.spread`），竖握一直摆着。
- 移动预测在 `input/body.ts`。岛缘：`curb` 用脚尖前探与落点两处采样，正对虚空站住、斜着走沿岸滑，顶住 `LEAN` 秒放行 `PASS` 秒，其间松手或转向立刻收回；冲量用 `ashore` 收在岸上，与服务器同一个函数。坠海（`Vitals.fell`）时镜头停在岛沿高度往下看（`input/index.ts` 的 `sunk`）。
- 地图数据在 `ui/hud/mapdata.ts`：虚空格透明，岛轮廓由 `terrain.shores` 描（`shore`）；传送石的明暗由 `withWays(places, world, store.ways)` 决定，点选与传送在 `ui/panels/map.tsx`。
- `follow(grip, now, own)` 管按住不放：按下那刻认准一件活计，采尽即歇，松手再按才接下一个；田里的活可以沿垄做过去；干活时被盯上会转为应战。
- 工具的阶位、速度、加成、提示语全在 `shared/kit.ts`，模拟层与界面共用；面板里的展示组件在 `ui/toolkit.tsx`（`ToolBelt` 五件一排、`ToolFacts` 单件说明、`ToolSoul` 兵位灵兽的加成）。
- 手里拿的是什么由 `EntView.hold` 说了算（自己与旁人一样）；`models/human/tools.ts` 的 `held(id, 元素)` 给带灵兽的工具染刃口、加亮箍与光屑，拖尾在 `fx/magic.ts` 的 `toolArc`。

## 美术方向
- 低多边形 + 柔和卡通渲染（MeshLambert/Toon + 顶点色 + 渐变 fog），青绿山水的色彩层次；轮廓圆润、可爱又有灵气，不写实、不塑料。强光元素用自发光 + 加色 sprite，后期可选 bloom（仅 high）。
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

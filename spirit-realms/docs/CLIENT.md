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
| ui/panels/{bag,craft,build,tech,quests,chest,station,pillar,ranch,nest,gate,altar,rift,market,healer}.tsx | 其余面板 |

## 美术方向
- 低多边形 + 柔和卡通渲染（MeshLambert/Toon + 顶点色 + 渐变 fog），青绿山水的色彩层次；轮廓圆润、可爱又有灵气，不写实、不塑料。强光元素用自发光 + 加色 sprite，后期可选 bloom（仅 high）。
- 一切模型程序化生成，不加载外部资源。几何体尽量合并、实例化、复用材质；静态物件 castShadow 只在 mid/high。
- 性能目标：中端集显 60fps(mid)；draw call < 350；三角形 < 60 万。low 画质给手机/软件渲染。资源点的远景简模按种类换（`props/node.ts` 的 `LOD`，low 再乘 0.42）：新做的模型 `g.lo` 时要真的省，菌子、草药这类小东西尤其要——出生点附近一次能看见几十丛。
- 光、空气与影子都有唯一出处，不要在各材质里另写一套：`world/shading.ts` 统一 Lambert 色阶、出图曲线（`CustomToneMapping`，含分离色调）与空气函数 `srAir`；要让自定义 ShaderMaterial 融进景里，用 `AIR_GLSL` + 共享的 `uni`。想让某元素恰好显示成某个颜色，用 `unTone` 反解。各界的天色、阳光、天光、岚气在 `world/look.ts` 调。
- 低档没有阴影贴图：静物投影来自 `world/shade.ts` 的影图（走远 7 米、日头偏移或物件增减时才重画），角色投影是 `ents/marks.ts` 里顺光拖长的柔影；中高档用影图补阴影贴图范围以外的远处。
- UI 用 `ui/kit.tsx` 与 `ui/theme.css` 的变量和组件，不另起一套；不用 emoji 当图标；正文 ≥13px。
## 自检方式
- `npx vite --port <自选端口> --strictPort` 起开发服务器（用完务必关闭自己的进程），用已装好的 Playwright（`require('playwright')`，chromium.launch() 无需参数，WebGL 走软件渲染 SwiftShader，很慢：视口用 960×540，画质 low/mid）截图到 `系统临时目录/shots/<模块>/`，**用 Read 工具亲自看图**并反复改到好看为止。
- 建议做一个只在开发时用的陈列页 `dev/<模块>.html`（放项目根 dev/ 目录，不进入正式构建）来单独展示模型/特效/界面，便于截图与后续回归。
- 机器只有 4 核，多人同时在跑：一次只开一个浏览器，用完即关；不要跑长时间录屏。

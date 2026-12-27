# 架构与分工

先读 `docs/BIBLE.md`（世界、人物、术语）、`docs/ART.md`（画面，数字写死）、`docs/UI.md`（界面）。`docs/DESIGN.md` 是机制规则与数值锚点，机制照旧有效，里面的旧中文用语以 BIBLE §6 为准。

TypeScript（strict）+ three.js 0.188 + Vite，产物是单个 HTML。无后端，存档在浏览器。无外部素材（字体除外）：模型、贴图、声音全部程序生成；字体是子集化后内嵌的 OFL 字体。

```
src/core/     类型契约 types.ts、确定性随机 rng.ts、数学 math.ts、事件总线 bus.ts
src/data/     内容：regions moves species/* souls/* gear schools quests …（只有数据与小段钩子函数）
src/sim/      纯逻辑，Node 与浏览器都能跑：fight 搏鱼 / build 构筑 / progress 成长存档 / expedition 肉鸽 / giants 天物脚本
src/world/    纯逻辑：terrain 高度场、env 天气时间、sail 驾船、ride 船随浪、ecology 鱼群分布与咬钩、life 海上活物
src/render/   three.js 视图：engine shared ocean sky land fish boat fx giants
src/audio/    WebAudio 合成
src/ui/       DOM 界面
src/game/     主循环、状态机、镜头导演、输入，把上面全部接起来
dev/          每个渲染模块的独立预览页（harness.ts 是公共外壳）
tools/        shot.mjs 截图、机器人试玩、时长模拟、字体子集
tests/        vitest
```

## 不可破坏的约定

1. 契约文件：`core/types.ts`（含**符号表**，方向正负一律以它为准）、`sim/fight/api.ts`、`sim/build/api.ts`、`sim/progress/api.ts`、`world/api.ts`、`ui/api.ts`、`audio/api.ts`、`render/{shared,engine,api}.ts` 的导出接口、`render/land/api.ts`、`data/{ids,regions,moves,statuses,clans}.ts` 的 id、`data/quests/types.ts`。可以**追加**可选字段，不改名、不改语义。引擎内部实现归「天空与引擎」模块，接口保持。
2. **只改自己名下的文件**。需要别人的东西就按契约调用；发现契约有缺口，在最终报告里写明，不要去改别人的实现。
3. `core data sim world` 禁止 DOM、three、`Math.random`、`Date`。随机一律 `Rng`。
4. 单位米、秒、弧度、千克；y 向上，海平面 y=0；-z 是北。方向正负见 `core/types.ts` 顶部符号表。「相对海面高度 → 世界 y」只用 `core/math.ts` 的 `seaY(y, h)`。
5. 颜色在 three 里用线性空间；`RGB` 类型的数据就是线性值。渲染目标是 HDR，色调映射只在引擎最后一步做；材质里不要自己 tonemap。
   **光照标尺**：正午 `uSunCol=[3.0,2.85,2.5]`；显示值锚点以 ART §4「曝光与色调映射」为准（灰卡 135±10、0.8 白卡 ≤238）。反照率：白沙 0.45、湿沙 0.22、岩石 0.15~0.25、树叶 0.06~0.12、木 0.12~0.2、船漆 ≤0.5、鱼身 ≤0.95。开发页加 `&card=1` 会摆灰、白、镜面三个球，交付截图带一张。
6. 渲染图层见 `shared.ts LAYER`；图层不传给子节点，一律用 `setLayer()`。水下半透明物（气泡、水草、焦散光束）放 WORLD 层先画；水面之上的半透明（浪花、雨、烟）放 FX 层。水面材质必须 `depthWrite=true`；`U.uSceneDepth` 不含水面。
   细长物（鱼线、缆绳、桅索、触须、雨丝）用朝向相机的带状网格，屏幕半宽钳到 ≥0.75 像素、按比例降 alpha；鱼线 y≥0 段放 FX 层，y<0 段放 WORLD 层。
   **不得自行 `new Light`**：用 `engine.lights.add({x,y,z,r,col,beat,prio})` 登记局部灯（不限量，引擎每帧挑最要紧的 4~16 盏），或用自发光；`engine.points` 只留给旧代码。
7. 自写材质必须引用 `U` 并在末尾过 `atmos()`；three 内置受光材质用 `patchMaterial()`（只支持 Standard / Physical）。禁止 `smoothstep` 的 edge0 ≥ edge1（GLSL 未定义）。需要线性过滤或混合的浮点纹理一律 HalfFloat。
8. 性能预算（iPad 中档，60fps 目标、30fps 底线）：绘制 ≤ 300，三角形 ≤ 110 万。分模块配额（绘制 / 万三角）：海 3/12、天 4/1、地形 12/20、植被礁石 50/20、港口地标 45/8、船与人 25/5、主鱼 8/3、鱼群与海上活物 10/5、特效 30/2、阴影 60/14；天物场景可占用植被、港口与鱼群的份额。`shot.mjs` 会打印实际值，可用 `--max=` 卡住。阴影只投船、人、主鱼和 250 米内的岛。片元循环步数写成 `#define` 受画质控制。大量重复物用 InstancedMesh / BatchedMesh。避免每帧 new 对象。
   渲染模块交付必须附一张 `&caps=ipad` 截图（模拟没有 32 位浮点过滤 / 混合）。
   Worker 只能写 `import W from './x.worker?worker&inline'`，AudioWorklet 用 Blob URL，两者都要有主线程分片的退路（产物是单个 HTML，要能在 `file://` 下跑）。
9. **玩家看得见的字一律英文源文**，走多语言（见下「多语言」）；注释与文档用中文。代码紧凑，注释只写「为什么」。单文件不超过约 900 行，超了就拆。
10. 不向控制台打印常规日志。着色器编译警告视为错误。
11. 不运行 git 命令（提交由主控统一做）。不启动常驻的开发服务器；截图一律用 `tools/shot.mjs`（自带互斥锁）。临时文件放 `.shots/`（已忽略）。

12. 音乐接口：`AudioApi.bands()` 四频段 → `U.uBeat`。发光物跟拍引用它，幅度按 ART §1 第 5 条收着。

## 多语言

`src/i18n/index.ts`。英文写在源码里就是词典键。界面与动态句子用 T`Damage +${n}%`、固定句 `t('New Game')`、带数量 `P(n, '{0} link', '{0} links')`、一词多义 `t('Line|~hp')`（显示时截掉语境）。数据表（species、quests、gear…）直接写普通英文字符串，字段名在 `TEXT_KEYS` 里就会被自动替换；不在里面的字段要么加进去，要么用 `t()` 包住。`main.ts` 第一行引入 `i18n/boot`（同步装词典），所以模块顶层常量里也能直接 `t()`。不要拼接句子碎片，不要写死复数，不要用 `n === 1 ? …`。文字里的图标写 `{reel}` 这类占位。`npx tsx tools/cjk.ts [路径]` 查还剩多少中文，`src/` 下最终必须为 0。

## 每个模块都要交付

- 代码 + `tests/<模块>.test.ts`（逻辑模块）或 `dev/<模块>.html/.ts`（渲染模块，支持 URL 参数切换各种情形）。
- 逻辑模块：`npx vitest run tests/<模块>.test.ts` 通过。
- 渲染模块：**自己截图、自己看图、自己改**，直到放在商业独立游戏里不丢人。至少反复 4 轮，每轮写下最难看的三处再改。
- `npx tsc --noEmit 2>&1 | grep <自己的路径>` 无错误（别人同时在改，不管他们的）。

## 搏鱼数据流

```ts
acc = Math.min(acc + dt, 0.1); let n = 0;
while (acc >= STEP) { copyView(prev, sim.state); sim.step(n++ ? { ...inp, strike: false, skill: 0 } : inp); acc -= STEP; }
if (n) latch.clear();                       // 一步都没跑到时，把「顿」「技」留到下一帧
lerpView(prev, sim.state, acc / STEP, view); // sim/fight/view.ts，120Hz 屏不抖
const ev = sim.drain();                      // 本帧所有步之后只取一次
ui.fight(view, ev, pts, dt); for (const e of ev) { audio.fight(e, sim.state); fx…; }
engine.render(dt * sim.state.timeScale);     // 海、天、鱼、特效用缩放后的 dt；界面、镜头阻尼、音频用真实 dt
// 结束：sim.result() → progress.addCatch(result) → 起鱼卡片；船位置用 sail.place(state.boat) 交还
```
模拟是唯一真相；表现层只读 `state`，不反写。慢动作由模拟内部处理，外层不缩放步数。`FightModule` 是天物与剧情战的扩展点。

## 一帧的次序

`engine.time === U.uTime === FrameInfo.t`，唯一时钟。

| 阶段 | order | 内容 |
|---|---|---|
| pre | -1000 | 游戏层：输入 → 模拟 → env → sky.update → ocean.update（CPU 浪）→ land / boat / fish / fx / giant 更新 → 导演镜头 |
| — | | 引擎：更新矩阵，把相机、灯、阴影写入 U |
| pre | 0 / 6 / 10 / 20 | FFT / 水下特效换图层 / 波纹·白沫·冰面场 / 地形自遮挡（算太阳） |
| pre | 30 / 35 / 40 | 低分辨率云 / 调色与雾的渐变 / 环境贴图 |
| 绘制 | | 不透明 → 拷贝 → 水面 → 特效 |
| post | 10 / 11 | 水下与分水镜（海）/ 水下特效合回画面（特效） |
| post | 20 / 20.5 | 贴水低雾 / 日光柱（天） |
| post | 25 / 30 / 90 | 景深（天）/ 镜头水珠（特效）/ 泛光（天） |
| 末道 | | 引擎的 `final`：曝光、调色、暗角、信箱边、闪光（只走这里，限流也在这里） |

小数是后来插进去的，别为了好看改成整数。

## 画质 `Quality`

四档的数在 `render/shared.ts` 的 `QUALITY`，字段这里只说管什么。新增开销先想好 low 与 mid 怎么省，再写 high。

| 字段 | 管什么 |
|---|---|
| `pixelRatio upscale taa` | 输出像素比上限；内部分辨率与输出之比；时间性抗锯齿兼上采样，关掉用 FXAA |
| `shadow shadowFar pcss` | 阴影图边长（0 关）；远近各级的 [半径, 几帧一次]；有没有贴身级与半影 |
| `ao planar ssr godrays caustics` | 屏幕空间遮蔽；平面反射除数（0 不做）；水面反射步数；体积光；焦散 |
| `fft cascades oceanGrid` | 海浪 FFT 边长、级联数、海面网格密度 |
| `clouds` | 0 二维，1 低分辨率体积云，2 高 |
| `bloom` | 泛光 |
| `flora terrain fx` | 植被密度、地形网格、粒子的倍率 |
| `lights` | 同时起作用的局部灯数，场景里可以登记任意多盏 |

## 模块归属与导出入口

| 模块 | 目录 / 文件 | 导出 |
|---|---|---|
| 海 | `render/ocean/*` | `createOcean(engine): OceanApi` |
| 天、引擎内部、后期 | `render/sky/*`、`render/post/*`、`render/engine.ts`、`render/shared.ts` 的实现 | `createSky(engine): SkyApi` |
| 陆·地形 | `world/terrain.ts`（纯逻辑）、`render/land/{index,terrain,seabed}*.ts` | `buildField(region, flags): HeightField`、`buildLand(engine, region, flags, onProgress?): Promise<LandApi>` |
| 陆·部件 | `render/land/parts/*` | `buildFlora buildHarbor buildLandmark buildRocks` |
| 鱼 | `render/fish/*` | `createFish`、`createSchool(sp, n, radius, seed)`、`portrait` |
| 船 | `render/boat/*` | `createBoat(engine, shipId): BoatApi` |
| 特效 | `render/fx/*` | `createFx(engine): FxApi` |
| 音频 | `audio/*` | `createAudio(): AudioApi` |
| 搏鱼 | `sim/fight/*`、`data/{moves,statuses}.ts` 数值 | `createFight(setup): FightSimApi`、`bot(level, seed): (s, ctx) => FightInput`、`makeFish(sp, rng, { region, len?, big?, gold? }): FishInstance`、`copyView lerpView` |
| 构筑 | `sim/build/*`、`data/{schools/*,gear,baits,songs,bonds}.ts`、`tools/balance.ts` | `compileLoadout`、`registry`、`defaultPreset()`、`samplePreset(school, level)` |
| 世界 | `world/{env,sail,ride,ecology,life}.ts` | `createEnv(region, seed)`、`createSail(shipId)`、`rideWaves`、`createEcology()`、`createLife(region, seed)` |
| 成长 | `sim/progress/*`、`data/{home,shop,unlocks}.ts`、`tools/playtime.ts` | `createProgress(save?): Progress`、`newSave()`、存档读写 |
| 鱼种内容 | `data/species/*`、`data/souls/*` | 见 `data/species/index.ts` |
| 剧情任务 | `data/quests/*`、`data/npcs.ts` | `QUESTS NPCS BOTTLES` |
| 远航 | `sim/expedition/*`、`data/boons.ts` | `createExpedition(...)` |
| 天物 | `sim/giants/*`、`render/giants/*` | `giantModule(id): FightModule`、`createGiantView(id, deps)` |
| 界面 | `ui/*` | `createUi(root, progress, audio): UiApi` |
| 主循环 | `game/*`、`index.html`、`src/main.ts` | — |

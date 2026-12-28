# 金库快搬 — 设计与模块契约

一句话：**70 年代劫匪片海报 × 玩具模型质感**的 3D 增量游戏。倒车撞开银行大门、柜员按下警报 → 在安保赶到前用不同手法把最值钱的东西搬上面包车 → 在"再贪一把"和"现在就走"之间做决定 → 开车甩开警察 → 数钱、升级、挑战更大的银行。

单局约 80 秒搬运 + 60~80 秒撤离。面向桌面键鼠与手机触屏（竖屏、横屏都要能玩），界面文案全部简体中文。

## 0. 技术与约定

- three r188 + 原生 ES 模块 + vite，**不加任何新依赖**，没有外部素材：模型、贴图（canvas 绘制）、音效全部程序生成。最终打成单个 html 放在沙箱 iframe 里跑（禁用 alert/confirm/外链资源）。
- 单位米。人高约 1.7。Y 向上；**模型默认朝 +Z**，`rotation.y = yaw` 时前方 = `(sin yaw, 0, cos yaw)`。所有模型原点在底部中心。
- 俯视关卡：屏幕上方 = −Z，右 = +X。`input.move.y = +1` 表示朝屏幕上方（−Z）。
- 逻辑与渲染分离：场景 `update(dt, rawDt)` 只推进逻辑和对象位姿，**不得调用 renderer**，不得依赖 setTimeout/rAF 推进玩法（用 dt 计时），这样 `__vr.fast(秒)` 能无渲染快进测试。纯 DOM 动画可以用 CSS。
- 每帧避免分配：循环里复用临时向量，重复物体用 InstancedMesh，飘字节流。目标：手机中画质 60fps；单场景 draw call < 250。
- 场景反复进入：`enter()` 要能多次调用；`exit()` 用 `disposeTree` 释放。共享材质/几何体标 `userData.shared = true`。
- 随机用 `makeRng(seed)`；数值一律来自 `run.stats`（见 `State.stats()`）和 `data/config.js`，玩法里不要硬编码会被升级影响的数。
- 光照统一从 `setupLight(scene, engine, opts)` 起步。`engine.bloom` 阈值 1.05：只有 emissiveIntensity > 1 的东西会发光。带纹理/颜色的普通表面不要过曝。
- 注释用中文，代码清爽，模块不超过约 900 行，超过就拆。

### 视觉
色板（CSS 变量同名，见 `style.css`）：青绿 `#14504f/#1f6f6b`、奶油 `#f8edd2`、纸 `#fff8e6`、墨 `#2a1d1a`、朱红 `#ef4a2a`、金 `#ffc23d`、钞票绿 `#5fae6b/#3f8f55`。每家银行有自己的 `pal`。
避免：深蓝/黑底配霓虹、紫色渐变、表情符号当图标、默认系统字体感。图标用内联 SVG 或 CSS 图形。
字体：标题 `--display`，正文 `--body`，数字 `--num`（class `num`）。界面字号不小于 13px，触控目标不小于 44px。
形体语言：厚实圆润、大头小身、倒角明显、纯色大块面，一眼认得出。金子必须闪。

### 运行时 API（已实现，直接用）
```
ctx = { game, engine, input, ui, audio, state, debug }
场景类：constructor(ctx); async enter(params); update(dt, rawDt); exit(); 属性 scene, camera
game.startHeist(bankId) / game.finishHeist(run) / game.finishEscape(run) / game.go(name, params) / game.timeScale(慢动作)
engine.shake(0..1) / engine.project(vec3,camera) / engine.portrait(竖屏≥1，相机拉远倍率) / engine.quality / engine.bloom / engine.env / engine.cfg.shadow
input.move{x,y} input.run input.btn('action'|'throw'|'tool'|'pause') → {down,pressed,released,held}
input.setLayout('heist'|'escape'|null, {action,throw,tool}) / input.setLabel(name,text|null) / input.touch / KEYCAP / MOUSECAP
  桌面：左键 = action、右键 = throw。触屏：摇杆推满是走，拖出虚线外圈才是跑
  有弹窗、暂停、转场时按键不进游戏（input.blocked）；恢复时自动接回仍按着的方向键和手指
ui.hud(场景 HUD 挂这里) ui.toast ui.float ui.floatAt ui.banner ui.modal ui.screen
screen（core/screen.js，可独立拷走）：防页面放大 + 全屏。screen.toggle() / .can / .on / .app；量尺寸一律用 boxOf(el)、pointOf(e)，不要直接用 getBoundingClientRect / clientX（页面被放大时 #game 带反向变换）
往现有元素里换内容用 fill(el, ...kids)，不要把数组或 null 交给原生 replaceChildren（会印成乱码）
audio.setBusy(行动中？) 素材在 audio/worker.js 后台合成；Worker 不可用时退回主线程，行动中让路
state.canPersist 能不能真的写入本地存档（沙箱 iframe 里常常不能，界面要如实说明）
场景可选：views() 给着色器预编译用的额外镜头；canPause=false 时不许暂停（结局演出）
```
`run` 对象字段见 `State.createRun()`，单件价值用 `state.lootValue(type, run, quality)`。

### 测试方法
`tools/drive.mjs` 的 `launch()`。URL 参数：`debug`（跳过转场动画）、`fresh`（不读档）、`q=low|mid|high`、`noloop`（不自动跑循环，用 `__vr.fast()` 推进）、`scene=heist&bank=N&seed=N`（调试时跳过破门演出，`intro=1` 强制演全套、`intro=short` 演短的）、`scene=escape&bank=N`、`scene=hub&mode=title|hub`。
`__vr.input.bot = {move:{x,y}, run, action, throw, tool}` 可模拟操作。软件渲染很慢：逻辑验证用 `fast()`，只在需要看画面时 `shot()`。每个脚本控制在 1 分钟内，机器只有 4 核且多人共用，**不要同时开多个浏览器**。测试脚本放 `tools/`，临时脚本放 scratchpad。截图存 `.shots/<模块>/`（已被 git 忽略），**务必用 Read 看截图并据此改进画面**。

## 1. 文件归属（只改自己的文件；需要别人改动时写在返回结果里）

| 模块 | 文件 |
|---|---|
| 地基（已完成） | `index.html` `style.css` `main.js` `core/*` `data/config.js` `game/state.js` `tools/drive.mjs` |
| 美术 | `art/*` |
| 金库 | `heist/*` |
| 撤离 | `escape/*` |
| 基地与界面 | `hub/*` `ui/*` |
| 音频 | `audio/*` |

## 2. 美术模块契约 `src/art/`

**开工先在几分钟内交出全部工厂函数的可用粗模**（其他模块在等），然后逐个精修。签名不可改；可以多加可选参数。返回的 Object3D 已设好 castShadow/receiveShadow。

`art/materials.js`
- `mat(color, {rough, metal, emissive, glow, flat})` 缓存共享材质；`goldMat`、`silverMat`、`glassMat`、`cashMat`、`darkMetal` 等常用材质。金属必须在 `scene.environmentIntensity≈0.32` 下仍然明亮闪耀：给材质显式设 `envMap`（通过 `initMaterials(engine)` 注入 `engine.env`）+ `envMapIntensity`，或用较低 metalness + 少量 emissive。
- `initMaterials(engine)`：由各场景构造时调用，幂等。
- `canvasTex(w,h,draw)` 工具。

`art/loot.js`
- `lootMesh(type, {bankId=0, seed=0})` → Object3D。type 为 config 里 LOOT 的键 + `'box'`。尺寸：cash 0.34×0.12×0.18；gold 0.42×0.13×0.2（梯形金条）；coin 直径约 0.55 高 0.6 的布袋、扎口、印 $；jewel 0.3 小托盘宝石；painting 1.3×1.0 画框（seed 决定画面内容：几幅风格各异的程序小画）；pallet 1.5×1.3×1.2 塑封钞票垛带木托盘；statue 高约 2.2 的金像，按 bankId 不同造型（4: 猫神，5: 金牛）；trophy 按 bankId 六种独特造型，约 0.6 大小，附带发光。bond/watch/ledger/diamond 小件 0.3 左右。
- `cashGeo` `goldGeo`（可用于 InstancedMesh 的几何体，带顶点色或配套 `cashMat`/`goldMat`）。

`art/props.js`（金库陈设，均返回 Object3D，占地尽量贴合 2m 网格）
- `cashShelf()`（空货架 1.8×0.6×1.9，三层，`userData.slots` = 48 个局部坐标 Vector3 供实例化摆放钞票）、`goldRack()`（`userData.slots` 18 个）、`coinPile()`底座、`depositWall()`（1.8 宽 2.1 高的保管箱墙，`userData.doors` = 6 个可开的门 {mesh, open(t)}）、`displayCase()`（玻璃展柜，`userData.glass`、`userData.top` 放置点、`userData.shatter()`）、`easel()`/墙面挂画位 `paintingMount()`、`pedestal()`。
- `vaultDoor()`（巨大圆形金库门，`userData.open(t)`）、`gate()`（栅栏闸门 2m 宽，`userData.open(t)`、`userData.burn(t)` 熔切光点）、`securityCam()`（`userData.head` 可转、`userData.led`）、`laserPost()`、`drillRig()`、`winchHook()`、`flashbang()`、`crate()` `plant()` `desk()` `lamp()` `sign(text,{color})` `barrier()`。

`art/characters.js`
- `createCharacter({kind, color, seed})`，kind: `'player'|'runner'|'muscle'|'smith'|'guard'|'swat'|'civ'`。返回 `{ root, anchors:{ hands, back, shoulder, head }, animate(dt, state), setBag(fill0to1), setGear(levels) }`。
  - state: `{ speed(m/s), carry:'none'|'stack'|'shoulder'|'two'|'push'|'pull', action:'none'|'grab'|'pick'|'cut'|'smash'|'throw', stun:bool, scared:bool, lean }`。走/跑步态、手臂随 carry 类型摆位、背包 fill 时鼓起、stun 头顶冒星、挥臂动作；动画全部程序化，过渡平滑。
  - 玩家：红帽兜的猫，其余全由装备等级决定（见下「升级的外形」）。跑腿=黄、大力士=大块头青绿背心、开锁匠=戴礼帽、保安=藏蓝制服大檐帽手电筒、swat=黑甲盾牌。
- `anchors.hands`：怀抱位置（叠金条底部），`shoulder`：扛袋位置。

`art/vehicles.js`
- `createVan({level=0})` → `{ root, wheels[], doors:{open(t)}, cargo: Object3D(车厢内部原点), cargoSize:{x,y,z}, setLoad(ratio), setLevel(lv, {armor,engine,nitro,tires,cargo}), animate(dt,{speed, steer, boost, brake, damage}) }`。奶油+朱红双色复古面包车，长约 5、宽 2.1、高 2.3，**后门在 −Z 端**（车头朝 +Z），后门打开时从后面能看到车厢里的货。boost 时尾部喷焰，damage 0..1 冒烟、掉漆、歪保险杠。升级会改变外观（见下「升级的外形」）。`animate` 的 steer 为正 = 向左打。
- `createPolice({kind:'car'|'suv'|'truck'})` → `{root, animate(dt,{speed,steer,siren,damage})}`，红蓝警灯闪烁（emissive）；`createTraffic(seed)` 轿车/出租/皮卡/巴士（返回 `{root, size:{x,y,z}, animate}`）；`createHeli()`（`userData.spot` 聚光锥）；`createTrain(cars)`；`createBarricade()`、`spikeStrip()`、`ramp()`、`cone()`、`barrel()`、`roadSign(text)`。

**升级的外形**
- `data/stages.js` 是唯一的一张表：每件改装 / 装备到第几级换一副样子（`STAGES`），中间每一级多了什么（`vanNote / gearNote`），累计级数到多少升一档称号、全车换涂装或全身换行头（`VAN_RANKS / GEAR_RANKS`，各五档）。建模、演出、商店文案都读它；加一级或改节点，先改表再改模型。
- 货车：`vanBody.js` 车身与占位 `plan()`、`vanMods.js` 货厢 / 装甲 / 漏油、`vanPower.js` 引擎 / 氮气 / 轮胎、`vanPaint.js` 五档配色与贴花，`van.js` 组装。车身代码要问 `plan()` 给的标志（bare、sideFree、noseFree、noScoop、beam、cab），不要自己读等级，否则车库里没变的部件无法复用，换一次要多等几十毫秒。
- 主角：`characterGear.js` 按件缓存、拼成一张蒙皮网格；`characterOutfit.js` 行头，`characterTools.js` 装备，每件固定占身上一块地方，十四件全挂满也不打架。`setGear(levels)` 换装，只重建变了的那件。
- 加长后的车尾位置用 `v.rear + S.van.van.rear`，不要写死。

`art/city.js`
- `makeCity(theme, rng)` → 供撤离用：`{ buildings: 工厂(返回可实例化/合并的几何体集合), sky(dome), palette }`。theme.time: dusk|sunset|night|dawn|rain；theme.key: suburb|downtown|market|highway|harbor|canyon。提供 `skyDome(time)`、`buildingMesh(seed, theme)`、`streetLamp()`、`tree()`、`billboard(text)`、`container()`、`crane()`、`palette(time)`→{sky top/bottom, fog, sun color/dir/intensity, hemi, road, ground}。夜景也要有色彩（暖橙、梅紫、青绿），不要死黑。

`art/fx.js`
- `class Particles`：单个 InstancedMesh/Points 池，`emit(kind, pos, n, opts)`，kind: `spark|smoke|cash|coin|glass|dust|star|fire|rain|confetti`，`update(dt)`、`object`。
- `class CashRain`：钞票漫天飞（用于庆祝/撒钱）。

## 3. 金库模块 `src/heist/heist.js` 导出 `HeistScene`

`enter({run})`。3/4 俯视跟随相机（俯角约 52°，墙做成半高剖面玩具屋，不挡视线；挡住玩家的物体淡出）。镜头随速度轻微前探，手里或包里有货、走近车尾时拉近（空手就拉开，好挑下一趟的路），安保到了以后轻微晃动。
故事线：倒车撞开大门 → 众人受惊 → 柜员拍下报警钮 → 安保在路上（倒计时）→ 安保赶到。**代码里的 `S.alarm` 指「安保已经到了」**，玩家看到的「警报」是开场那一下，两者别混。

### 地图
`heist/maps.js`：六张手工地图（1 格 2m，`rows` 只画墙、门、地面；货物、家具、人用小数格坐标精确摆，格式写在文件头）。每家只有一个空间点子：
- 0 街角信用社：一道长柜台把大厅切成左近右远两条路。
- 1 城市储蓄银行：回字形柜台岛，要么绕岛走，要么从办公区的员工门抄近路。
- 2 珠宝交易行：展墙逼着走之字，激光门洞是捷径；金库有前后两个门。
- 3 中央商业银行：中轴宽道推得动钞票垛但有巡逻，两侧员工窄道绕角落房间。
- 4 皇家博物馆：大厅、画廊、巨像厅、宝库连成一整圈参观路线。
- 5 联邦黄金储备库：环形走廊包着中央金库，垛房和像房北面是闸门，南面安检门只容人过。

摆放规则（`npm test` 里的布局体检会拦）：每间金库至少两条不重合的路；货按 3.5m 聚成堆，至少 6 堆、单堆不超过三成；大厅外最空的圆半径 ≤ 2.8m；必经的路净宽 ≥ 1.6m，钞票垛和巨像从原位到车尾一路推得动；货、按钮、窄道不放在高 1.9m 的东西北侧（会被挡住 1.5m）。近处放小而快的（钱箱、现金车、钱袋），好货放深处或有人看着的地方。
`heist/plan.js` 把 `loot` / `props` 算成位置、朝向、靠墙与碰撞盒（不依赖 three，体检和收益估算也用它）；`level.js` 只管按结果建模。改完地图跑 `node tools/layout.mjs [关卡]`：逐条列出不合格的地方，约 1 秒。
碰撞：圆 vs AABB / 圆，滑墙顺滑，不卡角。寻路 `grid.js`：0.5m 网格，按半径各建一份，停着的钞票垛和巨像也算障碍；`path / distField / steer` 给队员、保安、绞盘和机器人共用。保安追人卡住 1.1 秒以上会穿过挡路的重货。
中档以上的影子由替身方块投（`level.js` 的 `SHADE`、`walls.js`、金库门），新增方正的大家具时顺手加一行。

### 核心节奏
1. **破门演出**（`breakin.js` 导演，`phase='intro'`，倒计时不走）：第一次来这家银行演全套（约 5.7 秒：平静的大厅 → 面包车倒着撞开大门 → 主角飞踹进来喊话、众人受惊 → 柜员拍下报警钮 → 「警报已发出，安保 N 秒后赶到」飞进倒计时），以后演短的（约 2.7 秒，没有喊话镜头，台词在交还操作的那一刻冒出来）；0.35 秒后任意键 / 点屏幕跳过。看过没看过存 `state.d.seen['bk'+bankId]`。每个镜头和动作都由时间直接算出，快进、掉帧、暂停都落在同一处。`debug` 下不演，`intro=1` 强制全套，`intro=short` 强制短的。
   - `door.js` 正门：装在 `grid.front` 的门洞里，按银行换样式；撞开后门扇、门楣、玻璃碴躺在两侧，不参与碰撞，落点避开货和走道。
   - `people.js` 人：读 `maps.js` 的 `people: [{role:'teller'|'clerk'|'guest', at:[cx,cz], face:'N|E|S|W', hide:[cx,cz]}]` 与 `alarm: [cx,cz,朝向]`（0 = 柜员站在南侧）。低档 4 人，极致 7 人；没有碰撞，之后蹲在 hide 处发抖、探头，听到响动会一缩，主角走到跟前会往旁边让一步。外形和姿势在 `art/characterCivs.js`。
2. **倒计时**（`run.time` 秒）= 安保到达时间，HUD 顶部最大的数字。所有"噪音"都从倒计时里扣秒（× `stats.noise`），飘字 `-3秒 金条塌了`。≤15 秒变红、心跳声、音乐加压。数字下面有一辆巡逻车沿小路往银行开，开到就是安保到；剩 30 / 15 秒对讲机插话，最后 26 秒警笛由远及近，最后 12 秒正门和安保门外闪红蓝灯。
3. 归零（安保赶到，`S.alarm=true`）：红灯旋转、大门撞开、保安冲进来，横幅"安保到了！"。之后每 `12*waveGap` 秒一波增援（更多/更快，后期 swat）。**每多留 15 秒 +1 通缉星（上限 5）**；同时"贪婪倍率"：安保到了以后装车的每件价值 +20%，每 15 秒再 +10%（上限 +60%），HUD 明确显示，诱惑玩家多留。
4. 任何时候走到驾驶座旁按住动作键 0.6 秒上车离开（安保到没到都可以；车厢为空时提示）。空车开走记 `run.empty`：直接回基地，不算成功也不算失败，情报和悬赏保留。队员手里的货按正常装车规则带走。离开时关门→车轮冒烟驶出的 1.5 秒过场 → `game.finishHeist(run)`。
5. 被保安抓住：手里/背包里的东西散落（可再捡，保安会没收一部分），硬直后有 2 秒无敌；用掉一次挣脱机会（`stats.hearts`）；没有机会了 → 被捕：`run.busted=true`，慢动作 + 横幅，`finishHeist`。被捕时已装车的货按保险比例保住（settle 已处理）。

### 八种搬法（每种手感必须真的不同，这是本作的灵魂）
动作键 = 就近的可交互物，头顶显示提示气泡（键帽 + 动词 + 价值）。优先级清晰，不误触。
- **扫钞 bag**：按住，钞票沿抛物线一捆捆飞进背包，速率从 grabRate 起步，连扫越来越快（comboRate），音高逐次升高；背包肉眼可见变鼓；满了提示。走路可继续扫相邻货架不断连击。
- **叠金 stack**：按住，一根根落在怀里叠成塔（最多 stackMax），塔用弹簧摆模拟：加速度、急转、奔跑都会晃，HUD/塔身颜色提示危险，超过阈值从顶上塌几根（噪音扣时，掉在地上可捡）。叠得高时视觉上夸张地弯曲。塌之前有吱呀预警，玩家能靠反向移动救回来。
- **抛袋 toss**：扛起钱袋明显变慢；按住 throw 蓄力（出现抛物线预览与落点圈），松开抛出，可弹地滑行；**直接落进车厢 = 投篮**，+hoopBonus 价值、彩带、专属音效。落点圈变金 = 这一抛一定进；中间隔着墙时自动改成高抛越过去，怎么都过不去就不亮金圈。货不会飞出楼外，也不会停在够不着的缝里；砸中保安眩晕 3 秒。可以接力抛。
- **开锁 pick**：原地弹出转盘小游戏（HUD 上，手机也好按）：指针旋转，亮区按动作键命中，共 lockPins 道，每道更快、换向；失败扣时并重来当前道；成功开门弹出战利品（BOX_DROPS，luck 提升好货），按稀有度给不同庆祝，进背包（背包满则掉地上可捡）。走开即取消。保安来了也能边怕边撬。
- **破柜 glass**：按住 cutTime 秒安静切割（进度环，切完玻璃圆片被吸走）；快速点按（<0.25 秒松开）直接砸碎：立刻拿到，但噪音 −6 秒、碎玻璃飞溅。提示要让两种选项一目了然。
- **护送 fragile**：名画/镇馆之宝双手抱持，有"完好度"条：奔跑、撞墙、急转会掉完好度（×stats.fragile），影响最终价值（quality 0.3~1）；完好 ≥0.99 装车计 perfectArt 并 +10% 价值。画会挡住视线/身体宽度变大，过窄处要侧身的感觉即可。
- **推车 push**：握住钞票垛（需 hasJack，否则提示去哪买），坦克式操控 + 惯性 + 刹不住；高速撞墙掉几捆钞票并有噪音；撞到保安直接撞飞。推到车尾坡道自动装车。
- **绞盘 winch**：在车尾取钩（需 hasWinch），钢索跟着玩家走；走到巨像挂上；绞盘沿走过的路径（化简后）把巨像慢慢拖回，持续刮地声；途中随机卡住 1~2 次冒火花，玩家过去踹一脚（动作键）才继续；期间玩家可以去搬别的。

通用：重量减速 = f(携带重量) × `stats.loadSlow`；体力条控制奔跑；`throw` 键在非抛袋状态下 = 放下手里的东西。靠近车厢尾部自动连珠卸货，货物飞进车厢并**真的在车厢里堆起来**，飘字 + 车内总额滚动上涨。
**车厢载重** `vanCap`：HUD 显示载重条；满了以后，**整批**比较价值密度：换完净赚才把最不值钱的货踢下车（飘字写明换下什么、净赚多少），否则拒收并提示"车厢满了，拿更值钱的"。
同类多数量掉落物靠近自动捡（钞票捆等小件）。`run.handled/count/boxes/hoops/bestStack/perfectArt/clear/overstay/stars/loadRatio` 都要正确填写（handled 按件数、装车时计；clear = 已装车货物原价 / 全图总价值，不含贪婪倍率等加成）。

### 安保与机关
- 摄像头：扇形扫描光锥（投在地上），被照到时倒计时 ×3 速度流逝并有明显提示；camOff 比例的时间失灵；情报 noCams 全关。
- 激光：周期开关/移动的红色光束，触碰 −5 秒并有音效。
- 巡逻保安（警报前）：沿路点巡逻，手电光锥；看见玩家 → 头顶"！" → 追 6 秒，抓到同上；可用闪光弹、钱袋、推车放倒。
- 闸门：走近按动作键架钻机，自动熔切 drillTime 秒后打开（期间可以去干别的）。
- 闪光弹 tool 键：半径 6m 眩晕 4 秒，白闪。
- 保安 AI：BFS + 直线追击，不穿墙，不重叠；玩家上车区附近不要无解堵门。追捕要紧张但公平：玩家空手奔跑快于保安，抱重物慢于保安。

### 队员 `heist/crew.js`
`stats.crew.{runner,muscle,smith}` >0 时出场，参数以 config 里 eff 文案为准。自动寻路取货、搬回、卸货（同样计入 cargo，但 handled 不计熟练度），不抢玩家正在交互的目标，警报后仍干活，被保安追会抱头蹲下几秒。身上能看到搬的东西。

### HUD `heist/hud.js + heist.css`
顶部中：巨大倒计时；左上：通缉星、挣脱次数、悬赏进度；右上：车内总额（滚动）、载重条、贪婪倍率；底部中：当前手持物状态（背包格数/金塔晃动条/完好度）、体力条。竖屏下重排不重叠；触屏时避开摇杆与按钮。装卸区不在屏幕内时，屏幕边缘有指向面包车的箭头与距离。
新手引导：第一家银行首次行动时，用分步提示（跟着目标箭头：扫钞 → 装车 → 试试金条 → 试试抛袋 → 上车走人），存 `state.d.seen`，每步完成有打勾反馈，不打断操作。每完成一步就存档；空车离开或被捕后，下一局从没学会的那步接着教，带着货开走才算学完。警报响后引导改成"快上车"。其他银行首次遇到新搬法时弹一次非模态小卡片讲解。

## 4. 撤离模块 `src/escape/escape.js` 导出 `EscapeScene`

`enter({run})`。追车，尾随视角，低机位、大 FOV，随速度拉伸，竖屏拉远。**逻辑坐标系 (s, x, y)**：s 沿路前进距离，x 横向偏移，y 高度；用曲线函数把 (s,x) 映射到世界（路有弯道和起伏，弯道给横向离心力）。全部碰撞在 (s,x) 空间做，稳定简单。
- **车是实心的**：凡是挡路的（面包车、车流、横穿车、警车、残骸、路障）都用 `hull.js` 的同一种有向盒，横过来、翻过来盒子跟着转，别处不要自己拿半宽半长算。`solids.js` 按 s 排成一列，跟车、变道、找空当只问邻居，每步最后统一分开重叠并算后果。横穿的大车提前露面，两头的车会停下让路。改完跑 `node tools/overlap.mjs` 看还有谁叠着。
- 自动油门；左右转向；上/下 = 加速/刹车；空格(throw) = 氮气；E(action) = 撒钱；Q(tool) = 漏油。触屏：摇杆横向转向。
- 载重比 `run.loadRatio` 降低加速/极速/转向（`stats.loadPenalty`），让"装太多"在这里付出代价。车厢里看得到货，被撞会真的飞出来。
- 路线 = `run.bank.route`：{length, finale, time, key}，长度 1500~2800m，时长约 55~80 秒。进度条 + 距离安全屋。每条路线用不同的街景、路宽、障碍组合，难度随 bankId/星级/安保等级上升，**第 1 关要让新手稳过但刺激**：首次撤离伤害减半、侧撞推迟到三条提示播完、同时只有 1 辆警车贴身（连续 4 秒不操作恢复全额伤害）。各家受伤倍率在 `config.ESCAPE`。
- 内容按"段落"编排，有张有弛：开场甩尾冲出 → 车流穿梭 → 警车追上来 → 路障/钉刺带/施工坡道飞跃 → 直升机探照灯段（被照住会引来更多警车 + 空投钉刺）→ 隧道/窄巷 → 终局。
- 警车 AI：从后方追上，左右夹击侧撞，前方堵截；数量与种类随星级；会被路障、车流、漏油、撒钱、反撞搞翻，翻车要夸张（飞起翻滚、爆炸火球、慢动作一瞬、奖励飘字）。
- **撒钱**：扔掉当前赃款约 4%（优先最便宜的货），钞票漫天，路人和车涌上来，身后警车被挡住/减速 4 秒。冷却 3 秒。
- **擦车**：高速贴近车流而不撞 → "擦车 +$"、氮气回充（×nitroGain）、连击。`run.nearMiss++`，`run.nearCash += 约 0.6% 车货价值 × nearBonus`。
- 氮气：FOV 拉伸、速度线、音调上扬、可撞飞小车。
- 受撞：扣车体耐久（armorHP、hitMult），掉货（从 cargo 里移除实际物品并累加 `run.lost`？**不移除 cargo，只累加 `run.lost` 价值**，视觉上飞出钞票/金条），屏震。耐久归零 → 被捕：慢动作翻车，`run.escaped=false`。不要一撞就死；撞墙是擦碰减速，不是立即失败。
- 被警车逼停（低速且被 2 辆以上贴住约 3 秒）→ 被捕，有挣脱机会（狂按氮气/撒钱）。
- 终局：`train` = 与火车抢道口（提前显示火车与倒计时，加速抢过去把警察挡在另一侧；慢了就要急转走便道、损失一部分）；`bridge` = 吊桥升起，需要速度达标（HUD 显示"需要 xx km/h"，不够可狂撒钱减重/开氮气），慢动作飞跃，落地火花，警车掉进河里；`none` = 冲进自家车库卷帘门，警车在门外急刹。成功设 `run.jumped/beatTrain`。
- 结束：`run.escaped=true; run.armorLeft=剩余比例; game.finishEscape(run)`。冲线后有 1.5~2 秒庆祝镜头。
- HUD `escape/hud.js + escape.css`：速度、进度、车体耐久、氮气罐、赃款剩余（掉钱时变红跳动）、通缉星、撒钱/漏油次数冷却。首次撤离有简短操作提示。

## 5. 基地与界面 `src/hub/hub.js` 导出 `HubScene`

`enter({mode, summary, offline})`，mode: `title` 标题画面 | `hub` 基地 | `result` 结算（看完进入 hub）。
- 3D 背景：城郊废旧车库改的安全屋。面包车停在中间的转盘上（外观随改装变化），旁边**一堆现金/金条随 `d.cash` 数量级长大**，奖杯架摆放已收集的镇馆之宝，墙上有目标银行的照片板与红线，队员雇佣后在场景里晃悠。镜头随标签页平滑推到不同角落。
- 标题画面：像一张劫匪片海报：大字"金库快搬"，3D 场景构图讲究，按钮"开始行动"（有存档时"继续"），操作简介。整页首屏必须惊艳。
- 基地 UI：顶部栏（现金、每秒收入、等级/经验条、技能点、设置）；标签：**行动**（六家银行卡片：未解锁显示价格、情报、悬赏、安保等级 −/+、预计收益、通缉星、出发按钮）、**装备**、**车库**、**技能**（天赋三系 + 八种搬法熟练度）、**团队**、**生意**（被动收入，支持 ×1/×10/最大）、**收藏**（镇馆之宝、成就、统计）、**传奇**（攻破第六家银行后开放，转生）。买得起时标签有红点。桌面：侧边面板 + 右侧露出 3D；手机：底部标签栏 + 上半露出 3D。
- 每个升级项：名称、说明、当前效果 → 下一级效果、价格、等级进度；买不起灰显但能看清还差多少；购买有音效、数字弹跳，3D 里当场装上：`vanShow.js` 把货车转到那一面、零件飞上去砸稳再试一试，`gearShow.js` 让主角在展台上换装；小级别各有自己的取景，换样子动静更大，升称号整车 / 全身重来一遍并挂横幅。连着点会合并，绝不挡着继续买。两场演出共用的横幅和「下一个新样」提示在 `showKit.js`。
- 未上架（`!state.isListed`）的升级显示为"攻下 XX 银行后上架"的剪影，给期待感。
- 结算：赃款逐类清点（数字滚动 + 点钞声），撤离损失、通缉加成、擦车奖金、悬赏；失败则显示保住的部分；经验条上涨、升级、熟练度提升、镇馆之宝大特写、成就、安保等级解锁。可点击跳过动画。结束时给出明确的下一步建议（"买得起：xxx"/"再赚 $xx 解锁 xx 银行"）。
- 设置/暂停 `hub/settings.js`：`openPause(ctx,{onresume,onquit})` 返回关闭函数；`openSettings(ctx)`。音乐/音效音量、画质（自动/低/中/高）、震动强度、存档导出/导入（文本框 + 复制按钮）、重置存档（二次确认）。暂停页附操作说明与八种搬法速查。
- 新手第一次进基地：先直接开第一单（标题 → 直接进第一家银行），回来后引导买第一件装备。

## 6. 音频模块 `src/audio/audio.js` 导出 `AudioMan`

WebAudio 全程序合成，无素材。`constructor(settings)`；`unlock()`（首次手势后创建/恢复 AudioContext，幂等；未解锁时所有调用静默）；`play(name,{vol=1,rate=1,pan=0,delay=0})`；`loop(name, level0to1, {rate})`（持续声，level=0 淡出停止；每帧调用要廉价）；`music(track, intensity0to1)`（切曲交叉淡化；intensity 平滑增减声部）；`duck(on)`；`stopLoops()`；`setVolumes()`（读 settings.music/sfx）；`update(dt)`。同名音效限流（防爆音），总线压限器。

音效名（全部要实现，质感要好，避免刺耳蜂鸣）：
- UI：`click hover buy deny tab open close levelup unlock achieve count(点钞哒哒) total(收银机) prestige`
- 金库：`cash(rate 随连击升高) gold(金条清脆碰撞) goldwobble goldfall sack throw hoop land unload(rate 递增) bagfull lockspin lockhit lockfail lockopen rare cut smash glass laser camera(被拍到) drill pickup drop bump kick winchjam hook flash grabbed breakfree guardshout alarm(一次性) doorbang tick(倒计时) heartbeat step board engineStart bust stepdone ram(面包车撞开大门) clank(门板落地) gasp(众人惊叫) stamp(盖章) screech(倒车急刹) slap(拍报警钮) radio(对讲机)`
- 撤离：`crash hit scrape nitro nearmiss throwcash oil spike explode siren(一次性) horn jump landcar trainhorn bridge policespin whoosh win lose`
- 循环：`alarm drill winch cartroll siren engine(rate=转速) nitro skid heli train wind cutting`
曲目：`title`（慵懒放克贝斯 + 口哨/颤音琴）、`hub`（轻松 lo-fi 放克）、`heist`（踮脚尖的拨弦 + 刷鼓；intensity 随倒计时推进加入贝斯、康加鼓、铜管短句；警报后全开加速）、`escape`（高速追车放克：走动贝斯、哇音吉他、军鼓、铜管刺音）、`result`（慢悠悠胜利）。70 年代劫匪片配乐气质（Lalo Schifrin 味），循环 16 小节以上不腻，可 swing。

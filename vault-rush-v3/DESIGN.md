# 撒币大盗 — 设计与模块契约

一句话：**70 年代劫匪片海报 × 玩具模型质感**。开一辆送奶车去抢银行，把今晚最值钱的那件货抱回车上，被保安一路追；钱花在破败的老街上，最后把被银行集团搬走的镇街金猫抢回来。

一单：几十秒搬货 + 抱着镇店货被追十来秒 + 55–62 秒撤离，回街两分钟以内。电脑键鼠、手柄、Steam Deck、平板、手机（竖屏、横屏）都要能玩；给玩家看的每句话中英成对。

## 0. 技术与约定

- three r188 + 原生 ES 模块 + vite，**不加任何新依赖**。模型、贴图（canvas 绘制）、音效都由程序生成；离线做好的模型压进 `src/art/gpt/`。最终打成单个 html，可能放在沙箱 iframe 里跑（禁用 alert / confirm / 外链资源）。
- 单位米。人高约 1.7。Y 向上；**模型默认朝 +Z**，`rotation.y = yaw` 时前方 = `(sin yaw, 0, cos yaw)`。所有模型原点在底部中心。
- 俯视关卡：屏幕上方 = −Z，右 = +X。`input.move.y = +1` 表示朝屏幕上方（−Z）。
- 逻辑与渲染分离：场景 `update(dt, rawDt)` 只推进逻辑和对象位姿，**不得调用 renderer**，不得依赖 setTimeout / rAF 推进玩法（用 dt 计时），这样 `__vr.fast(秒)` 能无渲染快进测试。纯 DOM 动画可以用 CSS。
- 每帧避免分配：循环里复用临时向量，重复物体进实例化或合批，飘字节流。绘制次数、三角形、显存的上限在 `tools/budget.json`，`node tools/perf.mjs --check` 判红绿。
- 场景反复进入：`enter()` 要能多次调用；离场用 `disposeTree` 释放。共享材质 / 几何体标 `userData.shared = true`。
- 银行和撤离里的随机只用 `S.rng()` / `E.rng()`（同一个种子两次进场一模一样），纯画面的粒子才许 `Math.random`，行尾写 `// 粒子`。
- 数字都在 `src/data/tune/`，玩法里不写死；会被底子影响的读 `run.stats`（`game/stats.js`）。
- `src/data/`、`src/game/` 是纯数据纯逻辑，不碰 three、不碰页面，node 能直接 import。
- 光照统一从 `setupLight(scene, engine, opts)` 起步。`engine.bloom` 阈值 1.05：只有 emissiveIntensity > 1 的东西会发光。
- 注释用中文；给玩家看的字写 `L('中', 'En')`，故意留中文的写 `Z('…')`；单文件不超过 600 行。这些由 `tools/rules.test.mjs` 和 `tools/glossary.test.mjs` 盯着。

### 视觉
色板（CSS 变量同名，见 `style.css`）：青绿 `#14504f/#1f6f6b`、奶油 `#f8edd2`、纸 `#fff8e6`、墨 `#2a1d1a`、朱红 `#ef4a2a`、金 `#ffc23d`、钞票绿 `#5fae6b/#3f8f55`。每家银行有自己的 `pal`。
避免：深蓝/黑底配霓虹、紫色渐变、表情符号当图标、默认系统字体感。图标用内联 SVG 或 CSS 图形。
字体：标题 `--display`，正文 `--body`，数字 `--num`（class `num`）。界面字号不小于 13px，触控目标不小于 44px。
形体语言：厚实圆润、大头小身、倒角明显、纯色大块面，一眼认得出。金子必须闪。

### 运行时 API
```
ctx = { game, engine, input, ui, audio, state, debug }
场景类：constructor(ctx); async enter(params); update(dt, rawDt); exit(); quit() 暂停页退出这一单; 属性 scene, camera；static keep(engine) 为真 = 离开时留在显存里（老街）
game.startRun(card, opt) 出发 / finishHeist(run) / finishEscape(run) / go('street'|'heist'|'escape', params) / prefetch(名字, 地点) 先取代码、先合成声音 / ask({title,text,yes,no}) / timeScale
engine.shake(0..1) / engine.project(vec3,camera) / engine.portrait(竖屏≥1，相机拉远倍率) / engine.shot(scene,camera,w,h) 拍一张画布 / engine.tier / engine.bloom / engine.env / engine.cfg
input.move{x,y} input.run input.look 推镜头 input.btn('action'|'throw'|'tool'|'tool2'|'pause') → {down,pressed,released,held}
input.setLayout('heist'|'escape'|null, {action,throw,tool,tool2}) / setLabel(名字, 字|null, 图标id) / input.touch
  按键图标：key('action')、keyed(L('按住 {action} …','Hold {action} …'))（core/keys.js），换设备时自己重画。触屏：摇杆推满是走，拖出虚线外圈才是跑
  有弹窗、暂停、转场时按键不进游戏（input.blocked）；恢复时自动接回仍按着的方向键和手指
focus（core/focus.js）：页面用 focus.scope(el, { … }) 登记，返回关闭函数；键盘方向键、手柄、Tab 走同一套
ui.hud(场景 HUD 挂这里) ui.toast ui.float ui.floatAt ui.banner ui.modal ui.screen ui.wipe
screen（core/screen.js）：防页面放大 + 全屏。量尺寸一律用 boxOf(el)、pointOf(e)，不要直接用 getBoundingClientRect / clientX（页面被放大时 #game 带反向变换）
往现有元素里换内容用 fill(el, ...kids)，不要把数组或 null 交给原生 replaceChildren（会印成乱码）
state.d 存档；state.depart(run) 记“出门了”；settle(run) 结算；buy(what)；cameHome() 回家那段演完；canPersist 能不能真的写入（沙箱 iframe 里常常不能，界面要如实说）
```
`run`（这一单从出发到结算的全部事实）由 `game/run.js` 的 `createRun(save, card, opt)` 造，字段见文件头。钱只走 `game/price.js`，结算只走 `game/settle.js`。

### 加东西不用改公共名单
| 加什么 | 放哪 |
|---|---|
| 银行里的规矩、道具、突发、老物件 | `src/heist/mods/{place,kit,skill,night,relic,coach}/*.js`，默认导出 class，写钩子（总表在 `src/heist/mods.js` 文件头） |
| 撤离里的 | `src/escape/mods/{road,night,big}/*.js`（总表在 `src/escape/mods.js`） |
| 音效、循环声、曲子 | `src/audio/sfx{Kit,Street,Story,Relic,Special}.js`、`src/audio/tracks/*.js` |
| 图标、词表 | `src/ui/icons/*.js`、`tools/glossary/*.json` |
| 店面、广场摆设、街上的演出 | `src/street/{shops,decor,show}/` |
| 要扫的页面、要量的画面、机器人的活 | `tools/pages/*.js`、`tools/scenes/*.js`、`tools/bots/*.js` |

公共文件里永远不出现道具名、地点名、老物件名。没做完的东西写在 `src/data/ready.js`：在名单里的玩家看不到；删一行，`xref.test` 就会查它的插件、店、演出在不在。

### 测试方法
`tools/drive.mjs` 的 `launch()`。URL 参数：`debug`（跳过转场动画）、`fresh`（不读档）、`q=low|mid|high|ultra`、`lang=zh|en`、`noloop`（不自动跑循环，用 `__vr.fast()` 推进）、`norender`；`scene=heist|escape` 直接进一单，配 `place=corner`、`ch`、`tier`、`seed`、`gear`、`kit`、`night`、`plan={json}`；`mode=title`。页面里用 `__vr.start({ place, ch, seed, gear, kit, plan, first })`。
`__vr.input.bot = {move:{x,y}, run, action, throw, tool, tool2}` 模拟操作；`launch({ pad:'xbox'|'ps'|'deck' })` 插一只假手柄。机器人的公用身体在 `tools/bots/core.js`，教它一件新活就 `register(名字, { tasks, react })`，用 `__bots.run({ skill, only, leave })` 跑。
软件渲染很慢：逻辑验证用 `fast()`，只在需要看画面时 `shot()`。浏览器同一时刻最多开一个，计时的测试单独跑。临时脚本放 scratchpad，截图存 `.shots/`（已被 git 忽略）。

## 1. 目录

| 目录 | 管什么 |
|---|---|
| `src/main.js` | 启动、转场、一单的分流、零号金库三幕、切后台和显卡丢失 |
| `src/core/` | 引擎、输入、焦点、按键图标、偏好、平台（桌面壳）、插件机 `mods.js`、倍率 `mult.js` |
| `src/data/` `src/data/tune/` | 地点、货、道具、店、章节、人物的表；所有平衡数字 |
| `src/game/` | 存档、发牌、今晚的卡、价钱、结算、剧情次序：纯函数，`State` 只是壳 |
| `src/heist/` `src/escape/` `src/street/` | 三个场景 |
| `src/hub/` | 只剩车库内景（`garage*.js` 一族）在用；其余是第二版的旧页面，等老街收工删 |
| `src/art/` `src/audio/` `src/ui/` | 美术、声音、共用界面 |

## 2. 美术模块契约 `src/art/`

签名不可改；可以多加可选参数。返回的 Object3D 已设好 castShadow / receiveShadow。

`art/materials.js`
- `mat(color, {rough, metal, emissive, glow, flat})` 缓存共享材质；`goldMat`、`silverMat`、`glassMat`、`cashMat`、`darkMetal` 等常用材质。金属必须在 `scene.environmentIntensity≈0.32` 下仍然明亮闪耀：给材质显式设 `envMap`（通过 `initMaterials(engine)` 注入 `engine.env`）+ `envMapIntensity`，或用较低 metalness + 少量 emissive。
- `initMaterials(engine)`：由各场景构造时调用，幂等。
- `canvasTex(w,h,draw)` 工具。

`art/loot.js`
- `lootMesh(type, {skin=0, seed=0})` → Object3D。type 为 data/loot.js 里 LOOT 的键 + `'box'`；`skin` 是地点表里的 0–5。尺寸：cash 0.34×0.12×0.18；gold 0.42×0.13×0.2（梯形金条）；coin 直径约 0.55 高 0.6 的布袋、扎口、印 $；jewel 0.3 小托盘宝石；painting 1.3×1.0 画框（seed 决定画面内容：几幅风格各异的程序小画）；pallet 1.5×1.3×1.2 塑封钞票垛带木托盘；statue 高约 2.2 的金像，按 skin 不同造型（4: 猫神，5: 金牛）；trophy 按 skin 六种独特造型，约 0.6 大小，附带发光。bond/watch/ledger/diamond 小件 0.3 左右。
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
- 货车：`vanBody.js` 车身与占位 `plan()`、`vanMods.js` 货厢 / 装甲、`vanPower.js` 引擎 / 氮气 / 轮胎、`vanPaint.js` 五档配色与贴花，`van.js` 组装。车身代码要问 `plan()` 给的标志（bare、sideFree、noseFree、noScoop、beam、cab），不要自己读等级，否则车库里没变的部件无法复用，换一次要多等几十毫秒。
- 主角：`characterGear.js` 按件缓存、拼成一张蒙皮网格；`characterOutfit.js` 行头，`characterTools.js` 装备，每件固定占身上一块地方，十四件全挂满也不打架。`setGear(levels)` 换装，只重建变了的那件。
- 加长后的车尾位置用 `v.rear + S.van.van.rear`，不要写死。

`art/city.js`
- `makeCity(theme, rng)` → 供撤离用：`{ buildings: 工厂(返回可实例化/合并的几何体集合), sky(dome), palette }`。theme.time: dusk|sunset|night|dawn|rain；theme.key: suburb|downtown|market|highway|harbor|canyon。提供 `skyDome(time)`、`buildingMesh(seed, theme)`、`streetLamp()`、`tree()`、`billboard(text)`、`container()`、`crane()`、`palette(time)`→{sky top/bottom, fog, sun color/dir/intensity, hemi, road, ground}。夜景也要有色彩（暖橙、梅紫、青绿），不要死黑。

`art/fx.js`
- `class Particles`：单个 InstancedMesh/Points 池，`emit(kind, pos, n, opts)`，kind: `spark|smoke|cash|coin|glass|dust|star|fire|rain|confetti`，`update(dt)`、`object`。
- `class CashRain`：钞票漫天飞（用于庆祝/撒钱）。

## 3. 银行 `src/heist/heist.js` 导出 `HeistScene`

`enter({run})`。3/4 俯视跟随相机（俯角约 52°，墙做成半高剖面玩具屋；挡住玩家的物体淡出）。**`S.alarm` = 铃响了、保安来了；`S.out` = 那口钟走完了**，两件事分开：抱起镇店货会提前响铃，但加价只从钟走完算。

### 地图和发牌
`data/maps/{banks,special,zero}.js`：1 格 2m，`rows` 只画墙、门、地面；`rooms` 是要盖蓝图的房间；公共区的货写死，房间里的货每晚由 `game/deal.js` 发牌（镇店货、满仓、普通、空房、值班室、机关房），`compose()` 摆到 `spots` 上。改完地图跑 `node tools/map/audit.mjs [地图]` 和 `tools/maps.test.mjs`，再跑 `node tools/sim/haul.mjs --write` 重算倍率。
`plan.js` 把货和陈设算成位置、朝向、靠墙与碰撞盒（不依赖 three）；`level.js` 只管按结果建模；`areas.js` 管谁在哪间房。碰撞：圆 vs AABB / 圆，滑墙顺滑。寻路 `grid.js`：0.5m 网格，按半径各建一份；实心的东西变了要叫 `S.refreshPaths()`。小件都进 `batch.js` 一整张合批。

### 一单的次序
1. **破门演出**（`breakin.js`，`phase='intro'`，不走钟）：头一回来演全套约 5.7 秒，以后约 2.7 秒，都能跳过。`people.js` 的人读地图的 `people` 和 `alarm`，没有碰撞。
2. **走钟**：HUD 顶上最大的数字。响声（`S.noise`）从钟里扣秒；15 秒内变红、心跳、警笛由远及近。
3. **抱镇店货**：踏板上按住 0.8 秒，占 4 格车位，抱着不能冲刺。一拿就响铃；从储蓄银行起，回车的路断一处：卷闸落下、侧窗砸开，地上的脚印指新路（`src/heist/chase/`）。
4. **追**：保安一波一波来，被扑中先挡一下，一单能挣脱三次。扑进车尾算脱身；2.5 米内有保安时是“差一点”，镇店货多 5%。
5. 驾驶座旁按住 0.6 秒，或抱着货扑进车尾 → `game.finishHeist(run)`。空车开走不算成功也不算失败；失手保住车上的六成。

### 八种搬法（每种手感必须真的不同）
动作键 = 就近的可交互物（`interact.js`），头顶票签写动词和价钱。扫钞、叠金（八根以上会塌，塔用弹簧摆）、抛袋（金圈 = 一定进）、开锁转盘、破柜（按住安静切 / 点一下砸）、抱画（奔跑、撞墙掉成色）、推钞票垛、绞金像。`carry.js` `crack.js` `toss.js` `heavy.js`。
**一件货从头到尾一个对象**，只有 `take.js` 能造；**价钱在第一次离开原位时锁死**，掉地上、换手都不变。
**车位按格算**（`van.js` + `game/slots.js`）：钞票 8 捆一格、金条 2 根、金币 1 袋、珠宝 1 包、画和镇店货 4、钞票垛 8、金像 12。满了整批比每格值多少，换完净赚才把最便宜的踢下车；镇店货永远装得下。
普通银行从第二章起，或第一章带大家伙时，车顶再放一车厢。先比全车货值，再分车厢和车顶。金像和柜里的贵货优先进厢，只有腾位置的货总价更低才往上挪。拖车、小跑车、战书、大活、小活、特殊地点、零号金库和灯会都不堆顶。

### 给插件的东西
- 事件 `S.bus`：`took loaded evicted dropped hoop miss box smash tower:start tower:drop trip tool leave noise clock alarm cut wave guard:down grabbed freed room:open door:open exit:guard`。只通知，想改结果用钩子。
- 倍率 `S.mult.set(键, 来源, k)`：`move act grab stack lock sway grip ram guardSpeed vision crew clock cam`。
- 场景方法：`S.ring(cause,{force,soft}) S.noise(sec,text,at,kind) S.hurry(sec,text) S.vis(who) S.take.* S.van.{load,accepts,split,mount,reprice} S.heavy.add S.guards.{spawn,lure,pin,down,attract,fool,call,near} S.items.{drop,launch,rim} S.interact.add S.light.{dim,sky,lift} S.hud.{slot,chip,replaceClock,radio} S.areas S.haz.power S.warm.push S.rng`。
- 插件之间只走 `S.api.<名字>?.`（`rooms chase kit crew tiger big coach relic …`），在构造函数里 `S.mods.provide(名字, 对象)`；对方可能没装，一律写问号。

### HUD `heist/hud.js + heist.css`
顶部中：倒计时；左上：通缉星、挣脱次数、委托；右上：车上总额、车位格、“现在拿 ×1.4”；底部中：手上的东西（背包格、金塔、成色）。竖屏重排不重叠，触屏避开摇杆与按钮，车尾不在屏幕内时边上有箭头。第一单的教学在 `mods/coach/first.js`。

## 4. 撤离 `src/escape/escape.js` 导出 `EscapeScene`

`enter({run})`。尾随视角，低机位、大视野。**逻辑坐标 (s, x, y)**：s 沿路前进距离，x 横向偏移，y 高度；曲线函数把 (s,x) 映射到世界。全部碰撞在 (s,x) 空间做。
- **车是实心的**：凡是挡路的都用 `hull.js` 的同一种有向盒。`solids.js` 按 s 排成一列，每步最后统一分开重叠并算后果。改完跑 `node tools/overlap.mjs corner,savings 2`。
- 自动油门；左右转向；上 / 下 = 加速 / 刹车；抛键 = 氮气；动作键 = 撒钱；道具键空着留给插件。装得越满越重（`run.loadRatio`）。
- 十二条路线在 `routes.js`，长度按 55–62 秒对过；段落编排在 `director.js`：甩尾冲出 → 车流 → 警车 → 路障、钉刺、坡道 → 探照灯 → 隧道 / 窄巷 → 终局（道口抢火车、吊桥、进车库）。第 1 家要让新手稳过但刺激。
- 警车从后方追上、侧撞、堵截；会被路障、车流、撒钱、反撞搞翻。撒钱扔掉约 4%，后面的车被挡住。擦车加钱、回氮气。
- 受撞扣车况、掉钱。车顶的货在急转、碰撞或落地时会甩掉，按实际掉落的货记损失；车况归零、或被两辆以上贴住停下 3 秒 → 失手。
- `E.lead`（正 = 警察早到）、`E.mult`、`van.tail`、`van.hw / hl` 给插件调。结束写 `run.escaped`、`run.armorLeft` → `game.finishEscape(run)`。
- 验收：`node tools/bot-escape.mjs`（六条路的时长和逃脱率、十二条路线、插件钩子、同种子重现）。

## 5. 老街 `src/street/`

`scene.js`（`index.js` 转出）。`enter({ mode:'title'|'home', sum })`：标题就是老街本身；`sum` 是上一单的结算。mode：`title opening home free depart`。
- 街是常驻的，再进来只换变了的那几块（一家店一块 `chunk.js`）；低画质下离开才整个放掉。
- 回街的次序由 `game/street.js` 的 `homecoming()` 给，一段一段在 `show/`：停车数钱 → 点灯 → 送东西 → 老物件归位 → 揭幕 → 收拾。结果在进街那一刻就记好了，演到一半关网页也不差。
- `ui/` 下有今晚、装备、货车、技能、口袋、修街和收藏。买东西走 `state.buy()`。修车铺开局就在。老物件归位后借用一晚，归还后可以买一级，当场解锁。二、三级下一单回来揭幕。店铺给道具、伙计和新招，广场摆设按件给收入加成。
- `game/kit.js` 管三套口袋。每套两大两小，另有一个副驾。临时借用优先占位，原有按键道具仍排在前面，最多分配 `tool` 和 `tool2` 两键。大家伙所属的流派给公路本事，银行不装招牌插件，旧招牌字段保留给战报和成就。
- 面馆的弹簧锅架好后把货弹回车，茶馆的茶盘自动收货、转弯要稳住，杂货店的大铁锤空手蓄力松手砸。进场的 `run.kit.lv` 记录店级。镇店货、老物件和剧情大件要亲自搬。
- 车库内景是 `src/hub/garage.js`：装备和货车共 109 级（`data/gear.js`），换样等级在 `data/stages.js`。

## 6. 音频模块 `src/audio/audio.js` 导出 `AudioMan`

WebAudio 全程序合成，无素材。`constructor(settings)`；`unlock()`（首次手势后创建/恢复 AudioContext，幂等；未解锁时所有调用静默）；`play(name,{vol=1,rate=1,pan=0,delay=0})`；`loop(name, level0to1, {rate})`（持续声，level=0 淡出停止；每帧调用要廉价）；`music(track, intensity0to1)`（切曲交叉淡化；intensity 平滑增减声部）；`duck(on)`；`stopLoops()`；`setVolumes()`（读 settings.music/sfx）；`update(dt)`。同名音效限流（防爆音），总线压限器。

音效名（全部要实现，质感要好，避免刺耳蜂鸣）：
- UI：`click hover buy deny tab open close levelup unlock achieve count(点钞哒哒) total(收银机) bigwin`
- 金库：`cash(rate 随连击升高) gold(金条清脆碰撞) goldwobble goldfall sack throw hoop land unload(rate 递增) bagfull lockspin lockhit lockfail lockopen rare cut smash glass laser camera(被拍到) drill pickup drop bump kick winchjam hook flash grabbed breakfree guardshout alarm(一次性) doorbang tick(倒计时) heartbeat step board engineStart bust stepdone ram(面包车撞开大门) clank(门板落地) gasp(众人惊叫) stamp(盖章) screech(倒车急刹) slap(拍报警钮) radio(对讲机)`
- 撤离：`crash hit scrape nitro nearmiss throwcash oil spike explode siren(一次性) horn jump landcar trainhorn bridge policespin whoosh win lose`
- 循环：`alarm drill winch cartroll siren engine(rate=转速) nitro skid heli train wind cutting`
- 追逐、道具、老街、剧情、老物件、特殊地点的声音不列在这里：追逐的在 `src/heist/chase/stageSound.js`，其余在 `src/audio/sfx{Kit,Street,Story,Relic,Special}.js`，自己登记、自己加名字，不许和上面重名（重名一进页面就报错）；`audio.test` 只拿上面两行对公共的那一份。
曲目：`title`（慵懒放克贝斯 + 口哨/颤音琴）、`hub`（轻松 lo-fi 放克）、`heist`（踮脚尖的拨弦 + 刷鼓；intensity 随倒计时推进加入贝斯、康加鼓、铜管短句；警报后全开加速）、`escape`（高速追车放克：走动贝斯、哇音吉他、军鼓、铜管刺音）、`result`（慢悠悠胜利）。70 年代劫匪片配乐气质（Lalo Schifrin 味），循环 16 小节以上不腻，可 swing。

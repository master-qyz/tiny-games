# 模块契约（实现时严格遵守导出名与签名）

技术栈：原生 ES Modules，无构建步骤。Three.js 0.180 通过 importmap 以 `three` 引入（文件 `public/vendor/three.module.min.js`）。
不使用任何外部资源（无 CDN、无图片/音频文件、无网络字体）；全部程序化生成。界面语言：简体中文。
风格：明亮、圆润、玩具感低多边形；粗轮廓感靠体块和色块；主色 工程黄 #FFB800、墨黑 #1d1a16、天空青、泥土棕、粉肉 #ff8fa3。
坐标：右手系，Y 向上，1 单位 = 1 米。所有朝向 yaw：`(sin yaw, 0, cos yaw)` 是前方，即模型默认面朝 **+Z**，`rotation.y = yaw`。
数值与枚举一律从 `../shared/constants.js` 读取（ITEMS / HATS / COLORS / UPGRADES / CONTRACTS / CHAPTERS / F ...）。

## client/models.js
所有函数返回的对象共享几何体与材质缓存（同类型多次创建不重复建几何体）。物体投射阴影。单个物品 < 1500 三角形。

- `createExcavator(colorHex, hatId) → ExcavatorView`
  - `.group: THREE.Group` 原点在履带底面中心，车身约 长3.0 宽2.3 高2.4（含驾驶室）；`.bucketAnchor: THREE.Object3D` 铲斗内部挂点（挂被铲起的物品/玩家）。
  - `.setHat(hatId)`，`.setColor(hex)`，`.dispose()`
  - `.update(dt, s)`，`s = { yaw, aim, bucket:{x,y,z}(世界坐标), up:{x,y,z}(地面法线), speed, digging, charge(0..1), fling(0..1 刚抛出时从1衰减), soil(0..1), mood, honk(0..1), squash(-1..1), flat(bool 被压扁成饼), float(bool 显示游泳圈), buried(bool 只露眼睛), claw(bool 正在爬墙) }`
    group 的 position 由外部设置；update 负责履带滚动、车身倾斜、上车体转向 aim、**大臂-斗杆-铲斗用两段 IK 精确够到 bucket 世界坐标**、挤压拉伸、表情。charge 时整个上身后仰蓄力，fling 时猛甩。soil>0 时斗里有土堆。
  - 角色感：驾驶室正面两只大眼睛（白眼球+会看向 bucket 方向的瞳孔），会眨眼；mood ∈ 'normal'|'happy'|'scared'|'dizzy'|'strain'|'angry' 改变眼皮/瞳孔/眼睛形状。
- `createItem(type, {shiny=false}) → THREE.Group` 以球心为原点、**半径归一化为 1**（外部按 r 缩放）。每种都要一眼认出并且好笑（萝卜精有惊恐的脸和小腿；马桶、金马桶、西瓜有条纹、青花瓷有蓝色花纹、哑弹有鲨鱼嘴涂装、恐龙头骨、轮胎、冰块里冻着猛犸、UFO有玻璃罩和小外星人、地鼠晕圈眼……gold 是带浮雕"福"感觉的大金球）。group.userData.animate?(t, speed) 可选每帧动画。
- `createBrokenBits(type)` 可选：不需要，碎裂用粒子。
- `createHat(id) → THREE.Group|null`，原点在帽子底部中心，宽约 1.0。
- `createFrog() → { group, mouth: Object3D, update(dt, s) }`：蛤总，巨大的青蛙老板，坐在凹盘中心，朝 +Z，高约 4.2，宽约 5，大嘴朝上前方张开，戴金链子和小墨镜（推在额头上），`s={ mouthOpen:0..1, lookAt:{x,y,z}|null, happy:0..1, spit:0..1, tongue:{x,y,z}|null (世界坐标，非空时舌头伸到那里) }`。
- `createMole(isKing) → { group, update(dt, s) }`：`s={ up:0..1 出土程度, stunned:bool, carrying:bool, hit:0..1 }`，原点在地面，普通高约 1.4，王高约 3.6 戴王冠和小斗篷。
- `createShop() → Group`（小摊：雨棚、扳手招牌，地面有一块 3.2m 半径的黄黑警示线圆形停车垫，原点在垫子中心，摊子在 -Z 侧）
- `createWell() → { group, update(dt, s:{busy:0..1}) }`（许愿井，半径 1.6，高 1.8，神秘紫光）
- `createHook() → { group, update(dt, s:{ reveal:0..1, strain:0..1 }) }`（巨型生锈鱼钩：原点在地面高度，圆环露出地面约 2.5 米高，钩身向下延伸 9 米，粗壮）
- `createBlowhole() → { group, update(dt, s:{ inhale:0..1, blow:0..1 }) }`（喷气孔：灰色褶皱火山口，半径 3，会呼吸）
- `createDynamite() → { group, update(dt, fuse:0..1) }`
- `createGull() → { group, update(dt, t) }`（会扇翅膀的海鸥）
- `createTree(seed) / createBush(seed) / createRock(seed) → Group`（椰子树等岛屿装饰，几何体要共享）
- `createClod() → Group` 半径 1 的泥球。

## client/audio.js
`export const audio`，全部 WebAudio 程序化合成，无文件。
- `audio.unlock()` 首次用户手势时调用；之前的调用都安全忽略。`audio.setVolume({master,music,sfx})`；`audio.muted`
- `audio.listener(x,y,z,yaw)`；`audio.play(name, {x,y,z}?, {gain=1, rate=1}?)` 有坐标则按距离衰减+声像。每个 name 限流，避免叠爆。
- name 列表：`dig`(短促铲土，会每 0.12s 被调用) `clang`(挖到石头) `scoop` `pop`(宝贝蹦出) `fling`(呼——) `charge_full` `land` `jump` `honk`(rate 决定音高，滑稽喇叭) `bonk`(卡通敲头) `bounce` `squeak`(鸭子) `scream`(萝卜尖叫) `boing`(史莱姆) `crack`(瓷器碎) `splat`(西瓜) `boom` `fuse` `gulp`(蛤总吞) `ribbit`(呱) `spit`(噗) `cash`(收银，rate 随倍率升高) `mult`(倍率叮，rate 升高) `coin` `buy` `deny` `gacha` `contract` `chapter`(号角) `beep`(雷达滴) `mole` `mole_hit` `king_roar` `siren`(大金球警报) `inhale`(鲸鱼吸气，约 20 秒由低到高，返回后自动结束) `sneeze`(巨响+喷水) `whale`(鲸歌) `giggle`(鲸鱼怕痒的笑声，低沉滑稽) `splash` `bury` `wriggle` `tension` `snap` `ui` `chat` `join`
- `audio.engine(id, {x,y,z}|null, rpm 0..1, load 0..1)` 持续引擎声（每帧调用；传 null 移除；最多同时 4 路）
- `audio.rolling(id, {x,y,z}|null, speed, weight 0..1)` 重物滚动的隆隆声（同上，最多 4 路）
- `audio.music(mood)`：`'title'|'dig'|'fever'|'boss'|'finale'|'sky'|null`，程序化循环小曲，欢快、俏皮（贝斯+拨弦+木琴+鼓），情绪间淡入淡出。原创旋律。

## client/ui.js + css/style.css
只操作 `#ui` 根节点（由 ui.js 自己创建全部 DOM；index.html 只放 `<canvas id="view">` 和 `<div id="ui">`）。#ui 默认 pointer-events:none，可点元素单独打开。所有来自网络的文本必须用 textContent。
- `createUI(handlers) → ui`，handlers：`{ onSolo({name,color,hat,cont:bool}), onCreateRoom({name,color,hat}), onJoinRoom(code,{name,color,hat}), onBuy(id), onChat(text), onQuick(i), onRescue(), onResume(), onQuit(), onHat(hatId), onSettings({master,music,sfx,sens,invert,quality}), onNewGame() }`
- `ui.showTitle({ hasSave, saveText, online:bool, roomFromUrl, profile:{name,color,hat}, hats:[id] })` / `ui.hideTitle()`：标题《挖掘机哪家强》，副标题 How to Dig；一个大按钮「开挖」（有存档时「继续开挖」+小字「重新开始」），一个次按钮「和朋友一起挖」（创建房间/输入房间号；online=false 时显示说明：需要用 npm start 启动服务器才能联机）；换色、换名字、换帽子；操作说明小图。
- `ui.setMode('play'|'pause'|'connecting', text?)`；pause 是小卡片：继续 / 救我(R) / 邀请链接 / 设置(音量、灵敏度、反转、画质) / 回标题。
- `ui.setHud({ money, earned, gate, chapterTitle, goal, contract:{text,pay,prog?}|null, itch:0..1, phase:'dig'|'inhale'|'fever'|'boss'|'hook'|'sky', phaseTime, tips, dynamite, upgrades:{id:level}, soil:0..1, slots:{used,max}, carry:[{name, value, weight}], held:bool, wriggle:0..3, buried:bool })` 每秒约 10 次调用，内部只更新变化的部分。布局：顶部中央一条目标进度条（累计收入，永不倒退）+下面一行合同；左上钱包（大数字，变化时滚动+弹跳）；右上鲸鱼形状的"痒痒值"量表（inhale/fever 时变成大倒计时）；底部中央铲斗状态（格数+土量）；右下道具炸药数与小费。屏幕中间保持干净。
- `ui.setRadar({ dist, ang, tier, label }|null)`：准星上方的小指针罗盘，越近越红越快；ang 是相对镜头的角度（弧度，0=正前，正=右）。
- `ui.setCrosshair(kind, charge)`：kind ∈ 'dig'|'item'|'player'|'far'|'rope'|'none'，charge 0..1 画环形蓄力。
- `ui.setShop(null | { money, items:[{id,name,desc,cost,level,max,afford}], tips, near:true })`：停在垫子上时出现的横排卡片，标数字键 1..7（5 个升级 + 6 炸药 + 7 扭蛋）。可点击。
- `ui.sale({ name, base, mult, total, tags:[{name,val}], by, engineers:[{name,amt}], shiny, fever, mine:bool })` 大字结算动画（可快速连续，最多叠 3 条，倍率越高越夸张：<2 小，≥3 大，≥5 全屏级震撼字）。
- `ui.toast(text, {kind:'info'|'good'|'bad'|'story', icon?})`，`ui.banner(title, sub, {ms, tone})`（章节、喷嚏警报），`ui.speech(lines[], {who, ms})`（底部对话条，蛤总说话，自动推进，不挡输入）。
- `ui.hint(id, text, keys[]) / ui.hint(null)`：带键帽图标的操作提示（keys 如 ['LMB'],['RMB'],['W','LMB'],['Space'],['E'],['Q'],['R']）。
- `ui.report({ shift, rows:[{name,color,awards:[string],earned,dug,best}], next })` 侧边施工报告卡，8 秒后自动收起，不阻塞。
- `ui.codex(open:bool, { entries:[{type,name,desc,found,count,bestKg,bestMult}], contracts:[...], players:[{name,color,earned,ping,bot}] })` Tab 面板。
- `ui.reveal(text)` 全屏慢入的剧情大字；`ui.ending({ rows, stats })` 结局名单，可关闭进入无尽模式。
- `ui.feed(text)` 右侧滚动小消息；`ui.floatLabel(id, x, y, text, cls)` / `ui.floatLabel(id, null)` 屏幕坐标浮动标签（玩家名字、倍率计数、聊天气泡 cls:'name'|'mult'|'chat'|'marker'；用 transform 定位，每帧调用，需高效）。
- `ui.touch(enabled, cb)`：移动端按钮（挖/抛/跳/喇叭/炸药/商店数字由卡片点击完成），cb(name, down:bool)；左下虚拟摇杆 `cb('stick', {x,y})`，右侧空白拖动由 input.js 处理。
- 响应式：窄屏(≥360px 宽，横竖屏)都不重叠。`prefers-reduced-motion` 下关闭大位移动画。

## client/fx.js
- `createFx(scene, camera) → fx`；粒子用一个实例化池（≤1500 个小立方体/三角片），`fx.update(dt)`。
- `fx.dirt(x,y,z, colorHex, n, power)` `fx.dust(x,y,z,n)` `fx.sparks` `fx.splash(x,y,z,n)` `fx.confetti(x,y,z,n)` `fx.coins(x,y,z,n)` `fx.stars(x,y,z)` `fx.bits(x,y,z,colorHex,n)`（碎片）`fx.feathers` `fx.explosion(x,y,z,r)` `fx.ring(x,y,z,color,r)`（扩散环）`fx.sneeze(x,y,z)`（巨大水柱，持续 3 秒）`fx.hearts` `fx.steam(x,y,z)`
- `fx.trail(id, x,y,z, color, width)` 飞行拖尾（每帧喂点，停喂后渐隐）；`fx.arc(points|null, landing|null)` 抛物线预览虚线 + 落点圈；`fx.rope(id, a|null, b, tension 0..1)`；`fx.beacon(id, x,y,z|null, color)`（目标光柱）；`fx.bubbles(id,x,y,z|null,color)`（矿脉地表冒泡的持续提示）。
- `fx.shake(amount)`；`fx.applyShake(camera)` 每帧在设置相机后调用。

## client/env.js
- `createEnv(scene, renderer) → env`；`env.update(dt, t, camPos)`；`env.setQuality('low'|'mid'|'high')`；`env.setMood('day'|'inhale'|'fever'|'boss'|'finale'|'sky')` 平滑过渡天空/雾/灯光颜色；`env.sky(p 0..1)` 结局起飞进度：海面远远下沉、云层从身边掠过、天空变高空蓝+星星隐约。
- 太阳方向光带阴影（阴影相机跟随 camPos，覆盖约 70 米），半球光；渐变天空穹顶+太阳+卡通云；大海（顶点波浪、岸边泡沫感、卡通高光，海平面 y=0，岛在中心半径约 65，海面不需要与地形求交特效，但要有好看的深浅色）；远处小岛剪影、偶尔跃出的小鱼、海鸥群（用 models.createGull）。
- `env.whale(p)`：鲸鱼本体：岛的下方有巨大的鲸鱼身体（尾巴在远处海面偶尔拍水，眼睛在另一侧露出水面，会眨、会随痒痒值眯起来 `env.whaleMood(itch 0..1, state 'calm'|'inhale'|'sneeze'|'pain'|'joy')`）。剧情第三章前不可被直接看出：`env.revealWhale(false|true)`，未揭示时头尾在水下只露一点像礁石。

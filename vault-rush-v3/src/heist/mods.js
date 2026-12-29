// 银行场景的插件：钩子总表和场景给插件的东西。公共文件里永远不出现道具名、地点名、老物件名，它们全是插件。
// 写法：一个文件 export default class，static order = 次序号（不写 = 500），放进 mods/ rooms/ chase/ big/ finale/，modlist.js 自动登记；没有默认导出的文件当工具，跳过。
//   order：地点 100 · rooms 200 · 捆货绳 210 · chase 220 · 大活与零号金库 240 · 档位规矩 300 · 要抢在前面的几件道具 400 410 415 420，其余道具 430 · 招牌 500 · 突发 700 · 委托 800 · 老物件 900 · 教学 1100 · 闪光弹 1200
//   三种叫法：call 全叫一遍；first 按次序问，第一个返回真值的说了算；fold 一个值传一圈，返回 undefined = 不改。参数对象都是复用的，要留就自己抄值。
// 一帧的先后：顿帧 → 开场演出 → 走钟 clock → 道具键 tool → 玩家 → update → 交互 prompt/prefer/hold/press → 搬货 dock/aim/lock/flying → 开锁 → 推车 → 机关 → 保安 drive/vision/caught → 伙计 → 门 → 客人 → 离场计时 → 地上的货 → 关卡 → 车 → 特效 → 镜头 → HUD → 灯 → 声音
// t 交互目标　g 保安　it 货　h 手里的　c 车上那份　L 飞着或躺着的东西。每个钩子什么时候叫、能干什么：
export const HOOKS = {
  // —— 进出场。constructor(S)：子系统都建好之后，读 S.run、S.mods.provide(名, 对象)、S.bus.on
  build: 'call',     // ()              紧接构造，剔除和预编译之前：建模型摆进场景（先藏着）、改关卡。之后不许再新建材质
  hud: 'call',       // (root)          HUD 建好之后：S.hud.slot('tl'|'tr'|'mid'|'bl') 拿容器挂自己的 DOM，S.hud.chip({ icon }) 做圆章
  start: 'call',     // ()              能动的那一刻
  update: 'call',    // (dt, raw)       每帧，玩家动完、其他子系统之前。dt 已含慢动作，raw 是真实秒
  leave: 'call',     // (ok)            开走或被抓、记账之前：收尾，写 run
  dispose: 'call',   // ()              离场：撤监听、停循环音。几何体随场景统一释放
  // —— 按键
  hold: 'first',     // (t|null)        → { sec, verb, done(), tick?(dt), ic?, sub?, touch? }：按住归我，点按还是原来那下。每帧对最近的目标问一遍（票签上要先写出来），所以别在里面做事。返回真值时灰着的目标（t.rd 2）也能按住
  press: 'first',    // (t|null)        动作键点下 → 真 = 我用掉了
  lift: 'call',      // (t)             按住类目标算进度，t.sec 已填默认值，可以改
  prompt: 'call',    // (t)             范围内每个目标算完 t.rd 都叫（0 的也叫），改 t.verb/sub/val/touch/rd；叫完再筛，之后只认 t.rd
  prefer: 'fold',    // (best)          选定目标之后换一个
  aim: 'first',      // (h|null)        抛键按住 0.25 秒 → { range, flat?, take() → { it, h, r, stun, n } }：能扔
  tool: 'first',     // ()              道具键点下 → 真 = 用掉了（tool 事件由底座发，插件不用再发）
  lock: 'first',     // (x, z, yaw, range) 朝 yaw 那边有没有能扔的 → { x, y, z, exact? }。一次瞄准会左右各问几遍，挑哪个归 toss/aim.js；exact：弧线你自己算好了，半空别去拐它。最后挑中的会再问一次
  label: 'first',    // ('action'|'throw'|'tool') 每 0.1 秒 → { text, ic, n, busy } 换触屏按钮
  // —— 货
  took: 'call',      // (it, by, src)   货离开原位、锁价之前：写 it.m.{real,smash,cheer,fake}、it.n、it.slots
  price: 'call',     // (f)             锁价时和 HUD 每 0.2 秒：填 f.quiet f.ghost f.loupe f.cheer
  loaded: 'call',    // (c, opt)        装车算价之前，预览也叫（c.preview）：只写 c.m.{hoop,board,chain,breath,through}、c.slots。记数、出声去听同名事件
  flying: 'first',   // (L, dt)         扔出去的东西每一步 → 真 = 被我吃掉了
  landed: 'call',    // (L)             停稳
  dropped: 'call',   // (it, how, L)    how：put topple grab dump bump
  untop: 'first',    // (h, how)        塔塌、放下、散落、卸车时塔顶捆着东西 → 真 = 我处理了
  hurt: 'fold',      // (d, label, it)  画、镇店货要掉成色，返回新的 d
  dock: 'first',     // (dt)            站进装货区、自动卸货之前 → 真 = 先等等
  tally: 'call',     // (T)             开走记账：T.mul *= k、T.bonus += v、T.lines.push({ label, v })，记完放在 run.whole。整车加成只能走这里；bonus 和 mul 会进总价、跟着路上掉、失手打折
  // —— 钟、铃、断路
  noise: 'call',     // (n)             响声生效之前：改 n.sec n.mute n.lv。n = { raw, sec, text, x, z, kind, lv, mute }
  clock: 'first',    // (dt)            走钟之前 → 真 = 钟归我
  clockOut: 'call',  // ()              原来那口钟走完
  ring: 'first',     // (cause)         铃要响、还没响 → 真 = 先别响，自己稍后 S.ring(cause, { force:true, soft })
  alarm: 'call',     // (cause)         铃响了：clock trophy beam tiger …
  cut: 'call',       // ({ cut, window, exits }) 卷闸刚砸下
  // —— 保安
  guard: 'call',     // (g, what)       what：spawn enter seen chase lost windup miss down up
  drive: 'first',    // (g, dt, d)      每个保安每帧、走默认状态机之前 → { action, lean } = 这一帧我开。晕着、被按住、飞在半空的不问
  vision: 'fold',    // (r, who)        摄像头、巡逻看多远（米），0 = 看不见
  caught: 'first',   // (g)             扑中、扣命之前 → 真 = 挡下了
  grabbed: 'call',   // (g)             真被抓住、撒货之前：先把自己的东西安顿好
  freed: 'call',     // ()              挣脱
};
/** S.bus 上的事件：只通知，不能拦；离场自动清。参数见施工总图 1.9 */
export const EVENTS = [
  'took', 'loaded', 'evicted', 'dropped', 'hoop', 'miss', 'box', 'smash', 'tower:start', 'tower:drop', 'trip', 'tool', 'leave',
  'noise', 'clock', 'alarm', 'cut', 'wave', 'guard:down', 'grabbed', 'freed', 'exit:guard',
  'room:open', 'door:open', 'door:kick', 'relic:seen', 'relic:held', 'relic:roof', 'relic:temper', 'rule:hit',
  'sign:on', 'night:event', 'bounty', 'skill:new', 'brick',
  'tiger:fed', 'tiger:out', 'tiger:sleep', 'boss:slip', 'boss:woke', 'butler:saw', 'doll:layer', 'press:sign', 'press:jam', 'mint:stopped', 'belt:flip', 'port:knock', 'port:lifted', 'port:open',
  'big:open', 'big:out', 'big:home', 'big:lost', 'big:ring', 'zero:gate', 'zero:act',
];
/** S.mult 的键：同一个键不同来源相乘，默认 1 */
export const MULTS = ['move', 'act', 'grab', 'stack', 'lock', 'sway', 'grip', 'ram', 'guardSpeed', 'vision', 'crew', 'clock', 'cam'];
/** S.api 上登记的名字：插件之间唯一的调用口。用的人一律写 S.api.xxx?. */
export const APIS = ['rooms', 'chase', 'route', 'relic', 'kit', 'crew', 'tiger', 'host', 'belt', 'port', 'big', 'coach'];
/** 交互目标的 kind。目标上另有两个给重家伙看的字段：break(how) 能一下砸开（返回 false = 没砸动）；hard: true 砸不动。锁着的门是 kind 'door' 加 door.state === 'locked' */
export const KINDS = ['till', 'rack', 'cart', 'gold', 'sack', 'box', 'case', 'art', 'trophy', 'heavy', 'statue', 'laser', 'door', 'gate', 'bar', 'key', 'kick', 'relic', 'belt', 'weight', 'tiger', 'doll', 'press', 'cbox', 'lever', 'truck', 'catdoor', 'big'];

// 截图拍哪几刻。shots.mjs 按这张表走；次序就是商店里的次序，前四张最要紧（列表里鼠标停上去只看得到前几张）。
//   id 文件名　what 一句话说这张讲什么
//   scene 借 tools/scenes 登记过的一刻 | page 借 tools/pages 登记过的一页 | run 自己摆（在页面里跑，走完停住，用不到外面的变量，要什么写进 arg）
//   after 摆好以后再动一下（也在页面里跑）　wait 再走几秒
// 全是玩的时候真会看到的画面：同一套规则、同一个镜头、界面照旧。只有站位、种子和存档是挑过的。

/** 开页时直接进哪个场景。十张共用一页，第一张正好用得上，省得先搭一条老街 */
export const BOOT = 'scene=escape&place=corner&tier=3&seed=11';

/**
 * 开车逃到有警车咬着的时候撒钱。place 哪条路　throws 第几秒各撒一把　at 停在第几秒　cops 后面至少几辆　when 开出去多久以后才算
 * 开完留下 globalThis.__one：再走一帧（熟手机器人握着方向盘）
 */
const drive = async ({ place, throws, at, cops = 2, when = 8, seed = 11, zone = '' }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; if (V.name !== 'escape' || V.cur.t > .5 || V.cur.run.place.id !== place) await V.go('escape', { run: V.fakeRun(place, { seed, tier: 3 }) }); await import('/tools/bots/core.js'); await import('/tools/bots/road.js');
  const E = V.cur, v = E.van, body = new __bots.Body(E, { skill: 'good', road: 'good', seed: 7 }), drv = [{ ...__bots.drivers.get('road'), mem: {} }];
  let hz = 30; globalThis.__one = (thr = false) => { const b = body.step(1 / hz, drv); V.input.bot = { ...b, action: thr, tool: false, throw: false }; v.hp = v.maxHp; V.step(1 / hz); };
  const ok = () => E.t > when && !v.air && (!zone || (E.zoneAt(v.s) === zone && E.zoneAt(v.s + 90) === zone)) && E.police.list.filter((p) => p.mode !== 'wreck' && p.mode !== 'parked' && v.s - p.s > 1 && v.s - p.s < 34).length >= cops;
  for (let k = 0; !ok() && k < 80 * 30 && !E.over; k++) __one(); hz = 60; const Q = [...throws]; for (let i = 0; i < at * 60; i++) { const go = Q.length && i / 60 >= Q[0] && E.throwCd <= 0; if (go) Q.shift(); __one(!!go); }
};
/** 破门：头一次来的全套演出，停在门扇飞起来的那一下 */
const bust = async ({ place, at }) => {
  const V = __vr, was = location.search; V.finishHeist = V.finishEscape = () => {}; history.replaceState(null, '', was + '&intro=1'); // 演不演全套只看网址
  try { await V.debug.start({ place, ch: 3, seed: 5 }); } finally { history.replaceState(null, '', was); } V.fast(at);
};
/** 喂老虎：中了，再嚼一次又中，正在吐六倍 */
const tiger = async ({ i, at }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'casino', ch: 6, tier: 3, gear: 'fair', seed: 5, night: 'gen', first: false }); const S = V.cur, C = S.mods.list.find((m) => m.id === 'place/casino'), P = S.player, q = C.list[i], safe = () => { P.inv = 9; };
  P.pos.x = 0; P.pos.z = 1.6; S.time = 88; V.fast(3, safe); for (const o of C.list) o.see(); for (let k = 0; k < 20; k++) P.stow(S.take.make('cash', { kind: 'cash', room: null, x: 0, z: 0 }));
  const s = Math.sin(q.a), c = Math.cos(q.a); P.pos.x = q.fx + s * 1.2 + c * .5; P.pos.z = q.fz + c * 1.2 - s * .5; P.yaw = q.a + Math.PI; V.fast(1, safe); q.eat(3, 900); V.fast(.3, safe); q.chew(); V.fast(1, safe); q.pay(6); V.fast(at, safe);
};
/** 抱着一摞金条往车上走，摞得比人还高。n 几根　cell 从哪一格走起　at 走几秒 */
const stack = async ({ place, cell, n, at }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 6, gear: 'fair', kit: 'tray,strap,rabbit,bear', seed: 5 }); V.fast(4); const S = V.cur, P = S.player, G = S.grid, x = G.X(cell[0]), z = G.Z(cell[1]), f = G.distField(G.van.x, G.van.rear + 1.4, .62), to = { x: 0, z: 0 };
  S.time = 38; P.pos.x = x; P.pos.z = z; V.fast(.5); const h = { kind: 'stack', bars: [], pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0 };
  for (let i = 0; i < n; i++) { const it = S.take.lock(S.take.make('gold', { kind: 'gold', x, z, how: 'hand' }, 'me')); h.bars.push({ h: S.items.make('gold', it), it, j: 0, pop: 0 }); } P.held = h; h.live = true; S.bus.emit('tower:start');
  globalThis.__one = () => { const p = P.pos; if (!G.steer(f, p.x, p.z, .5, to)) { to.x = G.van.x; to.z = G.van.rear + 1.4; } const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz) || 1; P.inv = 9; V.input.bot = { move: { x: dx / d, y: -dz / d }, run: false, action: false, throw: false, tool: false }; V.step(1 / 60); };
  for (let i = 0; i < at * 60; i++) __one();
};
/** 车库搭好、卷帘门拉上去，再看装备页 */
const opened = async () => { for (let i = 0, up = 0; i < 400 && up < 45; i++) { __vr.step(1 / 30); up = document.querySelector('.st-door') ? 0 : up + 1; await new Promise((ok) => { setTimeout(ok, 16); }); } };
/** 借来的画面为了量数把体力写成 99，拍之前改回正常的 3 */
const calm = () => { __vr.cur.player.hearts = 3; __vr.step(1 / 60); };
/** 收起界面，只看街 */
const bare = () => { document.getElementById('ui').style.visibility = 'hidden'; };

export const SHOTS = [
  { id: 'rain', what: '警车贴上来，打开后门撒钱，满街人扑上来抢', run: drive, arg: { place: 'corner', throws: [0, 3.1], at: 4 } },
  { id: 'bust', what: '面包车倒着撞进银行大门', run: bust, arg: { place: 'savings', at: 2.65 } },
  { id: 'chase', what: '拿了镇店货，铃响了，抱着往车上跑', scene: 'bank.savings.chase', arg: { secs: 7.5 }, after: calm },
  { id: 'tiger', what: '把刚抢来的钱喂给铁皮老虎，吐回来六倍', run: tiger, arg: { i: 3, at: .7 } },
  { id: 'stack', what: '金条摞得比人还高，歪着往车上走', run: stack, arg: { place: 'savings', cell: [9, 10], n: 24, at: 1.2 } },
  { id: 'bed', what: '主人还睡着，床脚的柜子一层套一层', scene: 'special.mansion.bed' },
  { id: 'before', what: '老街刚开始的样子：八家店全关着', scene: 'street.1', after: bare },
  { id: 'after', what: '同一条街，钱花下去以后；台子上先坐着只纸箱猫，金猫回家不剧透', scene: 'street.4', after: bare },
  { id: 'gear', what: '花钱换行头、改车', page: 'street.gear', after: opened },
  { id: 'night', what: '夜市窄巷里甩警察', run: drive, arg: { place: 'jewel', throws: [0], at: 1.4, cops: 1 } },
];

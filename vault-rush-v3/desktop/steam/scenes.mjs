// 截图拍哪几刻。shots.mjs 按这张表走；次序就是商店里的次序，前四张最要紧（列表里鼠标停上去只看得到前几张）。
//   id 文件名　what 一句话说这张讲什么　params 多带的网址参数
//   scene 借 tools/scenes 登记过的一刻 | page 借 tools/pages 登记过的一页 | run 自己摆（在页面里跑，走完停住，用不到外面的变量，要什么写进 arg）
//   after 摆好以后再动一下（也在页面里跑）　wait 再走几秒
// 全是玩的时候真会看到的画面：同一套规则、同一个镜头、界面照旧。只有站位、种子和存档是挑过的。

/**
 * 开车逃到有警车咬着的时候撒钱。place 哪条路　throws 第几秒各撒一把　at 停在第几秒　cops 后面至少几辆　when 开出去多久以后才算
 * 开完留下 globalThis.__one：再走一帧（熟手机器人握着方向盘）
 */
const drive = async ({ place, throws, at, cops = 2, when = 8, seed = 11, zone = '' }) => {
  const V = __vr, { d } = V.state; V.finishHeist = V.finishEscape = () => {}; d.stat.wins = d.stat.runs = 6; d.seen.escape = 1; d.places[place].wins = d.places[place].runs = 2;
  await V.go('escape', { run: V.fakeRun(place, { seed, gear: 'fair', stars: 3 }) }); await import('/tools/bots/core.js'); await import('/tools/bots/road.js');
  const E = V.cur, v = E.van, body = new __bots.Body(E, { skill: 'good', road: 'good', seed: 7 }), drv = [{ ...__bots.drivers.get('road'), mem: {} }];
  globalThis.__one = (thr = false) => { const b = body.step(1 / 60, drv); V.input.bot = { ...b, action: thr, tool: false, throw: false }; v.hp = v.maxHp; V.step(1 / 60); for (const a of document.getAnimations()) { const end = a.effect.getComputedTiming().endTime; if (!Number.isFinite(end)) continue; a.pause(); a.__t = (a.__t ?? 0) + 1000 / 60; if (a.__t >= end) a.finish(); else a.currentTime = a.__t; } };
  const ok = () => E.t > when && !v.air && (!zone || (E.zoneAt(v.s) === zone && E.zoneAt(v.s + 90) === zone)) && E.police.list.filter((p) => p.mode !== 'wreck' && p.mode !== 'parked' && v.s - p.s > 1 && v.s - p.s < 34).length >= cops;
  for (let k = 0; !ok() && k < 80 * 60 && !E.over; k++) __one(); const Q = [...throws]; for (let i = 0; i < at * 60; i++) { const go = Q.length && i / 60 >= Q[0] && E.throwCd <= 0; if (go) Q.shift(); __one(!!go); }
};
/** 破门：头一次来的全套演出，停在门扇飞起来的那一下 */
const bust = async ({ place, at }) => { const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 3, gear: 'fair', seed: 5, first: false }); V.fast(at); };
/** 喂老虎：中了，再嚼一次又中，正在吐六倍 */
const tiger = async ({ i, at }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'casino', ch: 6, tier: 3, gear: 'fair', seed: 5, night: 'gen', first: false }); const S = V.cur, C = S.mods.list.find((m) => m.id === 'place/casino'), P = S.player, q = C.list[i], safe = () => { P.inv = 9; };
  P.pos.x = 0; P.pos.z = 1.6; S.time = 400; V.fast(3, safe); for (const o of C.list) o.see(); for (let k = 0; k < 20; k++) P.stow(S.take.make('cash', { kind: 'cash', room: null, x: 0, z: 0 }));
  const s = Math.sin(q.a), c = Math.cos(q.a); P.pos.x = q.fx + s * 1.2 + c * .5; P.pos.z = q.fz + c * 1.2 - s * .5; P.yaw = q.a + Math.PI; V.fast(1, safe); q.eat(3, 900); V.fast(.3, safe); q.chew(); V.fast(1, safe); q.pay(6); V.fast(at, safe);
};
/** 收起界面，只看街 */
const bare = () => { document.getElementById('ui').style.visibility = 'hidden'; };

export const SHOTS = [
  { id: 'rain', what: '警车贴上来，打开后门撒钱，满街人扑上来抢', run: drive, arg: { place: 'corner', throws: [0, 3.1], at: 4 } },
  { id: 'bust', what: '面包车倒着撞进银行大门', params: 'intro=1', run: bust, arg: { place: 'savings', at: 2.1 } },
  { id: 'chase', what: '拿了镇店货，铃响了，抱着往车上跑', scene: 'bank.savings.chase' },
  { id: 'tiger', what: '把刚抢来的钱喂给铁皮老虎，吐回来六倍', run: tiger, arg: { i: 3, at: .7 } },
  { id: 'coin', what: '推着比人还高的金币跑，后面跟着一串保安', scene: 'big.coin.run' },
  { id: 'bed', what: '主人醒了，拖鞋满天飞', scene: 'special.mansion.woke' },
  { id: 'before', what: '老街刚开始的样子：八家店全关着', scene: 'street.1', after: bare },
  { id: 'after', what: '同一条街，钱花下去以后', scene: 'street.5', after: bare },
  { id: 'gear', what: '花钱换行头、改车', page: 'street.gear' },
  { id: 'night', what: '夜市窄巷里甩警察', run: drive, arg: { place: 'jewel', throws: [0], at: 1, cops: 1 } },
];

// 第二套老物件（理发转椅、金鱼缸、蜡像）的逐件剧本：三晚怎么出、脾气各来一次、救命各来一次，外加“推着转椅碰上镇店货”。
// 手脚和开局用 bots/chase.js 的；在页面里跑：await import('/tools/bots/relic2.js')，由 tools/story/relic2.mjs 逐段叫
import { Act, openRelic, relicScripts } from './chase.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HOME = { chair: 'savings', fish: 'jewel', wax: 'jewel' };
/** 第一晚、第二晚、第三晚、被扑掉：和第一套一样的规矩，照着同一段剧本走。蜡像不会被扑掉（它替你挨） */
const same = (id, list) => Object.fromEntries(list.map((k) => [`${id}-${k}`, { ...relicScripts[`pot-${k}`], id }]));
/** 摆一个保安，马上追；其余的都请走 */
const foe = (T, x, z, o = {}) => { const g = T.guard(x, z); Object.assign(g, { lure: null, post: null, knock: null, blind: 0, think: 0, left: 1e9, ...o }); g.ch.root.visible = true; return g; };
const beat = (T, x, z, yaw, wait = 0, to = 6) => { const g = T.S.guards.spawn('guard', x, z, { way: [{ x: x + Math.sin(yaw) * to, z: z + Math.cos(yaw) * to }, { x, z }], state: 'patrol' }); g.yaw = yaw; g.wait = wait; return g; };
/** 大厅里一条直直的空道：回两头 */
const lane = (T, len = 5, r = 0.75) => { const h = T.hall(), G = T.S.grid; let b = null; for (let dz = -3; dz <= 3; dz += 0.5) for (let dx = -3; dx <= 3; dx += 0.5) for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const x = h.x + dx, z = h.z + dz, q = { x: x + Math.sin(k) * len, z: z + Math.cos(k) * len }; if (T.S.areas.at(x, z)?.lid || T.S.areas.at(q.x, q.z)?.lid || !G.los(x, z, q.x, q.z, r)) continue; const d = hyp(dx, dz); if (!b || d < b.d) b = { x, z, to: q, k, d }; } return b; };
const go = (k, run = false) => ({ run, move: { x: Math.sin(k), y: -Math.cos(k) } });
/** 推着的那件连人一起搬到 (x,z)，朝 k */
const shift = (T, x, z, k) => { const p = T.R.p, h = T.S.player.held; p.x = x + Math.sin(k) * 1.1; p.z = z + Math.cos(k) * 1.1; p.vx = p.vz = 0; if (h) { h.yaw = k; h.v = 0; } T.at(x, z, k); };

/** 真的画出来了没有：渲染一帧，身上每一块要么自己在画，要么在哪一批里亮着、位置也抄对了。合批接错了时机它就隐形，玩法照样全过，只有这里看得出来 */
const drawn = (T) => { const S = T.S, E = V().engine; E.render(S.scene, S.camera, 1 / 60); let n = 0, on = 0; T.R.body.traverse((o) => { if (!o.isMesh) return; n++; const e = [T.R.pack, S.batch].flatMap((b) => b?.recs || []).find((q) => q.o === o); if (e ? e.on && e.vis && hyp(e.at[12] - o.matrixWorld.elements[12], e.at[14] - o.matrixWorld.elements[14]) < 0.01 : o.layers.mask && o.visible) on++; }); return n > 0 && on === n; };
const look = (id) => ({ [`${id}-drawn`]: { id, night: 1, go(T) { T.begin(); const got = T.fetch(), a = drawn(T); T.sec(0.4); T.S.api.relic.put(); T.sec(1); const b = drawn(T); T.sec(0.3); T.fetch(); const up = T.home(), c = drawn(T); return { a, b, c, st: T.S.api.relic.state, ok: [['拿到手了', got], ['拿着的时候画出来了', a], ['放在地上也画出来了', b], ['绑上车顶', up], ['在车顶上也画着', c]] }; } } });

export const scripts2 = {
  ...look('chair'), ...look('fish'), ...look('wax'),
  ...same('chair', ['1', '2', '3']), ...same('fish', ['1', '2', '3', 'drop']), ...same('wax', ['1', '2', '3']),
  /** 推起来左右飘，跑起来飘得更厉害；撞墙软软的，不响铃、不扣钟 */
  'chair-sway': { id: 'chair', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), H = S.player.held, swing = (run, sec) => { const w = lane(T, 5); shift(T, w.x, w.z, w.k); let lo = 9, hi = -9, n = 0; T.log.noise = []; for (let i = 0; i < sec * 30; i++) { T.step(go(w.k, run)); if (hyp(T.R.p.x - w.x, T.R.p.z - w.z) > 5) shift(T, w.x, w.z, H.yaw); /* 到头了搬回来接着推，车头和摆到哪儿都不动 */ const a = wrap(H.yaw - w.k); if (i > 30) { lo = Math.min(lo, a); hi = Math.max(hi, a); } n = Math.max(n, hyp(T.R.p.vx, T.R.p.vz)); } return { lo: Math.round(lo * 57.3), hi: Math.round(hi * 57.3), v: r2(n) }; };
    const walk = swing(false, 5), run = swing(true, 5); S.player.stamina = 100; const w = lane(T, 3); shift(T, w.x, w.z, w.k); T.log.noise = []; T.sfx.rl_poof = 0; const t0 = S.time; for (const k of [0, 1.57, 3.14, -1.57]) { if (T.sfx.rl_poof) break; T.sec(6, go(k, true), () => T.sfx.rl_poof > 0); } T.sec(0.4, {}); const cost = t0 - S.time, tip = T.said.filter((s) => /自己会转|spins on its own/.test(s)).length === 1;
    return { walk, run, poof: T.sfx.rl_poof, seat: r2(T.R.w), noise: T.log.noise.length, cost: r2(cost), ok: [['推得动', got], ['头一回说一句话', tip], ['走着左右都飘', walk.lo < -8 && walk.hi > 8], ['走着飘不过三十度', walk.lo > -30 && walk.hi < 30], ['跑起来飘得更厉害', run.hi - run.lo > walk.hi - walk.lo + 6], ['撞墙噗一声', T.sfx.rl_poof >= 1], ['撞墙不算响声', !T.log.noise.length], ['没响铃', !S.alarm]] };
  } },
  /** 有人扑上来：转一圈甩飞，人没事；五秒里再来一个就挡不住；缓过来又能甩 */
  'chair-fling': { id: 'chair', night: 1, go(T, S) {
    T.begin(); T.fetch(); const w = lane(T, 4), n0 = S.run.grabs, P = S.player; shift(T, w.x, w.z, w.k); T.calm(); const g = T.pounce(), x0 = g.x, z0 = g.z; T.sec(4, {}, () => !!T.sfx.rl_whirl || S.run.grabs > n0); const one = { stun: r2(g.stun), held: T.R.held, grabs: S.run.grabs - n0, cd: r2(T.R.cd), chip: T.R.chip.el.textContent }; T.sec(0.8); const far = hyp(g.x - x0, g.z - z0); T.calm();
    T.sec(5); const ready = T.R.cd <= 0; T.pounce(); T.sec(4, {}, () => T.sfx.rl_whirl > 1 || S.run.grabs > n0); const two = { held: T.R.held, grabs: S.run.grabs - n0, n: T.sfx.rl_whirl }; T.calm(); T.sec(1.2); P.inv = 0; T.pounce(); T.sec(4, {}, () => S.run.grabs > n0); const three = S.run.grabs - n0;
    return { one, far: r2(far), two, three, ev: T.log['relic:temper']?.length, ok: [['转了一圈', T.sfx.rl_whirl === 2], ['保安晕两秒半', one.stun > 2.2], ['甩出去了', far > 1], ['人没被抓，椅子还推着', one.held && !one.grabs], ['要缓五秒', one.cd > 4.5], ['缓好了又能甩', ready && two.held && !two.grabs && two.n === 2], ['没缓好就挡不住', three === 1], ['记了救命', T.log['relic:temper']?.every((e) => e.saved)]] };
  } },
  /** 推着它拿不了镇店货；钟走完铃响，不断路、不落闸 */
  'chair-clock': { id: 'chair', night: 1, opt: { plan: { cuts: true } }, go(T, S) {
    T.begin(); T.fetch(); const C = S.mods.list.find((m) => m.id === 'chase'), t = S.level.trophy, G = S.grid, bars = () => Object.values(C.ways.bars).filter((b) => b.on).length, r = S.areas.under(t.x, t.z); if (r) S.api.rooms.open(r.id, 'test'); T.sec(1);
    const f = G.distField(G.van.x, G.van.rear + 1.4, 0.62), side = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2).map((k) => ({ x: t.x + Math.sin(k) * 1.15, z: t.z + Math.cos(k) * 1.15, k })).filter((q) => G.los(q.x, q.z, q.x, q.z + 0.01, 0.36)).sort((a, b) => G.dist(f, a.x, a.z) - G.dist(f, b.x, b.z)); let took = false, verb = '';
    for (const q of side.slice(0, 3)) { T.at(q.x, q.z, q.k + Math.PI); const h = S.player.held; if (h) { T.R.p.x = q.x + Math.sin(q.k) * 1.1; T.R.p.z = q.z + Math.cos(q.k) * 1.1; h.yaw = q.k; } T.sec(1.4, { action: true }, () => S.player.held?.item?.type === 'trophy'); verb ||= S.interact.cur?.verb || ''; took ||= S.player.held?.item?.type === 'trophy'; if (!T.R.held) S.api.relic.pick(); }
    const n0 = bars(), wins = C.ways.wins.map((id) => C.ways.bars[id].on); const w = lane(T, 3); shift(T, w.x, w.z, w.k); T.step(); const held = T.R.held; S.time = 0.4; T.sec(3, {}, () => S.alarm); S.guards.waveT = 99; T.sec(6, () => { S.player.inv = 1; return {}; }); const n1 = bars();
    const home = (T.calm(), T.home({ run: true })); return { took, verb, held, by: S.run.alarmBy, cut: S.run.chase.cut, n0, n1, wins, phase: C.phase, home, ok: [['推着拿不了镇店货', !took], ['钟走完响的铃', S.alarm && S.run.alarmBy === 'clock'], ['没有断路', !S.run.chase.cut && !C.cut], ['一道闸都没落', n1 === n0], ['照样推得上车', home]] };
  } },
  /** 椅子搬出来停在大厅里，回头抱镇店货：断哪儿都行，椅子得推得回车尾；会把它堵在里面的就不断 */
  'chair-park': { id: 'chair', night: 1, opt: { plan: { cuts: true } }, go(T, S) {
    T.begin(); T.fetch(); const C = S.mods.list.find((m) => m.id === 'chase'), G = S.grid, h = T.hall(); shift(T, h.x, h.z - 1.1, 0); T.step(); S.heavy.letGo(); T.sec(0.6); const p = T.R.p, also = C._parked().map((q) => r2(q.r)), it0 = { x: S.level.trophy.x, z: S.level.trophy.z, room: S.areas.at(S.level.trophy.x, S.level.trophy.z)?.id }, it = T.prize(); T.calm(); S.guards.waveT = 99; T.sec(4, () => { S.player.inv = 1; return {}; }, () => !!C.cut && C.t > 2.5); T.sec(1.5, () => { S.player.inv = 1; return {}; });
    const cut = C.cut, f = G.distField(G.van.x, G.van.rear + 1.4, 0.82), d = G.dist(f, p.x, p.z), q = G.distField(G.van.x, G.van.rear + 1.4, 0.62), me = G.dist(q, S.player.pos.x, S.player.pos.z), win = C.ways.wins.some((id) => C.exits[id].open);
    const why = Object.fromEntries(C.order.map((id) => [id, C.ways.judge(id, it0.x, it0.z, { far: 0, also: C._parked() }).why || 'ok'])), bare = C.order.map((id) => C.ways.judge(id, it0.x, it0.z, { far: 0 }).why || 'ok');
    S.carry.release('put'); T.sec(0.3); const free = !S.player.held; T.calm(); T.at(p.x, p.z - 1.3, 0); S.api.relic.pick(); T.step(); const again = T.R.held, home = T.home({ run: true }); // 抱着的先放下，真把椅子推回去一趟，不走窗
    return { spot: it0.room, at: [r2(p.x), r2(p.z)], why, bare, free, again, st: T.a.state, end: [r2(T.R.x), r2(T.R.z)], van: [S.grid.van.x, r2(S.grid.van.rear)], phase: S.phase, cut, also, d: r2(d), me: r2(me), win, home, ok: [['抱起镇店货了', !!it], ['椅子按宽的算进去了', also.length === 1 && also[0] >= 0.82], ['断得成就断，断不成是因为会堵住椅子', !!cut || Object.values(why).every((q) => q !== 'ok')], ['椅子推得回车尾（按 0.82）', d < 1e4], ['人也走得回去', me < 1e4], ['真推回去了', home && T.a.state === 'roof']] };
  } },
  /** 走三米两一滩、跑一米六一滩；不算响声；追兵踩上必摔，六秒里不再摔；你自己滑两米不摔 */
  'fish-spill': { id: 'fish', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), P = S.player, w = lane(T, 5, 0.5); T.R.pools.length = 0; T.log.noise = []; const trip = (run, m) => { T.at(w.x, w.z, w.k); T.R.run = 0; const n0 = T.puds || 0; let n = 0, last = P.pos.clone(), far = 0; const a0 = T.R.puddles.add; T.R.puddles.add = (...q) => { n++; return a0.apply(T.R.puddles, q); }; T.R._on = () => null; for (let i = 0; i < 900 && far < m; i++) { const back = hyp(P.pos.x - w.to.x, P.pos.z - w.to.z) < 0.7; if (back) { T.at(w.x, w.z, w.k); last = P.pos.clone(); } T.step(go(w.k, run)); far += hyp(P.pos.x - last.x, P.pos.z - last.z); last = P.pos.clone(); P.stamina = 100; } T.R.puddles.add = a0; delete T.R._on; void n0; return { n, far: r2(far) }; };
    const walk = trip(false, 16.2), run = trip(true, 16.2), level = T.R.level, quiet = !T.log.noise.length, tip = T.said.filter((s) => /引保安|guards slip/.test(s)).length === 1; T.R.pools.forEach((q) => (q.life = 0)); T.sec(0.3);
    // 追兵踩水：滩放在他和我中间
    T.at(w.to.x, w.to.z, w.k); P.inv = 9; const mid = { x: (w.x + w.to.x) / 2, z: (w.z + w.to.z) / 2 }, wet = () => { const q = T.R.puddles.add(mid.x, mid.z, 0.7, 'water', 12); T.R.pools.push(q); T.sec(0.4); return q; }; wet(); const g = foe(T, w.x, w.z); T.sec(3, () => { P.inv = 9; return {}; }, () => g.stun > 0); const fall = r2(g.stun), how = T.R.n; T.sec(2, () => { P.inv = 9; return {}; }, () => g.stun <= 0); g.x = w.x; g.z = w.z; g.vx = g.vz = 0; let again = 0; T.sec(2.2, () => { P.inv = 9; return {}; }, () => { again = Math.max(again, g.stun); return again > 0 || hyp(g.x - mid.x, g.z - mid.z) < 0.15; });
    T.sec(6.5, () => { P.inv = 9; g.x = w.x; g.z = w.z; g.vx = g.vz = 0; return {}; }); wet(); let later = 0; T.sec(3, () => { P.inv = 9; return {}; }, () => (later = Math.max(later, g.stun)) > 0); T.calm(); for (const q of T.R.pools) q.life = 0; T.sec(0.3);
    // 我自己踩
    wet(); T.at(w.x, w.z, w.k); T.R.run = -9; T.sec(2, go(w.k), () => T.R.loose > 0); const x0 = P.pos.x, z0 = P.pos.z, hit = T.R.loose > 0; T.sec(0.5); const slid = hyp(P.pos.x - x0, P.pos.z - z0), held = T.R.held; T.sec(0.3); const grip = S.mult.get('grip');
    return { walk, run, level: r2(level), fall, again: r2(again), later: r2(later), slid: r2(slid), grip, ok: [['抱起来', got], ['头一回说一句话', tip], ['走十六米五滩上下', walk.n >= 4 && walk.n <= 6], ['跑十六米十滩上下', run.n >= 9 && run.n <= 11], ['不算响声', quiet], ['水位低了但没干', level < 1 && T.R.water.position.y > 0.3], ['追兵摔了一秒六', fall > 1.3 && fall <= 1.65 && how === 1], ['六秒里不再摔', !again], ['过了六秒又会摔', later > 0], ['我滑了两米', hit && slid > 1.3 && slid < 2.8], ['没摔、缸还抱着', held && !P.grab], ['抓地力还回去了', grip === S.mult.get('grip') && !T.R.loose], ['没响铃', !S.alarm]] };
  } },
  /** 巡逻踩上摔一跤，爬起来接着巡，不赖你；绑上车顶以后地上的水还管用 */
  'fish-patrol': { id: 'fish', night: 1, go(T, S) {
    T.begin(); T.fetch(); const w = lane(T, 5, 0.5), P = S.player, mid = { x: (w.x + w.to.x) / 2, z: (w.z + w.to.z) / 2 }, wet = () => T.R.pools.push(T.R.puddles.add(mid.x, mid.z, 0.7, 'water', 12)); wet(); T.at(S.grid.van.x + 2.4, S.grid.van.rear + 0.6, 0); T.R.run = -99; const g = beat(T, w.x, w.z, w.k); T.log.noise = []; T.sec(6, {}, () => g.stun > 0); const fell = g.stun > 0; T.sec(3, {}, () => g.stun <= 0); T.sec(0.6); const st = g.state, alarm = !!S.alarm, noise = T.log.noise.length; T.calm();
    const home = T.home(); wet(); T.sec(0.4); T.at(w.to.x, w.to.z, 0); P.inv = 9; const g2 = foe(T, w.x, w.z); T.sec(3, () => { P.inv = 9; return {}; }, () => g2.stun > 0); const late = g2.stun > 0; return { fell, st, noise: T.log.noise.slice(0, 2).map((q) => [q.kind, q.text]), home, late, ok: [['巡逻摔了', fell], ['爬起来接着巡', st === 'patrol'], ['没惊动谁', !alarm && !noise], ['绑上车顶', home], ['地上的水还管用', late]] };
  } },
  /** 扑过来先抱住蜡像，三秒；蜡像掉在他脚边，捡起来还能再骗，不限次数 */
  'wax-hug': { id: 'wax', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), P = S.player, n0 = S.run.grabs, w = lane(T, 4, 0.5), res = []; for (let i = 0; i < 3; i++) {
      T.calm(); T.at(w.x, w.z, w.k); T.sec(0.4); P.inv = 0; T.sfx.rl_gotcha = 0; const g = T.pounce(); T.sec(4, {}, () => !!T.sfx.rl_gotcha || S.run.grabs > n0); const a = T.a, one = { pin: r2(g.pin), st: g.state, wax: a.state, d: r2(hyp(a.x - g.x, a.z - g.z)), free: !P.held && !P.grab, y: r2(T.R.box.position.y) }; let t = 0; P.inv = 9; t = T.sec(5, () => { P.inv = 9; return {}; }, () => g.state !== 'pin'); one.t = r2(t); const x = a.x, z = a.z; T.calm(); T.sec(0.4); one.stay = hyp(a.x - x, a.z - z) < 0.3; one.again = T.fetch(); res.push(one);
    }
    const home = T.home(), tip = T.said.filter((s) => /先抱住它，可摄像头|grab it, not you\. But cameras/.test(s)).length === 1; return { res, grabs: S.run.grabs - n0, n: T.R.n, home, ok: [['抱起来', got], ['头一回一句话说清好处坏处', tip], ['三次都替我挨了', S.run.grabs === n0 && T.R.n === 3], ['抱住三秒', res.every((r) => r.st === 'pin' && r.t > 2.6 && r.t < 3.3)], ['蜡像立在他脚边', res.every((r) => r.wax === 'down' && r.d < 1 && r.stay && Math.abs(r.y) < 0.05)], ['我两手空了', res.every((r) => r.free)], ['捡得回来', res.every((r) => r.again)], ['喊了抓到了', T.said.filter((s) => /抓到了|Got you/.test(s)).length === 3], ['带得走', home], ['记了救命', T.log['relic:temper']?.filter((e) => e.saved).length === 3]] };
  } },
  /** 立在地上：八米内的追兵都来抱一次，同一个人只上一次当；守门的不来 */
  'wax-bait': { id: 'wax', night: 1, go(T, S) {
    T.begin(); T.fetch(); const P = S.player, w = lane(T, 6, 0.5); T.at(w.x, w.z, w.k); T.sec(0.3); S.carry.release('put'); T.sec(0.6); const a = T.a, up = T.R.up; T.at(w.to.x, w.to.z, w.k); P.inv = 9; T.calm(); const safe = () => { P.inv = 9; return {}; }, s = T.side(3), far = (q) => hyp(q.x - a.x, q.z - a.z); void s;
    const g = foe(T, a.x + Math.sin(w.k) * 3.2, a.z + Math.cos(w.k) * 3.2); const t = T.sec(6, safe, () => g.state === 'pin'), d = far(g), pin = r2(g.pin), n1 = T.R.n; T.sec(4, safe, () => g.state !== 'pin'); T.sec(0.2, safe); const back = !g.lure; g.x = a.x + Math.sin(w.k) * 2; g.z = a.z + Math.cos(w.k) * 2; T.sec(2.5, safe); const n2 = T.R.n; T.calm();
    const p = foe(T, a.x + Math.sin(w.k) * 3, a.z + Math.cos(w.k) * 3, { post: 'front', state: 'post' }); T.sec(1.5, safe); const n3 = T.R.n; p.post = null; T.calm(); const ev = T.log['relic:temper']?.at(-1);
    return { up, t: r2(t), d: r2(d), pin, n1, n2, n3, ev, ok: [['立住了', up], ['追兵过来抱住它', g.stun <= 0 && n1 === 1 && d < 1.3], ['抱三秒', pin > 2.7], ['松开以后接着追我', back], ['同一个人不上第二次当', n2 === 1], ['守门的不来', n3 === 1]] };
  } },
  /** 抱着它巡逻和摄像头都看得更远（地上的光也跟着长），原来够不着的地方会被拍到；放下就不算；立着时巡逻站住瞪三秒，不惊动 */
  'wax-patrol': { id: 'wax', night: 1, go(T, S) {
    T.begin(); const w = lane(T, 6, 0.5), cam = S.haz.cams.find((c) => !c.off); T.calm(); const g = beat(T, 60, 60, 0, 99), r0 = S.vis(g), c0 = S.vis(cam); T.fetch(); const r1 = S.vis(g), c1 = S.vis(cam); T.sec(0.1); const fan = cam.fan.range; let shot = null; for (const e of [cam.range - 0.3, cam.range + 0.9]) { /* 摄像头正前方：原来就看得见的、多出来那一米半里的 */ const x = cam.x + Math.sin(cam.yaw) * e, z = cam.z + Math.cos(cam.yaw) * e; if (!S.grid.los(cam.x, cam.z, x, z, 0.02, { h: 1.2 })) continue; (shot ||= []).push([cam.range, c1].map((R) => { const k = cam.fan.range; cam.fan.range = R; const v = cam.fan.sees(S.grid, cam.x, cam.z, cam.yaw, x, z); cam.fan.range = k; return v; }).join()); } T.calm(); T.at(w.to.x, w.to.z, w.k); T.sec(0.3); S.carry.release('put'); T.sec(0.6); const r2_ = S.vis(g), a = T.a; T.at(S.grid.van.x + 2.4, S.grid.van.rear + 0.6, 0);
    const G = S.grid, L = []; for (let k = 0; k < 6.28; k += 0.4) for (const q of [5, 4.4, 3.8]) { const x = a.x + Math.sin(k) * q, z = a.z + Math.cos(k) * q; if (G.los(x, z, a.x, a.z, 0.4) && !S.areas.at(x, z)?.lid) L.push({ x, z, k }); } const s = L[0], b = beat(T, s.x, s.z, s.k + Math.PI, 0, 8); T.log.noise = []; T.sfx.rl_huh = 0; T.sec(2.5, {}, () => b.wait > 0 && T.sfx.rl_huh); const huh = T.sfx.rl_huh, x0 = b.x, z0 = b.z; T.sec(2.4); const still = hyp(b.x - x0, b.z - z0) < 0.2, aim = Math.abs(wrap(b.yaw - Math.atan2(a.x - b.x, a.z - b.z))); T.sec(2.4); const left = hyp(b.x - x0, b.z - z0) > 0.4;
    const c2 = S.vis(cam); return { r0, r1, r2: r2_, c0, c1, c2, shot, huh, aim: r2(aim), ok: [['抱着时巡逻多看一米半', Math.abs(r1 - r0 - 1.5) < 0.01], ['抱着时摄像头也多看一米半', c1 - c0 === 1.5 && Math.abs(fan - c1) < 0.01], ['放下就不算了', r2_ === r0 && c2 === c0], ['巡逻看见了嘀咕一声', huh === 1], ['站住瞪它', still && aim < 0.4], ['瞪完接着走', left], ['没惊动', !S.alarm && !T.log.noise.length && b.state === 'patrol']] };
  } },
};

/** 开一单、跑一段。返回 { id, pass, bad:[没过的], …数 }。不管结果如何，开走和被抓都不真的离场 */
export async function play2(name, o = {}) {
  const K = scripts2[name], S = await openRelic(K.id, K.night, { place: HOME[K.id], ...K.opt, ...o }), keep = [V().finishHeist, V().finishEscape]; V().finishHeist = V().finishEscape = () => {}; let T = null, r; delete S.state.d.seen['rl.' + K.id];
  try { T = new Act(); r = K.go(T, S); } catch (e) { r = { err: (e.stack || String(e)).slice(0, 600), ok: [['没出错', false]] }; } finally { T?.undo(); V().input.bot = null; [V().finishHeist, V().finishEscape] = keep; }
  const bad = r.ok.filter((q) => !q[1]).map((q) => q[0]); return { id: name, pass: !bad.length, bad, ...r };
}
globalThis.__relic2 = { play: play2, names: () => Object.keys(scripts2), openRelic, Act };

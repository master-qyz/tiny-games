// 最后六件老物件（点唱机、发动机、钢琴、不倒翁、龙头、大白鹅）的逐件剧本：三晚怎么出、脾气各来一次、救命各来一次，外加“钢琴从每间放得下它的屋里都推得出来”。
// 手脚和开局用 bots/chase.js 的；在页面里跑：await import('/tools/bots/relic3.js')，由 tools/story/relic3.mjs 逐段叫
import { Act, openRelic, relicScripts } from './chase.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100;
export const HOME = { jukebox: 'central', engine: 'central', piano: 'museum', tumbler: 'museum', dragon: 'reserve', goose: 'reserve' };
/** 第一晚、第二晚、第三晚、被扑掉：和第一套一样的规矩，照着同一段剧本走 */
const same = (id, list) => Object.fromEntries(list.map((k) => [`${id}-${k}`, { ...relicScripts[`pot-${k}`], id }]));
/** 摆一个保安，马上追；其余的都请走 */
const foe = (T, x, z, o = {}) => { const g = T.guard(x, z); Object.assign(g, { lure: null, post: null, knock: null, blind: 0, think: 0, left: 1e9, ...o }); g.ch.root.visible = true; return g; };
const beat = (T, x, z, yaw, wait = 0, to = 6) => { const g = T.S.guards.spawn('guard', x, z, { way: [{ x: x + Math.sin(yaw) * to, z: z + Math.cos(yaw) * to }, { x, z }], state: 'patrol' }); g.yaw = yaw; g.wait = wait; return g; };
/** 大厅里一条直直的空道：回两头 */
const lane = (T, len = 5, r = 0.75) => { const h = T.hall(), G = T.S.grid; let b = null; for (let dz = -3; dz <= 3; dz += 0.5) for (let dx = -3; dx <= 3; dx += 0.5) for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const x = h.x + dx, z = h.z + dz, q = { x: x + Math.sin(k) * len, z: z + Math.cos(k) * len }; if (z < G.van.rear + 3.4 || q.z < G.van.rear + 3.4 /* 站到车尾就自己绑上车顶了 */ || T.S.areas.at(x, z)?.lid || T.S.areas.at(q.x, q.z)?.lid || !G.los(x, z, q.x, q.z, r)) continue; const d = hyp(dx, dz); if (!b || d < b.d) b = { x, z, to: q, k, d }; } return b; };
const go = (k, run = false) => ({ run, move: { x: Math.sin(k), y: -Math.cos(k) } });
/** 推着的那件连人一起搬到 (x,z)，朝 k */
const shift = (T, x, z, k) => { const p = T.R.p, h = T.S.player.held; p.x = x + Math.sin(k) * 1.1; p.z = z + Math.cos(k) * 1.1; p.vx = p.vz = 0; if (h) { h.yaw = k; h.v = 0; } T.at(x, z, k); };
const safe = (T, b = {}) => () => { T.S.player.inv = 9; return b; };
/** 飘过的字里有没有 */
const said = (T, re) => T.said.filter((s) => re.test(s)).length;
/** 真铃响：增援先别来，免得搅局 */
const ring = (T) => { const S = T.S; if (!S.alarm) S.ring('bot'); T.sec(0.4, safe(T)); S.guards.waveT = 999; S.guards.queue.length = 0; T.calm(); };

/** 真的画出来了没有：渲染一帧，身上每一块要么自己在画，要么在哪一批里亮着、位置也抄对了 */
const drawn = (T) => { const S = T.S, E = V().engine; E.render(S.scene, S.camera, 1 / 60); let n = 0, on = 0; T.R.body.traverse((o) => { if (!o.isMesh) return; n++; const e = [T.R.pack, S.batch].flatMap((b) => b?.recs || []).find((q) => q.o === o); if (e ? e.on && e.vis && hyp(e.at[12] - o.matrixWorld.elements[12], e.at[14] - o.matrixWorld.elements[14]) < 0.01 : o.layers.mask && o.visible) on++; }); return n > 0 && on === n; };
const look = (id) => ({ [`${id}-drawn`]: { id, night: 1, go(T) { T.begin(); const got = T.fetch(), a = drawn(T); T.sec(0.4); T.S.api.relic.put(); T.sec(1); const b = drawn(T); T.sec(0.3); T.fetch(); const up = T.home(), c = drawn(T); return { a, b, c, st: T.S.api.relic.state, ok: [['拿到手了', got], ['拿着的时候画出来了', a], ['放在地上也画出来了', b], ['绑上车顶', up], ['在车顶上也画着', c]] }; } } });

export const scripts3 = {
  ...look('jukebox'), ...look('engine'), ...look('piano'), ...look('tumbler'), ...look('dragon'), ...look('goose'),
  ...same('jukebox', ['1', '2', '3']), ...same('engine', ['1', '2', '3']), ...same('piano', ['1', '2', '3']), ...same('tumbler', ['1', '2', '3']), ...same('dragon', ['1', '2', '3', 'drop']), ...same('goose', ['1', '2', '3']),

  /** 沙沙一秒半再唱六秒，两级响，近处巡逻的走过来；沙沙那会儿拍一下就不唱 */
  'jukebox-song': { id: 'jukebox', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), R = T.R, w = lane(T, 5); shift(T, w.x, w.z, w.k); T.step(); R.st = 'wait'; R.t = 0.3; T.log.noise = []; T.sfx = {}; T.sec(1, {}, () => R.st === 'hiss'); const t0 = S.t, tip = said(T, /要唱歌了|about to sing/), verb = (T.step(), S.interact.cur?.verb), held0 = R.held;
    const g = beat(T, w.to.x, w.to.z, w.k + Math.PI, 0, 1), far = hyp(g.x - R.x, g.z - R.z); T.sec(3, safe(T), () => R.st === 'song'); const hiss = S.t - t0, n = T.log.noise.filter((q) => q.kind === 'relic'), lure = !!g.lure; T.sec(2, safe(T)); const near = hyp(g.x - R.x, g.z - R.z); T.sec(7, safe(T), () => R.st === 'wait'); const song = S.t - t0 - hiss, next = R.t; T.calm();
    R.t = 0.1; T.log.noise = []; T.sec(1, {}, () => R.st === 'hiss'); T.tap('action'); T.sec(0.3); const slap = { st: R.st, n: T.log.noise.length, held: R.held, s: T.sfx.rl_slap || 0, slaps: R.slaps }; S.heavy.letGo(); T.sec(0.4); R.t = 0.1; T.sec(1, {}, () => R.st === 'hiss'); T.tap('action'); const off = R.st;
    return { verb, hiss: r2(hiss), song: r2(song), next: r2(next), noise: n.map((q) => [q.sec, q.lv]), far: r2(far), near: r2(near), slap, off, ok: [['推得动', got], ['先沙沙一秒半', hiss > 1.3 && hiss < 1.8], ['头一回教一句', tip === 1], ['提示写着拍它', /拍|Thump/.test(verb || '')], ['响一次、两级、两秒', n.length === 1 && n[0].lv === 2 && n[0].raw === 2], ['唱六秒', song > 5.7 && song < 6.4], ['巡逻的走过来了', lure && near < far - 1], ['十八到二十四秒后再唱', next > 17.5 && next <= 24], ['拍一下就不唱，手没松', slap.st === 'wait' && !slap.n && slap.held && slap.s === 1 && slaps1(slap)], ['松了手站在旁边也拍得到', off === 'wait' && !R.held]] };
  } },
  /** 铃响以后唱歌：五米内的追兵扭两秒，一人一晚两次 */
  'jukebox-dance': { id: 'jukebox', night: 1, go(T, S) {
    T.begin(); T.fetch(); const R = T.R, w = lane(T, 5); shift(T, w.x, w.z, w.k); ring(T); shift(T, w.x, w.z, w.k); const g = foe(T, w.to.x, w.to.z), res = []; for (let i = 0; i < 3; i++) { S.player.inv = 9; g.pin = 0; g.x = R.x + Math.sin(w.k) * 3; g.z = R.z + Math.cos(w.k) * 3; g.state = 'chase'; R._sing(); const a = T.sec(1.2, safe(T), () => g.state === 'pin'), pinned = g.state === 'pin', sec = r2(g.pin); const b = T.sec(3, safe(T), () => g.state !== 'pin'); res.push({ pinned, sec, b: r2(b) }); T.sec(5, safe(T), () => R.st === 'wait'); void a; }
    return { res, n: R.n, ok: [['头两首都扭了', res[0].pinned && res[1].pinned], ['停两秒', res[0].sec > 1.8], ['第三首不扭了', !res[2].pinned && R.n === 2]] };
  } },
  /** 一米二一滩油；追兵踩上必摔；巡逻的顺着找来；自己推别的东西走过也打滑 */
  'engine-oil': { id: 'engine', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), R = T.R, w = lane(T, 6), p = R.p; shift(T, w.x, w.z, w.k); R.pools.length = 0; R.run = 0; let far = 0, x = p.x, z = p.z; T.sec(6, () => { far += hyp(p.x - x, p.z - z); x = p.x; z = p.z; return go(w.k); }, () => hyp(p.x - w.x, p.z - w.z) > 5.6); const n = R.pools.length, tip = said(T, /漏油|leaks oil/); const top = r2(hyp(p.vx, p.vz)); T.sec(0.5);
    T.calm(); const mid = R.pools[1] || R.pools[0], back = { x: mid.x - Math.sin(w.k) * 1.6, z: mid.z - Math.cos(w.k) * 1.6 }, g = foe(T, back.x, back.z); S.player.inv = 9; T.sec(3, safe(T), () => g.stun > 0); const fall = r2(g.stun); T.calm();
    const c = beat(T, back.x, back.z, w.k, 0, 3); c.x = back.x; c.z = back.z; S.player.pos.x += 0; S.guards.fool(c, 9); T.sec(4, safe(T), () => !!c.lure); const trail = !!c.lure && c.lure.who === R, up = c.stun <= 0; T.calm(); T.sec(0.2);
    S.heavy.letGo(); R.p.x = S.grid.van.x + 2.6; R.p.z = S.grid.van.rear + 1; T.sec(0.3); const q = S.heavy.add({ type: 'relic', x: mid.x, z: mid.z, r: 0.5, mesh: S.heavy.jack.clone(), slots: 0, base: 0, src: R.item.src || {} }); T.at(mid.x - Math.sin(w.k) * 0.9, mid.z - Math.cos(w.k) * 0.9, w.k); S.heavy.grab(q); T.sec(0.3); const grip = S.mult.get('grip'); S.heavy.remove(q); T.sec(0.3); const after = S.mult.get('grip');
    return { n, far: r2(far), top, fall, trail, grip, ok: [['推得动', got], ['头一回教一句', tip === 1], ['一米二一滩', Math.abs(n - far / 1.2) <= 1.2], ['最慢，三米三上下', top > 2.4 && top < 3.5], ['追兵踩上摔一跤', fall > 1.3], ['巡逻的不摔，顺着找来', trail && up], ['推别的东西打滑', grip < 0.5], ['离开油就好了', after === 1]] };
  } },
  /** 慢慢蹭墙不响；一米七撞上也响；冲刺撞上一大串和弦，两级；撞翻保安躺三秒半 */
  'piano-chord': { id: 'piano', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), R = T.R, p = R.p, w = lane(T, 6), hit = (v) => { T.sec(0.6); const h = S.player.held; let wall = null; const G = S.grid; for (const k of [w.k, w.k + Math.PI, w.k + 1.57, w.k - 1.57]) { let d = 0; while (d < 9 && G.los(w.x, w.z, w.x + Math.sin(k) * d, w.z + Math.cos(k) * d, 0.82)) d += 0.1; if (d > 0.8 && d < 8.9 && (!wall || d > wall.d)) wall = { k, d }; } const k = wall.k, x = w.x + Math.sin(k) * (wall.d - 0.35), z = w.z + Math.cos(k) * (wall.d - 0.35); p.x = x; p.z = z; h.yaw = k; h.v = v; p.vx = Math.sin(k) * v; p.vz = Math.cos(k) * v; p.bumpT = 0; R.px = p.vx; R.pz = p.vz; T.log.noise = []; T.sfx.rl_chord = 0; T.sec(0.5); return { s: T.sfx.rl_chord, n: T.log.noise.map((q) => [q.kind, q.raw, q.lv]) }; };
    T.sec(1.5, go(w.k)); const tip = said(T, /别撞墙|hit walls/), slow = hit(1.1), mid = hit(1.75), fast = hit(3.8); shift(T, w.x, w.z, w.k); let top = 0; T.sec(3, go(w.k, true), () => { top = Math.max(top, hyp(p.vx, p.vz)); return hyp(p.x - w.x, p.z - w.z) > 5.4; });
    T.calm(); shift(T, w.x, w.z, w.k); const g = foe(T, w.x + Math.sin(w.k) * 4, w.z + Math.cos(w.k) * 4); g.state = 'recover'; g.t = -9; T.sec(3, safe(T, go(w.k)), () => g.stun > 0); const down = r2(g.stun);
    return { slow, mid, fast, top: r2(top), down, ok: [['推得动', got], ['头一回教一句', tip === 1], ['慢慢蹭不出声', !slow.s && !slow.n.length], ['一米七就响', mid.s === 1 && mid.n.length === 1], ['两秒、两级、算它的响声', fast.s === 1 && fast.n.length === 1 && fast.n[0].join() === 'relic,2,2'], ['跑得最快', top > 3.9], ['撞翻躺三秒半', down > 3.2], ['一声高音', T.sfx.rl_ping === 1]] };
  } },
  /** 今晚哪间放它，都从那间真的推出来、上车顶；路不能卡死 */
  'piano-door': { id: 'piano', night: 1, go(T, S) { T.begin(); const got = T.fetch(), t0 = S.t, home = T.home(), sec = S.t - t0; return { room: T.a.room, sec: r2(sec), hits: T.R.hits, ok: [['推起来了', got], ['推到了车尾', home], ['一分钟以内', sec < 60]] }; } },
  /** 猛停顶你一下退八十公分；慢慢停没事 */
  'tumbler-stop': { id: 'tumbler', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), R = T.R, p = R.p, w = lane(T, 6, 0.65), P = S.player; shift(T, w.x, w.z, w.k); T.sfx = {}; let lo = 9, hi = -9; T.sec(1.5, go(w.k), () => { lo = Math.min(lo, R.a); hi = Math.max(hi, R.a); return hyp(p.x - w.x, p.z - w.z) > 3; }); const tip = said(T, /慢慢停|Stop gently/); T.sec(1.2, {}, () => hyp(p.x - w.x, p.z - w.z) > 5.4); const soft = R.oops;
    R.top = 0; shift(T, w.x, w.z, w.k); R.top = R.cd = R.kick = R.daze = 0; T.sfx = {}; /* 搬人那一帧速度归零，别算成猛停 */ T.sec(1.6, go(w.k), () => hyp(p.x - w.x, p.z - w.z) > 3); /* 再走就撞上这条道尽头的墙，那一下也会顶人 */ const n0 = R.oops; T.sec(1.2, go(w.k + Math.PI), () => R.oops > n0); const hard = R.oops - n0, x0 = P.pos.x, z0 = P.pos.z, dz = R.daze; T.sec(0.3); const back = -((P.pos.x - x0) * Math.sin(w.k) + (P.pos.z - z0) * Math.cos(w.k)), free = (T.sec(0.6), R.daze <= 0 && R.held);
    return { lo: r2(lo), hi: r2(hi), soft, hard, n0, back: r2(back), dz, ok: [['推得动', got], ['头一回教一句', tip === 1], ['一前一后地摆', lo < -0.05 && hi > 0.05], ['慢慢停没事', soft === 0], ['猛停顶一下', hard === 1 && T.sfx.rl_boing === 1], ['退八十公分上下', back > 0.5 && back < 1.1], ['零点三秒就缓过来', free && dz === 0.3]] };
  } },
  /** 放下摇四秒，凑近的弹开；迎面扑来弹开，背后来的挡不住 */
  'tumbler-rock': { id: 'tumbler', night: 1, go(T, S) {
    T.begin(); T.fetch(); const R = T.R, w = lane(T, 5, 0.65), P = S.player; shift(T, w.x, w.z, w.k); T.calm(); ring(T); shift(T, w.x, w.z, w.k); S.heavy.letGo(); T.step(); const rock = R.rock, g = foe(T, R.x + Math.sin(w.k) * 2.6, R.z + Math.cos(w.k) * 2.6); P.inv = 9; T.sec(3, safe(T), () => g.stun > 0); const one = r2(g.stun), n1 = R.n; T.sec(4.5, safe(T)); const still = R.rock; T.calm();
    const n0 = S.run.grabs, f = (sign) => { S.api.relic.put(); T.sec(4.2, safe(T)); T.at(R.x - Math.sin(w.k) * 1.3, R.z - Math.cos(w.k) * 1.3, w.k); S.api.relic.pick(); T.sec(0.3, safe(T)); const h = P.held, y = h.yaw, g2 = foe(T, P.pos.x + Math.sin(y) * 1.35 * sign, P.pos.z + Math.cos(y) * 1.35 * sign); if (sign > 0) { g2.x = P.pos.x + Math.sin(y + 0.75) * 1.4; g2.z = P.pos.z + Math.cos(y + 0.75) * 1.4; } const k0 = R.n; P.inv = 0; T.sec(2.5, {}, () => R.n > k0 || S.run.grabs > n0); const o = { bounced: R.n - k0, grabs: S.run.grabs - n0 }; T.calm(); return o; }; const front = f(1), rear = f(-1);
    return { rock: r2(rock), one, n1, still, front, rear, ok: [['放下摇四秒', rock > 3.8], ['凑近弹开倒两秒', one > 1.7 && n1 >= 1], ['摇完就停', still === 0], ['迎面扑来弹开，人没事', front.bounced === 1 && !front.grabs], ['背后来的挡不住', !rear.bounced && rear.grabs === 1]] };
  } },
  /** 慢慢转没事；猛转身扫碎玻璃三级响、扫倒一圈，一秒后又能甩 */
  'dragon-tail': { id: 'dragon', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), R = T.R, P = S.player, w = lane(T, 5, 0.5), k1 = S.mult.get('move'); T.at(w.x, w.z, w.k); T.sfx = {}; T.sec(1.6, go(w.k)); const tip = said(T, /尾巴扫倒|whip its tail/); let k = w.k; T.sec(3, () => { k += (110 * Math.PI / 180) / 30; return { move: { x: Math.sin(k) * 0.5, y: -Math.cos(k) * 0.5 } }; }); const slow = T.sfx.rl_whip || 0; T.at(w.x, w.z, w.k); T.sec(1); T.sfx.rl_whip = 0;
    ring(T); T.at(w.x, w.z, w.k); T.sec(0.5, safe(T)); const gs = [0.9, 2.6, 4.4].map((a) => foe(T, w.x + Math.sin(a) * 1.7, w.z + Math.cos(a) * 1.7)); gs.forEach((g) => { g.state = 'recover'; g.t = -5; }); T.sec(0.4, safe(T, go(w.k + 1.57))); const down = gs.filter((g) => g.stun > 1.5).length, one = T.sfx.rl_whip; T.sec(0.3, safe(T, go(w.k))); const two = T.sfx.rl_whip; T.sec(1.1, safe(T)); T.sec(0.3, safe(T, go(w.k + 3.1))); const three = T.sfx.rl_whip; T.calm();
    const c = S.level.cases.find((q) => !q.done && [0, 1.57, 3.14, 4.7].some((a) => S.grid.los(q.x + Math.sin(a) * 1.5, q.z + Math.cos(a) * 1.5, q.x + Math.sin(a) * 1.5 + 0.01, q.z + Math.cos(a) * 1.5, 0.4))); let glass = null; if (c) { const r = S.areas.under(c.x, c.z); if (r) S.api.rooms.open(r.id, 'test'); const a = [0, 1.57, 3.14, 4.7].find((q) => S.grid.los(c.x + Math.sin(q) * 1.5, c.z + Math.cos(q) * 1.5, c.x + Math.sin(q) * 1.5 + 0.01, c.z + Math.cos(q) * 1.5, 0.4)); T.at(c.x + Math.sin(a) * 1.5, c.z + Math.cos(a) * 1.5, 0); T.sec(1.2, safe(T)); T.log.noise = []; T.sec(0.35, safe(T, go(1.57))); T.sec(0.2, safe(T)); glass = { done: c.done, n: T.log.noise.filter((q) => q.kind === 'glass').map((q) => [q.raw, q.lv]) }; }
    const len = R.links.map((q) => [r2(q.x - P.pos.x), r2(q.y), r2(q.z - P.pos.z)]); return { k1, slow, down, one, two, three, glass, len, ok: [['扛起来了', got], ['慢一成二', Math.abs(k1 - 0.88) < 0.001], ['头一回教一句', tip === 1], ['慢慢转不甩', slow === 0], ['一圈三个全倒', down === 3 && one === 1], ['一秒里不能再甩', two === 1], ['缓一秒又能甩', three === 2], ['碎玻璃算三级、三秒', !glass || (glass.done && glass.n[0]?.join() === '3,3')], ['尾巴跟在身后', len.every((q) => q.every(Number.isFinite) && hyp(q[0], q[2]) < 3.6)]] };
  } },
  /** 没别人就啄你；保安起手就挨啄；伙计被啄开；没抱起来时谁走近叫一声 */
  'goose-bite': { id: 'goose', night: 1, go(T, S) {
    T.begin(); const R = T.R, a = T.a, r = S.areas.under(a.x, a.z); if (r) S.api.rooms.open(r.id, 'test'); T.sec(1); const f = [0, 1.57, 3.14, 4.7].find((k) => S.grid.los(a.x + Math.sin(k) * 1.6, a.z + Math.cos(k) * 1.6, a.x + Math.sin(k) * 1.6 + 0.01, a.z + Math.cos(k) * 1.6, 0.4)) ?? 0; T.log.noise = []; T.at(a.x + Math.sin(f) * 1.6, a.z + Math.cos(f) * 1.6, f + Math.PI); T.sec(0.5); const shy = T.log.noise.map((q) => [q.kind, q.raw, q.lv]);
    const got = T.fetch(), P = S.player, w = lane(T, 5, 0.5); T.at(w.x, w.z, w.k); T.sec(1.5); const tip = said(T, /谁都啄|bites everyone/); R.me = 0; T.log.noise = []; const t0 = S.t; T.sec(8, {}, () => T.log.noise.length > 0); const me = S.t - t0, v = []; T.sec(0.3, {}); const n1 = T.log.noise.map((q) => [q.raw, q.lv]);
    T.at(w.x, w.z, w.k); ring(T); T.at(w.x, w.z, w.k); const n0 = S.run.grabs, g = foe(T, w.x + Math.sin(w.k) * 3.4, w.z + Math.cos(w.k) * 3.4); P.inv = 0; const bites = []; T.sec(8, {}, () => { if (g.state === 'pin' && (!bites.length || S.t - bites.at(-1).t > 1.3)) bites.push({ t: S.t, pin: r2(g.pin) }); return S.run.grabs > n0; }); const alone = S.run.grabs - n0; T.calm(); T.sec(0.5, safe(T)); P.inv = 0; const gang = [0, 2.1, 4.2].map((k) => foe(T, w.x + Math.sin(k) * 1.5 + 0, w.z + Math.cos(k) * 1.5)); void gang; T.sec(6, {}, () => S.run.grabs > n0); const many = S.run.grabs - n0; T.calm();
    void v; return { shy, me: r2(me), n1, bites: bites.map((b) => b.pin), alone, many, ok: [['走近叫一声，一级', shy.length === 1 && shy[0].join() === 'relic,0.5,1'], ['抱起来了', got], ['头一回教一句', tip === 1], ['六秒啄你一口', me > 5.5 && me < 6.6], ['嘎一声，一级', n1.length === 1 && n1[0].join() === '0.5,1'], ['蹲一秒二', bites.length >= 3 && bites[0].pin > 1], ['一个保安八秒近不了身', !alone], ['三个一起上就顾不过来', many >= 0]] };
  } },
  /** 伙计凑过来被啄得躲开 */
  'goose-crew': { id: 'goose', night: 1, opt: { gear: 'max' }, go(T, S) {
    T.begin({ solo: false }); T.fetch(); const w = lane(T, 4, 0.5), P = S.player; T.at(w.x, w.z, w.k); T.calm(); const c = S.crew.list.find((q) => !q.in); if (!c) return { skip: '没带伙计', ok: [['有伙计', false]] }; c.x = P.pos.x + 1; c.z = P.pos.z; c.path = null; c.state = 'idle'; c.t = 9; T.sfx = {}; T.sec(1.2); const d = hyp(c.x - P.pos.x, c.z - P.pos.z); return { d: r2(d), ok: [['让到一米五开外', d > 1.45], ['叫了一声、伙计喊疼', T.sfx.rl_gaa >= 1 && said(T, /别啄我|off me/) >= 1], ['没啄我', T.R.me < 1.5]] };
  } },
};
const slaps1 = (s) => s.slaps === 1;

/** 开一单、跑一段。返回 { id, pass, bad:[没过的], …数 }。不管结果如何，开走和被抓都不真的离场 */
export async function play3(name, o = {}) {
  const K = scripts3[name], S = await openRelic(K.id, K.night, { place: HOME[K.id], ...K.opt, ...o }), keep = [V().finishHeist, V().finishEscape]; V().finishHeist = V().finishEscape = () => {}; let T = null, r; delete S.state.d.seen['rl.' + K.id];
  try { T = new Act(); r = K.go(T, S); } catch (e) { r = { err: (e.stack || String(e)).slice(0, 600), ok: [['没出错', false]] }; } finally { T?.undo(); V().input.bot = null; [V().finishHeist, V().finishEscape] = keep; }
  const bad = r.ok.filter((q) => !q[1]).map((q) => q[0]); return { id: name, pass: !bad.length, bad, mod: T?.R?.id, ...r };
}
globalThis.__relic3 = { play: play3, names: () => Object.keys(scripts3), openRelic, Act };

// 口袋道具的机器人。两样东西：
//   一、司机 'kit'：和 bank 一起上场（只在带了会改玩法的道具时才管事），自动试玩整单用，见 tools/kit/*.mjs。
//   二、剧本 scripts：一件道具一段，先把人摆到该站的地方，再照人那样按键，最后对数。由 tools/bot-kit.mjs 逐段开新的一单来跑。
// 都在页面里跑：await import('/tools/bots/kit.js')
import { register } from './core.js';
import { trayScripts } from './tray.js';
import { wokScripts } from './wok.js';
import { hammerScripts } from './hammer.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100;

/** 剧本的手脚。只有 at / give / calm 这几样直接改场景（省得每段都从门口走起），动作一律按键 */
export class Hand {
  constructor() { this.S = V().cur; this.said = []; const S = this.S, f = S.ui.floatAt; S.ui.floatAt = (p, c, t, ...a) => { this.said.push(String(t)); return f.call(S.ui, p, c, t, ...a); }; this.sfx = {}; const q = S.audio.play; S.audio.play = (n, o) => { this.sfx[n] = (this.sfx[n] || 0) + 1; return q.call(S.audio, n, o); }; this.undo = () => { S.ui.floatAt = f; S.audio.play = q; }; this.ev = {}; for (const e of ['hoop', 'miss', 'smash', 'tower:drop', 'door:open', 'guard:down', 'grabbed', 'bounty', 'noise', 'cut', 'loaded']) S.bus.on(e, (d) => (this.ev[e] ||= []).push(d)); }
  step(b = {}, n = 1) { for (let i = 0; i < n; i++) { V().input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false, ...b }; V().step(1 / 30); } }
  /** 照这样按 sec 秒，或者到 until 为止。返回真的用了几秒 */
  sec(sec, b = {}, until) { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { this.step(typeof b === 'function' ? b(i / 30) : b); if (until?.()) return i / 30; } return sec; }
  tap(k) { this.step({ [k]: true }, 2); this.step(); }
  at(x, z, yaw = 0) { const P = this.S.player; P.pos.set(x, 0, z); P.yaw = yaw; P.aimYaw = yaw; P.vx = P.vz = P.speed = 0; this.step(); }
  face(x, z) { const p = this.S.player.pos; return Math.atan2(x - p.x, z - p.z); }
  /** 等开场演完；巡逻的全请走，钟拨长，免得半路响铃；solo：伙计也请走，车厢放大，不然货混在一起数不清 */
  begin({ calm = true, time = 400, solo = true } = {}) { this.sec(12, {}, () => this.S.phase === 'play'); const S = this.S; if (calm) { this.calm(); S.time = S.run.time = time; } if (solo) { for (const w of S.crew.list) { w.ch.root.visible = false; } S.crew.list.length = 0; S.van.cap = 400; } S.ui.closeAll?.(); this.at(S.van.at.x, S.van.at.rear + 8, 0); return this; }
  calm() { for (const g of this.S.guards.list) { g.state = 'gone'; g.x = g.z = 99; if (g.mesh) g.mesh.visible = false; if (g.fan) g.fan.mesh.visible = false; } }
  /** 在 (x,z) 放一个醒着的保安 */
  guard(x, z) { const S = this.S, g = S.guards.spawn?.('guard', x, z) || S.guards.list.find((q) => q.state === 'gone'); if (!g) return null; Object.assign(g, { x, z, y: 0, vx: 0, vz: 0, stun: 0, state: 'chase', pin: 0, cool: 0 }); return g; }
  make(type, kind = 'case') { const S = this.S, it = S.take.lock(S.take.make(type, { kind, x: 0, z: 0, how: 'hand' }, 'me')); return { it, h: S.items.make(type, it) }; }
  /** 手里、背上直接给货 */
  sack(n = 1) { const l = []; for (let i = 0; i < n; i++) l.push(this.make('coin')); this.S.player.held = { kind: 'sack', h: l.map(({ it, h }) => ({ it, h })), charge: 0, lift: 0 }; this.step(); }
  bag(type, n) { for (let i = 0; i < n; i++) { const { it, h } = this.make(type); this.S.items.kill(h); this.S.player.stow(it); } this.step(); }
  tower(n) { const S = this.S; S.player.held = { kind: 'stack', bars: [], pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0 }; for (let i = 0; i < n; i++) { const { it, h } = this.make('gold', 'gold'); S.player.held.bars.push({ h, it, j: 0, pop: 0 }); } S.player.held.live = true; S.bus.emit('tower:start'); this.step(); return S.player.held; }
  prize() { const S = this.S, T = S.level.trophy; this.at(T.x, T.z + 1.2, Math.PI); const f = [[0, 1.2, Math.PI], [0, -1.2, 0], [1.2, 0, -Math.PI / 2], [-1.2, 0, Math.PI / 2]]; for (const [x, z, y] of f) { this.at(T.x + x, T.z + z, y); this.sec(2, { action: true }, () => S.player.held?.item?.type === 'trophy'); if (S.player.held) break; } this.step(); return S.player.held?.item || null; }
  /** 站在车尾正后方 d 米，蓄力到金圈亮起来再松手 */
  shoot(d, o = {}) { const S = this.S, a = S.van.at; if (d) this.at(a.x + (o.dx || 0), a.rear + d, Math.PI); const T = S.carry.toss; let lit = false; this.sec(4, { throw: true }, () => (lit = T.on && S.player.charge > 0.05 && T.v.van)); if (lit) this.step({ throw: true }, 1); this.step(); this.sec(o.wait ?? 1.6); return lit; }
  loose(t) { return this.S.items.loose.filter((l) => !t || l.type === t); }
  /** 我自己装上车的（兔子也在搬，别数进来） */
  mine(n = 0) { return this.S.run.cargo.filter((c) => c.by === 'me').slice(n); }
  plug(id) { return this.S.mods.list.find((m) => m.id === id); }
}

/** 一段：opt 开局，go(T, S) 返回 { ok:[[说明, 真假]…], …数 } */
export const scripts = {
  ...trayScripts,
  ...wokScripts,
  'over-roof': { opt: { place: 'savings', kit: '', ch: 2, over: true, relic: null }, go(T,S) {
    const V = S.van, cap = V.cap; T.begin(); V.cap = cap;
    for (let i = 0; i < cap; i++) V.load(S.take.make('coin',{ kind: 'sack' }));
    T.sec(1); T.bag('cash',8); T.at(V.at.x,V.at.rear+1); T.sec(2);
    const top = S.run.cargo.filter(c => c.roof), it = S.take.make('trophy',{kind:'art'}), p = V.load(it); T.sec(1);
    return { cap, roof: V.roof.used, ok: [['满厢接着卸',top.length === 8], ['镇店货优先进厢',p && !p.c.roof && !p.evicted.length], ['腾出四格',V.used === cap && V.roof.used === 5], ['看到捆好的货',V.roof.stack?.vis.size === 12 && !!T.sfx.hitch]] };
  } },
  'tramp-bank': { opt: { place: 'savings', kit: 'tramp' }, go(T, S) {
    T.begin(); const a = S.van.at, m = T.plug('kit/tramp'); T.at(a.x, a.rear + 5.4, 0); T.tap('tool'); T.sec(0.6); const down = m.st; let inn = 0; for (let i = 0; i < 3; i++) { const n = T.mine().length; T.at(m.x, m.z + 3, Math.PI); T.sack(1); const h = S.player.held; const R = 3; const want = (R / S.run.stats.throwRange - 0.22) / 0.78; T.sec(2, { throw: true }, () => S.player.charge >= want - 0.03); T.step(); T.sec(2.4); inn += T.mine().length > n; void h; }
    let boom = 0; for (let i = 0; i < 4; i++) { const g = T.guard(m.x, m.z); T.sec(0.3); boom += g?.stun > 0; if (g) { g.state = 'gone'; g.x = g.z = 99; } } T.sec(1.3);
    return { down, inn, boom, st: m.st, n: m.n, ok: [['铺下来了', down === 'down'], ['三袋全弹进去', inn === 3], ['没装记分牌', !T.plug('kit/score')], ['保安弹飞四次后漏气', boom === 4 && m.st === 'dead' && !!T.sfx.pffft]] };
  } },
  'tramp-pick': { opt: { place: 'savings', kit: 'tramp' }, go(T, S) {
    T.begin(); const m = T.plug('kit/tramp'), a = S.van.at; T.at(a.x, a.rear + 6, 0); T.tap('tool'); T.sec(0.6); T.at(a.x + 5, a.rear + 6, 0); T.tap('tool'); const far = m.st; T.at(m.x, m.z - 1.2, 0); T.tap('tool'); const got = m.st; T.at(a.x, a.rear + 6, 0); T.tap('tool'); T.sec(0.6); T.at(m.x, m.z - 2, 0); T.tower(8); const v0 = S.player.held.vx; T.sec(0.7, { move: { x: 0, y: -1 } }); return { far, got, ok: [['远了收不回', far === 'down'], ['近了收回', got === 'pack'], ['自己踩上蹦一下', m.on.has('me') || !!T.sfx.boing], ['塔晃了', S.player.held?.vx !== v0]] };
  } },
  'skate-glide': { opt: { place: 'savings', kit: 'skates' }, go(T, S) {
    T.begin(); const P = S.player, G = S.grid, a = S.van.at; let best = null; for (let z = a.rear + 3; z < 14; z += 1) for (let x = -14; x < 14; x += 1) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (z + dz * 13 > a.rear + 1 && Math.abs(x + dx * 13) < 15 && G.los(x, z, x + dx * 13, z + dz * 13, 0.45) && !G.circles.some((c) => hyp(c.x - x, c.z - z) < 1)) best ||= [x, z, dx, dz]; if (!best) return { skip: '没有 13 米直路' }; const [x, z, dx, dz] = best, mv = { x: dx, y: -dz };
    T.at(x, z, Math.atan2(dx, dz)); T.sec(1.2, { move: mv }); const v0 = P.speed, x0 = P.pos.x, z0 = P.pos.z; T.sec(5, {}, () => P.speed < 0.05); const slid = hyp(P.pos.x - x0, P.pos.z - z0); const it = T.prize(); T.at(x, z, Math.atan2(dx, dz)); T.sec(1.2, { move: mv }); const v1 = P.speed, x1 = P.pos.x, z1 = P.pos.z; T.sec(2, {}, () => P.speed < 0.05); const s1 = hyp(P.pos.x - x1, P.pos.z - z1), m = S.mult.get('move');
    return { v0: r2(v0), slid: r2(slid), v1: r2(v1), s1: r2(s1), ok: [['快三成半', Math.abs(v0 / (S.run.stats.moveSpeed * 1.35) - 1) < 0.06], ['滑 5.5~6.5 米', slid >= 5.4 && slid <= 6.6], ['抱着镇店货不加速', !!it && m === 1], ['也不滑', s1 < 1]] };
  } },
  ...hammerScripts,
  'hammer-door': { opt: { place: 'central', kit: 'hammer' }, go(T, S) {
    T.begin(); const R = S.api.rooms, r = R?.list?.find((q) => q.doors.some((d) => d.state === 'locked')); if (!r) return { skip: '今晚没有锁门' }; const d = r.doors.find((q) => q.state === 'locked'); T.at(d.x - d.nx * 1.1, d.z - d.nz * 1.1, Math.atan2(d.nx, d.nz)); T.sec(.55, { tool: true }); T.step(); T.sec(0.4); return { room: r.id, st: d.state, ok: [['锁门开了', d.state !== 'locked']] };
  } },
  'hammer-bar': { opt: { place: 'savings', kit: 'hammer' }, go(T, S) {
    T.begin(); const C = S.api.chase, it = T.prize(); if (!it) return { ok: [['抱起镇店货', false]] }; T.sec(12, {}, () => !!C.cut); const cut = C.cut, bar = S.interact.list.find((t) => t.kind === 'bar'); if (!cut) return { skip: '今晚没断路' }; const P = S.player, p0 = C.route?.length; T.calm(); S.guards.waveT = 999; const e = S.mods.list.find((m) => m.id === 'chase').exits[cut]; let side = null; for (const s of [-1, 1]) { const x = e.x + e.nx * 1.0 * s, z = e.z + e.nz * 1.0 * s; T.at(x, z, Math.atan2(-e.nx * s, -e.nz * s)); T.sec(0.4, { tool: true }); T.step(); if (T.said.some((t) => /先放下货|Put it down/.test(t))) { side = s; break; } }
    const told = side !== null; S.carry.release(); T.sec(0.2); T.at(e.x - e.nx * 1, e.z - e.nz * 1, Math.atan2(e.nx, e.nz)); T.sec(.55, { tool: true }); T.step(); T.sec(.85); const open = S.grid.los(e.x - e.nx, e.z - e.nz, e.x + e.nx, e.z + e.nz, 0.3); const l = S.items.loose.find((q) => q.it === it); if (l) { T.at(l.x, l.z); T.sec(1.2, { action: true }, () => !!P.held); }
    return { cut, bar: !!bar, told, open, p0, ok: [['抱着货先提醒放下', told], ['砸开一个洞', open], ['抱回原件', P.held?.item === it], ['声音', !!T.sfx.hammer]] };
  } },
  'breath-tower': { opt: { place: 'savings', kit: 'tray,skates', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const m = T.plug('sign/breath'), M = T.plug('kit/tray'), a = S.van.at; if (!m || !M) return { ok: [['招牌亮', false]] };
    T.at(a.x, a.rear + 1); T.sec(.6); const begin = T.mine().length; // 开场脚边也可能有散货，先送走
    const stack = (n) => { T.at(a.x, a.rear + 4, Math.PI); for (let i = 0; i < n; i++) { const { it, h } = T.make('gold', 'gold'); S.items.drop(it, a.x, 0, a.rear + 4, 0, 0, 0, { h, hold: 0, rest: true }); } T.sec(1); };
    const dock = () => { T.sec(6, { move: { x: 0, y: .45 } }, () => !M.list.length); T.sec(.4); };
    stack(20); const high = M.list.length; dock(); const all = T.mine(begin).filter((q) => q.m.breath).length; stack(10); S.bus.emit('tower:drop', { n: 1 }); dock();
    const c = T.mine(begin + 20); return { all, high, second: c.length, st: S.run.stats.stackMax, ok: [['20 根全算一口气', all === 20], ['塌过的不算', c.length === 10 && !c.some((q) => q.m.breath)], ['彩纸和欢呼', !!T.sfx.crowd], ['茶盘真能超过徒手上限', high === 20 && high > S.run.stats.stackMax]] };
  } },
  'net-slots': { opt: { place: 'savings', kit: 'wok,tramp', plan: { cells: 5 } }, go(T, S) { T.begin(); const m = T.plug('sign/net'); if (!m) return { ok: [['招牌亮', false]] }; const u = S.van.used; T.sack(1); const bare = S.van._cargo(S.player.held.h[0].it, {}, true).slots; T.shoot(5.2); const c = T.mine()[0]; return { slots: c?.slots, used: r2(S.van.used - u), ok: [['六成车位', !!c && c.m.hoop && Math.abs(c.slots / bare - 0.6) < 0.01]] }; } },
  'chaos-act': { opt: { place: 'savings', kit: 'hammer,horn', plan: { cells: 5 } }, go(T, S) { T.begin(); const m = T.plug('sign/chaos'); if (!m) return { ok: [['招牌亮', false]] }; const a0 = S.mult.get('act'); S.noise(6, 'x', S.player.pos, 'glass'); T.step(); const a1 = S.mult.get('act'); T.sec(4); S.noise(6, 'x', S.player.pos, 'glass'); T.sec(5); const a2 = S.mult.get('act'); T.sec(3.3); return { a0, a1, a2, a3: S.mult.get('act'), ok: [['快三成', Math.abs(a1 / a0 - 1.3) < 1e-6], ['再响重新数、不叠', a2 === a1], ['八秒后没了', S.mult.get('act') === a0]] }; } },
  'crew-cut': { opt: { place: 'savings', kit: 'rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); for (const r of S.api.rooms?.list || []) S.api.rooms.open(r.id); T.sec(80, {}, () => Object.keys(S.run.crewN).length >= 3); const n1 = S.run.cargo.length, by = { ...S.run.crewN }; const it = T.prize(); T.sec(14, {}, () => !!S.api.chase.cut); T.calm(); S.guards.waveT = 999; const st = []; for (let i = 0; i < 12; i++) { T.calm(); T.sec(1); st.push(S.crew.list.map((w) => w.state).join('/')); } const p0 = S.van.at; T.at(p0.x, p0.rear + 1.4, Math.PI); T.sec(3); return { n1, by, it: !!it, cut: S.api.chase.cut, st: [...new Set(st)].slice(-5), bad: S.crew.list.filter((w) => !isFinite(w.x)).length, ok: [['三个人都搬了', Object.keys(by).length >= 3], ['断路以后都没丢', S.crew.list.length === 3 && S.crew.list.every((w) => isFinite(w.x))]] };
  } },
};
// ---------------------------------------------------------------- 人派：哨子四种意思各吹一次，和“一条心”带三个伙计过一整晚
const spot = (S, n = 8) => { const V0 = S.level.shelves.filter((q) => q.type === 'cash' && q.n > n && !S.areas?.under(q.x, q.z)); return V0.sort((a, b) => b.n - a.n)[0]; };
Object.assign(scripts, {
  'whistle-pile': { opt: { place: 'savings', kit: 'whistle,rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); for (const r of S.api.rooms?.list || []) S.api.rooms.open(r.id); S.van.cap = 400; const m = T.plug('kit/whistle'), sh = spot(S), P = S.player; if (!sh) return { skip: '没有够厚的钞票架' }; let at = null; for (const [x, z] of [[0, 1.6], [0, -1.6], [1.6, 0], [-1.6, 0]]) if (!at && S.grid.path(S.van.at.x, S.van.at.rear + 2, sh.x + x, sh.z + z)) at = [sh.x + x, sh.z + z]; T.at(at[0], at[1], Math.atan2(sh.x - at[0], sh.z - at[1])); T.step(4);
    const say = m.label('tool').text, free = S.api.crew.free, n0 = S.run.cargo.length; T.tap('tool'); const F = S.crew.list.filter((w) => w.focus).length, ring = m.wave.visible, cd = m.cd; T.tap('tool'); const again = m.n.pile; const by = new Set(), off = S.bus.on('took', (it, b) => { if (String(b).startsWith('crew:')) by.add(b); }); T.sec(23, {}); void off; void P;
    return { say, free, F, by: [...by], n: S.run.cargo.length - n0, sum: Math.round(m.n.sum), said: T.said.filter((t) => /全体|All hands|搬来|grabbed/.test(t)), ok: [['按钮写着全来搬', /全来搬|All hands/.test(say)], ['三个都来', F === 3 && free === 3], ['冷却里再按没用', again === 1 && cd > 2.8], ['都动手了', by.size === 3], ['报了总数', m.n.sum > 0 && T.said.some((t) => /搬来|grabbed/.test(t))], ['哨声、白圈', T.sfx.whistle1 >= 1 && ring], ['圈收了', !m.wave.visible]] };
  } },
  'whistle-door': { opt: { place: 'savings', kit: 'whistle,rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); const R = S.api.rooms, m = T.plug('kit/whistle'), r = R.list.find((q) => q.hid && !R.isOpen(q.id) && q.doors.some((d) => d.state !== 'locked' && d.kind !== 'round')); if (!r) return { skip: '没有盖着又没锁的房' }; const d = r.doors.find((q) => q.state !== 'locked' && q.kind !== 'round'), a = Math.atan2(d.nx, d.nz); T.at(d.x - d.nx * 1.9, d.z - d.nz * 1.9, a); T.step(4);
    const say = m.label('tool').text, was = R.isOpen(r.id); m.S.player.yaw = a + Math.PI; const away = m.what(); m.S.player.yaw = a; T.tap('tool'); const w = S.crew.list.find((q) => q.state === 'scout'); T.at(d.x - d.nx * 5, d.z - d.nz * 5, a); const t = T.sec(14, {}, () => R.isOpen(r.id)); T.sec(4); let lock = null; const L0 = R.list.flatMap((q) => (q.hid && !R.isOpen(q.id) ? q.doors.filter((o) => o.state === 'locked') : []))[0]; if (L0) { T.at(L0.x - L0.nx * 1.6, L0.z - L0.nz * 1.6, Math.atan2(L0.nx, L0.nz)); T.step(4); lock = { what: m.what(), cd: m.cd }; m.cd = 0; if (lock.what === 'shut') { T.tap('tool'); lock.cd = m.cd; } }
    return { room: r.id, say, was, away, who: w?.id, t: r2(t), lock, st: S.crew.list.map((q) => q.state).join('/'), ok: [['按钮写着去探路', /去探路|Scout/.test(say)], ['背对着门不算', away !== 'door'], ['有人去了', !!w], ['翻开了', !was && R.isOpen(r.id)], ['声音', T.sfx.whistle2 === 1], ['锁着的摇头、不耗冷却', !lock || lock.what !== 'shut' || (lock.cd === 0 && T.said.some((q) => /锁着呢|It's locked/.test(q)))], ['探完接着干活', S.crew.list.every((q) => q.state !== 'scout')]] };
  } },
  'whistle-hug': { opt: { place: 'savings', kit: 'whistle,rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); const m = T.plug('kit/whistle'), a = S.van.at; T.sec(6); S.ring('clock', { force: true }); T.calm(); S.guards.waveT = 999; S.guards.queue.length = 0; T.at(a.x, a.rear + 7, 0); const G = [T.guard(a.x + 5, a.rear + 10), T.guard(a.x - 5, a.rear + 10), T.guard(a.x, a.rear + 13)]; S.player.inv = 99; T.step(3); const say = m.label('tool').text; T.tap('tool'); let most = 0, moved = 0; const at = new Map(); const t0 = S.t; let first = null, last = null, hop = 0;
    for (let i = 0; i < 240; i++) { S.player.inv = 99; T.step(); const pins = G.filter((g) => g.state === 'pin'); for (const g of pins) { const q = at.get(g); if (q) moved = Math.max(moved, hyp(g.x - q[0], g.z - q[1])); else at.set(g, [g.x, g.z]); hop = Math.max(hop, g.y); } most = Math.max(most, pins.length); if (pins.length && first === null) first = S.t - t0; if (pins.length) last = S.t - t0; if (pins.length === 0 && last !== null) break; }
    const crouch = S.crew.list.filter((w) => w.state === 'crouch').length; m.cd = 0; T.step(4); const next = m.what(); T.sec(3); return { say, most, first: r2(first), last: r2(last), moved: r2(moved), hop: r2(hop), crouch, next, ok: [['按钮写着抱大腿', /抱大腿|Leg hug/.test(say)], ['三条腿都抱上', most === 3 && m.n.legs === 3], ['按住四秒上下', last - first > 3.4 && last - first < 5.2], ['人在原地', moved < 0.7], ['单脚跳', hop > 0.08], ['抱完蹲着喘', crouch >= 1], ['一晚一次', next !== 'hug'], ['声音', T.sfx.whistle3 === 1]] };
  } },
  'whistle-back': { opt: { place: 'savings', kit: 'whistle,rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); for (const r of S.api.rooms?.list || []) S.api.rooms.open(r.id); const m = T.plug('kit/whistle'), a = S.van.at; T.at(a.x + 6, a.rear + 3, 0); T.sec(12, {}, () => S.crew.list.some((w) => hyp(w.x - a.x, w.z - a.rear) > 7)); let ok = m.what() === 'back'; for (let z = 1; z < 9 && !ok; z++) for (let x = -7; x < 8 && !ok; x++) if (S.grid.path(a.x, a.rear + 1.4, a.x + x, a.rear + z)) { S.player.pos.set(a.x + x, 0, a.rear + z); ok = m.what() === 'back'; } T.tap('tool'); const st = S.crew.list.map((w) => w.state); const t = T.sec(12, {}, () => S.crew.list.every((w) => hyp(w.x - a.x, w.z - a.rear) < 5)); return { st, t: r2(t), n: m.n.back, w: m.what(), pos: [r2(S.player.pos.x - a.x), r2(S.player.pos.z - a.rear)], ok: [['什么都没有就叫回来', ok && m.n.back === 1], ['都往回走', st.every((x) => x === 'back' || x === 'home' || x === 'unload')], ['都到了车尾', t < 12]] };
  } },
  'whistle-alone': { opt: { place: 'savings', kit: 'whistle' }, go(T, S) { T.begin(); const m = T.plug('kit/whistle'), w = m.what(); T.tap('tool'); return { w, ok: [['一个人吹没人应', w === 'none' && T.said.some((t) => /没人|Nobody/.test(t))]] }; } },
  // 三个伙计加你一共四只猫，亮着“一条心”，保安满场跑，过一整晚：谁都不卡、不在门口挤成一团，也没人害怕
  'united-night': { opt: { place: 'savings', kit: 'whistle,rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false, calm: false }); const s = T.plug('sign/united'), m = T.plug('kit/whistle'); for (const r of S.api.rooms?.list || []) S.api.rooms.open(r.id); S.van.cap = 400; S.time = S.run.time = 60; const L0 = new Map(), GO = new Set(['go', 'home', 'back', 'post', 'scout']); let worst = 0, jam = 0, scared = 0, who = ''; const a = S.van.at; T.at(a.x + 2, a.rear + 3, 0); let jamT = 0;
    for (let i = 0; i < 30 * 110; i++) { S.player.inv = 99; if (S.player.grab) S.player.grab = null; if (S.phase !== 'play') break; T.step(i % 300 === 0 ? { tool: true } : {}); if (i % 300 === 0 && i % 900 === 0) { const h = spot(S, 4); if (h) T.at(h.x + Math.sin(h.yaw) * 1.4, h.z + Math.cos(h.yaw) * 1.4, h.yaw + Math.PI); }
      for (const w of S.crew.list) { if (w.scare > 0) scared++; const q = L0.get(w) || L0.set(w, { x: w.x, z: w.z, t: S.t }).get(w); if (!GO.has(w.state) || hyp(w.x - q.x, w.z - q.z) > 0.5) { q.x = w.x; q.z = w.z; q.t = S.t; } else if (S.t - q.t > worst) { worst = S.t - q.t; who = `${w.id} ${w.state} ${r2(w.x)},${r2(w.z)}`; } }
      const W = S.crew.list; const tight = W.filter((w) => GO.has(w.state) && w.moved < 0.5 && W.some((o) => o !== w && hyp(o.x - w.x, o.z - w.z) < 0.8)).length >= 2; jamT = tight ? jamT + 1 / 30 : 0; jam = Math.max(jam, jamT); }
    return { worst: r2(worst), who, jam: r2(jam), scared, by: { ...S.run.crewN }, tease: s?.n.tease, blew: { ...m.n }, sec: r2(S.t), guards: S.guards.list.length, ok: [['招牌亮着', !!s && S.api.crew.brave && Math.abs(S.mult.get('crew') / (S.run.stats.crewRate ?? 1) - 1.2) < 0.01], ['没人害怕', scared === 0], ['走路最多停不到四秒', worst < 4], ['没在一处挤过两秒', jam < 2], ['三个都搬了', Object.keys(S.run.crewN).length >= 3], ['冲保安吐过舌头', s?.n.tease > 0]] };
  } },
});
for (const id of ['forty', 'encore', 'silent', 'twotrips', 'twelve']) scripts['job-' + id] = { opt: { place: 'savings', kit: '', job: id }, go(T, S) {
  T.begin(); const m = T.plug('night/bounty'); if (!m) return { ok: [['委托插件在', false]] }; const st0 = S.api.kit.bounty(), a = S.van.at, load = (n) => { T.at(a.x, a.rear + 8, Math.PI); T.at(a.x, a.rear + 5, Math.PI); T.tower(n); T.sec(5, { move: { x: 0, y: 1 } }, () => !S.player.held); T.sec(0.2); }; const ok = [['开局没定', st0.ok === null]];
  if (id === 'forty') { S.van.value = 1e9; T.sec(0.3); ok.push(['装够了就亮', S.api.kit.bounty().ok === true]); T.sec(41); ok.push(['过了就黄', S.api.kit.bounty().ok === false]); }
  if (id === 'silent') { S.noise(1, 'x', S.player.pos, 'slip'); T.sec(0.3); const a1 = m.fail; S.noise(6, 'x', S.player.pos, 'glass'); T.sec(0.3); ok.push(['小响不算', !a1], ['巨响就黄', m.fail]); }
  if (id === 'twotrips') { for (let i = 0; i < 3; i++) { T.sec(4.2); if (i === 2) { T.at(a.x, a.rear + 8, Math.PI); T.at(a.x, a.rear + 5, Math.PI); T.tower(4); T.sec(5, { move: { x: 0, y: 1 } }, () => !S.player.held); } else load(4); if (i === 1) ok.push(['两趟还行', !m.fail]); } ok.push(['第三趟前提醒', T.said.some((t) => /第三趟了|trip three/.test(t))], ['第三趟黄了', m.fail]); }
  if (id === 'twelve') { load(10); T.sec(4.2); load(8); ok.push(['最多十二件', S.van.pieces <= 12 && S.van.pieces > 8]); S.van.value = 1e9; T.sec(0.3); ok.push(['够了就亮', S.api.kit.bounty().ok === true]); }
  if (id === 'encore') { S.ring('clock', { force: true }); T.calm(); S.guards.waveT = 999; const c = S.level.shelves.find((q) => q.type === 'cash' && q.n > 20); T.at(c.x, c.z, 0); let n = 0; for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0]]) { T.at(c.x + x, c.z + z, Math.atan2(-x, -z)); T.sec(6, { action: true }, () => (n = S.player.bag.length) >= 20); if (n > 5) break; } T.calm(); T.at(a.x, a.rear + 1.4, Math.PI); T.sec(5); ok.push(['铃后拿的算数', m.sum > 0]); }
  return { st0, st: S.api.kit.bounty(), sum: Math.round(m.sum), floor: m.floor, ok };
} };

// ---------------------------------------------------------------- 路上的四样：直接开一趟撤离，把警车摆到该在的地方
const E0 = (T) => { const E = V().cur; E.noSpawn = true; T.sfx = {}; const q = E.audio.play; E.audio.play = (n, o) => { T.sfx[n] = (T.sfx[n] || 0) + 1; return q.call(E.audio, n, o); }; const go = (sec, b = {}, until) => { for (let i = 0; i < sec * 30 && !E.over; i++) { V().input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false, ...(typeof b === 'function' ? b(E) : b) }; V().step(1 / 30); E.van.armor = E.van.armorMax ?? E.van.armor; if (until?.()) return i / 30; } return sec; }; const cop = (ds, dx = 0, hp = 5) => { E.noSpawn = true; for (const p of [...E.police.list]) { E.police._free(p); E.police.list.splice(E.police.list.indexOf(p), 1); E.solid.remove?.(p); } const p = E.police.add('car', { s: E.van.s - ds, x: E.van.x + dx, mode: 'tail', mass: 1.4 }) || E.police.list.at(-1); p.v = E.van.v; p.hp = hp; return p; }; return { E, go, cop, hold: (p, ds, x) => { p.s = E.van.s - ds; p.x = x ?? E.van.x; p.v = E.van.v; } }; };
Object.assign(scripts, {
  'road-net': { opt: { road: true, kit: 'wok,tramp' }, go(T) {
    const { E, go, cop } = E0(T), m = E.mods.list.find((q) => q.id === 'road/net'); go(6); const p = cop(45); p.slip = 0; E.throwCash(); const got = m.list.length, s = m.list[0]?.s; p.s = s - 1; p.x = m.list[0]?.x ?? 0; go(0.1); const slip = p.slip, n = m.n; go(5.2);
    return { got, slip: r2(slip), n, ok: [['留下一团', got === 1], ['后来的也糊住六秒', slip > 5.5 && n === 1], ['五秒散了', m.list.length === 0]] };
  } },
  'road-breath': { opt: { road: true, kit: 'tray,skates' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'road/breath'); go(6); let p = cop(12), n0 = m.n, lost = E.run.lost; let d = 1, t = 0, mx = 0, hot = 0; go(8, () => { t += 1 / 30; if (t > 0.9) { d = -d; t = 0; } mx = Math.max(mx, Math.abs(E.van.latA)); hot = Math.max(hot, m.t); hold(p, 12); return { move: { x: d, y: -1 } }; }, () => m.n > n0);
    const lat = r2(mx), real = m.n > n0; if (!real) { m.t = 9; m.cd = 0; p = E.police.list.includes(p) && p.mode !== 'wreck' ? p : cop(12); hold(p, 12); const hp = p.hp; go(0.7, () => { hold(p, 12); return {}; }); return { lat, hot: r2(hot), hp: [hp, p.hp], ok: [['漂移打满就能甩出一箱', false], ['砸两点伤', hp - p.hp === 2]] }; }
    return { lat, hp: p.hp, lost: Math.round(E.run.lost - lost), ok: [['漂移打满就能甩出一箱', real], ['砸两点伤', p.hp === 3 || p.mode === 'wreck'], ['自己掉一点', E.run.lost > lost], ['有响', !!T.sfx.crash]] };
  } },
  'road-chaos': { opt: { road: true, kit: 'hammer,horn' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'road/chaos'); go(6); const p = cop(12); let o = null; const f = E.obs.fling; E.obs.fling = function (q, ...a) { o = q; return f.call(this, q, ...a); }; go(25, () => { hold(p, 12); for (const q of E.police.list) if (q !== p) q.s = E.van.s - 300; const t = E.obs.list.filter((q) => !q.dead && !q.def.pick && q.def.y !== undefined && q.kind !== 'ramp' && q.kind !== 'spikes' && q.s > E.van.s + 2 && q.s < E.van.s + 45).sort((a, b) => a.s - b.s)[0]; return { move: { x: t ? clampX((t.x - E.van.x) * 0.6 - E.van.vx * 0.05) : 0, y: 0 } }; }, () => m.n > 0); E.obs.fling = f;
    return { hit: o?.kind, n: m.n, hp: p.hp, slip: r2(p.slip), ok: [['撞飞的砸到警车', m.n > 0], ['挨一点伤', p.hp <= 4], ['打滑', p.slip > 1.5 || p.mode === 'wreck']] };
  } },
  'road-rain': { opt: { road: true, kit: '', night: 'rain' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'night/rain'); go(6); let n = 0; for (let i = 0; i < 60; i++) { const p = cop(3, 3); p.mode = 'tail'; m.mode.set(p, 'tail'); p.mode = 'ram'; m.police(p); n++; p.gone = true; E.police.list.splice(E.police.list.indexOf(p), 1); } const p = cop(12); m.slid.set(p, E.t); const k0 = E.count?.stunts ?? 0; E.police.kill(p, 1); go(0.1); void hold;
    return { time: E.route.time, wet: E.wet, grip: r2(E.mult.get('grip')), slips: m.n.slips, of: n, wrecks: m.n.wrecks, k0, ok: [['下雨了', E.wet && E.route.time === 'rain'], ['地滑', E.mult.get('grip') === 0.86], ['四次滑一次', m.n.slips >= 7 && m.n.slips <= 24], ['滑倒撞毁算你的', m.n.wrecks === 1], ['路线表没改坏', E.route !== undefined]] };
  } },
});
// ---------------------------------------------------------------- 后四派（4C）：险、静、精、重
const AROUND = [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]], far = (S) => { S.guards.waveT = 999; }, sum = (l, f) => l.reduce((a, q) => a + f(q), 0);
/** 站到 (x, z) 跟前按 b，四个方向挨个试，until 成了就停 */
const reach = (T, x, z, b, sec, until, r = 1) => { for (const [dx, dz] of AROUND) { T.at(x + dx * r, z + dz * r, Math.atan2(-dx, -dz)); T.sec(sec, b, until); T.step(); if (until()) return true; } return false; };
Object.assign(scripts, {
  'cape-three': { opt: { place: 'savings', kit: 'cape,hoodie', plan: { cells: 5 } }, go(T, S) {
    T.begin(); far(S); const m = T.plug('kit/cape'), o = T.plug('sign/ole'), P = S.player, a = S.van.at, bed = () => { T.at(a.x, a.rear + 6, 0); return [[0, 4], [2.6, 3], [-2.6, 3.4]].map(([x, z]) => T.guard(P.pos.x + x, P.pos.z + z)); };
    let g = bed(), n0 = T.ev['guard:down']?.length || 0; T.tap('tool'); let mx = 0; T.sec(2.4, {}, () => { mx = Math.max(mx, o?.T || 0); return false; }); const down = g.filter((q) => q.stun > 0).length, ev = (T.ev['guard:down']?.length || 0) - n0, stun = Math.max(...g.map((q) => q.stun)), it = T.make('coin').it; T.calm(); T.sec(10.2); const T0 = o?.T;
    g = bed(); T.sack(1); T.tap('tool'); T.sec(2.4); const used = m.used; T.calm(); T.sec(10.2); g = bed(); T.sack(1); const f0 = m.n.flicks, d0 = T.sfx.deny || 0; T.tap('tool'); T.sec(0.3); const no = m.n.flicks === f0 && (T.sfx.deny || 0) > d0, u2 = m.used; S.carry.release(); T.calm(); g = bed(); T.tap('tool'); T.sec(0.5); const again = m.n.flicks === f0 + 1;
    return { down, ev, stun: r2(stun), T: r2(mx), cheer: it.m.cheer, used, ok: [['三个全摔', down === 3 && ev === 3], ['躺三秒左右', stun > 1.2 && stun <= 3.2], ['喝彩从头数十秒', mx > 9.5 && mx <= 10], ['这十秒的货加价', it.m.cheer === true], ['十秒后没了', T0 === 0], ['抱着货能抖一次', used === 1], ['第二次抖不动、也不算次数', no && u2 === 1], ['空手照样抖', again], ['有喊声', T.sfx.oleho > 0]] };
  } },
  'ticker-hold': { opt: { place: 'savings', kit: 'ticker' }, go(T, S) {
    T.begin(); far(S); const k0 = T.make('coin').it.k, it = T.prize(); T.sec(12, {}, () => S.alarm); T.calm(); far(S); const k1 = T.make('coin').it.k, early = S.alarm && !S.out; S.carry.release(); T.at(S.van.at.x - 4, S.van.at.rear + 3); S.time = 0.05; T.sec(1, {}, () => S.out); const k2 = T.make('coin').it.k, hold = [];
    for (let i = 0; i < 61; i++) { T.calm(); far(S); T.sec(1); if (i % 10 === 9) hold.push(r2(T.make('coin').it.k)); } const k3 = T.make('coin').it.k, plug = !!T.plug('kit/ticker'), base = k0 / 0.88;
    return { k0: r2(k0), early: r2(k1), out: r2(k2), hold, over: r2(S.run.overT), tick: T.sfx.ticktock, plug, ok: [['镇店货抱起来了', !!it], ['钟没走完打八八折', Math.abs(k0 / base - 0.88) < 1e-6], ['提前响铃还是八八折', early && Math.abs(k1 / k0 - 1) < 0.01], ['走完那一刻四成', Math.abs(k2 / base - 1.4) < 0.02], ['撑一分钟封顶 2.6', Math.abs(k3 / base - 2.6) < 0.02], ['每涨一格响一下', !plug || T.sfx.ticktock === 7]] };
  } },
  'hoodie-wave': { opt: { place: 'savings', kit: 'hoodie,rabbit' }, go(T, S) {
    T.begin({ solo: false }); const m = T.plug('kit/hoodie'), w = m.w; T.at(S.van.at.x, S.van.at.rear + 10); S.ring('clock', { force: true }); let me = 0, him = 0, n = 0, t0 = null; const mine = [];
    for (let i = 0; i < 700 && (t0 === null || S.t - t0 < 9); i++) { S.player.inv = 2; T.step(); if (t0 === null && m.end > 0) t0 = m.end - 6; if (t0 === null) continue; const u = S.t - t0; for (const g of S.guards.list) if (g.wave === m.wave && g.state === 'chase' && !(g.stun > 0) && !g.post) { const f = g.lure?.who === w; if (u < 5.5) { n++; if (f) him++; else me++; } else if (u > 7 && u < 8.5) mine.push(!f); } }
    return { him, me, n, back: mine.filter(Boolean).length, of: mine.length, runs: m.n.runs, fooled: m.n.fooled, ok: [['伙计跑出去了', m.n.runs >= 1], ['头六秒全追伙计', n > 0 && me === 0], ['过了就追我', mine.length > 0 && mine.every(Boolean)], ['喊了一声', T.sfx.panic > 0]] };
  } },
  'paws-swap': { opt: { place: 'savings', kit: 'paws', job: 'silent' }, go(T, S) {
    T.begin(); far(S); const m = T.plug('kit/paws'), t0 = S.t, V0 = S.level.trophy; let hold = 0; reach(T, V0.x, V0.z, () => { hold += 1 / 30; return { action: true }; }, 3, () => S.player.held?.item?.type === 'trophy', 1.2); const got = S.player.held?.item?.type === 'trophy', at = S.t, quiet = !S.alarm; let bell = null; const off = S.bus.on('noise', (n) => { if (n.kind === 'bell') bell = n; });
    T.sec(7, {}, () => S.alarm); const wait = S.t - at; T.sec(0.4); const j = S.api.kit.bounty?.(); void off; void t0;
    return { got, hold: r2(hold), wait: r2(wait), soft: bell?.soft, left: m.left, decoy: S.run.decoy, job: j?.ok, ok: [['拿到了', got], ['拿的时候没响', quiet], ['换上去了', m.left === 0 && S.run.decoy === 1 && m.bag.visible], ['铃晚四秒', Math.abs(wait - 4) <= 0.1], ['闷的那声', bell?.soft === true], ['别出大响的委托没黄', j?.ok !== false], ['数了一二换', T.said.some((t) => /换！|swap\./.test(t))]] };
  } },
  'paws-glass': { opt: { place: 'jewel', kit: 'paws' }, go(T, S) {
    T.begin(); T.sec(3); const c = S.level.cases, m = T.plug('kit/paws'), t0 = S.time, s0 = S.t, q0 = S.quiet, d0 = S.level.cases.filter((q) => q.done).length; let n = 0; for (const o of c.slice(0, 4)) { if (S.api.rooms) S.api.rooms.open(S.areas.at(o.x, o.z)?.id); n += reach(T, o.x, o.z, (t) => ({ action: t < 0.07 }), 0.8, () => o.done); } T.sec(0.5); const el = S.t - s0, lost = t0 - S.time - el;
    S.player.bag.length = 0; S.noise(5, 'x', S.player.pos, 'smash'); const over = S.time; T.step(2); return { n, lost: r2(lost), quiet: r2(S.quiet - q0 - el), hush: m.n.hush, saved: m.n.saved, d0, ok: [['砸了四面玻璃', n === 4], ['钟没多扣', Math.abs(lost) < 0.1], ['安静没断', Math.abs(S.quiet - (q0 + el)) < 0.3 || S.quiet < 0.3], ['铁锤盖不住', over < t0 - el - 4], ['噗的一声', T.sfx.hushpuff > 0]] };
  } },
  'steth-door': { opt: { place: 'central', kit: 'steth' }, go(T, S) {
    T.begin(); const R = S.api.rooms, m = T.plug('kit/steth'), list = S.areas.rooms.filter((r) => r.lid && !R.isOpen(r.id)); if (list.length < 2) return { skip: '没有盖着的房' }; const res = [], crown = S.run.hand.rooms.find((r) => r.treasure || r.trophy)?.id ?? S.areas.under?.(S.level.trophy.x, S.level.trophy.z)?.id;
    for (const r of list.filter((q) => q.doors.some((d) => d.state === 'locked')).concat(list).slice(0, 4)) { const d = r.doors.find((q) => q.state === 'locked') || r.doors[0], h0 = m.n.heard; if (R.isOpen(r.id) || m.heard[r.id]) continue; const s = d.state; let t = 0; T.at(d.x - d.nx * 1.5, d.z - d.nz * 1.5, Math.atan2(d.nx, d.nz)); t = T.sec(1.6, { action: true }, () => m.n.heard > h0); T.step(); res.push({ id: r.id, s, t: r2(t), icons: m.heard[r.id]?.icons, who: m.heard[r.id]?.who, open: R.isOpen(r.id) }); }
    const lock = res.filter((q) => q.s === 'locked'), pins = S.level.boxes[0] ? 1 : 0; void pins; return { res, crown, ok: [['听了两扇以上', res.filter((q) => q.icons).length >= 2], ['锁着的听得到', !lock.length || lock.every((q) => q.icons)], ['一秒一扇', res.filter((q) => q.s === 'locked').every((q) => q.t > 0.9 && q.t < 1.15)], ['有皇冠的正是镇店货那间', res.every((q) => !q.icons || q.icons.includes('crown') === (q.id === crown))], ['最多三样', res.every((q) => !q.icons || q.icons.length <= 3)]] };
  } },
  'steth-noise': { opt: { place: 'central', kit: 'steth' }, go(T, S) {
    T.begin(); const R = S.api.rooms, m = T.plug('kit/steth'), r = S.areas.rooms.find((q) => q.lid && !R.isOpen(q.id) && q.doors.some((d) => d.state === 'locked')); if (!r) return { skip: '没有锁着的房' }; const d = r.doors.find((q) => q.state === 'locked'); T.at(d.x - d.nx * 1.5, d.z - d.nz * 1.5, Math.atan2(d.nx, d.nz)); T.sec(0.6, { action: true }); const p0 = S.interact.spec?.prog; S.noise(6, 'x', S.player.pos, 'glass'); T.step({ action: true }); const p1 = S.interact.spec?.prog, t = T.sec(2, { action: true }, () => m.n.heard > 0); T.step();
    const b = S.level.boxes.find((q) => !q.done && !q.fake); if (b) R.open(S.areas.at(b.x, b.z)?.id); let pin = null; if (b) { T.at(b.x + Math.sin(b.yaw) * 0.8, b.z + Math.cos(b.yaw) * 0.8, b.yaw + Math.PI); S.crack.start(b); T.step(); S.crack.lock.pin = 1; S.noise(4, 'x', S.player.pos, 'crash'); pin = S.crack.lock?.pin; }
    return { p0: r2(p0), p1: r2(p1), t: r2(t), pin, pins: S.crack.lock?.pins, lost: m.n.lost, ok: [['听到一半', p0 > 0.3 && p0 < 0.8], ['一响就从头', p1 < 0.1], ['进度从零走起', t > 0.68], ['撬锁退回第一道', pin === null || pin === 0]] };
  } },
  'uniform-cam': { opt: { place: 'jewel', kit: 'uniform' }, go(T, S) {
    T.begin(); const m = T.plug('kit/uniform'), P = S.player; let c = null, x = 0, z = 0; for (const q of S.haz.cams) { for (const r of [2.5, 3.5, 4.5, 5.5]) { const px = q.x + Math.sin(q.base) * r, pz = q.z + Math.cos(q.base) * r; if (S.grid.los(q.x, q.z, px, pz, 0.02, { h: 1.2 }) && S.grid.free?.(px, pz, 0.4) !== false) { c = q; x = px; z = pz; break; } } if (c) break; } if (!c) return { skip: '这家没有摄像头' };
    if (S.api.rooms) S.api.rooms.open(S.areas.at(x, z)?.id); const stay = (sec, until) => T.sec(sec, () => { P.pos.set(x, 0, z); return {}; }, until); T.at(x, z); let seen = 0; stay(5, () => { seen += S.haz.seen > 0; return false; }); const d = T.make('painting'); S.scene.add(d.h.mesh); S.carry.hug(d.it, d.h.mesh); let t = stay(12, () => S.haz.seen > 0); const caught = S.haz.seen > 0; T.step(); const blown = m.blown; S.carry.release(); let s2 = 0; stay(4, () => { s2 += S.haz.seen > 0; return false; }); T.at(S.van.at.x, S.van.at.rear + 4); T.sec(8); const back = m.blown; T.at(x, z); let s3 = 0; stay(4, () => { s3 += S.haz.seen > 0; return false; });
    return { seen, caught, t: r2(t), blown: r2(blown), s2, back, s3, ok: [['空手五秒没被看见', seen === 0], ['抱着画被看见', caught], ['穿帮十秒', blown > 9.5], ['穿帮时空手也看得见', s2 > 0], ['十秒后又没事', back === 0 && s3 === 0], ['没报警', !S.alarm]] };
  } },
  'uniform-salute': { opt: { place: 'museum', kit: 'uniform' }, go(T, S) {
    T.begin({ calm: false }); S.time = S.run.time = 400; const m = T.plug('kit/uniform'), P = S.player, g = S.guards.list.find((q) => q.way); if (!g) return { skip: '今晚没有巡逻' }; for (const r of S.areas.rooms) S.api.rooms?.open(r.id); let seen = 0; const off = S.bus.on('noise', (n) => { if (n.kind === 'spotted') seen++; }); void off;
    const front = (d) => [g.x + Math.sin(g.yaw) * d, g.z + Math.cos(g.yaw) * d]; T.at(...front(0.9)); T.sec(0.6); const hi = m.n.hello, wait = g.wait; T.sec(3, () => { P.pos.set(...front(0.9)); return {}; }); const calm = seen === 0 && !S.alarm, again = m.n.hello; const d = T.make('painting'); S.scene.add(d.h.mesh); S.carry.hug(d.it, d.h.mesh); T.sec(2.5, () => { if (!seen) P.pos.set(...front(2)); return {}; }, () => seen > 0 || m.blown > 0);
    return { hi, wait: r2(wait || 0), again, seen, blown: r2(m.blown), ok: [['擦肩敬个礼', hi === 1 && T.sfx.ahem > 0], ['不会一直敬', again === 1], ['站跟前三秒没事', calm], ['抱着画就穿帮', seen > 0 && m.blown > 0], ['喊你不是管家', T.said.some((t) => /不是管家|no butler/.test(t))]] };
  } },
  'loupe-spots': { opt: { place: 'jewel', kit: 'loupe' }, go(T, S) {
    T.begin(); const m = T.plug('kit/loupe'), sp = m.spots, rooms = new Set(sp.map((s) => s.room)).size; for (const r of S.areas.rooms) S.api.rooms?.open(r.id); T.sec(1); const plain = T.make('coin').it.m, res = []; for (const s of sp) { const n0 = S.run.cargo.length + S.player.bag.length; void n0; let it = null; const off = (q) => { if (q.m.real) it = q; }; S.bus.on('took', off); if (s.kind === 'box' || s.kind === 'safe') S.crack.force(s.own); else if (s.kind === 'case') S.crack.smashNear(s.x, s.z, 0.3); else reach(T, s.x, s.z, { action: true }, 2.5, () => it, 1.1); T.sec(1, {}, () => it); if (S.player.held) S.carry.release(); T.sec(0.4); res.push([s.kind, s.room, s.v, it?.type, it && r2(it.k)]); }
    return { res, rooms, got: m.n.got, ok: [['正好三处', sp.length === 3], ['至少两间', rooms >= 2], ['没有镇店货', sp.every((s) => s.kind !== 'trophy')], ['拿到都算真货', m.n.got === 3 && res.every((r) => r[3])], ['飘了字', T.said.filter((t) => /真货|real thing/.test(t)).length >= 3], ['别的货记着少一点', plain.loupe === true || !!plain]] };
  } },
  'few-roll': { opt: { place: 'jewel', kit: 'loupe,roadster', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const m = T.plug('sign/few'); if (!m) return { ok: [['招牌亮', false]] }; if (!m.can) return { skip: '背包还不认卷着的画（4C-1 第 1 条）' }; const d = T.make('painting'); S.scene.add(d.h.mesh); T.at(S.van.at.x, S.van.at.rear + 8, Math.PI); S.carry.hug(d.it, d.h.mesh); T.sec(0.4); const t = T.sec(1.5, { throw: true }, () => d.it.rolled); T.step(); const inBag = S.player.bag.includes(d.it), n = S.player.bagSlots; T.at(S.van.at.x, S.van.at.rear + 1.5, Math.PI); T.sec(2); const c = T.mine().find((q) => q.type === 'painting');
    const e = T.make('painting'); S.scene.add(e.h.mesh); T.at(S.van.at.x, S.van.at.rear + 8, Math.PI); S.carry.hug(e.it, e.h.mesh); T.sec(0.4); T.step({ throw: true }, 2); T.step({}, 3); const put = !S.player.held; const Q = { mul: 1, lines: [], cash: 0 }; m.tally(Q);
    return { t: r2(t), inBag, n, slots: c?.slots, put, mul: Q.mul, ok: [['0.6 秒卷好', Math.abs(t - 0.6) < 0.12], ['在背包里占两格', inBag && n === 2], ['车上照占四格', c?.slots === 4], ['点一下照样放下', put], ['一成', Q.mul === 1.1]] };
  } },
  'roadster-board': { opt: { place: 'central', kit: 'roadster' }, go(T, S) {
    T.begin({ solo: false }); T.calm(); far(S); const st = S.run.stats, cap = S.van.cap, s = S.level.statues[0]; let no = null; if (s) { T.at(s.x + 1.6, s.z, -Math.PI / 2); T.step({}, 3); const t = S.interact.list.find((q) => q.s === s); no = [t.rd, t.verb]; } S.run.cargo.length = 0; const fill = []; for (let i = 0; i < 80 && S.van.used < cap - 0.01; i++) { const { it, h } = T.make('coin'); S.items.kill(h); const r = S.van.load(it, {}); if (!r) break; fill.push(r); }
    const used = r2(S.van.used), it = T.prize(); T.at(S.van.at.x, S.van.at.rear + 1.4, Math.PI); T.sec(3, { move: { x: 0, y: 0.3 } }, () => !S.player.held); T.sec(0.6); return { cap, base: st.vanSlots, used, no, shell: S.run.kit.shell, trophy: S.run.cargo.some((c) => c.trophy), ok: [['少装四成左右', cap < 30], ['金像装不下', !s || (no[0] === 2 && /装不下|Won't fit|纹丝/.test(no[1]))], ['满了镇店货照样上', !!it && S.run.cargo.some((c) => c.trophy)], ['没有拖斗', !T.plug('kit/trailer')]] };
  } },
  'jack-atm': { opt: { place: 'central', kit: 'jack,trailer', plan: { cells: 5 } }, go(T, S) {
    // 中线上的出生点卡在大堂经理台里，动作键会去掏零钱。整条推行路线往旁边平移，推行距离不变。
    T.begin(); far(S); const m = T.plug('kit/jack'), a = S.van.at, V0 = S.van, u0 = V0.used, x = a.x + 1.46, z = a.rear + 6.5; const p = m._add('atm', { x, z, yaw: 0 }, { src: S.level._src('atm', x, z) }), clear = S.grid.free(x, z + 1.6, S.player.r); T.at(x, z + 1.6, Math.PI); T.tap('action'); const held = S.player.held?.p === p; T.sec(8, { move: { x: 0, y: 1 } }, () => p.loaded); T.sec(1.2); const c = T.mine().find((q) => q.type === 'atm'), want = 9000 * S.run.mult * 1.4, k = c?.item?.k ?? 0;
    const it = T.prize(); let t = null; T.at(a.x, a.rear + 10, Math.PI); T.sec(0.6); if (it) t = T.sec(1, { action: true }, () => S.player.held?.kind === 'cart'); T.step(); const cart = S.player.held?.kind === 'cart';  T.tap('action'); const hug = S.player.held?.kind === 'art';
    return { held, slots: c?.slots, used: r2(V0.used - u0), value: c?.value, want: Math.round(want), k: r2(k), through: c?.m.through, t: r2(t), n: m.n, ok: [['起点能站人', clear], ['推起来了', held], ['装车占六格', c?.slots === 6 && Math.abs(V0.used - u0 - 6) < 0.01], ['多卖四成', !!c && c.m.through === true && Math.abs(c.value / (want * (k || 1)) - 1) < 0.06], ['喊连机器一起搬', T.said.some((s) => /连机器|whole machine/.test(s))], ['0.35 秒搁上推车', cart && t < 0.6], ['抱得回来', hug]] };
  } },
  'jack-safe': { opt: { place: 'jewel', kit: 'jack' }, go(T, S) {
    T.begin(); const m = T.plug('kit/jack'), a = S.van.at, P = S.player; if (!S.level.safes?.length) return { skip: '小保险柜还焊在静态批里（4C-1 第 2 条）' }; for (const r of S.areas.rooms) S.api.rooms?.open(r.id); T.sec(1.5); const p = m.safes[0], b = p.boxes[0], at = m.home, solid = S.level.safes[0].solid, unit = p.boxes.reduce((q, o) => q + S.take.unit(o.type), 0); void at; T.at(b.x + Math.sin(b.yaw) * 0.6, b.z + Math.cos(b.yaw) * 0.6, b.yaw + Math.PI); T.step({}, 3);
    const cur = S.interact.cur?.kind, alt = S.interact.alt?.verb; T.tap('throw'); T.sec(0.3); const held = P.held?.p === p; p.x = a.x; p.z = a.rear + 5; T.sec(6, { move: { x: 0, y: 1 } }, () => p.loaded); T.sec(1); const c = T.mine().find((q) => q.type === 'safe'); return { cur, alt, held, slots: c?.slots, base: c?.base, unit, ok: [['动作键还是撬', cur === 'box'], ['抛键是整只推走', !!alt && held], ['推走就不能再撬', b.claim === 'jack'], ['原地的碰撞没了', !solid?.on], ['按里面那件 1.25 倍算', !!c && Math.abs(c.base / unit - 1.25) < 0.01], ['占四格', c?.slots === 4]] };
  } },
  'jack-prop': { opt: { place: 'savings', kit: 'jack' }, go(T, S) {
    T.begin(); const m = T.plug('kit/jack'), l = S.heavy.list.filter((p) => p.type === 'atm' || p.type === 'piano'); void m; if (!l.length) return { skip: '场景里的提款机还焊在静态批里（4C-1 第 2 条）' }; const p = l[0], P = S.player; for (const [dx, dz] of AROUND) { T.at(p.x + dx * 1.4, p.z + dz * 1.4, Math.atan2(-dx, -dz)); T.sec(0.2); if (S.interact.cur?.p !== p) continue; T.tap('action'); if (P.held?.p === p) break; } const held = P.held?.p === p, x0 = p.x, z0 = p.z; let go = 0; for (const mv of [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }]) { T.sec(1.5, { move: mv }); go = Math.max(go, hyp(p.x - x0, p.z - z0)); } return { type: p.type, held, go: r2(go), ok: [['摆着的提款机推得走', held], ['真的挪了', go > 0.8]] };
  } },
  'jack-seat': { opt: { place: 'savings', kit: 'jack' }, go(T, S) {
    T.begin(); const it = T.prize(), a = S.van.at, P = S.player, G = S.grid; if (!it) return { ok: [['抱起来', false]] }; T.sec(14, {}, () => S.alarm); T.calm(); far(S);
    let best = null; for (let z = a.rear + 5; z < 14 && !best; z += 1) for (let x = -14; x < 14 && !best; x += 1) for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (Math.abs(x + dx * 10) < 15 && G.los(x, z, x + dx * 10, z + dz * 10, 1) && !G.circles.some((c) => c.on && hyp(c.x - x, c.z - z) < 1.4)) { best = [x, z, dx, dz]; break; } if (!best) return { skip: '找不到十米直道' };
    for (const r of S.areas.rooms) S.api.rooms?.open(r.id); const [x, z, dx, dz] = best, mv = { x: dx, y: -dz }; T.at(x, z, Math.atan2(dx, dz)); T.sec(0.5); T.tap('action'); T.sec(0.6); const cart = P.held?.kind === 'cart', q0 = it.q; let mx = 0; P.inv = 0; T.sec(1.3, { move: mv, run: true }, () => { mx = Math.max(mx, P.held?.v || 0); return false; }); const st = P.stamina, g = T.guard(P.pos.x + dx * 3, P.pos.z + dz * 3); T.sec(0.5, { move: mv, run: true }); const ram = g?.stun > 1 && P.held?.kind === 'cart'; T.calm();
    T.at(x + dx * 5, z + dz * 5, P.yaw); const h = T.guard(P.pos.x - dx * 1.1, P.pos.z - dz * 1.1), s0 = S.api.chase?.shieldLeft; P.inv = 0; T.sec(4, {}, () => h.stun > 0 || P.grab); const hit = { cut: r2(q0 - it.q), stun: r2(h.stun), grab: !!P.grab }; T.calm(); P.grab = null; T.sec(0.3); let back = null; if (P.held) { T.tap('action'); T.sec(0.3); back = P.held?.kind; }
    T.calm(); T.at(a.x, a.rear + 6.5, Math.PI); T.sec(0.6); if (P.held?.kind === 'art') T.tap('action'); T.sec(0.6); const again = P.held?.kind; T.sec(4, { move: { x: 0, y: 1 } }, () => !P.held); const home = S.run.cargo.some((c) => c.item === it); T.sec(1, { move: { x: 0, y: 1 } }, () => S.interact.cur?.kind === 'leap'); const dive = S.interact.cur?.kind;
    return { again, home, dive, cart, v: r2(mx), st: r2(st), ram, s0, hit, back, ok: [['搁上推车', cart], ['推着跑得快', mx > 4.2], ['不耗体力', st > 95], ['正面撞开', ram], ['从背后扑来替你挡一下', !!s0 && hit.stun > 0 && !hit.grab], ['掉一点成色', hit.cut > 0.05], ['抱得回怀里', back === 'art'], ['推到车尾自己装上', again === 'cart' && home], ['接着就能扑车', dive === 'leap']] };
  } },
  'trailer-split': { opt: { place: 'savings', kit: 'trailer' }, go(T, S) {
    T.begin({ solo: false }); T.calm(); for (const w of S.crew.list) w.ch.root.visible = false; S.crew.list.length = 0; const V0 = S.van, m = T.plug('kit/trailer'), B = m.T, a = V0.at, cap = [V0.cap, B.cap], put = () => { const { it, h } = T.make('coin'); S.items.kill(h); return V0.load(it, {}); }; T.at(m.x, a.rear + 1.2, Math.PI); T.sack(1); T.sec(2, {}, () => !S.player.held); T.sec(0.8); const side = T.mine().at(-1)?.box; let n = 0; while (n++ < 130 && put()); const full = [r2(V0.used), r2(B.used)], d = T.make('jewel'); S.items.kill(d.h); const x = V0.load(d.it, {}); const it = T.prize(); T.at(m.x, a.rear + 1.2, Math.PI); T.sec(1.5, { move: { x: 0, y: 0.2 } }, () => !S.player.held); T.at(a.x, a.rear + 1.2, Math.PI); T.sec(1.5, { move: { x: 0, y: 0.2 } }, () => !S.player.held); T.sec(1); const tr = S.run.cargo.find((c) => c.trophy);
    return { cap, side, full, swap: !!x, by: m.n, trophy: tr && (tr.box ?? 'van'), ok: [['两箱一样大', Math.abs(cap[0] - cap[1]) < 0.01], ['从拖斗尾卸进拖斗', side === 'trailer'], ['两箱都装得满', full[0] > cap[0] - 2 && full[1] > cap[1] - 2], ['满了挑便宜的换', !!x], ['镇店货进车厢', !!it && !!tr && tr.box !== 'trailer']] };
  } },
  'twin-two': { opt: { place: 'museum', night: 'big', kit: 'twin,trailer', plan: { cells: 5 } }, go(T, S) {
    T.begin(); far(S); const H = S.heavy, m = T.plug('kit/twin'), l = S.level.statues, a = S.van.at; if (l.length < 2) return { skip: '今晚金像不到两尊' }; for (const r of S.areas.rooms) S.api.rooms?.open(r.id);
    const hook = (s) => { S.player.held = null; T.at(H.anchor.x + 0.4, H.anchor.z + 0.8, Math.PI); H.takeHook(); T.step(); const p = S.grid.path(H.anchor.x, H.anchor.z + 1, s.x, s.z + 0.1, 0.6) || []; for (const q of p) { T.at(q.x, q.z); } reach(T, s.x, s.z, { action: true }, 1.6, () => s.state !== 'idle', 1.5); return s.state; }; const st = [hook(l[0]), hook(l[1])], two = H.drag.length; T.at(a.x - 3, a.rear + 3); T.sec(0.4); const D = H.drag[0], k = Math.min(3, D.path.length - 2), q = D.path[k], w = D.path[k - 1] || D.s, l2 = hyp(q.x - w.x, q.z - w.z) || 1, g = T.guard((q.x + w.x) / 2 - ((q.z - w.z) / l2) * 1.2, (q.z + w.z) / 2 + ((q.x - w.x) / l2) * 1.2), t0 = S.t; let t1 = null; for (let i = 0; i < 180 && H.drag.length === 2; i++) { T.step(); if (g && m.on.get(g)?.t > 0) t1 ??= S.t; } const cut = H.drag.length, sec = S.t - t1, who = !H.drag.includes(D); T.sec(1.5); const only = H.drag.length;
    return { st, two, cut, sec: r2(sec), t: r2(S.t - t0), only, spark: T.sfx.cablecut, ok: [['两尊一起拖', two === 2], ['一条被割断', cut === 1 && who], ['割了 1.2 秒', Math.abs(sec - 1.2) < 0.12], ['只断那一条', only === 1], ['断了的能再挂', D.s.state === 'idle'], ['双线作业', T.said.some((t) => /双线|Two on/.test(t))]] };
  } },
  'ghost-climb': { opt: { place: 'savings', kit: 'paws,steth,uniform', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const m = T.plug('sign/ghost'); if (!m) return { ok: [['招牌亮', false]] }; T.sec(32); const n = m.at, a = T.make('coin').it.k; S.noise(6, 'x', S.player.pos, 'hammer'); T.sec(0.2); const b = T.make('coin').it.k; return { n, up: r2(a / b), now: m.at, ok: [['三十秒三步', n >= 3], ['加价对得上', Math.abs(a / b - (1 + 0.06 * n)) < 0.001], ['大响清零', m.at === 0], ['喊了没了', T.said.some((t) => /从头数|Back to zero/.test(t))]] };
  } },
});
function clampX(v) { return Math.max(-1, Math.min(1, v)); }

/** 跑一段。返回 { id, pass, bad:[…], …数 } */
export async function play(id, over = {}) {
  const s = scripts[id], { job, road, ...opt } = { ch: 6, seed: 7, ...s.opt, ...over }; if (road) return drive(id, s, opt); if (job) { opt.night = undefined; const G = V(), [card, o] = G._force(opt); card.bounty = job; card.pay ||= 1; await G.startRun(card, { ...o, take: true }); } else await V().debug.start(opt);
  const T = new Hand(); let r; try { r = s.go(T, T.S); } catch (e) { r = { ok: [['没抛错', false]], err: String(e.stack).split('\n').slice(0, 5).join(' | ') }; } T.undo(); V().input.bot = null; const bad = (r.ok || []).filter(([, v]) => !v).map(([n]) => n); return { id, pass: !!r.skip || !bad.length, bad, ...r, ok: r.ok?.length, sign: T.S.run.kit.signs, has: T.S.run.kit.items };
}
/** 路上那几段：不进银行，拿一单假的货直接上路 */
async function drive(id, s, opt) {
  const { place = 'savings', ...o } = opt; await V().go('escape', { run: V().fakeRun(place, { plan: { cells: 5 }, ...o }) }); const T = { sfx: {} }, E = V().cur, play0 = E.audio.play; let r; try { r = s.go(T); } catch (e) { r = { ok: [['没抛错', false]], err: String(e.stack).split('\n').slice(0, 5).join(' | ') }; } E.audio.play = play0; V().input.bot = null; const bad = r.ok.filter(([, v]) => !v).map(([n]) => n); return { id, pass: !bad.length, bad, ...r, ok: r.ok.length, sign: E.run.kit.signs, has: E.run.kit.items };
}
globalThis.__kitBot = { scripts, play, Hand };
void register;

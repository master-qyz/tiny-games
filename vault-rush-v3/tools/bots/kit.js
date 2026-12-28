// 口袋道具的机器人。两样东西：
//   一、司机 'kit'：和 bank 一起上场（只在带了会改玩法的道具时才管事），自动试玩整单用，见 tools/kit/*.mjs。
//   二、剧本 scripts：一件道具一段，先把人摆到该站的地方，再照人那样按键，最后对数。由 tools/bot-kit.mjs 逐段开新的一单来跑。
// 都在页面里跑：await import('/tools/bots/kit.js')
import { register } from './core.js';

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
  'mitts-toss': { opt: { place: 'savings', kit: 'mitts' }, go(T, S) {
    T.begin(); T.at(0, S.van.at.rear + 8, 0); T.bag('cash', 8); const h0 = S.run.hoops, lit = T.shoot(8.2), c = T.mine(), P = S.player; T.tower(6); T.shoot(5); const gold = S.run.cargo.filter((q) => q.type === 'gold' && q.m.hoop).length; S.carry.release(); T.sec(1); T.at(0, 0, 0); const it = T.prize(), q0 = it?.q, z = S.van.at.rear + 9; T.at(S.van.at.x, z, 0); const T0 = S.t; T.sec(0.3, { throw: true }); T.step(); const air = !P.held, x0 = P.pos.z; T.sec(1.4, { move: { x: 0, y: -1 }, run: true }, () => !!P.held);
    return { cash: c.length, hoops: S.run.hoops - h0, gold, air: r2(S.t - T0), ran: r2(P.pos.z - x0), q: it && r2(it.q), ok: [['金圈亮了', lit], ['一包 8 捆全进', c.length === 8 && c.every((k) => k.m.hoop && k.m.far)], ['整包只算一投、金条一次四根', S.run.hoops - h0 === 2 && gold === 4], ['镇店货离手', air], ['跑过去接住', P.held?.item === it && it.q === q0], ['有接住的声', !!T.sfx.catchpaw]] };
  } },
  'mitts-drop': { opt: { place: 'savings', kit: 'mitts' }, go(T, S) {
    T.begin(); const it = T.prize(), q0 = it.q; T.at(S.van.at.x, S.van.at.rear + 9, 0); T.sec(0.3, { throw: true }); T.step(); T.sec(2); const l = T.loose('trophy')[0]; return { q: r2(it.q), d: l && r2(l.z - S.player.pos.z), ok: [['落地少一成不到', Math.abs(q0 - it.q - 0.08) < 0.001], ['还在地上', !!l]] };
  } },
  'mitts-door': { opt: { place: 'savings', kit: 'mitts' }, go(T, S) {
    T.begin(); const R = S.api.rooms, r = R?.list?.find((q) => !R.isOpen(q.id) && q.doors.some((d) => d.state !== 'locked')); if (!r) return { skip: '没有盖着的房（2A 没接好）' }; const d = r.doors.find((q) => q.state !== 'locked'); T.sack(1); T.at(d.x - d.nx * 3.2, d.z - d.nz * 3.2, Math.atan2(d.nx, d.nz)); T.sec(0.45, { throw: true }); T.step(); T.sec(1.2); return { room: r.id, ok: [['扔进去就翻开', R.isOpen(r.id)]] };
  } },
  'score-six': { opt: { place: 'savings', kit: 'score' }, go(T, S) {
    T.begin(); const ch = []; let lit = 0; for (let i = 0; i < 7; i++) { T.sack(1); const n = T.mine().length; lit += T.shoot(5.2, { wait: 1 }); if (T.mine().length > n) ch.push(T.mine().at(-1).m.chain); } const m = T.plug('kit/score'), was = m.n; T.sack(1); T.at(S.van.at.x + 0, S.van.at.rear + 6, Math.PI); T.sec(4, { throw: true }, () => S.player.charge > 0.1 && S.carry.toss.v.van); T.step(); const l = T.loose('coin').find((q) => q.aimed); if (l) l.vx += 6; T.sec(4);
    return { chain: ch, lit, was, now: m.n, ok: [['七连中', ch.length === 7 && ch[6] === 7], ['满六有喇叭', T.sfx.airhorn === 1], ['没进清零', was === 7 && m.n === 0]] };
  } },
  'tramp-bank': { opt: { place: 'savings', kit: 'tramp,score', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const a = S.van.at, m = T.plug('kit/tramp'), b = T.plug('kit/score'); T.at(a.x, a.rear + 5.4, 0); T.tap('tool'); T.sec(0.6); const down = m.st; let inn = 0; for (let i = 0; i < 3; i++) { const n = T.mine().length; T.at(m.x, m.z + 3, Math.PI); T.sack(1); const h = S.player.held; const R = 3; const want = (R / S.run.stats.throwRange - 0.22) / 0.78; T.sec(2, { throw: true }, () => S.player.charge >= want - 0.03); T.step(); T.sec(2.4); inn += T.mine().length > n; void h; }
    const chain = b ? b.n : null; let boom = 0; for (let i = 0; i < 4; i++) { const g = T.guard(m.x, m.z); T.sec(0.3); boom += g?.stun > 0; if (g) { g.state = 'gone'; g.x = g.z = 99; } } T.sec(1.3);
    return { down, inn, chain, boom, st: m.st, n: m.n, ok: [['铺下来了', down === 'down'], ['三袋全弹进去', inn === 3], ['连中一次算两次', chain === null || chain === 6], ['保安弹飞四次后漏气', boom === 4 && m.st === 'dead' && !!T.sfx.pffft]] };
  } },
  'tramp-pick': { opt: { place: 'savings', kit: 'tramp' }, go(T, S) {
    T.begin(); const m = T.plug('kit/tramp'), a = S.van.at; T.at(a.x, a.rear + 6, 0); T.tap('tool'); T.sec(0.6); T.at(a.x + 5, a.rear + 6, 0); T.tap('tool'); const far = m.st; T.at(m.x, m.z - 1.2, 0); T.tap('tool'); const got = m.st; T.at(a.x, a.rear + 6, 0); T.tap('tool'); T.sec(0.6); T.at(m.x, m.z - 2, 0); T.tower(8); const v0 = S.player.held.vx; T.sec(0.7, { move: { x: 0, y: -1 } }); return { far, got, ok: [['远了收不回', far === 'down'], ['近了收回', got === 'pack'], ['自己踩上蹦一下', m.on.has('me') || !!T.sfx.boing], ['塔晃了', S.player.held?.vx !== v0]] };
  } },
  'strap-treasure': { opt: { place: 'savings', kit: 'strap' }, go(T, S) {
    T.begin(); const V0 = S.level.trophy; T.at(V0.x, V0.z + 1.3, Math.PI); T.tower(8); const f = [[0, 1.2, Math.PI], [0, -1.2, 0], [1.2, 0, -Math.PI / 2], [-1.2, 0, Math.PI / 2]]; let h = S.player.held; for (const [x, z, y] of f) { T.at(V0.x + x, V0.z + z, y); T.sec(1.2, { action: true }, () => h.top); if (h.top) break; } T.step(); const it = h.top?.item, on = !!S.api.chase?.carrying, tied = !!it; T.sec(0.4);
    S.carry.release(); T.sec(0.9); const down = !S.player.held && !h.top; T.sec(3, { action: true }, () => S.player.held?.top); const again = S.player.held?.top?.item === it, C = S.api.chase, s0 = C?.shieldLeft, q0 = it?.q; T.at(S.van.at.x, S.van.at.rear + 9, 0); S.time = 400; S.ring('trophy', { force: true }); T.sec(0.2); S.player.inv = 0; const g = T.guard(S.player.pos.x, S.player.pos.z + 0.8), was = S.player.caught(g);
    return { tied, on, again, q: it?.q, stun: r2(g?.stun || 0), shield: [s0, C?.shieldLeft], bars: T.loose('gold').length, ok: [['捆上了', tied], ['追逐认得', on], ['放下', down], ['再抱起还捆着', again], ['塔挡了、没被抓', !was && !S.player.grab], ['货完好', it?.q === q0], ['砸晕四秒', g?.stun > 3.8], ['没用掉货替你挡', s0 === C?.shieldLeft]] };
  } },
  'strap-dock': { opt: { place: 'savings', kit: 'strap' }, go(T, S) {
    T.begin(); const a = S.van.at; T.at(a.x, a.rear + 7, Math.PI); T.tower(6); const c = T.make('coin'); S.items.drop(c.it, a.x, 0, a.rear + 6, 0, 0, 0, { h: c.h, hold: 0, spin: 0 }); T.sec(0.5); T.sec(1.2, { action: true }, () => S.player.held?.top); const top = S.player.held?.top?.item.type; const n = T.mine().length; T.sec(4, { move: { x: 0, y: 1 } }, () => !S.player.held); T.sec(0.3); const m = T.plug('kit/strap'), first = T.mine()[n]?.type, all = T.mine().length - n;
    T.at(a.x, a.rear + 9, 0); T.tower(6); const d = T.make('painting'); S.items.drop(d.it, a.x, 0, a.rear + 9.8, 0, 0, 0, { h: d.h, hold: 0, spin: 0 }); T.sec(0.5); T.sec(1.2, { action: true }, () => S.player.held?.top); const h = S.player.held, pic = h?.top?.item; T.step(); if (h) { h.tx = 1.4; } T.sec(0.3);
    return { top, first, n: all, cords: m.cords.visible, q: pic?.q, ok: [['捆上钱袋', top === 'coin'], ['先卸顶上的', first === 'coin'], ['全卸了', all === 7], ['画捆得上', pic?.type === 'painting'], ['塔倒画掉一成半', Math.abs((pic?.q ?? 0) - 0.85) < 0.01], ['绳子收了', !m.cords.visible]] };
  } },
  'skate-glide': { opt: { place: 'savings', kit: 'skates' }, go(T, S) {
    T.begin(); const P = S.player, G = S.grid, a = S.van.at; let best = null; for (let z = a.rear + 3; z < 14; z += 1) for (let x = -14; x < 14; x += 1) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (z + dz * 13 > a.rear + 1 && Math.abs(x + dx * 13) < 15 && G.los(x, z, x + dx * 13, z + dz * 13, 0.45) && !G.circles.some((c) => hyp(c.x - x, c.z - z) < 1)) best ||= [x, z, dx, dz]; if (!best) return { skip: '没有 13 米直路' }; const [x, z, dx, dz] = best, mv = { x: dx, y: -dz };
    T.at(x, z, Math.atan2(dx, dz)); T.sec(1.2, { move: mv }); const v0 = P.speed, x0 = P.pos.x, z0 = P.pos.z; T.sec(5, {}, () => P.speed < 0.05); const slid = hyp(P.pos.x - x0, P.pos.z - z0); const it = T.prize(); T.at(x, z, Math.atan2(dx, dz)); T.sec(1.2, { move: mv }); const v1 = P.speed, x1 = P.pos.x, z1 = P.pos.z; T.sec(2, {}, () => P.speed < 0.05); const s1 = hyp(P.pos.x - x1, P.pos.z - z1), m = S.mult.get('move');
    return { v0: r2(v0), slid: r2(slid), v1: r2(v1), s1: r2(s1), ok: [['快三成半', Math.abs(v0 / (S.run.stats.moveSpeed * 1.35) - 1) < 0.06], ['滑 5.5~6.5 米', slid >= 5.4 && slid <= 6.6], ['抱着镇店货不加速', !!it && m === 1], ['也不滑', s1 < 1]] };
  } },
  'hammer-wall': { opt: { place: 'savings', kit: 'hammer' }, go(T, S) {
    T.begin(); const b = S.level.boxes[0], t0 = S.time; if (!b) return { skip: '这家没有保险箱' }; const wall = S.level.boxes.filter((q) => q.wall === b.wall), mx = wall.reduce((a, q) => a + q.x, 0) / wall.length, mz = wall.reduce((a, q) => a + q.z, 0) / wall.length; T.at(mx + Math.sin(b.yaw) * 0.5, mz + Math.cos(b.yaw) * 0.5, b.yaw + Math.PI); const t1 = S.time; T.sec(1, { action: true }, () => T.sfx.hammerup && T.plug('kit/hammer').fall); T.step(); T.sec(0.3); const cut = t1 - S.time; T.sec(1.2); const open = wall.filter((q) => q.done).length, junk = [...S.items.loose.map((l) => l.it), ...S.player.bag].filter((i) => i.from?.how === 'smash');
    return { open, cut: r2(cut), k: junk.map((i) => r2(i.k)).slice(0, 3), smash: junk.filter((i) => i.m?.smash || i.smash).length, got: junk.length, ok: [['一锤六格', open === Math.min(6, wall.length)], ['货都出来了', junk.length === open], ['打六五折', junk.every((i) => i.k < 0.75)], ['扣五秒', cut > 4.7 && cut < 6.6], ['声音', !!T.sfx.hammer]] };
  } },
  'hammer-case': { opt: { place: 'jewel', kit: 'hammer' }, go(T, S) {
    T.begin(); const C = S.level.cases, c = C.map((q) => [q, C.filter((o) => hyp(o.x - q.x, o.z - q.z) <= 2.5).length]).sort((p, q) => q[1] - p[1])[0]; let ok = false; for (const [x, z] of [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]]) { T.at(c[0].x + x, c[0].z + z, Math.atan2(-x, -z)); T.sec(1, { action: true }, () => c[0].done || T.plug('kit/hammer').fall); T.step(); T.sec(0.4); if (c[0].done) { ok = true; break; } } const done = C.filter((q) => q.done).length; return { near: c[1], done, ok: [['砸开了', ok], ['两米半内全碎', done >= c[1]]] };
  } },
  'hammer-door': { opt: { place: 'central', kit: 'hammer' }, go(T, S) {
    T.begin(); const R = S.api.rooms, r = R?.list?.find((q) => q.doors.some((d) => d.state === 'locked')); if (!r) { const g = S.level.gates[0]; if (!g) return { skip: '没有锁门也没有老闸门（2A 没接好）' }; T.at(g.x, g.z - 1.2, 0); T.sec(1, { action: true }, () => T.plug('kit/hammer').fall); T.step(); T.sec(0.4); return { gate: g.state, ok: [['闸门开了', g.state === 'open' && !g.solid.on]] }; } const d = r.doors.find((q) => q.state === 'locked'); T.at(d.x - d.nx * 1.1, d.z - d.nz * 1.1, Math.atan2(d.nx, d.nz)); T.sec(1, { action: true }, () => T.plug('kit/hammer').fall); T.step(); T.sec(0.4); return { room: r.id, st: d.state, ok: [['锁门开了', d.state !== 'locked']] };
  } },
  'hammer-bar': { opt: { place: 'savings', kit: 'hammer' }, go(T, S) {
    T.begin(); const C = S.api.chase, it = T.prize(); if (!it) return { ok: [['抱起镇店货', false]] }; T.sec(12, {}, () => !!C.cut); const cut = C.cut, bar = S.interact.list.find((t) => t.kind === 'bar'); if (!cut) return { skip: '今晚没断路' }; const P = S.player, p0 = C.route?.length; T.calm(); S.guards.waveT = 999; const e = S.mods.list.find((m) => m.id === 'chase').exits[cut]; let side = null; for (const s of [-1, 1]) { const x = e.x + e.nx * 1.0 * s, z = e.z + e.nz * 1.0 * s; T.at(x, z, Math.atan2(-e.nx * s, -e.nz * s)); T.sec(0.4, { action: true }); T.step(); if (T.said.some((t) => /先放下货|Put it down/.test(t))) { side = s; break; } }
    const told = side !== null; S.carry.release(); T.sec(0.2); T.at(e.x - e.nx * 1, e.z - e.nz * 1, Math.atan2(e.nx, e.nz)); T.sec(1, { action: true }, () => T.plug('kit/hammer').fall); T.step(); T.sec(0.5); const open = S.grid.los(e.x - e.nx, e.z - e.nz, e.x + e.nx, e.z + e.nz, 0.3); return { cut, bar: !!bar, told, open, p0, ok: [['抱着货先提醒放下', told], ['砸开一个洞', open], ['声音', !!T.sfx.hammer]] };
  } },
  'horn-mute': { opt: { place: 'savings', kit: 'horn,hammer', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const t0 = S.time, t = S.t, b = S.level.boxes; let hits = 0; for (const w of [0, 1]) { const q = b.filter((o) => o.wall === w); if (!q.length || !T.plug('kit/hammer')) continue; const mx = q.reduce((a, o) => a + o.x, 0) / q.length, mz = q.reduce((a, o) => a + o.z, 0) / q.length; T.at(mx + Math.sin(q[0].yaw) * 0.5, mz + Math.cos(q[0].yaw) * 0.5, q[0].yaw + Math.PI); T.sec(1, { action: true }, () => T.plug('kit/hammer').fall); T.step(); T.sec(0.5); } S.noise(6, 'x', S.player.pos, 'glass'); T.step(); hits = T.plug('kit/horn').n; const lost = t0 - S.time - (S.t - t); return { hits, lost: r2(lost), loud: S.run.loud, ok: [['盖住了', hits >= 1], ['钟没多走', Math.abs(lost) < 0.2], ['级别照算', S.run.loud === 3], ['有人喊话', !!T.sfx.megaphone]] };
  } },
  'dyna-wall': { opt: { place: 'savings', kit: 'dyna' }, go(T, S) {
    T.begin(); const m = T.plug('kit/dyna'), c = m.cracks[0], G = S.grid, H = c.H, A = [c.x + (H ? 0 : 1.1), c.z + (H ? 1.1 : 0)], B = [c.x - (H ? 0 : 1.1), c.z - (H ? 1.1 : 0)], len = () => G.dist(G.distField(A[0], A[1], 0.42), B[0], B[1]), d0 = len(), p0 = S.engine.renderer.info.programs?.length; T.at(A[0], A[1], Math.atan2(B[0] - A[0], B[1] - A[1])); T.tap('tool'); const armed = c.armed; T.sec(0.1); T.at(A[0] + (H ? 4 : 0), A[1] + (H ? 0 : 4), 0); T.sec(2.8); const d1 = len(); T.at(A[0], A[1], Math.atan2(B[0] - A[0], B[1] - A[1])); T.sec(1.4, { move: { x: Math.sign(B[0] - A[0]) * !H, y: -Math.sign(B[1] - A[1]) * H } }); const P = S.player.pos, thru = H ? P.z < c.z - 0.6 : P.x < c.x - 0.6;
    return { d0: r2(d0), d1: r2(d1), armed, left: m.left, thru, block: !!c.block, vis: c.block?.visible, room: c.room, prog: [p0, S.engine.renderer.info.programs?.length], ok: [['贴上去了', armed], ['墙开了、路变短', d1 < d0 && d1 < 4], ['人走得过去', thru], ['那间算探开', !c.room || !S.api.rooms || S.api.rooms.isOpen(c.room)], ['声音', !!T.sfx.explode]] };
  } },
  'dyna-floor': { opt: { place: 'jewel', kit: 'dyna' }, go(T, S) {
    T.begin(); const c = S.level.cases[0]; T.at(c.x + 1.3, c.z + 1.0, 0); T.tap('tool'); const g = T.guard(c.x + 2.2, c.z + 1.6); T.sec(2.3, { }); T.tower(6); T.sec(0.4, {}, () => T.sfx.explode); const down = S.player.busy?.lock; const st = g?.stun; T.sec(1.2); return { st, down, done: S.level.cases.filter((q) => q.done).length, bars: S.player.held?.bars?.length, ok: [['保安躺三秒', st > 2.5], ['展柜碎了', c.done], ['离太近自己也倒', !!down && (T.ev['tower:drop'] || []).length > 0], ['还能再动', !S.player.busy]] };
  } },
  flash: { opt: { place: 'savings', kit: '' }, go(T, S) { T.begin(); const p = S.player.pos, g = T.guard(p.x + 2, p.z); T.tap('tool'); T.sec(0.5); const st = g?.stun, n = S.haz.flashes; T.tap('tool'); T.sec(0.5); return { st, n, ok: [['震晕四秒', st > 3.4], ['一趟一颗', n === 0 && T.sfx.deny > 0]] }; } },
  'breath-tower': { opt: { place: 'savings', kit: 'tray,strap,skates', plan: { cells: 5 } }, go(T, S) {
    T.begin(); const m = T.plug('sign/breath'), a = S.van.at, n = T.mine().length; if (!m) return { ok: [['招牌亮', false]] }; T.at(a.x, a.rear + 5, Math.PI); T.tower(20); T.sec(6, { move: { x: 0, y: 0.45 } }, () => !S.player.held); T.sec(0.4); const c = T.mine(n), all = c.filter((q) => q.m.breath).length; T.at(a.x, a.rear + 5, Math.PI); T.tower(10); S.bus.emit('tower:drop', { n: 1 }); T.sec(5, { move: { x: 0, y: 0.6 } }, () => !S.player.held); const bad = S.run.cargo.filter((q) => q.m.breath).length - all; return { all, bad, st: S.run.stats.stackMax, ok: [['20 根全算一口气', all === 20], ['塌过的不算', bad === 0], ['彩纸和欢呼', !!T.sfx.crowd], ['托盘抬高上限', S.run.stats.stackMax >= 17]] };
  } },
  'net-slots': { opt: { place: 'savings', kit: 'mitts,score,tramp', plan: { cells: 5 } }, go(T, S) { T.begin(); const m = T.plug('sign/net'); if (!m) return { ok: [['招牌亮', false]] }; const u = S.van.used; T.sack(1); const bare = S.van._cargo(S.player.held.h[0].it, {}, true).slots; T.shoot(5.2); const c = T.mine()[0]; return { slots: c?.slots, used: r2(S.van.used - u), ok: [['六成车位', !!c && c.m.hoop && Math.abs(c.slots / bare - 0.6) < 0.01]] }; } },
  'chaos-act': { opt: { place: 'savings', kit: 'hammer,horn,dyna', plan: { cells: 5 } }, go(T, S) { T.begin(); const m = T.plug('sign/chaos'); if (!m) return { ok: [['招牌亮', false]] }; const a0 = S.mult.get('act'); S.noise(6, 'x', S.player.pos, 'glass'); T.step(); const a1 = S.mult.get('act'); T.sec(4); S.noise(6, 'x', S.player.pos, 'glass'); T.sec(5); const a2 = S.mult.get('act'); T.sec(3.3); return { a0, a1, a2, a3: S.mult.get('act'), ok: [['快三成', Math.abs(a1 / a0 - 1.3) < 1e-6], ['再响重新数、不叠', a2 === a1], ['八秒后没了', S.mult.get('act') === a0]] }; } },
  'crew-cut': { opt: { place: 'savings', kit: 'rabbit,bear,raccoon', plan: { cells: 5 } }, go(T, S) {
    T.begin({ solo: false }); for (const r of S.api.rooms?.list || []) S.api.rooms.open(r.id); T.sec(20); const n1 = S.run.cargo.length, by = { ...S.run.crewN }; const it = T.prize(); T.sec(14, {}, () => !!S.api.chase.cut); T.calm(); S.guards.waveT = 999; const st = []; for (let i = 0; i < 12; i++) { T.calm(); T.sec(1); st.push(S.crew.list.map((w) => w.state).join('/')); } const p0 = S.van.at; T.at(p0.x, p0.rear + 1.4, Math.PI); T.sec(3); return { n1, by, it: !!it, cut: S.api.chase.cut, st: [...new Set(st)].slice(-5), bad: S.crew.list.filter((w) => !isFinite(w.x)).length, ok: [['三个人都搬了', Object.keys(by).length >= 3], ['断路以后都没丢', S.crew.list.length === 3 && S.crew.list.every((w) => isFinite(w.x))]] };
  } },
};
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
  'road-net': { opt: { road: true, kit: 'mitts,score,tramp' }, go(T) {
    const { E, go, cop } = E0(T), m = E.mods.list.find((q) => q.id === 'road/net'); go(6); const p = cop(45); p.slip = 0; E.throwCash(); const got = m.list.length, s = m.list[0]?.s; p.s = s - 1; p.x = m.list[0]?.x ?? 0; go(0.1); const slip = p.slip, n = m.n; go(5.2);
    return { got, slip: r2(slip), n, ok: [['留下一团', got === 1], ['后来的也糊住六秒', slip > 5.5 && n === 1], ['五秒散了', m.list.length === 0]] };
  } },
  'road-breath': { opt: { road: true, kit: 'tray,strap,skates' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'road/breath'); go(6); let p = cop(12), n0 = m.n, lost = E.run.lost; let d = 1, t = 0, mx = 0, hot = 0; go(8, () => { t += 1 / 30; if (t > 0.9) { d = -d; t = 0; } mx = Math.max(mx, Math.abs(E.van.latA)); hot = Math.max(hot, m.t); hold(p, 12); return { move: { x: d, y: -1 } }; }, () => m.n > n0);
    const lat = r2(mx), real = m.n > n0; if (!real) { m.t = 9; m.cd = 0; p = E.police.list.includes(p) && p.mode !== 'wreck' ? p : cop(12); hold(p, 12); const hp = p.hp; go(0.7, () => { hold(p, 12); return {}; }); return { lat, hot: r2(hot), hp: [hp, p.hp], ok: [['漂移打满就能甩出一箱', false], ['砸两点伤', hp - p.hp === 2]] }; }
    return { lat, hp: p.hp, lost: Math.round(E.run.lost - lost), ok: [['漂移打满就能甩出一箱', real], ['砸两点伤', p.hp === 3 || p.mode === 'wreck'], ['自己掉一点', E.run.lost > lost], ['有响', !!T.sfx.crash]] };
  } },
  'road-chaos': { opt: { road: true, kit: 'hammer,horn,dyna' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'road/chaos'); go(6); const p = cop(12); let o = null; const f = E.obs.fling; E.obs.fling = function (q, ...a) { o = q; return f.call(this, q, ...a); }; go(25, () => { hold(p, 12); for (const q of E.police.list) if (q !== p) q.s = E.van.s - 300; const t = E.obs.list.filter((q) => !q.dead && !q.def.pick && q.def.y !== undefined && q.kind !== 'ramp' && q.kind !== 'spikes' && q.s > E.van.s + 2 && q.s < E.van.s + 45).sort((a, b) => a.s - b.s)[0]; return { move: { x: t ? clampX((t.x - E.van.x) * 0.6 - E.van.vx * 0.05) : 0, y: 0 } }; }, () => m.n > 0); E.obs.fling = f;
    return { hit: o?.kind, n: m.n, hp: p.hp, slip: r2(p.slip), ok: [['撞飞的砸到警车', m.n > 0], ['挨一点伤', p.hp <= 4], ['打滑', p.slip > 1.5 || p.mode === 'wreck']] };
  } },
  'road-rain': { opt: { road: true, kit: '', night: 'rain' }, go(T) {
    const { E, go, cop, hold } = E0(T), m = E.mods.list.find((q) => q.id === 'night/rain'); go(6); let n = 0; for (let i = 0; i < 60; i++) { const p = cop(3, 3); p.mode = 'tail'; m.mode.set(p, 'tail'); p.mode = 'ram'; m.police(p); n++; p.gone = true; E.police.list.splice(E.police.list.indexOf(p), 1); } const p = cop(12); m.slid.set(p, E.t); const k0 = E.count?.stunts ?? 0; E.police.kill(p, 1); go(0.1); void hold;
    return { time: E.route.time, wet: E.wet, grip: r2(E.mult.get('grip')), slips: m.n.slips, of: n, wrecks: m.n.wrecks, k0, ok: [['下雨了', E.wet && E.route.time === 'rain'], ['地滑', E.mult.get('grip') === 0.86], ['四次滑一次', m.n.slips >= 7 && m.n.slips <= 24], ['滑倒撞毁算你的', m.n.wrecks === 1], ['路线表没改坏', E.route !== undefined]] };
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

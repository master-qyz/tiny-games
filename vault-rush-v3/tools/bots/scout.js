// 探图的司机 + 探图剧本。
//   司机 'scout'：先看一圈。没锁的房一间间走到门口看翻开，锁着的拿钻头、备用钥匙去开。只看不拿，和 bank 一起上场时排在搬货前面
//   剧本 rooms：tour 一家走遍（提示、翻开、货归位、钻两扇、捡钥匙）　nap 值班的　bell 铃响弹锁　kick 每扇门踢一遍　crack 炸墙、听诊　crowd 乱踢乱跑几百次看有没有人卡住　hitch 翻开那一秒半的帧时间
//   由 tools/bot-rooms.mjs 逐段开新的一单来跑。都在页面里跑：await import('/tools/bots/scout.js')
import { register, Body } from './core.js';
import { Hand } from './kit.js';
import { ROOM, DOOR, NAP } from '../../src/data/tune/rooms.js';
import { pose } from '../../src/heist/pool.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100, out = (d, k) => [d.x - d.nx * k, d.z - d.nz * k], outer = (r) => r.doors.filter((d) => d.kind !== 'arch');
const plug = (S) => S.mods.list.find((m) => m.id === 'rooms/index' || m.id === 'rooms');

// ---------------------------------------------------------------- 司机
register('scout', {
  order: 10, when: (S) => !!S.areas?.on,
  tasks(S, mem, body) {
    const R = S.api.rooms; if (!R || S.alarm || S.player.held) return []; const far = (x, z) => body.dist(x, z), list = [];
    for (const r of S.areas.rooms) for (const d of r.doors) { // 看一间：走到门口就行
      const [x, z] = out(d, 0.9); if (R.isOpen(r.id) || !isFinite(far(x, z))) continue;
      if (!r.locked) list.push({ id: 'look#' + r.id, score: 400 / (far(x, z) + 4), at: { x, z }, r: 0.4, do: 'walk', until: () => R.isOpen(r.id) });
      else if ((S.run.drills > 0 || R.hasKey) && !R.drilling.includes(r.id) && d.kind !== 'arch') list.push({ id: 'lock#' + r.id, score: 500 / (far(x, z) + 4), at: { x, z }, r: 0.4, sec: 1.5, until: () => !r.locked || R.drilling.includes(r.id) });
    }
    if (R.key && S.areas.rooms.some((r) => r.locked)) list.push({ id: 'key', score: 600 / (far(R.key.x, R.key.z) + 4), at: { x: R.key.x, z: R.key.z }, r: 0.5, do: 'walk', until: () => R.hasKey }); return list;
  },
});

// ---------------------------------------------------------------- 剧本的手脚
class Feet extends Hand {
  constructor() { super(); this.body = new Body(this.S, { skill: 'good', seed: 3 }); this.R = plug(this.S); this.far = 0; }
  /** 走过去，照人那样绕着墙走。到了还是走不到 */
  go(x, z, { near = 0.3, sec = 25, run = true } = {}) { let ok = false; this.sec(sec, () => { const b = { move: { x: 0, y: 0 }, run: false }; this.body.t += 1 / 30; ok = this.body.go(b, x, z, { near, run }); return b; }, () => ok); return ok; }
  /** 进场：巡逻请走，值班的留着，钟拨长 */
  enter(o = {}) { this.begin({ calm: false, ...o }); const S = this.S; for (const g of S.guards.list) if (g.kind !== 'nap') { g.state = 'gone'; g.x = g.z = 99; if (g.fan) g.fan.mesh.visible = false; } S.time = S.run.time = 900; this.step(); }
  rooms() { return this.S.areas.rooms.filter((r) => r.lid); }
  /** 走到门口，等它翻完 */
  look(r) { const d = outer(r).map((q) => ({ q, k: this.dist(...out(q, 0.9)) })).concat(r.doors.map((q) => ({ q, k: this.dist(...out(q, 0.9)) + 5 }))).sort((a, b) => a.k - b.k)[0].q; this.go(...out(d, 0.9), { sec: 12 }); this.sec(2.3); return this.S.api.rooms.isOpen(r.id); }
  dist(x, z) { const G = this.S.grid, p = this.S.player.pos; return G.dist(G.distField(p.x, p.z, 0.42), x, z); }
  /** 走开也不会被什么东西拿着、推着 */
  free() { const S = this.S; if (S.player.held) S.carry.release(); }
}
/** 一件货现在画在哪：和进场时记下的位姿比 */
function placed(h, p) {
  const e = pose(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]).elements.slice(); let a; if (h.pool) { const q = h.pool.parts[0]; if (!q.id) return true; a = q.cull ? Array.from(q.cull.all.slice(h.i * 16, h.i * 16 + 16)) : Array.from(q.im.instanceMatrix.array.slice(h.i * 16, h.i * 16 + 16)); } else { h.mesh.updateMatrix(); a = h.mesh.matrix.elements; }
  return a.every((v, i) => Math.abs(v - e[i]) < 0.02);
}
const nows = () => performance.now();

/** 一段：opt(place, seed) 开局，go(T, S, o) → { ok:[[说明, 真假]…], …数 } */
export const scripts = {
  tour: { opt: (seed) => ({ plan: { locks: 2, badOk: 'EWM', must: ['E', 'W', 'M', undefined][seed % 4] } }), go(T, S) {
    T.enter(); const R = S.api.rooms, D = T.R.doors, H = T.R.hints, list = T.rooms(), hand = S.run.hand, bad = [], seen = {}, how = {}; let items = 0;
    const pop = T.R._pop.bind(T.R); T.R._pop = (r) => { const v = pop(r); for (const [x, z, h] of r.tall) if (r.t < hyp(x - r.from.x, z - r.from.z) / ROOM.lid.speed && h * r.e > ROOM.lid.top + 0.03) bad.push(r.id + ' 家具顶穿了还没翻的盖板'); return v; };
    const snap = new Map(list.map((r) => [r, r.h.filter((h) => !h.dead && h.fa).map((h) => ({ h, p: [...h.fa] }))])), hint = (r, d) => { // 站在门外看提示：该有的有，不该有的没有
      if (!r.hints.length && !H.list.some((q) => q.r === r)) return; const q = H.list.find((k) => k.r === r && k.D.ds.includes(d)); if (!q) return; const want = ['relic', 'gold', 'snore', 'red', 'tick'].filter((k) => r.hints.includes(k)).slice(0, 2), on = Object.keys(q.a).filter((k) => q.a[k] > 0.9); for (const k of on) seen[k] = (seen[k] || 0) + 1; if (want.join() !== on.sort((a, b) => want.indexOf(a) - want.indexOf(b)).join()) bad.push(`${r.id} 提示该是 ${want} 看到 ${on}`);
    };
    for (let guard = 0; guard < 12; guard++) {
      const r = list.filter((q) => !R.isOpen(q.id)).map((q) => ({ q, k: Math.min(...q.doors.map((d) => T.dist(...out(d, 2.2)))) + (q.locked ? 200 : 0) })).sort((a, b) => a.k - b.k)[0]?.q; if (!r) break;
      const d = outer(r).sort((a, b) => T.dist(...out(a, 2.2)) - T.dist(...out(b, 2.2)))[0]; if (!T.go(...out(d, 2.2))) bad.push(r.id + ' 门外走不到'); T.sec(0.5); hint(r, d);
      if (r.locked) { if (R.key) { T.go(R.key.x, R.key.z, { near: 0.5 }); T.sec(0.2); T.go(...out(d, 0.9)); } else T.go(...out(d, 0.9)); const t = S.t, w = S.run.drills > 0 && !R.hasKey ? 'drill' : R.hasKey ? 'key' : 'hammer'; how[w] = (how[w] || 0) + 1; const cur = S.interact.cur; if (cur?.kind !== 'door' || (w === 'hammer') !== cur.dim) bad.push(`${r.id} 锁门的提示不对 ${cur?.kind} ${cur?.verb}`); if (w === 'hammer') R.unlock(d, 'hammer'); else T.tap('action'); T.sec(12, {}, () => !r.locked); if (r.locked) { bad.push(r.id + ' 没打开'); R.unlock(d, 'hammer'); } else if (w !== 'hammer') how[w + 'Sec'] = r2(S.t - t); if (R.isOpen(r.id) && w === 'x') break; }
      if (!T.look(r)) { const p = S.player.pos; bad.push(`${r.id} 没翻开 站在 ${r2(p.x)},${r2(p.z)}`); continue; } for (const { h, p } of snap.get(r)) { items++; if (!h.dead && !placed(h, p)) bad.push(`${r.id} 有件货没长到原位 ${h.type} ${JSON.stringify(p.map(r2))}`); } if (r.items.length || r.h.length || Math.abs(r.grp.scale.y - 1) > 1e-6) bad.push(r.id + ' 没归位'); T.free();
    }
    const n = hand.items.filter((i) => list.some((r) => r.id === i.room)).length; T.sec(0.3); return { cards: hand.rooms.map((q) => q.id + q.card).join(' '), rooms: list.length, items, spots: n, seen, how, bad: [...new Set(bad)].slice(0, 6), ok: [['全翻开了', list.every((r) => R.isOpen(r.id)) && S.run.rooms.opened === list.length], ['盖板收了', !T.R.lids.mesh.visible], ['没有毛病', !bad.length], ['保安都露面了', S.guards.list.every((g) => g.ch.root.visible)], ['圆门、门板都开着', D.list.every((q) => q.d.state !== 'locked')]] };
  } },
  nap: { opt: () => ({ plan: { must: 'W', badOk: 'W', locks: 0 } }), go(T, S) {
    T.enter(); const N = T.R.nap, q = N.list[0], R = S.api.rooms; if (!q) return { ok: [['发到值班的', false]] }; const r = S.areas.rooms.find((k) => k.id === q.room), safe = S.run.hand.items.filter((i) => i.room === r.id && i.type === 'safe').length, hid = !q.g.ch.root.visible; const st = () => q.g.state; T.go(...out(outer(r)[0] || r.doors[0], 0.9)); T.sec(2.4); const shown = q.g.ch.root.visible;
    const spots = []; for (let k = 1.3; k < 2.8; k += 0.3) for (let y = 0; y < 6.28; y += 0.26) { const x = q.x + Math.sin(y) * k, z = q.z + Math.cos(y) * k; if (isFinite(T.dist(x, z)) && S.grid.los(q.out.x, q.out.z, x, z, 0.05)) spots.push([x, z, Math.abs(k - 2.2)]); } const spot = spots.sort((m, n) => m[2] - n[2])[0]; if (!spot) return { ok: [['值班的跟前站得下人', false]] };
    T.go(spot[0], spot[1], { run: false }); const walk = st(); S.noise(1, '轻响', q, 'x'); T.sec(0.3); const one = st(); const far = { x: q.x + 9, z: q.z }; S.bus.emit('noise', { lv: 3, x: far.x, z: far.z }); const off = st();
    const P = S.player, t0 = S.time; let a = 0; T.sec(3, (t) => ({ move: { x: Math.sin(t * 9) > 0 ? 1 : -1, y: 0 }, run: true }), () => (a = st() !== 'sleep')); const stretch = st(), sec = t0 - S.time; T.sec(NAP.stretch + 0.6); const up = st(); return { stretch, up, safe, sec: r2(sec), at: r2(hyp(P.pos.x - q.x, P.pos.z - q.z)), ok: [['盖着时不露面', hid], ['翻开后看得见', shown], ['走路吵不醒', walk === 'sleep'], ['一级响声吵不醒', one === 'sleep'], ['九米外的响吵不醒', off === 'sleep'], ['跑半秒就醒', a && stretch === 'stretch'], ['喊一声扣时间', sec > NAP.sec * 0.6], ['伸完懒腰开始追', !['sleep', 'stretch', 'nap'].includes(up)]] };
  } },
  bell: { opt: () => ({ plan: { must: 'W', badOk: 'EW', locks: 2 } }), go(T, S) {
    T.enter(); const D = T.R.doors, locks = S.areas.rooms.filter((r) => r.locked), r = locks[0], d = outer(r).find((q) => isFinite(T.dist(...out(q, 0.9)))), solid = () => D.list.filter((q) => q.solid?.on).length, n0 = solid(), leak = locks.filter((q) => q.doors.some((k) => isFinite(T.dist(...out(k, -0.9))))).map((q) => q.id); T.go(...out(d, 0.9)); T.tap('action'); T.sec(2); const mid = T.R.api?.drilling?.length ?? S.api.rooms.drilling.length; const nap = T.R.nap.list[0]; S.ring('clock', { force: true }); T.step(); const n1 = solid(), some = S.areas.rooms.filter((q) => q.locked).length; T.sec(2); const lit = Math.max(0, ...T.R.hints.list.flatMap((q) => Object.values(q.a)));
    return { locks: locks.length, n0, some, ok: [['锁着的门是实心的', n0 >= locks.length], ['锁着的房没有别的口子进得去 ' + leak, !leak.length], ['正钻着', mid === 1], ['铃一响碰撞当场撤', n1 === 0], ['一扇接一扇弹', locks.length < 2 || some === 1], ['全弹开', !S.areas.rooms.some((q) => q.locked)], ['钻到一半的算钻开', S.run.rooms.drilled === 1], ['盖板不跟着翻', S.areas.rooms.filter((q) => q.lid).some((q) => q.hid)], ['提示全撤', lit === 0], ['值班的醒了', !nap || nap.g.state !== 'sleep'], ['挂锁都落地了', D.fly.every((f) => !f.on)]] };
  } },
  crack: { opt: () => ({ plan: { locks: 0, badOk: '' } }), go(T, S) {
    T.enter(); const R = S.api.rooms, C = Object.values(S.level.cracks || {}).filter((c) => c.room), list = T.rooms(), r = list.find((q) => q.id !== C[0]?.room) || list[0], p = R.peek(r.doors[0]), slot = T.R.lids.slot.get(r).marks.filter((m) => m.name).map((m) => m.name); R.mark(r.id, 'loupe'); const loupe = T.R.lids.slot.get(r).marks.some((m) => m.name === 'loupe'); const c = C[0]; let open = null; if (c) { R.crack(c.id); open = R.isOpen(c.room); }
    T.sec(0.4); return { crack: c?.room, icons: p?.icons, who: p?.who, slot, by: { ...S.run.rooms.by }, ok: [['听得出有什么', !!p && slot.length === (p.empty ? 1 : p.icons.length + (p.who ? 1 : 0))], ['放大镜记号', loupe || slot.length > 3], ['炸开就翻', !c || open], ['记在账上', !c || S.run.rooms.by.blast === 1]] };
  } },
  kick: { opt: () => ({ plan: { locks: 0, badOk: '', cuts: false } }), go(T, S) {
    T.enter(); const D = T.R.doors, bad = []; let n = 0, ram = 0; for (const r of T.rooms()) S.api.rooms.reveal(r.id, 'hack'); S.ring('clock', { force: true }); T.sec(2.4); const P = S.player, G = S.grid; for (const g of S.guards.list) { g.state = 'gone'; g.x = g.z = 99; } S.guards.waveT = 1e9; T.prizeless = true;
    for (const q of D.list) {
      if (q.kind === 'arch') continue; P.inv = 9; const d = q.d, [ox, oz] = out(d, 1.1), inn = [d.x + d.nx * 1.3, d.z + d.nz * 1.3]; T.at(ox, oz, Math.atan2(d.nx, d.nz)); const g = T.guard(...out(d, 2.4)); g.wait = 0; T.sec(0.3); P.inv = 9; let hit = false; T.sec(1.6, () => ({ move: { x: Math.sign(inn[0] - P.pos.x) * (Math.abs(inn[0] - P.pos.x) > 0.1 ? 1 : 0), y: -Math.sign(inn[1] - P.pos.z) * (Math.abs(inn[1] - P.pos.z) > 0.1 ? 1 : 0) } }), () => { P.inv = 9; if (g.stun <= 0 && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 1.1) { g.x = out(d, 1.9)[0]; g.z = out(d, 1.9)[1]; } hit = S.interact.cur?.kind === 'kick'; return hit; });
      if (!hit) { bad.push(q.id + ' 没有踢门的提示'); g.state = 'gone'; g.x = g.z = 99; continue; } n++; const t = S.t; T.tap('action'); if (q.d.state !== 'held' || !q.solid.on) { bad.push(q.id + ' 没踢上'); continue; } T.sec(1.5, {}, () => { P.inv = 9; return false; }); if (g.state === 'ram') ram++; const u = T.R.kick._uv(q, g.x, g.z)[0], w = T.R.kick._uv(q, P.pos.x, P.pos.z)[0]; if (u * w > 0 && Math.abs(u) < 1) bad.push(`${q.id} 保安穿过来了`); T.sec(4, {}, () => { P.inv = 9; return q.d.state === 'broken'; }); const held = S.t - t; if (Math.abs(held - DOOR.kick.hold) > 0.25) bad.push(`${q.id} 顶了 ${r2(held)} 秒`); T.sec(1, {}, () => { P.inv = 9; return false; });
      if (!isFinite(G.dist(G.distField(G.van.x, G.van.rear + 1.4, 0.42), P.pos.x, P.pos.z))) bad.push(q.id + ' 倒下以后回不去车边'); if (q.solid.on) bad.push(q.id + ' 倒下了还挡着'); T.at(...inn); if (S.interact.cur?.kind === 'kick' && T.R.kick.cand === q) bad.push(q.id + ' 能踢第二次'); g.state = 'gone'; g.x = g.z = 99; T.step();
    }
    return { doors: n, ram, kicked: S.run.rooms.kicked, bad: bad.slice(0, 8), ok: [['每扇门都踢得上', n > 0 && !bad.length], ['记在账上', S.run.rooms.kicked === n]] };
  } },
  crowd: { opt: () => ({ plan: { locks: 2, badOk: 'EWM' } }), go(T, S, { n = 60, seed = 1 } = {}) {
    T.enter(); const D = T.R.doors, K = T.R.kick, G = S.grid, P = S.player, bad = [], doors = D.list.filter((q) => q.kind !== 'arch'); let s = seed * 9301 + 7, slams = 0, stillMax = 0; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, home = () => G.distField(G.van.x, G.van.rear + 1.4, 0.42); T.prize(); S.ring('trophy', { force: true }); T.free(); T.sec(3); for (const r of T.rooms()) S.api.rooms.reveal(r.id, 'hack');
    let f = home(); const spot = () => { for (let i = 0; i < 200; i++) { const x = G.X(Math.floor(rnd() * G.W)), z = G.Z(Math.floor(rnd() * G.H)); if (z > G.van.rear + 2 && isFinite(G.dist(f, x, z)) && G.los(x, z, x, z + 0.01, 0.45)) return [x, z]; } return [G.van.x, G.van.rear + 3]; };
    const gs = [0, 1, 2].map(() => T.guard(...spot())).filter(Boolean); S.guards.waveT = 1e9;
    for (let i = 0; i < n; i++) { // 每轮：人往一处跑，追他的三个跟着；随便挑一扇门踢上，哪怕他们就站在门边
      let q = doors.filter((k) => k.d.state === 'open' || k.d.state === 'closed' || k.d.state === 'broken')[Math.floor(rnd() * doors.length)] || null, to = spot(); const inHole = (o) => { const [u, v] = K._uv(q, o.x, o.z); return Math.abs(u) < 0.75 && v < q.w / 2 + 0.4; }; if (q && !inHole(P.pos) && !gs.some(inHole) && !S.guards.list.some(inHole)) { q.kicked = false; for (const d of q.ds) d.state = 'open'; q.k = 1; K.slam(q); slams++; }
      const from = gs.map((g) => ({ g, x: g.x, z: g.z })); let still = 0; T.sec(2 + rnd() * 2.5, () => { P.inv = 9; P.stamina = 100; const b = { move: { x: 0, y: 0 } }; T.body.t += 1 / 30; if (T.body.go(b, ...to)) to = spot(); return b; }, () => { for (const g of S.guards.list) if (g.state === 'chase' && !(g.stun > 0) && g.moved < 0.15 && hyp(g.x - P.pos.x, g.z - P.pos.z) > 2.5) g.jamT = (g.jamT || 0) + 1 / 30; else g.jamT = 0; still = Math.max(still, ...S.guards.list.map((g) => g.jamT || 0)); return false; });
      stillMax = Math.max(stillMax, still); const v = { x: 0, y: 0, z: 0 }; for (const o of [P.pos, ...S.guards.list.filter((g) => g.state !== 'gone' && g.z > G.van.rear + 1)]) { v.x = o.x; v.z = o.z; G.resolve(v, 0.3, { circles: false }); o.in = hyp(v.x - o.x, v.z - o.z) > 0.12 ? (o.in || 0) + 1 : 0; if (o.in > 1) bad.push(`第 ${i} 轮${o === P.pos ? '人' : o.kind + ' ' + o.state}陷在墙里 ${r2(o.x)},${r2(o.z)} 该在 ${r2(v.x)},${r2(v.z)}${o.drv ? ' ' + o.drv : ''}`); } void from;
      if (S.phase !== 'play') { bad.push('没跑完就收工了 ' + S.phase); break; }
    }
    T.sec(4, () => { P.inv = 9; return {}; }); f = home(); if (!isFinite(G.dist(f, P.pos.x, P.pos.z))) bad.push('人回不去车边'); for (const g of S.guards.list) if (g.state !== 'gone' && g.z > G.van.rear + 1 && !isFinite(G.dist(f, g.x, g.z))) bad.push(`保安关在里面 ${r2(g.x)},${r2(g.z)}`);
    return { slams, still: r2(stillMax), bad: bad.slice(0, 6), ok: [['没有人陷住、关住', !bad.length], ['追的人没有干站超过两秒半', stillMax < 2.5]] };
  } },
  /** 要画出来才准：翻开那一秒半，一帧一帧量；和翻开前站着不动的比。js：光算不画的 [平时, 翻开时中位, 翻开时最长] 毫秒 */
  hitch: { draw: true, opt: () => ({ plan: { locks: 0, badOk: '' } }), go(T, S) {
    T.enter(); const E = V().engine, gl = E.renderer.getContext(), px = new Uint8Array(4), js = [], frame = () => { const t = nows(); V().step(1 / 30); js.push(nows() - t); E.render(S.scene, S.camera, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return nows() - t; }, res = []; V().input.bot = { move: { x: 0, y: 0 } };
    for (const r of T.rooms().sort((a, b) => b.h.length - a.h.length).slice(0, 1)) { /* 货最多的那间 */ const d = outer(r)[0] || r.doors[0]; T.at(...out(d, 2.2)); for (let i = 0; i < 12; i++) frame(); const a = []; for (let i = 0; i < 24; i++) a.push(frame()); js.sort((x, y) => x - y); const j0 = js[js.length >> 1]; js.length = 0; S.api.rooms.reveal(r.id, 'walk'); const b = []; for (let i = 0; i < 48; i++) b.push(frame()); a.sort((x, y) => x - y); res.push({ id: r.id, mid: r2(a[12]), was: r2(a.at(-1)), max: r2(Math.max(...b)), k: r2(Math.max(...b) / a[12]), js: [r2(j0), r2(js.slice().sort((x, y) => x - y)[24]), r2(Math.max(...js))] }); js.length = 0; }
    return { res, ok: [['最长一帧不到平时两倍', res.every((q) => q.max <= q.mid * 2)]] };
  } },
};
export async function play(id, { place = 'savings', seed = 5, ...o } = {}) {
  const s = scripts[id]; V().finishHeist = V().finishEscape = () => {}; await V().debug.start({ place, ch: 6, tier: 1, gear: 'fair', seed, ...s.opt(seed) }); const T = new Feet(), r = s.go(T, T.S, { seed, ...o }); V().input.bot = null; return { id, place, seed, ...r, ok: undefined, fail: r.ok.filter((q) => !q[1]).map((q) => q[0]), pass: r.ok.every((q) => q[1]) };
}
globalThis.__scout = { play, scripts };

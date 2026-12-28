// 追逐和老物件的司机 + 老物件逐件剧本。
//   司机 'chase'：抱着镇店货（或者画）、铃又响了，就接管：照脚印跑、看见起手往旁边让、到了车尾扑上去。
//   司机 'relic'：找到今晚的老物件，抱起（推走）它，走到车尾站半秒绑上车顶。脾气不躲不避，碰上就碰上。
//   剧本 relicScripts：一段试一件事，先把人摆到该站的地方，再照人那样按键，最后对数。由 tools/bot-relic.mjs 逐段开新的一单来跑。
// 都在页面里跑：await import('/tools/bots/chase.js')；脚本那头用 drive.mjs 的 loadBots(page, ['chase'])
import { register } from './core.js';
import { Hand } from './kit.js';

const V = () => globalThis.__vr, hyp = Math.hypot, r2 = (v) => Math.round(v * 100) / 100, mod = (S, id) => S.mods.list.find((m) => m.id === id);
export const relicOf = (S) => S.mods.list.find((m) => m.id.startsWith('relic/'));

// ---------------------------------------------------------------- 司机
register('chase', {
  order: 90, when: (S) => !!mod(S, 'chase'),
  react(S, mem, dt, body) {
    const C = mod(S, 'chase'), P = S.player, p = P.pos; if (!S.alarm || !C.item || S.run.cargo.some((c) => c.trophy)) return null; const b = { move: { x: 0, y: 0 }, run: true };
    if (P.grab) { body.beat(b, 'action'); return b; } if (P.held?.item !== C.item) { const l = S.items.loose.find((q) => q.item === C.item); if (!l) return null; if (body.go(b, l.x, l.z, { near: 0.8 })) b.action = true; return b; }
    if (C.canLeap) { mem.z = (mem.z || 0) + dt; body.go(b, S.grid.van.x, S.grid.van.rear + 0.5, { near: 0.05, mag: 0.6 }); b.action = mem.z > body.k.beat; return b; } mem.z = 0;
    const V0 = S.grid.van, r = C.route; if (r.length > 1 && C.step > 2) { let bi = 0, bd = 1e9; r.forEach((q, i) => { const d = hyp(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; bi = i; } }); const q = r[Math.min(r.length - 1, bi + 1)]; body.go(b, q.x, q.z, { r: 0.62, near: 0.05 }); } else body.go(b, V0.x, V0.rear + 1.4, { r: 0.62 });
    const g = S.guards.list.filter((q) => q.state === 'windup' || q.state === 'lunge').map((q) => ({ q, d: hyp(q.x - p.x, q.z - p.z) })).sort((a, c) => a.d - c.d)[0]; if (g && g.d < 3.4 && !(P.inv > 0.4)) { const ux = (p.x - g.q.x) / (g.d || 1), uz = (p.z - g.q.z) / (g.d || 1); for (const s of [1, -1]) if (S.grid.los(p.x, p.z, p.x - uz * s * 1.1, p.z + ux * s * 1.1, 0.55)) { b.move.x = -uz * s; b.move.y = -ux * s; break; } }
    return b;
  },
});
register('relic', {
  order: 20, when: (S) => !!relicOf(S),
  tasks(S, mem, body) {
    const R = relicOf(S), a = S.api.relic; if (!a || a.state === 'roof' || S.alarm) return []; const V0 = S.grid.van, held = R.held, d = held ? 0 : body.dist(a.x, a.z, 0.3); if (!held && (S.player.held || S.areas.under(a.x, a.z))) return [];
    if (held) return [{ id: 'relic', score: 1e5, at: { x: V0.x, z: V0.rear + 0.9 }, near: () => false, wide: R.push ? 0.9 : 0.5, limit: 60, until: () => a.state === 'roof', gone: () => !R.held }];
    return isFinite(d) ? [{ id: 'relicpick', score: 900 / (d + 4), at: { x: a.x, z: a.z }, r: 1.35, do: 'hold', sec: 4, until: () => R.held, aim: { x: a.x, z: a.z } }] : [];
  },
});

// ---------------------------------------------------------------- 剧本的手脚
/** 一个来回走的巡逻，先站着不动 wait 秒 */
const beat = (T, x, z, yaw, wait = 9) => { const g = T.S.guards.spawn('guard', x, z, { way: [{ x, z }, { x: x + 2, z }], state: 'patrol' }); g.yaw = yaw; g.wait = wait; return g; };
/** 直接开一单，今晚就是这件、就是第几晚 */
export async function openRelic(id, night = 1, o = {}) {
  const [card, opt] = V()._force({ place: ({ pot: 'corner', parrot: 'corner', cannon: 'savings' })[id] || 'corner', gear: 'fair', seed: 5, ...o }); opt.force.relic = { id, night }; await V().startRun(card, opt); return V().cur;
}
class Act extends Hand {
  constructor() {
    super(); const S = this.S; this.R = relicOf(S); this.a = S.api.relic; this.log = {}; this.vol = []; this.talk = []; for (const e of ['relic:seen', 'relic:held', 'relic:roof', 'relic:temper', 'room:open', 'noise']) S.bus.on(e, (d) => (this.log[e] ||= []).push({ t: S.t, ...d }));
    const q = S.audio.play; S.audio.play = (n, o) => { if (n === this.R.sound?.[0] || n === 'rl_hum') this.vol.push({ t: S.t, v: o?.vol ?? 1, d: r2(hyp(S.player.pos.x - this.a.x, S.player.pos.z - this.a.z)) }); return q.call(S.audio, n, o); }; const h = S.hud.radio; S.hud.radio = (t, ...a) => { this.talk.push(String(t)); return h.call(S.hud, t, ...a); }; const tt = S.ui.toast; S.ui.toast = (t, ...a) => { this.said.push(String(t)); return tt.call(S.ui, t, ...a); };
    const old = this.undo; this.undo = () => { old(); S.hud.radio = h; S.ui.toast = tt; };
  }
  get P() { return this.S.player; }
  /** 大厅中间一块空地：不在车尾，也不贴着门 */
  hall() { const G = this.S.grid, F = G.front, vf = G.distField(G.van.x, G.van.rear + 1.4), B = this.S.areas; let b = null, bs = 1e9; for (let z = F.z + 1.5; z < F.z + 9; z += 0.5) for (let x = F.x - 6; x <= F.x + 6; x += 0.5) { if (B.at(x, z)?.lid || !(G.dist(vf, x, z) < 1e4) || !G.los(x, z, x, z + 0.01, 1.1)) continue; const s = hyp(x - F.x, z - F.z - 2.6); if (s < bs) { bs = s; b = { x, z }; } } return b || { x: F.x, z: F.z + 2 }; }
  /** 离我 d 米、中间没挡着的一处空地 */
  side(d) { const p = this.P.pos, G = this.S.grid; for (let q = d; q > 1.5; q -= 0.5) for (let k = 0; k < 6.28; k += 0.4) { const x = p.x + Math.sin(k) * q, z = p.z + Math.cos(k) * q; if (G.los(p.x, p.z, x, z, 0.4) && !G.isYard(x, z)) return { x, z }; } return { x: p.x + d, z: p.z }; }
  /** 摆一个站着不动的巡逻 */
  beatGuard(x, z, yaw) { return beat(this, x, z, yaw); }
  /** 站到大厅里去（推着的东西一起挪） */
  stand() { const h = this.hall(), p = this.R.p; this.at(h.x, h.z, 0); if (p) { p.x = h.x; p.z = h.z + 1.2; p.yaw = 0; p.vx = p.vz = 0; } this.step(); return h; }
  /** 一直走到 (x,z)，绕着墙走。返回真 = 到了 */
  walk(x, z, { near = 0.4, run = true, r = 0.42, max = 30, until } = {}) {
    const G = this.S.grid, o = {}; let f = null, t = 99; for (let i = 0; i < max * 30; i++) {
      const p = this.P.pos, d = hyp(x - p.x, z - p.z); if (d < near || until?.()) return true; if (t++ > 20) { t = 0; f = G.distField(x, z, r); } if (!G.steer(f, p.x, p.z, Math.min(r, 0.5), o, { x, z })) { o.x = x; o.z = z; } const dx = o.x - p.x, dz = o.z - p.z, l = hyp(dx, dz) || 1, k = d < 0.8 ? 0.5 : 1; this.step({ move: { x: (dx / l) * k, y: (-dz / l) * k }, run });
    } return false;
  }
  /** 走到它跟前、按住动作键拿起来。间隔盖着就从最近的门进 */
  fetch(o) {
    const S = this.S, a = this.a, r = S.areas.under(a.x, a.z); if (r) { S.api.rooms.open(r.id, 'test'); this.sec(1.6); } const f = S.grid.distField(this.P.pos.x, this.P.pos.z), d = this.R.push ? 1.25 : 0.95; let b = null; for (let i = 0; i < 12; i++) { const k = (i / 12) * Math.PI * 2, x = a.x + Math.sin(k) * d, z = a.z + Math.cos(k) * d, l = S.grid.dist(f, x, z); if (S.grid.los(x, z, x, z + 0.01, 0.36) && l < (b?.l ?? 1e8)) b = { x, z, l }; } if (!b) return false;
    const ok = this.walk(b.x, b.z, { near: 0.3, ...o }); this.P.yaw = this.face(a.x, a.z); this.step(); const v = S.interact.cur; this.verb = v ? { v: v.verb, s: v.sub, rd: v.rd, k: v.kind } : null; this.sec(1.6, { action: true }, () => this.R.held); this.step(); return ok && this.R.held;
  }
  /** 带到车尾。礼花筒路上磕满三下会自己响、把人顶开：响完再推起来走 */
  home(o) {
    const G = this.S.grid, up = () => this.a.state === 'roof'; for (let i = 0; i < 3 && !up(); i++) { if (i) { if (this.R.held || !this.R.empty) break; this.sec(0.8); this.fetch(o); } this.walk(G.van.x, G.van.rear + 0.8, { near: 0.5, r: this.R.push ? 0.9 : 0.5, max: 60, run: false, until: () => up() || (this.R.push && !this.R.held), ...o }); if (this.R.held) this.sec(4, {}, up); }
    return up();
  }
  /** 让一个保安扑到我：摆在脸前，马上起手 */
  pounce(dist = 1.3) { const p = this.P.pos, S = this.S; let k = this.R.p ? this.P.yaw + Math.PI : 0; const k0 = k; for (; k < k0 + 6.2 && !S.grid.los(p.x, p.z, p.x + Math.sin(k) * dist, p.z + Math.cos(k) * dist, 0.4); k += 0.5); const g = this.guard(p.x + Math.sin(k) * dist, p.z + Math.cos(k) * dist); if (g.mesh) g.mesh.visible = true; g.yaw = k + Math.PI; this.P.inv = 0; return g; }
}

// ---------------------------------------------------------------- 剧本
const three = (id) => ({
  /** 第一晚：只有声音，越近越响；开门看见，抱起来，绑上车顶，开走以后算到家 */
  [`${id}-1`]: { id, night: 1, go(T, S) {
    T.begin(); const a = T.a, room = a.room, k0 = S.run.cargo.length, lids = S.areas.on, hid = !T.R.box.visible; T.sec(4); const q = S.areas.rooms.find((r) => r.id === room), d = q?.doors[0]; if (d) T.walk(d.x - d.nx * 2.6, d.z - d.nz * 2.6, { run: false, near: 1 }); T.sec(6); const heard = T.vol.slice(), by = heard.slice().sort((x, y) => x.d - y.d), near = by[0]?.v ?? 0, far = by.at(-1)?.v ?? 1;
    const got = T.fetch(), verb = T.verb, alarm = !!S.alarm, seen = T.log['relic:seen']?.length, home = T.home({ run: true }), roof = T.R.box.parent, sl = S.van.load?.slots ?? null, c = S.run.cargo.find((c) => c.type === 'relic'); T.sec(1); S.leave?.(true);
    return { room, lids, heard: heard.length, near: [by[0]?.d, r2(near)], far: [by.at(-1)?.d, r2(far)], verb, state: a.state, value: c?.value, slots: c?.slots, sl, ok: [['盖着的时候不画', !lids || !S.areas.rooms.some((r) => r.lid && r.id === room) || hid], ['听见了', heard.length > 1], ['近处比远处响', by.length > 1 && (near > far || by.at(-1).d - by[0].d < 1)], ['看见只报一次', seen === 1], ['拿起来了', got], ['提示写的是它的名字', !!verb && verb.v.includes(T.R.low) && verb.rd === 1], ['没响铃', !alarm], ['上了车顶', home && a.state === 'roof'], ['不占格、不值钱', !!c && !c.slots && !c.value && S.run.cargo.length === k0 + 1], ['画在车顶上', !!roof && T.R.box.getWorldPosition(new T.R.box.position.constructor()).y > 1.6], ['事件都有', T.log['relic:held']?.filter((e) => e.first).length === 1 && T.log['relic:roof']?.length === 1], ['算带走了', S.run.relic.state === 'van']] };
  } },
  /** 第二晚：对讲机说在哪间 */
  [`${id}-2`]: { id, night: 2, go(T, S) { T.begin(); T.sec(3); const n = S.api.rooms?.names[T.a.room]; return { talk: T.talk, ok: [['对讲机报了房名', !n || T.talk.some((t) => t.toLowerCase().includes(n.toLowerCase()))], ['只报一次', T.talk.filter((t) => /动静|Hear/.test(t)).length <= 1]] }; } },
  /** 第三晚：店主站在门口，走近了他开门，不用钻；铃响他就跑；被抓也算到家 */
  [`${id}-3`]: { id, night: 3, go(T, S) {
    T.begin(); const k = T.R.keeper, r = S.areas.rooms.find((q) => q.id === T.a.room), lock = r?.locked, f = S.grid.distField(S.player.pos.x, S.player.pos.z), kd = S.grid.dist(f, k.x, k.z), inside = S.areas.at(k.x, k.z)?.id, out = T.R.out; T.sec(1); const act = k.act, shut = r && !S.api.rooms.isOpen(r.id); T.walk(k.x, k.z, { near: 3.2, run: false }); T.sec(1.5); const open = !r || S.api.rooms.isOpen(r.id), by = T.log['room:open']?.map((e) => e.how), line = T.said.find((t) => /就在里面|搬出来|in here|dragged/.test(t)), hp = k.m.root.visible, got = T.fetch({ run: false }), x0 = k.x, z0 = k.z; if (!S.alarm) S.ring('bot'); T.sec(1.2); const ran = hyp(k.x - x0, k.z - z0); T.sec(14); const gone = !k.m.root.visible; S.run.busted = true; T.R.leave(false);
    return { who: k.who, lock, out, by, line, ran: r2(ran), left: r2(hyp(k.x - S.grid.van.x, k.z - S.grid.van.rear)), ok: [['人站在走得到的地方', kd < 1e4], ['不站在那间屋里', !r || inside !== r.id], ['在招手', act === 'wave' || k.done], ['走近之前没开', !r?.lid || out || shut], ['走近他就开门', open || out], ['说了话', !!line], ['看得见他', hp], ['拿得起来', got], ['铃响往外跑', ran > 1.5], ['跑没影了', gone], ['被抓也算到家', S.run.relic.state === 'van']] };
  } },
  /** 被扑：落在脚边不到一米，捡得回来；抱着它开走时站在车边也算带上 */
  [`${id}-drop`]: { id, night: 1, go(T, S) {
    T.begin(); const ok0 = T.fetch(), a = T.a; T.stand(); T.sec(0.3); T.R.left = 0; T.calm(); const n0 = S.run.grabs, g = T.pounce(), p = S.player; T.sec(4, {}, () => S.run.grabs > n0); T.sec(0.1); const x = p.pos.x, z = p.pos.z; T.sec(6, () => ({ action: S.t % 0.3 < 0.15 }), () => !p.grab && S.run.grabs > n0); T.sec(0.4, () => ({ action: S.t % 0.2 < 0.1 })); /* 真人挣脱以后还会多按两下 */ T.calm(); T.sec(1.5); const d = hyp(a.x - x, a.z - z), st = a.state; p.inv = 9; const again = T.fetch(); if (T.R.p) { S.heavy.letGo(); T.R.p.x = S.grid.van.x + 2.4; T.R.p.z = S.grid.van.rear + 0.6; } T.at(S.grid.van.x + 2.4, S.grid.van.rear + (T.R.p ? 2 : 0.6)); T.sec(0.4); S.leave?.(true); T.sec(0.6);
    return { d: r2(d), st, g: g.state, grabs: S.run.grabs - n0, ok: [['先拿起来', ok0], ['被扑到了', S.run.grabs > n0], ['掉在脚边', d < (T.R.p ? 2.2 : 1.7) && st === 'down'], ['捡得回来', again], ['开走时在车边算带上', S.run.relic.state === 'van']] };
  } },
});
export const relicScripts = {
  ...three('pot'), ...three('parrot'), ...three('cannon'),
  /** 一跑就咣当，走路没声；睡着的人被吵醒 */
  'pot-clang': { id: 'pot', night: 1, opt: { gear: 'max' }, go(T, S) {
    T.begin(); T.fetch(); const at = T.stand(); T.log.noise = []; T.sfx = {}; const wig = (run) => (t) => ({ run, move: { x: Math.sin(t * 2.4), y: Math.cos(t * 2.4) } }); T.sec(3, wig(false)); const quiet = T.log.noise.length, c0 = T.sfx.rl_clang || 0; T.sec(3, wig(true)); const loud = T.log.noise.length, c = T.sfx.rl_clang || 0, lv = Math.max(0, ...T.log.noise.map((n) => n.lv ?? n.n ?? 1)); const g = T.guard(S.player.pos.x + 1.5, S.player.pos.z); g.state = 'sleep'; T.sec(1.4, wig(true)); const woke = g.state !== 'sleep'; T.calm();
    return { quiet, loud, c0, c, lv, ev: T.log.noise[0], float: T.said.filter((s) => /咣当|Clang/.test(s)).length, onHead: T.R.hat, ok: [['扣在头上', !!T.R.hat], ['走路不响', !quiet && !c0], ['跑起来每半秒一声', c >= 3 && loud >= 3], ['飘字不刷屏', T.said.filter((s) => /咣当|Clang/.test(s)).length <= 4], ['吵醒睡着的', woke]] };
  } },
  /** 替挡一次：保安晕，人没事，锅瘪了；第二次就挡不住 */
  'pot-shield': { id: 'pot', night: 1, go(T, S) {
    T.begin(); T.fetch(); const at = T.stand(); T.sec(0.2); const n0 = S.run.grabs, g = T.pounce(); T.sec(4, {}, () => !!T.sfx.rl_gong || S.run.grabs > n0); const one = { stun: r2(g.stun), held: T.R.held, grabs: S.run.grabs - n0, bent: T.R.bent.visible }; T.calm(); T.sec(1.6); const g2 = T.pounce(); T.sec(4, {}, () => S.run.grabs > n0); void g2;
    return { one, ok: [['咣的一声', T.sfx.rl_gong === 1], ['保安晕了', one.stun > 1.4], ['人没被抓、锅还在头上', one.held && !one.grabs], ['锅上有坑', one.bent], ['第二次挡不住', S.run.grabs === n0 + 1]] };
  } },
  /** 看见保安就喊，巡逻扭头；嘘一声能安静五秒 */
  'parrot-thief': { id: 'parrot', night: 1, go(T, S) {
    T.begin(); T.fetch(); const at = T.stand(); T.calm(); T.sec(0.3); T.log.noise = []; const mine = () => T.log.noise.filter((q) => q.kind === 'relic').length, p = S.player.pos, s0 = T.side(5), face = Math.atan2(p.x - s0.x, p.z - s0.z), g = beat(T, s0.x, s0.z, face + Math.PI * 0.75), y0 = g.yaw; T.sec(0.8); const turn = Math.abs(Math.atan2(Math.sin(y0 - face), Math.cos(y0 - face))) - Math.abs(Math.atan2(Math.sin(g.yaw - face), Math.cos(g.yaw - face))), said = T.said.filter((s) => /有贼|Thief/.test(s)).length, n1 = mine(); T.calm(); T.sec(1); T.tap('action'); T.sec(0.1); const hush = T.R.hush, tap = !!T.sfx.rl_shh, still = T.R.held; T.R.cd = 0; beat(T, s0.x, s0.z, face + Math.PI); T.sec(1.5); const n2 = mine(); T.calm(); T.sec(4.5); T.R.cd = 0; beat(T, s0.x, s0.z, face + Math.PI); T.sec(0.6); const n3 = mine(); T.calm();
    return { said, n1, n2, n3, turn: r2(turn), hush: r2(hush), ok: [['喊了有贼', said === 1 && T.sfx.rl_thief >= 1], ['算一次响声', n1 === 1], ['巡逻扭头来看', turn > 0.8], ['按一下就嘘', tap && still && hush > 4.5], ['嘘完不喊', n2 === n1], ['五秒后又会喊', n3 === n1 + 1]] };
  } },
  /** 铃响以后替你指错路：最近的追兵往反方向跑两秒 */
  'parrot-lie': { id: 'parrot', night: 1, go(T, S) {
    T.begin(); T.fetch(); const at = T.stand(); S.ring('bot'); T.sec(0.5); S.guards.waveT = 99; S.guards.pend && (S.guards.pend.length = 0); T.calm(); const p = S.player.pos; p.x = at.x; p.z = at.z; const s0 = T.side(5.5), g = T.guard(s0.x, s0.z); T.R.lieT = 0.1; const d0 = hyp(g.x - p.x, g.z - p.z); S.player.inv = 9; T.sec(1.5); const d1 = hyp(g.x - p.x, g.z - p.z), lured = !!T.sfx.rl_thatway; T.calm(); const post = T.guard(s0.x, s0.z); post.post = 'front'; post.lure = null; post.state = 'post'; T.R.lieT = 0.1; T.sfx.rl_thatway = 0; T.sec(1); const fooled = !!T.sfx.rl_thatway; T.calm(); g.post = null;
    return { d0: r2(d0), d1: r2(d1), ok: [['喊了往那边跑了', lured && T.said.some((s) => /往那边|That way/.test(s))], ['追兵离远了', d1 > d0], ['守门的不上当', !fooled]] };
  } },
  /** 磕三下点着引信，三秒后朝炮口打一炮：保安翻、展柜碎、人被顶退 */
  'cannon-boom': { id: 'cannon', night: 1, go(T, S) {
    T.begin(); const a = T.a; T.fetch(); const jack = S.heavy.jack.visible, p = T.R.p; T.stand(); if (!T.R.held) T.sec(1, { action: true }, () => T.R.held); T.calm(); const lamps = () => T.R.lamps.filter((m) => m.visible).length, n = []; T.log.noise = []; for (let i = 0; i < 3; i++) { T.R.bump(2.4); n.push(lamps()); T.sec(0.55); }
    const fuse = T.R.fuse, fan = T.R.fan.mesh.visible, yaw = p.yaw, g = T.guard(p.x + Math.sin(yaw) * 4, p.z + Math.cos(yaw) * 4), g2 = S.guards.spawn?.('guard', p.x - Math.sin(yaw) * 5, p.z - Math.cos(yaw) * 5); S.player.inv = 9; for (const q of [g, g2]) if (q) { q.state = 'recover'; q.cool = 99; q.t = 0; } const x0 = S.player.pos.x, z0 = S.player.pos.z; T.sec(5, () => { if (g && T.R.fuse > 0) { g.x = p.x + Math.sin(p.yaw) * 4; g.z = p.z + Math.cos(p.yaw) * 4; g.stun = 0; g.state = 'recover'; g.t = 0; } return {}; }, () => T.R.empty); T.sec(0.3); const back = hyp(S.player.pos.x - x0, S.player.pos.z - z0), stun = g?.stun, n1 = T.log.noise.filter((q) => q.kind === 'blast').length || T.log.noise.length; T.calm(); T.sec(0.6); T.R.bump(3); const again = T.R.n; S.player.inv = 9; const got = T.fetch(), home = T.home();
    return { n, fuse: r2(fuse), back: r2(back), stun: r2(stun || 0), noise: T.log.noise.slice(0, 2), ok: [['推着走没有千斤顶车', !jack], ['一下亮一只灯', n.join() === '1,2,3'], ['引信点着、地上有扇面', fuse > 1.8 && fan], ['一炮', T.sfx.rl_boom === 1 && n1 >= 1], ['炮口前的保安翻了', stun > 2.5], ['人被顶退', back > 0.8], ['打完是空筒', T.R.empty && again === 0], ['空筒照样带得走', got && home && a.state === 'roof']] };
  } },
  /** 真的推着它撞墙，撞得到 */
  'cannon-push': { id: 'cannon', night: 1, go(T, S) {
    T.begin(); const got = T.fetch(), p = T.R.p; T.sec(0.2); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (T.R.n) break; T.sec(7, { move: { x, y } }, () => T.R.n > 0); if (!T.R.held) T.sec(1, { action: true }, () => T.R.held); } return { n: T.R.n, v: r2(hyp(p.vx, p.vz)), ok: [['推得动', got], ['撞墙磕一下', T.R.n >= 1]] };
  } },
};

/** 开一单、跑一段。返回 { id, pass, bad:[没过的], …数 } */
export async function playRelic(name, o = {}) {
  const K = relicScripts[name], S = await openRelic(K.id, K.night, { ...K.opt, ...o }), keep = [V().finishHeist, V().finishEscape]; V().finishHeist = V().finishEscape = () => {}; let T = null, r;
  try { T = new Act(); r = K.go(T, S); } catch (e) { r = { err: (e.stack || String(e)).slice(0, 500), ok: [['没出错', false]] }; } finally { T?.undo(); V().input.bot = null; [V().finishHeist, V().finishEscape] = keep; }
  const bad = r.ok.filter((q) => !q[1]).map((q) => q[0]); return { id: name, pass: !bad.length, bad, ...r };
}
/** 停在要拍的那一刻：先照剧本的手脚把人带到那儿 */
export { Act };
globalThis.__relicBot = { relicScripts, playRelic, openRelic, Act, names: () => Object.keys(relicScripts) };

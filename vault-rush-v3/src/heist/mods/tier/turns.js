// 闸门轮流开（储备库二档起）：大厅后墙左右两个口，一人开五秒，换手的时候两边一起开着 0.8 秒，所以任何时候都有一条路。
// 闸是从地里升上来的一排铁栏（齐腰高，看得穿，东西扔得过去）。墙头两边各有三盏灯：绿的是开着，红的是关着，亮几盏就是还有几秒要变。
// 不夹人：门洞里有人、有推车、地上有货、拖着钢索，就停在半截等，灯快闪，走开 0.3 秒后再升。塞一袋金币在那儿，它就一直开着。
// 镇店货一动、铃一响，两道都沉下去：断路要按“全开”来挑，之后封哪儿归 heist/chase。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { Kit, box, cyl, sphere, taper } from '../../../art/kit.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { clamp } from '../../../core/util.js';
import { spanOf } from '../../rooms/areas.js';
import { First, far, hit, look } from './first.js';

const T = TIER.turns, H = 1.15, HALF = 0.3, RISE = 0.3, STUCK = 0.16, SQUEAK = 1, HUSH = 12; // 栏杆多高（矮过 1.2 米就不挡视线）、半个厚度、升起来几秒、等人的时候露出几成、最后几秒里钻过去算“刚好”、夸过一句隔几秒再夸
const INK = '#2a2226', YEL = '#ffc23d', LAMP = { open: new THREE.Color(0.1, 1.5, 0.42), shut: new THREE.Color(0.95, 0.04, 0.03), wait: new THREE.Color(2, 0.95, 0.1), off: new THREE.Color(0.1, 0.07, 0.07) }, _v = new THREE.Vector3(), _m = new THREE.Matrix4(), POSE = { action: 'none', lean: 0 };

/** 转到第 t 秒，两道闸各是开是关、还有几秒要变 */
export function gatesAt(t, { open, lap } = T) {
  const half = open - lap, turn = half * 2; return [0, 1].map((i) => { const u = (((t - i * half) % turn) + turn) % turn; return u < open ? { open: true, left: open - u } : { open: false, left: turn - u }; });
}

/** 升降栏杆：定稿两米一格（gpt/gate_bay），墙头灯箱 gpt/gate_box，哪个没有哪个画初稿。fence 会动的那排（原点在地面，升足时底边贴地），slot 地上的槽，box 墙头的灯箱（原点在底面正中，灯孔在 lampAt） */
export function turnGate(W) {
  const f = new Kit({ ao: 0.1 }), s = new Kit({ ao: 0 }), b = new Kit({ ao: 0.1 }), n = Math.round(W / 0.4), m = Math.max(1, Math.round(W / 2)), k = Math.round(W / 0.5);
  if (geoOf('gate_bay', 'fence')) for (let i = 0; i < m; i++) { const o = { x: -W / 2 + (W * (i + 0.5)) / m, sx: W / m / 2 }; into(f, 'gate_bay', { node: 'fence', ...o }); into(s, 'gate_bay', o); }
  else {
    for (let i = 0; i <= n; i++) { const x = -W / 2 + 0.1 + ((W - 0.2) * i) / n, big = i % 5 === 0; f.add(cyl(big ? 0.075 : 0.042, big ? 0.075 : 0.042, H - 0.14, 6, 0), INK, 'metal', { x, y: (H - 0.14) / 2 }); f.add(big ? sphere(0.1, 8, 5) : taper(0.09, 0.16, 0.09, 0.012, 0.012, 0), '#ffc23a', 'gold', { x, y: H - (big ? 0.08 : 0.15) }); }
    f.add(box(W - 0.1, 0.07, 0.09, 0), '#d99a2b', 'brass', { y: 0.86 }); for (let i = 0; i < k; i++) f.add(box(W / k, 0.13, 0.13, 0), i & 1 ? INK : YEL, [0.45, 0, 0], { x: -W / 2 + (W * (i + 0.5)) / k, y: 0.17, ao: 0 });
    s.add(box(W, 0.018, 0.3, 0), '#1b1518', 'matte', { y: 0.006 }); for (const q of [-1, 1]) for (let i = 0; i < k; i++) s.add(box(W / k, 0.026, 0.09, 0), i & 1 ? INK : YEL, [0.5, 0, 0], { x: -W / 2 + (W * (i + 0.5)) / k, y: 0.008, z: q * 0.2, ao: 0 });
  }
  if (!into(b, 'gate_box')) { b.add(box(1.02, 0.3, 0.4, 0.05), '#3b3038', 'gloss', { y: 0.15 }); b.add(box(1.08, 0.05, 0.46, 0), '#d9a441', 'brass', { y: 0.03 }); b.add(box(1.08, 0.04, 0.46, 0), '#d9a441', 'brass', { y: 0.3 }); for (const x of lampAt) b.add(cyl(0.135, 0.12, 0.06, 10, 0), INK, 'metal', { x, y: 0.33 }); }
  return { fence: f.mesh(), slot: s.mesh({ cast: false }), box: b.mesh() };
}
export const lampAt = [-0.32, 0, 0.32];

export default class Turns {
  static order = 300;
  constructor(S) { this.S = S; this.t = 0; this.hush = 0; this.off = false; this.list = []; this.n = { shut: 0, waits: 0, squeak: 0, blocked: 0 }; this.first = new First(S, 'turns', { ic: 'lock', near: 6, sec: 2, at: () => { let b = null; for (const g of this.list) if (!b || far(S, g) < far(S, b)) b = g; return b && { x: b.x, z: b.z, y: 2.5 }; } }); }
  build() {
    const S = this.S, G = S.grid, y0 = 1.25, cuts = S.level.map.cuts || []; this.list = (S.level.map.tiers || TIERS[S.run.map]).turns.turn[0].map((c, i) => {
      const q = spanOf(G, c), W = q.x1 - q.x0, p = turnGate(W), g = { ...q, i, w: W, at: c.at + '', shut: false, broke: false, wait: false, clear: 0, k: 0, beat: 9, still: 0, was: 0, p, cut: cuts.find((o) => o.at + '' === c.at + '')?.id, solid: G.solidBox(q.x0, q.z - HALF, q.x1, q.z + HALF, { tag: 'turn', h: H, on: false }) };
      p.fence.position.set(q.x, -H, q.z); p.fence.visible = false; p.slot.position.set(q.x, 0, q.z); S.scene.add(p.fence, p.slot); g.boxes = [q.x0 - 0.6, q.x1 + 0.6].map((x, j) => { const o = j ? p.box.clone() : p.box; o.position.set(x, y0, q.z); S.scene.add(o); return o; }); return g;
    });
    const im = (this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 14, 9), new THREE.MeshBasicMaterial({ toneMapped: false }), this.list.length * 6)); im.name = 'tier:turns'; im.frustumCulled = false; im.userData.solo = true; // 灯会变色，合不了批：十二盏一次画完
    this.list.forEach((g) => g.boxes.forEach((o, j) => lampAt.forEach((x, k) => { const n = g.i * 6 + j * 3 + k; im.setMatrixAt(n, _m.makeTranslation(o.position.x + x, y0 + 0.4, g.z)); im.setColorAt(n, LAMP.off); }))); S.scene.add(im); this.list.forEach((g) => { this._target(g); this._light(g, { open: true, left: 9 }); });
    this.hall = { x0: Math.min(...this.list.map((g) => g.x0)), x1: Math.max(...this.list.map((g) => g.x1)), z: this.list[0].z };
  }
  start() { this.first.start(); }

  // ---------------------------------------------------------------- 开和关
  /** 门洞里有没有东西：人、推车、地上的货、正在拖的巨像和它的钢索 */
  _busy(g) {
    const S = this.S, on = (o, r) => o.x > g.x0 - r && o.x < g.x1 + r && Math.abs(o.z - g.z) < HALF + r + 0.08, over = (pts) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if ((a.z - g.z) * (b.z - g.z) <= 0 && a.z !== b.z) { const x = a.x + ((b.x - a.x) * (g.z - a.z)) / (b.z - a.z); if (x > g.x0 && x < g.x1) return true; } } return false; };
    if (on(S.player.pos, S.player.r)) return true; for (const o of S.guards.list) if (o.state !== 'gone' && on(o, 0.38)) return true; for (const p of S.people.list) if (on(p, 0.3)) return true; for (const w of S.crew?.list || []) if (!w.in && on(w, 0.36)) return true;
    for (const p of S.heavy.list) if (!p.loaded && on(p, p.r)) return true; for (const l of S.items.loose) if (!l.spill && l.y < 1 && on(l, l.r)) return true;
    for (const d of S.heavy.drag) if (on(d.s, 1.05) || over([d.s, ...d.path])) return true; const h = S.player.held; return h?.kind === 'hook' && over(h.path);
  }
  _shut(g) { const S = this.S; g.shut = true; g.wait = false; g.solid.on = true; this.n.shut++; S.refreshPaths(); this._sound(g, 'gaterise', 1); S.fx.emit('dust', _v.set(g.x, 0.1, g.z), 6, { speed: 1.4, up: 0.6 }); }
  _open(g) { const S = this.S; g.shut = g.wait = false; if (!g.solid.on) return; g.solid.on = false; S.refreshPaths(); this._sound(g, 'gatesink', 1); }
  /** 轮着响一晚上会烦：离得远就听不见 */
  _sound(g, name, rate) { const v = 1 - far(this.S, g) / 13; if (v > 0) this.S.audio.play(name, { vol: v * 0.55, rate }); }
  /** 两道一起沉下去，今晚不再升了 */
  _release() { if (this.off) return; this.off = true; for (const g of this.list) { this._open(g); if (!g.broke) this._light(g, { open: true, left: 9 }); } }

  update(dt) {
    const S = this.S; this.first.update(dt); if (S.phase === 'play' && !this.off) this.t += dt; const q = gatesAt(this.t);
    for (const g of this.list) {
      const want = q[g.i], to = g.broke ? 0.3 : g.shut ? 1 : g.wait ? STUCK : 0; if (S.phase === 'play' && !this.off && !g.broke) this._turn(g, want, dt);
      if (g.k !== to) { g.k = to > g.k ? Math.min(to, g.k + dt / RISE) : Math.max(to, g.k - dt / RISE); g.p.fence.position.y = -(H + 0.02) * (1 - g.k); g.p.fence.visible = g.k > 0.01; }
    }
  }
  _turn(g, want, dt) {
    const S = this.S, P = S.player; if (want.open) { if (g.shut || g.wait) this._open(g); g.clear = 0; }
    else if (!g.shut) { if (this._busy(g)) { if (!g.wait) { g.wait = true; this.n.waits++; } g.clear = 0; } else if (!g.wait || (g.clear += dt) >= RULE.turns.clear) this._shut(g); }
    const s = Math.ceil(want.left); if (s !== g.beat) { g.beat = s; if (s <= 3 && !g.wait) this._sound(g, 'ticktock', want.open ? 1.3 : 0.95); } this._light(g, want);
    const side = Math.sign(P.pos.z - g.z), here = P.pos.x > g.x0 && P.pos.x < g.x1, near = here && Math.abs(P.pos.z - g.z) < 1.3; // 在最后一秒里钻过去的夸一句；头一回被拦下的告诉他灯怎么看
    if (here && g.was && side !== g.was && near && S.t > this.hush && (g.wait || (want.open && want.left < SQUEAK))) { this.hush = S.t + HUSH; this.n.squeak++; S.floatP(L('刚好钻过来！', 'Just made it!'), 'good', 1.15); S.audio.play('nearmiss', { vol: 0.6 }); hit(S, this.first, 'turns', { win: true }); } g.was = near ? side : 0;
    if (g.shut && near && P.speed < 1) { if ((g.still += dt) > 0.35 && !this.told) { this.told = true; this.n.blocked++; S.ui.floatAt(_v.set(g.x, 2.1, g.z), S.camera, L('红灯灭完就开', 'Opens when the red lights run out'), 'info', 1.15); hit(S, this.first, 'turns'); } } else g.still = 0;
  }
  /** 亮几盏 = 还有几秒；颜色 = 现在开着还是关着；等人的时候三盏一起快闪 */
  _light(g, { open, left }) {
    const n = Math.min(3, Math.ceil(left)), on = open ? LAMP.open : LAMP.shut, blink = g.wait && this.S.t % 0.24 > 0.12, key = g.dead ? 'x' : g.wait ? 'w' + blink : (open ? 'o' : 's') + n; if (key === g.lit) return; g.lit = key;
    for (let j = 0; j < 2; j++) for (let k = 0; k < 3; k++) this.lamps.setColorAt(g.i * 6 + j * 3 + k, g.dead ? LAMP.off : g.wait ? (blink ? LAMP.wait : LAMP.off) : k < n ? on : LAMP.off); this.lamps.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 铁锤、巡逻、铃
  _target(g) { g.t = this.S.interact.add({ x: g.x, z: g.z, y: 1.7, r: 1.5, kind: 'bar', where: g.at, ic: 'lock', touch: L('砸闸', 'Smash'), verb: L('砸开闸门', 'Smash the gate'), val: 0, ready: () => 0, break: () => this.smash(g), near(x, z) { if (!g.shut) return 1e9; this.x = clamp(x, g.x0, g.x1); return Math.hypot(this.x - x, g.z - z); } }); }
  /** 砸歪了：缩回去大半截，再也升不上来 */
  smash(g) { if (!g.shut || g.broke) return false; const S = this.S; this._open(g); g.broke = g.dead = true; g.p.fence.rotation.set(0.09, 0, 0.035); this._light(g, { open: true, left: 0 }); S.fx.emit('spark', _v.set(g.t.x, 0.8, g.z), 16, { speed: 4, up: 3 }); S.floatP(L('这道关不上了！', "That one's done closing!"), 'good', 1.15); hit(S, this.first, 'turns', { win: true }); return true; }
  _in(o) { const h = this.hall; return o.z < h.z && o.x > h.x0 - 1 && o.x < h.x1 + 1; }
  /** 追丢了往回走的巡逻，和他的路隔着这面墙：挑一道闸，走到跟前站住等它开。不管他的话，路一会儿一变，他会在两道闸中间来回跑 */
  drive(g, dt, d) {
    if (this.off || g.state !== 'patrol' || g.lure || !(g.way?.length > 1)) return null; const me = this._in(g); if (me === this._in(g.way[g.wi])) { g.turn = null; return null; }
    const S = this.S, W = (g.turn ||= { q: this.list.reduce((b, q) => (Math.hypot(q.x - g.x, q.z - g.z) < Math.hypot(b.x - g.x, b.z - g.z) ? q : b)), x: 0, z: 0, who: null, f: null, ft: 0, ver: -1, to: 0 }), q = W.q, side = me ? -1 : 1, inside = Math.abs(g.z - q.z) < 0.9 && Math.abs(g.x - q.x) < q.w / 2, go = !q.shut && !q.wait && (inside || gatesAt(this.t)[q.i].left > 1.2);
    const to = go && Math.abs(g.x - q.x) < q.w / 2 ? -side * 2.2 : side * 1.9; if (W.to !== to) { W.to = to; W.x = q.x; W.z = q.z + to; W.f = null; g.think = 0; } S.guards._walk(g, W, S.guards.plan.patrol, dt); look(S, g, dt, d); return POSE;
  }
  /** 镇店货离座：这时候断路还没挑，先把两道都放下去 */
  took(it) { if (it.type === 'trophy') this._release(); }
  ring() { this._release(); }
  /** 这个口被卷闸封了：灯灭掉，免得绿灯底下是一道落下的闸 */
  cut(e) { for (const g of this.list) if (g.cut === e.cut) { g.dead = true; this._light(g, { open: true, left: 0 }); } }
  alarm() { this.first.end(); this._release(); }
  leave() { this.first.end(); }
}

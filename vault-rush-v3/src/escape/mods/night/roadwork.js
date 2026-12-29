// 突发「修路」：路上有一段在施工，一会儿左边一会儿右边，靠边那条车道挖成二十来米的长坑，坑跟前堆着一个土坡。
// 两条路：走没挖的那边，稳稳过去；或者冲上土坡从坑上飞过去——特技奖翻倍，落地前面就是一瓶氮气，这就是这一段的赚钱机会。
// 开进坑里爆胎、掉百分之三的货；跟在后头的警车没那个胆子飞，常常自己掉进去。
// 占全程一成四，换掉一段普通车流：不挨着窄道、离终局三百米以外。数在 tune/kit.js 的 ROAD.roadwork，文案在 data/deals.js 的 EVENTS.roadwork。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { ROAD, DEAL } from '../../../data/tune.js';
import { EVENTS } from '../../../data/deals.js';
import { Kit, box, cyl, hexa, sphere, taper } from '../../../art/kit.js';
import { CHUNK } from '../../routes.js';
import { RAMP } from '../../obstacles.js';
import * as SP from '../../setpieces.js';

const K = { lose: 0.03, dmg: 6, ...ROAD.roadwork }; // 掉进坑里：丢几成货、伤多少车况
const HOLE = { w: 4.6, l: 22, d: 1.25 }, EDGE = 2.5, FAR = 300, HEAD = 6.5, SEE = 280, SLOW = 0.72, SLIP = 1.7, BACK = 45; // 坑多宽多长多深；坑中线离路边几米；离终局多远；出发头几秒里不放；多远开始画；掉坑里还剩几成速度；警车趴几秒；离你多远以内掉坑的才算你的
const snap = (v) => Math.round(v / CHUNK) * CHUNK, SOIL = '#7a4e33', DIRT = '#a87048', SAND = '#c89160', DEEP = '#4a2f22';

/** 坑里头：开口朝上的土盒子，坑底一摊水、横着一根管子。原点在坑正中的路面上 */
export const holeGeo = (k) => {
  const { w, l, d } = HOLE; k.add(box(w, 0.1, l, 0), DEEP, 'matte', { y: -d, ao: 0 });
  for (const [y, h, c] of [[-0.12, 0.24, '#6b6a70'], [-0.42, 0.36, SAND], [-0.92, 0.66, SOIL]]) { k.both((q, s) => q.add(box(0.12, h, l, 0), c, 'matte', { x: s * w / 2, y, ao: 0 })); for (const s of [-1, 1]) k.add(box(w, h, 0.12, 0), c, 'matte', { y, z: s * l / 2, ao: 0 }); } // 一层沥青、一层沙、一层土
  k.add(box(1.7, 0.02, 4.4, 0), '#7fc3d4', 'glassy', { x: 0.5, y: -d + 0.07, z: 1.6, ao: 0 }); k.add(cyl(0.24, 0.24, w, 10, 0), '#e0763a', 'satin', { y: -0.78, z: -2.4, rz: Math.PI / 2, ao: 0 }); k.add(sphere(0.55, 7, 5), SOIL, 'matte', { x: -1.2, y: -d + 0.1, z: 4, sy: 0.6, ao: 0 });
};
/** 坑边：两侧和远端一圈挖出来的土，靠路中间那侧插着红白板、挂着灯。+x 是路中间那一侧 */
export const rimGeo = (k) => {
  const { w, l } = HOLE; for (let i = 0; i < 10; i++) { const z = -l / 2 + 1 + i * (l - 2) / 9, r = 0.34 + ((i * 37) % 5) * 0.05; k.add(sphere(r, 7, 4), i % 2 ? DIRT : SAND, 'matte', { x: -w / 2 - 0.16, z, y: 0.02, sy: 0.75, sz: 1.5 }); }
  for (let i = 0; i < 7; i++) { const z = -l / 2 + 1.7 + i * 3.1; k.add(taper(0.34, 0.3, 2.3, 0.18, 2.2, 0.04), i % 2 ? '#fff3d6' : '#ef4a2a', 'satin', { x: w / 2 + 0.22, y: 0.15, z }); for (const q of [-0.7, 0.7]) k.add(box(0.36, 0.05, 0.34, 0), i % 2 ? '#ef4a2a' : '#fff3d6', 'satin', { x: w / 2 + 0.22, y: 0.2, z: z + q, ao: 0 }); k.add(sphere(0.1, 7, 5), '#ffb02e', 'hot', { x: w / 2 + 0.22, y: 0.42, z: z + 1.55, ao: 0 }); }
};
/** 土坡：前头贴着地，后头齐齐断掉，上面铺两条木板。和普通坡道一样大，压上去就飞 */
export const dirtGeo = (k) => {
  const { w, l, h } = RAMP, a = w / 2, b = l / 2; k.add(hexa([[-a - 0.25, -0.05, -b], [a + 0.25, -0.05, -b], [-a, 0.04, -b], [a, 0.04, -b], [-a - 0.5, -0.05, b], [a + 0.5, -0.05, b], [-a, h, b], [a, h, b]], 0.05), DIRT, 'matte');
  const tilt = -Math.atan(h / l), up = Math.hypot(h, l); for (const s of [-1, 1]) k.add(box(0.95, 0.07, up * 0.98, 0.02), '#e9b45c', 'wood', { x: s * 1.05, y: h / 2 + 0.05, rx: tilt }); for (let i = 0; i < 4; i++) k.add(box(0.95, 0.02, 0.28, 0), '#ef4a2a', 'satin', { x: (i % 2 ? 1 : -1) * 1.05, y: h * (0.3 + i * 0.17) + 0.1, z: (0.3 + i * 0.17 - 0.5) * l, rx: tilt, ao: 0 });
  for (let i = 0; i < 5; i++) k.both((q, s) => q.add(sphere(0.26 + ((i * 13) % 4) * 0.05, 6, 4), i % 2 ? SAND : SOIL, 'matte', { x: s * (a + 0.2), z: -b + 1 + i * 1.5, y: 0.1 + i * 0.12, sy: 0.8 }));
};
const mesh = (f, opt) => { const k = new Kit(); f(k); return k.mesh(opt); };

export default class Roadwork {
  static order = 700;
  static words = [L('前方修路', 'ROAD WORKS')];
  constructor(E) { this.E = E; this.zone = null; this.pits = []; this.told = false; this.fly = null; this.folk = []; this.n = { fly: 0, fall: 0, cops: 0 }; E.run.evOn = false; } // 真飞过去一回才登那条头版（settle 读它）

  // ---------------------------------------------------------------- 编排
  /** 挑一段车流，切下来换成施工；挑不着就不放 */
  plan(sections) {
    const { R } = this.E, body = sections[sections.length - 1].s0, len = Math.max(CHUNK * 4, snap(body * K.share)), nar = (x) => x?.type === 'narrow'; let best = -1, bs = -1;
    sections.forEach((x, i) => { if (!['traffic', 'rush', 'chase'].includes(x.type) || nar(sections[i - 1]) || nar(sections[i + 1]) || x.s1 > body - FAR) return; const at = Math.max(x.s0, x.s1 - len), v = (at >= R.speed * HEAD ? 2e4 : 0) + (x.type === 'traffic' ? 1e4 : 0) + Math.min(x.s1 - x.s0, len); if (v > bs) { bs = v; best = i; } });
    if (best < 0) return; const x = sections[best], s0 = Math.max(x.s0, x.s1 - len), zone = (this.zone = { type: 'roadwork', s0, s1: x.s1, traffic: 0, police: 1, blocked: true, make: (plan, q) => this._dig(plan, q) }), out = sections.slice();
    out.splice(best, 1, ...(s0 > x.s0 ? [{ ...x, type: s0 - x.s0 < CHUNK * 2 ? 'traffic' : x.type, s1: s0 }] : []), zone); return out;
  }
  /** 一左一右轮着挖：土坡、坑、落地的地方一瓶氮气 */
  _dig(plan, x) {
    const { track, rng, vRef } = this.E, step = vRef * 3.3; let sd = rng.chance(0.5) ? 1 : -1;
    for (let s = x.s0 + Math.max(30, vRef * 1.4), i = 0; s < x.s1 - 26 && i < 4; s += step, i++, sd = -sd) {
      const w = track.half(s), at = sd * (w - EDGE), a = s + RAMP.l / 2 + 0.3, p = { ramp: s, x: at, sd, s0: a, s1: a + HOLE.l, used: false, cops: new Set() }; this.pits.push(p); plan.add('ramp', s, at, { tag: 'pit' });
      for (let k = 0; k < 4; k++) plan.add('cone', s - 15 + k * 4, at - sd * 2.7); plan.add(sd > 0 ? 'arrowR' : 'arrowL', s - 17, sd * (w + 0.9)); /* 和提示条同一个方向：指着土坡。立在路外头，对正土坡的车不能蹭着它 */ plan.pick('nitro', s + vRef * 2.2, at); // 飞一趟一秒半上下，落地以后才够得着
      plan.warn(s, i ? L('土坡，飞过大坑！', 'Dirt ramp! Jump the pit!') : L(...EVENTS.roadwork.go), sd > 0 ? 'right' : 'left', vRef * DEAL.warn);
    }
    plan.pick('repair', x.s1 - 8, 0);
  }

  // ---------------------------------------------------------------- 样子
  build() {
    const E = this.E, Z = this.zone, D = E.dyn; if (!Z) return; const w = E.R.half, dark = E.pal.T.night || E.pal.T.wet, glow = dark ? { cast: false } : undefined;
    // 路是最后画的（次序 4）。先画坑里头，再用一块只留深度的盖板把路面那块挡掉，路上就真的有个洞，不用改路的网格
    this.hole = D.def('rw_hole', () => mesh(holeGeo, { cast: false }), 4, { cast: false }); for (const m of this.hole.meshes) m.renderOrder = 3;
    this.lid = D.def('rw_lid', () => new THREE.Mesh(new THREE.PlaneGeometry(HOLE.w, HOLE.l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false })), 4, { cast: false, receive: false }); for (const m of this.lid.meshes) { m.renderOrder = 3.5; m.receiveShadow = false; }
    this.rim = D.def('rw_rim', () => mesh(rimGeo), 4, glow); this.dirt = D.def('rw_dirt', () => mesh(dirtGeo), 4); this.gate = D.def('rw_gate', () => SP.gantry(w * 2 + 5, Roadwork.words), 1); this.man = [0, 1].map((v) => D.def('rw_man' + v, () => SP.pegPerson(v), 6, { cast: false }));
    for (const p of this.pits) for (let i = 0; i < 2; i++) this.folk.push({ s: p.s0 - 9 + i * 20, sd: p.sd, k: i, ph: p.s0 + i * 2 });
  }
  _draw() {
    const E = this.E, Z = this.zone, D = E.dyn, v = E.van; if (v.s > Z.s1 + 40 || Z.s0 - v.s > SEE) return; if (Z.s0 > v.s - 20) D.put(this.gate, Z.s0 + 2, 0, 0);
    for (const p of this.pits) { const s = (p.s0 + p.s1) / 2; if (s < v.s - 26 || s > v.s + SEE) continue; D.put(this.hole, s, p.x, 0); D.put(this.lid, s, p.x, 0.035); D.put(this.rim, s, p.x, 0, p.sd > 0 ? 0 : Math.PI); /* 模型的 +x 在屏幕左边：坑在右就不用转，红白板朝着路中间 */ }
    for (const f of this.folk) { const ds = f.s - v.s; if (ds < -16 || ds > 130) continue; const near = ds < 26, w = E.track.half(f.s); D.put(this.man[f.k], f.s, f.sd * (w + 1.5 + (near ? 0.5 : 0)), 0.14 + Math.abs(Math.sin(E.t * (near ? 13 : 3) + f.ph)) * (near ? 0.16 : 0.03), -f.sd * Math.PI / 2); } // 工人站在路边看，车冲近了蹦起来
  }

  // ---------------------------------------------------------------- 路上
  update() {
    const E = this.E, Z = this.zone; if (!Z) return; const van = E.van, eta = (Z.s0 - van.s) / Math.max(14, van.v);
    if (!this.told && eta < DEAL.warn) { this.told = true; E.warn(L(...EVENTS.roadwork.warn), 'up', 2); E.audio.play('horn', { vol: 0.35, rate: 1.3 }); }
    for (const o of E.obs.list) if (o.kind === 'ramp' && !o.rw && o.s > Z.s0 && o.s < Z.s1) { o.rw = true; o.pool = this.dirt; } // 普通坡道换成土坡的样子
    for (const p of this.pits) if (!p.used && !E.over && !van.air && van.h < 0.6) { if (this._in(p, van.s, van.x)) this._fall(p); else if (this._in(p, van.s, van.x, van.hw)) this._rub(p); } this._draw();
  }
  /** 车的正中开到坑上才算掉进去；edge = 再宽出多少也算 */
  _in(p, s, x, edge = 0) { return s > p.s0 && s < p.s1 - 0.5 && Math.abs(x - p.x) < HOLE.w / 2 - 0.1 + edge; }
  /** 只蹭到坑边：红白板把车弹回路中间，不算掉 */
  _rub(p) { const E = this.E, v = E.van; v.vx = -p.sd * Math.max(3.5, -p.sd * v.vx); if (p.rub) return; p.rub = true; E.audio.play('stallcrash', { vol: 0.45, rate: 1.4 }); E.fx.emit('dust', v.s, v.x + p.sd * v.hw, 0.3, 6, { drag: 0.6, speed: 4, up: 3, size: 0.5, color: SAND }); }
  /** 开进坑里：哐当一下颠出去，爆胎、掉货 */
  _fall(p) {
    const E = this.E, van = E.van; p.used = true; this.fly = null; this.n.fall++; E.audio.play('spike'); E.fx.emit('dust', van.s, van.x, 0.3, 16, { drag: 0.4, speed: 6, up: 4, size: 0.9, color: SAND }); van.v *= SLOW; const safe = E.run.stats.spikeProof; if (!safe) van.flat = 4.2; // 防爆胎不瘪，坑还是坑
    E.crash({ dmg: K.dmg, loss: 0, shake: 0.7, at: [van.s + 1.2, van.x, 0.2], side: p.sd, heavy: true, what: 'spikes' }); E.loseCargo(K.lose, null, p.sd); if (!E.over) E.floatVan(safe ? L('掉坑里了！', 'Into the pit!') : L('掉坑里，爆胎了！', 'Into the pit! Flat tire!'), 'bad', 1.3); van.air = true; van.airT = 0; van.h = Math.max(van.h, 0.05); van.vy = 5.6;
  }
  jump() { const v = this.E.van; this.fly = this.pits.find((p) => !p.used && Math.abs(v.s - p.ramp) < RAMP.l && Math.abs(v.x - p.x) < RAMP.w / 2 + 1) || null; }
  /** 落地：整条坑都飞过去了才算 */
  land() {
    const p = this.fly, E = this.E, van = E.van; this.fly = null; if (!p || E.over || van.s < p.s1 - 0.5) return; p.used = true; this.n.fly++; E.run.evOn = true; E.stunt(L('飞过大坑 ×2', 'Cleared the pit ×2'), 4, van.x); E.audio.play('total', { vol: 0.7 }); E.fx.emit('confetti', van.s, van.x, 1.4, 22, { drag: 0.7, speed: 7, up: 7, size: 0.22 });
  }
  /** 警车不会飞：后头的开进坑里就趴下打滑 */
  police(p) {
    if (!this.pits.length || p.y > 0.6 || p.mode === 'wreck' || p.mode === 'parked') return false; const E = this.E;
    for (const q of this.pits) { if (q.cops.has(p) || !this._in(q, p.s, p.x, 0.4)) continue; q.cops.add(p); p.slip = SLIP; p.cash = false; p.v *= 0.6; E.audio.play('policespin', { vol: 0.8 }); E.fx.emit('dust', p.s, p.x, 0.3, 14, { drag: 0.5, speed: 5, up: 4, size: 0.9, color: SAND }); if (Math.abs(E.van.s - p.s) < BACK) { this.n.cops++; E.police._damage(p, 1, q.sd, L('警车掉坑里了', 'Cop fell in the pit')); } return true; }
    return false;
  }
}

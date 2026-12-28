// 柜台卷帘（街角信用社三档）：开工 35 秒以后落下来，只封柜台朝外那一面。提前 5 秒顶上两盏红灯跟着“咔、咔”地闪。
// 落下以后两只钱箱在外头就够不着了，得穿过柜台里面去拿；砸玻璃、撬滑了都会让钟走快，它也跟着早落。铁锤一下砸得开。落之前先把外头两只扫空最省事。
// 秒数看的是安静时间用掉了多少（S.time），所以摄像头拍着的时候它也来得快。铃先响了它就不落了；已经落下的留着。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { Kit, box, cyl } from '../../../art/kit.js';
import { clamp } from '../../../core/util.js';
import { rectOf } from '../../rooms/areas.js';
import { First, hit, point } from './first.js';

const T = TIER.shutter, FALL = RULE.shutter.fall, H = 1.86, BAR = 0.24, HOLE = 2.4, _v = new THREE.Vector3(); // 帘子多高（挡东西按 2.4 米算，扔不过去）、底下黄黑挡条多高
const PI2 = Math.PI / 2, YEL = '#ffc23d', INK = '#2a2226';

/** 卷帘的初稿，四件：frame 卷筒箱和两根立柱、slats 钢片（从箱口往下拉长）、bar 底下的黄黑条、lamp 亮着的红灯。都是玩具材质，跟全场合批，不多花绘制 */
export function counterShutter(W) {
  const f = new Kit({ ao: 0.12 }), s = new Kit({ ao: 0.08 }), b = new Kit({ ao: 0 }), l = new Kit({ ao: 0 }), lamps = [-0.5, 0, 0.5].map((x) => x * (W - 1.2)); f.add(box(W + 0.34, 0.28, 0.34, 0.05), '#1f6f6b', 'paint', { y: H + 0.14 }); for (const y of [H + 0.03, H + 0.25]) f.add(box(W + 0.38, 0.04, 0.02, 0), '#d9a441', 'brass', { y, z: 0.17 });
  for (const q of [-1, 1]) { f.add(box(0.2, H, 0.26, 0.03), '#93a5a8', 'brushed', { x: q * (W / 2 + 0.06), y: H / 2 }); f.add(box(0.06, H - 0.1, 0.04, 0), INK, 'matte', { x: q * (W / 2 - 0.02), y: H / 2, z: 0.12, ao: 0 }); }
  for (const x of lamps) { f.add(cyl(0.13, 0.12, 0.05, 14, 0.012), INK, 'metal', { x, y: H + 0.3 }); f.add(cyl(0.09, 0.075, 0.13, 12, 0.02), '#7c1d14', 'gloss', { x, y: H + 0.385 }); l.add(cyl(0.105, 0.09, 0.15, 12, 0.02), '#ff3a1c', 'hot', { x, y: H + 0.39 }); }
  const n = 9, h = (H - BAR) / n; for (let i = 0; i < n; i++) { s.add(cyl(h * 0.6, h * 0.6, W, 7, 0), i & 1 ? '#aebdbf' : '#cbd6d6', [0.42, 0.4, 0], { y: -h * (i + 0.5), rz: PI2, sz: 0.55, ao: 0 }); s.add(box(W, 0.022, 0.1, 0), '#4d5d61', 'metal', { y: -h * (i + 1), z: 0.012, ao: 0 }); }
  const k = Math.round(W / 0.42); for (let i = 0; i < k; i++) b.add(box(W / k, BAR, 0.16, 0), i & 1 ? INK : YEL, [0.45, 0, 0], { x: -W / 2 + (W * (i + 0.5)) / k, ao: 0 });
  return { frame: f.mesh(), slats: s.mesh(), bar: b.mesh(), lamp: l.mesh({ cast: false }) };
}

export default class CounterShutter {
  static order = 300;
  constructor(S) { this.S = S; this.t = -1; this.down = false; this.broke = false; this.off = false; this.beat = 9; this.swept = false; this.first = new First(S, 'shutter', { ic: 'lock', near: 3, sec: 1.6, at: () => this._till() }); }
  build() {
    const S = this.S, q = (this.q = rectOf(S.grid, TIERS[S.run.map].shutter.solid[0])), W = q.x1 - q.x0, g = (this.root = new THREE.Group()), p = (this.p = counterShutter(W)); this.x = (q.x0 + q.x1) / 2; this.z = (q.z0 + q.z1) / 2; g.name = 'tier:shutter'; g.position.set(this.x, 0, this.z); S.scene.add(g); for (const k in p) g.add(p[k]);
    p.slats.position.y = H; p.lamp.visible = false; this.solid = S.grid.solidBox(q.x0, q.z0, q.x1, q.z1, { tag: 'shutter', h: 2.4, on: false }); this._put(0); this.tills = S.level.shelves.filter((s) => s.kind === 'till');
  }
  start() { this.first.start(); }
  /** 头一晚先指最近的那只钱箱：趁现在扫 */
  _till() { return point(this.S, this.tills.filter((s) => s.n > 0), () => 2.5); }
  /** 落下多少：0 只露一截黄黑条，1 到地 */
  _put(k) { const y = (H - BAR) * (1 - k) + BAR / 2; this.p.bar.position.y = y; this.p.slats.scale.y = Math.max(0.01, (H - BAR / 2 - y) / (H - BAR)); }

  update(dt) {
    const S = this.S; this.first.update(dt); if (S.phase !== 'play') return;
    if (this.t >= 0) return this._fall(dt); if (this.off) return;
    if (!this.swept && this.tills.length && this.tills.every((s) => s.n <= 0)) { this.swept = true; S.floatP(L('赶在卷帘前头！', 'Beat the shutter!'), 'good', 1.2); S.audio.play('stepdone'); S.fx.emit('star', _v.set(S.player.pos.x, 1.8, S.player.pos.z), 12, { speed: 2.2, up: 2.4 }); this.first.done(); }
    const left = T.at - (S.run.quiet0 - S.time); if (left > T.warn) return; const s = Math.ceil(left);
    if (!this.told) { this.told = true; S.ui.floatAt(_v.set(this.x, 2.7, this.z), S.camera, L(`卷帘 ${T.warn} 秒后落下！`, `Shutter drops in ${T.warn}!`), 'bad', 1.4); }
    if (s !== this.beat) { this.beat = s; if (left > 0) S.audio.play('ticktock', { rate: 1.35 }); } this.p.lamp.visible = left % 0.5 > 0.22; if (left <= 0) this._drop();
  }
  _drop() { const S = this.S; this.t = 0; this.p.lamp.visible = true; S.audio.play('pt_hook'); S.audio.play('whoosh', { rate: 0.7 }); }
  _fall(dt) {
    if (this.down) return; const S = this.S; this.t += dt; this._put(clamp(this.t / FALL, 0, 1) ** 1.8); if (this.t < FALL) return;
    this.down = true; this._clear(); this.solid.on = true; S.refreshPaths(); S.audio.play('doorbang', { vol: 0.75, rate: 1.15 }); S.engine.shake(0.3); for (let i = 0; i < 5; i++) S.fx.emit('dust', _v.set(this.q.x0 + ((this.q.x1 - this.q.x0) * (i + 0.5)) / 5, 0.15, this.z), 4, { speed: 1.8, up: 0.9 });
    const left = this.tills.reduce((a, t) => a + t.n, 0); if (left) S.ui.floatAt(_v.set(this.x, 2.6, this.z), S.camera, L('绕到柜台里面拿', 'Go round and grab it from inside'), 'info', 1.15); hit(S, this.first, 'shutter'); this._target();
  }
  /** 站在线上的人和东西让到近的那一边，免得卡进帘子里 */
  _clear() {
    const S = this.S, q = this.q, push = (o, r) => { if (!(o.x > q.x0 - r && o.x < q.x1 + r && o.z > q.z0 - r && o.z < q.z1 + r)) return; const n = o.z < this.z || S.level.map.props.some((c) => c[0] === 'counter' && Math.abs(S.grid.X(c[1]) - o.x) < 1.2); o.z = n ? q.z0 - r - 0.02 : q.z1 + r + 0.02; if (o.vz) o.vz = 0; }; // 正对柜台的一律往外让
    push(S.player.pos, S.player.r); for (const g of S.guards.list) push(g, 0.38); for (const p of S.people.list) push(p, 0.3); for (const w of S.crew?.list || []) push(w, 0.36); for (const p of S.heavy.list) if (!p.loaded) { if (p.held) S.heavy.letGo(); push(p, p.r); }
    for (const l of S.items.loose) if (l.y < 1) { const z = l.z; push(l, l.r); if (l.rest && l.z !== z) S.items.place(l.h, l.x, l.y, l.z, l.yaw); }
  }
  /** 铁锤砸得开：平时不出声，带着锤子才亮出来（和断路的卷闸一个规矩） */
  _target() {
    const q = this.q, z = this.z; this.bar = this.S.interact.add({ x: this.x, z, y: 2.2, r: 1.5, kind: 'bar', where: 'counter', ic: 'lock', touch: L('砸闸', 'Smash'), verb: L('砸开卷帘', 'Smash the shutter'), val: 0, ready: () => 0, break: () => this.smash(), near(x, pz) { this.x = clamp(x, q.x0, q.x1); return Math.hypot(this.x - x, z - pz); } });
  }
  smash() {
    if (!this.down || this.broke) return false; const S = this.S, P = S.player.pos, x = clamp(P.x, this.q.x0 + HOLE / 2, this.q.x1 - HOLE / 2); this.broke = true; this.solid.on = false; S.refreshPaths(); if (this.bar) { S.interact.remove(this.bar); this.bar = null; }
    this.p.slats.scale.y = 0.16; this.p.bar.position.set(0, H - 0.42, 0.05); this.p.bar.rotation.z = 0.045; this.p.lamp.visible = false; S.audio.play('clank'); S.fx.emit('spark', _v.set(x, 1, this.z), 16, { speed: 4, up: 3 }); S.floatP(L('柜台开了！', 'Counter open!'), 'good', 1.15); return true; // 整面弹回箱子里，底条歪着挂在上头
  }
  /** 帘子落着、人在外头：钱箱够不着 */
  prompt(t) { if (t.kind === 'till' && this.down && !this.broke && this.S.player.pos.z < this.z) t.rd = 0; }
  alarm() { this.first.end(); if (this.t < 0) { this.off = true; this.p.lamp.visible = false; } }
  leave() { this.first.end(); }
}

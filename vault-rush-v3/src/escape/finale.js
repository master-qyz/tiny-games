import { lean } from './lod.js';
// 四种终局：冲进正在关闭的车库 / 抢火车道口 / 飞跃升起的吊桥；第三幕送猫回家走老街牌坊，在 finaleHome.js
import * as THREE from 'three';
import { createTrain } from '../art/vehicles.js';
import { Kit, box, cyl, hexa, sphere, taper } from '../art/kit.js';
import { canvasTex, textTex, fitText } from '../art/materials.js';
import { cityMesh } from '../art/buildings.js';
import { CELL } from '../art/facade.js';
import { D } from '../art/detail.js';
import { clamp, damp, makeRng, smooth } from '../core/util.js';
import { L } from '../i18n.js';
import { lightPool } from './setpieces.js';
import { Finale } from './finaleBase.js';
import { HomeFinale } from './finaleHome.js';

const mesh = (fn, opt) => { const k = new Kit(); fn(k); return k.mesh(opt); };

// ============================================================ 车库
export class GarageFinale extends Finale {
  constructor(g) {
    super(g); this.bitsRng = makeRng(g.run.seed);
    this.sd = this.roof = g.plan.total - 10;     // 门的位置；roof 往后都在屋里（雨不下进来）
    this.trig = this.sd - 236;
    this.H = 4.4; this.h = this.H; this.dw = 3.7; // 半门宽
    const w = g.R.half, W = w + 9, LEN = 46, T = g.track;
    const wall = '#d9785a', trim = '#f8edd2', dark = '#5a3a32';
    const front = cityMesh((k) => {
      const side = W - this.dw;
      for (const s of [-1, 1]) k.add(box(side, 9, 0.8, 0.05), wall, 'matte', { x: s * (this.dw + side / 2), y: 4.5 });
      k.add(box(this.dw * 2 + 0.1, 9 - this.H, 0.8, 0.05), wall, 'matte', { y: this.H + (9 - this.H) / 2 });
      for (const s of [-1, 1]) k.add(box(0.5, this.H + 0.5, 1.1, 0.06), '#ffc23d', 'satin', { x: s * (this.dw + 0.25), y: (this.H + 0.5) / 2 });
      k.add(box(this.dw * 2 + 1.5, 0.55, 1.1, 0.06), '#ffc23d', 'satin', { y: this.H + 0.28 });
      for (let i = 0; i < 9; i++) k.add(box(0.5, 0.56, 1.13, 0.01), '#2a1d1a', 'satin', { x: -this.dw - 0.2 + i * (this.dw * 2 + 0.4) / 8, y: this.H + 0.28, rz: 0 });
      k.add(box(W * 2 + 0.8, 0.6, 1.4, 0.08), trim, 'matte', { y: 9.1 });
      for (const s of [-1, 1]) for (const x of [7.2, 10.8]) { k.add(box(2.2, 1.8, 0.3, 0.04), trim, 'satin', { x: s * x, y: 5.6, z: -0.35 }); k.cell(CELL.lit(x > 9 ? 3 : 0), 1.8, 1.4, '#ffd08a', [0.5, 0, 0.75], { x: s * x, y: 5.6, z: -0.52, ry: Math.PI }); k.add(box(2.5, 0.16, 0.5, 0.02), trim, 'satin', { x: s * x, y: 4.62, z: -0.5 }); }
      for (let i = 0; i < 22; i++) k.add(box(0.3, 0.34, 0.3, 0), trim, 'satin', { x: -W + (i + 0.5) * (W / 11), y: 8.62, z: -0.5, k: 0.85, ao: 0 });
      k.add(box(W * 2, 0.9, 0.95, 0.03), '#8a7a68', 'matte', { y: 0.45, z: 0.02 }); k.add(box(this.dw * 2 + 0.1, 0.95, 1.2, 0), '#6a5a50', 'matte', { y: -0.44 });
      for (const s of [-1, 1]) { k.cell(CELL.post(s > 0 ? 5 : 1), 0.9, 1.35, '#fff', 'satin', { x: s * (this.dw + 2.4), y: 2.2, z: -0.415, ry: Math.PI }); k.cell(CELL.post(s > 0 ? 2 : 6), 0.9, 1.35, '#fff', 'satin', { x: s * (this.dw + 3.5), y: 2.1, z: -0.415, ry: Math.PI, rz: s * 0.04 }); }
      k.add(box(1.1, 1.0, 0.55, 0.03), '#cfc4ae', 'satin', { x: W - 3.4, y: 3.4, z: -0.65 }); k.add(cyl(0.1, 0.1, 8.4, 6, 0), '#7d7468', 'satin', { x: -W + 1.2, y: 4.6, z: -0.52 });
      for (const s of [-1, 1]) { // 门前院子：白篱笆、灌木、一摞旧轮胎
        for (let i = 0; i < 14; i++) k.add(box(0.07, 0.95, 0.18, 0), trim, 'satin', { x: s * (w + 5), y: 0.6, z: -2.2 - i * 1.7 }); for (const y of [0.45, 0.85]) k.add(box(0.05, 0.09, 24, 0), trim, 'satin', { x: s * (w + 5), y, z: -13.4 });
        for (let i = 0; i < 7; i++) k.add(new THREE.IcosahedronGeometry(0.75 + (i % 3) * 0.16, 1), i & 1 ? '#5f9a4c' : '#7fb04a', 'matte', { x: s * (w + 6.2 + (i % 2) * 0.7), y: 0.5, z: -3 - i * 3.4, sy: 0.8, ry: i }); for (let i = 0; i < 4; i++) k.add(cyl(0.5, 0.5, 0.3, 12), '#2f2a2c', 'rubber', { x: s * (this.dw + 5.6), y: 0.34 + i * 0.31, z: -1.6 - (i & 1) * 0.06 });
      }
      for (const s of [-1, 1]) { k.add(cyl(0.3, 0.42, 0.4, 12), dark, 'satin', { x: s * (this.dw + 1.2), y: 4.6, z: -0.7 }); k.add(cyl(0.24, 0.1, 0.2, 10), '#ffd98a', 'hot', { x: s * (this.dw + 1.2), y: 4.36, z: -0.7 }); }
    }, { [wall]: D.brick, '#8a7a68': D.concrete, '#6a5a50': D.concrete });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.7), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#fff', emissiveIntensity: 0.35, map: textTex(512, 136, (c, ww, hh) => { c.fillStyle = '#14504f'; c.fillRect(0, 0, ww, hh); c.strokeStyle = '#ffc23d'; c.lineWidth = 8; c.strokeRect(9, 9, ww - 18, hh - 18); fitText(c, L('快搬公司', 'QUICK MOVERS'), ww / 2, hh / 2 + 4, ww - 70, 92, { color: '#ffc23d', spacing: 10 }); }) }));
    sign.material.emissiveMap = sign.material.map; sign.position.set(0, 7.1, -0.46); sign.rotation.y = Math.PI;
    const inside = cityMesh((k) => {
      k.add(box(W * 2, 0.12, LEN, 0.01), '#b8a489', [0.42, 0, 0], { y: 0.02, z: LEN / 2 });
      for (const s of [-1, 1]) k.add(box(0.5, 8, LEN, 0.03), '#2f7f78', 'matte', { x: s * W, y: 4, z: LEN / 2 });
      k.add(box(W * 2, 8, 0.5, 0.03), '#2f7f78', 'matte', { y: 4, z: LEN });
      for (const s of [-1, 1]) k.add(box(0.1, 1.1, LEN, 0.01), '#f8edd2', 'matte', { x: s * (W - 0.3), y: 1.4, z: LEN / 2 });
      for (let i = 0; i < 4; i++) { k.add(box(W * 2, 0.3, 0.3, 0.03), '#5a3a32', 'satin', { y: 7.6, z: 6 + i * 11 }); for (const x of [-6, 0, 6]) { k.add(cyl(0.7, 0.18, 0.4, 14), '#ef4a2a', 'gloss', { x, y: 6.5, z: 6 + i * 11 }); k.add(cyl(0.3, 0.3, 0.1, 10), '#ffe3a8', 'hot', { x, y: 6.27, z: 6 + i * 11 }); } }
      k.add(box(W * 2 + 1, 0.3, LEN + 1, 0.02), '#8a5a44', 'matte', { y: 8.1, z: LEN / 2 });
      for (let i = 0; i < 9; i++) k.add(box(W * 2, 0.1, 0.14, 0.01), '#6e4636', 'matte', { y: 7.92, z: 3 + i * 5 });
      // 轮胎垛、工具柜、油桶
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3 + (i & 1); j++) k.add(cyl(0.55, 0.55, 0.32, 16), '#2f2a2c', 'rubber', { x: W - 1.6 - (i % 2) * 1.2, y: 0.2 + j * 0.33, z: 10 + i * 3.4 });
      for (let i = 0; i < 3; i++) { k.add(box(2.6, 2.1, 0.9, 0.06), ['#ef4a2a', '#ffc23d', '#1f8a80'][i], 'paint', { x: -W + 1, y: 1.05, z: 9 + i * 4, ry: Math.PI / 2 }); for (let d = 0; d < 4; d++) k.add(box(2.2, 0.06, 0.1, 0.01), '#f8edd2', 'metal', { x: -W + 1.48, y: 0.45 + d * 0.45, z: 9 + i * 4, ry: Math.PI / 2 }); }
    }, { '#b8a489': D.concrete, '#2f7f78': D.tile, '#8a5a44': D.wood, '#6e4636': D.wood });
    const lit = lightPool('#ffcf8a', 26, 0.36); lit.position.set(0, 0.12, 14);
    // 卷帘门：贴图条纹，随下降露出
    this.door = new THREE.Mesh(new THREE.PlaneGeometry(this.dw * 2, this.H), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0.25, map: canvasTex(256, 256, (c, ww, hh) => { for (let y = 0; y < hh; y += 16) { c.fillStyle = '#e9d9b4'; c.fillRect(0, y, ww, 16); c.fillStyle = '#c9b184'; c.fillRect(0, y + 11, ww, 5); } c.fillStyle = '#ef4a2a'; c.fillRect(0, hh - 34, ww, 18); }) }));
    this.door.position.z = 0; this.door.castShadow = true;
    g.dyn.def('bit_door', () => mesh((k) => { for (let i = 0; i < 3; i++) k.add(box(2.1, 0.2, 0.07, 0.02), i ? '#e9d9b4' : '#ef4a2a', 'satin', { y: 0.1 + i * 0.21, z: (i & 1) * 0.03 }); }), 10); // 撞碎的门板
    this.root.add(front, sign, inside, lit, this.door); T.place(this.root, this.sd, 0, 0, 0);
    this.dents = 0; this._door();
  }
  /** 引导墙：越靠近门洞路越窄，擦着墙也能滑进去 */
  margin(s) { if (s > this.sd + 0.5) return 7.5; const a = clamp((s - this.sd + 62) / 56, 0, 1); return a > 0 ? 1 - smooth(a) * (this.g.R.half + 1 - this.dw) : null; }
  leash(p) { return this.on && this.sd - this.g.van.s < 70 ? this.g.van.s - 8.5 - p.aim * 3 : null; }
  barrier() { return this.passed && !this.torn || this.h < 2.4 ? this.sd - 3.4 : Infinity; }
  _door() { const k = this.h / this.H; this.door.scale.y = Math.max(0.001, 1 - k); this.door.position.y = this.h + (this.H - this.h) / 2; }
  begin() { super.begin(); const g = this.g; this.dur = (this.sd - g.van.s) / (g.van.top0 * 0.95 * (g.run.plan.mini ? g.mult.get('speed') : 1)) / 0.45; /* 借拖车那趟拖着东西跑不快，门等你一会儿 */ g.say.end(); g.say.ribbon(L('车库门正在落下！', 'The door is closing!'), L('再快一点', 'Faster'), { secs: 1.6 }); g.audio.play('alarm', { vol: 0.5 }); }
  hud() { return this.on && !this.passed ? { kind: 'garage', h: clamp(this.h / this.H, 0, 1), need: 2.35 / this.H, dist: Math.max(0, this.sd - this.g.van.s) } : null; }
  update(dt) {
    const g = this.g, van = g.van;
    if (!this.on) return;
    if (!this.passed) {
      if (!g.over) for (const p of g.police.list) if (p.s > this.sd - 26 && p.s > van.s) { p.s = this.sd - 26; p.v = Math.min(p.v, 4); } // 抢在前面的警车不进车库
      this.h = Math.max(g.over ? 0 : 0.35, this.h - (this.H / this.dur) * dt); this._door();
      if (g.over) return; // 已经车毁：门照常落下，不再判定入库
      if (van.s + van.hl > this.sd) {
        this.passed = true;
        if (this.h >= 2.3) { g.stunt(L('压线入库', 'Under the wire'), 2.5, 0); g.audio.play('whoosh'); this.slam = 14; g.win(L('甩掉了！', 'Lost them!'), L('车库门在警车鼻子前关上', 'The door shuts right on their bumpers'), { r: 9, a0: 0.95, w: -0.2, y: 2.2, ty: 2.3 }); }
        else { // 撞开卷帘门：门越低伤得越重
          const k = clamp((2.3 - this.h) / 1.7, 0.2, 1); van.v *= 0.55; this.torn = true;
          for (let i = 0; i < 10; i++) g.bodies.add(g.dyn.get('bit_door'), this.sd, (this.bitsRng() - 0.5) * 6, 1 + this.bitsRng() * 2, { vs: van.v * (0.6 + this.bitsRng()), vx: (this.bitsRng() - 0.5) * 10, vy: 5, spin: 9 }); // 粒子
          this.door.visible = false;
          g.crash({ dmg: 14 + 40 * k, loss: 0.03 + 0.08 * k, shake: 1, at: [this.sd, van.x, 1.5], side: 1, heavy: true, what: 'door' });
          if (van.hp > 0) g.win(L('撞门而入！', 'Right through the door!'), L('卷帘门报销了，人还在', 'The door is toast. You are fine'), { r: 9, a0: 0.95, w: -0.2, y: 2.2, ty: 2.3 });
        }
      }
    } else if (!this.torn && this.h > 0 && (!(van.tail > 0) || van.s - van.hl - van.tail > this.sd || (this.late = (this.late || 0) + dt) > 1.2)) { /* 后面拖着东西：等它也进来了再砸 */ this.h = Math.max(0, this.h - this.slam * dt); this._door(); if (this.h === 0) { g.engine.shake(0.4); g.audio.play('doorbang'); g.fx.emit('dust', this.sd, 0, 0.2, 14, { drag: 0, speed: 5, size: 0.8 }); } }
    if (this.passed) this.door.rotation.x = damp(this.door.rotation.x, 0, 8, dt);
  }
  /** 警车和残骸撞在门上、墙上 */
  fence() {
    const g = this.g, lim = this.sd - 0.6; if (!this.on) return;
    for (const p of g.police.list) {
      const h = p.hull, over = h.s + h.es - lim; if (p.gone || over <= 0 || h.s > this.sd + 3 || (!this.passed && p.mode !== 'wreck')) continue;
      p.shift(-over, 0); if (p.mode === 'wreck') { if (p.vs > 0) p.vs *= -0.15; continue; } p.v = 0;
      if (!p.stopped) { p.stopped = true; if (this.dents++ < 3) { g.audio.play('crash', { vol: 0.5 }); g.engine.shake(0.25); this.door.rotation.x = -0.12; g.fx.emit('spark', h.s + h.es, h.x, 0.8, 8, { drag: 0, speed: 5 }); } }
    }
  }
}

// ============================================================ 火车道口
export class TrainFinale extends Finale {
  constructor(g) {
    super(g); this.bitsRng = makeRng(g.run.seed);
    this.sc = g.plan.total - 150; this.trig = this.sc - 400; this.side = g.rng.chance(0.5) ? 1 : -1; // 火车从哪侧来
    const T = g.track, w = g.R.half;
    // 铁路走廊：两侧楼房让开（见 dress.js 的 rail），碎石路基、枕木、铁轨一直通到砖砌的桥洞口；路面上嵌木枕板
    const E = 47, rails = cityMesh((k) => {
      const BR = '#a4543f', CAP = '#e0c7a0', GR = '#8b7a6b', STEEL = '#cfc8ba', TIE = '#5f4434';
      k.add(box(w * 2 + 1, 0.1, 3.6, 0), '#7c5a42', 'matte', { y: 0.005 }); for (const z of [-0.75, 0.75]) { k.add(box(w * 2 + 1, 0.1, 0.13, 0), STEEL, 'metal', { y: 0.025, z }); k.add(box(w * 2 + 1, 0.02, 0.1, 0), '#2a2426', 'matte', { y: 0.05, z: z * 0.84, ao: 0 }); }
      k.both((q, s) => {
        const x0 = w + 0.5, l = E + 3 - x0, x = s * (x0 + l / 2);
        q.add(box(E + 3 - w - 4.8, 0.3, 11, 0), GR, 'matte', { x: s * (w + 4.8 + (E + 3 - w - 4.8) / 2), y: -0.02 }); q.add(taper(l, 0.3, 3.8, l, 2.6, 0), '#9a8878', 'matte', { x, y: 0.1 });
        for (let i = 0; i < Math.floor(l / 0.95); i++) q.add(box(0.34, 0.14, 2.5, 0), TIE, 'matte', { x: s * (x0 + 0.5 + i * 0.95), y: 0.27 }); for (const z of [-0.75, 0.75]) q.add(box(l, 0.13, 0.12, 0), STEEL, 'metal', { x, y: 0.39, z });
        for (const f of [-1, 1]) { // 走廊两侧的砖墙（临街那段由 dress.js 按楼的空档补）
          q.add(box(E - w - 5, 2.3, 0.36, 0), BR, 'matte', { x: s * ((E + w + 5) / 2), y: 1.15, z: f * 5.1 }); q.add(box(E - w - 5, 0.18, 0.56, 0), CAP, 'satin', { x: s * ((E + w + 5) / 2), y: 2.36, z: f * 5.1 });
          q.add(box(0.8, 2.9, 0.8, 0.04), CAP, 'satin', { x: s * (w + 5.2), y: 1.45, z: f * 5.1 });
          q.add(box(4, 9.4, 5.4, 0.06), BR, 'matte', { x: s * (E + 1.5), y: 4.7, z: f * 5.9 }); // 桥洞两边的墩子
        }
        q.add(box(4, 3.2, 6.6, 0), BR, 'matte', { x: s * (E + 1.5), y: 7.8 }); q.add(box(4.5, 0.4, 17.6, 0.05), CAP, 'satin', { x: s * (E + 1.5), y: 9.5 }); q.add(box(0.2, 0.5, 6.8, 0), CAP, 'satin', { x: s * (E - 0.55), y: 6.3 });
        q.add(box(0.1, 6.3, 6.4, 0), '#171214', 'matte', { x: s * (E + 3), y: 3.1, ao: 0 });
        q.add(cyl(0.09, 0.11, 5, 7, 0), '#3b4a4c', 'satin', { x: s * (w + 8), y: 2.5, z: 3.2 }); q.add(box(0.3, 1.1, 0.42, 0.03), '#2a2426', 'satin', { x: s * (w + 8), y: 4.5, z: 3.2 }); q.add(sphere(0.13, 8, 6), '#ff3a1a', 'hot', { x: s * (w + 7.86), y: 4.75, z: 3.2 }); // 信号灯
      });
    }, { '#a4543f': D.brick, '#8b7a6b': D.gravel, '#9a8878': D.gravel, '#5f4434': D.wood, '#7c5a42': D.wood });
    this.root.add(rails);
    // 道口警示：交叉牌 + 闪灯 + 起落杆
    this.arms = []; this.lights = [];
    for (const s of [-1, 1]) {
      const post = mesh((k) => { k.add(cyl(0.12, 0.14, 4.4, 10), '#f8edd2', 'satin', { y: 2.2 }); for (const r of [0.75, -0.75]) { k.add(box(2.1, 0.3, 0.08, 0.02), '#f8edd2', 'satin', { y: 4.2, z: -0.1, rz: r }); k.add(box(0.7, 0.31, 0.09, 0.02), '#ef4a2a', 'satin', { y: 4.2, z: -0.1, rz: r }); } k.add(box(1.5, 0.5, 0.2, 0.06), '#2a1d1a', 'satin', { y: 2.9 }); k.add(box(0.8, 1.1, 0.8, 0.08), '#8a7a68', 'matte', { y: 0.55, z: 0.1 }); });
      post.position.set(s * (w + 0.9), 0, -5.4); this.root.add(post);
      for (const u of [-0.42, 0.42]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshStandardMaterial({ color: '#5a1a12', emissive: '#ff3a1a', emissiveIntensity: 0 })); m.position.set(s * (w + 0.9) + u, 2.9, -5.55); this.root.add(m); this.lights.push([m, u > 0]); }
      const arm = new THREE.Group(); arm.position.set(s * (w + 0.9), 1.15, -5.4);
      arm.add(mesh((k) => { for (let i = 0; i < 7; i++) k.add(box(w / 7, 0.16, 0.1, 0.02), i & 1 ? '#f8edd2' : '#ef4a2a', 'satin', { x: -s * (0.4 + (i + 0.5) * (w / 7)) }); }));
      arm.rotation.z = -s * 1.35; this.root.add(arm); this.arms.push([arm, s]);
    }
    g.dyn.def('bit_arm', () => mesh((k) => { for (const s of [-1, 1]) k.add(box(0.55, 0.16, 0.1, 0.02), s > 0 ? '#f8edd2' : '#ef4a2a', 'satin', { x: s * 0.27, y: 0.08 }); }), 8); // 撞断的起落杆
    this.L = 96;
    this.train = g.engine.fastPath && g.engine.tier === 3 ? lean(() => createTrain(10)) : createTrain(10); const TR = this.train.root || this.train; this.L = this.train.length || this.train.userData?.length || new THREE.Box3().setFromObject(TR).getSize(new THREE.Vector3()).z;
    this.tr = TR; TR.rotation.y = this.side > 0 ? Math.PI / 2 : -Math.PI / 2; TR.visible = false; this.root.add(TR); // 局部坐标里 +X 是道路左侧
    this.front = 400; this.sp = 24;
    // 便道土坡：来不及就从这里飞过火车
    this.rx = -this.side * (w - 2.5); this.r0 = this.sc - 31; this.rl = 14; this.rh = 3.3; this.rw = 2.6;
    const mound = cityMesh((k) => { // 土堆整成的斜面，上面铺一条木板跳台
      const { rw, rh, rl } = this, a = -Math.atan(rh / rl), n = 13, e = Math.hypot(rl, rh) / n, z0 = -rl / 2;
      const ramp = (w0, w1, y, c, x = 0) => k.add(hexa([[x - w0, -0.1, z0 - 0.5], [x + w0, -0.1, z0 - 0.5], [x - w1, y, z0], [x + w1, y, z0], [x - w0, -0.1, -z0 + 0.7], [x + w0, -0.1, -z0 + 0.7], [x - w1, rh + y, -z0], [x + w1, rh + y, -z0]], 0), c, 'matte');
      ramp(rw + 1.5, rw + 0.1, -0.14, '#b5794a'); ramp(rw + 2.3, rw + 1.1, -1.5, '#9a6a44');
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.add(box(rw * 2, 0.1, e - 0.05, 0.015), ['#c79257', '#b98048', '#d3a066'][(i * 5) % 3], 'satin', { y: rh * t - 0.05, z: z0 + rl * t, rx: a, ry: (i % 3 - 1) * 0.006 }); }
      for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; k.add(box(0.26, 0.16, Math.hypot(rl, rh) / 9, 0), i & 1 ? '#2f2624' : '#b566ff', i & 1 ? 'satin' : 'lit', { x: s * (rw - 0.14), y: rh * t + 0.03, z: z0 + rl * t, rx: a }); } for (const t of [0.35, 0.68, 0.97]) k.add(box(0.2, rh * t + 0.3, 0.2, 0.02), '#7a4e30', 'satin', { x: s * (rw + 0.08), y: (rh * t) / 2 - 0.15, z: z0 + rl * t }); }
      for (const t of [.25, .5, .75]) k.at({ y: rh * t + .02, z: z0 + rl * t, rx: a }, () => { for (const s of [-1, 1]) k.add(box(1.5, .02, .25, 0), '#b566ff', 'lit', { x: s * .62, ry: s * .5 }); });
      for (let i = 0; i < 18; i++) { const z = z0 + (i + 0.5) * (rl / 18), s = i & 1 ? 1 : -1; k.add(new THREE.IcosahedronGeometry(0.24 + ((i * 7) % 5) * 0.09, 0), ['#8a6040', '#b5794a', '#a87048'][i % 3], 'matte', { x: s * (rw + 1.5 + ((i * 3) % 4) * 0.16), y: 0.08, z, ry: i, rx: i * 2 }); }
      k.add(box(rw * 2 + 0.3, 0.5, 0.12, 0.02), '#ef4a2a', 'satin', { y: rh - 0.42, z: -z0 + 0.12 });
    }, { '#b5794a': D.gravel, '#9a6a44': D.gravel, '#8a6040': D.rock, '#a87048': D.rock, '#c79257': D.wood, '#b98048': D.wood, '#d3a066': D.wood });
    mound.position.set(-this.rx, 0, this.r0 + this.rl / 2 - this.sc); this.root.add(mound);

    T.place(this.root, this.sc, 0, 0, 0);
  }
  begin() {
    super.begin(); const g = this.g;
    this.eta = (this.sc + 3 - g.van.s) / (g.van.top0 * 0.95) - 0.42; // 只靠巡航差一点点，喷一次氮气就够
    this.front = this.eta * this.sp + 2; this.tr.visible = true; g.sprint = true;
    g.say.end(); g.say.ribbon(L('火车来了！', 'Train!'), L('抢在它前面冲过道口', 'Beat it to the crossing'), { secs: 1.6 }); g.audio.play('trainhorn');
  }
  ground(s, x) { return this.up && s >= this.r0 && s <= this.r0 + this.rl && Math.abs(x - this.rx) < this.rw + 0.6 ? (this.rh * (s - this.r0)) / this.rl : 0; }
  pitch(s, x) { return this.ground(s, x) > 0 ? Math.atan(this.rh / this.rl) : 0; }
  get mine() { return Math.max(0, (this.sc + 2.5 - this.g.van.s) / Math.max(8, this.g.van.v)); }
  hud() { return this.on && !this.passed && !this.g.over ? { kind: 'train', me: this.mine, other: Math.max(0, this.front / this.sp), side: this.side, late: !!this.late, dir: Math.sign(this.rx) } : null; }
  leash(p) { return this.on && this.sc - this.g.van.s < 95 ? this.g.van.s - 9.5 - p.aim * 3.5 : null; }
  barrier() { return this.on && this.front < 60 && this.front > -this.L - 3 && this.g.van.s < this.sc ? this.sc - 5.2 : Infinity; }
  stopAt(p) { return p.phase < 2.2 || this.front < -this.L - 3 ? null : this.g.van.s > this.sc - 12 && p.s < this.sc ? this.sc - 7 - p.aim * 3 : null; } // 三成司机刹不住
  /** 残骸被开过的列车拦住，沿车身拖出去 */
  fence() {
    if (!this.on || this.front > 40 || this.front < -this.L - 3) return; const { sc, side, front, L: len } = this;
    for (const p of this.g.police.list) {
      const h = p.hull, u = h.x * side; if (p.mode !== 'wreck' || p.gone || h.y0 > 3.4 || u + h.ex < front || u - h.ex > front + len) continue;
      const d = 1.62 + h.es - Math.abs(h.s - sc); if (d <= 0) continue; const f = h.s < sc ? -1 : 1; p.shift(f * d, 0); if (p.vs * f < 0) p.vs = f * 1.5; p.vx = damp(p.vx, -side * this.sp * 0.5, 6, 0.016); p.still = false;
    }
  }
  blocks(p) { return this.on && p.s > this.sc - 4.5 && p.s < this.sc + 3 && this.front < 3 && this.front > -this.L - 3 ? L('撞上火车', 'Hit by the train') : null; }
  update(dt) {
    const g = this.g, van = g.van;
    if (!this.on) return;
    this.t += dt;
    if (this.front > 0) { const lead = this.front / this.sp - this.mine; this.sp = damp(this.sp, lead > 0.55 ? 27.5 : 24, 1.2, dt); } // 领先太多时火车也会加把劲，差距总在毫厘之间
    this.front -= this.sp * dt;
    // 火车头位置：front 米之后到达路中心。局部 +X 为左
    this.tr.position.set(-this.side * (this.front + this.L / 2), 0, 0); this.train.animate?.(dt, { speed: this.sp });
    const loud = Math.abs(this.front) < 60 ? 1 : clamp(1 - (Math.abs(this.front) - 60) / 200, 0.1, 1); g.audio.loop('train', this.front > -this.L - 60 ? loud : 0);
    this.hornT = (this.hornT ?? 2.6) - dt; if (this.hornT < 0 && this.front > 0) { this.hornT = 2.2; g.audio.play('trainhorn', { pan: this.side * 0.6 }); }
    const down = smooth(clamp((90 - this.front) / 46, 0, 1)); for (const [a, s] of this.arms) if (!a.userData.gone) a.rotation.z = -s * 1.35 * (1 - down);
    for (const [m, odd] of this.lights) m.material.emissiveIntensity = (Math.floor(this.t * 3.4) & 1) === (odd ? 1 : 0) ? 3 : 0.1;
    if (this.passed || g.over) return; // 已经车毁：火车照常开过，不再判定抢道
    const dist = this.sc - van.s, nose = this.front - van.x * this.side, occ = nose < van.hw + 0.9 && nose > -this.L - 2; // 车头到面包车的横向距离
    if (!this.late && dist < Math.max(18, van.v) * 2.75 && this.mine + 0.06 > this.front / this.sp && this.front > -this.L * 0.7) { this.late = true; g.say.sign(L('来不及了！冲上土坡', 'Too late! Take the ramp'), this.rx > 0 ? 'right' : 'left', 2.6); g.audio.play('horn'); }
    // 坡脚
    if (!this.up && van.s > this.r0 - 0.4 && van.s < this.r0 + 2.4 && Math.abs(van.x - this.rx) < this.rw + 0.35) { this.up = true; g.launchK = 2.15; }
    else if (!this.up && van.s > this.r0 + 2 && van.s < this.r0 + this.rl && Math.abs(van.x - this.rx) < this.rw + van.hw) { van.x = this.rx - Math.sign(this.rx) * (this.rw + van.hw + 0.02); van.vx = -Math.sign(this.rx) * 2; }
    // 起落杆一撞就断
    if (!this.snap && dist < 5.6 + van.hl && dist > 0 && down > 0.5 && van.h < 1.4) {
      this.snap = true; for (const [a] of this.arms) { a.visible = false; a.userData.gone = true; }
      for (let i = 0; i < 8; i++) g.bodies.add(g.dyn.get('bit_arm'), this.sc - 5.4, van.x + (this.bitsRng() - 0.5) * 4, 1.1, { vs: van.v * (0.7 + this.bitsRng() * 0.6), vx: (this.bitsRng() - 0.5) * 12, vy: 6, spin: 10 }); // 粒子
      g.crash({ dmg: 2, loss: 0, shake: 0.25, at: [this.sc - 5, van.x, 1], side: 1, light: true, what: 'prop' });
    }
    if (van.s + van.hl > this.sc - 1.7 && van.s - van.hl < this.sc + 1.7) {
      if (occ && van.h < 4.0) { this.passed = true; g.lose('train'); return; }
      if (occ && !this.over) { this.over = true; g.stunt(L('飞越火车', 'Jumped the train'), 1.5, van.x); g.slow(0.3, 0.9); }
      else if (!occ && !this.close && this.front > 0) { this.close = true; if (this.front < this.sp * 0.8) { g.slow(0.28, 0.75); g.cam.set('side', { side: -this.side, ds: 9, dx: 7.5, y: 1.6 }); } }
    } else if (van.s - van.hl > this.sc + 1.7) {
      this.passed = true; g.sprint = false;
      if (this.over) { g.loseCargo(0.09, L('颠掉了', 'Bumpy landing')); g.win(L('飞过去了！', 'Over the top!'), L('追兵全被火车拦在对面', 'The cops are stuck behind the train'), { r: 9.5, a0: 0.8, w: -0.16, y: 2.4, ty: 2.4, wait: true }); }
      else if (this.front > 0) { g.run.beatTrain = true; g.stunt(L('抢过道口', 'Beat the train'), 4, van.x); g.win(L('抢过道口！', 'Beat the train!'), L('追兵全被火车拦在对面', 'The cops are stuck behind the train'), { r: 9.5, a0: 0.8, w: -0.16, y: 2.4, ty: 2.4 }); }
      else g.win(L('甩掉了！', 'Lost them!'), L('前面就是安全屋', 'Safehouse dead ahead'), { r: 9.5, a0: 0.8, w: -0.16, y: 2.4, ty: 2.4 });
    }
  }
}

// ============================================================ 吊桥
export class BridgeFinale extends Finale {
  constructor(g) {
    super(g); this.bitsRng = makeRng(g.run.seed);
    const T = g.track, w = g.R.half;
    this.h1 = g.plan.total - 240; this.h2 = this.h1 + 120; this.leaf = 37; this.trig = this.h1 - 380;
    this.lip = this.h1 + this.leaf; this.far = this.h2 - this.leaf; this.gap = this.far - this.lip;
    this.A = 0.19; this.a = 0; // 桥面抬升的正切值
    this.need = g.van.top0 * 1.2;
    // 反推起跳系数：恰好以 need 速度起跳时刚好够到对岸
    this.k = (this.gap * 24) / (2 * this.A * this.need * this.need) * 1.0;
    // 桥面：花纹钢板一块块铺成，铆钉、板缝、锈迹、车辙；标线磨得斑驳
    const tex = canvasTex(1024, 1024, (c, W, H) => {
      const r = makeRng(41); c.fillStyle = '#635f60'; c.fillRect(0, 0, W, H); const pw = W / 6, ph = H / 6;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const k = r.range(-0.1, 0.1); c.fillStyle = k > 0 ? `rgba(255,236,210,${k})` : `rgba(14,8,12,${-k * 1.6})`; c.fillRect(i * pw, j * ph, pw, ph); }
      for (let y = 0; y < H; y += 12) for (let x = (y / 12) & 1 ? 9 : 0; x < W; x += 18) { c.save(); c.translate(x, y); c.rotate(((x + y) / 18) & 1 ? 0.8 : -0.8); c.fillStyle = 'rgba(20,12,14,.34)'; c.fillRect(-5, -0.4, 10, 3); c.fillStyle = 'rgba(255,240,220,.3)'; c.fillRect(-5, -1.6, 10, 2); c.restore(); }
      for (let i = 0; i <= 6; i++) { c.fillStyle = 'rgba(10,6,8,.7)'; c.fillRect(0, i * ph - 2, W, 4); c.fillRect(i * pw - 1.5, 0, 3, H); c.fillStyle = 'rgba(255,240,220,.22)'; c.fillRect(0, i * ph + 2, W, 2); for (let x = 14; x < W; x += 28) { c.fillStyle = 'rgba(12,8,10,.55)'; c.beginPath(); c.arc(x, i * ph + 12, 4, 0, 7); c.fill(); c.fillStyle = 'rgba(255,240,220,.4)'; c.beginPath(); c.arc(x - 1, i * ph + 11, 2, 0, 7); c.fill(); } }
      for (let i = 0; i < 50; i++) { const x = r() * W, y = r() * H, q = c.createRadialGradient(x, y, 1, x, y, r.range(14, 70)); q.addColorStop(0, `rgba(150,72,34,${r.range(0.1, 0.4)})`); q.addColorStop(1, 'rgba(150,72,34,0)'); c.fillStyle = q; c.fillRect(x - 70, y - 70, 140, 140); }
      for (let i = 0; i < g.R.lanes; i++) for (const k of [0.25, 0.75]) { const x = ((i + k) * W) / g.R.lanes, q = c.createLinearGradient(x - 26, 0, x + 26, 0); q.addColorStop(0, 'rgba(16,10,14,0)'); q.addColorStop(0.5, 'rgba(16,10,14,.32)'); q.addColorStop(1, 'rgba(16,10,14,0)'); c.fillStyle = q; c.fillRect(x - 26, 0, 52, H); }
      const line = (x, w, col) => { c.fillStyle = col; for (let y = 0; y < H; y += 7) if (r() > 0.1) c.fillRect(x + r.range(-0.6, 0.6), y, w, 7); }; line(W / 2 - 22, 9, '#f5b93a'); line(W / 2 + 13, 9, '#f5b93a'); line(26, 11, '#efe2c4'); line(W - 37, 11, '#efe2c4');
    }, { repeat: true }); tex.anisotropy = g.engine.tier > 1 ? 16 : 4;
    tex.repeat.set(1, 2);
    const mk = (dir) => {
      const g0 = new THREE.Group(), len = this.leaf;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.5, len), new THREE.MeshStandardMaterial({ map: tex, roughness: g.wet ? 0.36 : 0.62, metalness: 0.25, envMapIntensity: 0.7 })); deck.position.set(0, -0.25, (dir * len) / 2); deck.receiveShadow = deck.castShadow = true;
      const steel = mesh((k) => {
        for (const s of [-1, 1]) { k.add(box(0.5, 1.5, len, 0.06), '#d6452c', 'satin', { x: s * (w + 0.25), y: -0.3, z: (dir * len) / 2 }); k.add(box(0.3, 0.2, len, 0.04), '#f8edd2', 'satin', { x: s * (w + 0.25), y: 0.62, z: (dir * len) / 2 }); for (let i = 0; i < 5; i++) k.add(box(0.36, 0.3, 0.36, 0.05), '#ffd08a', 'hot', { x: s * (w + 0.25), y: 0.86, z: dir * (4 + i * 8) }); }
        for (let i = 0; i < 9; i++) k.add(box(w * 2, 0.9, 0.35, 0.04), '#a8331f', 'satin', { y: -0.9, z: dir * (2 + i * 4.2) });
        for (let i = 0; i < 10; i++) k.add(box((w * 2) / 10, 0.52, 0.5, 0.02), i & 1 ? '#2a1d1a' : '#ffc23d', 'satin', { x: -w + ((i + 0.5) * w * 2) / 10, y: -0.24, z: dir * len });
      });
      g0.add(deck, steel); this.root.add(g0); return g0;
    };
    this.l1 = mk(1); this.l2 = mk(-1); T.place(this.l1, this.h1, 0, 0, 0); T.place(this.l2, this.h2, 0, 0, 0);
    this.q1 = this.l1.quaternion.clone(); this.q2 = this.l2.quaternion.clone();
    // 桥头塔楼与配重
    const tower = () => cityMesh((k) => { for (const s of [-1, 1]) { k.add(taper(3, 16, 4.4, 2.4, 3.6, 0.16), '#e9d3a8', 'matte', { x: s * (w + 2.6), y: 3 }); k.add(box(3.6, 0.8, 5, 0.1), '#c8412a', 'satin', { x: s * (w + 2.6), y: 11.2 }); k.add(taper(3, 2.4, 4.2, 0.4, 0.6, 0.06), '#1f6f6b', 'satin', { x: s * (w + 2.6), y: 12.8 }); k.add(box(0.2, 1.3, 1.1, 0.03), '#ffcf7a', 'warm', { x: s * (w + 1.15), y: 8, z: -0.6 }); k.cell(CELL.lit(1), 1.0, 1.4, '#ffd08a', [0.5, 0, 0.9], { x: s * (w + 2.6), y: 8.2, z: -2.02, ry: Math.PI }); for (const y of [0.2, 5.6]) k.add(box(3.3, 0.4, 4.6, 0.05), '#c9ae7c', 'matte', { x: s * (w + 2.6), y }); k.add(cyl(0.05, 0.03, 3, 5, 0), '#33484a', 'satin', { x: s * (w + 2.6), y: 15.2 }); k.add(sphere(0.2, 8, 6), '#ff3a1a', 'hot', { x: s * (w + 2.6), y: 16.7 }); } }, { '#e9d3a8': D.brick, '#c9ae7c': D.concrete, '#1f6f6b': D.roof });
    for (const s of [this.h1 - 3, this.h2 + 3]) { const t = tower(); T.place(t, s, 0, 0, 0); this.root.add(t); }
    this.wy = T.elev(this.h1) - 8.2;
  }
  begin() { super.begin(); const g = this.g; g.sprint = true; const kmh = Math.round(this.need * g.van.dispK); g.say.end(); g.say.ribbon(L('吊桥升起来了！', 'The bridge is opening!'), L(`冲到 ${kmh} km/h 飞过去`, `Hit ${kmh} km/h`), { secs: 1.8 }); g.audio.play('bridge'); }
  ground(s) {
    if (this.res === 'fall' && s > this.lip) return -40;
    if (s <= this.h1 || s >= this.h2) return 0;
    if (s < this.lip) return (s - this.h1) * this.a;
    if (s > this.far) return (this.h2 - s) * this.a;
    return -40;
  }
  leash(p) { return this.on && this.lip - this.g.van.s < 90 ? this.g.van.s - 7.5 - p.aim * 3 : null; }
  pitch(s) { return s > this.h1 && s < this.lip ? Math.atan(this.a) : s > this.far && s < this.h2 ? -Math.atan(this.a) : 0; }
  margin(s) { return s > this.h1 - 6 && s < this.h2 + 6 ? 0 : null; }
  barrier() { return this.on && !this.jumped ? this.lip - 3.2 : Infinity; }
  hud() { const g = this.g; return this.on && !this.jumped && !g.over ? { kind: 'bridge', need: Math.round(this.need * g.van.dispK), now: Math.round(g.van.kmh), dist: Math.max(0, this.lip - g.van.s), ok: g.van.v >= this.need } : null; }
  /** 掉下去的车撞在对岸桥墩上，不会飞过河 */
  fence() {
    if (!this.jumped && !this.g.over) return;
    for (const p of this.g.police.list) { const h = p.hull; if (!p.river || p.gone) continue; const o = h.s + h.es - this.far + 0.4; if (o > 0) { p.shift(-o, 0); if (p.vs > 6) this.g.fx.emit('spark', h.s + h.es, h.x, h.y0 + 0.5, 12, { drag: 0, speed: 6 }); if (p.vs > 0) p.vs *= -0.2; } }
  }
  update(dt) {
    const g = this.g, van = g.van;
    if (!this.on) return;
    this.t += dt;
    this.a = this.A * smooth(clamp(this.t / 4.2, 0, 1));
    this.l1.quaternion.copy(this.q1).multiply(_q.setFromAxisAngle(_x, -Math.atan(this.a))); this.l2.quaternion.copy(this.q2).multiply(_q.setFromAxisAngle(_x, Math.atan(this.a)));
    if (van.s > this.h1 && van.s < this.lip) g.launchK = this.k;
    if (!this.jumped && van.s >= this.lip && !g.over) {
      this.jumped = true; g.sprint = false; this.v0 = van.v; const r = van.v / this.need;
      // 够不到也给一点宽容：≥0.93 惊险挂上
      this.res = r >= 1 ? 'clear' : r >= 0.93 ? 'edge' : 'fall';
      if (this.res === 'fall') { van.air = true; van.vy = van.v * this.A * this.k * 0.8; } else { van.air = true; van.airT = 0; van.vy = van.v * this.A * this.k * (r < 1 ? 1 / (r * r) : 1) + (this.res === 'edge' ? 0.2 : 0.9); g.guard = true; }
      g.slow(0.3, this.res === 'fall' ? 1.0 : 2.1); g.cam.set('side', this.res === 'fall' ? { side: 1, ds: -6.5, dx: 6, y: 1, low: 1.6 } : { side: 1, ds: 7, dx: 11, y: 0.4 }); // 掉下去那次机位跟在侧后方、收在路两边的横梁里头：靠前会钻进对岸的桥板，靠外、跟着往下掉都会穿过路两边的横梁
      g.audio.play('jump'); g.pops.say(this.res === 'fall' ? L('不够快……', 'Too slow...') : L('飞——！', 'Airborne!'), this.res === 'fall' ? 'bad' : 'gold');
    }
    if (this.jumped && !this.done) {
      if (this.res === 'fall' && !this.slammed && van.s + van.hl > this.far) { // 一头撞在对岸桥面断口上
        this.slammed = true; van.s = this.far - van.hl; van.v = 0; van.vy = Math.min(van.vy, 0); g.engine.shake(1); g.audio.play('crash'); g.explode(van.s + 2, van.x, 0.8); g.fx.emit('cash', van.s, van.x, van.h + 1.5, 30, { drag: 0, speed: 8, up: 7, life: 3 });
      }
      if (this.res === 'fall' && van.h < -7.2) { this.done = true; g.splash(van.s, van.x); g.lose('water'); }
      else if (this.res !== 'fall' && !van.air && van.s > this.far - 1) {
        this.done = true; g.guard = false; g.cam.set('chase');
        for (let i = 0; i < 3; i++) g.fx.emit('spark', van.s - 2, van.x + (i - 1), 0.2 + van.h, 12, { drag: 0.7, speed: 7, up: 5 });
        g.engine.shake(0.9);
        if (this.res === 'edge') { g.crash({ dmg: 18, loss: 0.09, shake: 1, at: [van.s, van.x, van.h + 0.4], side: 1, heavy: true, what: 'door' }); g.stunt(L('险些落水', 'Almost wet'), 1, van.x); } else g.stunt(L('飞跃吊桥', 'Bridge jump'), 5, van.x);
        if (!g.over) { g.run.jumped = true; this.land = 0.9; }
      }
    }
    if (this.land > 0 && !g.over) { this.land -= dt; if (this.land <= 0) g.win(this.res === 'edge' ? L('挂住了！', 'Hung on!') : L('飞过来了！', 'Made the jump!'), L('警车全泡在河里', 'The cops are all in the river'), { r: 9.5, a0: 0.85, w: -0.16, y: 2.6, ty: 2.4 }); }
    // 追兵冲出断桥落水
    if (this.jumped || g.over) for (const p of g.police.list) if (!p.gone && p.mode !== 'parked' && p.s > this.lip && p.s < this.far + 2) {
      if (!p.river) { p.river = p.boomed = true; const vs = Math.min((p.mode === 'wreck' ? p.vs : p.v) * 0.8, (this.gap * (0.55 + (p.phase % 1) * 0.3)) / 1.45); // 约 1.45 秒落到水面，都掉在河中间
        if (p.mode === 'wreck') p.vs = vs; else { p.y = this.ground(this.lip - 0.1); p.t = 0; p.toss(vs, 0, 3.5, 0, 1.3); } p.floor = -12; p.still = false; } // 冲出断口：一头栽下去
      if (p.cy < -7 && !p.wet) { p.wet = true; g.splash(p.s, p.x); g.police._free(p); }
    }
  }
}
const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0);

export { Finale };
/** 第三幕不管那条路自己写的是什么终局，都到老街牌坊为止 */
export const makeFinale = (g) => new { none: GarageFinale, train: TrainFinale, bridge: BridgeFinale, home: HomeFinale }[g.run.plan.act === 3 ? 'home' : g.route.finale](g);

// 传送带（商业银行三档）：走廊左右两条，平时都往两头送，离大厅越来越远。人站上去顺着快、逆着慢；掉在上面的货、停在上面的垛自己跑。
// 中间那根扳手按一下，两条都改往大厅送十五秒，灯变绿，最后三秒闪；再按重新数。推钞票垛之前按一下最划算。
// 货跑到外头那一端会掉进回收口，二十秒后从它原来那间房的门口吐出来，不会没了；镇店货、老物件太要紧，到头就停住，不往里掉。
// 铃一响带子就停，箭头灭掉；还在回收口里的马上吐出来。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { LOOT } from '../../../data/loot.js';
import { RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { cachedMesh, box, cyl, sphere } from '../../../art/kit.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { tint } from '../../../art/retint.js';
import { clamp, damp } from '../../../core/util.js';
import { rectOf } from '../../rooms/areas.js';
import { First, far, hit } from './first.js';

const T = TIER.belt, TOP = 0.035, HOLE = 0.85, PITCH = 0.95, INK = '#2a2226', YEL = '#ffc23d', _v = new THREE.Vector3(); // 带面多高、回收口多长、箭头隔几米一个
const VERT = 'attribute vec2 aB; varying vec2 v; void main(){ v = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** v.x 离大厅那头几米（越大越往外），v.y 横着 -1～1。箭头朝着走的方向；往外是橙的，往大厅是绿的 */
const FRAG = `uniform float uS, uOn, uDir, uK; varying vec2 v; void main(){ float s = uDir > 0. ? 1. : -1., f = fract((v.x + s * abs(v.y) * .34 - uS) / ${PITCH.toFixed(2)}), w = .02, a = smoothstep(0., w, f) * smoothstep(.4, .4 - w, f) * smoothstep(.74, .7, abs(v.y)); float rib = smoothstep(.42, .5, abs(fract((v.x - uS) / .19) - .5));
  vec3 base = vec3(.045, .036, .042) + .05 * rib, c = uDir > 0. ? vec3(1.15, .42, .05) : vec3(.12, 1., .34); gl_FragColor = vec4((base + (c * (.25 + .75 * uOn) - base) * a * (.12 + .88 * uOn)) * uK, 1.); }`;

/** 带子往哪边走：back 还剩几秒往大厅送。1 = 往两头，-1 = 往大厅 */
export const beltDir = (back) => (back > 0 ? -1 : 1);
/** 到头停在口上、不往里掉的：不占车位的（老物件、金猫的零件）和镇店货 */
export const staysPut = (it) => !!LOOT[it.type]?.free || it.type === 'trophy';

/** 定稿的暗件偏紫、铬偏黄，换回全场统一的墨色和钢色 */
const METAL = [['#673446', '#3f343d', 'metal'], ['#6e3c4b', '#44373f', 'satin'], ['#72424e', '#3a2f38', 'metal'], ['#dec7bc', '#b9c8cc', 'chrome']], piece = (id, node, L) => { const g = geoOf(id, node); return g && tint(g, L); };
/** 带子两边的护栏和里头那端的滚筒。原点在带子正中，+X 朝外。定稿一段一米（gpt/belt_rail），排满、略收一点宽正好接上 */
export const beltFrame = (w, d) => cachedMesh(`tier_belt_${w.toFixed(1)}`, (k) => {
  const rail = piece('belt_rail', 'body', METAL); if (rail) { const m = Math.max(1, Math.round(w)); for (let i = 0; i < m; i++) into(k, null, { geo: rail, x: -w / 2 + (w * (i + 0.5)) / m, sx: w / m, sz: d / 1.4 }); into(k, null, { geo: piece('belt_rail', 'roller', METAL), x: -w / 2 + 0.03, y: 0.035, sz: d / 1.4 }); return; }
  const n = Math.round(w / 0.5); for (const s of [-1, 1]) { k.add(box(w, 0.07, 0.1, 0.015), '#3a2f38', 'metal', { y: 0.035, z: s * (d / 2 - 0.05) }); for (let i = 0; i < n; i += 2) k.add(box(w / n, 0.012, 0.06, 0), YEL, 'satin', { x: -w / 2 + (w * (i + 0.5)) / n, y: 0.073, z: s * (d / 2 - 0.05), ao: 0 }); }
  k.add(cyl(0.055, 0.055, d - 0.12, 12, 0.01), '#9fb0b4', 'chrome', { x: -w / 2 + 0.03, y: 0.03, rx: Math.PI / 2 });
}, { cast: false });
/** 回收口：平在地上的一个黑洞，黄黑边，里头两片橡皮帘 */
export const beltHole = (d) => cachedMesh('tier_belthole', (k) => {
  const own = into(k, 'belt_hole', { sz: (d - 0.16) / 1.24 }), slit = () => { for (const [x, z] of [[0, 0], [0, -0.22], [0, 0.22]]) k.add(box(0.2, 0.012, 0.05, 0), '#ff8a2a', 'glow', { x, z, y: TOP + 0.02, ao: 0 }); };
  if (own) { k.add(box(HOLE - 0.2, 0.02, d - 0.36, 0), '#050304', 'matte', { y: TOP + 0.004, ao: 0 }); return slit(); } // 定稿的洞底比带面低，箭头会从洞里透出来：洞口盖上初稿那块黑的
  k.add(box(HOLE, 0.02, d - 0.18, 0), '#050304', 'matte', { y: TOP + 0.004, ao: 0 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add(box(0.1, 0.03, (d - 0.18) / 6, 0), i & 1 ? INK : YEL, [0.45, 0, 0], { x: s * (HOLE / 2 - 0.04), y: TOP + 0.015, z: -(d - 0.18) / 2 + ((d - 0.18) * (i + 0.5)) / 6, ao: 0 });
  for (const s of [-1, 1]) k.add(box(HOLE - 0.18, 0.02, 0.2, 0), '#3b3036', 'rubber', { y: TOP + 0.014, z: s * (d / 2 - 0.24), ao: 0 }); slit();
}, { cast: false });
/** 扳手台：台座一件，把手一件（绕底下那根轴转），两盏灯各一件，亮哪盏显哪盏 */
export const beltLever = () => ({
  base: cachedMesh('tier_lever', (k) => { if (into(k, 'belt_lever')) return; k.add(box(0.5, 0.1, 0.42, 0.02), '#3a2f38', 'metal', { y: 0.05 }); k.add(box(0.4, 0.62, 0.32, 0.04), '#c8452a', 'paint', { y: 0.4 }); k.add(box(0.44, 0.06, 0.36, 0.02), '#d9a441', 'brass', { y: 0.72 }); k.add(box(0.06, 0.012, 0.3, 0), INK, 'matte', { y: 0.755, ao: 0 }); for (const s of [-1, 1]) k.add(box(0.1, 0.06, 0.012, 0), YEL, 'glow', { x: s * 0.1, y: 0.42, z: 0.165, rz: s * -0.7, ao: 0 }); k.add(cyl(0.085, 0.095, 0.05, 14, 0.01), INK, 'metal', { x: 0.13, y: 0.77, z: -0.08 }); }),
  arm: cachedMesh('tier_leverarm', (k) => { const g = piece('belt_lever', 'arm', [['#d1a989', '#d9e2e4', 'chrome']]); if (g) return void into(k, null, { geo: g }); k.add(cyl(0.028, 0.028, 0.46, 10, 0.004), '#d9e2e4', 'chrome', { y: 0.23 }); k.add(sphere(0.085, 14, 9), '#e4261a', 'gloss', { y: 0.5 }); }), red: cachedMesh('tier_leverr', (k) => k.add(sphere(0.075, 12, 8), '#ff4a26', 'hot', { x: 0.13, y: 0.82, z: -0.08 }), { cast: false }), green: cachedMesh('tier_leverg', (k) => k.add(sphere(0.075, 12, 8), '#3dff86', 'hot', { x: 0.13, y: 0.82, z: -0.08 }), { cast: false }),
});

export default class Belt {
  static order = 300;
  constructor(S) { this.S = S; this.list = []; this.hole = []; this.back = 0; this.off = false; this.v = 1; this.roll = 0; this.lit = 1; this.beat = 9; this.n = { flips: 0, eaten: 0, back: 0 }; this.first = new First(S, 'belt', { ic: 'gear', near: 4.5, sec: 2, at: () => this.at && { x: this.at.x, z: this.at.z, y: 2.1 } }); }
  build() {
    const S = this.S, G = S.grid, t = (S.level.map.tiers || TIERS[S.run.map]).belt, [lx, lz] = t.lever, at = (this.at = { x: G.X(lx), z: G.Z(lz) }), P = [], B = [], I = [];
    this.list = t.rects.map((r) => {
      const q = rectOf(G, r), w = q.x1 - q.x0, d = q.z1 - q.z0, x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, s = x < at.x ? -1 : 1, inn = s < 0 ? q.x1 : q.x0, k = P.length / 3; // s 往外是哪边；inn 挨着大厅的那头
      for (const [px, pz, u, v] of [[q.x0, q.z0 + 0.08], [q.x0, q.z1 - 0.08], [q.x1, q.z1 - 0.08], [q.x1, q.z0 + 0.08]].map(([a, b]) => [a, b, Math.abs(a - inn), b < z ? -1 : 1])) { P.push(px, TOP, pz); B.push(u, v); } I.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const f = beltFrame(w, d), h = beltHole(d); f.position.set(x, 0, z); f.rotation.y = s < 0 ? Math.PI : 0; const e = { ...q, x, z, s, end: s < 0 ? q.x0 + HOLE / 2 : q.x1 - HOLE / 2, inn }; h.position.set(e.end, 0, z); h.rotation.y = f.rotation.y; S.scene.add(f, h); return e;
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I); this.u = { uS: { value: 0 }, uOn: { value: 1 }, uDir: { value: 1 }, uK: { value: 1 } };
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u }))); m.name = 'tier:belt'; m.frustumCulled = false; m.userData.solo = true; S.scene.add(m);
    const p = (this.p = beltLever()); for (const k in p) { p[k].position.set(at.x, k === 'arm' ? 0.74 : 0, at.z); S.scene.add(p[k]); } p.green.visible = false; this._arm(1); G.solidBox(at.x - 0.24, at.z - 0.2, at.x + 0.24, at.z + 0.2, { tag: 'prop', h: 0.8 }); this._target();
  }
  start() { this.first.start(); }
  _arm(k) { this.p.arm.rotation.z = -0.62 * k; }
  _target() {
    const { x, z } = this.at; this.S.interact.add({ x, z, y: 1.75, r: 1.5, kind: 'lever', mode: 'tap', ic: 'gear', touch: L('扳一下', 'Pull'), verb: '', val: 0, down: () => this.flip(),
      ready: (t) => { if (this.off) return 0; const on = this.back > 0; t.verb = on ? L('再扳一下，重新数', 'Pull again to reset') : L('扳一下，往大厅送', 'Pull: run to the lobby'); t.sub = on ? L(`还有 ${Math.ceil(this.back)} 秒`, `${Math.ceil(this.back)}s left`) : L(`${T.flip} 秒`, `For ${T.flip}s`); return 1; } });
  }
  flip() {
    if (this.off) return false; const S = this.S, fresh = !(this.back > 0); this.back = T.flip; this.beat = 9; this.n.flips++; S.player.act('grab', 0.25); S.audio.play('mt_lever'); S.engine.shake(0.12); S.fx.emit('spark', _v.set(this.at.x, 0.9, this.at.z), 8, { speed: 2.2, up: 2 });
    if (fresh) { S.floatP(L('往大厅送！', 'To the lobby!'), 'good', 1.2); hit(S, this.first, 'belt', { win: true }); } S.bus.emit('belt:flip', { sec: T.flip }); return true;
  }
  /** 压在带面上的是哪一条 */
  _on(o, r = 0) { for (const b of this.list) if (o.x > b.x0 - r && o.x < b.x1 + r && o.z > b.z0 - r && o.z < b.z1 + r) return b; return null; }

  update(dt) {
    const S = this.S, P = S.player, u = this.u; this.first.update(dt); if (S.phase === 'play' && this.back > 0) { this.back = Math.max(0, this.back - dt); const s = Math.ceil(this.back); if (s <= RULE.belt.warn && s !== this.beat) { this.beat = s; if (far(S, this.at) < 12) S.audio.play('ticktock', { vol: 0.6, rate: s ? 1.3 : 0.9 }); } }
    this.v = damp(this.v, this.off ? 0 : beltDir(this.back), 6, dt); if (Math.abs(this.v) < 0.01) this.v = 0; this.roll = (this.roll + this.v * T.v * dt) % (PITCH * 19); this.lit = damp(this.lit, this.off ? 0 : 1, 5, dt); // 19 个箭头正好也是 95 根棱：回零的时候看不出跳
    u.uS.value = this.roll; u.uOn.value = this.lit; if (this.v) u.uDir.value = this.v > 0 ? 1 : -1; u.uK.value = 0.45 + 0.55 * S.light.dimK; const green = !this.off && this.back > 0 && !(this.back < RULE.belt.warn && this.back % 0.4 > 0.2); this.p.green.visible = green; this.p.red.visible = !this.off && !(this.back > 0); this._arm(this.v || 0.001);
    let near = 99; for (const b of this.list) near = Math.min(near, Math.hypot(Math.max(b.x0 - P.pos.x, 0, P.pos.x - b.x1), Math.max(b.z0 - P.pos.z, 0, P.pos.z - b.z1))); S.audio.loop('mt_belt', S.phase === 'play' ? Math.abs(this.v) * clamp(1 - near / 9, 0, 1) * 0.6 : 0, { rate: 0.8 });
    if (S.phase === 'play' && this.v) this._carry(dt); for (let i = this.hole.length - 1; i >= 0; i--) if ((this.hole[i].t -= dt) <= 0) this._spit(this.hole.splice(i, 1)[0]);
  }
  /** 上面的东西一起走：人、推着的、停着的垛、保安（躺着的也算）、伙计、地上的货 */
  _carry(dt) {
    const S = this.S, P = S.player, G = S.grid, step = this.v * T.v * dt; let b;
    const walk = (o, r) => { const q = this._on(o); if (!q) return; o.x += q.s * step; _v.set(o.x, 0, o.z); if (G.resolve(_v, r, { skip: 'door', circles: false })) { o.x = _v.x; o.z = _v.z; } };
    const h = P.held?.kind === 'push' ? P.held.p : null; if (h) { if ((b = this._on(h))) { h.x += b.s * step; P.pos.x += b.s * step; } } else if (!P.grab && (b = this._on(P.pos))) { P.pos.x += b.s * step; G.resolve(P.pos, P.r); }
    for (const g of S.guards.list) if (g.state !== 'gone' && g.state !== 'enter' && !(g.y > 0)) walk(g, 0.36); for (const w of S.crew?.list || []) if (!w.in) walk(w, 0.34);
    for (const p of S.heavy.list) if (!p.loaded && !p.held && (b = this._on(p))) p.vx = b.s * this.v * T.v; // 停着的整件：给它带子的速度，撞墙、挡路、画面都归 heavy.js
    for (let i = S.items.loose.length - 1; i >= 0; i--) { const l = S.items.loose[i]; if (l.rest && l.y < 0.4) this._goods(l, step); }
  }
  _goods(l, step) {
    const S = this.S, b = this._on(l, 0.05); if (!b) return; const out = step > 0, x = l.x + b.s * step; if (!this.told) { this.told = true; S.ui.floatAt(_v.set(l.x, 1.1, l.z), S.camera, L('货跑了！', "It's getting away!"), 'bad', 1.15); }
    if (out && (b.end - x) * b.s < HOLE * 0.25) { if (staysPut(l.it) || S.api.chase?.item === l.it) return; return this._eat(l, b); } // 到外头那一端
    if (!out && (x - b.inn) * b.s < 0.05) { l.x = b.inn - b.s * 0.35; l.y = 0; S.items.place(l.h, l.x, 0, l.z, l.yaw); S.audio.play('land', { vol: 0.5 }); return; } // 到大厅这头：滚下来，停在边上等你拿
    l.x = x; S.items.place(l.h, l.x, TOP + 0.02, l.z, l.yaw);
  }
  _eat(l, b) {
    const S = this.S; S.items.remove(l, true); S.items.place(l.h, b.end, -9, b.z, 0, 0, 0, 0.001); this.hole.push({ it: l.it, h: l.h, t: T.back }); this.n.eaten++; S.audio.play('tg_gulp', { vol: clamp(1.2 - far(S, l) / 16, 0.25, 1) }); S.fx.emit('dust', _v.set(b.end, 0.2, b.z), 8, { speed: 1.4, up: 1.2 });
    S.ui.floatAt(_v.set(b.end, 1.3, b.z), S.camera, L(`掉进回收口！${T.back} 秒后吐回来`, `Down the chute! Back in ${T.back}s`), 'bad', 1.15); hit(S, this.first, 'belt');
  }
  /** 吐回来：原来那间房的门口（已经进得去的吐在门里，不然吐在门外），没有那间房的吐在大厅后口 */
  _where(it) {
    const S = this.S, G = S.grid, r = S.areas.rooms.find((q) => q.id === it.from?.room), d = r?.doors[0], p = d ? { x: d.x + d.nx * (S.api.rooms?.isOpen(r.id) ? 1.3 : -1.3), z: d.z + d.nz * (S.api.rooms?.isOpen(r.id) ? 1.3 : -1.3) } : { x: this.at.x, z: G.Z(9) + 0.4 };
    const b = this._on(p, 0.4); if (b) p.z = p.z < b.z ? b.z0 - 0.45 : b.z1 + 0.45; return p; // 别又吐在带子上
  }
  _spit(o) {
    const S = this.S, p = this._where(o.it), a = S.rng() * 6.28; this.n.back++; S.items.drop(o.it, p.x, 1.1, p.z, Math.sin(a) * 0.4, 2.2, Math.cos(a) * 0.4, { h: o.h, hold: 0.4 }); S.audio.play('tg_spit', { vol: clamp(1.1 - Math.hypot(p.x - S.player.pos.x, p.z - S.player.pos.z) / 18, 0.2, 1) }); S.fx.emit('dust', _v.set(p.x, 0.8, p.z), 8, { speed: 1.6, up: 1.4 });
    S.ui.floatAt(_v.set(p.x, 1.9, p.z), S.camera, L('吐回来了', "And it's back"), 'good', 1.1);
  }
  alarm() { this.first.end(); this.off = true; this.back = 0; for (const o of this.hole) o.t = Math.min(o.t, 0.8); this.S.audio.play('winchjam', { vol: 0.35, rate: 0.7 }); }
  leave() { this.first.end(); for (const o of this.hole.splice(0)) this._spit(o); }
  dispose() { this.S.audio.loop('mt_belt', 0); }
}

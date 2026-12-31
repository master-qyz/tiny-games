// 感应地板（珠宝交易行三档）：地上几块红光格子，踩上去就响。站着不动只响一次，下来再踩才算第二次；推着的大件压上去也算。
// 保安、伙计、扔出去的东西踩了不算。铃一响、停了电就全灭，随便踩。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { cachedMesh, box } from '../../../art/kit.js';
import { clamp, damp } from '../../../core/util.js';
import { rectOf } from '../../rooms/areas.js';
import { First, hit, point } from './first.js';

const T = TIER.tiles, CELL = 0.44, GAP = 0.05, EDGE = 0.09, SINK = 0.05, MAX = 8; // 小格多大、缝多宽、框多宽、踩下去陷多深
const VERT = `attribute vec3 aT; uniform float uHit[${MAX}]; uniform float uT; varying vec2 v; varying float vH, vW; void main(){ v = uv; vH = uHit[int(aT.x + .5)]; vW = sin(uT * 2.3 - (aT.y + aT.z) * 1.15) * .5 + .5;
  vec4 p = instanceMatrix * vec4(position, 1.); p.y -= ${SINK.toFixed(2)} * vH; gl_Position = projectionMatrix * modelViewMatrix * p; }`;
const FRAG = `uniform float uOn; varying vec2 v; varying float vH, vW; void main(){ vec2 d = abs(v - .5) * 2.; float e = max(d.x, d.y), rim = smoothstep(.62, .96, e), core = 1. - e * .55;
  vec3 off = vec3(.075, .016, .014) + vec3(.05, .01, .008) * rim, on = vec3(.95, .035, .015) * (.26 + .5 * vW * core) + vec3(1.5, .15, .06) * rim * (.22 + .6 * vW);
  gl_FragColor = vec4(mix(off, on, uOn) + vec3(2.6, 1.1, .45) * vH * core, 1.); }`; // 一格一格亮起来的波从西北往东南走：远远就看得出那块地“通着电”

/** 一圈黑铁框，跟全场合批 */
export const tileFrame = (w, d) => cachedMesh(`tier_tile_${w.toFixed(2)}_${d.toFixed(2)}`, (k) => {
  for (const s of [-1, 1]) { k.add(box(w, 0.05, EDGE, 0.012), '#2a2226', 'metal', { y: 0.02, z: s * (d / 2 - EDGE / 2) }); k.add(box(EDGE, 0.05, d - EDGE * 2, 0.012), '#2a2226', 'metal', { y: 0.02, x: s * (w / 2 - EDGE / 2) }); for (const q of [-1, 1]) k.add(box(0.13, 0.06, 0.13, 0.015), '#ffc23d', 'satin', { x: s * (w / 2 - 0.05), z: q * (d / 2 - 0.05), y: 0.025 }); }
}, { cast: false });

export default class Tiles {
  static order = 300;
  constructor(S) { this.S = S; this.list = []; this.cd = 0; this.n = { hits: 0 }; this.first = new First(S, 'tiles', { ic: 'rm_laser', near: 4.2, at: () => this._near() }); }
  build() {
    const S = this.S, G = S.grid, cells = [];
    this.list = (S.level.map.tiers || TIERS[S.run.map]).tiles.rects.map((r, i) => {
      const q = rectOf(G, r), w = q.x1 - q.x0, d = q.z1 - q.z0, t = { ...q, x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, in: false, press: 0 }, f = tileFrame(w, d); f.position.set(t.x, 0, t.z); S.scene.add(f);
      const iw = w - EDGE * 2, id = d - EDGE * 2, nx = Math.max(1, Math.round(iw / CELL)), nz = Math.max(1, Math.round(id / CELL)); for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) cells.push([i, t.x - iw / 2 + (iw * (a + 0.5)) / nx, t.z - id / 2 + (id * (b + 0.5)) / nz, iw / nx - GAP, id / nz - GAP]); return t;
    });
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), aT = new Float32Array(cells.length * 3), m = new THREE.Matrix4(); cells.forEach(([i, x, z], k) => aT.set([i, x, z], k * 3)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 3));
    this.uHit = new Array(MAX).fill(0); this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uT: { value: 0 }, uOn: { value: 1 }, uHit: { value: this.uHit } } });
    const im = (this.mesh = new THREE.InstancedMesh(g, this.mat, cells.length)); cells.forEach(([, x, z, w, d], k) => im.setMatrixAt(k, m.makeScale(w, 1, d).setPosition(x, SINK + 0.005, z))); im.name = 'tier:tiles'; im.frustumCulled = false; im.userData.solo = true; S.scene.add(im);
  }
  start() { this.first.start(); }
  /** 还通着电 */
  get live() { return !this.S.alarm && this.S.haz.on; }
  _near() { return point(this.S, this.list, () => 1.5); }
  /** 人的脚，或者推着的东西，在不在这一块上 */
  _on(t, P) { const over = (x, z, r) => x > t.x0 - r && x < t.x1 + r && z > t.z0 - r && z < t.z1 + r, p = P.held?.kind === 'push' ? P.held.p : null; return over(P.pos.x, P.pos.z, 0) || (!!p && over(p.x, p.z, p.r * 0.5)); }
  update(dt) {
    const S = this.S, live = this.live, u = this.mat.uniforms; u.uT.value = S.t; u.uOn.value = damp(u.uOn.value, live ? 1 : 0, live ? 6 : 3, dt); this.cd = Math.max(0, this.cd - dt); this.first.update(dt);
    this.list.forEach((t, i) => { const on = S.phase === 'play' && !S.player.grab && this._on(t, S.player); if (on && !t.in && live && !(this.cd > 0)) this._ring(t); t.in = on && (t.in || !(this.cd > 0) || !live || t.press > 0); t.press = Math.max(0, t.press - dt * 0.8); this.uHit[i] = clamp(damp(this.uHit[i], on ? Math.max(0.12, t.press) : t.press, 14, dt), 0, 1); });
  }
  _ring(t) {
    const S = this.S, P = S.player.pos; t.in = true; t.press = 1; this.cd = T.cd; this.n.hits++; S.audio.play('laser'); S.audio.play('tg_beep', { vol: 0.7, rate: 0.8 }); S.engine.shake(0.25); S.hud.hurt();
    S.fx.emit('spark', new THREE.Vector3(P.x, 0.15, P.z), 16, { speed: 3.4, up: 2.6, color: '#ff5a34' }); S.noise(T.sec, L('红地板！', 'Red floor!'), P, 'tile'); hit(S, this.first, 'tiles', { sec: T.sec });
  }
  alarm() { this.first.end(); if (this.list.length) this.S.audio.play('tab', { vol: 0.5, rate: 0.6 }); }
  leave() { this.first.end(); }
}

// 常驻的海上活物：每片海一套班底，绕着镜头铺满一圈，保证任何朝向、任何一帧里都有东西在动。
// 鸟群、海豚、飞鱼总往镜头前面凑，船与气球绕圈铺开。
// 不挂在世界模拟上（它们只是风景，不参与玩法）：走远了就在另一头悄悄重新进场。整套 5~6 次绘制。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { SeaLook } from '../../core/types';
import { REGIONS } from '../../data/regions';
import { LAYER, U } from '../shared';
import { GEO, ambientMat, type GeoKind } from './ambient.geo';
import { bird, birdM } from './life';
import type { C, Kit } from './kit';
import { rnd, rr, rs, type C3 } from './core';
import { splash } from './water';
import type { FxSystem } from './index';

/** 白天与夜里各上场几个；鸟按群算（每群五只） */
interface Cast { sail?: number; balloon?: number; kite?: number; party?: number; dolphin?: number; whale?: number; fly?: number; flock?: number; drone?: number; meteor?: number; pal: C3[] }
const c3 = (h: number): C3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const P0: C3[] = [0xff5a4e, 0x14b8c4, 0xffb81f, 0xff3d8b, 0x6a4dff, 0x18c98a].map(c3);
const CAST: Record<string, [Cast, Cast]> = {
  sunny: [{ sail: 6, balloon: 5, kite: 3, dolphin: 4, fly: 1, flock: 5, pal: P0 }, { sail: 3, balloon: 3, party: 4, dolphin: 4, fly: 1, flock: 2, meteor: 1, pal: P0 }],
  stacks: [{ sail: 4, balloon: 5, dolphin: 4, whale: 1, fly: 1, flock: 6, pal: [0xff8a2b, 0x17a86b, 0xffd23f, 0xff4f79].map(c3) }, { party: 3, balloon: 4, whale: 1, flock: 2, meteor: 1, fly: 1, pal: [0xff8a2b, 0x17a86b, 0xffd23f, 0xff4f79].map(c3) }],
  ember: [{ sail: 3, balloon: 3, kite: 2, whale: 1, fly: 1, flock: 5, pal: [0x12c7d6, 0xffc62b, 0xff4b6e, 0xffffff].map(c3) }, { party: 4, balloon: 3, whale: 1, fly: 1, flock: 2, meteor: 1, pal: [0x12c7d6, 0xffc62b, 0xff4b6e].map(c3) }],
  rustwater: [{ sail: 4, party: 2, balloon: 3, dolphin: 3, fly: 1, flock: 6, pal: [0xff7a2e, 0x1fb8a6, 0xffd84a, 0xe8436a].map(c3) }, { party: 4, balloon: 2, dolphin: 3, flock: 2, fly: 1, meteor: 1, pal: [0xff7a2e, 0x1fb8a6, 0xffd84a].map(c3) }],
  voltage: [{ sail: 3, kite: 4, party: 2, dolphin: 3, fly: 1, flock: 6, pal: [0xffe22b, 0x7a4dff, 0x19d2ff, 0xff4fa0].map(c3) }, { party: 4, kite: 3, drone: 1, dolphin: 3, fly: 1, flock: 3, pal: [0xffe22b, 0x7a4dff, 0x19d2ff].map(c3) }],
  neon: [{ sail: 3, party: 3, balloon: 4, kite: 2, fly: 1, flock: 5, pal: [0xff2f92, 0x16d9ff, 0x8a4dff, 0xc6ff3d].map(c3) }, { party: 5, balloon: 4, drone: 1, fly: 1, dolphin: 3, flock: 2, meteor: 1, pal: [0xff2f92, 0x16d9ff, 0x8a4dff, 0xc6ff3d].map(c3) }],
  aurora: [{ sail: 4, balloon: 3, whale: 2, fly: 1, flock: 6, pal: [0xff5e7a, 0x2fe0c0, 0x7c6bff, 0xffd166].map(c3) }, { sail: 3, party: 2, balloon: 3, whale: 2, flock: 2, meteor: 2, fly: 1, pal: [0xff5e7a, 0x2fe0c0, 0x7c6bff, 0xffd166].map(c3) }],
  hush: [{ sail: 2, whale: 2, balloon: 2, fly: 1, flock: 5, pal: [0xff8f6b, 0x8fd3ff, 0xffe3a8].map(c3) }, { sail: 3, whale: 2, balloon: 2, fly: 1, flock: 3, meteor: 1, pal: [0xff8f6b, 0x8fd3ff, 0xffe3a8].map(c3) }],
  skysea: [{ sail: 4, balloon: 7, dolphin: 4, fly: 1, flock: 6, pal: [0xff6fae, 0xffc93c, 0x4fd0ff, 0x9a7bff].map(c3) }, { sail: 3, balloon: 7, party: 2, dolphin: 4, drone: 1, fly: 1, flock: 2, meteor: 2, pal: [0xff6fae, 0xffc93c, 0x4fd0ff, 0x9a7bff].map(c3) }],
};
/** 每种的上限（容量）、活动半径、离海高度 */
const SPEC: Record<GeoKind, { cap: number; r0: number; r1: number }> = { sail: { cap: 6, r0: 95, r1: 330 }, balloon: { cap: 7, r0: 150, r1: 380 }, kite: { cap: 4, r0: 45, r1: 130 }, party: { cap: 5, r0: 80, r1: 260 }, dolphin: { cap: 6, r0: 38, r1: 70 }, flyer: { cap: 9, r0: 12, r1: 34 }, drone: { cap: 56, r0: 190, r1: 190 } };
interface Act { k: GeoKind; i: number; x: number; y: number; z: number; hd: number; v: number; r: number; ph: number; a: number; n: number; big: number; on: boolean; born: number; h: number; air: number; vy: number }

/** 灯阵图形：在 [-1,1]² 里给第 i 架的落点 */
const SHAPES: ((u: number, i: number) => [number, number])[] = [
  (u) => [Math.cos(u * 6.283) * 0.9, Math.sin(u * 6.283) * 0.9], // 圆
  (u) => { const a = u * 6.283; return [Math.sin(a) ** 3 * 0.95, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]; }, // 心
  (u, i) => { if (i % 5 === 0) { const q = (u * 3) % 1; return [0.72 + 0.28 * Math.abs(q - 0.5) * 2, (q - 0.5) * 1.1]; } const a = u * 6.283; return [Math.cos(a) * 0.72 - 0.12, Math.sin(a) * 0.42]; }, // 鱼
  (u, i) => { const c = i % 8, r = Math.floor(i / 8); return [(c - 3.5) * 0.26, -0.85 + r * 0.26 * (0.4 + 0.6 * Math.abs(Math.sin(c * 1.9 + 0.6)))]; }, // 均衡器
  (u, i) => { if (i < 16) { const a = (i / 16) * 6.283; return [-0.35 + Math.cos(a) * 0.3, -0.65 + Math.sin(a) * 0.22]; } if (i < 36) return [-0.06, -0.6 + ((i - 16) / 20) * 1.5]; const q = (i - 36) / 20; return [-0.06 + q * 0.62, 0.9 - q * q * 0.75]; }, // 音符
];

export class Ambient {
  group = new THREE.Group(); /** 关掉（菜单里的静物、过场特写） */ enabled = true;
  private mesh = new Map<GeoKind, THREE.InstancedMesh>(); private iP = new Map<GeoKind, THREE.InstancedBufferAttribute>(); private acts: Act[] = []; private birds: THREE.InstancedMesh | null = null; private aF: THREE.InstancedBufferAttribute | null = null;
  private flocks: { x: number; z: number; h: number; a: number; w: number; r: number; hd: number }[] = []; private look: SeaLook | null = null; private id = ''; private night = -1; private isl: { x: number; z: number; r: number }[] = []; private fresh = true; private tFly = 2; private tMet = 3; private shape = 0; private tShape = 0; private fA = 0; private cast: Cast | null = null;
  constructor(private engine: Engine, private fx: () => FxSystem) { this.group.name = 'ambient'; engine.scene.add(this.group); }
  /** 靠海况表的引用认出是哪片海；认不出来就不出场（预览页的占位海） */
  setLook(look: SeaLook) { if (look === this.look) return; this.look = look; const r = Object.values(REGIONS).find((q) => q.sea === look); this.id = r?.id ?? ''; this.isl = r ? r.islands.map((i) => ({ x: i.x, z: i.z, r: i.r })) : []; this.night = -1; }
  private build(night: number) {
    this.wipe(); const c = CAST[this.id]?.[night]; this.cast = c ?? null; this.night = night; if (!c) return; const low = this.engine.q.level === 'low', cut = (n = 0) => (low ? Math.ceil(n * 0.6) : n);
    const need: [GeoKind, number][] = [['sail', cut(c.sail)], ['balloon', cut(c.balloon)], ['kite', cut(c.kite)], ['party', cut(c.party)], ['dolphin', cut(c.dolphin) + (c.whale ?? 0)], ['flyer', c.fly && !low ? 9 : 0], ['drone', c.drone && !low ? 56 : 0]];
    let slot = 0; for (const [k, n] of need) { if (!n) continue; const N = Math.min(n, SPEC[k].cap), g = GEO[k](), A = new Float32Array(N * 3), B = new Float32Array(N * 3), P = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); P.setUsage(THREE.DynamicDrawUsage);
      const m = new THREE.InstancedMesh(g, ambientMat(), N); m.frustumCulled = false; m.castShadow = k === 'kite' || k === 'dolphin'; m.receiveShadow = false; m.layers.set(LAYER.WORLD); this.group.add(m); this.mesh.set(k, m); this.iP.set(k, P);
      for (let i = 0; i < N; i++) { const big = k === 'dolphin' && i >= cut(c.dolphin) ? 1 : 0, p = c.pal; let a = p[(i + slot) % p.length]!, b = p[(i * 2 + slot + 1) % p.length]!; if (a === b) b = p[(i + slot + 1) % p.length]!; if (k === 'dolphin') { a = big ? [0.05, 0.1, 0.19] : [0.09, 0.2, 0.34]; b = big ? [0.4, 0.5, 0.58] : [0.78, 0.86, 0.9]; } if (k === 'flyer') { a = [0.04, 0.42, 0.8]; b = p[i % 3 === 0 ? 0 : i % 3 === 1 ? 2 % p.length : 1]!; } A.set(a, i * 3); B.set(b, i * 3);
        this.acts.push({ k, i, x: 0, y: 0, z: 0, hd: rnd() * 6.283, v: 0, r: 0, ph: rnd() * 6.283, a: (slot * 2.39996) % 6.283, n: i, big, on: false, born: 0, h: 0, air: 0, vy: 0 }); if (k !== 'drone' && k !== 'flyer') slot++; }
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 3)); g.setAttribute('iP', P); }
    const nf = Math.max(2, cut(c.flock ?? 0)), N = nf * 5, g = bird().clone(); this.aF = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aF.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aF', this.aF); this.birds = new THREE.InstancedMesh(g, birdM(), N); this.birds.frustumCulled = false; this.birds.layers.set(LAYER.WORLD); this.group.add(this.birds);
    this.flocks = Array.from({ length: nf }, (_, i) => ({ x: 0, z: 0, h: i % 2 ? rr(8, 17) : rr(26, 44), a: (i / nf) * 6.283 + 0.4, w: (i % 2 ? 1 : -1) * rr(0.8, 1.2), r: i % 2 ? rr(20, 34) : rr(42, 70), hd: 0 })); this.fresh = true;
  }
  private wipe() { for (const m of this.mesh.values()) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.mesh.clear(); this.iP.clear(); this.acts.length = 0; if (this.birds) { this.birds.removeFromParent(); this.birds.geometry.dispose(); this.birds.dispose(); this.birds = null; } }
  /** 画质换档后按新的数量重排 */
  rebuild() { this.night = -1; }
  dispose() { this.wipe(); this.group.removeFromParent(); }
  private blocked(x: number, z: number, m: number) { for (const i of this.isl) if (Math.hypot(x - i.x, z - i.z) < i.r * 0.95 + m) return i; return null; }
  /** 进场：绕镜头按黄金角分片，避开岛；first 时远近都有，之后只从远处来 */
  private place(a: Act, cx: number, cz: number, first: boolean) { const s = SPEC[a.k]; for (let t = 0; t < 8; t++) { const an = first && !t ? (a.i < 2 && a.k !== 'dolphin' ? Math.atan2(this.f.z, this.f.x) + (a.i ? 0.34 : -0.3) + (a.a % 0.3) - 0.15 : a.a) : a.a + rs() * 2.6, r = first ? s.r0 + (s.r1 - s.r0) * ((a.n * 0.618 + 0.18) % 1) : s.r1 * rr(0.85, 1); a.x = cx + Math.cos(an) * r; a.z = cz + Math.sin(an) * r; a.r = r; if (a.k === 'balloon' || !this.blocked(a.x, a.z, 14)) break; } a.hd = a.a + (a.i % 2 ? 1.75 : -1.75); a.h = a.k === 'balloon' ? 34 + ((a.n * 0.618) % 1) * 62 : 0; a.born = first ? 9 : 0; }
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private f = new THREE.Vector3();
  private put(a: Act, y: number, pitch: number, roll: number, k: number, bend = 0, lit = 1, flut = 1) { const m = this.mesh.get(a.k)!; m.setMatrixAt(a.i, this.M.compose(this.p.set(a.x, y, a.z), this.Q.setFromEuler(this.E.set(pitch, a.hd, roll, 'YXZ')), this.s.setScalar(Math.max(0.001, k)))); this.iP.get(a.k)!.setXYZW(a.i, a.ph, bend, lit, flut); }
  update(fi: FrameInfo, kit: Kit) {
    const cam = fi.camera, cx = cam.position.x, cz = cam.position.z, night = U.uNight.value > 0.55 ? 1 : U.uNight.value < 0.4 ? 0 : Math.max(0, this.night); if (!this.look || !this.id) return; if (night !== this.night) this.build(night); if (!this.cast) return;
    const under = U.uUnder.value > 0.5; this.group.visible = this.enabled && !under; if (!this.group.visible) return; const dt = Math.min(0.1, Math.max(0, fi.dt)), t = fi.t, first = this.fresh; this.fresh = false; cam.getWorldDirection(this.f); if (first && Math.abs(this.f.y) > 0.95) this.f.z = 1;
    const h = (x: number, z: number) => kit.h0(x, z), C0 = (x: number, y: number, z: number, S: number): C => ({ x, y, z, sea: y, under: false, v: S, S, to: this.p.clone(), hasTo: false, dir: new THREE.Vector3(), col: null, id: '' });
    for (const a of this.acts) {
      if (a.k === 'drone' || a.k === 'flyer') continue; if (first) this.place(a, cx, cz, true); const S = SPEC[a.k], dx = a.x - cx, dz = a.z - cz, d = Math.hypot(dx, dz); if (d > S.r1 * 1.3 + 30) this.place(a, cx, cz, false); a.born += dt; const k = Math.min(1, a.born / 2.5);
      const go = (v: number, turn: number) => { a.x += Math.sin(a.hd) * v * dt; a.z += Math.cos(a.hd) * v * dt; const b = this.blocked(a.x + Math.sin(a.hd) * v * 4, a.z + Math.cos(a.hd) * v * 4, 12); let to = 0; if (b) { const ax = Math.atan2(a.x - b.x, a.z - b.z); to = Math.sin(ax - a.hd) * 0.9 || 0.5; } else if (a.k === 'dolphin' && !a.big) { const tx = cx + this.f.x * 42 - a.x, tz = cz + this.f.z * 42 - a.z, q = Math.hypot(tx, tz); if (q > 16) to = Math.sin(Math.atan2(tx, tz) - a.hd) * 0.55 || 0.3; if (d < 16) to = Math.sin(Math.atan2(dx, dz) - a.hd) * 1.2; } else if (d > S.r1) to = Math.sin(Math.atan2(-dx, -dz) - a.hd) * 0.25; else if (d < S.r0 && d > 1) to = Math.sin(Math.atan2(dx, dz) - a.hd) * 0.6; a.hd += (to + turn) * dt; };
      switch (a.k) {
        case 'sail': { go(3.4, 0.03 * Math.sin(t * 0.1 + a.ph)); const y = h(a.x, a.z), f1 = h(a.x + Math.sin(a.hd) * 4, a.z + Math.cos(a.hd) * 4); this.put(a, y + 0.1, Math.atan2(y - f1, 4) * 0.7, 0.13 + 0.05 * Math.sin(t * 0.7 + a.ph), k); if (d < 130 && rnd() < dt * 3) kit.dripRing(a.x - Math.sin(a.hd) * 5, y, a.z - Math.cos(a.hd) * 5, 1.2, 0); break; }
        case 'balloon': { a.x += U.uWind.value.x * 0.16 * dt + 0.5 * dt; a.z += U.uWind.value.y * 0.16 * dt; a.hd += 0.05 * dt; this.put(a, a.h + 3.5 * Math.sin(t * 0.13 + a.ph) + 4, 0.025 * Math.sin(t * 0.4 + a.ph), 0.03 * Math.sin(t * 0.33 + a.ph * 2), k * 1.15, 0, 0.7 + 0.3 * Math.sin(t * 1.1 + a.ph)); break; }
        case 'kite': { const jump = a.on; if (!jump && rnd() < dt * 0.14) { a.on = true; a.air = 0; a.vy = rr(6.5, 9); splash(kit, C0(a.x, h(a.x, a.z), a.z, 1), 0.9); } go(jump ? 9 : 10.5, 0.12 * Math.sin(t * 0.5 + a.ph)); const y = h(a.x, a.z); if (jump) { a.vy -= 7.5 * dt; a.air += a.vy * dt; if (a.air < 0) { a.on = false; a.air = 0; splash(kit, C0(a.x, y, a.z, 1), 1.2); } } const lean = 0.1 * Math.sin(t * 0.8 + a.ph); this.put(a, y + a.air, jump ? -0.25 : 0, lean, k * 1.15); if (!jump && d < 110 && rnd() < dt * 22) kit.emit(1, { x: a.x, y: y + 0.15, z: a.z, tex: 2, c0: [0.95, 0.98, 1], a: 0.7, ero: 0.9, g: 6, drag: 0.6, s0: 0.25, s1: 0.9, life: 0.55, fout: 0.2, vx: -Math.sin(a.hd) * 1.5 + rs(), vy: rr(1.5, 3), vz: -Math.cos(a.hd) * 1.5 + rs(), rot: rnd() * 6, sea: 1 }, undefined, true); break; }
        case 'party': { go(1.7, 0.02 * Math.sin(t * 0.07 + a.ph)); const y = h(a.x, a.z); this.put(a, y + 0.15, 0.02 * Math.sin(t * 0.6 + a.ph), 0.03 * Math.sin(t * 0.8 + a.ph), k, 0, 1, 0); break; }
        case 'dolphin': { if (a.big) { this.whale(a, t, dt, k, h, go, C0, kit); break; }
          const lead = this.acts.find((q) => q.k === 'dolphin' && !q.big)!; if (a === lead) go(5.4, 0.09 * Math.sin(t * 0.2 + a.ph)); else { const o = a.n, sx = Math.cos(lead.hd), sz = -Math.sin(lead.hd), q = (o % 2 ? 1 : -1) * Math.ceil(o / 2) * 1.7; a.hd = lead.hd; a.x = lead.x + sx * q - Math.sin(lead.hd) * Math.ceil(o / 2) * 1.5; a.z = lead.z + sz * q - Math.cos(lead.hd) * Math.ceil(o / 2) * 1.5; a.born = lead.born; }
          const per = 3.1, u = ((t + a.n * 0.33) / per) % 1, y0 = h(a.x, a.z), fly = u < 0.42, w = u / 0.42, y = fly ? Math.sin(w * Math.PI) * 1.55 - 0.35 : -0.5 - 0.6 * Math.sin(((u - 0.42) / 0.58) * Math.PI), pit = fly ? -Math.cos(w * Math.PI) * 0.75 : 0.2 * Math.sin(((u - 0.42) / 0.58) * 6.28); const air = y > 0; if (air !== a.on) { a.on = air; splash(kit, C0(a.x, y0, a.z, 1), air ? 0.5 : 0.95); } this.put(a, y0 + y, pit, 0, k, fly ? 0.13 : 0, 0, 0); break; }
      }
    }
    this.flyers(cam, dt, t, h, C0, kit); this.drones(cx, cz, t, dt, first); { const q = Math.hypot(this.f.x, this.f.z) || 1; this.flock(cx, cz, this.f.x / q, this.f.z / q, t, dt, first); }
    if (this.cast.meteor && (this.tMet -= dt * this.cast.meteor) < 0) { this.tMet = rr(5, 11); const a = Math.atan2(this.f.x, this.f.z) + rs() * 0.75, R = 260, x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R, y = rr(75, 135), q = rs() < 0 ? -1 : 1, pts: number[] = []; for (let i = 0; i < 7; i++) { const u = i / 6; pts.push(x + Math.cos(a) * q * u * 85, y - u * 34, z - Math.sin(a) * q * u * 85, 0.05 + 0.95 * u); } kit.ribbon({ tex: -1, w: 0.75, c: this.cast.pal[Math.floor(rnd() * this.cast.pal.length)]!, core: [3, 3, 3], occl: 0, life: 0.95, grow: 0.5, tail: 0.3, prof: 2, fin: 0, fout: 0.55 }, pts); }
    for (const [k, m] of this.mesh) { m.instanceMatrix.needsUpdate = true; this.iP.get(k)!.needsUpdate = true; }
  }
  /** 鲸：换气时背脊滚出水面、喷一口，末了竖起尾鳍 */
  private whale(a: Act, t: number, dt: number, k: number, h: (x: number, z: number) => number, go: (v: number, turn: number) => void, C0: (x: number, y: number, z: number, S: number) => C, kit: Kit) {
    if (a.r < 100) a.r = 130; go(2.6, 0.03); const L = 6.2, u = ((t * 0.042 + a.ph) % 1 + 1) % 1, y0 = h(a.x, a.z), roll = u < 0.5 ? Math.sin(u * Math.PI * 6) : 0, dive = u > 0.5 ? Math.min(1, (u - 0.5) * 6) : 0, y = y0 + (u < 0.5 ? -0.55 + roll * 0.7 : -0.3 - dive * 13), pit = u < 0.5 ? -Math.cos(u * Math.PI * 6) * 0.13 : dive * 1.15;
    const blow = u < 0.5 && roll > 0.9; if (blow && !a.on) { const n = new THREE.Vector3(a.x + Math.sin(a.hd) * L * 0.75, y0 + 0.6, a.z + Math.cos(a.hd) * L * 0.75); this.fx().play('spout', n, { v: 1.7 }); } a.on = blow; if (u > 0.68 && u < 0.7 && a.air === 0) { a.air = 1; splash(kit, C0(a.x - Math.sin(a.hd) * L, y0, a.z - Math.cos(a.hd) * L, 3), 2.2); } if (u < 0.1) a.air = 0; void dt;
    this.put(a, y, pit, 0, k * L, 0.05, 0, 0);
  }
  /** 飞鱼：隔几秒从镜头前面的水里一窝蜂掠出来 */
  private flyers(cam: THREE.Camera, dt: number, t: number, h: (x: number, z: number) => number, C0: (x: number, y: number, z: number, S: number) => C, kit: Kit) {
    if (!this.mesh.has('flyer')) return; this.tFly -= dt; if (this.tFly < 0) { this.tFly = rr(4.5, 8); const a = Math.atan2(this.f.x, this.f.z) + (rnd() < 0.5 ? 1 : -1) * rr(0.3, 0.55), d = rr(22, 34), /* 让开画面正中：船在那儿 */ x = cam.position.x + Math.sin(a) * d, z = cam.position.z + Math.cos(a) * d, side = rnd() < 0.5 ? 1 : -1; if (!this.blocked(x, z, 6)) for (const q of this.acts) if (q.k === 'flyer') { q.hd = a + side * (1.5 + rs() * 0.12); q.x = x - Math.sin(q.hd) * 7 + rs() * 2.6; q.z = z - Math.cos(q.hd) * 7 + rs() * 2.6; q.v = rr(7.5, 9.5); q.vy = rr(2.4, 3.4); q.air = -rnd() * 0.9 - 0.01; q.on = false; q.y = 0; q.born = 1; } }
    for (const q of this.acts) { if (q.k !== 'flyer') continue; if (!q.born) { this.put(q, -50, 0, 0, 0.001); continue; } q.air += dt; if (q.air < 0) { this.put(q, -50, 0, 0, 0.001); continue; } const y0 = h(q.x, q.z); if (!q.on) { q.on = true; q.y = 0; if (q.i % 2 === 0) splash(kit, C0(q.x, y0, q.z, 1), 0.22); else kit.dripRing(q.x, y0, q.z, 0.4, 0); } q.vy -= (q.vy > 0 ? 3.4 : 1.7) * dt; q.y += q.vy * dt; q.x += Math.sin(q.hd) * q.v * dt; q.z += Math.cos(q.hd) * q.v * dt; q.hd += 0.1 * Math.sin(t * 2 + q.ph) * dt; if (q.y < 0) { q.born = 0; if (q.i % 2) splash(kit, C0(q.x, y0, q.z, 1), 0.2); else kit.dripRing(q.x, y0, q.z, 0.5, 0); } this.put(q, y0 + q.y, -q.vy * 0.09, 0.12 * Math.sin(t * 5 + q.ph), 1.7, 0, 1, 1); }
  }
  /** 灯阵：每十六秒换一个图形，正对镜头 */
  private drones(cx: number, cz: number, t: number, dt: number, first: boolean) {
    if (!this.mesh.has('drone')) return; this.tShape += dt; if (this.tShape > 16) { this.tShape = 0; this.shape = (this.shape + 1) % SHAPES.length; } if (first) this.fA = Math.atan2(this.f.x, this.f.z) - 0.2; const fA = this.fA, bx = cx + Math.sin(fA) * 185, bz = cz + Math.cos(fA) * 185, f = SHAPES[this.shape]!, q = first ? 1 : 1 - Math.exp(-dt * 1.7), N = 56;
    for (const a of this.acts) { if (a.k !== 'drone') continue; const [u, v] = f(a.i / N, a.i), tx = bx + Math.cos(fA) * u * 34, tz = bz - Math.sin(fA) * u * 34, ty = 66 + v * 32; a.x += (tx - a.x) * q; a.z += (tz - a.z) * q; a.y += (ty + 0.6 * Math.sin(t * 1.3 + a.ph) - a.y) * q; this.put(a, a.y, 0, 0, 0.62, 0, 0.75 + 0.45 * U.uBeat.value.x, 0); }
  }
  /** 鸟：五只一群排成人字，低的近、高的远，绕着圈走 */
  private flock(cx: number, cz: number, dx: number, dz: number, t: number, dt: number, first: boolean) {
    const m = this.birds; if (!m) return; const F = this.flocks; for (let j = 0; j < F.length; j++) { const f = F[j]!, ah = j % 2 ? 48 : 105, tx = cx + dx * ah, tz = cz + dz * ah; if (first) { f.x = tx; f.z = tz; } f.x += (tx - f.x) * Math.min(1, dt * 0.35); f.z += (tz - f.z) * Math.min(1, dt * 0.35); f.a += (f.w * 7.5 * dt) / f.r; const s = Math.sign(f.w), wob = 1 + 0.16 * Math.sin(t * 0.21 + j), x = f.x + Math.cos(f.a) * f.r * wob, z = f.z + Math.sin(f.a) * f.r * wob, hd = Math.atan2(-Math.sin(f.a) * s, Math.cos(f.a) * s), y = f.h + 2 * Math.sin(t * 0.3 + j * 2);
      for (let i = 0; i < 5; i++) { const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, ox = Math.cos(hd) * row * sd * 2.2 - Math.sin(hd) * row * 2 + 0.6 * Math.sin(t * 0.6 + i * 3 + j), oz = -Math.sin(hd) * row * sd * 2.2 - Math.cos(hd) * row * 2 + 0.6 * Math.cos(t * 0.5 + i * 2 + j), ph = t * (7 + (i % 3)) + i * 1.7 + j, gl = 0.5 + 0.5 * Math.sin(t * 0.45 + i * 1.1 + j * 2); this.aF!.setXYZW(j * 5 + i, ph, 0.12 + 0.88 * Math.min(1, gl * 1.6), 0, 0); m.setMatrixAt(j * 5 + i, this.M.compose(this.p.set(x + ox, y + row * 0.3 + 0.5 * Math.sin(t * 0.9 + i * 2), z + oz), this.Q.setFromEuler(this.E.set(0.03 * Math.sin(t + i), hd + Math.PI, s * 0.16, 'YXZ')), this.s.setScalar(1.75))); } }
    m.instanceMatrix.needsUpdate = true; this.aF!.needsUpdate = true;
  }
}

// 场上物件：随浪起伏倾侧，出水时溅一圈，自带的灯进灯池，收场时沉下去。造型见 propkit。
import * as THREE from 'three';
import type { Engine, FrameInfo, LocalLight } from '../engine';
import { LAYER } from '../shared';
import type { C, Kit } from './kit';
import { arcPts, rnd, rr, rs } from './kit';
import { moldMat } from './mold';
import { GLOW, MODELS, type Model } from './propkit';
import { splash } from './water';
import { spirit } from './elem_c';
import { AQUA, CORAL, flat, glint, haze, HOT, ORI, PAL, PAPER, pop as sticker, seaSonic, sonic, SUN, TEX, VIO } from './style';

export interface PropView { object: THREE.Object3D; at: THREE.Vector3; v: number; /** 开火、震响、绽开等一次性动作 */ kick(): void; stop(): void }
const cache = new Map<string, Model>();
export const propModel = (k: string) => { let m = cache.get(k); if (!m) { m = (MODELS[k] ?? MODELS.buoy!)(); cache.set(k, m); } return m; };

class Prop implements PropView {
  object = new THREE.Group(); at = new THREE.Vector3(); v = 1; private part: THREE.Mesh | null = null; private t = 0; private dying = 0; private n = 0; private kt = 9; dead = false; private yaw = rnd() * 6.283; private tilt = [0, 0]; private seen = false; private M: Model | null = null;
  private lamp: LocalLight | null = null; private lk = 0;
  constructor(readonly kind: string, private kit: () => Kit, private engine: Engine) {
    const scene = engine.scene, G = GLOW[kind]; if (G) { this.lamp = engine.lights.add({ x: 0, y: -99, z: 0, r: G.r, col: G.c, k: 0, beat: 1, prio: 1.4 }); this.lk = G.k; }
    if (kind !== 'spirit') { const M = (this.M = propModel(kind)); const b = new THREE.Mesh(M.body, moldMat()); b.castShadow = true; this.object.add(b); if (M.part) { const p = (this.part = new THREE.Mesh(M.part, moldMat())); p.castShadow = true; p.position.set(...M.pivot!); this.object.add(p); } this.object.traverse((o) => o.layers.set(LAYER.WORLD)); if (kind === 'cannon' || kind === 'totem') this.yaw = 0.5; }
    this.object.visible = false; scene.add(this.object);
  }
  /** 一次性动作：炮「啵」一声吐出音波环，气喇叭三向鸣笛，音箱鼓出一道低音 */
  kick() {
    this.kt = 0; const k = this.kit(), a = this.at, o = this.object, S = 0.9 + 0.2 * this.v;
    if (this.kind === 'cannon') { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion), x = o.position.x + d.x * 0.9, y = o.position.y + 0.95, z = o.position.z + d.z * 0.9; for (let i = 0; i < 3; i++) k.decal({ x: x + d.x * i * 0.35, y: y + d.y * i * 0.35, z: z + d.z * i * 0.35, sea: false, n: [d.x, d.y, d.z], map: 6, rep: 12, t0: i * 0.05, r0: 0.15, r1: 0.5 + i * 0.22, ease: 0.3, w0: 0.16, w1: 0.05, life: 0.4, glow: 1, occl: 1, c: [CORAL, SUN, AQUA][i]!, core: PAPER, fin: 0, fout: 0.45 }); k.emit(7, { tex: TEX.puff, c0: [0.95, 0.95, 1], a: 0.6, ero: 0.8, drag: 3, life: 0.8, g: -0.3, s0: 0.1, s1: 0.45, fout: 0.1 }, (q) => { q.x = x; q.y = y; q.z = z; const v = rr(1, 5); q.vx = d.x * v + rs() * 0.6; q.vy = rs() * 0.6; q.vz = d.z * v + rs() * 0.6; q.rot = rnd() * 6; }); return; }
    if (this.kind === 'mine') { for (let i = 0; i < 3; i++) { const an = (i / 3) * 6.283 + 0.3 - o.rotation.y, nx = Math.cos(an), nz = Math.sin(an); for (let j = 0; j < 3; j++) k.decal({ x: a.x + nx * (0.6 + j * 0.35), y: o.position.y + 0.85, z: a.z + nz * (0.6 + j * 0.35), sea: false, n: [nx, 0, nz], map: 6, rep: 10, t0: j * 0.06, r0: 0.1, r1: 0.45 + j * 0.25, ease: 0.3, w0: 0.14, w1: 0.05, life: 0.4, glow: 1, occl: 1, c: [SUN, CORAL, PAPER][j]!, core: PAPER, fin: 0, fout: 0.45 }); } sticker(k, TEX.bang, a.x, a.y + 1.6, a.z, 0.45, CORAL, { life: 0.6 }); return; }
    if (this.kind === 'totem') { for (let i = 0; i < 3; i++) sonic(k, a.x, o.position.y + 0.9 * S, a.z, 0.6, 1.9 + i * 0.6, [HOT, SUN, AQUA][i]!, { t0: i * 0.07 }, 24); return; }
    glint(k, a.x, a.y + 0.6, a.z, 0.7, [1.6, 1.6, 1.4]); sonic(k, a.x, a.y + 0.5, a.z, 0.3, 1.3, AQUA, {}, 16);
  }
  free() { this.dead = true; this.object.removeFromParent(); if (this.lamp) this.engine.lights.remove(this.lamp); this.lamp = null; }
  stop() { if (!this.dying) this.dying = 1e-6; }
  step(dt: number) {
    const k = this.kit(), a = this.at, o = this.object, h = k.h0(a.x, a.z), off = Math.abs(a.y - h) < 1.5 ? 0 : a.y - h, S = this.kind === 'icefield' ? Math.max(1, this.v) : 0.75 + 0.35 * Math.min(2, Math.max(0.2, this.v)), M = this.M, R = (M?.size ?? 0.5) * S; this.t += dt; this.kt += dt;
    const c = (): C => ({ x: a.x, y: h, z: a.z, sea: h, under: false, v: 1, S: 1, to: a, hasTo: false, dir: new THREE.Vector3(), col: null, id: '' });
    if (!this.seen) { this.seen = true; if (this.kind !== 'spirit' && !off) splash(k, c(), 0.35 + R * 0.5); if (this.kind === 'icefield') k.sea.ice?.(a.x, a.z, R, 0.9); if (this.kind === 'spirit') spirit.mark(k, { ...c(), y: h + 0.8, S: 0.8 }); }
    if (this.dying) { this.dying += dt; if (this.dying > 0.7) { this.free(); k.dripRing(a.x, h, a.z, R * 0.5, 0); return; } }
    const g = Math.min(1, this.t / 0.55), pop = 1 - Math.pow(1 - g, 3) * Math.cos(g * 7), out = this.dying ? 1 - (this.dying / 0.7) ** 2 : 1, e = Math.max(0.25, R * 0.7);
    const tx = (k.h0(a.x + e, a.z) - k.h0(a.x - e, a.z)) / (2 * e), tz = (k.h0(a.x, a.z + e) - k.h0(a.x, a.z - e)) / (2 * e), q = Math.min(1, dt * 5); this.tilt[0]! += (tx - this.tilt[0]!) * q; this.tilt[1]! += (tz - this.tilt[1]!) * q; const wob = Math.sin(this.t * 2.1 + this.yaw) * 0.05;
    o.visible = true; o.position.set(a.x, h + off - (this.dying ? (1 - out) * R * 1.4 : (1 - pop) * R * 0.8) + (this.kind === 'anchor' ? 0 : 0.02), a.z); o.rotation.set(this.tilt[1]! * 0.8 + wob, this.yaw + (this.kind === 'cannon' || this.kind === 'totem' ? 0 : this.t * 0.08), -this.tilt[0]! * 0.8 + wob * 0.7, 'YXZ'); o.scale.setScalar(S * Math.max(0.02, pop) * Math.max(0.05, out));
    if (this.lamp) { this.lamp.x = a.x; this.lamp.z = a.z; this.lamp.y = o.position.y + GLOW[this.kind]!.y * S; this.lamp.k = this.lk * out * Math.min(1, this.t * 2) * (1 + 1.5 * Math.exp(-this.kt * 5)); }
    const p = this.part; if (p) { if (this.kind === 'autoreel') p.rotation.x += dt * (1.6 + 5 * Math.exp(-this.kt * 1.5)); else if (this.kind === 'cannon') { const r = Math.exp(-this.kt * 6) * Math.min(1, this.kt * 40); p.position.z = r * 0.22; p.rotation.x = 0.16 + r * 0.3 + Math.sin(this.t * 0.9) * 0.03; } }
    const beat = (sec: number) => { const n = Math.floor(this.t / sec); if (n > this.n) { this.n = n; return true; } return false; }; if (this.dying) return;
    switch (this.kind) {
      case 'sonar': if (beat(1.7)) { this.kt = 0; for (let i = 0; i < 3; i++) k.decal({ x: a.x, y: h, z: a.z, t0: i * 0.16, map: 6, rep: 28 + i * 8, r0: 0.4, r1: (4.6 - i * 0.7) * S, w0: 0.3, w1: 0.08, life: 1.5, ease: 0.75, glow: 1, occl: 0.9, c: i % 2 ? VIO : AQUA, core: PAPER, a: 0.9, fout: 0.3, spin: i % 2 ? -0.3 : 0.3 }); } break;
      case 'autoreel': if (beat(1.1)) k.ribbon({ tex: -1, w: 0.035, c: HOT, core: [1.7, 1.2, 1.5], occl: 0.6, life: 0.9, grow: 0.5, prof: 1, mode: 1, amp: 0.06, waves: 5, speed: 40, a: 0.9 }, arcPts(a.x, h + 1.8 * S, a.z, 0.5 * S, rnd() * 6, rnd() * 6 + 3, 9)); break;
      case 'mine': if (beat(1.2)) k.decal({ x: a.x, y: h, z: a.z, map: 6, rep: 16, r0: R * 1.1, r1: R * 2.1, w0: 0.16, w1: 0.05, life: 0.9, ease: 0.5, glow: 1, occl: 0.9, c: SUN, core: PAPER, a: 0.8, fin: 0, fout: 0.3 }); break;
      case 'lantern': if (beat(0.35)) { haze(k, a.x, h + 0.25 * S, a.z, R * 2.2, [0.35, 0.12, 0.7], 0.3, 1.1); if (this.n % 3 === 0) k.emit(1, { x: a.x + rs() * 0.4, y: h - 0.2 * S, z: a.z + rs() * 0.4, tex: TEX.bead, glow: 1, occl: 0.4, c0: this.n % 2 ? [0.2, 1.2, 1.4] : [1.4, 0.3, 0.9], s0: 0.035, s1: 0.02, g: -0.5, turb: 0.2, life: 1.8, fin: 0.1, fout: 0.6 }, undefined, true); } break;
      case 'totem': if (beat(0.5)) { seaSonic(k, c(), 0.6 * S, 2.1 * S, [HOT, AQUA, SUN][this.n % 3]!, { life: 0.9, a: 0.85 }, 22); if (this.n % 2) sticker(k, this.n % 4 === 1 ? TEX.note : TEX.notes2, a.x + rs() * 0.7, h + rr(1.4, 2.2) * S, a.z + rs() * 0.5, 0.2, [HOT, SUN, AQUA, VIO][this.n % 4]!, { life: 1, vy: 0.8 }); } break;
      case 'icefield': if (beat(0.8)) { k.sea.ice?.(a.x, a.z, R, 0.9); k.emit(2, { x: a.x, y: h + 0.15, z: a.z, tex: TEX.puff, c0: [0.75, 0.9, 1], a: 0.16, s0: R * 0.2, s1: R * 0.6, life: 2.2, fin: 0.3, fout: 0.4 }, (q2) => { q2.x += rs() * R * 0.7; q2.z += rs() * R * 0.7; q2.rot = rnd() * 6; q2.vx = rs() * 0.3; }); } break;
      case 'ice': if (beat(0.9)) glint(k, a.x + rs() * 0.3, h + 0.4, a.z + rs() * 0.3, 0.3, [0.8, 1.1, 1.3], 0, 0.4); break;
      case 'spirit': if (beat(0.22)) { const an = rnd() * 6.283, r = 0.55 + 0.5 * rnd(), y = h + 0.7 + off + rs() * 0.35; k.emit(1, { x: a.x + Math.cos(an) * r, y, z: a.z + Math.sin(an) * r, cx: -Math.cos(an) * r, cz: -Math.sin(an) * r, swirl: 2.4, tex: TEX.echo, ori: ORI.vel, glow: 1, occl: 0.9, c0: flat([PAL.spirit!.a, PAL.spirit!.b, PAL.spirit!.d][this.n % 3]!), s0: 0.16, s1: 0.24, asp: 0.62, life: 1.5, fin: 0.2, fout: 0.65 }, undefined, true); if (this.n % 3 === 0) haze(k, a.x, h + 0.75 + off, a.z, 1, [0.2, 0.08, 0.45], 0.4, 1); } break;
      case 'net': if (beat(1.3)) k.dripRing(a.x + rs() * R, h, a.z + rs() * R, 0.2, 0); break; default: if (beat(2.4)) k.decal({ x: a.x, y: h, z: a.z, map: 3, r0: R * 0.5, r1: R * 1.7, w0: 0.05, w1: 0.12, life: 1.5, a: 0.22, rep: 1 });
    }
  }
}
export function createProps(engine: Engine, kit: () => Kit) {
  const list: Prop[] = [];
  return {
    create(kind: string): PropView { const p = new Prop(kind, kit, engine); list.push(p); return p; },
    update(f: FrameInfo, _now: number) { const dt = Math.min(0.05, Math.max(0, f.dt)); for (let i = list.length - 1; i >= 0; i--) { const p = list[i]!; p.step(dt); if (p.dead) list.splice(i, 1); } },
    clear() { for (const p of list) p.free(); list.length = 0; }, dispose() { this.clear(); for (const m of cache.values()) { m.body.dispose(); m.part?.dispose(); } cache.clear(); },
  };
}

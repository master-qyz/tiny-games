// 阿浪不钓鱼的时候在干什么：坐在船头晃脚、站着守、空手站着、跳上船、倒挂、欢呼、伸手。照 show.actors.hero 摆。
// 还是那副骨架：这里只给「胯在哪、脚在哪、手往哪伸、竿多高」，关节怎么弯由 src/render/boat/rider.ts 自己算。
// 数都按十七岁的身量写，站的那一点是原点、脸朝 -z；五岁的由 who/hero.ts 照同一个原点缩下去。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { AnglerRig } from '../src/render/api';
import type { Kid } from './who/hero';

/** 胯、左脚、右脚（米） */
const SPOTS = ['hx', 'hy', 'hz', 'ax', 'ay', 'az', 'bx', 'by', 'bz'] as const;
/** 站着、两手垂着。键名跟 rider.ts 的一样：hp 骨盆往后仰，sp 胸口往后仰，hyaw sy 往左拧，rp ry 竿多高、偏哪边，g* 握把离两肩正中多远，l* r* 手离各自的肩膀多远，lw rw 手离开竿几成，st 竿插在架上几成，ku 膝盖往上顶 */
const STAND: Record<string, number> = {
  hx: 0, hy: 0.82, hz: 0, ax: -0.13, ay: 0, az: -0.05, bx: 0.14, by: 0, bz: 0.06, hp: 0, hyaw: -0.1, hr: 0, sp: -0.02, sy: 0.04, sr: 0, kp: 0, ky: 0, kr: 0, fLa: 0.28, fRa: -0.38, tp: 0, gx: 0.24, gy: -0.33, gz: -0.14, rp: 1.16, ry: -0.06, ro: 0, rs: 0.37, ls: 0.74, sm: 0, lw: 1, lx: -0.09, ly: -0.47, lz: -0.07, rw: 0, rx: 0.09, rY: -0.47, rz: -0.07, cr: 0, kn: 0, ku: 0.12, st: 0, sole: 0.08, lookK: 0.9, tilt: 0,
};
type Pose = typeof STAND; const KEYS = Object.keys(STAND);
/** 倒挂的时候人离船板多远：船底朝天，人掉在它下头 */
const FALL = 1.55;

/** 怎么摆。act、age、k 照分镜机给的；rod 竿在不在手里；rack 有没有架子能插竿；hold 右手里拿着东西（鱼、串串） */
export interface Ask { act: string; age: number; k: number; talk: number; kid: boolean; rod: boolean; rack: boolean; hold: boolean }

export class Mime {
  /** 这套架势盖住平时那套几成 */ w = 0;
  private c: Pose = { ...STAND }; private t: Pose = { ...STAND }; private clk = 0; private was = ''; private keep: Record<string, number> = {}; private hip = new THREE.Vector3(); private footL = new THREE.Vector3(); private footR = new THREE.Vector3(); private sole = 0; private look = 0;
  reset() { this.w = 0; this.was = ''; }
  /** 照 a 摆。o 是他踩着（坐着）的那一点，船身坐标；turn 他朝哪（对船头的夹角）；cut 为真时不慢慢过渡，直接就是这个样子 */
  run(G: AnglerRig, a: Ask | null, o: THREE.Vector3, turn: number, cut: boolean, dt: number, kid: Kid) {
    this.clk += dt; if (!a && this.w < 0.01) { this.w = 0; this.was = ''; return; } this.w = a ? (cut ? 1 : damp(this.w, 1, 11, dt)) : damp(this.w, 0, 9, dt); if (!a && cut) this.w = 0; if (this.w <= 0) { G.tilt = 0; return; }
    const c = this.c, t = this.t; if (a) { Object.assign(t, STAND); this.want(a, t); const fresh = cut || !this.was, r = a.act === 'hop' || a.act === 'tumble' ? 18 : 10; for (const k of KEYS) c[k] = fresh ? t[k]! : damp(c[k]!, t[k]!, r, dt); this.was = a.act; }
    // 平时那套先记下来，摆好这一套再往中间兑
    const p = G.p, K = this.keep, w = this.w; for (const k in p) K[k] = p[k]!; this.hip.copy(G.hip); this.footL.copy(G.footL); this.footR.copy(G.footR); this.sole = G.sole; this.look = G.lookK;
    if (a?.act === 'tumble') { const u = smooth(0.05, 0.9, a.age); o.x -= 0.6 * u; o.y += FALL * u; o.z += -0.9 + 0.45 * u; } // 先从船头上，再掉到扣着的船底下
    const cs = Math.cos(turn), sn = Math.sin(turn), put = (v: THREE.Vector3, x: number, y: number, z: number) => v.set(o.x + cs * x + sn * z, o.y + y, o.z - sn * x + cs * z); put(G.hip, c.hx!, c.hy!, c.hz!); put(G.footL, c.ax!, c.ay!, c.az!); put(G.footR, c.bx!, c.by!, c.bz!);
    for (const k in p) if (k in c) p[k] = c[k]!; if (a?.kid) kid.shrink(G, o); G.grabL = G.grabR = 0; G.whip *= 1 - w; G.tilt = c.tilt! * w; G.sole = lerp(this.sole, c.sole!, w); G.lookK = lerp(this.look, c.lookK!, w);
    if (w < 1) { for (const k in p) p[k] = lerp(K[k]!, p[k]!, w); G.hip.lerpVectors(this.hip, G.hip, w); G.footL.lerpVectors(this.footL, G.footL, w); G.footR.lerpVectors(this.footR, G.footR, w); }
  }
  private want(a: Ask, t: Pose) {
    const q = this.clk, br = Math.sin(q * 1.9), set = (o: Partial<Record<string, number>>) => Object.assign(t, o); t.sp! += 0.012 * br; t.hy! += 0.004 * br; t.kp! += 0.05 * a.talk * Math.sin(q * 9);
    if (a.act === 'sit') { // 坐在沿上，两条腿垂下去一前一后地晃，两手抱着竖起来的竿
      const s = Math.sin(q * 3.1), r = Math.sin(q * 3.1 + 2.7); set({ hy: 0.13, hz: 0.04, ax: -0.13, ay: -0.44 + 0.05 * s, az: (a.kid ? -0.3 : -0.42) - 0.13 * s, bx: 0.13, by: -0.44 + 0.05 * r, bz: (a.kid ? -0.3 : -0.42) - 0.13 * r, hp: 0.06, sp: -0.1 + 0.015 * br, hyaw: 0, sy: -0.06, fLa: 0.12, fRa: -0.12, ku: 0.5, sole: 0.55, lookK: 0.8, gx: 0.06, gy: -0.2, gz: -0.3, rp: 1.28 + 0.02 * Math.sin(q * 1.3), ry: -0.08, ls: 0.62, kr: 0.05 * Math.sin(q * 1.55) });
      set(a.rod ? { lw: 0 } : { rw: 1, lx: -0.14, ly: -0.38, lz: 0.02, rx: 0.14, rY: -0.38, rz: 0.02 }); return;
    }
    if (a.act === 'watch') { // 守着：重心压在一条腿上，一手叉腰，竿放得低低的，漂垂在水跟前
      set({ hx: 0.05, hr: 0.05, hyaw: -0.26, sy: 0.14, sp: -0.07 + 0.015 * br, kp: -0.06, gx: 0.23, gy: -0.32, gz: -0.24, rp: 0.3 + 0.015 * Math.sin(q * 1.1), ry: -0.04, lx: -0.13, ly: -0.4, lz: 0.04, ax: -0.19, az: -0.14 }); if (!a.rod) set({ rw: 1 }); return;
    }
    if (a.act === 'hop') { // 蹬地、缩腿、伸脚落下去。位置归分镜机挪，这里只管身子
      const u = a.k > 0 ? clamp(a.k) : clamp(a.age / 0.7), air = Math.sin(Math.PI * smooth(0.05, 0.95, u)), land = smooth(0.72, 1, u); set({ hy: 0.8 - 0.14 * (1 - smooth(0, 0.16, u)) - 0.16 * land, hp: -0.2 * air, sp: -0.24 * air - 0.1 * land, ax: -0.14, ay: 0.34 * air * (1 - land), az: -0.3 * air - 0.05, bx: 0.14, by: 0.22 * air, bz: 0.26 * air * (1 - land) + 0.06, ku: 0.6, sole: 0.6 * air, lx: -0.44, ly: 0.1 + 0.18 * air, lz: -0.06, gx: 0.34, gy: -0.02 + 0.06 * air, gz: -0.16, rp: 1.3, ry: -0.3 }); if (!a.rod) set({ rw: 1, rx: 0.44, rY: 0.22, rz: 0 }); return;
    }
    if (a.act === 'tumble') { // 头朝下往下掉：船翻过来扣在上头，人在它底下，手脚乱划。竿死死攥着不放
      const u = smooth(0.05, 0.9, a.age), s = Math.sin(q * 11), r = Math.sin(q * 9.3 + 1); set({ tilt: 1, hp: 0.3 * u + 0.12 * r, sp: 0.24 * u - 0.1 * s, hr: 0.16 * s, sy: 0.24 * r, kp: 0.2, lookK: 0, sole: 0.8, ku: 0.45 });
      set({ ax: -0.24, ay: 0.1 + 0.16 * s * u, az: -0.22 - 0.16 * r * u, bx: 0.24, by: 0.16 - 0.16 * s * u, bz: 0.16 + 0.2 * r * u, lx: -0.36, ly: lerp(-0.1, 0.36, u) + 0.1 * r, lz: -0.12 + 0.14 * s, gx: 0.34, gy: lerp(-0.2, 0.24, u), gz: -0.16, rp: 1.05 + 0.25 * r * u, ry: -0.5 + 0.2 * s * u }); return;
    }
    // 下面这几样两手都要用：有架子就把竿插回架上；站在礁石上没地方插，右手还攥着它
    const grip = a.rod && !a.rack, free = (o: Partial<Record<string, number>>) => set({ ...o, rw: grip ? 0 : 1, st: a.rod && a.rack ? 1 : 0 });
    if (a.act === 'cheer') { const j = Math.abs(Math.sin(q * 5.4)), s = Math.sin(q * 5.4); free({ hy: 0.8 + 0.15 * j, ay: 0.13 * j, by: 0.13 * j, ax: -0.17, bx: 0.17, sole: 0.5 * j, hp: 0.05, sp: 0.16, kp: 0.16, hyaw: 0.1 * s, sy: 0.1 * s, lx: -0.25, ly: 0.42 + 0.05 * s, lz: -0.1, rx: 0.25, rY: 0.42 - 0.05 * s, rz: -0.1, lookK: 0.5, gx: 0.36, gy: 0.16 + 0.05 * s, gz: -0.14, rp: 1.35 + 0.1 * s, ry: -0.35 }); return; }
    if (a.act === 'reach') { free({ hy: 0.78, hz: -0.07, az: -0.27, bz: 0.2, hp: -0.1, sp: -0.24, sy: -0.3, lx: 0.04, ly: -0.06 + 0.015 * Math.sin(q * 3), lz: -0.52, rx: 0.16, rY: -0.42, rz: 0.1, lookK: 1 }); return; }
    free({}); if (a.hold) set({ rw: 1, rx: 0.06, rY: -0.2, rz: -0.34, sp: 0.02 }); // 剩下的是 look：空着手站着。在礁石上竿没处插，就单手竖着提着
  }
}

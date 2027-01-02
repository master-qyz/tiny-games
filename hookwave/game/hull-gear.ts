// 船上会换的东西：小马达换成大红的、两边的网兜；还有小时候那条旧木船，套在原来那条船的位置上。
// 都挂在船身底下，船怎么晃、怎么翻，它们自己跟着；换了画质船会重造一条，这里每帧认一遍，换过就再装一次。只读 show 和存档里的装备。
import * as THREE from 'three';
import { clamp } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import { hex } from '../src/render/boat/geo';
import { C, DET, Kit, MT, PL, PT, RB } from '../src/render/boat/kit';
import type { Gear } from './sea1';
import { Pen, paint } from './set-pen';
import { oldboatShell } from './things';

// ───── 大红马达 ─────
const motors = new Map<number, THREE.BufferGeometry>();
/** 比原来那台大三成，整个机头鲜红，拦腰一道白。舵柄还在老地方，动次够得着 */
function bigMotor(det: number): THREE.BufferGeometry {
  let g = motors.get(det); if (g) return g; const k = new Kit('redmotor', det), m = k.m, RED = hex('#E3121C'), S = 1.17; k.outboard(S, RED, { c2: hex('#F0222B'), leg: 0.66 });
  k.go(0, 0.33 * S, 0.21 * S, () => { m.use(PT(C.foam, 0.2)); m.grid(k.n(18, 12), 2, (u, v) => { const a = u * Math.PI * 2, q = (c: number) => Math.sign(c) * Math.pow(Math.abs(c), 0.78), y = 0.1 + 0.075 * v, e = v === 0 || v === 1 ? 1 : 1.03; return [q(Math.cos(a)) * 0.158 * 1.012 * e, y - 0.24, -q(Math.sin(a)) * 0.225 * 1.012 * e - (0.03 * (y - 0.05)) / 0.19 * 0.22]; }, { wrapU: true }); }, 0, 0, 0, S); // 白腰线：照着机头的轮廓箍上去一圈
  m.use(MT(C.steel, 0.35)); m.tube([[0, 0.12, 0.02], [0, 0.16, -0.12], [0, 0.17, -0.43]], 0.018, 7); m.use(RB(C.tar, 0.6)); m.pill([0, 0.17, -0.41], [0, 0.19, -0.6], 0.026, 8); m.bakeAO(0.045, 0.25); motors.set(det, (g = m.build())); return g;
}

// ───── 网兜 ─────
/** 绿网眼现算：一格一格的线，远了线细得只剩半个像素，就照比例一粒一粒地透，不糊成一整片 */
const MESH = /* glsl */ `if (int(vPt.x + 0.5) == 11) { float a_ = vPt.y / 240.0 * 34.0, b_ = vPt.z / 250.0 * 9.0; vec2 q_ = vec2(a_ + b_, a_ - b_) * 0.5, w_ = max(fwidth(q_), vec2(1e-4)), l_ = clamp((0.13 - abs(fract(q_) - 0.5)) / w_ + 0.5, 0.0, 1.0); l_ = mix(l_, vec2(0.3), smoothstep(0.35, 0.9, w_)); float c_ = 1.0 - (1.0 - l_.x) * (1.0 - l_.y); if (c_ < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))))) discard; }`;
/** 一只网兜：原点在船帮上的合页，往右伸出去。椭圆的铁圈，底下兜着一包网 */
function net(): THREE.BufferGeometry {
  const p = new Pen(41), cx = 0.84, rx = 0.66, rz = 0.84, at = (a: number, k = 1, y = 0): [number, number, number] => [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k]; p.ink('#c9d6de', 0, 0); { const n = 30, P = Array.from({ length: n + 1 }, (_, i) => at((i / n) * Math.PI * 2)); p.tube(P, P.map(() => 0.03), 6); }
  p.ink('#8fa0ac'); for (const s of [-1, 1]) { p.tube([[0, 0, s * 0.3], [0.1, 0.015, s * 0.3], at(Math.PI - s * 0.36)], [0.032, 0.03, 0.026], 6, { cap: true }); } p.tube([[0, 0, -0.38], [0, 0, 0.38]], [0.04, 0.04], 7, { cap: true }); p.ink('#1fae74', 11, 0);
  p.grid(24, 6, (u, v) => { const k = Math.cos(v * 1.38) * 0.985, a = u * Math.PI * 2, d = Math.sin(v * 1.38); return at(a, 0.2 + 0.8 * Math.sqrt(Math.max(0, k)) - 0.2 * v, -0.56 * d - 0.01); }, { m: (u, v) => { p.m[0] = 11; p.m[1] = Math.round(u * 240); p.m[2] = Math.round(v * 250); } }); return p.pack();
}
/** 合上时竖在船帮里，翻出去平伸着 */
const SHUT = 1.95, OPEN = 0.1;

/** 马达换上去那一刻 on 为真：船身要抖一下 */
export class Fittings {
  /** 大马达刚装上（只有那一帧为真） */ fired = false; private shell: THREE.Object3D | null = null; private lid: THREE.Object3D | null = null; private tail: THREE.Object3D | null = null; private tailT = 0;
  private nets: THREE.InstancedMesh | null = null; /** 左右两只各翻出来几成（弹簧），各还要等几秒 */ private flip = [{ x: 0, v: 0 }, { x: 0, v: 0 }]; private netT = -1; private had: Gear | null = null;
  private deck: THREE.Object3D | null = null; private mover: THREE.Mesh | null = null; private small: THREE.BufferGeometry | null = null; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private one = new THREE.Vector3(1, 1, 1); private v = new THREE.Vector3();
  constructor(private st: Stage) {}
  /** 老船的船壳：头一回用到才要 */
  private old() { if (this.shell) return this.shell; const o = oldboatShell(), box = new THREE.Object3D(); /* 多套一层不是 Group 的：船员那边认船身，是找船底下最后一个装着网格的 Group */ box.add(o); box.name = 'old'; this.st.boat.object.add(box); this.lid = o.getObjectByName('lid') ?? null; return (this.shell = box); }
  /** hull 脚下是哪条船；cut 为真是硬切过来的，装好的直接就装好，不演 */
  place(hull: 'skiff' | 'oldboat' | 'none', gear: Gear, cut: boolean, dt: number) {
    const st = this.st, p = st.pose, was = this.had; this.fired = false; if (this.shell || hull === 'oldboat') { const s = this.old(); s.visible = hull === 'oldboat'; if (s.visible) { if (this.lid) { const up = Math.cos(p.roll) * Math.cos(p.pitch); this.lid.visible = up > 0.5 && p.y < 1.2; } /* 翻过来、飞起来：海不用给它让地方了 */ if (!this.tail && (this.tailT += dt) > 0.5) { this.tailT = 0; this.tail = s.getObjectByName('Motor') ?? null; } if (this.tail) this.tail.rotation.y = p.steer * 0.5; } }
    this.refit(!!gear.motor); if (gear.motor && was && !was.motor && !cut) this.fired = true;
    if (gear.net && (!was || !was.net)) this.netT = cut || !was ? 9 : 0; this.had = was ?? { ...gear }; Object.assign(this.had, gear); const on = !!gear.net && hull === 'skiff'; if (!on && !this.nets) return; const N = (this.nets ??= this.weave()); N.visible = on; if (!on) return;
    this.netT += dt; for (let i = 0; i < 2; i++) { const f = this.flip[i]!, to = this.netT > 0.12 + 0.42 * i ? 1 : 0, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; if (this.netT > 8) { f.x = 1; f.v = 0; } else for (let j = 0; j < n; j++) { f.v += ((to - f.x) * 190 - f.v * 11) * h; f.x += f.v * h; } const s = i ? 1 : -1, a = SHUT + (OPEN - SHUT) * clamp(f.x, 0, 1.25); this.q.setFromEuler(this.e.set(0, i ? 0 : Math.PI, a, 'YXZ')); N.setMatrixAt(i, this.m.compose(this.v.set(s * 0.74, 0.56, 0.05), this.q, this.one)); } N.instanceMatrix.needsUpdate = true; // 啪，左边；啪，右边
  }
  private weave() { const m = paint({ react: 0.3, rough: 0.5, frag: MESH }); m.side = THREE.DoubleSide; const o = new THREE.InstancedMesh(net(), m, 2); o.frustumCulled = false; o.receiveShadow = true; o.userData.cast = 'none'; this.st.boat.object.add(o); return o; }
  /** 马达是船身底下单独一块网格：只换它的形状，位置、转向、材质都照原来的，不多画一次 */
  private refit(big: boolean) {
    const o = this.st.boat.object; if (this.deck?.parent !== o) { this.deck = this.mover = null; for (const c of o.children) if (c.type === 'Group' && (c.children[0] as THREE.Mesh | undefined)?.isMesh) this.deck = c; if (this.deck) for (const c of this.deck.children) if ((c as THREE.Mesh).isMesh && c.position.z > 1.8) { this.mover = c as THREE.Mesh; this.small = this.mover.geometry; } }
    const M = this.mover; if (!M) return; const g = big ? bigMotor(DET[this.st.engine.q.level]) : this.small!; if (M.geometry !== g) M.geometry = g;
  }
}

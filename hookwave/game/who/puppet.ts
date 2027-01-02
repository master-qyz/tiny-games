// 一个会动的人：拿模型那张合好的网格，自己重新分骨头（腰、腕、膝盖、脚踝都是模型里没有的，照位置分出来），一个人一次绘制。
// 姿势只有一份「想摆成什么样」的数（T），每帧拿弹簧追过去，再用两节骨头够手够脚。没有关键帧，所以随时能打断，换动作也不会跳。
// 坐标：人自己的，脸朝 -z，+x 是他的右手边，底下是 y=0。骨头的矩阵直接写进蒙皮要的那一份，不进场景树。
import * as THREE from 'three';
import { clamp, smooth } from '../../src/core/math';
import { matte, model, skinned, stub, type Model } from './glb';

export type P3 = readonly [number, number, number];
/** 一条胳膊：肩、肘、腕、掌心；一条腿：胯、膝、踝、脚尖。都是模型摆着不动时的位置 */
export interface Limb { a: P3; b: P3; c: P3; d: P3 }
/** 一块连在一起的面：多大、什么颜色。模型里好几样东西挤在一个零件里，靠它认 */
export interface Chunk { lo: P3; hi: P3; c: P3; n: number }
/** 这块面归谁管 */
export type Own = 'torso' | 'head' | 'hat' | 'armL' | 'armR' | 'handR' | 'legL' | 'legR' | 'footL' | 'footR' | 'tail' | 'aux' | 'shut' | 'open' | 'still' | 'none';
export interface Spec {
  file: string; /** 一个文件里好几个人的，挑这一个 */ part?: string; /** 胯、腰、脖子、帽子的转轴 */ hips: P3; chest: P3; head: P3; hat: P3; tail?: P3; /** 挂在身上的零碎（相机、猫、耳机）的转轴，跟着谁走 */ aux?: P3; auxOn?: 'chest' | 'head';
  armL: Limb; armR: Limb; legL?: Limb; legR?: Limb; /** 没有腿、只有两只脚掌的 */ feet?: readonly [P3, P3]; /** 手垂着时掌心朝里，搭着、端着时朝下 */ palm: 'in' | 'down'; /** 坐面离脚底多高；0 是直接坐在地上或者站着 */ seat: number; /** 胳膊最多抻多长 */ reach: number; /** 翻跟头时绕哪个高度转 */ mid: number;
  own(name: string, k: Chunk): Own | null;
}

const B = { hips: 0, chest: 1, head: 2, hat: 3, uL: 4, fL: 5, hL: 6, uR: 7, fR: 8, hR: 9, tL: 10, sL: 11, oL: 12, tR: 13, sR: 14, oR: 15, tail: 16, aux: 17, shut: 18, open: 19, still: 20 } as const, NB = 21;
/** 姿势里的每一个数排在哪儿。手九个数：掌心在哪、指头朝哪、手心朝哪；脚五个：踝在哪、翘多少、撇多少 */
export const C = { x: 0, y: 1, z: 2, yaw: 3, pitch: 4, roll: 5, hx: 6, hy: 7, hz: 8, bp: 9, by: 10, br: 11, np: 12, ny: 13, nr: 14, hatP: 15, hatY: 16, L: 17, R: 26, onL: 35, onR: 36, fL: 37, fR: 42, tail: 47, tailP: 48, ax: 49, ay: 50, az: 51, ap: 52, sq: 53 } as const; const NC = 54;
const V = () => new THREE.Vector3(), M4 = () => new THREE.Matrix4();
const s0 = V(), e0 = V(), w0 = V(), d0 = V(), x0 = V(), y0 = V(), z0 = V(), p0 = V(), f0 = V(), n0 = V(), q0 = V(), I = M4(), m0 = M4(), m1 = M4(), eu = new THREE.Euler();
const hid = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);

/** 骨头矩阵由外面直接写，渲染前只把那张贴图标成「改过了」 */
class Raw extends THREE.Skeleton { constructor(n: number) { super(Array.from({ length: n }, () => new THREE.Bone())); } override update() { if (this.boneTexture) this.boneTexture.needsUpdate = true; } }
/** 关节转 (俯仰, 左右, 侧倒)，绕 p */
const joint = (out: THREE.Matrix4, p: P3, pitch: number, yaw: number, roll: number) => { out.makeRotationFromEuler(eu.set(pitch, yaw, roll, 'YXZ')); const e = out.elements; e[12] = p[0] - (e[0]! * p[0] + e[4]! * p[1] + e[8]! * p[2]); e[13] = p[1] - (e[1]! * p[0] + e[5]! * p[1] + e[9]! * p[2]); e[14] = p[2] - (e[2]! * p[0] + e[6]! * p[1] + e[10]! * p[2]); return out; };
const shift = (m: THREE.Matrix4, x: number, y: number, z: number) => { const e = m.elements; e[12]! += x; e[13]! += y; e[14]! += z; return m; };
/** 从 o 沿 y 立一根骨头，z 是关节鼓出去的那边；k 把它抻长 */
const frame = (out: THREE.Matrix4, o: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, k = 1) => { z0.copy(z).addScaledVector(y, -z.dot(y)); if (z0.lengthSq() < 1e-6) z0.set(y.y, y.z, y.x).addScaledVector(y, -(y.y * y.x + y.z * y.y + y.x * y.z)); z0.normalize(); x0.crossVectors(y, z0); return out.set(x0.x, y.x * k, z0.x, o.x, x0.y, y.y * k, z0.y, o.y, x0.z, y.z * k, z0.z, o.z, 0, 0, 0, 1); };
/** 肘往哪边弯：朝外、朝下、朝后；膝盖朝前 */
const elbow = (o: THREE.Vector3, s: number) => o.set(s * 0.7, -0.5, 0.6), knee = (o: THREE.Vector3, s: number) => o.set(s * 0.14, 0.12, -1);

/** 一条胳膊或腿，静止时量好的尺寸 */
class Link {
  l1: number; l2: number; l3: number; inv: [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4] = [M4(), M4(), M4()]; a = V(); c = V(); d = V(); /** 手心静止时朝哪 */ n = V(); f = V(); pole = V();
  constructor(L: Limb, readonly s: number, readonly leg: boolean, palm: 'in' | 'down') {
    const b = V().set(...L.b), { a, c, d, n, f, pole } = this; a.set(...L.a); c.set(...L.c); d.set(...L.d); this.l1 = a.distanceTo(b); this.l2 = b.distanceTo(c); this.l3 = c.distanceTo(d); f.copy(d).sub(c).normalize(); if (palm === 'in') n.set(-s, 0, 0); else n.set(-s * 0.15, -1, -0.1); n.addScaledVector(f, -n.dot(f)).normalize();
    d0.copy(c).sub(a).normalize(); pole.copy(b).sub(a); pole.addScaledVector(d0, -pole.dot(d0)); if (pole.length() < 0.02) { (leg ? knee : elbow)(pole, s); pole.addScaledVector(d0, -pole.dot(d0)); } pole.normalize();
    frame(this.inv[0], a, y0.copy(b).sub(a).normalize(), pole).invert(); frame(this.inv[1], b, y0.copy(c).sub(b).normalize(), pole).invert(); frame(this.inv[2], c, f, n).invert();
  }
}

// ───── 分骨头 ─────
type Put = (v: number, a: number, b?: number, t?: number, c?: number, u?: number) => void;
/** 沿着折线走到哪儿了：离哪一节最近，落在那一节的几分之几 */
function along(L: readonly P3[], x: number, y: number, z: number): [number, number] {
  let best = 1e9, at = 0, k = 0; for (let i = 0; i < L.length - 1; i++) { const a = L[i]!, b = L[i + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l), e = (x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2 + (z - a[2] - dz * t) ** 2; if (e < best - 1e-7) { best = e; at = i; k = t; } } return [at, k];
}
function limb(put: Put, v: number, b: number, L: Limb, wide: number, x: number, y: number, z: number, leg: boolean) {
  const P = [L.a, L.b, L.c, L.d], [i, t] = along(leg ? P.slice(0, 3) : P, x, y, z), len = (a: P3, c: P3) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), l1 = len(L.a, L.b), l2 = len(L.b, L.c), s = (i === 0 ? t * l1 : i === 1 ? l1 + t * l2 : l1 + l2 + t * len(L.c, L.d)); // 关节两边各让出一小段，慢慢从这根换到那根
  if (leg && y < L.c[1] + 0.02 && s > l1) { put(v, b + 2, b + 1, smooth(L.c[1] - 0.01, L.c[1] + 0.035, y)); return; } const k1 = smooth(l1 - wide, l1 + wide, s), k2 = smooth(l1 + l2 - wide * 0.7, l1 + l2 + wide * 0.5, s); if (k2 > 0) put(v, b + 1, b + 2, k2); else put(v, b, b + 1, k1);
}
/** 按位置焊起来再分块 */
function chunks(P: Float32Array, c: THREE.BufferAttribute, ix: ArrayLike<number>, used: Uint8Array): { of: Int32Array; list: Map<number, Chunk> } {
  const n = P.length / 3, key = new Map<string, number>(), up = new Int32Array(n).fill(-1), root = (i: number) => { while (up[i]! !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
  for (let i = 0; i < n; i++) if (used[i]) { const k = `${Math.round(P[i * 3]! * 1e4)},${Math.round(P[i * 3 + 1]! * 1e4)},${Math.round(P[i * 3 + 2]! * 1e4)}`, j = key.get(k); if (j === undefined) { key.set(k, i); up[i] = i; } else up[i] = j; }
  for (let t = 0; t < ix.length; t += 3) { const a = root(ix[t]!); up[root(ix[t + 1]!)] = a; up[root(ix[t + 2]!)] = a; } const of = new Int32Array(n).fill(-1), list = new Map<number, Chunk>();
  for (let i = 0; i < n; i++) if (used[i]) { const r = (of[i] = root(i)); let k = list.get(r) as { lo: number[]; hi: number[]; c: number[]; n: number } | undefined; if (!k) list.set(r, (k = { lo: [9, 9, 9], hi: [-9, -9, -9], c: [0, 0, 0], n: 0 }) as unknown as Chunk); k.n++; for (let a = 0; a < 3; a++) { const v = P[i * 3 + a]!; k.lo[a] = Math.min(k.lo[a]!, v); k.hi[a] = Math.max(k.hi[a]!, v); k.c[a]! += (c.getComponent(i, a) ** 2 - k.c[a]!) / k.n; } } return { of, list };
}
const geos = new Map<Spec, { geo: THREE.BufferGeometry; at: Chunk }>();
/** 模型 → 换好骨头的网格。一个人只算一回 */
function rig(M: Model, S: Spec): { geo: THREE.BufferGeometry; at: Chunk } {
  let o = geos.get(S); if (o) return o; const g = M.geo, P = g.attributes.position!, si = g.attributes.skinIndex!, X = g.index!.array, top = S.part ? M.names.indexOf(S.part) : -1, mine = M.names.map((_, i) => { for (let k = i; k >= 0; k = M.up[k]!) if (k === top) return true; return top < 0; }), off = top < 0 ? V() : V().setFromMatrixPosition(M.rest[top]!);
  const to = new Int32Array(P.count).fill(-1), from: number[] = [], ix: number[] = []; for (let t = 0; t < X.length; t += 3) if (mine[si.getX(X[t]!)]) for (let k = 0; k < 3; k++) { const v = X[t + k]!; if (to[v]! < 0) { to[v] = from.length; from.push(v); } ix.push(to[v]!); }
  const n = from.length, pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(), copy = (k: string) => { const a = g.attributes[k] as THREE.BufferAttribute, T = a.array.constructor as new (n: number) => Int8Array, b = new T(n * a.itemSize); from.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) b[i * a.itemSize + c] = a.array[v * a.itemSize + c]!; }); geo.setAttribute(k, new THREE.BufferAttribute(b, a.itemSize, a.normalized)); }; from.forEach((v, i) => { pos[i * 3] = P.getX(v) - off.x; pos[i * 3 + 1] = P.getY(v) - off.y; pos[i * 3 + 2] = P.getZ(v) - off.z; }); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); for (const k of ['normal', 'aC', 'aM']) copy(k);
  const name = from.map((v) => M.names[si.getX(v)]!.replace(/_[A-C]$/, '')), bySame = new Map<string, number[]>(); const col = geo.attributes.aC as THREE.BufferAttribute, I4 = new Uint8Array(n * 4), W4 = new Uint8Array(n * 4); for (let t = 0; t < ix.length; t += 3) { const k = name[ix[t]!]!; let l = bySame.get(k); if (!l) bySame.set(k, (l = [])); l.push(ix[t]!, ix[t + 1]!, ix[t + 2]!); }
  const put: Put = (v, a, b = a, t = 0) => { I4[v * 4] = a; I4[v * 4 + 1] = b; W4[v * 4 + 1] = Math.round(clamp(t) * 255); W4[v * 4] = 255 - W4[v * 4 + 1]!; }, lo = Math.min(S.chest[1] - 0.03, (S.hips[1] + S.chest[1]) / 2), hi = S.chest[1] + Math.max(0.07, (S.head[1] - S.chest[1]) * 0.35);
  for (const [k, tri] of bySame) {
    const used = new Uint8Array(n); for (const v of tri) used[v] = 1; const { of, list } = chunks(pos, col, tri, used), who = new Map<number, Own>(); for (const [r, c] of list) who.set(r, S.own(k, c) ?? plain(k));
    for (let v = 0; v < n; v++) if (used[v]) {
      const x = pos[v * 3]!, y = pos[v * 3 + 1]!, z = pos[v * 3 + 2]!, w = who.get(of[v]!)!;
      switch (w) {
        case 'torso': put(v, B.hips, B.chest, smooth(lo, hi, y)); break; case 'head': put(v, B.head); break; case 'hat': put(v, B.hat); break; case 'tail': put(v, B.tail); break; case 'aux': put(v, B.aux); break; case 'shut': put(v, B.shut); break; case 'open': put(v, B.open); break; case 'still': put(v, B.still); break; case 'footL': put(v, B.oL); break; case 'footR': put(v, B.oR); break; case 'handR': put(v, B.hR); break; case 'none': W4[v * 4] = 0; break;
        case 'armL': limb(put, v, B.uL, S.armL, 0.05, x, y, z, false); break; case 'armR': limb(put, v, B.uR, S.armR, 0.05, x, y, z, false); break; case 'legL': limb(put, v, B.tL, S.legL!, 0.07, x, y, z, true); break; case 'legR': limb(put, v, B.tR, S.legR!, 0.07, x, y, z, true); break;
      }
    }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(I4, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W4, 4, true)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); const b = geo.boundingBox!; o = { geo, at: { lo: b.min.toArray() as unknown as P3, hi: b.max.toArray() as unknown as P3, c: [0, 0, 0], n } }; geos.set(S, o); return o;
}
/** 照名字就能认的 */
const plain = (n: string): Own => (/^(Arm|Fore)L/.test(n) ? 'armL' : /^(Arm|Fore)R/.test(n) ? 'armR' : n === 'LegL' ? 'legL' : n === 'LegR' ? 'legR' : n === 'Head' ? 'head' : n === 'Hat' ? 'hat' : n === 'Tail' ? 'tail' : n === 'FootL' ? 'footL' : n === 'FootR' ? 'footR' : n === 'Camera' || n === 'Cat' ? 'aux' : n === 'Bait' ? 'handR' : n === 'EyesShut' ? 'shut' : n === 'EyesOpen' ? 'open' : 'torso');

// ───── 这一个人 ─────
export class Puppet {
  readonly root = new THREE.Group(); mesh: THREE.Mesh | null = null; /** 载到真模型了没有 */ ok = false; tris = 0; private sk = new Raw(NB);
  /** 想摆成什么样；这会儿什么样；在往哪边走多快；每个数追得多紧 */ readonly T = new Float32Array(NC); readonly X = new Float32Array(NC); private v = new Float32Array(NC); readonly W = new Float32Array(NC); private base = new Float32Array(NC); /** 弹簧之外直接加上去的（走路、发抖），每帧清掉 */ readonly A = new Float32Array(NC); private fresh = true;
  /** 手钉在世界里的这一点上（舵柄、鱼竿）。先写点，再把 T[C.onL] 或 T[C.onR] 设成 1 */ readonly pinL = V(); readonly pinR = V(); /** 睁着眼没有（只有老板有两副眼睛） */ awake = false;
  private L: Link; private R: Link; private lL: Link | null; private lR: Link | null; private M = Array.from({ length: NB }, M4); private inv = M4(); private wrist = [V(), V()] as const; readonly palm = [V(), V()] as const;
  constructor(readonly S: Spec) {
    this.root.matrixAutoUpdate = false; this.root.name = S.part ?? S.file; this.L = new Link(S.armL, -1, false, S.palm); this.R = new Link(S.armR, 1, false, S.palm); this.lL = S.legL ? new Link(S.legL, -1, true, 'down') : null; this.lR = S.legR ? new Link(S.legR, 1, true, 'down') : null;
    const b = this.base; b[C.sq] = 1; for (const [c, k] of [[C.L, this.L], [C.R, this.R]] as const) { b.set([k.d.x, k.d.y, k.d.z, k.f.x, k.f.y, k.f.z, k.n.x, k.n.y, k.n.z], c); } const F = S.feet ?? [S.legL!.c, S.legR!.c]; b.set(F[0], C.fL); b.set(F[1], C.fR);
    this.W.fill(13); this.rest(); this.X.set(this.T); this.wear(new THREE.Mesh(stub(S.file).geo, matte()), false); void model(S.file).then((m) => { if (!m) return; const o = rig(m, S), w = skinned(o.geo, matte(), this.sk, 1.5); w.bindMode = THREE.DetachedBindMode; this.wear(w, true); });
  }
  private wear(m: THREE.Mesh, ok: boolean) { if (this.mesh) this.mesh.removeFromParent(); this.mesh = m; this.ok = ok; this.tris = m.geometry.index!.count / 3; m.castShadow = m.receiveShadow = true; m.userData.cast = 'near'; m.userData.reflect = false; this.root.add(m); this.fresh = true; }
  /** 回到模型原来的样子，一帧开头先叫它，再往上改 */
  rest(w = 13) { this.T.set(this.base); this.A.fill(0); this.W.fill(w); }
  // ───── 摆姿势用的词 ─────
  /** 腰：前俯为负、左转为正、往右歪为负 */ body(p: number, y = 0, r = 0) { const T = this.T; T[C.bp] = p; T[C.by] = y; T[C.br] = r; } head(p: number, y = 0, r = 0) { const T = this.T; T[C.np] = p; T[C.ny] = y; T[C.nr] = r; }
  hips(x: number, y: number, z: number) { const T = this.T; T[C.hx] = x; T[C.hy] = y; T[C.hz] = z; } move(x: number, y: number, z: number, yaw = 0) { const T = this.T; T[C.x] = x; T[C.y] = y; T[C.z] = z; T[C.yaw] = yaw; }
  /** 手：s 是 -1 左 1 右。(x,y,z) 从肩膀量起，一条胳膊算 1，x 朝外为正；f 指头朝哪，n 手心朝哪（x 也朝外为正） */
  hand(s: 1 | -1, x: number, y: number, z: number, fx = x, fy = y, fz = z, nx = 0, ny = -1, nz = 0) { const k = s < 0 ? this.L : this.R, l = k.l1 + k.l2 + k.l3; this.put(s, k.a.x + s * x * l, k.a.y + y * l, k.a.z + z * l, s * fx, fy, fz, s * nx, ny, nz); }
  /** 手：直接写人身上的坐标 */
  put(s: 1 | -1, x: number, y: number, z: number, fx: number, fy: number, fz: number, nx = 0, ny = -1, nz = 0) { const T = this.T, c = s < 0 ? C.L : C.R; T[c] = x; T[c + 1] = y; T[c + 2] = z; const l = Math.hypot(fx, fy, fz) || 1, m = Math.hypot(nx, ny, nz) || 1; T[c + 3] = fx / l; T[c + 4] = fy / l; T[c + 5] = fz / l; T[c + 6] = nx / m; T[c + 7] = ny / m; T[c + 8] = nz / m; }
  /** 脚：离原来的位置挪多少；翘脚尖为正；往外撇为正 */
  foot(s: 1 | -1, x: number, y: number, z: number, p = 0, o = 0) { const T = this.T, c = s < 0 ? C.fL : C.fR, b = this.base; T[c] = b[c]! + s * x; T[c + 1] = b[c + 1]! + y; T[c + 2] = b[c + 2]! + z; T[c + 3] = p; T[c + 4] = -s * o; }
  pin(s: 1 | -1, p: THREE.Vector3) { (s < 0 ? this.pinL : this.pinR).copy(p); this.T[s < 0 ? C.onL : C.onR] = 1; } /** 这几个数追得多紧 */ stiff(w: number, ...c: number[]) { for (const k of c) this.W[k] = w; } firm(s: 1 | -1, w: number) { const c = s < 0 ? C.L : C.R; for (let i = 0; i < 9; i++) this.W[c + i] = w; }
  /** 站直（只有坐着的模型用得着）：y 是比坐着时高多少 */
  stand(crouch = 0) { const k = this.S.seat; if (!k || !this.lR) return 0; const up = this.lR.l1 + this.lR.l2 + this.lR.c.y - this.lR.a.y - 0.02 - crouch; this.hips(0, up, 0); for (const s of [-1, 1] as const) { const b = this.base, c = s < 0 ? C.fL : C.fR; this.foot(s, 0, 0, this.lR.a.z - b[c + 2]! - 0.01); } return up; }
  /** 一下子摆到位，不追（跳段、刚出场） */ snap() { this.fresh = true; }

  /** place：人的底座在世界里的矩阵。先追姿势，再算骨头 */
  pose(place: THREE.Matrix4, dt: number) {
    const { T, X, v, W, A, S, M } = this; if (this.fresh) { X.set(T); v.fill(0); this.fresh = false; } else if (dt > 0) { const n = Math.min(4, Math.ceil(dt * 75)), h = Math.min(dt, 0.1) / n; for (let k = 0; k < n; k++) for (let i = 0; i < NC; i++) { const w = W[i]!; v[i]! += (w * w * (T[i]! - X[i]!) - 1.5 * w * v[i]!) * h; X[i]! += v[i]! * h; } }
    const x = (i: number) => X[i]! + A[i]!, r = this.root; // 整个人：先挪，再绕腰翻，最后压扁拉长
    const sq = clamp(x(C.sq), 0.6, 1.5), wide = 1 / Math.sqrt(sq); joint(m0, [0, S.mid, 0], x(C.pitch), x(C.yaw), x(C.roll)); shift(m0, x(C.x), x(C.y), x(C.z)); r.matrix.multiplyMatrices(place, m0).scale(s0.set(wide, sq, wide)); r.matrixWorldNeedsUpdate = true; r.updateMatrixWorld(true); if (!this.ok) return; this.inv.copy(r.matrixWorld).invert();
    const bp = x(C.bp), by = x(C.by), br = x(C.br), H = M[B.hips]!, K = M[B.chest]!, N = M[B.head]!; joint(H, S.hips, bp * 0.3, by * 0.25, br * 0.3); shift(H, x(C.hx), x(C.hy), x(C.hz)); K.multiplyMatrices(H, joint(m0, S.chest, bp * 0.7, by * 0.75, br * 0.7)); N.multiplyMatrices(K, joint(m0, S.head, x(C.np), x(C.ny), x(C.nr))); joint(m0, S.hat, x(C.hatP), 0, 0); M[B.hat]!.multiplyMatrices(N, shift(m0, 0, x(C.hatY), 0)); if (S.tail) M[B.tail]!.multiplyMatrices(H, joint(m0, S.tail, x(C.tailP), x(C.tail), 0));
    if (S.aux) { joint(m0, S.aux, x(C.ap), 0, 0); M[B.aux]!.multiplyMatrices(S.auxOn === 'head' ? N : K, shift(m0, x(C.ax), x(C.ay), x(C.az))); } M[B.shut]!.copy(this.awake ? hid : N); M[B.open]!.copy(this.awake ? N : hid); M[B.still]!.copy(I);
    this.arm(this.L, B.uL, C.L, clamp(x(C.onL)), this.pinL, 0); this.arm(this.R, B.uR, C.R, clamp(x(C.onR)), this.pinR, 1); this.leg(this.lL, B.tL, C.fL, S.feet?.[0]); this.leg(this.lR, B.tR, C.fR, S.feet?.[1]);
    const a = this.sk.boneMatrices!; for (let i = 0; i < NB; i++) M[i]!.toArray(a, i * 16);
  }
  private arm(k: Link, b: number, c: number, on: number, pin: THREE.Vector3, side: 0 | 1) {
    const { X, A, M } = this, K = M[B.chest]!, x = (i: number) => X[c + i]! + A[c + i]!, sh = s0.copy(k.a).applyMatrix4(K), f = f0.set(x(3), x(4), x(5)), n = n0.set(x(6), x(7), x(8)); w0.set(x(0), x(1), x(2)); w0.applyMatrix4(K); f.transformDirection(K); n.transformDirection(K); // 手跟着身子走；钉住的时候不跟
    if (on > 0.001) { const t = smooth(0, 1, on); w0.lerp(p0.copy(pin).applyMatrix4(this.inv), t); } const P = this.palm[side]; w0.addScaledVector(f, -k.l3); this.solve(k, b, sh, w0, elbow(e0, k.s).transformDirection(K), this.S.reach); P.copy(this.wrist[side].copy(w0)).addScaledVector(f, k.l3); frame(M[b + 2]!, w0, f, n).multiply(k.inv[2]);
  }
  private leg(k: Link | null, b: number, c: number, sole?: P3) {
    const { X, A, M } = this, x = (i: number) => X[c + i]! + A[c + i]!; if (!k) { if (sole) { joint(M[b + 2]!, sole, x(3), x(4), 0); shift(M[b + 2]!, x(0) - sole[0], x(1) - sole[1], x(2) - sole[2]); } return; }
    w0.set(x(0), x(1), x(2)); this.solve(k, b, s0.copy(k.a).applyMatrix4(M[B.hips]!), w0, knee(e0, k.s), 1.12); const o = M[b + 2]!; joint(o, [k.c.x, k.c.y, k.c.z], x(3), x(4), 0); shift(o, w0.x - k.c.x, w0.y - k.c.y, w0.z - k.c.z);
  }
  /** 两节够过去。够不着先抻长，再不够就停在半道（把 w 改成真到的地方） */
  private solve(k: Link, b: number, a: THREE.Vector3, w: THREE.Vector3, pole: THREE.Vector3, most: number) {
    const d = d0.copy(w).sub(a); let D = d.length(); d.divideScalar(D || 1); const g = clamp(D / (k.l1 + k.l2 - 1e-3), 1, most), l1 = k.l1 * g, l2 = k.l2 * g; D = clamp(D, Math.abs(l1 - l2) + 0.02, l1 + l2 - 5e-4); w.copy(a).addScaledVector(d, D); const c = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); pole.addScaledVector(d, -pole.dot(d)); if (pole.lengthSq() < 1e-4) pole.set(0, 0, 1).addScaledVector(d, -d.z); pole.normalize();
    const e = q0.copy(a).addScaledVector(d, c).addScaledVector(pole, h); frame(this.M[b]!, a, y0.copy(e).sub(a).normalize(), pole, g).multiply(k.inv[0]); frame(this.M[b + 1]!, e, y0.copy(w).sub(e).normalize(), pole, g).multiply(k.inv[1]);
  }
  // ───── 给别人问的 ─────
  /** 掌心在世界里的位置 */ palmAt(s: 1 | -1, o: THREE.Vector3) { return o.copy(this.palm[s < 0 ? 0 : 1]).applyMatrix4(this.root.matrixWorld); }
  /** 掌心那儿立一副坐标：原点掌心，y 指头，z 手心 */ palmFrame(s: 1 | -1, o: THREE.Matrix4) { const k = s < 0 ? this.L : this.R, i = s < 0 ? 0 : 1; m1.copy(k.inv[2]).invert().setPosition(k.d); return o.multiplyMatrices(this.root.matrixWorld, m0.multiplyMatrices(this.M[i ? B.hR : B.hL]!, m1)); }
  /** 头上一点（模型原来的坐标）这会儿在世界里哪儿 */ headAt(x: number, y: number, z: number, o: THREE.Vector3, hat = false) { return this.ok ? o.set(x, y, z).applyMatrix4(this.M[hat ? B.hat : B.head]!).applyMatrix4(this.root.matrixWorld) : o.set(x, y, z).applyMatrix4(this.root.matrixWorld); }
  /** 世界里一点换到人身上 */ local(w: THREE.Vector3, o: THREE.Vector3) { return o.copy(w).applyMatrix4(this.inv); }
}

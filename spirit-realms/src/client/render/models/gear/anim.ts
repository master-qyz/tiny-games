/** 灵装骨骼的通用动画：眼神/眨眼、旋转、悬挂穗尾、开合、鞭索 */
import * as THREE from 'three';
import type { Inst } from './mat';
import { LID } from './motif';

/** 每帧环境：由人物(或陈列台)提供 */
export interface GearEnv {
  t: number; dt: number;
  /** 视线：世界坐标目标点 */ look: THREE.Vector3;
  /** 佩戴者世界速度 */ vel: THREE.Vector3;
  /** 施法脉冲 0..1（眼睛睁大、辉光与转速提升） */ pulse: number;
  /** 出招进度 0..1，未出招 -1；prog 供鞭/扇使用 */ cast: number; aim: THREE.Vector3;
  /** 弓弦拉开 / 扇、伞张开 0..1 */ draw: number; open: number;
  /** 羽翼展开 0..1；flap 扇动/喷射强度；air=腾空/滑翔 */ spread: number; flap: number; air: number; speed: number; ground: number;
}
export const newEnv = (): GearEnv => ({ t: 0, dt: 0.016, look: new THREE.Vector3(0, 1, 6), vel: new THREE.Vector3(), pulse: 0, cast: -1, aim: new THREE.Vector3(0, 0, 1), draw: 0, open: 1, spread: 0.55, flap: 0.12, air: 0, speed: 0, ground: 0 });
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
type Act = (e: GearEnv) => void;
export interface Spring { d: THREE.Vector3; v: THREE.Vector3 }
export const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return ((h >>> 0) % 997) / 997; };
/** 世界方向弹簧：让骨骼 +y 朝向重力+惯性方向 */
export function hang(b: THREE.Bone, rest: THREE.Quaternion, s: Spring, tgt: THREE.Vector3, dt: number, k = 70, c = 7) {
  const h = Math.min(dt, 0.033); s.v.addScaledVector(v0.subVectors(tgt, s.d), k * h).multiplyScalar(Math.max(0, 1 - c * h)); s.d.addScaledVector(s.v, h).normalize();
  q0.setFromRotationMatrix(m0.extractRotation(b.parent!.matrixWorld)).invert(); v1.copy(s.d).applyQuaternion(q0); v2.copy(Y).applyQuaternion(rest); b.quaternion.setFromUnitVectors(v2, v1).multiply(rest);
}
/** 按骨骼名前缀生成动画 */
export function rigAnims(inst: Inst): Act {
  const acts: Act[] = [], seed = Math.random() * 10; let next = 1 + Math.random() * 3, bt = -1; const lids: { b: THREE.Bone; r: THREE.Quaternion }[] = [], whip: THREE.Bone[] = [], ribs: THREE.Bone[] = [];
  const n0 = inst.bp.bones.length - inst.bones.length, chains = new Map<string, number[]>(); let fp = seed, wv = -1; if (inst.bp.bones.some(b => b.j)) acts.push(e => { fp = (fp + e.dt * (3.2 + e.flap * 9)) % 628.3185; wv = wv < 0 ? e.spread : wv + (e.spread - wv) * Math.min(1, e.dt * 7); });
  inst.bones.forEach((b, i) => {
    const n = b.name, R = inst.rest[i], ph = hash(n) * 6.28, J = inst.bp.bones[n0 + i].j; let m: RegExpMatchArray | null;
    if (J) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(J.q ?? [0, 0, 0]))), f = J.flap ?? [0, 0, 0], eu = new THREE.Euler(), g = J.lag ?? 0, id = new THREE.Quaternion(); acts.push(e => { // 收展+扇动
      let w = Math.min(1, Math.max(0, wv * (1 + g) - g)); w = w * w * (3 - 2 * w); const a = Math.sin(fp * (J.hz ?? 1) + (J.ph ?? 0)) * (0.05 + e.flap * 0.95) * (0.25 + 0.75 * w); b.quaternion.copy(R.q).multiply(q0.copy(q).slerp(id, w)).multiply(q1.setFromEuler(eu.set(f[0] * a, f[1] * a, f[2] * a))); if (J.p) b.position.set(R.p.x + J.p[0] * (1 - w), R.p.y + J.p[1] * (1 - w), R.p.z + J.p[2] * (1 - w)); if (J.s !== undefined) b.scale.setScalar(J.s + (1 - J.s) * w); }); return; }
    if (n.startsWith('ch')) { const id = n.slice(0, n.lastIndexOf('_')); chains.set(id, [...(chains.get(id) ?? []), i]); return; }
    if (n.startsWith('rotor')) { let a = ph; const d = n[5] === '-' ? -1 : 1; acts.push(e => { a += e.dt * d * (2.5 + e.flap * 42 + e.spread * 14); b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Y, a)); }); return; }
    if (n === 'wheel') { let a = 0; acts.push(e => { a += e.dt * (e.speed + e.air * 5) / 0.98; b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Z, a)); }); return; }
    if (n.startsWith('pound')) { acts.push(e => { const w = (e.t * 0.9 + ph) % 1, k = w < 0.62 ? Math.sin((w / 0.62) * Math.PI * 0.5) : Math.max(0, 1 - ((w - 0.62) / 0.12) ** 2); b.position.y = R.p.y + k * 0.075; b.rotation.y = e.t * 0.8; }); return; }
    if (n.startsWith('jet')) { let k = 0.2; acts.push(e => { k += (0.18 + Math.max(e.flap, e.spread * 0.55) * 1.05 - k) * Math.min(1, e.dt * 9); const z = k * (1 + 0.16 * Math.sin(e.t * 41 + ph) + 0.1 * Math.sin(e.t * 67)); b.scale.set(0.6 + k * 0.5, z, 0.6 + k * 0.5); }); return; }
    if (n.startsWith('eye')) { const sac = new THREE.Vector2(); let st = 0; acts.push(e => { // 眼神
      if (e.t > st) { st = e.t + 0.7 + Math.random() * 2; sac.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.25); } b.parent!.getWorldPosition(v0); q0.setFromRotationMatrix(m0.extractRotation(b.parent!.matrixWorld)).invert(); v1.subVectors(e.look, v0).normalize().applyQuaternion(q0); v2.copy(Z).applyQuaternion(R.q); const a = v2.angleTo(v1);
      if (a > 1.75) { q1.copy(R.q).multiply(q0.setFromAxisAngle(Y, sac.x)); } else { const k = Math.min(1, 0.55 / Math.max(a, 1e-3)); q1.setFromUnitVectors(v2, v1); q0.identity().slerp(q1, k * 0.9); q1.copy(q0).multiply(R.q); } b.quaternion.slerp(q1, Math.min(1, e.dt * 9)); }); }
    else if (n.startsWith('lid')) lids.push({ b, r: R.q });
    else if ((m = n.match(/^spin([XYZ])(-?[\d.]+)/))) { const ax = m[1], sp = +m[2]; let a = ph; const w = new THREE.Vector3(ax === 'X' ? 1 : 0, ax === 'Y' ? 1 : 0, ax === 'Z' ? 1 : 0); acts.push(e => { a += e.dt * sp * (1 + e.pulse * 4); b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(w, a)); }); }
    else if ((m = n.match(/^orbY(-?[\d.]+)/))) { const sp = +m[1]; let a = 0; acts.push(e => { a += e.dt * sp * (1 + e.pulse * 5); b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Y, a)); const s = 1 + e.pulse * 0.35; b.scale.set(s, 1, s); }); }
    else if (n.startsWith('pau')) { const arm = inst.human?.b('arm' + n[3]); if (arm) acts.push(() => b.quaternion.identity().slerp(arm.quaternion, 0.42)); }
    else if (n.startsWith('bob')) acts.push(e => { b.position.copy(R.p); b.position.y += Math.sin(e.t * 2.1 + ph) * 0.016; b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Y, Math.sin(e.t * 1.1 + ph) * 0.35)); });
    else if (n.startsWith('claw')) acts.push(e => { b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(v0.set(1, 0, 0), -0.12 - 0.12 * Math.sin(e.t * 1.6 + ph) - e.pulse * 0.45)); });
    else if (n.startsWith('jaw')) acts.push(e => { const s = Math.max(0, Math.sin(e.t * 0.9 + ph)) ** 10; b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(v0.set(1, 0, 0), 0.12 + 0.2 * s * Math.sin(e.t * 22) - e.pulse * 0.5)); });
    else if (n.startsWith('flapY')) acts.push(e => { const d = n[5] === 'L' ? -1 : 1; b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Y, d * (0.22 + 0.1 * Math.sin(e.t * 1.3) - e.pulse * 0.25))); });
    else if (n.startsWith('wag')) { const d = R.p.x < 0 ? -1 : 1; acts.push(e => { b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Z, d * Math.sin(e.t * (3.6 + e.pulse * 14)) * 0.32)); }); }
    else if (n.startsWith('flapZ')) acts.push(e => { b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Z, Math.sin(e.t * 46 + ph) * 0.3)); });
    else if (n.startsWith('dangle')) { const s: Spring = { d: new THREE.Vector3(0, -1, 0), v: new THREE.Vector3() }; acts.push(e => { v1.set(Math.sin(e.t * 1.7 + ph) * 0.06, -1, Math.cos(e.t * 1.3 + ph) * 0.05).addScaledVector(e.vel, -0.085); hang(b, R.q, s, v2.copy(v1), e.dt); }); }
    else if (n.startsWith('whip')) whip.push(b);
    else if (n.startsWith('rib')) ribs.push(b);
    else if (n === 'canopy') { let o = 1, a = 0; acts.push(e => { o += (e.open - o) * Math.min(1, e.dt * 14); a += e.dt * (0.35 + e.pulse * 16); b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(Y, a)); const s = 0.2 + 0.8 * o; b.scale.set(s, 1 + (1 - o) * 1.9, s); }); }
    else if (n === 'strU' || n === 'strD' || n === 'arrow') acts.push(e => { const d = e.draw * 0.4, k = e.draw > 0.95 ? Math.sin(e.t * 90) * 0.002 : 0; if (n === 'arrow') { b.position.z = R.p.z - d + k; const s = Math.min(1, e.draw * 5) || 1e-3; b.scale.setScalar(s); return; } b.quaternion.copy(R.q).multiply(q0.setFromAxisAngle(v0.set(1, 0, 0), (n === 'strU' ? 1 : -1) * Math.atan2(d, 0.68))); b.scale.y = Math.hypot(0.68, d) / 0.68; });
  });
  if (lids.length) acts.push(e => { if (bt < 0 && e.t > next) { bt = 0; next = e.t + (Math.random() < 0.2 ? 0.3 : 2 + Math.random() * 4); } let c = 0; if (bt >= 0) { bt += e.dt / 0.2; c = Math.sin(Math.min(1, bt) * Math.PI); if (bt >= 1) bt = -1; } c = Math.max(c, 0.1 + 0.08 * Math.sin(e.t * 0.7 + seed)) * (1 - e.pulse); for (const l of lids) l.b.quaternion.copy(l.r).multiply(q0.setFromAxisAngle(v0.set(1, 0, 0), c * LID)); });
  if (ribs.length) { let o = 1; acts.push(e => { o += (e.open - o) * Math.min(1, e.dt * 13); const n = ribs.length; ribs.forEach((b, i) => b.quaternion.setFromAxisAngle(v0.set(1, 0, 0), (i - (n - 1) / 2) * 0.27 * (0.06 + 0.94 * o))); }); }
  for (const c of chains.values()) { const v = new THREE.Vector3(), sm = new THREE.Vector3(), eu = new THREE.Euler(), p = hash(inst.bones[c[0]].name) * 6.28; acts.push(e => { // 尾链：惯性后拖 + 波动
    q0.setFromRotationMatrix(m0.extractRotation(inst.root.matrixWorld)).invert(); v.copy(e.vel).applyQuaternion(q0); sm.lerp(v, Math.min(1, e.dt * 5)); const n = c.length, s = Math.min(1, Math.hypot(sm.x, sm.z) / 8), up = Math.max(-1, Math.min(1, sm.y / 9)); c.forEach((bi, i) => { const k = (i + 1) / n, w = e.t * (2.2 + s * 7) - i * 0.85 + p; b2(inst.bones[bi], inst.rest[bi].q, eu.set((s * 0.34 - up * 0.4) * (1.1 - k * 0.5) + Math.sin(w * 0.8) * 0.05, Math.sin(w) * (0.1 + 0.07 * s), sm.x * -0.03 + Math.sin(w) * (0.05 + 0.06 * k))); }); }); }
  if (whip.length) acts.push(rope(whip, inst));
  if (inst.pts || inst.mats.length) acts.push(e => { const g = 0.85 + 0.2 * Math.sin(e.t * 2.4 + seed) + e.pulse * 1.3; for (const m of inst.mats) m.u.uGlow.value = g; });
  return e => { for (const a of acts) a(e); };
}
const b2 = (b: THREE.Bone, r: THREE.Quaternion, e: THREE.Euler) => { b.quaternion.copy(r).multiply(q1.setFromEuler(e)); };
/** 鞭：世界空间 verlet 绳，出招时沿瞄准方向甩出并拉伸 */
function rope(bs: THREE.Bone[], inst: Inst): Act {
  const n = bs.length, L = 0.105, P = bs.map(() => new THREE.Vector3()), O = bs.map(() => new THREE.Vector3()), a = new THREE.Vector3(), d = new THREE.Vector3(), inv = new THREE.Matrix4(), W = new THREE.Quaternion(); let init = false, ext = 0;
  return e => {
    const M = inst.root.matrixWorld; a.set(0, 0.17, 0).applyMatrix4(M); d.set(0, 1, 0).transformDirection(M); const h = Math.min(e.dt, 0.033);
    if (!init || a.distanceTo(P[0]) > 3) { init = true; P.forEach((p, i) => { p.copy(a).addScaledVector(d, i * L * Math.max(0.15, 1 - i * 0.12)); p.x += (hash('w' + i) - 0.5) * 0.02; p.z += i * i * 0.006; O[i].copy(p); }); }
    const on = e.cast >= 0 ? Math.exp(-(((e.cast - 0.46) / 0.17) ** 2)) : 0; ext += (on - ext) * Math.min(1, h * 26); const len = L * (1 + ext * 2.6);
    for (let i = 1; i < n; i++) { const p = P[i], o = O[i]; v0.subVectors(p, o).multiplyScalar(0.93); o.copy(p); p.add(v0); p.y -= 9 * h * h * (1 - ext); if (ext > 0.05) { const w = Math.sin(i * 0.8 - e.cast * 16) * 0.22 * (1 - ext) * i * L; v1.copy(a).addScaledVector(e.aim, len * i).setY(a.y + (e.aim.y * len * i) + w + 0.02 * i * (1 - ext)); p.lerp(v1, Math.min(1, ext * h * 22)); } }
    P[0].copy(a); v1.copy(a).addScaledVector(d, len); P[1].lerp(v1, 0.55); for (let k = 0; k < 6; k++) for (let i = 1; i < n; i++) { v0.subVectors(P[i], P[i - 1]); const l = v0.length() || 1e-4; v0.multiplyScalar((l - len) / l); if (i === 1) P[i].sub(v0); else { P[i].addScaledVector(v0, -0.6); P[i - 1].addScaledVector(v0, 0.4); } if (P[i].y < e.ground + 0.03) { P[i].y = e.ground + 0.03; O[i].lerp(P[i], 0.3); } }
    inv.copy(M).invert(); W.setFromRotationMatrix(m0.extractRotation(inv)); for (let i = 0; i < n; i++) { const b = bs[i], p = P[i]; b.position.copy(p).applyMatrix4(inv); if (i < n - 1) v0.subVectors(P[i + 1], p).normalize(); b.quaternion.setFromUnitVectors(Y, v1.copy(v0).applyQuaternion(W)); b.scale.set(1, 1 + ext * 1.5, 1); }
  };
}

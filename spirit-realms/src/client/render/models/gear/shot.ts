/** 幻化装备图标的取景：兵器斜置(长柄只取兵刃一端)、双件交叠；翼 3/4 展开；甲穿在素色人台上取胸像；法器居中 */
import * as THREE from 'three';
import type { ActiveSlot, WeaponType } from '../../../../shared/types';
import { createArm, createGearModel } from '../gear';
import { GLOW } from '../../glow';
import { bladeOk } from '../../../../shared/data/blades';
import { Skel } from '../human/rig';
import { newEnv } from './anim';
import { Inst } from './mat';
import { palette } from './motif';
import { Rig, cyl, loft, mix, sph, type Blueprint, type V3 } from './mesh';
import { SUIT_BONES, ringAt, wArm, wTorso } from '../human/old';

/** 单件摆放：[斜置, 侧转, 俯仰, x, y, z] */
type Lay = [number, number, number, number?, number?, number?];
interface Comp { r: Lay; l?: Lay; /** 只取此高度以上 */ cut?: number; draw?: number; /** 夸张粗细，细长兵器在小图里也看得清 */ fat?: number }
const WEAPON: Record<WeaponType, Comp> = {
  sword: { r: [-0.78, -1.2, 0.1], fat: 1.55 }, greatsword: { r: [-0.78, -1.2, 0.1], fat: 1.25 }, dagger: { r: [-0.62, -1.15, 0.1, -0.09, 0, 0.05], l: [0.62, 1.15, 0.1, 0.09, 0, -0.05] }, spear: { r: [-0.72, -1.15, 0.1], cut: 0.62, fat: 1.15 }, hammer: { r: [-0.6, -1.0, 0.18], cut: 0.32 }, scythe: { r: [-0.35, -1.2, 0.1], cut: 0.42 },
  bow: { r: [-0.5, -1.25, 0.05], draw: 0.001, fat: 1.35 }, gun: { r: [-0.35, -1.1, 0.15] }, cannon: { r: [-0.3, -0.95, 0.2] }, staff: { r: [-0.62, -0.95, 0.12], cut: 0.5 }, fist: { r: [0.15, -0.6, 0.1, -0.11, -0.02, 0.06], l: [-0.15, 0.5, 0.1, 0.12, 0.06, -0.08] }, whip: { r: [-0.6, -1.35, 0.05], fat: 1.9 },
  fan: { r: [-0.25, -1.3, 0.1] }, ring: { r: [-0.2, -1.05, 0.12, -0.09, 0, 0], l: [0.2, -1.05, 0.12, 0.12, 0.08, -0.1] }, umbrella: { r: [-0.55, -1.0, -0.35], cut: 0.35 }, lute: { r: [-0.6, -1.1, 0.05], fat: 1.3 },
};
const e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
const lay = (o: THREE.Object3D, [t, y, x, px = 0, py = 0, pz = 0]: Lay) => { o.quaternion.setFromAxisAngle(Z, t).multiply(q0.setFromEuler(e0.set(x, 0, 0))).multiply(q1.setFromEuler(e0.set(0, y, 0))); o.position.set(px, py, pz); };

/** 人台：躯干、颈与双臂；head 时补一枚素首(给带兜帽的甲) */
const dummies = new Map<string, Blueprint>();
const dummy = (c: string, head: boolean): Blueprint => {
  const k = c + head, h = dummies.get(k); if (h) return h; const b = new Rig(SUIT_BONES), hi = mix(c, '#ffffff', 0.22);
  b.put(loft([0.8, 0.86, 0.93, 1, 1.1, 1.19, 1.245, 1.282, 1.31, 1.335].map(y => ringAt(y, 0.002, 14))), [c, hi], { skin: wTorso }); b.put(cyl(0.04, 0.046, 0.075, 9), hi, { p: [0, 1.3, -0.008], skin: () => [['neck', 1]] }); if (head) b.put(sph(0.142, 0.16, 0.146, 14, 10), [c, hi], { p: [0, 1.548, 0.004], skin: () => [['head', 1]] });
  for (const [s, q] of [['L', 1], ['R', -1]] as const) b.put(loft([[1.29, 0.02, -0.034], [1.28, 0.038, -0.02], [1.25, 0.048, -0.006], [1.13, 0.044, 0], [1, 0.04, 0], [0.9, 0.036, 0], [0.8, 0.03, 0]].map(([y, r, d]) => Array.from({ length: 9 }, (_, i) => { const a = -(i / 9) * 6.2832; return [(0.156 + d) * q + Math.sin(a) * r, y, -0.008 + Math.cos(a) * r] as V3; }))), [c, hi], { skin: wArm(s) });
  const o = b.build(); dummies.set(k, o); if (dummies.size > 24) { const [f, x] = dummies.entries().next().value!; x.solid?.dispose(); dummies.delete(f); } return o;
};

/** 鞭：盘成一圈半的环，鞭梢甩出 */
const coil = (i: Inst) => { const bs = i.bones.filter(b => b.name.startsWith('whip')), n = bs.length, P = bs.map((_, k) => { const t = k / (n - 1), a = -1.57 + t * 7.5, r = 0.125 + 0.1 * t; return new THREE.Vector3(-0.03 + t * 0.07, 0.315 + Math.sin(a) * r, -Math.cos(a) * r ); }); bs.forEach((b, k) => { const d = v.subVectors(P[Math.min(n - 1, k + 1)], P[Math.min(k, n - 2)]), l = d.length(); b.position.copy(P[k]); b.quaternion.setFromUnitVectors(Y, d.normalize()); b.scale.set(1.25, l / 0.105, 1.25); }); };

/** 成对才好认的翼 */
const PAIR = new Set(['auroray', 'dronebee', 'starbeetle']);
/** 手里那把：种类、第几代；bare=空着手，只有灵兽化的拳套 */
export interface Hand { type: WeaponType; tier: number; bare?: boolean }
export interface GearShot { obj: THREE.Object3D; /** 甲只取胸像：此高度(画面坐标 -1..1)以下裁掉，免得腿甲把主体挤小 */ floor?: number; aim(cam: THREE.PerspectiveCamera): void; dispose(): void }
export function gearShot(slot: ActiveSlot, sp: string, shiny = false, hand?: Hand): GearShot {
  const obj = new THREE.Group(), sk = slot === 'armor' ? new Skel() : undefined, g = slot === 'weapon' && hand ? createArm(hand.type, hand.tier, sp, shiny, { bare: hand.bare && bladeOk(sp, 'fist') }) : createGearModel(slot, sp, shiny, sk), e = newEnv(); obj.add(g.root); let man: Inst | null = null, cut = -99, pad = 1.07, win: [number, number, number] | null = null;
  e.look.set(0, 0.2, 30); e.open = 1; e.flap = 0.25; e.spread = 1; e.ground = -9; if (slot !== 'weapon' && !g.shell) g.soul(1, 1.45); g.plate(0.95);   // 灵体太通透，小图里垫一层底、提亮一档才认得出
  if (slot === 'weapon') { const C = WEAPON[g.kind as WeaponType]; cut = C.cut ?? -99; e.draw = C.draw ?? 0; g.pieces.forEach((p, i) => lay(p.inst.root, g.pieces.length > 1 && (p.m === 'handL' || i > 0) ? C.l ?? C.r : C.r)); if (C.fat) for (const p of g.pieces) p.inst.root.scale.set(C.fat, 1, C.fat);
    /* 专属刃单独一件，跟着握柄那件摆 */ const q = g.shell && (g.pieces.find(p => p.m === g.shellAt) ?? g.pieces[0])?.inst.root; if (q) { const s = g.shell!.root; s.position.copy(q.position); s.quaternion.copy(q.quaternion); s.scale.copy(q.scale); } }
  else if (slot === 'wing') {
    const w = g.wing; /* 专属灵甲做的遁没有旧翼的参数，照脚上的摆 */ if (!w) lay(g.root, [0, -0.7, 0.35]); else if (w.style === 'back') { lay(g.root, [0, 0.3, 0.12]); e.spread = 0.86; e.flap = 0; } else if (w.style === 'board') lay(g.root, w.wheel ? [0, -0.9, 0.1] : [-0.25, -0.85, 0.62]); else if (w.style === 'hips') lay(g.root, [0, 2.6, 0.1]); else if (w.style === 'head') lay(g.root, [-0.12, 0.3, 0.3]); else { lay(g.root, [0, -0.7, 0.35]); g.pieces.forEach(p => p.inst.root.position.set(p.m === 'footL' ? 0.11 : -0.11, 0, p.m === 'footL' ? -0.03 : 0.03)); }
  } else if (slot === 'armor') {
    obj.add(sk!.root); const so = g.pieces[0]?.inst.bp.solid; if (so && !so.boundingBox) so.computeBoundingBox(); const hy = so?.boundingBox?.max.y ?? 1.4, hooded = g.hide.includes('hood'); man = new Inst(dummy(mix(palette(sp, shiny).deep, '#8d8796', 0.35), hooded), { skel: sk, radius: 1.5 }); obj.add(man.root);
    for (const [s, q] of [['L', 1], ['R', -1]] as const) { sk!.b('arm' + s).rotation.z = q * 0.2; sk!.b('fore' + s).rotation.set(-0.2, 0, 0); } obj.rotation.set(0.06, -0.5, 0); const half = hooded ? 0.4 : Math.max(0.32, Math.min(0.37, (hy - 0.84) * 0.52)); win = [0, hooded ? Math.max(1.32, hy + 0.05 - half) : Math.min(1.17, hy + 0.05 - half), half];
  } else { lay(g.root, [0, -0.4, 0.16]); pad = 1.14; }
  for (let i = 0; i < 14; i++) { obj.updateMatrixWorld(true); e.t = 1.2 + i * 0.05; e.dt = 0.05; g.update(0.05, { anim: 'idle', speed: 0, t: e.t }, e); } if (g.kind === 'whip') coil(g.pieces[0].inst); obj.updateMatrixWorld(true);
  const beams: THREE.Object3D[] = []; obj.traverse(o => { if ((o as THREE.Points).isPoints) o.visible = false; if (o.layers.mask === 1 << GLOW) beams.push(o); }); for (const o of beams) o.removeFromParent();   // 飘散的光点会撑大取景，图标里不要；外发光的光料也用不上
  const bx = new THREE.Box3(); if (win) bx.min.set(-win[2], win[1] - win[2], 0), bx.max.set(win[2], win[1] + win[2], 0);
  else for (const p of [...g.pieces, ...(g.shell ? [{ inst: g.shell }] : [])]) for (const m of p.inst.meshes) { const n = m.geometry.attributes.position.count, d = Math.max(1, Math.floor(n / 900)); for (let i = 0; i < n; i += d) { m.getVertexPosition(i, v); if (v.y < cut) continue; bx.expandByPoint(v.applyMatrix4(m.matrixWorld)); } }
  // 横展的大翼：取单侧特写，斜向右上，羽纹膜骨才看得清
  if (slot === 'wing' && g.wing?.style === 'back' && !PAIR.has(sp) && bx.max.x - bx.min.x > (bx.max.y - bx.min.y) * 1.75) { obj.rotation.z = 0.5; obj.updateMatrixWorld(true); bx.makeEmpty(); pad = 1.04; const o = new THREE.Matrix4().copy(g.root.matrixWorld).invert(), w = new THREE.Vector3(); for (const p of g.pieces) for (const m of p.inst.meshes) for (let i = 0, n = m.geometry.attributes.position.count; i < n; i += 2) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (w.copy(v).applyMatrix4(o).x > 0.12) bx.expandByPoint(v); } }
  return { obj, floor: win ? (Math.min(win[1] - win[2], win[2] > 0.39 ? 0.84 : 9) - win[1]) / win[2] / pad : undefined,   // 带兜帽的高，裁线放低才看得到衣身
    aim(cam) { const w = bx.max.x - bx.min.x, h = bx.max.y - bx.min.y, half = Math.max(w, h) / 2 * pad, D = half / Math.tan(cam.fov * Math.PI / 360) + (win ? 0 : Math.max(0, bx.max.z)); cam.near = D * 0.1; cam.far = D * 4; cam.position.set((bx.min.x + bx.max.x) / 2, (bx.min.y + bx.max.y) / 2, D); cam.rotation.set(0, 0, 0); cam.quaternion.identity(); }, dispose() { man?.dispose(); g.dispose(); sk?.skeleton.dispose(); } };
}

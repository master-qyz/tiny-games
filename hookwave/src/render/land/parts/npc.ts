// 港口人物与猫。每人一个网格一次绘制；呼吸、转头、眨眼、摆手都在顶点着色器里按部位号驱动。
// 模型高约 1.7 米（孩子 1.15），原点在脚底，脸朝 -z。路人整港合成一张网格，见 npc-crowd.ts。
import * as THREE from 'three';
import type { FrameInfo } from '../../engine';
import { hash, Rng } from '../../../core/rng';
import { bake, type V3 } from './geo';
import { Body, dress, HC, hexc, HR, type Mold } from './npc-body';
import { catMold } from './npc-cat';
import { dropFace, faceTex, npcMat, T } from './npc-face';
import { head } from './npc-head';
import { lookOf, type Look, type NpcFace } from './npc-looks';

export type { NpcFace } from './npc-looks';
export interface Npc { object: THREE.Object3D; height: number; /** 头顶上方一点，挂名牌用（局部坐标 y） */ top: number; /** look：要看向的世界坐标，传 null 则自己东张西望；talk：0..1 说话时点头张嘴 */ update(f: FrameInfo, look?: THREE.Vector3 | null, talk?: number): void; dispose(): void }

/** 手里与身上的东西 */
function carry(g: Body, k: Look, hand: V3) {
  const X = new Set(k.props ?? []), lo = g.lo, y = 1.2, fz = -0.15 - (k.belly ?? 0) * 0.1; g.p(0);
  if (X.has('scarf')) { const c = hexc(k.top2), d = hexc(k.hatC ?? '#FFC23C'); g.push(); g.move(0, 1.335, -0.006); g.rotX(Math.PI / 2 - 0.1); g.ink(c, T.KNIT); g.torus(0, 0, 0, 0.098, 0.046, lo ? 10 : 22, lo ? 5 : 8); g.pop(); g.ink(c, T.STRIPE); g.tube([[0.06, 1.31, -0.12], [0.075, 1.18, -0.175], [0.08, 0.98, -0.18 + fz + 0.14]], [0.04, 0.045, 0.048], 6, { cap: true }); g.ink(d, T.KNIT); g.ball(0.08, 0.965, -0.18 + fz + 0.14, 0.046, 0.022, 0.036, 1); }
  if (X.has('belt')) { g.ink(hexc('#8A4E26'), T.CLOTH); g.push(); g.move(0, 0.9, 0); g.scale(1, 1, 0.75); g.lathe([[0.19 * (k.w ?? 1), -0.022], [0.197 * (k.w ?? 1), 0], [0.19 * (k.w ?? 1), 0.022]], 18); g.pop(); g.rbox(-0.2 * (k.w ?? 1), 0.78, 0, 0.07, 0.12, 0.11, 0.02, { seg: 1 }); g.ink(hexc('#FF5A5F'), T.GLOSS); g.beam([-0.2 * (k.w ?? 1), 0.88, -0.02], [-0.2 * (k.w ?? 1), 0.97, -0.025], 0.02); }
  if (X.has('bow')) { g.ink(hexc(k.top2), T.DOTS); for (const s of [1, -1]) g.ball(s * 0.034, 1.315, -0.108, 0.036, 0.026, 0.016, 1, (d) => [d[0], d[1] * (0.5 + Math.abs(d[0]) * 0.7), d[2]]); g.ball(0, 1.315, -0.114, 0.012, 0.013, 0.014, 1); }
  if (X.has('whistle')) { g.ink(hexc('#C6F432'), T.EMIT, 0.4); g.tube([[-0.08, 1.33, -0.07], [-0.04, 1.2, -0.17], [0, 1.13, -0.195], [0.04, 1.2, -0.17], [0.08, 1.33, -0.07]], [0.006, 0.006, 0.006, 0.006, 0.006], 5); g.ink(hexc('#FFC23C'), T.GLOSS); g.ball(0, 1.11, -0.205, 0.026, 0.02, 0.016, 1); }
  if (X.has('tag')) { g.ink([0.62, 0.62, 0.6], T.GLOSS); g.rbox(0.085, 1.13, fz - 0.005, 0.085, 0.055, 0.012, 0.006, { seg: 1 }); g.ink(hexc('#FF5A5F'), T.CLOTH); g.box(0.085, 1.172, fz - 0.013, 0.085, 0.014, 0.004, 63); }
  if (X.has('tape')) { g.ink(hexc('#FFD21F'), T.GLOSS); if (k.hair === 'short' && k.hat === 'trapper') for (const s of [1, -1]) g.beam([s * 0.07, 1.33, -0.09], [s * 0.1, 0.98, -0.19], 0.03, 0.006); else g.rbox(0.1, 1.1, fz - 0.005, 0.07, 0.07, 0.035, 0.02, { seg: 2 }); }
  if (X.has('tally')) { g.ink(hexc('#FFD93B'), T.CLOTH); for (let i = 0; i < 13; i++) g.beam([0.1 + (i % 5) * 0.014, 1.02 - Math.floor(i / 5) * 0.06, -0.162], [0.1 + (i % 5) * 0.014, 1.06 - Math.floor(i / 5) * 0.06, -0.162], 0.005, 0.004); }
  if (X.has('watch') || X.has('steth')) { g.ink(hexc(X.has('watch') ? '#FFC23C' : '#7B4DFF'), X.has('watch') ? T.METAL : T.GLOSS); g.tube([[-0.05, 1.3, -0.1], [-0.09, 1.1, -0.17], [-0.02, 1.0, -0.185], [0.08, 1.05, -0.175]], [0.006, 0.006, 0.006, 0.006], 5); g.ball(0.085, 1.05, -0.18, 0.026, 0.026, 0.01, 1); }
  if (X.has('rope')) { g.ink(hexc('#E8C88A'), T.KNIT); for (let i = 0; i < 3; i++) { g.push(); g.move(-0.04, 1.08 + i * 0.012, 0.01); g.rotZ(0.75); g.rotY(Math.PI / 2 + 0.1 * i); g.scale(0.78, 1, 1); g.torus(0, 0, 0, 0.29 + i * 0.012, 0.022, lo ? 12 : 26, 6); g.pop(); } }
  const [hx, hy, hz] = hand; if (hx || hy) { g.p(2); g.push(); g.move(hx, hy, hz - 0.01);
    if (X.has('hammer')) { g.ink(hexc('#C98A4A'), T.CLOTH); g.beam([0, -0.14, 0], [0, 0.26, -0.03], 0.034); g.ink(hexc('#8A929E'), T.METAL); g.rbox(0, 0.22, -0.03, 0.09, 0.09, 0.2, 0.015, { seg: 1 }); } else if (X.has('lantern')) { g.ink(hexc('#FF3B3B'), T.GLOSS); g.lathe([[0.05, -0.29], [0.06, -0.27], [0.05, -0.25]], 10); g.lathe([[0.055, -0.13], [0.03, -0.1], [0.012, -0.08], [0.012, 0]], 10); g.ink(hexc('#FFD98A'), T.EMIT, 6); g.lathe([[0.042, -0.25], [0.05, -0.19], [0.042, -0.13]], 10); } else if (X.has('book')) { g.rotX(-0.5); g.ink(hexc('#2C7BFF'), T.CLOTH); g.rbox(-0.04, 0.0, -0.03, 0.2, 0.05, 0.26, 0.01, { seg: 1 }); g.ink([0.62, 0.6, 0.54], T.CLOTH); g.box(-0.04, 0.02, -0.03, 0.185, 0.045, 0.265, 63); }
    else if (X.has('jar')) { g.ink(hexc('#7CFFC4'), T.EMIT, 3.4); g.lathe([[0.03, -0.02], [0.06, 0.0], [0.064, 0.09], [0.045, 0.12]], 12); g.ink(hexc('#FFC23C'), T.METAL); g.lathe([[0.05, 0.12], [0.05, 0.145], [0, 0.146]], 12); } else if (X.has('donut')) { g.rotX(0.3); g.ink([0.6, 0.6, 0.58], T.GLOSS); g.lathe([[0, 0.02], [0.15, 0.03], [0.17, 0.045]], 16); g.push(); g.move(0, 0.065, 0); g.rotX(Math.PI / 2); g.ink(hexc('#E8A35A'), T.CLOTH); g.torus(0, 0, 0, 0.062, 0.036, 16, 8); g.ink(hexc('#FF7AB8'), T.GLOSS); g.torus(0, 0, -0.012, 0.062, 0.034, 16, 8); g.pop(); } else if (X.has('broom')) { g.ink(hexc('#FFC23C'), T.GLOSS); g.beam([0, -0.95, -0.02], [0, 0.55, -0.02], 0.032); g.ink(hexc('#FF7A1F'), T.HAIR); g.loft([[-1.03, 0.17, 0.05, -0.02], [-0.9, 0.13, 0.045, -0.02], [-0.78, 0.04, 0.03, -0.02]], { seg: 14 }); }
    else if (X.has('basket')) { g.ink(hexc('#D9A05A'), T.KNIT); g.lathe([[0.09, -0.2], [0.13, -0.06], [0.12, -0.06], [0.08, -0.18]], 12); } g.pop(); }
  if (X.has('rod')) { g.p(5); g.ink(hexc('#19C8E8'), T.GLOSS); g.tube([[-0.3, 0.55, -0.1], [-0.3, 1.2, -0.13], [-0.32, 2.35, -0.2]], [0.017, 0.012, 0.004], 6); g.ink(hexc('#FF7A1F'), T.METAL); g.ball(-0.3, 0.82, -0.15, 0.036, 0.036, 0.03, 1); }
  if (X.has('megaphone')) { g.p(0); g.push(); g.move(0, y - 0.09, -0.25); g.rotX(-Math.PI / 2 + 0.15); g.ink(hexc('#FF3D8B'), T.GLOSS); g.lathe([[0.03, -0.03], [0.05, 0.04], [0.12, 0.13], [0.14, 0.15], [0.115, 0.14], [0.03, 0.03]], lo ? 9 : 18); g.pop(); }
}
/** 轮椅：大轮、紫椅背 */
function chair(g: Body) { g.p(0); for (const s of [1, -1]) { g.push(); g.move(s * 0.29, 0.31, 0.06); g.rotY(Math.PI / 2); g.ink([0.05, 0.05, 0.06], T.GLOSS); g.torus(0, 0, 0, 0.3, 0.022, 28, 6); g.ink([0.6, 0.6, 0.62], T.METAL); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.beam([0, 0, 0], [Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0], 0.006); } g.pop(); g.ink([0.05, 0.05, 0.06], T.GLOSS); g.ball(s * 0.2, 0.06, -0.42, 0.024, 0.06, 0.06, 1); g.ink(hexc('#3FBF7A'), T.CLOTH); g.tube([[s * 0.24, 0.92, 0.2], [s * 0.26, 0.72, 0.16], [s * 0.25, 0.42, 0.14], [s * 0.22, 0.16, -0.36]], [0.022, 0.018, 0.018, 0.016], 7); } g.ink(hexc('#7B4DFF'), T.CLOTH); g.rbox(0, 0.42, 0.18, 0.44, 0.46, 0.05, 0.02, { seg: 2 }); g.rbox(0, 0.38, -0.06, 0.44, 0.07, 0.44, 0.03, { seg: 2 }); }

/** 捏出一个人的网格数据；lo 给路人用 */
export function person(k: Look, seed: number, lo = false): Mold & { g: Body } {
  const g = new Body(seed), sit = !!k.props?.includes('wheelchair'), K = (k.kid ? 0.7 : 1) * (k.h ?? 1), hs = k.kid ? 1.26 : 1.03, drop = sit ? 0.32 : 0, ny = 1.36; g.lo = lo; g.scale(K);
  if (sit) chair(g); const { hand, skin } = dress(g, k, drop); g.push(); g.move(0, ny - drop, 0); g.scale(hs); g.move(0, -ny, 0); head(g, k, skin); g.pop(); g.push(); g.move(0, -drop, 0); carry(g, k, [hand[0], hand[1] + (hand[1] ? drop : 0), hand[2]]); g.pop();
  const m = (y: number) => (ny - drop + (y - ny) * hs) * K, hc = m(HC[1]); return { g, geo: null as never, h: m(HC[1] + HR[1] + 0.05), piv: [0, m(1.375), 0, hc], face: [0, hc - 0.023 * hs * K, 0.272 * hs * K, 0.272 * hs * K], mood: k.mood ?? 0, cat: false };
}
export const bodyAo = (g: Body, lo = false) => bake(g, { cell: lo ? 0.05 : 0.036, dist: 0.34, rays: lo ? 8 : 10, min: 0.4, ground: () => 0 });
const cache = new Map<string, { m: Mold; n: number }>();
/** 按 NpcDef.face 捏一个人（或一只猫）。同一描述共用几何 */
export function createNpc(face: NpcFace, opt: { seed?: number; shadow?: boolean } = {}): Npc {
  const key = JSON.stringify(face), seed = opt.seed ?? hash(key) % 9973; let e = cache.get(key); if (!e) { const m = face.cat ? (catMold(face, seed) as Mold & { g: Body }) : person(lookOf(face, new Rng(hash(key))), seed); bodyAo(m.g); m.geo = m.g.build(); cache.set(key, (e = { m, n: 0 })); } e.n++; const M = e.m;
  const hd = new THREE.Vector4(0, 0, 0, 1), act = new THREE.Vector4(seed % 60, 0, 0, face.cat ? 2.0 : 1.5), ex = { value: M.mood }, mat = npcMat({ uHead: { value: hd }, uPiv: { value: new THREE.Vector4(...M.piv) }, uAct: { value: act }, uFT: { value: faceTex() }, uFaceR: { value: new THREE.Vector4(...M.face) }, uExp: ex });
  const o = new THREE.Mesh(M.geo, mat); o.castShadow = opt.shadow ?? true; o.receiveShadow = true; o.userData.cast = 'near'; o.userData.reflect = false; /* 水里那张倒影又小又糊，人不值得再画一遍 */ const R = new Rng(seed), v = new THREE.Vector3(); let ty = 0, tp = 0, tr = 0, next = 0, blink = 1 + R.next() * 3, syl = 0;
  return {
    object: o, height: M.h, top: M.h + 0.26,
    update(f, look, talk = 0) {
      const k = 1 - Math.exp(-f.dt * 5); if (look) { o.updateWorldMatrix(true, false); v.copy(look); o.worldToLocal(v); v.y -= M.piv[1]; const yaw = Math.atan2(-v.x, -v.z); ty = Math.max(-1.1, Math.min(1.1, yaw)); tp = Math.max(-0.5, Math.min(0.45, Math.atan2(v.y, Math.hypot(v.x, v.z)))); tr = 0; next = f.t + 1; }
      else if (f.t > next) { next = f.t + R.range(1.6, 5); ty = R.chance(0.35) ? 0 : R.range(-0.75, 0.75); tp = R.range(-0.16, 0.1); tr = face.cat ? R.range(-0.2, 0.2) : R.range(-0.05, 0.05); }
      hd.x += (ty - hd.x) * k; hd.y += (tp + talk * Math.sin(f.t * 7) * 0.05 - hd.y) * k; hd.z += (tr - hd.z) * k; if (f.t > blink + 0.13) blink = f.t + R.range(1.5, 5); const shut = f.t > blink; hd.w = shut && face.cat ? 0.08 : 1; act.y += (talk - act.y) * k;
      // 说话时按音节换口型，平时是自己的表情，偶尔眨眼
      if (talk > 0.05) { if (f.t > syl) { syl = f.t + 0.09 + R.next() * 0.1; const q = R.next(); ex.value = q < 0.36 ? 8 : q < 0.66 ? 9 : q < 0.85 ? (M.mood === 5 ? 5 : 1) : 3; } } else ex.value = M.mood; if (shut) ex.value = M.mood === 3 ? 10 : 2;
    },
    dispose() { o.removeFromParent(); mat.dispose(); dropFace(); if (--e!.n <= 0) { M.geo.dispose(); cache.delete(key); } },
  };
}

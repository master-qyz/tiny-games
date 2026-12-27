// 港口路人与闲猫：整港合成一张网格、一次绘制，各走各的，台前的人跟着鼓点晃。
import * as THREE from 'three';
import { Rng } from '../../../core/rng';
import type { V3 } from './geo';
import { bodyAo, person } from './npc';
import type { Body, Mold } from './npc-body';
import { catMold } from './npc-cat';
import { crowdDepth, crowdMat, dropFace } from './npc-face';
import { passer } from './npc-looks';

export interface Folk { p: V3; ry: number; /** 沿朝向来回走的路长 */ walk?: number; dance?: boolean; cat?: boolean }
export interface Crowd { object: THREE.Mesh; tris: number; dispose(): void }
const CATS = ['orange', 'black', 'gray', 'white', 'calico', 'tabby', 'siam'];
export function crowd(folk: readonly Folk[], seed: number, cold: boolean, shadow: boolean): Crowd | null {
  if (!folk.length) return null; const R = new Rng(seed * 31 + 11), ms = folk.map((f, i) => { const m = f.cat ? (catMold({ cat: true, cloth: '#FF3B4E', hair: R.pick(CATS), extra: R.chance(0.45) ? ['fat'] : [] }, seed + i, true) as Mold & { g: Body }) : person(passer(R, cold), seed + i, true); bodyAo(m.g, true); return m; }), nv = ms.reduce((s, m) => s + m.g.n, 0);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), aC = new Uint16Array(nv * 4), aM = new Uint8Array(nv * 4), iP = new Float32Array(nv * 4), iQ = new Float32Array(nv * 4), iF = new Float32Array(nv * 4), idx = new Uint32Array(ms.reduce((s, m) => s + m.g.idx.length, 0)); let v0 = 0, t0 = 0; const box = new THREE.Box3(), sr = (x: number) => Math.round(65535 * Math.min(1, Math.max(0, x)));
  ms.forEach((m, i) => { const g = m.g, f = folk[i]!, ph = R.range(0, 40), sp = R.range(0.75, 1.15), mood = R.pick([0, 1, 1, 3]); for (let k = 0; k < g.idx.length; k++) idx[t0 + k] = g.idx[k]! + v0; t0 += g.idx.length;
    for (let k = 0; k < g.n; k++) { const a = v0 + k; for (let q = 0; q < 3; q++) { pos[a * 3 + q] = g.pos[k * 3 + q]!; nor[a * 3 + q] = g.nor[k * 3 + q]!; aC[a * 4 + q] = sr(g.col[k * 3 + q]!); } aC[a * 4 + 3] = 65535; for (let q = 0; q < 4; q++) aM[a * 4 + q] = Math.max(0, Math.min(255, Math.round(g.mm[k * 4 + q]!))); iP.set([f.p[0], f.p[1], f.p[2], f.ry], a * 4); iQ.set([ph, m.piv[1], f.walk ?? 0, sp], a * 4); iF.set([m.piv[3], m.face[3], f.dance ? 3 : mood, f.dance ? 1 : 0], a * 4); }
    v0 += g.n; const r = (f.walk ?? 0) + 1.5; box.expandByPoint(new THREE.Vector3(f.p[0] - r, f.p[1] - 0.2, f.p[2] - r)); box.expandByPoint(new THREE.Vector3(f.p[0] + r, f.p[1] + 2.4, f.p[2] + r)); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aC', new THREE.BufferAttribute(aC, 4, true)); geo.setAttribute('aM', new THREE.BufferAttribute(aM, 4)); geo.setAttribute('iP', new THREE.BufferAttribute(iP, 4)); geo.setAttribute('iQ', new THREE.BufferAttribute(iQ, 4)); geo.setAttribute('iF', new THREE.BufferAttribute(iF, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingBox = box; geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const mat = crowdMat(), dep = crowdDepth(), o = new THREE.Mesh(geo, mat); o.customDepthMaterial = dep; o.castShadow = shadow; o.receiveShadow = true; o.userData.cast = 'near'; o.userData.reflect = false; /* 水里那张倒影又小又糊，人不值得再画一遍 */ return { object: o, tris: idx.length / 3, dispose() { o.removeFromParent(); geo.dispose(); mat.dispose(); dep.dispose(); dropFace(); } };
}

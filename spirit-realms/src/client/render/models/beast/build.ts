/** 物种 -> 模板(几何/骨骼/贴图集/粒子定义)，按 species+lod 缓存并引用计数。 */
import * as THREE from 'three';
import type { BodyPlan, SpeciesDef } from '../../../../shared/types';
import { mustSpecies } from '../../../../shared/data';
import { Builder, C, mix, rng, type BoneDef, type V3 } from './kit';
import { Atlas, paintEye } from './skin';
import { feat, type Anch, type K, type Pal } from './parts';
import { applyFeatures, ears, whiskers } from './features';
import { STYLE } from './style';
import { quad } from './quad';
import * as M from './plans';
import type { AuraDef } from './material';
import { bossDress } from './variant';
import { buildRig, type Rig } from './anim';

const PLANS: Record<BodyPlan, (k: K) => void> = { ...M.PLANS, quad };
export interface Template { d: SpeciesDef; geo: THREE.BufferGeometry; tex: THREE.CanvasTexture; bones: BoneDef[]; f: number; info: Record<string, any>; halos: Builder['halos']; aura: { d: AuraDef; c: THREE.Color[] } | null; P: Pal; st: K['st']; height: number; radius: number; box: THREE.Box3; tris: number; refs: number; used: number; ms: number; rig: Rig; /** 头部中心与半径(模型坐标)，供头像取景 */ face: { c: V3; r: number } }
const cache = new Map<string, Template>();
const FALL: Partial<Record<string, AuraDef>> = {
  flame: { s: 'flame', n: 16, size: .075, rise: .55, r0: .3, r1: .7, h0: .15, h1: 1.35, wob: 1, c: ['glow', 'accent'], add: 1, a: .85 },
  leaves: { s: 'leaf', n: 14, size: .075, rise: -.22, orbit: .5, r0: .5, r1: .95, h0: .1, h1: 1.35, wob: 1, spin: 1.2, c: ['accent', 'main', 'glow'], add: 0, a: .95 },
  snow: { s: 'flake', n: 14, size: .065, rise: -.2, orbit: .25, r0: .35, r1: .9, h0: .02, h1: 1.35, wob: 1, spin: .6, c: ['glow', '#ffffff'], add: .4, a: .9 },
  sparks: { s: 'spark', n: 9, size: .11, orbit: 1.6, r0: .45, r1: .75, h0: .15, h1: 1.1, wob: 2, spin: 4, tw: 1, c: ['glow', '#ffffff'], add: 1, a: .9 },
  bubbles: { s: 'bubble', n: 11, size: .075, rise: .24, orbit: .35, r0: .4, r1: .85, h0: .05, h1: 1.35, wob: 1.6, c: ['glow', '#ffffff'], add: .5, a: .75 },
  souls: { s: 'soul', n: 7, size: .1, orbit: .7, r0: .6, r1: .9, h0: .3, h1: 1.1, wob: 2, tw: .5, c: ['glow'], add: 1, a: .85 },
  dust: { s: 'puff', n: 8, size: .12, rise: .09, orbit: .4, r0: .45, r1: .85, h0: 0, h1: .45, wob: 1, c: ['glow', 'belly'], add: .2, a: .4 },
  petals: { s: 'petal', n: 13, size: .07, rise: -.2, orbit: .7, r0: .4, r1: .9, h0: .05, h1: 1.3, wob: 1.4, spin: 1.6, c: ['main', 'glow', '#ffffff'], add: 0, a: .95 },
  stars: { s: 'star', n: 13, size: .07, orbit: .22, r0: .5, r1: .95, h0: .1, h1: 1.3, wob: .6, tw: 1, c: ['glow', '#ffffff'], add: 1, a: .95 },
  shadow: { s: 'wisp', n: 10, size: .24, rise: .22, orbit: .5, r0: .3, r1: .7, h0: 0, h1: .95, wob: 1.2, c: ['main', 'accent'], add: .1, a: .5 },
  gears: { s: 'gear', n: 7, size: .1, orbit: .45, r0: .65, r1: .85, h0: .25, h1: 1, wob: .5, spin: 1.4, c: ['belly', 'glow'], add: .25, a: .85 },
  water: { s: 'drop', n: 12, size: .06, orbit: 1.1, r0: .55, r1: .8, h0: .15, h1: 1.05, wob: 1.6, c: ['glow', '#ffffff'], add: .5, a: .85 },
};
const palette = (d: SpeciesDef): Pal => { const c = d.body.colors, main = C(c.main); return { main, belly: C(c.belly), accent: C(c.accent), glow: C(c.glow), eye: C(c.eye), dark: main.clone().multiplyScalar(.32), light: mix(main, C('#ffffff'), .5), ink: C('#1c1420') }; };
export const buildTemplate = (id: string, lod: 0 | 1, boss = false): Template => {
  const t0 = performance.now(), d = mustSpecies(id), B = new Builder(), A = new Atlas(), P = palette(d), pr = { head: 1, body: 1, legs: 1, neck: 1, tail: 1, ears: 1, wings: 1, plump: 1, ...d.body.prop }, st = STYLE[id] ?? {}; B.coarse = lod ? 1.55 : st.coarse ?? 1; B.info.late = [];
  const k: K = { B, A, P, d, pr, st, an: null as unknown as Anch, done: new Set(), lod, R: rng(d.no * 31 + 5) }; st.pal?.(P);
  PLANS[d.body.plan](k); applyFeatures(k, 'pre'); st.paint?.(k);
  for (let i = 0; i < B.info.late.length; i++) B.info.late[i](); if (B.info.eyes) paintEye(A, st.eye ?? 'round', P.eye, { white: st.white, pupil: st.pupil, lid: st.lid ?? P.dark, ring: st.ring });
  if (B.info.earLeaf && !feat(k, 'ears')) ears(k, 'leaf'); if (B.info.whisk && !k.done.has('face:whiskers')) whiskers(k); applyFeatures(k, 'post'); st.extra?.(k); if (boss && !lod) bossDress(k); B.meshAll(lod ? 1900 : 3960, st.min);
  const { geo, f } = B.finish(d.body.size), box = geo.boundingBox!.clone(), au = feat(k, 'aura'), ad = au ? { ...FALL[au], ...st.aura } as AuraDef : null; geo.boundingSphere!.radius *= 1.35;
  const height = Math.max(d.body.size, Math.min(box.max.y, d.body.size * 1.45)), radius = Math.max(.25, B.radius ? B.radius * f : Math.min((box.max.x - box.min.x) / 2, d.body.size * .75));
  const T = { d, geo, tex: A.tex(), bones: B.bones.map(b => ({ ...b, p: b.p.map(v => v * f) as V3 })), f, info: B.info, halos: B.halos.map(h => ({ ...h, p: h.p.map(v => v * f) as V3, r: h.r * f })), aura: ad && { d: ad, c: ad.c.map(c => c.startsWith('#') ? C(c) : P[c as keyof Pal].clone()) }, P, st, height, radius, box, tris: B.tris()[0] + B.tris()[1], refs: 0, used: 0, ms: performance.now() - t0, face: { c: [k.an.hc[0] * f, (k.an.hc[1] - (B.info.ground ?? 0)) * f, k.an.hc[2] * f], r: k.an.hr * f } } as Template; T.rig = buildRig(T); return T;
};
const KEEP = 26;
export const acquire = (id: string, lod: 0 | 1, boss = false): Template => { const key = id + lod + (boss && !lod ? 'b' : ''); let t = cache.get(key); if (!t) cache.set(key, t = buildTemplate(id, lod, boss)); t.refs++; t.used = performance.now(); return t; };
export const release = (t: Template) => { t.refs--; t.used = performance.now(); if (cache.size <= KEEP) return; const free = [...cache].filter(([, x]) => x.refs <= 0).sort((a, b) => a[1].used - b[1].used); for (const [key, x] of free.slice(0, cache.size - KEEP)) { x.geo.dispose(); x.tex.dispose(); cache.delete(key); } };

// 植被：按坡度、高度、噪声成片撒布；近处两档网格，远处用同一株植物渲染出的替身，抖动交叉淡化。
// 每株的矩阵只在镜头移动或转动够多时重新分拣，平时零开销。
import * as THREE from 'three';
import type { EnvState, IslandDef, IslandKind } from '../../../core/types';
import { Rng, hash } from '../../../core/rng';
import type { FrameInfo } from '../../engine';
import { harborPad, landmarkSpot, type IslandCtx, type Part } from '../api';
import { captureMat, getLib, type Lib } from './mat';
import { Plant, SPECS, type Spec } from './plants';
import { drift } from './fx';
import { fbm2 } from './geo';
import { stand } from './landmark';
import { cascades } from './cascade';
import { falls } from './falls';

interface Rule {
  sp: [id: string, w: number][]; step: number; /** 局部密度 0..1，再乘岛的 flora 与画质 */ d: number;
  h: [number, number]; /** 坡度用 tan 表示：1 = 45° */ slope: [number, number]; s: [number, number];
  /** 成片噪声：频率（1/米）、阈值起止；inv 取反（林隙） */ n?: [f: number, lo: number, hi: number, inv?: 1];
  orient?: 'down' | 'wind' | 'wall' | 'normal'; tint?: [number, number, number]; sink?: number; /** 按岛高取比例上限 */ hk?: [number, number]; fixed?: 1; pad?: number; /** 高矮按片走：片心高、片缘矮的幅度，林冠线才有起伏 */ clump?: number;
}
const forest: Rule['n'] = [0.021, 0.3, 0.44];
const RULES: Record<Exclude<IslandKind, 'mirror'>, Rule[]> = {
  tropical: [ // 沙滩后头一整圈椰林，坡上才是杂木；火焰树、三角梅点色
    { sp: [['palmLean', 1]], step: 7.5, d: 1.15, h: [1.7, 3.6], slope: [0, 0.5], s: [0.75, 1.35], n: [0.035, 0.3, 0.44], orient: 'down' }, // 最前一排斜着伸向海
    { sp: [['palm', 4], ['palmYoung', 4], ['palmTall', 2]], step: 5.6, d: 1.05, h: [2.4, 10], slope: [0, 0.7], s: [0.62, 1.42], n: [0.03, 0.3, 0.46], orient: 'down', clump: 0.75 },
    { sp: [['palm', 3], ['palmTall', 4], ['palmYoung', 1]], step: 9, d: 0.7, h: [8, 999], slope: [0, 1.0], s: [0.85, 1.55], n: [0.026, 0.32, 0.48], orient: 'down', clump: 0.5 },
    { sp: [['broadA', 4], ['broadB', 3], ['fig', 3], ['treeFern', 2]], step: 5.6, d: 1.05, h: [5, 999], slope: [0, 1.35], s: [0.62, 1.4], n: forest },
    { sp: [['flame', 3], ['poui', 2], ['jaca', 2], ['bougain', 1]], step: 6.6, d: 1.0, h: [3.4, 999], slope: [0, 1.15], s: [0.8, 1.4], n: [0.017, 0.5, 0.58] },
    { sp: [['pandanus', 2], ['palmLow', 2], ['bougain', 2], ['croton', 1], ['hibiscus', 2]], step: 4.0, d: 0.9, h: [2.6, 9], slope: [0, 0.9], s: [0.8, 1.35], n: [0.045, 0.3, 0.46] },
    { sp: [['shrub', 4], ['banana', 3], ['bigleaf', 2], ['bougain', 2], ['bougOr', 1]], step: 4.2, d: 0.95, h: [4.5, 999], slope: [0, 1.7], s: [0.9, 1.7], n: [0.021, 0.28, 0.44] },
    { sp: [['creeper', 1], ['shoreGrass', 2]], step: 2.6, d: 0.7, h: [1.9, 3.8], slope: [0, 0.4], s: [0.8, 1.5], n: [0.06, 0.4, 0.54], orient: 'normal' },
    { sp: [['grass', 6], ['fern', 3], ['meadow', 1]], step: 2.3, d: 0.75, h: [2.4, 999], slope: [0, 1.1], s: [0.8, 1.6], n: [0.04, 0.3, 0.5], orient: 'normal' },
  ],
  mesa: [ // 柱顶一把把大伞，脚下椰子、树蕨、巨叶
    { sp: [['umbra', 3], ['umbraS', 2]], step: 13, d: 0.85, h: [9, 999], slope: [0, 1.2], s: [0.75, 1.2] },
    { sp: [['umbraS', 3], ['treeFern', 3], ['palm', 2], ['fig', 2]], step: 6.4, d: 0.9, h: [2.8, 999], slope: [0, 1.4], s: [0.7, 1.25], n: [0.024, 0.28, 0.44] },
    { sp: [['palm', 3], ['palmTall', 2]], step: 6, d: 0.95, h: [1.6, 7], slope: [0, 0.7], s: [0.8, 1.25], n: [0.03, 0.3, 0.46], orient: 'down' },
    { sp: [['bigleaf', 4], ['banana', 2], ['bougain', 3], ['shrub', 3], ['bougOr', 1]], step: 3.8, d: 1.0, h: [2, 999], slope: [0, 2.4], s: [0.9, 1.7], n: [0.04, 0.3, 0.46] },
    { sp: [['fern', 4], ['grass', 3], ['meadow', 1]], step: 2.4, d: 0.75, h: [1.8, 999], slope: [0, 1.5], s: [0.8, 1.5], n: [0.04, 0.32, 0.5], orient: 'normal' },
  ],
  volcano: [
    { sp: [['burnt', 3], ['palm', 3], ['flame', 1]], step: 8, d: 0.8, h: [3, 999], hk: [0, 0.4], slope: [0, 1.0], s: [0.7, 1.3], n: [0.02, 0.4, 0.52] },
    { sp: [['bougOr', 2], ['darkbush', 2], ['bougain', 2]], step: 4.6, d: 0.95, h: [2, 60], slope: [0, 1.1], s: [0.7, 1.5], n: [0.03, 0.36, 0.5] },
    { sp: [['redmoss', 1]], step: 2.8, d: 0.9, h: [2.5, 999], hk: [0, 0.7], slope: [0, 1.4], s: [1, 2.3], n: [0.028, 0.44, 0.55], orient: 'normal' },
    { sp: [['fireweed', 3], ['goldtuft', 2]], step: 2.6, d: 0.9, h: [1.8, 90], slope: [0, 1.0], s: [0.8, 1.5], n: [0.035, 0.42, 0.56], orient: 'normal' },
  ],
  wreck: [
    { sp: [['rustTree', 4], ['palm', 2], ['deadTree', 1]], step: 9, d: 0.95, h: [2.2, 999], slope: [0, 1.0], s: [0.7, 1.4], n: [0.02, 0.34, 0.5] },
    { sp: [['bougOr', 2], ['saltbush', 3], ['croton', 2]], step: 4.2, d: 1.5, h: [2, 999], slope: [0, 1.7], s: [0.8, 1.9], n: [0.026, 0.34, 0.5] },
    { sp: [['glasswort', 1]], step: 2.6, d: 1, h: [0.7, 3.6], slope: [0, 0.5], s: [0.8, 1.6], n: [0.04, 0.42, 0.56], orient: 'normal' },
    { sp: [['goldgrass', 4], ['goldtuft', 4]], step: 2.1, d: 1.8, h: [1.0, 999], slope: [0, 1.1], s: [0.8, 1.6], n: [0.03, 0.3, 0.48], orient: 'normal' },
  ],
  storm: [
    { sp: [['windTree', 1]], step: 5.8, d: 1.4, h: [3, 999], slope: [0, 1.8], s: [0.7, 1.6], n: [0.024, 0.3, 0.46], orient: 'wind', sink: 0.3 },
    { sp: [['gorse', 3], ['darkbush', 2]], step: 4.0, d: 1.2, h: [2.2, 999], slope: [0, 2.2], s: [0.8, 1.7], n: [0.03, 0.34, 0.5] },
    { sp: [['tussock', 2], ['goldtuft', 1]], step: 2.2, d: 1.2, h: [1.8, 999], slope: [0, 1.4], s: [0.8, 1.6], n: [0.04, 0.3, 0.5], orient: 'normal' },
  ],
  crystal: [
    { sp: [['jelly', 5], ['jellyBlue', 4], ['shroomBig', 2]], step: 7.6, d: 1.05, h: [2.2, 999], slope: [0, 1.7], s: [0.7, 1.45], n: [0.022, 0.26, 0.42] },
    { sp: [['shroom', 3], ['glowbush', 4]], step: 4.4, d: 0.95, h: [1.6, 999], slope: [0, 2.0], s: [0.6, 1.5], n: [0.034, 0.36, 0.52] },
    { sp: [['glowflower', 3], ['shroomLit', 2], ['nightgrass', 6]], step: 2.3, d: 1, h: [1.3, 999], slope: [0, 1.2], s: [0.8, 1.6], n: [0.035, 0.32, 0.5], orient: 'normal' },
  ],
  ice: [
    { sp: [['lichen', 1]], step: 4, d: 0.9, h: [2.5, 40], slope: [0, 1.2], s: [0.8, 2], n: [0.03, 0.52, 0.6], orient: 'normal' },
    { sp: [['icebloom', 1]], step: 3.4, d: 1.2, h: [1.4, 60], slope: [0, 0.8], s: [0.8, 2.2], n: [0.035, 0.5, 0.6], orient: 'normal' },
  ],
  sky: [
    { sp: [['candyPink', 4], ['candyLav', 3], ['candyMint', 2], ['umbraS', 1]], step: 7.4, d: 0.8, h: [3, 999], slope: [0, 1.3], s: [0.75, 1.5], n: [0.02, 0.34, 0.48] },
    { sp: [['bougain', 2], ['shrub', 2], ['croton', 1]], step: 5, d: 0.5, h: [3, 999], slope: [0, 1.2], s: [0.8, 1.5], n: [0.03, 0.42, 0.54] },
    { sp: [['hangroot', 1]], step: 7, d: 0.9, h: [0.5, 9], slope: [0.5, 99], s: [0.8, 1.3], orient: 'wall' },
    { sp: [['meadow', 3], ['meadowLav', 4], ['wildPink', 3], ['grass', 3]], step: 2.1, d: 1.3, h: [1.8, 999], slope: [0, 1.2], s: [0.9, 1.7], n: [0.04, 0.22, 0.4], orient: 'normal', tint: [0.85, 1.12, 1.1] },
  ],
  home: [
    { sp: [['palm', 5], ['palmTall', 2]], step: 6, d: 0.9, h: [1.6, 7], slope: [0, 0.6], s: [0.8, 1.25], n: [0.03, 0.3, 0.48], orient: 'down' },
    { sp: [['broadA', 4], ['umbraS', 3], ['fig', 2], ['palm', 2]], step: 5.8, d: 1.05, h: [3.8, 999], slope: [0, 1.35], s: [0.6, 1.3], n: forest },
    { sp: [['flame', 2], ['candyPink', 1]], step: 10, d: 0.8, h: [3, 50], slope: [0, 0.8], s: [0.75, 1.15], n: [0.02, 0.44, 0.55] },
    { sp: [['bougain', 3], ['hibiscus', 2], ['shrub', 3], ['pandanus', 1], ['banana', 2], ['croton', 1]], step: 4.2, d: 0.95, h: [2.2, 999], slope: [0, 1.5], s: [0.8, 1.5], n: [0.03, 0.32, 0.48] },
    { sp: [['creeper', 1], ['shoreGrass', 2]], step: 2.8, d: 0.6, h: [1.2, 2.8], slope: [0, 0.4], s: [0.8, 1.5], n: [0.06, 0.42, 0.56], orient: 'normal' },
    { sp: [['grass', 6], ['fern', 1], ['meadow', 2], ['wildPink', 1]], step: 2.2, d: 0.9, h: [2.1, 999], slope: [0, 1.1], s: [0.8, 1.5], n: [0.04, 0.24, 0.42], orient: 'normal' },
  ],
};
const TREE_CAP = { low: 90, mid: 260, high: 520, ultra: 900 }, GND_CAP = { low: 220, mid: 900, high: 2200, ultra: 4200 };

const SH0: THREE.Object3D['onBeforeShadow'] = (_r, _o, _c, _s, g) => g.setDrawRange(g.userData.n, g.userData.s), SH1: THREE.Object3D['onAfterShadow'] = (_r, _o, _c, _s, g) => g.setDrawRange(0, g.userData.n);
interface Cell { s: number; n: number; x: number; y: number; z: number; r: number }
interface Bin { spec: Spec; v: number; mat: Float32Array; col: Float32Array; n: number; cells: Cell[]; imp: number; size: number; m0: THREE.InstancedMesh | null; m1: THREE.InstancedMesh | null }
interface SpeciesGeo { g0: THREE.BufferGeometry; g1: THREE.BufferGeometry | null; slot: number; size: number; dispose(): void }

/** 某种植株的网格与替身，每个海域只造一次 */
function species(lib: Lib, r: THREE.WebGLRenderer, sp: Spec, v: number): SpeciesGeo {
  const key = `plant:${sp.id}#${v}`, hit = lib.store.get(key) as SpeciesGeo | undefined; if (hit) return hit;
  const mk = (d: 0 | 1) => { const g = new Plant(hash(sp.id) + v * 977); sp.build(g, new Rng(hash(sp.id) * 3 + v * 131), d); const n = g.idx.length; if (sp.kind !== 'ground') for (let i = 0; i + 6 <= n; i += 18) for (let k = 0; k < 6; k++) g.idx.push(g.idx[i + k]!); const b = g.build({ norm: true }); b.userData.n = n; b.userData.s = g.idx.length - n; b.setDrawRange(0, n); return b; }; // 索引尾部附一份三分之一的叶片，专给阴影用
  const low = lib.q.level === 'low' && sp.kind !== 'ground', g0 = mk(low ? 1 : 0), g1 = sp.kind === 'tree' ? (low ? g0 : mk(1)) : null, b = g0.boundingBox!, size = Math.max(b.max.y, 2 * Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)) * 1.02;
  let slot = -1; const wall = b.max.y < 1.5 && b.min.y < -3; // 垂藤原点在上，替身不适用，直接用近档淡出
  if (sp.kind !== 'ground' && !wall && lib.slots.size < 32) { slot = lib.slots.size; lib.slots.set(key, slot); const g = low ? mk(0) : g0; capture(lib, r, g, slot, size); if (low) g.dispose(); }
  const o: SpeciesGeo = { g0, g1, slot, size, dispose() { g0.dispose(); g1?.dispose(); } }; lib.store.set(key, o); return o;
}
function capture(lib: Lib, r: THREE.WebGLRenderer, g: THREE.BufferGeometry, slot: number, S: number) {
  let m = lib.store.get('capture') as THREE.ShaderMaterial | undefined; const first = !m; if (!m) lib.store.set('capture', (m = captureMat(lib.leaf)));
  const sc = new THREE.Scene(), o = new THREE.Mesh(g, m), cam = new THREE.OrthographicCamera(-S / 2, S / 2, S, 0, -80, 80), rt = lib.impRT, C = rt.width / 8, old = r.getRenderTarget(), cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); o.frustumCulled = false; sc.add(o);
  r.setClearColor(0, 0); const x = (slot % 8) * C, y = Math.floor(slot / 8) * C; rt.scissorTest = true;
  if (first) { rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height); r.setRenderTarget(rt); r.clear(); }
  rt.viewport.set(x, y, C, C); rt.scissor.set(x, y, C, C); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.setRenderTarget(old); r.setClearColor(cc, ca);
}

export function buildFlora(c: IslandCtx): Part {
  const { engine, def, q } = c, lib = getLib(engine, c.region), group = new THREE.Group(), R = new Rng(def.seed * 7919 + 3), kind = (def.kind === 'mirror' ? 'crystal' : def.kind) as keyof typeof RULES, dens = (def.flora ?? 0.5) * 1.05, pad = harborPad(def), lm = def.landmark ? landmarkSpot(def) : null;
  group.position.set(def.x, 0, def.z); const ext = def.r * 1.22, acc = new Map<string, { m: number[]; c: number[]; key: number[] }>(), H = (x: number, z: number) => c.heightAt(def.x + x, def.z + z);
  const wd = Math.atan2(-0.83, -0.56), up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), V = new THREE.Vector3(), CELL = 38;
  const put = (id: string, v: number, x: number, y: number, z: number, yaw: number, s: number, t: readonly [number, number, number], align?: THREE.Vector3) => {
    const k = id + '#' + v; let a = acc.get(k); if (!a) acc.set(k, (a = { m: [], c: [], key: [] })); Q.setFromAxisAngle(up, yaw); if (align) Q.premultiply(Q2.setFromUnitVectors(up, align)); const sy = s * R.range(0.88, 1.14); M.compose(P.set(x, y, z), Q, V.set(s, sy, s)); for (const e of M.elements) a.m.push(e); a.c.push(t[0], t[1], t[2]); a.key.push((Math.floor((x + ext) / CELL) << 8) | Math.floor((z + ext) / CELL));
  };
  const lmR = lm ? Math.min(45, (def.landmark === 'pools' || def.landmark === 'stiltvillage' ? 32 : def.landmark === 'waterfall' ? 19 : 15) * stand(def.landmark!, def.r, (x, z) => c.heightAt(lm.x + x, lm.z + z) - (c.own?.lm?.y ?? 0)).k) : 0; // 地标会按岛的大小放大，清场跟着放大
  const blocked = (x: number, z: number, m: number) => {
    if (pad) { const px = x - (pad.x - def.x), pz = z - (pad.z - def.z), f = px * pad.dir[0] + pz * pad.dir[1], s = Math.abs(px * pad.dir[1] - pz * pad.dir[0]); if (Math.hypot(px, pz) < pad.pad + m) return true; if (f > 0 && s < pad.pad * 0.8 + m && f < pad.pad * 2.4) return true; if (f < 0 && s < 2.4 && def.kind === 'home') return true; }
    return !!lm && Math.hypot(x - (lm.x - def.x), z - (lm.z - def.z)) < lmR + m * 0.5;
  };
  const islet = def.kind === 'tropical' && def.h < 30; // 小沙洲只长椰子和花，杂木一盖就成了一条暗绿
  RULES[kind].forEach((ru, ri) => {
    if (islet && ru.sp.some(([a]) => a === 'broadA')) return;
    const ground = SPECS[ru.sp[0]![0]]!.kind === 'ground', ql = ground ? Math.min(1, q.flora) : 0.45 + 0.55 * Math.min(1, q.flora), step = ru.step * (def.r > 350 ? 1.5 : 1) * (ground && q.level === 'low' ? 1.6 : 1), n = Math.ceil((2 * ext) / step), big = 1 + (1 - ql) * 0.35, tot = ru.sp.reduce((a, b) => a + b[1], 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -ext + (i + R.next()) * step, z = -ext + (j + R.next()) * step, k = R.next(), pk = R.next(), sc = R.next(), yw = R.next(), v3 = R.next(); if (x * x + z * z > ext * ext) continue;
      let p = ru.d * dens * ql; if (k > p) continue; const h = H(x, z); if (h < ru.h[0] || h > ru.h[1] || (ru.hk && h > def.h * ru.hk[1])) continue;
      if (ru.n) { const f = fbm2(x * ru.n[0] + 40, z * ru.n[0] + 40, def.seed + ri * 0.13, 3); let g = Math.min(1, Math.max(0, (f - ru.n[1]) / (ru.n[2] - ru.n[1]))); if (ru.n[3]) g = 1 - g; p *= g; if (k > p) continue; }
      if (blocked(x, z, ground ? 0 : 4)) continue;
      const e = 1.6, gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz); if (sl < ru.slope[0] || sl > ru.slope[1]) continue;
      // 树种按另一层噪声成簇，不是每棵随机
      let w = ((fbm2(x * 0.03 + 9, z * 0.03, def.seed + 31, 2) * 1.7 - 0.35) * 0.65 + pk * 0.35) * tot, id = ru.sp[0]![0]; for (const s of ru.sp) { id = s[0]; w -= s[1]; if (w <= 0) break; }
      const sp = SPECS[id]!, s = (ru.s[0] + (ru.s[1] - ru.s[0]) * sc) * (ru.clump ? 1 + ru.clump * (fbm2(x * 0.021 + 60, z * 0.021 + 7, def.seed + 77, 2) - 0.5) * 1.7 : 1) * (ground ? 1 : big) * (sp.kind === 'tree' && h < 7 && !ru.orient ? 0.82 : 1), yaw = ru.orient === 'down' ? Math.atan2(gz, -gx) + (yw - 0.5) * 1.6 : ru.orient === 'wind' ? wd + (yw - 0.5) * 0.7 : ru.orient === 'wall' ? Math.atan2(-gx, -gz) + (yw - 0.5) * 0.5 : yw * 6.283;
      const hue = fbm2(x * 0.014 + 3, z * 0.014 + 8, def.seed + 5, 2) - 0.5, l = 0.82 + v3 * 0.36, tb = ru.tint ?? [1, 1, 1], t = [tb[0] * l * (1 + hue * 1.7), tb[1] * l * (1 + hue * 0.35), tb[2] * l * (1 - hue * 1.1)] as const;
      put(id, sp.variants > 1 && yw > 0.5 ? 1 : 0, x, h - (ground ? 0.02 : 0.12 + Math.min(1.2, sl) * 0.35 + (ru.sink ?? 0)), z, yaw, s, t, ru.orient === 'normal' ? nv.set(-gx, 1, -gz).normalize().clone() : undefined);
    }
  });
  // 蘑菇顶、拱顶挑出岩脚之外，高度场里那底下是水：直接照岩体网格栽
  if (c.own && (kind === 'mesa' || kind === 'tropical' || kind === 'home' || kind === 'sky')) for (const [mi, m] of c.own.meshes.entries()) {
    const src = c.own.monos[mi]!; if ((src.kind !== 'tower' && !(src.kind === 'sky' && src.x !== def.x)) || !m.grid) continue; const [nu, nv, lip] = m.grid, P0 = m.pos, W0 = nu + 1, cx = P0[(nv * W0) * 3]!, cz = P0[(nv * W0) * 3 + 2]!, mesa = kind === 'mesa', air = kind === 'sky', area = 3.14 * src.r * src.r, n = Math.round(area * (mesa ? 0.085 : air ? 0.05 : 0.12) * (0.5 + 0.5 * Math.min(1, q.flora)));
    const at = (u: number, t: number): [number, number, number] => { const f = lip + (1 - t) * (nv - lip), j = Math.min(nv - 1, Math.floor(f)), k = f - j, i = Math.floor(u * nu) % nu, a = (j * W0 + i) * 3, b = a + W0 * 3; return [P0[a]! + (P0[b]! - P0[a]!) * k - def.x, P0[a + 1]! + (P0[b + 1]! - P0[a + 1]!) * k, P0[a + 2]! + (P0[b + 2]! - P0[a + 2]!) * k - def.z]; };
    const got: [number, number][] = []; for (let i = 0; i < n; i++) {
      const rim = i % 3 === 2 && i > 5, [x, y, z] = at(R.next(), rim ? R.range(0.84, 0.97) : Math.sqrt(R.next()) * 0.9), pk = R.next(), yw = R.next(), l = 0.86 + R.next() * 0.28; if (blocked(x, z, 2)) continue; const first = i < 1 || (mesa && src.r > 19 && i < 4 + src.r / 6), id = air ? (pk < 0.24 ? 'candyPink' : pk < 0.42 ? 'candyLav' : pk < 0.52 ? 'candyMint' : pk < 0.8 ? 'bougain' : 'shrub') : first && mesa ? (src.r > 13 ? 'umbra' : 'umbraS') : rim ? (pk < 0.55 ? 'bougain' : pk < 0.8 ? 'shrub' : 'bigleaf') : mesa ? (pk < 0.24 ? 'umbraS' : pk < 0.4 ? 'treeFern' : pk < 0.52 ? 'palm' : pk < 0.72 ? 'bougain' : pk < 0.86 ? 'bigleaf' : 'shrub') : pk < 0.22 ? 'palm' : pk < 0.34 ? 'palmYoung' : pk < 0.58 ? 'shrub' : pk < 0.86 ? 'bougain' : 'treeFern', tree = SPECS[id]!.kind === 'tree';
      if (tree && got.some(([a, b]) => Math.hypot(a - x, b - z) < (first ? 12.5 : 6))) continue; if (Math.abs(H(x, z) - y) < 1.5 && !first) continue; if (tree) got.push([x, z]);
      const [gx, , gz] = first && i < 1 ? [cx - def.x + (R.next() - 0.5) * src.r * 0.5, 0, cz - def.z + (R.next() - 0.5) * src.r * 0.5] : [x, 0, z]; put(id, yw > 0.5 && SPECS[id]!.variants > 1 ? 1 : 0, gx, y - 0.35, gz, yw * 6.283, (first && mesa ? Math.min(1.35, Math.max(0.7, src.r / 21)) : 0.7 + pk * 0.4) * (mesa ? 1 : 0.8), [l, l, l]);
    }
  }
  // 拱背：挑朝上的顶点栽一溜花木，拱才不是一条秃梁
  const ARCHED: Partial<Record<IslandKind, string[]>> = { mesa: ['umbraS', 'bougain', 'shrub', 'bigleaf', 'bougain'], tropical: ['palm', 'bougain', 'shrub', 'broadA', 'bigleaf'], home: ['palm', 'bougain', 'shrub', 'broadA', 'bigleaf'], wreck: ['rustTree', 'bougOr', 'goldtuft', 'goldgrass', 'bougOr'], volcano: ['bougOr', 'fireweed', 'redmoss', 'goldtuft', 'bougOr'], storm: ['gorse', 'windTree', 'tussock', 'gorse', 'tussock'] }, onArch = ARCHED[def.kind];
  if (c.own && onArch) for (const [mi, m] of c.own.meshes.entries()) {
    const src = c.own.monos[mi]!; const horn = src.form === 'horn', karst = src.form === 'karst'; if (src.kind !== 'arch' && !horn && !karst) continue; const P0 = m.pos, N0 = m.nor, up0: number[] = [], lo = horn ? src.a! + 6 : karst ? src.y1 * 0.34 : src.y1 * 0.72, nmin = horn ? 64 : 100; for (let i = 0; i < P0.length; i += 3) if (N0[(i / 3) * 4 + 1]! > nmin && P0[i + 1]! > lo) up0.push(i); if (!up0.length) continue;
    const got: [number, number, number][] = [], n = Math.round((karst ? src.r * 3.4 : horn ? src.r * 3.4 : src.r * 0.9 + 6) * (0.5 + 0.5 * Math.min(1, q.flora))); for (let k = 0; k < n; k++) { const i = up0[Math.floor(R.next() * up0.length)]!, x = P0[i]! - def.x + R.range(-1, 1), z = P0[i + 2]! - def.z + R.range(-1, 1), t = R.next(), id = onArch[k < n * 0.14 ? 0 : 1 + Math.floor(t * 4)]!, big = SPECS[id]!.kind === 'tree', yw = R.next(), l = 0.86 + 0.28 * t; if (got.some(([a, b, w]) => Math.hypot(a - x, b - z) < (big ? w + 5 : w * 0.5 + 1))) continue; got.push([x, z, big ? 5 : 1.6]); put(id, yw > 0.5 && SPECS[id]!.variants > 1 ? 1 : 0, x, P0[i + 1]! - 0.3, z, def.kind === 'storm' ? wd : yw * 6.283, 0.7 + 0.5 * t, [l, l, l]); }
  }
  // 港口两侧的框景树：让全景镜头总有近景与边框
  if (pad && dens > 0.12) {
    const F: Partial<Record<IslandKind, string[]>> = { home: ['palmTall', 'flame', 'palm'], tropical: ['palmTall', 'palm', 'flame'], mesa: ['umbraS', 'palmTall', 'treeFern'], volcano: ['palm', 'burnt', 'flame'], wreck: ['rustTree', 'palm', 'rustTree'], storm: ['windTree', 'windTree', 'windTree'], crystal: ['jelly', 'jellyBlue', 'shroomBig'], sky: ['candyPink', 'candyLav', 'candyMint'] };
    const f = F[def.kind]; if (f) { const fx = pad.dir[0], fz = pad.dir[1], rx = fz, rz = -fx, X0 = pad.x - def.x, Z0 = pad.z - def.z, P2 = pad.pad;
      for (const [a, b, id, s] of [[-0.99, 0.1, 0, 1.15], [-0.82, -0.55, 1, 1], [0.95, -0.25, 1, 1.05], [0.72, -0.72, 0, 1.2], [1.02, 0.2, 2, 1], [-0.45, -0.96, 2, 1.1], [0.3, -1.02, 0, 0.95], [-1.05, -0.2, 2, 0.9]] as [number, number, number, number][]) { const x = X0 + (rx * a + fx * b) * P2, z = Z0 + (rz * a + fz * b) * P2, h = H(x, z); if (h > 0.9) put(f[id]!, 0, x, h - 0.25, z, def.kind === 'storm' ? wd : R.range(0, 6.28), s, [1, 1, 1]); } }
  }
  // ── 打包成分格实例 ──
  const bins: Bin[] = []; let nImp = 0; const cap = TREE_CAP[q.level], gcap = GND_CAP[q.level], sh = q.shadow > 0;
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => { const o = new THREE.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); o.instanceColor.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = cast && sh; o.receiveShadow = sh; o.customDepthMaterial = lib.leafDepth; if (cast && sh) { o.onBeforeShadow = SH0; o.onAfterShadow = SH1; } o.matrixAutoUpdate = false; group.add(o); return o; };
  for (const [k, a] of acc) {
    const [id, v] = k.split('#') as [string, string], spec = SPECS[id]!, n = a.key.length, ord = Array.from({ length: n }, (_, i) => i).sort((p, r) => a.key[p]! - a.key[r]!), mat = new Float32Array(n * 16), col = new Float32Array(n * 3), cells: Cell[] = [], sg = species(lib, engine.renderer, spec, Number(v));
    ord.forEach((o, i) => { for (let e = 0; e < 16; e++) mat[i * 16 + e] = a.m[o * 16 + e]!; for (let e = 0; e < 3; e++) col[i * 3 + e] = a.c[o * 3 + e]!; const kk = a.key[o]!; if (!i || a.key[ord[i - 1]!] !== kk) cells.push({ s: i, n: 0, x: 0, y: 0, z: 0, r: 0 }); cells[cells.length - 1]!.n++; });
    for (const e of cells) { let y0 = 1e9, y1 = -1e9; for (let i = e.s; i < e.s + e.n; i++) { e.x += mat[i * 16 + 12]! / e.n; e.z += mat[i * 16 + 14]! / e.n; y0 = Math.min(y0, mat[i * 16 + 13]!); y1 = Math.max(y1, mat[i * 16 + 13]!); } e.y = (y0 + y1) / 2; for (let i = e.s; i < e.s + e.n; i++) e.r = Math.max(e.r, Math.hypot(mat[i * 16 + 12]! - e.x, mat[i * 16 + 13]! - e.y, mat[i * 16 + 14]! - e.z)); e.r += sg.size; }
    const g = spec.kind === 'ground'; if (sg.slot >= 0) nImp += n;
    bins.push({ spec, v: Number(v), mat, col, n, cells, imp: sg.slot < 0 ? -1 : sg.slot + (spec.kind === 'mid' ? 32 : 0), size: sg.size, m0: inst(sg.g0, lib.leafMat[g ? 2 : 0], Math.min(n, g ? gcap : cap), !g), m1: sg.g1 ? inst(sg.g1, lib.leafMat[1], Math.min(n, cap * 3), true) : null });
  }
  // 远景替身：一座岛一次绘制
  let imp: THREE.Mesh | null = null, iP!: THREE.InstancedBufferAttribute, iD!: THREE.InstancedBufferAttribute;
  if (nImp) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); iP = new THREE.InstancedBufferAttribute(new Float32Array(nImp * 4), 4); iD = new THREE.InstancedBufferAttribute(new Float32Array(nImp * 4), 4); iP.setUsage(THREE.DynamicDrawUsage); iD.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', iP); g.setAttribute('iD', iD); g.instanceCount = 0; imp = new THREE.Mesh(g, lib.imp); imp.frustumCulled = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, def.h * 0.4, 0), def.r * 1.3 + 20); group.add(imp); }

  const fall = cascades(c, lib); if (fall) group.add(fall.object); const water = falls(c, c.mats ?? null); // 瀑布用世界坐标，自己抵消岛心位移
  if (water) { water.object.position.set(-def.x, 0, -def.z); group.add(water.object); }
  const last = new THREE.Vector3(1e9, 0, 0), ld = new THREE.Vector3(), dir = new THREE.Vector3(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(); let D = 1e9, farDone = false;
  const rebin = (cam: THREE.PerspectiveCamera) => {
    const f1 = lib.fade.a, f2 = lib.fade.b, gd = lib.fade.g, cx = cam.position.x - def.x, cy = cam.position.y, cz = cam.position.z - def.z, far = D - def.r * 1.3 > f2 + 10; let ni = 0; if (far && farDone) return; farDone = far;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const push = (b: Bin, i: number) => { const o = i * 16, s = Math.hypot(b.mat[o]!, b.mat[o + 2]!), k = ni * 4, c0 = i * 3; iP.array[k] = b.mat[o + 12]!; iP.array[k + 1] = b.mat[o + 13]!; iP.array[k + 2] = b.mat[o + 14]!; iP.array[k + 3] = s * b.size; iD.array[k] = b.imp; iD.array[k + 1] = b.col[c0]! * (b.mat[o]! > 0 ? 1 : -1); iD.array[k + 2] = b.col[c0 + 1]!; iD.array[k + 3] = b.col[c0 + 2]!; ni++; };
    for (const b of bins) {
      const m0 = b.m0!, m1 = b.m1, g = b.spec.kind === 'ground', out0 = (g ? gd : f1) + 4, in1 = f1 * 0.96 - 4, out1 = f2 + 4, inI = (b.m1 ? f2 * 0.975 : f1 * 0.96) - 4; let n0 = 0, n1 = 0; const c0 = m0.instanceMatrix.count, c1 = m1?.instanceMatrix.count ?? 0;
      if (far) { if (b.imp >= 0) for (let i = 0; i < b.n; i++) push(b, i); }
      else for (const e of b.cells) {
        const d = Math.hypot(e.x - cx, e.y - cy, e.z - cz), dn = d - e.r, dx = d + e.r; if (g && dn > gd) continue; if (dn > inI && b.imp < 0 && !g && dn > out0) continue;
        sph.center.set(e.x + def.x, e.y, e.z + def.z); sph.radius = e.r + (dn < 60 && sh ? 22 : 6); if (!fr.intersectsSphere(sph)) continue;
        if (dn > out1 || (!m1 && dn > out0)) { if (b.imp >= 0) for (let i = e.s; i < e.s + e.n; i++) push(b, i); continue; }
        for (let i = e.s; i < e.s + e.n; i++) { const o = i * 16, t = Math.hypot(b.mat[o + 12]! - cx, b.mat[o + 13]! - cy, b.mat[o + 14]! - cz);
          if (t < out0 && n0 < c0) { m0.instanceMatrix.array.set(b.mat.subarray(o, o + 16), n0 * 16); m0.instanceColor!.array.set(b.col.subarray(i * 3, i * 3 + 3), n0 * 3); n0++; }
          if (m1 && t > in1 && t < out1 && n1 < c1) { m1.instanceMatrix.array.set(b.mat.subarray(o, o + 16), n1 * 16); m1.instanceColor!.array.set(b.col.subarray(i * 3, i * 3 + 3), n1 * 3); n1++; }
          if (t > inI && b.imp >= 0) push(b, i); }
        void dx;
      }
      flush(m0, n0); if (m1) flush(m1, n1);
    }
    if (imp) { (imp.geometry as THREE.InstancedBufferGeometry).instanceCount = ni; imp.visible = ni > 0; for (const a of [iP, iD]) { a.clearUpdateRanges(); a.addUpdateRange(0, ni * 4); a.needsUpdate = true; } }
  };
  const flush = (o: THREE.InstancedMesh, n: number) => { if (!n && !o.count) return; o.count = n; o.visible = n > 0; if (!n) return; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, n * 16); o.instanceMatrix.needsUpdate = true; o.instanceColor!.clearUpdateRanges(); o.instanceColor!.addUpdateRange(0, n * 3); o.instanceColor!.needsUpdate = true; };
  // 飘落花瓣、萤光
  const dr = def.kind === 'sky' ? drift(def, H, { n: Math.round(420 * q.fx), kind: 'petal', color: [0.85, 0.45, 0.5], seed: def.seed }) : def.kind === 'crystal' || def.kind === 'mirror' ? drift(def, H, { n: Math.round(300 * q.fx), kind: 'firefly', color: [0.35, 1.0, 0.85], seed: def.seed }) : null; if (dr) group.add(dr.object);
  group.userData.sites = bins; // 给 dev/scene 的 __coast() 量岸线密度
  return {
    object: group,
    update(_e: EnvState, f: FrameInfo) { const cam = f.camera; cam.updateMatrixWorld(); D = Math.hypot(cam.position.x - def.x, cam.position.z - def.z); cam.getWorldDirection(dir); if (last.distanceToSquared(cam.position) > 6 || ld.dot(dir) < 0.9985) { last.copy(cam.position); ld.copy(dir); rebin(cam); } if (dr) dr.object.visible = D < def.r + 260; },
    lod(d) { D = d; fall?.lod(d); water?.lod(d); },
    dispose() { group.removeFromParent(); for (const b of bins) { b.m0?.dispose(); b.m1?.dispose(); } imp?.geometry.dispose(); dr?.dispose(); fall?.dispose(); water?.dispose(); lib.release(); },
  };
}
export type { IslandDef };

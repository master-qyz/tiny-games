import * as THREE from 'three';
import { cleanAvatar, morphs, slots, type Avatar, type AvatarColors, type SlotKey } from '../../../../shared/avatar';
import type { MatU } from '../gear/mat';
import { apose } from './avatar-index';
import { drawFace, type FaceSpec } from './avatar-face';
import type { AvatarAssets, Part, Zone } from './avatar-load';
import type { Dressed } from './garb';
import { avatarMat } from './avatar-mat';
import { bustInk, hairRamp } from './bust';
import { FACE, faceOffset, type Face } from './face';
import { press } from './hats';
import type { HatKind } from './hat-kinds';
import { CHEST_Y, FIG, V2_BONES, type Skel } from './rig';

// 外张的手脚连同袖口、手指都用导出时的世界矩阵，避免重算角度引入误差。
const inv = V2_BONES.map(b => new THREE.Matrix4().fromArray([...apose[b.name], 0, 0, 0, 1]).transpose().invert());
export const avatarSkeleton = (sk: Skel) => new THREE.Skeleton(sk.bones, inv.map(m => m.clone()));

const faces = new Map<string, { tex: THREE.Texture; refs: number }>();
function portrait(a: Avatar, parts: Part[]) {
  const zone = (slot: string, name: string) => parts.find(p => p.info.slot === slot)?.info.zones.find(z => z.name === name)?.hex;
  const spec = { ...a.f, fem: a.b === 'f', iris: a.k.iris || (a.b === 'f' ? '#c45139' : '#995034'), brow: a.k.hair || parts.find(p => p.info.look)?.info.look!.brow || zone('hair', 'hair') || '#372733', skin: a.k.skin || zone('head', 'skin') || '#ffe1cd' } as FaceSpec;
  const key = JSON.stringify(spec);
  let entry = faces.get(key);
  if (!entry) {
    const w = 384, h = 244, cv = document.createElement('canvas'); cv.width = w * 4; cv.height = h * 2;
    const g = cv.getContext('2d')!;
    for (const f of Object.keys(FACE) as Face[]) {
      g.save(); g.translate(w * (FACE[f] % 4), h * (FACE[f] >> 2)); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      drawFace(g, w, h, spec, f); g.restore();
    }
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    entry = { tex, refs: 0 }; faces.set(key, entry);
  }
  entry.refs++;
  return { tex: entry.tex, free() { if (!--entry.refs) { faces.delete(key); entry.tex.dispose(); } } };
}

interface Shape {
  attributes: Record<string, THREE.BufferAttribute>; full: THREE.BufferAttribute; low: THREE.BufferAttribute;
  palette: Zone[]; /** 每个色区属于哪个部件(单件染色用) */ of: string[]; zones: Uint16Array; refs: number;
}
type Dye = NonNullable<Dressed['d']>;
const KEY = Object.fromEntries(Object.entries(slots).map(([k, v]) => [v, k])) as Record<string, SlotKey>;
export interface Merged { main: THREE.BufferGeometry; low: THREE.BufferGeometry; refs: number; dye(k: AvatarColors, d?: Dye): Merged; free(): void }
const shapes = new Map<string, Shape>(), looks = new Map<string, Merged>();
/** 手部校准：导出的手外旋了约 48 度，拇指朝外、弯指时四指横着散开。绕前臂中线转回拇指朝前、掌心贴腿，腕部渐进；四指同时并拢 */
const ARMS = (['L', 'R'] as const).map(n => {
  const on = V2_BONES.map(b => b.name === 'fore' + n || b.name === 'hand' + n ? 1 : b.name === 'fing' + n ? 2 : 0), i = V2_BONES.findIndex(b => b.name === 'fore' + n);
  return { on, to: inv[i], back: inv[i].clone().invert(), q: n === 'L' ? -1 : 1 };
}), WRIST = 48 * Math.PI / 180, wv = new THREE.Vector3();
function wrists(pos: Float32Array, nor: Int16Array, joints: Uint8Array, weights: Uint8Array, b: Avatar['b']) {
  const cz = b === 'f' ? .027 : .016;
  for (const { on, to, back, q } of ARMS) for (let i = 0; i < pos.length / 3; i++) {
    let w = 0, f = 0; for (let j = i * 4; j < i * 4 + 4; j++) { const k = on[joints[j]]; if (k) w += weights[j]; if (k === 2) f += weights[j]; }
    if (w < 128) continue; wv.fromArray(pos, i * 3).applyMatrix4(to);
    let t = Math.min(1, Math.max(0, (-.14 - wv.y) / .085)); if (!t) continue; t = t * t * (3 - 2 * t) * WRIST * q;
    const c = Math.cos(t), s = Math.sin(t), x = wv.x, z = wv.z - cz; wv.x = x * c + z * s; wv.z = z * c - x * s;
    if (f) wv.z *= 1 - .3 * f / 255 * Math.min(1, Math.max(0, (-.27 - wv.y) / .08));
    wv.z += cz; wv.applyMatrix4(back).toArray(pos, i * 3);
    wv.fromArray(nor, i * 3).transformDirection(to); const nx = wv.x, nz = wv.z; wv.x = nx * c + nz * s; wv.z = nz * c - nx * s;
    wv.transformDirection(back).multiplyScalar(32767).toArray(nor, i * 3);
  }
}
function merge(parts: Part[], a: Avatar, hide: string[], under?: string): Shape {
  const worn = parts.filter(p => !under || ['body', 'head', 'hair', 'shoes'].includes(p.info.slot));
  const flags = new Set(hide), covered = new Set<string>(), bare = !under && worn.some(p => p.info.bare);   // 短裤下面露腿：大腿上的打底按肤色画
  const masks = worn.map(({ info }) => {
    const off = info.subs.map(s => s.hideWith.some(h => flags.has(h) || h !== info.slot && worn.some(p => p.info.slot === h)));
    // 袖口或裤腿被卸下后，原本由它遮住的肢体必须补回来。
    if (!off.every(Boolean)) for (const r of info.hides) {
      if (flags.has('sleeve') && /arm/.test(r) || flags.has('skirt') && /thigh|shin/.test(r) || flags.has('collar') && r === 'neck') continue;
      covered.add(r);
    }
    return off;
  });
  const n = worn.reduce((s, p) => s + p.zone.length, 0), pos = new Float32Array(3 * n), nor = new Int16Array(3 * n), uv = new Uint16Array(2 * n), fx = new Uint8Array(3 * n), joints = new Uint8Array(4 * n), weights = new Uint8Array(4 * n);
  const full: number[] = [], low: number[] = [], palette: Zone[] = [], of: string[] = [], zones = new Uint16Array(n);
  let start = 0, waist = 0;
  const low0 = worn.find(p => p.info.slot === 'bottom'), coat = worn.find(p => p.info.slot === 'top')?.info.id.slice(-1);
  if (low0) { const v = low0.alt && low0.info.body !== a.b ? low0.alt : low0.pos; for (let i = 1; i < v.length; i += 3) waist = Math.max(waist, v[i]); }
  worn.forEach((p, k) => {
    const { info, region } = p, off = masks[k], hideRegion = info.regions?.map(r => covered.has(r));
    const add = (src: Uint16Array, dst: number[]) => {
      for (let i = 0; i < src.length; i += 3) {
        const v = src[i]; if (off[p.sub[v]] || region && hideRegion?.[region[v]]) continue;
        dst.push(start + v, start + src[i + 1], start + src[i + 2]);
      }
    };
    add(p.idx, full); add(p.low, low);
    pos.set(p.alt && info.body !== a.b ? p.alt : p.pos, start * 3); nor.set(p.nor, start * 3); uv.set(p.uv, start * 2);
    joints.set(p.joints, start * 4); weights.set(p.weights, start * 4);
    p.delta.forEach((d, j) => { const t = a.f[morphs[j]]; if (t) for (let i = 0; i < d.length; i++) pos[start * 3 + i] += d[i] * t; });
    if (info.slot === 'top' && waist) {   // 内搭塞进裤腰、裙腰：换了别的下装也不从腰线透出来
      const inner = info.subs.findIndex(s => s.name === 'inner');
      if (inner >= 0) for (let i = 0; i < p.sub.length; i++) if (p.sub[i] === inner) {
        const j = (start + i) * 3, t = Math.min(1, Math.max(0, (waist + .008 - pos[j + 1]) / .025)), k = 1 - .13 * t * t * (3 - 2 * t);
        pos[j] *= k; pos[j + 2] = (pos[j + 2] - .015) * k + .015;
      }
    }
    if (info.slot === 'cape' && coat && coat !== info.id.slice(-1)) for (let i = 0; i < p.sub.length; i++) {   // 披肩罩在别套上衣外面时放宽一圈，盘扣、袖山不顶穿
      const j = (start + i) * 3, r = Math.hypot(pos[j], pos[j + 2]) || 1; pos[j] *= 1 + .011 / r; pos[j + 1] += .006; pos[j + 2] *= 1 + .014 / r;
    }
    const base = palette.length, head = info.slot === 'head', hood = info.slot === 'hair' && flags.has('hood'), hat = info.slot === 'hair' ? hide.find(h => h.startsWith('hat:'))?.slice(4) as HatKind | undefined : undefined;
    palette.push(...info.zones); while (of.length < palette.length) of.push(info.slot);
    const suit = under && info.slot === 'body' ? palette.push({ name: 'under', hex: under, dye: null }) - 1 : -1;
    const extend = info.regions?.map(r => /^(uarm|farm|thigh|shin|foot)/.test(r)), leg = bare ? info.regions?.map(r => /^thigh/.test(r)) : undefined, flesh = base + info.zones.findIndex(z => z.name === 'skin');
    for (let i = 0; i < p.zone.length; i++) {
      const v = start + i, z = info.zones[p.zone[i]];
      zones[v] = suit >= 0 && (z.name === 'suit' || region && extend?.[region[i]]) ? suit : region && leg?.[region[i]] ? flesh : base + p.zone[i];
      fx[v * 3] = z.glow ? 200 : p.shade[i];   /* 200 = 自发光 */ fx[v * 3 + 1] = p.ink[i]; fx[v * 3 + 2] = +head;
      if (hat) { const j = v * 3, q = press(hat, [pos[j], pos[j + 1], pos[j + 2]]); if (Math.abs(q[0] - pos[j]) + Math.abs(q[1] - pos[j + 1]) + Math.abs(q[2] - pos[j + 2]) > .004) fx[j + 1] = 0; pos.set(q, j); }
      if (hood) {
        const j = v * 3, x = pos[j], y = pos[j + 1] - 1.578, z = pos[j + 2] + .016;
        const l = Math.hypot(x / .125, Math.max(y, 0) / .151, z / .14), r = z > Math.abs(x) && y < .08 ? 1.15 : 1;
        if (l > r) { pos[j] *= r / l; pos[j + 2] = z * r / l - .016; if (y > 0) pos[j + 1] = 1.578 + y * r / l; fx[v * 3 + 1] = 0; }
      }
    }
    start += p.zone.length;
  });
  // 肩领校准：只抬胸骨带动的那部分，手臂、脖子、披风由骨架抬；从胸口往上渐进，腰线不动
  const { LIFT, NAPE } = FIG[a.b], chest = V2_BONES.findIndex(b => b.name === 'chest');
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if (joints[i * 4 + j] === chest && weights[i * 4 + j]) {
    const t = Math.min(1, Math.max(0, (pos[i * 3 + 1] - CHEST_Y) / .21)), r = Math.min(1, Math.max(0, (.125 - Math.hypot(pos[i * 3], pos[i * 3 + 2] + .02)) / .07)); pos[i * 3 + 1] += (LIFT + NAPE * r * r * (3 - 2 * r)) * weights[i * 4 + j] / 255 * t * t * (3 - 2 * t); break;
  }
  wrists(pos, nor, joints, weights, a.b);
  const attributes: Shape['attributes'] = {}, attr = (key: string, v: THREE.TypedArray, size: number, norm = false) => attributes[key] = new THREE.BufferAttribute(v, size, norm);
  attr('position', pos, 3); attr('normal', nor, 3, true); attr('uv', uv, 2, true); attr('aFx', fx, 3); attr('skinIndex', joints, 4); attr('skinWeight', weights, 4, true);
  // 暗部保留原画的冷暖比，改色和混入贴花后仍能共用。
  const skin = worn.find(p => p.info.slot === 'head')?.info.zones.find(z => z.name === 'skin');
  const tones = palette.map(zone => {
    const z = zone.name === 'skin' ? skin ?? zone : zone;
    if (!z.shadeHex) return new THREE.Color(.61, .565, .645);
    const a = new THREE.Color(z.hex), b = new THREE.Color(z.shadeHex);
    return b.setRGB(b.r / Math.max(.001, a.r), b.g / Math.max(.001, a.g), b.b / Math.max(.001, a.b));
  });
  const shade = attr('aTone', new Uint16Array(3 * n), 3, true);
  for (let i = 0; i < n; i++) {
    const c = tones[zones[i]];
    shade.setXYZ(i, Math.min(1, c.r / 4), Math.min(1, c.g / 4), Math.min(1, c.b / 4));
  }
  const index = (v: number[]) => new THREE.BufferAttribute(n > 65535 ? new Uint32Array(v) : new Uint16Array(v), 1);
  return { attributes, full: index(full), low: index(low), palette, of, zones, refs: 0 };
}

const DYE = { main: 0, sub: 1, trim: 2 } as const;
function paint(s: Shape, attr: THREE.BufferAttribute, k: AvatarColors, d?: Dye) {
  const hi = k.hair && hairRamp(k.hair)[3], skin = k.skin || s.palette.find(z => z.name === 'skin' && z.shadeHex)?.hex || s.palette.findLast(z => z.name === 'skin')?.hex;
  const palette = s.palette.map((z, i) => {
    const own = z.dye && d?.[KEY[s.of[i]]]; if (own) return new THREE.Color(own[DYE[z.dye!]]);
    const name = z.tint ?? z.name;
    if (hi && (name === 'hairHi' || name === 'hi')) return hi;
    const c = name === 'hair' ? k.hair : name === 'hairTip' || name === 'tip' ? k.tip : name === 'skin' ? skin : z.dye && k[z.dye];
    return new THREE.Color(c || z.hex);
  });
  for (let i = 0; i < s.zones.length; i++) { const c = palette[s.zones[i]]; attr.setXYZ(i, c.r, c.g, c.b); }
  attr.needsUpdate = true;
}
export function takeAvatar(parts: Part[], a: Dressed, hide: string[] = [], stage = false): Merged {
  // 舞台和主画面各有 WebGL 上下文，跨画布共用会让立绘关掉后仍占着显存。
  const key = JSON.stringify([stage, parts.map(p => p.info.id), a.b, morphs.map(k => a.f[k]), [...hide].sort()]);
  let id = key + JSON.stringify([a.k, a.d]);
  const hit = looks.get(id); if (hit) { hit.refs++; return hit; }
  let s = shapes.get(key);
  if (!s) { s = merge(parts, a, hide, hide.find(h => h.startsWith('under:'))?.slice(6)); shapes.set(key, s); }
  s.refs++;
  const col = new THREE.BufferAttribute(new Uint16Array(s.zones.length * 3), 3, true);
  const geo = (idx: THREE.BufferAttribute) => {
    const g = new THREE.BufferGeometry(); g.attributes = { ...s.attributes, aCol: col }; g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.7);
    return g;
  };
  const m: Merged = { main: geo(s.full), low: geo(s.low), refs: 1,
    dye(k, d) {
      const next = key + JSON.stringify([k, d]); if (id === next) return m;
      // 共用时只分离颜色，若有人已经穿着目标色就直接换引用。
      if (m.refs > 1 || looks.has(next)) { const g = takeAvatar(parts, { ...a, k, d }, hide, stage); m.free(); return g; }
      looks.delete(id); id = next; paint(s, col, k, d); looks.set(id, m); return m;
    },
    free() {
      if (--m.refs) return;
      if (looks.get(id) === m) looks.delete(id);
      if (!--s.refs) shapes.delete(key);
      for (const g of [m.main, m.low]) {
        // three 会一并删除几何引用的所有 GPU 缓冲，别让别人的 VAO 指向已释放的顶点。
        if (s.refs) { g.setIndex(null); g.attributes = { aCol: col }; }
        g.dispose();
      }
    },
  };
  paint(s, col, a.k, a.d); looks.set(id, m); return m;
}

export class AvatarModel {
  readonly root = new THREE.Group();
  readonly u: MatU;
  readonly main: THREE.SkinnedMesh;
  readonly hull: THREE.SkinnedMesh;
  private geo: Merged;
  private ft: ReturnType<typeof portrait>;
  private far = false;
  private hide: string[] = [];
  constructor(private assets: AvatarAssets, private a: Dressed, sk: Skel, private stage = false) {
    this.ft = portrait(a, assets.parts);
    this.u = { uGlow: { value: 1 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uEdge: { value: new THREE.Color('#fff') }, uFade: { value: 1 }, uFace: { value: this.ft.tex }, uFrame: { value: new THREE.Vector2() }, uRim: { value: 0 }, uHide: { value: 0 }, uAura: { value: new THREE.Vector4(1, 1, 1, 0) }, uClad: { value: 0 } };
    this.geo = takeAvatar(assets.parts, a, [], stage);
    const skeleton = avatarSkeleton(sk), mk = (ink: boolean) => {
      const mat = avatarMat(this.u, assets.atlas, ink), m = new THREE.SkinnedMesh(this.geo.main, mat);
      m.bind(skeleton, new THREE.Matrix4()); m.castShadow = m.userData.cs = !ink; m.receiveShadow = true; m.boundingSphere = m.geometry.boundingSphere!.clone();
      this.root.add(m); return m;
    };
    this.main = mk(false); this.hull = mk(true);
    // 隐身时借描边的一遍先写深度，避免透过后脑看到眼睛。
    (this.hull.material as THREE.Material).userData.avatarInk = true; this.hull.renderOrder = -.5;
    Object.defineProperty(this.hull, 'visible', { get: () => (this.hull.material as THREE.Material).transparent || bustInk.on && !this.far, set() {} });
  }
  /** 只当遮光板、投影用的省面几何 */ get lite() { return this.geo.low; }
  get tris() { return this.main.geometry.index!.count / 3; }
  each(f: (u: MatU) => void) { f(this.u); }
  face(f: Face) { faceOffset(f, this.u.uFrame.value); }
  thin(on: boolean) { this.far = on; this.main.geometry = this.hull.geometry = on ? this.geo.low : this.geo.main; }
  wear(hide: string[]) {
    if (this.hide.join() === hide.join()) return;
    const g = takeAvatar(this.assets.parts, this.a, hide, this.stage); this.geo.free(); this.geo = g; this.hide = [...hide]; this.thin(this.far);
  }
  /** 换一身：部件已载好的扮相(同体型、同五官) */
  dress(assets: AvatarAssets, a: Dressed, hide: string[]) { const g = takeAvatar(assets.parts, a, hide, this.stage); this.geo.free(); this.geo = g; this.assets = assets; this.a = a; this.hide = [...hide]; this.thin(this.far); }
  dye(k: Partial<AvatarColors>) {
    const a: Dressed = { ...this.a, k: cleanAvatar({ ...this.a, k: { ...this.a.k, ...k } }).k }, ft = portrait(a, this.assets.parts);
    this.ft.free(); this.ft = ft; this.u.uFace.value = ft.tex;
    this.geo = this.geo.dye(a.k, a.d); this.thin(this.far); this.a = a;
  }
  recolor(a: Dressed) {
    if (JSON.stringify({ ...a, k: this.a.k }) !== JSON.stringify(this.a)) return false;
    this.dye(a.k); return true;
  }
  dispose() {
    this.root.removeFromParent(); this.geo.free(); this.ft.free(); this.main.skeleton.dispose();
    for (const m of [this.main, this.hull]) (m.material as THREE.Material).dispose();
  }
}

import * as THREE from 'three';
import type { PlayerSave } from '../../../../shared/types';
import { avatarOf, morphs, presets, slotKeys, type Avatar, type AvatarFace, type BodyType } from '../../../../shared/avatar';
import { avatarIndex } from './avatar-index';
import { inflate } from './bust-load';
import { HUMAN_BONES } from './rig';

export interface Zone { name: string; hex: string; shadeHex?: string; dye: 'main' | 'sub' | 'trim' | null; tint?: string; glow?: 1 }
/** NPC 的五官与脸型，随整身模块一起给出 */ export type NpcLook = Partial<AvatarFace> & { skin: string; iris: string; brow: string }
export interface PartInfo {
  id: string; slot: string; name: string; body: BodyType | 'any'; tris: number; low: number; bytes: number;
  zones: Zone[]; subs: { name: string; hideWith: string[] }[]; hides: string[]; regions?: string[]; bare?: boolean; look?: NpcLook;
}
export interface Part {
  info: PartInfo; pos: Float32Array; alt?: Float32Array; nor: Int16Array; uv: Uint16Array; joints: Uint8Array; weights: Uint8Array;
  sub: Uint8Array; zone: Uint8Array; shade: Uint8Array; ink: Uint8Array; region?: Uint8Array; idx: Uint16Array; low: Uint16Array; delta: Float32Array[];
}
export interface AvatarAssets { parts: Part[]; atlas: THREE.Texture }
export const avatarUse: { on: boolean; preset: Avatar | null } = { on: true, preset: null };
export function useAvatar(s: string | null) {
  avatarUse.preset = presets.find(p => p.id === s)?.av ?? null;
  avatarUse.on = s !== '0';
}
export const avatarIds = (a: Avatar) => ['body-' + a.b, 'head-' + a.b, ...slotKeys.map(k => a[k]).filter((v): v is string => !!v), ...a.n && catalog.has(a.n) ? [a.n] : []];
export function unpackAvatar(b: Uint8Array, info: PartInfo): Part {
  const h = new DataView(b.buffer, b.byteOffset, b.byteLength), n = h.getUint16(4, true), flags = h.getUint16(10, true), m = info.tris * 3, l = info.low * 3;
  const bad = () => new Error('人物资产格式不符 ' + info.id);
  if (b.length !== info.bytes || h.getUint32(0) !== 0x53524131 || !n || h.getUint16(6, true) * 3 !== m || h.getUint16(8, true) * 3 !== l || flags > 7) throw bad();
  const src = b.subarray(16); let a = 1, c = 0;
  for (const v of src) { a = (a + v) % 65521; c = (c + a) % 65521; }
  if (c * 65536 + a !== h.getUint32(12, true)) throw bad();
  const raw = inflate(src, (m + l) * 2 + n * (26 + (flags & 1 ? 6 : 0) + (flags & 2 ? morphs.length * 6 : 0) + (flags & 4 ? 1 : 0))); let p = 0;
  const read16 = (size: number, k = 1) => {
    const out = new Int16Array(size * k);
    for (let j = 0; j < k; j++) {
      let v = 0;
      for (let i = 0; i < size; i++) { const z = raw[p + i] | raw[p + size + i] << 8; out[i * k + j] = v += (z >> 1) ^ -(z & 1); }
      p += 2 * size;
    }
    return out;
  }, read8 = (k = 1) => {
    const out = new Uint8Array(n * k);
    for (let j = 0; j < k; j++) { let v = 0; for (let i = 0; i < n; i++) out[i * k + j] = v += raw[p++]; }
    return out;
  };
  const d = read16(m), idx = new Uint16Array(m); let next = 0;
  for (let i = 0; i < m; i++) { const k = (d[i] - (d[i - 1] || 0)) & 65535; idx[i] = next - k; if (!k) next++; }
  const low = new Uint16Array(read16(l).buffer), positions = () => Float32Array.from(read16(n, 3), v => v / 16384), pos = positions(), alt = flags & 1 ? positions() : undefined;
  if (alt) for (let i = 0; i < alt.length; i++) alt[i] += pos[i];
  const oct = read16(n, 2), nor = new Int16Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = oct[2 * i], y = oct[2 * i + 1]; const z = 511 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const t = x; x = (511 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (511 - Math.abs(t)) * (y < 0 ? -1 : 1); }
    const k = 32767 / Math.hypot(x, y, z); nor[3 * i] = Math.round(x * k); nor[3 * i + 1] = Math.round(y * k); nor[3 * i + 2] = Math.round(z * k);
  }
  const uv = new Uint16Array(read16(n, 2).buffer), joints = read8(4), weights = read8(4), sub = read8(), zone = read8(), shade = read8(), ink = read8(), region = flags & 4 ? read8() : undefined, delta = flags & 2 ? morphs.map(positions) : [];
  if (next !== n || idx.some(i => i >= n) || low.some(i => i >= n) || p !== raw.length) throw bad();
  for (let i = 0; i < n; i++) {
    const v = i * 4;
    if (sub[i] >= info.subs.length || zone[i] >= info.zones.length || region && !info.regions?.[region[i]] || weights[v] + weights[v + 1] + weights[v + 2] + weights[v + 3] !== 255) throw bad();
  }
  if (joints.some(i => i >= HUMAN_BONES.length)) throw bad();
  return { info, pos, alt, nor, uv, joints, weights, sub, zone, shade, ink, region, idx, low, delta };
}

// 和 bust 一样由 Vite 分块内联，单文件版也不依赖 fetch。
const files = import.meta.glob<string>('../../../assets/avatar/*.bin', { query: '?url&inline', import: 'default' });
const catalog = new Map(Object.values(avatarIndex).flat().map(p => [p.id, p])), got = new Map<string, Part>();
const wait = new Map<string, Promise<void>>(), bad = new Map<string, number>(); let atlas: THREE.Texture | undefined;
async function read(id: string) {
  if (id === 'atlas') {
    const img = new Image(); img.src = (await import('../../../assets/avatar/atlas.webp?inline')).default; await img.decode();
    atlas = new THREE.Texture(img); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4; atlas.needsUpdate = true;
  } else {
    const info = catalog.get(id); if (!info) throw new Error('缺少模块 ' + id);
    const url = await files['../../../assets/avatar/' + id + '.bin']();
    got.set(id, unpackAvatar(Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)), info));
  }
}
function load(id: string) {
  if (performance.now() < (bad.get(id) ?? 0)) return;
  if (!wait.has(id)) wait.set(id, read(id).catch(e => { console.warn('[avatar] 沿用旧人物', id, e); bad.set(id, performance.now() + 60000); wait.delete(id); }));
  return wait.get(id);
}
/** NPC 的整身扮相。还没做成新模型的返回 null，沿用旧人物 */
export function npcAvatar(id: string): Avatar | null {
  const p = catalog.get(id.replace('npc_', 'npc-')), l = p?.look; if (!p || !l) return null;
  const d = presets[p.body === 'm' ? 5 : 4].av, f = { ...d.f, blush: 0 };
  for (const k of Object.keys(f) as (keyof AvatarFace)[]) f[k] = l[k] ?? f[k];
  return { b: d.b, h: 0, t: '', p: '', l: 0, s: '', c: 0, g: 0, w: 0, f, k: { hair: '', tip: '', iris: l.iris, skin: l.skin, main: '', sub: '', trim: '' }, n: p.id };
}
export function avatarReady(a: Avatar): AvatarAssets | null {
  const parts = avatarIds(a).map(id => got.get(id));
  return atlas && parts.every((p): p is Part => !!p) ? { parts, atlas } : null;
}
export async function loadAvatar(a: Avatar): Promise<AvatarAssets | null> {
  await Promise.all(['atlas', ...avatarIds(a)].map(load)); return avatarReady(a);
}

// 界面与世界共用这段等待，首帧不用等它。确定缺件就立刻作罢，只有网络挂起才等满十秒。
export function waitAvatar(a: Avatar) {
  return new Promise<AvatarAssets | null>(resolve => {
    const id = setTimeout(() => resolve(null), 10000);
    void loadAvatar(a).then(data => { clearTimeout(id); resolve(data); });
  });
}
export function avatarPending(look?: PlayerSave['look']): Promise<unknown> | null {
  if (!avatarUse.on) return null;
  const a = avatarUse.preset ?? (look && avatarOf(look));
  if (!a || avatarReady(a)) return null;
  return waitAvatar(a);
}

/** 陈列单件时只取该件和贴图，复用正式人物的解包缓存。 */
export async function loadPiece(id: string): Promise<AvatarAssets | null> {
  await Promise.all([load('atlas'), load(id)]);
  const part = got.get(id);
  return atlas && part ? { atlas, parts: [part] } : null;
}

/** 整套换成对应版本。混搭则逐件找同款，保留空槽、单独染色和五官。 */
export function changeBody(a: Avatar, b: BodyType): Avatar {
  if (b === a.b) return a;
  const paired = (id: string) => presets.find(p => p.id === b + id.slice(1))?.av;
  const set = presets.find(p => p.av.b === a.b && slotKeys.every(k => p.av[k] === a[k]));
  const match = set && paired(set.id);
  if (match) return {
    ...match, f: JSON.stringify(a.f) === JSON.stringify(set.av.f) ? match.f : a.f,
    k: a.k.iris === set.av.k.iris ? { ...a.k, iris: match.k.iris } : a.k,
  };
  const next = { ...a, b };
  for (const key of slotKeys) {
    const id = a[key];
    const from = id && presets.find(p => p.av[key] === id);
    const to = from && paired(from.id);
    if (to && to[key]) next[key] = to[key];
  }
  return next;
}

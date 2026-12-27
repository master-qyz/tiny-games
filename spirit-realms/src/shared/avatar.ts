import type { PlayerSave } from './types';

export type BodyType = 'f' | 'm';
export const slots = { h: 'hair', t: 'top', p: 'bottom', l: 'legs', s: 'shoes', c: 'cape', g: 'hands', w: 'waist' } as const;
export type SlotKey = keyof typeof slots;
export const slotKeys = Object.keys(slots) as SlotKey[];
export const morphs = ['jaw', 'chin', 'cheek', 'nose', 'ear'] as const;
const sliders = [...morphs, 'eyeSize', 'eyeGap', 'eyeTilt'] as const;
const styles = { eyes: 3, brows: 3, mouth: 2, blush: 2, mark: 3 };
export type AvatarFace = Record<keyof typeof styles | typeof sliders[number], number>;
const colors = ['hair', 'tip', 'iris', 'skin', 'main', 'sub', 'trim'] as const;
export type AvatarColors = Record<typeof colors[number], string>;
export interface Avatar {
  b: BodyType; h: string | 0; t: string; p: string; l: string | 0; s: string; c: string | 0; g: string | 0; w: string | 0;
  f: AvatarFace; k: AvatarColors;
  /** NPC 整身模块或夺宝者配件，只由客户端扮相给出，玩家外观经 cleanAvatar 后不会带上 */ n?: string;
}
/** 各套设定稿的瞳色 */ const iris: Record<string, string> = { f1: '#2a9a94', m1: '#e0a02a', f2: '#1fa5b8', m2: '#e39a1c', f3: '#1fa57f', m3: '#d8952a' };
export interface Preset { id: string; name: string; av: Avatar }
function suit(b: BodyType, i: number): Preset {
  const id = b + i, name = ['国潮训练师', '灵兽潮玩', '赤云行者'][i - 1] + (b === 'f' ? '·少女' : '·少年');
  return { id, name, av: { b, h: 'hair-' + id, t: 'top-' + id, p: 'bottom-' + id, l: b === 'f' || i === 3 ? 'legs-' + id : 0, s: 'shoes-' + id, c: i === 1 || id === 'm3' ? 'cape-' + id : 0, g: 'hands-' + id, w: 'waist-' + id,
    f: { eyes: i - 1, brows: i - 1, mouth: i - 1, blush: b === 'f' ? 1 : 0, mark: 0, jaw: 0, chin: 0, cheek: 0, nose: 0, ear: 0, eyeSize: 0, eyeGap: 0, eyeTilt: 0 },
    k: { hair: '', tip: '', iris: iris[id], skin: '', main: '', sub: '', trim: '' } } };
}
export const presets = [1, 2, 3].flatMap(i => [suit('f', i), suit('m', i)]);
export const defaultAvatar = presets[4].av;
const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const number = (v: unknown, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d;
export function cleanAvatar(x: unknown): Avatar {
  const v = obj(x), d = v.b === 'm' ? presets[5].av : defaultAvatar, a = { ...d, f: { ...d.f }, k: { ...d.k } }, f = obj(v.f), k = obj(v.k);
  // 只读固定字段，服务端不跟随输入的对象深度或数组长度。
  for (const key of slotKeys) {
    const id = v[key];
    if (typeof id === 'string' && id.length <= 24 && (presets.some(p => p.av[key] === id) || key === 't' && id === 'demo-top')) a[key] = id;
    else if (id === 0 && key !== 't' && key !== 'p' && key !== 's') a[key] = 0;
  }
  for (const key of Object.keys(styles) as (keyof typeof styles)[]) a.f[key] = Math.round(Math.max(0, Math.min(styles[key], number(f[key], d.f[key]))));
  for (const key of sliders) a.f[key] = Math.round(Math.max(-1, Math.min(1, number(f[key]))) * 100) / 100 || 0;
  for (const key of colors) { const c = k[key]; if (typeof c === 'string' && c.length === 7 && /^#[a-f\d]{6}$/i.test(c)) a.k[key] = c.toLowerCase(); }
  return a;
}
type Look = PlayerSave['look'];
export function cleanLook(x: unknown): Look {
  const v = obj(x), mod = (k: string, n: number) => ((Math.trunc(number(v[k])) % n) + n) % n;
  const l: Look = { hue: mod('hue', 360), hair: mod('hair', 8), skin: mod('skin', 4), robe: mod('robe', 6) };
  if (v.av !== undefined) l.av = cleanAvatar(v.av);
  return l;
}
export function randomAvatar(rng: (() => number) | { next(): number } = Math.random): Avatar {
  const r = typeof rng === 'function' ? rng : () => rng.next(), pick = () => presets[Math.floor(r() * presets.length)].av, a = cleanAvatar(pick());
  for (const key of slotKeys) { const v = pick()[key]; if (v) a[key] = v; else if (key !== 't' && key !== 'p' && key !== 's') a[key] = 0; }
  for (const key of sliders) a.f[key] = r() * 2 - 1;
  for (const key of Object.keys(styles) as (keyof typeof styles)[]) a.f[key] = Math.floor(r() * (styles[key] + 1));
  return cleanAvatar(a);
}

export const SKINS = ['#ffe8dc', '#fcd9c0', '#d9a078', '#9a6748'];
export const FEM_HAIR = [false, true, true, false, true, false, true, false];
function hslHex(h: number, s: number, l: number) {
  const channel = (n: number) => { const k = (n + (h + 1) * 12) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); };
  return '#' + channel(0) + channel(8) + channel(4);
}
export function legacyColors(l: { hue: number; hair: number; skin: number; robe: number }) {
  const h = (((l.hue ?? 160) % 360) + 360) % 360 / 360, r = ((l.robe | 0) % 6 + 6) % 6, hs = ((l.hair | 0) % 8 + 8) % 8, skin = SKINS[((l.skin | 0) % 4 + 4) % 4], c = (dh: number, s: number, v: number) => hslHex(h + dh, s, v);
  const S: [string, string, string, string, string][] = [[c(0.015, 0.34, 0.5), c(0.04, 0.42, 0.27), '#f8f3e8', c(0.09, 0.48, 0.31), '#eac872'], [c(0, 0.42, 0.8), c(0, 0.4, 0.56), '#fffaf0', c(-0.02, 0.5, 0.4), '#d9b25a'], [c(0, 0.24, 0.22), c(0, 0.25, 0.13), '#e9e2d6', c(0.02, 0.62, 0.5), '#c9ced6'], ['#f4f0e6', c(0, 0.12, 0.74), '#ffffff', c(0, 0.45, 0.38), c(0, 0.4, 0.55)], [c(0, 0.5, 0.62), c(0.02, 0.45, 0.42), '#fff6ec', c(0.12, 0.6, 0.55), '#f0d080'], [c(0, 0.4, 0.38), c(0, 0.4, 0.22), '#f3e6d0', c(0.08, 0.55, 0.45), '#e0b060']];
  const hc = [c(0.06, 0.26, 0.24), '#5a3830', c(-0.05, 0.22, 0.2), '#5a3d2b', '#6b3a2c', '#26222c', '#b9b4c9', '#33404e'][hs], q = S[r];
  return { main: q[0], dark: q[1], under: q[2], acc: q[3], trim: q[4], skin, hair: hc, hairStyle: hs, robe: r, fem: FEM_HAIR[hs], hat: 'none' as const };
}
export function legacyAvatar(l: Look): Avatar {
  const o = legacyColors(l), a = cleanAvatar(presets[(o.robe % 3) * 2 + +!o.fem].av);
  a.h = 'hair-' + ['m3', 'f3', 'f2', 'm1', 'f1', 'm2', 'f1', 'm3'][o.hairStyle];
  a.k = { hair: o.hair, tip: '', skin: o.skin, iris: o.acc, main: o.main, sub: o.dark, trim: o.trim };
  return a;
}
export const avatarOf = (l: Look) => l.av ? cleanAvatar(l.av) : legacyAvatar(l);

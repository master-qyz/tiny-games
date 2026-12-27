/**
 * 建模头部资产的载入：assets/bust/<id>.bin 由 scripts/bust.py 从 Blender 导出的 GLB 转来，文件布局见该脚本。
 * 资产以 base64 随代码块走(?url&inline + 动态 import)：平时不下载，用到哪套取哪套；单文件版直接内联；全程不 fetch，沙盒里也能用。解压、解码都是同步的，只有图集要等浏览器解图。
 */
import * as THREE from 'three';

export const BUSTS = ['b-girl', 'a-girl'] as const; export type BustId = (typeof BUSTS)[number];
const SRC: Record<BustId, () => Promise<{ default: string }>> = { 'b-girl': () => import('../../../assets/bust/b-girl.bin?url&inline'), 'a-girl': () => import('../../../assets/bust/a-girl.bin?url&inline') };
/** 部件号，与 scripts/bust.py 一致 */
export const PART = { eye: 0, ink: 1, skin: 2, hair: 3, long: 4, acc: 5, brow: 6, blush: 7 } as const;
interface Head { id: BustId; q: number; n: number; nb: number; tris: number; /** 前段不描边的三角形数 */ soft: number; geo: number; img: number; size: [number, number]; pal: number[]; /** 部件 0..5 的 [暗部乘色 rgb(线性), N·L 阈值] */ mat: number[][]; /** 描边色(线性) */ ink: number[][]; skin: string; ramp: string[]; accent: number; box: number[][] }
export interface BustAsset { h: Head; /** 头高为单位，下巴底为原点 */ pos: Float32Array; nor: Int16Array; uv: Uint16Array; /** rgb 线性 + a 遮蔽(<0.5 强制暗部) */ col: Uint16Array; blink: Float32Array; part: Uint8Array; /** 描边外扩方向 + 宽度(1=0.01 头高) */ out: Int8Array; idx: Uint16Array; tex: THREE.Texture }

/** 最小的 raw-deflate 解压(几十 KB，几毫秒)：省去对 DecompressionStream 的依赖 */
export function inflate(src: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size); let p = 0, bit = 0, n = 0, o = 0;
  const bits = (k: number) => { while (n < k) { bit |= src[p++] << n; n += 8; } const v = bit & ((1 << k) - 1); bit >>>= k; n -= k; return v; };
  type Huf = { c: Uint16Array; s: Uint16Array }; const tree = (L: ArrayLike<number>): Huf => { const c = new Uint16Array(16), s = new Uint16Array(L.length), f = new Uint16Array(16); for (let i = 0; i < L.length; i++) c[L[i]]++; c[0] = 0; for (let i = 1; i < 16; i++) f[i] = f[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) s[f[L[i]]++] = i; return { c, s }; };
  const sym = (t: Huf) => { let code = 0, first = 0, at = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.c[l]; if (code - c < first) return t.s[at + code - first]; at += c; first = (first + c) << 1; code <<= 1; } throw new Error('deflate'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2); if (type === 0) { bit = n = 0; const l = src[p] | src[p + 1] << 8; p += 4; out.set(src.subarray(p, p + l), o); p += l; o += l; continue; }
    let lt: Huf, dt: Huf; if (type === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(new Array(30).fill(5)); }
    else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0); for (let i = 0; i < nc; i++) cl[OR[i]] = bits(3); const ct = tree(cl), L: number[] = []; while (L.length < nl + nd) { const s = sym(ct); if (s < 16) L.push(s); else { const v = s === 16 ? L[L.length - 1] : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k--;) L.push(v); } } lt = tree(L.slice(0, nl)); dt = tree(L.slice(nl)); }
    for (;;) { const s = sym(lt); if (s < 256) out[o++] = s; else if (s === 256) break; else { const l = LB[s - 257] + bits(LX[s - 257]), d = sym(dt), k = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1); for (let i = 0; i < l; i++, o++) out[o] = out[o - k]; } }
  }
  return out;
}
/** 解出几何(不含图集) */
export function unpack(b: Uint8Array): { a: Omit<BustAsset, 'tex'>; img: Uint8Array } {
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'SRB1') throw new Error('头部资产格式不符'); const hl = b[4] | b[5] << 8 | b[6] << 16, h = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hl))) as Head, n = h.n, m = h.tris * 3, at = 8 + hl;
  const raw = inflate(b.subarray(at, at + h.geo), m * 2 + n * 2 * (3 + 2 + 2 + 2) + h.nb * 6 + n * 4); let p = 0;
  const g16 = (c: number, k: number): Int16Array => { const o = new Int16Array(c * k); for (let j = 0; j < k; j++) { let v = 0; for (let i = 0; i < c; i++) { const z = raw[p + i] | raw[p + c + i] << 8; v = (v + ((z >> 1) ^ -(z & 1))) | 0; o[i * k + j] = v; } p += c * 2; } return o; }, g8 = () => { const o = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) o[i] = v = (v + raw[p + i]) & 255; p += n; return o; };
  const d = g16(m, 1), idx = new Uint16Array(m); let next = 0, pre = 0; for (let i = 0; i < m; i++) { const k = (d[i] - pre) & 0xffff; pre = d[i]; idx[i] = next - k; if (!k) next++; }
  const P = g16(n, 3), pos = Float32Array.from(P, v => v / 32767 * h.q), oct = (e: Int16Array, i: number, out: { [i: number]: number }, o: number, s: number) => { let x = e[i * 2] / 511, y = e[i * 2 + 1] / 511; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } const l = s / Math.hypot(x, y, z); out[o] = Math.round(x * l); out[o + 1] = Math.round(y * l); out[o + 2] = Math.round(z * l); };
  const N = g16(n, 2), nor = new Int16Array(n * 4); for (let i = 0; i < n; i++) oct(N, i, nor, i * 4, 32767); const U = g16(n, 2), uv = new Uint16Array(U.buffer), B = g16(h.nb, 3), blink = new Float32Array(n * 3); for (let i = 0; i < B.length; i++) blink[i] = B[i] / 32767 * h.q;
  const ci = g8(), ao = g8(), part = g8(), O = g16(n, 2), wd = g8(), out = new Int8Array(n * 4), col = new Uint16Array(n * 4), lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  for (let i = 0; i < n; i++) { oct(O, i, out, i * 4, 127); out[i * 4 + 3] = Math.round(wd[i] / 200 * 127); for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(lin(h.pal[ci[i] * 3 + k]) * 65535); col[i * 4 + 3] = ao[i] * 257; }
  return { a: { h, pos, nor, uv, col, blink, part, out, idx }, img: b.subarray(at + h.geo, at + h.geo + h.img) };
}
const bytes = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));
/** 解图：优先走内存里的位图(不受图片来源限制)，不支持选项的老浏览器退回 <img> */
async function picture(img: Uint8Array): Promise<THREE.Texture> {
  const blob = new Blob([img as BlobPart], { type: 'image/webp' }); let t: THREE.Texture;
  try { t = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as unknown as HTMLImageElement); }
  catch { const el = new Image(), s = Array.from(img, c => String.fromCharCode(c)).join(''); el.src = 'data:image/webp;base64,' + btoa(s); await el.decode(); t = new THREE.Texture(el); }
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const got = new Map<BustId, BustAsset>(), wait = new Map<BustId, Promise<BustAsset | null>>(), bad = new Map<BustId, number>(), cooling = (id: BustId) => performance.now() < (bad.get(id) ?? 0);
/** 已就绪的资产；没载好返回 null */
export const bustReady = (id: BustId) => got.get(id) ?? null;
/** 载入一套头(重复调用共用同一次)；失败返回 null，一分钟内不再试：场上每来一个人都重新请求一遍没有意义 */
export function loadBust(id: BustId): Promise<BustAsset | null> {
  let p = wait.get(id); if (p) return p; if (cooling(id)) return Promise.resolve(null);
  p = SRC[id]().then(async m => { const { a, img } = unpack(bytes(m.default)), r: BustAsset = { ...a, tex: await picture(img) }; got.set(id, r); return r; }).catch(e => { console.warn('[bust] 载入失败，沿用旧头', id, e); bad.set(id, performance.now() + 60e3); wait.delete(id); return null; }); wait.set(id, p); return p;
}

/** 选用的头：id 之外可换发色、肤色(#rrggbb，或 'look'=用玩家捏人选的那一档)，不填即设定图本色 */
export interface BustPick { id: BustId; hair?: string; skin?: string }
const HEX = /^#?([0-9a-f]{6})$/i, hex = (s?: string | null) => { if (s === 'look') return s; const m = s && HEX.exec(s); return m ? '#' + m[1].toLowerCase() : undefined; };
/** 'b-girl' 或 'b-girl,5a7fd8,d9a078'(发色,肤色；写进网址时别带 #，或写成 look 取捏人所选) */
export const parseBust = (s: string | null | undefined): BustPick | null => { const [id, h, k] = (s ?? '').split(','); return (BUSTS as readonly string[]).includes(id) ? { id: id as BustId, hair: hex(h), skin: hex(k) } : null; };
/** 玩家人物默认用哪套头；null=旧头(线上现状)。网址带 ?bust=b-girl 可预览 */
export const bustUse: { pick: BustPick | null } = { pick: null };
/** 进世界前要等的：启用了新头才有事可等 */
export const bustPending = (): Promise<unknown> | null => { const p = bustUse.pick; return p && !got.has(p.id) && !cooling(p.id) ? Promise.race([loadBust(p.id), new Promise(r => setTimeout(r, 10e3))]) /* 网络卡死也不能一直黑着：过十秒先用旧头进去，载好了再换 */ : null; };

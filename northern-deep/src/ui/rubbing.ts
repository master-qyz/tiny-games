// 鱼拓：拿立绘做底，压成单色墨拓。鳞与鳍条从局部明暗里取，边缘积墨、身上吃墨不匀，背景透明，纸由样式给。做过的留着，翻回来不再算。
import type { Species } from '../core/types';
import type { UiApi } from './api';
import { hash, hash2 } from '../core/rng';
import { h, svg } from './dom';
import { fishSvg } from './portrait-fish';

const done = new Map<string, HTMLCanvasElement>();
/** 一维滑窗均值，来回两趟就够柔 */
function blur(a: Float32Array, w: number, ht: number, r: number): Float32Array {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = r * 2 + 1;
  for (let y = 0; y < ht; y++) { let s = 0; const q = y * w; for (let i = -r; i <= r; i++) s += a[q + Math.min(w - 1, Math.max(0, i))]!; for (let x = 0; x < w; x++) { t[q + x] = s / n; s += a[q + Math.min(w - 1, x + r + 1)]! - a[q + Math.max(0, x - r)]!; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[Math.min(ht - 1, Math.max(0, i)) * w + x]!; for (let y = 0; y < ht; y++) { o[y * w + x] = s / n; s += t[Math.min(ht - 1, y + r + 1) * w + x]! - t[Math.max(0, y - r) * w + x]!; } }
  return o;
}
const noise = (x: number, y: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = hash2(i, j, s), q = hash2(i + 1, j, s), r = hash2(i, j + 1, s), t = hash2(i + 1, j + 1, s); return (p + (q - p) * a) * (1 - b) + (r + (t - r) * a) * b; };
const st = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function press(img: HTMLImageElement, id: string): HTMLCanvasElement {
  const k = Math.min(1, 860 / img.naturalWidth), w = Math.max(2, Math.round(img.naturalWidth * k)), ht = Math.max(2, Math.round(img.naturalHeight * k)), c = document.createElement('canvas'); c.width = w; c.height = ht; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, w, ht);
  const d = g.getImageData(0, 0, w, ht), p = d.data, N = w * ht, A = new Float32Array(N), L = new Float32Array(N), seed = hash(id) & 0xffff, z = w / 560; let sum = 0, cnt = 0;
  for (let i = 0; i < N; i++) { const a = p[i * 4 + 3]! / 255; A[i] = a; L[i] = ((p[i * 4]! * 0.3 + p[i * 4 + 1]! * 0.55 + p[i * 4 + 2]! * 0.15) / 255) * a; if (a > 0.5) { sum += L[i]!; cnt++; } }
  const mean = cnt ? sum / cnt : 0.5, r1 = Math.max(2, Math.round(5 * z)), r2 = Math.max(4, Math.round(26 * z)), La = blur(L, w, ht, r1), Aa = blur(A, w, ht, r1), Lb = blur(L, w, ht, r2), Ab = blur(A, w, ht, r2); let dev = 0; for (let i = 0; i < N; i++) if (A[i]! > 0.5) dev += Math.abs(L[i]! - La[i]! / Math.max(Aa[i]!, 0.05)); dev = Math.max(0.012, dev / Math.max(1, cnt));
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = A[i]!, e = Aa[i]!; let v = 0; if (e > 0.02) {
      const fib = noise(x / (1.5 * z), y / (1.5 * z), seed), blot = noise(x / (46 * z), y / (34 * z), seed + 7) * 0.65 + noise(x / (15 * z), y / (13 * z), seed + 9) * 0.35, l = L[i]! / Math.max(a, 0.05);
      const fine = Math.max(-1.6, Math.min(1.6, (l - La[i]! / Math.max(e, 0.05)) / (dev * 2.6))), wide = (La[i]! / Math.max(e, 0.05) - Lb[i]! / Math.max(Ab[i]!, 0.05)) * 1.5, tone = (l - mean) * 0.55; // 细纹看近处的明暗差，块面看远处的
      const rim = st(0.98, 0.62, e) * 0.34, load = 0.66 - fine * 0.26 - wide - tone + rim + (blot - 0.5) * 0.62; v = st(0.16, 0.94, load + (fib - 0.5) * 0.4) * st(0.25, 0.85, a + (fib - 0.5) * 0.25); v = Math.max(v, st(0.05, 0.6, e) * (1 - a) * 0.3 * st(0.42, 0.72, blot) * (0.4 + fib)); // 边上洇出去一点
      if (fib > 0.93 && blot < 0.55) v *= 0.35; } // 没沾上墨的纸筋
    p[i * 4] = 24; p[i * 4 + 1] = 25; p[i * 4 + 2] = 26; p[i * 4 + 3] = Math.round(Math.min(0.95, v) * 255);
  }
  g.putImageData(d, 0, 0); return c;
}
/** w、ht 为立绘的出图尺寸。返回的块随容器缩放 */
export function rubbing(ui: Pick<UiApi, 'portrait' | 'portraitInto'>, sp: Species, w: number, ht: number): HTMLElement {
  const e = h('div.rub', { role: 'img', 'aria-label': `${sp.name}的鱼拓` }), key = `${sp.id}|${w}`, put = (c: HTMLCanvasElement) => { const o = h('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d')!.drawImage(c, 0, 0); e.append(o); };
  const old = done.get(key); if (old) { put(old); return e; } const plain = () => { e.replaceChildren(svg(fishSvg(sp.look, { sil: true }))); e.classList.add('flat'); }; if (!ui.portrait && !ui.portraitInto) { plain(); return e; }
  const img = h('img', { alt: '', draggable: false }); e.append(img); img.onload = () => { try { const c = press(img, sp.id); if (done.size > 24) done.delete(done.keys().next().value!); done.set(key, c); img.remove(); put(c); e.classList.add('wet'); } catch { plain(); } };
  if (ui.portraitInto) ui.portraitInto(img, sp, w, ht); /* 要先挂上页面才轮得到它画 */ else try { img.src = ui.portrait!(sp, w, ht); } catch { plain(); } return e;
}
/** 朱红小印：一到四字 */
export const sealOf = (t: string, c = '') => { const s = Array.from(t).slice(0, 4); return h('span.nseal.brush', { class: `s${s.length} ${c}`, 'aria-hidden': true }, s.map((x) => h('i', null, x))); };

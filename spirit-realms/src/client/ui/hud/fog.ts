/** 探索迷雾的存取：每 16 米一格，一格一位 */
import type { Terrain } from '../../../shared/terrain';

export const CELL = 16;
export const enc = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8) { let v = 0; for (let k = 0; k < 8; k++) if (b[i + k]) v |= 1 << k; s += String.fromCharCode(v); } return btoa(s); };
const dec = (t: string, n: number) => { const o = new Uint8Array(n); try { const s = atob(t); for (let i = 0; i < n; i++) o[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1; } catch { /* 损坏则重来 */ } return o; };
/** 读出存下的迷雾；扩成浮岛之前存的格数较少，对准中心挪进新图，探过的地方不会重新蒙上 */
export function fogBits(t: string | undefined, T: Terrain): Uint8Array {
  const n = Math.ceil(T.size / CELL), o = new Uint8Array(n * n), c = T.core, m = c ? Math.ceil(c.size / CELL) : 0; if (!t) return o; if (!m || t.length !== 4 * Math.ceil(Math.ceil(m * m / 8) / 3)) return dec(t, n * n);
  const q = Math.floor((T.half - c!.half) / CELL + 0.5); dec(t, m * m).forEach((v, i) => { if (v) o[(Math.floor(i / m) + q) * n + i % m + q] = 1; }); return o;
}

/** 梯度噪声（比值噪声更自然，无方格感），各 octave 旋转去轴向。输出均为 0..1 */
const GX = new Float64Array(16), GY = new Float64Array(16); for (let i = 0; i < 16; i++) { GX[i] = Math.cos(i * Math.PI / 8 + 0.2) * Math.SQRT2; GY[i] = Math.sin(i * Math.PI / 8 + 0.2) * Math.SQRT2; }
const gi = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return h & 15; };
export function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = gi(xi, yi, seed), b = gi(xi + 1, yi, seed), c = gi(xi, yi + 1, seed), d = gi(xi + 1, yi + 1, seed), na = GX[a] * xf + GY[a] * yf, nb = GX[b] * (xf - 1) + GY[b] * yf, nc = GX[c] * xf + GY[c] * (yf - 1), nd = GX[d] * (xf - 1) + GY[d] * (yf - 1);
  const p = na + (nb - na) * u; return 0.5 + 0.55 * (p + (nc + (nd - nc) * u - p) * v);
}
export function fbm(x: number, y: number, seed: number, oct = 4): number { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += vnoise(x, y, seed + i * 1013) * a; n += a; a *= 0.5; const t = (x * 0.8 - y * 0.6) * 2.03; y = (x * 0.6 + y * 0.8) * 2.03 + 17.3; x = t + 5.1; } return s / n; }
/** 山脊噪声 */
export function ridge(x: number, y: number, seed: number, oct = 4): number { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.min(1, Math.abs(vnoise(x, y, seed + i * 733) * 2 - 1) * 1.25); s += v * v * a; n += a; a *= 0.5; const t = (x * 0.8 - y * 0.6) * 2.03; y = (x * 0.6 + y * 0.8) * 2.03 + 11.7; x = t + 3.3; } return s / n; }

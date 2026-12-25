/** 试玩脚本用的步行寻路：在页面里按游戏同一套碰撞与坡度做 A*（同一格可有多层，如桥上桥下）。由 lib.mjs 打包后注入，挂在 window.__nav */
import type { Store } from '../../src/client/state';
import { groundAt, pushOut } from '../../src/shared/physics';

/** 从当前位置到 (tx,tz) 附近 stop 米的路点；到不了则给出通往最近处的路，已在最近处则为空 */
function path(s: Store, tx: number, tz: number, stop = 1.6): [number, number][] {
  const { terrain: t, cols } = s.info!, far = Math.hypot(tx - s.me.x, tz - s.me.z), st = far > 60 ? 2 : 1, half = t.half - 2, OFF = 2048, max = far > 60 ? 60000 : 30000;
  const g = new Map<number, number>(), from = new Map<number, number>(), pos = new Map<number, [number, number, number]>(), done = new Set<number>(), hk: number[] = [], hf: number[] = [];
  const push = (k: number, f: number) => { let i = hk.length; hk.push(k); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; };
  const pop = () => { const r = hk[0], k = hk.pop()!, f = hf.pop()!, l = hk.length; if (l) { let i = 0; for (;;) { let a = 2 * i + 1; if (a >= l) break; if (a + 1 < l && hf[a + 1] < hf[a]) a++; if (hf[a] >= f) break; hk[i] = hk[a]; hf[i] = hf[a]; i = a; } hk[i] = k; hf[i] = f; } return r; };
  const key = (i: number, j: number, y: number) => ((i + OFF) * 4096 + j + OFF) * 64 + Math.max(0, Math.min(63, Math.round((y + 60) / 2.5))), h = (x: number, z: number) => Math.hypot(x - tx, z - tz) / st;
  /** 与 input/body.ts 同样的坡度算法：过陡会往下滑，走不上去 */
  const vd = t.void ?? -1e9, steep = (x: number, z: number) => { const c = t.height(x, z), q = (a: number, b: number) => { const v = t.height(a, b); return v <= vd ? c : v; }; return Math.hypot(q(x + 0.55, z) - q(x - 0.55, z), q(x, z + 0.55) - q(x, z - 0.55)) / 1.1; };
  let swim = false;
  const ok = (x: number, z: number, y: number, d: number): number => {
    if (Math.abs(x) > half || Math.abs(z) > half) return NaN; let n = groundAt(t, cols, x, z, y); if (n <= vd) return NaN; if (t.water !== null && n < t.water - 1.1) { n = t.water - 1.1; swim = true; }   /* 深水里游过去，另计代价 */ if ( n - y > Math.max(0.55, 1.05 * d) || y - n > 6 || (t.biome(x, z) === 'lava' && n < (t.lavaY ?? -99) + 0.3)) return NaN;
    if (Math.abs(n - t.height(x, z)) < 0.05 && steep(x, z) > 0.9) return NaN;
    const p = pushOut(cols, x, z, n, 0.42, 1.7); return p.hit && Math.hypot(p.x - x, p.z - z) > 0.12 ? NaN : n;
  };
  const si = Math.round(s.me.x / st), sj = Math.round(s.me.z / st), k0 = key(si, sj, s.me.y); g.set(k0, 0); pos.set(k0, [s.me.x, s.me.z, s.me.y]); push(k0, h(s.me.x, s.me.z)); let best = k0, bh = h(s.me.x, s.me.z), cnt = 0;
  while (hk.length && cnt++ < max) {
    const k = pop(); if (done.has(k)) continue; done.add(k); const [x, z, y] = pos.get(k)!, q = h(x, z); if (q < bh) { bh = q; best = k; } if (q * st <= Math.max(0.6, stop * 0.7)) { best = k; break; }
    const i = k === k0 ? si : Math.round(x / st), j = k === k0 ? sj : Math.round(z / st);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue; const nx = (i + a) * st, nz = (j + b) * st, d = Math.hypot(nx - x, nz - z) || 1; let ny = y, good = true; swim = false; const m = Math.max(2, Math.ceil(d / 0.7)); for (let e = 1; e <= m; e++) { ny = ok(x + (nx - x) * e / m, z + (nz - z) * e / m, ny, d / m); if (ny !== ny) { good = false; break; } } if (!good) continue;
      const nk = key(i + a, j + b, ny); if (done.has(nk)) continue; const c = g.get(k)! + d / st + (y - ny > 1.05 * d + 0.4 ? 8 : 0) + (swim ? 3 * d / st : 0);   /* 从墙头、断崖跳下去也算一条路，但尽量不走 */ if (c < (g.get(nk) ?? 1e9)) { g.set(nk, c); from.set(nk, k); pos.set(nk, [nx, nz, ny]); push(nk, c + h(nx, nz)); }
    }
  }
  const out: [number, number][] = []; for (let k = best; k !== k0; k = from.get(k)!) { const p = pos.get(k)!; out.push([p[0], p[1]]); } out.reverse();
  return out.filter((p, i) => { const a = out[i - 1], b = out[i + 1]; return !a || !b || Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.05; });
}
(globalThis as unknown as { __nav: { path: typeof path } }).__nav = { path };

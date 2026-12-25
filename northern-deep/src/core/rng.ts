// 确定性随机。模拟层只用这个，禁止 Math.random。
export class Rng {
  s: number;
  constructor(seed: number | string = 1) { this.s = (typeof seed === 'string' ? hash(seed) : seed) >>> 0 || 1; }
  next(): number { let t = (this.s += 0x6d2b79f5); this.s >>>= 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); } // 含两端
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]!; }
  weighted<T>(a: readonly T[], w: (x: T) => number): T | undefined {
    let s = 0; for (const x of a) s += Math.max(0, w(x)); if (s <= 0) return undefined;
    let r = this.next() * s; for (const x of a) { r -= Math.max(0, w(x)); if (r <= 0) return x; } return a[a.length - 1];
  }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185307 * this.next()); }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; }
  fork(tag: string | number) { return new Rng(hash(String(tag)) ^ Math.floor(this.next() * 4294967296)); }
}
export function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** 稳定的二维格点哈希 0..1 */
export function hash2(x: number, y: number, seed = 0): number { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

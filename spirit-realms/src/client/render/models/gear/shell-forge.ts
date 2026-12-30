import { ShellBuilder, type P3, type PieceOpt } from './shell';
import thunderFull from './skyqilin-rune.png';
import thunderHalf from './skyqilin-rune-half.png';
import swordFull from './swordspirit-rune.png';
import swordHalf from './swordspirit-rune-half.png';

export const runeOf = (thunder: boolean) => thunder ? { full: thunderFull, half: thunderHalf } : { full: swordFull, half: swordHalf };
type UV = [number, number];
type Row = [number, number, number, number, number?, number?]; // 中心 x y z，半宽，脊高，脊沿 y 错位
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** 按截面铺光片。顶点在翻转前记下纹样坐标，正背和两侧都能正读。 */
export class Forge extends ShellBuilder {
  private st: UV[] = [];
  private points: P3[] = [];
  part(id: string, opt: PieceOpt, draw: () => void) {
    return this.piece(id, { clean: true, ...opt }, () => {
      this.st = []; this.points = []; draw(); this.mapUV((_, __, i) => this.st[i] ?? [.99, .99]);
    });
  }
  point(p: P3, tile: number, u: number, v: number, s = v, gold = 0) {
    const i = this.v(p, s, gold);
    this.points[i] = p;
    this.st[i] = [(tile % 4 * 128 + 14 + 100 * u) / 512, ((tile >> 2) * 128 + 14 + (tile === 4 || tile === 7 ? 228 : 100) * v) / 512];
    return i;
  }
  face(n: P3, ids: number[], w: number[], gold = 0, glow = .08) {
    const [a, b, c] = ids.map(i => this.points[i]), [x, y, z] = sub(b, a), [u, v, t] = sub(c, a);
    if (dot(n, [y * t - z * v, z * u - x * t, x * v - y * u]) < 0) {
      ids.reverse(); w = [...w.slice(0, -1).reverse(), w[w.length - 1]];
    }
    this.f(ids, glow, 0, w, gold);
  }
  plate(tile: number, rows: Row[], side: number, ridge = .42, rim = 1, gold = 0, transform?: (p: P3) => P3) {
    const at = transform ?? ((p: P3) => p), N = sub(at([0, 0, side]), at([0, 0, 0]));
    const ids = rows.map(([x, y, z, w, h = .012, dy = 0], j) => {
      const v = j / (rows.length - 1);
      if (!w) return [this.point(at([x, y, z]), tile, .5, v)];
      return [-1, 0, 1].map(q => this.point(at([x + q * w, y + (q ? 0 : dy), z + (q ? 0 : h * side)]), tile, .5 + q * .5, v));
    });
    for (let i = 1; i < ids.length; i++) for (const k of [0, 1]) {
      const a = ids[i - 1], b = ids[i], l = k ? ridge : rim, r = k ? rim : ridge;
      const top = i === 1 ? rim : .16, end = i === ids.length - 1 ? rim : .16;
      if (b.length === 1) this.face(N, [a[k], a[k + 1], b[0]], [top, r, l], gold);
      else if (a.length === 1) this.face(N, [a[0], b[k + 1], b[k]], [r, end, l], gold);
      else this.face(N, [a[k], a[k + 1], b[k + 1], b[k]], [top, r, end, l], gold);
    }
  }
  /** 圆心不出放射棱，金箍和外沿分开进光。 */
  disk(tile: number, at: (u: number, v: number, h: number) => P3, n: P3, wheel = false) {
    const m = wheel ? 32 : 24, center = this.point(at(0, 0, .008), tile, .5, .5, .1);
    const rings = (wheel ? [.68, .76, .94, 1] : [.81, .92, 1]).map((r, j) => Array.from({ length: m }, (_, i) => {
      const a = Math.PI * 2 * i / m, x = r * Math.sin(a), y = r * Math.cos(a);
      return this.point(at(x, y, j === 1 ? .006 : 0), tile, .5 + x * .5, .5 - y * .5, r);
    }));
    for (let i = 0; i < m; i++) {
      const k = (i + 1) % m;
      this.face(n, [center, rings[0][i], rings[0][k]], [0, .5, 0]);
      for (let j = 1; j < rings.length; j++) {
        const a = rings[j - 1], b = rings[j], g = j === 1 || wheel && j === 3 && i % 8 < 5;
        this.face(n, [a[i], a[k], b[k], b[i]], [.3, 0, j === rings.length - 1 ? 1 : 0, 0], g ? 1.1 : 0, .28);
      }
    }
  }
}

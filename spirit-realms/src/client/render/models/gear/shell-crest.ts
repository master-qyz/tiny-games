import type { P3 } from './shell';
import { Forge } from './shell-forge';
import rock from './pebblehog-rune.png';
import rockHalf from './pebblehog-rune-half.png';
import bloom from './mossbun-rune.png';
import bloomHalf from './mossbun-rune-half.png';
import flag from './dewmoth-rune.png';
import flagHalf from './dewmoth-rune-half.png';
import fort from './verdantstag-rune.png';
import fortHalf from './verdantstag-rune-half.png';
import pearl from './pearlclam-rune.png';
import pearlHalf from './pearlclam-rune-half.png';
import ink from './inkoct-rune.png';
import inkHalf from './inkoct-rune-half.png';

const maps = {
  pebblehog: { full: rock, half: rockHalf },
  mossbun: { full: bloom, half: bloomHalf },
  dewmoth: { full: flag, half: flagHalf },
  verdantstag: { full: fort, half: fortHalf },
  pearlclam: { full: pearl, half: pearlHalf },
  inkoct: { full: ink, half: inkHalf },
};
export type CrestId = keyof typeof maps;
export const isCrest = (sp: string): sp is CrestId => Object.hasOwn(maps, sp);

export class CrestForge extends Forge {
  finish(sp: CrestId, bones?: string[]) {
    const g = this.build(bones, maps[sp]);
    g.userData.crest = sp;
    return g;
  }
  band(x: number, y: number, z: number, rx: number, rz: number, h: number, gold = 1, n = 10) {
    let prev: number[] = [];
    for (let j = 0; j <= n; j++) {
      const a = j * Math.PI * 2 / n, u = Math.sin(a), v = Math.cos(a);
      const row = [0, 1].map(t => this.point([x + rx * u, y - t * h, z + rz * v], 2, j / n, t));
      if (j) this.face([u, 0, v], [...prev, row[1], row[0]], [0, .96, 0, .96], gold);
      prev = row;
    }
  }
  // 波口的正背两面沿同一组截线展开，内侧折面不出白边。
  fan(n: number, cuts: number[], at: (u: number, v: number, j: number) => P3, lip = 1) {
    for (const s of [-1, 1]) {
      let prev: number[] = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n, row = cuts.map((v, j) => {
          const [x, y, z] = at(u, v, j);
          return this.point([x, y, s * z], 1, u, v);
        });
        if (i) for (let k = 0; k < row.length - 1; k++) this.face([0, 0, s],
          [prev[k], row[k], row[k + 1], prev[k + 1]], [k ? 0 : lip, i === n ? 1 : 0, k === row.length - 2 ? 1 : 0, i === 1 ? 1 : 0]);
        prev = row;
      }
    }
  }
  // 钉帽画在每段侧壁上，腰带、腕珠和足鼓共用。起点错半格，中钉落在正背中线。
  studs(x: number, y: number, z: number, rx: number, rz: number, h: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n, row = (q: number) => {
        const t = a + (2 * q - 1) * Math.PI / n;
        return [0, 1].map(v => this.point([x + rx * Math.sin(t), y - h * v, z + rz * Math.cos(t)], 3, q, v));
      };
      const [l, r] = [row(0), row(1)];
      this.face([Math.sin(a), 0, Math.cos(a)], [l[0], r[0], r[1], l[1]], [1, 0, 1, 0]);
    }
  }
  // 分段在上沿开方口，底沿不断。肩垛与足砖侧墙共用。
  wall(x: number, y: number, z: number, w: number, h: number, s: number, depth: number) {
    let last: number[] = [];
    for (let i = 0; i <= 5; i++) {
      const u = i / 5, q = u * 2 - 1;
      const row = [0, .43, 1].map(v => this.point([x + q * w, y - v * h, z + s * (.02 * (1 - q * q) + v * depth)], 1, u, v));
      if (i) {
        if (i % 2) this.face([0, 0, s], [last[0], row[0], row[1], last[1]], [-1, 1, 0, 1]);
        this.face([0, 0, s], [last[1], row[1], row[2], last[2]], [i % 2 ? 0 : 1, i === 5 ? 1 : 0, 1, i === 1 ? 1 : 0]);
      }
      last = row;
    }
  }
  // 沿弧面铺圆瓣，横断面只亮左右口沿，瓣心不能冒出棱线。
  petal(tile: number, n: P3, at: (t: number, w: number, arch: number) => P3, steps = 7) {
    let prev: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, w = .015 + Math.pow(Math.sin(t * Math.PI), .53) * (.74 + t * .46);
      const row = [-1, 0, 1].map(u => this.point(at(t, u * w, u ? 0 : w), tile, .5 + u * .5, t));
      if (i) for (const k of [0, 1]) this.face(n, [prev[k], prev[k + 1], row[k + 1], row[k]], [0, k, 0, 1 - k]);
      prev = row;
    }
  }
}

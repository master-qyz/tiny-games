import * as THREE from 'three';
import { crestTile, paintCrests } from './shell-sigil-six';
import { ShellBuilder, type P3, type TailMotion } from './shell';

/** 一张线刻图集。红通道白芯，蓝通道金，绿通道控外晕。 */
const marks = ['thunder', 'sword', 'rune', 'swirl', 'stripes', 'circuit', 'stars', 'spots', 'taotie'];
let atlas: THREE.Texture | undefined;
export function sigilMap() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#008000'; g.fillRect(0, 0, 512, 512);
  marks.forEach((_, n) => {
    g.save(); g.translate(64 + n % 4 * 128, 64 + (n >> 2) * 128);
    g.strokeStyle = n === 1 ? '#00a0ff' : '#fffa00'; g.lineWidth = n ? 7 : 10;
    const line = (...a: number[]) => { g.beginPath(); for (let i = 0; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.stroke(); };
    switch (n) {
      case 0: line(-22, 23, -26, -26, 25, -26, 22, 5, -5, 5, -5, -10); line(-5, 17, 9, 17, -8, 38); break;
      case 1: g.lineWidth = 8; for (const y of [-24, 0, 24]) line(0, y - 12, 17, y, 0, y + 12, -17, y, 0, y - 12); break;
      case 2: line(0, 36, 0, 9, -26, -12, 0, -34, 26, -12, 0, 9); break;
      case 3: line(-24, 28, -29, -29, 29, -29, 24, 22, -6, 22, -6, -9, 10, -9); break;
      case 4: for (const i of [-19, 0, 19]) line(-26, i - 7, 0, i + 5, 26, i - 7); break;
      case 5: line(-22, 28, -22, 3, 0, 3, 0, -26, 27, -26); line(19, 30, 19, -9); break;
      case 6: line(0, -36, 10, -9, 33, 0, 10, 9, 0, 36, -10, 9, -33, 0, -10, -9, 0, -36); break;
      case 7: for (const [x, y] of [[0, 19], [-17, -14], [17, -14]]) g.strokeRect(x - 7, y - 7, 14, 14); break;
      case 8: for (const d of [-1, 1]) line(d * 6, 33, d * 6, -8, d * 29, -25, d * 24, 9, d * 15, 9);
    }
    g.restore();
  });
  atlas = new THREE.CanvasTexture(c); atlas.flipY = false; return atlas;
}
const { sin, cos, PI } = Math;
const motion = (): TailMotion => {
  let t = 0;
  return (dt, m, out, on) => {
    t += dt;
    out.forEach((v, i) => v.set(-Math.min(.24, m.vz * .016), .018 * sin(t * 2), .018 * sin(t * 1.6),
      (.48 + .52 * Math.min(1, on * 1.5)) * (1 + .014 * sin(2 * t - .24 * i))));
  };
};

/** 九剑按扇面展开，雷片与通用铭牌的下两格给后腰留缺口，避免和腰甲叠住。 */
export function buildSigil(mark: string, fitted = false, sp?: string) {
  const crest = sp ? crestTile(sp) : -1;
  const b = new ShellBuilder(), sword = mark === 'sword', blade = mark === 'blade', thunder = mark === 'thunder';
  const root: P3 = [0, fitted ? (sword ? 1.19 : 1.58) : sword || blade ? 1.105 : 1.42, -.32], tile = marks.includes(mark) ? marks.indexOf(mark) : 2;
  const angle = blade ? .39 : sword ? .342 : fitted ? .54 : .636;
  for (let i = 0; i < 9; i++) {
    const j = (i + 1) >> 1, a = (i % 2 ? 1 : -1) * j * angle, u = sin(a), v = cos(a);
    b.piece(mark + i, { bone: 'hips', set: 'grand', tail: i + 1, root, clean: true, at: j * .19 }, () => {
      const point = (x: number, y: number, z: number): P3 => [u * y + v * x, root[1] + v * y - u * x, root[2] + z - j * .02];
      const ids: [number, number][] = [];
      const vert = (x: number, y: number, z = 0, g = 0, uv?: [number, number]) => {
        const id = b.v(point(x, y, z), Math.max(0, Math.min(1, (y - .34) * (sword ? 1 : 1.45))), g);
        ids[id] = uv ?? [510 / 512, 510 / 512]; return id;
      };
      const st = (x: number, y: number): [number, number] => crest >= 0
        ? [((crest % 8) * 128 + 64 + x) / 1024, ((crest >> 3) * 128 + 64 - y) / 1024]
        : [(64 + tile % 4 * 128 + x) / 512, (64 + (tile >> 2) * 128 - y) / 512];
      if (blade) {
        const sign = i % 2 ? 1 : -1, len = 1.37 - j * .066;
        let last: number[] = [];
        for (const [h, w, off, t] of [[.23, .01, 0, -62], [.58, .08, 0, -59], [.8, .137, .02, 12], [.91, .082, .059, 59], [1, .001, .15, 62]]) {
          const row = [-1, 0, 1].map(q => vert(q * w + off * sign, h * len, q ? 0 : -.035, h > .95 ? 1.4 : 0, st(q * 58, t)));
          if (last.length) for (const k of [0, 1]) b.f([last[k], row[k], row[k + 1], last[k + 1]], .25, 0, [k ? 0 : 1, 0, k ? 1 : 0, 0]);
          last = row;
        }
      } else if (sword) {
        const h = .702 - j * .036, l = .665 - j * .021;
        const ring = (y: number, x: number, z: number, g: number) => [[0, y + x * 1.35], [x, y], [0, y - x * 1.35], [-x, y]].map(([dx, dy]) => vert(dx, dy, z, g));
        const a = ring(h, .076, -.016, 1.06), c = ring(h, .051, -.032, 1.35);
        for (let k = 0; k < 4; k++) b.f([a[k], a[(k + 1) % 4], c[(k + 1) % 4], c[k]], .5, 0, [-1, 0, 1, 0]);
        b.f([vert(0, h - (fitted ? .17 : .34)), vert(-.026, h - .13), a[2], vert(.026, h - .13)], .18);
        b.f(ring(h - (fitted ? .124 : .14), .024, -.021, 1.23), .55);
        let last: number[] = [];
        for (const [f, w, ty] of [[.08, .065, -58], [.23, .05, -42], [.79, .044, 53], [1, 0, 60]]) {
          const row = [-1, 0, 1].map(q => vert(q * w, h + f * l, q ? 0 : -.019, 0, st(q * 57, ty)));
          if (last.length) for (const k of [0, 1]) b.f([last[k], row[k], row[k + 1], last[k + 1]], .26, 0, [k ? .3 : 1, 0, k ? 1 : .3, 0]);
          last = row;
        }
      } else {
        const row = (y: number, w: number, z: number, g: number, t: number) => [-1, 0, 1].map(q => vert(q * w, y + (q ? 0 : .031), z - (q ? 0 : .023), g, st(q * 59, t)));
        const rows = [row(.535, .079, 0, 0, -59), row(.868, .185, -.018, 0, 59), row(.909, .162, -.027, 1.45, 61)];
        for (let n = 0; n < 2; n++) for (let k = 0; k < 2; k++) {
          const a = rows[n], c = rows[n + 1];
          b.f([a[k], c[k], c[k + 1], a[k + 1]], n ? .7 : .21, 0, [k ? 0 : 1, n ? 1 : -.5, k ? 1 : 0, n ? -1 : 1], n ? 1.16 : 0);
        }
      }
      b.mapUV((_, __, k) => ids[k]);
    }).one();
    // 剑已出鞘时保留剑座，最后三格仍能逐个点亮。
    if (sword && i >= 6) b.piece('seat' + (i + 1), { bone: 'hips', set: 'grand', tail: 11, root, clean: true, at: j * .19 }, () => {
      const r = .702 - j * .036;
      b.f([[0, .12], [.08, 0], [0, -.12], [-.08, 0]].map(([x, y]) =>
        b.v([u * (r + y) + v * x, root[1] + v * (r + y) - u * x, root[2] - j * .02], .4, 1)), .6);
      b.mapUV(() => [.995, .995]);
    }).one();
  }
  b.piece('arc', { bone: 'hips', set: 'grand', tail: 10, root, clean: true, at: .6 }, () => {
    for (const r of sword ? [.84, 1.09] : [.493, .787]) {
      let prev: number[] = [];
      const n = 72, span = blade ? 1.65 : sword ? 1.48 : fitted ? 2.32 : PI;
      for (let i = 0; i <= n; i++) {
        const a = span * (i / n * 2 - 1), jag = thunder && r > .6, d = r + (jag ? .049 * sin(34 * a) : 0);
        const row = [-1, 1].map(q => {
          const l = d + q * (.001 + (jag ? .009 : .004) * Math.sin(i * PI / n));
          return b.v([sin(a) * l, root[1] + cos(a) * (sword ? .8 : 1) * l, -.24], i / n);
        });
        if (i) b.f([prev[0], prev[1], row[1], row[0]], .92);
        prev = row;
      }
    }
    b.mapUV(() => [.995, .995]);
  }).one();
  const geo = b.build(undefined, { full: '', half: '', paint: crest >= 0 ? paintCrests : sigilMap });
  Object.assign(geo.userData, { motion, stiff: 1, film: .55, time: [.68, .32] }); return geo;
}

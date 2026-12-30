import { FIG } from '../human/rig';
import type { P3 } from './shell';
import { CrestForge, type CrestId } from './shell-crest';

export function crestStep(sp: CrestId, loose: boolean) {
  const b = new CrestForge(), x = FIG.f.HIP[0], k = loose ? 1.19 : 1;
  const rock = sp === 'pebblehog', lotus = sp === 'mossbun';
  const fort = sp === 'verdantstag', pearl = sp === 'pearlclam', ink = sp === 'inkoct';
  b.part('greave', { bone: 'shinL', set: 'step', at: .15, out: [.055, .05, .12], thin: .24 }, () => {
    for (const s of [-1, 1]) {
      const w = (rock ? .072 : .065) * k, z = k * .08 * s;
      b.plate(pearl ? 10 : 7, [[x, .467, z, w * .92, .021, rock || fort ? .01 : -.039], [x, .376, z * 1.08, w, .021], [x, .269, z * .91, w * .72], [x, .179, z * .82, w * .64]], s, rock ? .25 : 0);
    }
    if (pearl) b.disk(9, (u, v, h) => [x + .055 + .094 * u, .333 + v * .11, -.115 * k + .038 * u - h], [.4, 0, -1]);
    if (fort) b.band(x, .483, 0, .081 * k, .097 * k, .039, .32);
    b.band(x, .215, 0, k * (rock ? .077 : .054), .094 * k, rock ? .036 : .016, lotus ? 1 : .24);
    if (rock) b.band(x, .474, 0, .084 * k, .106 * k, .038, .3);
  }).both();

  if (fort) {
    b.part('brick', { bone: 'footL', set: 'step', out: [.14, .04, 0] }, () => {
      const c = x + .05;
      for (const s of [-1, 1]) {
        b.wall(c, .093, -.015 + s * .166, .109 * k, .084, s, 0);
        b.plate(1, [[0, .089, .109 * k * s, .166], [0, .01, .109 * k * s, .166]], s, 0, 1, 0, ([u, y, z]) => [c + z, y, -.015 - u]);
      }
      // 火沿外壁弯两次，沿用光焰的相位和衰减，鞋面留空。
      b.flame(() => {
        for (const j of [-1, 1]) {
          let last: number[] = [];
          for (let i = 0; i <= 12; i++) {
            const t = i / 12, w = .052 * (1 - t * .8), u = .123 * k + .038 * t + .032 * Math.sin(t * 11 + j);
            const row = [-1, 1].map(q => b.point([c + u + q * w, .05 + t * (j > 0 ? .273 : .384), -.044 + j * .076 - q * w * j], 10, .5 + q * .5, t, t, t * t));
            if (i) b.f([last[0], row[0], row[1], last[1]]);
            last = row;
          }
        }
      });
    }).both();
  } else if (pearl) {
    b.part('drum', { bone: 'footL', set: 'step', out: [.13, .05, -.05] }, () => {
      const c = x + .056;
      b.studs(c, .078, -.012, .124 * k, .177, .077, 12);
      b.disk(10, (u, v, h) => [c + u * .124 * k, .078 + h, -.012 + .177 * v], [0, 1, 0]);
    }).both();
  } else if (ink) {
    b.part('stroke', { bone: 'footL', set: 'step', out: [.13, .055, -.12] }, () => {
      let prev: number[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, a = -.39 + 4.18 * t, d = .008 + .054 * Math.sin(t * Math.PI);
        const row = [-1, 0, 1].map(u => b.point([x + .061 + Math.sin(a) * (.159 + u * d) * k, .033 + .042 * t + .024 * u * u, -.043 + (.172 + d * u) * Math.cos(a)], 3, t, .5 + u * .5, .64 + t * .36));
        if (i) for (const j of [0, 1]) b.face([0, 1, 0], [prev[j], row[j], row[j + 1], prev[j + 1]], [1 - j, 0, j, 0]);
        prev = row;
      }
    }).both();
  } else if (rock) {
    b.part('plinth', { bone: 'footL', set: 'step', out: [.13, .055, .03] }, () => {
      // 八边削角岩。只让顶面穿过鞋底，底沿保持在地表上方。
      const rim = [[-.076, .207], [.076, .207], [.102, .171], [.102, -.067], [.07, -.097], [-.07, -.097], [-.102, -.067], [-.102, .171]];
      const cap = b.point([x + .041, .055, -.009], 10, .5, .5);
      const rows = rim.map(([u, v]) => [.065, .008].map((y, j) => b.point([x + u * k + .041, y, v - .083], 10, .5 + u * 4, .34 + v * 3, j)));
      rows.forEach(([a, c], j) => {
        const [d, f] = rows[(j + 1) % rows.length], [u, v] = rim[j];
        b.face([0, 1, 0], [cap, a, d], [0, 1, 0]);
        b.face([u, 0, v], [a, c, f, d], [.6, 1, .6, 1], .8);
      });
    }).both();
  } else if (lotus) {
    b.part('lotus', { bone: 'footL', set: 'step', out: [.13, .04, -.06], thin: .23 }, () => {
      for (let j = 0; j < 8; j++) {
        const a = j * Math.PI / 4, u = Math.sin(a), v = Math.cos(a);
        b.petal(1, [u, 1, v], (t, q, h) => {
          const r = .035 + .106 * t;
          return [x + .033 + (u * r + q * .063 * v) * k, .021 + .078 * t * t + h * .017, -.023 + v * r * 1.49 - u * q * .081];
        }, 5);
      }
    }).both();
  } else {
    b.part('swallow', { bone: 'footL', set: 'step', out: [.16, .07, -.13] }, () => {
      const c = x + .086 * k;
      b.band(x, .17, 0, .075 * k, .087 * k, .025, .3);
      b.plate(6, [[c, .204, -.088, 0], [c, .155, -.107, .035], [c, .106, -.093, 0]], -1, .3, 1, 1);
      for (const s of [-1, 1]) {
        const turn = ([u, t, h]: P3): P3 => [c + t, .159 - t * .47 + u, h - t * .77];
        b.plate(1, [[0, 0, -.036, .016], [s * .021, .098, -.062, .033], [s * .054, .197 + s * .011, -.06, 0]], -1, .19, 1, 0, turn);
      }
    }).both();
  }
  return b.finish(sp);
}

export function crestRelic(sp: CrestId) {
  const b = new CrestForge(), rock = sp === 'pebblehog', lotus = sp === 'mossbun', fort = sp === 'verdantstag', ink = sp === 'inkoct';
  const id = { pebblehog: 'seal', mossbun: 'mortar', dewmoth: 'gourd', verdantstag: 'totem', pearlclam: 'mirror', inkoct: 'brush' };
  b.part(id[sp], { bone: 'relic', set: 'relic', out: [0, .07, .12], thin: .19 }, () => {
    if (sp === 'pearlclam') {
      for (const s of [-1, 1]) b.disk(0, (u, v, h) => [u * .159, .037 + v * .159, (h + .016) * s], [0, 0, s]);
      b.band(0, -.11, 0, .026, .027, .115, .89);
      b.studs(0, -.198, 0, .041, .042, .044, 6);
      return;
    }
    if (fort) {
      for (const s of [-1, 1]) b.disk(9, (u, v, h) => [u * .111, s * (.171 + h), v * .111], [0, s, 0]);
      for (const y of [.172, -.14]) b.band(0, y, 0, .124, .124, .033, .68);
    } else if (ink) {
      for (const y of [.268, .015]) b.band(0, y, 0, .054, .054, .044, .94);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, u = Math.sin(a), v = Math.cos(a);
      const turn = ([x, y, z]: P3): P3 => [x * v + z * u, y, z * v - x * u];
      if (rock) {
        b.plate(9, [[0, .056, .099, .099], [0, .023, .12, .12], [0, -.106, .132, .132]], 1, 0, 1, 0, turn);
        b.plate(2, [[0, -.105, .133, .133], [0, -.141, .139, .139]], 1, 0, 1, 1, turn);
        b.plate(10, [[0, .176, .024, .024], [0, .112, .068, .068], [0, .058, .062, .062]], 1, .3, .96, .4, turn);
      } else {
        // 以四面连续的弧片围合器腹，正背各留一枚完整大印。
        const bowl = (rows: [number, number][], tile: number) => b.plate(tile, rows.map(([y, r]) => [0, y, r * .707, r * .707, r * .293]), 1, 0, .67, 0, turn);
        if (fort) bowl([[.166, .112], [.016, .111], [-.166, .116]], 0);
        else if (ink) {
          bowl([[.26, .038], [.131, .043], [-.026, .045]], 3);
          bowl([[-.025, .049], [-.095, .079], [-.163, .061], [-.265, .004]], 3);
        } else if (lotus) bowl([[.043, .152], [-.039, .138], [-.106, .092], [-.122, .063]], 9);
        else {
          bowl([[.028, .051], [-.026, .115], [-.097, .129], [-.159, .098], [-.187, .048]], 9);
          bowl([[.156, .034], [.1, .084], [.054, .071], [.023, .048]], 10);
        }
      }
    }
    if (lotus) {
      b.band(0, .067, 0, .157, .157, .026);
      b.band(0, -.119, 0, .078, .078, .02);
      for (const s of [-1, 1]) b.plate(2, [[0, .224, s * .026, .027], [0, .197, s * .039, .037], [0, .167, s * .018, .019], [0, -.043, s * .03, .03]], s, .16, 1, .68, ([x, y, z]) => [x + y * .48, y, z]);
    } else if (sp === 'dewmoth') {
      b.band(0, .2, 0, .043, .043, .045);
      b.band(0, .042, 0, .065, .065, .022);
      for (const s of [-1, 1]) b.plate(1, [[s * .049, .04, 0, .013], [s * .126, .021, 0, .03], [s * .163, -.064, 0, 0]], 1);
    }
  }).one();
  return b.finish(sp, ['relic']);
}

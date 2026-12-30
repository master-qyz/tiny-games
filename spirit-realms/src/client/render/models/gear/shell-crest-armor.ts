import { FIG } from '../human/rig';
import type { P3, PieceOpt } from './shell';
import { CrestForge, type CrestId } from './shell-crest';

const clamp = (k: number) => Math.max(0, Math.min(1, k));
const torso: PieceOpt['bone'] = ([, y]) => {
  const k = clamp((y - 1.04) / .11); return [['chest', k], ['spine', 1 - k]];
};
const skirt: PieceOpt['bone'] = ([, y]) => {
  const k = clamp((1.01 - y) / .24) * .65; return [['hips', 1 - k], ['legL', k]];
};
const followPad = (weight: number): PieceOpt['bone'] => ([x]) => {
  const k = clamp((x - .11) * 4.5) * weight; return [['chest', 1 - k], ['padL', k]];
};

export function crestArmor(sp: CrestId, loose: boolean) {
  const b = new CrestForge(), rock = sp === 'pebblehog', lotus = sp === 'mossbun';
  const fort = sp === 'verdantstag', pearl = sp === 'pearlclam', ink = sp === 'inkoct';
  const pad = followPad(fort || pearl ? .34 : .9);
  const wide = loose ? 1.1 : 1, arm = FIG.f.SHOULDER[0], body = ([x, y, z]: P3): P3 => [x * wide, y, z * wide];
  // 发带旁的搭扣随帽围外让，收在发髻以下。
  b.part('fin', { bone: 'head', at: .65, out: [.15, .02, 0], thin: .43 }, () => {
    if (lotus) b.petal(1, [1, 0, -.5], (t, u, h) => [.139 + h * .008, 1.61 - t * .071, -.053 + u * .025], 5);
    else b.plate(rock ? 2 : 6, [[0, 1.611, .137, rock ? .016 : 0], [0, 1.58, .145, .024], [0, 1.55, .142, rock ? .015 : 0]], 1, .1, 1, .69, ([x, y, z]) => [z, y, -.052 - x]);
  }).both();
  for (const s of [-1, 1]) {
    const back = s < 0, z = back ? -.122 : .134, out: P3 = [0, 0, s * .15];
    b.part(back ? 'back' : 'breast', { bone: torso, at: .04, out, thin: .24 }, () => {
      const w = back ? .145 : .132;
      b.plate(lotus ? 10 : 5, [[0, 1.369, z * .77, .095, .034, -.024], [0, 1.308, z, w, .036], [0, 1.185, z * .91, w * .89, .038, -.024], [0, 1.119, z * .78, .077, .032, -.036]], s, 0, .92, 0, body);
      if (fort || pearl || ink) {
        const r = fort ? .113 : .13, d = z + .058 * s;
        b.plate(0, [[0, 1.357, d, fort ? r : r * .78], [0, 1.244, d + .008 * s, fort ? r : r * 1.12], [0, 1.131, d - .011 * s, fort ? r : .079]], s, 0, fort ? 1 : .25, 0, body);
      } else if (lotus) {
        const r = back ? .102 : .09;
        b.disk(0, (u, v, h) => body([u * r, 1.244 + v * r, z + s * (.073 + h)]), out);
      } else {
        const d = z + s * .063, r = w * .97;
        b.plate(0, [[0, 1.333, d - s * .02, r * .78, .02], [0, 1.246, d, r, .016], [0, 1.152, d - s * .019, r * .73, .022, -.015]], s, 0, .56, 0, body);
      }
    }).one();
  }
  if (fort || pearl || ink) b.part('flank', { bone: torso, at: .16, out: [.11, 0, 0] }, () => {
    b.plate(10, [[0, 1.29, .138, .124], [0, 1.184, .126, .114], [0, 1.083, .088, .108]], 1, 0, .51, 0, ([x, y, z]) => body([z, y, -x]));
  }).both();
  b.part('belt', { bone: 'spine', at: .27, out: [0, .035, -.1], thin: .24 }, () => {
    if (pearl) b.studs(0, 1.105, 0, .164 * wide, .171 * wide, .082, 12);
    else b.band(0, 1.09, 0, .141 * wide, .135 * wide, lotus ? .026 : .049, .24, 14);
    if (fort) for (const s of [-1, 1]) b.plate(6, [[0, 1.105, s * .156 * wide, .042], [0, 1.024, s * .161 * wide, .042]], s, 0, 1, .62);
    if (rock || lotus || ink) for (const s of [-1, 1]) {
      const r = lotus ? .026 : .038;
      b.disk(6, (u, v, h) => [r * u, 1.066 + r * v, s * (.146 * wide + h)], [0, 0, s]);
    }
  }).one();
  b.part('collar', { bone: 'chest', at: .59, out: [0, .09, -.035], thin: .35 }, () => {
    const high = sp === 'dewmoth';
    b.band(0, high ? 1.419 : 1.381, -.01, high ? .101 : .071, high ? .117 : .084, high ? .082 : .033, .2);
  }).one();

  if (fort) {
    b.part('pad', { bone: pad, at: .1, out: [.16, .1, 0], lift: .018 }, () => {
      for (const s of [-1, 1]) {
        b.wall(.259, 1.466, .061 * s * wide, .14, .131, s, .079 * wide);
        b.plate(1, [[.259, 1.335, .14 * s * wide, .14], [.283, 1.254, .166 * s * wide, .148], [.285, 1.219, .173 * s * wide, .158]], s, .36);
      }
    }).both();
  } else if (pearl) {
    b.part('pad', { bone: pad, at: .12, out: [.16, .12, 0], lift: .015 }, () => {
      b.fan(30, [0, .34, .79, 1], (u, v) => {
        const a = u * 2.03 - .55, scallop = Math.sin(u * Math.PI * 5) ** 2, r = .067 + (1 - v) * (.259 + .024 * scallop);
        return [.235 + r * Math.sin(a), 1.157 + r * Math.cos(a), wide * (.024 + .101 * v + .077 * Math.sin(v * Math.PI) + .01 * scallop) * (1 - .65 * u ** 4)];
      }, -1);
    }).both();
  } else if (ink) {
    // 人物右侧是负 X。偏肩只随右臂抬落，左袖整段留空。
    b.part('padR', { bone: ([x]) => {
      const k = clamp((-x - .1) * 3.8) * .23; return [['chest', 1 - k], ['padR', k]];
    }, at: .13, out: [-.19, .08, 0], lift: .016 }, () => {
      const curl = [-.046, -.076, -.07, -.028, .032, -.028, -.048, -.015];
      b.fan(20, [0, .12, .26, .43, .6, .75, .88, 1], (u, v, j) => {
        const x = .084 + u * .48 + u ** 4 * curl[j];
        const top = 1.344 + .158 * Math.sin(Math.PI * u) + .048 * Math.sin(u * 9.42 - .1);
        const low = 1.207 + .073 * Math.sin(u * 5.4) + .027 * Math.sin(u * 12.6) - .044 * u;
        return [-x, top + (low - top) * v, wide * (.082 + .074 * Math.sin(v * Math.PI) + .044 * v) * (1 - .91 * u ** 2)];
      });
    }).one();
  } else for (let j = 0; j < 2; j++) b.part('pad' + j, { bone: pad, at: .1 + j * .095, out: [.15, .1, 0], lift: .014, thin: .24 }, () => {
    for (const s of [-1, 1]) {
      const z = s * (.133 - j * .014) * wide - .012, y = rock ? 1.413 - j * .126 : 1.391 - j * .106;
      if (rock) {
        const x = .254 + j * .042, w = .161 + j * .005;
        b.plate(1, [[x, y, -.012, w * .69, .009, .016], [x, y - .032, z * .67, w * .88, .008, .013], [x, y - .074, z, w, .019, .01], [x, y - .117, z, w * .89, .017, .01]], s, .14);
        b.plate(2, [[x, y - .099, z + .01 * s, w * .96, .023, .01], [x, y - .12, z + .007 * s, w * .88, .016, .01]], s, 0, .92, 1.08);
      } else if (lotus) {
        b.petal(1, [0, .7, s], (t, u, h) => [.084 + .25 * t + .025 * u, y - (.138 + .012 * j) * t + .049 * h + .078 * u, -.012 + s * (.127 + u * .069 - .012 * t) * wide]);
      } else {
        const at = ([x, y, z]: P3): P3 => [x, y + Math.max(0, x - .242) * (j ? -.54 : .81), z];
        b.plate(j ? 5 : 1, [[.188, y, -.012, .083], [.213, y - .034, z * .82, .103], [.206, y - .101, z, .066]], s, .25, 1, 0, at);
        if (!j) b.plate(2, [[.208, y - .085, z + .006 * s, .073], [.206, y - .102, z + .007 * s, .068]], s, 0, .85, 1.1, at);
      }
    }
  }).both();

  b.part('bracer', { bone: 'foreL', at: .42, out: [.135, .03, 0], thin: .34 }, () => {
    const k = loose ? 1.17 : 1;
    if (pearl) {
      b.studs(arm, .942, 0, .078 * k, .077 * k, .061, 8);
      return;
    }
    b.band(arm, .914, 0, .058 * k, .058 * k, .02);
    if (lotus) {
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * Math.PI / 5, u = Math.sin(a), v = Math.cos(a);
        b.petal(3, [u, 0, v], (t, q, h) => {
          const r = (.051 + t * .036 + h * .027) * k;
          return [arm + r * u + q * .042 * v, .906 + t * (i % 2 ? .091 : .116), r * v - q * .042 * u];
        }, 5);
      }
    } else {
      for (const s of [-1, 1]) {
        const w = rock || fort || ink ? .074 : .052, z = .062 * s;
        b.plate(3, [[0, 1.056, z, w * .84, .022, .026], [0, 1.008, z, w, .025], [0, .91, z * .84, .043, .014, -.008]], s, .13, 1, 0, ([x, y, z]) => [arm + x * k, y, z * k]);
      }
      if (rock || fort) b.band(arm, 1.06, 0, .082 * k, .086 * k, fort ? .039 : .021, .32);
    }
  }).both();

  if (fort || pearl) {
    const n = pearl ? 12 : 10;
    for (let j = 0; j < (pearl ? 1 : 2); j++) for (let i = 0; i < n; i++) {
      const a = (i + j * .5) * 2 * Math.PI / n, u = Math.sin(a), v = Math.cos(a);
      // 上下错半砖。腰甲随髋转，侧砖只分少量权重给大腿，以免抬膝掀起整行。
      const bone: PieceOpt['bone'] = ([, y]) => {
        const k = clamp((1.01 - y) / .3) * Math.abs(u) * .38;
        return [['hips', 1 - k], [u > 0 ? 'legL' : 'legR', k]];
      };
      b.part('fauld' + j + '-' + i, { bone, at: .31 + j * .11 + .04 * Math.abs(u), out: [.13 * u, -.08, .13 * v] }, () => {
        const turn = ([x, y, z]: P3): P3 => body([x * v + z * u, y, (z * v - x * u) * .8]);
        if (pearl) {
          b.plate(4, [[0, 1.012, .162, .042], [0, .901, .232, .066, .03], [0, .797 + .031 * Math.abs(u), .328, .09, .016, -.035]], 1, .24, 1, 0, turn);
        } else {
          const y = 1.05 - .138 * j, r = j ? .223 : .16;
          b.plate(4, [[0, y, r, r * .302], [0, y - .102, r + .067, (r + .067) * .305], [0, y - .128, r + .087, (r + .087) * .305]], 1, 0, 1, 0, turn);
          b.plate(10, [[0, y - .126, r + .087, r * .205], [0, y - .17, r + .092, r * .205]], 1, 0, .94, .28, turn);
        }
      }).one();
    }
  } else if (ink) {
    for (const side of [1, -1]) {
      const long = side > 0;
      b.part(long ? 'train' : 'flap', { bone: 'hips', at: long ? .4 : .32, out: [.16 * side, -.1, 0] }, () => {
        for (const s of [-1, 1]) {
          const at = ([x, y, z]: P3): P3 => body([x * side, y, s * (z - .51 * (x - .1)) * clamp((y - .36) / .3)]);
          if (long) b.plate(4, [[.082, 1.054, .165, .069], [.125, .939, .195, .103], [.166, .795, .233, .126], [.215, .647, .245, .142], [.245, .558, .251, .122, .021, -.041], [.313, .486, .249, .086, .008, -.046], [.368, .421, .241, .039, .006, -.023], [.383, .334, .241, 0]], 1, .09, 1, 0, at);
          else b.plate(3, [[.087, 1.054, .166, .067], [.131, .946, .198, .09], [.171, .858, .224, .108, .022, .024], [.213, .795, .246, .086, .01, .045]], 1, .1, 1, 0, at);
        }
      }).one();
    }
    b.part('pendant', { bone: 'hips', at: .52, out: [0, -.12, 0] }, () => {
      for (const s of [-1, 1]) {
        b.plate(2, [[0, 1.041, s * .186, .009], [0, .996, s * .202, .01], [0, .979, s * .211, .036]], s, .16, 1, 1);
        for (const x of [-.026, 0, .026]) b.plate(10, [[x, .98, s * .211, .005], [x, .919, s * .216, .005]], s, 0, 1, 1);
        b.plate(10, [[0, .92, s * .216, .035], [0, .91, s * .216, .035]], s, 0, 1, 1);
      }
    }).one();
  } else if (rock) {
    // 钟摆的折面沿腰围排开，正中两侧各让半道缝给裤装。
    for (let j = 0; j < 4; j++) b.part('fauld' + j, { bone: skirt, at: .31 + j * .06, out: [.115, -.07, -.045], thin: .27 }, () => {
      const a = .497 + j * .716, u = Math.sin(a), v = Math.cos(a);
      const turn = ([x, y, z]: P3): P3 => body([x * v + z * u, y, (z * v - x * u) * .78]);
      b.plate(4, [[0, 1.054, .147, .051], [0, .933, .216, .077], [0, .768, .314, .114], [0, .725, .329, .118, .013, .012]], 1, .22, 1, 0, turn);
      b.plate(10, [[0, .758, .331, .118, .014, .01], [0, .723, .337, .12, .016, .012]], 1, .1, 1, 1.08, turn);
      b.plate(2, [[0, 1.026, .159, .059], [0, .938, .226, .082]], 1, .24, .89, .17, turn);
    }).both();
    b.part('bellLip', { bone: 'hips', at: .5, out: [0, -.13, 0] }, () => {
      for (const s of [-1, 1]) b.plate(2, [[0, .76, s * .257, .073, .008, -.014], [0, .728, s * .265, .075, .008, -.016]], s, 0, 1, 1, body);
    }).one();
  } else if (lotus) {
    for (const s of [-1, 1]) {
      b.part('heart' + s, { bone: 'hips', at: .35, out: [0, -.09, s * .12], thin: .29 }, () => {
        b.petal(4, [0, 0, s], (t, u, h) => body([.131 * u, 1.033 - .299 * t, s * (.152 + .116 * t + .063 * h)]));
      }).one();
      for (let j = 0; j < 2; j++) b.part('petal' + s + j, { bone: skirt, at: .34 + .08 * j, out: [.13, -.08, s * .12], thin: .26 }, () => {
        const a = .56 + j * .72, c = Math.cos(a), d = Math.sin(a);
        b.petal(4, [d, 0, s * c], (t, u, h) => {
          const r = .156 + .18 * t + .033 * h;
          return body([d * r + .112 * u * c, 1.033 - t * (.339 - j * .052), s * (c * r - .112 * u * d) * .74]);
        });
        if (!j) b.petal(1, [.5, .4, s], (t, u, h) => body([.031 + .207 * t + u * .062, 1.054 - .155 * t + u * .064, s * (.196 + .114 * h + .019 * t)]));
      }).both();
    }
  } else {
    b.part('mantle', { bone: torso, at: .21, out: [.09, .05, -.16], thin: .26 }, () => {
      b.plate(4, [[.112, 1.334, -.117, .052], [.161, 1.151, -.183, .065], [.199, .97, -.22, .081], [.211, .869, -.246, .09]], -1, .15, 1, 0,
        ([x, y, z]) => body([x, y - (x - .16) * .31, z + (x - .12) * .34]));
    }).both();
    b.part('tasset', { bone: skirt, at: .4, out: [.12, -.11, 0], thin: .24 }, () => {
      for (const s of [-1, 1]) b.plate(4, [[.096, 1.027, .14 * s, .055], [.127, .858, .166 * s, .069], [.152, .679, .19 * s, .084], [.184, .559, .218 * s, .105]], s, .14, 1, 0,
        ([x, y, z]) => body([x, y - (x - .16) * .13, z - s * (x - .12) * .32]));
    }).both();
  }
  return b.finish(sp);
}

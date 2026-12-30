import { FIG } from '../human/rig';
import type { P3, PieceOpt } from './shell';
import { Forge, runeOf } from './shell-forge';

const cut = (k: number) => Math.max(0, Math.min(1, k));
const torso: PieceOpt['bone'] = ([, y]) => {
  const k = cut((y - 1.04) / .11); return [['chest', k], ['spine', 1 - k]];
};
const skirt: PieceOpt['bone'] = ([, y]) => {
  const k = cut((1.05 - y) / .22) * .67; return [['hips', 1 - k], ['legL', k]];
};
const pad: PieceOpt['bone'] = ([x]) => {
  const k = cut((x - .103) * 4.3) * .93; return [['chest', 1 - k], ['padL', k]];
};

export function forgeArmor(thunder: boolean, loose: boolean) {
  const b = new Forge(), wide = loose ? 1.09 : 1, arm = FIG.f.SHOULDER[0];
  const body = ([x, y, z]: P3): P3 => [x * wide, y, z * wide];
  const gem = (x: number, y: number, z: number, r: number, s: number) =>
    b.plate(0, [[x, y + 1.32 * r, z, 0], [x, y, z, r, .01], [x, y - 1.32 * r, z, 0]], s, .2, 1, 1.15);
  b.part('fin', { bone: 'head', at: .65, out: [.14, .04, 0] }, () => {
    for (const s of [-1, 1]) {
      if (thunder) {
        b.plate(2, [[.16, 1.626, s * .048, .032], [.166, 1.58, s * .068, .042], [.155, 1.536, s * .06, .025]], s, .3);
        gem(.173, 1.548, s * .083, .016, s);
      } else {
        b.plate(1, [[.136, 1.542, s * .065, .019], [.158, 1.595, s * .057, .025], [.205, 1.689, s * .02, 0]], s, -.65);
        gem(.152, 1.568, s * .079, .013, s);
      }
    }
  }).both();

  for (const s of [-1, 1]) {
    const back = s < 0, z = back ? -.12 : .135, out: P3 = [0, 0, s * .18];
    b.part(back ? 'back' : 'breast', { bone: torso, at: .04, out }, () => {
      b.plate(5, [[0, 1.374, z, .093, .043, -.036], [0, 1.301, z, .139, .045], [0, 1.17, z * .83, .114, .039, -.045], [0, 1.112, z * .8, .081, .032, -.045]], s, 0, 1, 0, body);
      if (thunder) {
        const r = back ? .092 : .084;
        b.disk(0, (x, y, h) => body([x * r, 1.248 + y * r, z + s * (.058 + h)]), out);
      } else {
        // 剑格架在肩胛之间，剑脊在腰封前收尖。
        b.plate(4, [[0, 1.375, z + s * .052, .034], [0, 1.314, z + s * .06, .041], [0, 1.139, z + s * .04, .028], [0, 1.066, z + s * .036, 0]], s, -1, 1, 0, body);
        gem(0, 1.318, (z + s * .081) * wide, .029, s);
      }
    }).one();
    b.part('belt' + s, { bone: 'spine', at: .28, out }, () => {
      b.plate(2, [[0, 1.106, z * .86, .132, .035, -.024], [0, 1.063, z, .138, .037, -.019], [0, 1.034, z * .92, .113, .04, -.017]], s, .24, .9, 0, body);
      if (thunder) b.disk(0, (x, y, h) => body([x * .039, 1.054 + y * .039, z + s * (.057 + h)]), out);
      else gem(0, 1.055, (z + s * .064) * wide, .039, s);
    }).one();
  }
  b.part('flank', { bone: torso, at: .1, out: [.12, 0, 0], thin: .5 }, () => {
    b.plate(2, [[0, 1.287, .136, .119], [0, 1.195, .129, .101], [0, 1.115, .112, .088]], 1, .3, .72, 0, ([x, y, z]) => body([z, y, x]));
  }).both();

  b.part('mantle', { bone: pad, at: .08, out: [.08, .12, 0], thin: .46 }, () => {
    b.plate(2, [[.14, -.124, 1.347, .047], [.167, -.014, 1.383, .083], [.14, .103, 1.353, .047]], 1, .34, .82, 0,
      ([x, z, y]) => [x, y, z * wide]);
  }).both();
  for (let j = 0; j < 3; j++) b.part('pad' + j, { bone: pad, at: .13 + j * .064, lift: .014 - j * .005, out: [.145, .078, 0], thin: .16 }, () => {
    for (const s of [-1, 1]) {
      const z = s * (.113 - j * .012) * wide - .012, y = 1.394 - j * .073, w = .115 - j * .014;
      if (thunder) {
        const x = .231 - j * .008;
        b.plate(j ? 2 : 1, [[x, y, z - s * .051, w * .81, .012, -.012], [x + .008, y - .043, z, w, .015, -.012], [x + .035, y - .104, z + s * .012, w * .93, .012, -.014]], s, .22, 1);
        if (!j) b.plate(2, [[x, y + .009, -.012, w * .78, .01, -.018], [x, y - .005, z - s * .035, w * .9, .012, -.015], [x + .012, y - .023, z - s * .02, w * .96, .01, -.012]], s, .21, 1, 1.07);
      } else {
        const h = 1.326 - j * .052, length = .388 - j * .018;
        b.plate(1, [[0, .119, z, .033], [0, .222, z + .009 * s, .034], [0, length, z * .75, 0]], s, -.58, 1, 0,
          ([x, y, z]) => [y, h + x + (y - .15) * (.49 - j * .385), z]);
      }
    }
  }).both();
  b.part('bracer', { bone: 'foreL', at: .42, out: [.14, .01, 0], thin: .24 }, () => {
    const k = loose ? 1.18 : 1;
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2, u = Math.cos(a), v = Math.sin(a);
      const at = ([x, y, z]: P3): P3 => [arm + k * (x * u + v * z), y, .004 + k * (z * u - x * v)];
      b.plate(j % 2 ? 2 : 3, [[0, 1.051, .054, .054, .014, .048], [0, .986, .055, .055], [0, .912, .043, .043, .012, -.016]], 1, .22, .86, 0, at);
      b.plate(2, [[0, .889, .043, .043, .006], [0, .872, .043, .043, .006]], 1, 0, .78, 1, at);
    }
  }).both();

  if (thunder) {
    b.part('sealTie', { bone: 'hips', at: .33, out: [0, 0, -.12] }, () => {
      b.plate(2, [[0, 1.02, -.192, .014], [0, .976, -.198, .033], [0, .933, -.21, .024]], -1, .22, .8, 1.08);
      b.plate(2, [[0, .932, -.21, .021], [0, .883, -.21, .035]], -1, .43, .9, 1.21);
    }).one();
    for (let j = 0; j < 3; j++) b.part('cloud' + j, { bone: skirt, at: .26 + j * .062, thin: .3, out: [.12, -.04, -.05] }, () => {
      for (const s of [-1, 1]) {
        const x = .103 + j * .03, y = 1.044 - j * .066, z = s * (.17 - j * .013);
        b.plate(2, [[x, y, z, .058], [x + .038, y - .059, z + s * .015, .078], [x + .066, y - .116, z + s * .012, .091]], s, .3, .93, 0,
          ([u, v, w]) => body([u, v - (u - x) * .27, w - s * (u - x) * .37]));
      }
    }).both();
    b.part('hem', { bone: skirt, at: .52, thin: .28, out: [.13, -.09, -.09] }, () => {
      b.plate(2, [[.157, .852, -.12, .062], [.187, .666, -.147, .069], [.247, .441, -.136, 0]], -1, .4, 1, .18, body);
    }).both();
    b.part('fauld', { bone: skirt, at: .45, thin: .28, out: [.16, -.06, -.035] }, () => {
      for (const s of [-1, 1]) {
        b.plate(4, [[.137, .986, s * .119, .064], [.201, .8, s * .151, .086], [.238, .684, s * .177, .1], [.297, .581, s * .182, .078, .024, .014], [.359, .545, s * .177, 0]], s, .3, 1, 0,
          ([x, y, z]) => body([x, y - (x - .18) * .51, z - s * (x - .18) * .45]));
      }
    }).both();
  } else {
    for (let j = 0; j < 2; j++) b.part('tasset' + j, { bone: skirt, at: .35 + j * .09, out: [.1, -.1, -.04], thin: .32 }, () => {
      for (const s of [-1, 1]) {
        const z = s * (.157 - j * .062);
        b.plate(4, [[.081 + j * .048, 1.04, z, .036], [.154 + j * .053, .83, z * 1.14, .041], [.22 + j * .116, .542 + j * .165, z * 1.19, .042], [.258 + j * .171, .34 + j * .224, z * 1.26, 0]], s, -.42, 1, 0, body);
      }
    }).both();
    for (const s of [-1, 1]) b.part('pendant' + s, { bone: 'hips', at: .37, thin: .42, out: [0, -.09, s * .12] }, () => {
      b.plate(4, [[0, 1.02, s * .175, .043], [0, .889, s * .196, .036], [0, .76, s * .212, .029], [0, .63, s * .225, 0]], s, -.62, 1, 0, body);
    }).one();
  }
  return b.build(undefined, runeOf(thunder));
}

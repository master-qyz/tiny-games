import { FIG } from '../human/rig';
import type { P3 } from './shell';
import { Forge, runeOf } from './shell-forge';

export function forgeStep(thunder: boolean, loose: boolean) {
  const b = new Forge(), x = FIG.f.HIP[0], k = loose ? 1.22 : 1;
  b.part('greave', { bone: 'shinL', set: 'step', at: .15, out: [.055, .05, .12], thin: .66 }, () => {
    for (const s of [-1, 1]) {
      const z = s * .07 * k, w = k * .062;
      b.plate(7, [[x, .48, z, w, .023, thunder ? -.035 : .048], [x, .408, z * 1.2, w, .021], [x, .236, z, w * .68], [x, .159, z * .97, w * .57, .018, -.034]], s, .4);
      b.plate(2, [[x, .483, z + .007 * s, w, .025, thunder ? -.035 : .048], [x, .452, z + .01 * s, w, .025, thunder ? -.035 : .045]], s, .2, 1, 1);
    }
  }).both();
  if (thunder) {
    b.part('wheel', { bone: 'footL', set: 'step', out: [.185, .045, -.065] }, () => {
      const c = x + .122 * k;
      b.disk(6, (u, v, h) => [c + u * .096 + h * .7, .131 + v * .124, -.025 + u * .079 - h * .75], [.7, 0, -.75], true);
      // 流光沿轮辋跑，雷印保持正立。
      b.flow(.74, 0, () => {
        let last: number[] = [];
        for (let j = 0; j <= 28; j++) {
          const a = j * Math.PI / 14, row = [.99, 1.16].map(r => b.v([c + Math.sin(a) * r * .096, .131 + Math.cos(a) * r * .124, -.025 + Math.sin(a) * r * .079], j / 28, 1));
          if (j) b.f([...last, row[1], row[0]]); last = row;
        }
      });
    }).both();
  } else {
    // 横剑和站姿共用根骨，双脚分开时不让剑板跟着任一只脚翻转。
    b.part('board', { bone: 'root', set: 'step', out: [0, .035, -.23] }, () => {
      for (const s of [-1, 1]) {
        const at = ([x, y, z]: P3): P3 => [-y, z - .024, -x + y * .16];
        b.plate(7, [[0, -.38, 0, .121, .031], [0, -.15, 0, .154, .032], [0, .525, 0, .108, .032], [0, .824, 0, 0]], s, -.76, 1, 0, at);
        b.plate(2, [[0, -.783, 0, .04, .03], [0, -.692, 0, .035, .035], [0, -.4, 0, .042, .034]], s, .22, 1, 0, at);
        b.plate(0, [[0, -.526, .013 * s, 0], [0, -.385, .02 * s, .193, .03], [0, -.244, .013 * s, 0]], s, .25, 1, .32, at);
        const rim = ([u, v, h]: P3): P3 => [-v, -.021 + u, s * h + v * .16];
        b.plate(2, [[0, -.77, .04, .027], [0, -.45, .04, .027]], 1, -.7, 1, 0, rim);
        b.plate(0, [[0, -.83, .04, 0], [0, -.768, .054, .049], [0, -.71, .04, 0]], 1, .31, 1, 1.12, rim);
        for (const q of [-1, 1]) b.plate(1, [[.086 * q, -.428, 0, .046], [.147 * q, -.419, 0, .035], [.235 * q, -.513, 0, 0]], s, .62, 1, 1.2, at);
      }
      b.plate(0, [[.41, .09, -.1, 0], [.41, -.018, -.114, .113], [.41, -.13, -.1, 0]], -1, .28, 1, .13);
    }).one();
  }
  return b.build(undefined, runeOf(thunder));
}

export function forgeRelic(thunder: boolean) {
  const b = new Forge();
  b.part(thunder ? 'seal' : 'case', { bone: 'relic', set: 'relic', out: [0, .07, .12] }, () => {
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2, u = Math.cos(a), v = Math.sin(a);
      const at = ([x, y, z]: P3): P3 => [x * u + v * z, y, z * u - x * v];
      if (thunder) {
        b.plate(9, [[0, .081, .094, .094], [0, -.03, .105, .105], [0, -.112, .111, .111]], 1, .16, 1, 0, at);
        b.plate(2, [[0, -.112, .114, .114], [0, -.137, .117, .117]], 1, .3, 1, 1.1, at);
        b.plate(0, [[0, .164, .026, .026], [0, .118, .052, .052], [0, .082, .032, .032]], 1, .55, 1, 1.12, at);
      } else {
        const w = j % 2 ? .053 : .089, z = j % 2 ? .089 : .053;
        b.plate(4, [[0, .134, z, w], [0, .061, z, w], [0, -.107, z, w], [0, -.18, z * .84, w * .84]], 1, .44, 1, 0, at);
        for (const h of [.146, -.164]) b.plate(2, [[0, h, z + .004, w], [0, h - .024, z + .004, w]], 1, .4, 1, 1, at);
      }
    }
    if (!thunder) for (let i = -3; i <= 3; i++) {
      const x = i * .024;
      b.plate(1, [[x, .13, 0, .01], [x * 1.2, .181, 0, .015], [x * 1.65, .257 - Math.abs(i) * .023, 0, 0]], 1, -.64);
    }
  }).one();
  return b.build(['relic'], runeOf(thunder));
}

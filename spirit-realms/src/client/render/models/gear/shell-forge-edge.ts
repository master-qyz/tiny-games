import type { WeaponType } from '../../../../shared/types';
import { DRUM, EDGE, ORB } from './arms';
import { ShellBuilder, type P3 } from './shell';

/** 沿实物刃线放样，锤取两端锤面，杖取宝珠外圈。雷折有两次回切，剑脊在根部开菱口。 */
export function forgeEdge(thunder: boolean, type: WeaponType) {
  const b = new ShellBuilder(), spine = EDGE[type]?.(), hammer = type === 'hammer', staff = type === 'staff';
  if (!spine && !hammer && !staff) return null;
  b.piece('blade', { bone: 'blade', clean: true }, () => {
    const profile = thunder ? [[0, .48], [.19, 1.46], [.22, 1.04], [.52, 1.48], [.54, .99], [.78, 1.22], [1.13, 0]]
      : [[0, .5], [.13, 1.41], [.2, 1.09], [.8, type === 'greatsword' ? 1.25 : .92], [1.13, 0]];
    for (const side of [-1, 1]) {
      // 横向 u 以半刃宽为单位，h 是离开刃面的厚度。
      const pos = (t: number, u: number, h: number): P3 => {
        if (spine) return spine.p(t, side * u, h * spine.H * 2.4);
        if (hammer) return [h * .22, DRUM.y + side * u * DRUM.r * 1.19, (t / 1.13 * 2 - 1) * DRUM.l * 1.69];
        return [side * u * ORB.r * 1.21, ORB.y - .154 + t * .64, h * .13];
      };
      let prev: number[] = [];
      for (const [t, w] of profile) {
        const v = (u: number, h = 0) => b.v(pos(t, u, h), t / 1.13);
        const row = [v(w), v(w + (spine ? .57 : .38)), v(0, w ? 1 : 0), v(0, w ? -1 : 0)];
        if (prev.length) {
          for (const k of [2, 3]) {
            const face = [prev[0], row[0], row[k], prev[k]];
            if (!w) face.splice(2, 1);
            b.f(face, 0, 0, w ? [1, 0, .08, 0] : [1, .08, 0]);
          }
          b.glow(() => b.f([prev[0], row[0], row[1], prev[1]]));
        }
        prev = row;
      }
      const mark = thunder ? [[.12, .63], [.36, .18], [.34, .58], [.68, .14]] : [[.08, 0], [.22, .56], [.36, 0], [.64, 0]];
      for (const k of [-1, 1]) {
        let last: number[] = [];
        for (const [t, u] of mark) {
          const row = [-1, 1].map(q => b.v(pos(t, u + q * .043, k * (1.04 - u * .64)), t, 1));
          if (last.length && (thunder || side > 0 || t < .6)) b.f([...last, row[1], row[0]], 1);
          last = row;
        }
      }
    }
  }).one();
  return b.build(['blade']);
}

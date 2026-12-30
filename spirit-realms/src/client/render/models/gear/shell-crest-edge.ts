import type { WeaponType } from '../../../../shared/types';
import { DRUM, EDGE, LIMB, ORB } from './arms';
import { ShellBuilder, type P3 } from './shell';
import type { CrestId } from './shell-crest';

/** 钟唇作台阶，花瓣向尖端合拢，旗角向根部回折；垛口、波扇和回锋共用刃脊。弓上下臂共用实物的弧线与握把偏移。 */
export function crestEdge(sp: CrestId, type: WeaponType) {
  const b = new ShellBuilder(), bow = type === 'bow', hammer = type === 'hammer', spine = bow ? LIMB() : EDGE[type]?.();
  const ring = type === 'ring' && sp === 'pearlclam', lute = type === 'lute' && sp === 'inkoct';
  if (!spine && !hammer && !ring && !lute && type !== 'staff') return null;
  const rock = sp === 'pebblehog', lotus = sp === 'mossbun';
  const fort = sp === 'verdantstag', pearl = sp === 'pearlclam', ink = sp === 'inkoct';
  const profile = fort ? [[0, .82], [.11, 1.46], [.23, 1.46], [.24, 1.09], [.35, 1.09], [.36, 1.4], [.53, 1.4], [.87, .88], [1.12, 0]]
    : pearl ? [[0, .6], [.17, 1.18], [.26, 1.27], [.32, 1.16], [.47, 1.46], [.59, 1.25], [.67, 1.34], [.84, 1.12], [1.12, 0]]
    : ink ? [[0, .69], [.09, 1.37], [.17, 1.54], [.29, 1.07], [.4, .98], [.61, 1.27], [.79, 1.14], [.95, .79], [1.12, 0]]
    : rock ? [[0, .91], [.09, 1.44], [.18, 1.44], [.21, 1.22], [.85, 1.25], [.94, .98], [1.12, 0]]
    : lotus ? [[0, .67], [.13, 1.15], [.33, 1.39], [.56, 1.42], [.76, 1.19], [.95, .67], [1.12, 0]]
    : [[0, .8], [.14, 1.57], [.18, 1.14], [.39, 1.21], [.65, 1.1], [.86, .92], [1.12, 0]];
  const mark = fort ? [[.1, .46], [.117, .94], [.2, .94], [.217, .48], [.39, .48], [.405, .9]]
    : pearl ? [[.12, .28], [.25, .71], [.36, .86], [.48, .93], [.64, .81], [.74, .53]]
    : ink ? [[.2, .53], [.14, .63], [.15, .89], [.23, .94], [.38, .53], [.52, .61], [.69, .86]]
    : rock ? [[.11, .42], [.21, .88], [.28, .58], [.39, .96]]
    : lotus ? [[.1, .31], [.22, .64], [.38, .84], [.54, .78], [.68, .52]]
    : [[.08, .46], [.18, .93], [.29, .46], [.47, .46]];
  b.piece('blade', { bone: 'blade', clean: true }, () => {
    if (ring) {
      // 沿实环的自转骨铺八道波口，中央和握把留空。
      let last: number[] = [];
      for (let i = 0; i <= 32; i++) {
        const a = i * Math.PI / 16, r = .252 + .035 * Math.sin(4 * a) ** 2;
        const row = [.174, .218, .228, r, r + .048].map((d, j) => b.v([j === 1 || j === 2 ? .036 : 0, d * Math.sin(a), d * Math.cos(a)], i / 32));
        if (i) {
          for (let j = 0; j < 3; j++) b.f([last[j], row[j], row[j + 1], last[j + 1]], j === 1 ? 1 : 0, 0, [j ? 0 : .7, 0, j === 2 ? 1 : 0, 0]);
          b.glow(() => b.f([last[3], row[3], row[4], last[4]]));
        }
        last = row;
      }
      return;
    }
    for (const limb of bow ? [-1, 1] : [1]) for (const s of [-1, 1]) {
      const pos = (t: number, u: number, h: number): P3 => {
        if (spine) {
          const [x, y, z] = spine.p(t, s * u * (bow ? 1 : .86), h * spine.H * 2.7);
          return [x, limb * y, z - (bow ? .04 : 0)];
        }
        if (lute) return [s * (.074 + .099 * Math.sin(t * 3.1) + u * .094), -.758 + .58 * t, h * .074];
        if (hammer) return [h * .234, DRUM.y + s * u * DRUM.r * 1.24, (t / 1.12 * 2 - 1) * DRUM.l * 1.63];
        return [s * u * ORB.r * 1.14, ORB.y - .127 + t * .56, h * .122];
      };
      let prev: number[] = [];
      for (const [t, w] of profile) {
        const v = (u: number, h = 0) => b.v(pos(t, u, h), t / 1.12, t > 1 ? 1 : 0);
        const row = [v(w), v(w + (spine ? .44 : .33)), v(0, 1), v(0, -1)];
        if (prev.length) {
          for (const k of [2, 3]) {
            if (w) b.f([prev[0], row[0], row[k], prev[k]], 0, 0, [1, 0, .05, 0]);
            else b.f([prev[0], row[0], prev[k]], 0, 0, [1, .05, 0]);
          }
          b.glow(() => b.f([prev[0], row[0], row[1], prev[1]]));
        }
        prev = row;
      }
      for (const k of [-1, 1]) {
        let last: number[] = [];
        for (const [t, u] of mark) {
          const row = [-1, 1].map(q => b.v(pos(t, u + q * .055, k * (1.1 - u * .61)), t, 1));
          if (last.length) b.f([...last, row[1], row[0]], 1);
          last = row;
        }
      }
    }
  }).one();
  return b.build(['blade']);
}

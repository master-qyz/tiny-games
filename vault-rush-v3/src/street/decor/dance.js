// 扇子舞音响：一人高的大拉杆音箱绑在小推车上，顶上插一把打开的红绸扇，一圈跑马灯，大喇叭跟着鼓点一弹一弹。
// 领舞和四个人在它前后跳（data/cast.js 的 dance），音箱靠着圆的北边，把中间和南边让给跳舞的。原点在占地圆的圆心。
import { geoOf, into } from '../../art/gpt/index.js';
import { CREAM, GOLD, H, INK, LY, PI, RED, STEEL, TEAL, THREE, box, castBox, cyl, extrude, sphere, torus, tube } from '../kit.js';

const NO = { ao: 0, cast: false }, ID = 'decor_dance', Z = -1.12, BODY = '#3d2436', LAMPS = ['#ff5a4a', '#ffc23a', '#5ad0e0', '#8fe07a', '#ff8ab0'];
/** 每秒几拍：和扇子舞的动作一个快慢（street/people/acts.js 的 fandance，一开一合是一个来回） */
const BEAT = 3 / PI;
/** 大喇叭的轴心 */
export const CONE = [0, .55, Z + (geoOf(ID) ? .33 : .3)];

/** 音响（初稿）：宽 1.0 深 .7 高 1.95（连扇子），原点在占地圆的圆心，喇叭朝 +Z */
export function speakerGeo(c) {
  if (into(c, ID, { z: Z, cast: false })) { castBox(c, -.36, .36, .1, 1.3, Z - .25, Z + .25); return; }
  c.at({ z: Z }, () => {
    c.add(box(.74, 1.16, .54, .07), BODY, 'satin', { y: .74, cast: true }); c.add(box(.66, 1.06, .03, .02), '#2a1826', 'matte', { y: .74, z: .272, cast: false }); // 箱子、面网
    c.add(torus(.265, .03, 5, 18), GOLD, 'gold', { y: CONE[1], z: .295, ...NO }); c.add(torus(.125, .022, 4, 14), GOLD, 'gold', { y: 1.09, z: .295, ...NO }); c.add(cyl(.11, .11, .02, 12, 0), INK, 'satin', { y: 1.09, z: .29, rx: H, ...NO }); c.add(sphere(.05, 7, 4), STEEL, 'gloss', { y: 1.09, z: .3, sz: .5, ...NO }); // 大小两只喇叭的边
    for (const s of [1, -1]) { c.add(box(.05, 1.2, .56, .01), GOLD, 'satin', { x: s * .365, y: .74, ...NO }); c.add(cyl(.12, .12, .06, 9, .01), INK, 'satin', { x: s * .33, y: .12, z: -.3, rz: H, cast: false }); c.add(cyl(.05, .05, .07, 6, 0), CREAM, 'satin', { x: s * .33, y: .12, z: -.3, rz: H, ...NO }); c.add(cyl(.02, .02, 1.55, 5, 0), STEEL, 'satin', { x: s * .24, y: .9, z: -.32, ...NO }); } // 包角、轮子、拉杆
    c.add(cyl(.024, .024, .54, 5, 0), TEAL, 'satin', { y: 1.68, z: -.32, rz: H, ...NO }); c.add(box(.6, .04, .3, .01), STEEL, 'satin', { y: .05, z: .12, ...NO }); c.add(box(.76, .07, .56, .01), '#e8a23a', 'cloth', { y: .3, ...NO }); // 把手、底板、绑带
    c.add(box(.3, .34, .035, .01), '#f6f0e2', 'cloth', { x: -.14, y: 1.5, z: -.32, d: LY.cloth ?? 0, ...NO }); c.at({ x: .43, y: .92, z: -.06 }, () => { c.add(cyl(.065, .065, .24, 8, .015), '#4d9a5a', 'gloss', NO); c.add(cyl(.035, .035, .05, 6, 0), CREAM, 'satin', { y: .145, ...NO }); }); // 毛巾、水壶
    c.at({ y: 1.32, z: .02, rx: -.1 }, () => { // 插在顶上的红绸扇
      const n = 9, R = .56, r0 = .1, a0 = -1.12, da = 2.24 / n; for (let i = 0; i < n; i++) { const a = a0 + i * da, b = a + da, q = (r, t) => [Math.sin(t) * r, Math.cos(t) * r]; c.add(extrude([q(r0, a), q(R, a), q(R + .035, (a + b) / 2), q(R, b), q(r0, b)], .014, 0), i & 1 ? '#e83a34' : RED, 'satin', { z: i & 1 ? .012 : -.004, cast: i % 3 === 1 }); } c.add(torus(.555, .014, 3, 12, 2.24), GOLD, 'gold', { z: .02, rz: H - 1.12, ...NO }); c.add(sphere(.045, 6, 4), GOLD, 'gold', { y: .03, z: .02, ...NO });
    });
    c.add(tube([[-.3, .02, -.3], [-.62, .015, -.2], [-.9, .015, -.42]], .014, 6, 3), INK, 'satin', NO); // 拖线
  });
}
/** 大喇叭的纸盆（初稿）：原点在轴心，朝 +Z 往外弹 */
export function coneGeo(k) { if (into(k, ID, { node: 'cone' })) return; k.add(new THREE.CylinderGeometry(.09, .245, .07, 16, 1, true), '#5a4a58', 'matte', { rx: -H, z: -.01, ao: 0 }); k.add(cyl(.245, .245, .004, 16, 0), '#1c1220', 'matte', { rx: H, z: -.045, ao: 0 }); k.add(sphere(.095, 9, 5), '#cfd8d3', 'gloss', { z: .015, sz: .55, ao: 0 }); }
/** 鼓点：每拍开头猛地往外一弹 */
const thump = (t) => { const p = (t * BEAT) % 1; return Math.exp(-p * 7) * (Math.floor(t * BEAT) % 4 === 3 ? .6 : 1); };

export default {
  id: 'dance', h: 2, build: (c) => speakerGeo(c),
  movers: () => [
    { key: 'dancecone', at: CONE, make: coneGeo, tick: (m, t) => { const k = thump(t); m.position.z = CONE[2] + k * .045; m.scale.setScalar(1 + k * .05); } },
    ...(geoOf(ID) ? [] : [{ key: 'dancelamp', at: [0, .885, Z + .295], n: 5, make: (k) => k.add(sphere(.036, 6, 4), '#fff0d0', [.5, 0, 2.2], { ao: 0 }), tick: (o, t, i) => { const on = Math.floor(t * BEAT * 2) % 5 === i; o.position.set((i - 2) * .125, .885, Z + .295); o.scale.setScalar(on ? 1.5 : .85); } }]), // 五盏跑马灯
  ],
  glow: () => [{ x: 0, y: .95, z: Z + .5, color: '#ff8ab0', r: 1.1, pool: 1.8 }, ...LAMPS.slice(0, 3).map((color, i) => ({ x: (i - 1) * .22, y: geoOf(ID) ? .98 : .885, z: Z + .36, color, r: .3 }))],
};

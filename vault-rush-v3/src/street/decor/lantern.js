// 灯笼串：二十八只红灯笼挂在半空，风一吹一只一只晃。三种挂法：广场上空四根绳在猫头顶碰头、沿北排屋檐一整条（理发店的竖灯牌那儿断开一米，不从牌子上穿过去）、西排屋檐到车库（在车库屋檐上立三根杆子，从大招牌上头过去，不挡字）。
// 不占地，整块用世界坐标。绳子和墙上的木挑头是死的，灯笼是会晃的零件：红的一批、金的一批，各一次绘制。
import { geoOf, into } from '../../art/gpt/index.js';
import { tint } from '../../art/retint.js';
import { DWOOD, GOLD, H, INK, LY, THREE, box, cyl, lathe, sag, torus, wire } from '../kit.js';

const NO = { ao: 0, cast: false }, HUB = [2.6, 6.15, .2];
/** 每根绳：[从哪, 到哪, 垂多少, 挂几只]。起止都是墙面外一点点，屋檐有高有低，绳子跟着走 */
const LINES = [
  [[HUB, [-3.2, 7.1, -7.6], .5, 7], [HUB, [10.45, 7.5, -7.6], .55, 7], [HUB, [-8.7, 6.5, 1.8], .6, 7], [HUB, [5.3, 6.25, 10.2], .5, 7]],
  [[[-8.55, 6.9, -7], [-3.05, 6.1, -7], .62, 6], [[-3.05, 6.1, -7], [1.78, 5.95, -7], .5, 5], [[1.78, 5.95, -7], [4.9, 6.3, -7], .4, 4], [[5.95, 6.3, -7], [10.3, 6.6, -7], .5, 5], [[10.3, 6.6, -7], [16.6, 7.1, -7], .7, 8]],
  [[[-8.05, 5.7, -6.8], [-8.05, 5.9, -2.25], .5, 7], [[-8.05, 5.9, -2.25], [-8.05, 6.35, 2.25], .5, 7], [[-8.05, 6.35, 2.25], [-8.05, 6.35, 6.4], .2, 7], [[-8.05, 6.35, 6.4], [-8.05, 6.35, 10.3], .2, 7]],
];
/** 二十八个挂点 [x, y, z]：每根绳上均匀分，两头各空半格 */
const HOOKS = LINES.map((L) => L.flatMap(([a, b, d, n]) => Array.from({ length: n }, (_, i) => { const t = (i + .75) / (n + .5); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; })));
/** 每四只红的夹一只金的 */
const RED_AT = HOOKS.map((p) => p.filter((_, i) => i % 4 !== 2)), GOLD_AT = HOOKS.map((p) => p.filter((_, i) => i % 4 === 2));

/** 定稿的灯笼：红的金的同一只，换灯纸和铜盖的颜色；图上灯纸两头画得很暗，里头点着灯，提亮一半 */
function dyed(g, col, cap) {
  const q = tint(g, [['#eb9212', cap, 'gold'], ['#ffce32', '#ffb93a', 'cloth']]), C = q.attributes.color, S = q.attributes.pbr, c = new THREE.Color(col), r = new THREE.Color('#e3410a').r;
  for (let i = 0; i < C.count; i++) if (S.getZ(i) > 0) { const k = .55 + .45 * Math.min(1, C.getX(i) / r); C.setXYZ(i, c.r * k, c.g * k, c.b * k); S.setXYZ(i, .6, 0, .72); } return q;
}
/** 一只灯笼：原点在顶上的挂钩，最低点 -.86，直径 .54。c 可以是块也可以是零件的 k */
export function lampionGeo(k, col = '#d8260f', cap = GOLD) {
  const g = geoOf('street_lantern'); if (g) return void into(k, null, { geo: dyed(g, col, cap) }); // 一只 143 面，二十八只共用两批
  k.add(lathe([[.1, -.6], [.215, -.53], [.27, -.38], [.215, -.23], [.1, -.16]], 9, 0, { smooth: true }), col, [.6, 0, .62], { ao: 0 });
  for (const y of [-.14, -.61]) k.add(cyl(.115, .115, .05, 6, 0), cap, 'satin', { y, ao: 0 }); k.add(cyl(.012, .012, .13, 3, 0), INK, 'satin', { y: -.06, ao: 0 }); k.add(cyl(.05, .015, .24, 4, 0), '#ffb93a', 'cloth', { y: -.74, rx: Math.PI, ao: 0 });
}
/** 风：每只差一点点拍子，绳子两头的晃得小 */
const sway = (at) => {
  const angles = new Float64Array(3), offsets = at.map(([x, , z]) => [x * .4 + z * .3, x * 1.7 + z, x * .1]);
  return (o, t, i) => { const p = offsets[i], w = t * 1.35 + p[0]; o.position.fromArray(at[i]); angles[0] = Math.sin(w) * .1; angles[1] = p[1]; angles[2] = Math.sin(w * .83 + 1) * .12 + Math.sin(t * .31 + p[2]) * .05; o.rotation.fromArray(angles); };
};
/** 灯光一圈一圈：光晕名额有限，隔两只放一个 */
const lit = (at) => HOOKS[at].filter((_, i) => i % 3 === 1).map(([x, y, z], i) => ({ x, y: y - .4, z, color: i % 3 ? '#ff7a3a' : '#ffb84a', r: 1.05, pool: i % 2 ? 0 : 2.1 }));

export default {
  id: 'lantern', world: true, air: true, h: 1.4,
  build(c, at) {
    for (const [a, b, d] of LINES[at]) wire(c, sag(a, b, d, 8), .018);
    if (!at) { c.add(torus(.17, .03, 4, 12), GOLD, 'satin', { x: HUB[0], y: HUB[1], z: HUB[2], rx: H, ...NO }); return; } // 四根绳碰头的铜环
    const pts = new Map(); for (const [a, b] of LINES[at]) for (const p of [a, b]) pts.set(p.join(), p); // 墙上伸出来的木挑头
    for (const [x, y, z] of pts.values()) at === 1 ? c.add(box(.09, .09, 1.05, 0), DWOOD, 'satin', { x, y: y + .03, z: z - .46, d: LY.wood, ...NO }) : (c.add(box(1.0, .09, .09, 0), DWOOD, 'satin', { x: x - .44, y: y + .03, z, d: LY.wood, ...NO }), y > 6 && c.add(box(.09, 1.3, .09, 0), DWOOD, 'satin', { x: x - .5, y: y - .57, z, d: LY.wood, ...NO }));
  },
  movers: (at) => [
    { key: 'lampion', at: [0, 0, 0], n: RED_AT[at].length, make: (k) => lampionGeo(k), tick: sway(RED_AT[at]) },
    { key: 'lampiongold', at: [0, 0, 0], n: GOLD_AT[at].length, make: (k) => lampionGeo(k, '#ff9f26', '#c8321a'), tick: sway(GOLD_AT[at]) },
  ],
  glow: (at) => lit(at),
  /** 点哪算点着灯笼、镜头看哪：头一个是最显眼的一串中间 */
  picks: (at) => { const P = HOOKS[at], box1 = (i, r) => { const [x, y, z] = P[i]; return [x, z, r, y - 1, y + .25]; }; return at ? [box1(at > 1 ? 13 : 12, 1.3), box1(3, 1.3), box1(8, 1.3), box1(19, 1.3), box1(24, 1.3)] : [box1(10, 1.2), box1(3, 1.2), box1(17, 1.2), box1(24, 1.2)]; },
  /** 看这一串时人该看着地上哪一点（演出、镜头用） */
  spot: (at) => [[2.6, 4.2], [3.6, -4.6], [-6.2, .6]][at],
};

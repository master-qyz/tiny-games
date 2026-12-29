// 道具的定稿模型怎么放到初稿那个位置上：每件一行“哪个模型的哪一块、磨圆到多细、挪多少、转多少”，尺寸、原点、挂点都和初稿一样，用的人不用改。
// kitHero.js、kitWorld.js 在拼每一件的开头先问一声 gpt(k, 名字)：放好了返回 true；没有这个模型文件返回 false，接着画初稿。
// 坐标是模型自己的（正面 +Z），角度按 XYZ；side −1 是右边那只：整只左右翻过来、面的朝向和法线都重算，不用负缩放。
import * as THREE from 'three';
import { SURF } from './kit.js';
import { geoOf, into } from './gpt/index.js';
import { soften, split } from './soften.js';

/**
 * [模型, 哪一块, 摆法]。tol 鼓出去不到这么多米就不切：小件 2–3 毫米，远看的大一点；crease 超过多少度算硬边；pick 只要哪几壳（按外框 [x0, x1, y0, y1] 挑）
 * 滑轮鞋用返工后单独的一份（tool_skate，原点就是初稿的）；听诊器两回都不如初稿那根弯红胶管（tool_wear/steth、tool_steth），照旧画初稿
 * recol 换颜色 [模型里的, 换成, 表面]：图纸上的铬、钢都偏黄褐，搬进银行的灯底下发脏，换回全场统一的钢色
 */
const STEEL = '#c9d4d8', CHROME = [['#bd977b', '#dfe6e8', 'chrome'], ['#7c706a', '#aeb8bb', 'chrome'], ['#ac896f', '#a69d92', 'fabric']], FIT = {
  hammer: ['tool_loud', 'hammer', { tol: .004, recol: [['#cdaa7d', STEEL, 'metal']] }],
  dyna: ['tool_loud', 'dyna', { tol: .004 }],
  tray: ['tool_loud', 'tray', { tol: .005 }],
  mitt: ['tool_limbs', 'mitt', { tol: .003 }],
  paw: ['tool_limbs', 'paw', { tol: .003 }],
  sandbag: ['tool_limbs', 'sandbag', { tol: .004 }],
  tramp: ['tool_tramp', 'body', { tol: .006, recol: [['#bd9c79', STEEL, 'metal'], ['#e4bd87', STEEL, 'metal']] }],
  trampcloth: ['tool_tramp', 'cloth', { tol: .004 }],
  hornbase: ['tool_vanroof', 'horn', { tol: .006, pick: (b) => b[3] < .08 }],
  horn: ['tool_vanroof', 'horn', { tol: .006, y: -.2, pick: (b) => b[3] >= .08 }], // 抖的时候绕脖子抖，底座不动
  score: ['tool_vanroof', 'score', { tol: Infinity, crease: 30 }], // 方板子：磨了会鼓成桶，盖住牌子
  card: ['tool_vanroof', 'card1', { tol: Infinity, x: -.025 }], // 图上的牌子轴不在正中，挪回来，两张用同一张
  ticker: ['tool_wear', 'ticker', { tol: Infinity, crease: 40, y: -.2, z: .035 }],
  loupe: ['tool_wear', 'loupe', { tol: .002, x: .018, y: -.184, s: .92 }],
  skate: ['tool_skate', 'body', { tol: .003, recol: [['#d1b187', STEEL, 'metal']] }],
  whistle: ['tool_wear', 'whistle', { tol: .003, y: -.1, z: .07 }],
  jack: ['tool_jack', 'body', { tol: .005 }],
  jackfork: ['tool_jack', 'fork', { tol: .004, y: .1, z: .35 }],
  jackbar: ['tool_jack', 'handle', { tol: .004, rx: .2 }], // 图上的推把本来就往后歪着，游戏里再压一遍就歪过头：先扶直
  jackwheels: ['tool_jack', 'wheels', { tol: .005, y: -.12, z: -.055 }], // 挪到轮心，才转得圆
  trailer: ['tool_trailer', 'body', { tol: Infinity, crease: 40 }],
  gate: ['tool_trailer', 'gate', { tol: Infinity, crease: 40 }],
  trailerwheels: ['tool_trailer', 'wheels', { tol: .008, y: .04, z: -.06 }],
  twin: ['tool_twin', 'body', { tol: .005 }],
  drumL: ['tool_twin', 'drumL', { tol: .004 }],
  drumR: ['tool_twin', 'drumR', { tol: .004 }],
  hood: ['tool_clothes', 'hood', { tol: .004, s: .9 }],
  hoodie: ['tool_clothes', 'hoodie', { tol: .004, s: .6 }],
  butler: ['tool_clothes', 'tails', { tol: .004, s: .62, y: -.56, z: -.17, pick: (b) => !(b[2] > .72 && b[1] - b[0] < .2) }], // 领结单独一只，崩得掉，这里不要
  // 图上的吸嘴是贴地放着的，管子朝上；手里拿的要管子朝后、嘴朝前，手握在管子中间
  vacnozzle: ['tool_vacuum', 'nozzle', { tol: .003, rx: -1.264, y: .208, z: -.353, recol: CHROME }],
};

const _c = new THREE.Color(), lin = (h) => _c.set(h).toArray(), long = (a) => Math.hypot(a[0], a[1], a[2]);
/** 换颜色：顶点色 = 本色 × 明暗，所以比三个通道的比例，明暗留着 */
export function recolor(g, L) {
  const q = g.clone(), C = q.attributes.color, S = q.attributes.pbr; q.userData = {}; for (const [from, to, surf] of L) { const a = lin(from), b = lin(to), la = long(a), s = SURF[surf]; for (let i = 0; i < C.count; i++) { const v = [C.getX(i), C.getY(i), C.getZ(i)], l = long(v); if (!l || (v[0] * a[0] + v[1] * a[1] + v[2] * a[2]) / l / la < .9997 || Math.abs(S.getY(i) - s[1]) > .5) continue; const k = l / la; C.setXYZ(i, b[0] * k, b[1] * k, b[2] * k); S.setXYZ(i, ...s); } } return q;
}
/** 左右翻过来：x 取反，法线跟着反，三角形的绕序也倒过来（不然全是背面） */
export function flipped(g) {
  const q = g.clone(), P = q.attributes.position, N = q.attributes.normal, I = q.index.array; q.userData = {}; for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } for (let t = 0; t < I.length; t += 3) { const a = I[t]; I[t] = I[t + 1]; I[t + 1] = a; } return q;
}
const memo = new Map();
/** 磨圆、挑壳、换色都做好的一份几何。没有这个模型返回 null */
function shaped(name) {
  const [id, node, { tol, crease = 50, pick, recol }] = FIT[name], raw = geoOf(id, node); if (!raw) return null; const had = memo.get(name); if (had && had.raw === raw) return had.g;
  let g = soften(raw, { tol, crease }); if (pick) g = split(g, (b) => (pick(b) ? 1 : null)).get(1); if (recol) g = recolor(g, recol); memo.set(name, { raw, g }); return g;
}
/** 往 k 里放一件定稿。side −1 = 右边那只；o 另外再挪一点。没有模型返回 false */
export function gpt(k, name, { side = 1, ...o } = {}) {
  const g = shaped(name); if (!g) return false; const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = FIT[name][2]; return into(k, null, { geo: side < 0 ? flipped(g) : g, x: x * side, y, z, rx, ry, rz, s, ...o });
}
/** 表里都有谁（查模型的时候逐个对） */
export const FITS = Object.keys(FIT);
/** 有没有这件的定稿 */
export const drawn = (name) => !!geoOf(FIT[name][0], FIT[name][1]);
/** 整台会动的（吸尘器）：把 model() 拿到的零件逐个磨圆、换掉发黄的铬 */
export const polish = (m, tol = .004) => { for (const q of Object.values(m.nodes)) q.geometry = once(q.geometry, tol); return m; };
const done = new WeakMap(), once = (g, tol) => { let q = done.get(g); if (!q) { q = recolor(soften(g, { tol, crease: 50 }), CHROME); q.userData.shared = true; done.set(g, q); } return q; };

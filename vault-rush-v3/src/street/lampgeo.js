// 灯会的灯笼：GPT 的定稿（lantern_a b c，一盏一个零件，原点在顶上的钩子）到了就用它，没到用初稿——lampart.js 的剪影挤成一掌厚的灯，两面都有花样，上头金帽和绳，下头一把穗子。一只 300–700 面。
// 街上挂的（signpost.js 拼进街口那一块）和灯会那晚升起来的（show/lanterns.js，一张带骨头的网格一次画完）用的是同一个 lampGeo。
import { into } from '../art/gpt/index.js';
import { Kit, cyl, extrude, sphere } from '../art/kit.js';
import { LAMPS, LAMP_TEN } from '../data/lamps.js';
import { SHOP_AT, shopPoint } from '../data/town.js';
import { SHOPS } from '../data/street.js';
import { LAMPART } from './lampart.js';

const NO = { ao: 0, cast: false }, D = .3, GOLD = '#ffc23a', INK = '#2f2430', BAMBOO = '#b07a48';
/** 每一派归哪家店：灯就挂在那家屋顶上，由那家店主挂 */
export const HOME = Object.fromEntries(Object.entries({ fly: 'noodle', high: 'tea', loud: 'grocer', risk: 'barber', hush: 'laundry', fine: 'gallery', heavy: 'garage', crew: 'club' }).filter(([, s]) => SHOPS[s]));
/** 各家屋顶上的杆子立在店面坐标的哪一点 [x, z]，灯比屋顶高多少；不归哪家店的几盏立在街口牌坊上头 [x, y, z] */
const POLE = { fly: [1.7, .15, 1.75], high: [-1.9, .15, 1.6], loud: [1.45, .15, 2.1], risk: [-1.1, .15, 1.75], hush: [-1.6, .15, 1.7], fine: [1.6, .15, 1.7], heavy: [2.9, .15, 1.7], crew: [2.2, .15, 1.5] };
const FREE = { casino: [.5, 7.55, 10.2], mansion: [5.3, 7.55, 10.2], mint: [-1.05, 6.9, 10.2], port: [6.85, 6.9, 10.2] };
/** 一盏灯挂在哪：{ x, y, z 灯的正中, ry 朝哪边, foot 杆子脚下多高 } */
export function hangAt(id) {
  const s = HOME[id]; if (!s) { const [x, y, z] = FREE[id]; return { x, y, z, ry: .25, foot: y - 1.55 }; }
  const [lx, lz, up] = POLE[id], [x, z] = shopPoint(s, lx, lz), a = SHOP_AT[s]; return { x, y: a.h + up, z, ry: a.at[2] * .55 + .25, foot: a.h - .15 };
}
/** 谁把它挂上去：店主；没有店的归小豆 */
export const hanger = (id) => (HOME[id] ? SHOP_AT[HOME[id]].who : 'bean');

/** 定稿在哪个文件里 */
const DONE = Object.fromEntries(Object.entries({ lantern_a: ['fly', 'high', 'loud', 'risk'], lantern_b: ['hush', 'fine', 'heavy', 'crew'], lantern_c: ['casino', 'mansion', 'mint', 'port'] }).flatMap(([f, ids]) => ids.map((id) => [id, f])));
/** 往 c 里拼一只灯笼，原点在灯正中，宽高约一米。e 亮几成（0 = 没点着的纸灯）；bone 拼进带骨头的网格时给第几根 */
export function lampGeo(c, id, { e = 1.1, bone } = {}) {
  const a = LAMPART[id], b = bone === undefined ? {} : { bone }, on = [.6, 0, e], put = (g, col, surf, o = {}) => c.add(g, col, surf, { ...NO, ...b, ...o });
  if (into(c, DONE[id], { node: id, y: a.top + .34, s: 1.45, ...NO, ...b })) return;
  put(extrude(a.body, D, .05), a.hue, e ? on : 'satin'); let z = D / 2; for (const [col, ...ps] of a.marks) { z += .006; for (const p of ps) for (const s of [1, -1]) put(extrude(s > 0 ? p : p.map(([x, y]) => [-x, y]), .012, 0, { back: false }), col, e ? [.6, 0, e * 1.15] : 'satin', { z: s * z, ry: s > 0 ? 0 : Math.PI }); }
  put(cyl(.13, .13, .07, 8, 0), GOLD, 'satin', { y: a.top + .03 }); put(cyl(.05, .015, .26, 6, 0), '#ffb93a', 'cloth', { y: -.63 }); put(sphere(.05, 6, 4), '#d8361f', 'gloss', { y: -.5 }); put(cyl(.012, .012, .3, 4, 0), INK, 'satin', { y: a.top + .2 });
}
/** 街上挂着的一只：屋顶竖一根竹竿，弯头伸出来吊着灯 */
export function hungLamp(c, id) {
  const p = hangAt(id), top = p.y + 1.02 - p.foot; c.at({ x: p.x, y: p.foot, z: p.z, ry: p.ry }, () => { c.add(cyl(.045, .06, top, 6, 0), BAMBOO, 'satin', { x: -.62, y: top / 2, z: -.18, ...NO }); c.add(cyl(.035, .035, .74, 5, 0), BAMBOO, 'satin', { x: -.3, y: top - .06, z: -.09, rz: Math.PI / 2, ry: -.27, ...NO }); const y0 = p.y - p.foot, tie = y0 + LAMPART[id].top + .32; c.add(cyl(.012, .012, top - .05 - tie, 4, 0), INK, 'satin', { y: (top - .05 + tie) / 2, ...NO }); c.at({ y: y0 }, () => lampGeo(c, id)); }); // 绳子从弯头一直系到灯顶的钩子
}
/** 这几盏的光晕（街口那一块的 glow 表） */
export const lampGlow = (ids) => ids.map((id) => { const p = hangAt(id); return { x: p.x, y: p.y, z: p.z, color: LAMPART[id].hue, r: 1.25, k: .75 }; });
/** 灯会那晚的十只：一张网格，第 i 根骨头管第 i 盏 */
export function festGeo(ids = LAMP_TEN) { const k = new Kit({ ao: 0 }); ids.forEach((id, i) => lampGeo(k, id, { e: 1.2, bone: i })); return k.geometry(); }
/** 单看一只（工具、测试用） */
export const lampMesh = (id) => { const k = new Kit({ ao: 0 }); if (LAMPS[id]) lampGeo(k, id); return k.geometry(); };

// 金猫和真货的定稿模型（GPT 照图建的），倒进 goldcat.js 那个合并器：一只猫还是一张网格、一个材质、一次绘制。没有模型文件就返回 null，goldcat.js 用初稿。
// 模型用的是普通玩具材质的写法，这里换成金猫材质的：金属面归“真货金光”那盏灯，眼珠归眼睛灯，肉垫归爪心灯；颜色跟初稿的金子对齐，不然在街上偏棕发暗
import * as THREE from 'three';
import { PAPER_FIT } from '../data/tune/models.js';
import { geoOf, has, into, model, whole } from './gpt/index.js';
import { soften, split } from './soften.js';

const PI = Math.PI, _t = new THREE.Color(), lin = (h) => new THREE.Color(h), lum = (c) => c.r * .5 + c.g * .45 + c.b * .05, close = (c, h) => { const a = lin(h); return (c.r * a.r + c.g * a.g + c.b * a.b) / (Math.hypot(c.r, c.g, c.b) * Math.hypot(a.r, a.g, a.b) || 1) > .985; };
const AU = lin('#ffb02c'), AU2 = lin('#ffcc62'), DEEP = lin('#8a3606'), L0 = lum(lin('#e79527'));
/** 建模那边的金子有好几档黄，照搬过来有的发绿有的发棕：只取它有多亮，颜色一律按游戏里的金子走 —— 亮处浅一点，缝里往蜜糖色走，不往黑里走。keep 留几成原来的颜色（铜牌的底要偏棕） */
const golden = (c, keep) => { const t = lum(c) / L0, a = Math.min(1, Math.max(0, (t - 1) * .9)), k = Math.min(1, t) ** .8, f = (n) => c[n] * keep + (t < 1 ? DEEP[n] + (AU[n] - DEEP[n]) * k : AU[n] + (AU2[n] - AU[n]) * a) * (1 - keep); return c.setRGB(f('r'), f('g'), f('b')); };
/**
 * 倒一块进去：k 合并器；W 那盏金光灯的编号×10；其余同 Kit.add
 *   很深的铜色（铃铛肚子里、螺丝的一字槽）不当金属：照不到光的地方反着天会发灰
 *   geo 直接给几何，不给就按 id、node 取；soft 磨圆的参数，false = 原样
 *   lampOf(颜色, 表面) 给非金属面指定灯，返回空就照原样；metal 全当金子；only(表面, 颜色) 只要这些面；uv(x, y) 给图集坐标（颜色就用白的）；tone(颜色) 临时改色
 */
export function gold(k, id, { W, node = 'body', geo = null, soft = { tol: .006 }, lampOf = null, metal = false, only = null, uv = null, keep = 0, tone = null, ...o }) {
  const src = geo || geoOf(id, node), g = soft ? soften(src, soft) : src;
  return into({ M: k.M, add(q, c, s, p) {
    const l = [], P = q.attributes.position; for (let i = 0; i < P.count; i++) l.push(c().clone()); if (only && !only(s, l[0])) return; let n = 0, x = p, surf = s; const dim = s[1] > .5 && lum(l[0]) < L0 * .2, m = !dim && (metal || s[1] > .5);
    if (dim) surf = [.7, 0, 0]; else if (m) surf = [Math.min(.4, Math.max(.2, s[0] * .85)), 1, W + (s[0] < .3 ? .3 : .22)]; else if (lampOf) surf = lampOf(l[0], s) || s; if (uv) { const u = []; for (let i = 0; i < P.count; i++) u.push(...uv(P.getX(i), P.getY(i))); x = { ...p, uvs: u }; }
    k.add(q, () => { const e = l[n++]; return uv ? e.set('#fff') : tone ? tone(e) : m ? golden(e, keep) : e; }, surf, x);
  } }, null, { ...o, geo: g });
}

// ---------------------------------------------------------------- 六件真货。和 goldcat.js 里 PUT[id] 同一套坐标、同一个写法 (k, 骨头号)
const PAD = [.3, 0, 10.7], BALL = [.1, 0, .95], METAL = (s) => s[1] > .5, NOT = (s) => s[1] <= .5;
export const PARTS = {
  coin: (W) => (k) => { // 图纸上不许有字，正中留了一块平的：贴上图集里那两面的中间
    gold(k, 'part_coin', { W, soft: false, metal: true }); k.disc('coinA', .285, 28, [.3, 1, W + .24], { z: .0905, crop: .62, c: '#ffd58a' }); k.disc('coinB', .285, 28, [.3, 1, W + .24], { z: -.0905, ry: PI, crop: .62, c: '#ffd58a' });
  },
  bell: (W) => (k, tongue = 0) => { const soft = { tol: .006, crease: 80 }; gold(k, 'part_bell', { W, soft }); k.on(tongue || k.b, () => gold(k, 'part_bell', { W, soft, node: 'tongue', y: .36 })); },
  eye: (W) => (k) => { // 眼珠的形状用模型的，虹膜和竖瞳用图集里画好的那张；合上是同一个球面盖一层金眼皮
    const soft = { tol: .004, crease: 75 }; gold(k, 'part_eye', { W, soft, only: METAL }); k.span('open', () => gold(k, 'part_eye', { W, soft, only: NOT, uv: k.cellUv('iris', .235), lampOf: () => BALL }));
    k.span('shut', () => { gold(k, 'part_eye', { W, soft, only: NOT, metal: true, s: 1.012, tone: (c) => c.copy(AU) }); gold(k, 'part_eye', { W, node: 'shut', z: .234, soft: false }); });
  },
  plaque: (W) => (k) => { // 刻的字还是图集里的；螺丝两面都有：银行是反着钉的
    gold(k, 'part_plaque', { W, soft: false, keep: .45 }); k.face('deed', 1.78, .73, [.27, 1, W + .2], { z: .001, c: '#ffb95a' }); k.face('bank', 1.76, .72, [.27, 1, W + .2], { z: -.0665, ry: PI, c: '#f2a648' });
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, y], i) => k.span('screw' + i, () => { gold(k, 'part_plaque', { W, node: 'screw' + i, x: .86 * x, y: .32 * y, z: .07, soft: false }); gold(k, 'part_plaque', { W, node: 'screw' + i, x: .84 * x, y: .31 * y, z: -.088, ry: PI, soft: false }); }));
  },
  whisker: (W) => (k, tip = 0, root = 0) => { // 两头各一节骨头，中间弯，和初稿一个算法。插在脸上的那根不要红布：那是扛着走时挂的超长标记
    const w = (x) => { const t = Math.min(1, Math.max(0, x / .8)), q = Math.min(1, Math.max(0, -x / .8)), a = t * t, b = q * q; return [[k.b, 1 - a - b], [tip, a], [root, b]]; };
    gold(k, null, { W, geo: whole('part_whisker'), soft: { tol: Infinity, crease: 50 }, ...(tip ? { bone: w } : { only: METAL }) });
  },
  paw: (W) => (k, wrist = 0) => { const soft = { tol: .003, crease: 80 }; gold(k, 'part_paw', { W, soft, node: 'paw' }); k.on(wrist || k.b, () => gold(k, 'part_paw', { W, soft, node: 'wrist', y: .64, z: .03, lampOf: (c) => (close(c, '#f87472') ? PAD : null) })); },
};
export const partOf = (id, W) => (has('part_' + id) && geoOf('part_' + id, id === 'paw' ? 'wrist' : 'body') ? PARTS[id]?.(W) || null : null);
/** 拉右爪的小车。模型的轮子只有六条边，换成圆的；wheel(x, z) 由 goldcat.js 给，和初稿的小车共用 */
export function cartOf(k, W, wheel) {
  if (!has('part_paw')) return false; const g = split(geoOf('part_paw', 'body'), (b) => (b[2] < .03 && b[3] < .25 ? null : 1)).get(1); // 贴着地的四壳是轮子
  k.at({ y: -.26 }, () => { gold(k, null, { W, geo: g, soft: false }); for (const x of [-.33, .33]) for (const z of [-.34, .24]) wheel(x, z); }); return true;
}

// ---------------------------------------------------------------- 纸箱猫：返工后的头、身子就在骨头的位置上，不用再挪
const BOX_ID = 'papercat';
export const hasBox = () => !!geoOf(BOX_ID) && !!geoOf(BOX_ID, 'head');
/** 倒进纸箱猫的一块：抱金币和垂手用同一截纸筒，绕肘部转 */
export function boxPart(k, n) { const hug = n === 'hug', node = hug ? 'foreL' : n, [x, y, z] = BOX_AT[node]; into(k, BOX_ID, { node, x, y, z, ...(hug && PAPER_FIT.hug) }); }
const BOX_AT = { body: [0, 0, 0], head: [0, 1.02, -.05], arm: [-.6, .78, .12], mitt: [-.875, 1.49, .27], foreL: [.87, .56, .6], strawL: [.44, 1.27, .45], lidL: [.262, 1.415, .435] };

// ---------------------------------------------------------------- 金猫：比初稿胖一圈，所以真货摆的位置、骨头的位置另有一份
const S = .95, DX = .135;
export const FIT = {
  at: {
    coin: { b: 'root', x: .74, y: .96, z: 1.47, rx: -.2, ry: .2, rz: -.08, s: .96 }, bell: { b: 'bell', x: 0, y: 1.2, z: 1.46, s: .56 }, eye: { b: 'head', x: .5, y: 2.27, z: 1.02, ry: .42, rx: -.06, s: 1.02 },
    plaque: { b: 'root', x: -.05, y: .33, z: 1.78, rx: -.3, s: .84 }, whisker: { b: 'head', x: 1.6, y: 2.04, z: .72, ry: .42, rz: .06, s: .9 }, paw: { b: 'arm', x: -1.36, y: 1.64, z: .38, rz: .1, rx: .06, s: 1.04 },
  },
  bones: [['root', null, 0, 0, 0], ['head', 'root', 0, 1.62, 0], ['bell', 'root', 0, 1.52, 1.24], ['tongue', 'bell', 0, 1.4, 1.46], ['arm', 'root', -1.3, 1.2, .15], ['wrist', 'arm', -1.43, 2.3, .45]], ring: { y: 1.52, z: 1.36 },
};
export const hasCat = () => has('goldcat') && !!geoOf('goldcat');
/** 金猫本体倒进 k：on(骨头名, fn) 换骨头。k0 疏密：1 广场上那只，磨圆；更疏的只把法线理顺 */
export function catBase(k, k0, W, on) {
  const m = model('goldcat'), fat = k0 >= 1 ? .011 : Infinity, o = { W, soft: false }, B = (n, f) => split(soften(m.nodes[n].geometry, { tol: fat }), f), body = B('body', (b) => (b[1] < -1.1 && b[3] > 1.5 ? 'arm' : 'root')), head = B('head', (b) => (b[1] < -.9 && b[3] - b[2] < .2 ? null : b[3] > 1.2 ? 'ear' : 'head')); // 脸上画的那根短胡子不要，换成和真货一样长的
  const ears = split(soften(m.nodes.head.geometry, { tol: fat, crease: 110 }), (b) => (b[3] > 1.2 ? 'ear' : null)).get('ear'), at = (n) => { const p = m.nodes[n].position; return { x: p.x, y: p.y, z: p.z }; }, H = at('head'), L = at('lid');
  k.at({ x: DX * S, s: S }, () => {
    gold(k, null, { ...o, geo: body.get('root') }); if (body.has('arm')) on('arm', () => gold(k, null, { ...o, geo: body.get('arm') }));
    on('head', () => { gold(k, null, { ...o, geo: head.get('head'), ...H }); if (ears) gold(k, null, { ...o, geo: ears, ...H }); gold(k, 'goldcat', { ...o, node: 'lid', x: H.x + L.x, y: H.y + L.y, z: H.z + L.z }); });
  });
}
/** 没装爪子时胳膊上的断口 */
export const catStump = (k, W) => { const p = model('goldcat').nodes.stump.position; k.at({ x: DX * S, s: S }, () => gold(k, 'goldcat', { W, node: 'stump', x: p.x, y: p.y, z: p.z, soft: { tol: .011 } })); };

// 街坊的定稿模型（GPT 照图做的头、眼睛、衣服、帽子）怎么穿到那副骨头上。没有模型文件时这里什么都不给，model.js 照旧用初稿。
// 模型是站直、双臂下垂时的样子，零件已经在原位；身子、胳膊、腿、鞋还是初稿那套，衣服罩在外面。这里管三件事：
//   1. 绑骨头：头跟头，衣服上半截跟胸口、下半截跟胯，前摆让大腿带着走（坐下、迈步腿才不会从衣服里戳出来），袖子跟着胳膊
//   2. 贴身：衣服上陷进身子里的点往外推到身子表面，别漏肉
//   3. 说话的嘴、升三级换的小东西：照着定稿的脸重新贴、重新上色
import * as THREE from 'three';
import { SURF, detail, sphere, starPts, tube } from '../../art/kit.js';
import { B, HY, wTorso } from '../../art/characterKit.js';
import { clamp, smooth } from '../../core/util.js';
import { geoOf, has, into, model } from '../../art/gpt/index.js';
import { shells, soften } from '../../art/soften.js';
import { sealed } from '../bits.js';
import { MOUTH } from './bones.js';
import { half } from './pair.js';

const step = (x, a, b) => smooth(clamp((x - a) / (b - a), 0, 1)), _c = new THREE.Color(), lin = (h) => _c.set(h).toArray();
/**
 * 每个人怎么穿。id 模型；skin 肤色 [定稿里的, 换成]：街上的灯比棚里暗，照原色脸会发黑，提亮一档；手和脖子跟着它；row 身子跟着改的几样；lip 嘴的中心 [x, y] 和半宽半高；grin 脸上本来画着一道笑纹的：张嘴用上平下圆的大嘴，正好把笑纹盖住；
 * at 各块挪一点、放大一点 [x, y, z, 宽几倍, 厚几倍, 高几倍]；flat 衣服上有贴着面的小片（胶带、花），不能磨圆，不然被盖住；bare 衣服自己是严实的，里头不用再做身子；arm 里头那条胳膊 { c 颜色 s 面料 r 多粗 full 露着整条胳膊，肩头也要画 }（不写 = 初稿的袖子）
 * cuff 袖子往前挪多少（图上的袖子缝在肩膀后头，胳膊会从前面顶出来）；under 裙子里子的颜色
 * half 两个人合在一份模型里，取哪一个（见 pair.js）；only 只用他的头，衣服照旧（老秦换上旧制服以后）；carry 手空着时也带着的那一块（grip 握在哪一点、怎么拿；不写就照模型里的位置挂在手边）；hem 前摆从多高往下归大腿管；fold 袖子往里收多少弧度（图上的袖子是张开的，胳膊是垂着的）；tint 换色（老秦背心的袖洞里头换成皮肤，抬胳膊时不露空；从前孙阿婆的耳朵做成了深橘色，换回肤色，第四个数是只换多高以下的，别换到头上的簪子）、up 升到三级才换：[模型里的颜色, 换成, 表面]；mark 升到三级胸口贴一枚猫爪标；back 升到三级背后绣一颗星 [x, y, 多大, 颜色]；drop 顶到这么高的那一壳不要（王婶的挂脖带子建歪了，换成初稿的两根）
 */
const CUT = {
  wang: { id: 'folk_wang', skin: ['#f29456', '#fbb287'], row: { top: { c: '#fff0d0', short: true, collar: '#fff0d0' } }, lip: [.025, 1.25, .105, .072], grin: true, at: { torso: [-.035, 0, -.02, 1.06, 1] }, hem: .56, drop: 1, mark: [0, .775] },
  chen: { id: 'folk_chen', skin: ['#f6b27a', '#fbc79d'], row: { top: { c: '#fff1d8' } }, bare: true, carry: 'handL', lip: [0, 1.215, .036, .028], at: { torso: [0, 0, -.015] }, hem: .56, up: [['#713818', '#e0301c', 'satin']] },
  bard: { id: 'folk_bard', skin: ['#f8b968', '#fccb90'], row: { legs: { c: '#45415a', shoe: '#2a1d1a' }, skirt: null }, bare: true, arm: { c: '#fde5a8', s: 'cloth', r: .055 }, lip: [0, 1.272, .038, .026], at: { head: [-.035, -.015, 0], eyes: [-.035, -.015, 0], torso: [-.045, 0, -.045], skirt: [-.045, 0, -.045, 1.12, 1.1] }, hem: .5, fold: .26 },
  bean: { id: 'folk_bean', flat: true, skin: ['#f79c4a', '#fbb67e'], bare: true, carry: 'handL', arm: { r: .052 }, lip: [0, 1.12, .07, .04], at: { torso: [0, 0, -.07, 1.16, 1.2] }, hem: .56, fold: .12, up: [['#f9ab47', '#ffc23d', 'gold']] },
  sun: { id: 'folk_sun', flat: true, skin: ['#ffaf63', '#ffc795'], row: { skirt: null }, bare: true, arm: { r: .055 }, lip: [0, 1.145, .04, .03], hem: .56, fold: .12, up: [['#f9c41a', '#ffc23d', 'gold']] },
  mei: { id: 'folk_mei', flat: true, skin: ['#f7af67', '#fbc48e'], row: { skirt: null }, bare: true, arm: { r: .05 }, carry: 'handR', grip: { at: [-.195, .58, .32], rx: .5, z: .02, s: .92 }, lip: [.01, 1.325, .045, .03], at: { skirt: [0, 0, -.04, 1.06, 1.06] }, under: '#143a1c', hem: .5, up: [['#f7cf96', '#b8343c', 'fur']] },
  qiang: { id: 'folk_qiang', skin: ['#f7ad79', '#f6b98c'], bare: true, arm: { r: .055 }, carry: 'handR', lip: [.035, 1.215, .05, .032], at: { head: [-.075, 0, 0], eyes: [-.085, 0, 0], torso: [-.085, 0, .01, 1.06, 1.08] }, hem: .56, fold: .3, cuff: .07 },
  long: { id: 'folk_long', skin: ['#faa259', '#e0a070'], row: { top: { c: '#ffc21f', s: 'satin' } }, bare: true, arm: { r: .066, full: true }, lip: [0, 1.296, .05, .034], at: { head: [.03, -.105, 0], eyes: [.03, -.105, 0], torso: [.025, -.04, .045, 1.1, 1.08, .87] }, hem: .56, back: [0, .945, .085, '#fff3d8'] },
  sales: { id: 'folk_sales', skin: ['#ee9051', '#f6b98c'], row: { skirt: null }, bare: true, arm: { r: .055 }, carry: 'handL', grip: { at: [.24, .62, .24], y: -.02, z: .06, s: .9 }, lip: [-.025, 1.125, .045, .03], hem: .56 },
  clerk: { id: 'folk_clerk', skin: ['#ffb75f', '#fbc48e'], bare: true, arm: { r: .058 }, carry: 'handR', grip: { at: [-.3, .76, -.02], z: .03, s: .9 }, lip: [-.01, 1.215, .04, .026], hem: .66, fold: .3 },
  guide: { id: 'folk_guide', skin: ['#ffb56e', '#fbbf8c'], bare: true, arm: { r: .05 }, carry: 'handL', grip: { at: [.3, .55, .2], z: .03, s: .95 }, lip: [-.015, 1.04, .07, .05], at: { head: [0, -.055, 0], torso: [.02, 0, -.075, 1.08, 1.45] }, hem: .56 },
  smith: { id: 'folk_smith', skin: ['#f1994d', '#f0aa78'], bare: true, arm: { r: .068, full: true }, carry: 'handR', grip: { at: [-.42, .6, .05], z: .06, s: .85 }, lip: [.02, 1.15, .05, .026], hem: .56 },
  teller: { id: 'folk_teller_guard', half: 'teller', skin: ['#f39f5c', '#f8be92'], bare: true, arm: { r: .055 }, lip: [0, 1.15, .036, .026], hem: .56, fold: .12 },
  guard: { id: 'folk_teller_guard', half: 'guard', skin: ['#f39f5c', '#efb083'], bare: true, arm: { r: .068, full: true }, lip: [0, 1.105, .05, .026], at: { torso: [0, 0, 0, .8, .86] }, hem: .56, tint: [['#d99d63', '#e2a276', 'vinyl']] },
  guard2: { id: 'folk_teller_guard', half: 'guard', skin: ['#f39f5c', '#efb083'], only: 'head', lip: [0, 1.105, .05, .026] },
};
const modelOf = (c) => once(c.id + (c.half || ''), () => (c.half ? half(c.half) : model(c.id)));
/** 帽子、卷发：四样合在一个模型里，各自的原点就是头球心 */
const HATS = 'folk_hats', HAT = { straw: ['strawhat', .1], fedora: ['flatcap', .1], cap: ['milkcap', .1], curl: ['curls', 0] };

const memo = new Map(), once = (k, f) => { let v = memo.get(k); if (v === undefined) memo.set(k, (v = f())); return v; };
/** 近处磨圆、远处只把法线理顺；投影替身另有简单的 */
const round = (g, flat, crease = 62) => soften(g, flat || detail.lite > 1 ? { tol: Infinity, crease } : { tol: .0045, crease });

/** 改一份几何：fn(p, n) 直接改点和法线，recol 换颜色。原来那份不动 */
function remake(g, fn, recol) {
  const q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'pbr']) q.setAttribute(n, g.attributes[n].clone()); q.setIndex(g.index); const P = q.attributes.position, N = q.attributes.normal, p = new THREE.Vector3(), n = new THREE.Vector3();
  if (fn) for (let i = 0; i < P.count; i++) { fn(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i)); P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z); }
  for (const [from, to, surf, top = 9] of recol || []) { // 顶点色 = 本色 × 明暗，所以比的是三个通道的比例
    const a = lin(from), b = lin(to), la = Math.hypot(...a), C = q.attributes.color, S = q.attributes.pbr, s = SURF[surf]; for (let i = 0; i < C.count; i++) { const x = C.getX(i), y = C.getY(i), z = C.getZ(i), l = Math.hypot(x, y, z); if (!l || P.getY(i) > top || (x * a[0] + y * a[1] + z * a[2]) / l / la < .9995) continue; const k = l / la; C.setXYZ(i, b[0] * k, b[1] * k, b[2] * k); if (s) S.setXYZ(i, ...s); }
  }
  return q;
}

/** 裙子的底是朝下的一整片：换成里子的颜色，坐下翻到前面来才不像挂了块金牌子 */
function lined(g, col) { const N = g.attributes.normal, P = g.attributes.position, C = g.attributes.color, S = g.attributes.pbr, c = lin(col); for (let i = 0; i < P.count; i++) if (N.getY(i) < -.6 && P.getY(i) < -.3) { C.setXYZ(i, ...c); S.setXYZ(i, .9, 0, S.getZ(i)); } return g; }

/** 在身子表面 h 米之外：在里头的点沿水平方向推出去 */
function outside(S, p, h) {
  if (p.y > 1.07 || p.y < .57) return; const s = S.sec(S.vy(p.y)), x = p.x - s[3], z = p.z - s[4], e = s[5], f = ((Math.abs(x) / s[1]) ** e + (Math.abs(z) / s[2]) ** e) ** (1 / e), r = Math.hypot(x, z), want = 1 + h / Math.max(.06, Math.min(s[1], s[2]));
  if (f < want && r > .02) { const k = want / Math.max(.25, f); p.x = s[3] + x * k; p.z = s[4] + z * k; }
}
/** 哪一壳是袖子：竖着够长、整个在身子一侧、袖口离得够远。-1 右袖 / 0 不是 / 1 左袖 */
const sleeve = (b) => (b[3] - b[2] < .24 ? 0 : b[1] > .27 && b[0] > -.06 ? 1 : b[0] < -.27 && b[1] < .06 ? -1 : 0);
/** 衣服每个点归哪几块骨头：上胸口、下胯；前摆再分给两条大腿；袖子（side ±1）全归胳膊，只有肩头那一圈留一点给胸口 */
const clothBone = (hem, side, cuff) => (x, y, z) => {
  if (side) { const a = .15 + .85 * (cuff ? step(Math.abs(x), .07, .13) : step(Math.abs(x), .1, .2)); return [[B.chest, 1 - a], [side > 0 ? B.armL : B.armR, a]]; }
  const w = wTorso(x, y), t = hem ? step(hem - y, 0, .2) * (.3 + .5 * step(z, -.08, .12)) : 0; if (!t) return w; const l = step(x, -.09, .09); return [[B.hips, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]];
};
/** 从正前方往脸上打一根线：这一点的脸在多靠前（没打中返回 null） */
function face(g, x, y) {
  const P = g.attributes.position, I = g.index.array; let best = null;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], ax = P.getX(a), ay = P.getY(a), bx = P.getX(b) - ax, by = P.getY(b) - ay, cx = P.getX(c) - ax, cy = P.getY(c) - ay, d = bx * cy - by * cx; if (d <= 1e-9) continue;
    const u = ((x - ax) * cy - (y - ay) * cx) / d, v = (bx * (y - ay) - by * (x - ax)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const z = P.getZ(a) + u * (P.getZ(b) - P.getZ(a)) + v * (P.getZ(c) - P.getZ(a)); if (best === null || z > best) best = z;
  }
  return best;
}
const oval = (w, h, n) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * w, Math.sin((i / n) * Math.PI * 2) * h]);
/** 笑着张开的嘴：上边跟着笑纹往两头翘，下边是圆的 */
const laugh = (w, h, n) => oval(w, 1, n).map(([x, y]) => [x, y > 0 ? .038 - .026 * y : .038 + y * (h + .038)]);
/** 把一圈轮廓贴到模型正面：pts 相对中心 (x0, y0)，抬高 h */
function stick(g, pts, x0, y0, h) {
  const at = (x, y) => face(g, x, y), z0 = at(x0, y0) ?? .3, V = [[x0, y0, z0 + h]]; for (const r of [.55, 1]) for (const [x, y] of pts) V.push([x0 + x * r, y0 + y * r, (at(x0 + x * r, y0 + y * r) ?? z0) + h * (r < 1 ? 1 : .6)]);
  const n = pts.length, idx = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V.flat(), 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
}

/** 宽袖子里头那条细胳膊：肩头收在衣服里，不顶出来 */
const slim = (r) => [[.6, .035], [.602, r], [.66, r * 1.06], [.74, r * 1.02], [.8, r * .88], [.86, r * .6], [.9, .0005]];
/** 这个人有没有定稿：有就给一套穿法，没有返回 null。p 是 looks.js 里的一行（id 名字，lv3 升到三级没有） */
export function sewn(p) {
  const c = CUT[p.id]; if (!c || !has(c.id)) return null; const m = modelOf(c); if (!m) return null;
  return { only: c.only, bare: !!c.bare, arm: c.arm && { sleeve: c.arm.c || c.skin[1], surf: c.arm.s || 'vinyl', glove: c.skin[1], gloveSurf: 'vinyl', bulk: p.bulk, handSize: p.hands || 1, r: c.arm.r, shape: c.arm.full ? null : slim(c.arm.r) }, row: { ...p, ...c.row, skin: c.skin[1], glove: null }, put: (k, S) => wear(k, c.bare ? null : S, p, c, m) };
}
function wear(k, S, p, c, m) {
  const key = c.id + (c.half || ''), up = [[...c.skin, 'vinyl'], ...(c.tint || []), ...(p.lv3 && c.up || [])], tone = c.skin[1], at = (n) => { const q = m.nodes[n].position, o = c.at?.[n] || []; return { x: q.x + (o[0] || 0), y: q.y + (o[1] || 0), z: q.z + (o[2] || 0), sx: o[3] || 1, sz: o[4] || 1, sy: o[5] || 1 }; }, rec = (n) => once(key + n + !!p.lv3, () => { const g = remake(m.nodes[n].geometry, null, up); return c.under && n === 'skirt' ? lined(g, c.under) : g; }), H = { ...at('head'), bone: B.head };
  k.add(sphere(.08, 10, 8), tone, 'vinyl', { y: 1.07, sy: 1.5, k: .86, bone: B.chest, ao: 0 }); // 脖子：头和领口之间别露空
  if (detail.lite > 2) { const b = m.nodes.head.geometry.boundingBox || (m.nodes.head.geometry.computeBoundingBox(), m.nodes.head.geometry.boundingBox), d = b.getSize(new THREE.Vector3()), o = b.getCenter(new THREE.Vector3()); k.add(sphere(1, 10, 8), tone, 'matte', { x: H.x + o.x, y: H.y + o.y, z: H.z + o.z, sx: d.x * .45, sy: d.y * .45, sz: d.z * .45, bone: B.head }); return; } // 投影替身：一个球当脑袋，缩在里头
  into(k, null, { geo: round(rec('head')), ...H }); if (m.nodes.eyes) into(k, null, { geo: m.nodes.eyes.geometry, ...at('eyes'), bone: B.eyes });
  const cloth = (n) => { // 贴身、收袖子都在模型坐标里做，做完按“身子、左袖、右袖”拆开各绑各的
    const o = at(n), L = once([key, n, detail.lite, !!p.lv3].join(), () => {
      const raw = round(rec(n), c.flat), box = c.fold || c.drop ? shells(raw) : null, side = box && Int8Array.from(box, (b) => (c.drop && b[3] * o.sy + o.y > c.drop ? 9 : c.fold ? sleeve([b[0] + o.x, b[1] + o.x, b[2], b[3]]) : 0)); let i = 0; const g = remake(raw, (q, v) => {
        q.x = q.x * o.sx + o.x; q.y = q.y * o.sy + o.y; q.z = q.z * o.sz + o.z; const s = side ? side[i++] : 0;
        if (s && s < 9) { const X = .235 * (p.bulk || 1) * s, co = Math.cos(c.fold), si = -Math.sin(c.fold) * s, x = q.x - X, y = q.y - .985, nx = v.x; q.x = X + x * co - y * si; q.y = .985 + x * si + y * co; q.z += c.cuff || 0; v.x = nx * co - v.y * si; v.y = nx * si + v.y * co; } else if (S) outside(S, q, q.y > .84 ? .03 : .014);
      });
      return [0, 1, -1].map((s) => { const I = side ? g.index.array.filter((v, k, A) => side[A[k - (k % 3)]] === s) : s ? [] : g.index.array; if (!I.length) return null; const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(new THREE.BufferAttribute(I, 1)); return [q, s]; }).filter(Boolean);
    });
    for (const [g, s] of L) into(k, null, { geo: g, bone: clothBone(c.hem, s, c.cuff) }); return L[0][0];
  };
  const T = c.only ? null : cloth('torso'); if (c.drop) k.both((q, s) => q.add(tube([[.13 * s, .82, .2], [.135 * s, .95, .175], [.14 * s, 1.035, .06], [.12 * s, 1.03, -.06], [.11 * s, .94, -.15], [.1 * s, .82, -.17]], .021, 12, 6), '#e0341f', 'cloth', { bone: wTorso, ao: .1 })); if (m.nodes.skirt) cloth('skirt');
  if (p.lv3 && c.mark) for (const [x, y, r, q] of [[0, -.018, .042, .032], [-.05, .026, .017, .02], [-.018, .046, .017, .021], [.018, .046, .017, .021], [.05, .026, .017, .02]]) k.add(stick(T, oval(r, q, 10), c.mark[0] + x, c.mark[1] + y, .008), '#ffb04a', 'fabric', { bone: wTorso, ao: 0 }); // 胸口一枚猫爪印
  if (p.lv3 && c.back) { const [x, y, r, col] = c.back, F = once(key + 'back' + detail.lite, () => remake(T, (q) => { q.x = -q.x; q.z = -q.z; })); k.add(stick(F, starPts(r, r * .48), x, y, .01), col, 'satin', { ry: Math.PI, bone: wTorso, ao: 0 }); } // 背后绣的星：把衣服转过来，照样从正面贴
  // 说话的嘴：贴在定稿的脸上，跟着 MOUTH 骨一张一合
  const F = once(key + 'face' + detail.lite, () => remake(round(m.nodes.head.geometry), (q) => { q.x += H.x; q.y += H.y; q.z += H.z; })), [x, y, w, h] = c.lip, o = { bone: MOUTH, ao: 0 }; k.add(stick(F, (c.grin ? laugh : oval)(w, h, c.grin ? 20 : 14), x, y, .007), '#5a1a18', 'satin', o); k.add(stick(F, oval(w * .56, h * .36, 10), x, y - h * .45, .012), '#e8705a', 'satin', o);
}
/** 公用街坊的帽子、卷发：有定稿就戴上，返回 true。c 换成的颜色（按种子来的）；under 外头还扣着帽子，上半截压扁 */
export function hatted(k, id, c, under = false) {
  const h = HAT[id]; if (!h || !has(HATS)) return false; const g = geoOf(HATS, h[0]); if (!g) return false; if (detail.lite > 2) return false;
  // 卷发是一团团小球，每团才三十来面，折角按 62 度算会留一身棱：整团磨圆
  const from = { curls: '#cfa1b3', flatcap: '#e29655' }[h[0]], q = c && from ? once(id + c, () => tint(g, from, c)) : g; into(k, null, { geo: round(under ? once(id + c + 'under', () => remake(q, (p) => { const t = 1 - .3 * step(p.y, 0, .14); p.x *= t; p.z *= t; p.y = Math.min(p.y, .2); })) : q, false, h[0] === 'curls' ? 180 : 62), y: HY + h[1], bone: B.head }); return true;
}
/** 整件换个色调：明暗、花纹都留着 */
const tint = (g, from, to) => { const a = lin(from), b = lin(to), q = remake(g), C = q.attributes.color; for (let i = 0; i < C.count; i++) C.setXYZ(i, Math.min(1, (C.getX(i) * b[0]) / a[0]), Math.min(1, (C.getY(i) * b[1]) / a[1]), Math.min(1, (C.getZ(i) * b[2]) / a[2])); return q; };
/** 说话的嘴绕哪一点张合：贴着定稿的嘴，不然张嘴时会往下滑 */
export const lipsOf = (id) => { const c = CUT[id]; return c && has(c.id) ? [c.lip[0], c.lip[1], .285] : null; };

/** 手里的东西也有定稿的几样：[谁, 哪一块, 模型里握住的那一点, 在手心里怎么摆（同 props.js 的手心坐标）] */
const GRIP = { chopsticks: ['wang', 'handR', [-.305, .717, .151], { y: -.08, z: .2, rx: 1, s: 1.15 }], foldfan: ['bard', 'handR', [-.18, .535, .245], { s: 1.12 }], broom: ['sun', 'handR', [-.26, .94, .17], { rx: -.08, ry: Math.PI, rz: -.14, s: 1.25 }], bowl: ['guard', 'handR', [-.375, .012, .225], { s: .78, y: .01, z: .02 }] };
/** 谁拿都一样的四件，在 folk_hands 里，原点就是手心：名字 → [哪一块, 在手心里怎么摆] */
const HANDS = 'folk_hands', SHARED = { can: ['wateringcan', { ry: Math.PI / 2, y: -.02 }], pigeonflag: ['birdflag', { ry: Math.PI, x: -.18, s: .9 }], fan: ['palmfan', {}], fans: ['silkfan', {}] };
/** 这个人拿这样东西有没有定稿：有就返回往手心里加的那一下 */
export function ownProp(look, name) {
  const a = SHARED[name], all = a && has(HANDS) && geoOf(HANDS, a[0]); if (all) return (q) => into(q, null, { geo: round(all), ...a[1] });
  const g = GRIP[name], c = g && g[0] === look && CUT[look], m = c && has(c.id) ? modelOf(c) : null, n = m?.nodes[g[1]]; if (!n) return null;
  const own = () => { // 握点的左右前后没写死的：量那个高度上杆子在哪
    let [x, y, z] = g[2]; const P = n.geometry.attributes.position; y -= n.position.y; if (x === null) { let k = 0; x = z = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < .14) { x += P.getX(i); z += P.getZ(i); k++; } x /= k || 1; z /= k || 1; } else { x -= n.position.x; z -= n.position.z; } return remake(name === 'broom' ? sealed(n.geometry) : n.geometry, (p) => { p.x -= x; p.y -= y; p.z -= z; });
  };
  return (q) => into(q, null, { geo: round(once(name + 'grip', own)), ...g[3] });
}
/** 手上空着的时候也带着的：老陈夹着旧报纸，小豆套着一卷胶带。就挂在垂着的手边 */
export function carry(k, p) {
  const n = CUT[p.id]?.carry, m = n && has(CUT[p.id].id) ? modelOf(CUT[p.id]) : null; if (!m || detail.lite > 2) return; const q = m.nodes[n], s = Math.sign(q.position.x);
  const e = CUT[p.id].grip; if (e) { const [x, y, z] = e.at, o = q.position; into(k, null, { geo: round(once(p.id + n, () => remake(q.geometry, (v) => { v.x += o.x - x; v.y += o.y - y; v.z += o.z - z; }))), x: .235 * (p.bulk || 1) * s, y: .6 + (e.y || 0), z: e.z || 0, rx: e.rx || 0, s: e.s || 1, bone: s > 0 ? B.handL : B.handR }); return; }
  into(k, null, { geo: round(q.geometry), x: q.position.x + .235 * ((p.bulk || 1) - 1) * s, y: q.position.y, z: q.position.z, bone: s > 0 ? B.handL : B.handR });
}

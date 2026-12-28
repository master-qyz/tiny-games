// 小方和老秦的定稿画在同一份模型里（folk_teller_guard）：这里拆成两份，各自挪回原点、缩到街坊的大小，眼睛单独拿出来（要眨）。
// 给出来的和 model() 一个样子（nodes.xxx 有 geometry 和 position），sewn.js 照常往骨头上绑。
// 图上的头和衣服都落在地上（没给腿留地方），所以头和身子各有一套“挪多少、缩多少”：下巴对到脖子、衣服下摆到膝盖上面。
import * as THREE from 'three';
import { model } from '../../art/gpt/index.js';
import { split } from '../../art/soften.js';

const ID = 'folk_teller_guard';
/** 谁：n 零件名后面的号；root 他在模型里站哪；head / torso / hand [缩几倍, 挪 x, 挪 y, 挪 z]；eye 哪几壳是眼睛（外框 [x0, x1, y0, y1]，模型里的坐标） */
const HALF = {
  teller: { n: 1, root: [-.5, -.45], head: [.86, .039, .132, .077], torso: [.96, .077, .24, .055], hand: [1, 0, 0, 0], eye: (b) => b[2] > .03 && b[3] < .14 && b[3] - b[2] < .1 && Math.max(Math.abs(b[0]), Math.abs(b[1])) < .19 },
  guard: { n: 2, root: [.5, .45], head: [.86, .039, .14, .135], torso: [.98, .049, .255, .13], hand: [1, 0, 0, 0], eye: (b) => b[2] > .13 && b[3] < .215 && b[1] - b[0] < .1 },
};
const memo = new Map(), EYES = [0, 1.37, .2];
/** 缩一缩、挪一挪，出一份新的（原件是共用的，不能改） */
function moved(g, [s, x, y, z]) { const q = g.clone(), P = q.attributes.position; q.userData = {}; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * s + x, P.getY(i) * s + y, P.getZ(i) * s + z); q.boundingBox = q.boundingSphere = null; q.computeBoundingBox(); return q; }
/** who 是 teller 还是 guard。没有这份模型返回 null */
export function half(who) {
  if (memo.has(who)) return memo.get(who); const h = HALF[who], m = h && model(ID); if (!m) return null; const nodes = {}, put = (name, geometry, x, y, z) => { nodes[name] = { geometry, position: new THREE.Vector3(x, y, z) }; };
  for (const n of ['head', 'torso', 'hand']) { const q = m.nodes[n + h.n], p = q.position; put(n === 'hand' ? 'handR' : n, moved(q.geometry, h[n]), p.x - h.root[0], p.y, p.z - h.root[1]); }
  const S = split(m.nodes['head' + h.n].geometry, (b) => (h.eye(b) ? 'eye' : 'rest')); nodes.head.geometry = moved(S.get('rest'), h.head); if (S.has('eye')) put('eyes', moved(S.get('eye'), [h.head[0], h.head[1], h.head[2] + 1.07 - EYES[1], h.head[3] - EYES[2]]), ...EYES);
  const o = { id: ID, nodes }; memo.set(who, o); return o;
}

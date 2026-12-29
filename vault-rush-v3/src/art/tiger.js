// 铁皮老虎：蹲在红金圆台上的老虎机，戴眼罩、抱块牌子，头后面一弯十盏灯。赌场里八只、老街上退休那只都从这里拿零件，这里只有几何和尺寸。
//   定稿是 GPT 建的 art/gpt/tiger.js（1.6 米宽、1.9 高）。俯视镜头离得远，原样摆上去脸太小、牌子竖着看不清，所以拆成一块块重新摆：
//   头和灯拱放大一圈，灯拱往后仰，牌子拉高、朝上斜；下巴的转轴挪到腮帮子后面，合得上、张得开。没有定稿时自动用初稿（draftParts）。
//   谁在动它：赌场 heist/mods/place/casinoView.js（嚼、鼓腮、吐、打嗝、睡），老街 street/decor/tiger.js（骑着摇、打嗝）。
import * as THREE from 'three';
import { TIGER } from '../data/tune.js';
import { Kit, box, cyl, lathe, sphere, capsule, horn, extrude, rrect, starPts, torus, cachedGeo } from './kit.js';
import { toyMat } from './materials.js';
import { geoOf, has, into, model } from './gpt/index.js';

const PI = Math.PI, H = PI / 2, OR = '#ff7d12', BLK = '#231a20', CRM = '#fff0d2', MOUTH = '#6a1018', PINK = '#f4554c', AU = '#ffc02e', AU2 = '#ffd66a', RED = '#a3141c';
const DONE = has('tiger');
/**
 * 一只虎的骨架，米；原点在底座正中的地面上，脸朝 +Z，左右是 X。
 * head jaw cheek tongue 是活动零件的转轴：jaw、cheek 写在 head 里的坐标，tongue 写在 jaw 里的坐标。
 * ride 骑在背上时屁股多高。
 * bite 下巴的转角 [合拢, 张到最大]（弧度）；puff 腮帮子的大小 [平时, 鼓满时再加多少]，平时 0 = 平时藏起来；tilt 灯拱往后仰几弧度（金灯后面那颗星照着斜）
 */
const DRAFT = {
  size: [1.92, 2.5, 1.6], // 宽 高 深（宽算上灯拱）
  head: [0, 1.04, 0.04], pitch: -0.3, // 抬着头，俯视的镜头才看得见嘴
  jaw: [0, 0.2, -0.26], bite: [0, 0.62], cheek: [0.42, 0.22, 0.32], puff: [0, 1], tongue: [0, 0.03, 0.72], mouth: [0, TIGER.mouthH, 0.62],
  arch: { at: [0, 1.4, -0.16], r: 0.96, from: PI + 0.12, to: -0.12, out: 0.12 }, tilt: -0.3, // 十盏灯排在这道拱上，从虎的右手边数到左手边（屏幕上从左到右）
  board: { at: [0, 0.5, 0.68], tilt: -0.42, w: 0.86, h: 0.42 }, button: [0.62, 0.72, 0.62], ride: 1.1,
};
const FINAL = {
  size: [1.84, 2.25, 1.6], head: [0, 0.92, 0], pitch: -0.32, jaw: [0, 0.31, 0.02], bite: [-0.56, 0.3], cheek: [0.41, 0.32, 0.25], puff: [1, 0.55], tongue: [0, -0.16, 0.52], mouth: [0, TIGER.mouthH, 0.62],
  arch: { at: [0, 0.5, -0.4], s: 1.15 }, tilt: -0.26, board: { at: [-0.131, 0.587, 0.607], tilt: -0.5, w: 0.7, h: 0.33 }, button: [0.4, 0.608, 0.646], ride: 1.1,
};
export const RIG = DONE ? FINAL : DRAFT;
/** 下巴张到 k（0 合拢，1 张到最大）时绕 x 转几弧度 */
export const jawTurn = (k) => RIG.bite[0] + (RIG.bite[1] - RIG.bite[0]) * k;
/** 腮帮子鼓到 k 时放大几倍 */
export const puffed = (k) => RIG.puff[0] + RIG.puff[1] * k;

// ---------------------------------------------------------------- 定稿：拆开、重新摆
/** 定稿的橙和奶白在赌场的暖光里偏暗偏黄：橙提亮、奶白洗白一点，别的颜色不动（按红绿蓝的比例认，明暗的过渡都留着） */
function vivid(A) {
  const C = A.clone(), a = C.array; for (let i = 0; i < a.length; i += 3) { const g = a[i + 1] / (a[i] || 1), b = a[i + 2] / (a[i] || 1); if (g > 0.08 && g < 0.25 && b < 0.05) { a[i] = Math.min(1, a[i] * 1.24); a[i + 1] *= 1.9; } else if (g > 0.5 && b > 0.2 && b < 0.5) { a[i + 1] = Math.min(1, a[i + 1] * 1.22); a[i + 2] = Math.min(1, a[i + 2] * 1.8); } } return C;
}
/** 一块几何按“连在一起的一坨”拆开 → [{ geo, n 面数, c 中心, s 长宽高 }]，坐标加上 at（这一块挂在哪） */
function shells(node, at) {
  const G = geoOf('tiger', node), I = G.index.array, P = G.attributes.position, up = new Map(), id = []; let n = 0; const by = new Map(), root = (i) => { while (up.get(i) !== i) { up.set(i, up.get(up.get(i))); i = up.get(i); } return i; };
  for (let v = 0; v < P.count; v++) { const k = `${P.getX(v).toFixed(4)},${P.getY(v).toFixed(4)},${P.getZ(v).toFixed(4)}`; let q = by.get(k); if (q === undefined) { by.set(k, (q = n++)); up.set(q, q); } id.push(q); } // 同一个位置的点算一个：硬边两侧是分开存的
  for (let t = 0; t < I.length; t += 3) for (const j of [1, 2]) up.set(root(id[I[t + j]]), root(id[I[t]]));
  const out = new Map(), pos = new Float32Array(P.array.length); for (let i = 0; i < pos.length; i++) pos[i] = P.array[i] + at[i % 3]; const PP = new THREE.BufferAttribute(pos, 3), CC = vivid(G.attributes.color), v = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) { const r = root(id[I[t]]); let l = out.get(r); if (!l) out.set(r, (l = [])); l.push(I[t], I[t + 1], I[t + 2]); }
  return [...out.values()].map((l) => { const g = new THREE.BufferGeometry(), b = new THREE.Box3(); g.setAttribute('position', PP); g.setAttribute('normal', G.attributes.normal); g.setAttribute('color', CC); g.setAttribute('pbr', G.attributes.pbr); g.setIndex(l); for (const i of l) b.expandByPoint(v.fromBufferAttribute(PP, i)); return { geo: g, n: l.length / 3, c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) }; });
}
let cut = null;
/** 整只拆好分类：每样是一组坨。位置都是模型自己的坐标（脚底正中） */
function pieces() {
  if (cut) return cut; const m = model('tiger'), at = (n) => { const p = new THREE.Vector3(); for (let o = m.nodes[n]; o && o !== m.root; o = o.parent) p.add(o.position); return p.toArray(); }, of = (n) => (m.nodes[n] ? shells(n, at(n)) : []);
  const head = of('head'), body = of('body'), sign = of('sign'), up = of('jawU'), ch = of('cheeks'), back = (q) => q.c.z < -0.2, whisk = (q) => Math.abs(q.c.x) > 0.3;
  const turn = (q) => Math.atan2(q.c.x, q.c.y - 1.1), cups = head.filter((q) => back(q) && q.n < 200).sort((a, b) => turn(a) - turn(b)); // 十个灯座，画面上从左到右
  return (cut = { cups, arch: head.filter(back), head: [...head.filter((q) => !back(q)), ...up.filter((q) => !whisk(q))], jaw: of('jawL'), eyes: of('eyes'), base: body.filter((q) => q.c.y < 0.2), body: [...body.filter((q) => q.c.y >= 0.2), ...of('tail')], ring: sign.filter((q) => q.c.x > 0.2), sign: sign.filter((q) => q.c.x <= 0.2), cheek: [1, -1].map((s) => [...ch, ...up.filter(whisk)].filter((q) => q.c.x * s > 0)) }); // 胡子跟着腮帮子一起鼓
}
const HEAD = { at: [0, 0.86, 0], s: 1.2 }; // 头放大几倍、绕模型上哪一点（脖子）；那一点落在 RIG.head
/** 灯拱怎么摆：绕脚下那条线往后仰、放大。o 直接给 Kit.at */
const archAt = () => { const A = RIG.arch; return [{ x: A.at[0], y: A.at[1], z: A.at[2], rx: RIG.tilt, s: A.s }, { x: -A.at[0], y: -A.at[1], z: -A.at[2] }]; };
/** 牌子：上边搭在两只爪子底下不动，竖着拉高、下边往前翘，朝着镜头 */
const SIGN = { top: [0, 0.8, 0.45], sx: 1.12, sy: 1.5, ring: [0.4, -0.26, 0.03, 1.1] };
const put = (k, list, o = {}) => { for (const q of list) into(k, '', { geo: q.geo, ...o }); };
function finalParts() {
  const P = pieces(), [hx, hy, hz] = HEAD.at, J = RIG.jaw, inHead = (k, fn) => k.at({ s: HEAD.s }, () => k.at({ x: -hx, y: -hy, z: -hz }, fn)), S = SIGN;
  const G = (key, build) => cachedGeo('tg1_' + key, () => { const k = new Kit({ ao: 0 }); build(k); return k.geometry(); });
  return {
    stand: G('stand', (k) => { put(k, P.base); k.at({ x: S.top[0], y: S.top[1], z: S.top[2], rx: RIG.board.tilt }, () => { k.at({ sx: S.sx, sy: S.sy }, () => put(k, P.sign, { x: -S.top[0], y: -0.79, z: -S.top[2] })); const r = P.ring[0]; if (r) k.at({ x: S.ring[0], y: S.ring[1], z: S.ring[2], s: S.ring[3] }, () => put(k, P.ring, { x: -r.c.x, y: -r.c.y, z: -r.c.z })); }); }),
    arch: G('arch', (k) => { const [a, b] = archAt(); k.at(a, () => put(k, P.arch, b)); }),
    body: G('body', (k) => put(k, P.body)), head: G('head', (k) => inHead(k, () => put(k, P.head))), eyes: G('eyes', (k) => inHead(k, () => put(k, P.eyes))),
    jaw: G('jaw', (k) => k.at({ x: -J[0], y: -J[1], z: -J[2] }, () => inHead(k, () => put(k, P.jaw)))),
    cheek: [1, -1].map((q, i) => G('cheek' + i, (k) => k.at({ x: -q * RIG.cheek[0], y: -RIG.cheek[1], z: -RIG.cheek[2] }, () => inHead(k, () => put(k, P.cheek[i]))))),
    shut: G('shut', (k) => inHead(k, () => { for (const q of [1, -1]) k.add(torus(0.1, 0.02, 5, 8, 2.1), BLK, 'satin', { x: q * 0.15, y: 1.41, z: 0.505, order: 'YXZ', ry: q * 0.2, rx: -0.25, rz: PI + 0.52, ao: 0 }); })), // 眯成两道弯：和白眼圈叠在一起，远远看着就是笑眯眯
    tongue: tongueGeo('tg1_tongue'), star: starGeo(),
  };
}
const starGeo = () => cachedGeo('tg_star', () => { const k = new Kit({ ao: 0 }); k.add(extrude(starPts(0.24, 0.155, 8), 0.05, 0.012), '#ffb400', 'gold', { z: -0.03, ao: 0 }); return k.geometry(); });
const tongueGeo = (key) => cachedGeo(key, () => { const k = new Kit({ ao: 0.14 }); k.add(box(0.27, 0.05, 0.2, 0.02), PINK, 'gloss', { z: -0.08, ao: 0 }); k.add(capsule(0.13, 0.2, 3, 8), PINK, 'gloss', { y: -0.13, sz: 0.32, ao: 0 }); return k.geometry(); });
const _a = new THREE.Vector3(), _e = new THREE.Euler();
/** 第 i 盏灯在哪（虎自己的坐标）。定稿量的是模型上真有的那十个灯座 */
export function lampAt(i, out = new THREE.Vector3()) {
  const A = RIG.arch; if (DONE) { const c = pieces().cups[i]?.c || _a.set(0, 1.9, -0.3); out.set(c.x - A.at[0], c.y - A.at[1], c.z + 0.05 - A.at[2]).multiplyScalar(A.s).applyEuler(_e.set(RIG.tilt, 0, 0)); return out.set(out.x + A.at[0], out.y + A.at[1], out.z + A.at[2]); }
  const a = A.from + ((A.to - A.from) * (i + 0.5)) / 10, y = Math.sin(a) * A.r, c = Math.cos(RIG.tilt), s = Math.sin(RIG.tilt); return out.set(Math.cos(a) * A.r, A.at[1] + y * c - A.out * s, A.at[2] + y * s + A.out * c);
}
/**
 * 一只虎的零件 { 名字: 几何 }，都带 color、pbr，配 toyMat；几何写在自己转轴的坐标里：
 *   stand 底座和牌子框　arch 灯拱和灯座（初稿没有，在 stand 里）　body 身子四肢尾巴（只会压扁一点）　head 头（转）　jaw 下巴（按 jawTurn 转）
 *   cheek [右, 左] 腮帮子（按 puffed 放大）　tongue 馋得吐出来的舌头（竖着伸缩）　eyes 睁着的眼 / shut 眯着的眼（二选一）　star 金灯后面那颗星（挪到金灯那儿）
 */
export const tigerParts = () => (DONE ? finalParts() : draftParts());

// ---------------------------------------------------------------- 初稿
/** 贴在椭球面上的一小片：u 左右、v 上下（弧度），w h 米 */
const onEgg = (k, [a, b, c], [x, y, z], u, v, w, h, col, { rz = 0, off = 0.004, d = 0.02, surf = 'paint' } = {}) => k.add(box(w, h, d, 0.006), col, surf, { x: x + Math.sin(u) * Math.cos(v) * (a + off), y: y + Math.sin(v) * (b + off), z: z + Math.cos(u) * Math.cos(v) * (c + off), order: 'YXZ', ry: u, rx: -v, rz, ao: 0 });
const kitGeo = (key, build, ao = 0.14) => cachedGeo('tg_' + key, () => { const k = new Kit({ ao }); build(k); return k.geometry(); });
/**
 * 初稿那只（没有定稿模型时用）：原点、转轴照 DRAFT，灯拱和底座是一整块。
 */
function draftParts() {
  const E = [0.62, 0.5, 0.53], C = [0, 0.36, 0.06], cut = 0.6 * PI, lip = Math.cos(cut) * E[1], brim = Math.sin(cut), egg = { sx: E[0], sy: E[1], sz: E[2] }, J = RIG.jaw, BD = [0.53, 0.52, 0.46], B0 = [0, 0.62, 0];
  return {
    stand: kitGeo('stand', (k) => {
      k.add(lathe([[0, 0], [0.8, 0], [0.8, 0.05], [0.74, 0.12], [0, 0.12]], 20, 0), RED, 'paint'); k.add(torus(0.785, 0.024, 3, 20), AU, 'gold', { y: 0.05, rx: H });
      const A = RIG.arch, arc = (r) => Array.from({ length: 13 }, (_, i) => { const a = A.from + ((A.to - A.from) * i) / 12; return [Math.cos(a) * r, Math.sin(a) * r]; }), band = (r0, r1, d) => extrude([...arc(r1), ...arc(r0).reverse()], d, 0, { crease: 0.6 });
      k.at({ x: A.at[0], y: A.at[1], z: A.at[2], rx: RIG.tilt }, () => { k.add(band(A.r - 0.15, A.r + 0.15, 0.07), '#b3121a', 'paint'); k.add(band(A.r + 0.14, A.r + 0.18, 0.11), AU, 'gold'); k.add(band(A.r - 0.18, A.r - 0.14, 0.11), AU, 'gold'); for (let i = 0; i < 10; i++) { const a = A.from + ((A.to - A.from) * (i + 0.5)) / 10; k.add(cyl(0.13, 0.12, 0.05, 8, 0), AU2, 'gold', { x: Math.cos(a) * A.r, y: Math.sin(a) * A.r, z: 0.05, rx: H }); } });
      const W = RIG.board; k.at({ x: W.at[0], y: W.at[1], z: W.at[2], rx: W.tilt }, () => k.add(extrude(rrect(W.w + 0.1, W.h + 0.1, 0.07, 2), 0.07, 0.015), AU, 'gold', { z: -0.045 }));
    }),
    body: kitGeo('body', (k) => {
      k.add(sphere(1, 16, 11), OR, 'paint', { y: B0[1], sx: BD[0], sy: BD[1], sz: BD[2] }); k.add(sphere(0.4, 12, 7), CRM, 'paint', { y: 0.6, z: 0.17, sz: 0.8, ao: 0 });
      for (const q of [1, -1]) {
        for (const [v, w] of [[0.5, 0.3], [0.12, 0.36], [-0.26, 0.32]]) onEgg(k, BD, B0, q * 1.55, v, w, 0.075, BLK, { rz: q * 0.12 });
        k.add(sphere(0.27, 10, 7), OR, 'paint', { x: q * 0.43, y: 0.36, z: 0.1, sz: 1.2 }); k.add(sphere(0.17, 9, 6), CRM, 'paint', { x: q * 0.45, y: 0.22, z: 0.46, sy: 0.66, sz: 1.15 });
        k.add(horn([[q * 0.44, 0.95, 0.12], [q * 0.62, 0.84, 0.32], [q * 0.54, 0.72, 0.58]], 0.145, 0.115, 4, 7), OR, 'paint'); k.add(sphere(0.13, 9, 6), CRM, 'paint', { x: q * 0.52, y: 0.7, z: 0.63, sy: 0.85 });
      }
      k.add(horn([[-0.12, 0.3, -0.38], [-0.44, 0.26, -0.56], [-0.72, 0.42, -0.46], [-0.78, 0.76, -0.4]], 0.085, 0.075, 8, 6), OR, 'paint'); k.add(sphere(0.1, 8, 5), BLK, 'paint', { x: -0.78, y: 0.8, z: -0.4 });
      k.add(torus(0.4, 0.045, 4, 16), '#d8180e', 'gloss', { y: 1.0, z: 0.03, rx: H - 0.12 }); k.add(sphere(0.085, 8, 5), AU, 'gold', { y: 0.93, z: 0.46 });
    }),
    head: kitGeo('head', (k) => {
      const S = (geo, col, surf = 'paint', o = {}) => k.add(geo, col, surf, { x: C[0], y: C[1], z: C[2], ...egg, ...o });
      S(new THREE.SphereGeometry(1, 20, 9, 0, PI * 2, 0, cut), OR); k.add(new THREE.CircleGeometry(brim, 24), MOUTH, 'matte', { x: C[0], y: C[1] + lip, z: C[2], rx: H, sx: E[0], sy: E[2], ao: 0 }); // 上颚朝下
      S(new THREE.SphereGeometry(1.014, 14, 2, H - 1.25, 2.5, H - 0.6, 0.48), BLK, 'paint', { ao: 0 }); // 眼罩
      for (const [v, w] of [[1.12, 0.28], [0.93, 0.21], [0.76, 0.25]]) onEgg(k, E, C, 0, v, w, 0.05, BLK); onEgg(k, E, C, 0, 0.94, 0.05, 0.2, BLK, { off: 0.006 }); // 王
      for (const q of [1, -1]) {
        for (const [u, v, w] of [[1.7, 0.42, 0.3], [1.62, 0.12, 0.27], [1.55, -0.14, 0.22]]) onEgg(k, E, C, q * u, v, w, 0.07, BLK, { rz: q * 0.1 });
        k.add(cyl(0.18, 0.18, 0.1, 12, 0.02), OR, 'paint', { x: q * 0.43, y: C[1] + 0.44, z: 0.06, rx: H }); k.add(cyl(0.11, 0.11, 0.02, 12, 0), CRM, 'paint', { x: q * 0.43, y: C[1] + 0.44, z: 0.12, rx: H, ao: 0 });
        k.add(sphere(0.17, 10, 6), CRM, 'paint', { x: q * 0.135, y: C[1] - 0.07, z: C[2] + 0.44, sy: 0.72, sz: 0.8 }); k.add(cyl(0.055, 0.006, 0.17, 7, 0), '#fffdf2', 'gloss', { x: q * 0.25, y: C[1] + lip - 0.07, z: C[2] + 0.42, rx: PI, ao: 0 }); // 腮、上牙
        for (const [v, r] of [[0.02, 0.12], [-0.06, 0], [-0.14, -0.12]]) k.add(box(0.3, 0.014, 0.014, 0), '#fff8e6', 'satin', { x: q * 0.44, y: C[1] + v, z: C[2] + 0.46, ry: q * 0.35, rz: q * r, ao: 0 });
      }
      k.add(sphere(0.09, 9, 5), '#e8354a', 'gloss', { y: C[1] + 0.05, z: C[2] + 0.57, sx: 1.3, sy: 0.8, sz: 0.7, ao: 0 });
    }),
    jaw: kitGeo('jaw', (k) => k.at({ x: -J[0], y: -J[1], z: -J[2] }, () => {
      k.add(new THREE.SphereGeometry(1, 20, 4, 0, PI * 2, cut, PI - cut), OR, 'paint', { y: C[1] - 0.004, z: C[2], ...egg }); k.add(new THREE.CircleGeometry(brim * 0.99, 24), '#8a1822', 'matte', { y: C[1] + lip - 0.006, z: C[2], rx: -H, sx: E[0], sy: E[2], ao: 0 });
      k.add(sphere(0.24, 10, 5), CRM, 'paint', { y: C[1] - 0.25, z: C[2] + 0.27, sx: 1.25, sy: 0.6, ao: 0 }); for (const q of [1, -1]) k.add(cyl(0.045, 0.006, 0.12, 7, 0), '#fffdf2', 'gloss', { x: q * 0.3, y: C[1] + lip + 0.05, z: C[2] + 0.36, ao: 0 });
    })),
    cheek: [0, 1].map(() => kitGeo('cheek', (k) => { k.add(sphere(0.3, 14, 9), OR, 'paint'); k.add(sphere(0.2, 10, 6), '#ff6632', 'paint', { z: 0.125, sz: 0.92, ao: 0 }); })),
    tongue: tongueGeo('tg_tongue'), star: starGeo(),
    eyes: kitGeo('eyes', (k) => { for (const q of [1, -1]) { onEye(k, q, sphere(0.125, 10, 6), '#fffbe8', 0.02, 0.4); onEye(k, q, sphere(0.068, 8, 5), '#1c1216', 0.06, 0.35); onEye(k, q, sphere(0.024, 6, 4), '#ffffff', 0.088, 0.5, -0.03, 0.035); } }),
    shut: kitGeo('shut', (k) => { for (const q of [1, -1]) onEye(k, q, torus(0.1, 0.022, 5, 10, PI), CRM, 0.03, 1); }),
  };
  function onEye(k, q, g, col, off, sz, dx = 0, dy = 0) { const u = q * 0.42, v = 0.34; k.add(g, col, 'gloss', { x: Math.sin(u) * Math.cos(v) * (E[0] + off) + dx, y: C[1] + Math.sin(v) * (E[1] + off) + dy, z: C[2] + Math.cos(u) * Math.cos(v) * (E[2] + off), order: 'YXZ', ry: u, rx: -v, sz, ao: 0 }); }
}

// ---------------------------------------------------------------- 镇店货
/** 招财金虎（初稿）：坐着举一只爪的小金虎，高 0.86 米，原点在底部正中，脸朝 +Z。抱得动，所以比老虎小一圈 */
export function goldTiger() {
  const m = new THREE.Mesh(kitGeo('trophy', (k) => {
    if (into(k, 'gold_tiger')) return; // 定稿：招手的小金虎
    const G = '#ffc02c', D = '#7a3a08', L0 = '#ffe08a'; k.add(cyl(0.3, 0.28, 0.07, 20, 0.015), '#8e1a20', 'paint', { y: 0.035 }); k.add(torus(0.29, 0.016, 4, 20), G, 'gold', { y: 0.06, rx: H });
    k.add(sphere(0.23, 18, 12), G, 'gold', { y: 0.28, sz: 0.88 }); k.add(sphere(0.16, 14, 9), L0, 'gold', { y: 0.27, z: 0.09, sz: 0.8 }); k.add(sphere(0.24, 20, 14), G, 'gold', { y: 0.6, sx: 1.08, sy: 0.9, sz: 0.92 });
    for (const q of [1, -1]) { k.add(sphere(0.12, 12, 8), G, 'gold', { x: q * 0.17, y: 0.13, z: 0.08, sz: 1.2 }); k.add(cyl(0.075, 0.075, 0.05, 12, 0.015), G, 'gold', { x: q * 0.17, y: 0.79, z: 0.02, rx: H }); k.add(sphere(0.05, 10, 7), '#fff6dc', 'gloss', { x: q * 0.095, y: 0.64, z: 0.2, sz: 0.4, ao: 0 }); k.add(sphere(0.026, 8, 6), '#1c1216', 'gloss', { x: q * 0.09, y: 0.64, z: 0.222, sz: 0.4, ao: 0 }); k.add(sphere(0.06, 10, 7), L0, 'gold', { x: q * 0.05, y: 0.54, z: 0.2, sy: 0.75 }); }
    k.add(horn([[0.17, 0.36, 0.06], [0.3, 0.48, 0.12], [0.27, 0.66, 0.14]], 0.06, 0.055, 6, 8), G, 'gold'); k.add(sphere(0.07, 10, 7), G, 'gold', { x: 0.27, y: 0.7, z: 0.15 }); // 举着的爪子
    k.add(sphere(0.03, 8, 6), '#c0202c', 'gloss', { y: 0.585, z: 0.24, sx: 1.3 }); for (const [y, w] of [[0.77, 0.12], [0.735, 0.09], [0.7, 0.1]]) k.add(box(w, 0.016, 0.02, 0), D, 'satin', { y, z: 0.225 - (y - 0.7) * 0.75, rx: -0.6, ao: 0 });
    k.add(torus(0.17, 0.02, 5, 18), '#d8180e', 'gloss', { y: 0.42, z: 0.02, rx: H - 0.1 }); k.add(sphere(0.045, 10, 7), L0, 'gold', { y: 0.39, z: 0.2 });
  }), toyMat); m.castShadow = m.receiveShadow = true; m.name = 'goldTiger'; return m;
}

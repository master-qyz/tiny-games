// 带贴图的新角色：一张图包全身，网格按部位分成八段。装备、挎包这些单色的件和它并在同一张网里，
// 它们的贴图坐标都指到图上那块纯白，所以还是一次绘制。网格和图由建模流程打包在 cast3/ 里。
import * as THREE from 'three';
import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js';
import { ToyMaterial, toySkin } from './materials.js';
import { B, BONES, REST } from './characterKit.js';
import { SKIN } from '../data/tune/skin.js';
import catNear from './cast3/catNear.js';
import catGame from './cast3/catGame.js';
import catShade from './cast3/catShade.js';
import rabbitNear from './cast3/rabbitNear.js';
import rabbitGame from './cast3/rabbitGame.js';
import rabbitShade from './cast3/rabbitShade.js';

const old = new URLSearchParams(globalThis.location?.search).has('oldMates'), warned = new Set();
const unavailable = new Set();
// 后台下载失败时锁定旧外形，避免迟到的模块把骨骼和几何拆成两套。
export function keepOld(kinds) { for (const kind of kinds) { unavailable.add(kind); delete SETS[kind]; } }
const SETS = { __proto__: null, player: { near: catNear, game: catGame, shade: catShade }, runner: { near: rabbitNear, game: rabbitGame, shade: rabbitShade } };
const F = Float32Array, WHITE = [.7, .02], opened = new Map(), skins = new Map(), sheets = new Map();
const warn = (kind, why) => { if (import.meta.env?.DEV !== false && !old && !warned.has(kind)) { warned.add(kind); console.error('castSkin: ' + kind + ' ' + why); } };
/** 按场景登记。相同的数据重复送来没关系，已经造出来的人不能半路换掉骨架和图。 */
export function enlist(data) {
  const added = []; if (old) return added;
  for (const [kind, d] of Object.entries(data)) {
    if (unavailable.has(kind)) continue;
    if (SETS[kind]) { if (SETS[kind].game !== d) warn(kind, '重复登记，沿用第一份模型'); continue; }
    SETS[kind] = { near: d, game: d, shade: d.shade }; added.push(kind);
  }
  return added;
}
/** 没登记就沿用旧造型。模型还没做的街坊本来就没有，不报；skin.js 里写了身材却没登记的才是漏了 */
export function hasSkin(kind) { if (unavailable.has(kind)) return false; if (SETS[kind]) return true; if (SKIN.who[kind] && !SKIN.who[kind].later) warn(kind, '没有登记，请检查 cast3 里的 street.js、bank.js、folk.js、special.js'); return false; }
/** 各人的表情幅度、耸肩多少。低面那一批共用一份底子 */
const tunes = new Map(); export const tuneOf = (kind) => { if (!hasSkin(kind)) return SKIN.lite; let t = tunes.get(kind); if (!t) tunes.set(kind, t = SETS[kind].near === SETS[kind].game ? { ...SKIN.lite, ...SKIN.who[kind] } : SKIN[kind]); return t; };
/** 静止姿势下 32 块骨头的位置。没有新模型的用公用那份 */
export const restOf = (kind) => SETS[kind]?.game.rest || REST;
/** 父骨坐标里的位置 */
export const jointsOf = (kind) => { const R = restOf(kind); return BONES.map(([, p], i) => (p < 0 ? R[i] : R[i].map((x, k) => x - R[p][k]))); };

/** 大臂往前抬了多少弧度。转过半圈时角度会翻到另一头，翻回来 */
export const pitch = (x) => (x > 1.8 ? x - Math.PI * 2 : x);
/** 手抬过肩，肩膀跟着耸起几成 */
export const shrug = (x) => { const k = Math.min(1, Math.max(0, (-pitch(x) - SKIN.root.from) / SKIN.root.span)); return k * k * (3 - 2 * k); };
/**
 * 肩膀分三段转，衣服才不会拧成一股。破门那些会在 animate 之后再掰胳膊，所以放在算矩阵那一步，永远跟得上。
 * 手抬过肩，肩膀也跟着往上耸、往里收，越靠近胳膊收得越多
 */
export function rootArms(bones, kind, sides) {
  const base = THREE.Object3D.prototype.updateMatrix, K = tuneOf(kind).root, rest = restOf(kind); if (padded(kind)) { pads(bones); sides = sides.map((a) => a.slice(0, 1)); }
  for (const [i, ...mids] of sides) {
    const arm = bones[i], x = arm.position.x, y = arm.position.y, side = Math.sign(x), lift = () => shrug(arm.rotation.x);
    arm.updateMatrix = function () { const k = lift(); this.position.x = x - side * K.in * k; this.position.y = y + K.up * k; base.call(this); };
    if (kind === 'player') guard(bones, rest, arm, side, lift, K);
    mids.forEach((j, n) => { const b = bones[j], f = (n + 1) / 3; b.updateMatrix = function () { const e = arm.rotation, k = lift() * f; this.position.set(x - side * K.in * k, y + K.up * k, arm.position.z); this.rotation.set(pitch(e.x) * f, e.y * f, e.z * f); base.call(this); }; });
  }
}
/** 低面那批的肩是整块圆头，四块过渡骨空着，借来垫在膝盖和手肘：只转一半，弯得再深也是圆的。[垫骨, 下一节, 上一节] */
export const PAD = [[B.shL1, B.shinL, B.thighL], [B.shL2, B.foreL, B.armL], [B.shR1, B.shinR, B.thighR], [B.shR2, B.foreR, B.armR]];
/** 有没有垫骨：打包时放在膝盖上的才有，贵婆的披肩还要用那四块 */
export const padded = (kind) => { const R = restOf(kind); return R[B.shL1][1] === R[B.shinL][1]; };
function pads(bones) {
  for (const [i, low, up] of PAD) { const b = bones[i], k = bones[low]; bones[up].add(b); b.updateMatrix = function () { this.position.copy(k.position); this.rotation.set(k.rotation.x / 2, k.rotation.y / 2, k.rotation.z / 2); THREE.Object3D.prototype.updateMatrix.call(this); }; }
}
const _v = new THREE.Vector3(), _p = [0, 0, 0];
/** 护肩怎么让胳膊：往旁边抬，外沿跟着掀起来；举过头，往外挪、竖着贴在胳膊外侧。大臂抬 p、外展 z（弧度）→ [转多少, 往外, 往上]，用完就丢，下次还是同一个数组 */
export function padTurn(p, z) {
  const G = SKIN.guard, x = Math.max(0, Math.sin(z)), y = Math.max(0, -Math.cos(z) * Math.cos(p)), k = Math.min(1, Math.max(0, (y / (x + y + .2) - G.swap[0]) / (G.swap[1] - G.swap[0]))), up = k * k * (3 - 2 * k), out = x * (1 + y * G.more) * (1 - up);
  _p[0] = G.tilt * out - G.hang * up; _p[1] = G.push * up; _p[2] = G.rise * out; return _p;
}
/** 护肩和雷达杆借三块空着的骨头。左手举起来，雷达杆往后让 */
function guard(bones, rest, arm, side, lift, K) {
  const base = THREE.Object3D.prototype.updateMatrix, b = bones[side > 0 ? B.padL : B.padR], { x, y, z } = arm.position; bones[B.chest].add(b); b.position.copy(arm.position);
  b.updateMatrix = function () { const k = lift(), [turn, out, up] = padTurn(pitch(arm.rotation.x), arm.rotation.z * side); this.position.set(x + side * (out - K.in * k), y + up + K.up * k, z); this.rotation.set(0, 0, side * turn); base.call(this); };
  if (side < 0) return; const rig = bones[B.rig], home = rig.position.clone(), pole = new THREE.Vector3(...SKIN.guard.pole).sub(_v.set(...rest[B.rig]));
  rig.updateMatrix = function () { this.rotation.set(-SKIN.guard.dodge * lift(), 0, 0); this.position.copy(home).add(pole).sub(_v.copy(pole).applyEuler(this.rotation)); base.call(this); };
}
/** 老街那套二十骨要的身材：off 父骨坐标、abs 静止位置、胯高、腿长、肩宽、手心 */
const frames = new Map();
export function frameOf(kind) {
  let f = frames.get(kind); if (f) return f; const R = restOf(kind).slice(0, 20), J = jointsOf(kind).slice(0, 20), hand = R[5];
  R[16] = restOf(kind)[29]; J[16] = R[16].map((x, k) => x - R[2][k]); // 下巴借冒钞那块骨，街上用不着它
  f = { open: tuneOf(kind).open, abs: new Float64Array(R.flat()), off: new Float64Array(J.flat()), hip: R[0][1], legs: R[9][1] - R[11][1], arm: R[3][0], up: R[3][1] - R[4][1], low: R[4][1] - R[5][1] + .055, chest: J[1][1], sh: J[3][1], palm: [hand[0], hand[1] - .06, .01], lid: SKIN.lid, root: tuneOf(kind).root, pads: padded(kind), single: !!tuneOf(kind).single };
  frames.set(kind, f); return f;
}
const bytes = (s) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < o.length; i++) o[i] = b.charCodeAt(i); return o; };
/** 解开一份 → 八段，每段 { pos, nor, uv, col, si, sw, idx }。col 是从图上取的顶点色（线性），只有平时那份带 */
function unpack(d) {
  let o = opened.get(d); if (o) return o;
  const b = inflateSync(bytes(d.d)), n = d.ver.reduce((s, x) => s + x, 0), m = d.tri.reduce((s, x) => s + x, 0) * 3; let at = 0;
  /* 存的是和前一个的差，低字节、高字节各排一列，这样压得小 */ const wide = (count) => { const o = new Int16Array(count); let a = 0; for (let i = 0; i < count; i++) { const z = b[at + i] | b[at + count + i] << 8; o[i] = a = (a + (z & 1 ? -(z + 1) / 2 : z / 2)) << 16 >> 16; } at += count * 2; return o; };
  const X = [0, 1, 2].map(() => wide(n)), U = [0, 1].map(() => wide(n)), I = wide(m), flat = (T, sum = true) => { const o = new T(n); let a = 0; for (let i = 0; i < n; i++) o[i] = sum ? (a = (a + b[at + i]) & 255) : b[at + i]; at += n; return o; };
  const E = [0, 1].map(() => flat(Int8Array)), J = [0, 1, 2, 3].map(() => flat(Uint8Array, false)), W = [0, 1, 2].map(() => flat(Uint8Array)), C = d.col ? [0, 1, 2].map(() => flat(Uint8Array)) : null, c = new THREE.Color();
  let v = 0, t = 0; o = d.ver.map((nv, p) => {
    const g = { pos: new F(nv * 3), nor: new F(nv * 3), uv: new F(nv * 2), col: C ? new F(nv * 3) : null, si: new Uint16Array(nv * 4), sw: new F(nv * 4), idx: new Uint16Array(d.tri[p] * 3) };
    for (let i = 0; i < nv; i++) {
      const k = v + i; let x = E[0][k] / 127, y = E[1][k] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(a)) * (y < 0 ? -1 : 1); } const l = Math.hypot(x, y, z) || 1;
      g.nor.set([x / l, y / l, z / l], i * 3); for (let q = 0; q < 3; q++) g.pos[i * 3 + q] = X[q][k] / 8192; g.uv[i * 2] = U[0][k] / 4096; g.uv[i * 2 + 1] = U[1][k] / 4096;
      if (C) { c.setRGB(C[0][k] / 255, C[1][k] / 255, C[2][k] / 255, THREE.SRGBColorSpace); g.col.set([c.r, c.g, c.b], i * 3); }
      const w = [W[0][k], W[1][k], W[2][k]]; w.push(63 - w[0] - w[1] - w[2]); for (let q = 0; q < 4; q++) { g.si[i * 4 + q] = J[q][k]; g.sw[i * 4 + q] = w[q] / 63; }
    }
    for (let i = 0; i < g.idx.length; i++) g.idx[i] = I[t + i] - v; v += nv; t += g.idx.length; return g;
  });
  opened.set(d, o); return o;
}

/**
 * 某个角色某一档的几段，格式和 characterGear 的零件一样，多一份 uv。
 * only 部位名 → 要不要；plain：不贴图，用顶点色（老街远处合批、车窗里的半身）
 */
export function skinParts(kind, q, only = () => true, plain = false) {
  if (!hasSkin(kind)) return []; const d = SETS[kind][q];
  return unpack(d).flatMap((g, i) => {
    if (!g.idx.length || !only(SKIN.parts[i])) return []; const key = plain + 'pbr', n = g.pos.length / 3; if (!g[key]) {
      const s = [SKIN.rough[i], 0, 0], pbr = new F(n * 3), lit = new F(n * 3).fill(1); for (let v = 0; v < n; v++) pbr.set(g.uv[v * 2 + 1] < .0445 && !(g.uv[v * 2] > .15 && g.uv[v * 2] < .22) ? [SKIN.wet, 0, 0] : s, v * 3); g[key] = pbr; g.lit = lit;
      let x = 0, y = 0, z = 0; for (let v = 0; v < n * 3; v += 3) { x += g.pos[v]; y += g.pos[v + 1]; z += g.pos[v + 2]; } g.runs = [[0, n, x / n, y / n, z / n]]; }
    return [{ n, id: SKIN.parts[i], pos: g.pos, nor: g.nor, uv: g.uv, col: plain && g.col ? g.col : g.lit, pbr: g[key], si: g.si, sw: g.sw, idx: g.idx, runs: g.runs, region: i }];
  });
}
/** 每条边中间添一个点：背带原来几节粗直条，贴不住圆肩 */
function denser(c) {
  const V = { pos: [...c.pos], nor: [...c.nor], col: [...c.col], pbr: [...c.pbr], si: [...c.si], sw: [...c.sw] }, mids = new Map(), idx = [];
  const mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = mids.get(k); if (i !== undefined) return i; i = V.pos.length / 3; mids.set(k, i); for (const n of ['pos', 'nor', 'col', 'pbr']) for (let q = 0; q < 3; q++) V[n].push((V[n][a * 3 + q] + V[n][b * 3 + q]) / 2); for (const n of ['si', 'sw']) for (let q = 0; q < 4; q++) V[n].push(V[n][a * 4 + q]); return i; };
  for (let t = 0; t < c.idx.length; t += 3) { const [a, b, d] = [c.idx[t], c.idx[t + 1], c.idx[t + 2]], x = mid(a, b), y = mid(b, d), z = mid(d, a); idx.push(a, x, z, x, b, y, z, y, d, x, y, z); }
  const n = V.pos.length / 3; return { ...c, n, pos: new F(V.pos), nor: new F(V.nor), col: new F(V.col), pbr: new F(V.pbr), si: new Uint16Array(V.si), sw: new F(V.sw), idx: new Uint16Array(idx), runs: c.runs && [[0, n, ...c.runs[0].slice(2)]] };
}
/**
 * 背带贴身：从躯干中轴往外找新衣服的表面，背带的点落在表面外一层，权重也照抄那一点的，衣服怎么动它怎么动。
 * 只认躯干，不认袖子。返回新的一份，原件留在缓存里
 */
export function hug(c, kind, q) {
  if (c.idx) c = denser(c);
  const H = SKIN.hug, rest = restOf(kind), top = rest[3][1] - H.drop, tris = [], pos = c.pos.slice(), si = c.si.slice(), sw = c.sw.slice();
  for (const g of skinParts(kind, q, (id) => id === 'vest')) for (let t = 0; t < g.idx.length; t += 3) {
    const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], arm = v.reduce((s, i) => { for (let k = 0; k < 4; k++) if (g.si[i * 4 + k] >= 3 && g.si[i * 4 + k] <= 8) s += g.sw[i * 4 + k]; return s; }, 0); if (arm < H.arm && (g.pos[v[0] * 3 + 1] + g.pos[v[1] * 3 + 1] + g.pos[v[2] * 3 + 1]) / 3 < rest[3][1] + H.collar[kind]) tris.push([g, ...v]);
  }
  const A = new THREE.Vector3(), E1 = A.clone(), E2 = A.clone(), D = A.clone(), O = A.clone(), P = A.clone(), Q = A.clone(), R = A.clone();
  for (let i = 0; i < c.n; i++) {
    P.fromArray(c.pos, i * 3); O.set(P.x * H.axis, Math.min(P.y, top), 0); D.copy(P).sub(O); const near = D.length() + H.near; D.normalize(); let far = 0, hit = null;
    for (const [g, a, b, d] of tris) {
      A.fromArray(g.pos, a * 3); E1.fromArray(g.pos, b * 3).sub(A); E2.fromArray(g.pos, d * 3).sub(A); Q.crossVectors(D, E2); const det = E1.dot(Q); if (Math.abs(det) < 1e-9) continue;
      R.copy(O).sub(A); const u = R.dot(Q) / det; if (u < 0 || u > 1) continue; R.cross(E1); const v = D.dot(R) / det; if (v < 0 || u + v > 1) continue; const t = E2.dot(R) / det; if (t > far && t < near) { far = t; hit = [g, a, b, d, u, v]; }
    }
    if (!hit) continue; const [g, a, b, d, u, v] = hit, out = D.x * c.nor[i * 3] + D.y * c.nor[i * 3 + 1] + D.z * c.nor[i * 3 + 2]; P.copy(O).addScaledVector(D, far + H.gap + H.thick * out).toArray(pos, i * 3);
    const W = new Map(); for (const [n, k] of [[a, 1 - u - v], [b, u], [d, v]]) for (let j = 0; j < 4; j++) if (g.sw[n * 4 + j]) W.set(g.si[n * 4 + j], (W.get(g.si[n * 4 + j]) || 0) + g.sw[n * 4 + j] * k);
    const w = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = w.reduce((s, x) => s + x[1], 0); for (let j = 0; j < 4; j++) { si[i * 4 + j] = w[j]?.[0] || 0; sw[i * 4 + j] = w[j] ? w[j][1] / sum : 0; }
  }
  return { ...c, pos, si, sw };
}
/** 单色的件也要有贴图坐标：全指到那块白 */
export const blank = (n) => { const o = new F(n * 2); for (let i = 0; i < n; i++) { o[i * 2] = WHITE[0]; o[i * 2 + 1] = WHITE[1]; } return o; };

/** 拼成一张蒙皮几何：main 是看得见的，shade 接在末尾当投影替身。mat 给了就带贴图坐标 */
export function assemble(main, shade = [], mat = null) {
  const all = [...main, ...shade], nv = all.reduce((s, c) => s + c.n, 0), ni = all.reduce((s, c) => s + c.idx.length, 0), A = { pos: new F(nv * 3), nor: new F(nv * 3), col: new F(nv * 3), pbr: new F(nv * 3), si: new Uint16Array(nv * 4), sw: new F(nv * 4) }, idx = new Uint16Array(ni), uv = mat && new F(nv * 2); let v = 0, i = 0;
  for (const c of all) { for (const k in A) A[k].set(c[k], v * (k[0] === 's' ? 4 : 3)); uv?.set(c.uv || blank(c.n), v * 2); for (let t = 0; t < c.idx.length; t++) idx[i + t] = c.idx[t] + v; v += c.n; i += c.idx.length; }
  return { ...A, idx, uv, mat, n: main.reduce((s, c) => s + c.idx.length, 0) };
}
export function geometryOf({ pos, nor, col, pbr, si, sw, idx, uv, mat, n }) {
  const g = new THREE.BufferGeometry(), put = (k, a, s) => a && g.setAttribute(k, new THREE.BufferAttribute(a, s));
  put('position', pos, 3); put('normal', nor, 3); put('color', col, 3); put('pbr', pbr, 3); put('skinIndex', si, 4); put('skinWeight', sw, 4); put('uv', uv, 2); g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (idx.length > n) { g.setDrawRange(0, n); g.userData.shade = [n, idx.length - n]; } if (mat) g.userData.mat = mat; return g;
}

// ---------------------------------------------------------------- 图
export const blankSheet = () => { const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.userData.shared = true; return t; };
// 只按原图建一次。预造保安时只领材质，解图等进场名单。几何缓存里也有材质的引用，离场不能换掉纹理对象。
function sheetOf(d) {
  let s = sheets.get(d); if (!s) sheets.set(d, s = { t: blankSheet(), jobs: [] }); return s;
}
// 只有坏图或漏报才会用到这块白底，避免采到全黑。迟到的 load 仍能补上原图。
let paper;
function white() {
  if (!paper) { paper = document.createElement('canvas'); paper.width = paper.height = 1; const g = paper.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); }
  return paper;
}
async function decode(s, d, job, street, retry) {
  if (!street && globalThis.WebGL2RenderingContext && !document.hidden) await new Promise(requestAnimationFrame); // 模拟器没有真画面
  if (s.job !== job) return; // 排队时已经退场，别把刚放掉的图挂回去
  const im = s.im = new Image();
  const ready = new Promise((done) => {
    im.onload = () => {
      if (s.im === im && s.t.image !== im) {
        if (s.t.image) s.t.dispose();
        s.t.image = im; s.t.needsUpdate = true; for (const f of s.jobs.splice(0)) f();
      }
      done();
    };
    im.onerror = done;
  });
  im.src = retry && !d.map.startsWith('data:') ? d.map + '?retry' : d.map; let late; const limit = new Promise((r) => { late = setTimeout(r, SKIN.sheetWait); }); // 网不好、图坏了都别把黑幕拖住，先用白底，图到了再补上
  await Promise.race([limit, im.decode ? im.decode().then(() => { if (im.width) im.onload(); }, () => {}) : ready]); clearTimeout(late);
  if (!street && s.im === im && !s.t.image) { s.t.image = white(); s.t.needsUpdate = true; }
}
// 各处同时来要图也排在同一队里。相同角色、同一份近中景只占一帧。
let tail = Promise.resolve();
/** 游戏只传本场名单。单独点名拍照的画廊不传名单，解开登记过的所有人。 */
export function primeSkins(kinds = Object.keys(SETS), street = false) {
  if (!globalThis.Image) return Promise.resolve();
  const wait = [];
  for (const kind of new Set(kinds)) if (hasSkin(kind)) {
    const { near, game } = SETS[kind];
    for (const d of new Set([near, game])) {
      const s = sheetOf(d); if (!s.job) {
        if (!d.map.startsWith('data:')) new Image().src = d.map;
        // 街坊每帧发起一张。坏图单独重试，不能拖着后面十几人挨个等到超时。
        const start = street && globalThis.WebGL2RenderingContext && !document.hidden ? tail.then(() => new Promise(requestAnimationFrame)) : tail;
        const job = start.then(async () => {
          await decode(s, d, job, street);
          if (street && s.job === job && !s.t.image) {
            await decode(s, d, job, true, true);
            if (s.job === job && !s.t.image) { s.im = s.job = null; keepOld([kind]); }
          }
        });
        s.job = job; tail = street ? start : job;
      }
      wait.push(s.job);
    }
  }
  return Promise.all(wait);
}
/** 图退回压缩数据。下次进来还是同一份材质，解开后由 three 重新上传。 */
export function releaseSkins(kinds) {
  for (const kind of kinds) if (SETS[kind]) for (const d of new Set([SETS[kind].near, SETS[kind].game])) {
    const s = sheets.get(d); if (!s?.job) continue;
    s.t.dispose(); s.t.image = s.im = s.job = null;
  }
}
export const skinOn = { get ready() { return [...sheets.values()].every((s) => !s.job || !!s.im && s.t.image === s.im); } };
/** 一种部位的染法：给 0–255 的原色，返回染好的。只比色相，不比明暗：布褶里的暗红也算红 */
const hue = new THREE.Color(), NAMES = Object.keys(SKIN.dye), BASE = NAMES.map((k) => { const o = SKIN.dye[k], L = Math.hypot(...o); return [o[0] / L, o[1] / L, o[2] / L, L]; });
function dyer(tint) {
  const to = NAMES.map((k) => { if (!tint[k]) return null; const q = hue.set(tint[k]).getHex(); return [q >> 16, q >> 8 & 255, q & 255]; }), out = [0, 0, 0];
  return (r, g, b) => {
    const l = Math.hypot(r, g, b) || 1; let R = 0, G = 0, B = 0, W = 0;
    for (let j = 0; j < 4; j++) { // 深棕和耳窝、皮肤色相接近，再看一眼亮暗
      const o = BASE[j], dark = j === 2 ? l - 170 : j === 1 ? 190 - l : 0, d = (r / l - o[0]) ** 2 + (g / l - o[1]) ** 2 + (b / l - o[2]) ** 2 + (dark > 0 ? (dark / 300) ** 2 : 0), u = 1 / (d * d + 1e-5), e = to[j], s = l / o[3];
      W += u; if (e) { R += e[0] * s * u; G += e[1] * s * u; B += e[2] * s * u; } else { R += r * u; G += g * u; B += b * u; }
    }
    out[0] = Math.min(255, R / W); out[1] = Math.min(255, G / W); out[2] = Math.min(255, B / W); return out;
  };
}
/** 不贴图的那份（老街远处）把顶点色照样染一遍 */
export function dyePart(c, tint) {
  const t = tint?.[c.region]; if (!t) return c; const f = dyer(t), col = c.col.slice(), q = new THREE.Color();
  for (let i = 0; i < col.length; i += 3) { q.setRGB(col[i], col[i + 1], col[i + 2]).convertLinearToSRGB(); const o = f(q.r * 255, q.g * 255, q.b * 255); q.setRGB(o[0] / 255, o[1] / 255, o[2] / 255, THREE.SRGBColorSpace).toArray(col, i); }
  return { ...c, col };
}
const KEEP = 16, sorts = new Map();
/** 分色图：256 格见方，每格记着附近有哪几种原色（1 红 2 奶白 4 深棕 8 耳窝，16 是别动的） */
const sortsOf = (d) => { let o = sorts.get(d); if (!o) sorts.set(d, o = inflateSync(bytes(d.cls))); return o; };
/**
 * 把一张图里的红、奶白、深棕、耳窝四种原色换成别的。tint：{ 部位编号: { red, cream, brown, inner } }，没写的颜色照旧。
 * 两种颜色相接的那一圈是混色，拆成各占几成再分别换，不然红白之间会冒出一道别的颜色
 */
function repaint(im, kind, q, tint) {
  const w = im.width, h = im.height, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = m.width = w; c.height = m.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), p = m.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = SETS[kind][q], parts = unpack(d), map = sortsOf(d), tags = Object.keys(tint).map(Number), from = [...NAMES.map((k) => SKIN.dye[k]), SKIN.keep], n2 = from.map((o) => o[0] ** 2 + o[1] ** 2 + o[2] ** 2), cut = w / 256; p.lineWidth = w / 170; p.lineJoin = 'round';
  const to = tags.map((i) => NAMES.map((k, j) => { if (!tint[i][k]) return from[j]; const x = hue.set(tint[i][k]).getHex(); return [x >> 16, x >> 8 & 255, x & 255]; }).concat([SKIN.keep]));
  tags.forEach((i, k) => { const { uv, idx } = parts[i]; p.fillStyle = p.strokeStyle = `rgb(${(k + 1) * 40},0,0)`; p.beginPath(); for (let t = 0; t < idx.length; t += 3) { for (let j = 0; j < 3; j++) { const v = idx[t + j] * 2; p[j ? 'lineTo' : 'moveTo'](uv[v] * w, uv[v + 1] * h); } p.closePath(); } p.stroke(); p.fill(); });
  const D = g.getImageData(0, 0, w, h), a = D.data, tag = p.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i += 4) {
    const k = Math.round(tag[i] / 40) - 1; if (k < 0 || tag[i + 3] < 200) continue; const px = i >> 2, set = map[(px / w / cut | 0) * 256 + (px % w / cut | 0)]; if (!set || set === KEEP) continue;
    const r = a[i], y = a[i + 1], b = a[i + 2]; let best = 1e9, A = -1, B = -1, u = 0, v = 0; const near = (set & 12) === 12, lum = near ? Math.hypot(r, y, b) : 0, [lo, hi] = SKIN.mixed.light, skip = near ? (lum * 2 > lo + hi ? 2 : 3) : -1; // 深棕和耳窝色相一样，只能看明暗
    for (let j = 0; j < 5; j++) { // 只在这一格有的颜色里找：一种，或者两种按比例混
      if (!(set >> j & 1) || j === skip || (near && !j && lum < lo * .75)) continue; const o = from[j], oc = o[0] * r + o[1] * y + o[2] * b, one = oc / n2[j], e1 = (r - o[0] * one) ** 2 + (y - o[1] * one) ** 2 + (b - o[2] * one) ** 2; if (e1 < best) { best = e1; A = j; B = -1; u = one; }
      for (let l = j + 1; l < 5; l++) { if (!(set >> l & 1) || l === skip) continue; const z = from[l], zc = z[0] * r + z[1] * y + z[2] * b, oz = o[0] * z[0] + o[1] * z[1] + o[2] * z[2], det = n2[j] * n2[l] - oz * oz, s = (oc * n2[l] - zc * oz) / det, t = (zc * n2[j] - oc * oz) / det; if (s <= 0 || t <= 0) continue; const e = (r - s * o[0] - t * z[0]) ** 2 + (y - s * o[1] - t * z[1]) ** 2 + (b - s * o[2] - t * z[2]) ** 2 + SKIN.mixed.bias; if (e < best) { best = e; A = j; B = l; u = s; v = t; } }
    }
    if (near && B < 0 && A > 1 && A < 4) { const f = Math.min(1, Math.max(0, (lum - lo) / (hi - lo))), P = to[k][2], Q = to[k][3]; u = lum * (1 - f) / Math.sqrt(n2[2]); v = lum * f / Math.sqrt(n2[3]); for (let j = 0; j < 3; j++) a[i + j] = P[j] * u + Q[j] * v; continue; }
    if (A < 0 || (A === 4 && B < 0)) continue; const P = to[k][A], Q = B < 0 ? P : to[k][B]; if (B < 0) v = 0; else { const LA = Math.sqrt(n2[A]), LB = Math.sqrt(n2[B]), l = u * LA + v * LB, f = Math.min(1, Math.max(0, (v * LB / l - SKIN.mixed.lean) / (1 - 2 * SKIN.mixed.lean))); u = l * (1 - f) / LA; v = l * f / LB; } a[i] = P[0] * u + Q[0] * v; a[i + 1] = P[1] * u + Q[1] * v; a[i + 2] = P[2] * u + Q[2] * v;
  }
  g.putImageData(D, 0, 0); return c;
}
const KEEP_DYED = 6;
/** 材质：同一角色、同一档、同一套颜色共用一份。tint 见 repaint，null 是原色 */
export function skinMat(kind, q, tint = null) {
  if (!hasSkin(kind)) return toySkin; const set = SETS[kind];
  q = q === 'near' && set.near !== set.game ? 'near' : 'game'; const key = kind + q + (tint ? JSON.stringify(tint) : ''); let m = skins.get(key); if (m) { skins.delete(key); skins.set(key, m); return m; }
  const s = sheetOf(set[q]); let map = s.t;
  if (tint) { map = blankSheet(); /* 不能 clone：那样几套颜色会共用同一张图 */ const go = () => { if (map.image) map.dispose(); map.image = repaint(s.im, kind, q, tint); map.needsUpdate = true; }; if (s.im && s.t.image === s.im) go(); else { map.image = white(); map.needsUpdate = true; s.jobs.push(go); } }
  m = new ToyMaterial({ map }); m.name = 'skin_' + key.slice(0, 12); m.userData.shared = true; m.userData.skin = kind; skins.set(key, m);
  if (tint) { const dyed = [...skins.keys()].filter((k) => k.includes('{')); for (const k of dyed.slice(0, -KEEP_DYED)) { const old = skins.get(k); skins.delete(k); old.map.dispose(); old.dispose(); } } // 换过的颜色只留最近几套。原色的不算在内：人一多，刚染好的那张会当场被挤掉，再来一次又染一张，显存越攒越多
  return m;
}
/** 原图到手就画，没到先记着。换色、拼老街图集都走这里。返回的函数用来撤回 */
export function afterSheet(kind, draw) {
  const s = sheetOf(SETS[kind].game); if (s.t.image && s.t.image !== paper) { draw(); return; }
  s.jobs.push(draw); return () => { const i = s.jobs.indexOf(draw); if (i >= 0) s.jobs.splice(i, 1); };
}

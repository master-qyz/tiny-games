// 正门：每家银行一套玻璃大门（门框、门楣、门扇、「营业中」吊牌）。演出里被面包车撞飞，之后就是墙根的残骸和一地玻璃。
// 几何分三份：完好的（一个网格 + 一个玻璃网格，只在撞门前出现）、会飞的（残破门扇、断门楣、玻璃碴各一个实例化网格）、一直立着的两根门柱。
// 飞行是写死起点和落点的抛物线：慢动作、跳过、掉帧都会停在同一个地方；落点避开家具、货物和通道，玩起来不挡路、没有碰撞。
import * as THREE from 'three';
import { clamp, lerp, makeRng, smooth } from '../core/util.js';
import { Kit, box, cyl, sphere, torus, extrude, starPts, rrect, arcPts, cachedGeo, withDetail } from '../art/kit.js';
import { toyInst, glassMat, textTex, fitText, texMat, canvasTex } from '../art/materials.js';
import { mix } from './looks.js';
import { tr } from '../i18n.js';
import { wreckKeepOut } from './chase/stageArt.js';
import { bayOf } from './plan.js';

const PI = Math.PI, BRASS = '#d9a441';
export const DOOR_H = 2.02; const HEAD = 0.34; // 门扇高、门楣高
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _a = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0), _fr = new THREE.Frustum();

/** 每家的门：frame 门框色，lite 压条色，style 玻璃分格样式，leaf 单扇大致宽度 */
const STYLE = [
  { style: 'two', surf: 'gloss' },     // 信用社：两格玻璃 + 踢脚板
  { style: 'bar', surf: 'gloss' },     // 储蓄行：整块玻璃 + 通长推杆
  { style: 'deco', surf: 'gloss' },    // 珠宝行：放射状装饰条
  { style: 'grid', surf: 'polished' }, // 商业银行：木门九宫格
  { style: 'arch', surf: 'polished' }, // 博物馆：拱形窗
  { style: 'star', surf: 'gloss' },    // 储备库：钢条 + 金星
];

export class FrontDoor {
  constructor(S) {
    this.S = S; this.f = S.grid.front; this.id = S.run.skin; this.t = -1; this.live = false; const tier = S.engine.tier, pal = S.run.place.pal, f = this.f, w = f.w - 0.24;
    this.n = Math.max(2, 2 * Math.round(w / 3.1)); this.lw = w / this.n;
    const id = this.id, frame = id === 5 ? '#b8322a' : id === 2 ? '#7a2438' : id === 3 ? '#8a4e2c' : id === 4 ? '#2f5a40' : pal.wall, lite = id === 0 ? '#fff3d8' : id === 5 ? '#ffc23d' : BRASS; this.C = { frame, lite, deep: mix(frame, '#1a0f0c', 0.42), ...STYLE[id] };
    this.root = new THREE.Group(); this.root.name = 'front'; S.scene.add(this.root); this._whole(); this._wreck(tier); this._shaft(); this.smash();
  }
  // ---------------------------------------------------------------- 造型
  /** 一扇门（原点在门扇中心，面朝 +Z）。broken：玻璃没了，只剩边上几片尖茬 */
  _leaf(k, s, broken) {
    const { frame, lite, deep, style, surf } = this.C, W = this.lw - 0.03, H = DOOR_H, b = 0.115, D = 0.085, y0 = -H / 2, kick = style === 'star' ? 0.62 : style === 'bar' ? 0.2 : 0.44, B = (w, h, d, x, y, z, c = frame, sf = surf, r = 0.014, o) => k.add(box(w, h, d, r), c, sf, { x, y, z, ...o });
    B(b, H, D, -W / 2 + b / 2, 0, 0); B(b, H, D, W / 2 - b / 2, 0, 0); B(W, b, D, 0, H / 2 - b / 2, 0); B(W, kick, D, 0, y0 + kick / 2, 0); if (kick > 0.3) for (const z of [1, -1]) B(W - 0.24, kick - 0.17, 0.02, 0, y0 + kick / 2, z * (D / 2 + 0.004), deep, surf, 0.006);
    const g0 = y0 + kick, g1 = H / 2 - b, gh = g1 - g0, gm = (g0 + g1) / 2, gw = W - b * 2;
    if (style === 'two') B(gw, 0.07, D * 0.9, 0, g0 + gh * 0.36, 0, lite); if (style === 'grid') { for (const i of [1, 2]) B(gw, 0.045, D * 0.8, 0, g0 + (gh * i) / 3, 0, frame); if (!broken) B(0.045, gh, D * 0.8, 0, gm, 0, frame); }
    if (style === 'deco' && !broken) for (const a of [-0.62, -0.31, 0, 0.31, 0.62]) B(0.03, gh * 0.72, 0.04, Math.sin(a) * gh * 0.36, g0 + 0.02 + Math.cos(a) * gh * 0.36, 0, lite, 'brass', 0.006, { rz: -a }); if (style === 'deco') k.add(cyl(0.16, 0.16, 0.06, 18, 0.01), lite, 'brass', { y: g0 + 0.02, rx: PI / 2 });
    if (style === 'arch') { const R = gw / 2, n = 7; for (let i = 0; i < n; i++) for (const m of [1, -1]) { const a = ((i + 0.5) / n) * (PI / 2), x = Math.cos(a) * R, y = g1 - R + Math.sin(a) * R; B(R - x + 0.03, (R / n) * 1.7, D * 0.8, m * (x + (R - x) / 2), y, 0, frame, surf, 0.004); } if (!broken) { B(0.04, gh - 0.02, D * 0.7, 0, gm, 0, lite, 'brass'); B(gw, 0.04, D * 0.7, 0, g1 - R, 0, lite, 'brass'); } }
    if (style === 'star') { const m = Math.max(3, Math.round(gw / 0.24)); for (let i = 1; i < m; i++) if (!broken || i & 1) k.add(cyl(0.021, 0.021, gh, 8, 0), lite, 'brass', { x: -gw / 2 + (gw * i) / m, y: gm, rz: broken ? (i - m / 2) * 0.09 : 0 }); for (const z of [1, -1]) k.add(extrude(starPts(0.17, 0.075), 0.03, 0.008), lite, 'gold', { y: y0 + kick / 2, z: z * (D / 2 + 0.018) }); }
    // 推手：竖杆装在开合那一侧；「推」字铜牌
    const hx = s * (W / 2 - b / 2); for (const z of [1, -1]) { if (style === 'bar') { B(gw + 0.05, 0.055, 0.04, 0, g0 + gh * 0.42, z * 0.1, BRASS, 'brass', 0.015); for (const x of [1, -1]) B(0.04, 0.05, 0.07, x * gw * 0.46, g0 + gh * 0.42, z * 0.06, BRASS, 'brass', 0.006); } else { k.add(cyl(0.026, 0.026, 0.62, 10, 0.01), BRASS, 'brass', { x: hx, y: 0.04, z: z * 0.115 }); for (const y of [0.26, -0.18]) B(0.045, 0.045, 0.08, hx, y, z * 0.075, BRASS, 'brass', 0.006); } }
    if (broken) { const r = makeRng(17 + s); for (let i = 0; i < 9; i++) { const side = i % 3, L = 0.12 + r() * 0.24, w2 = 0.1 + r() * 0.16, u = r() - 0.5, x = side === 0 ? u * gw : (side === 1 ? 1 : -1) * gw / 2, y = side === 0 ? g0 : gm + u * gh * 0.8, rz = side === 0 ? 0 : side === 1 ? PI / 2 : -PI / 2; k.add(extrude([[-w2, 0], [w2, 0], [(r() - 0.5) * w2, L]], 0.014, 0), '#bfe6e0', 'glassy', { x, y, rz }); } }
  }
  /** 门楣一节：和门扇同宽 */
  _head(k, broken) { const { frame, lite, deep, surf } = this.C, W = this.lw; k.add(box(W, HEAD, 0.24, 0.02), frame, surf, {}); k.add(box(W, 0.05, 0.3, 0.012), lite, 'brass', { y: HEAD / 2 }); k.add(box(W, 0.035, 0.27, 0.01), lite, 'brass', { y: -HEAD / 2 + 0.01 }); for (const z of [1, -1]) { k.add(box(W - 0.14, HEAD - 0.16, 0.02, 0.006), deep, surf, { z: z * 0.122 }); for (let i = 0; i < 3; i++) k.add(sphere(0.036, 8, 6), '#ffe2a0', broken ? 'gloss' : 'warm', { x: (i - 1) * W * 0.3, z: z * 0.136, ao: 0 }); } }
  /** 门楣上的银行徽记 */
  _badge(k) { k.add(extrude([[-0.62, 0], [0.62, 0], ...arcPts(0, 0, 0.56, 0.0, PI, 14)], 0.14, 0.02), this.C.frame, 'gloss', {}); k.add(torus(0.55, 0.035, 8, 26, PI), BRASS, 'brass', {}); for (const z of [1, -1]) k.add(extrude(starPts(0.27, 0.12), 0.03, 0.01), '#ffc23d', 'gold', { y: 0.26, z: z * 0.085 }); }
  /** 撞门前：静止不动，全部并成一个网格。skip 里的那几扇空着（演出另做一扇会动的） */
  _whole(skip = [], bare = false) {
    const f = this.f, k = new Kit({ ao: 0.16 }), g = new THREE.Group(), x0 = f.x - (this.lw * this.n) / 2; const pane = [];
    for (let i = 0; i < this.n; i++) { const x = x0 + (i + 0.5) * this.lw, s = i & 1 ? -1 : 1; if (!skip.includes(i)) { k.at({ x, y: DOOR_H / 2 + 0.02, z: f.z }, () => this._leaf(k, s, false)); pane.push(x); } if (!bare || !skip.includes(i)) k.at({ x, y: DOOR_H + 0.04 + HEAD / 2, z: f.z }, () => this._head(k, false)); }
    // 门楣上的银行徽记：一颗大金星托着半圆，从里从外都看得到
    if (!bare) k.at({ x: f.x, y: DOOR_H + HEAD + 0.06, z: f.z }, () => this._badge(k));
    const m = k.mesh(); g.add(m); const gg = []; for (const x of pane) gg.push(x); const P = new THREE.PlaneGeometry(this.lw - 0.2, DOOR_H - 0.3), pos = [], nor = [], idx = [], pp = P.attributes.position; for (const x of pane) { const o = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(pp.getX(i) + x, pp.getY(i) + DOOR_H / 2 + 0.12, f.z); nor.push(0, 0, 1); } idx.push(o, o + 2, o + 1, o + 2, o + 3, o + 1); } P.dispose();
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setIndex(idx); const gl = new THREE.Mesh(G, glassMat); gl.renderOrder = 3; g.add(gl); this.whole = g; this.root.add(g); if (this.posts) return;
    // 门柱：一直都在，贴着墙端，玩家擦不到
    const p = new Kit(), { frame, lite } = this.C; for (const s of [-1, 1]) { const x = f.x + s * (f.w / 2 - 0.06); p.add(box(0.13, DOOR_H + 0.06, 0.26, 0.02), frame, 'gloss', { x, y: DOOR_H / 2 + 0.03, z: f.z, rz: 0 }); p.add(box(0.16, 0.12, 0.3, 0.02), lite, 'brass', { x, y: 0.06, z: f.z }); for (const y of [0.35, 1.05, 1.75]) p.add(box(0.05, 0.13, 0.06, 0.008), BRASS, 'brass', { x: x - s * 0.07, y, z: f.z + 0.09 }); } const pm = p.mesh(); this.root.add(pm); this.posts = pm;
  }
  // ---------------------------------------------------------------- 演出要的活动门扇（heist/breakin/acts.js 用，演完整组拆掉）
  /** 第 i 扇门的中心在哪 */
  leafX(i) { return this.f.x - (this.lw * this.n) / 2 + (i + 0.5) * this.lw; }
  /** 整排门重做一遍，空出 skip 那几扇。bare：这几扇头上的门楣和徽记也不做，另拿 crown 顶着 */
  without(skip, bare = false) { const w = this.whole; w.removeFromParent(); for (const o of w.children) o.geometry.dispose(); this._whole(skip, bare); }
  /** n 扇门拼成一组：1 扇是单独一扇（原点在下沿正中），多扇绕着中间那根轴站成一圈（旋转门）。两次绘制 */
  loose(n = 1) {
    const k = new Kit({ ao: 0.16 }), g = new THREE.Group(), W = n > 1 ? Math.min(this.lw, 1.35) : this.lw, off = n > 1 ? W / 2 + 0.05 : 0, P = new Kit({ ao: 0 }), was = this.lw; this.lw = W; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; k.at({ ry: a }, () => k.at({ x: off, y: DOOR_H / 2 + 0.02 }, () => this._leaf(k, 1, false))); P.at({ ry: a }, () => P.add(new THREE.PlaneGeometry(W - 0.2, DOOR_H - 0.3), '#ffffff', 'satin', { x: off, y: DOOR_H / 2 + 0.12 })); } this.lw = was;
    if (n > 1) { k.add(cyl(0.07, 0.07, DOOR_H + 0.1, 14, 0.01), this.C.lite, 'brass', { y: DOOR_H / 2 + 0.05 }); k.add(cyl(W + 0.1, W + 0.1, 0.09, 30, 0.02), this.C.frame, 'gloss', { y: DOOR_H + 0.1 }); } const a = k.mesh(), b = P.mesh({ material: glassMat, cast: false, receive: false }); b.renderOrder = 3; a.userData.solo = true; g.add(a, b); return g;
  }
  /** skip 那几扇头上的门楣连徽记，单独一件（原点在它们正中的地上）：旋转门起飞时顶着走 */
  crown(skip) { const k = new Kit({ ao: 0.16 }), g = new THREE.Group(), x0 = skip.reduce((a, i) => a + this.leafX(i), 0) / skip.length; for (const i of skip) k.at({ x: this.leafX(i) - x0, y: DOOR_H + 0.04 + HEAD / 2 }, () => this._head(k, false)); k.at({ y: DOOR_H + HEAD + 0.06 }, () => this._badge(k)); const m = k.mesh(); m.userData.solo = true; g.add(m); return g; }
  /** 整排门连门楣一起往大厅里倒：a 弧度 */
  tilt(a) { const w = this.whole, z = this.f.z; w.rotation.x = a; w.position.set(0, Math.sin(a) * z, z - Math.cos(a) * z); if (a >= 0.02) this.board.visible = false; }

  // ---------------------------------------------------------------- 残骸
  _wreck(tier) {
    const id = this.id, r = makeRng(id * 91 + 5), n = this.n, f = this.f, x0 = f.x - (this.lw * n) / 2, key = `fd${id}_${this.lw.toFixed(3)}${tier < 2 ? 's' : ''}`, lean = (fn) => (k) => (tier < 2 ? withDetail({ e: 0.01, k: 1, lite: 1 }, () => fn(k)) : fn(k)); // 中低档：躺在墙边的残骸不做倒角
    const dent = (g, a, c, w) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, P.getZ(i) + a * Math.exp(-(((x - c[0]) / w) ** 2) - ((y - c[1]) / w) ** 2)); } return g; }; // 中间凹进去一块：被车尾顶的
    const leaf = cachedGeo(key + 'l', lean((k) => { this._leaf(k, 1, true); return dent(k.geometry(), 0.24, [0.05, -0.1], 0.5); })), head = cachedGeo(key + 'h', lean((k) => { this._head(k, true); return dent(k.geometry(), 0.1, [this.lw * 0.2, 0], 0.35); })), chip = cachedGeo('fd_chip', (k) => { k.add(extrude([[-0.5, -0.26], [0.12, -0.42], [0.5, -0.04], [0.2, 0.4], [-0.32, 0.24]], 0.07, 0), '#cdeee8', 'glassy', { ao: 0 }); });
    const inst = (g, c, cast = true) => { const m = new THREE.InstancedMesh(g, toyInst, c); m.frustumCulled = false; m.castShadow = cast && tier > 0; m.receiveShadow = true; m.visible = false; this.root.add(m); return m; };
    this.leaves = inst(leaf, n); this.heads = inst(head, n); this.nc = [26, 40, 64, 84][tier]; this.chips = inst(chip, this.nc, false);
    // 吊牌：两面都写着「营业中」，撞飞后躺在门口
    const B = (this.board = new THREE.Group()), k = new Kit(); k.add(extrude(rrect(0.98, 0.42, 0.07), 0.05, 0.012), '#fff3d8', 'satin', {}); k.add(extrude(rrect(0.9, 0.34, 0.05), 0.056, 0.004), '#d8391f', 'satin', {}); k.both((q, s) => q.add(torus(0.03, 0.009, 6, 12), BRASS, 'brass', { x: s * 0.36, y: 0.235 })); B.add(k.mesh());
    const tm = texMat('fd_open', () => textTex(384, 140, (c, W, H) => fitText(c, tr('营业中', 'OPEN'), W / 2, H / 2 + 5, W * 0.9, 118, { color: '#fff6e0', spacing: 8 })), { transparent: true, polygonOffset: true }), tg = cachedGeo('fd_openq', () => new THREE.PlaneGeometry(0.86, 0.31)); for (const s of [1, -1]) { const q = new THREE.Mesh(tg, tm); q.position.z = s * 0.031; q.rotation.y = s > 0 ? 0 : PI; B.add(q); } this.root.add(B);
    // —— 起点与落点
    const S = this.S, G = S.grid, inz = f.z + 0.35, ban = [], used = [], busy = [...S.items.loose, ...S.level.shelves, ...S.level.boxes, ...S.level.cases, ...S.level.arts, ...S.heavy.list, ...S.level.statues], folk = [...S.level.map.people.map((p) => ({ x: G.X(p.hide[0]), z: G.Z(p.hide[1]) })), ...S.crew.list.map((w) => w.home)]; // 残骸也别压在蹲着的人、等在车旁的队员身上
    const keep = wreckKeepOut(G), away = keep.length ? (keep[0][0] < f.x ? 1 : -1) : 0; ban.push(...keep); // 残骸让开侧窗、脚印和卷闸落下的地方；没处放的扔到院子里离侧窗远的那一头
    const bay = bayOf(G, S.level.map); if (bay) ban.push([bay.x - bay.w / 2, bay.z - bay.l / 2, bay.x + bay.w / 2, bay.z + bay.l / 2]); // 押运车位也得空着
    const clear = (x, z, w, d, yard, pile) => { const a = [x - w / 2, z - d / 2, x + w / 2, z + d / 2], hit = (b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; for (const s of G.solids) if (hit([s.x0 + 0.02, s.z0 + 0.02, s.x1 - 0.02, s.z1 - 0.02])) return false; if (ban.some(hit) || (!pile && used.some(hit)) || busy.some((o) => Math.abs(o.x - x) < w / 2 + 0.7 && Math.abs(o.z - z) < d / 2 + 0.7) || folk.some((o) => Math.abs(o.x - x) < w / 2 + 0.4 && Math.abs(o.z - z) < d / 2 + 0.4)) return false; if ((G.floorAt(x, z) === ',') !== yard || !G.floorAt(x, z).trim() || G.floorAt(x, z) === '#') return false; used.push(a); return true; };
    const W = this.lw, H = DOOR_H, a = 0.27, spots = (s) => { const e = s < 0 ? f.x0 : f.x1, L = []; for (const o of [0.75, 2.2, 3.8]) L.push(['lean', e + s * (o + W / 2 - 0.4), inz + 0.38, W, 0.72]); for (const [o, z] of [[1.3, 1.5], [2.9, 1.7], [0.2, 1.4], [4.6, 1.5]]) L.push(['flat', e + s * (o + W / 2 - 0.5), inz + z, W + 0.1, H * 0.8]); for (const z of [1.9, 4.2]) for (let o = 1; o < 24; o += 0.9) L.push(['yard', e + s * (o + W / 2 - 0.4), f.z - z, W, H]); return L; }; // 院子两排，从门口往外一格格找空地
    const pick = (s, kinds, w, d) => { for (const q of [s, -s]) for (const [k, x, z, ww, dd] of spots(q)) if (kinds.includes(k) && clear(x, z, w ?? ww, d ?? dd, k === 'yard')) return [k, x, z, q]; const heap = [s, -s].flatMap((q) => spots(q).filter((o) => o[0] === 'yard' && clear(o[1], o[2], w ?? o[3], d ?? o[4], true, true)).map((o) => ['yard', o[1] + (r() - 0.5) * 0.3, o[2], q, 0.05 * (1 + this.body.length % 5)])); if (heap.length) return heap[Math.floor(r() * heap.length)]; /* 地方不够：残骸互相叠着堆，该让开的还是让开 */ if (away) return ['yard', (away > 0 ? f.x1 : f.x0) + away * (1.5 + r() * 2.8), f.z - 1.9 - r() * 2.6, away]; return ['yard', (s < 0 ? f.x0 : f.x1) + s * (1.2 + r()), f.z - 2 - r() * 0.8, s]; };
    this.body = []; const add = (mesh, i, x, y, z, to, rot, o) => this.body.push({ mesh, i, a: new THREE.Vector3(x, y, z), b: to, q: new THREE.Quaternion().setFromEuler(rot), ...o });
    for (let j = 0; j < n; j++) { // 从中间往两边分配：中间两扇飞得最远
      const i = n / 2 + (j & 1 ? -(j + 1) / 2 : j / 2), x = x0 + (i + 0.5) * W, s = i < n / 2 ? -1 : 1, mid = j < 2, [k, px, pz, sd, up = 0] = pick(s, mid ? ['lean', 'flat', 'yard'] : ['flat', 'lean', 'yard']), yw = (r() - 0.5) * 0.2;
      const rot = k === 'lean' ? new THREE.Euler(-a, yw * 0.5, sd * (0.03 + r() * 0.05), 'YXZ') : new THREE.Euler(-PI / 2 + 0.02, yw + sd * 0.5 * r(), 0, 'YXZ'), to = k === 'lean' ? new THREE.Vector3(px, Math.cos(a) * (H / 2) + 0.03, inz + Math.sin(a) * (H / 2) + 0.1) : new THREE.Vector3(px, 0.07 + up, pz);
      add(this.leaves, i, x, H / 2 + 0.02, f.z, to, rot, { cam: mid ? s : 0, del: mid ? 0 : 0.03 + 0.03 * (j >> 1), dur: mid ? 0.62 : 0.72 + r() * 0.14, up: mid ? 0.5 : 0.9 + r() * 0.7, ax: new THREE.Vector3(1, (r() - 0.5) * 0.8, s * (0.3 + r() * 0.5)).normalize(), sp: mid ? 1.15 : k === 'lean' ? 1 : 1.25, snd: 1 });
      const [k2, hx, hz, , hu = 0] = pick(-s, ['flat', 'yard'], W, 0.5); add(this.heads, i, x, H + 0.04 + HEAD / 2, f.z, new THREE.Vector3(hx, (k2 === 'yard' ? 0.13 : 0.12) + hu, hz), new THREE.Euler(-PI / 2, (r() - 0.5) * 0.9, 0, 'YXZ'), { cam: 0, del: 0.02 + r() * 0.05, dur: 0.8 + r() * 0.25, up: 1.6 + r() * 1.1, ax: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), sp: 1 + (r() < 0.5 ? 1 : 0) });
    }
    const [, bx, bz] = pick(1, ['flat'], 1.1, 0.8); this.body.push({ obj: B, a: new THREE.Vector3(f.x, 1.62, f.z + 0.16), b: new THREE.Vector3(clamp(bx, f.x0 + 0.6, f.x1 + 1.2), 0.035, Math.min(bz, f.z + 2.4)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0.32, 0, 'YXZ')), cam: 0, del: 0, dur: 1.15, up: 2.4, ax: new THREE.Vector3(1, 0.3, 0.1).normalize(), sp: 3 });
    // 玻璃碴：大片往里泼，落在门口一片扇形里
    this.chip = Array.from({ length: this.nc }, (_, i) => { const x = f.x + (r() - 0.5) * (f.w - 0.5), y = 0.5 + r() * 1.4, u = r(), far = 0.3 + u * u * 5.2, tx = f.x + (x - f.x) * (1 + u * 0.7) + (r() - 0.5) * 1.6; let tz = f.z + far; if (i % 5 === 0) tz = f.z - 0.4 - r() * 1.6; return { x, y, tx: clamp(tx, f.x0 - (far > 1 ? 1.4 : 0), f.x1 + (far > 1 ? 1.4 : 0)), tz, s: 0.1 + r() ** 2 * 0.2, up: 0.4 + r() * 1.6, dur: 0.45 + u * 0.55, yaw: r() * 6.28, spin: 6 + r() * 16, ax: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), del: r() * 0.05, bad: false }; });
    for (const c of this.chip) for (const s of G.solids) if (c.tx > s.x0 - 0.1 && c.tx < s.x1 + 0.1 && c.tz > s.z0 - 0.1 && c.tz < s.z1 + 0.1) { c.bad = true; break; } // 会掉进家具里的，落地时收掉
  }
  // ---------------------------------------------------------------- 破门时涌进来的天光
  _shaft() {
    const tex = cachedShaft(), f = this.f, pos = [], uv = [], idx = [], n = 5; // 几片从门楣斜着拉到大厅地面的光幕
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, x = f.x + u * f.w * 0.92, w = (f.w / n) * 0.62, o = pos.length / 3, L = 5.4 + (i & 1) * 1.6; for (const [sx, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x + sx * w * (0.5 + t * 0.55) + u * t * 3.2, 2.45 * (1 - t) + 0.05, f.z + 0.1 + t * L); uv.push((sx + 1) / 2, 1 - t); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const c = this.S.dark ? '#8fb0ff' : '#ffe0a8';
    this.shaft = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); this.shaft.renderOrder = 6; this.shaft.visible = false; this.root.add(this.shaft);
  }

  // ---------------------------------------------------------------- 状态
  /** 关着门，准备开演 */
  close() { this.t = -1; this.live = false; this.bed = null; this.whole.visible = true; this.leaves.visible = this.heads.visible = this.chips.visible = false; this.shaft.visible = false; this.board.position.set(this.f.x, 1.62, this.f.z + 0.16); this.board.quaternion.identity(); }
  /** 残骸躺稳以后记下它占的长条（放宽 1.5m 留给影子和镜头移动）：不在画面里就整堆不画。横着散了二十米，包围球太大，得用盒子 */
  _still(on) { this.bed = null; if (!on) return; const B = (this.bed = new THREE.Box3()); for (const m of [this.leaves, this.heads, this.chips]) { m.computeBoundingBox(); B.union(m.boundingBox); } B.expandByScalar(1.5); }
  /** 撞开。cam：镜头位置，中间两扇朝它飞。keep：这一扇先不见（演出里还单独立着） */
  blast(cam, keep = -1) { this.keep = keep; this.whole.visible = false; this.leaves.visible = this.heads.visible = this.chips.visible = true; this.t = 0; this.live = true; this._still(false); this.eye = cam; this.shaft.visible = true; for (const b of this.body) b.hit = false; this._pose(0); }
  /** 直接摆成最后的样子（跳过、调试、断线重进） */
  smash() { this.keep = -1; this.board.visible = true; this.whole.visible = false; this.leaves.visible = this.heads.visible = this.chips.visible = true; this.t = 9; this.live = false; this.shaft.visible = false; this._pose(9); this._still(true); }

  /** 不撞坏地打开（特殊地点进场用）：0 关着 → 1 整排门降进地里。门扇并成了一个网格，拆开来转要多一倍绘制 */
  open(k) {
    this.live = false; this.bed = null; this.leaves.visible = this.heads.visible = this.chips.visible = this.shaft.visible = false; const w = this.whole; w.visible = k < 0.999; k = smooth(clamp(k, 0, 1)); w.position.y = -k * (DOOR_H + HEAD + 0.75); this.board.visible = k < 0.02;
  }
  /** 门还关着时，车越来越近，门扇跟着发抖 */
  rattle(k, t) { this.whole.position.x = Math.sin(t * 91) * 0.012 * k; this.whole.position.z = Math.sin(t * 73) * 0.016 * k; this.board.rotation.z = Math.sin(t * 17) * 0.12 * k; }

  _pose(t) {
    const f = this.f, E = this.eye;
    for (const b of this.body) {
      const u = clamp((t - b.del) / b.dur, 0, 1), k = 1 - (1 - u) ** 1.35; let gone = false;
      if (b.cam && E && t < 3) { // 迎着镜头翻过来，擦着镜头两侧飞出画面，再出现时已经躺在墙根
        const g = clamp((t - b.del) / 0.5, 0, 1.5); if (g < 1.4) { const x = E.x + b.cam * (0.95 + this.lw * 0.42), y = E.y + 0.15, z = E.z + 0.4; _p.set(lerp(b.a.x, x, g), lerp(b.a.y, y, g) + Math.sin(Math.min(1, g) * PI) * 0.35, lerp(b.a.z, z, g)); _q.setFromAxisAngle(b.ax, g * 5.2); this._put(b, _p, _q); continue; }
      }
      if (u >= 1) { const j = Math.max(0, t - b.del - b.dur), w = b.cam ? 0 : Math.exp(-j * 7) * Math.sin(j * 34) * 0.09; _p.copy(b.b); _p.y += Math.abs(w) * 0.8; _q.copy(b.q); if (Math.abs(w) > 1e-3) _q.multiply(_q2.setFromAxisAngle(b.ax, w)); }
      else { _p.lerpVectors(b.a, b.b, k); _p.y = lerp(b.a.y, b.b.y, u * u) + b.up * 4 * u * (1 - u) * (1 - u * 0.4); _q.identity().slerp(b.q, smooth(u)); _q2.setFromAxisAngle(b.ax, b.sp * 2 * PI * k); _q.multiply(_q2); }
      if (b.mesh === this.leaves && b.i === this.keep) b.mesh.setMatrixAt(b.i, _m.compose(_p, _q, ZERO)); else this._put(b, _p, _q);
    }
    for (let i = 0; i < this.nc; i++) { const c = this.chip[i], u = clamp((t - c.del) / c.dur, 0, 1), k = 1 - (1 - u) ** 1.2; _p.set(lerp(c.x, c.tx, k), lerp(c.y, 0.018, u * u) + c.up * 4 * u * (1 - u) * 0.5, lerp(f.z, c.tz, k)); if (u >= 1) _q.setFromEuler(_e.set(-PI / 2, 0, c.yaw, 'XYZ')); else _q.setFromAxisAngle(c.ax, c.yaw + c.spin * t); _m.compose(_p, _q, u >= 1 && c.bad ? ZERO : _s.setScalar(c.s)); this.chips.setMatrixAt(i, _m); }
    this.leaves.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = this.chips.instanceMatrix.needsUpdate = true;
  }
  _put(b, p, q) { if (b.obj) { b.obj.position.copy(p); b.obj.quaternion.copy(q); } else b.mesh.setMatrixAt(b.i, _m.compose(p, q, ONE)); }
  update(dt) {
    if (!this.live) { if (this.bed) { const c = this.S.camera; this.leaves.visible = this.heads.visible = this.chips.visible = _fr.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).intersectsBox(this.bed); } return; }
    this.t += dt; const t = this.t; this._pose(t); const S = this.S;
    for (const b of this.body) if (!b.hit && t > b.del + b.dur) { b.hit = true; if (b.snd || b.obj) { S.audio.play(b.obj ? 'stamp' : 'clank', { vol: 0.35 + (b.snd ? 0.15 : 0), rate: 0.85 + (b.i || 0) * 0.07 }); if (!b.cam) S.fx.emit('dust', _a.set(b.b.x, 0.12, b.b.z), 4, { speed: 1.6, up: 0.6, size: 0.3 }); } }
    const m = this.shaft.material; m.opacity = 0.62 * Math.min(1, t * 9) * Math.exp(-t * 0.85); if (t > 2.4) { this.live = false; this.shaft.visible = false; this._pose(9); this._still(true); }
  }
}
let _shaft = null;
/** 光幕贴图：顶上亮、往下散、左右虚 */
const cachedShaft = () => { if (_shaft) return _shaft; _shaft = canvasTex(64, 128, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - y / (h - 1), u = Math.abs(x - 31.5) / 32, a = clamp((1 - u) / 0.55, 0, 1), i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * a * a * (3 - 2 * a) * v ** 1.4 * Math.min(1, (1 - v) * 14); im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }); _shaft.userData.shared = true; return _shaft; };


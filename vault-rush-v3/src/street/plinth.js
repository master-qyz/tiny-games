// 广场中间的猫座：三级圆石阶，空着时插块木牌，纸箱猫、真金猫坐在上面。猫的样子在 art/goldcat.js，这里管摆在哪、什么时候招手、怎么绞上来。
// 坐标都是老街的世界坐标；基座自己是一块（id 'plinth'），两只猫各是一张网格。
import { cachedGeo } from '../art/kit.js';
import { PLINTH_SHADE } from '../data/tune/street.js';
import { beckon, goldCat, paperCat } from '../art/goldcat.js';
import { clamp, easeInOut, lerp } from '../core/util.js';
import { FIXED } from '../data/town.js';
import { Chunk, Grp } from './chunk.js';
import { THREE, L, LY, PI, H, WOOD, WOOD2, cyl, deform, lathe, box, ring, soft, sphere, taper, text, tinted, torus } from './kit.js';

// 广场上的金猫只投大轮廓。共用本体骨架，招手、起吊时影子也跟着走。
function streetGold() {
  const cat = goldCat(), m = cat.mesh, geo = cachedGeo('street_gold_shadow', (k) => {
    for (const [name, x, y, z, sx, sy, sz] of PLINTH_SHADE) k.add(sphere(1, 9, 6), '#ffffff', 'matte', { x, y, z, sx, sy, sz, bone: m.skeleton.bones.indexOf(cat.bones[name]) });
  });
  const shade = new THREE.SkinnedMesh(geo, m.material); shade.bind(m.skeleton, m.bindMatrix); shade.boundingSphere = m.boundingSphere; shade.layers.set(1);
  shade.matrixAutoUpdate = m.castShadow = false; shade.castShadow = true; cat.root.add(shade); return cat;
}

const [CX, CZ] = FIXED.cat.at;
/** 三级石阶 [半径, 顶面高]，从下往上 */
export const STEPS = [[2.78, .54], [2.37, 1.08], [1.96, 1.62]];
export const TOP = STEPS[2][1];
/** 真猫回来以后，纸箱猫挪到石阶底下最前面；空心的纪念品猫摆在石阶边上 */
export const BOX_AT = [1.25, 3.2, -.12], FAKE_AT = [4.72, .95, .5], ASIDE_AT = [6.1, .5, .75]; // ASIDE_AT：竹吊架还立着的时候，纸箱猫原来那块地被它占着，先站东边
/** 吊上去那一路：吊臂的转轴 [x, z]，拖板上立起来的那一点、猫座，离转轴多远、在哪个方向；LIE 躺在拖板上的样子 [高, 往车头挪多少, 仰多少] */
export const AXIS = [.25, 2.85], DECK = [2.9, 5.5]; const arc = (x, z) => [Math.hypot(x - AXIS[0], z - AXIS[1]), Math.atan2(z - AXIS[1], x - AXIS[0])], [R0, A0] = arc(...DECK), [R1, A1] = arc(CX, CZ), LIE = [2.27, 1.8, -1.9], BED = .58, HANG = 2.55;
const part = (u, a, b) => easeInOut(clamp((u - a) / (b - a), 0, 1));
/** 踩在石阶上的人该站多高；不在石阶上是 0 */
export function stepY(x, z) { const r = Math.hypot(x - CX, z - CZ); for (let i = 2; i >= 0; i--) if (r < STEPS[i][0]) return STEPS[i][1]; return 0; }

/** 石阶（初稿）：原点在圆心地面 */
export function stepsGeo(c) {
  if (tinted(c, 'plinth', { cast: true }, [(r, g, b, q) => q > 0.8, '#dcc9a4', .82, LY.stucco])) { // GPT 的石阶：灯座在模型里，灯泡和白印子这里补
    for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; c.add(sphere(.075, 7, 5), k & 1 ? '#ffe2a0' : '#ffc860', [.6, 0, 2.2], { x: Math.sin(a) * 2.525, z: Math.cos(a) * 2.525, y: .6, ao: 0, cast: false }); } c.add(ring(1.5, 1.34, .012, 40, 0), '#f3e9d2', 'matte', { y: TOP + .006, d: 0, ao: 0, cast: false }); return;
  }
  const A = ['#b9a98e', '#c6b698', '#d3c3a2']; STEPS.forEach(([r, y], i) => {
    const y0 = i ? STEPS[i - 1][1] : 0; c.add(lathe([[r - .05, y0], [r - .05, y - .13], [r + .03, y - .1], [r + .03, y - .02], [r - .02, y], [0, y]], 40, 0), A[i], 'matte', { d: LY.stucco, ao: .5, cast: true });
    const n = 14 - i * 2; for (let k = 0; k < n; k++) { const a = ((k + i * .5) / n) * PI * 2; c.add(box(.025, y - y0 - .15, .02, 0), '#8f8068', 'matte', { x: Math.sin(a) * (r - .048), z: Math.cos(a) * (r - .048), y: (y + y0) / 2 - .07, ry: a, d: 0, ao: 0, cast: false }); } // 石头缝
  });
  for (let k = 0; k < 16; k++) { const a = ((k + .5) / 16) * PI * 2; c.add(sphere(.055, 6, 4), k & 1 ? '#ffe2a0' : '#ffc860', [.6, 0, 2.2], { x: Math.sin(a) * 2.6, z: Math.cos(a) * 2.6, y: .58, ao: 0, cast: false }); } // 第一级上一圈小灯
  c.add(ring(1.5, 1.34, .012, 40, 0), '#efe3c8', 'matte', { y: TOP + .004, d: 0, ao: 0, cast: false }); for (const s of [1, -1]) c.add(cyl(.24, .24, .012, 14, 0), '#efe3c8', 'matte', { x: s * .55, z: .85, y: TOP + .004, d: 0, ao: 0, cast: false }); // 金猫坐了好多年，留下一圈白印子
}
/** 空基座上插的木牌：猫呢？ */
export function askGeo(c) {
  const t = L('猫呢？', "WHERE'S THE CAT?"); for (const s of [1, -1]) c.add(box(.07, 1.05, .06, 0), WOOD, 'satin', { x: s * .46, y: .52, z: -.04, d: LY.wood }); c.add(cyl(.62, .56, .1, 16, .02), '#a9987c', 'matte', { y: .05, d: LY.stucco });
  c.add(box(1.5, .78, .07, .02), WOOD2, 'satin', { y: 1.12, d: LY.wood }); c.face('ask', 1.42, .7, (g, w, h) => { g.fillStyle = '#e8c890'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,50,24,.18)'; for (let k = .12; k < h; k += .15) g.fillRect(0, k, w, .012); text(g, t, w / 2, h / 2 + .01, w - .16, h * .62, '#a8301c', { stroke: '#a8301c', sw: .012 }); }, { y: 1.12, z: .038 }, 0, 1.6);
}
/** 铃铛晃一下来回要碰好几次，只出头一声，隔 gap 秒才再响；真猫到家以后一直在招，三次里只响一次，别的那两次闷着 skip 秒 */
const BELL = { gap: 2.2, skip: 2.8 };
/** 空心纪念品猫：高 1.6 米，举着手。没有定稿时用铁皮的初稿，接缝看得见 */
export function fakeGeo(c) {
  if (tinted(c, 'souvenir', { cast: true }, [(r, g, b, q) => r > .55 && g < r * .5 && g > r * .25 && b < .06, '#eebd3e', .84])) { // GPT 的：黄漆假金，底座前面那条白边写字
    c.face('fake', .5, .09, (g, w, h) => { g.fillStyle = '#fae0b0'; g.fillRect(0, 0, w, h); text(g, L('旅游纪念品', 'SOUVENIR'), w / 2, h / 2, w - .03, h * .86, '#b0281c'); }, { y: .075, z: .512 }, 0, 3); return;
  }
  const G = '#e0b04a', D = '#a8702a'; c.add(deform(sphere(.5, 18, 12), (v) => { v.y = v.y * 1.05 + .5; if (v.y < .04) v.y = .04; }), G, 'gold'); c.add(deform(sphere(.46, 18, 12), (v) => { v.y = v.y * .82 + 1.16; }), G, 'gold'); for (const s of [1, -1]) c.add(cyl(.15, .01, .26, 4, 0), G, 'gold', { x: s * .25, y: 1.5, rz: -s * .24 }); c.add(torus(.4, .045, 6, 20), '#c8402a', 'gloss', { y: .84, rx: H });
  c.add(taper(.03, 1.3, 1.02, .03, .8, 0), D, 'metal', { y: .72, z: -.02, ao: 0, cast: false }); c.add(cyl(.13, .13, .5, 10, .05), G, 'gold', { x: -.46, y: 1.12, z: .2, rz: .18 }); c.add(sphere(.17, 10, 8), G, 'gold', { x: -.5, y: 1.4, z: .22 }); for (const s of [1, -1]) { c.add(torus(.075, .015, 4, 10, PI), '#4a2414', 'satin', { x: s * .17, y: 1.18, z: .435, rx: -.05, ao: 0, cast: false }); c.add(soft(.26, .16, .34, .07, 2), G, 'gold', { x: s * .24, y: .08, z: .42 }); }
  c.face('fake', .34, .2, (g, w, h) => { g.fillStyle = '#fff3d8'; g.fillRect(0, 0, w, h); text(g, L('纪念品', 'SOUVENIR'), w / 2, h / 2, w - .04, h * .6, '#b0281c'); }, { x: .1, y: .6, z: .5, rx: -.06, rz: .08 }, 0, 2); // 肚子上还贴着标签
}

export class Plinth {
  /** town 管把块加进投影和灯光；onBell 铃铛响一下时叫（出声） */
  constructor({ atlas, root, onBell = null } = {}) {
    this.root = root; this.onBell = onBell; this.box = this.gold = null; this.kind = 'none'; this.n = -1; this.t = 0; this.wait = 3; this.wave = 0; this.hush = this.nth = 0; this.manual = false; this.rise = 1; this.shake = 0;
    const mk = (id, geo, at, y, size) => { const g = new Grp(atlas, { lv: 1, seed: 5, ao: .2 }); geo(g); const ch = new Chunk(id, g, { at, y, kind: 'plinth', size, front: size[2] }); root.add(ch.group); return ch; };
    this.base = mk('plinth', stepsGeo, [CX, CZ, 0], 0, [5.2, 5, 2.6]); this.ask = mk('ask', askGeo, [CX, CZ, .1], TOP, [1.5, 1.6, .3]); this.tin = mk('fake', fakeGeo, FAKE_AT, STEPS[0][1], [1, 1.6, .5]); this.tin.group.visible = false;
    this.base.glow = [0, 1, 2, 3].map((i) => ({ x: Math.sin(i * H + .8) * 2.6, y: .6, z: Math.cos(i * H + .8) * 2.6, color: '#ffc870', r: 1.1, pool: 1.9 }));
  }
  /** 投影、灯光、点选要算进去的块 */
  get chunks() { return [this.base, ...(this.ask.group.visible ? [this.ask] : []), ...(this.tin.group.visible ? [this.tin] : [])]; }
  /** 正坐在上面的那只猫；空着是 null */
  get cat() { return this.kind === 'gold' ? this.gold : this.kind === 'box' ? this.box : null; }
  /** 'none' 空着 | 'box' 纸箱猫 | 'gold' 真金猫（纸箱猫挪到石阶底下）。n 装上了几件真货 */
  setCat(kind, n = Math.max(0, this.n)) {
    this.kind = kind; this.n = n; this.ask.group.visible = kind === 'none';
    if (!this.box) { this.box = paperCat(kind === 'box' ? n : 0); this.root.add(this.box.root); } else this.box.set(kind === 'box' ? n : 0); // 空着也先做好藏着：小豆当场抱出来那一刻不编译
    if (kind !== 'none') { kind === 'gold' ? this.box.root.position.set(this.spot[0], 0, this.spot[1]) : this.box.root.position.set(CX, TOP, CZ + .1); this.box.root.rotation.y = kind === 'gold' ? this.spot[2] : .06; }
    this.box.root.visible = kind !== 'none'; if (kind === 'gold' && !this.gold) { this.gold = streetGold(); this.root.add(this.gold.root); } if (this.gold) this.gold.root.visible = kind === 'gold'; if (kind === 'gold') this.winch(1); return this.cat;
  }
  /** 纸箱猫装上前 n 件（或者一串 id） */
  set(n) { this.n = n; this.box?.set(n); return this; }
  fake(on) { this.tin.group.visible = on; }
  /** 招手由演出接管：t 0→1 招一下；null 交还，自己隔一会儿招一次 */
  paw(t = null) { this.manual = t !== null; if (t !== null) this.cat?.pose?.(beckon(t)); }
  /** 回家那一路：真金猫躺在拖板上跟着走（纸箱猫还坐在猫座上等它）。parent 是拖板，z 离拖板正中多远；null 收回来 */
  haul(parent, z = DECK[1] - 5.8 + LIE[1]) {
    if (!this.gold) { this.gold = streetGold(); this.root.add(this.gold.root); } const g = this.gold.root; if (!parent) { this.winch(1); g.visible = this.kind === 'gold'; return this.gold; } g.visible = true; g.scale.setScalar(1); parent.add(g); g.position.set(0, LIE[0], z); g.rotation.set(LIE[2], 0, 0); this.rise = 0; return this.gold;
  }
  /** 绞上猫座：u 0 躺在拖板上 → 立起来 → 吊高 → 跟着吊臂转过去 → 1 坐好，墩一下。竹架子和绳子归演出，吊臂该转到哪看 swing */
  winch(u) {
    this.rise = u; const G = this.gold?.root; if (!G) return; if (G.parent !== this.root) this.root.add(G); const a = part(u, 0, .34), up = part(u, .3, .54), s = part(u, .5, .85), d = clamp((u - .85) / .1, 0, 1) ** 2, q = lerp(A0, A1, s), R = lerp(R0, R1, s), sit = u > .95 && u < 1 ? Math.sin(((u - .95) / .05) * PI) : 0; this.swing = -q;
    if (u >= 1) G.position.set(CX, TOP, CZ); else G.position.set(AXIS[0] + Math.cos(q) * R, lerp(lerp(lerp(LIE[0], BED, a) + Math.sin(a * PI) * .35, HANG, up), TOP, d), AXIS[1] + Math.sin(q) * R + LIE[1] * (1 - a)); G.rotation.set(LIE[2] * (1 - a), .06 * s, Math.sin(s * PI * 3) * .035 * (1 - d)); G.scale.set(1 + sit * .03, 1 - sit * .05, 1 + sit * .03);
  }
  /** 纸箱猫下来以后站哪。away：吊架占着地方 */
  get spot() { return this.away ? ASIDE_AT : BOX_AT; }
  /** 纸箱猫从猫座挪到石阶底下：k 0 还在上面，1 摆好了 */
  step(k) { const B = this.box?.root, A = this.spot; if (!B) return; const e = easeInOut(clamp(k, 0, 1)); B.visible = true; B.position.set(lerp(CX, A[0], e), TOP * (1 - e) ** .8 + Math.abs(Math.sin(e * PI * 3)) * .22 * (1 - e * .5), lerp(CZ + .1, A[1], e)); B.rotation.y = lerp(.06, A[2], e); }
  /** 头顶世界坐标（气泡、飞钱落点） */
  head(out) { return out.set(CX, TOP + (this.kind === 'gold' ? 3.4 : this.kind === 'box' ? 2.3 : 1.7), CZ); }
  /** 推一把：铃铛晃，纸箱猫身子也跟着晃两下 */
  bump(s = 1) { this.cat?.kick(s); this.shake = s; }
  update(dt) {
    this.t += dt; const C = this.cat, has = this.kind === 'gold' ? this.rise >= 1 : this.n === 6 || (Array.isArray(this.n) && this.n.includes('paw'));
    if (C && !this.manual) { if (this.wave > 0) { this.wave = Math.max(0, this.wave - dt / 1.5); C.wave(1 - this.wave); } else if ((this.wait -= dt) < 0) { this.wait = (this.kind === 'gold' ? 1.1 : 5) + (Math.sin(this.t * 7.3) + 1) * (this.kind === 'gold' ? .6 : 1.2); /* 真猫回来以后一直在招 */ if (has || this.kind === 'box') { this.wave = 1; if (this.kind === 'gold' && this.nth++ % 3) this.hush = BELL.skip; } } }
    if (this.shake > .01) { this.shake *= Math.exp(-3.2 * dt); if (this.kind === 'box') this.box.root.rotation.z = Math.sin(this.t * 17) * .05 * this.shake; } this.hush = Math.max(0, this.hush - dt); let hit = !!C?.tick(dt); if (this.kind !== 'gold' && this.gold?.root.visible && this.gold.tick(dt)) hit = true; /* 还躺在拖板上：一路颠，一路响 */ if (hit && !this.hush) { this.hush = BELL.gap; this.onBell?.(); }
    if (this.kind === 'none') this.ask.group.rotation.z = Math.sin(this.t * 1.7) * .02 * (1 + 2 * Math.max(0, Math.sin(this.t * .31) - .7));
  }
  dispose() { for (const c of [this.base, this.ask, this.tin]) c.dispose(); this.box?.dispose(); this.gold?.dispose(); }
}

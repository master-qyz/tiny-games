// 老街的天和灯：五档天色一张表，换档时整套数慢慢过去；光晕、地面光斑、热气各一个网格，一次画完。
// 灯数写死：1 太阳、1 半球、2 盏不投影的点光（一盏跟着基座，一盏跟着正在看的店），白天只把强度降到 0，数量不变，换档换店都不会重编着色器。
// 灯笼、窗、招牌全靠自己发光加光晕片。每块（一家店、一样摆设）亮几成在 lampOf 里算：平时按档位，开张那一下、回家那一路由演出接管。
import * as THREE from 'three';
import { PAD_RENDER } from '../data/tune/quality.js';
import { makeSun } from '../core/engine.js';
import { makeEnv } from '../core/envs.js';
import { clamp, smooth } from '../core/util.js';
import { FIXED } from '../data/town.js';
import { streetLook } from './chunk.js';

/**
 * sky [天顶, 中天, 地平]；cloud [受光, 背光, 多少]；disc [颜色, 角半径, 亮度]，null 没有；star 星星多少
 * sun [颜色, 强度, 方向]；hemi [天光, 地面反光, 强度]；env 环境反射；fog [颜色, 近, 远]
 * tone 画面基调（core/post.js 的 LOOK）；bloom；lamps 灯亮几成；shop 开着的店至少亮几成（灰天里也一眼看得出哪家开了）
 */
export const LOOKS = {
  0: { // 回家那晚，灯还没亮：一条黑街，只有月光。环境反射借第五档的
    sky: ['#070d22', '#111c3e', '#18223f'], cloud: ['#2c3860', '#0d1430', .3], disc: ['#dfe6ff', .036, 1.5], star: 1, sun: ['#86aef0', .42, [9, 17, 13]], hemi: ['#3c62a4', '#181a34', .36], env: .05, fog: ['#18223f', 38, 104],
    tone: { exposure: .93, contrast: 1.09, saturation: .74, warmth: -.06, shadow: '#101c40', shadowAmt: .24, light: '#ccd8f4', lightAmt: .06, vignette: .4, vignetteColor: '#05060f' }, bloom: .28, lamps: 0, shop: 0 },
  1: { // 荒街：灰天
    sky: ['#9aa2a2', '#b4b8b4', '#a8a69e'], cloud: ['#c9cac4', '#8b908e', .9], disc: null, star: 0, sun: ['#f2e2c2', 2.45, [13, 17, 9]], hemi: ['#bfc8c6', '#86746a', 1.42], env: .34, fog: ['#a8a69e', 46, 104],
    tone: { exposure: .97, contrast: 1.05, saturation: .86, warmth: .015, shadow: '#26343a', shadowAmt: .16, light: '#e8e0cc', lightAmt: .05, vignette: .3, vignetteColor: '#1c1a1a' }, bloom: .1, lamps: 0, shop: .9,
    reflect: { top: '#b8bcb8', mid: '#a8a298', bottom: '#8a8478', ground: '#5a5650', k: .8, light: '#f0ece0' } },
  2: { // 有人气：清早，太阳刚从云里出来
    sky: ['#7fb0c8', '#c4d4d0', '#cfc4b0'], cloud: ['#fff2dc', '#b8b4b0', .5], disc: ['#fff0d0', .05, 5], star: 0, sun: ['#f2e2c4', 2.9, [14, 15, 8]], hemi: ['#b4ccd8', '#82746a', 1.28], env: .34, fog: ['#cfc4b0', 52, 116],
    tone: { exposure: .98, contrast: 1.06, saturation: .97, warmth: .025, shadow: '#28404a', shadowAmt: .12, light: '#fbe6c0', lightAmt: .06, vignette: .22, vignetteColor: '#1a1614' }, bloom: .12, lamps: .25, shop: .7,
    reflect: { top: '#a4bcc4', mid: '#dccfb4', bottom: '#a48c74', ground: '#5a4c40', k: .85, sun: { dir: [14, 15, 8], color: '#ffe0b0', size: .16, k: 9 }, light: '#fff0d8' } },
  3: { // 开张：下午斜阳
    sky: ['#4f9cc4', '#ffd8a8', '#eccdaa'], cloud: ['#ffeccc', '#dca890', .36], disc: ['#ffe2a0', .06, 7], star: 0, sun: ['#ffd8aa', 3.9, [15, 12, 5]], hemi: ['#a8d0f6', '#8f7a70', 1.15], env: .32, fog: ['#eccdaa', 58, 135],
    tone: { exposure: .97, contrast: 1.09, saturation: 1.08, warmth: .03, shadow: '#2a3f66', shadowAmt: .1, light: '#ffdfa8', lightAmt: .07, vignette: .16, vignetteColor: '#1a1210' }, bloom: .14, lamps: .4, shop: .6,
    reflect: { top: '#8fb4c4', mid: '#ffd8a4', bottom: '#c0744c', ground: '#5a3a2c', k: .9, sun: { dir: [14, 12, 7], color: '#ffc080', size: .16, k: 16 }, light: '#ffe8c4' } },
  4: { // 热闹：黄昏，灯全亮
    sky: ['#3a4f8c', '#e88a78', '#d98a72'], cloud: ['#ffb088', '#8a5878', .42], disc: ['#ffb060', .075, 7], star: .15, sun: ['#ff9e5e', 2.7, [17, 7.5, 2]], hemi: ['#8a9ad8', '#8a5a58', 1.12], env: .3, fog: ['#d98a72', 54, 126],
    tone: { exposure: .97, contrast: 1.09, saturation: 1.1, warmth: .05, shadow: '#2a2f62', shadowAmt: .13, light: '#ffcf94', lightAmt: .08, vignette: .2, vignetteColor: '#160e18' }, bloom: .2, lamps: 1, shop: 1,
    reflect: { top: '#56649c', mid: '#ff9a68', bottom: '#b85a48', ground: '#4e2c2c', k: .95, sun: { dir: [17, 7.5, 2], color: '#ff9a50', size: .16, k: 14 }, light: '#ffd8a8' } },
  5: { // 庙会：夜，天刚黑透
    sky: ['#101c40', '#24386a', '#26345a'], cloud: ['#5a6a98', '#1c2848', .3], disc: ['#fff0d0', .04, 1.6], star: 1, sun: ['#8fc0f4', 1.45, [9, 17, 13]], hemi: ['#5c94d0', '#6a4448', 1.25], env: .26, fog: ['#26345a', 47, 116],
    tone: { exposure: .95, contrast: 1.1, saturation: 1.08, warmth: .02, shadow: '#1f3058', shadowAmt: .14, light: '#ffd49a', lightAmt: .08, vignette: .24, vignetteColor: '#120c18' }, bloom: .26, lamps: 1.15, shop: 1.15,
    reflect: { top: '#3a4a78', mid: '#e8a060', bottom: '#c0603a', ground: '#5a3026', k: 1, light: '#ffdca0' } },
};
/** 回家那一路：每家店在走到几成时亮（车头前面八米左右）。八家亮完轮到树和灯笼，最后是猫座；RAMP 一处从暗到亮占几成 */
export const ROUTE = { club: .16, gallery: .29, barber: .39, noodle: .49, tea: .6, laundry: .68, grocer: .74, garage: .8 };
const RAMP = .03, DUSK = .5; // DUSK：灯全亮了，天光回来几成（剩下的等金猫招手）
const C = (c) => new THREE.Color(c), lerpN = (a, b, k) => a + (b - a) * k, SIDE = [3, 0, 0]; // SIDE：阴影框的中心
/** 一档的数拆成能直接插值的样子：c 颜色，n 数，v 方向 */
function flat(L) {
  const t = L.tone, d = L.disc || ['#000000', .02, 0];
  return { c: { top: C(L.sky[0]), mid: C(L.sky[1]), low: C(L.sky[2]), cl: C(L.cloud[0]), cs: C(L.cloud[1]), disc: C(d[0]).multiplyScalar(d[2]), sun: C(L.sun[0]), hs: C(L.hemi[0]), hg: C(L.hemi[1]), fog: C(L.fog[0]) },
    n: { cover: L.cloud[2], discR: d[1], star: L.star, sunK: L.sun[1], hemiK: L.hemi[2], env: L.env, near: L.fog[1], far: L.fog[2], bloom: L.bloom, lamps: L.lamps, shop: L.shop, exposure: t.exposure, contrast: t.contrast, saturation: t.saturation, warmth: t.warmth, shadowAmt: t.shadowAmt, lightAmt: t.lightAmt, vignette: t.vignette },
    v: new THREE.Vector3(...L.sun[2]).normalize().multiplyScalar(44) };
}

// ---------------------------------------------------------------- 天
const DOME = `varying vec3 d; uniform vec3 top, mid, low, cl, cs, sc, sd; uniform float cover, star, sr, t;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
  void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(low, mid, smoothstep(0., .2, y)); c = mix(c, top, smoothstep(.14, .62, y));
    float s = acos(clamp(dot(v, sd), -1., 1.)), e = fwidth(s) * 1.2; if (star > .01 && y > .06) { vec2 g = vec2(atan(v.x, v.z) * 40., y * 60.), i = floor(g); c += star * step(.93, h(i)) * smoothstep(.12, .01, length(fract(g) - .5 - .6 * (vec2(h(i + 3.), h(i + 9.)) - .5))) * smoothstep(.06, .4, y) * vec3(1.1, 1., .85); }
    c += sc * (1. - smoothstep(sr - e, sr + e, s)) + sc * .05 * exp(-s * 5.);
    if (y > .004) { vec2 q = v.xz / (y + .17) * 1.15 + vec2(t * .006, 0.); float b = n(q) * .52 + n(q * 2.1 + 5.) * .28 + n(q * 4.3 + 9.) * .2, a = smoothstep(1. - cover, 1.32 - cover, b + .14) * smoothstep(.0, .14, y); c = mix(c, mix(cs, cl, smoothstep(.3, .75, b)), a * .88); }
    gl_FragColor = vec4(c, 1.); }`;
function dome() {
  const u = (v) => ({ value: v }), m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 14), keep('dome', () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: u(C('#000')), mid: u(C('#000')), low: u(C('#000')), cl: u(C('#000')), cs: u(C('#000')), sc: u(C('#000')), sd: u(new THREE.Vector3(0, 1, 0)), cover: u(0), star: u(0), sr: u(.05), t: u(0) },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: DOME })));
  m.name = 'sky'; m.frustumCulled = false; m.renderOrder = 92; m.onBeforeRender = (r, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); }; return m;
}

// ---------------------------------------------------------------- 光晕、光斑、热气：都只有四个顶点一片，位置在顶点着色器里算
// 光晕半径外本来就全黑。用圆的外切多边形去掉四角，着色器仍按原来的半径算。
const quadGeo = (n) => { const g = new THREE.InstancedBufferGeometry(), q = n ? new THREE.CircleGeometry(1/Math.cos(Math.PI/n),n) : new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); return g; };
class Cards {
  constructor(name, max, mat, attrs, n) { const g = quadGeo(n); this.a = {}; for (const [k, n] of Object.entries(attrs)) { const b = (this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n)); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = 0; this.max = max; this.mesh = new THREE.Mesh(g, mat); this.mesh.matrixAutoUpdate = false; this.mesh.name = name; this.mesh.frustumCulled = false; this.g = g; }
  set n(v) { this.g.instanceCount = Math.min(v, this.max); } get n() { return this.g.instanceCount; }
  up(...ks) { for (const k of ks) this.a[k].needsUpdate = true; }
  dispose() { this.g.dispose(); }
}
/** 自己写的几份着色器材质全街各一份，永不放掉：three 认的是“哪份源码的第几次登记”，跟着街一起放掉的话，每次回街都要重编 */
const KEEP = {}, keep = (k, make) => { if (!KEEP[k]) { KEEP[k] = make(); KEEP[k].userData.shared = true; } return KEEP[k]; };
const glowMat = () => keep('glow', () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: {},
  vertexShader: `attribute vec4 iPos; attribute vec4 iCol; attribute float iLit; varying vec2 u; varying vec3 c;
    void main(){ u = position.xy; c = iCol.rgb * iLit; if (iLit < .004) { gl_Position = vec4(2., 2., 2., 1.); return; } vec4 p;
      if (iCol.a > .5) p = viewMatrix * vec4(iPos.xyz + vec3(position.x * iPos.w, 0., -position.y * iPos.w), 1.); else { p = viewMatrix * vec4(iPos.xyz, 1.); p.xyz += normalize(-p.xyz) * min(iPos.w * .6, 1.1); p.xy += position.xy * iPos.w; }
      gl_Position = projectionMatrix * p; }`,
  fragmentShader: 'varying vec2 u; varying vec3 c; void main(){ float r = dot(u, u), a = max(0., 1. - r); gl_FragColor = vec4(c * a * a * a, 1.); }' }));
const steamMat = () => keep('steam', () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, col: { value: C('#fff') } },
  vertexShader: `attribute vec4 iPos; attribute vec2 iSeed; uniform float t; varying vec2 u; varying float a;
    void main(){ float k = fract(t * .28 + iSeed.x), R = iPos.w * (.16 + k * .34); u = position.xy; a = smoothstep(0., .18, k) * (1. - k) * .34 * iSeed.y; vec4 p = viewMatrix * vec4(iPos.xyz + vec3(sin(t * .7 + iSeed.x * 40.) * .14 * k, k * 1.35, cos(t * .5 + iSeed.x * 23.) * .1 * k) * iPos.w * vec3(1., 1.2, 1.), 1.); p.xy += position.xy * R; gl_Position = projectionMatrix * p; }`,
  fragmentShader: 'uniform vec3 col; varying vec2 u; varying float a; void main(){ float r = 1. - dot(u, u); if (r <= 0.) discard; gl_FragColor = vec4(col, a * r * r); }' }));
const PUFF = 5; // 一处热气几团

export class StreetLight {
  /** 太阳、半球、两盏点光、天、光晕都挂在 root 上，root 由这里加进场景 */
  constructor(engine, scene) {
    this.e = engine; this.scene = scene; this.root = new THREE.Group(); this.root.name = 'skylight'; this.tier = 1; this.now = flat(LOOKS[1]); this.fade = null; this.over = new Map(); this.chunks = []; this.dark = 0; this.t = 0; this.path = this.how = null; this.lift = -1; this.beam = null; this.spot = null;
    const s = (this.sun = makeSun(engine, { size: 21 })), c = s.light.shadow.camera; c.far = 90; c.updateProjectionMatrix(); s.light.shadow.normalBias = .05; s.light.shadow.autoUpdate = false; s.light.shadow.needsUpdate = true; s.light.target.position.set(...SIDE); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    const [cx, cz] = FIXED.cat.at; this.lampA = new THREE.PointLight('#ffb868', 0, 13, 1.5); this.lampA.position.set(cx + 1.2, 3.4, cz + 3.6); this.lampB = new THREE.PointLight('#ffb868', 0, 9, 1.5); this.lampB.position.set(0, 2.6, -5.6);
    this.dome = dome(); this.halo = new Cards('halo', 160, glowMat(), { iPos: 4, iCol: 4, iLit: 1 },engine.fastPath && PAD_RENDER.haloSides); this.halo.mesh.renderOrder = 95; this.steam = new Cards('steam', 60, steamMat(), { iPos: 4, iSeed: 2 }); this.steam.mesh.renderOrder = 94;
    this.root.add(s.group, this.hemi, this.lampA, this.lampB, this.dome, this.halo.mesh, this.steam.mesh); scene.add(this.root); scene.fog = new THREE.Fog('#a8a69e', 46, 104); scene.background = null;
  }
  // ---------- 档位 ----------
  env(n) { n ||= 5; return makeEnv(this.e.renderer, 'street' + n, LOOKS[n].reflect); }
  /** 环境反射整张换掉（没法插值，在渐变走到一半时换，看不出来） */
  _env(n) { const { e, scene } = this; scene.environment = e.env = this.env(n); e.onEnv?.(e.env); }
  /** 进街：直接摆成第 n 档，画面基调也交给引擎 */
  enter(n = this.tier) {
    this.tier = n; this.sun.light.shadow.needsUpdate = true; this.fade = null; this.now = flat(LOOKS[n]); streetLook(this.e.tier); if (n && n < 5) this.env(n + 1); /* 下一档的反射趁黑幕先烤好：烤一张要临时编两个着色器，等到换档那一刻再烤会卡 */ this._env(n); const t = LOOKS[n].tone;
    this.e.setLook({ ...t, grain: .012, ao: { radius: .9, power: 1.25, color: n > 3 ? '#2a1a2c' : '#33221e', far: 80 }, dof: { focus: 40, span: 14, near: 22, far: 28, max: .28 } }); this.e.bloom = { strength: .2, radius: .52, threshold: 1.13, haze: .013 }; this._put();
  }
  /** 换到第 n 档，secs 秒渐变；half 走到一半时叫一次（地面、远楼趁这时候换）。到了才兑现；中途再叫一次就从半路接着变 */
  setTier(n, secs = 2.5, half = null) {
    this.fade?.done(); if (secs <= 0) { half?.(); this.enter(n); return Promise.resolve(); } this.env(n); // 先烤好，换的那一帧不卡
    return new Promise((ok) => {
      const F = (this.fade = { from: this.now, to: flat(LOOKS[n]), n, k: 0, secs, swap: () => { F.swap = null; half?.(); this._env(n); }, done: () => { if (this.fade !== F) return; F.swap?.(); this.fade = null; this.tier = n; this.now = F.to; this._put(); ok(); } });
    });
  }
  /** 今晚页压暗：0 平时，1 最暗 */
  dim(k) { this.dark = k; this._put(); }
  _mix(a, b, k) { const o = { c: {}, n: {}, v: a.v.clone().lerp(b.v, k) }; for (const i in a.c) o.c[i] = a.c[i].clone().lerp(b.c[i], k); for (const i in a.n) o.n[i] = lerpN(a.n[i], b.n[i], k); return o; }
  _put() {
    const { c, n, v } = this.now, S = this.sun.light, U = this.dome.material.uniforms, L = this.e.look, F = this.scene.fog; S.color.copy(c.sun); S.intensity = n.sunK; S.position.copy(v).add(S.target.position); this.hemi.color.copy(c.hs); this.hemi.groundColor.copy(c.hg); this.hemi.intensity = n.hemiK;
    this.scene.environmentIntensity = n.env; F.color.copy(c.fog); F.near = n.near; F.far = n.far; U.top.value.copy(c.top); U.mid.value.copy(c.mid); U.low.value.copy(c.low); U.cl.value.copy(c.cl); U.cs.value.copy(c.cs); U.sc.value.copy(c.disc); U.sd.value.copy(v).setY(v.y * .45).normalize(); U.cover.value = n.cover; U.star.value = n.star; U.sr.value = n.discR; this.steam.mesh.material.uniforms.col.value.copy(c.fog).lerp(WHITE, .6);
    for (const k of ['contrast', 'saturation', 'warmth', 'shadowAmt', 'lightAmt', 'vignette']) L[k] = n[k]; L.exposure = n.exposure * (1 - .35 * this.dark); const to = LOOKS[this.fade && this.fade.k > .5 ? this.fade.n : this.tier].tone; L.shadow = to.shadow; L.light = to.light; L.vignetteColor = to.vignetteColor; this.e.bloom.strength = n.bloom;
    this.relit();
  }
  // ---------- 每块亮几成 ----------
  /** 换了一批块（建好、换店、挪摆设）以后叫一次，重排光晕和热气 */
  setChunks(list) {
    this.chunks = list; const H = this.halo.a, S = this.steam.a, slim = !this.e.tier; let n = 0, m = 0; const col = new THREE.Color(), put = (p, r, c, k, pool) => { if (n >= this.halo.max) return; H.iPos.setXYZW(n, p.x, p.y, p.z, r); H.iCol.setXYZW(n, c.r * k, c.g * k, c.b * k, pool); n++; };
    for (const ch of list) {
      ch.halo = [n, n]; for (const g of ch.glow) {
        const p = ch.world(g.x, g.y, g.z); if (g.steam) { for (let i = 0; i < PUFF && m < this.steam.max; i++, m++) { S.iPos.setXYZW(m, p.x, p.y, p.z, g.steam); S.iSeed.setXY(m, i / PUFF + m * .013, g.k ?? 1); } continue; }
        col.set(g.color); if (!slim || g.r >= 1.2) put(p, g.r, col, (g.k ?? 1) * .5, 0); if (g.pool) { p.y = .06; put(p, g.pool, col, .3, 1); }
      } ch.halo[1] = n;
    }
    this.halo.n = n; this.steam.n = m; this.halo.up('iPos', 'iCol'); this.steam.up('iPos', 'iSeed'); this.relit();
  }
  /** 一家店亮几成 0..1，演出用；k 不给 = 交还给档位 */
  setLit(id, k = null) { if (k === null) this.over.delete(id); else this.over.set(id, k); this.relit(); }
  /** 每块亮几成由外面算：fn(块) → 0..1.2；null 交还给档位 */
  by(fn = null) { this.how = fn; if (!fn) this.path = null; this.relit(); }
  /** 回家：灯跟着车一路亮进来，次序在 ROUTE。u 0..1 车走了多少；null 交还。黑夜（第 0 档）里天光也跟着回来一点 */
  along(u = null) {
    this.path = u; if (u === null) { this.lift = -1; this.by(null); return; } this.how = this._along ||= (ch) => { const k = smooth(clamp((this.path - this._at(ch)) / RAMP, 0, 1)); return ch.kind === 'back' ? .5 * this.path : k * (1.1 + .45 * Math.sin(k * Math.PI)); };
    if (!this.tier && !this.fade && Math.abs(u - this.lift) > .012) { this.lift = u; this.now = this._mix(this.night ||= flat(LOOKS[0]), this.fair ||= flat(LOOKS[5]), DUSK * Math.min(1, u * 1.3)); this.now.n.lamps = this.now.n.shop = 0; this._put(); } else this.relit();
  }
  /** 走到几成轮到这一块 */
  _at(ch) { const id = ch.shop || ch.id; if (ROUTE[id] !== undefined) return ROUTE[id]; if (ch.kind === 'plinth') return .955; const p = ch.group.position, [x, z] = FIXED.cat.at; return .93 - .1 * clamp(Math.hypot(p.x - x, p.z - z) / 16, 0, 1); }
  /** 金猫招手：亮光从猫座往外一圈圈推到街尾。r 推到几米，lo 还没推到的地方亮几成，hi 推过去以后；浪头上再亮一下 */
  rings(r, lo = 0, hi = 1.15) {
    const [x, z] = FIXED.cat.at; this.by((ch) => { const p = ch.group.position, d = ch.kind === 'back' ? 30 : ch.kind === 'plinth' ? 0 : ch.id === 'corner' || ch.id === 'ground' ? 10 : Math.hypot(p.x - x, p.z - z), k = clamp((r - d) / 3.5, 0, 1); return (ch.kind === 'back' ? .35 : 1) * (lerpN(lo, hi, smooth(k)) + Math.sin(k * Math.PI) * .5); });
  }
  /** 借第二盏点光跟着车头走：{ x, y, z, k }；null 还回去 */
  head(p = null) { this.beam = p; this._shop(); }
  lampOf(ch) {
    const { lamps, shop } = this.now.n; if (this.over.has(ch.id)) return this.over.get(ch.id); if (this.how) return this.how(ch);
    return ch.kind === 'shop' ? (ch.lv > 0 ? Math.max(lamps, shop) : lamps) : Math.max(lamps, ch.always || 0);
  }
  relit() { const A = this.halo.a.iLit; this.lampA.intensity = 11 * this.now.n.lamps; for (const ch of this.chunks) { const k = this.lampOf(ch); ch.mats.lamp(k); if (ch.halo) for (let i = ch.halo[0]; i < ch.halo[1]; i++) A.setX(i, k * (ch.shown ?? 1)); if (this.how && ch.id === 'plinth') this.lampA.intensity = 11 * k; } A.needsUpdate = true; this._shop(); }
  /** 第二盏点光照着正在看的那家店：给块，null 收起来 */
  focus(ch) { this.spot = ch; if (ch) { const p = ch.world(0, 2.7, 1.9); this.lampB.position.copy(p); } this._shop(); }
  _shop() { if (this.beam) { const b = this.beam; this.lampB.position.set(b.x, b.y, b.z); this.lampB.intensity = 9 * b.k; return; } this.lampB.intensity = this.spot ? 9 * Math.min(1, this.lampOf(this.spot)) * clamp(this.now.n.lamps + .25, 0, 1) : 0; }
  update(dt) {
    this.t += dt; this.dome.material.uniforms.t.value = this.t; this.steam.mesh.material.uniforms.t.value = this.t; const F = this.fade;
    this.lag = (this.lag ?? 1) + dt; if (F || (!this.lastShadow && this.lag > .03)) { this.lag = 0; this.sun.light.shadow.needsUpdate = this.lastShadow = true; } else this.lastShadow = false;
    if (!F) return; // 天色不变时最多隔帧画影子，慢机器上也省得下一趟。
    F.k = Math.min(1, F.k + dt / F.secs); if (F.k >= .5) F.swap?.();
    this.now = this._mix(F.from, F.to, smooth(F.k)); this._put(); if (F.k >= 1) F.done();
  }
  dispose() { this.root.removeFromParent(); this.sun.light.dispose(); this.lampA.dispose(); this.lampB.dispose(); this.dome.geometry.dispose(); this.halo.dispose(); this.steam.dispose(); }
}
const WHITE = new THREE.Color('#ffffff');

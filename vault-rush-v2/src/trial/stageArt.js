// 断路追逐的布景：两道卷闸、一扇会弹开的侧窗、车尾的“扑这里”圈。全部进场时就建好、先躲着画一遍，
// 响铃那一刻只改位置和几个数字，不新建东西——否则头一次用到的着色器和贴图会让画面卡一下，偏偏卡在最要紧的地方。
import * as THREE from 'three';
import { Kit, box, cyl, sphere, extrude, cachedGeo } from '../art/kit.js';
import { textTex, fitText, texMat, toyMat2, toyInst, glassMat } from '../art/materials.js';
import { clamp, makeRng, smooth } from '../core/util.js';
import { CUTS, WINDOW } from './map.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PI = 3.141592653589793, BRASS = '#d9a441', YEL = '#ffc02e', INK = '#1a1210';
// 顶层的 new 都标成 PURE：开关关着时压缩器才敢把整份文件删干净，正式版才能逐字节不变
const _v = /* @__PURE__ */ new THREE.Vector3(), _m = /* @__PURE__ */ new THREE.Matrix4(), _q = /* @__PURE__ */ new THREE.Quaternion(), _s = /* @__PURE__ */ new THREE.Vector3(), _e = /* @__PURE__ */ new THREE.Euler();
const steel = () => [0.42, 0.55, 0];
/** 贴在画面上的光：预乘透明度，既能盖住底色又能加亮，不需要真的点光（点光一多一少会让全场着色器重编译） */
export const sheet = (frag, u = {}, vert = null) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
  vertexShader: vert || 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; float dn(float a, float b, float x){ return 1. - smoothstep(a, b, x); } ' + frag, // dn：从 1 落到 0（两头写反的 smoothstep 在有的显卡上没有定义）
});

/**
 * 先画一遍再藏起来：把还没轮到出场的网格挪到地底下，强制画过一次（贴图、顶点都传进显卡）以后才真的隐藏。
 * 着色器由引擎进场时的预编译负责（它连藏着的网格也编），这里补的是它管不到的上传。
 */
export class Prime {
  constructor() { this.list = []; }
  add(o, y = 60) { o.traverse((m) => { if (!m.isMesh) return; const it = { m, y, cull: m.frustumCulled, py: m.position.y, done: false }; m.frustumCulled = false; m.position.y -= y; m.onBeforeRender = () => { it.done = true; }; this.list.push(it); }); return o; }
  /** 每帧看一眼；force：来不及画就响铃了，直接还原 */
  tick(hide, force = false) {
    if (!this.list) return; if (!force) for (const i of this.list) if (!i.done && i.m.visible) return;
    for (const i of this.list) { i.m.position.y = i.py; i.m.frustumCulled = i.cull; i.m.onBeforeRender = NOP; } this.list = null; hide();
  }
}
const NOP = () => {};

// ---------------------------------------------------------------- 卷闸
const HAZ = (k, W, y, h, z, d) => { // 黄底黑斜条，直接做成几何：不用贴图，凑近了边缘也是硬的
  k.add(box(W, h, d, 0.03), YEL, [0.42, 0, 0], { y, z, ao: 0 });
  const n = Math.round(W / 0.62), st = W / n, hh = h / 2 - 0.02, sl = h * 0.62; for (let i = 0; i < n; i++) { const x = -W / 2 + st * (i + 0.5), a = st * 0.25; k.add(extrude([[x - a - sl / 2, -hh], [x + a - sl / 2, -hh], [Math.min(W / 2, x + a + sl / 2), hh], [Math.min(W / 2, x - a + sl / 2), hh]], 0.02, 0), INK, [0.45, 0, 0], { y, z: z + d / 2 + 0.004, ao: 0 }); }
};
const signTex = () => textTex(888, 326, (c, w, hh) => {
  c.fillStyle = '#c3261b'; c.beginPath(); c.arc(163, hh / 2, 146, 0, 7); c.fill(); c.lineWidth = 13; c.strokeStyle = '#fff6e4'; c.stroke(); c.fillStyle = '#fff6e4'; c.beginPath(); c.roundRect(163 - 94, hh / 2 - 29, 188, 58, 10); c.fill();
  c.fillStyle = '#1d1715'; c.beginPath(); c.roundRect(338, 30, 534, hh - 60, 34); c.fill(); fitText(c, '已封锁', 605, hh / 2 + 9, 490, 226, { color: '#ffd43a', spacing: 6 });
});
/** 侧窗上的小绿牌：左边一个翻出去的小人，右边两个字 */
const winTex = () => textTex(620, 210, (c, w, hh) => {
  c.fillStyle = '#fff6e4'; c.beginPath(); c.roundRect(4, 4, w - 8, hh - 8, 40); c.fill(); c.fillStyle = '#138a5c'; c.beginPath(); c.roundRect(16, 16, w - 32, hh - 32, 30); c.fill();
  c.strokeStyle = c.fillStyle = '#fff6e4'; c.lineWidth = 11; c.strokeRect(48, 44, 118, 122); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 17; c.beginPath(); c.arc(158, 62, 15, 0, 7); c.fill(); c.beginPath(); c.moveTo(142, 88); c.lineTo(112, 122); c.lineTo(76, 132); c.moveTo(112, 122); c.lineTo(136, 148); c.lineTo(126, 176); c.moveTo(142, 88); c.lineTo(178, 104); c.lineTo(204, 88); c.stroke();
  fitText(c, '侧窗', 408, hh / 2 + 8, 330, 156, { color: '#fff6e4', spacing: 10 });
});
/** 警灯外罩和它的光晕共用一份“亮度”，左右两盏合成一个网格画：k.x 左边那盏多亮，k.y 右边，0~1 */
const PAIRV = 'uniform vec2 k; varying vec2 v; varying float q; void main(){ v = uv; q = position.x < 0. ? k.x : k.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const GLOW = 'varying float q; void main(){ float d = length(v - .5) * 2., a = pow(max(0., 1. - d), 2.4) * q; gl_FragColor = vec4(vec3(1.5, .06, .03) * a, a * .25); }';
const DOME = 'varying float q; void main(){ gl_FragColor = vec4(.12 + q * 1.9, .012 + q * .05, .008 + q * .02, 1.); }';
const pair = (g, x, y, z) => mergeGeometries([g.clone().translate(-x, y, z), g.clone().translate(x, y, z)]);
const SWEEP = `uniform float t, k; void main(){ vec2 p = (v - .5) * 2.; float r = length(p), a = atan(p.y, p.x), f = dn(.25, 1., r) * smoothstep(.03, .16, r);
  float b = pow(max(0., cos(a - t)), 10.) + pow(max(0., cos(a - t + 3.1416)), 10.) * .8; float A = f * b * k * .5; gl_FragColor = vec4(vec3(1.5, .12, .05) * A, A * .18); }`;

export class Shutter {
  /** @param o {x, z 落下的位置, w 宽, h 高, rail 两侧要不要自带导轨, sign 牌子宽, box 卷筒箱比门洞宽多少} */
  constructor(o) {
    this.o = o; const { w: W, h: H } = o, G = (this.root = new THREE.Group()); G.position.set(o.x, 0, o.z); G.name = 'shutter'; this.t = -1; this.k = 0; this.hit = false;
    // 一直看得见的：卷筒箱、导轨、两个警灯座
    const S = new Kit({ ao: 0.12 }), bw = W + o.box, BH = 0.3, by = H + BH / 2; this.top = H + BH;
    S.add(box(bw, BH, 0.46, 0.05), o.rail ? '#176b72' : '#4a5d62', o.rail ? 'gloss' : [0.38, 0.6, 0], { y: by }); for (const y of [H + 0.02, H + BH - 0.02]) S.add(box(bw + 0.06, 0.045, 0.03, 0.01), BRASS, 'brass', { y, z: 0.235 }); S.add(box(bw - 0.16, 0.03, 0.28, 0.01), o.rail ? '#0f4d53' : '#2f3d41', [0.5, 0.2, 0], { y: H + BH });
    S.add(box(W, 0.05, 0.16, 0.01), INK, [0.7, 0, 0], { y: H - 0.02, ao: 0 }); // 顶盖做成深色：镜头从上往下看，顶面最显眼，亮色会抢过底下的牌子
    for (let i = 0; i < 3; i++) S.add(box(0.34, 0.12, 0.02, 0), i & 1 ? INK : YEL, [0.45, 0, 0], { x: (i - 1) * 0.34, y: by, z: 0.235, ao: 0 });
    S.both((q, s) => {
      if (o.rail) { q.add(box(0.24, H, 0.34, 0.025), '#93a5a8', steel(), { x: s * (W / 2 + 0.05), y: H / 2 }); q.add(box(0.07, H, 0.05, 0), INK, [0.7, 0, 0], { x: s * (W / 2 + 0.02), y: H / 2, z: 0.165, ao: 0 }); for (let i = 0; i < 5; i++) q.add(box(0.242, 0.13, 0.02, 0), i & 1 ? INK : YEL, [0.45, 0, 0], { x: s * (W / 2 + 0.05), y: 0.2 + i * 0.13, z: 0.195, ao: 0 }); } // 导轨中间一条黑槽：帘子就是顺着它下来的
      q.add(cyl(0.17, 0.15, 0.08, 16, 0.02), '#2c383c', steel(), { x: s * (bw / 2 - 0.32), y: this.top + 0.04 });
    });
    const m = S.mesh({ cast: false }); m.name = 'shutter-box'; /* 箱子贴着墙顶，影子落在墙自己身上，看不出来，省两次绘制 */ G.add(m);
    // 会落下来的：钢片（顶端挂在箱口，往下拉长）和压在最底下的黄黑挡板。钢片落地前是压扁的，三分之一秒里看不出来
    const c = new Kit({ ao: 0.1 }), bar = 0.42, n = Math.round((H - bar) / 0.2), sh = (H - bar) / n;
    for (let i = 0; i < n; i++) { const y = -(H - bar) + sh * (i + 0.5); c.add(cyl(sh * 0.62, sh * 0.62, W, 8, 0), i & 1 ? '#aebdbf' : '#cbd6d6', [0.4, 0.45, 0], { y, rz: PI / 2, sz: 0.6, ao: 0 }); c.add(box(W, 0.026, 0.12, 0), '#4d5d61', steel(), { y: y + sh / 2, z: 0.02, ao: 0 }); }
    this.slats = c.mesh({ cast: false }); this.slats.position.y = H; this.drop = H - bar; G.add(this.slats);
    const b = new Kit({ ao: 0 }); HAZ(b, W, bar / 2, bar, 0.02, 0.24); this.bar = b.mesh({ cast: false }); G.add(this.bar);
    const sw = o.sign, sh2 = sw * 0.35; this.sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh2), texMat('ck_sign', signTex, { transparent: true, polygonOffset: true, rough: 0.75, emissive: 0.36 })); this.sign.position.set(0, bar + (H - bar) * 0.5, 0.15); G.add(this.sign);
    // 警灯：两盏轮流闪；光晕朝着镜头；地上一片转着的红光
    const lx = bw / 2 - 0.32, ly = this.top + 0.19, uk = (this.lk = { value: new THREE.Vector2(0.24, 0.24) }), dm = sheet(DOME, { k: uk }, PAIRV); dm.transparent = false; dm.depthWrite = true; dm.blending = THREE.NoBlending;
    this.dome = new THREE.Mesh(pair(new THREE.SphereGeometry(0.145, 14, 9).scale(1, 1.15, 1), lx, ly, 0), dm); this.halo = new THREE.Mesh(pair(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-0.87), lx, ly, 0.3), sheet(GLOW, { k: uk }, PAIRV)); this.halo.renderOrder = 7; G.add(this.dome, this.halo);
    this.sweep = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-PI / 2), sheet(SWEEP, { t: { value: 0 }, k: { value: 0 } })); this.sweep.position.set(0, 0.05, 0.4); this.sweep.renderOrder = 2; G.add(this.sweep);
    this.late = [this.slats, this.sign, this.halo, this.sweep]; this.lamp = 0; this._put(0); // 挡板不藏：平时从箱口探出一截黄黑边，一看就知道门上有闸
  }
  hide() { for (const m of this.late) m.visible = false; }
  slam() { if (this.t >= 0) return; this.t = 0; this.hit = false; this.slats.visible = true; this.sign.visible = false; this._put(0); this.lamps(); }
  /** 只亮警灯不落闸（这一单断的是另一处，或者没有断路） */
  lamps() { if (this.lamp) return; this.lamp = 1; this.halo.visible = true; this.sweep.visible = this.t >= 0; }
  /** 落下多少：0 只探出 PEEK 那么一截，1 到地 */
  _put(k) { const { h: H } = this.o, y = (H - PEEK) * (1 - k); this.k = k; this.bar.position.y = y; this.slats.scale.y = Math.max(0.01, (this.drop - y) / this.drop); this.sign.position.y = H - this.drop * 0.5 * k; }
  /** 没响铃时两盏灯一起微微地喘，说明通着电 */
  idle(t) { const a = 0.24 + 0.1 * Math.sin(t * 2.2); this.lk.value.set(a, a); }
  /** 返回这一帧有没有砸到地 */
  update(dt, t) {
    if (this.lamp) { // 两盏交替，亮的时候超过 1，带得动泛光
      const p = (t * 2.3) % 1, a = Math.sin(((p * 2) % 1) * PI) ** 0.6; if (p < 0.5) this.lk.value.set(a, 0); else this.lk.value.set(0, a);
      if (this.sweep.visible) { this.sweep.material.uniforms.t.value = t * 5.2; this.sweep.material.uniforms.k.value = Math.min(1, this.sweep.material.uniforms.k.value + dt * 3); }
    }
    if (this.t < 0) return false; this.t += dt; const u = this.t / FALL;
    if (u < 1) { this._put(u ** 1.9); return false; }
    const j = this.t - FALL; if (j < 0.5) this._put(1 - Math.abs(Math.sin(j * 17)) * 0.07 * Math.exp(-j * 9)); else if (this.k !== 1) this._put(1); // 落地弹两下
    if (this.hit) return false; this.hit = true; this.sign.visible = true; return true;
  }
}
/** 卷闸落到底要多久（秒） */
export const FALL = 0.34, PEEK = 0.2; // PEEK：平时挡板露出箱口多少米

// ---------------------------------------------------------------- 侧窗
const W = 2.0, H = 1.92, SILL = 0.66, FR = '#1f8086', SF = [0.34, 0, 0.05], CR = '#ffe7c0', LW = 0.88, LH = H - SILL - 0.2, HINGE = W / 2 - 0.1; // SILL：窗台多高。没这道墙，落地的两扇玻璃怎么看都是门
const FALLOUT = 0.26; // 窗台墙往外倒平要几秒
const U = 14, V = 12; // 窗帘网格
/** 关着的时候是一扇看得出玻璃的窗（青玻璃、映着晚霞、两道斜反光）；开了以后变成一片往里涌的光 */
const PANE = `uniform float k; void main(){ vec2 q = v; float s = q.x * 1.25 + q.y; float gl = dn(0., .05, abs(fract(s * .82 + .1) - .5) - .07) * .28 + dn(0., .02, abs(fract(s * .82 + .1) - .72) - .012) * .22;
  vec3 a = mix(vec3(.92, .42, .16), vec3(.10, .40, .44), smoothstep(.05, .85, q.y)) * .62 + gl * vec3(.75, .95, .9); vec3 b = vec3(1.25, .62, .20) * (.72 - .25 * q.y); float A = mix(.94, (.72 - .25 * q.y) * .8, k); gl_FragColor = vec4(mix(a, b, k), A); }`;
const SUNLEN = 6.4;
const FLOOR = `uniform float k; void main(){ float z = (1. - v.y) * 6.4, x = (v.x - .5) * 6.4 - z * .20; float hw = .92 + z * .13; float e = 1. - smoothstep(hw - .10 - z * .02, hw + .02 + z * .03, abs(x));
  float q = x / hw, bar = smoothstep(.02, .055, abs(q)); bar *= smoothstep(.03, .10, abs(z - 2.15)) * smoothstep(.03, .12, abs(z - 3.9)); float reach = 1. + k * 5.1, f = (1. - smoothstep(reach * .43, reach, z)); float A = e * f * mix(.62, 1., bar) * .9 * min(1., k * 1.6); vec3 c = mix(vec3(1.0, .30, .03), vec3(1.25, .62, .16), f); gl_FragColor = vec4(c * A, A * .86); }`;
const SHAFT = 'uniform float k; void main(){ float e = smoothstep(0., .4, v.x) * dn(.6, 1., v.x), a = e * pow(v.y, 1.2) * .30 * k; gl_FragColor = vec4(vec3(1.3, .72, .28) * a, a * .15); }';

export class SideWindow {
  constructor(x, z) {
    const G = (this.root = new THREE.Group()), k = new Kit({ ao: 0.14 }), r = makeRng(77); G.position.set(x, 0, z); G.name = 'window'; this.x = x; this.z = z; this.t = -1; this.blow = 0; this.clock = 0; this.sph = new THREE.Sphere(new THREE.Vector3(x, 1.1, z + 0.6), 2.6);
    k.both((q, s) => { q.add(box(0.16, H, 0.5, 0.02), CR, 'satin', { x: s * (W / 2 - 0.02), y: H / 2 }); q.add(box(0.05, H, 0.56, 0.01), BRASS, 'brass', { x: s * (W / 2 - 0.1), y: H / 2 }); });
    k.add(box(W + 0.3, 0.2, 0.6, 0.03), FR, SF, { y: H + 0.06 }); k.add(box(W + 0.4, 0.06, 0.68, 0.02), BRASS, 'brass', { y: H + 0.18 }); k.add(box(W, 0.05, 0.5, 0.02), BRASS, 'brass', { y: 0.02 });
    k.add(cyl(0.035, 0.035, W + 1.5, 10, 0), BRASS, 'brass', { y: H + 0.02, z: 0.56, rz: PI / 2 }); k.both((q, s) => q.add(sphere(0.075, 12, 8), BRASS, 'brass', { x: s * (W / 2 + 0.78), y: H + 0.02, z: 0.56 })); G.add(k.mesh());
    // 窗台墙：和两边的墙裙一个颜色，压一条宽窗台板。整块是一个网格，转轴在脚底靠外那条边：炸开时往外倒平，正好当踏板
    const p = new Kit({ ao: 0.12 }), pw = W - 0.2, pz = 0.12; p.add(box(pw, SILL, 0.1, 0.01), '#176b72', 'satin', { y: SILL / 2, z: pz }); p.add(box(pw, 0.12, 0.13, 0.01), '#0f4148', 'gloss', { y: 0.07, z: pz }); for (const u of [-0.45, 0.45]) p.add(box(0.76, SILL - 0.32, 0.03, 0.012), '#2e7d80', 'satin', { x: u, y: SILL / 2 + 0.04, z: pz + 0.055 });
    p.add(box(pw + 0.1, 0.08, 0.44, 0.02), CR, 'satin', { y: SILL + 0.02, z: pz + 0.02 }); p.add(box(pw + 0.1, 0.03, 0.03, 0.005), BRASS, 'brass', { y: SILL - 0.03, z: pz + 0.23 }); this.sill = p.mesh({ cast: false }); this.sill.position.z = -0.1; G.add(this.sill);
    // 门楣上一块小牌：平时就告诉人这儿是扇窗、出得去
    const tag = (this.tag = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.42), texMat('ck_win', winTex, { transparent: true, polygonOffset: true, rough: 0.75, emissive: 0.7 }))); tag.position.set(0, H + 0.42, 0.3); tag.rotation.x = -0.5; G.add(tag);
    // 两扇窗扇：框一直在，整玻璃和尖茬二选一
    this.sash = []; for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * HINGE, SILL + 0.08, 0.1); g.rotation.y = s < 0 ? 0 : PI; const f = new Kit({ ao: 0.08 }), b = 0.12, B = (w, h, x, y) => f.add(box(w, h, 0.09, 0.014), FR, SF, { x, y });
      B(b, LH, b / 2, LH / 2); B(b, LH, LW - b / 2, LH / 2); B(LW, b, LW / 2, b / 2); B(LW, b, LW / 2, LH - b / 2); B(0.05, LH - 0.1, LW / 2, LH / 2); B(LW - 0.1, 0.05, LW / 2, LH * 0.52); g.add(f.mesh({ cast: false }));
      const e = new Kit(); for (const [u, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x0 = b + u * (LW / 2 - b + 0.03), y0 = b + w * (LH * 0.52 - 0.06), pw = LW / 2 - b - 0.03, ph = LH * (w ? 0.48 : 0.52) - b - 0.04; for (let i = 0; i < 5; i++) { const sd = i % 4, L = 0.1 + r() * 0.22, a = 0.06 + r() * 0.09, t = 0.15 + r() * 0.7; e.add(extrude([[-a, 0], [a, 0], [(r() - 0.5) * a, L]], 0.014, 0), '#c9f0ea', 'glassy', { x: x0 + (sd === 1 ? pw : sd === 3 ? 0 : t * pw), y: y0 + (sd === 2 ? ph : sd === 0 ? 0 : t * ph), rz: [0, PI / 2, PI, -PI / 2][sd], ao: 0 }); } }
      const jag = e.mesh({ cast: false }), gl = new THREE.Mesh(new THREE.PlaneGeometry(LW - b, LH - b), glassMat); gl.position.set(LW / 2, LH / 2, 0); gl.renderOrder = 3; g.add(jag, gl); G.add(g); this.sash.push({ g, jag, gl, s });
    }
    // 窗帘：先按网格坐标 (u, v) 进合并器拿到材质属性，再每帧自己摆位置
    const P = new THREE.PlaneGeometry(1, 1, U, V), q = new Kit(); for (let i = 0; i < 2; i++) q.add(P, '#ffe2b0', [0.9, 0, 0.2], { ao: 0 }); const cm = (this.cur = q.mesh({ material: toyMat2, cast: false })); cm.frustumCulled = false; for (const a of ['position', 'normal']) cm.geometry.attributes[a].setUsage(THREE.DynamicDrawUsage); G.add(cm); this._cloth(0); // 左右两幅合成一个网格，前一半顶点是左边那幅
    // 光：窗洞里一片、地上一片带窗格影的、斜着的几道
    this.uk = { value: 0 }; this.up = { value: 0 }; const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.18, H - 0.06), sheet(PANE, { k: this.up })); pane.position.set(0, H / 2 + 0.03, -0.14); G.add(pane); this.pane = pane;
    const fl = new THREE.PlaneGeometry(SUNLEN, SUNLEN); fl.rotateX(-PI / 2); fl.translate(0, 0.045, SUNLEN / 2 + 0.2); this.sun = new THREE.Mesh(fl, sheet(FLOOR, { k: this.uk })); this.sun.renderOrder = 2; G.add(this.sun);
    const sh = new THREE.BufferGeometry(), pos = [], uv = [], idx = []; for (let i = 0; i < 4; i++) { const x0 = -0.72 + i * 0.48, o = pos.length / 3; for (const [a, t] of [[-0.24, 0], [0.24, 0], [0.24, 1], [-0.24, 1]]) { pos.push(x0 + a * (1 + t * 0.35) + t * 0.95 + x0 * t * 0.35, (H - 0.05) * (1 - t) + 0.05, 0.05 + t * 4.4); uv.push(a < 0 ? 0 : 1, 1 - t); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    sh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sh.setIndex(idx); this.shaft = new THREE.Mesh(sh, sheet(SHAFT, { k: this.uk })); this.shaft.renderOrder = 6; G.add(this.shaft);
    // 碎玻璃：和正门的玻璃碴同一种材质，各自一条抛物线，落地后留在那儿
    const geo = cachedGeo('ck_chip', (q) => { q.add(extrude([[-0.5, -0.26], [0.12, -0.42], [0.5, -0.04], [0.2, 0.4], [-0.32, 0.24]], 0.05, 0), '#cdf3ec', [0.1, 0, 0.22], { ao: 0 }); }); this.n = 54; const im = (this.chips = new THREE.InstancedMesh(geo, toyInst, this.n)); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; G.add(im);
    this.chip = Array.from({ length: this.n }, () => { const u = r(), a = (r() - 0.5) * 1.7, d = 0.5 + u ** 1.2 * 3.1; return { x: (r() - 0.5) * 1.5, y: 0.4 + r() * 1.6, tx: Math.sin(a) * d, tz: 0.3 + Math.cos(a) * d * 0.9, s: 0.13 + r() ** 2 * 0.24, up: 0.3 + r() * 1.4, dur: 0.3 + u * 0.45, yaw: r() * 6.28, spin: 7 + r() * 15, ax: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() }; }); this._chips(0);
    this.late = [this.sash[0].jag, this.sash[1].jag, this.sun, this.shaft, im];
  }
  hide() { for (const m of this.late) m.visible = false; }
  burst() { if (this.t >= 0) return; this.t = 0; for (const s of this.sash) { s.jag.visible = true; s.gl.visible = false; } this.sun.visible = this.shaft.visible = this.chips.visible = true; }
  /** 窗帘：B 0 垂着 | 1 被风吹起来 | >1 刚炸开那一下。直接写顶点，没有新对象 */
  _cloth(B) {
    const t = this.clock, row = U + 1, sl = 0.055 * B, p = this.cur.geometry.attributes.position, n = this.cur.geometry.attributes.normal, A = p.array, N = n.array;
    for (let e = -1, b0 = 0; e < 2; e += 2, b0 += row * (V + 1) * 3) {
      const ph = e * 0.8;
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { // PlaneGeometry 的顺序：从上往下、从左往右
        const u = i / U, v = j / V, o = b0 + (j * row + i) * 3, b = v ** 1.7 * B, w = 0.56 + b * 0.24, wave = Math.sin(t * 5.4 - v * 4.2 + u * 1.7 + ph), wv2 = Math.sin(t * 3.3 - v * 2.6 + u * 3.1 + ph * 2);
        A[o] = e * (W / 2 - 0.12 + 0.46 * b + u * w + 0.07 * b * wv2); A[o + 1] = H + 0.01 - v * (1.42 - b * 0.3) + b * 0.1 * wave; A[o + 2] = 0.57 + b * (0.95 - 0.35 * u) + b * 0.2 * wave + Math.sin(u * 19 + v * 1.4) * (0.042 + 0.03 * v) + sl * wv2 * v;
      }
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { // 法线用相邻点的差，不走 computeVertexNormals（它每次都新建一堆向量）；左边那幅是镜像的，法线跟着三角形的朝向走，别再翻一次
        const o = b0 + (j * row + i) * 3, l = i ? o - 3 : o, r = i < U ? o + 3 : o, up = j ? o - row * 3 : o, dn = j < V ? o + row * 3 : o;
        const ax = A[r] - A[l], ay = A[r + 1] - A[l + 1], az = A[r + 2] - A[l + 2], bx = A[up] - A[dn], by = A[up + 1] - A[dn + 1], bz = A[up + 2] - A[dn + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const q = 1 / (Math.hypot(x, y, z) || 1); N[o] = x * q; N[o + 1] = y * q; N[o + 2] = z * q;
      }
    }
    p.needsUpdate = n.needsUpdate = true;
  }
  _chips(t) {
    for (let i = 0; i < this.n; i++) { const c = this.chip[i], u = clamp(t / c.dur, 0, 1), k = 1 - (1 - u) ** 1.2; _v.set(c.x + (c.tx - c.x) * k, c.y * (1 - u * u) + 0.02 + c.up * 2 * u * (1 - u), c.tz * k); if (u >= 1) _q.setFromEuler(_e.set(-PI / 2, 0, c.yaw)); else _q.setFromAxisAngle(c.ax, c.yaw + c.spin * t); this.chips.setMatrixAt(i, _m.compose(_v, _q, _s.setScalar(c.s))); }
    this.chips.instanceMatrix.needsUpdate = true;
  }
  /** seen：窗在不在画面里。不在就不动窗帘，省下那几百个点 */
  update(dt, seen) {
    this.clock += dt; if (this.t < 0) { if (seen && (this._idle = !this._idle)) this._cloth(0.07 + 0.03 * Math.sin(this.clock * 1.3)); return; } // 没开窗时只有一点点动，隔帧算一次
    this.t += dt; const t = this.t, open = 1 - Math.exp(-t * 11) * Math.cos(t * 13), gust = Math.sin(this.clock * 1.9) * 0.5 + Math.sin(this.clock * 4.3) * 0.3; // 窗扇甩开会过头再荡回来，之后被风推着轻轻晃
    for (const s of this.sash) { const a = (s.s < 0 ? 1.62 : 1.74) * open + gust * 0.045; s.g.rotation.y = s.s < 0 ? -a : PI + a; s.g.rotation.z = s.s > 0 ? 0.05 * Math.min(1, t * 4) : 0; } // 右边那扇掉了个合页，歪一点
    const f = Math.min(1, t / FALLOUT), hop = t > FALLOUT ? Math.abs(Math.sin((t - FALLOUT) * 19)) * 0.1 * Math.exp(-(t - FALLOUT) * 9) : 0; this.sill.rotation.x = -(PI / 2) * f * f + hop; // 落地弹一下
    this.up.value = Math.min(1, t * 7); this.uk.value = smooth(Math.min(1, t * 2.2)) * (1 + 0.04 * gust);
    if (t < 1.1) { this._chips(t); this._land = false; } else if (!this._land) { this._land = true; this._chips(9); }
    if (seen) this._cloth(1 + 0.16 * gust + 0.75 * Math.exp(-t * 3.2) * Math.min(1, t * 14) - Math.exp(-t * 14));
  }
}

// ---------------------------------------------------------------- 车尾的圈
/** 响铃后画在车尾地上：能扑的范围。站进去就亮满 */
const RINGF = `uniform float k, t, on; void main(){ vec2 p = (v - .5) * 2.; float r = length(p), a = atan(p.x, -p.y); if (r > 1.) discard; float w = fwidth(r) * 1.5;
  float ring = smoothstep(.86 - w, .86, r) * dn(.985 - w, .985, r) * smoothstep(-.05, .05, sin(a * 12. + t * 1.6)); float go = fract(t * .8), ch = dn(0., .05, abs(r - (1. - go) * .8) - .02) * (1. - go) * .8;
  float A = (max(ring, ch) + on * .22 * (1. - r * .5)) * k * dn(1.2, 1.75, abs(a)); vec3 c = mix(vec3(.05, 1.25, .8), vec3(1.5, 1.25, .35), on); gl_FragColor = vec4(c * A, A * .7); }`;
export class LeapPad {
  constructor(x, z, r) { this.u = { k: { value: 0 }, t: { value: 0 }, on: { value: 0 } }; const m = (this.root = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2), sheet(RINGF, this.u))); m.position.set(x, 0.055, z); m.renderOrder = 3; this.late = [m]; }
  hide() { this.root.visible = false; }
  update(dt, t, show, can) { const u = this.u; u.k.value = clamp(u.k.value + (show ? dt : -dt) * 2.5, 0, 1); this.root.visible = u.k.value > 0; u.t.value = t; u.on.value += ((can ? 1 : 0) - u.on.value) * Math.min(1, dt * 9); }
}

/**
 * 车旁地上的字：抱着镇店货逃命时，“装车”换成“扑上车”，驾驶门前那块红圆牌“上车”盖掉——它最红最亮，会把人往坐不进去的地方带。
 * 两张图都借装车牌的材质画，不多一种着色器；新图进场时就传进显卡
 */
export class Plates {
  constructor(S) {
    const pad = (this.pad = S.level.floor.group.getObjectByName('loadpad')), v = S.grid.van, old = (this.old = pad.material.map), R = S.engine.renderer; this.on = false; this.k = 0;
    const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = old.anisotropy; R?.initTexture(t); return t; };
    this.leap = tex(old.image.width, old.image.height, (g, w, h) => { const M = w / 3.9; g.drawImage(old.image, 0, 0); g.fillStyle = '#2c2324'; g.fillRect(0.4 * M, h - 1.5 * M, w - 0.8 * M, 1.12 * M); fitText(g, '扑上车', w / 2, h - 0.88 * M, w - 0.86 * M, 1.02 * M, { color: '#ffd257' }); });
    const m = pad.material.clone(); m.opacity = 0; m.map = tex(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, w * 0.41, w / 2, w / 2, w * 0.5), r = makeRng(5); g.fillStyle = 'rgb(96,102,107)'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(58,62,68,.28)' : 'rgba(140,148,150,.22)'; g.fillRect(r() * w, r() * w, 1.6, 1.6); } q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(0, 0, w, w); }); m.roughness = 0.95; // 和旁边的柏油地一个颜色（响铃后地面压暗过，这里照压暗后的调）
    this.root = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.62).rotateX(-PI / 2), m); this.root.position.set(v.door.x, 0.013, v.door.z); this.root.receiveShadow = true; this.root.renderOrder = -1; this.root.name = 'plate-cover'; this.late = [this.root];
  }
  hide() { this.root.visible = false; }
  update(dt, on) {
    if (on !== this.on) { this.on = on; this.pad.material.map = on ? this.leap : this.old; } if (this.k === (on ? 1 : 0)) return;
    this.k = clamp(this.k + (on ? dt : -dt) * 4, 0, 1); this.root.material.opacity = this.k; this.root.visible = this.k > 0;
  }
  dispose() { this.pad.material.map = this.old; this.leap.dispose(); this.root.material.map.dispose(); }
}

/** 外墙夹在侧窗和正门中间的那一小段：从侧窗出来贴着它跑到车尾，正常高度会把人的下半身和爪印全挡住 */
export const lowWall = (G) => { for (const w of G.walls) if (w.dir === 'h' && w.j === WINDOW.cz && w.a > WINDOW.cx && w.b < CUTS.front.cx0) { w.h = 1.12; w.tall = 0; } };
/** 正门的残骸别落在这些地方：侧窗里外、窗到车尾的那条路、正门卷闸底下。[x0, z0, x1, z1] */
export const wreckKeepOut = (G, win) => { const f = G.front, x = G.X(win.cx), z = f.z; return [[x - 1.5, z - 3.4, x + 1.5, z + 3.6], [x - 1.2, z - 3.2, f.x0 + 0.6, z - 1.2], [f.x0 - 0.2, z - 0.4, f.x1 + 0.2, z + 0.8]]; };

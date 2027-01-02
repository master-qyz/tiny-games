// 正式游戏的六种鱼各长什么样：沙丁、小鱼、大鲯鳅、金枪鱼、海鲈、星空鱼。海里的（fishes.ts）、秤上摊上烤架上的都从这儿拿，同一种鱼共用一份网格和贴图。
// 都套着 fishes-coat.ts 那层皮：潜在深处让海水吃掉颜色、翻白、带伤，六种鱼一个演法，着色器也只编一份（星空鱼、烤着的那块另编）。
import * as THREE from 'three';
import type { FishLook, Species } from '../src/core/types';
import { SPECIES_MAP } from '../src/data/species';
import type { Stage } from '../src/game/stage';
import type { FishView } from '../src/render/api';
import { ANAT } from '../src/render/fish/anatomy';
import { createFish } from '../src/render/fish/index';
import { U } from '../src/render/shared';
import { dress, type Skin } from '../ride/splash';
import { Hide, LOOK } from './fishes-coat';
import { Pen, paint } from './set-pen';

type C3 = [number, number, number];
/** 有身子的鱼。rig（动次的船）和 glim（小银鱼）没有：一个只见黑影，一个由别人画 */
export type Meat = 'sard' | 'fry' | 'mahi' | 'tuna' | 'bass' | 'star';
/** 表里写的是平时看的颜色，着色器里要的是线性的 */
const hx = (n: number): C3 => [16, 8, 0].map((b) => { const v = ((n >> b) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as C3;

// ───── 骨架 ─────
// 解剖表是按名字查的，表里没有的现加一行，不影响原来那些鱼
const bones = ANAT as Record<string, unknown>;
bones.seabass = { // 海鲈：大嘴、下颌略翘、背微弓、两段背鳍、尾柄粗、叉尾
  end: 0.84, T: [[0, 0.07], [0.04, 0.17], [0.1, 0.28], [0.2, 0.42], [0.32, 0.5], [0.46, 0.46], [0.62, 0.3], [0.76, 0.17], [0.84, 0.15]], B: [[0, 0.11], [0.04, 0.22], [0.1, 0.33], [0.22, 0.45], [0.36, 0.5], [0.5, 0.45], [0.64, 0.28], [0.76, 0.16], [0.84, 0.14]],
  eye: [0.105, 1.15, 0.0175], mouth: [0, 0.118, 1.52, 1.95, 0.75], lip: 1.35, dorsal: ['split', 0.3, 0.46, 0.115], anal: [0.6, 0.12, 0.085, 'triangle'], pec: [0.012, 1.9, 0.13, 'round'], pelv: [0.33, 0.1], tail: 'fork', ts: 0.19, tile: ['scale', 48, 0.7] };
bones.smallfry = { eye: [0.125, 1.05, 0.03], mouth: [0, 0.07, 1.62, 1.42, 0.6], lip: 1.3, dorsal: ['spiny', 0.26, 0.47, 0.13], tail: 'fan' }; // 礁柱底下的小肥鱼：圆墩墩、大眼睛、嘴角往上

// ───── 花色 ─────
/** 一套花色：背、侧、腹、鳍，花纹色，鳍梢色，描边；pat 双条、虎斑、光点、宽带各几成；misc 细点几成、（空着）、鳍多大、身子多粗、（空着）；cut 背到侧、侧到腹在哪儿过渡 */
interface Dye { back: C3; side: C3; belly: C3; fin: C3; ink: C3; lamp: C3; hot: C3; edge: C3; neb?: C3; bar?: C3; glow?: C3; pat?: [number, number, number, number]; misc: [number, number, number, number, number]; cut: [number, number, number, number] }
/** 排成 fishes-coat.ts 里那一长串的次序 */
const flat = (c: Dye) => new Float32Array([...c.back, ...c.side, ...c.belly, ...c.fin, ...c.ink, ...c.lamp, ...c.hot, ...c.edge, ...(c.neb ?? [0, 0, 0]), ...(c.bar ?? [0, 0, 0]), ...(c.glow ?? [0, 0, 0]), ...(c.pat ?? [0, 0, 0, 0]), ...c.misc, ...c.cut]);
const DYES: Record<Exclude<Meat, 'mahi'>, Dye> = {
  sard: { back: [0, 0.3, 0.66], side: [0.66, 0.9, 1], belly: [1, 1, 1], fin: [1, 0.5, 0.12], ink: [1, 0.25, 0.6], lamp: [1, 0.72, 0.3], hot: hx(0x3fa0ff), edge: [0.9, 1.1, 1.25], misc: [0.35, 0, 1, 1, 0], cut: [0.16, 0.36, 0.56, 0.8] },
  fry: { back: hx(0xff6a14), side: hx(0xffb52e), belly: hx(0xfff1c9), fin: hx(0xff5130), ink: hx(0xd63c1e), lamp: hx(0xffe14a), hot: hx(0xffa030), edge: [1.1, 1.05, 0.95], pat: [0, 0, 0, 0.9], misc: [0, 0, 1, 1, 0], cut: [0.1, 0.34, 0.62, 0.86] },
  tuna: { back: hx(0x0b2a6e), side: hx(0xb7d3ec), belly: [1, 1, 1], fin: hx(0xffb41a), ink: hx(0x0b2a6e), lamp: hx(0xffe066), hot: hx(0x3fa0ff), edge: [0.9, 1.1, 1.25], misc: [0, 0, 1, 1, 0], cut: [0.24, 0.4, 0.56, 0.8] },
  bass: { back: hx(0x3a424c), side: hx(0xcdd0d4), belly: [1, 1, 0.98], fin: hx(0x626c78), ink: hx(0x1a1f28), lamp: hx(0xb9c2cc), hot: hx(0x7dd8ff), edge: [1, 1.08, 1.12], misc: [0.9, 0, 1, 1, 0], cut: [0.12, 0.36, 0.58, 0.82] },
  // 照分镜图：身子深蓝紫撒星，鳍亮蓝镶边
  star: { back: hx(0x0a0a30), side: hx(0x16145a), belly: hx(0x3a4fb8), fin: hx(0x1f3cff), ink: hx(0x8fd8ff), lamp: hx(0x9fe6ff), hot: hx(0x3ca8ff), edge: [0.45, 0.85, 1.35], neb: hx(0x8f5bff), bar: hx(0x3c9cff), glow: [0, 1, 0.9], misc: [0, 0, 1, 1, 0], cut: [0.12, 0.36, 0.6, 0.86] },
};
/** 皮照自己的颜色表画，不认脾气、不分档。烘在贴图里的底色也是自己那四样：那层皮要拿底色把明暗除出来，对不上眼圈就发黄 */
class Dyed extends Hide {
  constructor(m: THREE.Material, line: THREE.Mesh | null, u: (n: string) => THREE.Vector4 | null, l: FishLook, d: Dye) {
    super(m, line, 'mahi', u('uNe'), u('uNeC'), u('uGlowA')); this.spot = 0; this.wear(flat(d), 0, 0, true); const c = l.col, own = { value: [c.back, c.side, c.belly, c.fin].map((v) => new THREE.Vector3(...v)) }, prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.uP0 = own; };
  }
  /** 换不了脾气，也没有别的档 */ override step() { /* 就这一身 */ }
}
const GATE = 'outgoingLight = rideWet(', slip = (m: THREE.Material, tag: string, u: Record<string, THREE.IUniform>, pars: string, code: string) => { const prev = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '|' + tag; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); if (!s.fragmentShader.includes(GATE)) console.warn('鱼皮接不上了：' + tag); s.fragmentShader = s.fragmentShader.replace('void main() {', () => pars + '\nvoid main() {').replace(GATE, () => code + '\n ' + GATE); }; };
/** 星空鱼再加一层：x 细碎的星、y 鳍透亮、z 边上镶的那道冷光，各几成；w 离得多远：远了星星挤成一片白，像条银鱼，压下去，只剩一身蓝紫带几点亮 */
function starry(m: THREE.Material) {
  const v = new THREE.Vector4(1, 0.9, 1, 0); slip(m, 'star', { uStar: { value: v } }, 'uniform vec4 uStar;', /* glsl */ `{ float q_ = isFin ? clamp(-vFade.z - 0.05, 0.0, 1.0) : 0.0, e_ = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
  vec2 p_ = isFin ? vec2(vFade.y * 40.0, q_ * 9.0) : vec2(vFade.y * 44.0, gY * 15.0 + gQ * 31.0); float a_ = stars_(p_, 0.45) + 0.7 * stars_(p_ * 1.9 + 7.0, 0.5);
  if (uStar.w > 0.0) outgoingLight = mix(outgoingLight, outgoingLight * 0.3 + (uStar.y + 0.15) * (isFin ? vec3(0.03, 0.14, 0.5) : mix(vec3(0.14, 0.04, 0.4), vec3(0.02, 0.06, 0.34), smoothstep(0.1, 0.5, vFade.y))), uStar.w);
  outgoingLight += uStar.x * (1.0 - 0.8 * uStar.w) * vec3(0.8, 0.92, 1.0) * a_ * (isFin ? 0.5 : 1.0);
  if (isFin && vFade.z < -0.01) { float r_ = 0.5 + 0.5 * fT1.b; outgoingLight += uStar.y * mix(uPa[6], uHotB, 0.3 + 0.7 * q_) * (0.16 + 0.5 * q_ * q_) * r_ + uStar.y * uPa[5] * smoothstep(0.86, 1.0, q_) * 0.9; }
  else if (!isFin) outgoingLight += uStar.z * uHotB * pow(e_, 2.5) * 0.9; }`); return v;
}
/** 烤：x 烤熟几成（颜色往焦黄走）、y 烤痕几成。ember 烤痕里头透着炭火似的橘红（星空鱼身子深，烤黑的道子看不出来） */
function grilled(m: THREE.Material, ember: boolean) {
  const v = new THREE.Vector4(0, 0, 0, 0); slip(m, ember ? 'ember' : 'cook', { uCook: { value: v } }, 'uniform vec4 uCook;', /* glsl */ `if (uCook.x + uCook.y > 0.0) { float v_ = fract(vFd.y / uNe.w), y_ = 2.0 * min(v_, 1.0 - v_), n_ = texture2D(uFxT, vFd.xy * 0.9).r, l_ = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.15, 0.82, 0.5) + l_ * vec3(0.5, 0.2, 0.03), uCook.x * (isFin ? 0.75 : 0.35 + 0.35 * smoothstep(0.35, 0.8, y_ + 0.5 * (n_ - 0.5))));
  float x_ = vFade.y * 6.6 + y_ * 0.9 + 0.16 * (n_ - 0.5), t_ = abs(fract(x_) - 0.5), a_ = fwidth(x_), in_ = smoothstep(0.26, 0.29, vFade.y) * smoothstep(0.76, 0.72, vFade.y) * (isFin ? 0.0 : 1.0) * smoothstep(0.1, 0.2, y_) * smoothstep(0.95, 0.85, y_), k_ = (1.0 - smoothstep(0.1 - a_, 0.14 + a_, t_)) * in_, e_ = (1.0 - smoothstep(0.12, 0.26, t_)) * in_;
  outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + uSunCol * vec3(0.5, 0.2, 0.03) * 0.5, e_ * 0.7 * uCook.y); outgoingLight = mix(outgoingLight, vec3(0.02, 0.009, 0.004), k_ * 0.92 * uCook.y);${ember ? ' outgoingLight += vec3(1.1, 0.34, 0.03) * (1.0 - smoothstep(0.02, 0.12, t_)) * in_ * (0.5 + 0.8 * n_) * uCook.y;' : ''} }`); return v;
}

// ───── 造型 ─────
type Lite = Pick<Species, 'id' | 'look' | 'tier' | 'clan'>;
const S = (id: string) => SPECIES_MAP.get(id)!, /** 花纹、荧光都归那层皮画，贴图里只烘底色 */ plain = (l: FishLook): FishLook => ({ ...l, pat: undefined, glow: undefined, irid: 0.25, shine: 0.4 });
const four = (k: keyof typeof DYES): FishLook['col'] => ({ back: DYES[k].back, side: DYES[k].side, belly: DYES[k].belly, fin: DYES[k].fin });
/** 银灰的大海鲈。背后面不长小离鳍（slab 的骨架没有） */
const BASS: FishLook = plain({ body: 'slab', h: 0.255, w: 0.155, head: 0.285, jaw: 0.35, eye: 1, tail: 'fork', tailSize: 1.1, dorsal: { shape: 'split', size: 1.15 }, col: { back: hx(0x3b4450), side: hx(0xc6ccd2), belly: hx(0xfdfdf8), fin: hx(0x5c6872), eye: hx(0xf0c040) } });
/** len 是捏的时候多长（放大缩小看用的人），near 是默认捏多细 */
const STOCK: Record<Meat, { sp: Lite; len: number; near: 1 | 2 }> = {
  sard: { len: 1.25, near: 1, sp: { id: 'sardine', tier: 1, clan: 'silver', look: plain({ ...S('sardine').look, col: four('sard') }) } },
  fry: { len: 1.1, near: 1, sp: { id: 'smallfry', tier: 2, clan: 'reef', look: plain({ body: 'slab', h: 0.43, w: 0.22, head: 0.33, eye: 1.25, belly: 0.25, tail: 'fan', tailSize: 1.05, dorsal: { shape: 'spiny', size: 1.05 }, pectoral: 1.1, col: { back: hx(0xff7a1c), side: hx(0xffb52e), belly: hx(0xfff1c9), fin: hx(0xff5a3c) } }) } },
  mahi: { len: 3.3, near: 2, sp: { id: 'mahi', tier: S('mahi').tier, clan: S('mahi').clan, look: { ...S('mahi').look, ...LOOK.mahi } } },
  // 身板就用黄鳍金枪的（锥头、尾柄细、月牙尾、两排小离鳍），去掉荧光，鳍收一点
  tuna: { len: 4.4, near: 2, sp: { id: 'yellowfin', tier: 5, clan: 'hunter', look: plain({ ...S('yellowfin').look, h: 0.275, w: 0.215, head: 0.27, eye: 0.95, tailSize: 1.2, dorsal: { shape: 'split', size: 1.25 }, anal: 1.7, pectoral: 1.2, col: { back: hx(0x0a2260), side: hx(0x9fc0e4), belly: hx(0xf7fbff), fin: hx(0xffa800) } }) } },
  bass: { len: 3.8, near: 2, sp: { id: 'seabass', tier: 4, clan: 'hunter', look: BASS } },
  // 海鲈的身板，背鳍拉长、尾巴大一号
  star: { len: 5, near: 2, sp: { id: 'seabass', tier: 6, clan: 'hunter', look: { ...BASS, body: 'fusiform', col: { back: hx(0x1a1a66), side: hx(0x2c2c9a), belly: hx(0x6a7ce0), fin: hx(0x3c5cff), eye: hx(0x7fe8ff) }, h: 0.27, tailSize: 1.35, dorsal: { shape: 'split', size: 1.5 }, pectoral: 1.5, pelvic: 1.3, anal: 1.3 } } },
};

/** 一条捏好的鱼。v.object 摆哪儿、多大看用的人；pec 左右胸鳍、mo 张嘴收鳍；star 星空那层各几成；cook 烤熟几成、烤痕几成（要了 cooked 才有） */
export interface Made { v: FishView; skin: Skin; hide: Hide; mesh: THREE.Mesh; pec: THREE.Vector4; mo: THREE.Vector4; star: THREE.Vector4 | null; cook: THREE.Vector4 | null }
/** 鱼模型的骨头、鳍、频谱条那些数都藏在着色器里，借深度材质编译那一下拿出来 */
export const probe = (q: THREE.Mesh) => { const fake = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' }; q.customDepthMaterial?.onBeforeCompile(fake as unknown as THREE.WebGLProgramParametersWithUniforms, null!); return (n: string) => (fake.uniforms[n]?.value as THREE.Vector4 | undefined) ?? null; };
/** 捏一条。detail 2 两万面（特写、海里的大鱼），1 四千面，0 三百面、没描边（一筐里的）；cooked 给个数就能烤，往后改 cook.x / cook.y */
export function make(k: Meat, o: { detail?: 0 | 1 | 2; cooked?: number; seed?: number } = {}): Made {
  const { sp, len, near } = STOCK[k], detail = o.detail ?? near, v = createFish(sp, len, { detail, seed: o.seed ?? 3 }); let mesh!: THREE.Mesh; v.object.traverse((q) => { if ((q as THREE.Mesh).isMesh) mesh = q as THREE.Mesh; }); const skin = dress(v.object, detail > 0), u = probe(mesh), m = mesh.material as THREE.Material;
  const hide = k === 'mahi' ? new Hide(m, skin.line, 'mahi', u('uNe'), u('uNeC'), u('uGlowA')) : new Dyed(m, skin.line, u, sp.look, DYES[k]); hide.step('high', 0, 0, true); hide.veil(2, 0, 0, 0, 0, 0, 0); hide.mood(0, 0, 0); skin.edge.copy(hide.edge); const star = k === 'star' ? starry(m) : null; if (star) hide.dusk = 0.6; const cook = o.cooked === undefined ? null : grilled(m, k === 'star'); cook?.set(o.cooked!, o.cooked!, 0, 0);
  v.object.traverse((q) => { q.castShadow = false; }); return { v, skin, hide, mesh, pec: u('uPec') ?? new THREE.Vector4(), mo: u('uMo') ?? new THREE.Vector4(), star, cook };
}
/** 摆着不动的（秤上、摊上、烤架上）：长 size 米，把身子摆顺、鳍收好，往后不用再管它。朝向：头朝 -z，背朝 +y */
export function still(m: Made, size: number, jaw = 0.2, turn = 0.08) { for (let i = 0; i < 60; i++) m.v.update({ dt: 1 / 60, t: i / 60 } as never, { speed: 0, turn, jaw }); m.pec.x = m.pec.y = -0.25; m.pec.z = 1; m.v.object.scale.setScalar(size / m.v.length); m.skin.sea.value = -99; m.skin.back.value = size * 0.12; m.skin.k.set(1, 0, 0.9, 0); }
/** 描边在屏幕上总有两个来像素宽。镜头动的时候每帧叫一下；v.object 得先摆好 */
export function trim(m: Made, st: Stage) { const c = st.engine.camera, H = Math.max(1, U.uRes.value.y), o = m.v.object; o.getWorldPosition(P0); const px = (o.scale.z * m.v.length * c.projectionMatrix.elements[5]! * H * 0.5) / Math.max(0.5, P0.distanceTo(c.position)); m.skin.w.value = (2 * Math.min(3, Math.max(0.4, px * 0.014)) * (H / 450) * 0.62) / H; }
const P0 = new THREE.Vector3();

// ───── 挂在嘴上的漂 ─────
/** 线断那回它扯走的黄漂。上头那根细杆就是剩下的一截线：出了水吊在嘴角晃，在水里就浮在嘴边的海面上跟着走。一片海只有一条，只画一次 */
export class Bob {
  private mesh: THREE.Mesh; private live = false; private at = new THREE.Vector3(); private v = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private air = 0;
  constructor(private st: Stage) {
    const p = new Pen(), Y: C3 = hx(0xffc61a), W: C3 = [1, 1, 1]; p.ink(Y); p.shell(0, 0, 9, 14, (j) => { const a = (j / 8) * Math.PI; return [0.17 * Math.sin(a) + 0.001, -0.17 * Math.cos(a) * 1.12 - 0.19]; }); const c = p.col; for (let i = 0; i < p.n; i++) { const y = p.pos[i * 3 + 1]!, k = y < -0.24 ? W : y > -0.045 ? W : Y; for (let n = 0; n < 3; n++) c[i * 3 + n] = k[n]!; } p.ink(W); p.shell(0, 0, 2, 6, (j) => [0.016, j ? 0.36 : -0.03]);
    this.mesh = new THREE.Mesh(p.pack(), paint({ rough: 0.35, react: 0.3 })); this.mesh.visible = false; st.engine.scene.add(this.mesh);
  }
  hide() { this.mesh.visible = false; this.live = false; }
  reset() { this.hide(); }
  /** m 是嘴，dir 鱼头朝哪边，k 露出来几成 */
  step(m: THREE.Vector3, dir: THREE.Vector3, k: number, dt: number) {
    const sea = this.st.seaAt(m.x, m.z), out = m.y > sea + 0.3, o = this.mesh, c = this.st.engine.camera, far = Math.max(0.5, this.at.distanceTo(c.position)), s = k * Math.min(2.6, Math.max(1, (26 * far) / (0.34 * c.projectionMatrix.elements[5]! * innerHeight))) /* 老远也得有十来个点那么大：玩家靠它认出就是那条 */, L = 0.55 * s; if (k < 0.02) { this.hide(); return; }
    if (!this.live) { this.live = true; this.at.copy(m); this.at.y = out ? m.y - L : sea; this.v.set(0, 0, 0); this.air = out ? 1 : 0; } const h = Math.min(0.05, dt), q = this.at; this.air += ((out ? 1 : 0) - this.air) * (1 - Math.exp(-12 * dt)); if (q.distanceTo(m) > 9) { q.copy(m); this.v.set(0, 0, 0); }
    if (h > 1e-5) { // 出水是个小摆锤，在水里是被一截短线牵着的浮子
      const r = out ? L : 0.55 + Math.max(0, sea - m.y) * 1.1; P0.copy(q); this.v.y -= out ? 9.8 * h : 0; this.v.multiplyScalar(Math.exp((out ? -0.9 : -3) * h)); q.addScaledVector(this.v, h); if (!out) { const y = this.st.seaAt(q.x, q.z) + 0.05; q.y += (y - q.y) * (1 - Math.exp(-16 * h)); q.addScaledVector(dir, -0.25 * h); } P1.copy(q).sub(m); const l = P1.length(); if (l > r || out) q.copy(m).addScaledVector(P1, r / Math.max(1e-3, l)); this.v.copy(q).sub(P0).divideScalar(h).clampLength(0, 26); }
    P1.copy(m).sub(q).normalize(); P2.set(-this.v.x * 0.03, 1, -this.v.z * 0.03).normalize(); this.up.copy(P2).lerp(P1, this.air).normalize();
    o.quaternion.setFromUnitVectors(UP, this.up); o.scale.setScalar(s); o.position.copy(q).addScaledVector(this.up, 0.19 * s); o.visible = true;
  }
}
const P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

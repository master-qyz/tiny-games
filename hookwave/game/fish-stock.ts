// 正式游戏的几种鱼：小鱼、金枪鱼、大海鲈、星空鱼的造型数字，和现成花色怎么套上去。秤上、摊上、烤架上的鱼也从这儿拿。
import * as THREE from 'three';
import type { FishLook, Species } from '../src/core/types';
import { SPECIES_MAP } from '../src/data/species';
import { createFish } from '../src/render/fish/index';
import { ANAT } from '../src/render/fish/anatomy';
import { Hide, LOOK as SEA, type Hue } from './fishes-coat';
import { dress, type Skin } from '../ride/splash';
import type { FishView } from '../src/render/api';
type C3 = [number, number, number];
export type Lite = Pick<Species, 'id' | 'look' | 'tier' | 'clan'>;
const hx = (n: number): C3 => [16, 8, 0].map((b) => { const v = ((n >> b) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as C3;
// 新解剖：表里没有的 id 现加一行，不影响旧鱼（按 id 查表）
(ANAT as Record<string, unknown>).seabass = { // 海鲈：大嘴、下颌略翘、背微弓、两段背鳍、尾柄粗、叉尾
  end: 0.84, T: [[0, 0.07], [0.04, 0.17], [0.1, 0.28], [0.2, 0.42], [0.32, 0.5], [0.46, 0.46], [0.62, 0.3], [0.76, 0.17], [0.84, 0.15]], B: [[0, 0.11], [0.04, 0.22], [0.1, 0.33], [0.22, 0.45], [0.36, 0.5], [0.5, 0.45], [0.64, 0.28], [0.76, 0.16], [0.84, 0.14]],
  eye: [0.105, 1.15, 0.0175], mouth: [0, 0.118, 1.52, 1.95, 0.75], lip: 1.35, dorsal: ['split', 0.3, 0.46, 0.115], anal: [0.6, 0.12, 0.085, 'triangle'], pec: [0.012, 1.9, 0.13, 'round'], pelv: [0.33, 0.1], tail: 'fork', ts: 0.19, tile: ['scale', 48, 0.7] };
(ANAT as Record<string, unknown>).smallfry = { // 礁柱底下的小肥鱼：圆墩墩、大眼睛
  eye: [0.125, 1.05, 0.03], mouth: [0, 0.07, 1.5, 1.85, 0.6], lip: 1.3, dorsal: ['spiny', 0.26, 0.47, 0.13], tail: 'fan' };
export const STOCK: Record<string, { sp: Lite; len: number }> = {};
const S = (id: string) => SPECIES_MAP.get(id)!;
const lite = (id: string, look: FishLook, tier: Species['tier'] = 4, clan: Species['clan'] = 'hunter'): Lite => ({ id, look, tier, clan });
const add = (k: string, sp: Lite, len: number) => { STOCK[k] = { sp, len }; };
add('sardine', lite('sardine', { ...S('sardine').look, col: { back: [0, 0.3, 0.66], side: [0.72, 0.95, 1], belly: [1, 1, 1], fin: [1, 0.5, 0.12] }, pat: { kind: 'spots', scale: 12, amt: 0.35, col: [1, 0.25, 0.6] }, shine: 0.3, irid: 0.6 }, 1, 'silver'), 1.25);
add('mahi', lite('mahi', { ...S('mahi').look, ...SEA.mahi }), 3.3);
add('mako', lite('mako', { ...S('mako').look, ...SEA.mako }), 5.2);
for (const k of ['yellowfin', 'bluefin', 'stripedbass', 'surfbass', 'snook', 'redsnapper', 'puddlecarp', 'clownfish', 'grouper', 'mackerel']) add('data-' + k, S(k), S(k).len[1]);
// ── 金枪鱼：身板直接用 yellowfin 的解剖（锥头、尾柄细、月牙尾、两排小离鳍），颜色去掉荧光，鳍收一点
export const TUNA: FishLook = { ...S('yellowfin').look, h: 0.275, w: 0.215, head: 0.27, eye: 0.95, tailSize: 1.2, dorsal: { shape: 'split', size: 1.25 }, anal: 1.7, pectoral: 1.2, col: { back: hx(0x0a2260), side: hx(0x9fc0e4), belly: hx(0xf7fbff), fin: hx(0xffa800), accent: hx(0xffb400) }, pat: { kind: 'counter', amt: 0.9 }, glow: undefined, shine: 0.45, irid: 0.3 };
add('tuna', lite('yellowfin', TUNA, 5), 4.4);
// ── 大海鲈：银灰绿、背上几粒黑点
export const BASS: FishLook = { body: 'fusiform', h: 0.255, w: 0.155, head: 0.285, jaw: 0.35, eye: 1, tail: 'fork', tailSize: 1.1, dorsal: { shape: 'split', size: 1.15 }, col: { back: hx(0x3b4450), side: hx(0xc6ccd2), belly: hx(0xfdfdf8), fin: hx(0x5c6872), eye: hx(0xf0c040) }, pat: { kind: 'stripesH', scale: 6, amt: 0.25, col: hx(0x232b33) }, shine: 0.45, irid: 0.25 };
add('bass', lite('seabass', BASS), 3.8);
// ── 小鱼：礁柱底下那种，橙黄、胖、大眼
export const FRY: FishLook = { body: 'slab', h: 0.43, w: 0.22, head: 0.33, eye: 1.25, belly: 0.25, tail: 'fan', tailSize: 1.05, dorsal: { shape: 'spiny', size: 1.05 }, pectoral: 1.1, col: { back: hx(0xff7a1c), side: hx(0xffb52e), belly: hx(0xfff1c9), fin: hx(0xff5a3c) }, pat: { kind: 'stripesV', scale: 6, amt: 0.5, col: hx(0xe2482a) }, shine: 0.2, irid: 0.15 };
add('fry', lite('smallfry', FRY, 2, 'reef'), 1.1);
// ── 同一副身板换上「可现画」的底色（跟 mahi 烘的一样），好穿 Hide 的花色
const paintable = (l: FishLook): FishLook => ({ ...l, pat: undefined, glow: undefined, irid: 0.25, shine: 0.4 });
/** Hide 拿 uP0 把烘好的底色除掉、只留明暗。它写死了 mahi、mako 两套；这里在它外面再包一层，换成这条鱼自己烘的四色。眼圈不归 Hide 画，这样就不会留一圈黄绿 */
const rebase = (m: THREE.Material, l: FishLook) => { const prev = m.onBeforeCompile, c = l.col, u = { value: [c.back, c.side, c.belly, c.fin].map((v) => new THREE.Vector3(...v)) }; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.uP0 = u; }; };
/** 星空鱼再加一层：细碎的星、鳍透亮、边上镶一道冷光。接在 Hide 的最后一句前头 */
const GATE = 'outgoingLight = rideWet(';
export function starry(m: THREE.Material) { const u = { uStar: { value: new THREE.Vector4(1, 0.9, 1, 0) } }, prev = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '|star'; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); if (!s.fragmentShader.includes(GATE)) console.warn('星空接不上了'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uStar;\nvoid main() {').replace(GATE, () => `{ float q_ = isFin ? clamp(-vFade.z - 0.05, 0.0, 1.0) : 0.0, e_ = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
  vec2 p_ = isFin ? vec2(vFade.y * 40.0, q_ * 9.0) : vec2(vFade.y * 44.0, gY * 15.0 + gQ * 31.0); float a_ = stars_(p_, 0.45) + 0.7 * stars_(p_ * 1.9 + 7.0, 0.5);
  outgoingLight += uStar.x * vec3(0.8, 0.92, 1.0) * a_ * (isFin ? 0.5 : 1.0);
  if (isFin && vFade.z < -0.01) { float r_ = 0.5 + 0.5 * fT1.b; outgoingLight += uStar.y * mix(uPa[6], uHotB, 0.3 + 0.7 * q_) * (0.16 + 0.5 * q_ * q_) * r_ + uStar.y * uPa[5] * smoothstep(0.86, 1.0, q_) * 0.9; }
  else if (!isFin) outgoingLight += uStar.z * uHotB * pow(e_, 2.5) * 0.9; }\n ` + GATE); }; return u.uStar.value; }
add('tuna-p', lite('yellowfin', paintable(TUNA), 5), 4.4); add('bass-p', lite('seabass', paintable(BASS)), 3.8); add('fry-p', lite('smallfry', paintable(FRY), 2, 'reef'), 1.1);
// 星空鱼：海鲈的身板，背鳍拉长、尾巴大一号（照 f11 第三格）
export const STAR: FishLook = { ...paintable(BASS), col: { back: hx(0x1a1a66), side: hx(0x2c2c9a), belly: hx(0x6a7ce0), fin: hx(0x3c5cff), eye: hx(0x7fe8ff) }, h: 0.27, tailSize: 1.35, dorsal: { shape: 'split', size: 1.5 }, pectoral: 1.5, pelvic: 1.3, anal: 1.3 };
add('star', lite('seabass', STAR, 6), 5);

const uni = (q: THREE.Mesh) => { const fake = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' }; q.customDepthMaterial!.onBeforeCompile(fake as unknown as THREE.WebGLProgramParametersWithUniforms, null!); return (n: string) => (fake.uniforms[n]?.value as THREE.Vector4 | undefined) ?? null; };
/** 46 个数一套花色（fishes-coat.ts 里 flat() 的次序） */
export interface Dye { back: C3; side: C3; belly: C3; fin: C3; ink: C3; lamp: C3; hot: C3; edge: C3; neb?: C3; bar?: C3; glow?: C3; pat?: [number, number, number, number]; misc?: [number, number, number, number, number]; cut?: [number, number, number, number] }
export const flat = (c: Dye) => new Float32Array([...c.back, ...c.side, ...c.belly, ...c.fin, ...c.ink, ...c.lamp, ...c.hot, ...c.edge, ...(c.neb ?? [0, 0, 0]), ...(c.bar ?? [1, 0.72, 0.05]), ...(c.glow ?? [0, 0, 0]), ...(c.pat ?? [0, 0, 0, 0]), ...(c.misc ?? [0, 0, 1, 1, 1]), ...(c.cut ?? [0.1, 0.3, 0.6, 0.85])]);
/** 表外的花色：跟 Hide.step 同样的算法，只是颜色表自己给 */
export class Dyed extends Hide {
  dye(b: Float32Array, dt = 0, now = true) { const h = this as unknown as { set: boolean; pa: THREE.Vector3[]; pw: THREE.Vector4; px: THREE.Vector4; py: THREE.Vector4; pz: THREE.Vector4; vf: THREE.Vector4; ne: THREE.Vector4 | null; glow: THREE.Vector4 | null }, a = this.cur, e = h.set && !now ? 1 - Math.exp(-1.4 * dt) : 1;
    for (let i = 0; i < 46; i++) a[i]! += (b[i]! - a[i]!) * e; h.set = true; for (let i = 0; i < 6; i++) h.pa[i]!.fromArray(a, i * 3); h.pa[6]!.fromArray(a, 24); this.hot.fromArray(a, 18); this.edge.fromArray(a, 21); h.pw.fromArray(a, 33); h.px.x = a[37]!; h.vf.x = a[30]!; h.vf.y = a[31]!; h.vf.z = a[32]!; if (h.ne) h.ne.z = a[38]!; if (h.glow) h.glow.w = 0; h.pz.x = a[39]!; h.py.fromArray(a, 42); }
}
export const DYES: Record<string, Dye> = {
  tuna: { back: hx(0x0b2a6e), side: hx(0xb7d3ec), belly: [1, 1, 1], fin: hx(0xffb41a), ink: hx(0x0b2a6e), lamp: hx(0xffe066), hot: hx(0x3fa0ff), edge: [0.9, 1.1, 1.25], cut: [0.24, 0.4, 0.56, 0.8], misc: [0, 0, 1, 1, 0.3] },
  bass: { back: hx(0x33404e), side: hx(0xc4ccd4), belly: [1, 1, 0.98], fin: hx(0x586874), ink: hx(0x141c26), lamp: hx(0xb4c6d4), hot: hx(0x7dd8ff), edge: [0.95, 1.1, 1.05], cut: [0.12, 0.36, 0.58, 0.82], misc: [0.9, 0, 1, 1, 0.3] },
  fry: { back: hx(0xff6a14), side: hx(0xffb52e), belly: hx(0xfff1c9), fin: hx(0xff5130), ink: hx(0xd63c1e), lamp: hx(0xffe14a), hot: hx(0xffa030), edge: [1.2, 1, 0.7], pat: [0, 0.0, 0, 0.9], misc: [0, 0, 1, 1, 0.3], cut: [0.1, 0.34, 0.62, 0.86] },
  // 照分镜图的星空鱼：身子深蓝紫撒星，鳍亮蓝镶边
  star: { back: hx(0x0a0a30), side: hx(0x16145a), belly: hx(0x3a4fb8), fin: hx(0x1f3cff), ink: hx(0x8fd8ff), lamp: hx(0x9fe6ff), hot: hx(0x3ca8ff), edge: [0.45, 0.85, 1.35], neb: hx(0x8f5bff), bar: hx(0x3c9cff), glow: [0, 1, 0.9], pat: [0, 0, 0, 0], misc: [0, 0, 1, 1, 0.2], cut: [0.12, 0.36, 0.6, 0.86] },
};
export interface Made { v: FishView; skin: Skin; hide: Hide | null; mesh: THREE.Mesh; pec: THREE.Vector4 | null; mo: THREE.Vector4 | null }
export function make(k: string, o: { coat?: string; detail?: 0 | 1 | 2; len?: number } = {}): Made {
  const { sp, len } = STOCK[k]!, v = createFish(sp, o.len ?? len, { detail: o.detail ?? 2, seed: 3 }); let mesh!: THREE.Mesh; v.object.traverse((q) => { if ((q as THREE.Mesh).isMesh) mesh = q as THREE.Mesh; }); const skin = dress(v.object, (o.detail ?? 2) > 0); let hide: Hide | null = null;
  const [t, c] = (o.coat ?? '').split(':'); if (o.coat || k === 'mahi' || k === 'mako') { const u = uni(mesh); if (t && DYES[t]) { const h = new Dyed(mesh.material as THREE.Material, skin.line, k === 'mako' ? 'mako' : 'mahi', u('uNe'), u('uNeC'), u('uGlowA')); h.dye(flat(DYES[t]!)); hide = h; rebase(mesh.material as THREE.Material, sp.look); if (t === 'star') { starry(mesh.material as THREE.Material); h.dusk = 0.6; } } else { hide = new Hide(mesh.material as THREE.Material, skin.line, k === 'mako' ? 'mako' : 'mahi', u('uNe'), u('uNeC'), u('uGlowA')); hide.step((t || (k === 'mako' ? 'plain' : 'high')) as Hue, Number(c ?? 0), 0, true); } hide.veil(2, 0, 0, 0, 0, 0, 0); hide.mood(0, 0, 0); skin.edge.copy(hide.edge); }
  v.object.traverse((q) => { q.frustumCulled = false; q.castShadow = false; }); const g = mesh.customDepthMaterial ? uni(mesh) : () => null; return { v, skin, hide, mesh, pec: g('uPec'), mo: g('uMo') };
}
/** 烤：x 烤熟几成（颜色往焦黄走）、y 烤痕几成、z 油光几成。跟 starry 一样接在最后一句前头，穿没穿 Hide 都能用 */
export function cooked(m: THREE.Material) { const u = { uCook: { value: new THREE.Vector4(0, 0, 0, 0) } }, prev = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '|cook'; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, u); if (!s.fragmentShader.includes(GATE)) console.warn('烤不上了'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uCook;\nvoid main() {').replace(GATE, () => `if (uCook.x + uCook.y > 0.0) { float v_ = fract(vFd.y / uNe.w), y_ = 2.0 * min(v_, 1.0 - v_), n_ = texture2D(uFxT, vFd.xy * 0.9).r, l_ = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.15, 0.82, 0.5) + l_ * vec3(0.5, 0.2, 0.03), uCook.x * (isFin ? 0.75 : 0.35 + 0.35 * smoothstep(0.35, 0.8, y_ + 0.5 * (n_ - 0.5))));
  float x_ = vFade.y * 6.6 + y_ * 0.9 + 0.16 * (n_ - 0.5), t_ = abs(fract(x_) - 0.5), a_ = fwidth(x_), in_ = smoothstep(0.26, 0.29, vFade.y) * smoothstep(0.76, 0.72, vFade.y) * (isFin ? 0.0 : 1.0) * smoothstep(0.1, 0.2, y_) * smoothstep(0.95, 0.85, y_), k_ = (1.0 - smoothstep(0.1 - a_, 0.14 + a_, t_)) * in_, e_ = (1.0 - smoothstep(0.12, 0.26, t_)) * in_;
  outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + uSunCol * vec3(0.5, 0.2, 0.03) * 0.5, e_ * 0.7 * uCook.y); outgoingLight = mix(outgoingLight, vec3(0.02, 0.009, 0.004), k_ * 0.92 * uCook.y); }\n ` + GATE); }; return u.uCook.value; }
// 两个变体：海鲈去掉小离鳍（slab 骨架）；小鱼嘴角往上
(ANAT as Record<string, unknown>).seabass2 = (ANAT as Record<string, unknown>).seabass; (ANAT as Record<string, unknown>).smallfry2 = { ...(ANAT as Record<string, object>).smallfry, mouth: [0, 0.07, 1.62, 1.42, 0.6] };
add('bass2', lite('seabass2', { ...BASS, body: 'slab' }), 3.8); add('fry2', lite('smallfry2', FRY, 2, 'reef'), 1.1);

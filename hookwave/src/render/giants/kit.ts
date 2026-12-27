// 天物画面公共件（甲乙两组共用，接口稳定，别改名）。
//  noise3 fbm Mold hide()      巨型身体：按参数面捏形、按物体坐标三平面贴细节，近看有藤壶裂纹，远看是山
//  Falls Puffs Embers Birds Halos Beam 落水、水雾 / 烟柱、火星、鸟群、光晕、光柱：各一次绘制，跟着身体走
//  Eyeball                     巨眼：眼皮、虹膜、湿光都在一个球上
//  Isle                        把海岛模块的林子、港口、地标搬到天物背上
//  Swells                      海面隆起：只管自己那几个 feature，不碰别人的
//  Cam                         运镜：常态机位 + 定时特写，出招时自动守住 viewYaw ±0.45
//  Follow                      插值小件；第一帧直接到位，开发页定格不糊
// 约定：身体各部件放进一个 Group，位姿来自 state.giant.d 的 bx by bz byaw bpitch broll（见 sim/giants/kit bodyPoint）。
import * as THREE from 'three';
import type { FightState } from '../../sim/fight/api';
import type { CameraHint, OceanApi, SurfaceFeature, ViewDeps } from '../api';
import type { EnvState, IslandDef } from '../../core/types';
import type { IslandCtx, Part } from '../land/api';
import { harborPad } from '../land/api';
import { buildFlora, buildHarbor, buildLandmark } from '../land/parts/index';
import type { FrameInfo } from '../engine';
import { clamp, damp, wrapPi } from '../../core/math';
import { hash2, Rng } from '../../core/rng';
import { GLSL_ATMOS, LAYER, U, patchMaterial, setLayer } from '../shared';
import { NEON_PARS, neonGlsl, type Neon } from './neon';
import { SURF_UNIFORMS } from '../ocean/surface';

export type V3 = [number, number, number];
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixc = (a: readonly number[], b: readonly number[], t: number): V3 => [mix(a[0]!, b[0]!, t), mix(a[1]!, b[1]!, t), mix(a[2]!, b[2]!, t)];
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ───────────── 噪声 ─────────────
const h3 = (x: number, y: number, z: number, s: number) => hash2(x + z * 157, y + z * 113, s);
export function noise3(x: number, y: number, z: number, s = 0): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const f = (kk: number) => mix(mix(h3(i, j, kk, s), h3(i + 1, j, kk, s), u), mix(h3(i, j + 1, kk, s), h3(i + 1, j + 1, kk, s), u), v); return mix(f(k), f(k + 1), w);
}
export function fbm(x: number, y: number, z: number, oct = 4, s = 0): number { let a = 0, w = 0.5, t = 0; for (let i = 0; i < oct; i++) { a += w * noise3(x, y, z, s + i * 17); t += w; w *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 4.7; z = z * 2.03 + 7.9; } return a / t; }
export const ridge = (x: number, y: number, z: number, oct = 4, s = 0) => { let a = 0, w = 0.5, t = 0; for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise3(x, y, z, s + i * 17) * 2 - 1); a += w * n * n; t += w; w *= 0.5; x = x * 2.1 + 3.1; y = y * 2.1 + 8.7; z = z * 2.1 + 1.9; } return a / t; };

/** 可平铺细节图：R 团块 G 裂隙（0 在缝里）BA 高度对 uv 的导数。全场共用一张 */
let TILE: THREE.DataTexture | null = null;
export function tileTex(): THREE.DataTexture {
  if (TILE) return TILE; const N = 256, H = new Float32Array(N * N), F = new Float32Array(N * N), C = new Float32Array(N * N), G = 12, px: number[] = [], py: number[] = [];
  for (let i = 0; i < G * G; i++) { px.push(hash2(i, 1, 5)); py.push(hash2(i, 2, 5)); }
  const per = (x: number, y: number, p: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (m: number, n: number) => hash2(((m % p) + p) % p, ((n % p) + p) % p, s); return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let f = 0, w = 0.5, p = 5; for (let o = 0; o < 6; o++) { f += w * per((x / N) * p, (y / N) * p, p, 31 + o); w *= 0.5; p *= 2; } f /= 0.984;
    const wx = (x / N) * G + (f - 0.5) * 3, wy = (y / N) * G + (per((x / N) * 7, (y / N) * 7, 7, 77) - 0.5) * 2.4, ci = Math.floor(wx), cj = Math.floor(wy); let d1 = 9, d2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = ((ci + a) % G + G) % G, j = ((cj + b) % G + G) % G, k = j * G + i, dx = ci + a + px[k]! - wx, dy = cj + b + py[k]! - wy, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const e = clamp((d2 - d1) * 1.6), q = y * N + x; F[q] = f; C[q] = e; H[q] = f * 1.05 + sstep(0, 0.3, e) * 0.17 + e * 0.05;
  }
  const out = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x, dx = H[y * N + ((x + 1) % N)]! - H[y * N + ((x + N - 1) % N)]!, dy = H[((y + 1) % N) * N + x]! - H[((y + N - 1) % N) * N + x]!; out[q * 4] = clamp((F[q]! - 0.5) * 1.7 + 0.5) * 255; out[q * 4 + 1] = C[q]! * 255; out[q * 4 + 2] = clamp(0.5 + dx * 3) * 255; out[q * 4 + 3] = clamp(0.5 + dy * 3) * 255; }
  TILE = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); TILE.wrapS = TILE.wrapT = THREE.RepeatWrapping; TILE.magFilter = THREE.LinearFilter; TILE.minFilter = THREE.LinearMipmapLinearFilter; TILE.generateMipmaps = true; TILE.anisotropy = 4; TILE.needsUpdate = true; return TILE;
}

// ───────────── 捏形 ─────────────
/** 每个顶点的外观：反照率 + [裂纹强度, 青苔, 发光, 湿滑] */
export interface Dab { c: readonly number[]; plate?: number; moss?: number; glow?: number; wet?: number }
type P = THREE.Vector3;
/** 参数曲面拼成一整块网格。顶点色 + aM 四通道，配 hide() 材质一次画完 */
export class Mold {
  pos: number[] = []; col: number[] = []; mm: number[] = []; idx: number[] = []; ex: number[] = []; private groups: [number, number][] = [];
  get n() { return this.pos.length / 3; }
  /** nu×nv 参数面；f 写位置，dab 看位置与 uv 给外观。wrap：v 方向首尾相接。ex 为附加属性（蒙皮用） */
  grid(nu: number, nv: number, f: (u: number, v: number, o: P) => void, dab: (p: P, u: number, v: number) => Dab, o: { wrap?: boolean; flip?: boolean; ex?: (u: number, v: number) => number } = {}) {
    const a = this.n, p = v3(), W = nv + 1; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; f(u, o.wrap && j === nv ? 0 : v, p); this.pos.push(p.x, p.y, p.z); const d = dab(p, u, v); this.col.push(d.c[0]!, d.c[1]!, d.c[2]!); this.mm.push(d.plate ?? 0.5, d.moss ?? 0, d.glow ?? 0, d.wet ?? 0); this.ex.push(o.ex?.(u, v) ?? 0); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = a + i * W + j; if (o.flip) this.idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); else this.idx.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
    if (o.wrap) for (let i = 0; i <= nu; i++) this.groups.push([a + i * W, a + i * W + nv]); return this;
  }
  /** 锥刺、牙、触须、木桩：沿折线的变径管 */
  tube(pts: readonly V3[], r: (t: number) => number, seg: number, dab: (p: P, t: number) => Dab, sm = 6) {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => v3(...q))), n = Math.max(2, (pts.length - 1) * sm), fr = c.computeFrenetFrames(n, false), q = v3(); return this.grid(n, seg, (u, v, o) => { const i = Math.round(u * n), a = v * TAU, k = r(u); c.getPoint(u, q); o.copy(q).addScaledVector(fr.normals[i]!, Math.cos(a) * k).addScaledVector(fr.binormals[i]!, Math.sin(a) * k); }, (p, u) => dab(p, u), { wrap: true });
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), N = new Float32Array(this.pos.length), p = this.pos, x = this.idx; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.mm, 4)); if (this.ex.some((e) => e !== 0)) g.setAttribute('aE', new THREE.Float32BufferAttribute(this.ex, 1)); g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(x, 1) : new THREE.Uint16BufferAttribute(x, 1));
    for (let i = 0; i < x.length; i += 3) { const a = x[i]! * 3, b = x[i + 1]! * 3, c = x[i + 2]! * 3, ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q]! += nx; N[q + 1]! += ny; N[q + 2]! += nz; } }
    for (const [a, b] of this.groups) for (let k = 0; k < 3; k++) { const s = N[a * 3 + k]! + N[b * 3 + k]!; N[a * 3 + k] = N[b * 3 + k] = s; }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i]!, N[i + 1]!, N[i + 2]!) || 1; N[i]! /= l; N[i + 1]! /= l; N[i + 2]! /= l; } g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.computeBoundingSphere(); return g;
  }
}

// ───────────── 巨物之皮 ─────────────
export interface HideOpts { /** 天光轮廓光，缺省 0.7。大片平的侧面斜着看会整片发白，那种给小一点 */ rim?: number;
  /** 三层细节的尺寸（米）与起伏强度：大块、中块、近看 */ size?: V3; bump?: V3;
  /** 纹理竖向压缩：<1 拉成竖纹（石柱、瀑蚀岩壁） */ ys?: number; moss?: V3; /** 裂缝里的自发光颜色（强度由 aM.z × uni.glow） */ lava?: V3; rough?: number; metal?: number;
  /** 跟拍的发光纹 */ neon?: Neon; /** 珠光：掠射角上偏向的颜色 */ sheen?: V3;
  /** 额外空气透视系数（每米），把它推远、推大 */ haze?: number;
  /** 顶点形变注入：可改 transformed 与 objectNormal 之后的 transformed */ vertPars?: string; vert?: string; fragPars?: string; frag?: string; emissive?: string; side?: THREE.Side; uniforms?: Record<string, { value: unknown }>;
}
export interface Hide { mat: THREE.MeshStandardMaterial; /** neon 发光纹亮度（1 常态，换段与大招推到 2）；glow 裂缝亮度；wet 0..1 刚出水的湿亮；pour 0..1 满身挂水；fade 0..1 隐入雾里 */ u: { neon: { value: number }; glow: { value: number }; wet: { value: number }; pour: { value: number }; fade: { value: number }; haze: { value: number }; /** 隐入雾里时比雾暗多少：1 同色，0.7 是雾里一团更黑的影子 */ dim: { value: number }; moss: { value: THREE.Vector3 }; lava: { value: THREE.Vector3 } } }
/** 涌浪高度（只取解析的四个大浪），用来把水线贴在浪上 */
export const GLSL_SEAH = 'uniform vec4 uSwA[4], uSwB[4]; float seaH(vec2 p) { float h = 0.0; for (int i = 0; i < 4; i++) h += uSwA[i].w * cos(uSwA[i].z * dot(uSwA[i].xy, p) - uSwB[i].x); return h; }';
export const SEAH_UNI = { uSwA: SURF_UNIFORMS.uSwA, uSwB: SURF_UNIFORMS.uSwB };
export function hide(o: HideOpts = {}): Hide {
  const s = o.size ?? [70, 13, 2.2], b = o.bump ?? [0.9, 0.8, 0.5], u: Hide['u'] = { neon: { value: o.neon ? 1 : 0 }, glow: { value: 0 }, wet: { value: 0 }, pour: { value: 0 }, fade: { value: 0 }, haze: { value: o.haze ?? 0 }, dim: { value: 1 }, moss: { value: v3(...(o.moss ?? [0.035, 0.06, 0.02])) }, lava: { value: v3(...(o.lava ?? [3, 0.8, 0.12])) } };
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide }), { wrap: 0.25, rim: o.rim ?? 0.7, gloss: true, react: 0.5,
    uniforms: { uNe: u.neon, uNeA: { value: v3(...(o.neon?.a ?? [0, 0, 0])) }, uNeB: { value: v3(...(o.neon?.b ?? o.neon?.a ?? [0, 0, 0])) }, uNeS: { value: o.neon?.size ?? 10 }, uNeP: { value: o.ys ?? 1 }, uNeK: { value: new THREE.Vector4(o.neon?.base ?? 0, o.neon?.amp ?? 10, o.neon?.w ?? (o.neon?.amp ?? 10) * 0.07, 0) }, uShn: { value: v3(...(o.sheen ?? [0, 0, 0])) }, uTile: { value: tileTex() }, uTs: { value: v3(1 / s[0], 1 / s[1], 1 / s[2]) }, uTb: { value: v3(...b) }, uGl: u.glow, uWe: u.wet, uPo: u.pour, uFa: u.fade, uHz: u.haze, uDi: u.dim, uMo: u.moss, uLa: u.lava, ...SEAH_UNI, ...o.uniforms },
    vertPars: `attribute vec4 aM; varying vec4 vM; varying vec3 vOp, vOn, vWn; varying float vSea; ${GLSL_SEAH} ${o.vertPars ?? ''}`,
    vert: `vM = aM; vOp = position * vec3(1.0, ${(o.ys ?? 1).toFixed(3)}, 1.0); vOn = normal; ${o.vert ?? ''} { vec4 wq_ = vec4(transformed, 1.0); vec3 wn_ = objectNormal;\n#ifdef USE_INSTANCING\n wq_ = instanceMatrix * wq_; wn_ = mat3(instanceMatrix) * wn_;\n#endif\n vSea = seaH((modelMatrix * wq_).xz); vWn = normalize(mat3(modelMatrix) * wn_); }`,
    fragPars: `uniform sampler2D uTile; uniform vec3 uTs, uTb, uMo, uLa; uniform float uGl, uWe, uPo, uFa, uHz, uDi; uniform mat3 normalMatrix; varying vec4 vM; varying vec3 vOp, vOn, vWn; varying float vSea; ${o.neon ? NEON_PARS : ''} uniform vec3 uShn, uSunCol; uniform float uNight; vec3 gN = vec3(0.0), gOn; float gCk = 1.0, gFb = 0.0, gH = 0.5, gPo = 0.0;
      vec2 tri(vec3 p, vec3 w, float k, float amp) { vec4 a = texture2D(uTile, p.zy * k), b = texture2D(uTile, p.xz * k), c = texture2D(uTile, p.xy * k); vec4 q = a * w.x + b * w.y + c * w.z; a = (a - 0.5) * w.x; b = (b - 0.5) * w.y; c = (c - 0.5) * w.z; gN -= amp * vec3(b.b + c.b, a.a + c.a, a.b + b.a); return q.rg; } ${o.fragPars ?? ''}`,
    frag: `{ gOn = vOn; vec3 w_ = pow(abs(normalize(vOn)), vec3(4.0)); w_ /= w_.x + w_.y + w_.z; float ds_ = length(vWp - uCam), near_ = 1.0 - smoothstep(90.0, 420.0, ds_);
      vec2 a_ = tri(vOp, w_, uTs.x, uTb.x), b_ = tri(vOp + 3.7, w_, uTs.y, uTb.y), c_ = tri(vOp + 9.1, w_, uTs.z, uTb.z * near_); gH = a_.x * 0.4 + b_.x * 0.35 + mix(0.5, c_.x, near_) * 0.25;
      gCk = mix(1.0, smoothstep(0.02, 0.2, a_.y) * (0.45 + 0.55 * smoothstep(0.0, 0.16, b_.y)), vM.x); diffuseColor.rgb *= (0.42 + 1.16 * gH) * mix(0.3, 1.0, gCk);
      float up_ = normalize(vWn).y, hy_ = vWp.y - vSea, mo_ = smoothstep(0.3, 0.72, up_ + (b_.x - 0.5) * 0.9) * vM.y * smoothstep(1.5, 7.0, hy_ + b_.x * 5.0); diffuseColor.rgb = mix(diffuseColor.rgb, uMo * (0.45 + 1.1 * mix(b_.x, c_.x, 0.5 * near_)), mo_);
      float tide_ = 1.0 - smoothstep(0.0, 5.0, hy_ - b_.x * 4.0), wt_ = max(max(uWe, vM.w), tide_); diffuseColor.rgb *= mix(1.0, 0.5, wt_ * (1.0 - 0.5 * mo_)); roughnessFactor = mix(roughnessFactor, 0.28 + 0.3 * b_.x, wt_ * (1.0 - 0.6 * mo_));
      if (hy_ > -6.0) { float ax_ = smoothstep(0.35, 0.65, abs(vWn.x) / (abs(vWn.x) + abs(vWn.z) + 1e-3)), sx_ = mix(vWp.x, vWp.z, step(0.5, ax_)); // 挂在身上往下淌的水：按世界方位取两张竖条纹再混，免得跟着法线打折
        #define PO_(q) (texture2D(uTile, vec2(q * 0.021, vWp.y * 0.0045 + uTime * 0.075)).r * 0.6 + texture2D(uTile, vec2(q * 0.083, vWp.y * 0.011 + uTime * 0.21)).r * 0.4)
        float st_ = uPo > 0.01 ? mix(PO_(vWp.x), PO_(vWp.z), ax_) : 0.0;
        gPo = smoothstep(0.58, 0.98, st_ + uPo * 0.34 - 0.18) * uPo * 0.85 * (1.0 - smoothstep(0.75, 0.98, up_)) * smoothstep(-0.65, -0.2, up_);
        float n_ = texture2D(uTile, vWp.xz * 0.05 + uTime * 0.02).r + 0.6 * texture2D(uTile, vec2(sx_ * 0.17, vWp.y * 0.15 - uTime * 0.05)).r; gFb = (1.0 - smoothstep(0.2, 3.4 + 2.0 * n_, hy_ + 0.6)) * smoothstep(0.45, 1.0, n_ + 0.2) * smoothstep(-5.0, -0.5, hy_) * (1.0 - smoothstep(0.55, 0.9, up_)); }
      float wh_ = clamp(gPo + gFb, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.76, 0.84), wh_); roughnessFactor = mix(roughnessFactor, 0.7, wh_); gN *= 1.0 - 0.7 * wh_; ${o.frag ?? ''} }`,
    fragNormal: 'normal = normalize(normal + normalMatrix * (gN - gOn * dot(gN, gOn)) * 2.2);',
    fragEmissive: `totalEmissiveRadiance += uLa * uGl * vM.z * (pow(1.0 - gCk, 2.0) * 1.3 + 0.12 * (1.0 - gH)) * (0.75 + 0.35 * sin(uTime * 0.7 + vOp.x * 0.05 + vOp.z * 0.03)); ${o.neon ? neonGlsl(o.neon) : ''} ${o.sheen ? '{ float r_ = 1.0 - max(dot(normalize(vWn), normalize(uCam - vWp)), 0.0); totalEmissiveRadiance += uShn * (uSkyAmb + uSunCol * 0.12 + vec3(0.03)) * r_ * r_; }' : ''} ${o.emissive ?? ''}`,
  });
  const base = mat.onBeforeCompile, k0 = mat.customProgramCacheKey(); // 末尾多乘一层透视与贴水的薄雾：越大的东西脚下越淡
  mat.onBeforeCompile = (sh, r) => { base.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('if (vWp.y > 0.0) gl_FragColor.rgb = atmos(gl_FragColor.rgb, vWp);', `if (vWp.y > -1.0) { gl_FragColor.rgb = atmos(gl_FragColor.rgb, vWp); vec3 d_ = vWp - uCam; float l_ = length(d_); vec3 fc_ = atmosCol(d_ / l_) * mix(1.0, uDi, uFa); float e_ = 1.0 - exp(-l_ * uHz * (0.55 + 0.9 * exp(-max(vWp.y, 0.0) / 38.0))); gl_FragColor.rgb = mix(gl_FragColor.rgb, fc_, clamp(max(e_, uFa), 0.0, 1.0)); }`); };
  mat.customProgramCacheKey = () => 'giant|' + k0; return { mat, u };
}
/** 用 hide 材质画的一块身体 */
export const flesh = (m: Mold, h: Hide) => { const o = new THREE.Mesh(m.build(), h.mat); o.receiveShadow = false; o.castShadow = false; return setLayer(o, LAYER.WORLD); };

// ───────────── 水雾、烟、落水、鸟、光 ─────────────
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const COMMON = `${GLSL_ATMOS} uniform float uTime, uNight, uFlash; uniform vec3 uSunCol, uSkyAmb, uGndAmb;`;
const uni = (o: Record<string, { value: unknown }>) => ({ ...(U as unknown as Record<string, THREE.IUniform>), ...(o as Record<string, THREE.IUniform>) });
const quads = (n: number, nx = 1, ny = 1) => { const p = new THREE.PlaneGeometry(1, 1, nx, ny), g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(v3(), 1e7); return g; };
const fxMesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return setLayer(o, LAYER.FX); };

/** 从岸沿、壳沿、眼窝倾泻的瀑布。给出局部坐标的落点、宽与朝外方向，高度由它离海面多高自动决定 */
export class Falls {
  mesh: THREE.Mesh; amt = { value: 1 }; private g: THREE.InstancedBufferGeometry; private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute;
  constructor(src: { p: V3; w: number; out: [number, number]; k?: number }[]) {
    const g = (this.g = quads(src.length, 5, 12)), a = new Float32Array(src.length * 4), b = new Float32Array(src.length * 4); src.forEach((s, i) => { a.set([...s.p, s.w], i * 4); b.set([s.out[0], s.out[1], s.k ?? 1, hash2(i, 3, 9)], i * 4); });
    g.setAttribute('iA', (this.A = new THREE.InstancedBufferAttribute(a, 4))); g.setAttribute('iB', (this.B = new THREE.InstancedBufferAttribute(b, 4)));
    const m = new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: uni({ uAmt: this.amt, uTile: { value: tileTex() }, ...SEAH_UNI }), vertexShader: `attribute vec4 iA, iB; uniform float uAmt; varying vec2 vUv; varying vec4 vI; varying vec3 vWp; varying float vD; ${GLSL_SEAH}
      void main() { vec3 o = (modelMatrix * vec4(iA.xyz, 1.0)).xyz, n = normalize(mat3(modelMatrix) * vec3(iB.x, 0.0, iB.y)); vec3 t = normalize(vec3(-n.z, 0.0, n.x)); float s = seaH(o.xz), d = max(o.y - s, 0.0), v = 1.0 - uv.y; vD = d; vUv = vec2(uv.x, v); vI = iB; float k = step(1.0, d) * step(0.02, uAmt * iB.z);
        vec3 p = o + t * position.x * iA.w * (0.75 + 0.5 * v) * (0.4 + 0.6 * uAmt) + n * (sqrt(v * d) * 0.9 + 0.6 + 1.2 * cos(position.x * 5.0 + iB.w * 9.0)); p.y -= d * v * v * 0.55 + d * v * 0.45; vWp = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0) * k; }`,
      fragmentShader: `${COMMON} uniform float uAmt; uniform sampler2D uTile; varying vec2 vUv; varying vec4 vI; varying vec3 vWp; varying float vD;
      void main() { float y = vUv.y * vD, sp = 0.35 / (0.4 + vUv.y); vec2 q = vec2(vUv.x * 0.32 + vI.w * 7.0, y * 0.011 * sp - uTime * 0.17); float n = texture2D(uTile, q).r * 0.62 + texture2D(uTile, q * vec2(3.1, 2.3) + 0.3).r * 0.38, e = 1.0 - pow(abs(vUv.x * 2.0 - 1.0), 2.2);
        float a = smoothstep(0.34, 0.72, n + e * 0.42 - 0.3 + 0.25 * uAmt * vI.z) * e * (1.0 - 0.55 * vUv.y) * min(1.0, uAmt * vI.z * 1.6); a *= smoothstep(0.6, 5.0, y + 3.0 * (n - 0.35)); float f_ = texture2D(uTile, vec2(vUv.x * 1.7 + vI.w * 3.0, y * 0.017 * sp - uTime * 0.31)).r; a *= mix(1.0, smoothstep(0.3, 0.6, f_), 0.45 + 0.5 * vUv.y); a *= mix(1.0, smoothstep(0.0, 0.22, 1.0 - vUv.y), smoothstep(120.0, 500.0, vD)); /* 几百米高的水帘没落到底就散成雾了，脚下不能是一刀切的横线 */ if (a < 0.01) discard;
        vec3 c = (uSunCol * (0.1 + 0.16 * pow(max(dot(normalize(vWp - uCam), uSunDir), 0.0), 3.0)) + uSkyAmb * 0.75) * (0.6 + 0.55 * n) + uFlash * 0.3; c *= 0.75 + 0.75 * f_; gl_FragColor = vec4(atmos(c, vWp) * a, a); }` });
    this.mesh = fxMesh(g, m, 2); this.mesh.name = 'falls';
  }
  /** 会动的身子：每帧改第 i 道的落点、朝外方向与水量 */
  move(i: number, x: number, y: number, z: number, w: number, ox: number, oz: number, k: number) { this.A.setXYZW(i, x, y, z, w); this.B.setXYZW(i, ox, oz, k, this.B.getW(i)); this.A.needsUpdate = this.B.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

export interface PuffSrc { p: V3; /** 直径 */ s: number; /** 上升米数 */ up?: number; /** 一生几秒 */ life?: number; drift?: [number, number]; grow?: number }
/** 软团：水线的浪雾、喷口的灰柱。world=true 时坐标已是世界系，否则跟着父节点 */
export class Puffs {
  mesh: THREE.Mesh; amt = { value: 1 }; col = { value: v3(0.8, 0.85, 0.88) }; /** 从下面映上来的光 */ under = { value: v3() }; private g: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute;
  constructor(readonly src: PuffSrc[], o: { per?: number; dark?: number; sea?: boolean; soft?: number; order?: number } = {}) {
    const per = o.per ?? 1, n = src.length * per, g = (this.g = quads(n)), a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const s = src[Math.floor(i / per)]!, j = (i % per) / per; a.set([...s.p, s.s], i * 4); b.set([s.up ?? 6, 1 / (s.life ?? 7), (j + hash2(i, 5, 2) * (per > 1 ? 0.6 / per : 1)) % 1, hash2(i, 7, 2)], i * 4); c.set([s.drift?.[0] ?? 0, s.drift?.[1] ?? 0, s.grow ?? 0.8, hash2(i, 9, 2)], i * 4); }
    this.a = new THREE.InstancedBufferAttribute(a, 4); g.setAttribute('iA', this.a); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4));
    const m = new THREE.ShaderMaterial({ ...PRE, uniforms: uni({ uAmt: this.amt, uCol: this.col, uUn: this.under, uTile: { value: tileTex() }, uDk: { value: o.dark ?? 0 }, uSoft: { value: o.soft ?? 1 }, ...SEAH_UNI }),
      vertexShader: `attribute vec4 iA, iB, iC; uniform float uTime, uAmt; uniform vec2 uWind; varying vec2 vUv; varying vec4 vI; varying vec3 vWp; varying vec2 vQ; varying float vH; ${GLSL_SEAH}
      void main() { float l = fract(uTime * iB.y + iB.z), e = 1.0 - (1.0 - l) * (1.0 - l); vec3 o = (modelMatrix * vec4(iA.xyz, 1.0)).xyz; ${o.sea ? 'o.y = seaH(o.xz) + 0.6;' : ''} o += vec3(iC.x, 0.0, iC.y) * e + vec3(uWind.x, 0.0, uWind.y) * l / iB.y * 0.28 * (iB.x > 60.0 ? 2.4 : 1.0); o.y += iB.x * e * (0.4 + 0.6 * uAmt); float s = iA.w * (0.45 + iC.z * e) * (0.5 + 0.5 * uAmt);
        float r = (iC.w - 0.5) * 6.0 + l * (iB.w - 0.5) * 1.6; vec2 c = mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * s; vUv = uv; vH = s; vQ = position.xy * 2.0; vI = vec4(l, iB.w, iC.w, e); vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vWp = o + rt * c.x + up * c.y; vQ = c / s * 2.0; gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0) * step(0.01, uAmt); }`,
      fragmentShader: `${COMMON} uniform float uAmt, uDk, uSoft; uniform vec3 uCol, uUn; uniform sampler2D uTile, uSceneDepth; uniform vec2 uRes; uniform float uNear, uFar; varying vec2 vUv; varying vec4 vI; varying vec3 vWp; varying vec2 vQ; varying float vH;
      void main() { vec2 q = vUv - 0.5; float r = length(q) * 2.0, n = texture2D(uTile, vUv * 0.33 + vI.yz * 3.0 + uTime * 0.006).r * 0.65 + texture2D(uTile, vUv * 0.9 + vI.zy * 5.0 - uTime * 0.01).r * 0.35; float a = smoothstep(1.0, 0.25, r + (0.5 - n) * 1.1) * smoothstep(1.0, 0.7, r) * smoothstep(0.0, 0.12, vI.x) * (1.0 - smoothstep(0.45, 1.0, vI.x)) * uSoft * min(1.0, uAmt * 1.5);
        float zb = texture2D(uSceneDepth, gl_FragCoord.xy / uRes).r, zs = uNear * uFar / (uFar - zb * (uFar - uNear)), zp = 1.0 / gl_FragCoord.w; a *= smoothstep(0.0, 8.0, zs - zp) * smoothstep(1.0, 14.0, zp)${o.sea ? ' * smoothstep(-1.0, 3.0 + vH * 0.22, vWp.y) * (1.0 - 0.9 * smoothstep(0.14, 0.5, normalize(uCam - vWp).y))' : ''}; if (a < 0.004) discard;
        vec3 vd = normalize(vWp - uCam); float sh = 0.5 + 0.5 * dot(normalize(vec3(vQ, 0.9)), normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)); vec3 c = uCol * (uSunCol * (0.06 + 0.2 * sh * sh + 0.18 * pow(max(dot(vd, uSunDir), 0.0), 4.0)) * (1.0 - 0.6 * uDk) + uSkyAmb * (0.55 + 0.35 * vQ.y)) * (0.55 + 0.75 * n) + uUn * (1.0 - 0.75 * vI.w) * (0.35 - 0.45 * vQ.y + 0.5 * (1.0 - n)) + uCol * uFlash * 0.5; gl_FragColor = vec4(atmos(max(c, vec3(0.0)), vWp) * a, a); }` });
    this.mesh = fxMesh(g, m, o.order ?? 3); this.mesh.name = 'puffs';
  }
  /** 改第 i 个源的位置与大小 */
  move(i: number, x: number, y: number, z: number, s?: number) { const per = this.g.instanceCount / this.src.length; for (let j = i * per; j < (i + 1) * per; j++) { this.a.setXYZ(j, x, y, z); if (s !== undefined) this.a.setW(j, s); } this.a.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** 火星与熔岩弹：从一点抛出去，按弹道落下，越飞越暗。at 可每帧改；dir 为主方向 */
export class Embers {
  mesh: THREE.Mesh; at = { value: v3() }; dir = { value: v3(0, 1, 0) }; amt = { value: 1 }; /** 初速、散开、重力、寿命 */ k = { value: new THREE.Vector4(60, 0.35, 16, 5) }; private g: THREE.InstancedBufferGeometry;
  constructor(n: number, size = 1.6, col: V3 = [5, 1.5, 0.22]) {
    const g = (this.g = quads(n)), a = new Float32Array(n * 4), b = new Float32Array(n * 2); for (let i = 0; i < n * 4; i++) a[i] = hash2(i, 21, 6); for (let i = 0; i < n * 2; i++) b[i] = hash2(i, 23, 6); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 2));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: uni({ uAt: this.at, uDir: this.dir, uAmt: this.amt, uK: this.k, uS: { value: size }, uC: { value: v3(...col) } }), vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform vec3 uAt, uDir; uniform vec4 uK; uniform float uTime, uAmt, uS; uniform vec2 uWind; varying vec2 vUv; varying float vH; varying vec3 vWp;
      void main() { float T = uK.w * (0.45 + 0.75 * iB.x), l = fract(uTime / T + iA.x), t = l * T, v = uK.x * (0.35 + 0.75 * iB.y); float a = iA.y * 6.2832; vec3 d = normalize(uDir), e = normalize(cross(d, vec3(0.31, 0.2, 0.93))), f = cross(d, e), vel = normalize(d + (e * cos(a) + f * sin(a)) * uK.y * iA.z) * v; vec3 p = uAt + vel * t + vec3(uWind.x, 0.0, uWind.y) * 0.02 * t * t - vec3(0.0, 0.5 * uK.z * t * t, 0.0), w = vel - vec3(0.0, uK.z * t, 0.0);
        vec4 c = viewMatrix * vec4(p, 1.0); vec2 s = (viewMatrix * vec4(w, 0.0)).xy; float ls = length(s); s = ls > 1e-3 ? s / ls : vec2(0.0, 1.0); float px = -c.z * 0.0014, r = max(uS * (0.35 + iA.w * iA.w * 1.3) * (1.0 - 0.6 * l) * smoothstep(3.0, 70.0, -c.z), px); c.xy += s * position.y * (r + ls * 0.055) + vec2(-s.y, s.x) * position.x * r; vUv = uv * 2.0 - 1.0; vH = (1.0 - l) * step(iB.x, uAmt); vWp = p; gl_Position = projectionMatrix * c * step(0.001, vH); }`,
      fragmentShader: `${COMMON} uniform vec3 uC; varying vec2 vUv; varying float vH; varying vec3 vWp; void main() { float r = dot(vUv, vUv); if (r > 1.0) discard; float l = length(vWp - uCam); gl_FragColor = vec4(mix(uC * vec3(0.5, 0.12, 0.05), uC, vH) * (1.0 - r) * (0.25 + vH) * exp(-l * uFogDen * 0.5), 1.0); }` });
    this.mesh = fxMesh(g, m, 4); this.mesh.name = 'embers';
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** 鸟群：绕着一根轴盘旋，受惊时散开升高。scare 0..1 */
export class Birds {
  mesh: THREE.Mesh; at = { value: v3() }; k = { value: new THREE.Vector4(120, 60, 0, 1) }; private g: THREE.InstancedBufferGeometry;
  /** r 盘旋半径，h 离轴心高度跨度，size 翼展 */
  constructor(n: number, r: number, h: number, size = 2.2, col = 0x15181a) {
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.32, 0, 0, 0.3, -0.5, 0, 0.02, 0, 0, -0.32, 0.5, 0, 0.02, 0, 0, 0.3, -0.5, 0, 0.02, 0, 0, 0.3, -1, 0, 0.22, 0.5, 0, 0.02, 1, 0, 0.22, 0, 0, 0.3], 3)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(v3(), 1e7); this.k.value.set(r, h, 0, size);
    const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = hash2(i, 11, 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
    const c = new THREE.Color(col), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni({ uAt: this.at, uK: this.k, uC: { value: v3(c.r, c.g, c.b) } }), vertexShader: `attribute vec4 iA; uniform vec3 uAt; uniform vec4 uK; uniform float uTime; varying vec3 vWp; varying float vL;
      void main() { float s = uK.z, r = uK.x * (0.35 + 0.9 * iA.x) * (1.0 + 1.5 * s), w = (9.0 + 5.0 * iA.y) * (1.0 + 0.6 * s) / r * (iA.w > 0.2 ? 1.0 : -1.0), a = iA.y * 6.2832 + uTime * w; vec3 o = uAt + vec3(cos(a) * r, uK.y * (iA.z - 0.3) * (1.0 + s) + 6.0 * sin(uTime * 0.4 + iA.x * 20.0), sin(a) * r * 0.8); float d = w > 0.0 ? 1.0 : -1.0; vec3 f = normalize(vec3(-sin(a) * d, 0.12 * cos(uTime * 0.4 + iA.x * 20.0), cos(a) * 0.8 * d)), rt = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
        float fl = sin(uTime * (7.0 + 4.0 * iA.w) + iA.x * 40.0) * smoothstep(-0.4, 0.5, sin(uTime * 0.7 + iA.z * 30.0) + s), x = abs(position.x); vec3 p = o + (rt * position.x * (1.0 - 0.15 * abs(fl)) - f * position.z + vec3(0.0, 1.0, 0.0) * (x * fl * 0.55 - x * x * fl * 0.15)) * uK.w * 0.5; vWp = p; vL = 0.7 + 0.6 * x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: `${COMMON} uniform vec3 uC; varying vec3 vWp; varying float vL; void main() { gl_FragColor = vec4(atmos(uC * vL * (uSunCol * 0.3 + uSkyAmb) * 1.6, vWp), 1.0); }` });
    this.mesh = fxMesh(g, m, 1); this.mesh.name = 'birds';
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** 光晕：灯、喷口、眼睛。雾越浓晕越大。每个可单独移动、改亮度 */
export class Halos {
  mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; amt = { value: 1 };
  constructor(readonly n: number, o: { depth?: boolean; /** 0 软晕 1 带星芒 */ star?: number; order?: number } = {}) {
    const g = (this.g = quads(n)); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.a.setUsage(THREE.DynamicDrawUsage); this.c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.a); g.setAttribute('iC', this.c);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.depth !== false, blending: THREE.AdditiveBlending, uniforms: uni({ uAmt: this.amt, uStar: { value: o.star ?? 0 } }), vertexShader: `attribute vec4 iA; attribute vec3 iC; varying vec2 vUv; varying vec3 vC, vWp; void main() { vUv = uv * 2.0 - 1.0; vC = iC; vec4 v = viewMatrix * modelMatrix * vec4(iA.xyz, 1.0); vWp = (modelMatrix * vec4(iA.xyz, 1.0)).xyz; v.xyz *= 1.0 - min(0.5, iA.w * 0.3 / max(length(v.xyz), 1.0)); v.xy += position.xy * iA.w; gl_Position = projectionMatrix * v * step(1e-4, iA.w * dot(iC, vec3(1.0))); }`,
      fragmentShader: `${COMMON} uniform float uAmt, uStar; varying vec2 vUv; varying vec3 vC, vWp; void main() { float r = length(vUv); if (r > 1.0) discard; float l = length(vWp - uCam), f = exp(-l * uFogDen * 0.55); float g = pow(1.0 - r, 3.0) * 0.4 + 0.05 / (0.03 + r * r * 14.0) * (1.0 - r); float s = uStar * (exp(-abs(vUv.x) * 26.0) * exp(-abs(vUv.y) * 3.5) + exp(-abs(vUv.y) * 26.0) * exp(-abs(vUv.x) * 3.5)) * (1.0 - r) * 0.5; gl_FragColor = vec4(vC * (g + s) * uAmt * f, 1.0); }` });
    this.mesh = fxMesh(g, m, o.order ?? 5);
  }
  set(i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number) { this.a.setXYZW(i, x, y, z, size); this.c.setXYZ(i, r, g, b); this.a.needsUpdate = this.c.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** 光柱：沿 -z 伸出去的锥，雾里才看得见。灯塔用 */
export class Beam {
  mesh: THREE.Mesh; amt = { value: 1 }; col = { value: v3(3, 2.2, 1.1) };
  constructor(len: number, r0: number, r1: number) {
    const g = new THREE.CylinderGeometry(r1, r0, len, 36, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -len / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: uni({ uAmt: this.amt, uC: this.col, uLen: { value: len }, uTile: { value: tileTex() } }), vertexShader: 'varying vec3 vWp, vN; varying float vZ; uniform float uLen; void main() { vZ = -position.z / uLen; vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${COMMON} uniform vec3 uC; uniform float uAmt; uniform sampler2D uTile; varying vec3 vWp, vN; varying float vZ; void main() { vec3 v = normalize(vWp - uCam); float f = pow(abs(dot(v, normalize(vN))), 1.6), l = length(vWp - uCam), n = texture2D(uTile, vWp.xz * 0.004 + uTime * 0.004).r * 0.6 + texture2D(uTile, vWp.yx * 0.011 - uTime * 0.007).r * 0.4; float a = f * pow(1.0 - vZ, 1.5) * (0.35 + 1.1 * n) * smoothstep(2.0, 30.0, l) * exp(-l * uFogDen * 0.4); gl_FragColor = vec4(uC * a * uAmt * 0.16, 1.0); }` });
    this.mesh = fxMesh(g, m, 4);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ───────────── 眼睛 ─────────────
/** 一只眼就是一个球：瞳孔、虹膜纹、眼皮的开合都在着色器里。局部 -x 朝外看（左眼） */
export class Eyeball {
  mesh: THREE.Mesh; open = { value: 1 }; /** 看向：局部 (z, y) 偏移，-1..1 */ gaze = { value: new THREE.Vector2() }; glow = { value: 0 }; pupil = { value: 0.34 };
  constructor(r: number, o: { iris: V3; rim?: V3; lid: V3; slit?: number; seg?: number }) {
    const m = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0 }), { uniforms: { uOp: this.open, uGz: this.gaze, uEg: this.glow, uPu: this.pupil, uIr: { value: v3(...o.iris) }, uRm: { value: v3(...(o.rim ?? [0.02, 0.015, 0.01])) }, uLd: { value: v3(...o.lid) }, uSl: { value: o.slit ?? 0 }, uTile: { value: tileTex() } }, vertPars: 'varying vec3 vOp;', vert: 'vOp = normalize(position);',
      fragPars: 'uniform float uOp, uEg, uPu, uSl; uniform vec2 uGz; uniform vec3 uIr, uRm, uLd; uniform sampler2D uTile; varying vec3 vOp; float eIr = 0.0, eLd = 0.0;',
      frag: `{ vec2 q = vOp.zy - uGz * 0.3; float r_ = length(q), an_ = atan(q.y, q.x), t_ = texture2D(uTile, vec2(an_ * 0.96, r_ * 0.7)).r, t2_ = texture2D(uTile, vec2(an_ * 2.87, r_ * 0.22 + 0.4)).r; float pr_ = length(q * vec2(mix(1.0, 2.6, uSl), mix(1.0, 0.72, uSl))); float ir_ = 1.0 - smoothstep(0.6, 0.66, r_), pu_ = 1.0 - smoothstep(uPu * 0.92, uPu, pr_ + 0.02 * t2_);
        vec3 w_ = vec3(0.3, 0.27, 0.22) * (0.65 + 0.5 * t_) * (1.0 - 0.6 * smoothstep(0.7, 1.0, r_)); vec3 i_ = uIr * (0.35 + 1.5 * t_ * t2_ * 1.6) * (1.0 + 0.9 * exp(-pow((pr_ - uPu - 0.05) * 14.0, 2.0))); i_ = mix(i_, uRm, smoothstep(0.5, 0.62, r_)); vec3 c_ = mix(w_, i_, ir_); c_ = mix(c_, vec3(0.004), pu_ * ir_);
        float ed_ = 1.0 * uOp * sqrt(max(0.0, 1.0 - vOp.z * vOp.z * 0.85)), up_ = vOp.y - ed_ * 0.86, lo_ = -vOp.y - ed_ * 0.7, ld_ = max(up_, lo_); eLd = smoothstep(0.0, 0.03, ld_); float sh_ = smoothstep(-0.22, 0.02, up_); c_ *= 1.0 - 0.75 * sh_; float wr_ = texture2D(uTile, vec2(vOp.z * 0.6, vOp.y * 2.6)).g; diffuseColor.rgb = mix(c_, uLd * (0.35 + 0.9 * wr_) * (0.5 + 0.5 * smoothstep(0.02, 0.12, ld_)), eLd); roughnessFactor = mix(0.08, 0.5, eLd); eIr = ir_ * (1.0 - pu_) * (1.0 - eLd) * (0.4 + t_); }`,
      fragEmissive: 'totalEmissiveRadiance += uIr * uEg * eIr;' });
    this.mesh = setLayer(new THREE.Mesh(new THREE.SphereGeometry(r, o.seg ?? 48, (o.seg ?? 48) / 2), m), LAYER.WORLD);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ───────────── 背上的岛 ─────────────
/** 海岛模块的林子、港口、地标按局部高度场种到天物背上。H 用身体局部坐标；yaw0 为开战时的身体朝向（种的时候按世界方位摆，替身树才立得直） */
export class Isle {
  group = new THREE.Group(); parts: Part[] = []; private cam = new THREE.PerspectiveCamera(); private f: FrameInfo | null = null; private q = new THREE.Quaternion(); private m = new THREE.Matrix4(); private env: EnvState | null = null;
  constructor(d: ViewDeps, readonly yaw0: number, H: (x: number, z: number) => number, defs: { flora?: Partial<IslandDef>; /** 局部朝向（弧度，0=+x，逆时针向 +z） */ harbor?: Partial<IslandDef>; landmark?: Partial<IslandDef> }) {
    const c = Math.cos(yaw0), s = Math.sin(yaw0), h = (x: number, z: number) => H(x * c - z * s, x * s + z * c), n = v3(), nrm = (x: number, z: number, o: THREE.Vector3) => o.set(h(x - 1.5, z) - h(x + 1.5, z), 3, h(x, z - 1.5) - h(x, z + 1.5)).normalize();
    const ctx = (p: Partial<IslandDef>): IslandCtx => { const def = { id: 'back', name: '', x: 0, z: 0, r: 100, h: 60, kind: 'mesa', seed: 5, ...p } as IslandDef; if (def.harbor) def.harbor = { ...def.harbor, angle: def.harbor.angle - yaw0 }; return { engine: d.engine, q: d.engine.q, region: d.region, def, rng: new Rng(def.seed * 733 + 11), heightAt: h, slopeAt: (x, z) => 1 - nrm(x, z, n).y, normalAt: nrm }; };
    const add = (p: Part | null) => { if (p) { this.parts.push(p); this.group.add(p.object); } }; if (defs.flora) add(buildFlora(ctx(defs.flora))); if (defs.landmark) add(buildLandmark(ctx(defs.landmark))); if (defs.harbor) { const k = ctx(defs.harbor), pad = harborPad(k.def); if (pad) add(buildHarbor(k, pad)); } this.q.setFromAxisAngle(v3(0, 1, 0), -yaw0);
  }
  /** 放到身体上，按身体局部系给林子分档 */
  update(f: FrameInfo, body: THREE.Object3D, night: number) {
    const g = this.group; g.position.copy(body.position); g.quaternion.copy(body.quaternion).multiply(this.q); g.updateMatrixWorld(true); const k = this.cam, C = f.camera; C.updateMatrixWorld(); this.m.copy(g.matrixWorld).invert().multiply(C.matrixWorld); this.m.decompose(k.position, k.quaternion, k.scale); k.projectionMatrix.copy(C.projectionMatrix); k.updateMatrixWorld(true);
    this.f ??= { ...f }; Object.assign(this.f, f); this.f.camera = k; const e = (this.env ??= { time: 12, slot: 'day', wind: 4, windDir: 0.6, rain: 0, snow: 0, fog: 0, cloud: 0.3, ash: 0, aurora: 0, lightning: 0, sunDir: [0, 1, 0], moonDir: [0, 1, 0], weather: 'clear', next: 'clear' } as unknown as EnvState); e.sunDir[0] = U.uSunDir.value.x; e.sunDir[1] = U.uSunDir.value.y; e.sunDir[2] = U.uSunDir.value.z; e.time = night > 0.5 ? 22 : 12; e.slot = night > 0.5 ? 'night' : 'day'; const dd = k.position.length(); for (const p of this.parts) { p.lod?.(dd); p.update?.(e, this.f); }
  }
  dispose() { for (const p of this.parts) p.dispose(); this.group.removeFromParent(); }
}

/** 原来那座岛让位（它就是眼前这条鱼）：开战时按 hiddenIf 把真岛藏掉，返回收场时的复原函数；赢了主循环会自己再设一遍 */
export function makeWay(d: ViewDeps, isle: string): () => void {
  const land = d.land as typeof d.land & { field?: { owners: string[] } }, own = land.field?.owners, def = d.region.islands.find((i) => i.id === isle); if (!own?.includes(isle) || !def?.hiddenIf) return () => {};
  const fl: Record<string, number> = {}; for (const i of d.region.islands) { if (i.shownIf && own.includes(i.id)) fl[i.shownIf] = 1; if (i.hiddenIf && !own.includes(i.id)) fl[i.hiddenIf] = 1; } d.land.setFlags({ ...fl, [def.hiddenIf]: 1 }); return () => d.land.setFlags(fl);
}
// ───────────── 海面隆起 ─────────────
/** 只维护自己那几个 feature；别人（主循环、特效）放进去的不动。全场上限 8 */
export class Swells {
  private mine: SurfaceFeature[] = []; private used = 0; constructor(readonly ocean: OceanApi) {}
  begin() { this.used = 0; }
  add(kind: SurfaceFeature['kind'], x: number, z: number, r: number, h: number, a?: number, b?: number) { if (Math.abs(h) < 1e-3) return; const f = (this.mine[this.used++] ??= { kind, x, z, r, h }); f.kind = kind; f.x = x; f.z = z; f.r = r; f.h = h; f.a = a; f.b = b; }
  end() { const L = this.ocean.features; for (let i = L.length - 1; i >= 0; i--) if (this.mine.includes(L[i]!)) L.splice(i, 1); for (let i = 0; i < this.used && L.length < 8; i++) L.push(this.mine[i]!); }
  clear() { this.used = 0; this.end(); }
}

// ───────────── 运镜 ─────────────
export interface Shot { /** 机位、看向（世界坐标），k 为特写进度 0..1，t 为秒 */ f: (pos: THREE.Vector3, look: THREE.Vector3, k: number, t: number) => void; dur: number; fov?: number; /** 开头直接切过去，不滑 */ cut?: boolean; shake?: number }
export class Cam {
  readonly hint: CameraHint = { pos: v3(), look: v3(), fov: 55, w: 1, shake: 0 }; private p = v3(); private l = v3(); private shotQ: Shot | null = null; private st = 0; private init = false; private tr = 0; private fov = 55; shake = 0;
  constructor(readonly ocean: OceanApi) {}
  /** 放一段特写。出招中会等招式结束再放（最多等 3 秒，过期作废） */
  play(s: Shot) { this.shotQ = s; this.st = -1e-6; this.tr = 0; }
  get playing() { return !!this.shotQ && this.st > 0; }
  stop() { this.shotQ = null; }
  /** base 写常态机位；返回给主循环的 hint */
  update(f: FrameInfo, s: FightState, base: (pos: THREE.Vector3, look: THREE.Vector3) => number, rate = 2.4): CameraHint {
    const dt = f.dt, m = s.move, live = !!m && m.phase !== 'end' && s.phase === 'fight', h = this.hint; let fov = base(this.p, this.l), cut = false, k = rate; let q = this.shotQ;
    if (q) { if (live) { if (this.st > 0 || (this.tr += dt) > 3) q = this.shotQ = null; else q = null; } else { if (this.st <= 0 && q.cut) cut = true; this.st = Math.max(this.st, 0) + dt; if (this.st >= q.dur) q = this.shotQ = null; else { q.f(this.p, this.l, this.st / q.dur, this.st); fov = q.fov ?? fov; this.shake = Math.max(this.shake, q.shake ?? 0); k = q.cut ? 9 : 3; } } }
    if (live) this.hold(s); const min = this.ocean.heightAt(this.p.x, this.p.z) + 1.6; if (!q || this.p.y > 0) this.p.y = Math.max(this.p.y, min);
    if (!this.init || cut) { h.pos.copy(this.p); h.look.copy(this.l); this.fov = fov; this.init = true; } else { const e = 1 - Math.exp(-k * dt); h.pos.lerp(this.p, e); h.look.lerp(this.l, e); this.fov += (fov - this.fov) * e; if (h.pos.y > 0) h.pos.y = Math.max(h.pos.y, this.ocean.heightAt(h.pos.x, h.pos.z) + 1.2); }
    h.fov = this.fov; h.w = 1; h.shake = this.shake; this.shake = damp(this.shake, 0, 2.2, dt); return h;
  }
  /** 提示都是相对 viewYaw 画的：出招时把机位绕着船转回来 */
  private hold(s: FightState) { const p = this.p, l = this.l, yaw = Math.atan2(-(l.x - p.x), -(l.z - p.z)), d = wrapPi(yaw - s.viewYaw), e = d - clamp(d, -0.4, 0.4); if (!e) return; const c = Math.cos(-e), n = Math.sin(-e), bx = s.boat.x, bz = s.boat.z; for (const q of [p, l]) { const x = q.x - bx, z = q.z - bz; q.x = bx + x * c + z * n; q.z = bz - x * n + z * c; } }
}

/** 帧间趋近；第一帧直接到位 */
export class Follow { private m = new Map<string, number>(); to(k: string, v: number, rate: number, dt: number) { const o = this.m.get(k), n = o === undefined || dt <= 0 ? (o ?? v) : damp(o, v, rate, dt); this.m.set(k, n); return n; } set(k: string, v: number) { this.m.set(k, v); return v; } get(k: string) { return this.m.get(k) ?? 0; } }
/** 把 Group 摆到身体位姿上 */
export const pose = (o: THREE.Object3D, d: Record<string, number>) => { o.rotation.order = 'YXZ'; o.position.set(d.bx ?? 0, d.by ?? 0, d.bz ?? 0); o.rotation.set(d.bpitch ?? 0, d.byaw ?? 0, d.broll ?? 0); };
/** 常态机位：站在船后上方，越过船去看目标；目标越高镜头越低、越远 */
export function overBoat(s: FightState, sea: number, back: number, up: number, side: number, look: { x: number; y: number; z: number }, near: number, p: THREE.Vector3, l: THREE.Vector3) {
  const y = s.viewYaw, sx = -Math.sin(y), sz = -Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y); p.set(s.boat.x - sx * back + rx * side, sea + up, s.boat.z - sz * back + rz * side); const dx = look.x - s.boat.x, dz = look.z - s.boat.z, d = Math.hypot(dx, dz) || 1, r = Math.max(near, 1); l.set(s.boat.x + (sx * 0.65 + (dx / d) * 0.35) * r, look.y, s.boat.z + (sz * 0.65 + (dz / d) * 0.35) * r);
}
export const rng = (s: number | string) => new Rng(s);

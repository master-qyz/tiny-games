// 海里那些东西共用的「笔」与颜料：都用顶点色，不贴图；一件东西一张网格，一次画完。
import * as THREE from 'three';
import { Geo, noise3, type C3, type V3 } from '../src/render/land/parts/geo';
import { TUNE } from '../src/render/ocean/tune';
import { patchMaterial } from '../src/render/shared';

export { noise3, type C3, type V3 };
export const hex = (h: string): C3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const mixc = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 部件号：着色器按它决定怎么动、怎么上色 */
export const PART = { still: 0, rock: 1, leaf: 2, bed: 3, armL: 4, armR: 5, leg: 6, flag: 7, glow: 8, head: 9, bunting: 10 } as const;

export class Pen extends Geo {
  /** 部件号、摆动幅度 0..255、相位 0..255、明暗 0..255 */ m: [number, number, number, number] = [0, 0, 0, 255];
  override v(...a: Parameters<Geo['v']>) { const i = super.v(...a), o = i * 4; for (let k = 0; k < 4; k++) this.mm[o + k] = this.m[k]!; return i; }
  ink(c: C3 | string, part = 0, jit = 0) { this.c = typeof c === 'string' ? hex(c) : c; this.m[0] = part; this.m[1] = 0; this.jit = jit; return this; }
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, d = 1, shape?: (d: V3) => V3) { return this.rock(x, y, z, rx, ry, rz, { d, cuts: 0, rough: 0, flat: 0, shape, tint: () => 1 }); }
  /** 一圈圈套起来的壳：R(j, a) 给第 j 圈在 a 角上的 [半径, 高]，首尾相接、没有缝。k(j, a) 为明暗 */
  shell(cx: number, cz: number, rings: number, seg: number, R: (j: number, a: number) => readonly [number, number, number?, number?], k: (j: number, a: number) => number = () => 1) {
    const P: V3[] = [], i0 = this.n; for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, [r, y, ox = 0, oz = 0] = R(j, a); P.push([cx + ox + Math.cos(a) * r, y, cz + oz + Math.sin(a) * r]); }
    const at = (j: number, i: number) => P[Math.max(0, Math.min(rings - 1, j)) * seg + ((i + seg) % seg)]!;
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const p = at(j, i), u = at(j, i + 1), u0 = at(j, i - 1), w = at(j + 1, i), w0 = at(j - 1, i), du = [u[0] - u0[0], u[1] - u0[1], u[2] - u0[2]], dv = [w[0] - w0[0], w[1] - w0[1], w[2] - w0[2]], n = [dv[1]! * du[2]! - dv[2]! * du[1]!, dv[2]! * du[0]! - dv[0]! * du[2]!, dv[0]! * du[1]! - dv[1]! * du[0]!]; const tip = Math.hypot(at(j, 0)[0] - at(j, seg >> 1)[0], at(j, 0)[2] - at(j, seg >> 1)[2]) < 0.05; /* 收成一点的那圈 */ if (tip) { n[0] = n[2] = 0; n[1] = j ? 1 : -1; } this.v(p[0], p[1], p[2], n[0]!, n[1]!, n[2]!, 0, 0, k(j, (i / seg) * Math.PI * 2)); }
    for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) { const a = i0 + j * seg + i, b = i0 + j * seg + ((i + 1) % seg); this.quadI(a, a + seg, b + seg, b); } return this;
  }
  /** 收成显存紧凑的几何 */
  pack(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n, N = new Int8Array(n * 4), C = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(this.nor[i * 3 + k]! * 127); C[i * 4 + k] = Math.min(65535, Math.max(0, this.col[i * 3 + k]! * 65535)); } C[i * 4 + 3] = 65535; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aP', new THREE.BufferAttribute(new Uint8Array(this.mm.map((v) => Math.min(255, Math.max(0, Math.round(v))))), 4));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** 背光的一面不许发灰：补一层偏紫的天光。水下越深越融进深水的颜色，看不出底边；浅底（bed）另按 vPt.z 往外淡 */
const D = TUNE.sunny, FILL_P = /* glsl */ `
uniform vec3 uSunCol; varying vec4 vPt;`, FILL = /* glsl */ `
{ vec3 n_ = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float sh_ = 1.0 - hwSun_ * max(dot(n_, uSunDir), 0.0); totalEmissiveRadiance += diffuseColor.rgb * uSkyAmb * (sh_ * mix(vec3(0.62, 0.4, 0.62), vec3(0.34, 0.36, 0.42), n_.y * 0.5 + 0.5)); }`, SINK_ = /* glsl */ `
if (vWp.y < 0.0) { vec3 l_ = (uSunCol * max(uSunDir.y, 0.05) * 0.318 + uSkyAmb) * 0.9; l_ = mix(l_, vec3(dot(l_, vec3(0.3, 0.5, 0.2))), 0.35); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(${D.deep.map((v) => (v / D.lit).toFixed(4)).join(', ')}) * l_ * mix(vec3(0.9, 1.0, 0.95), vec3(0.24, 0.96, 0.48), smoothstep(2.0, 11.0, -vWp.y)) * (1.0 + 0.16 * sin(vWp.x * 0.42 + 2.0 * sin(vWp.z * 0.21)) * sin(vWp.z * 0.37 + 1.7 * sin(vWp.x * 0.26))), max(smoothstep(2.0, 8.0, -vWp.y), int(vPt.x + 0.5) == ${PART.bed} ? vPt.z / 255.0 : 0.0)); }`;
/** 越深越融进深水的颜色；自己提前画完的分支末尾也接上它 */ export const SINK = SINK_; const DEEP = '#include <opaque_fragment>' + SINK_;
export interface PaintOpts { uniforms?: Record<string, { value: unknown }>; vertPars?: string; vert?: string; fragPars?: string; frag?: string; normal?: string; emissive?: string; rough?: number; react?: number; caustics?: boolean }
/** 颜料：顶点色 + 天光补色 + 阴影、雾。vert 里可改 transformed 与 vNormal，片元里 vPt = 部件号、摆动、相位、明暗 */
export function paint(o: PaintOpts = {}): THREE.MeshStandardMaterial {
  const m = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.72, metalness: 0 }), { wrap: 0.3, rim: 0.4, caustics: o.caustics, react: o.react ?? 0.3, vertPars: `attribute vec4 aP; varying vec4 vPt;\n${o.vertPars ?? ''}`, vert: `vPt = aP; ${o.vert ?? ''}`, fragPars: FILL_P + (o.fragPars ?? ''), frag: `diffuseColor.rgb *= 0.35 + 0.65 * vPt.w / 255.0;\n${o.frag ?? ''}`, fragNormal: o.normal, fragEmissive: FILL + (o.emissive ?? ''), uniforms: o.uniforms });
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey() + '|set'; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', DEEP); }; m.customProgramCacheKey = () => key; return m;
}
/** 风里的叶子、旗、草：越靠梢摆得越大 */
export const SWAY = /* glsl */ `
if (aP.y > 0.5) { float w_ = aP.y / 255.0, q_ = aP.z * 0.0246, s_ = length(uWind); vec3 d_ = vec3(uWind.x, 0.0, uWind.y) / max(s_, 0.1); transformed += d_ * (w_ * min(0.12 + s_ * 0.035, 0.5) * (0.55 + 0.45 * sin(uTime * 1.3 + q_))) + vec3(sin(uTime * 3.1 + q_ * 3.0 + position.x), 0.8 * sin(uTime * 2.7 + q_ * 5.0 + position.z), cos(uTime * 2.3 + q_ * 2.0)) * (w_ * 0.08); }`;

// 海床上的活物与杂物：珊瑚丛、海扇、海草、藻林、热泉烟囱、沉木。按 24 米小格随镜头流式生成，每类一次实例化绘制。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { EnvState, RegionDef, RGB } from '../../core/types';
import { Rng } from '../../core/rng';
import { clamp, lerp, TAU } from '../../core/math';
import { LAYER, patchMaterial, setLayer, U } from '../shared';
import { n2 } from '../../world/terrain-grid';
import type { LandField } from '../../world/terrain';
import type { LandUniforms } from './terrain-glsl';

export interface SeabedView { group: THREE.Group; update(env: EnvState, f: FrameInfo): void; reset(): void; dispose(): void }
import { MAKE, type Kind } from './seabed-geo';
import { createUndersky } from './undersky';
import { GLSL_CAUSTIC_NET } from '../ocean/caustics.glsl';
const CORAL: RGB[] = [[0.98, 0.2, 0.42], [1, 0.4, 0.07], [0.98, 0.74, 0.1], [0.52, 0.2, 0.92], [0.08, 0.62, 0.6], [0.92, 0.8, 0.62], [0.9, 0.06, 0.1], [0.5, 0.8, 0.14]];
interface Rule { k: Kind; /** 相对密度 */ w: number; d: [number, number]; s: [number, number]; /** 成片尺度 */ patch: number; col: RGB[]; flex?: number; /** 依水深拉高 */ tall?: boolean }
const RULES: Record<string, Rule[]> = {
  coral: [
    { k: 'stag', w: 9, d: [1.6, 26], s: [0.7, 2.1], patch: 0.1, col: CORAL },
    { k: 'table', w: 5, d: [2, 24], s: [0.9, 2.6], patch: 0.2, col: [CORAL[5]!, CORAL[4]!, CORAL[2]!, CORAL[1]!] },
    { k: 'brain', w: 5, d: [1.4, 34], s: [0.6, 2.2], patch: 0.05, col: [CORAL[2]!, CORAL[7]!, CORAL[5]!, CORAL[0]!] },
    { k: 'fan', w: 4, d: [4, 40], s: [0.9, 2.2], patch: 0.25, col: [CORAL[3]!, CORAL[0]!, CORAL[6]!, CORAL[2]!] },
    { k: 'anem', w: 4, d: [1.8, 20], s: [0.7, 1.7], patch: 0.12, col: [[0.95, 0.35, 0.72], [0.35, 0.85, 0.35], [0.62, 0.42, 0.98], [1, 0.62, 0.2]] },
    { k: 'shelf', w: 5, d: [2.4, 34], s: [0.8, 2.3], patch: 0.12, col: [CORAL[1]!, CORAL[4]!, CORAL[0]!, CORAL[2]!] },
    { k: 'grass', w: 9, d: [1.8, 12], s: [0.5, 1.0], patch: -0.35, col: [[0.08, 0.26, 0.05], [0.16, 0.34, 0.06]] },
    { k: 'tubes', w: 3, d: [5, 40], s: [0.6, 1.5], patch: 0.2, col: [CORAL[3]!, CORAL[2]!, CORAL[1]!] },
    { k: 'rock', w: 3, d: [0.8, 60], s: [0.8, 2.6], patch: 0.02, col: [[0.52, 0.42, 0.34], [0.44, 0.36, 0.36]] },
  ],
  weed: [{ k: 'kelp', w: 12, d: [5, 60], s: [1, 1], patch: 0.05, col: [[0.2, 0.15, 0.03], [0.16, 0.14, 0.035]], tall: true, flex: 1 }, { k: 'grass', w: 14, d: [1, 24], s: [0.6, 1.6], patch: 0, col: [[0.13, 0.12, 0.03], [0.08, 0.1, 0.03]] }, { k: 'wood', w: 4, d: [1, 60], s: [1.4, 4.5], patch: 0.1, col: [[0.13, 0.09, 0.055], [0.09, 0.075, 0.055]] }, { k: 'rock', w: 5, d: [0.5, 60], s: [0.8, 3], patch: 0, col: [[0.16, 0.14, 0.09]] }, { k: 'tubes', w: 2, d: [6, 60], s: [0.6, 1.4], patch: 0.2, col: [CORAL[5]!, CORAL[2]!] }],
  lava: [{ k: 'vent', w: 1.6, d: [14, 120], s: [2.5, 8], patch: 0.25, col: [[0.13, 0.1, 0.08], [0.2, 0.13, 0.05]] }, { k: 'worms', w: 5, d: [14, 120], s: [0.9, 2], patch: 0.2, col: [[0.5, 0.45, 0.36]] }, { k: 'rock', w: 9, d: [1, 120], s: [0.8, 3.4], patch: -0.1, col: [[0.05, 0.046, 0.046], [0.09, 0.055, 0.035]] }, { k: 'stag', w: 2, d: [3, 22], s: [0.5, 1.2], patch: 0.25, col: [CORAL[1]!, CORAL[6]!] }, { k: 'fan', w: 2, d: [6, 50], s: [0.8, 1.8], patch: 0.25, col: [CORAL[6]!, CORAL[1]!] }],
  mud: [{ k: 'grass', w: 12, d: [1.5, 14], s: [0.6, 1.4], patch: 0, col: [[0.07, 0.13, 0.03], [0.1, 0.14, 0.04]] }, { k: 'rock', w: 7, d: [1, 60], s: [0.8, 3.6], patch: 0.05, col: [[0.2, 0.2, 0.17], [0.14, 0.15, 0.12]] }, { k: 'kelp', w: 4, d: [5, 26], s: [1, 1], patch: 0.2, col: [[0.09, 0.14, 0.04]], tall: true, flex: 1 }, { k: 'tubes', w: 2, d: [6, 50], s: [0.5, 1.2], patch: 0.2, col: [CORAL[5]!, CORAL[7]!] }],
  ice: [{ k: 'rock', w: 6, d: [1, 90], s: [0.8, 3], patch: 0, col: [[0.3, 0.38, 0.44]] }, { k: 'tubes', w: 5, d: [6, 90], s: [0.7, 1.8], patch: 0.1, col: [[0.6, 0.62, 0.6], [0.55, 0.4, 0.2]] }, { k: 'fan', w: 4, d: [8, 90], s: [0.8, 2], patch: 0.15, col: [[0.6, 0.3, 0.32], [0.6, 0.5, 0.4]] }],
  // 静海的深处没有日光，活物自己点灯
  void: [{ k: 'anem', w: 7, d: [1.6, 90], s: [0.7, 2.2], patch: 0.02, col: [[0.1, 0.9, 0.72], [0.22, 0.42, 1], [0.8, 0.2, 0.75]] }, { k: 'tubes', w: 5, d: [2.5, 90], s: [0.7, 2], patch: 0.08, col: [[0.12, 0.62, 0.9], [0.55, 0.25, 0.95]] }, { k: 'fan', w: 5, d: [3, 90], s: [1, 2.6], patch: 0.06, col: [[0.3, 0.3, 1], [0.1, 0.8, 0.8], [0.75, 0.2, 0.8]] }, { k: 'rock', w: 4, d: [1, 90], s: [0.8, 2.8], patch: 0.02, col: [[0.12, 0.12, 0.2], [0.1, 0.13, 0.17]] }],
};
const BYKIND: Record<string, string> = { void: 'void', sand: 'coral', coral: 'coral', weed: 'weed', lava: 'lava', mud: 'mud', ice: 'ice' };
/** 石头上的附着物：颜色与厚度 */
const BEDT: Record<string, [number, number, number, number]> = { void: [0.05, 0.2, 0.24, 0.6], sand: [0.62, 0.17, 0.3, 0.75], coral: [0.62, 0.17, 0.3, 0.75], weed: [0.1, 0.1, 0.025, 0.85], mud: [0.06, 0.11, 0.035, 0.8], lava: [0.2, 0.09, 0.03, 0.5], ice: [0.32, 0.2, 0.2, 0.35] };
const CELLM = 24;
interface Cell { key: number; n: number[]; m: Float32Array[]; y: number; vents: number[]; d: number }

export function createSeabed(engine: Engine, region: RegionDef, field: () => LandField, land: LandUniforms): SeabedView {
  const group = new THREE.Group(), name = BYKIND[region.seabed.kind], rules = name ? RULES[name]! : []; group.name = 'seabed'; 
  if (region.seabed.kind === 'cloud') return createUndersky(engine, region);
  if (!rules.length || engine.q.lean) return { /* 俯视隔着二十米水，珊瑚一株也看不见 */ group, update() {}, reset() {}, dispose() {} };
  const q = engine.q.level, R = q === 'low' ? 44 : q === 'mid' ? 64 : 88, dens = (q === 'low' ? 110 : q === 'mid' ? 300 : 440) * (name === 'coral' ? 2 : 1), rad = Math.ceil(R / CELLM), uR = { value: 1 }, garden = name === 'coral', lit = region.sea.glow ?? (name === 'void' ? [0.55, 0.8, 0.9] : region.id === 'voltage' ? [0.2, 1.4, 8] : null) /* 风暴海的藻梢带电；藻色几乎没有蓝，得按倍数补 */, glow = lit ? 1 : 0, wsum = rules.reduce((s, r) => s + r.w, 0);
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide }), { uniforms: { uR, uMat: land.uMat, uBedT: { value: new THREE.Vector4(...BEDT[region.seabed.kind] ?? BEDT.sand!) }, uGlow: { value: lit ? new THREE.Vector3(...lit) : new THREE.Vector3() }, uFl: U.uSunCol },
    vertPars: 'attribute vec2 kw; attribute vec4 mA, mB, mC; attribute vec4 iC; uniform vec3 uCam; uniform float uR; varying vec4 vC; varying float vK;\n', // 自带 3×4 实例矩阵，免去 InstancedMesh 的整块上传
    vert: `{ float w = kw.y * iC.w; vec3 o = vec3(mA.w, mB.w, mC.w); vec3 q = transformed; q = vec3(dot(mA.xyz, q), q.y * mB.y , dot(mC.xyz, q));
      float ph = uTime * 1.1 + o.x * 0.21 + o.z * 0.17; q.xz += vec2(sin(ph) + 0.4 * sin(ph * 2.3 + 1.0), cos(ph * 0.8)) * w * 0.5; q *= 1.0 - smoothstep(mB.x * 0.72 * uR, mB.x * uR, distance(uCam.xz, o.xz)); // mB.x：该株的消失距离，近密远疏
      transformed = o + q; vC = iC; vK = kw.x; }`,
    fragPars: `varying vec4 vC; varying float vK; uniform vec3 uGlow, uFl; uniform sampler2DArray uMat; uniform vec4 uBedT; vec4 tx_; ${GLSL_CAUSTIC_NET}`, // iC.w < 0 是石头：借地形图集做纹理，顶上长一层附着物
    frag: `{ float k = abs(vK), rk = step(vC.w, 0.0); hwSun_ *= causticNet(vWp);
      if (rk > 0.5) { tx_ = texture(uMat, vec3(vWp.xz * 0.31 + vWp.y * vec2(0.23, -0.19), 0.0)); diffuseColor.rgb = vC.rgb * mix(0.35, 1.0, clamp(k, 0.0, 1.0)) * (0.6 + 0.4 * k) * (0.35 + 1.3 * tx_.z) * mix(0.5, 1.1, tx_.w); float g = texture(uMat, vec3(vWp.xz * 0.07, 3.0)).z; diffuseColor.rgb = mix(diffuseColor.rgb, uBedT.rgb * (0.4 + 1.2 * tx_.w), smoothstep(0.38, 0.66, g * 0.7 + k * 0.45 - 0.12) * uBedT.w); }
      else { tx_ = texture(uMat, vec3(vWp.xz * 1.35 + vWp.y * vec2(0.93, -0.79), 7.0)); vec3 c = vK < 0.0 ? vec3(0.55, 0.03, 0.02) : vC.rgb; // 根部沉进冷暗里，往上是本色，新长的尖和边发白
        c = mix(c * vec3(0.3, 0.24, 0.42), c, smoothstep(0.25, 0.85, k)); c = mix(c, mix(c, vec3(1.0, 0.95, 0.84), 0.62), smoothstep(0.98, 1.34, k) * 0.85); diffuseColor.rgb = c * (0.62 + 0.62 * tx_.z) * mix(0.62, 1.1, tx_.w); } }`,
    fragNormal: 'normal = normalize(normal + (viewMatrix * vec4(tx_.x * 2.0 - 1.0, 0.0, tx_.y * 2.0 - 1.0, 0.0)).xyz * (vC.w <= 0.0 ? 0.7 : 0.45));',
    // 珊瑚是半透的肉：背光时从薄边透出更艳的本色，侧看有一圈亮边，朝天的一面接住水面漫下来的光
    fragEmissive: `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(uCam - vWp); if (vC.w > 0.0) { float k = abs(vK), thin = smoothstep(0.35, 1.15, k), fr = 1.0 - abs(dot(wn, wv)), bk = max(-dot(wn, uSunDir), 0.0) * 0.55 + pow(max(-dot(wv, uSunDir), 0.0), 3.0) * 0.6; vec3 sat = vC.rgb * (0.35 + 0.75 * vC.rgb), at = uFl * exp(min(vWp.y, 0.0) * vec3(0.05, 0.02, 0.015));
      float ed = smoothstep(0.45, 0.95, fr); totalEmissiveRadiance += sat * at * thin * (0.27 * bk + 0.07 * fr * fr + 0.36 * ed * ed * (0.45 + 0.55 * hwSun_)) + mix(sat, vec3(1.0, 0.93, 0.8), 0.45) * at * 0.05 * smoothstep(1.0, 1.3, k) * hwSun_ + vC.rgb * uSkyAmb * (0.3 * max(wn.y, 0.0) + 0.55 * fr * fr * fr) * smoothstep(0.2, 0.9, k); }
      totalEmissiveRadiance += uGlow * vC.rgb * smoothstep(0.7, 1.25, vK) * ${glow}.0 * (vC.w <= 0.0 ? 0.25 : 1.6); }` });
  // 法线也要随实例旋转
  { const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(vec3(dot(mA.xyz, objectNormal), objectNormal.y * mB.y, dot(mC.xyz, objectNormal)));'); }; mat.customProgramCacheKey = () => key + '|inst'; }
  const seed = new Rng(region.order * 97), cap = q === 'low' ? 260 : q === 'mid' ? 400 : 1100, STRIDE = 16, far = q === 'low' || q === 'mid' ? 0.7 : 1; // 中低档铺近一些，远处隔着水本来也看不清
  const layers = (q === 'low' ? [false] : [true, false]).flatMap((near) => rules.map((r, a) => { const lim = near ? Math.min(cap, q === 'mid' ? 150 : 260) : cap, g = MAKE[r.k](seed.fork(r.k), near, q === 'high' || q === 'ultra'), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(lim * STRIDE), STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage); for (const [n, o] of [['mA', 0], ['mB', 4], ['mC', 8], ['iC', 12]] as const) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o)); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = false; m.name = r.k + (near ? '' : '.far'); m.visible = false; group.add(m); return { a, near, lim, g, buf, m }; })), NEAR = q === 'low' ? 0 : q === 'mid' ? 11 : 20; // 细档只给身边十来米，按株分；远的换粗档，隔着水看不出来
  // 热泉的烟
  const vi = rules.findIndex((r) => r.k === 'vent'), PUFF = 9, pg = new THREE.InstancedBufferGeometry(), pb = new THREE.InstancedBufferAttribute(new Float32Array(40 * PUFF * 4), 4); let plume: THREE.Mesh | null = null;
  if (vi >= 0) { const pl = new THREE.PlaneGeometry(1, 1); pg.setIndex(pl.index); pg.setAttribute('position', pl.attributes.position!); pg.setAttribute('uv', pl.attributes.uv!); pg.setAttribute('iP', pb); pb.setUsage(THREE.DynamicDrawUsage); pg.instanceCount = 0;
    plume = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'attribute vec4 iP; uniform float uTime; varying vec2 v; varying float a; varying vec3 w; void main(){ float k = fract(uTime * 0.09 + iP.w); vec3 c = iP.xyz + vec3(sin(k * 5.0 + iP.w * 40.0) * k * 1.4 + k * k * 2.0, k * 11.0, cos(k * 4.0 + iP.w * 30.0) * k * 1.2); vec4 m = viewMatrix * vec4(c, 1.0); m.xy += position.xy * (0.7 + k * 4.6); v = uv * 2.0 - 1.0; a = smoothstep(0.0, 0.06, k) * (1.0 - k) * (1.0 - k); w = c; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 v; varying float a; varying vec3 w; uniform vec3 uSunCol, uSkyAmb; uniform float uTime; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); } void main(){ float r = dot(v, v), d = n(v * 2.2 + w.xz * 3.0 - vec2(0.0, uTime * 0.5)) * 0.6 + n(v * 5.0 + 9.0 - uTime * 0.4) * 0.4; float k = smoothstep(1.0, 0.1 + 0.0, 1.0) * 0.0 + (1.0 - smoothstep(0.15, 1.0, r + (d - 0.5) * 0.9)); gl_FragColor = vec4(vec3(0.035, 0.03, 0.028) * (uSunCol + uSkyAmb) * (0.6 + d), k * a * 0.8); }'.replace('smoothstep(1.0, 0.1 + 0.0, 1.0) * 0.0 + ', '') }));
    plume.frustumCulled = false; plume.visible = false; plume.name = 'plume'; group.add(plume); }
  setLayer(group, LAYER.WORLD);

  const cells = new Map<number, Cell>(), key = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048), M = new Float32Array(16);
  const make = (ci: number, cj: number): Cell => {
    const F = field(), r = new Rng(key(ci, cj) * 31 + region.order), tmp: number[][] = rules.map(() => []), vents: number[] = [], near: [number, number][] = []; let lo = 0; const x0 = ci * CELLM, z0 = cj * CELLM, mid = F.groundAt(x0 + 12, z0 + 12);
    if ((mid < -95 && name !== 'void') || mid > 14) return { key: key(ci, cj), n: rules.map(() => 0), m: rules.map(() => M), y: 0, vents, d: 0 };
    for (let k = 0; k < dens; k++) {
      let x = x0 + r.next() * CELLM, z = z0 + r.next() * CELLM; if (garden && near.length && r.next() < 0.55) { const p = near[Math.floor(r.next() * near.length)]!; x = p[0] + (r.next() - 0.5) * 4.6; z = p[1] + (r.next() - 0.5) * 4.6; } // 六成挨着已有的长
      const y = F.groundAt(x, z), sc = r.next(), yaw = r.next() * TAU, cp = r.next(), jit = r.next(), dep = -y; let pick = r.next() * wsum, a = 0; while (a < rules.length - 1 && (pick -= rules[a]!.w) > 0) a++;
      const ru = rules[a]!; if (dep < ru.d[0] || dep > ru.d[1]) continue; const rf = R * (0.24 + 0.76 * Math.pow(1 - (k + 0.5) / dens, garden ? 4.6 : 2.4)) * (ru.k === 'kelp' || ru.k === 'vent' ? 1.4 : 1); const pn = garden && ru.patch >= 0 ? n2(x / 27 + 3, z / 27 + 5) * 0.62 + n2(x / 8, z / 8) * 0.34 + n2(x / 21 + a * 3.7, z / 21 + 5) * 0.3 + 0.16 : n2(x / 21 + a * 3.7, z / 21 + 5) * 0.75 + n2(x / 7, z / 7 + a) * 0.25; // 珊瑚认同一张礁图，聚成一座座花园，中间留沙
      if (ru.patch < 0 ? pn > -ru.patch * 0.5 : pn < ru.patch - 0.12) continue;
      let s = lerp(ru.s[0], ru.s[1], sc * sc * sc * 0.6 + sc * 0.4); if (dep < 3) s = Math.min(s, (dep - 0.5) * 0.7); const sy = ru.tall ? Math.min(dep * lerp(0.45, 0.94, sc), 22) : s * lerp(0.8, 1.2, jit), sh = ru.tall ? Math.min(9, sy) * lerp(0.7, 1.1, jit) : s; if (s < 0.2) continue; if (garden && ru.patch >= 0 && near.length < 90) near.push([x, z]);
      const col = ru.col[Math.floor(clamp((n2(x / 9 + 40, z / 9) * 0.9 + 0.5) * 0.45 + cp * 0.55, 0, 0.999) * ru.col.length)]!, v = 0.75 + 0.5 * jit, c = Math.cos(yaw), q2 = Math.sin(yaw), tx = (F.groundAt(x + 1, z) - y) * -0.35, tz = (F.groundAt(x, z + 1) - y) * -0.35;
      tmp[a]!.push(c * sh, tx * sy, q2 * sh, x, Math.min(R, rf), sy, 0, y - 0.05 * s, -q2 * sh, tz * sy, c * sh, z, col[0] * v, col[1] * v, col[2] * v, ru.k === 'rock' ? 0 : ru.flex ? 2.6 : s * 0.5); lo = Math.min(lo, y); if (a === vi && vents.length < 3 * PUFF * 4) for (let p = 0; p < PUFF; p++) vents.push(x, y + sy * 0.98, z, (p + jit) / PUFF);
    }
    return { key: key(ci, cj), n: tmp.map((t) => t.length / STRIDE), m: tmp.map((t) => new Float32Array(t)), y: lo, vents, d: 0 };
  };
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 28); let sig = -1;
  return {
    group,
    update(_env, f) {
      const cam = f.camera, cx = cam.position.x, cz = cam.position.z, ci = Math.floor(cx / CELLM), cj = Math.floor(cz / CELLM); if (cam.position.y > 90) { for (const l of layers) l.m.visible = false; if (plume) plume.visible = false; sig = -1; return; }
      const vk = lerp(1, 0.55, clamp((cam.position.y - 0.4) / 2)) * far; uR.value = vk; const nr = cam.position.y > 0.6 ? 0 : NEAR; // 人在水上就全用粗档； 眼睛在水面上时隔着水看，远处的省掉
      fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let budget = f.frame < 3 ? 400 : 2, h = 17; const vis: Cell[] = [];
      for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const X = (ci + i + 0.5) * CELLM, Z = (cj + j + 0.5) * CELLM; if (Math.hypot(X - cx, Z - cz) > R + 12) continue; const k = key(ci + i, cj + j); let c = cells.get(k); if (!c) { if (budget-- <= 0) continue; c = make(ci + i, cj + j); cells.set(k, c); } if (c.n.every((v) => !v)) continue; sph.center.set(X, c.y * 0.6, Z); sph.radius = 18 - c.y * 0.5; if (!fr.intersectsSphere(sph)) continue; const dx = Math.max(0, Math.abs(X - cx) - 12), dz = Math.max(0, Math.abs(Z - cz) - 12); c.d = Math.max(0, Math.hypot(dx, dz) - 2); vis.push(c); h = Math.imul(h, 31) + (k & 0xffffff); } h = Math.imul(h, 31) + Math.round(cx / 2) * 4099 + Math.round(cz / 2) + Math.round(vk * 20) * 7919; vis.sort((a, b) => a.d - b.d);
      if (cells.size > 420) for (const [k] of cells) { cells.delete(k); if (cells.size <= 300) break; }
      if (h === sig) return; sig = h; vis.sort((a, b) => a.d - b.d); // 近的先进缓冲：实例满了丢的是远处，不是脚下
      layers.forEach((l) => { let n = 0; const a = l.a, arr = l.buf.array as Float32Array; for (const c of vis) { const mix = c.d < nr; if (l.near && !mix) continue; const m = c.m[a]!; let k = mix ? c.n[a]! : Math.min(c.n[a]!, l.lim - n); if (k <= 0) continue; if (m[(k - 1) * STRIDE + 4]! * vk < c.d) { let lo = 0, hi = k; while (lo < hi) { const q = (lo + hi) >> 1; if (m[q * STRIDE + 4]! * vk < c.d) hi = q; else lo = q + 1; } k = lo; if (!k) continue; } // 同格内按消失距离降序，二分截断
        if (mix) { for (let o = 0; o < k && n < l.lim; o++) { const b = o * STRIDE, dx = m[b + 3]! - cx, dz = m[b + 11]! - cz; if (dx * dx + dz * dz < nr * nr !== l.near) continue; for (let e = 0; e < STRIDE; e++) arr[n * STRIDE + e] = m[b + e]!; n++; } continue; }
        arr.set(k === c.n[a] ? m : m.subarray(0, k * STRIDE), n * STRIDE); n += k; } l.g.instanceCount = n; l.m.visible = n > 0; if (n) { l.buf.clearUpdateRanges(); l.buf.addUpdateRange(0, n * STRIDE); l.buf.needsUpdate = true; } });
      if (plume) { let n = 0; const arr = pb.array as Float32Array; for (const c of vis) for (let k = 0; k < c.vents.length && n < arr.length; k++) arr[n++] = c.vents[k]!; pg.instanceCount = n / 4; plume.visible = n > 0; pb.needsUpdate = true; }
    },
    reset() { cells.clear(); sig = -1; },
    dispose() { for (const l of layers) l.g.dispose(); mat.dispose(); pg.dispose(); (plume?.material as THREE.Material | undefined)?.dispose(); },
  };
}

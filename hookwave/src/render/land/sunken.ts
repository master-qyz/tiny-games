// 深水里的看头：静海悬着的三角钢琴（一道光柱落在上面）、风暴海系泊的收雷线圈、深水几片海的发光水母。
// 摆位只由格子坐标决定，跟着镜头换格；镜头不在水下就不画。光晕与光柱由 ocean/glow.ts 登记，在水下后期里积。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { RegionDef, RegionId } from '../../core/types';
import { Rng } from '../../core/rng';
import { clamp, lerp, TAU } from '../../core/math';
import { GLSL_ATMOS, LAYER, U, patchMaterial, setLayer } from '../shared';
import type { LandField } from '../../world/terrain';
import { GLSL_MEDIUM } from '../ocean/water.glsl';
import { clearGlow, setGlow } from '../ocean/glow';
import { coilGeo, jellyGeo, pianoGeo } from './sunken-geo';

type RGB3 = [number, number, number];
/** 大件：格子边长、占格概率、尺寸、顶到原点与原点到底的高度、允许的原点深度 */
interface Prop { cell: number; odds: number; scale: [number, number]; top: number; foot: number; y: [number, number]; lie: boolean; light: RGB3 }
const PROPS: Partial<Record<RegionId, Prop>> = {
  hush: { cell: 32, odds: 0.86, scale: [2.7, 3.7], top: 1.6, foot: 1, y: [-8.5, -14], lie: true, light: [0.5, 1.9, 2.1] },
  voltage: { cell: 25, odds: 0.9, scale: [0.95, 1.25], top: 5.6, foot: 3.3, y: [-11.5, -16], lie: false, light: [2.4, 1.5, 6.5] },
};
/** 水母：两种颜色、只数（mid）、伞半径、活动的深度 */
const JELLY: Partial<Record<RegionId, { a: RGB3; b: RGB3; n: number; r: [number, number]; y: [number, number]; k: number }>> = {
  aurora: { a: [0.35, 1.0, 1.0], b: [1.0, 0.42, 0.85], n: 18, r: [0.45, 1.8], y: [-3.5, -17], k: 1 },
  hush: { a: [0.08, 1.0, 0.72], b: [0.75, 0.25, 1.0], n: 15, r: [0.4, 1.5], y: [-3, -16], k: 0.5 },
  voltage: { a: [0.35, 0.55, 1.0], b: [1.0, 0.78, 0.2], n: 12, r: [0.35, 1.05], y: [-4, -13], k: 0.8 },
  neon: { a: [0.1, 0.9, 1.0], b: [1.0, 0.18, 0.65], n: 11, r: [0.3, 1.0], y: [-3, -14], k: 0.6 },
};
export interface SunkenView { group: THREE.Group; update(f: FrameInfo): void; dispose(): void }

const PILLAR: RGB3 = [0.09, 0.25, 0.30], HALO_P: RGB3 = [0.03, 0.24, 0.22], HALO_V: RGB3 = [0.26, 0.13, 0.80], BOX = 42;
export function createSunken(engine: Engine, region: RegionDef, field: () => LandField): SunkenView | null {
  const id = region.id, D = PROPS[id], J = JELLY[id]; if (!D && !J) return null;
  const group = new THREE.Group(), fine = engine.q.level !== 'low', rng = new Rng(region.order * 577 + 21), free: (() => void)[] = []; group.name = 'sunken'; group.visible = false;
  let mesh: THREE.InstancedMesh | null = null; const REACH = 1, CAP = 9, key = { value: new THREE.Vector4() };
  if (D) {
    const geo = id === 'hush' ? pianoGeo(rng.fork('piano'), fine) : coilGeo(rng.fork('coil'), fine), mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.34, side: THREE.DoubleSide }), { rim: 1.1, react: 0.12, uniforms: { uKey: key },
      vertPars: 'attribute vec2 kw; varying float vK; varying vec3 vO; varying float vS;\n',
      // 电丝的扭动由几个互不成比例的频率叠出来：一直在爬，但亮度不跳
      vert: '{ vK = kw.x; vO = position; vS = float(gl_InstanceID); float m = floor(kw.x + 0.001), p = uTime * 0.7 + vS * 1.9 + position.y * 1.7; if (m > 8.5 && m < 9.5) { vec3 q = position * 2.6 + vS * 3.0; float t = uTime * 1.15; transformed += vec3(sin(q.y * 2.3 + t) + 0.6 * sin(q.z * 4.1 - t * 1.7), sin(q.x * 2.7 - t * 1.3) + 0.5 * sin(q.z * 5.0 + t * 0.9), sin(q.x * 2.1 + t * 1.1) + 0.6 * sin(q.y * 4.7 - t)) * kw.y * 0.34; } else transformed.xz += vec2(sin(p), cos(p * 0.8)) * kw.y * 0.3; }',
      fragPars: 'varying float vK; varying vec3 vO; varying float vS; uniform vec4 uBeat, uKey;',
      frag: `{ float m = floor(vK + 0.001), h = vK - m; vec3 c = vec3(0.86, 0.87, 0.92);
        if (m > 0.5) c = m < 1.5 ? vec3(0.95, 0.62, 0.18) : m < 2.5 ? vec3(0.02, 0.02, 0.03) : m < 3.5 ? mix(vec3(0.05), vec3(0.95, 0.93, 0.86), smoothstep(0.03, 0.09, abs(fract((vO.x + 0.67) / 0.047857) - 0.5) * -1.0 + 0.5)) : m < 4.5 ? vec3(0.1, 0.4, 0.4) : m < 5.5 ? mix(vec3(0.03, 0.03, 0.035), vec3(1.0, 0.70, 0.02), smoothstep(-0.08, 0.08, sin(atan(vO.z, vO.x) * 8.0 + vO.y * 6.5))) : m < 6.5 ? mix(vec3(0.30, 0.09, 0.03), vec3(0.98, 0.44, 0.16), smoothstep(-0.5, 0.6, sin(vO.y * 46.0))) : m < 7.5 ? vec3(0.62, 0.68, 0.78) : m < 8.5 ? mix(vec3(0.24, 0.13, 0.08), vec3(0.5, 0.32, 0.12), 0.5 + 0.5 * sin(vO.y * 7.0 + vO.x * 5.0)) : m < 9.5 ? vec3(0.1) : m < 10.5 ? vec3(0.04, 0.22, 0.2) : vec3(0.95, 0.9, 0.78);
        diffuseColor.rgb = c * (0.45 + 0.6 * h); }`,
      fragEmissive: `{ float m = floor(vK + 0.001), h = vK - m; vec3 wn = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance += diffuseColor.rgb * uKey.rgb * (0.16 + 0.84 * max(wn.y, 0.0)) * uKey.w; // 光柱落在朝天的面上
        if (m > 3.5 && m < 4.5) totalEmissiveRadiance += mix(vec3(0.05, 1.3, 0.95), vec3(0.75, 0.35, 1.7), h) * (0.35 + 1.5 * pow(0.5 + 0.5 * sin(uTime * 0.8 - h * 9.0 + vS), 6.0) + 0.5 * uBeat.y); // 没人弹，弦自己一根根亮过去
        if (m > 2.5 && m < 3.5) totalEmissiveRadiance += vec3(0.08, 0.9, 0.8) * pow(0.5 + 0.5 * sin(floor((vO.x + 0.67) / 0.047857) * 0.52 - uTime * 0.8 + vS), 14.0) * 0.8;
        if (m > 8.5 && m < 9.5) totalEmissiveRadiance += mix(vec3(0.75, 0.28, 2.3), vec3(1.5, 1.7, 3.4), h) * (0.85 + 0.15 * sin(uTime * 1.3 + vS * 2.0 + vO.x * 2.0));
        if (m > 9.5 && m < 10.5) totalEmissiveRadiance += (${id === 'hush' ? 'mix(vec3(0.02, 0.35, 0.3), vec3(0.2, 1.6, 1.1), smoothstep(0.4, 0.95, h))' : 'mix(vec3(0.05, 0.1, 0.35), vec3(0.3, 0.9, 1.6), smoothstep(0.4, 0.95, h))'}) * (0.7 + 0.3 * sin(uTime * 0.9 + vO.x * 9.0 + vO.y * 5.0));
        ${id === 'voltage' ? 'if (m > 5.5 && m < 7.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 0.38, 1.5) * smoothstep(1.2, 4.4, vO.y) * (0.35 + 0.65 * max(wn.y, 0.0) + 0.3 * (1.0 - abs(dot(wn, normalize(uCam - vWp)))));' : ''} }` });
    mesh = new THREE.InstancedMesh(geo, mat, CAP); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.receiveShadow = false; mesh.name = 'relic'; group.add(mesh); free.push(() => { geo.dispose(); mat.dispose(); mesh!.dispose(); });
  }
  if (J) {
    const base = jellyGeo(rng.fork('jelly'), engine.q.level === 'high' || engine.q.level === 'ultra'), g = new THREE.InstancedBufferGeometry(), n = Math.round(J.n * (engine.q.level === 'low' ? 0.6 : engine.q.level === 'mid' ? 1 : 1.4)), S = new Float32Array(n * 4), r = rng.fork('drift'); for (let i = 0; i < S.length; i++) S[i] = r.next(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]!); g.setIndex(base.index); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
    // 伞是半透的，可水雾按深度算，不写深度就会被当成四千米外的东西整个吃掉。所以写深度、自己把背后的水色垫进去
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uJa: { value: new THREE.Vector3(...J.a) }, uJb: { value: new THREE.Vector3(...J.b) }, uJr: { value: new THREE.Vector4(J.r[0], J.r[1], J.y[0], J.y[1]) }, uJk: { value: J.k } },
      vertexShader: `uniform vec3 uCam, uJa, uJb; uniform vec4 uJr; uniform float uTime; attribute vec4 iS; attribute vec2 kw; varying vec3 vP, vN, vC; varying float vK, vF, vD; varying vec2 vA;
        void main() { float s = mix(uJr.x, uJr.y, iS.w * iS.w), ph = uTime * mix(1.5, 0.75, iS.w) + iS.x * 40.0, q = 0.5 + 0.5 * sin(ph), sq = q * q; float up = smoothstep(0.0, 1.0, q); vec2 h = iS.xy * ${BOX.toFixed(1)} + vec2(sin(uTime * 0.05 + iS.z * 9.0), cos(uTime * 0.04 + iS.x * 7.0)) * 3.0 + uTime * vec2(0.10, 0.06), c = uCam.xz + mod(h - uCam.xz, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
          float far = length(c - uCam.xz); vD = 1.0 - smoothstep(${(BOX * 0.36).toFixed(1)}, ${(BOX * 0.47).toFixed(1)}, far); s *= step(far, ${(BOX * 0.48).toFixed(1)}) * smoothstep(1.5, 3.0, far); vec3 o = position; float rim = kw.x < 1.0 ? kw.x * kw.x : 1.0; o.xz *= 1.0 - 0.24 * sq * rim; o.y += 0.16 * sq * (1.0 - rim) - (kw.x < 1.0 ? 0.0 : 0.05 * sq);
          o.xz += vec2(sin(uTime * 0.9 + position.y * 1.7 + iS.x * 30.0), cos(uTime * 0.7 + position.y * 1.3 + iS.y * 30.0)) * kw.y * 0.12; float a = iS.z * 0.7 - 0.35, b = iS.x * 0.8 - 0.4; mat3 R = mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
          vP = R * o * s + vec3(c.x, mix(uJr.z, uJr.w, iS.z) + 0.35 * up * s + 0.6 * sin(uTime * 0.13 + iS.y * 20.0), c.y); vN = R * normal; vK = kw.x; vA = position.xz; vC = mix(uJa, uJb, step(0.55, fract(iS.x * 7.3))); vF = q; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); if (s < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `precision highp float; ${GLSL_ATMOS} ${GLSL_MEDIUM} uniform float uMask, uJk, uTime; varying vec3 vP, vN, vC; varying float vK, vF, vD; varying vec2 vA;
        void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); float fr = 1.0 - abs(dot(N, V)); vec3 bg = mediumCol(-V, max(-uCam.y, 0.0)) * mix(vec3(0.36, 0.5, 0.74), vec3(1.1), smoothstep(-0.7, 0.4, -V.y)) * 0.86, L = seaLight(), c; float r = length(vA), an = atan(vA.y, vA.x);
          if (vK < 1.0) { float lob = smoothstep(0.10, 0.03, abs(length(vec2(r * cos(an * 4.0) * 0.5 + 0.30 - r, r * 0.42 * sin(an * 4.0))) - 0.13)) * smoothstep(0.75, 0.5, vK), ribs = pow(0.5 + 0.5 * cos(an * 16.0), 8.0) * smoothstep(0.35, 0.95, vK), edge = smoothstep(0.86, 0.97, vK); c = bg * (1.0 - 0.12 * fr) + vC * (L * 0.34 * (0.12 + fr * fr) + uJk * (0.03 + 0.55 * fr * fr * fr + 0.42 * lob + 0.20 * ribs + 0.65 * edge * (0.6 + 0.4 * vF))); }
          else if (vK < 2.0) { float t = vK - 1.0; c = bg * 0.9 + vC * (L * 0.12 + uJk * 0.34 * (0.4 + 0.6 * pow(0.5 + 0.5 * sin(t * 26.0 - uTime * 1.4), 4.0)) * (1.0 - 0.6 * t)); }
          else { float t = vK - 2.0; c = mix(bg, bg * 0.7 + mix(vC, vec3(1.0, 0.9, 0.95), 0.35) * (L * 0.3 + uJk * 0.32), 0.8 * (1.0 - t * 0.7)); }
          gl_FragColor = vec4(mix(bg, c, vD), mix(1.0, 0.25, uMask)); }` }); // 走远了融进水色，不缩小也不突然消失
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'jelly'; group.add(m); free.push(() => { g.dispose(); base.dispose(); mat.dispose(); });
  }
  setLayer(group, LAYER.WORLD); group.userData.reflect = false;
  const lamp = D ? engine.lights.add({ x: 0, y: 0, z: 0, r: 15, col: D.light, k: 0 }) : null; if (lamp) free.push(() => engine.lights.remove(lamp));
  interface At { x: number; y: number; z: number; s: number; d: number }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), spots: At[] = [], near = (a: At, b: At) => a.d - b.d; let at = '';
  const place = (cx: number, cz: number) => { if (!D || !mesh) return; const C = D.cell, ci = Math.floor(cx / C), cj = Math.floor(cz / C), k = ci + ',' + cj; if (k === at) return; at = k; mesh.count = 0; spots.length = 0; const F = field();
    for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) { const r = new Rng(((ci + i + 900) * 4099 + (cj + j + 900)) * 11 + region.order); if (r.next() > D.odds) continue; const x = (ci + i + r.range(0.2, 0.8)) * C, z = (cj + j + r.range(0.2, 0.8)) * C, g = F.groundAt(x, z), s = Math.min(lerp(D.scale[0], D.scale[1], r.next()), D.lie ? 9 : (-4.2 - g) / (D.top + D.foot - 0.9)), // 近岸水浅就小一号，环不戳穿水面
        y = Math.max(lerp(D.y[0], D.y[1], r.next()), g + D.foot * s - (D.lie ? 0.35 : 0.9) * s), yaw = r.next() * TAU;
      if (s < 0.5 || y + D.top * s > (D.lie ? -1 : -4) || F.sdfAt(x, z) < (D.lie ? 11 : 4)) continue; // 离岸太近、水太浅的格子空着，不戳穿水面
      const rest = y < g + D.foot * s + 0.2, tilt = D.lie ? (rest ? 0.1 : 0.26) : 0.16; E.set(r.range(-tilt, tilt), yaw, r.range(-tilt, tilt), 'YXZ'); M.compose(P.set(x, y, z), Q.setFromEuler(E), S.setScalar(s)); mesh.setMatrixAt(mesh.count++, M); spots.push({ x, y, z, s, d: 0 }); }
    mesh.instanceMatrix.needsUpdate = true; };
  return {
    group,
    update(f) {
      const c = f.camera.position, on = U.uUnder.value > 0.02 || c.y < 0.5; if (!on) { if (group.visible) { group.visible = false; clearGlow(); if (lamp) lamp.k = 0; } return; } group.visible = true; place(c.x, c.z); if (!D) return;
      for (const s of spots) s.d = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z); spots.sort(near); const n = spots[0], wet = clamp(U.uUnder.value);
      if (lamp) { if (n) { lamp.x = n.x; lamp.z = n.z; lamp.y = n.y + (D.lie ? 0.9 : 4.6) * n.s; lamp.k = wet; } else lamp.k = 0; }
      for (let i = 0; i < 4; i++) { const s = spots[D.lie ? i >> 1 : i]; if (!s) { setGlow(i, 0, 0, 0, 0, PILLAR, 0); continue; } if (D.lie) { if (i & 1) setGlow(i, s.x, s.y + 0.6 * s.s, s.z, 3.2, HALO_P, 1); else setGlow(i, s.x, 0, s.z, 2.1 * s.s, PILLAR, 1, true); } else setGlow(i, s.x, s.y + 4.4 * s.s, s.z, 3.4, HALO_V, 1); }
      key.value.set(0.62, 0.95, 1.08, D.lie ? 1 : 0);
    },
    dispose() { for (const d of free) d(); clearGlow(); group.removeFromParent(); },
  };
}

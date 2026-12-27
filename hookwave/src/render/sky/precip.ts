// 降水：雨丝、雪片、火山灰。画在上采样之后的 CRISP 层：细东西又动得快，进了时间累积就成一片糊。
// 粒子格子跟着相机循环，顶点着色器里算位置，CPU 只喂几个数。
import * as THREE from 'three';
import { clamp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import type { EnvState } from '../../core/types';
import type { Engine, FrameInfo } from '../engine';
import { GLSL_CRISP, LAYER, U, setLayer, type Quality } from '../shared';
import type { SkyLight } from './light';

const N = 5200;
export function createPrecip(e: Engine) {
  const rng = new Rng(5), seed = new Float32Array(N * 4); for (let i = 0; i < seed.length; i++) seed[i] = rng.next();
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = 0;
  const base = { uTime: U.uTime, uCam: U.uCam, uRes: U.uRes, uSkyAmb: U.uSkyAmb, uSunCol: U.uSunCol, uSunDir: U.uSunDir, uFlash: U.uFlash, uUnder: U.uUnder, uSceneDepth: U.uSceneDepth, uNear: U.uNear, uFar: U.uFar };
  const uR = { ...base, uVel: { value: new THREE.Vector3(0, -9, 0) }, uOff: { value: new THREE.Vector3() }, uA: { value: 0 }, uBox: { value: new THREE.Vector3(34, 22, 34) }, uStreak: { value: 0.055 } };
  const WRAP = `vec3 wrap(vec3 s, vec3 off, vec3 box){ vec3 c = uCam + (uFwd * box * 0.36); vec3 p = s * box + off; return c + mod(p - c, box) - box * 0.5; }`;
  const FWD = 'uniform vec3 uCam; const vec3 uF0 = vec3(0.0); vec3 uFwd;';
  const rain = new THREE.ShaderMaterial({ uniforms: uR, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${FWD} attribute vec4 aS; uniform vec3 uVel, uOff, uBox; uniform vec2 uRes; uniform float uStreak, uA; varying vec2 vQ; varying float vA; ${WRAP}
      void main(){ uFwd = -vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]); vec3 p = wrap(aS.xyz, uOff * (0.85 + 0.3 * aS.w), uBox); vec3 v = uVel * (0.85 + 0.3 * aS.w), q = p + v * uStreak * (0.7 + 0.6 * aS.w); if (q.y < 0.05 && p.y < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } q.y = max(q.y, 0.0);
        vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0), b = projectionMatrix * viewMatrix * vec4(q, 1.0); if (a.w < 0.25 || b.w < 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0); vec4 c = mix(a, b, position.y); float px = 0.0016 * projectionMatrix[1][1] * uRes.y * 0.5 / c.w, w = max(px, 0.75);
        vA = uA * clamp(px / w, 0.10, 1.0) * smoothstep(0.4, 2.2, c.w) * (1.0 - smoothstep(13.0, 19.0, c.w)); vQ = vec2(position.x, position.y); c.xy += vec2(-d.y, d.x) * position.x * w * 2.0 / uRes * c.w; gl_Position = c; }`,
    fragmentShader: `${GLSL_CRISP} varying vec2 vQ; varying float vA; uniform vec3 uSkyAmb, uSunCol; uniform float uFlash; void main(){ float a = vA * (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.25, vQ.y) * (1.0 - smoothstep(0.75, 1.0, vQ.y)) * crispVis(gl_FragCoord.z, 0.4); vec3 c = uSkyAmb * 1.55 + uSunCol * 0.12 + vec3(0.7, 0.8, 1.0) * uFlash * 1.5; gl_FragColor = vec4(c * a, a * 0.75); }` });
  const uS = { ...base, uVel: { value: new THREE.Vector3(0, -1, 0) }, uOff: { value: new THREE.Vector3() }, uA: { value: 0 }, uBox: { value: new THREE.Vector3(26, 16, 26) }, uAsh: { value: 0 } };
  const flake = new THREE.ShaderMaterial({ uniforms: uS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${FWD} attribute vec4 aS; uniform vec3 uOff, uBox; uniform vec2 uRes; uniform float uTime, uA, uAsh; varying vec2 vQ; varying float vA, vHot, vSpin; ${WRAP}
      void main(){ uFwd = -vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]); vec3 p = wrap(aS.xyz, uOff * (0.7 + 0.6 * aS.w), uBox); float t = uTime * (0.6 + aS.w) + aS.x * 40.0; p += vec3(sin(t), 0.35 * sin(t * 1.7), cos(t * 0.8)) * 0.35; if (p.y < 0.03) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.0); if (c.w < 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vHot = uAsh * step(0.955, aS.w); float r = mix(0.015 + 0.036 * aS.w * aS.w * aS.w, 0.007 + 0.022 * aS.y * aS.y, uAsh), px = r * projectionMatrix[1][1] * uRes.y * 0.5 / c.w, w = max(px, 0.8);
        vA = uA * min(px * px / (w * w), 1.0) * smoothstep(0.4, 1.8, c.w) * (1.0 - smoothstep(10.0, 14.5, c.w)); vec2 q = vec2(position.x, position.y * 2.0 - 1.0); float an = t * 1.3; vSpin = 0.55 + 0.45 * abs(cos(t * 1.9)); vQ = q; mat2 m = mat2(cos(an), sin(an), -sin(an), cos(an)); c.xy += m * (q * vec2(mix(1.0, vSpin, uAsh), 1.0)) * w * 2.0 / uRes * c.w; gl_Position = c; }`,
    fragmentShader: `${GLSL_CRISP} varying vec2 vQ; varying float vA, vHot, vSpin; uniform vec3 uSkyAmb, uSunCol, uSunDir; uniform float uFlash, uAsh; void main(){ float r = length(vQ), an = atan(vQ.y, vQ.x); float a = 1.0 - smoothstep(mix(0.25, 0.55, uAsh), 1.0, r * (1.0 + 0.22 * sin(an * 6.0) * (1.0 - uAsh) + 0.25 * sin(an * 3.0 + vSpin * 9.0) * uAsh)); a *= vA * crispVis(gl_FragCoord.z, 0.3); vec3 L = uSkyAmb * 1.35 + uSunCol * 0.22 + uFlash * 0.9; vec3 c = L * mix(vec3(0.95), vec3(0.13, 0.115, 0.105), uAsh); c += vec3(9.0, 2.2, 0.35) * vHot * (1.0 - r); gl_FragColor = vec4(c * a, a * (1.0 - 0.7 * vHot)); }` });
  const mRain = setLayer(new THREE.Mesh(g, rain), LAYER.CRISP), g2 = g.clone() as THREE.InstancedBufferGeometry, mFl = setLayer(new THREE.Mesh(g2, flake), LAYER.CRISP); for (const m of [mRain, mFl]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 50; e.scene.add(m); }
  let fx = 1;
  return {
    setQuality(q: Quality) { fx = q.fx; },
    update(v: EnvState, f: FrameInfo, l: SkyLight) {
      void l; const w = U.uWind.value, R = clamp(v.rain), S = clamp(v.snow), A = clamp(v.ash), dry = 1 - smooth(0.5, 1, U.uUnder.value);
      mRain.visible = R > 0.02 && dry > 0.01; if (mRain.visible) { uR.uVel.value.set(w.x * 0.42, -9.2 - R, w.y * 0.42); uR.uOff.value.addScaledVector(uR.uVel.value, f.dt); uR.uA.value = dry * (0.22 + 0.24 * R); g.instanceCount = Math.floor(N * clamp(0.25 + 0.75 * R) * Math.min(1, fx * 0.8)); }
      const k = Math.max(S, A); mFl.visible = k > 0.02 && dry > 0.01; if (mFl.visible) { const a = A > S ? 1 : 0; uS.uAsh.value = a; uS.uVel.value.set(w.x * 0.5, a ? -0.85 : -1.25, w.y * 0.5); uS.uOff.value.addScaledVector(uS.uVel.value, f.dt); uS.uA.value = dry * (a ? 0.9 : 0.85); g2.instanceCount = Math.floor(N * clamp(0.2 + 0.8 * k) * Math.min(1, fx * (a ? 0.35 : 1.3))); }
    },
    dispose() { e.scene.remove(mRain, mFl); g.dispose(); g2.dispose(); rain.dispose(); flake.dispose(); },
  };
}

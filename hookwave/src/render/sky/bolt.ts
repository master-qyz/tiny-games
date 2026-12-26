// 闪电：分叉折线（中点位移）+ 朝向相机的带状网格，数次回击；亮度包络写给 uFlash，照亮云、海面与天穹。
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Engine, FrameInfo } from '../engine';
import { GLSL_CRISP, LAYER, U, setLayer } from '../shared';

const MAXV = 6000;
export function createBolts(e: Engine) {
  const pos = new Float32Array(MAXV * 3), oth = new Float32Array(MAXV * 3), att = new Float32Array(MAXV * 3), idx = new Uint16Array((MAXV / 4) * 6), g = new THREE.BufferGeometry();
  for (let i = 0; i < MAXV / 4; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOther', new THREE.BufferAttribute(oth, 3)); g.setAttribute('aW', new THREE.BufferAttribute(att, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
  const u = { uRes: U.uRes, uB: { value: 0 }, uGrow: { value: 1 }, uFogDen: U.uFogDen, uSceneDepth: U.uSceneDepth, uNear: U.uNear, uFar: U.uFar };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    // aW：x 半宽（米，末端取负：那里的走向反了，左右须对调） y 左右 z 沿程进度。屏幕半宽钳到 0.9 像素，按比例降亮
    vertexShader: `attribute vec3 aOther, aW; uniform vec2 uRes; uniform float uGrow, uFogDen; varying vec2 vS; varying float vA;
      void main(){ vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0); vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
        float px = abs(aW.x) * projectionMatrix[1][1] * uRes.y * 0.5 / a.w, w = max(px, 0.9); vS = vec2(aW.y * sign(aW.x), 0.0); vA = min(px / w, 1.0) * step(aW.z, uGrow) * exp(-a.w * uFogDen * 0.45); a.xy += vec2(-d.y, d.x) * aW.y * w * 3.0 * 2.0 / uRes * a.w; gl_Position = a; }`,
    fragmentShader: `${GLSL_CRISP} varying vec2 vS; varying float vA; uniform float uB; void main(){ float x = abs(vS.x) * 3.0, c = exp(-x * x * 2.2), h = exp(-x * 1.7) * 0.10; vec3 k = vec3(0.82, 0.92, 1.0) * c * 26.0 + vec3(0.46, 0.26, 1.0) * h * 12.0; gl_FragColor = vec4(k * uB * vA * (1.0 - abs(vS.x)) * crispVis(gl_FragCoord.z, 6.0), 1.0); }` });
  const mesh = setLayer(new THREE.Mesh(g, mat), LAYER.CRISP); mesh.frustumCulled = false; mesh.visible = false; e.scene.add(mesh);
  const rng = new Rng(77), at = new THREE.Vector3(0, 0, -900); let n = 0, t = 9, next = 1.5, near = 1, amp = 1, nextS = 0.8, tS = 9, sAmp = 0; const sDir = new THREE.Vector3(0, 0.2, -1);
  const quad = (a: THREE.Vector3, b: THREE.Vector3, w0: number, w1: number, s0: number, s1: number) => {
    if (n + 4 > MAXV) return; const q = [[a, b, w0, 1, s0], [a, b, w0, -1, s0], [b, a, -w1, -1, s1], [b, a, -w1, 1, s1]] as const;
    for (const [p, o, w, sd, s] of q) { p.toArray(pos, n * 3); o.toArray(oth, n * 3); att[n * 3] = w; att[n * 3 + 1] = sd; att[n * 3 + 2] = s; n++; }
  };
  function branch(a: THREE.Vector3, b: THREE.Vector3, w: number, lv: number, s0: number, s1: number) {
    let pts = [a.clone(), b.clone()]; const len = a.distanceTo(b), it = Math.min(7, Math.max(2, Math.round(Math.log2(len / 14))));
    for (let i = 0, amp = len * 0.17; i < it; i++, amp *= 0.54) { const o: THREE.Vector3[] = [pts[0]!]; for (let k = 1; k < pts.length; k++) { const m = pts[k - 1]!.clone().add(pts[k]!).multiplyScalar(0.5); m.x += rng.gauss() * amp * 0.55; m.z += rng.gauss() * amp * 0.55; m.y += rng.gauss() * amp * 0.16; o.push(m, pts[k]!); } pts = o; }
    const N = pts.length - 1; for (let k = 0; k < N; k++) { const f = k / N, f1 = (k + 1) / N, ta = lv ? 1 - f * 0.85 : 1 - 0.35 * f, tb = lv ? 1 - f1 * 0.85 : 1 - 0.35 * f1; quad(pts[k]!, pts[k + 1]!, w * ta, w * tb, s0 + (s1 - s0) * f, s0 + (s1 - s0) * f1);
      if (lv < 3 && k > 1 && rng.chance((lv ? 0.05 : 0.085) * (f < 0.85 ? 1 : 0))) { const p = pts[k]!, dir = pts[Math.min(N, k + 3)]!.clone().sub(p).normalize(), L = len * rng.range(0.10, 0.34) * (1 - f * 0.5), q = p.clone().addScaledVector(dir, L * 0.8).add(new THREE.Vector3(rng.gauss() * L * 0.55, -Math.abs(rng.gauss()) * L * 0.2, rng.gauss() * L * 0.55)); q.y = Math.max(q.y, 18); branch(p, q, w * ta * rng.range(0.28, 0.55), lv + 1, s0 + (s1 - s0) * f, s0 + (s1 - s0) * f + 0.3); } }
  }
  return {
    strike(x?: number, z?: number) {
      const c = e.camera.matrixWorld.elements; let X = x, Z = z;
      if (X === undefined || Z === undefined) { const a = Math.atan2(-c[8]!, -c[10]!) + rng.range(-0.75, 0.75), d = rng.range(500, 2600); X = c[12]! + Math.sin(a) * d; Z = c[14]! + Math.cos(a) * d; }
      n = 0; at.set(X, 0, Z); const dist = Math.hypot(X - c[12]!, Z - c[14]!), top = new THREE.Vector3(X + rng.gauss() * 160, rng.range(560, 760), Z + rng.gauss() * 160); near = clamp(1.25 - dist / 3200, 0.35, 1.2);
      branch(top, at, 1.3, 0, 0, 1); for (const k of ['position', 'aOther', 'aW']) g.attributes[k]!.needsUpdate = true; g.setDrawRange(0, (n / 4) * 6);
      // 光敏安全：一道雷只亮一下，照亮海天的那一下先问末道要名额；要不到就只画电光本身
      amp = e.final.askFlash(); t = 0;
    },
    auto(k: number, f: FrameInfo) { if ((next -= f.dt * k) < 0) { next = rng.range(2.2, 7.5); this.strike(); }
      // 云里的片闪：只点亮一小团云，不照海面
      if ((nextS -= f.dt * k) < 0) { nextS = rng.range(1.1, 3.4); const c = e.camera.matrixWorld.elements, a = Math.atan2(-c[8]!, -c[10]!) + rng.range(-0.9, 0.9), y = rng.range(0.10, 0.42), q = Math.sqrt(1 - y * y); sDir.set(Math.sin(a) * q, y * 0.6, Math.cos(a) * q).normalize(); tS = 0; sAmp = rng.range(0.5, 1); } },
    /** 片闪的方向与强度，写进 xyz / w */
    sheet(f: FrameInfo, o: THREE.Vector4) { tS += f.dt; const v = tS < 1.6 && e.final.flashes !== 'off' ? sAmp * Math.min(1, tS / 0.06) * Math.exp(-Math.max(0, tS - 0.06) / 0.30) : 0; o.set(sDir.x, sDir.y, sDir.z, v > 0.01 ? v : 0); },
    /** 返回当前闪光亮度并写出方向 */
    update(f: FrameInfo, dir: THREE.Vector3): number {
      if (t > 1.6) { mesh.visible = false; return 0; } t += f.dt; const G = 0.05, b = t < G ? 0 : Math.min(1, (t - G) / 0.03 + 0.4) * Math.exp(-Math.max(0, t - G - 0.03) / 0.26), line = t < G ? 0.25 : Math.exp(-(t - G) / 0.16);
      u.uGrow.value = t < G ? t / G : 2; u.uB.value = line; mesh.visible = line > 0.01; dir.set(at.x - f.camera.matrixWorld.elements[12]!, 260, at.z - f.camera.matrixWorld.elements[14]!).normalize(); return b > 0.005 ? b * near * amp : 0;
    },
    dispose() { e.scene.remove(mesh); g.dispose(); mat.dispose(); },
  };
}

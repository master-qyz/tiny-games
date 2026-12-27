// 环境贴图：全景图 → 固定一张立方体 PMREM。整套更新拆成若干小步，每帧走一步，永不卡顿。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { AMB_DESAT } from './light';
import { GLSL_PANO } from './model';

const SIZE = 256, LODS = 6; // three 约定：最粗一级边长 8，级数 = log2(256)-3+1
const FACE = /* glsl */ `uniform int uFace; vec3 faceDir(vec2 uv){ vec2 s = uv * 2.0 - 1.0; return normalize(uFace == 0 ? vec3(1.0, -s.y, -s.x) : uFace == 1 ? vec3(-1.0, -s.y, s.x) : uFace == 2 ? vec3(s.x, 1.0, s.y) : uFace == 3 ? vec3(s.x, -1.0, -s.y) : uFace == 4 ? vec3(s.x, -s.y, 1.0) : vec3(-s.x, -s.y, -1.0)); }`;
// 下半球不是地面而是海：掠射处映天，往下渐成海色反光
const ENV = /* glsl */ `uniform sampler2D tP; uniform vec3 uGround; ${GLSL_PANO}
vec3 env(vec3 d, float lod){ vec3 s = textureLod(tP, panoUv(vec3(d.x, abs(d.y), d.z)), lod).rgb; if (d.y >= 0.0) return s; float f = 0.03 + 0.97 * pow(1.0 + d.y, 5.0); return mix(uGround, s, f); }`;
// 贴图里存的是天的真实辐亮度，海面直接采它、不乘 environmentIntensity，所以这里只许小修：朝天的面实际收到多少，量一遍，
// 与 light.ts 估的差多少就补多少。夹在 0.65~1.5 之间：材质的阴影准了，海面最多也只偏这么一点
const VS = /* glsl */ `varying vec2 vUv; varying float vK; uniform float uWant; ${ENV}
void main(){ vUv = uv; vec3 c = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 24; i++) { float x = (float(i) + 0.5) / 48.0, ph = float(i) * 2.39996323, nl = 1.0 - 2.0 * x, st = 2.0 * sqrt(x * (1.0 - x)); c += env(vec3(cos(ph) * st, nl, sin(ph) * st), 7.0) * nl; w += nl; }
  vK = clamp(uWant / max(dot(c / w, vec3(0.2126, 0.7152, 0.0722)), 1e-4), 0.65, 1.5); gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export function createEnvMap(r: THREE.WebGLRenderer, quad: FullScreenQuad, panoMat: THREE.ShaderMaterial, stars: (scale: number) => void) {
  const pano = new THREE.WebGLRenderTarget(1024, 256, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, colorSpace: THREE.LinearSRGBColorSpace });
  const cube = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace });
  for (let i = 0; i < LODS; i++) (cube.texture.mipmaps as unknown[]).push({ width: SIZE >> i, height: SIZE >> i });
  (cube.texture as unknown as { isPMREMTexture: boolean }).isPMREMTexture = true; cube.texture.name = 'sky-env';
  const u = { tP: { value: pano.texture }, uFace: { value: 0 }, uRough: { value: 0 }, uGround: { value: new THREE.Vector3() }, uBias: { value: 0 }, uWant: { value: 0.34 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vK; uniform float uRough, uBias; ${ENV} ${FACE}
    void main(){ vec3 n = faceDir(vUv); if (uRough < 0.01) { gl_FragColor = vec4(env(n, 0.0), 1.0); return; }
      vec3 up = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), t = normalize(cross(up, n)), b = cross(n, t), c = vec3(0.0); float a = uRough * uRough, a2 = a * a, w = 0.0;
      for (int i = 0; i < 48; i++) { float x = (float(i) + 0.5) / 48.0, ph = float(i) * 2.39996323, q = 1.0 / (1.0 - x + a2 * x), nl = (1.0 - x - a2 * x) * q; if (nl <= 0.0) continue; float st = 2.0 * a * sqrt(x * (1.0 - x)) * q; vec3 l = n * nl + (t * cos(ph) + b * sin(ph)) * st;
        c += env(l, max(uBias + log2(a2 * q), 0.0)) * nl; w += nl; }
      c /= w; gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), ${AMB_DESAT.toFixed(2)} * smoothstep(0.25, 0.75, uRough)) * mix(1.0, vK, smoothstep(0.2, 0.7, uRough)), 1.0); }`,
  });
  const STEPS = 2 + 6 + (LODS - 1); let step = STEPS, dirty = true;
  const run = (i: number) => {
    const old = r.getRenderTarget(), f = r.getActiveCubeFace(), ml = r.getActiveMipmapLevel();
    if (i === 0) { pano.texture.generateMipmaps = true; r.setRenderTarget(pano); quad.material = panoMat; quad.render(r); }
    else if (i === 1) { r.setRenderTarget(pano); stars(1.6 / 1024); }
    else {
      const lod = i < 8 ? 0 : i - 7, n = SIZE >> lod, rough = 1 - Math.sqrt(1 - lod / (LODS - 1)); u.uRough.value = rough;
      u.uBias.value = lod ? 8 + 0.5 * Math.log2(6 / (48 * rough ** 4)) + 0.5 : 0; quad.material = mat; cube.viewport.set(0, 0, n, n);
      for (let k = lod ? 0 : i - 2; k < (lod ? 6 : i - 1); k++) { u.uFace.value = k; r.setRenderTarget(cube, k, lod); quad.render(r); }
      cube.viewport.set(0, 0, SIZE, SIZE);
    }
    r.setRenderTarget(old, f, ml);
  };
  return {
    texture: cube.texture, pano: pano.texture, ground: u.uGround.value, /** 朝天的面该收到的平均辐亮度（未乘 environmentIntensity） */ want(v: number) { u.uWant.value = v; },
    /** 请求重算；正在算的那轮走完后再开始 */
    request() { dirty = true; }, get busy() { return step < STEPS; },
    tick(now: boolean) { if (now) { for (let i = 0; i < STEPS; i++) run(i); step = STEPS; dirty = false; return; } if (step >= STEPS) { if (!dirty) return; dirty = false; step = 0; } run(step++); },
    dispose() { pano.dispose(); cube.dispose(); mat.dispose(); },
  };
}

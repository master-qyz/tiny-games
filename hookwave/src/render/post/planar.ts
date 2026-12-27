// 平面反射：把 y=0 以上的招牌、灯、地标照着水面翻一份，低分辨率画进一张图，再竖向抹开。只给 neon 与 hush 用；天色照常取 skyPano，这张图里没画到的地方 alpha 为 0。
import * as THREE from 'three';
import type { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, type Quality } from '../shared';
import { VS_QUAD } from './final';

const BIT = 19;
const FS = /* glsl */ `varying vec2 vUv; uniform sampler2D a; uniform float uX, uY; void main() { vec4 s = vec4(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float t = float(i), k = exp(-t * t * 0.09); vec4 c = texture2D(a, vUv + vec2((i & 1) == 0 ? uX : -uX, t * uY)); c.rgb = min(c.rgb, vec3(40.0)); s += c * k; w += k; } gl_FragColor = s / w; }`;

export interface Planar {
  /** 总开关 0..1，海在 neon 与 hush 里置 1。low 画质恒不画 */ on: number;
  /** 最多画几个物体、多远以内（米）。挑谁按「看上去多大」排；物体或父级 userData.reflect = true 优先，false 不要 */ max: number; dist: number;
}
export interface PlanarPass extends Planar { run(quad: FullScreenQuad, scene: THREE.Scene, cam: THREE.PerspectiveCamera, q: Quality, w: number, h: number, frame: number): void; free(): void; dispose(): void }
export function createPlanar(r: THREE.WebGLRenderer): PlanarPass {
  const cam = new THREE.PerspectiveCamera(), S = new THREE.Matrix4().makeScale(1, -1, 1), F = new THREE.Matrix4().makeScale(-1, 1, 1), B = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), pl = new THREE.Vector4(), Q = new THREE.Vector4(), inv = new THREE.Matrix4(), eye = new THREE.Vector3(), sph = new THREE.Sphere(), clr = new THREE.Color();
  cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; cam.layers.set(BIT); cam.userData.mirror = true; // 物体的 onBeforeRender 认得出这是倒影，可以换粗版
  const u = { a: { value: null as THREE.Texture | null }, uX: { value: 0 }, uY: { value: 0 } }, blur = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS_QUAD, fragmentShader: FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  let rt: THREE.WebGLRenderTarget[] = [], since = 99; const list: { o: THREE.Object3D; w: number }[] = [];
  const free = () => { for (const t of rt) t.dispose(); rt = []; u.a.value = null; U.uPlanar.value = null; U.uPlanarK.value = 0; since = 99; };
  const pick = (scene: THREE.Scene, max: number, dist: number) => {
    list.length = 0; const walk = (o: THREE.Object3D, tag: boolean | undefined) => {
      o.layers.disable(BIT); if (!o.visible) return; const t = (o.userData.reflect as boolean | undefined) ?? tag, m = o as THREE.Mesh, mt = m.material as THREE.Material | undefined;
      if (m.isMesh && t !== false && (t || (o.layers.mask & 1 && !(mt as THREE.ShaderMaterial).isShaderMaterial))) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const many = (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh; sph.copy(g.boundingSphere!).applyMatrix4(o.matrixWorld); const d = Math.max(1, Math.hypot(sph.center.x - eye.x, sph.center.z - eye.z) - sph.radius); if (many || (d < dist && sph.center.y + sph.radius > 1)) list.push({ o, w: t ? 1e6 / d : many ? 0.5 : sph.radius / d }); }
      for (const c of o.children) walk(c, t);
    }; walk(scene, undefined); list.sort((a, b) => b.w - a.w); for (let i = 0; i < Math.min(max, list.length); i++) list[i]!.o.layers.enable(BIT);
  };
  const p: PlanarPass = {
    on: 0, max: 60, dist: 1200, free, dispose() { free(); blur.dispose(); },
    run(quad, scene, c, q, w, h, frame) {
      eye.setFromMatrixPosition(c.matrixWorld); if (p.on <= 0 || !q.planar || eye.y < 0.05) { if (rt.length && (p.on <= 0 || !q.planar)) free(); U.uPlanarK.value = 0; return; }
      const W = Math.max(2, Math.round(w / q.planar)), H = Math.max(2, Math.round(h / q.planar)); if (!rt.length || rt[0]!.width !== W || rt[0]!.height !== H) { free(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace } as const; rt = [new THREE.WebGLRenderTarget(W, H, o), new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: false })]; }
      U.uPlanarK.value = p.on; if (q.planar === 3 && frame & 1 && U.uPlanar.value) return; // 中档隔帧画：取样按世界坐标投影，隔一帧也对得上
      if (++since > 20) { since = 0; pick(scene, p.max, p.dist); }
      // 视图 = 原视图 × 上下翻；再把画面左右翻一次，三角形的正反面就不变，不必改任何材质
      cam.matrixWorldInverse.multiplyMatrices(c.matrixWorldInverse, S); cam.matrixWorld.copy(cam.matrixWorldInverse).invert(); cam.projectionMatrix.multiplyMatrices(F, c.projectionMatrix); cam.near = c.near; cam.far = c.far;
      U.uPlanarM.value.multiplyMatrices(B, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // 斜近裁面：水面以下的部分不许翻上来
      pl.set(0, 1, 0, 0.05).applyMatrix4(inv.copy(cam.matrixWorld).transpose()); inv.copy(cam.projectionMatrix).invert(); const e = inv.elements, sx = Math.sign(pl.x * e[0]! + pl.w * e[3]!) || 1, sy = Math.sign(pl.y * e[5]!) || 1; Q.set(sx, sy, 1, 1).applyMatrix4(inv); const k = 2 / pl.dot(Q), m = cam.projectionMatrix.elements;
      m[2] = pl.x * k - m[3]!; m[6] = pl.y * k - m[7]!; m[10] = pl.z * k - m[11]!; m[14] = pl.w * k - m[15]!; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const old = r.getRenderTarget(), bg = scene.background, a = r.getClearAlpha(); r.getClearColor(clr); scene.background = null; r.setClearColor(0, 0); r.setRenderTarget(rt[0]!); r.clear(); U.uCam.value.set(eye.x, -eye.y, eye.z); r.render(scene, cam); U.uCam.value.copy(eye); r.setClearColor(clr, a); scene.background = bg;
      u.a.value = rt[0]!.texture; u.uX.value = 0.6 / W; /* 左右错半个纹素，低分辨率的方格就看不出来了 */ u.uY.value = 2.2 / 270; quad.material = blur; r.setRenderTarget(rt[1]!); quad.render(r); U.uPlanar.value = rt[1]!.texture; r.setRenderTarget(old);
    },
  };
  return p;
}

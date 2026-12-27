// 图集烘焙：两遍（部件 → 扩边），各出两张 RGBA8。需要一个 renderer，所以在鱼第一次被画到时进行（onBeforeRender），不用外部传引擎。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { PatternKind, RGB } from '../../core/types';
import type { Spec } from './spec';
import { BAKE_FS, BAKE_VS, PAD_FS } from './bake.glsl';
const KIND: Record<PatternKind, number> = { plain: 0, counter: 1, stripesV: 2, stripesH: 3, spots: 4, rosette: 5, mottle: 6, net: 7, bands: 8, patch: 9, gradient: 10, scales: 11, cracks: 12, stars: 13, runes: 14, eq: 15, waveform: 16, graffiti: 17, panels: 18 };
const DEF_SCALE: Record<PatternKind, number> = { plain: 1, counter: 1, stripesV: 12, stripesH: 6, spots: 14, rosette: 9, mottle: 8, net: 14, bands: 4, patch: 4, gradient: 1, scales: 1, cracks: 8, stars: 14, runes: 12, eq: 10, waveform: 3, graffiti: 5, panels: 5 };
const GLOW = { spots: 1, line: 2, belly: 3, eyes: 4, all: 5, pattern: 6 } as const;
const v3 = (c: RGB | undefined, d: RGB) => new THREE.Vector3(...(c ?? d)), V4 = (a = 0, b = 0, c = 0, d = 0) => new THREE.Vector4(a, b, c, d);
export interface Baked { t0: THREE.Texture; t1: THREE.Texture; ensure(r: THREE.WebGLRenderer): void; dispose(): void }
const mats = { a: null as THREE.ShaderMaterial | null, b: null as THREE.ShaderMaterial | null };
let quad: FullScreenQuad | null = null; const cam = new THREE.Camera();
export function bakeOf(geo: THREE.BufferGeometry, S: Spec, size: [number, number]): Baked {
  const L = S.look, c = L.col, dark: RGB = [c.back[0] * 0.3, c.back[1] * 0.3, c.back[2] * 0.3], pat = L.pat, kd = pat?.kind ?? 'plain', ex = S.ex, code = { shark: 1, whale: 2, ray: 3, flat: 4 } as Record<string, number>;
  const bony = !['shark', 'ray', 'whale', 'eel', 'horse', 'puffer', 'box', 'squid', 'octo', 'jelly', 'crab', 'turtle', 'nautilus'].includes(S.plan);
  const eyeD: RGB = S.plan === 'shark' ? [0.05, 0.06, 0.06] : S.plan === 'whale' ? [0.06, 0.035, 0.02] : (L.shine ?? 0) > 0.4 ? [0.62, 0.6, 0.45] : [0.6, 0.4, 0.1];
  const u = {
    uBack: { value: v3(c.back, c.back) }, uSide: { value: v3(c.side, c.side) }, uBelly: { value: v3(c.belly, c.belly) }, uFin: { value: v3(c.fin, c.fin) }, uAccent: { value: v3(c.accent, c.fin) }, uEyeC: { value: v3(c.eye, eyeD) }, uPatC: { value: v3(pat?.col, kd === 'gradient' ? (c.accent ?? c.fin) : kd === 'stars' || kd === 'runes' ? (L.glow?.col.map((x) => Math.min(1, x)) as RGB | undefined ?? c.belly) : dark) },
    uPat: { value: V4(KIND[kd], pat?.scale ?? DEF_SCALE[kd], pat ? (pat.amt ?? 0.8) : 0, c.accent ? 1 : 0) }, uSk: { value: V4(L.shine ?? 0.2, L.glow ? GLOW[L.glow.kind] : 0, S.big, S.gill) },
    uFl: { value: V4(ex.has('lavaCracks') ? 1 : 0, ex.has('icicles') ? 1 : 0, ex.has('moss') || (S.big > 0.7 && S.plan !== 'whale') ? 1 : 0, ex.has('eyespots') ? 1 : 0) }, uFm: { value: V4(ex.has('armor') ? 1 : 0, code[S.plan] ?? 0, bony ? 1 : 0, S.seed % 97) },
    uGe: { value: V4(S.eye.s, S.eye.phi / Math.PI, Math.max(0.002, S.eye.r), S.mouth.jc) }, uGe2: { value: V4(S.neon) },
  };
  const rt = new THREE.WebGLRenderTarget(size[0], size[1], { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: S.detail ? 4 : 1 }); let done = false;
  return {
    t0: rt.textures[0], t1: rt.textures[1],
    ensure(r) {
      if (done && (r.properties.get(rt.textures[0]) as { __webglTexture?: unknown }).__webglTexture) return; done = true; // 上下文丢失后贴图会没，重烘
      mats.a ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: {}, vertexShader: BAKE_VS, fragmentShader: BAKE_FS, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      mats.b ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { a: { value: null }, b: { value: null }, uBase: { value: new THREE.Vector3() } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PAD_FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      quad ??= new FullScreenQuad();
      const tmp = new THREE.WebGLRenderTarget(size[0], size[1], { count: 2, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), m = mats.a; for (const [k, v] of Object.entries(u)) (m.uniforms[k] ??= { value: null }).value = v.value; m.uniformsNeedUpdate = true; // 共用一份材质，程序只编译一次
      const mesh = new THREE.Mesh(geo, m), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh);
      const old = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sh = r.shadowMap.autoUpdate;
      r.autoClear = false; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(tmp); r.clear(true, false, false); r.render(sc, cam);
      const b = mats.b; b.uniforms.a.value = tmp.textures[0]; b.uniforms.b.value = tmp.textures[1]; (b.uniforms.uBase.value as THREE.Vector3).copy(u.uSide.value); quad.material = b; r.setRenderTarget(rt); quad.render(r);
      r.setRenderTarget(old, face, mip); r.autoClear = ac; r.shadowMap.autoUpdate = sh; r.setClearColor(cc, ca); tmp.dispose(); b.uniforms.a.value = b.uniforms.b.value = null;
    },
    dispose() { rt.dispose(); },
  };
}

// 镜头入水后的补画。水下介质是一道全屏后期，按深度把远处化进海色；弦与粒子不写深度，会被当成远景整个抹掉，
// 所以相机在水下时把它们从世界层挪出来，等介质那道画完再补上，各自按真实距离化开、按深度被鱼挡住。相机在水上时照旧画在世界层，由海面折射。
import * as THREE from 'three';
import type { Engine } from '../engine';
import { LAYER, U } from '../shared';

const SUB_LAYER = 5;
export const SUB = { uSub: { value: 0 }, uSubD: { value: null as THREE.Texture | null } };
/** 片元里用：subFog 返回 (雾色×雾量, 透过率)，subHit 为被场景挡住 */
export const GLSL_SUB = /* glsl */ `
uniform float uSub, uClarity; uniform vec3 uScatter;
vec4 subFog(float dist, vec3 sun, vec3 sky, vec3 absorb, out vec3 tint) { vec3 T = exp(-(absorb * 0.44 + 1.35 / uClarity) * dist); tint = T / max(T.g, 1e-3); return vec4(uScatter * (sun * 0.22 + sky) * (1.0 - T.g), T.g); }`;
export interface SubPass { add(o: THREE.Object3D): void; remove(o: THREE.Object3D): void }
const made = new WeakMap<Engine, SubPass>();
export function subPass(engine: Engine): SubPass {
  const old = made.get(engine); if (old) return old; const set = new Set<THREE.Object3D>(); let on = false;
  const copy = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D a; void main(){ gl_FragColor = texture2D(a, v); }' });
  engine.addPre(6, () => { const w = U.uUnder.value > 0.01; if (w === on) return; on = w; for (const o of set) o.layers.set(on ? SUB_LAYER : LAYER.WORLD); });
  engine.addPost(11, (c) => {
    const r = engine.renderer, sc = engine.scene, cam = engine.camera, bg = sc.background, sh = r.shadowMap.autoUpdate, mu = sc.matrixWorldAutoUpdate; copy.uniforms.a!.value = c.src.texture; c.quad.material = copy; r.setRenderTarget(c.dst); c.quad.render(r);
    SUB.uSub.value = 1; SUB.uSubD.value = c.depth; sc.background = null; r.shadowMap.autoUpdate = false; sc.matrixWorldAutoUpdate = false; cam.layers.set(SUB_LAYER); r.render(sc, cam);
    cam.layers.enableAll(); sc.matrixWorldAutoUpdate = mu; r.shadowMap.autoUpdate = sh; sc.background = bg; SUB.uSub.value = 0; SUB.uSubD.value = null;
  }, () => { if (!on) return false; for (const o of set) if (o.visible) return true; return false; });
  const p: SubPass = { add(o) { set.add(o); o.layers.set(on ? SUB_LAYER : LAYER.WORLD); }, remove(o) { set.delete(o); } }; made.set(engine, p); return p;
}

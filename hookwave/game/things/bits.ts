// 各样东西共用的几样小工具：一份颜料、一张网格、深浅对不齐时先报个零。
// 东西统一朝 -z（跟人、跟船头一样），原点在底下正中；船的原点在吃水线上。有模型的直接用 who/glb.ts 请进来，没有的拿笔画。
import * as THREE from 'three';
import type { FrameInfo } from '../../src/render/engine';
import { LAYER, U } from '../../src/render/shared';
import { PART, paint, type Pen } from '../set-pen';
import type { Prop } from '../story/types';
import { glb, matte, type Glb } from '../who/glb';

/** 一样东西。set 每帧叫一次（k、n 变了怎么动写在里头）；lid 是船的封口，船翻过来、沉下去的时候要收掉；len、beam 是随浪起伏按多大算 */
export interface Item { o: THREE.Object3D; set?(p: Prop, f: FrameInfo): void; lid?: THREE.Object3D; /** 收起来的时候：灭灯、从头来 */ off?(): void; len: number; beam: number }

/** 会亮的那几处（炭、灯泡）：vPt.y 是第几个，uLit 是亮到第几个；夜里后期会把亮处再提 2.4 倍，所以平日亮、夜里收着 */
const GLOW = /* glsl */ `if (int(vPt.x + 0.5) == ${PART.glow}) { float on_ = clamp(uLit.x - vPt.y, 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * on_ * uLit.y * (1.0 - 0.55 * uNight) * (1.0 + uLit.z * sin(uTime * 2.3 + vPt.z * 0.1)); }`;
let plain: THREE.Material | null = null;
/** 全部东西共用这一份颜料，省得每样编一遍着色器 */
export const coat = () => (plain ??= paint({ react: 0.3 }));
/** 带会亮部件的。返回的 lit：x 亮到第几个、y 多亮、z 忽闪多少 */
export function glowCoat() { const lit = new THREE.Vector3(0, 1, 0); return { lit, m: paint({ react: 0.3, uniforms: { uLit: { value: lit } }, fragPars: 'uniform vec3 uLit; uniform float uNight;', emissive: GLOW }) }; }

/** 收成一张网格，一次画完。far 的不投影子 */
export function mesh(p: Pen, m: THREE.Material = coat(), cast = true): THREE.Mesh { const o = new THREE.Mesh(p.pack(), m); o.castShadow = cast; o.receiveShadow = true; o.userData.cast = cast ? 'near' : 'none'; return o; }
/** 船的封口：只写深度，盖在船舷里头，海面画到这儿就让开，舱里不进水 */
let seal: THREE.Material | null = null;
export function lidMesh(g: THREE.BufferGeometry): THREE.Mesh { const o = new THREE.Mesh(g, (seal ??= new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }))); o.renderOrder = -100; o.layers.set(LAYER.WATER); return o; }
export const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); if (o.length) g.add(...o); return g; };
/** 模型那份颜料，再加两个钮：lit 是打光，亮几倍，只是亮暗不发光；fire 是炭火、灯泡那些会亮的部件亮几成，0 就是一块灭了的黑炭。wear 要等 ready 之后再叫 */
export function lamp() {
  const base = matte(), lit = { value: 1 }, fire = { value: 1 }, m = base.clone(); m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); s.uniforms.uLamp = lit; s.uniforms.uFire = fire; s.uniforms.uNight = U.uNight; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uLamp, uFire, uNight;\nvoid main() {').replace('#include <lights_physical_fragment>', 'if (vM.z > 0.001) { totalEmissiveRadiance *= uFire * (1.0 - 0.5 * uNight); diffuseColor.rgb *= 0.1 + 0.9 * min(uFire, 1.0); }\n#include <lights_physical_fragment>').replace('#include <opaque_fragment>', 'outgoingLight *= uLamp;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => base.customProgramCacheKey() + '|lamp';
  return { lit, fire, wear(g: Glb) { g.root.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && q.material === base) q.material = m; }); m.userData.lit = lit; m.userData.fire = fire; } };
}
/** 一个文件里装着好几样，只请其中一件。这一件挪回了原点，可判断「在不在镜头里」用的那只球还留在文件里的老位置，差着一两米，镜头一近整件就不见了；照它自己的顶点重新量一遍 */
export function piece(file: string, name: string): Glb {
  const g = glb(file, name); void g.ready.then((ok) => { if (ok) g.root.traverse((o) => { const q = o as THREE.SkinnedMesh; if (!q.isSkinnedMesh) return; const P = q.geometry.attributes.position!, X = q.geometry.index!, inv = q.skeleton.boneInverses[q.skeleton.bones.findIndex((b) => b.name === name)]!; B.makeEmpty(); for (let i = 0; i < X.count; i++) B.expandByPoint(V.fromBufferAttribute(P, X.getX(i))); B.getCenter(q.boundingSphere!.center).sub(V.setFromMatrixPosition(M.copy(inv).invert())); }); }); return g;
}
const B = new THREE.Box3(), V = new THREE.Vector3(), M = new THREE.Matrix4();
/** 进门先把用不着的部位藏起来（另外单独摆的那几样） */
export const hide = (g: Glb, ...names: string[]) => { for (const n of names) { const o = g.node(n); if (o) o.visible = false; } };

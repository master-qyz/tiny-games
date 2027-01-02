// 取模型：game/public/models 里的 .glb。同名只下一次，要几份都行；没到之前先有一块颜色差不多的方块顶着，载不到就一直是它，不报错、不卡。
// 一个文件不管里头几件，都合成一张网格，按关节号蒙皮：一份一次绘制。转轴照旧是一棵树，照英文名字拿出来转、藏、往上挂东西，都跟平常的节点一样。
// 材质是自己的一份（全部模型共用一个着色器），走 patchMaterial：吃同样的天光、雾、影子、夜里的灯和轮廓光。
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clamp } from '../../src/core/math';
import { Mesher, hex } from '../../src/render/boat/geo';
import { patchMaterial } from '../../src/render/shared';

export interface Glb { /** 摆它、转它；零件到了自己长出来 */ root: THREE.Group; /** 照名字拿转轴。没载到、没这个名字都是 null，所以每帧现拿，或者等 ready */ node(n: string): THREE.Object3D | null; /** 载到了是 true，载不到是 false，从不抛错 */ ready: Promise<boolean>; ok: boolean }
/** 一个文件拆开来的样子：转轴（父在前、子在后）和合好的网格。网格摆在文件自己的坐标里，skinIndex 是转轴号 */
export interface Model { names: string[]; /** 父亲是第几个，-1 没有 */ up: number[]; local: THREE.Matrix4[]; /** 摆正时各转轴在文件坐标里的矩阵 */ rest: THREE.Matrix4[]; geo: THREE.BufferGeometry; /** 透明的那部分（玻璃），多数没有 */ glass: THREE.BufferGeometry | null; real: boolean }

/** 进游戏先藏起来的：睁开的眼、烧红的炭、捞上来的鱼、罐子里的贝币、价牌上的贝壳。要用时把它的 visible 打开 */
const HIDE = /^(EyesOpen|Coals|Fish[LR]|Fill\d+|Coin\d+|HairOld)$/;
/** 没到之前的那块方块：宽、高、长、颜色、底离水线多高 */
const BOX: Record<string, [number, number, number, string, number?]> = {
  dongci: [0.6, 1.05, 0.55, '#F26A1B'], dad_young: [0.7, 1.15, 0.6, '#6A4630'], dad_old: [0.9, 1.05, 0.8, '#2C55A8'], kid_alang: [0.36, 1.05, 0.3, '#E5383B'], kid_nico: [0.36, 1.07, 0.3, '#FFC93C'], nico: [0.45, 1.66, 0.35, '#1F2F5C'], mina: [0.5, 1.68, 0.4, '#1F2F5C'], boss: [1, 1, 1.5, '#F4EFE2'], students: [2.2, 1.5, 0.4, '#FBF7EE'],
  StudentA: [0.45, 1.5, 0.35, '#FBF7EE'], StudentB: [0.45, 1.5, 0.35, '#FBF7EE'], StudentC: [0.45, 1.5, 0.35, '#FBF7EE'],
  speaker: [0.58, 0.6, 0.34, '#FF7A1F'], oldboat: [1.5, 0.7, 4.2, '#B57A45', -0.25], fishboat: [2.6, 1.3, 7, '#58B9EA', -0.3], speedboat: [1.8, 0.9, 5, '#FBF7EE', -0.25], bigboat: [3, 1.5, 10, '#1F2F5C', -0.4], raft: [2.6, 0.35, 2.6, '#B57A45', -0.12],
};

// ───── 材质 ─────
let matte_: THREE.Material | null = null, glass_: THREE.Material | null = null;
const make = (o: THREE.MeshStandardMaterialParameters) => {
  const m = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, ...o }), {
    gloss: true, react: 0.5, wrap: 0.25, rim: 0.6, vertPars: 'attribute vec4 aC, aM; varying vec4 vC, vM;', vert: 'vC = aC; vM = aM;', fragPars: 'varying vec4 vC, vM;', frag: 'diffuseColor.rgb = vC.rgb * vC.rgb; roughnessFactor = vM.x;', fragNormal: 'metalnessFactor = vM.y;', fragEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vM.z * 16.0;',
  }), pre = m.onBeforeCompile, key = m.customProgramCacheKey() + '|glb';
  /* 遮蔽只压环境光，所以插在光照之后（跟船上那份一样） */
  m.onBeforeCompile = (s, r) => { pre.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vC.a; reflectedLight.indirectSpecular *= vC.a * vC.a; reflectedLight.directDiffuse *= mix(1.0, vC.a, 0.3); reflectedLight.directSpecular *= vC.a;'); };
  m.customProgramCacheKey = () => key; return m;
};
export const matte = () => (matte_ ??= make({})); const glass = () => (glass_ ??= make({ transparent: true, opacity: 0.35, depthWrite: false }));

// ───── 藏得住的骨头 ─────
/** 蒙皮只认骨头的矩阵，不管骨头 visible 没有。这里补上：藏起来的那节（连它下头的）全压成一个点，就画不出来了 */
export class Bones extends THREE.Skeleton {
  private hid: boolean[]; constructor(bones: THREE.Bone[], inv: THREE.Matrix4[], private up: number[]) { super(bones, inv); this.hid = bones.map(() => false); }
  override update() { super.update(); const M = this.boneMatrices!; for (let i = 0; i < this.bones.length; i++) { const u = this.up[i]!, h = (this.hid[i] = !this.bones[i]!.visible || (u >= 0 && this.hid[u]!)); if (h) M.fill(0, i * 16, i * 16 + 16); } }
}

// ───── 下载、拆开、合成一张 ─────
const got = new Map<string, Promise<Model | null>>(), stubs = new Map<string, Model>(); let loader: GLTFLoader | null = null;
const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** 取一个文件。网不好再试两回 */
export function model(name: string): Promise<Model | null> {
  let p = got.get(name); if (!p) got.set(name, (p = (async () => { for (let n = 0; ; n++) { try { return open(await (loader ??= new GLTFLoader()).loadAsync(`./models/${name}.glb`)); } catch { if (n > 1) return null; await nap(800 * (n + 1)); } } })())); return p;
}
/** 读条的时候先要上，后头用着就不等了 */
export const fetchModels = (names: readonly string[]) => Promise.all(names.map(model));

interface Bag { p: number[]; n: number[]; c: number[]; m: number[]; b: number[]; i: number[] }
const bag = (): Bag => ({ p: [], n: [], c: [], m: [], b: [], i: [] });
function open(g: GLTF): Model {
  const M: Model = { names: [], up: [], local: [], rest: [], geo: null as never, glass: null, real: true }, solid = bag(), clear = bag(), v = new THREE.Vector3(), nm = new THREE.Matrix3(); g.scene.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D, host: number) => {
    const name = (o.userData.name as string | undefined) ?? o.name, me = o as THREE.Mesh; let h = host; // 带 _m 的是零件，别的有名字的都是转轴
    if (g.parser.associations.get(o)?.nodes !== undefined && !/_m$/.test(name)) { h = M.names.length; M.names.push(name); M.up.push(host); M.rest.push(o.matrixWorld.clone()); }
    if (me.isMesh) { if (h < 0) { h = M.names.length; M.names.push('Still'); M.up.push(-1); M.rest.push(new THREE.Matrix4()); } const mt = me.material as THREE.MeshStandardMaterial, B = mt.transparent ? clear : solid, q = me.geometry, P = q.attributes.position!, N = q.attributes.normal!, C = q.attributes.color, X = q.index, base = B.p.length / 3, glow = Math.max(mt.emissive.r, mt.emissive.g, mt.emissive.b) > 1e-3; nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); B.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); B.n.push(v.x, v.y, v.z); B.b.push(h);
        /* 顶点色按规矩是线性的（验过：橙背心、蓝衬衫都对得上）。压到 0.86 跟船一样，白的才不会亮得发光；开方存，暗处不丢层次 */ if (glow) B.c.push(Math.sqrt(clamp(mt.emissive.r)), Math.sqrt(clamp(mt.emissive.g)), Math.sqrt(clamp(mt.emissive.b)), 1); else if (C) B.c.push(Math.sqrt(C.getX(i) * mt.color.r * 0.86), Math.sqrt(C.getY(i) * mt.color.g * 0.86), Math.sqrt(C.getZ(i) * mt.color.b * 0.86), 1); else B.c.push(Math.sqrt(mt.color.r * 0.86), Math.sqrt(mt.color.g * 0.86), Math.sqrt(mt.color.b * 0.86), 1);
        B.m.push(mt.roughness, mt.metalness, glow ? clamp(mt.emissiveIntensity / 16) : 0, 0);
      }
      const n = X ? X.count : P.count; for (let i = 0; i < n; i++) B.i.push(base + (X ? X.getX(i) : i)); }
    for (const c of o.children) walk(c, h);
  };
  walk(g.scene, -1); M.local = M.rest.map((r, i) => (M.up[i]! < 0 ? r.clone() : M.rest[M.up[i]!]!.clone().invert().multiply(r))); shade(solid, M.names.map((n) => HIDE.test(n))); M.geo = build(solid); M.glass = clear.i.length ? build(clear) : null;
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); return M;
}
/** 缝里、腋下、帽檐底下压暗一点：没有贴图的纯色模型全靠这个才不像塑料片。先藏着的零件不算数，不然眼窝里一团黑 */
function shade(B: Bag, hid: boolean[]) {
  const m = new Mesher(1), at: number[] = [], to = new Map<number, number>(); let lo = 1e9, hi = -1e9, big = 0;
  for (let i = 0; i < B.b.length; i++) if (!hid[B.b[i]!]) { to.set(i, at.length); at.push(i); for (let a = 0; a < 3; a++) { m.p.push(B.p[i * 3 + a]!); m.n.push(B.n[i * 3 + a]!); } m.c.push(0, 0, 0, 1); }
  for (const i of B.i) { const t = to.get(i); if (t !== undefined) m.ix.push(t); } for (let a = 0; a < 3; a++) { lo = 1e9; hi = -1e9; for (let i = a; i < m.p.length; i += 3) { lo = Math.min(lo, m.p[i]!); hi = Math.max(hi, m.p[i]!); } big = Math.max(big, hi - lo); }
  const cell = clamp(big / 42, 0.022, 0.09); m.bakeAO(cell, cell * 8, 1e9, 0.75); at.forEach((i, k) => { B.c[i * 4 + 3] = m.c[k * 4 + 3]!; });
}
function build(B: Bag): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), nv = B.b.length, u8 = (a: number[], k = 255) => Uint8Array.from(a, (x) => Math.round(clamp(x) * k)), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), n8 = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { si[i * 4] = B.b[i]!; sw[i * 4] = 255; for (let a = 0; a < 3; a++) n8[i * 4 + a] = Math.round(B.n[i * 3 + a]! * 127); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(u8(B.c), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(u8(B.m), 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** 顶替的方块 */
export function stub(name: string): Model {
  let s = stubs.get(name); if (s) return s; const [w, h, d, c, y = 0] = BOX[name] ?? [0.3, 0.3, 0.3, '#C9A37A'], q = new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0), B = bag(), k = hex(c); for (let i = 0; i < q.attributes.position!.count; i++) { for (let a = 0; a < 3; a++) { B.p.push(q.attributes.position!.getComponent(i, a)); B.n.push(q.attributes.normal!.getComponent(i, a)); } B.c.push(Math.sqrt(k[0]), Math.sqrt(k[1]), Math.sqrt(k[2]), 1); B.m.push(0.7, 0, 0, 0); B.b.push(0); } B.i.push(...q.index!.array); q.dispose();
  s = { names: ['Still'], up: [-1], local: [new THREE.Matrix4()], rest: [new THREE.Matrix4()], geo: build(B), glass: null, real: false }; stubs.set(name, s); return s;
}
/** 一张蒙皮网格。影子归近处那几级由引擎自己挑；球按摆开手脚的样子放大一圈，转着不会忽然没了 */
export function skinned(geo: THREE.BufferGeometry, mat: THREE.Material, sk: THREE.Skeleton, spare = 1.35) { const m = new THREE.SkinnedMesh(geo, mat), I = new THREE.Matrix4(); m.bind(sk, I); m.boundingSphere = geo.boundingSphere!.clone(); m.boundingSphere.radius *= spare; m.castShadow = !mat.transparent; m.receiveShadow = true; return m; }

// ───── 摆一份出来 ─────
/** part：一个文件里装了好几样的（三个学生、架子上四样、六块礁石），只要这个总节点下头的，挪回原点 */
export function glb(name: string, part?: string): Glb {
  const root = new THREE.Group(), nodes = new Map<string, THREE.Object3D>(), dress = (M: Model) => {
    root.clear(); nodes.clear(); const top = part ? M.names.indexOf(part) : -1; if (part && top < 0 && M.real) return false; const bones = M.names.map(() => new THREE.Bone()), mine: boolean[] = [], inv: THREE.Matrix4[] = [];
    bones.forEach((b, i) => { const u = M.up[i]!; b.name = M.names[i]!; M.local[i]!.decompose(b.position, b.quaternion, b.scale); mine[i] = top < 0 || i === top || (u >= 0 && mine[u]!); if (i === top) b.position.set(0, 0, 0); inv.push(M.rest[i]!.clone().invert()); if (!mine[i]) return; (i === top || u < 0 ? root : bones[u]!).add(b); nodes.set(b.name, b); if (HIDE.test(b.name)) b.visible = false; });
    const sk = new Bones(bones, inv, M.up), cut = (g: THREE.BufferGeometry) => (top < 0 ? g : pick(g, mine)); const g = cut(M.geo); if (g.index!.count) root.add(skinned(g, matte(), sk)); if (M.glass) { const q = cut(M.glass); if (q.index!.count) root.add(skinned(q, glass(), sk)); } return true;
  }, out: Glb = { root, node: (n) => nodes.get(n) ?? null, ready: null as never, ok: false };
  root.name = part ?? name; dress(stub(part && BOX[part] ? part : name)); nodes.clear(); out.ready = model(name).then((M) => (out.ok = !!M && dress(M))); return out;
}
/** 只留这几个转轴的三角，顶点照旧共用 */
export function pick(g: THREE.BufferGeometry, mine: readonly boolean[]) {
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]!); const X = g.index!, si = g.attributes.skinIndex!, ix: number[] = [], box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < X.count; i += 3) if (mine[si.getX(X.getX(i))]) for (let k = 0; k < 3; k++) { ix.push(X.getX(i + k)); box.expandByPoint(v.fromBufferAttribute(g.attributes.position!, X.getX(i + k))); }
  o.setIndex(ix); o.boundingBox = box; o.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return o;
}

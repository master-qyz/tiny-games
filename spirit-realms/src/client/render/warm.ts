/**
 * 着色器留底。three 按引用计数删除着色器程序：场上最后一只灵兽被打倒、材质一释放，下一只出现时就得重新编译(手机上每个几十到几百毫秒)，
 * 开打那一下的顿挫多半是它。所以各类角色材质各留一份常驻、不显示：落幕时随场景一起预编译并彩排一帧(engine.warm)，此后不再释放。
 * 新增角色类材质时，让它出现在这里的某个模型上即可。
 */
import * as THREE from 'three';
import { createBeast } from './models/beast';
import { AuraPoints, haloMaterial } from './models/beast/material';
import { bossHalo } from './models/beast/variant';
import { soulFx } from './models/gear/ghost';
import { spiritMat } from './models/gear/mat';
import { createHuman } from './models/human';
import { avatarUse } from './models/human/avatar-load';
import { SHADE, beamMesh, coreLight } from './glow';
import { avatarMat } from './models/human/avatar-mat';
import { bustUse, loadBust } from './models/human/bust-load';
import { swirlKit, tearKit } from './models/props/home';
import { createGhost } from './models/props/bld';
import { MAT } from './models/props/core';
import { dropMat } from './models/props/misc';

/** 半透明替身(分身、幻象、隐身用)：与原材质同一套着色器，只是开混合。双面的只画一遍：three 默认正反面各画一次，每帧还要来回换两套程序 */
export const veilMat = (m: THREE.Material): THREE.Material => { if (m.userData.avatarInk) return new THREE.MeshDepthMaterial({ colorWrite: false, transparent: true }); const n = m.clone(); n.onBeforeCompile = m.onBeforeCompile; n.customProgramCacheKey = m.customProgramCacheKey; n.transparent = n.forceSinglePass = true; n.userData.o = m.opacity; if (m instanceof THREE.ShaderMaterial) (n as THREE.ShaderMaterial).uniforms = m.uniforms; return n; };

const white = () => new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
/** 最小的面片。bone=带骨骼，a=顶点色带透明度(灵装、物件都是) */
const patch = (m: THREE.Material, bone: boolean, a = false) => {
  const g = new THREE.PlaneGeometry(1, 1), n = g.attributes.position.count; if (a) { g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); } if (!bone) return new THREE.Mesh(g, m);
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4)); const x = new THREE.SkinnedMesh(g, m), b = new THREE.Bone(); x.add(b); x.bind(new THREE.Skeleton([b]), new THREE.Matrix4()); return x;
};
/** 同款成批画的(每个实例可带色) */
const batch = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]) => { const x = new THREE.InstancedMesh(geo, m, 1); x.instanceColor = white(); return x; };
/** 影子：全场共用一份深度材质，按 {整件、成批、带色成批、带骨骼} × {单面、双面} 各编一套，何时编到哪一套全看绘制次序。这里相邻两件种类都不同，轮一遍八套齐备 */
function shades(): THREE.Group {
  const o = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1);
  const make = { skin: (m: THREE.Material) => patch(m, true), whole: (m: THREE.Material) => new THREE.Mesh(geo, m), batch: (m: THREE.Material) => new THREE.InstancedMesh(geo, m, 1), tinted: (m: THREE.Material) => batch(geo, m) };
  for (const shadowSide of [null, THREE.DoubleSide]) { const m = new THREE.MeshBasicMaterial({ shadowSide, colorWrite: false, depthWrite: false }); for (const k of ['skin', 'whole', 'batch', 'tinted', 'skin', 'whole'] as const) { const x = make[k](m); x.castShadow = true; o.add(x); } }
  return o;
}

let g: THREE.Group | null = null, shaded = false;
/** 常驻的留底组(只建一次，整个不可见，不参与矩阵更新)。shadow=当前画质有影子，低画质不必备影子的 */
export function understudies(shadow = true): THREE.Group {
  const o = cast(); if (shadow && !shaded) { shaded = true; const s = shades(); s.traverse(x => { x.matrixAutoUpdate = x.matrixWorldAutoUpdate = false; }); o.add(s); } return o;
}
function cast(): THREE.Group {
  if (g) return g; g = new THREE.Group(); g.name = 'understudies'; g.visible = false; const add = (f: () => THREE.Object3D) => { try { const o = f(); o.traverse(x => { x.matrixAutoUpdate = false; }); g!.add(o); return o; } catch (e) { console.error('[warm]', e); return null; } };
  const twin = (o: THREE.Object3D | null) => o?.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh || !m.material) return; const c = m.clone(false); c.material = Array.isArray(m.material) ? m.material.map(veilMat) : veilMat(m.material); twins.push(c); }), twins: THREE.Object3D[] = [];
  const W = new THREE.Color('#ffffff'), idle = { anim: 'idle', speed: 0, t: 0 } as const;
  twin(add(() => createBeast('cindercub', { lod: 1 }).root)); add(() => new THREE.Sprite(haloMaterial(W))); add(() => new AuraPoints({ s: 'dot', n: 1, size: 0.1, r0: 0, r1: 1, h0: 0, h1: 1, c: [] }, [W], 1));
  add(() => bossHalo({ P: { accent: W, glow: W } }, { value: 0 })); add(() => createGhost('workbench').root); // 首领背后的法轮；建造预览
  add(() => batch(new THREE.PlaneGeometry(1, 1), dropMat('wood'))); // 掉落物(与物件批次一样带实例色)
  // 秘境门与裂隙的漩涡面(混战中也会刷出来)
  for (const kit of [swirlKit(), tearKit()]) add(() => { const o = new THREE.Group(); for (const l of kit.layers(false)) o.add(batch(l.geo, l.mat)); return o; });
  // 人物：衣身、脸、灵装(实体、琉璃、光点)与化形演出
  twin(add(() => { const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, avatarUse.on ? { bust: '' } : undefined); h.update(0.016, { ...idle }); h.setGear({ weapon: 'leafox', relic: 'voltel' }); return h.root; }));
  // 灵体：现有模型换成的灵体画法与专属灵甲，随骨骼动的与硬挂着的都凑齐，连变身时才画的棱、几何外晕、外发光用的光料、遮光板与蓄力那团光都在内
  add(() => { const o = new THREE.Group(), low = soulFx.rich; soulFx.rich = true; for (const sp of ['leafox', 'voltel']) { const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, avatarUse.on ? { bust: '' } : undefined); h.setGear({ weapon: sp, armor: sp, wing: sp, relic: sp }); h.setMorph(sp); for (let i = 0; i < 40; i++) h.update(0.05, { ...idle }); const c = coreLight(); c.visible = true; h.root.add(beamMesh(patch(SHADE, true) as THREE.Mesh, SHADE), c); o.add(h.root); } soulFx.rich = low; return o; });
  // 模块化人物的模型是后载的，着色器却与模型无关：用面片代替，衣身、描边与分身幻象用的半透明版各留一份
  if (avatarUse.on) for (const ink of [false, true]) twin(add(() => { const m = avatarMat(spiritMat().u, new THREE.Texture(), ink); m.userData.avatarInk = ink; return patch(m, true); }));
  for (const bone of [true, false]) for (const glass of [true, false]) twin(add(() => patch(spiritMat({ glass }), bone, true)));   // 灵装四样：随骨骼动的/硬挂着的 × 琉璃/实体，上面那身凑不齐
  for (const k in MAT) add(() => batch((patch(MAT[k as 'o'], false, true) as THREE.Mesh).geometry, MAT[k as 'o']));   // 建筑、资源点、技能唤出的台子与墙
  g.add(...twins); const pick = bustUse.pick; if (pick) void loadBust(pick.id).then(() => { const n = twins.length; twin(add(() => createHuman({ hue: 160, hair: 1, skin: 0, robe: 0 }).root)); g!.add(...twins.slice(n)); g!.traverse(o => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; }); });   // 建模头是后载的，载好再补一份
  g.traverse(o => { o.matrixWorldAutoUpdate = false; }); return g;
}

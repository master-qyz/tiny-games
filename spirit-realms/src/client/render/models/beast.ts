/**
 * 灵兽模型：createBeast 契约实现。几何/贴图按物种共享(引用计数)，骨架、材质 uniform 与动画状态每只独立。
 * root 原点在脚底，面朝 +z；飞行体的离地高度由模拟层的 y 决定，模型自身最低点恒在 0。
 */
import * as THREE from 'three';
import type { AnimState, BeastModel, CreateBeast } from '../../contract';
import { getSpecies, mustSpecies } from '../../../shared/data';
import { acquire, ready, release } from './beast/build';
import { AuraPoints, TIME, bodyMaterials, haloMaterial, hueMatrix, makeUniforms, type AuraDef } from './beast/material';
import { Animator } from './beast/anim';
import { SHINY_AURA, bossHalo, mutOf, shapeOf, shinyOf } from './beast/variant';

let frameT = 0; const col = new THREE.Color();
export const createBeast: CreateBeast = (sp, o = {}) => {
  const lod = o.lod ?? 0, T = acquire(sp, lod, o.boss), mu = o.mut ? mutOf(o.mut) : null, sc = (o.scale ?? 1), msc = sc * (mu?.size ?? 1), root = new THREE.Group(), U = makeUniforms(T.tex, T.d.body.size), size = T.d.body.size; root.name = 'beast:' + sp;
  const bones = T.bones.map(b => { const x = new THREE.Bone(); x.name = b.name; return x; }), mats = bodyMaterials(U), mesh = new THREE.SkinnedMesh(T.geo, mats); T.bones.forEach((b, i) => { const p = b.parent >= 0 ? T.bones[b.parent].p : [0, 0, 0]; bones[i].position.set(b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]); if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  mesh.add(bones[0]); bones[0].updateMatrixWorld(true); const skel = new THREE.Skeleton(bones); mesh.bind(skel, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = T.geo.boundingSphere!.clone(); mesh.scale.setScalar(msc); root.add(mesh);
  const auras: AuraPoints[] = [], addAura = (d: AuraDef, c: THREE.Color[], seed: number) => { const a = new AuraPoints(d, c, size, seed); mesh.add(a); auras.push(a); };
  // —— 异色 / 异变 / 首领 ——
  if (o.shiny) { const s = shinyOf(T.d), c = new THREE.Color(s.tint); U.uHue.value.copy(hueMatrix(s.hue, s.sat)); U.uShin.value.set(c.r, c.g, c.b, s.k); if (!lod) addAura(SHINY_AURA, ['#fff6c8', '#ffffff', s.tint].map(x => new THREE.Color(x)), T.d.no + 77); }
  if (mu) { const v = new THREE.Color(mu.vein); U.uMut.value.set(v.r, v.g, v.b, mu.k); U.uMutB.value.set(mu.base); U.uEdge.value.copy(v); if (mu.aura && !lod) { const [s, n, z, x] = mu.aura; addAura({ s, n, size: z, r0: .4, r1: .85, h0: .1, h1: 1.2, wob: 1, add: 1, a: .9, ...x, c: [] }, (x?.c ?? [mu.vein, '#ffffff', mu.vein]).map(q => new THREE.Color(q)), T.d.no + 31); } } else U.uEdge.value.copy(T.P.glow).lerp(col.set('#ffffff'), .25);
  if (T.aura && !lod && !(mu?.aura)) { let c = T.aura.c; if (o.shiny) { const m = U.uHue.value; c = c.map(x => { const v = new THREE.Vector3(x.r, x.g, x.b).applyMatrix3(m); return new THREE.Color(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z)); }); } addAura(T.aura.d, c, T.d.no); }
  const by = new Map(bones.map(b => [b.name, b])), hal: THREE.Sprite[] = []; if (!lod) for (const h of T.halos) { const s = new THREE.Sprite(haloMaterial(h.c, h.k)), b = by.get(h.bone)!, bp = T.bones[bones.indexOf(b)].p; s.scale.setScalar(h.r); s.position.set(h.p[0] - bp[0], h.p[1] - bp[1], h.p[2] - bp[2]); b.add(s); hal.push(s); }
  const disc = o.boss && !lod ? bossHalo(T, TIME) : null; if (disc) { const b = by.get('chest') ?? by.get('body')!, bp = T.bones[bones.indexOf(b)].p, hy = T.box.max.y, R = Math.min(size * .52, hy * .5); disc.scale.setScalar(R); disc.position.set(-bp[0], Math.min(hy * .72, size * .8) - bp[1], T.st.halo ?? -size * .3 - bp[2]); b.add(disc); }
  const an = new Animator(T.rig, T, bones, sc, shapeOf(T, mu)), baseGlow = (mu?.glow ?? 1) * (o.boss ? 1.25 : 1), fade0 = mu?.fade ?? 1; let fl = 0, flD = 1, tk = 0, tw = 0, near = 1, gone = false; U.uFade.value = fade0;
  const extra = [...auras.map(a => a.material.uniforms.uFade)];
  const m: BeastModel & { T: typeof T; bones: typeof by; an: Animator } = {
    sp, root, height: T.height * msc, radius: T.radius * msc, T, bones: by, an,
    update(dt: number, s: AnimState) {
      const now = performance.now(); if (now - frameT > 4) { TIME.value += Math.min(.05, (now - frameT) / 1000); frameT = now; } an.update(dt, s, root);
      if (fl > 0) fl = Math.max(0, fl - dt); U.uFlash.value.w = fl > 0 ? .82 * Math.min(1, fl / flD * 1.6) : 0; if (tk !== tw) { tk += (tw - tk) * Math.min(1, dt * 9); if (Math.abs(tw - tk) < .01) tk = tw; U.uTint.value.w = tk; }
      const d = an.dis; if (U.uDis.value !== d) { U.uDis.value = d; for (const x of extra) x.value = (1 - d) * near; const v = d < .15 && near > .6; for (const h of hal) h.visible = v; if (disc) disc.material.uniforms.uK.value = 1 - d; mesh.castShadow = d < .5; } U.uGlow.value = baseGlow * an.glow;
      if (mu) { if (mu.cyc) { col.setHSL(TIME.value * .16 % 1, .85, .62); U.uMut.value.set(col.r, col.g, col.b, mu.k); } else if (mu.fade) U.uFade.value = (fade0 + .22 * Math.sin(TIME.value * 1.7)) * near; }
    },
    flash(c: string, dur: number) { col.set(c); U.uFlash.value.set(col.r, col.g, col.b, .82); fl = flD = Math.max(.06, dur); },
    tint(c: string | null, k: number) { if (c && k > 0) { col.set(c); const w = U.uTint.value.w; U.uTint.value.set(col.r, col.g, col.b, w); tw = Math.min(.95, k); } else tw = 0; },
    fade(k: number) { if (k === near) return; near = k; U.uFade.value = fade0 * k; const d = U.uDis.value, v = d < .15 && k > .6; for (const x of extra) x.value = (1 - d) * k; for (const h of hal) h.visible = v; if (disc) disc.material.uniforms.uK.value = (1 - d) * k; },
    dispose() { if (gone) return; gone = true; root.removeFromParent(); skel.dispose(); mats.forEach(x => x.dispose()); auras.forEach(x => x.dispose()); disc?.material.dispose(); release(T); },
  };
  return m;
};
/** 某只灵兽的模型是否备好；没好就接着做，最多做到 until(毫秒时刻)。查不到的物种算备好，交给 createBeast 去报错 */
export const beastReady = (sp: string, lod: 0 | 1, boss = false, until = 0): boolean => !getSpecies(sp) || ready(sp, lod, boss, until);
/** 预热几何：进入世界/秘境时按需调用，避免刷新瞬间卡顿。名字后加 * 为界主、加 ~ 为远景那档。每次做到超过 budget 毫秒为止，返回未完成的；up 收到做好的皮肤贴图(可趁幕布落着先传给显卡) */
export const preloadBeasts = (ids: string[], budget = 8, up?: (skin: THREE.Texture) => void): string[] => {
  const end = performance.now() + budget, l = [...new Set(ids)]; while (l.length) { const q = l[0], id = q.replace(/[*~]/, ''), lod = q.endsWith('~') ? 1 : 0, boss = q.endsWith('*'); if (getSpecies(id)) { if (!ready(id, lod, boss, end)) return l; const T = acquire(id, lod, boss); up?.(T.tex); release(T); } l.shift(); } return l;
};

// 鱼模块入口：createFish / createSchool / portrait。见 render/api.ts 的签名。
import * as THREE from 'three';
import type { CreateFish, FishView } from '../api';
import { LAYER, setLayer } from '../shared';
import { fillLook } from './look';
import { type SpLike, acquire, release } from './model';
import { Motion } from './motion';
import { beforeDraw, depthMaterial, makeUniforms, retire, skinMaterial } from './skin';
export { portrait, portraitAsync, portraitInto } from './portrait';
export { createSchool } from './school';
export const createFish: CreateFish = (sp, len, opts = {}) => {
  const detail = opts.detail ?? (len > 3 ? 2 : 1), m = acquire(sp, len, detail), u = makeUniforms(m.S.tile[0]); fillLook(u, m, !!opts.gold);
  const mat = skinMaterial(u, { coat: detail > 0 }), object = new THREE.Group(), inner = new THREE.Group(), mesh = new THREE.Mesh(m.geo, mat), mo = new Motion(m.S, u, inner, m.mouth);
  mesh.onBeforeRender = (r) => { m.bake.ensure(r as THREE.WebGLRenderer); beforeDraw(mat); }; if (detail > 0) { mesh.castShadow = true; mesh.customDepthMaterial = depthMaterial(u); } mesh.receiveShadow = detail > 0;
  inner.add(mesh); object.add(inner); setLayer(object, LAYER.WORLD); if (opts.seed) mo.ph += (opts.seed % 97) * 0.7; mo.update(0.001, { speed: 0, turn: 0 });
  const fx = { freeze: 0, shock: 0, burn: 0, shadow: 0, glow: 0, gold: opts.gold ? 1 : 0, ghost: 0 }; let dead = false;
  const view: FishView = {
    object, length: len, look: sp.look,
    update(f, p) { mo.update(f.dt, p); u.uFa.value.set(fx.freeze, fx.shock, fx.burn, fx.shadow); const b = u.uFb.value; b.x = Math.max(fx.glow, mo.cur.glow); b.y = fx.gold; b.z = fx.ghost; if (fx.freeze > 0.6) mesh.position.x = 0; },
    mouth(out) { inner.updateWorldMatrix(true, false); return mo.point(m.mouth.s, m.mouth.p, out).applyMatrix4(inner.matrixWorld); },
    setFx(k, v) { fx[k] = Math.min(1, Math.max(0, v)); },
    dispose() { if (dead) return; dead = true; object.removeFromParent(); retire(mat, detail > 0 ? 'fish' : 'far'); retire(mesh.customDepthMaterial, 'depth'); release(m); },
  };
  return view;
};
export type { SpLike };

// 高画质省面：近处一面不少，远处和后视镜里换省面版车身（几何相同外形、少三分之二的面），影子用盒形替身投。
import * as THREE from 'three';
import { PAD_RENDER } from '../data/tune/quality.js';
import { toyTier } from '../art/toyShader.js';
import { caster } from '../art/carkit.js';
import { createPolice } from '../art/vehicles.js';
import { cityMat } from '../art/facade.js';
import { flatten } from './pool.js';
import { MIRROR_LAYER } from './mirror.js';
import { REFLECT_LAYER } from './reflect.js';

/** 借省面档建模：几何按档位缓存，不会和高画质的混在一起 */
export const lean = (fn) => { const { hi, lod } = toyTier; toyTier.hi = false; toyTier.lod = 0.55; try { return fn(); } finally { toyTier.hi = hi; toyTier.lod = lod; } };
/** 只有高画质要换；中低画质本来就是省面版 */
export const thick = () => toyTier.hi;

/** 离面包车 gap 米（正 = 在前面）的车，这一帧用不用细模。追车镜头在车后八九米，更靠后的只有后视镜看得见 */
export const isNear = (g, gap) => gap < 46 && gap > (g.cam?.mode === 'chase' ? -11 - (g.storm?.wow || 0) * 9 : -46);

/** 警车影子替身：下半截车身 + 上半截座舱，尺寸照 art/carBody.js 的外形收进几厘米 */
const COP = {
  car: [{ w: 0.85, y0: 0.33, y1: 0.9, zf: 2.1, zb: -2.12 }, { w: 0.73, wt: 0.62, y0: 0.85, y1: 1.5, zf: 0.88, zft: 0.32, zb: -1.42, zbt: -0.92 }],
  suv: [{ w: 0.92, y0: 0.46, y1: 1.15, zf: 2.2, zb: -2.22 }, { w: 0.83, wt: 0.7, y0: 1.1, y1: 1.95, zf: 0.9, zft: 0.42, zb: -2.04, zbt: -1.92 }],
  truck: [{ w: 1.04, y0: 0.5, y1: 1.4, zf: 2.76, zb: -2.86 }, { w: 1.02, y0: 1.35, y1: 2.62, zf: 1.9, zft: 1.4, zb: -2.86 }],
};
const _low = {};
const parts = (m) => [m.body.children[0], ...m.root.children.filter((o) => o.isMesh && o.name.startsWith('pol_axle'))];
/** 省面版警车：车身和两根车轴并成一份几何，一次画完（远处和镜子里看不出轮子转不转） */
const lowCop = (kind) => (_low[kind] ||= lean(() => { const g = new THREE.Group(); g.add(...parts(createPolice({ kind }))); const [p] = flatten(g); p.geometry.userData.shared = true; return p.geometry; }));
/** 高画质的警车模型（已经登记过后视镜、倒影图层）：换影子替身，镜子和倒影里换省面版。返回 far(bool)：主镜头里也换省面版 */
export function thinCop(m) {
  if (!toyTier.hi) return () => {};
  const P = parts(m), [shell, ...axles] = P, decal = m.body.children[1], high = shell.geometry, geo = lowCop(m.kind), low = new THREE.Mesh(geo, shell.material), cast = caster('pol_' + m.kind, ...COP[m.kind]); let far = false;
  for (const o of P) { o.castShadow = false; o.layers.set(0); } decal.layers.disable(REFLECT_LAYER);
  low.layers.set(MIRROR_LAYER); low.layers.enable(REFLECT_LAYER); m.body.add(low, cast);
  m.low=low;
  return (v) => { if (v === far) return; far = v; shell.geometry = v ? geo : high; for (const o of axles) o.visible = !v; };
}
/** 一种民用车的实例池。高画质三份：近处细模、远处省面版（只进主镜头），以及镜子和倒影专用的省面版 */
export class CarPools {
  constructor(dyn, i, make, screen = false) {
    // 主镜头的车身可以先换，原来的投影盒仍按原距离入队。只拆开两个实例表，复用已有车模和影子。
    const high = make(), hull = screen && high.getObjectByName('caster');
    if (hull) { hull.removeFromParent(); this.shade = dyn.def('carShade' + i, () => hull, 12); }
    this.pool = dyn.def('car' + i, () => high, 12); this.far = this.low = null; if (!toyTier.hi) return;
    const g = lean(make), o = { cast: false }; this.far = dyn.def('farcar' + i, () => g, 12, o); this.low = dyn.def('lowcar' + i, () => g, 12, o);
    this.low.meshes.forEach((m, j) => { m.geometry = this.far.meshes[j].geometry; }); // 两个池共用一份几何
  }
  /** 图层登记完之后调一次：细模和远处版只进主镜头，专用版只进镜子和倒影 */
  sort() { if (!this.low) return; if (this.shade) for (const m of this.shade.meshes) m.layers.set(0); for (const p of [this.pool, this.far]) for (const m of p.meshes) m.layers.set(0); for (const m of this.low.meshes) { m.layers.disable(0); if (m.material.colorWrite === false) m.layers.mask = 0; } }
  push(m, near, g, car) {
    if (!this.low) return this.pool.push(m);
    this.low.push(m);
    if (this.shade && near) {
      this.shade.push(m);
      // 用车头到镜头的深度估算轮拱压条的宽度。撞车和演出沿用原来的距离。
      if (g.engine.fastPath && g.engine.tier === 3 && g.cam?.mode === 'chase' && !car.wreck) {
        const p = PAD_RENDER.carDetail, a = g.camera.matrixWorldInverse.elements, b = m.elements;
        const z = -a[14] - a[2]*b[12] - a[6]*b[13] - a[10]*b[14] - car.hl;
        near = g.engine.ph * g.camera.projectionMatrix.elements[5] * p.trim >= 2 * z * p.pixels * (car.fine ? p.back : 1);
      }
    }
    car.fine = near; (near ? this.pool : this.far).push(m);
  }
}

/** 面包车：高画质也用美术模块自带的影子替身；车厢里的货不投影、不进倒影 */
export function thinVan(van) {
  const hull = van.root.getObjectByName('caster'); if (!hull) return;
  hull.layers.set(0); if (toyTier.hi) { hull.visible = true; van.root.traverse((o) => { if (o.isMesh && o !== hull) o.castShadow = false; }); }
}

/** 着色器按省料那一套来拼 */
const cheap = (fn) => { const { hi } = toyTier; toyTier.hi = false; try { return fn(); } finally { toyTier.hi = hi; } };
const BUMP = '#include <normal_fragment_maps>';
let _town = null;
/**
 * 沿街楼房的材质：砖缝、招牌、窗景都和 art/facade.js 一样，只去掉玩具材质的清漆、三维噪声、微表面这几层。
 * 楼占半个屏幕，车开过去只看一眼，这几层在楼上看不出来却最贵。换画质以后再叫一次，图集会跟着换。
 */
export function townMat() {
  const src = cityMat();
  if (!_town) {
    _town = new (class extends src.constructor {
      onBeforeCompile(sh) {
        cheap(() => super.onBeforeCompile(sh));
        // 无纹理的窗框、门牌和招贴用的是第零层，四个通道全为 128。先求导，免得跨层处花掉。
        if(sh.batching)sh.fragmentShader=sh.fragmentShader.replace('{ cDt = det(cUv, cLay); float b = det(cUv * TL[int(cLay)] / vec2(17., 11.), 8.).r; if (cLay > .5)', `
          vec2 bigUv=cUv*TL[int(cLay)]/vec2(17.,11.), dx=dFdx(cUv), dy=dFdy(cUv), bx=dFdx(bigUv), by=dFdy(bigUv);
          cDt=vec4(128./255.);
          if(cLay>.5){ cDt=textureGrad(tDet,vec3(cUv,cLay),dx,dy); float b=textureGrad(tDet,vec3(bigUv,8.),bx,by).r;`);
        if (toyTier.hi) sh.fragmentShader = sh.fragmentShader.replace(BUMP, `${BUMP}\n if (cLay > .5 && vViewPosition.z < 45.) normal = bumpBy(normal, -vViewPosition, cUv, (cDt.gb * 2. - 1.) * .8 * smoothstep(45., 10., vViewPosition.z));`);
      }
      customProgramCacheKey() { return cheap(() => super.customProgramCacheKey()) + (toyTier.hi ? 'townh' : 'town'); }
    })({ map: src.map }); _town.userData.shared = true;
  }
  if (_town.map !== src.map) _town.map = src.map; return _town;
}

/** 改一张贴图数组的各向异性。细节图全游戏共用，可能早就传进显卡了，光改属性不管用，要连显卡上那一张一起改；three 的绑定记录走 state，不会乱 */
export function aniso(r, t, n) {
  t.anisotropy = n; const h = r.properties.get(t).__webglTexture, gl = r.getContext(), e = r.extensions.get('EXT_texture_filter_anisotropic'); if (!h || !e) return;
  r.state.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, r.capabilities.getMaxAnisotropy()));
}

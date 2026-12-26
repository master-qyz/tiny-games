// 安全屋的实时灯与画面基调。静态布景的光已经烤好，这里只管会动的东西和气氛：
// 一盏带影子的聚光主灯、一道轮廓光、一盏点缀灯，跟着标签页换位置和颜色，全程平滑过渡。灯的数量与投影开关永远不变。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { clamp } from '../core/util.js';
import { litK } from './bake.js';
import { reuseEnv } from './surfaces.js';

/**
 * 每个标签页的布光与画面。没写的项沿用 BASE。
 * key / at 主灯位置与照射点，kc/ki 颜色强度，ang 半角；rim 轮廓光来向，rc/ri；fill 点缀灯位置，fc/fi；
 * lit 烘焙光整体染色；sun 窗口光柱、neon 霓虹、cone 灯锥的亮度；gap 门缝光
 * exp/con/sat/warm/shA/liA/vig 画面调色；bs/bt/bh 泛光；sp/nr/fr/mx/off 景深（清晰半径、近远过渡、最大模糊、焦点相对主体的偏移）
 */
const BASE = {
  key: [2, 5.6, 6], at: [0, 1, 0], kc: '#ffdfbc', ki: 13, ang: 0.62, rim: [-4, 5, -8], rc: '#ffb070', ri: 1.5, fill: [0, 2.5, 4], fc: '#5fa8a0', fi: 3,
  hemi: 0.55, lit: '#ffffff', sun: 1, neon: 1, cone: 1, gap: '#ffa04a',
  exp: 1.04, con: 1.1, sat: 1.04, warm: 0, shA: 0.16, liA: 0.07, vig: 0.3, bs: 0.3, bt: 1.15, bh: 0.025, sp: 1.4, nr: 4, fr: 9, mx: 0.35, off: 0,
};
export const MOODS = {
  job: { key: [3.6, 5.4, 1.2], at: [-1.0, 1.4, -5.2], ki: 11, ang: 0.6, rim: [6, 4, -5], ri: 1.6, fill: [0.0, 1.6, -3.2], fc: '#ffcf8a', fi: 2.4, sp: 2.6, nr: 1.8, fr: 7, mx: 0.4, vig: 0.34 },
  gear: { key: [-4.4, 5.2, 1.4], at: [-8.2, 1.2, -2.0], ki: 10, ang: 0.62, rim: [-3, 4, -7], fill: [-6.2, 2.2, -4.6], fc: '#ff9a50', fi: 5, sp: 1.6, nr: 1.6, fr: 6, mx: 0.42 },
  van: { key: [-2.4, 5.6, 7.4], at: [2.4, 0.7, 1.7], ki: 19, ang: 0.52, rim: [4, 4.5, -7], rc: '#ff8a4a', ri: 3.4, fill: [5.6, 2.6, -2.4], fc: '#ff6a2a', fi: 14, sp: 2.8, nr: 3, fr: 9, mx: 0.3, vig: 0.36, con: 1.14 },
  skill: { key: [-3.6, 4.8, -1.2], at: [-6.95, 1.0, -6.2], ki: 17, ang: 0.4, kc: '#ffe2bd', rim: [-7, 4, -3], rc: '#ff9a50', ri: 2.2, fill: [-9.0, 1.6, -4.6], fc: '#4fb0a8', fi: 5, lit: '#c9c0b8', sp: 1.2, nr: 1.4, fr: 4, mx: 0.5, vig: 0.42 },
  crew: { kc: '#fff0dc', sun: 0.55, cone: 0.6, sat: 0.98, key: [-2.2, 5.2, 7.6], at: [-7.4, 0.7, 3.3], ki: 11, ang: 0.6, rim: [-8, 4.4, -3.4], rc: '#ffb070', ri: 2.4, fill: [-8.1, 1.5, 0.6], fc: '#ffa060', fi: 3.5, sp: 2.4, nr: 2.2, fr: 7, mx: 0.42, warm: 0.04 },
  biz: { key: [5.4, 5.2, 1.6], at: [7.3, 0.9, -2.0], ki: 10, ang: 0.42, rim: [5, 5, -8], rc: '#ffb878', ri: 2.4, fill: [7.3, 2.3, -2.0], fc: '#ffc880', fi: 4.5, lit: '#b8bab4', sp: 1.25, nr: 1.5, fr: 2.1, mx: 0.72, vig: 0.42 },
  trophy: { key: [5.0, 4.8, -1.0], at: [7.4, 1.8, -6.5], ki: 11, ang: 0.45, rim: [-5, 5, -3], ri: 1.4, fill: [7.0, 3.0, -3.3], fc: '#ffcb80', fi: 6, lit: '#d6cfc6', sp: 1.0, nr: 1.6, fr: 4, mx: 0.45, vig: 0.4, bs: 0.36 },
  legend: { key: [3.4, 7.6, 11], at: [0.4, 0.4, 0], ki: 15, ang: 0.8, rim: [-3, 6, -9], rc: '#ff9a50', ri: 2.4, fill: [3.8, 3.2, -4.6], fc: '#ff6a2a', fi: 9, sp: 6, nr: 5, fr: 14, mx: 0.28, warm: 0.04 },
  result: { key: [2.2, 5.6, 7.8], at: [6.4, 0.7, 2.9], ki: 15, ang: 0.55, rim: [5, 5, -7], rc: '#ffb070', ri: 2.8, fill: [8.4, 2.4, 0.2], fc: '#ffc488', fi: 5, sp: 1.8, nr: 2.2, fr: 5, mx: 0.45, bs: 0.36, warm: 0.04 },
  // 翻车：门外警灯在转，屋里只剩冷光
  bust: { key: [9.0, 3.6, 5.0], at: [4.6, 0.6, 3.6], kc: '#8fb4d8', ki: 9, ang: 0.8, rim: [7, 4, -4], rc: '#ff3a24', ri: 3, fill: [8.7, 1.0, 2.4], fc: '#ff2a1a', fi: 16, hemi: 0.5, lit: '#5c748a', sun: 0.12, neon: 0.35, cone: 0.35, gap: '#ff3018', exp: 0.98, con: 1.16, sat: 0.94, warm: -0.18, shA: 0.3, vig: 0.5, sp: 1.8, nr: 2.2, fr: 5, mx: 0.45 },
  // 空车：灯只亮一盏，空荡荡的托盘
  empty: { key: [6.2, 6.0, 5.2], at: [6.2, 0.2, 3.2], kc: '#ffdcae', ki: 13, ang: 0.42, rim: [5, 5, -7], rc: '#7fb0b0', ri: 1.3, fill: [2, 2, 2], fc: '#4f8f8c', fi: 3, hemi: 0.36, lit: '#6b7a80', sun: 0.25, neon: 0.5, cone: 0.6, exp: 0.98, sat: 0.92, warm: -0.06, shA: 0.26, vig: 0.48, sp: 1.8, nr: 2.2, fr: 5, mx: 0.45 },
  prize: { key: [1.6, 44.2, 5.6], at: [0, 41.2, 0], kc: '#ffeccf', ki: 40, ang: 0.36, rim: [-4, 5, -6], rc: '#ffc070', ri: 5, fill: [-1.6, 42.4, 1.8], fc: '#ffb060', fi: 7, hemi: 0.5, exp: 1.02, con: 1.14, vig: 0.44, bs: 0.42, bt: 1.05, sp: 0.9, nr: 1.2, fr: 3, mx: 0.16 },
};
// 预设压平成一串数字，过渡时逐个插值，不产生垃圾
const _c = new THREE.Color(), NUM = ['ki', 'ang', 'ri', 'fi', 'hemi', 'sun', 'neon', 'cone', 'exp', 'con', 'sat', 'warm', 'shA', 'liA', 'vig', 'bs', 'bt', 'bh', 'sp', 'nr', 'fr', 'mx', 'off'], VEC = ['key', 'at', 'rim', 'fill'], COL = ['kc', 'rc', 'fc', 'lit', 'gap'];
const IX = {}; NUM.forEach((n, i) => { IX[n] = i; }); VEC.forEach((n, i) => { IX[n] = NUM.length + i * 3; }); COL.forEach((n, i) => { IX[n] = NUM.length + (VEC.length + i) * 3; });
const SIZE = NUM.length + (VEC.length + COL.length) * 3;
const FLAT = {}; for (const m in MOODS) { const o = { ...BASE, ...MOODS[m] }, a = (FLAT[m] = new Float32Array(SIZE)); for (const n of NUM) a[IX[n]] = o[n]; for (const n of VEC) a.set(o[n], IX[n]); for (const n of COL) { _c.set(o[n]); a[IX[n]] = _c.r; a[IX[n] + 1] = _c.g; a[IX[n] + 2] = _c.b; } }

/** 金属、镀铬映出的环境：几盏吊灯、左边的夕阳窗、右边的霓虹 */
const ENV = { key: 'hub', top: '#8a7058', mid: '#b08c64', bottom: '#8a5c38', ground: '#4a3428', k: 0.95, light: '#ffd8a4', strips: [[1.4, 1.4, 34, [-6, 7, 5]], [1.4, 1.4, 34, [3, 8, 4]], [1.4, 1.4, 30, [8, 6, 1]], [1.2, 1.2, 26, [0, 7, -7]], [4.5, 3, 15, [-11, 4, 2], '#ffa860'], [7, 2.6, 6, [2, 7, 9.5], '#fff0d8'], [2.2, 9, 7, [11, 4, 5]], [6, 2.4, 4, [3, 5, -11], '#ff6a30'], [9, 2, 0.8, [0, 1, 11], '#2f1d16']] };

export class Mood {
  constructor(scene, engine) {
    this.engine = engine; this.cur = new Float32Array(FLAT.job); this.to = FLAT.job; this.siren = 0; this.t = 0; this.room = null;
    const L = setupLight(scene, engine, { env: 0.36, hemi: 0.42, sky: '#9cc4c8', ground: '#7a5038', color: '#ffb070', intensity: 1.5, dir: [-4, 5, -8], size: 6,
      reflect: ENV });
    this.scene = scene; this.hemi = L.hemi; this.rim = L.light; this.rim.castShadow = false;
    const k = (this.key = new THREE.SpotLight('#ffd2a0', 13, 0, 0.62, 0.75, 1)); k.castShadow = true; k.shadow.mapSize.setScalar(engine.shadowMapSize); k.shadow.camera.near = 0.8; k.shadow.camera.far = 24; k.shadow.bias = -0.0005; k.shadow.normalBias = 0.025; k.shadow.radius = 3.5; scene.add(k, k.target);
    this.fill = new THREE.PointLight('#5fa8a0', 3, 9, 1.4); scene.add(this.fill);
    engine.onQuality.add(() => { const z = engine.shadowMapSize; if (k.shadow.mapSize.x !== z) { k.shadow.mapSize.setScalar(z); k.shadow.map?.dispose(); k.shadow.map = null; } });
    this.look = null; this.dof = { focus: 10, span: 2, near: 3, far: 8, max: 0.4 };
  }
  /** 进场：把画面基调接过来（标题和行动各有自己的一套） */
  attach() {
    const E = this.engine; reuseEnv(E, this.scene, ENV); this.bloom = E.bloom = { strength: 0.3, radius: 0.55, threshold: 1.15, haze: 0.025 };
    this.look = E.setLook({ shadow: '#17363a', light: '#ffd9a0', vignetteColor: '#160c0a', grain: 0.026, ao: { radius: 0.55, power: 1.25, color: '#2a1612', far: 40 }, dof: this.dof }); this.apply();
  }
  set(name, now = false) { this.to = FLAT[name] || FLAT.job; this.siren = name === 'bust' ? 1 : 0; if (now) { this.cur.set(this.to); this.apply(); } }
  update(dt, dist) {
    this.t += dt; const c = this.cur, b = this.to, k = 1 - Math.exp(-3.6 * dt); for (let i = 0; i < SIZE; i++) c[i] += (b[i] - c[i]) * k;
    this.dof.focus = dist + c[IX.off]; this.apply();
  }
  apply() {
    const c = this.cur, v = (n) => c[IX[n]], K = this.key, i = IX.key, a = IX.at, r = IX.rim, f = IX.fill, kc = IX.kc, rc = IX.rc, fc = IX.fc, l = IX.lit, g = IX.gap;
    K.position.set(c[i], c[i + 1], c[i + 2]); K.target.position.set(c[a], c[a + 1], c[a + 2]); K.color.setRGB(c[kc], c[kc + 1], c[kc + 2]); K.intensity = v('ki'); K.angle = v('ang');
    this.rim.position.set(c[r] + c[a], c[r + 1] + c[a + 1], c[r + 2] + c[a + 2]); this.rim.target.position.copy(K.target.position); this.rim.color.setRGB(c[rc], c[rc + 1], c[rc + 2]);
    this.fill.position.set(c[f], c[f + 1], c[f + 2]); this.fill.color.setRGB(c[fc], c[fc + 1], c[fc + 2]); this.hemi.intensity = v('hemi');
    // 警灯：红蓝交替从门缝扫进来
    let ri = v('ri'), fi = v('fi'), gr = c[g], gg = c[g + 1], gb = c[g + 2], gk = 3; if (this.siren) { const s = Math.sin(this.t * 6.5), on = clamp(Math.abs(s) * 1.6 - 0.3, 0, 1); if (s > 0) { this.rim.color.setRGB(1, 0.05, 0.02); this.fill.color.setRGB(1, 0.04, 0.02); gr = 1; gg = 0.05; gb = 0.02; } else { this.rim.color.setRGB(0.06, 0.2, 1); this.fill.color.setRGB(0.04, 0.16, 1); gr = 0.05; gg = 0.2; gb = 1; } ri *= 0.25 + on; fi *= 0.15 + on; gk = 1 + on * 5; }
    this.rim.intensity = ri; this.fill.intensity = fi; litK.value.setRGB(c[l], c[l + 1], c[l + 2]);
    const R = this.room; if (R) { const n = v('neon'), z = Math.sin(this.t * 31) * Math.sin(this.t * 7.3), fl = n * (z > 0.93 ? 0.72 : 1) * 1.6; R.neon.material.color.setRGB(fl, fl, fl); R.gap.material.color.setRGB(gr * gk, gg * gk, gb * gk); R.shaft.material.uniforms.k.value = 0.085 * v('sun'); R.cone.material.uniforms.k.value = v('cone'); }
    const o = this.look; if (!o || this.engine.look !== o) return; const B = this.bloom, D = this.dof;
    o.exposure = v('exp'); o.contrast = v('con'); o.saturation = v('sat'); o.warmth = v('warm'); o.shadowAmt = v('shA'); o.lightAmt = v('liA'); o.vignette = v('vig'); B.strength = v('bs'); B.threshold = v('bt'); B.haze = v('bh'); D.span = v('sp'); D.near = v('nr'); D.far = v('fr'); D.max = v('mx');
  }
}

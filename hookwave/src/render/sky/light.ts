// 光照：由大气模型算出主光、环境光、天边三色、云的受光。所有量都已含「人眼适应」增益，天黑下来时画面不会死黑。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/math';
import type { EnvState, SkyLook } from '../../core/types';
import { U } from '../shared';
import { type Atmos, type Light, type V3, coldGlow, comp, lum } from './model';

const S0 = 3.28, KEY = 1.09;
const DIRS: V3[] = Array.from({ length: 14 }, (_, i) => { const y = Math.sqrt((i + 0.5) / 14), q = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * q, y, Math.sin(a) * q]; }); // 余弦加权
const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

export interface SkyLight {
  /** 散射用日向（永暮海域比日轮低） */ sun: V3; sat: number; moon: V3; /** 0 白天 1 夜 */ night: number; gain: number; elev: number;
  /** 天空表用的两盏光强（已含增益） */ c0: V3; c1: V3; coldC: V3; floor0: V3; floor1: V3;
  sunCol: V3; moonCol: V3; amb: V3; horizon: V3; zenith: V3; ground: V3;
  cloudLow: V3; cloudHigh: V3; cloudDir: V3; overcast: number; sunT: V3; moonT: V3; day: number;
}
/** moonAmt：该海域月光强弱（无月的北冥只有星光） */
/** 无月之夜的假想光源：高悬侧后，只为给岛影一点起伏 */
const STAR: V3 = [-0.46, 0.74, 0.49];
export function computeLight(at: Atmos, look: SkyLook, env: EnvState, moonAmt: number): SkyLight {
  const lock = look.lockTime !== undefined, m = env.moonDir; let s = env.sunDir as V3, el = Math.asin(clamp(s[1], -1, 1)) * 57.29578;
  // 永恒黄昏：日轮留在好看的高度，散射却按将落未落的日角算，霞光才够浓
  if (lock && el > 1 && el < 12) { const e2 = 2.4 / 57.29578, h = Math.hypot(s[0], s[2]); s = [(s[0] / h) * Math.cos(e2), Math.sin(e2), (s[2] / h) * Math.cos(e2)]; el = 2.4; }
  const sat = lerp(1.30, 1.13, smooth(3, 24, el)), me = Math.asin(clamp(m[1], -1, 1)) * 57.29578;
  const T: V3 = [...at.trans(0.02, s[1], [0, 0, 0])], tl: V3 = [...at.trans(1.8, s[1], [0, 0, 0])], th: V3 = [...at.trans(8.5, s[1], [0, 0, 0])], tm: V3 = [...at.trans(0.02, m[1], [0, 0, 0])];
  const boost = lerp(2.4, 4.9, smooth(-2, 32, el)), L1: Light[] = [{ dir: s, col: [1, 1, 1] }];
  const av: V3 = [0, 0, 0], t: V3 = [0, 0, 0]; for (const d of DIRS) { at.sky(d, L1, t); for (let i = 0; i < 3; i++) av[i]! += t[i]! / DIRS.length; }
  const key = S0 * ((lum(T) * Math.max(0, s[1])) / Math.PI + lum(av) * boost), gain = Math.min(70, Math.pow(KEY / Math.max(key, 1e-5), 0.68));
  const night = 1 - smooth(-9.5, 1.5, el), dusk = 1 - smooth(-14, -7, el), k0 = S0 * boost * gain * (1 - dusk);
  const moonUp = smooth(-3, 6, me) * moonAmt * smooth(0.35, 1, night), cold = lock && el < -4 ? 1 : 0, veilA = 1 - 0.62 * clamp(Math.max(env.aurora, (look.milkyway ?? 0) * 0.8)), c0: V3 = [k0 * (1 - cold), k0 * (1 - cold), k0 * (1 - cold)], coldK = cold * smooth(-20, -8, el), coldC: V3 = [0.030 * coldK, 0.115 * coldK, 0.150 * coldK], // 长夜海域的天边只有一线冷光，不是日出
    c1: V3 = [0.62 * moonUp * veilA, 0.80 * moonUp * veilA, 1.05 * moonUp * veilA]; // 极光、银河当值时月色让位
  const fl = (0.25 + 0.75 * night) * (1 + 0.7 * night * (1 - moonUp)), // 无月的海眼睛适应得更深，岛影要看得出层次
    floor1: V3 = [0.0040 * fl, 0.0068 * fl, 0.0155 * fl], floor0: V3 = [0.0115 * fl, 0.0185 * fl, 0.0320 * fl];
  if (night < 0.05) floor0.fill(0), floor1.fill(0);
  const lights: Light[] = []; if (c0[0] > 0) lights.push({ dir: s, col: c0 }); if (moonUp > 0) lights.push({ dir: m, col: c1 });
  const at2 = (d: V3): V3 => { const o: V3 = [0, 0, 0]; if (lights.length) at.sky(d, lights, o); const f = Math.sqrt(Math.max(0, d[1])), g = coldGlow(d[1], (d[0] * s[0] + d[2] * s[2]) / Math.max(1e-3, Math.hypot(d[0], d[2]) * Math.hypot(s[0], s[2]))); for (let i = 0; i < 3; i++) o[i]! += lerp(floor0[i]!, floor1[i]!, f) + coldC[i]! * g; return comp(o, sat); };
  const clear: V3 = [0, 0, 0]; for (const d of DIRS) { const c = at2(d); for (let i = 0; i < 3; i++) clear[i]! += c[i]! / DIRS.length; }
  // 主光：低日角时透射率开方一点，橙而不赤；亮度封顶，免得逆光一片死白
  let sunCol = T.map((v) => S0 * Math.pow(v, 0.88) * gain) as V3; const sl = lum(sunCol); if (sl > 3.3) sunCol = mul(sunCol, 3.3 / sl); sunCol = mul(sunCol, smooth(-1.2, 1.8, el));
  const moonCol: V3 = [0.47, 0.60, 0.80]; for (let i = 0; i < 3; i++) moonCol[i]! *= Math.pow(tm[i]!, 0.6) * moonUp; const dark = moonAmt < 0.5, star = (dark ? 0.42 : 0.05) * night * (1 - moonUp), au = dark ? clamp(env.aurora) : 0; moonCol[0] += star * (0.7 - 0.3 * au); moonCol[1] += star * (0.85 + 0.15 * au); moonCol[2] += star * (1 - 0.1 * au); // 无月的海由银河与极光照明
  const ov0 = smooth(0.62, 1, env.cloud) * (0.82 + 0.18 * env.lightning), overcast = ov0 + (1 - ov0) * 0.45 * smooth(0.05, 0.5, env.rain), veil = 1 - 0.18 * smooth(0.2, 0.62, env.cloud);
  const total = (lum(sunCol) * Math.max(0.05, s[1]) + lum(moonCol) * Math.max(0.1, m[1])) / Math.PI + lum(clear), cc = look.cloudColor ?? [1, 1, 1];
  const thick = lerp(0.62, 0.33, env.lightning) * (1 - 0.35 * env.ash) * (1 + 1.3 * night), // 阴夜的云底仍透一点月色，不然浪和船都糊成一团黑
     hue = mix3(mul(clear, 1 / Math.max(lum(clear), 1e-5)), [1, 1, 1], 0.72), grey = hue.map((v, i) => v * total * thick * cc[i]!) as V3;
  const amb = mix3(clear, grey, overcast * 0.92), dir = veil * (1 - overcast * 0.84) * (1 - 0.55 * env.fog) * (1 - 0.4 * env.ash);
  const hz = (a: number): V3 => at2([(s[0] * Math.cos(a) - s[2] * Math.sin(a)) * 0.9997, 0.024, (s[2] * Math.cos(a) + s[0] * Math.sin(a)) * 0.9997].map((v, i) => (i === 1 ? v : v / Math.max(1e-3, Math.hypot(s[0], s[2])))) as V3);
  const f0 = hz(0), f1 = hz(0.61), f2 = hz(Math.PI / 2), f3 = hz(Math.PI);
  // 霾色：薄霾随天边，浓霾用本海域自己的颜色；夜海给的 hazeColor 本身就是夜色，不再压暗
  const fogK = clamp(look.hazeDensity / 0.0014) * 0.62 + env.fog * 0.25 + env.ash * 0.35, w = clamp(fogK + 0.05, 0, 0.85), own = lum(look.hazeColor) < 0.12 ? 1 : lum(amb) / 0.46;
  const warm = mix3([1, 1, 1], mul(f1, 1 / Math.max(lum(f1), 1e-4)), 0.55), hazeC = look.hazeColor.map((v, i) => v * own * warm[i]! * (1 - 0.38 * env.ash)) as V3, cover = (c: V3) => mix3(mix3(c, hazeC, w), mul(grey, 1.12), overcast * 0.72);
  const F0 = cover(f0), F1 = cover(f1), F2 = cover(f2), F3 = cover(f3), rat = clamp((lum(F1) - lum(F2)) / Math.max(1e-5, lum(F0) - lum(F2)), 0.02, 0.98);
  const horizon = mix3(F1, F2, 0.6), sd = mul(sunCol, dir), md = mul(moonCol, dir), useSun = lum(sd) * 1.2 >= lum(md);
  U.uFogSun.value.fromArray(F0); U.uFogCol.value.fromArray(F2); U.uFogBack.value.fromArray(F3); const sh = Math.max(1e-3, Math.hypot(s[0], s[2])); U.uFogDir.value.set(s[0] / sh, clamp(Math.log(rat) / Math.log(Math.cos(0.61)), 1, 24), s[2] / sh);
  const main = useSun ? sd : md, md3 = useSun ? s : dark ? STAR : m, irr = lum(main) * Math.max(0, md3[1]) / Math.PI + lum(amb);
  U.uSunDir.value.set(...(useSun ? env.sunDir : dark ? STAR : m)); U.uSunDir.value.y = Math.max(U.uSunDir.value.y, 0.02); U.uSunDir.value.normalize(); U.uSunCol.value.fromArray(main); U.uSkyAmb.value.fromArray(amb);
  const ground: V3 = [irr * 0.09 + amb[0] * 0.24, irr * 0.15 + amb[1] * 0.26, irr * 0.18 + amb[2] * 0.27]; U.uGndAmb.value.fromArray(ground); U.uNight.value = night;
  const cg = S0 * gain * smooth(-7, -1, el), cap = (c: V3, m: number) => mul(c, Math.min(1, m / Math.max(1e-5, lum(c)))), cl = useSun || el > -5 ? cap(tl.map((v) => Math.pow(v, 0.95) * cg) as V3, 3) : mul(moonCol, 0.85), ch = el > -6 ? cap(th.map((v) => Math.pow(v, 0.95) * cg) as V3, 2.6) : mul(moonCol, 0.6);
  return { sun: s, sat, moon: m, night, gain, elev: el, c0, c1, coldC, floor0, floor1, sunCol, moonCol, amb, horizon, zenith: at2([0, 1, 0]), ground, cloudLow: cl, cloudHigh: ch, cloudDir: el > -5 ? s : m, overcast, sunT: T, moonT: tm, day: 1 - night };
}
export const toV = (v: THREE.Vector3, a: V3) => v.set(a[0], a[1], a[2]);

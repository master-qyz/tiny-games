// 光照：由大气模型算出主光、环境光、天边三色、云的受光，全部已乘 palette 的天色倍率。
// 亮度分工：天越黑，一部分由这里的 gain 抬（散射本身），其余交给末道的 adapt；两者之积才是眼睛适应，改一个必须看另一个。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/math';
import type { EnvState, RegionId, SkyLook } from '../../core/types';
import { sunMoon } from '../../world/env';
import { U } from '../shared';
import { type Atmos, type Light, type V3, coldGlow, comp, lum } from './model';
import { type Knots, NOON, dec3, knots, toneAt, toneK } from './palette';
import { REGIONS } from '../../data/regions';
import { TABLE } from './palette.table';

const S0 = 3.28, KEY = 1.09, R2D = 57.29578;
const DIRS: V3[] = Array.from({ length: 14 }, (_, i) => { const y = Math.sqrt((i + 0.5) / 14), q = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * q, y, Math.sin(a) * q]; }); // 余弦加权
export const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const had = (a: V3, b: V3): V3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const hueOf = (c: V3): V3 => mul(c, 1 / Math.max(lum(c), 1e-5));

export interface SkyLight {
  /** 散射用日向（永暮海域比日轮低） */ sun: V3; /** 日轮与主光的方向（日高已按海域压过） */ disk: V3; sat: number; moon: V3; /** 0 白天 1 夜 */ night: number; gain: number; elev: number;
  /** 天空表用的两盏光强（已含增益） */ c0: V3; c1: V3; coldC: V3; floor0: V3; floor1: V3; tone: Knots;
  sunCol: V3; moonCol: V3; amb: V3; /** 没退饱和的环境光，云的暗部用 */ ambC: V3; horizon: V3; zenith: V3; ground: V3;
  cloudLow: V3; cloudHigh: V3; cloudDir: V3; overcast: number; sunT: V3; moonT: V3; day: number;
  /** 末道曝光倍率 */ adapt: number; /** 云影强度：阴天直射光本来就没了，不再叠影 */ cloudSh: number; /** 环境贴图强度：天色调亮之后把环境光拉回标尺 */ envK: number; /** 低日角的程度 0..1 */ gold: number;
  /** 任一方向的晴空辐亮度，与天空表同式 */ at(d: V3): V3;
}
/** 环境光退掉的饱和，环境贴图的粗糙级用同一个数（env.ts） */
export const AMB_DESAT = 0.5;
/** 无月之夜的假想光源：高悬侧后，只为给岛影一点起伏 */
const STAR: V3 = [-0.46, 0.74, 0.49];
/** 月光：正午的 7%，色 #9FC4FF */
const MOON: V3 = [0.128, 0.204, 0.37];
const noonOf = new Map<RegionId, number>();
/** 日高按 ART §3 等比压到该海域的正午高度；地平线以下不动，昼夜长短不变 */
export function squash(id: RegionId, s: V3, lock: boolean): V3 {
  const want = NOON[id]; if (lock || !want || s[1] <= 0) return s; let n = noonOf.get(id); if (!n) noonOf.set(id, n = Math.asin(sunMoon(id, 12, 0).sun[1]) * R2D);
  const e = Math.asin(clamp(s[1], 0, 1)) * want / n, h = Math.max(1e-4, Math.hypot(s[0], s[2])), c = Math.cos(e); return [(s[0] / h) * c, Math.sin(e), (s[2] / h) * c];
}
/** 夜里的曝光倍率；其余时段见 adaptOf */
const NIGHT_EV: Partial<Record<RegionId, number>> = { neon: 2.3, aurora: 2.3, hush: 1.6 };
function adaptOf(id: RegionId, el: number, e: EnvState, lock: boolean): number {
  const n = NOON[id] ?? 60, low = 1 - smooth(Math.min(6, n * 0.38), Math.min(20, n * 0.8), el), nt = 1 - smooth(-10, -1, el), day = Math.max(lock && el > 0 ? 1.02 : lerp(1, 1.15, low), lerp(1, 1.25, smooth(0.8, 1, e.cloud) * Math.max(e.lightning, e.rain * 0.8)));
  return lerp(day, NIGHT_EV[id] ?? 2.4, nt);
}
/** moonAmt：该海域月光强弱（无月的北冥只有星光） */
export function computeLight(at: Atmos, look: SkyLook, env: EnvState, moonAmt: number): SkyLight {
  const id = env.region, tab = TABLE[id], lock = look.lockTime !== undefined, m = env.moonDir as V3, disk = squash(id, env.sunDir as V3, lock); let s = disk, el = Math.asin(clamp(s[1], -1, 1)) * R2D; const el0 = el;
  // 永恒黄昏：日轮留在好看的高度，散射却按将落未落的日角算，霞光才够浓
  if (lock && el > 1 && el < 12) { const e2 = 4.2 / R2D, h = Math.hypot(s[0], s[2]); s = [(s[0] / h) * Math.cos(e2), Math.sin(e2), (s[2] / h) * Math.cos(e2)]; el = 4.2; }
  const adapt = adaptOf(id, el0, env, lock), tone = toneAt(id, el0, env.time < 12 ? 1 : 0, lock && el0 > 0, knots());
  const sat = lerp(1.30, 1.38, smooth(3, 30, el)), me = Math.asin(clamp(m[1], -1, 1)) * R2D;
  const T: V3 = [...at.trans(0.02, s[1], [0, 0, 0])], tl: V3 = [...at.trans(1.8, s[1], [0, 0, 0])], th: V3 = [...at.trans(8.5, s[1], [0, 0, 0])], tm: V3 = [...at.trans(0.02, m[1], [0, 0, 0])];
  const boost = lerp(2.4, 4.9, smooth(-2, 32, el)), L1: Light[] = [{ dir: s, col: [1, 1, 1] }];
  const av: V3 = [0, 0, 0], t: V3 = [0, 0, 0]; for (const d of DIRS) { at.sky(d, L1, t); for (let i = 0; i < 3; i++) av[i]! += t[i]! / DIRS.length; }
  const key = S0 * ((lum(T) * Math.max(0, s[1])) / Math.PI + lum(av) * boost), gain = Math.min(70, Math.pow(KEY / Math.max(key, 1e-5), 0.68)) / adapt;
  const night = 1 - smooth(-9.5, 1.5, el), dusk = 1 - smooth(-14, -7, el), k0 = S0 * boost * gain * (1 - dusk);
  const moonUp = smooth(-3, 6, me) * moonAmt * smooth(0.35, 1, night), cold = lock && el < -4 ? 1 : 0, veilA = 1 - 0.62 * clamp(Math.max(env.aurora, (look.milkyway ?? 0) * 0.8)), k1 = k0 * (1 - cold), c0: V3 = [k1, k1, k1], coldK = cold * smooth(-20, -8, el), coldC: V3 = [0.040 * coldK, 0.062 * coldK, 0.086 * coldK], // 长夜海域的天边只有一线冷银光，不是日出
    c1: V3 = [0.15 * moonUp * veilA, 0.20 * moonUp * veilA, 0.27 * moonUp * veilA]; // 极光、银河当值时月色让位
  const fl = night * night * (1 + 0.25 * (1 - moonUp)), bh = lock ? 0 : smooth(-15, -7.5, el) * (1 - smooth(-4.5, -0.5, el)), // 蓝调时刻：日光散射退了、月亮还没顶上来的那半小时，天该是通透的靛蓝，不是一段黑
    floor1 = tab.nz.map((v, i) => v * fl + [0.010, 0.022, 0.105][i]! * bh) as V3, floor0 = tab.nh.map((v, i) => v * fl + [0.060, 0.040, 0.120][i]! * bh) as V3;
  const lights: Light[] = []; if (c0[0] > 0) lights.push({ dir: s, col: c0 }); if (moonUp > 0) lights.push({ dir: m, col: c1 });
  const sh = Math.max(1e-3, Math.hypot(s[0], s[2]));
  const at2 = (d: V3): V3 => { const o: V3 = [0, 0, 0]; if (lights.length) at.sky(d, lights, o); const f = 1 - Math.exp(-6 * Math.max(0, d[1])), c = clamp((d[0] * s[0] + d[2] * s[2]) / Math.max(1e-3, Math.hypot(d[0], d[2]) * sh), -1, 1), g = coldGlow(d[1], c); for (let i = 0; i < 3; i++) o[i]! += lerp(floor0[i]!, floor1[i]!, f) + coldC[i]! * g; comp(o, sat); const k = toneK(tone, Math.max(0, d[1]), c, [0, 0, 0]); for (let i = 0; i < 3; i++) o[i]! *= k[i]!; return o; };
  const clear: V3 = [0, 0, 0]; for (const d of DIRS) { const c = at2(d); for (let i = 0; i < 3; i++) clear[i]! += c[i]! / DIRS.length; }
  // 主光：低日角时透射率开方一点，橙而不赤；亮度封顶，免得逆光一片死白
  let sunCol = T.map((v) => S0 * Math.pow(v, lerp(lock ? 0.5 : 0.48, 0.9, smooth(1, 22, el))) * gain) as V3; const sl = lum(sunCol); if (sl > 3.2) sunCol = mul(sunCol, 3.2 / sl); sunCol = mul(sunCol, 1 + 0.08 * smooth(12, 34, el)); sunCol = mul(sunCol, smooth(-1.2, 1.8, el));
  const moonCol = had(MOON, tm.map((v) => Math.pow(v, 0.5) * moonUp) as V3), dark = moonAmt < 0.5, star = (dark ? 0.20 : 0.09) * night * (1 - moonUp), au = clamp(env.aurora); // 无月的海由银河与极光照明，别处极光只染一层绿
  moonCol[0] += star * (0.72 - 0.4 * au); moonCol[1] += star * (0.88 + 0.2 * au); moonCol[2] += star; if (!dark) moonCol[1] += 0.035 * au * night;
  const ov0 = smooth(0.62, 1, env.cloud) * (0.82 + 0.18 * env.lightning), overcast = ov0 + (1 - ov0) * 0.45 * smooth(0.05, 0.5, env.rain), veil = 1 - 0.12 * smooth(0.2, 0.62, env.cloud);
  // 全景比这里算的晴空亮：多出天边的霾、亮云、星与极光（dev/sky.ts 的 __env 读回来对过）。这里先估个大概，剩下的零头由 env.ts 在 GPU 上量准
  const kern = lum(clear) * lerp(1.48 * (1 + 0.32 * smooth(0, 0.22, env.cloud)), 1.5, night) + night * (0.018 + 0.05 * env.aurora);
  const total = (lum(sunCol) * Math.max(0.05, s[1]) + lum(moonCol) * Math.max(0.1, m[1])) / Math.PI + lum(clear), cc = look.cloudColor ?? [1, 1, 1];
  // 阴天的天光：保留七成晴空的色相，灰是有颜色的灰；阴夜的云底仍透一点月色，不然浪和船都糊成一团黑
  const thick = lerp(0.70, 0.52, env.lightning) * (1 - 0.18 * clamp(env.rain + env.snow)) * (1 - 0.25 * env.ash) * (1 + 1.1 * night), snowy = clamp(env.snow), hue = had(mix3(hueOf(clear), [1, 1, 1], 0.30), mix3(mix3([1, 1, 1], [0.60, 0.72, 1.12], snowy), [0.72, 0.94, 1.16], 0.8 * clamp(env.rain) * (look.cloudColor ? 0 : 1))), grey = hue.map((v, i) => v * total * thick * cc[i]!) as V3;
  // 环境光的亮度直接给定（天色调亮不等于环境光变强），只取天的色相，再退一半饱和：阴影是蓝的，不是染了蓝墨水。envK 让环境贴图对上同一个数
  const clearAmb = lerp(lerp(0.27, 0.34, smooth(3, 20, el0)) + 0.055 * smooth(-3, 3, el) * (1 - smooth(6, 18, el)) /* 日头贴着海面时整片霞就是灯：岛和船的背光面要看得清 */, id === 'hush' ? 0.060 : 0.056, night), ambL = clearAmb * (1 + overcast * lerp(0.6, 0.15, env.lightning) * (1 - 0.4 * night)) /* 阴天直射光没了，整片云底就是灯 */, mean = mix3(clear, grey, overcast * 0.92), envK = clamp(ambL / Math.max(1e-4, lerp(kern, lum(grey), overcast * 0.92)), 0.2, 3.2), amb = mul(mix3(hueOf(mean), [1, 1, 1], AMB_DESAT), ambL), dir = veil * (1 - overcast * 0.84) * (1 - 0.5 * env.fog) * (1 - 0.35 * env.ash);
  const hz = (a: number): V3 => at2([((s[0] * Math.cos(a) - s[2] * Math.sin(a)) / sh) * 0.9997, 0.024, ((s[2] * Math.cos(a) + s[0] * Math.sin(a)) / sh) * 0.9997]);
  const f0 = hz(0), f1 = hz(0.61), f2 = hz(Math.PI / 2), f3 = hz(Math.PI);
  // 雾是发光的粉彩，不是一层灰：朝日一侧透着暖金，背日一侧落在本海浅水的颜色里并压暗一半（天边本来就接近纸白，照抄就是一片白）。灰则掺本海霾色
  const fg = env.fog, hh = hueOf(look.hazeColor as V3), sea = hueOf(mix3(dec3(REGIONS[id].pal.shallow), [0.62, 0.78, 1.0], 0.62)), gold: V3 = hueOf([1, 0.80, 0.52]), ovc = mul(grey, 1.25);
  const cover = (c: V3, warm: number) => { const l = lum(c), m1 = mix3(c, mul(mix3(sea, gold, warm * (1 - night)), l * lerp(0.23, 0.80, warm)), fg * 0.90), m2 = mix3(m1, mul(hh, l * 0.62), env.ash * 0.6); const m3 = mix3(m2, mul([0.58, 0.88, 1.85], l * 0.38), snowy * 0.84); return mul(mix3(m3, ovc, overcast * lerp(0.82, 0.45, warm)), 1 + 0.7 * overcast * clamp(env.lightning) * (1 - night) * lerp(0.35, 1, warm)); }; // 阴天朝日那边留一条亮缝
  const F0 = cover(f0, 1), F1 = cover(f1, 0.6), F2 = cover(f2, 0.12), F3 = cover(f3, 0), rat = clamp((lum(F1) - lum(F2)) / Math.max(1e-5, lum(F0) - lum(F2)), 0.02, 0.98);
  const horizon = mix3(F1, F2, 0.6), sd = mul(sunCol, dir), md = mul(moonCol, dir), useSun = lum(sd) * 1.2 >= lum(md);
  U.uFogSun.value.fromArray(F0); U.uFogCol.value.fromArray(F2); U.uFogBack.value.fromArray(F3); U.uFogDir.value.set(s[0] / sh, clamp(Math.log(rat) / Math.log(Math.cos(0.61)), 1, 24), s[2] / sh);
  const main = useSun ? sd : md, md3 = useSun ? s : dark ? STAR : m, irr = lum(main) * Math.max(0, md3[1]) / Math.PI + lum(amb);
  U.uSunDir.value.set(...(useSun ? disk : dark ? STAR : m)); U.uSunDir.value.y = Math.max(U.uSunDir.value.y, 0.02); U.uSunDir.value.normalize(); U.uSunCol.value.fromArray(main); U.uSkyAmb.value.fromArray(amb);
  const ground: V3 = [irr * 0.09 + amb[0] * 0.24, irr * 0.15 + amb[1] * 0.26, irr * 0.18 + amb[2] * 0.27]; U.uGndAmb.value.fromArray(ground); U.uNight.value = night;
  const cg = S0 * gain * smooth(-7, -1, el), cap = (c: V3, q: number) => mul(c, Math.min(1, q / Math.max(1e-5, lum(c)))), cl = useSun || el > -5 ? cap(tl.map((v) => Math.pow(v, lock ? 0.45 : 0.9) * cg) as V3, 3) : mul(moonCol, 1.1), ch = el > -6 ? cap(th.map((v) => Math.pow(v, 0.95) * cg) as V3, 2.6) : mul(moonCol, 0.9);
  return { sun: s, disk, sat, moon: m, night, gain, elev: el, c0, c1, coldC, floor0, floor1, tone, sunCol, moonCol, amb, ambC: mul(hueOf(mean), ambL), horizon, zenith: at2([0, 1, 0]), ground, cloudLow: cl, cloudHigh: ch, cloudDir: el > -5 ? s : m, overcast, sunT: T, moonT: tm, day: 1 - night, adapt, cloudSh: (1 - smooth(0, 0.35, overcast)) * (1 - env.fog * 0.8) * lerp(0.35, 0.72, smooth(2, 14, useSun ? el0 : 0)), envK, gold: (1 - smooth(4, 16, el)) * smooth(-7, -1, el), at: at2 };
}
export const toV = (v: THREE.Vector3, a: V3) => v.set(a[0], a[1], a[2]);

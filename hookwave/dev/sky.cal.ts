// 天色反解：npx tsx dev/sky.cal.ts [--write]。把下面的屏幕目标色（ART §3 与 regions.pal）沿显示链倒推成线性辐亮度，除以物理散射，得到 palette.table.ts 的倍率。
// 倍率的色度部分夹在 0.6~1.6（只许校偏，不许涂色），整体亮度另给一个系数；只有日出日落的中天与背日天边放宽到 0.4~2.4：
// 单次散射算不出维纳斯带的粉紫（那是多次散射加臭氧），不放宽就只剩一片土橙。final.ts 的曲线或曝光改过之后重跑一次即可。
import { writeFileSync } from 'node:fs';
import { Atmos, comp, type V3 } from '../src/render/sky/model';
import { computeLight } from '../src/render/sky/light';
import { CLEAR_HAZE, KM, knots, NOON, type RegionTone } from '../src/render/sky/palette';
import { TABLE } from '../src/render/sky/palette.table';
import { REGIONS } from '../src/data/regions';
import { U } from '../src/render/shared';
import { sunMoon, weatherLook } from '../src/world/env';
import { dE, hex, show, toHex, type Chain } from './sky.tone';
import type { EnvState, RegionId } from '../src/core/types';

/** 天顶 中天(7°) 日侧天边 背日天边；夜：天顶 天边。白天的天顶天边缺省取 regions.pal */
type T4 = [string, string, string, string];
const AIM: Record<RegionId, { mid: string; back?: string; gold: T4; dawn: T4; night: [string, string] }> = {
  sunny: { mid: '#48AEFF', gold: ['#3478E6', '#B9B6EC', '#FFB266', '#FFA9A4'], dawn: ['#4A8CF2', '#FFA9B4', '#FFCB86', '#C3A6F0'], night: ['#0B1E4D', '#1C5290'] },
  stacks: { mid: '#5A9CF6', back: '#F2E4DC', gold: ['#6B4BE0', '#F08CC8', '#FFB98A', '#A987FF'], dawn: ['#5C93FA', '#FFC2C0', '#FFDCA0', '#BFAEFF'], night: ['#0D1C52', '#17686E'] },
  ember: { mid: '#9F9AF0', back: '#F6B8A4', gold: ['#4A3A9E', '#FF6B45', '#FFA63E', '#C24E86'], dawn: ['#4560D6', '#F57E8C', '#FFA66E', '#9A78D8'], night: ['#14133E', '#6A2A44'] },
  rustwater: { mid: '#A8CCE8', back: '#F6D6AE', gold: ['#3A97B4', '#D2C998', '#FFC659', '#9CC0B6'], dawn: ['#6FA8E8', '#F4C08E', '#FFDD98', '#BDA6CC'], night: ['#111C46', '#5A4664'] },
  voltage: { mid: '#4B8088', gold: ['#2A4656', '#8C9C86', '#FFC45C', '#5C8C96'], dawn: ['#2C5464', '#8FB6B0', '#F2DC9C', '#6C9CB0'], night: ['#0C1C34', '#285A66'] },
  neon: { mid: '#3A1C9C', gold: ['#120A45', '#3A1C9C', '#5A2BFF', '#5A2BFF'], dawn: ['#120A45', '#3A1C9C', '#5A2BFF', '#5A2BFF'], night: ['#120A45', '#5A2BFF'] },
  aurora: { mid: '#6CBEFF', gold: ['#4C82EE', '#FF9FCB', '#FFC89C', '#BDB0FF'], dawn: ['#5AA2FF', '#FFC2D8', '#FFE0B4', '#BCC4FF'], night: ['#081B4A', '#1F6A92'] },
  hush: { mid: '#1C222C', gold: ['#0A0D14', '#1C222C', '#39424F', '#39424F'], dawn: ['#0A0D14', '#1C222C', '#39424F', '#39424F'], night: ['#0A0B1C', '#2F3A5D'] },
  skysea: { mid: '#C8B6F6', back: '#D9B4F0', gold: ['#2F7BEA', '#F2B4DC', '#FFD9C2', '#B9A8F4'], dawn: ['#2F7BEA', '#F2B4DC', '#FFD9C2', '#B9A8F4'], night: ['#1C1A5C', '#6A5AB8'] },
};
const at = new Atmos(), D = Math.PI / 180, write = process.argv.includes('--write'), only = process.argv.find((a) => a in REGIONS), saved = structuredClone(TABLE);
for (const id of Object.keys(TABLE) as RegionId[]) TABLE[id] = { day: knots(), gold: knots(), dawn: knots(), nz: [0, 0, 0], nh: [0, 0, 0] };
const envAt = (id: RegionId, t: number): EnvState => { const R = REGIONS[id], sm = sunMoon(id, t, 3), w = weatherLook('clear', R); return { region: id, time: t, sunDir: sm.sun, moonDir: sm.moon, weather: 'clear', next: 'clear', mix: 0, windDir: 0, slot: 'day', ...w, aurora: 0, cloud: Math.min(w.cloud, 0.3) } as EnvState; };
const light = (id: RegionId, t: number) => { const R = REGIONS[id]; at.set(R.sky.turbidity, R.sky.hazeColor); return computeLight(at, R.sky, envAt(id, t), R.sky.moon ?? (R.sky.lockTime === undefined ? 1 : 0)); };
/** 找到日高为 el 度的钟点 */
const clock = (id: RegionId, el: number, am: boolean) => { let best = 12, e = 1e9; for (let t = am ? 3 : 12; t < (am ? 12 : 22); t += 0.05) { const L = light(id, t), d = Math.abs(Math.asin(L.disk[1]) / D - el); if (d < e) { e = d; best = t; } } return best; };
const dir = (L: ReturnType<typeof light>, y: number, az: number): V3 => { const h = Math.hypot(L.sun[0], L.sun[2]), c = Math.cos(az * D), s = Math.sin(az * D), q = Math.sqrt(1 - y * y); return [((L.sun[0] * c - L.sun[2] * s) / h) * q, y, ((L.sun[2] * c + L.sun[0] * s) / h) * q]; };
const chain = (id: RegionId, L: ReturnType<typeof light>): Chain => ({ exp: 1.1 * L.adapt, grade: REGIONS[id].sky.grade, day: 1 - U.uNight.value, sat: 0.1, con: 0.12 });
/** 多起点坐标下降：x 为对数参数，f 为代价 */
function fit(f: (x: V3) => number, starts: V3[]): V3 { let bx = starts[0]!, be = Infinity; for (const s of starts) { let x = [...s] as V3, e = f(x), st = 0.4; while (st > 1e-3) { let ok = false; for (const v of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1], [1, -1, 0], [0, 1, -1], [1, 0, -1]]) for (const q of [1, -1]) { const y = x.map((a, i) => a + v[i]! * q * st) as V3, n = f(y); if (n < e - 1e-7) { x = y; e = n; ok = true; } } if (!ok) st *= 0.6; } if (e < be) { be = e; bx = x; } } return bx; }
const R3 = (v: V3) => v.map((x) => Math.round(x * 1000) / 1000) as V3, out: string[] = []; let worst = 0;
for (const id of Object.keys(REGIONS) as RegionId[]) {
  if (only && id !== only) continue; const pal = REGIONS[id].pal, A = AIM[id], lock = REGIONS[id].sky.lockTime, res: RegionTone = { day: knots(), gold: knots(), dawn: knots(), nz: [0, 0, 0], nh: [0, 0, 0] }, log: string[] = [];
  const day: T4 = [pal.zenith, A.mid, pal.horizon, A.back ?? pal.horizon], nightLock = lock !== undefined && id !== 'skysea';
  for (const [slot, aim] of nightLock ? [] : ([['day', day], ['gold', A.gold], ['dawn', A.dawn]] as const)) {
    const t = lock ?? (slot === 'day' ? 12 : clock(id, Math.min(4, (NOON[id] ?? 60) * 0.25), slot === 'dawn')), L = light(id, t), g = chain(id, L), low = slot !== 'day' || (NOON[id] ?? 7) < 30, l: string[] = [];
    const look = REGIONS[id].sky, tau = look.hazeDensity * 230 * Math.min(1, Math.max(0.45, 0.00012 / look.hazeDensity)) * CLEAR_HAZE, mk = { h: [1, 1, 1], b: [1, 1, 1] } as Record<string, V3>;
    (['h', 'b', 'm', 'z'] as const).forEach((k) => { // 天边两结点先解：中天与天顶在画面里还隔着一层霾，霾的颜色就是天边的颜色
      const i = 'zmhb'.indexOf(k), az = k === 'z' ? 90 : k === 'b' ? (low ? 155 : 110) : low ? (k === 'm' ? 45 : 28) : 80, y = k === 'z' ? 0.9 : k === 'm' ? KM : 0.024;
      const d = dir(L, y, az), P = L.at(d), tg = hex(aim[i]!), w = Math.pow(Math.cos(az * D) * 0.5 + 0.5, 1.5), F = L.at(dir(L, 0.024, az)).map((v, j) => v * (mk.b![j]! + (mk.h![j]! - mk.b![j]!) * w)) as V3, hz = i < 2 ? 1 - Math.exp(-tau / y) : 0;
      const see = (x: V3) => show(P.map((p, j) => (p * Math.exp(x[j]!)) * (1 - hz) + F[j]! * hz) as V3, g);
      const wide = slot !== 'day' && (k === 'm' || k === 'b') || id === 'skysea' && k === 'b', hi = wide ? 2.4 : 1.6, lo = wide ? 0.4 : 0.6;
      const f = (x: V3) => { const gm = (Math.max(...x) + Math.min(...x)) / 2, pen = x.reduce((a, v) => a + Math.max(0, v - gm - Math.log(hi)) ** 2 + Math.max(0, gm + Math.log(lo) - v) ** 2, 0) * 4000 + Math.max(0, gm - Math.log(3.2)) ** 2 * 200; return dE(see(x), tg) + pen + 0.08 * (Math.max(...x) - Math.min(...x)); };
      const x = fit(f, [[0, 0, 0], [0.5, 0.2, -0.4], [-0.5, 0, 0.4], [1, 1, 1]]), m = x.map(Math.exp) as V3, s = see(x), e = dE(s, tg); mk[k] = m; if (slot === 'day') worst = Math.max(worst, k === 'z' || k === 'h' ? e : 0);
      res[slot][k] = R3(m); l.push(`${k} ${toHex(s)}←${aim[i]} ΔE ${e.toFixed(1)}`);
    });
    log.push(`${id} ${slot} t${t.toFixed(1)} 日高 ${(Math.asin(L.disk[1]) / D).toFixed(0)}° adapt ${L.adapt.toFixed(2)}  ${l.join('  ')}`);
  }
  if (id !== 'skysea') { // 夜：月光散射之外还差多少，由底光补
    const L = light(id, lock ?? 0), g = chain(id, L), un = (o: V3) => comp(o, L.sat), raw = (d: V3) => { const c = L.at(d); let o = [...c] as V3; for (let k = 0; k < 30; k++) { const q = un([...o] as V3); for (let i = 0; i < 3; i++) o[i] = Math.max(0, o[i]! + (c[i]! - q[i]!)); } return o; };
    const pz = raw(dir(L, 0.9, 90)), ph = raw(dir(L, 0.024, 90)), fh = Math.exp(-0.144), one = (P: V3, a: string) => { const tg = hex(a), f = (x: V3) => dE(show(un(P.map((p, j) => p + Math.exp(x[j]!)) as V3), g), tg); const x = fit(f, [[-4, -4, -3], [-6, -5, -3], [-2, -4, -1]]), m = x.map(Math.exp) as V3, s = show(un(P.map((p, j) => p + m[j]!) as V3), g); log.push(`${id} 夜 ${toHex(s)}←${a} ΔE ${dE(s, tg).toFixed(1)} 月光散射 ${P.map((v) => v.toFixed(3)).join(' ')} 底光 ${m.map((v) => v.toFixed(4)).join(' ')}`); return m.map((v) => Math.round(v * 1e4) / 1e4) as V3; };
    const nz = one(pz, A.night[0]), nh = one(ph, A.night[1]).map((v, i) => Math.round(((v - nz[i]! * (1 - fh)) / fh) * 1e4) / 1e4).map((v) => Math.max(0.0005, v)) as V3; res.nh = nh; res.nz = nz.map((v, i) => Math.max(0.0005, Math.round(((v - nh[i]! * Math.exp(-5.4)) / (1 - Math.exp(-5.4))) * 1e4) / 1e4)) as V3;
  }
  console.log(log.join('\n')); const kn = (k: RegionTone['day']) => `K(${[...k.z, ...k.m, ...k.h, ...k.b].join(', ')})`;
  out.push(`  ${id}: { day: ${kn(res.day)}, gold: ${kn(res.gold)}, dawn: ${kn(res.dawn)}, nz: [${res.nz.join(', ')}], nh: [${res.nh.join(', ')}] },`);
}
console.log('正午天顶天边最大 ΔE', worst.toFixed(1)); void saved;
if (write && !only) writeFileSync(new URL('../src/render/sky/palette.table.ts', import.meta.url), `// 由 dev/sky.cal.ts 生成，见 palette.ts
import type { RegionId } from '../../core/types';
import type { Knots, RegionTone } from './palette';
const K = (...v: number[]): Knots => ({ z: [v[0]!, v[1]!, v[2]!], m: [v[3]!, v[4]!, v[5]!], h: [v[6]!, v[7]!, v[8]!], b: [v[9]!, v[10]!, v[11]!] });
export const TABLE: Record<RegionId, RegionTone> = {
${out.join('\n')}
};
`);

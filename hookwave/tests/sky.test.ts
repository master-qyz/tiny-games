// 天色守门：正午（或锁定时刻）天顶、天边对着 regions.pal；昼夜过渡不许断层，夜里不许黑。final.ts 的曲线改过之后这里会先红，重跑 npx tsx dev/sky.cal.ts --write 即可。
import { describe, expect, it } from 'vitest';
import { dE, hex, show, type V3 } from '../dev/sky.tone';
import { REGIONS } from '../src/data/regions';
import { computeLight } from '../src/render/sky/light';
import { Atmos, lum } from '../src/render/sky/model';
import { U } from '../src/render/shared';
import { sunMoon, weatherLook } from '../src/world/env';
import type { EnvState, RegionId, WeatherId } from '../src/core/types';

const at = new Atmos(), ids = Object.keys(REGIONS) as RegionId[];
const run = (id: RegionId, t: number, wx: WeatherId = 'clear') => {
  const R = REGIONS[id], sm = sunMoon(id, t, 3); at.set(R.sky.turbidity, R.sky.hazeColor);
  const L = computeLight(at, R.sky, { region: id, time: t, sunDir: sm.sun, moonDir: sm.moon, weather: wx, next: wx, mix: 0, windDir: 0, slot: 'day', ...weatherLook(wx, R) } as EnvState, R.sky.moon ?? (R.sky.lockTime === undefined ? 1 : 0));
  const scr = (c: V3) => show(c, { exp: 1.1 * L.adapt, grade: R.sky.grade, day: 1 - U.uNight.value, sat: 0.1, con: 0.12 });
  const side = (y: number, az: number): V3 => { const h = Math.hypot(L.sun[0], L.sun[2]), a = (az * Math.PI) / 180, q = Math.sqrt(1 - y * y); return L.at([((L.sun[0] * Math.cos(a) - L.sun[2] * Math.sin(a)) / h) * q, y, ((L.sun[2] * Math.cos(a) + L.sun[0] * Math.sin(a)) / h) * q]); };
  return { L, scr, side };
};
describe('天色', () => {
  it.each(ids)('%s 正午天顶、天边离目标色 ΔE ≤ 12', (id) => {
    const lock = REGIONS[id].sky.lockTime, { scr, side } = run(id, lock ?? 12), p = REGIONS[id].pal;
    expect(dE(scr(side(0.9, 90)), hex(p.zenith))).toBeLessThan(12); expect(dE(scr(side(0.024, lock || id === 'aurora' || id === 'rustwater' || id === 'ember' ? 28 : 80)), hex(p.horizon))).toBeLessThan(12);
  });
  it.each(ids.filter((i) => REGIONS[i].sky.lockTime === undefined))('%s 一昼夜每十分钟的曝光、环境光都连续，阴影从不发黑', (id) => {
    let a0 = 0, l0 = 0; for (let t = 0; t < 24; t += 1 / 6) { const { L } = run(id, t), l = lum(L.amb) * L.adapt; if (t) { expect(Math.abs(L.adapt - a0)).toBeLessThan(0.55); expect(Math.max(l / l0, l0 / l)).toBeLessThan(1.4); } a0 = L.adapt; l0 = l; expect(l).toBeGreaterThan(0.1); }
  });
  it('正午灰卡与阴影在锚点附近，阴影偏蓝', () => {
    const { L, scr } = run('sunny', 12), S = U.uSunCol.value, k = L.disk[1] / Math.PI, card = scr([S.x, S.y, S.z].map((v, i) => 0.18 * (v * k + L.amb[i]!)) as V3), sh = scr(L.amb.map((v) => v * 0.18) as V3);
    expect(card[1]).toBeGreaterThan(112); expect(card[1]).toBeLessThan(148); expect(sh[1]).toBeGreaterThan(55); expect(sh[1]).toBeLessThan(85); expect(sh[2]).toBeGreaterThan(sh[0] + 12);
  });
});

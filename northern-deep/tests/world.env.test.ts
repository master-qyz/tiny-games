import { describe, expect, it } from 'vitest';
import { createEnv, HOUR, slotOf, sunMoon } from '../src/world/env';
import { REGION_LIST } from '../src/data/regions';
import type { EnvState, WeatherId } from '../src/core/types';
const run = (e: ReturnType<typeof createEnv>, sec: number, dt = 1 / 30, f?: (s: EnvState, t: number) => void) => { for (let t = 0; t < sec; t += dt) { e.tick(dt); f?.(e.s, t); } };
describe('天气与时间', () => {
  it('一天二十四分钟，跨零点加一天', () => { const e = createEnv('qingluo', 1); e.setTime(8); run(e, 24 * 60, 0.5); expect(e.day).toBe(2); expect(e.s.time).toBeCloseTo(8, 1); expect(HOUR * 24).toBe(1440); });
  it('越北太阳越低；正午在南，日出在东', () => {
    const noon = REGION_LIST.filter((r) => r.sky.lockTime === undefined).map((r) => sunMoon(r.id, 12, 1).sun);
    for (let i = 1; i < noon.length; i++) expect(noon[i]![1]).toBeLessThan(noon[i - 1]![1]);
    for (const s of noon) { expect(s[2]).toBeGreaterThan(0); expect(Math.hypot(...s)).toBeCloseTo(1, 5); }
    const rise = sunMoon('qingluo', 7, 1).sun; expect(rise[0]).toBeGreaterThan(0.8); expect(sunMoon('qingluo', 0, 1).sun[1]).toBeLessThan(-0.5);
    for (let d = 1; d < 12; d++) for (const r of REGION_LIST) expect(sunMoon(r.id, 23.5, d).moon[1], r.id + d).toBeGreaterThan(0.15); // 夜里总有月亮照着
  });
  it('锁定时刻的海域天色不动，钟照走', () => { const e = createEnv('liuli', 1), a = e.s.time; run(e, 600, 0.5); expect(e.s.time).toBe(a); expect(e.s.slot).toBe('night'); expect(e.s.clock).not.toBeCloseTo(a, 0); expect(e.s.sunDir[1]).toBeLessThan(-0.3); expect(createEnv('beiming').s.slot).toBe('night'); expect(createEnv('tianhai').s.slot).toBe('dusk'); });
  it('各量平滑，不跳变', () => {
    for (const r of REGION_LIST) {
      const e = createEnv(r, 7); let p = { ...e.s }; let worst = 0;
      run(e, 2400, 0.1, (s) => { for (const k of ['cloud', 'rain', 'snow', 'fog', 'lightning', 'ash'] as const) worst = Math.max(worst, Math.abs(s[k] - p[k]) / 0.1); worst = Math.max(worst, Math.abs(s.wind - p.wind) / 0.1 / 25); p = { ...s }; });
      expect(worst, r.id).toBeLessThan(0.12);
    }
  });
  it('过渡在 30~90 秒内；手动改天气也从当前样子接过去', () => {
    const e = createEnv('qianyu', 3); let start = -1; const lens: number[] = []; run(e, 6000, 0.25, (s, t) => { if (s.mix > 0 && start < 0) start = t; if (s.mix === 0 && start >= 0) { lens.push(t - start); start = -1; } });
    expect(lens.length).toBeGreaterThan(8); for (const l of lens) { expect(l).toBeGreaterThan(28); expect(l).toBeLessThan(92); }
    e.setWeather('rain', 40); run(e, 20); const mid = e.s.rain; e.setWeather('clear', 40); expect(e.s.rain).toBeCloseTo(mid, 2); run(e, 42); expect(e.s.weather).toBe('clear'); expect(e.s.rain).toBe(0);
  });
  it('长期占比贴近权重（极光只偏爱夜里，另算）', () => {
    for (const r of REGION_LIST) {
      const share: Partial<Record<WeatherId, number>> = {}; let tot = 0;
      for (let s = 1; s <= 6; s++) { const e = createEnv(r, s); run(e, 40000, 1, (st) => { const w = st.mix > 0.5 ? st.next : st.weather; share[w] = (share[w] ?? 0) + 1; tot++; }); }
      const W = r.weather.reduce((a, x) => a + x.w, 0); for (const x of r.weather) { const p = (share[x.id] ?? 0) / tot, q = x.w / W; expect(p, `${r.id} ${x.id} 应为 ${q.toFixed(2)}`).toBeGreaterThan(q * 0.45); if (!r.weather.some((y) => y.id === 'aurora')) expect(p, `${r.id} ${x.id}`).toBeLessThan(q * 1.6 + 0.04); }
    }
  });
  it('四小时内的预报说到做到，同一段反复问口径一致', () => {
    for (const r of REGION_LIST) for (let seed = 1; seed < 8; seed++) {
      const e = createEnv(r, seed); run(e, 200, 1); const f = e.forecast(12); expect(f.length).toBeGreaterThan(0); expect(e.forecast(12)).toEqual(f); expect(e.say().length).toBeGreaterThan(4);
      let t = 0; for (const x of f.filter((k) => k.at > 0 && k.at < 4)) { run(e, x.at * HOUR - t + 60, 1); t = x.at * HOUR + 60; const now = e.s.mix > 0.5 ? e.s.next : e.s.weather; expect(now, `${r.id}#${seed}`).toBe(x.id); }
    }
  });
  it('同一种子同一片天；过夜推进天气与日子', () => { const a = createEnv('leize', 5), b = createEnv('leize', 5); run(a, 1500, 0.1); run(b, 1500, 0.1); expect(a.s).toEqual(b.s); const d = a.day, h = a.skipTo(5.5); expect(h).toBeGreaterThan(0); expect(a.s.clock).toBeCloseTo(5.5, 3); expect(a.day).toBeGreaterThanOrEqual(d); expect(slotOf(a.s.clock!)).toBe('dawn'); });
  it('雷泽常有落雷，晴海没有；强制态可撤', () => { const n = (id: 'leize' | 'qingluo') => { const e = createEnv(id, 2); e.setWeather(id === 'leize' ? 'storm' : 'clear', 0); let k = 0; run(e, 120, 0.1, () => { for (const x of e.drain()) if (x.k === 'bolt') { k++; expect(x.delay).toBeCloseTo(x.dist / 340); } }); return k; }; expect(n('leize')).toBeGreaterThan(8); expect(n('qingluo')).toBe(0); const e = createEnv('qingluo'); e.force({ fog: 0.9 }); e.tick(0.1); expect(e.s.fog).toBe(0.9); e.force(null); expect(e.s.fog).toBeLessThan(0.9); });
});

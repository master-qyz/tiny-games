// 「一片海」的帧距管家：给一台假的显卡，看它收了什么、停在哪。清晰度的底线、系统锁帧时不瞎降、宽裕了要回得来，都在这儿守着。
import { beforeAll, describe, expect, it } from 'vitest';
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let Pace: Any, QUALITY: Any;
beforeAll(async () => { const g = globalThis as Any; g.document ??= { createElement: () => ({ getContext: () => null }) }; g.devicePixelRatio = 2; g.innerWidth ??= 1180; ({ Pace } = await import('../sea/pace')); ({ QUALITY } = await import('../src/render/shared')); });
interface Rig { hz?: number; gpu: (t: number) => number; cpu?: number; /** 系统每隔几次刷新才给一帧 */ sys?: number; look?: string }
const run = (r: Rig, secs = 90) => {
  let sig = false; const g = { fenceSync: () => ({}), flush() {}, SIGNALED: 3, getSyncParameter: () => (sig ? 3 : 0), deleteSync() {} }, e: Any = { q: QUALITY.mid, renderScale: 1, final: { bloom: 1 }, renderer: { domElement: { width: 1770, clientWidth: 1180 }, getContext: () => g }, setQuality(l: string) { this.q = QUALITY[l]; } }, p: Any = new Pace(e); if (r.look) p.choose(r.look, true);
  const V = 1000 / (r.hz ?? 60); let t = 0, last = 0, busy = 0, seed = 7, drawn = 0, low = 9, moves = 0, sign = ''; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gaps: number[] = [];
  while (t < secs * 1000) {
    t += V; if (r.sys) while (Math.round(t / V) % r.sys) t += V; while (t < busy - V * 0.9) t += V; const d = t - last + (rnd() - 0.5) * 1.2; last = t; sig = busy <= t;
    if (p.beat(Math.max(0.1, d))) { const cpu = r.cpu ?? 6; busy = Math.max(busy, t + cpu * 0.5) + r.gpu(t / 1000) * (p.cut < 1 ? 1 : 0.92) * (p.cut < 2 ? 1 : 0.9) * (p.cut < 3 ? 1 : 0.78) * (e.q.level === 'low' ? 0.7 : 1) * (0.94 + 0.12 * rnd()); if (cpu > V) t += Math.floor(cpu / V) * V; p.done(cpu); if (t > secs * 700) gaps.push(t - drawn); drawn = t; }
    low = Math.min(low, e.renderScale * e.q.pixelRatio * e.q.upscale); const s = p.cut + '/' + p.gear; if (s !== sign) { sign = s; moves++; } }
  gaps.shift(); const m = gaps.reduce((a, b) => a + b, 0) / gaps.length; return { fps: 1000 / m, sd: Math.sqrt(gaps.reduce((a, b) => a + (b - m) ** 2, 0) / gaps.length), low, cut: p.cut, gear: p.gear, moves, tier: e.q.level, stat: p.stat() };
};
describe('帧距管家', () => {
  it('跑得动就什么都不收，偶尔顿一下也不收', () => { for (const gpu of [() => 9, (t: number) => (t % 10 < 0.02 ? 90 : 9)]) { const r = run({ gpu }); expect(r.moves).toBe(1); expect(r.fps).toBeGreaterThan(59); expect(r.stat.gpu).toBe('software'); } });
  it('再慢也不糊：清晰度始终不低于每个网页像素 0.85 个真像素', () => { for (const g of [18, 24, 38, 60]) for (const look of [undefined, 'low', 'mid', 'high']) expect(run({ gpu: () => g, look }).low).toBeGreaterThan(0.85); });
  it('上不了 60 就稳稳跑 30：帧距几乎不抖，清晰度还回来', () => { const r = run({ gpu: () => 38 }); expect(r.fps).toBeCloseTo(30, 0); expect(r.sd).toBeLessThan(2); });
  it('处理器慢、系统锁 30：不怪显卡，一格不收', () => { for (const r of [run({ gpu: () => 6, cpu: 20 }), run({ gpu: () => 9, sys: 2 })]) { expect(r.cut).toBe(0); expect(r.fps).toBeCloseTo(30, 0); expect(r.sd).toBeLessThan(1); } });
  it('热过一阵又凉下来，自己加回去', () => { const r = run({ gpu: (t) => (t > 20 && t < 80 ? 24 : 10) }, 240); expect(r.cut).toBe(0); expect(r.gear).toBe(0); expect(r.fps).toBeGreaterThan(59); });
  it('一百二十赫兹的屏按 60 画', () => { expect(run({ hz: 120, gpu: () => 9 }).fps).toBeCloseTo(60, 0); });
});

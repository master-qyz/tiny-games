/** 特效预算与裁剪的规则：减什么、先减谁、什么绝不能减。画面本身的量由 tests/e2e/perf.mjs 的 fx 段看。 */
import { describe, expect, it } from 'vitest';
import { AutoRes } from '../src/client/render/engine';
import { hull8 } from '../src/client/render/fx/atlas';
import { Governor, rank, shareDecals, shareShells } from '../src/client/render/fx/budget';
import { G, mkCx } from '../src/client/render/fx/clarity';
import { Decals, DT, isWarn, type Decal } from '../src/client/render/fx/decals';
import type { Eff } from '../src/client/render/fx/kit';

const deco = (o: Partial<Decal> & { foe?: number; own?: number }): Decal => ({ type: DT.fire, a: 1, vis: 1, want: 1, rank: 0, hard: false, born: 0, ...o, cx: mkCx(o.foe as number ?? 0, o.own as unknown as number ?? 0) }) as Decal;
const eff = (own: number, t: number, sa: number, o: Partial<Eff> = {}, foe = 0): Eff => ({ t, sa, sv: 1, st: 1, hard: false, cx: mkCx(foe, own), ...o }) as Eff;

describe('占屏预算', () => {
  it('危险范围与敌方弹体永远画全，不占也不受限于总额', () => {
    const warn = deco({ type: DT.circle, hard: true, foe: 1 }), zone = deco({ hard: true, foe: 1 }), l = [warn, zone, ...Array.from({ length: 12 }, () => deco({ foe: 1 }))]; for (let i = 0; i < 60; i++) shareDecals([l], 0, 10 + i / 60, 1 / 60, 2, () => 1);
    expect([warn.vis, zone.vis]).toEqual([1, 1]); expect(l.slice(2).every(d => d.vis === 0)).toBe(true);
    const ball = eff(0, 1, 0, { hard: true }, 1), aura = eff(0, 1, 0, {}, 1); for (let i = 0; i < 60; i++) { ball.sa = aura.sa = 5; shareShells([aura, ball], 1, 0.1, 1 / 60); } expect(ball.sv).toBe(1); expect(aura.sv).toBe(0);
  });
  it('额度不够时先让队友的、旧的，自己刚放的留到最后', () => {
    const mine = deco({ born: 9 }), old = deco({ born: 0 }), ally = deco({ born: 9 }); mine.cx.own = old.cx.own = 2; ally.cx.own = 1; const l = [ally, old, mine]; for (let i = 0; i < 60; i++) shareDecals([l], 1, 10 + i / 60, 1 / 60, 2, () => 0.9);
    expect(mine.vis).toBe(1); expect(ally.vis).toBe(0); expect(rank(mkCx(0, 2), 0)).toBeGreaterThan(rank(mkCx(1), 0)); expect(rank(mkCx(1), 0)).toBeGreaterThan(rank(mkCx(0, 1), 0));
  });
  it('额度够时谁都不减；减与放都是渐变，不会一帧跳没', () => {
    const l = [deco({}), deco({}), deco({})]; shareDecals([l], 5, 10, 1 / 60, 2, () => 1); expect(l.every(d => d.vis === 1)).toBe(true); const e = [eff(2, 0.1, 3), eff(1, 2, 3)]; shareShells(e, 0, 3, 1 / 60); expect(e[0].sv).toBe(1); expect(e[1].sv).toBeGreaterThan(0.8); expect(e[1].sv).toBeLessThan(1);
    e[1].sa = 1; e[1].sv = 0; e[0].sa = 0; shareShells(e, 0, 3, 1 / 60); expect(e[1].sv).toBeGreaterThan(0); expect(e[1].sv).toBeLessThan(0.3);
  });
  it('贴花满员时先挤掉装饰，预警最后才动', () => {
    const c = { i: 0 } as never, d = new Decals(6, 4, () => 0); G.cx = mkCx(1); const w = [d.add(DT.circle, 0, 0, 0, 3, 3, 0, c), d.add(DT.cone, 0, 0, 0, 3, 3, 0, c), d.add(DT.line, 0, 0, 0, 1, 6, 0, c)], z = d.add(DT.lava, 0, 0, 0, 3, 3, 0, c); z.hard = true; expect(w.every(x => x.hard && isWarn(x.type))).toBe(true);
    for (let i = 0; i < 40; i++) d.add(DT.fire, i, 0, 0, 2, 2, 0, c); expect([...w, z].every(x => x.idx >= 0 && d.live[x.idx] === x)).toBe(true); expect(d.live.length).toBe(6); d.dispose();
  });
});

describe('负载调节', () => {
  const run = (g: Governor, fps: number, sec: number, busy = true) => { for (let t = 0; t < sec; t += 1 / fps) g.step(1 / fps, busy); };
  it('60 帧时不减；打斗中掉到 30 帧以下，两秒内减到底，期间不让分辨率跟着降', () => {
    const g = new Governor(); g.auto = true; run(g, 60, 5); expect(g.load).toBe(0); expect(g.spare).toBe(false); run(g, 25, 0.45); expect(g.load).toBeGreaterThan(0.2); expect(g.spare).toBe(true); run(g, 25, 1.5); expect(g.load).toBe(1); expect(g.spare).toBe(false); /* 减到底还慢：放行降分辨率 */
  });
  it('打完或帧率回来就慢慢放开；没有特效时掉帧不怪特效；切后台的长间隔不算', () => {
    const g = new Governor(); g.auto = true; run(g, 20, 3); run(g, 60, 2); expect(g.load).toBeGreaterThan(0.4); run(g, 60, 5); expect(g.load).toBe(0); run(g, 20, 3, false); expect(g.load).toBe(0); expect(g.spare).toBe(false); const h = new Governor(); h.auto = true; h.step(5, true); run(h, 60, 1); expect(h.load).toBe(0);
  });
});

describe('动态分辨率与特效负载配合', () => {
  /** 一台机器连打十分钟：每 100 秒里打 45 秒。scene/fx 为满分辨率满特效时场景与特效各要几毫秒，cpu 为主线程毫秒，hz 屏幕刷新率；帧间隔按整刷新周期取(双缓冲，最容易在两档之间来回跳) */
  const play = (o: { scene: number; fx: number; cpu?: number; hz?: number }, sec = 600) => {
    const a = new AutoRes(), g = new Governor(); g.auto = true; let t = 0, dir = 0, flip = 0, steps = 0, was = false, calm = 0, calmT = 0, slow = 0, warT = 0, load = 0, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, p = 1000 / (o.hz ?? 60);
    while (t < sec) {
      const war = t % 100 > 30 && t % 100 < 75; if (war !== was) { was = war; dir = 0; } const gpu = (o.scene + (war ? o.fx * (1 - 0.65 * g.load) * (0.7 + 0.6 * rnd()) : 0)) * a.scale ** 2 + 1.5, dt = Math.ceil(Math.max(gpu, o.cpu ?? 5) * (0.95 + 0.1 * rnd()) / p) * p / 1000, s = a.scale; t += dt;
      g.step(dt, war, a.futile); if (g.spare) a.skip(); else if (a.step(Math.min(0.1, dt), war)) { const d = Math.sign(a.scale - s); if (dir && d !== dir) flip++; dir = d; steps++; }
      if (war) { warT += dt; load += g.load * dt; if (dt > 1 / 40) slow += dt; } else { calmT += dt; calm += a.scale * dt; }
    }
    return { a, /** 同一场架里、或同一段平静里又降又升的次数 */ flip, steps, calm: calm / calmT, slow: slow / warT, load: load / warT };
  };
  it('跑得动的机器从头到尾不动分辨率、不减特效', () => { const r = play({ scene: 6, fx: 6 }); expect(r.steps).toBe(0); expect(r.load).toBe(0); });
  it('开打才吃紧的机器：一场架最多降一次、打完一步还原，不忽清忽糊', () => { const r = play({ scene: 12, fx: 14 }); expect(r.flip).toBe(0); expect(r.steps).toBeLessThanOrEqual(12); expect(r.calm).toBeGreaterThan(0.97); expect(r.slow).toBeLessThan(0.2); });
  it('平时也撑不住满分辨率的机器：试着升回去的间隔越拉越长', () => { for (const m of [{ scene: 17, fx: 14 }, { scene: 26, fx: 26 }, { scene: 45, fx: 40 }]) { const r = play(m); expect(r.flip).toBeLessThanOrEqual(3); expect(r.a.scale).toBeLessThan(1); } });
  it('降了也快不起来(屏幕只刷 30 帧、主线程吃紧)就恢复清晰，特效也只轻减', () => { for (const m of [{ scene: 6, fx: 6, hz: 30 }, { scene: 4, fx: 4, cpu: 32 }]) { const r = play(m); expect(r.calm).toBeGreaterThan(0.97); expect(r.load).toBeLessThan(0.4); expect(r.flip).toBeLessThanOrEqual(5); } });
});

describe('粒子贴图裁边', () => {
  const P = 64, inside = (h: Float32Array, x: number, y: number) => { let s = 0; for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, c = (h[j * 4] - h[i * 4]) * (y - h[i * 4 + 1]) - (h[j * 4 + 1] - h[i * 4 + 1]) * (x - h[i * 4]); if (Math.abs(c) > 1e-4) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
  const area = (h: Float32Array) => { let a = 0; for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; a += h[i * 4] * h[j * 4 + 1] - h[j * 4] * h[i * 4 + 1]; } return Math.abs(a / 2); };
  const shapes: Record<string, (x: number, y: number) => boolean> = { 圆: (x, y) => Math.hypot(x - 32, y - 32) < 26, 竖条: (x, y) => Math.abs(x - 32) < 5 && y > 4 && y < 60, 斜条: (x, y) => Math.abs(x - y) < 6, 偏角: (x, y) => x > 40 && y > 44 };
  it('八边形罩得住每个有色像素，且比整格省', () => { for (const [n, on] of Object.entries(shapes)) { const h = hull8(on, P), full = area(hull8(() => true, P)); let miss = 0; for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) if (on(x, y)) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!inside(h, (x + i) / P - 0.5, 0.5 - (y + j) / P)) miss++; expect(miss, n).toBe(0); expect(area(h) / full, n).toBeLessThan(0.86); } });
});

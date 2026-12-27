import { describe, expect, it } from 'vitest';
import { bearing, createSail, GEARS, hullR, shiftGear, turnTo, windMul } from '../src/world/sail';
import { freeboard, newRide, rideWaves } from '../src/world/ride';
import { buildNav, createAutopilot, seaPilot } from '../src/world/route';
import { createEnv } from '../src/world/env';
import { REGIONS } from '../src/data/regions';
import { SHIPS, SHIP_IDS } from '../src/data/ids';
import { Rng } from '../src/core/rng';
import { mockField } from './world.fixture';
const env = createEnv('sunny', 1); env.force({ wind: 0.1, windDir: 0 });
const open = { depthAt: () => 30, collide: () => null, env: env.s, radius: 1e6 };
const go = (s: ReturnType<typeof createSail>, sec: number, i: { throttle: number; steer: number; anchor?: boolean }, w: Parameters<typeof s.tick>[2] = open, f?: () => void) => { for (let k = 0; k < sec * 60; k++) { s.tick(1 / 60, i, w); f?.(); } };
describe('驾船', () => {
  it('档位一格一格走', () => { let t = 0; for (let i = 0; i < 5; i++) t = shiftGear(t, 1); expect(t).toBe(1); for (let i = 0; i < 9; i++) t = shiftGear(t, -1); expect(t).toBe(GEARS[0]); expect(shiftGear(t, 1)).toBe(0); });
  it('起步有惯性、松手还滑、抛锚急停；越快弯越大；大船更沉', () => {
    let last = 0; for (const id of SHIP_IDS) {
      const s = createSail(id); go(s, 1, { throttle: 1, steer: 0 }); expect(s.s.speed, id).toBeLessThan(SHIPS[id].speed * 0.45); go(s, 30, { throttle: 1, steer: 0 }); expect(s.s.speed).toBeCloseTo(SHIPS[id].speed, 0);
      let z = s.s.z; go(s, 2, { throttle: 0, steer: 0 }); expect(s.s.speed).toBeGreaterThan(SHIPS[id].speed * 0.5); go(s, 30, { throttle: 1, steer: 0 }); z = s.s.z; go(s, 4, { throttle: 0, steer: 0, anchor: true }); expect(s.s.speed).toBeLessThan(0.3); expect(z - s.s.z).toBeLessThan(15);
      go(s, 30, { throttle: 1, steer: 1 }); const fast = Math.abs(s.s.speed / s.s.rate!); expect(s.s.rate!, '右舵 yaw 减小').toBeLessThan(0); expect(s.s.heel!, '右转左倾').toBeGreaterThan(0); expect(s.s.drift, '甩向弯外').toBeLessThan(0);
      go(s, 30, { throttle: 0.3, steer: 1 }); expect(Math.abs(s.s.speed / s.s.rate!), id).toBeLessThan(fast * 0.6); if (id === 'skiff') last = fast; if (id === 'mainstage') expect(fast).toBeGreaterThan(last * 2);
    }
  });
  it('顺风快、逆风慢，但不过两成', () => { expect(windMul(0, 12, 0)).toBeGreaterThan(1.1); expect(windMul(0, 12, Math.PI)).toBeGreaterThan(0.8); expect(windMul(0, 12, Math.PI)).toBeLessThan(0.9); expect(windMul(1, 0.2, 0)).toBeCloseTo(1, 2); });
  it('冲上浅滩会搁浅、出声，但总能脱身', () => {
    const w = { ...open, depthAt: (_: number, z: number) => Math.max(0, (z + 100) * 0.12) }, s = createSail('roadie'); let bump = 0; go(s, 40, { throttle: 1, steer: 0 }, w, () => { bump = Math.max(bump, s.s.bump!); expect(w.depthAt(s.s.x, s.s.z)).toBeGreaterThan(0.2); });
    expect(s.s.aground).toBeGreaterThan(0.4); expect(bump).toBeGreaterThan(0); expect(s.s.hint).toMatch(/stuck/); go(s, 14, { throttle: -0.35, steer: 0 }, w); expect(s.s.aground).toBe(0);
    s.place(0, -96, 0); go(s, 40, { throttle: 0, steer: 0 }, w); expect(s.s.aground, '什么也不按也会被托下来').toBeLessThan(0.1);
  });
  it('撞礁弹开，不穿、不卡、不抖', () => {
    const rock = { x: 1.5, z: -60, r: 6 }, w = { ...open, collide: (x: number, z: number, r: number) => { const dx = x - rock.x, dz = z - rock.z, d = Math.hypot(dx, dz), m = rock.r + r; return d < m ? { x: (dx / (d || 1)) * (m - d), z: (dz / (d || 1)) * (m - d) } : null; } };
    for (const id of SHIP_IDS) { const s = createSail(id); let bump = 0; go(s, 40, { throttle: 1, steer: 0 }, w, () => { bump = Math.max(bump, s.s.bump!); expect(Math.hypot(s.s.x - rock.x, s.s.z - rock.z)).toBeGreaterThan(rock.r); }); expect(bump, id).toBeGreaterThan(1); expect(s.s.z, id + ' 应能自己擦过去').toBeLessThan(-70); }
  });
  it('边界柔性推回并给出方向', () => {
    for (const a of [0, 1, 2.5, 4]) { const s = createSail('skimmer'), w = { ...open, radius: 1800 }; s.place(-Math.sin(a) * 1600, -Math.cos(a) * 1600, a); let far = 0, hint = ''; go(s, 90, { throttle: 1, steer: 0 }, w, () => { far = Math.max(far, Math.hypot(s.s.x, s.s.z)); if (s.s.hint?.includes('Turn back ')) hint = s.s.hint; }); expect(far).toBeLessThan(1800 * 1.03); expect(hint).toMatch(/[.!] Turn back [a-z]+\.$/); expect(Math.hypot(s.s.x, s.s.z)).toBeLessThan(1790); }
    expect(turnTo(bearing(0, 0, 0, -10))).toContain(' north.'); expect(turnTo(bearing(0, 0, 10, 0))).toContain(' east.'); expect(turnTo(bearing(0, 0, -10, 10))).toContain(' southwest.');
  });
  it('帧率不同，航迹相近', () => { const a = createSail('sunrunner'), b = createSail('sunrunner'); for (let k = 0; k < 1200; k++) a.tick(1 / 120, { throttle: 1, steer: 0.4 }, open); for (let k = 0; k < 300; k++) b.tick(1 / 30, { throttle: 1, steer: 0.4 }, open); expect(Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z)).toBeLessThan(2); });
});
/** 四列涌浪加十四列风浪（振幅按列数折算，总能量不变） */
function sea(H: number, L: number, wind: number, seed: number) {
  const r = new Rng(seed), c: number[][] = []; for (let i = 0; i < 4; i++) { const k = 6.283 / (L * (0.7 + 0.25 * i)), a = (r.next() - 0.5) * 0.9; c.push([(H / 2) * [0.6, 0.45, 0.3, 0.25][i]!, k * Math.sin(a), k * Math.cos(a), Math.sqrt(9.8 * k), r.next() * 6]); }
  for (let i = 0; i < 14; i++) { const l = 2.5 * Math.pow(wind * 2.2, r.next()), k = 6.283 / l, a = (r.next() - 0.5) * 2.6; c.push([l * 0.0117 * Math.min(1, wind / 12), k * Math.sin(a), k * Math.cos(a), Math.sqrt(9.8 * k), r.next() * 6]); }
  return (t: number) => (x: number, z: number) => { let h = 0; for (const w of c) h += w[0]! * Math.sin(w[1]! * x + w[2]! * z - w[3]! * t + w[4]!); return h; };
}
describe('船随浪', () => {
  it('任何海况都不没顶、不腾空、不抽搐；巨浪会砸水，静海不会', () => {
    const slams: Record<string, number> = {};
    for (const [name, H, L, w] of [['镜海', 0.1, 120, 0.8], ['青螺', 0.35, 42, 5], ['雷泽', 5.2, 150, 19], ['雷泽风暴', 7, 120, 24]] as const) for (const id of SHIP_IDS) for (const dt of [1 / 60, 1 / 30]) {
      const d = SHIPS[id], s = sea(H, L, w, 3), st = newRide(); let n = 0, p1 = 0, p2 = 0, pp = 0; const acc: number[] = [], pit: number[] = [];
      for (let i = 0; i < 90 / dt; i++) { const t = i * dt, z = -t * d.speed * 0.7, h = s(t); rideWaves(h, 0, z, 0, d.len, d.beam, dt, st); expect(h(0, z) - st.y, `${name} ${id} 没顶`).toBeLessThan(freeboard(d.len)); expect(st.y - h(0, z), `${name} ${id} 腾空`).toBeLessThan(1.6 + d.len * 0.13); expect(Math.abs(st.pitch)).toBeLessThan(0.85); expect(Math.abs(st.roll)).toBeLessThan(0.62); if (st.slam! > 0) n++; if (i > 2) { acc.push(Math.abs(st.y - 2 * p1 + p2) / dt / dt); pit.push(Math.abs(st.pitch - pp)); } p2 = p1; p1 = st.y; pp = st.pitch; }
      acc.sort((a, b) => a - b); expect(acc[Math.floor(acc.length * 0.99)]!, `${name} ${id} 竖向加速`).toBeLessThan(75); expect(Math.max(...pit), `${name} ${id} 单帧俯仰`).toBeLessThan(dt * 5); if (dt < 0.02) slams[name] = (slams[name] ?? 0) + n;
    }
    expect(slams['镜海']).toBe(0); expect(slams['青螺']!).toBeLessThan(40); expect(slams['雷泽风暴']!).toBeGreaterThan(60);
  });
  it('方向：迎浪坡抬头，右侧水高则左舷沉；瞬移不甩', () => { const st = newRide(); for (let i = 0; i < 300; i++) rideWaves((_, z) => -z * 0.1, 0, 0, 0, 8, 2, 1 / 60, st); expect(st.pitch).toBeGreaterThan(0.07); const r = newRide(); for (let i = 0; i < 300; i++) rideWaves((x) => x * 0.1, 0, 0, 0, 8, 2, 1 / 60, r); expect(r.roll).toBeGreaterThan(0.05); rideWaves(() => 3, 900, 0, 0, 8, 2, 1 / 60, r); expect(r.y).toBeCloseTo(3); expect(r.vy).toBe(0); });
});
describe('自动航行', () => {
  it('绕开陆地，从任一钓点开到任一钓点', () => {
    for (const id of ['sunny', 'ember', 'voltage'] as const) {
      const r = REGIONS[id], f = mockField(r), nav = buildNav(f, { radius: r.radius, draft: 0.9 }), e = createEnv(r, 2);
      for (let i = 0; i < r.zones.length; i++) { const a = r.zones[i]!, b = r.zones[(i * 3 + 2) % r.zones.length]!; if (a === b) continue; const s = createSail('skimmer'), ap = createAutopilot(nav); s.place(a.x, a.z, i); const q = ap.goto(s.s, b.x, b.z); expect(q, a.name + b.name).toBeTruthy(); let T = 0; for (; T < 900 && ap.active; T += 1 / 30) { e.tick(1 / 30); s.tick(1 / 30, ap.drive(s.s, 1 / 30, s.vmax), { depthAt: f.depthAt, collide: () => null, env: e.s, radius: r.radius }); expect(f.heightAt(s.s.x, s.s.z)).toBeLessThan(0); } expect(ap.active, `${a.name}→${b.name}`).toBe(false); expect(Math.hypot(s.s.x - b.x, s.s.z - b.z)).toBeLessThan(45); }
    }
  });
  it('主循环用的那一份航线：九片海里任何两处钓点都到得了', () => {
    for (const r of Object.values(REGIONS)) for (const id of [SHIP_IDS[0]!, SHIP_IDS[SHIP_IDS.length - 1]!]) {
      const f = mockField(r), p = seaPilot(f, { radius: r.radius, draft: SHIPS[id].draft, hull: hullR(SHIPS[id]), near: () => [] }), s = createSail(id);
      for (const a of r.zones) for (const b of r.zones) if (a !== b) { s.place(a.x, a.z, 0); expect(p.goto(s.s, b.x, b.z, 26), `${r.name} ${id} ${a.name}→${b.name}`).toBeTruthy(); }
    }
  });
  it('背对着近处的目标起步：掉头的工夫不算到了', () => {
    const f = { region: 'sunny' as const, n: 2, x0: -900, z0: -900, size: 1800, h: new Float32Array(4).fill(-30), sdf: new Float32Array(4).fill(500), heightAt: () => -30, depthAt: () => 30 }, ap = createAutopilot(buildNav(f, { radius: 800, draft: 0.6 })), s = createSail('skiff'); s.place(0, 0, 0); ap.goto(s.s, 0, 57, 26);
    let t = 0, done = false; for (; t < 60 && !done; t += 1 / 30) { const d = ap.drive(s.s, 1 / 30, s.vmax); done = d.done; if (!done) s.tick(1 / 30, d, open); } expect(done).toBe(true); expect(Math.hypot(s.s.x, s.s.z - 57)).toBeLessThan(27);
  });
  it('看得见高度场里没有的礁石', () => {
    const f = { region: 'sunny' as const, n: 2, x0: -900, z0: -900, size: 1800, h: new Float32Array(4).fill(-30), sdf: new Float32Array(4).fill(500), heightAt: () => -30, depthAt: () => 30 }, rocks = [{ x: 1, z: -150, r: 7 }, { x: -9, z: -260, r: 6 }], nav = buildNav(f, { radius: 800 }), ap = createAutopilot(nav, (x, z, r) => rocks.filter((k) => Math.hypot(k.x - x, k.z - z) < r + k.r)), s = createSail('sunrunner');
    ap.goto(s.s, 0, -420); let min = 1e9; for (let k = 0; k < 6000 && ap.active; k++) { s.tick(1 / 60, ap.drive(s.s, 1 / 60, s.vmax), open); for (const q of rocks) min = Math.min(min, Math.hypot(q.x - s.s.x, q.z - s.s.z) - q.r); } expect(ap.active).toBe(false); expect(min).toBeGreaterThan(1);
  });
});

import { CJK, lint } from '../tools/textrules';
import { describe, expect, it } from 'vitest';
import { createLife, LIFE } from '../src/world/life';
import { createEnv } from '../src/world/env';
import { createSail } from '../src/world/sail';
import { buildNav, createAutopilot } from '../src/world/route';
import { blocked, createSeaPacer, fits, openFind, pickEncounter, resolve, type EncCtx } from '../src/world/encounter';
import { ENCOUNTERS, ENCOUNTER_MAP, TRINKETS } from '../src/data/encounters';
import { beaconOk, buildChart, contours, grayMap, sounding, toChart } from '../src/world/chart';
import { REGIONS, REGION_LIST } from '../src/data/regions';
import { SPECIES_MAP } from '../src/data/species';
import { BASE_STATS } from '../src/sim/fight/api';
import { Rng } from '../src/core/rng';
import type { LifeKind } from '../src/world/api';
import { mockField } from './world.fixture';
describe('海上活物', () => {
  it('每片海里跑三分钟，总有三五件值得看的；活物不上岸、不成堆', () => {
    const all: Partial<Record<LifeKind, number>> = {};
    for (const r of REGION_LIST) {
      const f = mockField(r), nav = buildNav(f, { radius: r.radius, draft: 0.9 }), win: number[] = []; let most = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const env = createEnv(r, seed), life = createLife(r, seed, { depthAt: f.depthAt }), s = createSail('sunrunner'), ap = createAutopilot(nav), rng = new Rng(seed), at: number[] = []; env.setTime(seed * 4.7); let z = r.zones[0]!; s.place(z.x, z.z, 0);
        for (let T = 0; T < 720; T += 1 / 12) {
          if (!ap.active) { z = rng.pick(r.zones.filter((k) => k !== z)); ap.goto(s.s, z.x, z.z); } env.tick(1 / 12); s.tick(1 / 12, ap.drive(s.s, 1 / 12, s.vmax), { depthAt: f.depthAt, collide: () => null, env: env.s, radius: r.radius }); life.tick(1 / 12, s.s, env.s); most = Math.max(most, life.ents.length);
          for (const e of life.drain()) { if (e.k === 'notice') { at.push(T); all[e.ent.kind] = (all[e.ent.kind] ?? 0) + 1; expect(e.text).toMatch(/^(Dead ahead|Ahead, on the left|Ahead, on the right|On your left|On your right|Behind you): .+[.!]$/); } }
          if (Math.round(T * 12) % 120 === 0) for (const e of life.ents) if (e.kind !== 'birds') expect(f.heightAt(e.x, e.z), `${r.name} ${e.kind}`).toBeLessThan(1);
        }
        for (let w = 0; w + 180 <= 720; w += 90) win.push(at.filter((t) => t >= w && t < w + 180).length);
      }
      win.sort((a, b) => a - b); const med = win[win.length >> 1]!; expect(med, r.name).toBeGreaterThanOrEqual(3); expect(med, r.name).toBeLessThanOrEqual(6); expect(win[Math.floor(win.length * 0.1)]!, r.name).toBeGreaterThanOrEqual(2); expect(most, r.name).toBeLessThanOrEqual(11);
    }
    for (const k of Object.keys(LIFE) as LifeKind[]) expect(all[k] ?? 0, k + ' 从没出现').toBeGreaterThan(0);
  });
  it('停船时安静得多', () => { const n = (v: number) => { const e = createEnv('sunny', 3), l = createLife('sunny', 3); let c = 0, z = 0; for (let T = 0; T < 900; T += 0.1) { e.tick(0.1); z -= v * 0.1; if (z < -1200) z = 1200; l.tick(0.1, { x: -800, z, speed: v }, e.s); for (const x of l.drain()) if (x.k === 'notice') c++; } return c; }; expect(n(0)).toBeLessThan(n(9) * 0.6); });
  it('鱼群加成随距离消失，开快船会惊散；鸟群底下必有鱼', () => {
    const l = createLife('sunny', 1), e = createEnv('sunny', 1); e.setTime(10); l.paused = true; const s = l.spawn('school', 100, 0, { sp: 'sardine', speed: 0 }); for (let i = 0; i < 80; i++) l.tick(0.1, { x: 0, z: 0, speed: 0 }, e.s);
    expect(l.boostAt(100, 0)['sardine']).toBeGreaterThan(4); expect(l.boostAt(300, 0)['sardine']).toBeUndefined(); const calm = l.boostAt(s.x, s.z)['sardine']!; for (let i = 0; i < 30; i++) l.tick(0.1, { x: s.x + 10, z: s.z, speed: 8 }, e.s); expect(l.boostAt(s.x, s.z)['sardine']!).toBeLessThan(calm * 0.6);
    let birds = 0; for (let seed = 1; seed < 30; seed++) { const k = createLife('sunny', seed); for (let i = 0; i < 1200; i++) k.tick(0.1, { x: 0, z: -i * 0.8, speed: 8 }, e.s); for (const b of k.ents) if (b.kind === 'birds' && b.t < b.dur - 12) { birds++; expect(k.ents.some((x) => x.kind === 'school' && x.sp === b.sp && Math.hypot(x.x - b.x, x.z - b.z) < 90)).toBe(true); } } expect(birds).toBeGreaterThan(3);
  });
  it('瓶子靠近才捞得到；龙卷往里卷；临时鱼汛会过期', () => {
    const l = createLife('voltage', 1), e = createEnv('voltage', 1); l.paused = true; const b = l.spawn('bottle', 60, 0); l.tick(0.1, { x: 0, z: 0, speed: 0 }, e.s); expect(l.prompt()).toBeNull(); expect(l.take(b.id)).toBeNull(); for (let i = 0; i < 5; i++) l.tick(0.1, { x: 55, z: 0, speed: 1 }, e.s); expect(l.prompt()?.id).toBe(b.id); expect(l.drain().some((x) => x.k === 'near')).toBe(true); expect(l.take(b.id)?.id).toBe(b.id); expect(l.ents.length).toBe(0);
    const w = l.spawn('waterspout', 0, 0, { speed: 0, dur: 200 }); for (let i = 0; i < 50; i++) l.tick(0.1, { x: 400, z: 0, speed: 0 }, e.s); const p = l.forceAt(w.x + 20, w.z); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(1.5); expect(p.x).toBeLessThan(0); expect(Math.hypot(...Object.values(l.forceAt(w.x + 200, w.z)))).toBe(0);
    l.addBoost({ x: 0, z: 0, r: 60, sec: 5, mul: { '*': 2 } }); expect(l.boostAt(0, 0)['*']).toBeCloseTo(2); for (let i = 0; i < 60; i++) l.tick(0.1, { x: 400, z: 0, speed: 0 }, e.s); expect(l.boostAt(0, 0)['*']).toBeUndefined();
  });
  it('海市要慢慢靠；赶着去它就退', () => { const run = (v: number) => { const e = createEnv('stacks', 1); e.setWeather('mist', 0); e.tick(0.1); const l = createLife('stacks', 1); l.paused = true; const m = l.spawn('mirage', 0, -180, { dur: 400 }); let z = 0; for (let i = 0; i < 1600; i++) { if (Math.hypot(m.x, m.z - z) > 16) z -= v * 0.1; e.tick(0.1); e.setWeather('mist', 0); l.tick(0.1, { x: 0, z, speed: v }, e.s); if (l.prompt()) return true; } return false; }; expect(run(2.2)).toBe(true); expect(run(9)).toBe(false); });
});
const ctx = (o: Partial<EncCtx> = {}): EncCtx => ({ region: REGIONS.sunny, env: createEnv('sunny').s, flags: {}, lv: 10, day: 10, ...o });
describe('奇遇', () => {
  it('四十条以上，引用都查得到，前因都有出处', () => {
    expect(ENCOUNTERS.length).toBeGreaterThanOrEqual(40); expect(ENCOUNTER_MAP.size).toBe(ENCOUNTERS.length); const gives = new Set(ENCOUNTERS.flatMap((e) => e.choices.flatMap((c) => c.outs.flatMap((o) => Object.keys(o.fx?.flags ?? {})))));
    for (const e of ENCOUNTERS) {
      expect(e.text.length, e.id).toBeGreaterThan(0); expect(e.choices.length, e.id).toBeGreaterThan(0); expect(e.choices.length).toBeLessThanOrEqual(3); for (const n of e.need ?? []) expect(gives.has(n.flag), `${e.id} 等的 ${n.flag} 没人给`).toBe(true); for (const r of [...(e.regions ?? []), ...(e.not ?? [])]) expect(REGIONS[r]).toBeTruthy(); if (e.weathers) expect(e.weathers.some((w) => (e.regions ? e.regions.map((r) => REGIONS[r]) : REGION_LIST).some((r) => r.weather.some((x) => x.id === w))), e.id).toBe(true);
      if (e.on !== 'sea') expect(LIFE[e.on].touch, `${e.id} 的触发物不可互动`).toBeTruthy(); if (e.inner) expect(ENCOUNTERS.some((x) => x.choices.some((c) => c.outs.some((o) => o.fx?.next === e.id)))).toBe(true);
      for (const c of e.choices) { expect(c.outs.length).toBeGreaterThan(0); for (const o of c.outs) { if (o.fx?.next) expect(ENCOUNTER_MAP.has(o.fx.next)).toBe(true); if ((o.fx?.coin ?? 0) < 0) expect(c.need?.coin ?? 0, `${e.id} 花钱要先看钱袋`).toBeGreaterThanOrEqual(-o.fx!.coin!); for (const k in o.fx?.buff?.mods) expect(k in BASE_STATS, `${e.id} buff ${k}`).toBe(true); for (const k in o.fx?.boost?.mul) expect(k === '*' || ['silver', 'reef', 'hunter', 'bill', 'eel', 'ray', 'bottom', 'shell', 'ink', 'jelly', 'abyss', 'whale', 'ancient', 'spirit'].includes(k)).toBe(true); } }
    }
  });
  it('负屿走了，就没人再要搭船去负屿，灯塔也照不到负屿渡', () => {
    const meet = (flags: Record<string, number>) => { const rng = new Rng(5); let k = 0; for (let i = 0; i < 1500; i++) if (pickEncounter('sea', ctx({ region: REGIONS.stacks, env: createEnv('stacks', 1).s, lv: 20, flags }), rng)?.id === 'e_granny') k++; return k; }; expect(meet({})).toBeGreaterThan(0); expect(meet({ giant_mossback: 1 })).toBe(0); for (const e of ENCOUNTERS) if (e.until) expect(REGION_LIST.some((r) => r.islands.some((i) => i.hiddenIf === e.until)), e.id).toBe(true);
    const s = (giant_mossback: number) => ({ region: 'ember' as const, unlocked: ['sunny', 'stacks', 'ember'] as const as never, flags: { 'dock:mossback_isle': 1, 'dock:treetop': 1, giant_mossback } }); expect(beaconOk(3, s(0), 'stacks', 'mossback_isle')).toBe(true); expect(beaconOk(3, s(1), 'stacks', 'mossback_isle')).toBe(false); expect(beaconOk(3, s(1), 'stacks', 'treetop')).toBe(true);
  });
  it('文案干净：无中文、过文案检查、不超长', () => { const all = [...ENCOUNTERS.flatMap((e) => [e.title, ...e.text, ...e.choices.flatMap((c) => [c.text, ...c.outs.map((o) => o.text)])]), ...TRINKETS.bottle.map((o) => o.text), ...TRINKETS.crate.map((o) => o.text)]; for (const k of all) { expect(k).not.toMatch(CJK); expect(k.length, k).toBeLessThanOrEqual(230); expect(lint({ k, p: 'encounters.text', at: '' }).filter((x) => x.rule !== 'long').map((x) => `${k} → ${x.why}`)).toEqual([]); } expect(new Set(all.filter((t) => t.length > 12)).size).toBe(all.filter((t) => t.length > 12).length); });
  it('连锁按日子接上；只来一次的不重来；每段都真能遇到', () => {
    const c = ctx({ lv: 60 }), rng = new Rng(3), hit = new Set<string>(), kinds = [...new Set(ENCOUNTERS.map((e) => e.on))]; let first = 0;
    for (let i = 0; i < 9000 && hit.size < ENCOUNTERS.length; i++) {
      c.day = 1 + Math.floor(i / 4); c.region = REGION_LIST[i % REGION_LIST.length]!; const e = createEnv(c.region, (i % 5) + 1); e.setWeather(rng.pick(c.region.weather).id, 0); e.setTime(rng.range(0, 24)); c.env = e.s; const x = pickEncounter(kinds[i % kinds.length]!, c, rng); if (!x) continue; if (x.once) expect(hit.has(x.id), x.id).toBe(false); hit.add(x.id);
      let r = resolve(x, rng.int(0, x.choices.length - 1), c, rng); Object.assign(c.flags, r.flags); while (r.next) { hit.add(r.next.id); r = resolve(r.next, 0, c, rng); Object.assign(c.flags, r.flags); } if (x.id === 'b_dear') first = c.day; if (x.id === 'b_dear2') expect(c.day - first).toBeGreaterThanOrEqual(2);
    }
    const missing = ENCOUNTERS.filter((e) => !hit.has(e.id)).map((e) => e.id); expect(missing.length, missing.join()).toBeLessThanOrEqual(6); // 分支互斥的后续允许缺几段
  });
  it('报酬折成实数：后期更多；秘境会标到图上；打起来的鱼合规', () => {
    const rng = new Rng(1), e = ENCOUNTER_MAP.get('c_tools')!, a = resolve(e, 0, ctx({ lv: 3 }), rng), b = resolve(e, 0, ctx({ lv: 40 }), rng); expect(b.xp).toBeGreaterThan(a.xp * 5); expect(a.mats.wood).toBe(6); expect(a.flags['enc:c_tools']).toBe(11); expect(fits(e, ctx({ flags: a.flags }))).toBe(false);
    const z = resolve(ENCOUNTER_MAP.get('b_chess3')!, 0, ctx(), rng); expect(z.reveal).toBe('q7'); expect(resolve(ENCOUNTER_MAP.get('b_chess3')!, 0, ctx({ flags: z.flags }), rng).reveal).toBeNull(); for (let i = 0; i < 30; i++) { const f = resolve(ENCOUNTER_MAP.get('c_drum')!, 1, ctx(), new Rng(i + 1)).fight!; expect(SPECIES_MAP.get(f.sp)!.regions).toContain('sunny'); expect(f.tier).toBeLessThanOrEqual(7); expect(f.mood).toBe('lie'); }
    const star = resolve(ENCOUNTER_MAP.get('s_iron')!, 0, ctx({ region: REGIONS.neon }), rng); expect(star.mats['core:neon']).toBe(2); const pay = ENCOUNTER_MAP.get('m_cake')!; expect(blocked(pay.choices[0]!, { coin: 0, lv: 10, flags: {}, mats: {} })).toMatch(/^Costs \d+ Clams$/); expect(blocked(pay.choices[0]!, { coin: 1e6, lv: 10, flags: {}, mats: {} })).toBeNull(); expect(resolve(pay, 0, ctx(), rng).coin).toBeLessThan(0);
  });
  it('开瓶开箱六成奇遇，寻常东西不连着重样；行船节拍四到七分钟', () => { const c = ctx(), rng = new Rng(2); let enc = 0, last = -1; for (let i = 0; i < 400; i++) { const r = openFind('crate', c, rng); if ('enc' in r) enc++; else { expect(r.out.flags['trinket:crate']).not.toBe(last); last = r.out.flags['trinket:crate']!; Object.assign(c.flags, r.out.flags); expect(r.out.text.length).toBeGreaterThan(4); } } expect(enc / 400).toBeGreaterThan(0.5); expect(enc / 400).toBeLessThan(0.7); const p = createSeaPacer(1); const t: number[] = []; for (let T = 0; T < 7200; T++) if (p.tick(1, true)) t.push(T); expect(t.length).toBeGreaterThan(15); expect(t.length).toBeLessThan(32); expect(p.tick(1e6, false)).toBe(false); });
});
describe('海图', () => {
  const r = REGIONS.sunny, f = mockField(r);
  it('岸线闭合，圈住每座岛；等深线不出图', () => {
    const c = buildChart(f, r); expect(c.coast.length).toBe(r.islands.length); const inside = (p: Float32Array, x: number, z: number) => { let k = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) k = !k; return k; };
    for (const d of r.islands) expect(c.coast.filter((k) => inside(k.pts, d.x, d.z)).length, d.name).toBe(1); for (const k of c.coast) expect(k.closed).toBe(true); expect(c.coast.reduce((a, k) => a + k.pts.length / 2, 0)).toBeLessThan(900); expect(c.harbors.length).toBe(2); expect(toChart(c, 0, 0)[0]).toBeCloseTo(0.5, 5); expect(c.depth.length).toBeGreaterThan(0);
    for (const k of c.coast) for (let i = 0; i < k.pts.length; i += 2) expect(Math.abs(f.heightAt(k.pts[i]!, k.pts[i + 1]!))).toBeLessThan(6);
  });
  it('灰度图：海在 120 以下、陆在以上；剖面取得到', () => { const n = 64, g = grayMap(f, n), at = (x: number, z: number) => g[Math.floor(((z - f.z0) / f.size) * n) * n + Math.floor(((x - f.x0) / f.size) * n)]!; expect(at(0, 340)).toBeGreaterThanOrEqual(120); expect(at(0, -300)).toBeLessThan(120); expect(at(900, -620)).toBeLessThan(at(0, -300)); expect(sounding(f, 0, 0, 0).length).toBe(48); expect(contours(f, [9999])).toEqual([]); });
});

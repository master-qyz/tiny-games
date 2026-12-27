/**
 * 特效陈列页：页内直接运行本地模拟，任意灵兽 × 任意部位施放，画面与实机同源。
 * 参数：w 世界；q 画质；n 玩家数(多人同屏放技)；t 时间；man=1 手动步进(供截图脚本)；sp/slot 初始选择；dist,yaw,pitch 镜头；ents=0 不渲染实体模型。
 * 脚本接口 window.lab：equip cast attack brawl follow ai ult reaction special tele status capture ev run render cam reset sheet。
 */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { lab } from '../tests/lab';
import { svc } from '../src/sim/services';
import { uc } from '../src/sim/combat/state';
import { applyStatus } from '../src/sim/combat/status';
import { beastsSystem } from '../src/sim/systems/beasts';
import { aiSystem } from '../src/sim/systems/ai';
import { addHate, provoke } from '../src/sim/systems/ai/threat';
import { SPECIES, REACTIONS, getSpecies } from '../src/shared/data';
import { Store } from '../src/client/state';
import { settings } from '../src/client/settings';
import { createEngine } from '../src/client/render/engine';
import { createWorldView } from '../src/client/render/world';
import { createEntityView } from '../src/client/render/entities';
import { createFx } from '../src/client/render/fx';
import type { Ctx } from '../src/client/contract';
import type { FxEvent, SMsg } from '../src/shared/protocol';
import type { ActiveSlot, Element, FxShape, SkillKey, SpecialId, StatusId } from '../src/shared/types';
import type { BeastEnt } from '../src/sim/ents';
const P = new URLSearchParams(location.search), num = (k: string, d: number) => (P.has(k) ? +P.get(k)! : d), $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const errs: string[] = [], ce = console.error; console.error = (...a) => { errs.push(a.map(x => (x instanceof Error ? x.stack ?? x.message : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ').slice(0, 1200)); ce(...a); }; addEventListener('error', e => errs.push(e.message));
settings.quality.value = (P.get('q') ?? 'mid') as 'low' | 'mid' | 'high'; settings.dmgNum.value = true;
const store = new Store(), man = P.has('man'); let T = 0; store.now = () => T; const ctx = { store, settings, fps: 60, send() {}, ui: { toast() {} }, audio: {}, ctl: { yaw: 0, pitch: 0, dist: 8, focus: { ent: undefined }, building: null, hud: { mode: signal(''), target: signal(0), odds: signal(null) } } } as unknown as { -readonly [K in keyof Ctx]: Ctx[K] };
const engine = createEngine(ctx, $('gl')); engine.autoRes = false; engine.setQuality(settings.quality.value); ctx.engine = engine; const world = createWorldView(ctx); ctx.world = world; const fx = createFx(ctx); ctx.fx = fx; const ents = createEntityView(ctx); ctx.ents = ents;
store.on('world', w => { ents.clear(); fx.clear(); world.load(w); }); const log: Record<string, number> = {}; store.on('fx', e => { log[e.f] = (log[e.f] ?? 0) + 1; fx.event(e); });
const L = lab(num('n', 1), num('seed', 42)), conn = L.b.conns[0]; store.recv(conn.msgs); conn.msgs = []; conn.send = m => store.recv(m as SMsg[]); L.b.run(0.3);
const gy = (x: number, z: number) => L.w.terrain.height(x, z), F = new THREE.Vector3(L.x, gy(L.x, L.z), L.z); let yaw = num('yaw', 0.55), pitch = num('pitch', 0.32), dist = num('dist', 11), fz = 2.4, fh = 1.1, simAcc = 0; store.time.value = num('t', 0.4);
addEventListener('resize', () => engine.resize());
let follow = false; const place = () => { const c = Math.cos(pitch), cam = engine.camera; if (follow) F.set(L.p.x, L.p.y + fh, L.p.z); else F.set(L.x, gy(L.x, L.z + fz) + fh, L.z + fz); cam.position.set(F.x - Math.sin(yaw) * c * dist, F.y + Math.sin(pitch) * dist, F.z - Math.cos(yaw) * c * dist); cam.position.y = Math.max(cam.position.y, gy(cam.position.x, cam.position.z) + 0.4); cam.lookAt(F); cam.updateMatrixWorld(); };
const frame = (dt: number, draw = true) => { T += dt; engine.time.value += dt; simAcc += dt; while (simAcc >= 0.05) { simAcc -= 0.05; L.b.game.tick(); } store.interpolate(dt); const p = L.p; store.me.x = p.x; store.me.y = p.y; store.me.z = p.z; store.me.rot = p.rot; place(); store.time.value = num('t', 0.4); if (draw || !man) world.update(dt, F); ents.update(dt); fx.update(dt); if (draw) engine.render(draw && man ? 0.0001 : dt); };
const clearSim = () => { L.clear(); for (const p of L.ps) { const i = L.ps.indexOf(p), a = i * 2.4; if (i) { p.x = L.x + Math.sin(a) * 3.4; p.z = L.z + Math.cos(a) * 3.4 + 1; p.y = gy(p.x, p.z); } resetP(p); } L.w.weather = 'clear'; }, resetP = (p: typeof L.p) => { Object.assign(p, { statuses: [], buffs: [], gauges: {}, shield: 0, cds: {}, ramp: {}, ultOn: undefined, downed: undefined, stamina: 100, vx: 0, vy: 0, vz: 0, rot: 0 }); const s = uc(p); s.busy = 0; s.queue = undefined; s.absorb = undefined; s.icd.clear(); p.save.jade = 500; svc.refreshStats(p); p.sp = 999; p.hp = p.stats.maxHp; L.w.reindex(p); };
const lb = {
  L, store, fx, engine, world, ents, errs, log, THREE, svc, species: SPECIES.filter(s => s.id !== 'dummy').map(s => ({ id: s.id, name: s.name, el: s.element, atk: s.attacks.map(a => a.id), forms: Object.fromEntries((['weapon', 'wing', 'relic', 'armor'] as ActiveSlot[]).map(k => [k, s.forms[k].skill.name])), ult: s.ult.name })), reactions: REACTIONS.map(r => r.id),
  reset() { clearSim(); fx.clear(); L.b.run(0.1); }, cam(y: number, p: number, d: number, z = 2.4, h = 1.1) { yaw = y; pitch = p; dist = d; fz = z; fh = h; },
  foes(n = 3, d = 4.2) { const l: BeastEnt[] = []; for (let i = 0; i < n; i++) l.push(L.dummy((i - (n - 1) / 2) * 2.2, d + (i === 1 ? 0.8 : 0))); return l; },
  follow(on: boolean) { follow = on; },
  /** 满配混战：敌人围一圈，所有玩家轮流放四技；tick(i) 供脚本取景 */
  brawl(rounds = 6, foes = 4, tick?: (i: number, key: string) => void) { const sets: Record<string, string>[] = [{ weapon: 'leafox', wing: 'galehawk', relic: 'voltel', armor: 'pebblehog', r1: 'cindercub', r2: 'frostowl', r3: 'jadeserpent', r4: 'windkoi', core: 'phoenixling', f1: 'yetimp', f2: 'sandviper' }, { weapon: 'cindercub', wing: 'phoenixling', relic: 'frostowl', armor: 'sandviper', r1: 'leafox', r2: 'voltel', core: 'magmadon' }, { weapon: 'frostowl', wing: 'windkoi', relic: 'jadeserpent', armor: 'yetimp', r1: 'voltel', r2: 'phoenixling', core: 'galehawk' }]; lb.reset(); for (let i = 0; i < foes; i++) { const a = -0.8 + i * 1.9; L.dummy(Math.sin(a) * (2.4 + (i % 3)), 4 + Math.cos(a) * (1.4 + (i % 2)), { hp: 5e5, stats: { maxHp: 5e5, atk: 20, def: 10, spi: 20, mods: {} } }); } L.ps.forEach((p, i) => lb.equip(sets[i % 3], 0, p)); const seq = ['weapon', 'relic', 'armor', 'weapon', 'wing', 'relic'] as SkillKey[]; for (let i = 0; i < rounds; i++) { const key = seq[i % 6]; for (const p of L.ps) { p.hp = p.stats.maxHp; lb.cast(key, 4.6, p); } lb.run(0.18); lb.attack(); lb.run(0.18); tick?.(i, key); lb.run(0.15); } },
  equip(l: Record<string, string>, mastery = 0, p = L.p) { const pre: Record<string, string> = {}; p.save.lv = 60; p.save.beasts = []; for (const k in l) { const i = svc.newInst(l[k], 20, { mastery, bond: 60, shiny: false }); p.save.beasts.push(i); pre[k] = i.uid; } p.save.presets[p.save.preset] = pre; svc.recompile(p); },
  tgt() { return [...L.w.ents.values()].filter(e => e.kind === 'beast' && e.sp === 'dummy')[1] as BeastEnt | undefined ?? [...L.w.ents.values()].find(e => e.kind === 'beast'); },
  cast(key: SkillKey, at = 4.6, p = L.p) { const t = lb.tgt(); p.sp = 999; p.cds = {}; if (key === 'ult') p.ult = 100; uc(p).busy = 0; return svc.castSkill(L.w, p, key, { x: p.x, y: gy(p.x, p.z + at) + 0.6, z: p.z + at, rot: 0, pitch: 0, target: t?.id }); },
  attack() { const p = L.p, t = lb.tgt(); svc.basicAttack(L.w, p, { x: p.x, y: gy(p.x, p.z + 4) + 0.6, z: p.z + 4, rot: 0, pitch: 0, target: t?.id }); },
  /** 敌方灵兽施放：先预警再出招 */
  ai(id: string, i: number, d = 6, tele = 0) { const sp = getSpecies(id)!, a = sp.attacks[i], p = L.p, m = svc.spawnBeast(L.w, id, 10, L.x, L.z + d, { shiny: false })!; m.rot = Math.PI; L.w.reindex(m); const go = () => svc.castOps(L.w, m, a.ops, svc.makeCtx(m, a.element ?? sp.element, { key: 'ai', ax: p.x, ay: p.y, az: p.z, target: p.id, rot: Math.PI })); if (tele) { fx.event({ f: 'cast', src: m.id, key: 'attack', anim: 'cast', dur: tele, name: a.name } as FxEvent); lb.run(tele); } go(); return m; },
  ops(ops: Parameters<typeof L.cast>[0], el: Element = 'fire') { L.cast(ops, { element: el }); }, special(id: SpecialId, el: Element = 'light', o: object = {}) { L.cast([{ op: 'special', id, ...o } as never], { element: el, ax: L.x, az: L.z + 3.4 }); },
  nova(shape: FxShape, el: Element, r = 3.4, foe = false) { lb.ev({ f: 'op', op: 'nova', src: foe ? lb.tgt()?.id ?? 0 : L.p.id, x: L.x, y: gy(L.x, L.z + 3), z: L.z + 3, rot: 0, el, shape, p: { radius: r } }); }, zone(shape: FxShape, el: Element, r = 3.4, dur = 4, p = {}) { lb.ev({ f: 'op', op: 'zone', id: (Math.random() * 1e9) | 0, src: L.p.id, x: L.x, y: gy(L.x, L.z + 3), z: L.z + 3, rot: 0, el, shape, p: { radius: r, dur, tick: 0.5, ...p } }); },
  ev(e: FxEvent) { fx.event(e); }, reaction(r: string, x = 0, z = 3) { lb.ev({ f: 'reaction', r, x: L.x + x, y: gy(L.x + x, L.z + z), z: L.z + z, radius: 3 }); },
  status(l: [StatusId, number][], au: Element[] = [], shield = 0, e: BeastEnt | typeof L.p = lb.tgt() ?? L.p) { for (const [id, n] of l) for (let i = 0; i < n; i++) applyStatus(L.w, e as never, { id, dur: 30 }, null); for (const a of au) e.gauges[a] = 2; if (shield) e.shield = shield; },
  run(t: number, step = 1 / 30) { for (let s = 0; s < t - 1e-6; s += step) frame(Math.min(step, t - s), false); }, render() { frame(1e-4, true); },
  /** 压力场景：foes 围着玩家真打(走 AI、有预警)，玩家轮流放四技、普攻与真身，两只随行助战。返回推进函数，每次走一步 dt */
  stress(foes = ['sandviper', 'frostowl', 'phoenixling', 'voltel', 'windkoi', 'lanternfungus', 'furnagolem', 'mirrorwraith'], lv = 38, ult = true) {
    lb.reset(); const sys = L.b.game.systems; for (const s of [beastsSystem, aiSystem]) if (!sys.includes(s)) sys.unshift(s); lb.equip({ weapon: 'leafox', wing: 'galehawk', relic: 'voltel', armor: 'pebblehog', r1: 'cindercub', r2: 'frostowl', r3: 'inkoct', r4: 'windkoi', core: 'phoenixling', f1: 'yetimp', f2: 'sandviper' }); yaw = 0; pitch = 0.32; dist = 6.2; follow = true; fh = 1.5;
    const p = L.p, l = foes.map((id, i) => { const a = (i + 0.5) / foes.length * Math.PI * 2, d = 5 + (i % 3) * 1.6, e = svc.spawnBeast(L.w, id, lv, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, { shiny: false }); e.hp = e.stats.maxHp = 1e7; e.base.maxHp = 1e7; addHate(e, p, 1e4); provoke(L.w, e); return e; }), seq = ['weapon', 'relic', 'attack', 'armor', 'attack', 'wing', 'attack'] as const; let t = 0, next = 0.5, k = 0;
    return (dt: number, draw = false) => { t += dt; if (t > next) { next += 0.45; p.hp = p.stats.maxHp; const f = l[(k >> 2) % l.length], at = { x: f.x, y: f.y + 0.6, z: f.z, rot: Math.atan2(f.x - p.x, f.z - p.z), pitch: 0, target: f.id }; yaw += Math.atan2(Math.sin(at.rot - yaw), Math.cos(at.rot - yaw)) * 0.3; const s = seq[k++ % seq.length]; p.rot = at.rot; p.sp = 999; p.cds = {}; p.downed = undefined; uc(p).busy = 0; if (s === 'attack') svc.basicAttack(L.w, p, at); else svc.castSkill(L.w, p, s, at); if (ult && k === 20) { p.ult = 100; svc.castSkill(L.w, p, 'ult', at); } } p.hp = p.stats.maxHp; frame(dt, draw); };
  },
  stats() { const i = engine.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, parts: fx.kit.p.alive, dec: fx.kit.d.live.length, eff: fx.kit.effs.length, errs: errs.length }; },
};
/** 拼图：每格运行 setup 后在若干时刻取景 */
const sheet = $<HTMLCanvasElement>('sheet'), g2 = sheet.getContext('2d')!;
const grid = { cols: 4, w: 320, h: 180, i: 0 };
Object.assign(lb, { sheet(cols: number, rows: number, w = 320) { grid.w = w; grid.h = Math.round(w * 0.5625); grid.cols = cols; grid.i = 0; sheet.width = cols * grid.w; sheet.height = rows * grid.h; sheet.style.width = sheet.width + 'px'; sheet.style.height = sheet.height + 'px'; sheet.style.display = 'block'; g2.fillStyle = '#0d1a1c'; g2.fillRect(0, 0, 9999, 9999); }, snap(label: string) { frame(1e-4, true); const x = (grid.i % grid.cols) * grid.w, y = Math.floor(grid.i / grid.cols) * grid.h; grid.i++; g2.drawImage(engine.renderer.domElement, x, y, grid.w, grid.h); g2.font = '600 12px system-ui,"WenQuanYi Zen Hei"'; g2.strokeStyle = '#000c'; g2.lineWidth = 3; g2.strokeText(label, x + 5, y + 14); g2.fillStyle = '#fff'; g2.fillText(label, x + 5, y + 14); } });
(window as unknown as { lab: typeof lb }).lab = lb;
if (man) { document.body.classList.add('shot'); for (let i = 0; i < 40; i++) { world.update(0.1, F); if (i % 4 === 0) { place(); engine.render(0.25); } } engine.veil(false, true); frame(0.02); (window as unknown as { __ready: boolean }).__ready = true; }
else {
  const bar = $('bar'), sel = (o: [string, string][], v: string, f: (v: string) => void) => { const s = document.createElement('select'); for (const [k, n] of o) s.add(new Option(n, k, false, k === v)); s.onchange = () => f(s.value); bar.append(s); return s; }, btn = (n: string, f: () => void) => { const b = document.createElement('button'); b.textContent = n; b.onclick = f; bar.append(b); return b; }, head = (n: string) => { const b = document.createElement('b'); b.textContent = n; bar.append(b); };
  let sp = P.get('sp') ?? lb.species[0].id; const act = document.createElement('span'); act.style.display = 'contents'; const scene = () => { lb.reset(); lb.foes(); };
  const fill = () => { act.innerHTML = ''; const s = lb.species.find(q => q.id === sp)!, add = (n: string, f: () => void) => { const b = btn(n, f); act.append(b); }; for (const [k, n] of Object.entries(s.forms)) add(n, () => { scene(); lb.equip({ [k]: sp }); lb.cast(k as SkillKey); }); add(s.ult.startsWith('真身') ? s.ult : '真身·' + s.ult, () => { scene(); lb.equip({ core: sp, weapon: sp }); lb.cast('ult'); }); add('普攻', () => { scene(); lb.equip({ weapon: sp }); let n = 0; const t = setInterval(() => { lb.attack(); if (++n > 24) clearInterval(t); }, 90); }); s.atk.forEach((a, i) => add('敌·' + (getSpecies(sp)!.attacks[i].name ?? a), () => { lb.reset(); lb.ai(sp, i); })); };
  sel(lb.species.map(s => [s.id, s.name]), sp, v => { sp = v; fill(); }); sel([['low', '低'], ['mid', '中'], ['high', '高']], settings.quality.value, v => { settings.quality.value = v as 'mid'; engine.setQuality(v as 'mid'); }); bar.append(act); fill();
  head('元素反应'); for (const r of REACTIONS) btn(r.name, () => lb.reaction(r.id)); head('专门效果'); for (const s of ['rewind', 'mimic', 'devour', 'rebirth', 'parry', 'decoy', 'timestop', 'bubble', 'magnet', 'soulreap', 'overclock', 'dream', 'portal', 'cleanse', 'reset', 'taunt', 'scan', 'sow', 'revive', 'sprout', 'weather', 'capture', 'coinrain', 'burrow', 'swap', 'absorb', 'link'] as SpecialId[]) btn(s, () => { scene(); lb.special(s, 'light', { arg: 'rain' }); });
  let last = performance.now(), ms = 0; const loop = () => { requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; frame(dt); ms += (performance.now() - n - ms) * 0.05; const s = lb.stats(); $('info').textContent = `${ms.toFixed(1)} ms · 绘制 ${s.calls} · 粒子 ${s.parts} · 贴花 ${s.dec} · 效果 ${s.eff} · 错误 ${s.errs}`; }; loop(); scene();
  let drag = false; const cv = engine.renderer.domElement; cv.onpointerdown = () => (drag = true); addEventListener('pointerup', () => (drag = false)); addEventListener('pointermove', e => { if (drag) { yaw -= e.movementX * 0.006; pitch = Math.max(-0.1, Math.min(1.45, pitch + e.movementY * 0.005)); } }); cv.addEventListener('wheel', e => { dist = Math.max(3, Math.min(60, dist * Math.exp(e.deltaY * 0.001))); });
}

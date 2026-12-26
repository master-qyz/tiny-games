// 以鱼钓鱼：破势时把它留在水里当活饵，引来吃它的，张口那一下顿竿，接上下一环。
import type { Species } from '../../core/types';
import { clamp, damp } from '../../core/math';
import { SPECIES, sp as species } from '../../data/species';
import type { FishInstance, Grade, PredatorShadow } from './api';
import { aiReset, dropMove } from './ai';
import { landStart } from './landing';
import { makeFish, oddsOf } from './fish';
import { setAnim } from './kit';
import { refill } from './skills';
import type { Sim } from './sim';

const HOLD = 0.6, WAIT = 14, GAPE = 0.9;
/** 张口那一下有多久：宽松度与窗口加成同样算数 */
const gapeT = (S: Sim) => GAPE * clamp((S.setup.assist ?? 1) * Math.min(1.5, S.st.window), 0.8, 1.8);
export function baitHold(S: Sim, dt: number) {
  const s = S.state, c = s.chain, f = s.fish; c.ready = s.phase === 'broken' && f.stamina < f.staminaMax * 0.6 && !!S.setup.predators && !S.setup.modules?.length && c.links.length < 9;
  if (c.ready && S.inp.bait) { c.hold = Math.min(1, c.hold + dt / HOLD); if (c.hold >= 1) start(S); } else c.hold = Math.max(0, c.hold - dt * 3);
}
function start(S: Sim) {
  const s = S.state, C = S.chain, f = s.fish, l = s.line; s.phase = 'baiting'; delete s.broken; delete s.hint; dropMove(S); S.ai.str = null; f.statuses.length = 0; S.cleanse(); s.chain.ready = false; s.chain.hold = 0; l.hp = Math.min(l.hpMax, l.hp + l.hpMax * 0.15); l.hook = 0;
  const cur = { inst: f.inst, quality: S.quality() }, r = S.rng.fork('chain' + s.chain.n), list = (S.setup.predators?.([...s.chain.links, cur], r) ?? []).slice(0, 3); C.queue = list; C.t = 0; C.reel = 0; C.quit = 0; C.tries = 0; C.sel = -1; C.ang = []; C.next = S.rng.range(0.6, 1.4);
  if (list.length && list.length < 3 && f.inst.tier >= 3 && S.rng.chance(0.4)) { const p = pest(S, f.sp, f.inst); if (p) { C.queue.push(p); PEST.add(p); } } s.chain.predators.length = 0; setAnim(S, 'shake', true); S.emit({ k: 'baitStart' });
}
const PEST = new WeakSet<FishInstance>();
/** 捣乱的：比饵小一两级、什么都咬的家伙，只会把最后一环叼走 */
function pest(S: Sim, prey: Species, cur: FishInstance): FishInstance | null { const a = SPECIES.filter((x) => x.regions.includes(S.state.region) && x.tier < prey.tier && x.tier >= Math.max(2, prey.tier - 2) && !x.chainOnly && ['hunter', 'eel', 'ink', 'bottom', 'shell'].includes(x.clan)); if (!a.length) return null; void cur; return makeFish(S.rng.pick(a), S.rng, { region: S.state.region, big: false, gold: false, mood: null }); }
function spawn(S: Sim, inst: FishInstance) {
  const s = S.state, C = S.chain, a = s.chain.predators, f = s.fish, base = Math.atan2(S.hz, S.hx), i = a.length, ang = base + [0.5, -0.7, 2.6][i]! + S.rng.range(-0.25, 0.25), R = 15 + inst.len * 0.4, hp = s.line.hp / s.line.hpMax; C.ang.push(ang);
  const p: PredatorShadow = { inst, sp: species(inst.sp), x: f.x + Math.cos(ang) * R * 1.5, y: Math.max(S.lo, -5 - inst.len * 0.2), z: f.z + Math.sin(ang) * R * 1.5, interest: 0.08, gape: 0, odds: oddsOf(inst.pow + 0.2 * s.chain.n + (hp < 0.4 ? 0.6 : 0), S.g) }; if (PEST.has(inst)) p.pest = true; a.push(p); S.emit({ k: 'predator', sp: inst.sp });
}
export function chainStep(S: Sim, dt: number) {
  const s = S.state, C = S.chain, f = s.fish, b = S.b, a = s.chain.predators, l = S.inp.lean; C.t += dt;
  if (C.queue.length && C.t >= C.next) { spawn(S, C.queue.shift()!); C.next = C.t + S.rng.range(0.9, 2.2); }
  // 竿往哪边倾，活饵就往哪边挪：左右是左右，上下是远近
  const cb = Math.cos(s.viewYaw), sb = Math.sin(s.viewYaw), fx = l[0] * cb - l[1] * sb, fz = -l[0] * sb - l[1] * cb, v = 4.2, far = S.dh > 24 ? 1 : S.dh < 5 ? -1 : 0; b.cmd = 0.3 + 0.05 * Math.sin(s.t * 5); b.agil = 4; b.kx = fx * v - S.hx * far * 2 + Math.cos(s.t * 1.9) * 0.5; b.kz = fz * v - S.hz * far * 2 + Math.sin(s.t * 1.6) * 0.5; b.vert = clamp((-1.6 - f.y) * 1.2, -2, 3); b.turn = 5; b.anim = C.sel >= 0 ? 'shake' : 'swim';
  if (S.inp.reel) { if (C.quit) C.reel += dt; } else { C.quit = 1; C.reel = Math.max(0, C.reel - dt * 2); } s.chain.hold = clamp(C.reel / 1.2); if (C.reel >= 1.2) { cash(S); return; }
  for (let i = 0; i < a.length; i++) {
    const p = a[i]!, dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz), lunge = C.sel === i;
    if (lunge) { p.gape += dt / gapeT(S); const k = p.gape < 0.5 ? 3 : 6; p.x = damp(p.x, f.x - (dx / Math.max(0.1, d)) * p.inst.len * 0.5, k, dt); p.z = damp(p.z, f.z - (dz / Math.max(0.1, d)) * p.inst.len * 0.5, k, dt); p.y = damp(p.y, f.y - 0.3, k, dt); S.vibK = Math.max(S.vibK, 0.7 * p.gape); if (p.gape >= 1) { p.gape = 0; C.sel = -1; if (p.pest || ++C.tries >= 2) { steal(S); return; } p.interest = 0.35; S.hurt(3, 'pest'); S.fx('splash', 1); } continue; }
    // 兴趣随距离涨：把饵送到它嘴边，它就先来；拖开，它就先等着
    p.interest = clamp(p.interest + dt * (0.05 + 0.34 * clamp(1 - d / 17) ** 1.2) * (C.t > 9 ? 1.6 : 1), 0, 1); const ang = (C.ang[i] = C.ang[i]! + dt * (0.22 + 0.06 * i) * (i % 2 ? -1 : 1)), R = (15 + p.inst.len * 0.4) * (1 - 0.45 * p.interest), hx = s.boat.x + S.hx * 14, hz = s.boat.z + S.hz * 14, tx = hx + Math.cos(ang) * R, tz = hz + Math.sin(ang) * R, m = Math.max(0.1, Math.hypot(tx - p.x, tz - p.z)), sp = Math.min(3 + p.inst.len * 0.2, m * 1.2); p.x += ((tx - p.x) / m) * sp * dt; p.z += ((tz - p.z) / m) * sp * dt; p.y = damp(p.y, Math.max(S.lo, -3 - p.inst.len * 0.15 + 2 * p.interest), 0.8, dt);
    if (p.interest >= 1 && C.sel < 0) { C.sel = i; p.gape = 0.001; }
  }
  if ((C.t > WAIT && C.sel < 0 && !a.some((p) => p.interest > 0.8 && !p.pest)) || C.t > WAIT + 5 || (!a.length && !C.queue.length && C.t > 2)) cash(S);
}
/** 见好就收 */
function cash(S: Sim) { const s = S.state; s.chain.predators.length = 0; s.chain.hold = 0; s.fish.stamina = 0; S.chain.sel = -1; landStart(S, false); }
function steal(S: Sim) { const s = S.state; S.emit({ k: 'baitStolen' }); S.hurt(6, 'pest'); if (s.line.hp <= 0) return; S.stolen = true; S.end(s.chain.links.length ? 'landed' : 'fled'); }
export function chainStrike(S: Sim, age: number) {
  const s = S.state, C = S.chain, a = s.chain.predators, p = a[C.sel]; if (!p) { S.emit({ k: 'strike', hit: false, power: 0 }); for (const q of a) q.interest = Math.max(0, q.interest - 0.25); return; }
  if (p.pest) { a.splice(C.sel, 1); C.ang.splice(C.sel, 1); C.sel = -1; S.emit({ k: 'strike', hit: true, power: 1 }); S.fx('splash', 1); return; } // 一竿子把捣乱的抽走
  const g = p.gape - age / gapeT(S); if (g < 0.22) { p.gape = 0; p.interest = 0.45; C.sel = -1; S.emit({ k: 'strike', hit: false, power: 0 }); return; } take(S, p, g >= 0.5 && g <= 0.95 ? 'perfect' : 'good');
}
/** 换环：弦韧、劲、冷却、记忆、役鱼都留着，流派资源留一半，负面清空 */
function take(S: Sim, p: PredatorShadow, g: Grade) {
  const s = S.state, old = s.fish; s.chain.links.push({ inst: old.inst, quality: S.quality() }); s.chain.n++; s.chain.predators.length = 0; S.chain.sel = -1; for (const r of s.resources) r.v *= 0.5; S.cleanse(); S.numb = 0; S.weedT = 0;
  const y = s.fish.yaw; s.fish = S.body(p.inst, p.sp, p.x, Math.min(-0.3, p.y), p.z); s.fish.yaw = y; S.ai = aiReset(); s.quality = 50; s.line.hook = 0; S.slackT = 0; S.wasLow = false; S.known = 0; S.dirty = true; S.refresh(); S.pullQ = 0; S.shatter = 0;
  S.emit({ k: 'bite', state: g === 'perfect' ? 'perfect' : 'hooked' }); S.emit({ k: 'chain', n: s.chain.n }); S.time(0.35, 0.6); S.vibK = 1; const t0 = S.t0; S.beginFight(g, false); S.t0 = t0; refill(S); S.ctxs.fire1('chain', { n: s.chain.n, eaten: old.sp });
}

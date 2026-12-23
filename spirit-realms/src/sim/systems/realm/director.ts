/** 秘境导演：阶段与灵雾、来袭兽群、守卫与独占灵兽、词缀效果、崩塌落石 */
import type { Element, StatMods } from '../../../shared/types';
import { ELEMENTS } from '../../../shared/types';
import type { BeastEnt, PlayerEnt, Unit } from '../../ents';
import type { World } from '../../world';
import { getContainer, getSpecies } from '../../../shared/data';
import { clamp, lerp } from '../../../shared/math';
import { svc } from '../../services';
import { alive } from '../progress/priv';
import { footing } from '../worlds/travel';
import { blast } from '../worlds/weather';
import { markChest } from '../worlds/scan';
import { rollMut, SPAWN } from '../spawn';
import { spawnSquad, squadName } from '../raiders';
import { spill } from '../worlds/places';
import { rollLoot } from './loot';
import { REALM, type Guard, type RealmState } from './state';

const HUES = ['#ff8a5c', '#7fd0ff', '#ffd45c', '#b48cff', '#7fe0a0', '#ff7fb0', '#c0d060', '#60d0c8', '#e0a070', '#a0a8ff', '#f0f0a0', '#d08080'];
export const hue = (i: number) => HUES[i % HUES.length];
const say = (w: World, text: string, kind: 'info' | 'good' | 'bad' | 'epic') => { for (const p of w.players.values()) if (p.realm) svc.toast(p, text, kind); };
const smooth = (k: number) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ───── 布置 ─────
/** 可作守卫的强悍灵兽：本秘境刷新表中稀有度最高的几种（不含独占） */
function warden(w: World): string { const l = w.def.spawns.filter(r => r.w > 0 && getSpecies(r.sp)).sort((a, b) => getSpecies(b.sp)!.rarity - getSpecies(a.sp)!.rarity || getSpecies(b.sp)!.body.size - getSpecies(a.sp)!.body.size); return (l.length ? w.rng.pick(l.slice(0, 4)) : { sp: w.def.spawns[0].sp }).sp; }
export function placeFoes(w: World, s: RealmState) {
  for (const p of w.terrain.pois) if (p.kind === 'guardian') s.guards.push({ kind: p.id === 'tribute' ? 'tribute' : 'vault', sp: warden(w), mut: w.rng.chance(0.25 + s.tier * 0.1) ? rollMut(w) : undefined, x: p.x, z: p.z, done: false });
  const spots = w.terrain.pois.filter(p => p.kind === 'raider'), n = (s.tier + 1) * (s.muts.has('doubleraid') ? 2 : 1); if (!spots.length) return;
  for (let i = 0; i < n; i++) {
    const at = spots[i % spots.length], used = new Set([...s.squads.values()].map(q => q.name)); let id = `R${w.game.nextId()}`; for (let k = 0; k < 60 && used.has(squadName(id)); k++) id = `R${w.game.nextId()}`;   // 队名不重复
    const l = spawnSquad(w, s.lv, at.x + (i >= spots.length ? 5 : 0), at.z, w.rng.int(2, s.tier >= 3 ? 3 : 2), id); s.raiders.push(id);
    s.squads.set(id, { name: squadName(id), color: hue(5 + i) }); if (s.muts.has('doubleraid')) for (const u of l) u.loot.push(...u.loot.map(x => ({ ...x })), rollLoot(w, s.tier, 0.5));
  }
}
/** 独占灵兽：总时长 1/4 后按概率在深处现身 */
function exclusive(w: World, s: RealmState) {
  if (w.time < s.exclusiveAt) return; s.exclusiveAt = Infinity; const l = s.def.exclusive.filter(x => x !== 'mimicchest' && getSpecies(x)); if (!l.length || !w.rng.chance(clamp((0.35 + s.tier * 0.1) * (s.muts.has('dark') ? 2 : 1), 0, 0.95))) return;
  const rooms = w.terrain.pois.filter(p => p.kind === 'ruin' && p.id !== 'extract' && p.id !== 'spawn' && ![...w.players.values()].some(q => Math.hypot(q.x - p.x, q.z - p.z) < 45)); if (!rooms.length) { s.exclusiveAt = w.time + 20; return; }
  const at = w.rng.pick(rooms), sp = w.rng.pick(l); s.guards.push({ kind: 'exclusive', sp, mut: w.rng.chance(0.4 + (s.muts.has('pact') ? 0.25 : 0)) ? rollMut(w) : undefined, x: at.x, z: at.z, done: false }); say(w, `秘境深处传来异动……「${getSpecies(sp)!.name}」现身了！`, 'epic');
}
/** 玩家靠近才登场；被刷新系统回收后重新待命；收服视同解决 */
function tickGuards(w: World, s: RealmState) {
  for (const g of s.guards) {
    if (g.done) continue; let q = 1e9; for (const p of w.players.values()) if (p.realm) q = Math.min(q, Math.hypot(p.x - g.x, p.z - g.z));
    if (g.ent !== undefined) { const e = w.get<BeastEnt>(g.ent); if (e && !e.dead) continue; g.ent = undefined; if (q < 80) guardDown(w, s, g); continue; }
    if (q > 62) continue; const f = footing(w, g.x, g.z) ?? footing(w, g.x + 2, g.z + 1) ?? { x: g.x, z: g.z };
    const u = svc.spawnBeast(w, g.sp, s.lv + (g.kind === 'exclusive' ? 1 : 2), f.x, f.z, { mode: 'wild', elite: g.kind !== 'exclusive', mut: g.mut, mul: g.kind === 'exclusive' ? 1.4 : s.muts.has('wardens') ? 2.4 : 1.5, home: { x: f.x, z: f.z, r: 7 } }); u.ai.keep = true; if (g.kind !== 'exclusive') { u.name = `守关·${getSpecies(g.sp)?.name ?? u.name}`; w.touch(u); } g.ent = u.id;
  }
}
export function guardDown(w: World, s: RealmState, g: Guard, at?: Unit) {
  if (g.done) return; g.done = true; g.ent = undefined; if (g.kind === 'exclusive') return;
  if (g.kind === 'tribute') { const e = s.exits.find(x => x.id === 'tribute'); if (e) e.given = e.need; }
  if (at) spill(w, at, [rollLoot(w, s.tier, 1.4), ...(s.muts.has('wardens') ? [rollLoot(w, s.tier, 3)] : [])]);
}

// ───── 兽群 ─────
/** 在 p 周围 r0~r1 米刷出 n 只扑向它的异兽；返回数量 */
export function pack(w: World, s: RealmState, p: PlayerEnt, n: number, r0: number, r1: number): number {
  const l = w.def.spawns.filter(r => r.w > 0 && getSpecies(r.sp)); if (!l.length) return 0; const sp = w.rng.weighted(l, r => r.w).sp; let made = 0;
  for (let i = 0; i < n * 8 && made < n && w.units.size < REALM.maxUnits; i++) {
    const a = w.rng.next() * 6.283, d = w.rng.range(r0, r1), f = footing(w, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d); if (!f || Math.abs(f.y - p.y) > 5 || w.terrain.slope(f.x, f.z) > 0.6) continue;
    const mut = s.muts.has('pact') || w.rng.chance(0.15 + s.tier * 0.08) ? rollMut(w) : undefined, u = svc.spawnBeast(w, made ? sp : w.rng.weighted(l, r => r.w).sp, s.lv + w.rng.int(-1, 1), f.x, f.z, { mode: 'wild', mut, elite: w.rng.chance(SPAWN.elite * 1.5) }); svc.taunt(w, u, p, 8); w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y + 0.5, z: u.z, el: 'shadow' }); made++;
  }
  return made;
}
function waves(w: World, s: RealmState) {
  if (w.time < s.waveAt) return; const l = [...w.players.values()].filter(p => p.realm && alive(p)), k = clamp(w.time / s.dur, 0, 1); s.waveAt = w.time + lerp(75, 24, k) * (s.muts.has('swarm') ? 0.62 : 1) / (1 + 0.3 * Math.max(0, l.length - 1)) * w.rng.range(0.85, 1.15); if (!l.length) return;
  const p = w.rng.pick(l), mates = l.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 40).length; pack(w, s, p, Math.min(9, Math.round((1 + k * 2.4 + s.tier * 0.3) * (s.muts.has('swarm') ? 1.6 : 1) * Math.sqrt(mates))), 22, 36);
}

// ───── 阶段 ─────
export function circle(w: World, s: RealmState) {
  const h = w.terrain.half, a = s.shrinkAt, b = s.dur * REALM.collapse, t = w.time, k = smooth((t - a) / (b - a)); s.cx = s.end.x * k; s.cz = s.end.z * k; s.r = t < b ? lerp(h * 1.5, REALM.r1, k) : lerp(REALM.r1, REALM.r2, (t - b) / (s.dur - b));
  const ph = t < a ? 'calm' : t < b ? 'shrink' : 'collapse'; if (ph === s.phase) return; s.phase = ph; w.fx({ f: 'sfx', s: ph === 'collapse' ? 'realm_collapse' : 'realm_shrink' });
  say(w, ph === 'shrink' ? '灵雾开始收拢，朝常开撤离点退去！' : '秘境正在崩塌！立刻撤离！', ph === 'shrink' ? 'info' : 'bad');
}
/** 每秒：圈外灵雾灼伤 */
function fog(w: World, s: RealmState) {
  if (s.phase === 'calm') return; const k = clamp((w.time - s.shrinkAt) / (s.dur * REALM.collapse - s.shrinkAt), 0, 1), f = s.phase === 'collapse' ? REALM.fog[2] : lerp(REALM.fog[0], REALM.fog[1], k);
  for (const p of w.players.values()) if (p.realm && alive(p) && Math.hypot(p.x - s.cx, p.z - s.cz) > s.r) { svc.hurt(w, p, p.stats.maxHp * f, { trueDmg: true, silent: true, el: 'shadow' }); if (p.hp > 0) svc.addBuff(w, p, { id: 'realmfog', name: '灵雾蚀体', dur: 1.6, stats: { healing: -0.3 } }); }
}
const live = (w: World) => [...w.players.values()].filter(p => p.realm && alive(p));
const around = (w: World, p: Unit, r0: number, r1: number) => { const a = w.rng.next() * 6.283, d = w.rng.range(r0, r1); return [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d] as const; };

// ───── 词缀 ─────
const ALL: Record<string, { name: string; stats: (u: Unit) => StatMods | undefined }> = {
  gravity: { name: '千钧', stats: u => ({ move: -0.12, ...(u.kind === 'player' ? { stamina: -0.25 } : {}) }) }, manaflow: { name: '灵潮', stats: () => ({ spRegen: 1, cdr: 0.15 }) }, bloodlust: { name: '嗜血', stats: () => ({ dmgDealt: 0.15, leech: 0.08 }) },
  glass: { name: '琉璃', stats: () => ({ dmgTaken: 0.3 }) }, drought: { name: '枯竭', stats: () => ({ healing: -0.4 }) }, surge: { name: '元素暴走', stats: () => ({ reaction: 0.6 }) },
  dark: { name: '夜行', stats: u => u.kind === 'beast' && u.faction !== 'player' ? { move: 0.15 } : undefined }, runes: { name: '灵纹激荡', stats: u => u.faction === 'player' ? { dmgDealt: 0.12 } : undefined },
  swarm: { name: '兽潮', stats: u => u.kind === 'player' ? { capture: 0.1 } : undefined }, pact: { name: '灵契', stats: u => u.kind === 'player' ? { capture: 0.15 } : undefined },
};
/** 每 2 秒给缺失词缀增益的单位补上（新刷出的、刚复活的） */
function imbue(w: World, s: RealmState) { const l = [...s.muts].filter(m => ALL[m]), left = Math.max(5, s.dur - w.time); if (l.length) for (const u of w.units.values()) if (u.hp > 0 && u.kind !== 'summon') for (const m of l) { if (u.buffs.some(b => b.id === 'mut:' + m)) continue; const st = ALL[m].stats(u); if (st) svc.addBuff(w, u, { id: 'mut:' + m, name: ALL[m].name, dur: left, stats: st }); } }
const steps = new WeakMap<Unit, { x: number; z: number; t: number }>();
/** 迷梦：梦潮来临前 3 秒提示，掠过时静止者入睡 */
function dream(w: World, s: RealmState) {
  if (!s.muts.has('dream')) return; const left = s.dreamAt - w.time;
  if (left <= 3 && !s.warned.has('dream')) { s.warned.add('dream'); say(w, '梦潮将至——别站着不动！', 'bad'); for (const p of live(w)) w.fx({ f: 'sfx', s: 'dream_tide' }, NaN, NaN, p.id); }
  if (left <= 1 && !s.warned.has('dream2')) { s.warned.add('dream2'); for (const u of w.units.values()) steps.set(u, { x: u.x, z: u.z, t: w.time }); }
  if (left > 0) return; s.dreamAt = w.time + 40; s.warned.delete('dream'); s.warned.delete('dream2');
  for (const u of w.units.values()) { const a = steps.get(u); if (u.hp > 0 && u.faction !== 'neutral' && a && w.time - a.t < 3 && Math.hypot(u.x - a.x, u.z - a.z) < 0.6) svc.applyStatus(w, u, { id: 'sleep', dur: 3 }, null); }
}
export function omen(w: World, s: RealmState, p: PlayerEnt) { if (s.muts.has('omen')) for (const e of w.ents.values()) if (e.kind === 'chest' && !e.opened && (e.def === 'treasure_vault' || e.def === 'jade_coffer' || (getContainer(e.def)?.bias ?? 0) >= 1.6)) markChest(w, p, e, 60); }

/** 每 tick 调用；内部自行分频 */
export function direct(w: World, s: RealmState) {
  circle(w, s); if (s.muts.has('surge') && w.time >= s.surgeAt) { s.surgeAt = w.time + 13; for (const p of live(w)) { const [x, z] = around(w, p, 0, 5); blast(w, x, z, 3.6, 1.6, w.rng.pick(ELEMENTS) as Element, 0.09, { gauge: 1.5 }); } }
  if (s.phase === 'collapse' && w.time >= s.rockAt) { s.rockAt = w.time + 2.4; for (const p of live(w)) { const [x, z] = around(w, p, 0, 7); blast(w, x, z, 2.4, 1.2, 'rock', 0.1, { tag: 'rockfall' }); } }
  dream(w, s); if (w.game.tickN % 20 !== 9) return; fog(w, s); exclusive(w, s); tickGuards(w, s); waves(w, s); if (w.game.tickN % 40 === 9) imbue(w, s);
}
export { imbue };

/** 玩家出招：普攻连段、四位幻技、合体技、真身幻化、闪避、预输入与资源回复 */
import type { ActiveSlot, CompiledSkill, SkillKey, SkillOp } from '../../shared/types';
import { ACTIVE_SLOTS, ELEMENTS } from '../../shared/types';
import type { Aim } from '../../shared/protocol';
import { PLAYER, ULT_MAX } from '../../shared/constants';
import { mustSpecies } from '../../shared/data';
import { WEAPONS } from '../../shared/data/weapons';
import { playerBase } from '../../shared/formulas';
import { clamp } from '../../shared/math';
import type { CastCtx, PlayerEnt } from '../ents';
import { svc } from '../services';
import type { World } from '../world';
import { hyp, later, uc } from './state';
import { addBuff, applyStatus, disabled, getStatus, hasStatus, locked, recompile, removeBuff } from './status';
import { fireProcs, makeCtx } from './damage';
import { castOps } from './ops';
import { dash } from './motion';
import { endBurrow } from './special';

export const DODGE_COST = 20, DODGE_CD = 0.45, DODGE_IFRAME = 0.32, QUEUE_SEC = 0.35, AIM_MAX = 60, COMBO_KEEP = 1.1, CDR_CAP = 0.6;
export const maxSp = (p: PlayerEnt) => playerBase(p.save.lv).sp * (1 + (p.stats.mods.sp ?? 0));
export const maxStamina = (p: PlayerEnt) => 100 * (1 + (p.stats.mods.stamina ?? 0));
/** 编译结果里的攻击/灵力只含「玩家基础 + 灵兽」，此处补上面板与增益的百分比 */
const pct = (p: PlayerEnt, k: 'atk' | 'spi') => { const b = playerBase(p.save.lv)[k] + p.compiled.flat[k]; return b > 0 ? p.stats[k] / b : 1; };
const say = (w: World, p: PlayerEnt, text: string) => { const icd = uc(p).icd; if (w.time - (icd.get('say') ?? -9) < 1.5) return; icd.set('say', w.time); svc.toast(p, text, 'bad'); };
const able = (p: PlayerEnt) => p.hp > 0 && p.downed === undefined && !disabled(p);

/** 规整瞄准：非法值忽略、距离封顶、目标须在视野内；朝向以「当前位置→瞄准点」为准 */
export function setAim(w: World, p: PlayerEnt, a: Aim): boolean {
  if (![a.x, a.y, a.z, a.rot].every(Number.isFinite)) return false;
  let dx = a.x - p.x, dz = a.z - p.z; const d = hyp(dx, dz); if (d > AIM_MAX) { dx *= AIM_MAX / d; dz *= AIM_MAX / d; }
  const t = w.get(a.target), tgt = t && !t.dead && t !== p && hyp(t.x - p.x, t.z - p.z) <= AIM_MAX ? t.id : undefined;
  p.aim = { x: p.x + dx, y: clamp(a.y, p.y - 40, p.y + 40), z: p.z + dz, rot: a.rot, pitch: clamp(Number.isFinite(a.pitch) ? a.pitch : 0, -1.5, 1.5), target: tgt }; return true;
}
const facing = (p: PlayerEnt) => { const dx = p.aim.x - p.x, dz = p.aim.z - p.z; return hyp(dx, dz) > 0.5 ? Math.atan2(dx, dz) : p.aim.rot; };
const aimed = (p: PlayerEnt, o: Partial<CastCtx> & { element: CastCtx['element'] }): CastCtx => { const rot = facing(p); p.rot = rot; return makeCtx(p, o.element, { ax: p.aim.x, ay: p.aim.y, az: p.aim.z, rot, pitch: p.aim.pitch, target: p.aim.target, ...o }); };
/** 预输入一次；按住普攻不会顶掉已排队的幻技 */
const queue = (w: World, p: PlayerEnt, key: SkillKey) => { const q = uc(p).queue; if (key === 'basic' && q && q.key !== 'basic' && q.until >= w.time) return false; uc(p).queue = { key, aim: { ...p.aim }, until: w.time + QUEUE_SEC + 0.1 }; return false; };

/** 出招前把手里的工具收起来，换回兵器 */
const holster = (w: World, p: PlayerEnt) => { if (p.hold) { p.hold = undefined; w.touch(p); } };

// ───────── 幻技 / 合体技 ─────────
export function castSkill(w: World, p: PlayerEnt, key: SkillKey, aim: Aim): boolean {
  if (key === 'basic') return basicAttack(w, p, aim); if (!setAim(w, p, aim)) return false;
  if (key === 'ult') return ascend(w, p); const s = uc(p), sk = key === 'combo' ? p.compiled.combo : p.compiled.skills[key];
  if (!sk || !able(p) || (key !== 'combo' && !svc.slotUnlocked(p, key))) return false; if (hasStatus(p, 'silence')) { say(w, p, '灵力被封，无法施展幻技'); return false; }
  const left = p.cds[key] ?? 0; if (left > 0) return left < QUEUE_SEC ? queue(w, p, key) : false;
  if (s.busy > w.time && s.busyKey !== 'basic') return queue(w, p, key);
  if (p.sp < sk.cost) { say(w, p, '灵力不足'); return false; }
  const hpCost = Math.min(p.hp - 1, (sk.hpCost ?? 0) * p.stats.maxHp); p.sp -= sk.cost; if (hpCost > 0) { p.hp -= hpCost; w.touch(p); }
  const cd = sk.cd * (1 - clamp(p.stats.mods.cdr ?? 0, -1, CDR_CAP)); p.cds[key] = cd; const front = clamp(sk.cast, 0, 3), id = ++s.castId;
  s.busy = w.time + front + 0.12; s.busyKey = key; s.queue = undefined; holster(w, p); p.rot = facing(p); p.anim = 'attack'; p.animLock = Math.max(p.animLock, front + 0.25);
  w.fx({ f: 'cast', src: p.id, key, anim: sk.anim, dur: front, name: sk.name }, p.x, p.z);
  const go = () => {
    if (s.castId !== id || p.hp <= 0) { if (p.hp > 0) { p.sp = Math.min(maxSp(p), p.sp + sk.cost); p.cds[key] = Math.min(p.cds[key] ?? 0, cd * 0.35); } return; }      // 被控制打断：退还灵力，进入短冷却
    release(w, p, key, sk, cd);
  };
  if (front > 0.02) later(w, front, go, p); else go(); return true;
}
function release(w: World, p: PlayerEnt, key: ActiveSlot | 'combo', sk: CompiledSkill, cd: number) {
  const s = uc(p); if (s.burrow) endBurrow(w, p); let mul = 1;
  if (sk.ramp) { const at = 'ramp:' + key, n = w.time - (s.icd.get(at) ?? -99) < cd + 8 ? p.ramp[key] ?? 0 : 0; mul *= 1 + sk.ramp.per * Math.min(n, sk.ramp.max); p.ramp[key] = Math.min(sk.ramp.max, n + 1); s.icd.set(at, w.time); }
  if (s.absorb && s.absorb.until > w.time) { mul *= s.absorb.mul; s.absorb = undefined; removeBuff(p, 'absorb'); }
  const prism = sk.prism ? ELEMENTS[p.prism++ % ELEMENTS.length] : undefined;
  const ctx = aimed(p, { key, element: sk.element, atk: sk.atk * pct(p, 'atk'), spi: sk.spi * pct(p, 'spi'), procs: sk.procs, mul, prism, skillId: `${sk.species ?? 'bond'}.${key}`, species: sk.species });
  castOps(w, p, sk.ops, ctx); w.game.bus.emit('cast', { w, p, key, sp: sk.species }); fireProcs(w, p, 'cast', p, ctx);
  if (sk.refund && w.rng.chance(sk.refund)) { p.cds[key] = Math.min(p.cds[key] ?? 0, 0.3); p.sp = Math.min(maxSp(p), p.sp + sk.cost); w.fx({ f: 'text', x: p.x, y: p.y + 2.1, z: p.z, text: '返还', color: '#9ff0ff' }); }
}

// ───────── 普攻 ─────────
export function basicAttack(w: World, p: PlayerEnt, aim: Aim): boolean {
  if (!setAim(w, p, aim) || !able(p)) return false; const s = uc(p), left = p.cds.basic ?? 0; if (left > 0) return left < 0.2 ? queue(w, p, 'basic') : false; if (s.busy > w.time) return queue(w, p, 'basic');
  const b = p.compiled.basic, u = p.ultOn ? p.compiled.ult : undefined, bare = !u && !p.compiled.skills.weapon, fast = 1 + (getStatus(p, 'overclock')?.power ?? 0) * 0.4, combo = b.combo.length ? b.combo : WEAPONS.fist.combo;
  let ops: SkillOp[], dur: number, anim: CompiledSkill['anim'], step = 0;
  if (u) { ops = u.def.basic; dur = Math.max(0.12, u.def.basicInterval); anim = 'spin'; p.comboStep = 0; }
  else { step = w.time - p.comboAt <= COMBO_KEEP && p.comboAt <= w.time + 9 ? p.comboStep % combo.length : 0; ({ ops, dur, anim } = combo[step]); p.comboStep = (step + 1) % combo.length; }
  dur = Math.max(0.1, dur / fast); p.cds.basic = dur; p.comboAt = w.time + dur; s.busy = 0; s.busyKey = 'basic'; if (s.queue?.key === 'basic') s.queue = undefined;
  if (s.burrow) endBurrow(w, p); const k = pct(p, 'atk'), sp = u?.species ?? p.compiled.skills.weapon?.species;
  const ctx = aimed(p, { key: 'basic', element: u ? mustSpecies(u.species).element : b.element, atk: (u ? u.atk : b.atk || playerBase(p.save.lv).atk) * k, spi: (u ? u.spi : p.compiled.skills.weapon?.spi ?? playerBase(p.save.lv).spi) * pct(p, 'spi'), procs: b.procs, skillId: bare ? 'hand' : `${sp}.basic`, species: sp, idle: !u || undefined });   // 真身一举一动都是神通，照样劈山断木
  holster(w, p); p.anim = 'attack'; p.animLock = Math.max(p.animLock, Math.min(0.5, dur)); w.fx({ f: 'cast', src: p.id, key: 'attack', anim, dur, i: step }, p.x, p.z);
  castOps(w, p, ops, ctx); w.game.bus.emit('cast', { w, p, key: 'basic', sp }); fireProcs(w, p, 'basic', p, ctx, w.unit(ctx.target)); return true;
}

// ───────── 真身幻化 ─────────
function ascend(w: World, p: PlayerEnt): boolean {
  const u = p.compiled.ult; if (!u || !able(p) || p.ultOn || !svc.slotUnlocked(p, 'core')) return false; if (hasStatus(p, 'silence')) { say(w, p, '灵力被封，无法真身幻化'); return false; } if (p.ult < ULT_MAX) { say(w, p, '真身能量未满'); return false; }
  p.ult = 0; p.ultOn = { left: u.def.dur, sp: u.species }; uc(p).ulting = u.species; uc(p).castId++; uc(p).busy = 0; for (const k of ACTIVE_SLOTS) if (p.cds[k]) p.cds[k] *= 0.5;       // 变身瞬间四位冷却减半
  recompile(p); addBuff(w, p, { id: 'ult', name: u.def.name, dur: u.def.dur, stats: u.def.stats }); applyStatus(w, p, { id: 'invuln', dur: 0.7 }, p); w.touch(p);
  w.fx({ f: 'ult', src: p.id, sp: u.species }, p.x, p.z); w.fx({ f: 'cast', src: p.id, key: 'ult', anim: 'raise', dur: 0.2, name: u.def.name }, p.x, p.z); p.anim = 'attack'; p.animLock = 0.5;
  const ctx = aimed(p, { key: 'ult', element: mustSpecies(u.species).element, atk: u.atk * pct(p, 'atk'), spi: u.spi * pct(p, 'spi'), skillId: `${u.species}.ult`, species: u.species });
  castOps(w, p, u.def.start, ctx); w.game.bus.emit('cast', { w, p, key: 'ult', sp: u.species }); fireProcs(w, p, 'cast', p, ctx); return true;
}
export function endUlt(w: World, p: PlayerEnt) { p.ultOn = undefined; uc(p).ulting = undefined; removeBuff(p, 'ult'); recompile(p); w.touch(p); w.fx({ f: 'ult', src: p.id, sp: null }, p.x, p.z); }

// ───────── 闪避 ─────────
export function dodge(w: World, p: PlayerEnt, rot: number): boolean {
  if (!Number.isFinite(rot) || !able(p) || locked(p) || (p.cds.dodge ?? 0) > 0 || uc(p).dash) return false; if (p.stamina < DODGE_COST) { say(w, p, '体力不足'); return false; }
  const s = uc(p); p.stamina -= DODGE_COST; s.stUsed = w.time; p.cds.dodge = DODGE_CD; if (s.busy > w.time && s.busyKey !== 'basic') s.castId++; s.busy = 0;                                     // 闪避取消前摇（退还灵力）
  applyStatus(w, p, { id: 'invuln', dur: DODGE_IFRAME }, p); dash(w, p, rot, PLAYER.dodgeDist * (hasStatus(p, 'haste') ? 1.2 : 1), PLAYER.dodgeTime); fireProcs(w, p, 'dash', p, undefined); return true;
}

// ───────── 每 tick ─────────
export function tickPlayer(w: World, p: PlayerEnt, dt: number) {
  const s = uc(p), m = p.stats.mods;
  if (p.animLock > 0 && (p.animLock -= dt) <= 0) { p.animLock = 0; if (p.hp > 0 && p.downed === undefined && (p.anim === 'attack' || p.anim === 'hurt' || p.anim === 'dodge' || p.anim === 'work')) p.anim = 'idle'; }
  if (p.ultOn) { if ((p.ultOn.left -= dt) <= 0 || p.hp <= 0 || p.compiled.ult?.species !== p.ultOn.sp) endUlt(w, p); } else if (s.ulting) endUlt(w, p);
  if (p.hp <= 0) { s.queue = undefined; return; } const calm = w.time - Math.max(p.lastCombat, p.lastHurt) > 5;
  p.sp = clamp(p.sp + (3 + maxSp(p) * 0.02) * Math.max(0, 1 + (m.spRegen ?? 0)) * (calm ? 2.2 : 1) * dt, 0, maxSp(p));
  const st = maxStamina(p), moving = p.moveAnim === 'run' || p.moveAnim === 'glide' || p.moveAnim === 'swim'; if (moving) s.stUsed = Math.max(s.stUsed, w.time - 0.5); if (w.time - s.stUsed > 0.8) p.stamina += 24 * dt; p.stamina = clamp(p.stamina, 0, st);
  const q = s.queue; if (q) { if (w.time > q.until) s.queue = undefined; else if (!((p.cds[q.key] ?? 0) > 0) && !(s.busy > w.time && s.busyKey !== 'basic')) { s.queue = undefined; castSkill(w, p, q.key, q.aim); } }
}

import { beforeSkill } from '../systems/attach';
import { tickFlowers } from './ult-effects';
import { startArt, burst, preview, waitTime, clearArt, tickArt, wave, replaceCast } from './ultimate';
/** 玩家出招：普攻连段、四位幻技、合体技、变身、闪避、预输入与资源回复 */
import type { ActiveSlot, CompiledSkill, SkillKey } from '../../shared/types';
import { ACTIVE_SLOTS, ELEMENTS } from '../../shared/types';
import type { Aim } from '../../shared/protocol';
import { DODGE_COST, DT, MORPH, PLAYER, RISE, ULT_MAX } from '../../shared/constants';
import { shortOf } from '../../shared/ride';
import { mustSpecies } from '../../shared/data';
import { WEAPONS } from '../../shared/data/weapons';
import { playerBase } from '../../shared/formulas';
import { bodyOf, heroBase } from '../../shared/wear';
import { angDiff, clamp } from '../../shared/math';
import type { CastCtx, PlayerEnt } from '../ents';
import { svc } from '../services';
import type { World } from '../world';
import { hyp, later, uc } from './state';
import { addBuff, applyStatus, disabled, getStatus, hasStatus, locked, recompile, removeBuff } from './status';
import { fireProcs, makeCtx } from './damage';
import { castOps } from './ops';
import { dash } from './motion';
import { armorOps, beginForm, clearForms } from './stance';
import { ULT_STYLES } from '../../shared/data/ult-styles';
import { followAttack, followDodge, ready, tickFollow } from './follow';
import { endBurrow } from './special';

export { DODGE_COST };
export const DODGE_CD = 0.45, DODGE_IFRAME = 0.32, QUEUE_SEC = 0.35, AIM_MAX = 60, COMBO_KEEP = 1.1, CDR_CAP = 0.6;
export const maxSp = (p: PlayerEnt) => playerBase(p.save.lv).sp * (1 + (p.stats.mods.sp ?? 0));
export const maxStamina = (p: PlayerEnt) => 100 * (1 + (p.stats.mods.stamina ?? 0));
/** 编译结果里的攻击/灵力只含「底子 + 装备 + 灵兽」，此处补上面板与增益的百分比 */
const pct = (p: PlayerEnt, k: 'atk' | 'spi') => { const b = heroBase(p.save.lv)[k] + p.compiled.flat[k]; return b > 0 ? p.stats[k] / b : 1; };
const say = (w: World, p: PlayerEnt, text: string) => { const icd = uc(p).icd; if (w.time - (icd.get('say') ?? -9) < 1.5) return; icd.set('say', w.time); svc.toast(p, text, 'bad'); };
const able = (p: PlayerEnt) => p.hp > 0 && p.downed === undefined && !disabled(p);
/** 正做着变身那套动作，还不能走动出招 */
export const pinned = (w: World, p: PlayerEnt) => { const s = uc(p); return s.busyKey === 'ult' && s.busy > w.time; };

/** 规整瞄准：非法值忽略、距离封顶、目标须在视野内；朝向以「当前位置→瞄准点」为准 */
export function setAim(w: World, p: PlayerEnt, a: Aim): boolean {
  if (![a.x, a.y, a.z, a.rot].every(Number.isFinite)) return false;
  let dx = a.x - p.x, dz = a.z - p.z; const d = hyp(dx, dz); if (d > AIM_MAX) { dx *= AIM_MAX / d; dz *= AIM_MAX / d; }
  const t = w.get(a.target), tgt = t && !t.dead && t !== p && hyp(t.x - p.x, t.z - p.z) <= AIM_MAX ? t.id : undefined;
  p.aim = { x: p.x + dx, y: clamp(a.y, p.y - 40, p.y + 40), z: p.z + dz, rot: a.rot, pitch: clamp(Number.isFinite(a.pitch) ? a.pitch : 0, -1.5, 1.5), target: tgt }; return true;
}
const facing = (p: PlayerEnt) => { const dx = p.aim.x - p.x, dz = p.aim.z - p.z; return hyp(dx, dz) > 0.5 ? Math.atan2(dx, dz) : p.aim.rot; };
const aimed = (p: PlayerEnt, o: Partial<CastCtx> & { element: CastCtx['element'] }): CastCtx => { const rot = facing(p); p.rot = rot; return makeCtx(p, o.element, { ax: p.aim.x, ay: p.aim.y, az: p.aim.z, rot, pitch: p.aim.pitch, target: p.aim.target, ...o }); };
/** 预输入一次；按住普攻不会顶掉已排队的幻技。变身动作里按下的一直留到能动那一刻 */
const queue = (w: World, p: PlayerEnt, key: SkillKey) => { const q = uc(p).queue; if (key === 'basic' && q && q.key !== 'basic' && q.until >= w.time) return false;
  // 附身按键可能与敌方短控同拍，保留到能动为止。换兽或取消就不再补放。
  const palm = p.attach?.primed && key !== 'basic' ? p.attach.palm : undefined;
  uc(p).queue = { key, palm, aim: { ...p.aim }, until: palm ? w.time + 1.2 : Math.max(w.time + QUEUE_SEC, pinned(w, p) ? uc(p).busy : 0) + 0.1 }; return false;
};

/** 出招前把手里的工具收起来，换回兵器 */
const holster = (w: World, p: PlayerEnt) => { if (p.hold) { p.hold = undefined; w.touch(p); } };

/** 这一按注定做不成（没这招、被封、还在冷却、灵力真气体力不够）：骑着的人不必为它下来，照常说明原因就好 */
export function futile(p: PlayerEnt, key: SkillKey | 'dodge'): boolean {
  if (key === 'basic') return false; if (key === 'dodge') return p.stamina < DODGE_COST || (p.cds.dodge ?? 0) > 0; if (hasStatus(p, 'silence')) return true; if (key === 'ult') return !!p.ultOn || !p.compiled.ult || p.ult < ULT_MAX;
  const sk = key === 'combo' ? p.compiled.combo : p.compiled.skills[key]; return !sk || (key !== 'combo' && !svc.slotUnlocked(p, key)) || (p.cds[key] ?? 0) >= QUEUE_SEC || p.sp < sk.cost;
}

// ───────── 幻技 / 合体技 ─────────
export function castSkill(w: World, p: PlayerEnt, key: SkillKey, aim: Aim, keyDown?: import('./ult-beat').Press): boolean {
  if (key === 'basic') return basicAttack(w, p, aim); if (!setAim(w, p, aim)) return false;
  if (key === 'ult') {
    if (p.attach) return false;
    if (!uc(p).art || pinned(w, p)) return ascend(w, p);
    if (burst(w, p, facing(p), keyDown)) return true;
    const g = preview(w, p)!;
    say(w, p, g.blocked ?? (g.style === 'pack' && g.seg >= 3 ? '十二米内没有可见敌人' : ULT_STYLES[g.style].hint));
    return false;
  } const s = uc(p); let sk = key === 'combo' ? p.compiled.combo : p.compiled.skills[key];
  if (p.attach?.primed && key !== 'combo' && p.hp > 0 && p.downed === undefined && disabled(p) && !futile(p, key)) return queue(w, p, key);
  if (!sk || !able(p) || (key !== 'combo' && !svc.slotUnlocked(p, key))) return false; if (hasStatus(p, 'silence')) { say(w, p, '灵力被封，无法施展幻技'); return false; }
  const left = waitTime(w, p, key); if (left > 1e-6) return left < QUEUE_SEC ? queue(w, p, key) : false;
  if (s.busy > w.time && s.busyKey !== 'basic') return queue(w, p, key);
  if (p.sp < sk.cost) { say(w, p, shortOf(key, p.sp, sk.cost)); return false; }
  if (p.attach && key !== 'combo') {
    if (!beforeSkill(w, p, key)) return queue(w, p, key);
    sk = p.compiled.skills[key]!;
  }
  // 靶场只留下编招算出的箭，不让风廊抢先收割刚救活的麦子。
  const shot = p.attach?.tour?.startsWith('shot') && key === 'weapon' ? sk.ops[0] : undefined;
  const arrows = shot && shot.op === 'proj' ? shot.count : 0;
  if (arrows) sk = { ...sk, ops: [{ op: 'proj', count: arrows, speed: 13, radius: .21, dist: 6.5, spread: .32, shape: 'arrow', payload: { power: 1 } }] };
  if (p.attach?.tour === 'robUse' && key === 'weapon' && sk.ops[0]?.op === 'proj') {
    const op = sk.ops[0];
    sk = { ...sk, ops: [{ ...op, shape: 'arrow', payload: { power: 1, element: 'fire' }, spread: .18 }] };
  }
  const hpCost = Math.min(p.hp - 1, (sk.hpCost ?? 0) * p.stats.maxHp); p.sp -= sk.cost; if (hpCost > 0) { p.hp -= hpCost; w.touch(p); }
  const cd = sk.cd * (1 - clamp(p.stats.mods.cdr ?? 0, -1, CDR_CAP)); p.cds[key] = cd; const front = key !== 'combo' && sk.species ? 0 : clamp(sk.cast, 0, 3), id = ++s.castId;
  s.busy = w.time + front + 0.12; s.busyKey = key; s.queue = undefined; holster(w, p); p.rot = facing(p); p.anim = 'attack'; p.animLock = Math.max(p.animLock, front + 0.25);
  w.fx({ f: 'cast', src: p.id, key, anim: sk.anim, dur: front, name: sk.name, ...(arrows && { arrows }) }, p.x, p.z);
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
  replaceCast(w, p, ctx);
  const rule = beginForm(w, p, key, ctx, cd);
  castOps(w, p, rule && ctx.bond ? armorOps(rule, sk.ops) : sk.ops, ctx); w.game.bus.emit('cast', { w, p, key, sp: sk.species }); fireProcs(w, p, 'cast', p, ctx);
  if (key !== 'combo' && sk.species && !rule) ready(w, p, key, prism ?? sk.element);
  if (sk.refund && w.rng.chance(sk.refund)) { p.cds[key] = Math.min(p.cds[key] ?? 0, 0.3); p.sp = Math.min(maxSp(p), p.sp + sk.cost); w.fx({ f: 'text', x: p.x, y: p.y + 2.1, z: p.z, text: '返还', color: '#9ff0ff' }); }
}

// ───────── 普攻 ─────────
export function basicAttack(w: World, p: PlayerEnt, aim: Aim): boolean {
  if (!setAim(w, p, aim) || !able(p)) return false; const s = uc(p), left = p.cds.basic ?? 0; if (left > 0) return left < 0.2 ? queue(w, p, 'basic') : false; const instant = s.busyKey === 'wing' && s.wing || s.busyKey === 'armor' && s.armor?.bond || s.follow && !s.follow.used && s.busyKey === s.follow.slot;
  if (s.busy > w.time && !instant || s.follow && !s.follow.until) return queue(w, p, 'basic');
  const b = p.compiled.basic, bare = !p.compiled.skills.weapon, fast = 1 + (getStatus(p, 'overclock')?.power ?? 0) * 0.4, combo = b.combo.length ? b.combo : WEAPONS.fist.combo;
  const step = w.time - p.comboAt <= COMBO_KEEP && p.comboAt <= w.time + 9 ? p.comboStep % combo.length : 0, { ops, anim } = combo[step], dur = Math.max(0.1, combo[step].dur / fast); p.comboStep = (step + 1) % combo.length;
  p.cds.basic = dur; p.comboAt = w.time + dur; s.busy = 0; s.busyKey = 'basic'; if (s.queue?.key === 'basic') s.queue = undefined;
  if (s.burrow) endBurrow(w, p); const k = pct(p, 'atk'), sp = p.compiled.skills.weapon?.species;
  const ctx = aimed(p, { key: 'basic', element: b.element, atk: (b.atk || heroBase(p.save.lv).atk) * k, spi: (p.compiled.skills.weapon?.baseSpi ?? p.compiled.skills.weapon?.spi ?? bodyOf(p.save.lv, p.save.wear).spi) * pct(p, 'spi'), procs: b.procs, skillId: bare ? 'hand' : `${sp}.basic`, species: sp, idle: true });
  if (s.art) ctx.batch = {};
  const follow = followAttack(w, p, ctx, ops[0]?.delay ?? 0);
  holster(w, p); p.anim = 'attack'; p.animLock = Math.max(p.animLock, Math.min(0.5, dur)); w.fx({ f: 'cast', src: p.id, key: 'attack', anim: follow?.anim ?? anim, dur, i: step }, p.x, p.z);
  castOps(w, p, ops, ctx); follow?.run();
  if (s.art) wave(w, p, ctx.rot, ops[0]?.delay ?? 0);
  w.game.bus.emit('cast', { w, p, key: 'basic', sp }); fireProcs(w, p, 'basic', p, ctx, w.unit(ctx.target)); return true;
}

// ───────── 变身 ─────────
/** 真气满后四位灵甲一齐上身（docs/MORPH.md 第 3 节）：当场无敌、四位幻技与合体技转好，动作做到触地才放开场一击。动作里再发一次只当更新瞄准 */
function ascend(w: World, p: PlayerEnt): boolean {
  if (p.ultOn || !able(p)) return false; const u = p.compiled.ult; if (!u) { say(w, p, `变身要四主位上有${MORPH.beasts === 2 ? '两' : MORPH.beasts}只灵兽，现在只有 ${Object.keys(p.compiled.skills).length} 只`); return false; }
  if (hasStatus(p, 'silence')) { say(w, p, '灵力被封，无法变身'); return false; } if (p.ult < ULT_MAX) { say(w, p, shortOf('ult', p.ult, ULT_MAX)); return false; }
  // 事件要到本 tick 末尾才发出，各时刻都从那时算起，多留一个 tick
  const s = uc(p), at = p.airborne > 0.1 && p.moveAnim !== 'swim' ? RISE.leap : 0, left = clamp(u.dur + (p.stats.mods.ultDur ?? 0), 3, MORPH.extend.max), rise = RISE.land - at + DT; p.ult = 0; p.ultOn = { left, sp: u.lead, rise, base: left, added: 0, recent: [] }; s.ulting = u.lead; s.castId++; for (const k of [...ACTIVE_SLOTS, 'combo', 'basic']) delete p.cds[k];
  clearForms(w, p); startArt(w, p); s.queue = undefined; s.busy = w.time + RISE.free - at + DT; s.busyKey = 'ult'; const d = s.dash; if (d) { s.dash = undefined; d.end(); } if (s.burrow) endBurrow(w, p); if (p.way) p.way.at = -1;
  recompile(p); addBuff(w, p, { id: 'ult', name: '变身', dur: left + rise, stats: p.compiled.ult!.stats }); applyStatus(w, p, { id: 'invuln', dur: RISE.end - at + DT }, p); w.touch(p); holster(w, p); p.rot = facing(p); if (p.animLock > 0) { p.animLock = 0; p.anim = 'idle'; }
  w.fx({ f: 'ult', src: p.id, sp: u.lead, at: at || undefined }, p.x, p.z); w.fx({ f: 'cast', src: p.id, key: 'ult', anim: 'raise', dur: 0.2, name: u.name }, p.x, p.z); return true;
}
/** 触地：放开场一击。目标还在身前就跟着它，否则朝此刻面对的方向 */
function strike(w: World, p: PlayerEnt) {
  const u = p.compiled.ult!, a = p.aim, t = w.get(a.target), far = Math.max(1, hyp(a.x - p.x, a.z - p.z)), to = t && Math.atan2(t.x - p.x, t.z - p.z);
  if (t && !t.dead && hyp(t.x - p.x, t.z - p.z) <= AIM_MAX && Math.abs(angDiff(p.rot, to!)) < 1.05) Object.assign(a, { x: t.x, y: t.y + ((t as { height?: number }).height ?? 1) * 0.5, z: t.z, rot: to }); else if (Math.abs(angDiff(p.rot, facing(p))) > 0.35) Object.assign(a, { x: p.x + Math.sin(p.rot) * far, z: p.z + Math.cos(p.rot) * far, rot: p.rot, target: undefined });
  const ctx = aimed(p, { key: 'ult', element: mustSpecies(u.lead).element, atk: u.atk * pct(p, 'atk'), spi: u.spi * pct(p, 'spi'), skillId: `${u.lead}.ult`, species: u.lead });
  castOps(w, p, u.start, ctx); w.game.bus.emit('cast', { w, p, key: 'ult', sp: u.lead }); fireProcs(w, p, 'cast', p, ctx);
}
export function endUlt(w: World, p: PlayerEnt) { const s = uc(p); clearForms(w, p); clearArt(w, p); p.ultOn = undefined; s.ulting = undefined; if (s.busyKey === 'ult') s.busy = 0; /* 动作做到一半收回的，人当场能动，与客户端一致 */ removeBuff(p, 'ult'); recompile(p); w.touch(p); w.fx({ f: 'ult', src: p.id, sp: null }, p.x, p.z); }
/** 变身中换了阵：主位还有两只就接着变，领头的与加成跟着新阵走；不足两只当场散去 */
function tickUlt(w: World, p: PlayerEnt, dt: number) {
  const o = p.ultOn!, u = p.compiled.ult; if (o.rise === undefined) o.left -= dt; if (o.left <= 1e-6 || p.hp <= 0 || !u) return endUlt(w, p);
  if (uc(p).art) tickArt(w, p);
  if (o.sp !== u.lead) { o.sp = uc(p).ulting = u.lead; w.touch(p); } const b = p.buffs.find(x => x.id === 'ult'); if (b?.stats !== u.stats) { removeBuff(p, 'ult'); addBuff(w, p, { id: 'ult', name: '变身', dur: o.left + (o.rise ?? 0), stats: u.stats }); }
  if (o.rise !== undefined && (o.rise -= dt) <= 1e-6) { o.rise = undefined; strike(w, p); }
}

// ───────── 闪避 ─────────
export function dodge(w: World, p: PlayerEnt, rot: number): boolean {
  const moving = uc(p).dash;
  if (!Number.isFinite(rot) || !able(p) || locked(p) || pinned(w, p) || (p.cds.dodge ?? 0) > 0 || moving && !moving.evadable) return false; if (p.stamina < DODGE_COST) { say(w, p, shortOf('dodge', p.stamina, DODGE_COST)); return false; }
  const s = uc(p); p.stamina -= DODGE_COST; s.stUsed = w.time; p.cds.dodge = DODGE_CD; if (s.busy > w.time && s.busyKey !== 'basic') s.castId++; s.busy = 0;                                     // 闪避取消前摇（退还灵力）
  applyStatus(w, p, { id: 'invuln', dur: DODGE_IFRAME }, p); dash(w, p, rot, PLAYER.dodgeDist * (hasStatus(p, 'haste') ? 1.2 : 1), PLAYER.dodgeTime); followDodge(w, p, rot); fireProcs(w, p, 'dash', p, undefined); return true;
}

// ───────── 每 tick ─────────
export function tickPlayer(w: World, p: PlayerEnt, dt: number) {
  const s = uc(p), m = p.stats.mods;
  if (p.animLock > 0 && (p.animLock -= dt) <= 0) { p.animLock = 0; if (p.hp > 0 && p.downed === undefined && (p.anim === 'attack' || p.anim === 'hurt' || p.anim === 'dodge' || p.anim === 'work')) p.anim = 'idle'; }
  if (s.flowers || s.petals) tickFlowers(w, p);
  if (s.follow || s.landing || s.wing || s.armor || s.art) tickFollow(w, p);
  if (p.ultOn) tickUlt(w, p, dt); else if (s.ulting) endUlt(w, p);
  if (p.hp <= 0) { s.queue = undefined; return; } const calm = w.time - Math.max(p.lastCombat, p.lastHurt) > 5;
  p.sp = clamp(p.sp + (3 + maxSp(p) * 0.02) * Math.max(0, 1 + (m.spRegen ?? 0)) * (calm ? 2.2 : 1) * dt, 0, maxSp(p));
  const st = maxStamina(p), moving = !p.ride && (p.moveAnim === 'run' || p.moveAnim === 'glide' || p.moveAnim === 'swim'); if (moving) s.stUsed = Math.max(s.stUsed, w.time - 0.5); if (w.time - s.stUsed > 0.8) p.stamina += 24 * dt; p.stamina = clamp(p.stamina, 0, st);
  const q = s.queue; if (q) { if (w.time > q.until || q.palm && (!p.attach?.primed || q.palm !== p.attach.palm)) s.queue = undefined; else if ((!q.palm || able(p)) && waitTime(w, p, q.key) <= 1e-6 && !(s.busy > w.time && s.busyKey !== 'basic')) { s.queue = undefined; castSkill(w, p, q.key, q.aim); } }
}

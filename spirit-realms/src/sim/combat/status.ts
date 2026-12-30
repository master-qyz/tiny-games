import { ULT_RULE, ULT_STYLES } from '../../shared/data/ult-styles';
/** 状态、增益、护盾与面板刷新 */
import type { Element, Loadout, Proc, StatMods, StatusApply, StatusId } from '../../shared/types';
import { addMods } from '../../shared/formulas';
import { heroBase } from '../../shared/wear';
import type { TempGain } from '../../shared/protocol';
import { getTech } from '../../shared/data';
import { availableCombos, compileLoadout } from '../../shared/morph/compile';
import type { BuffInst, PlayerEnt, StatusInst, Unit } from '../ents';
import { gameOf, games } from '../services';
import type { World } from '../world';
import { uc } from './state';

/** max=最大层数 pow=默认强度 good=增益 hard=硬控(有递减) lock=不能移动；stats 由(强度,层数)推导面板；dot=每秒伤害元素(强度=施法者攻击倍率/层) */
interface StatusDef { max: number; pow: number; good?: boolean; hard?: boolean; lock?: boolean; dot?: Element | 'phys'; stats?: (p: number, n: number) => StatMods }
export const STATUS: Record<StatusId, StatusDef> = {
  burn: { max: 5, pow: 0.2, dot: 'fire' }, poison: { max: 8, pow: 0.12, dot: 'wood', stats: () => ({ healing: -0.2 }) }, bleed: { max: 5, pow: 0.18, dot: 'phys' },
  shock: { max: 3, pow: 0.12, dot: 'thunder', stats: () => ({ move: -0.15 }) },
  slow: { max: 1, pow: 0.35, stats: p => ({ move: -Math.min(0.85, p) }) }, root: { max: 1, pow: 1, lock: true }, stun: { max: 1, pow: 1, hard: true, lock: true }, frozen: { max: 1, pow: 1, hard: true, lock: true },
  sleep: { max: 1, pow: 0.5, hard: true, lock: true }, float: { max: 1, pow: 1, hard: true, lock: true }, timestop: { max: 1, pow: 1, hard: true, lock: true },
  fear: { max: 1, pow: 1, hard: true }, charm: { max: 1, pow: 1, hard: true }, blind: { max: 1, pow: 0.5 }, silence: { max: 1, pow: 1 },
  ultmark: { max: ULT_STYLES.mark.layers, pow: 0 }, mark: { max: 5, pow: 0.12, stats: (p, n) => ({ dmgTaken: p * n }) }, armorBreak: { max: 3, pow: 0.2, stats: (p, n) => ({ def: -Math.min(0.8, p * n) }) }, weaken: { max: 3, pow: 0.15, stats: (p, n) => ({ atk: -Math.min(0.7, p * n), spi: -Math.min(0.5, p * n * 0.6) }) },
  wounded: { max: 1, pow: 0.25, stats: p => ({ atk: -p, spi: -p, healing: -0.3 }) },
  haste: { max: 1, pow: 0.25, good: true, stats: p => ({ move: p }) }, regen: { max: 3, pow: 0.02, good: true, stats: (p, n) => ({ regen: p * n }) }, might: { max: 5, pow: 0.15, good: true, stats: (p, n) => ({ atk: p * n, spi: p * n * 0.5 }) },
  fortify: { max: 3, pow: 0.15, good: true, stats: (p, n) => ({ dmgTaken: -Math.min(0.6, p * n), def: p * n }) }, focus: { max: 3, pow: 0.15, good: true, stats: (p, n) => ({ crit: p * n, spRegen: 0.5 }) },
  stealth: { max: 1, pow: 1, good: true }, lucky: { max: 3, pow: 0.25, good: true, stats: (p, n) => ({ luck: p * n, harvest: p * n * 0.4 }) }, warm: { max: 1, pow: 15, good: true, stats: p => ({ coldRes: p }) }, cool: { max: 1, pow: 15, good: true, stats: p => ({ heatRes: p }) },
  feather: { max: 1, pow: 1, good: true }, invuln: { max: 1, pow: 1, good: true }, reflect: { max: 1, pow: 0.3, good: true }, rebirth: { max: 1, pow: 0.3, good: true }, overclock: { max: 1, pow: 0.6, good: true }, farsight: { max: 1, pow: 0.25, good: true },
};
const NO_ACT: StatusId[] = ['stun', 'frozen', 'sleep', 'float', 'timestop', 'fear', 'charm'];
export const getStatus = (u: Unit, id: StatusId, owner?: number): StatusInst | undefined => { for (const s of u.statuses) if (s.id === id && (owner === undefined || owner === s.src) && s.left > 0) return s; return undefined; };
export const hasStatus = (u: Unit, id: StatusId) => getStatus(u, id) !== undefined;
/** 不能出招 */
export const disabled = (u: Unit) => { for (const s of u.statuses) if (s.left > 0 && NO_ACT.includes(s.id)) return true; return false; };
/** 不能移动 */
export const locked = (u: Unit) => { for (const s of u.statuses) if (s.left > 0 && STATUS[s.id].lock) return true; return false; };
export const isBoss = (u: Unit) => u.kind === 'beast' && u.mode === 'boss';
export const goodStatus = (id: StatusId) => !!STATUS[id]?.good;

/** 此刻全部临时加成，一条一个来源。refreshStats 用它求和，sheet 分区原样发给本人，角色界面据此列出来源 */
export function tempGains(u: Unit): TempGain[] {
  const l: TempGain[] = [];
  // 不同阵的减速独立撤销，与普通减速只取最强的一份。
  const slow = u.statuses.reduce<StatusInst | undefined>((best, s) => s.id === 'slow' && (!best || s.power > best.power) ? s : best, undefined);
  for (const x of u.buffs) if (x.stats) l.push({ k: x.id.startsWith('aura:') ? 'aura' : 'buff', n: x.name, s: x.stats });
  for (const s of u.statuses) { if (s.id === 'slow' && s !== slow) continue; const d = STATUS[s.id]; if (d?.stats || d?.lock) l.push({ k: 'status', n: s.id, s: d.stats?.(s.power, s.stack) ?? {}, ...(d.lock && s.left > 0 && { lock: true }) }); }
  if (u.kind === 'player') for (const x of u.save.buffs) l.push({ k: x.food ? 'food' : 'potion', n: x.name, s: x.stats });
  if (u.kind === 'player' && u.ultOn) {
    const excess = l.reduce((n, x) => n + (x.s.atk ?? 0), 0) - ULT_RULE.tempAtk;
    if (excess > 0) l.push({ k: 'buff', n: '变身临时攻击上限', s: { atk: -excess } });
  }
  return l;
}
/** 上次发给本人的临时加成：光环每两秒续一次，内容没变就不重发 */
const sent = new WeakMap<PlayerEnt, string>();
/** 面板 = 基础 × (1 + 临时百分比)；保持生命比例 */
export function refreshStats(u: Unit) {
  const t: StatMods = {}, b = u.base, l = tempGains(u); for (const x of l) addMods(t, x.s);
  const mods = addMods({ ...b.mods }, t); mods.move = locked(u) ? -1 : Math.max(-0.9, mods.move ?? 0);
  const k = (v?: number) => Math.max(0.1, 1 + (v ?? 0)), ratio = u.stats.maxHp > 0 ? u.hp / u.stats.maxHp : 1;
  const maxHp = Math.max(1, b.maxHp * k(t.hp)), old = u.stats.maxHp;
  u.stats = { maxHp, atk: b.atk * k(t.atk), def: b.def * k(t.def), spi: b.spi * k(t.spi), mods };
  if (Math.abs(maxHp - old) > 0.01 && u.hp > 0) u.hp = Math.min(maxHp, Math.max(1, ratio * maxHp));
  if (u.kind === 'player') { const key = JSON.stringify(l); if (sent.get(u) !== key) { sent.set(u, key); u.dirty.add('sheet'); } }
}

const comboPref = (p: PlayerEnt, lo: Loadout) => { if (!Object.keys(p.save.stats).some(k => k.startsWith('combo:'))) return undefined; let best: string | undefined, v = 0; for (const { id } of availableCombos(p.save.beasts, lo)) { const n = p.save.stats['combo:' + id] ?? 0; if (n > v) { v = n; best = id; } } return best; };
/** 重新编译灵阵并写入 base；合体技偏好取当前可用者中 save.stats['combo:<羁绊id>'] 数值最大的（由 combo 命令写入） */
export function recompile(p: PlayerEnt) {
  const lv = p.save.lv, lo = p.save.presets[p.save.preset] ?? {}, prev = new Set(p.compiled.resonances.map(r => r.id));
  p.compiled = compileLoadout(p.save.beasts, lo, { playerLv: lv, wear: p.save.wear ?? {}, combo: comboPref(p, lo), ult: !!p.ultOn, guests: p.attach?.on });
  if (p.attach) delete p.compiled.ult;
  const c = p.compiled, b = heroBase(lv), mods = addMods({}, c.stats), g = games.get(p);
  if (g) for (const id of g.save.tech) addMods(mods, getTech(id)?.unlock?.stats);
  const k = (v?: number) => Math.max(0.1, 1 + (v ?? 0));
  p.lv = lv; p.base = { maxHp: (b.hp + c.flat.hp) * k(mods.hp), atk: (b.atk + c.flat.atk) * k(mods.atk), def: (b.def + c.flat.def) * k(mods.def), spi: (b.spi + c.flat.spi) * k(mods.spi), mods };
  for (const key in p.cds) if (key !== 'basic' && key !== 'dodge' && key !== 'combo' && !(key in c.skills)) delete p.cds[key];
  refreshStats(p); p.rev++; p.dirty.add('loadout'); p.dirty.add('sheet'); p.dirty.add('profile');
  if (g && [...g.worlds.values()].some(w => w.players.has(p.id))) for (const r of c.resonances) if (!prev.has(r.id)) gameOf(p).bus.emit('resonance', { p, id: r.id });
}

export function applyStatus(w: World, tgt: Unit, s: StatusApply & { art?: boolean; field?: boolean }, src?: Unit | null, atk?: number, cast?: import('../ents').CastCtx) {
  const d = STATUS[s.id]; if (!d || tgt.hp <= 0 || tgt.dead || !(s.dur > 0)) return;
  if (s.id === 'stealth' && (uc(tgt).revealedUntil ?? 0) > w.time) return;
  if (s.chance !== undefined && !w.rng.chance(s.chance)) return;
  if (!d.good && s.id !== 'wounded' && hasStatus(tgt, 'invuln')) return;
  let dur = s.dur;
  if (d.hard || s.id === 'root') {
    const st = uc(tgt); if (w.time > st.ctrlUntil) st.ctrlN = 0;
    dur *= [1, 0.65, 0.4, 0.25][Math.min(3, st.ctrlN)] * (isBoss(tgt) ? 0.3 : tgt.kind === 'player' && src?.kind !== 'player' ? 0.6 : 1);
    if (d.hard && tgt.kind === 'player' && tgt.ultOn?.style) dur *= ULT_RULE.hard;
    if (d.hard) { st.ctrlN++; st.ctrlUntil = w.time + dur + 9; } if (dur < 0.1) return;
  }
  const pow = d.dot ? (s.power ?? d.pow) * (atk ?? src?.stats.atk ?? 8) : s.power ?? d.pow, add = Math.max(1, Math.round(s.stack ?? 1));
  const o = tgt.statuses.find(x => x.id === s.id && !!s.field === !!x.field && (s.id !== 'ultmark' && !s.field || x.src === src?.id));
  if (o) { if (d.dot && cast?.round) o.cast = cast; const n = Math.min(d.max, o.stack + add), ch = n !== o.stack || pow > o.power; o.left = Math.max(o.left, dur); o.stack = n; o.power = Math.max(o.power, pow); o.src = src?.id ?? o.src; if (!s.art) delete o.art; if (!ch) return; }
  else tgt.statuses.push({ ...(d.dot && cast?.round && { cast }), id: s.id, left: dur, stack: Math.min(d.max, add), power: pow, src: src?.id, art: s.art, field: s.field });
  if (d.hard && tgt.kind === 'player') { const st = uc(tgt); st.castId++; if (!st.queue?.palm) st.queue = undefined; }
  if (d.stats || d.lock) refreshStats(tgt); w.touch(tgt);
}
export function clearStatus(w: World, tgt: Unit, id: StatusId, owner?: number, field?: boolean) {
  const i = tgt.statuses.findIndex(s => s.id === id && (field === undefined || field === s.field) && (owner === undefined || owner === s.src)); if (i < 0) return; tgt.statuses.splice(i, 1);
  if (id === 'rebirth') uc(tgt).rebirth = undefined; refreshStats(tgt); w.touch(tgt);
}
/** 清除全部减益，返回清除数 */
export function cleanse(w: World, u: Unit): number { const n = u.statuses.length; u.statuses = u.statuses.filter(s => STATUS[s.id].good || s.id === 'wounded'); const k = n - u.statuses.length; if (k) { refreshStats(u); w.touch(u); } return k; }

export function addBuff(w: World, tgt: Unit, b: { id: string; name: string; dur: number; stats?: StatMods; procs?: Proc[]; data?: Record<string, unknown>; src?: number }) {
  if (tgt.dead || !(b.dur > 0)) return;
  const nb: BuffInst = { id: b.id, name: b.name, left: b.dur, stats: b.stats, procs: b.procs, data: b.data, src: b.src }, i = tgt.buffs.findIndex(x => x.id === b.id);
  if (i >= 0) { nb.left = Math.max(nb.left, tgt.buffs[i].left); tgt.buffs[i] = nb; } else { if (tgt.buffs.length >= 24) tgt.buffs.shift(); tgt.buffs.push(nb); }
  if (nb.stats || i >= 0) refreshStats(tgt); if (nb.stats?.capture) w.touch(tgt);   // 结契加成要让界面上的成功率跟着变
}
export function removeBuff(tgt: Unit, id: string) { const i = tgt.buffs.findIndex(b => b.id === id); if (i >= 0) { tgt.buffs.splice(i, 1); refreshStats(tgt); } }

export const syncShield = (w: World, u: Unit) => { const o = u.shield; u.shield = uc(u).shields.reduce((a, s) => a + s.n, 0); if (Math.ceil(o) !== Math.ceil(u.shield)) w.touch(u); };
export function addShield(w: World, tgt: Unit, n: number, dur = 8, art?: 'brace' | 'variant', src?: number) {
  if (tgt.hp <= 0 || tgt.dead || !(n > 0) || !Number.isFinite(n)) return;
  const s = uc(tgt), room = tgt.stats.maxHp * 1.2 - tgt.shield;
  const old = art && s.shields.find(v => v.art === art && v.until > w.time);
  if (old) {
    if (n >= old.n) { old.n = Math.min(n, old.n + Math.max(0, room)); old.src = src; }
    old.until = Math.max(old.until, w.time + dur);
  } else if (room > 0) s.shields.push({ n: Math.min(n, room), until: w.time + dur, art, src });
  else return;
  s.shields.sort((a, b) => a.until - b.until); syncShield(w, tgt);
}
/** 护盾吸收，返回剩余伤害 */
export function soak(w: World, tgt: Unit, n: number): number {
  const l = uc(tgt).shields; if (!l.length) { if (tgt.shield > 0) { const a = Math.min(tgt.shield, n); tgt.shield -= a; w.touch(tgt); return n - a; } return n; }
  while (n > 0 && l.length) { const a = Math.min(l[0].n, n); l[0].n -= a; n -= a; if (l[0].n <= 0.01) l.shift(); }
  syncShield(w, tgt); return n;
}

/** 每 tick：状态/增益/护盾/附着 到期与衰减。返回 dot 列表由 damage.ts 结算 */
export function tickUnitTimers(w: World, u: Unit, dt: number) {
  let dirty = false, touch = false;
  if (u.statuses.length) {
    for (const s of u.statuses) s.left -= dt;
    if (u.statuses.some(s => s.left <= 0)) { for (const s of u.statuses) if (s.left <= 0) { if (STATUS[s.id].stats || STATUS[s.id].lock) dirty = true; if (s.id === 'rebirth') uc(u).rebirth = undefined; } u.statuses = u.statuses.filter(s => s.left > 0); touch = true; }
  }
  if (u.buffs.length) { for (const b of u.buffs) b.left -= dt; if (u.buffs.some(b => b.left <= 0)) { touch ||= u.buffs.some(b => b.left <= 0 && b.stats?.capture); u.buffs = u.buffs.filter(b => b.left > 0); dirty = true; } }
  if (dirty) refreshStats(u); if (touch) w.touch(u);
  const s = uc(u); if (s.shields.length && s.shields[0].until <= w.time) { s.shields = s.shields.filter(x => x.until > w.time); syncShield(w, u); }
  for (const e in u.gauges) { const k = e as Element, v = u.gauges[k]! - dt * 0.125; if (v <= 0.05) { delete u.gauges[k]; w.touch(u); } else u.gauges[k] = v; }
}

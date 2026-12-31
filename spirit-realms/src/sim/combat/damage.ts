import { ATTACH } from '../../shared/data/attach';
import { LINK_FLOW } from './rules';
import { artHit, artKill, braceHurt } from './ultimate';
import { ULT_RULE, ULT_STYLES, markBonus, spiritCount } from '../../shared/data/ult-styles';
/** 伤害 / 治疗 / 触发器 / 死亡 */
import type { Element, Payload, Proc, ProcEvent } from '../../shared/types';
import { MORPH, QI, TICK_RATE, ULT_MAX } from '../../shared/constants';
import { clamp } from '../../shared/math';
import { damage, elemMul } from '../../shared/formulas';
import type { CastCtx, PlayerEnt, RaiderEnt, SummonEnt, Unit } from '../ents';
import { games, svc } from '../services';
import type { World } from '../world';
import { cs, here, hyp, MAX_DEPTH, playerSide, uc } from './state';
import { addBuff, addShield, applyStatus, clearStatus, getStatus, goodStatus, hasStatus, isBoss, soak, STATUS } from './status';
import { elOf, hostile, isAlly, isFoe, type Pt } from './geom';
import { applyElement } from './react';
import { castOps } from './ops';
import { push } from './motion';
import { summonDied } from './summon';
import { clearForms } from './stance';

export function makeCtx(c: Unit | null, el: Element, o: Partial<CastCtx> = {}): CastCtx {
  const rot = o.rot ?? c?.rot ?? 0, x = o.ox ?? c?.x ?? 0, y = o.oy ?? c?.y ?? 0, z = o.oz ?? c?.z ?? 0;
  const r: CastCtx = { key: 'proc', atk: c ? c.stats.atk * (c.kind === 'beast' ? c.atkMul || 1 : 1) : 10, spi: c?.stats.spi ?? 10, element: el, ax: x + Math.sin(rot) * 6, ay: y, az: z + Math.cos(rot) * 6, procs: [], depth: 0, mul: 1, ox: x, oy: y, oz: z, rot };
  for (const k in o) { const v = o[k as keyof CastCtx]; if (v !== undefined) (r as unknown as Record<string, unknown>)[k] = v; }
  if (c?.kind === 'player' && ['weapon', 'armor', 'wing', 'relic', 'combo'].includes(r.key)) r.extend ??= { used: false };
  if (c?.kind === 'player' && c.attach) r.round ??= { crack: 0, seen: new Set() };
  if (r.key === 'facility') r.fac = true; return r;
}
/** 归属的玩家实体（自己/随行主人/召唤者） */
export function ownerPlayer(w: World, u: Unit | null | undefined): PlayerEnt | undefined {
  for (let i = 0; u && i < 3; i++) { if (u.kind === 'player') return u; const o: number | undefined = u.kind === 'summon' || u.kind === 'beast' ? u.owner : undefined; u = o === undefined ? undefined : w.unit(o); } return undefined;
}
/** 召唤物的主人（触发器以主人名义施放） */
export const master = (w: World, u: Unit): Unit => { if (u.kind !== 'summon') return u; const o = w.unit(u.owner); return o && o.hp > 0 ? o : u; };

/** 真气：四主位有两只以上灵兽才攒。攒满的那一下给本人一声提示；界面看 Vitals.ult 与 compiled.ult */
export function addUlt(p: PlayerEnt, n: number) {
  if (p.ultOn || p.hp <= 0 || !p.compiled.ult || !(n > 0) || p.ult >= ULT_MAX) return;
  p.ult = clamp(p.ult + n * (1 + (p.stats.mods.ultGain ?? 0)), 0, ULT_MAX); if (p.ult >= ULT_MAX) games.get(p)?.send(p, { m: 'fx', e: [{ f: 'sfx', s: 'ult_ready' }] });
}
export function gainUlt(w: World, u: Unit | null, n: number) {
  const p = ownerPlayer(w, u); if (!p || p.attach) return; const s = uc(p); s.ultBudget = Math.min(QI.rate * QI.burst, s.ultBudget + (w.time - s.ultT) * QI.rate); s.ultT = w.time;
  const k = Math.min(n * (u === p ? 1 : 0.4), s.ultBudget); if (k > 0) { s.ultBudget -= k; addUlt(p, k); }
}

/** 世界各有时钟，用整局帧号算滚动窗口，过界门也不重置。只记实际加上的部分。 */
function extendUlt(w: World, p: PlayerEnt, tgt: Unit, sec: number, kill = false) {
  const o = p.ultOn, rule = MORPH.extend;
  if (!o || !here(w, p) || o.rise !== undefined || o.left <= 0 || p.hp <= 0 || !hostile(p, tgt) || tgt.kind === 'beast' && tgt.sp === 'dummy') return;
  const tick = w.game.tickN;
  if (!kill) {
    while (o.recent.length && tick - o.recent[0].tick >= rule.window * TICK_RATE) o.recent.shift();
    sec = Math.min(sec, rule.limit - o.recent.reduce((n, h) => n + h.sec, 0));
  }
  sec = Math.min(sec, o.base - o.left, rule.max - o.base - o.added); if (sec < 1e-6) return;
  if (!kill) o.recent.push({ tick, sec });
  o.left += sec; o.added += sec; const buff = p.buffs.find(b => b.id === 'ult'); if (buff) buff.left += sec;
}

/** 这条追加干不干砍凿割的活 */
const WORKS = new WeakMap<Proc, boolean>();
const works = (p: Proc) => { let k = WORKS.get(p); if (k === undefined) WORKS.set(p, k = /"(chop|mine|reap)":/.test(JSON.stringify(p.ops))); return k; };
/**
 * 触发器：技能自带(ctx.procs) + 灵阵被动 + 增益携带。depth 与 chain 双重限制，绝不无限连锁。
 * tool=挥工具打中了资源：只引出幻技挂在身上的、会干活的「每次普攻」追加（剑阵、红刃、金钱镖一类），这些生活作用不因换了工具而落空
 */
export function fireProcs(w: World, u0: Unit | null, ev: ProcEvent, at: Pt, ctx?: CastCtx, tgt?: Unit, stroke = false, tool = false) {
  if (!u0 || ctx?.follow || (ctx && ctx.depth >= MAX_DEPTH)) return; const u = master(w, u0); if (u.hp <= 0 || u.dead) return;
  const run = (list: CastCtx['procs'] | undefined, passive: boolean, source: string, bond?: CastCtx['bond']) => {
    if (list) for (const p of list) {
      if (p.on !== ev || (stroke && !p.stroke) || (tool && !works(p)) || ctx?.chain?.includes(p)) continue;
      const key = w.game.opts.attach ? `proc:${source}:${p.on}:${p.desc || list.indexOf(p)}` : p;
      const icd = uc(u).icd, last = icd.get(key) ?? -99; if (w.time - last < (p.icd ?? (ev === 'hit' || ev === 'crit' ? 0.2 : 0))) continue;
      const ch = (p.chance ?? 1) * (ctx && ctx.depth > 0 ? 0.6 ** ctx.depth : 1); if (ch < 1 && !w.rng.chance(ch)) continue; icd.set(key, w.time);
      const comp = (u as PlayerEnt | RaiderEnt).compiled, b = ctx && !passive ? ctx : makeCtx(u, ctx?.element ?? comp?.basic.element ?? u.element ?? 'wood', { round: ctx?.round, world: ctx?.world, ax: ctx?.ax, ay: ctx?.ay, az: ctx?.az, rot: ctx?.rot, prism: undefined, fac: ctx?.fac, idle: ctx?.idle, skillId: ctx?.skillId, species: ctx?.species });
      const c: CastCtx = { ...b, bond, key: 'proc', nested: true, ox: at.x, oy: at.y, oz: at.z, depth: (ctx?.depth ?? 0) + 1, chain: [...(ctx?.chain ?? []), p], target: tgt?.id ?? b.target };
      if (tgt) { c.ax = tgt.x; c.ay = tgt.y; c.az = tgt.z; if (hyp(tgt.x - u.x, tgt.z - u.z) > 0.3) c.rot = Math.atan2(tgt.x - u.x, tgt.z - u.z); }
      castOps(w, u, p.ops, c);
    }
  };
  if (!tool) { run(ctx?.procs, false, ctx?.skillId ?? 'skill'); run((u as PlayerEnt | RaiderEnt).compiled?.procs, true, 'passive'); }
  for (const b of [...u.buffs]) if (b.procs) { const a = uc(u).armor?.bond; run(b.procs, true, b.id, a?.owns(b) ? a : undefined); }
}

/** 伤害数字：同一 tick 内对同一目标的同元素伤害合并成一个数字 */
function num(w: World, t: Unit, n: number, el: Element | undefined, crit: boolean, src: Unit | null) {
  const m = cs(w).nums, k = `${t.id}|${el}|${crit}|${src?.id}`, old = m?.get(k); if (old) { old.n += Math.max(1, Math.ceil(n)); return; }
  const e = { f: 'dmg' as const, id: t.id, n: Math.max(1, Math.ceil(n)), crit: crit || undefined, el, src: src?.id, x: t.x, y: t.y + t.height, z: t.z }; m?.set(k, e); w.fx(e);
}
// 神力与破绽各自都能叠层，幻技刷新后两边常驻，合乘的部分共用上限。
export const exposedMul = (p: PlayerEnt, u: Unit) => Math.min(Math.max(.1, 1 + (u.stats.mods.dmgTaken ?? 0)), ULT_RULE.stacked * p.base.atk / Math.max(p.base.atk, p.stats.atk));
interface DealOpt { src?: Unit | null; el?: Element; crit?: boolean; silent?: boolean; trueDmg?: boolean; ctx?: CastCtx; dot?: boolean; echo?: boolean }
/** 扣血核心：无敌 → 梦境延伤 → 灵链分担 → 护盾 → 涅槃 → 死亡 */
export function deal(w: World, tgt: Unit, n: number, o: DealOpt = {}): number {
  if (tgt.hp <= 0 || tgt.dead || !(n > 0) || !Number.isFinite(n)) return 0; const src = o.src ?? null;
  if (hasStatus(tgt, 'invuln') && !(o.trueDmg && !src)) return 0;
  if (src?.kind === 'player' && !src.ultOn && (uc(src).flow ?? 0) > w.time && !o.trueDmg) n *= 1 + LINK_FLOW;
  const guard = tgt.kind === 'player' && tgt.ultOn?.style ? tgt.ultOn : undefined;
  if (guard && !o.trueDmg) {
    n *= ULT_RULE.taken;
    if (guard.style === 'pack') n *= 1 - spiritCount(guard.seg ?? 0) * ULT_STYLES.pack.resistEach;
  }
  const st = uc(tgt), dream = tgt.buffs.find(b => b.id === 'dream');
  if (dream?.data && !o.trueDmg) { dream.data.acc = ((dream.data.acc as number) ?? 0) + n; dream.data.src = src; w.fx({ f: 'dmg', id: tgt.id, n: Math.ceil(n), crit: o.crit, el: o.el, src: src?.id, x: tgt.x, y: tgt.y + tgt.height, z: tgt.z }); return n; }
  if (!o.dot && !o.trueDmg && hasStatus(tgt, 'sleep')) clearStatus(w, tgt, 'sleep');
  if (st.link && !o.echo && !o.trueDmg) {
    const g = st.link.until > w.time ? st.link.group.filter(x => x !== tgt && here(w, x) && x.hp > 0 && hyp(x.x - tgt.x, x.z - tgt.z) < 40) : [];
    if (g.length) { const part = n * 0.5 / g.length; for (const x of g) deal(w, x, Math.min(part, Math.max(0, x.hp - 1)), { el: o.el, src, echo: true }); n *= 0.5; }
  }
  // 界主每位挑战者独立消化爆发，留出起手余量。越级回访逐渐解除减免。
  if (tgt.kind === 'beast' && tgt.mode === 'boss' && !w.tier && !o.trueDmg && src) {
    const p = ownerPlayer(w, src);
    if (p && p.lv < tgt.lv + 12) {
      const hp = tgt.stats.maxHp, key = 'burst:' + p.id, rate = hp * .014;
      const credit = Math.min(hp * .065, (w.time - (st.icd.get(key) ?? -99)) * rate);
      const over = Math.max(0, n - credit);
      st.icd.set(key, w.time - Math.max(0, credit - n) / rate);
      n -= over * .95 * clamp((tgt.lv + 12 - p.lv) / 10, 0, 1);
    }
  }
  let full = n; if (!o.trueDmg) n = soak(w, tgt, n);
  if (tgt.kind === 'player' && tgt.attach && src && !o.trueDmg && hostile(src, tgt)) {
    const hp = tgt.stats.maxHp, rate = ATTACH.rate * hp;
    const credit = Math.min(ATTACH.burst * hp, (w.time - (st.icd.get('guard') ?? -99)) * rate);
    const raw = n; n = Math.min(n, credit); st.icd.set('guard', w.time - (credit - n) / rate);
    // 低血量仍给新手回旋余地，但不能永远只扣剩余气血的几分之一。
    n *= clamp(tgt.hp / (hp * ATTACH.mercy), .25, 1);
    full -= raw - n;
  }
  // 盾全挡住也算接招，灵链分伤、反射、场域跳伤和环境伤不算。
  if (guard?.style === 'brace' && tgt.kind === 'player' && src && hostile(src, tgt) && here(w, src)
    && !o.echo && !o.dot && !o.trueDmg && !o.ctx?.periodic && o.ctx?.key !== 'reaction') braceHurt(w, tgt);
  if (st.armor && n < full) st.armor.blocked = true;
  if (st.follow?.slot === 'armor' && n < full) st.follow.blocked = true;
  if (tgt.kind === 'beast' && tgt.ai.mercy > w.time) n = Math.min(n, Math.max(0, tgt.hp - 1));   // 契符正飞向它、或刚挣脱：留一口气，免得误杀
  if (n > 0 && src?.kind === 'player' && src.ultOn && o.ctx && !o.dot && !o.echo && isFoe(src, o.ctx, tgt) && !(tgt.kind === 'beast' && tgt.sp === 'dummy')) {
    const c = o.ctx;
    if (src.ultOn.style) artHit(w, src, tgt, c);
    if (c.key === 'basic' && !c.periodic && !c.skillId?.startsWith('tool:')) {
      if (!c.extend?.used) extendUlt(w, src, tgt, MORPH.extend.basic);
      if (c.extend) c.extend.used = true;
    }
    else if (c.extend && !c.extend.used && c.key !== 'proc') { c.extend.used = true; extendUlt(w, src, tgt, MORPH.extend.skill); }
  }
  // 不能靠一次超额伤害绕开敲裂上限，保留最后一口气，敲裂仍按完整伤害算。
  if (tgt.kind === 'raider' && tgt.guard && tgt.guard.parts.length > 1) n = Math.min(n, Math.max(0, tgt.hp - 1));
  if (tgt.kind === 'player' && tgt.attach?.tour?.startsWith('rob')) n = Math.min(n, Math.max(0, tgt.hp - 1));
  tgt.hp -= n; tgt.lastHurt = w.time;
  if (src) {
    tgt.lastHurtBy = src.id; tgt.lastCombat = w.time; src.lastCombat = w.time; const p = ownerPlayer(w, src);
    if (p) { p.lastCombat = w.time; if (tgt !== p) tgt.dmgBy[p.id] = (tgt.dmgBy[p.id] ?? 0) + full; }
  }
  if (!o.silent) num(w, tgt, full, o.el, !!o.crit, src);
  if (!guard && tgt.animLock <= 0 && !o.dot && full > tgt.stats.maxHp * 0.04) { tgt.anim = 'hurt'; tgt.animLock = 0.2; }
  w.game.bus.emit('damage', { w, src, tgt, n: full, lost: n, el: o.el, crit: !!o.crit, ctx: o.ctx });
  if (tgt.hp <= 0) {
    const rb = getStatus(tgt, 'rebirth');
    if (rb) {
      const r = st.rebirth; tgt.hp = Math.max(1, tgt.stats.maxHp * clamp(rb.power, 0.05, 1)); clearStatus(w, tgt, 'rebirth'); applyStatus(w, tgt, { id: 'invuln', dur: 1.5 });
      w.fx({ f: 'magic', s: 'rebirth', x: tgt.x, y: tgt.y, z: tgt.z, el: r?.ctx.element ?? 'fire' });
      if (r?.ops.length) castOps(w, tgt, r.ops, { ...r.ctx, nested: true, ox: tgt.x, oy: tgt.y, oz: tgt.z, depth: r.ctx.depth + 1 }); return full;
    }
    die(w, tgt, src, o.ctx); return full;
  }
  if (tgt.kind === 'player') gainUlt(w, tgt, QI.hurt);
  if (src && !o.dot && !o.echo && src !== tgt) {
    const rf = getStatus(tgt, 'reflect'); if (rf && here(w, src)) deal(w, src, full * rf.power, { src: tgt, el: o.el, echo: true });
    if (!tgt.dead && tgt.hp > 0) fireProcs(w, tgt, 'hurt', tgt, o.ctx && o.ctx.depth > 0 ? makeCtx(tgt, tgt.element ?? 'wood', { depth: o.ctx.depth, chain: o.ctx.chain, round: o.ctx.round }) : undefined, src);
  }
  return full;
}
function die(w: World, tgt: Unit, src: Unit | null, ctx?: CastCtx) {
  if (tgt.kind === 'player') { clearForms(w, tgt); }
  tgt.hp = 0; const l = cs(w).deaths; if (tgt.kind !== 'summon') { l.push({ x: tgt.x, z: tgt.z, t: w.time, by: new Set() }); if (l.length > 60) l.shift(); }
  if (tgt.kind === 'summon') { summonDied(w, tgt as SummonEnt); return; }
  if (src && src !== tgt) {
    fireProcs(w, src, 'kill', { x: tgt.x, y: tgt.y, z: tgt.z }, ctx, tgt); const p = ownerPlayer(w, src);
    if (p) {
      if (p.ultOn?.style && hostile(p, tgt) && !(tgt.kind === 'beast' && tgt.sp === 'dummy')) artKill(w, p);
      const boss = isBoss(tgt); extendUlt(w, p, tgt, boss ? MORPH.extend.boss : MORPH.extend.kill, true); addUlt(p, boss ? QI.boss : QI.kill); }
  }
  svc.unitDied(w, tgt, src);
}
export const hurt = (w: World, tgt: Unit, n: number, o: Parameters<typeof svc.hurt>[3] = {}): number => {
  if (!o.trueDmg) { const m = tgt.stats.mods; n *= Math.max(0.1, 1 + (m.dmgTaken ?? 0)) * (o.el ? clamp(1 - (m[`res_${o.el}`] ?? 0), 0.1, 2) : 1); } return deal(w, tgt, n, { ...o, dot: !o.src });
};

export function heal(w: World, src: Unit | null, tgt: Unit, n: number, echo = false) {
  if (tgt.hp <= 0 || tgt.dead || !(n > 0) || !Number.isFinite(n)) return;
  if (!echo) n *= Math.max(0, 1 + (src?.stats.mods.healing ?? 0) * (src === tgt ? 0 : 1) + (tgt.stats.mods.healing ?? 0));
  const v = Math.min(n, tgt.stats.maxHp - tgt.hp); tgt.hp += v;
  if (v >= 0.5) w.fx({ f: 'dmg', id: tgt.id, n: Math.ceil(v), heal: true, src: src?.id, x: tgt.x, y: tgt.y + tgt.height, z: tgt.z });
  const l = uc(tgt).link; if (l && !echo && l.until > w.time) for (const x of l.group) if (x !== tgt && here(w, x)) heal(w, src, x, n * 0.4, true);
}
/** 对友方结算：治疗、护盾、增益状态 */
export function help(w: World, src: Unit | null, tgt: Unit, pl: Payload, ctx: CastCtx) {
  const k = ctx.spi * ctx.mul; if (pl.heal) heal(w, src, tgt, pl.heal * k); if (pl.shield) addShield(w, tgt, pl.shield * k * (1 + (src?.stats.mods.healing ?? 0) * 0.5));
  for (const s of pl.status ?? []) if (goodStatus(s.id)) applyStatus(w, tgt, s, src, ctx.atk);
}

/** 命中：对敌伤害 / 对友增益。返回实际伤害。击退方向 = 由 ctx 原点指向目标 */
export function hit(w: World, src: Unit | null, tgt: Unit, pl: Payload, ctx: CastCtx): number {
  if (!isFoe(src, ctx, tgt)) { if (!ctx.follow && isAlly(src, ctx, tgt)) help(w, src, tgt, pl, ctx); return 0; }
  const el = elOf(pl, ctx), st = uc(tgt), at = { x: tgt.x, y: tgt.y + Math.min(tgt.height * 0.5, 3), z: tgt.z };
  if (st.parry && st.parry.until > w.time && src && src !== tgt && pl.power > 0) {
    const p = st.parry; if (--p.n <= 0) { st.parry = undefined; tgt.buffs = tgt.buffs.filter(b => b.id !== 'parry'); }
    w.fx({ f: 'text', x: tgt.x, y: tgt.y + tgt.height + 0.4, z: tgt.z, text: '弹反', color: '#ffe27a' }); w.fx({ f: 'sfx', s: 'parry', x: tgt.x, y: tgt.y, z: tgt.z });
    if (!p.ctx.nested || p.ctx.depth < MAX_DEPTH) { const a = Math.atan2(src.x - tgt.x, src.z - tgt.z); castOps(w, tgt, p.ops, { ...p.ctx, depth: p.ctx.depth + 1, target: src.id, ax: src.x, ay: src.y, az: src.z, rot: a, ox: tgt.x, oy: tgt.y, oz: tgt.z, nested: false }); }
    return 0;
  }
  if (hasStatus(tgt, 'invuln')) { if (pl.power > 0) w.fx({ f: 'dmg', id: tgt.id, n: 0, x: tgt.x, y: tgt.y + tgt.height, z: tgt.z }); return 0; }
  if (src && pl.power > 0) { const b = getStatus(src, 'blind'); if (b && w.rng.chance(b.power)) { w.fx({ f: 'dmg', id: tgt.id, n: 0, x: tgt.x, y: tgt.y + tgt.height, z: tgt.z }); return 0; } }
  let dealt = 0, crit = false; const sm = src?.stats.mods ?? {}, tm = tgt.stats.mods, boss = isBoss(tgt);
  if (pl.power > 0) {
    let n = damage(ctx.atk * ctx.mul, pl.power, tgt.stats.def, elemMul(el, tgt.element, tgt.element2)) * Math.max(0.1, 1 + (sm.dmgDealt ?? 0) + (sm[`dmg_${el}`] ?? 0)) * Math.max(0.1, 1 + (tm.dmgTaken ?? 0)) * clamp(1 - (tm[`res_${el}`] ?? 0), 0.1, 2) * w.rng.range(0.95, 1.05);
    const hid = src && getStatus(src, 'stealth'), froze = hasStatus(tgt, 'frozen'), sleep = hasStatus(tgt, 'sleep');
    crit = !!hid || w.rng.chance(0.05 + (sm.crit ?? 0) + (pl.crit ?? 0)); if (crit) n *= Math.max(1.1, 1.5 + (sm.critDmg ?? 0) + (pl.critDmg ?? 0));
    if (hid) { n *= 1.3; hid.left = Math.min(hid.left, 0.25); } if (sleep) n *= 1.5;
    if (froze && (el === 'rock' || pl.power >= 2.2)) { n *= 1.5; clearStatus(w, tgt, 'frozen'); w.fx({ f: 'magic', s: 'shatter', x: at.x, y: at.y, z: at.z, el: 'ice' }); }
    if (src?.kind === 'player' && tgt.kind === 'player') n *= 0.45;
    if (pl.execute && tgt.hp / tgt.stats.maxHp < pl.execute) { if (boss || tgt.kind === 'player') n *= 2; else { n = Math.max(n, tgt.hp + tgt.shield + 1); w.fx({ f: 'text', x: at.x, y: tgt.y + tgt.height + 0.5, z: at.z, text: '斩', color: '#ff5a5a' }); } }
    if (src?.kind === 'player' && src.ultOn?.style) {
      const art = uc(src).art!;
      const exposed = tm.dmgTaken ?? 0;
      if (exposed > 0) n *= exposedMul(src, tgt) / (1 + exposed);
      n *= ULT_STYLES[art.gauge.style].base * art.awakened;
      if (art.recent.length > ULT_RULE.chainLimit && art.recent[0] > w.time - ULT_RULE.chainWindow && (ctx.key !== 'basic' || ctx.follow)) n *= ULT_RULE.chainPower;
      if (art.gauge.style === 'mark') n *= markBonus(art.marks.size);
    }
    dealt = deal(w, tgt, n, { src, el, crit, ctx });
    if (dealt > 0 && ctx.key === 'basic') ctx.originalHits?.add(tgt.id);
    const lee = (pl.leech ?? 0) + (sm.leech ?? 0); if (src && lee > 0 && dealt > 0) heal(w, src, master(w, src), Math.min(dealt, tgt.stats.maxHp) * lee);
    if (src && dealt > 0) { gainUlt(w, src, ctx.key === 'basic' ? QI.basic : ctx.depth ? QI.nested : QI.skill); fireProcs(w, src, 'hit', at, ctx, tgt); if (crit) fireProcs(w, src, 'crit', at, ctx, tgt); }
  }
  if (tgt.hp <= 0 || tgt.dead) return dealt;
  if (pl.knock || pl.lift) { let dx = tgt.x - ctx.ox, dz = tgt.z - ctx.oz; const d = hyp(dx, dz); if (d < 0.05) { dx = Math.sin(ctx.rot); dz = Math.cos(ctx.rot); } else { dx /= d; dz /= d; } let k = pl.knock ?? 0; if (k < 0) k = -Math.min(-k, Math.max(0, d - 0.6)); push(w, tgt, dx * k, dz * k, pl.lift ?? 0); }
  for (const s of pl.status ?? []) if (!STATUS[s.id]?.good) applyStatus(w, tgt, s, src, ctx.atk * ctx.mul, ctx);
  if (pl.world?.lure && tgt.kind === 'beast' && tgt.mode === 'wild' && playerSide(src, ctx)) {
    const v = pl.world.lure * (ctx.world ?? 1) * ctx.mul; addBuff(w, tgt, { id: 'lure', name: '迷醉', dur: 8, stats: { capture: Math.min(0.25, 0.08 * v) } }); if (!(pl.power > 0)) tgt.tame = Math.min(100, tgt.tame + v * 2);
  }
  const g = pl.gauge ?? (ctx.key === 'reaction' ? 0 : 1); if (g > 0) applyElement(w, tgt, el, g, src, ctx);
  if (pl.infuse) for (const i of pl.infuse) if (tgt.hp > 0 && i.element !== el) applyElement(w, tgt, i.element, i.gauge, src, ctx);
  return dealt;
}

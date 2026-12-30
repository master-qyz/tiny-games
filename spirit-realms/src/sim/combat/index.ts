import { clearArt, startArt } from './ultimate';
/** 战斗/技能引擎入口：注册服务与命令，按固定次序推进一切持续效果 */
import { clearForms } from './stance';
import type { Element } from '../../shared/types';
import { MORPH, QI } from '../../shared/constants';
import { elemMul } from '../../shared/formulas';
import { clamp } from '../../shared/math';
import type { CastCtx, PlayerEnt, Unit } from '../ents';
import { onGroundFx } from '../registry';
import { svc } from '../services';
import type { System, World } from '../world';
import { cs, here, resetUnit, uc } from './state';
import { addBuff, addShield, applyStatus, clearStatus, getStatus, hasStatus, recompile, refreshStats, removeBuff, STATUS, tickUnitTimers } from './status';
import { hostile, type Pt } from './geom';
import { addUlt, deal, fireProcs, gainUlt, heal, hit, hurt, makeCtx } from './damage';
import { applyElement, tickZoneReactions, wet } from './react';
import { castOps } from './ops';
import { tickProjs } from './proj';
import { dropFollowers, tickBeams, tickOrbits, tickTraps, tickZones } from './area';
import { platform, prunePlatforms, tickSummons, tickWalls } from './summon';
import { tickRifts } from './special';
import { clearMotion, integrate, sampleTrail, tickDash } from './motion';
import { endUlt, basicAttack, castSkill, dodge, tickPlayer } from './player';

Object.assign(svc, { makeCtx, castOps, castSkill, basicAttack, hit, hurt, heal: (w: World, src: Unit | null, tgt: Unit, n: number) => heal(w, src, tgt, n), addShield, applyStatus, clearStatus, hasStatus, applyElement, addBuff, refreshStats, hostile, recompile, addUlt, toolStruck: (w: World, p: PlayerEnt, at: Pt, ctx: CastCtx) => fireProcs(w, p, 'basic', p, { ...ctx, ax: at.x, ay: at.y + 0.8, az: at.z }, undefined, false, true) });

const DOT_EVERY = 0.5, WET_EVERY = 1.5;
/** 冰寒之力落在水面：冻出可行走的浮冰（冰系冻海成路） */
onGroundFx((w, src, x, z, r, fx, ctx) => {
  const t = w.terrain, chill = fx.chill ?? 0; if (chill < 0.45 || t.water === null || !ctx) return; const R = clamp(r, 1.2, 5); let px = x, pz = z;
  if (!w.isWater(x, z)) { let ok = false; for (let i = 0; i < 8 && !ok; i++) { const a = i / 8 * Math.PI * 2, qx = x + Math.sin(a) * r * 0.7, qz = z + Math.cos(a) * r * 0.7; if (w.isWater(qx, qz)) { px = qx; pz = qz; ok = true; } } if (!ok) return; }
  platform(w, src, { op: 'platform', kind: 'ice', radius: R, dur: 0 }, 'ice', px, t.water + 0.05, pz, clamp(8 + chill * 5, 8, 30), ctx);
});

/** 持续伤害：每 0.5s 结算一次，受承伤/抗性/克制影响，不触发受击类效果 */
function tickDots(w: World, u: Unit) {
  for (const s of [...u.statuses]) {
    const d = STATUS[s.id]?.dot; if (!d || s.left <= 0) continue; const el = d === 'phys' ? undefined : d as Element, m = u.stats.mods, src = w.unit(s.src) ?? null;
    if (s.id === 'shock' && w.rng.chance(0.1 * s.stack)) applyStatus(w, u, { id: 'stun', dur: 0.35 }, src);
    deal(w, u, s.power * s.stack * DOT_EVERY * Math.max(0.1, 1 + (m.dmgTaken ?? 0)) * (el ? clamp(1 - (m[`res_${el}`] ?? 0), 0.1, 2) * elemMul(el, u.element, u.element2) : 1) * (src?.kind === 'player' && u.kind === 'player' ? 0.45 : 1), { src: src && here(w, src) && src !== u ? src : null, el, dot: true, ctx: s.cast }); if (u.hp <= 0) return;
  }
}
function tickUnit(w: World, u: Unit, dt: number) {
  tickUnitTimers(w, u, dt); const s = uc(u);
  if (u.hp > 0) {
    if (w.time >= s.dotAt) { s.dotAt = w.time + DOT_EVERY; if (u.statuses.length) tickDots(w, u); const g = u.stats.mods.regen ?? 0; if (u.hp > 0 && g && u.hp < u.stats.maxHp) u.hp = clamp(u.hp + u.stats.maxHp * g * DOT_EVERY * Math.max(0, 1 + (u.stats.mods.healing ?? 0)), 1, u.stats.maxHp); }
    if (u.kind === 'player' || u.kind === 'raider') { const k = dt * (1 + (getStatus(u, 'overclock')?.power ?? 0)), flow = u.ultOn ? MORPH.flow : 1; for (const c in u.cds) { const v = u.cds[c] - (c === 'dodge' ? dt : c === 'basic' ? k : k * flow); if (v > 0) u.cds[c] = v; else delete u.cds[c]; } }
    sampleTrail(w, u);
  }
  tickDash(w, u, dt); integrate(w, u, dt); if (u.kind === 'player') tickPlayer(w, u, dt);
}
/** 雨水与水域给单位挂水：可与任何元素即时反应；雨中灼烧更快熄灭 */
function tickWet(w: World) {
  const c = cs(w); if (w.time < c.rainAt) return; c.rainAt = w.time + WET_EVERY; const rain = wet(w), lvl = w.terrain.water; if (!rain && lvl === null) return;
  for (const u of w.units.values()) {
    if (u.hp <= 0 || u.dead) continue; const swim = lvl !== null && u.y < lvl - 0.1 && w.isWater(u.x, u.z);
    if (!swim && !(rain && w.ground(u.x, u.z) < u.y + u.height + 0.5)) continue; applyElement(w, u, 'water', swim ? 0.8 : 0.5, null); const b = getStatus(u, 'burn'); if (b) b.left -= swim ? 3 : 1;
  }
}
/** 离开世界：收回跟随效果与召唤物，清空私有状态（各实例时间轴不同） */
function leave(w: World, p: PlayerEnt) {
  clearForms(w, p); clearArt(w, p);
  dropFollowers(w, p); clearMotion(w, p); const c = cs(w); for (const id of c.summons) { const s = w.unit(id); if (s?.kind === 'summon' && s.owner === p.id) { s.dead = true; w.fx({ f: 'die', id, x: s.x, y: s.y, z: s.z }); } }
  for (const r of c.rifts) for (const id of [r.a, r.b]) { const e = w.get(id) as { owner?: number; dead?: boolean } | undefined; if (e && e.owner === p.id) e.dead = true; }
  for (const id of ['burrow', 'parry', 'absorb', 'link', 'dream', 'bubble']) removeBuff(p, id); if (p.ultOn) p.ultOn.rise = undefined; /* 动作做到一半换了世界：不再补放，持续时间从此刻起算 */ const ulting = uc(p).ulting; resetUnit(p); uc(p).ulting = ulting; p.shield = 0; p.gauges = {}; p.comboStep = 0; p.comboAt = -9; p.ramp = {}; p.animLock = 0; p.lastCombat = p.lastHurt = -99;
  const n = p.statuses.length; p.statuses = p.statuses.filter(s => !s.art && !STATUS[s.id].lock && !STATUS[s.id].hard && s.id !== 'rebirth'); if (n !== p.statuses.length) refreshStats(p);
}

export const combatSystem: System = {
  id: 'combat',
  register(g) {
    g.bus.on('ride', ({ p }) => { const w = g.worldOf(p); if (p.ultOn?.style) endUlt(w, p); else clearForms(w, p); });
    g.on('attack', (p, c, w) => { basicAttack(w, p, c.aim); });
    g.on('cast', (p, c, w) => {
      // 起势中同一命令还会更新瞄准，只有真实击拍要校验按下沿。
      if (c.key === 'ult' && p.ultOn?.style === 'beat' && p.ultOn.rise === undefined && (c.press == null || c.at == null)) return;
      castSkill(w, p, c.key, c.aim, c);
    });
    g.on('dodge', (p, c, w) => { dodge(w, p, c.rot); });
    g.bus.on('enterWorld', ({ p, w }) => { if (p.ultOn && !uc(p).art) startArt(w, p); });
    g.bus.on('leaveWorld', ({ p, w }) => leave(w, p));
    // 工具/徒手的采集同样触发灵阵的「采尽/收割」被动并积攒真气（幻技命中时引擎已自行处理）
    const worked = (w: World, p: PlayerEnt | null | undefined, at: Pt) => {
      if (!p || !w.players.has(p.id) || cs(w).inLife) return; gainUlt(w, p, QI.touch + QI.work); const b = p.compiled.basic;
      fireProcs(w, p, 'harvest', { x: at.x, y: at.y, z: at.z }, p.hold && b.procs.length ? makeCtx(p, b.element, { skillId: `tool:${p.hold}`, procs: b.procs }) : undefined);   // 兵位灵兽附在工具上：灵纹给普攻的追加也跟着生效
    };
    g.bus.on('nodeBroken', ({ w, p, e }) => worked(w, p, e)); g.bus.on('harvest', ({ w, p }) => { if (p) worked(w, p, p); });
  },
  tick(w, dt) {
    const c = cs(w); c.ops = 0; c.lifeReact = 0; c.reacts = 0; c.nums = new Map();
    if (c.delays.length) { const due: typeof c.delays = [], rest: typeof c.delays = []; for (const d of c.delays) (d.t <= w.time ? due : rest).push(d); c.delays = rest; due.sort((a, b) => a.t - b.t); for (const d of due) if (!d.owner || here(w, d.owner)) d.run(); }
    for (const u of [...w.units.values()]) if (!u.dead) tickUnit(w, u, dt);
    tickProjs(w, dt); tickZones(w, dt); tickBeams(w); tickOrbits(w); tickTraps(w); tickSummons(w, dt); tickWalls(w); prunePlatforms(w); tickRifts(w); tickZoneReactions(w); tickWet(w);
    if (c.deaths.length && c.deaths[0].t < w.time - 40) c.deaths.shift();
    c.nums = null;
  },
};

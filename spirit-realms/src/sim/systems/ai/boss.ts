/** 界主：三阶段、转阶段演出（无敌+吼叫+场地变化+召唤）、脱战重置、臣服窗口、战利品 */
import type { Element, SkillOp, WeatherId } from '../../../shared/types';
import type { BeastEnt, ChestEnt, PlayerEnt, Unit } from '../../ents';
import { BUILDINGS, getContainer, getItem, getSpecies } from '../../../shared/data';
import { wildStats } from '../../../shared/formulas';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, cloneStats, d2, def, hasSt, rooted, setMood, setState, unitStats } from './common';
import { goTo, stand } from './move';
import { fight, held, tickCast } from './attack';
import { addHate, clearHate, scanDecoys, currentTarget } from './threat';
import { nearestPlayer } from './wild';
import { recordCore } from '../worlds/unlock';
import { awardXp, killXp, participants, rollDrops } from './death';

export const BOSS = { respawn: 600, submit: 60, arena: 26, leash: 24, trans: 2.2 };
const WEATHER: Record<Element, WeatherId> = { fire: 'ash', water: 'rain', ice: 'blizzard', thunder: 'storm', wind: 'wind', wood: 'fog', rock: 'sand', shadow: 'fog', light: 'aurora' };
const arenaR = (u: BeastEnt) => Math.max(BOSS.arena, u.home.r);
const inArena = (w: World, u: BeastEnt, extra = 0): PlayerEnt[] => [...w.players.values()].filter(p => alivePlayer(p) && Math.hypot(p.x - u.home.x, p.z - u.home.z) < arenaR(u) + extra);

/** 按参战人数重算面板，保持血量比例；战斗中只增不减 */
function scale(w: World, u: BeastEnt, n: number) {
  const b = brain(u); if (n <= (b.n ?? 0)) return; b.n = n; const k = u.hp / u.stats.maxHp, s = wildStats(u.lv, def(u), n, w.game.save.rules.difficulty), extra = b.mul ?? 1;
  u.base = unitStats({ ...s, hp: s.hp * extra, atk: s.atk * (b.mulA ?? 1) }, u.base.mods); u.stats = cloneStats(u.base); svc.refreshStats(u); u.hp = u.stats.maxHp * k; w.touch(u);
}
/** 场地变化：元素陨落，在竞技场留下若干持续伤害区，走位空间随阶段收窄 */
const arenaOps = (el: Element, phase: number, r: number): SkillOp[] => [
  { op: 'nova', at: 'self', radius: 9, shape: 'wave', payload: { power: 0.5, gauge: 1, knock: 7, lift: 1 } },
  { op: 'proj', at: 'self', pattern: 'rain', count: 5 + phase * 2, area: r * 0.75, interval: 0.16, delay: 0.6, speed: 24, radius: 1.4, dist: 40, shape: 'meteor', element: el, payload: { power: 0.8 }, onEnd: [{ op: 'zone', radius: 2.6, dur: 14 + phase * 4, tick: 0.7, payload: { power: 0.22, gauge: 0.5 } }] },
];
function phaseUp(w: World, u: BeastEnt) {
  const b = brain(u), d = def(u), n = Math.max(1, b.n ?? 1); u.phase++; b.cast = undefined; b.trans = w.time + BOSS.trans; b.next = b.trans + 0.6; u.vx = u.vz = 0; u.rot = nearestPlayer(w, u) ? Math.atan2(nearestPlayer(w, u)!.x - u.x, nearestPlayer(w, u)!.z - u.z) : u.rot;
  for (const id of ['stun', 'frozen', 'sleep', 'float', 'root', 'charm', 'fear', 'silence'] as const) svc.clearStatus(w, u, id);
  svc.applyStatus(w, u, { id: 'invuln', dur: BOSS.trans }, u); u.anim = 'windup'; u.animLock = BOSS.trans; w.touch(u);
  w.fx({ f: 'sfx', s: 'roar', x: u.x, y: u.y, z: u.z }); w.fx({ f: 'text', x: u.x, y: u.y + u.height + 0.6, z: u.z, text: u.phase === 2 ? `${d.name} · 灵威激荡` : `${d.name} · 真形毕露`, color: ELEMENT_INFO[d.element].color });
  svc.castOps(w, u, arenaOps(u.phase === 3 && d.element2 ? d.element2 : d.element, u.phase, arenaR(u)), svc.makeCtx(u, d.element, { key: 'ai', atk: u.stats.atk * u.atkMul, spi: u.stats.spi, ax: u.x, ay: u.y, az: u.z, rot: u.rot, ox: u.x, oy: u.y, oz: u.z }));
  if (!w.tier) svc.setWeather(w, WEATHER[u.phase === 3 && d.element2 ? d.element2 : d.element], 90);
  // 召来同界灵兽助阵
  const pool = w.def.spawns.filter(s => getSpecies(s.sp) && !getSpecies(s.sp)!.boss && s.w >= 5), cnt = pool.length ? Math.min(6, u.phase + Math.ceil((n - 1) / 2)) : 0;
  for (let i = 0; i < cnt; i++) { const a = u.rot + i / cnt * Math.PI * 2 + 0.6, r = 6 + w.rng.range(0, 3), m = svc.spawnBeast(w, w.rng.pick(pool).sp, Math.max(1, u.lv - 3), u.x + Math.sin(a) * r, u.z + Math.cos(a) * r, { mode: 'summon', home: { x: u.home.x, z: u.home.z, r: arenaR(u) } }); if (m) { (b.adds ??= []).push(m.id); m.expire = w.time + 60; w.fx({ f: 'magic', s: 'portal', x: m.x, y: m.y, z: m.z, el: d.element }); } }
}
/** 遣散助阵的灵兽与它自己召出的分身：臣服之后不该还有影子追着人打 */
const dismiss = (w: World, u: BeastEnt) => { for (const id of brain(u).adds ?? []) { const e = w.get(id); if (e) e.dead = true; } brain(u).adds = []; for (const e of w.units.values()) if (e.kind === 'summon' && e.owner === u.id && !e.dead) { e.dead = true; w.fx({ f: 'die', id: e.id, x: e.x, y: e.y, z: e.z }); } };
/** 目标站在够不着的高处（平台、断崖）：引天雷砸向其立足处，免得高台上白打 */
const smite = (el: Element): SkillOp[] => [{ op: 'proj', at: 'target', pattern: 'rain', count: 3, area: 1.6, interval: 0.22, delay: 0.7, speed: 26, radius: 1.6, dist: 40, shape: 'meteor', element: el, payload: { power: 0.9, knock: 9, lift: 2 } }];
function reset(w: World, u: BeastEnt) { clearHate(u); brain(u).by.clear(); u.dmgBy = {}; dismiss(w, u); setState(w, u, 'return', 12); setMood(w, u, undefined); }

export function tickBoss(w: World, u: BeastEnt, dt: number) {
  const b = brain(u), d = def(u), spd = d.base.spd * (u.phase === 3 ? 1.2 : 1);
  if (b.submit) { if (w.time >= b.submit && !b.cap) vanish(w, u); else stand(w, u, dt, undefined, 'sleep'); return; }
  if (b.trans && w.time < b.trans) { stand(w, u, dt); return; } b.trans = undefined;
  if (b.st === 'fight' && u.hp > 0) { const k = u.hp / u.stats.maxHp; if ((u.phase === 1 && k <= 0.66) || (u.phase === 2 && k <= 0.33)) { phaseUp(w, u); return; } }
  if (held(w, u, dt) || tickCast(w, u, dt)) return;
  switch (b.st) {
    case 'fight': {
      if (w.time >= b.retarget) { b.retarget = w.time + 0.5; scanDecoys(w, u, 16); const ps = inArena(w, u, BOSS.leash); scale(w, u, ps.length); for (const p of ps) if (!b.hate.has(p.id)) addHate(u, p, 1); if (inArena(w, u, 8).length) b.seenAt = w.time; }
      if (w.time - b.seenAt > 5 || Math.hypot(u.x - u.home.x, u.z - u.home.z) > arenaR(u) + BOSS.leash) { reset(w, u); return; }
      // 追出场地则先踱回场内，不因自己走远而重置
      const out = Math.hypot(u.x - u.home.x, u.z - u.home.z) / arenaR(u); if (out > 1) b.tether = true; else if (out < 0.6) b.tether = false;
      if (b.tether) { goTo(w, u, dt, u.home.x, u.home.z, rooted(u) ? 0 : spd * 1.4, arenaR(u) * 0.5); return; }
      const t = currentTarget(w, u, 70); if (!t) { stand(w, u, dt); return; }
      const perched = t.y - u.y - u.height > 3; b.perch = perched ? (b.perch ?? 0) + dt : 0;
      if (b.perch > 3.5) { b.perch = 0; u.anim = 'attack'; u.animLock = 0.8; w.fx({ f: 'sfx', s: 'roar', x: u.x, y: u.y, z: u.z }); svc.castOps(w, u, smite(d.element), svc.makeCtx(u, d.element, { key: 'ai', atk: u.stats.atk * u.atkMul, spi: u.stats.spi, target: t.id, ax: t.x, ay: t.y, az: t.z, rot: u.rot, ox: u.x, oy: u.y, oz: u.z })); }
      if (!fight(w, u, t, dt, rooted(u) ? 0 : spd, [1.2, 0.8, 0.45][u.phase - 1] ?? 1)) { // 够不到（站在高处卡位）：跃至目标身旁
        b.stuck = 0; let a = Math.atan2(u.x - t.x, u.z - t.z); const r = u.radius + 1.5; for (let i = 1; i < 12 && w.isVoid(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r); i++) a += i * (i % 2 ? 0.55 : -0.55); if (w.isVoid(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r)) return; w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y, z: u.z, el: d.element }); u.x = t.x + Math.sin(a) * r; u.z = t.z + Math.cos(a) * r; u.y = w.ground(u.x, u.z, t.y + 0.5); w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y, z: u.z, el: d.element });
      }
      return;
    }
    case 'return': {
      u.hp = Math.min(u.stats.maxHp, u.hp + u.stats.maxHp * 0.2 * dt);
      if (goTo(w, u, dt, u.home.x, u.home.z, spd * 1.5, 1.5) || w.time > b.until) { u.x = w.time > b.until ? u.home.x : u.x; u.z = w.time > b.until ? u.home.z : u.z; u.hp = u.stats.maxHp; u.phase = 1; b.n = 0; b.cd = {}; b.path = undefined; setState(w, u, 'idle'); w.touch(u); }
      return;
    }
    default: {
      stand(w, u, dt); if (w.time < b.retarget) return; b.retarget = w.time + 0.5; const near = inArena(w, u).filter(p => !hasSt(p, 'stealth')); if (b.hate.size || near.some(p => d2(p, u) < arenaR(u) * 0.8)) engage(w, u);
    }
  }
}
export function engage(w: World, u: BeastEnt) {
  const b = brain(u), d = def(u); if (b.st === 'fight' || b.submit) return; setState(w, u, 'fight'); setMood(w, u, 'angry'); b.seenAt = w.time; b.next = w.time + 1.5; const ps = inArena(w, u, BOSS.leash); scale(w, u, Math.max(1, ps.length));
  for (const p of ps) { addHate(u, p, 1); svc.toast(p, `${d.boss ? '界主' : '守卫'}「${d.name}」${d.title ? '· ' + d.title + ' ' : ''}睁开了双眼`, 'epic'); }
  w.fx({ f: 'sfx', s: 'roar', x: u.x, y: u.y, z: u.z });
}
/** 手头没有、却还有一座以它为眼的建筑没建过（太初界核之于万象碑）：再战必得，免得丢了便只能赌那一成半 */
const craves = (p: PlayerEnt, core: string) => svc.count(p, core) < 1 && BUILDINGS.some(b => b.cost.some(c => c.id === core) && !p.save.marks?.['build:' + b.id]);
/** 界主被击败（仍留在场上臣服）。返回 false 表示按普通单位处理 */
export function bossDown(w: World, u: BeastEnt, killer: Unit | null): boolean {
  const b = brain(u), d = def(u), g = w.game; if (!d.boss || w.tier) { dismiss(w, u); return false; }
  if (b.submit) { u.hp = 1; return true; }
  const ps = participants(w, u, killer, 70);
  b.submit = w.time + BOSS.submit; b.cast = undefined; clearHate(u); dismiss(w, u); u.hp = 1; u.shield = 0; u.gauges = {}; u.statuses = []; u.buffs = []; u.faction = 'neutral'; u.team = 'N'; u.vx = u.vz = 0; u.phase = 3; setState(w, u, 'submit'); u.mood = 'sleep'; u.anim = 'sleep'; u.animLock = 0; b.home = undefined;
  svc.applyStatus(w, u, { id: 'invuln', dur: BOSS.submit + 5 }, u); if (u.hp < 1) u.hp = 1; w.touch(u);
  const first = !g.save.bossKills[u.sp]; g.save.bossKills[u.sp] = (g.save.bossKills[u.sp] ?? 0) + 1; w.state.spawn && (w.state.spawn.bossAt = g.save.played + BOSS.respawn);
  awardXp(ps, killXp(u), u.lv);
  for (const p of ps) {
    const k = 'boss_' + u.sp, mine = !p.save.stats[k]; p.save.stats[k] = (p.save.stats[k] ?? 0) + 1; svc.addJade(p, 60 + u.lv * 12); g.dirty(p, 'progress');
    if (w.def.core && getItem(w.def.core)) {
      recordCore(g, p, w.def.core);   // 胜了便记作曾获得：背包满时界核落地没捡到，也不耽误七核归一
      if (mine || craves(p, w.def.core)) svc.giveOrDrop(p, w.def.core, 1); else if (w.rng.chance(0.15)) svc.give(p, w.def.core, 1);
    }
    svc.toast(p, `「${d.name}」向你臣服！${BOSS.submit} 秒内可投掷契符与它结契`, 'epic');
  }
  chest(w, u, ps); w.fx({ f: 'sfx', s: 'victory', x: u.x, y: u.y, z: u.z }); w.fx({ f: 'magic', s: 'unlock', x: u.x, y: u.y, z: u.z, el: d.element, n: 3 });
  g.bus.emit('kill', { w, killer, victim: u, players: ps }); for (const p of g.players.values()) g.dirty(p, 'progress'); if (first) g.all({ m: 'chat', from: '', sys: true, text: `${ps.map(p => p.name).join('、') || '无名者'} 击败了 ${w.def.name}界主「${d.name}」！` });
  return true;
}
/** 界主宝箱：掉落按人数增厚，10 分钟后消失 */
function chest(w: World, u: BeastEnt, ps: PlayerEnt[]) {
  const items = rollDrops(w, u, ps, 2.2), tal = ['talisman1', 'talisman2', 'talisman3', 'talisman4'][Math.min(3, Math.floor(u.lv / 15))]; if (getItem(tal)) items.push({ id: tal, n: 2 + ps.length }); if (getItem('realmkey')) items.push({ id: 'realmkey', n: 1 }); if (getItem('crystal')) items.push({ id: 'crystal', n: 6 + Math.round(u.lv * 0.4) }); if (w.rng.chance(0.35)) items.push({ id: 'seal:' + u.sp, n: 1 });
  let x = u.x, z = u.z; for (let i = 0; i < 12; i++) { const a = u.rot + i * 0.9, r = u.radius + 2.5; x = u.x + Math.sin(a) * r; z = u.z + Math.cos(a) * r; if (!w.isWater(x, z) && !w.isVoid(x, z) && w.terrain.slope(x, z) < 0.6) break; } if (w.isVoid(x, z)) { x = u.home.x; z = u.home.z; }   // 会飞的界主死在岛外：箱子落在领地正中
  w.add<ChestEnt>({ kind: 'chest', def: getContainer('chest_boss') ? 'chest_boss' : 'chest', x, y: w.ground(x, z), z, rot: u.rot, radius: 0.6, height: 0.9, opened: false, items, searched: 0, expire: w.time + BOSS.respawn });
}
/** 臣服窗口结束：化光离去 */
export function vanish(w: World, u: BeastEnt) { w.fx({ f: 'magic', s: 'portal', x: u.x, y: u.y, z: u.z, el: def(u).element }); u.dead = true; for (const p of w.players.values()) if (d2(p, u) < 60) svc.toast(p, `「${def(u).name}」化作流光离去，约 ${Math.round(BOSS.respawn / 60)} 分钟后会再度降临`, 'info'); }

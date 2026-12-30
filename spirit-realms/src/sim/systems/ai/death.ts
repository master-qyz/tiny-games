/** 单位死亡结算：经验分配、掉落、图鉴、事件；随行倒下进入重生倒计时 */
import type { ItemStack } from '../../../shared/types';
import type { BeastEnt, PlayerEnt, RaiderEnt, Unit } from '../../ents';
import { getItem } from '../../../shared/data';
import { svc } from '../../services';
import type { World } from '../../world';
import { brain, d2, def, playerOf, type Npc } from './common';
import { bossDown } from './boss';
import { companionDown } from './companion';
import { seen } from '../beasts';

const RAR = [0, 1, 1.2, 1.7, 2.4, 3];
export function killXp(u: Npc): number { const lv = u.lv, k = 8 + 3.2 * lv + 0.5 * lv * lv; if (u.kind === 'raider') return k * 2.2; return k * (RAR[def(u).rarity] ?? 1) * (brain(u).elite ? 2 : 1) * (u.mode === 'boss' ? 6 : u.mode === 'summon' ? 0.25 : 1); }
/** 参与者：造成过伤害的玩家（同世界）+ 其 r 米内的同队玩家 */
export function participants(w: World, u: Unit, killer: Unit | null, r = 40): PlayerEnt[] {
  const o = new Set<PlayerEnt>(), add = (p?: PlayerEnt) => { if (p && w.players.has(p.id)) o.add(p); }; add(playerOf(w, killer));
  if (u.kind === 'beast' || u.kind === 'raider') for (const id of brain(u).by.keys()) add(w.players.get(id)); for (const id in u.dmgBy) add(w.players.get(+id));
  const teams = new Set([...o].map(p => p.team)); if (o.size) for (const p of w.players.values()) if (teams.has(p.team) && p.hp > 0 && d2(p, u) < r) o.add(p);
  return [...o];
}
/** 掉落表结算：机缘提升概率与数量，多人参与时总量增厚 */
export function rollDrops(w: World, u: BeastEnt, ps: PlayerEnt[], k = 1): ItemStack[] {
  const luck = Math.max(0, ...ps.map(p => (p.stats.mods.luck ?? 0) + (p.statuses.some(s => s.id === 'lucky') ? 0.2 : 0))), mul = k * (brain(u).elite ? 2 : 1) * (1 + luck * 0.5) * (1 + 0.4 * Math.max(0, ps.length - 1)), out: ItemStack[] = [];
  for (const q of def(u).drops) { if (!getItem(q.item) || !w.rng.chance(q.chance * (1 + luck))) continue; const v = w.rng.int(q.n[0], q.n[1]) * mul, n = Math.floor(v) + (w.rng.chance(v % 1) ? 1 : 0); if (n > 0) out.push({ id: q.item, n }); }
  return out;
}
export function scatter(w: World, u: Unit, items: ItemStack[], owner?: string) { for (const s of items) { const a = w.rng.range(0, 6.28), r = 0.4 + w.rng.next() * 0.9; svc.spawnDrop(w, u.x + Math.sin(a) * r, u.y + 0.5, u.z + Math.cos(a) * r, s, owner); } }
export function awardXp(ps: PlayerEnt[], xp: number, lv: number) {
  const each = xp / Math.sqrt(Math.max(1, ps.length));
  for (const p of ps) { const x = Math.max(1, Math.round(each * Math.max(0.1, 1 - Math.max(0, p.lv - lv - 8) * 0.12))); svc.addXp(p, x); }
}

Object.assign(svc, {
  unitDied(w: World, u: Unit, killer: Unit | null) {
    if (u.dead) return;
    if (u.kind === 'player') { svc.downPlayer(w, u, killer); return; }
    if (u.kind === 'summon') { u.hp = 0; u.dead = true; return; }
    if (u.kind === 'beast') {
      if (u.mode === 'ranch') { u.hp = Math.max(1, u.stats.maxHp * 0.3); return; }
      if (u.mode === 'follow') { u.hp = 0; companionDown(w, u); return; }
      if (u.mode === 'boss' && bossDown(w, u, killer)) return;
    }
    u.hp = 0; u.dead = true; w.fx({ f: 'die', id: u.id, x: u.x, y: u.y, z: u.z });
    const ps = participants(w, u, killer); if (u.kind === 'beast' && u.owner !== undefined && w.players.has(u.owner)) return;
    if (u.kind === 'raider' && u.guard) { w.game.bus.emit('kill', { w, killer, victim: u, players: ps }); return; }
    if (ps.length) awardXp(ps, killXp(u), u.lv);
    if (u.kind === 'beast') { if (u.mode !== 'summon' && (ps.length || u.mode === 'boss')) scatter(w, u, rollDrops(w, u, ps, u.mode === 'boss' ? 2 : 1)); for (const p of ps) { seen(p, w, u.sp); if (brain(u).elite) svc.addJade(p, 5 + u.lv * 2); } }
    else raiderDrops(w, u, ps);
    w.game.bus.emit('kill', { w, killer, victim: u, players: ps });
  },
});
/** 掠夺者：吐出全部搜刮所得 + 其幻化灵兽的材料，偶有灵纹刻印 */
function raiderDrops(w: World, u: RaiderEnt, ps: PlayerEnt[]) {
  const items = u.loot.map(s => ({ ...s })); for (const f of brain(u).gearDrops?.(ps) ?? []) items.push(f); scatter(w, u, items); u.loot = []; for (const p of ps) svc.addJade(p, 12 + u.lv * 4);
}

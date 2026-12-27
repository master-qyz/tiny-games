// 把各部分接成契约里的 Progress。所有改动都经过 commit：任务推进 → 成就 → 吐出事件。
import { ACHIEVEMENTS } from '../../data/achievements';
import type { AchCatch, AchEnv } from '../../data/achievements';
import { CLANS } from '../../data/clans';
import { HOME, TEAS } from '../../data/home';
import type { HomeFx } from '../../data/home';
import { matName } from '../../data/ids';
import { NAMED_MAP } from '../../data/named';
import { REGIONS } from '../../data/regions';
import { shipPassive, shipStats } from '../../data/shipmods';
import { SPECIALS } from '../../data/shop';
import { SPECIES_MAP } from '../../data/species';
import type { MatId, RegionId, SpeciesId, Tier } from '../../core/types';
import type { Bottle, QuestDef } from '../../data/quests/types';
import type { FightResult, FishInstance, Loadout, Passive, StatMods, Stats } from '../fight/api';
import type { Cmd, PEvent, Progress, Save } from './api';
import { t } from '../../i18n';
import { Core } from './core';
import { addCatch, facing, isLanded } from './catch';
import { check, costOf, exec, points } from './commands';
import type { Env } from './commands';
import { expire, refill } from './board';
import { build } from './deps';
import { holdCost, perHour, questReward } from './economy';
import { pending, pondTime, prodClock } from './home';
import { lines, onFind, settle, talkable, views, whereabouts } from './quests';
import { newSave, repair } from './save';
import { market, sellValue, shelf, tokens } from './shop';

export interface ProgressOpt { quests?: QuestDef[]; bottles?: Bottle[]; seed?: number }
const DAY = 1440; // 一天 24 分钟
type Extra = { def: Passive; lv: number };
const bag = (id: string, name: string, list: StatMods[]): Extra | null => {
  const m: StatMods = {}; for (const x of list) for (const [k, v] of Object.entries(x) as [keyof StatMods, { add?: number; mul?: number }][]) { const o = (m[k] ??= {}); if (v.add) o.add = (o.add ?? 0) + v.add; if (v.mul) o.mul = (o.mul ?? 1) + v.mul - 1; }
  return Object.keys(m).length ? { def: { id, name, desc: () => name, mods: m }, lv: 1 } : null;
};

export function createProgress(save?: Save, opt: ProgressOpt = {}): Progress {
  const c = new Core(save ? repair(save) : newSave(opt.seed), opt.quests ?? []); const bottles = new Map((opt.bottles ?? []).map((b) => [b.id, b]));
  c.matName = (m: MatId) => matName(m, (r) => REGIONS[r].name, (k) => CLANS[k].name, (s) => SPECIES_MAP.get(s)?.name ?? s);
  let cache: { rev: number; lo: Loadout } | null = null, acc = 0; const s = () => c.s;
  const extras = (): Extra[] => {
    const v = s(), home: StatMods[] = []; for (const h of HOME) for (let i = (v.home[h.id] ?? 0) - 1; i >= 0; i--) if (h.levels[i]!.mods) { home.push(h.levels[i]!.mods!); break; }
    const own = SPECIALS.filter((x) => x.mods && v.flags['own:' + x.id]).map((x) => x.mods!), tea = v.tea && v.tea.day === v.day ? TEAS.find((t) => t.id === v.tea!.id) : undefined;
    return [{ def: shipPassive(v.ship, v.shipMods), lv: 1 }, bag('home:all', t('Backbeat'), home), bag('own:all', t('Pocket stuff'), own), tea ? bag('tea:' + tea.id, tea.name, [tea.mods]) : null].filter((x): x is Extra => !!x);
  };
  const compile = (extra: Extra[] = []): Loadout => {
    const v = s(), p = v.presets[v.preset]!, forge: Record<string, Tier> = {}, plus: Record<string, number> = {}; for (const [k, g] of Object.entries(v.gear)) { plus[k] = g.plus; if (g.forge) forge[k] = g.forge as Tier; }
    const live = shipStats(v.ship, v.shipMods).live, companions = p.companions.slice(0, live).map((u) => v.pond.find((f) => f.uid === u)).filter((f) => !!f).map((f) => ({ uid: f.uid, sp: f.sp, clan: c.sp(f.sp).clan, tier: f.tier, lv: f.lv }));
    return build().compileLoadout({ preset: p, level: v.lv, plus, forge, soulRank: (id) => c.soulRank(id), companions, extra: [...extras(), ...extra] });
  };
  const loadout = (extra?: Extra[]) => { if (extra?.length) return compile(extra); if (cache?.rev !== c.rev) cache = { rev: c.rev, lo: compile() }; return cache.lo; };
  const stats = (): Stats => loadout().stats;
  const ship = () => shipStats(s().ship, s().shipMods, c.fx('hold'));

  const ach: AchEnv = { get s() { return c.s; }, n: (k) => c.n(k), rank: (id) => c.rank(id), sp: (id) => SPECIES_MAP.get(id) } as AchEnv;
  function achieve(x?: AchCatch) {
    for (const a of ACHIEVEMENTS) {
      if (c.s.ach.includes(a.id)) continue; const ok = a.caught ? !!x && a.caught(x, ach) : !!a.state?.(ach); if (!ok) continue;
      c.s.ach.push(a.id); c.emit({ k: 'ach', id: a.id, name: a.name }); if (a.pearl) c.pearl(a.pearl);
    }
  }
  const commit = (x?: AchCatch): PEvent[] => { settle(c); achieve(x); c.rev++; return c.drain(); };
  /** 换日：委托、行情、货架、塘鱼 */
  function newDay() { const v = s(); expire(c); refill(c); if (v.tea && v.tea.day < v.day) v.tea = null; grow(); }
  function grow() { const now = prodClock(c), at = c.n('pondAt'); if (now > at) pondTime(c, now - at); s().count.pondAt = now; }
  const env: Env = { c, coinMul: () => stats().coin, newDay, gear: () => loadout().gear };
  const crate = () => { const g = c.rng('crate'), v = s(), k = 1 + v.lv / 15; c.mats({ wood: g.int(2, 4) + Math.floor(k), iron: g.int(0, 3), silk: g.int(0, 2) }); if (g.chance(0.35)) c.coin(questReward(v.lv, 2).coin); if (g.chance(0.06)) c.pearl(1); if (g.chance(0.25)) c.mat(`core:${v.region}`, 1); c.count('crate'); };

  settle(c); if (!c.s.board.length && c.s.lv >= 2) refill(c);
  const api: Progress = {
    get s() { return c.s; }, get rev() { return c.rev; },
    can: (x) => check(env, x),
    run(x: Cmd) { const no = check(env, x); if (no) return [{ k: 'note', text: no }]; exec(env, x); return commit(); },
    addCatch(r: FightResult, at) {
      addCatch(c, r, at, stats(), ship().hold); const f = facing(r, at); if (c.s.lv >= 2 && !c.s.board.length) refill(c);
      return commit(f ? { r, f, sp: c.sp(f.sp), region: at.region, zone: at.zone, env: at.env, landed: isLanded(r), gear: loadout().gear } : undefined);
    },
    arrive(e) {
      const v = s();
      switch (e.kind) {
        case 'dock': v.docked = e.id; c.zone = null; delete v.checkpoint; v.flags['dock:' + e.id] = 1; if (v.lv >= 2 && v.boardDay !== v.day) refill(c); whereabouts(c, e.env); break;
        case 'sea': if (e.id && !v.unlocked.includes(e.id as RegionId)) { c.emit({ k: 'note', text: t("You don't know the way there yet. Keep going with the main story.") }); break; } v.docked = null; c.zone = null; if (e.id) { v.region = e.id as RegionId; v.flags['sea:' + e.id] = 1; } whereabouts(c, e.env); break;
        case 'zone': c.zone = e.id || null; if (e.id) { if (!v.flags['zone:' + e.id]) { c.flag('zone:' + e.id); c.xp(perHour(v.lv).xp / 60); } whereabouts(c, e.env); } break;
        case 'day': if (e.v && e.v > v.day) v.day = Math.floor(e.v); newDay(); break;
        case 'find': {
          if (e.id === 'crate') crate(); else if (e.id.startsWith('bottle:')) { const id = e.id.slice(7), f = bottles.get(id)?.flag ?? 'bottle_' + id; if (!v.flags[f]) { c.flag(f); c.count('bottle'); c.xp(perHour(v.lv).xp / 40); } }
          else if (!e.id.startsWith('watch:')) c.count('find:' + e.id, e.v ?? 1); onFind(c, e.id, e.v ?? 1); break;
        }
        case 'giant': c.flag('giant_' + e.id); break;
        case 'named': {
          const n = NAMED_MAP.get(e.id); if (!n) break; const book = (v.named ??= {}), r = (book[e.id] ??= { day: 0, sec: 0, tries: 0 }); r.tries++; if (!e.ok) break;
          const first = !v.flags[e.id]; c.flag(e.id, (v.flags[e.id] ?? 0) + 1); if (v.flags.named_again) c.flag('named_again', 0); if (first || (e.v ?? 1e9) < r.sec) r.sec = e.v ?? 0; r.q = Math.max(r.q ?? 0, e.q ?? 0); c.emit({ k: 'named', id: e.id, first }); if (!first) break;
          r.day = v.day; const boss = e.id.startsWith('yx_'), p = questReward(v.lv, boss ? 14 : 7); c.xp(p.xp); c.pearl(n.reward?.pearl ?? (boss ? 6 : 2)); c.mats(n.reward?.mats); break;
        }
        case 'offline': { const sec = Math.max(0, Math.min(72 * 3600, e.v ?? 0)); c.count('offline', sec * c.fx('offRate')); grow(); break; }
      }
      return commit();
    },
    tick(dt) {
      const v = s(); v.playtime += dt; v.time += (dt / DAY) * 24; if (v.time >= 24) { v.time -= 24; v.day++; newDay(); c.rev++; }
      if ((acc += dt) >= 1) { acc = 0; if (v.quests.length) { const before = c.ev.length; whereabouts(c); settle(c); if (c.ev.length > before) c.rev++; } }
    },
    drain: () => c.drain(), loadout, soulRank: (id: SpeciesId) => c.soulRank(id),
    mastery(id) { const n = c.s.dex[id]?.n ?? 0; return { rank: c.rank(id), n, next: c.ranks(id).find((t) => t > n) ?? 0 }; },
    points: () => points(c), quests: () => views(c),
    tracked() { const all = views(c).filter((q) => q.state === 'active' || q.state === 'ready'); return all.find((q) => q.def.id === c.s.track) ?? all.find((q) => q.def.kind === 'main') ?? all[0] ?? null; },
    price: (id) => costOf(c, id), sellValue: (f) => sellValue(c, f, stats().coin),
    holdMax: () => ship().hold, holdUsed: () => c.s.hold.reduce((a, f) => a + holdCost(f.tier), 0),
    serialize: () => JSON.stringify(c.s), shop: () => shelf(c), tokenShop: () => tokens(c), fx: (k) => c.fx(k as HomeFx), shipNow: ship,
    dialog: (id) => lines(c, id), talkable: (n) => talkable(c, n), rivalsIn: (r): FishInstance[] => c.s.rivals.filter((f) => (f.region ? f.region === r : c.sp(f.sp).regions.includes(r))),
    seaFlags() { const f = { ...c.s.flags }; for (const q of c.s.quests) { const g = c.def(q.id)?.steps[q.step]?.goal; if (g?.g === 'catch' && g.sp && SPECIES_MAP.get(g.sp)?.tier === 9) f['lord_' + g.sp] = 1; } for (const [k, d] of Object.entries(c.s.dex)) if (d.n && SPECIES_MAP.get(k)?.tier === 9) f['lord_' + k] = 1; return f; },
    pending: () => pending(c), market: () => market(c),
    load(x) { c.s = repair(x); c.ev = []; c.zone = null; cache = null; settle(c); c.rev++; },
  };
  return api; // 开局自动接取的事件留在队列里，外层先 drain() 一次
}

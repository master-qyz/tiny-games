// 全部指令。check 只看不动，返回说明原因的整句（差什么、去哪弄）；exec 假定 check 已过。
import { SCHOOLS } from '../../core/types';
import type { SchoolId, Tier } from '../../core/types';
import { SHIPS } from '../../data/ids';
import type { ShipId } from '../../data/ids';
import { HOME_MAP, TEAS } from '../../data/home';
import { sameHarbor } from '../../data/quests/text';
import { modCost, MOD_MAX, SHIPMOD_MAP, shipStats } from '../../data/shipmods';
import { PAINT_MAP, SPECIAL_MAP } from '../../data/shop';
import { isOpen, TRIAL_SCHOOLS } from '../../data/unlocks';
import { pointsAt } from '../../data/ids';
import { SLOT_LV } from '../build/api';
import type { Preset, SkillNode } from '../build/api';
import { contractNeed, payout, refill, TAKE_MAX } from './board';
import { build } from './deps';
import { baseXp, forgeCost, holdCost, perHour, questReward, temperCost } from './economy';
import type { Cmd, Cost, ShopItem } from './api';
import { P, T, t } from '../../i18n';
import type { Core } from './core';
import { collect, feedXp, growFish, pending } from './home';
import { available, begin, canTurnin, choiceOf, finish, onFree, onRest, onSell, onTalk, pointsUsed } from './quests';
import { sellValue, shelf, tokens } from './shop';

export interface Env { c: Core; coinMul(): number; newDay(): void; gear(): number }
const preset = (c: Core) => c.s.presets[c.s.preset]!;
const nodeOf = (id: string): SkillNode | undefined => { for (const s of build().registry.schools.values()) { const n = s.nodes.find((x) => x.id === id); if (n) return n; } return undefined; };
export const lords = (c: Core) => Object.entries(c.s.dex).filter(([k, d]) => d.n > 0 && c.sp(k).tier === 9).length;
export const points = (c: Core) => ({ total: pointsAt(c.s.lv, lords(c)), used: pointsUsed(preset(c).nodes) });
/** 本派已投点数 */
export function spent(p: Preset, school: SchoolId, below = Infinity): number { let v = 0; for (const [id, n] of Object.entries(p.nodes)) { const d = nodeOf(id); if (d && d.school === school && d.row < below) v += Math.min(3, n); } return v; }
export function schoolOpen(c: Core, s: SchoolId): string | null {
  if (isOpen('schools', c.s.lv)) return null; const picked = SCHOOLS.filter((x) => c.s.flags['pick_' + x] || c.s.flags['trial:' + x]);
  if (picked.length) return picked.includes(s) ? null : t('Get used to the Style Juno gave you first. The rest open at level 3.'); return (TRIAL_SCHOOLS as readonly string[]).includes(s) ? null : t('This Style opens at level 3. Start with Heavy, Flow or Volt.');
}
/** 点数变动后，把不再成立的技能、心法、共鸣摘下来 */
function prune(c: Core, p: Preset) {
  const r = build().registry, has = (id: string | null) => !!id && (p.nodes[id] ?? 0) > 0;
  p.actives = p.actives.map((x) => (has(x) ? x : null)); if (!has(p.ult)) p.ult = null; p.hearts = p.hearts.map((x) => (has(x) ? x : null));
  if (p.bond) { const b = r.bonds.get(p.bond), ss = b ? ([] as SchoolId[]).concat(b.school ?? []) : []; if (!b || ss.some((x) => spent(p, x) < 8)) p.bond = null; }
}
const docked = (c: Core) => (c.s.docked ? null : t('Dock at a harbor first.'));
const atHome = (c: Core) => (sameHarbor(c.s.docked, 'home') ? null : t('You can only do this at home, on Backbeat.'));
export function buildCost(c: Core, id: string): { cost: Cost; lv: number } | null { const h = HOME_MAP.get(id), l = h?.levels[c.s.home[id] ?? 0]; return l ? { cost: l.cost, lv: l.lv } : null; }
export const effTier = (c: Core, id: string) => { const d = build().registry.gear.get(id), g = c.s.gear[id]; return Math.max(d?.tier ?? 1, g?.forge ?? 0); };
export function costOf(c: Core, id: string): Cost | null {
  const r = build().registry, s = c.s, i = id.indexOf(':'), kind = i > 0 ? id.slice(0, i) : '', key = id.slice(i + 1), off = c.fx('craftOff');
  if (kind === 'temper') { const d = r.gear.get(key), g = s.gear[key]; return d && g && g.plus < 10 ? temperCost(d, effTier(c, key), g.plus + 1, off) : null; }
  if (kind === 'forge') { const d = r.gear.get(key); return d && s.gear[key] && effTier(c, key) < 10 ? forgeCost(d, effTier(c, key) + 1, off) : null; }
  if (kind === 'build') return buildCost(c, key)?.cost ?? null;
  if (kind === 'mod') { const lv = s.shipMods[key] ?? 0; if (!SHIPMOD_MAP.has(key) || lv >= MOD_MAX) return null; const m = modCost(key, lv + 1); return { coin: Math.round((m.coin * (1 - c.fx('shipOff'))) / 5) * 5, mats: m.mats }; }
  if (kind === 'craft') { const d = r.gear.get(key) ?? r.baits.get(key); return d?.craft ? { mats: Object.fromEntries(Object.entries(d.craft).filter(([k]) => k !== 'coin' && k !== 'pearl')), coin: d.craft.coin, pearl: d.craft.pearl } : null; }
  if (id === 'refreshBoard') { const k = Math.max(0, today(c, 'refresh') - c.fx('boardFree') + 1); return k ? { coin: Math.round((questReward(s.lv, 3).coin * Math.pow(1.6, k - 1)) / 5) * 5 } : { coin: 0 }; }
  if (id === 'tea') return { coin: Math.max(5, Math.round((perHour(s.lv).coin * 0.03) / 5) * 5) };
  if (id in SHIPS) { const p = SHIPS[id as ShipId].price; return p ? { coin: Math.round((p * (1 - c.fx('shipOff'))) / 10) * 10 } : null; }
  return shelf(c).find((x) => x.id === id)?.cost ?? tokens(c).find((x) => x.id === id)?.cost ?? null;
}
/** 今日某事已做几次 */
const today = (c: Core, k: string) => (c.n('day:' + k) === c.s.day ? c.n('times:' + k) : 0);
const mark = (c: Core, k: string) => { const v = today(c, k) + 1; c.s.count['day:' + k] = c.s.day; c.s.count['times:' + k] = v; };
const lackOr = (c: Core, cost: Cost | null, n = 1, none = t("There's nothing like that here.")) => (cost ? c.lack(cost, n) : none);
const slotAt: Record<Extract<Cmd, { c: 'slot' }>['kind'], (lv: number) => string> = {
  active: (lv) => T`This skill slot opens at level ${lv}.`, heart: (lv) => T`This Core slot opens at level ${lv}.`, soul: (lv) => T`This Sample slot opens at level ${lv}.`,
  companion: (lv) => T`This Bandmate slot opens at level ${lv}.`, ult: (lv) => T`Drops open at level ${lv}.`, bond: (lv) => T`Mashups open at level ${lv}.`,
};
const unlearned = () => t("You haven't learned this one. Put a Style Point in it first."), owned = () => t('You already have it.'), notOwned = () => t("You don't have this one."), notInTank = () => t("That fish isn't in your Aquarium."), notInHold = () => t("That fish isn't in your hold.");

function checkSlot(e: Env, x: Extract<Cmd, { c: 'slot' }>): string | null {
  const { c } = e, s = c.s, p = preset(c), r = build().registry, need = x.kind === 'active' ? SLOT_LV.actives[x.i] : x.kind === 'heart' ? SLOT_LV.hearts[x.i] : x.kind === 'soul' ? SLOT_LV.souls[x.i] : x.kind === 'companion' ? SLOT_LV.companions[x.i] : x.i === 0 ? SLOT_LV[x.kind] : undefined;
  if (need === undefined) return t("There's no slot there."); if (s.lv < need) return slotAt[x.kind](need); if (x.id === null) return null;
  switch (x.kind) {
    case 'active': { const a = r.actives.get(x.id); return !a || a.ult ? t("That skill doesn't fit in this slot.") : !p.nodes[x.id] ? unlearned() : null; }
    case 'ult': { const a = r.actives.get(x.id); return !a?.ult ? t('Only a Drop fits in this slot.') : !p.nodes[x.id] ? unlearned() : null; }
    case 'heart': return nodeOf(x.id)?.kind !== 'heart' ? t('Only a Core fits in this slot.') : !p.nodes[x.id] ? unlearned() : null;
    case 'soul': return !r.souls.has(x.id) ? t("There's no such Sample.") : !c.soulRank(x.id) ? t("You don't have this Sample yet. Catch that fish a few more times.") : null;
    case 'companion': { const f = s.pond.find((q) => q.uid === x.id); return !f ? notInTank() : x.i >= shipStats(s.ship, s.shipMods).live ? t('The Livewell on this boat is full. Bigger boats take more Bandmates.') : null; }
    case 'bond': { const b = r.bonds.get(x.id); if (!b) return t("There's no such Mashup."); const ss = ([] as SchoolId[]).concat(b.school ?? []), bad = ss.find((q) => spent(p, q) < 8); return bad ? T`Put 8 points into ${r.schools.get(bad)?.name ?? bad} first.` : null; }
  }
}

/** 舱里现有的鱼，换到这条船上装不装得下 */
const fitsHold = (c: Core, id: ShipId) => c.s.hold.reduce((a, f) => a + holdCost(f.tier), 0) <= shipStats(id, c.s.shipMods, c.fx('hold')).hold;
export function check(e: Env, x: Cmd): string | null {
  const { c } = e, s = c.s, r = build().registry;
  switch (x.c) {
    case 'sell': { const d = docked(c); if (d) return d; if (!s.hold.length) return t('Your hold is empty. Go catch something.'); return x.uids !== 'all' && !x.uids.some((u) => s.hold.some((f) => f.uid === u)) ? notInHold() : null; }
    case 'keep': return docked(c) ?? (!s.hold.some((f) => f.uid === x.uid) ? notInHold() : s.pond.length >= c.fx('pondCap') ? t('The Aquarium is full. Let a fish go, or make it bigger at home.') : null);
    case 'free': return s.hold.some((f) => f.uid === x.uid) || s.pond.some((f) => f.uid === x.uid) ? null : t('That fish is long gone.');
    case 'feed': return atHome(c) ?? (!s.pond.some((f) => f.uid === x.uid) ? notInTank() : !s.hold.some((f) => f.uid === x.food) ? notInHold() : s.pond.find((f) => f.uid === x.uid)!.lv >= c.fx('pondLv') ? t("It can't grow any more in here. Make the Aquarium bigger first.") : null);
    case 'buy': { const d = c.s.fogShop ? null : docked(c); if (d) return d; const it = shelf(c).find((q) => q.id === x.id), n = x.n ?? 1; if (!it) return t("They don't sell that here."); if (it.owned) return owned(); if (n < 1 || n !== Math.floor(n)) return t('Pick a whole number.'); if (it.kind === 'gear' && n > 1) return t('One is plenty.'); if (it.left !== undefined && it.left < n) return it.left ? T`Only ${it.left} left today.` : t('Sold out. Come back tomorrow.'); return c.lack(it.cost, n); }
    case 'craft': { const d = docked(c); if (d) return d; const g = r.gear.get(x.id); if (g && s.gear[x.id]) return owned(); return lackOr(c, costOf(c, 'craft:' + x.id), x.n ?? 1, t('Nobody here can build that.')); }
    case 'temper': { const d = docked(c); if (d) return d; if (!isOpen('temper', s.lv)) return t('Juno starts tuning gear at level 3.'); const g = s.gear[x.id]; if (!g || !r.gear.has(x.id)) return notOwned(); if (g.plus >= 10) return t("It's at +10. That's the top."); if (g.plus >= c.fx('temperCap')) return t("That's as high as Juno can go right now. Upgrade her Workshop on Backbeat."); return c.lack(costOf(c, 'temper:' + x.id)!); }
    case 'forge': { const d = docked(c); if (d) return d; const g = r.gear.get(x.id); if (!g || !s.gear[x.id]) return notOwned(); if (g.rarity < 3) return t('Only Rare gear or better can be rebuilt.'); if (!isOpen('forge', s.lv)) return t('Rebuilding opens at level 16.'); const f = c.fx('forge'), now = effTier(c, x.id); if (!f) return t("Upgrade Juno's Workshop to level 2 first. It's on Backbeat."); if (now >= 10) return t("It's Tier 10. That's the top."); if (now + 1 > g.tier + f) return t("Juno's Workshop needs another level for this one."); return c.lack(costOf(c, 'forge:' + x.id)!); }
    case 'equip': { const g = r.gear.get(x.id); return !g || !s.gear[x.id] ? notOwned() : g.slot !== x.slot ? t("It doesn't go there.") : null; }
    case 'bait': return x.id === null || (s.baits[x.id] ?? 0) > 0 ? null : t("You're out of this bait. Try a market.");
    case 'learn': {
      const n = nodeOf(x.node); if (!n) return t("There's no such skill."); const o = schoolOpen(c, n.school); if (o) return o; const p = preset(c), lv = p.nodes[x.node] ?? 0;
      if (n.kind === 'active' && lv >= 3) return x.variant && x.variant !== lv ? null : t("This one's maxed out."); if (lv >= n.max) return t("This one's maxed out.");
      if (n.kind === 'heart' && s.lv < SLOT_LV.hearts[0]) return T`Cores open at level ${SLOT_LV.hearts[0]}.`; if (n.kind === 'ult' && s.lv < SLOT_LV.ult) return slotAt.ult(SLOT_LV.ult);
      if (n.need > spent(p, n.school)) return P(n.need, 'Put {0} point into this Style to open this row.', 'Put {0} points into this Style to open this row.'); if (n.kind === 'active' && lv === 2 && !x.variant) return t('Level 3 comes in two versions. Pick one.'); const q = points(c); return q.used >= q.total ? t('No Style Points left. Level up or beat a Headliner to get more.') : null;
    }
    case 'respec': return s.docked || c.fx('respecSea') ? (Object.keys(preset(c).nodes).length ? null : t("You haven't spent any points yet.")) : t('Dock at a harbor to move your points. With a Recording Studio at home, you can do it at sea.');
    case 'slot': return checkSlot(e, x);
    case 'preset': return x.i < 0 || x.i >= s.presets.length ? t("There's no such loadout.") : x.i && !isOpen('preset', s.lv) ? t('Extra loadouts open at level 7.') : null;
    case 'presetName': return s.presets[x.i] ? (x.name.trim() ? null : t('It needs a name. Any name.')) : t("There's no such loadout.");
    case 'ship': return docked(c) ?? (!s.ships.includes(x.id) ? t("You don't have this boat.") : fitsHold(c, x.id) ? null : t("Your catch won't fit in this boat. Sell a few fish first."));
    case 'buyShip': { const d = docked(c); if (d) return d; const h = SHIPS[x.id]; if (!h) return t("There's no such boat."); if (s.ships.includes(x.id)) return owned(); if (!h.price) return t("This boat isn't for sale."); if (e.gear() < h.gearReq - 0.01) return T`Tunde says not yet. Get your gear to Tier ${h.gearReq} first.`; return c.lack(costOf(c, x.id)!); }
    case 'mod': { const d = docked(c); if (d) return d; const m = SHIPMOD_MAP.get(x.id), lv = s.shipMods[x.id] ?? 0; if (!m) return t("There's no such ship part."); if (!s.ships.includes(m.ship)) return t("You don't have this boat."); if (lv >= MOD_MAX) return t('This part is maxed out.'); if (lv >= c.fx('modCap')) return t("Tunde's Boatyard on Backbeat needs another level for this one."); return c.lack(costOf(c, 'mod:' + x.id)!); }
    case 'paint': return s.paints.includes(x.id) ? null : PAINT_MAP.get(x.id)?.token ? t('This paint costs Stamps. You earn those in Freestyle.') : t("You don't have this paint yet. Any market sells it.");
    case 'build': { const d = atHome(c); if (d) return d; const b = buildCost(c, x.id); if (!b) return HOME_MAP.has(x.id) ? t("It's as big as it gets.") : t("There's no such building."); return s.lv < b.lv ? T`You can build this at level ${b.lv}.` : c.lack(b.cost); }
    case 'collect': { const d = atHome(c); if (d) return d; const p = pending(c); return p.coin || Object.keys(p.mats).length || Object.keys(p.baits).length ? null : t('Nothing to pick up yet. Give it some time.'); }
    case 'accept': { const b = s.board.find((q) => q.id === x.id); if (b) return b.taken ? t('You already took this one.') : s.board.filter((q) => q.taken).length >= TAKE_MAX ? T`You can hold ${TAKE_MAX} Gigs at a time. Finish one first.` : null; const q = c.def(x.id); return q && available(c, q) ? null : t("You can't take this one right now."); }
    case 'turnin': { const b = s.board.find((q) => q.id === x.id); if (b) return !b.taken ? t('Take the Gig first.') : b.prog < contractNeed(b.want) ? t("It's not done yet.") : docked(c); return canTurnin(c, x.id) ? null : t("It's not done yet."); }
    case 'drop': { if (s.board.some((q) => q.id === x.id && q.taken)) return null; const q = c.def(x.id); return !q || !s.quests.some((z) => z.id === x.id) ? t("You're not doing this one.") : q.kind === 'main' ? t("You can't drop this one. The whole story is in there.") : null; }
    case 'refreshBoard': return docked(c) ?? c.lack(costOf(c, 'refreshBoard')!);
    case 'talk': case 'flag': return null;
    case 'gain': return (x.coin ?? 0) < 0 && s.coin < -x.coin! ? t("You don't have enough clams.") : null;
    case 'choose': return choiceOf(c, x.quest, x.choice) ? null : t("That's not one of the choices.");
    case 'rest': return docked(c) ?? (x.until >= 0 && x.until < 24 ? null : t("There's no such hour."));
    case 'unlockToken': { const it = tokens(c).find((q) => q.id === x.id); return !it ? t("There's nothing like that here.") : it.owned ? owned() : c.lack(it.cost); }
    case 'track': return x.id === null || s.quests.some((q) => q.id === x.id) ? null : t("You're not doing this one.");
    case 'tea': { const d = atHome(c); if (d) return d; const i = TEAS.findIndex((t) => t.id === x.id); if (i < 0) return t("There's no such drink."); if (i >= c.fx('tea')) return t("It's not on the menu yet. Upgrade the Juice Bar."); if (s.tea?.day === s.day) return t('One a day. You can already hear yourself slosh.'); return c.lack({ coin: teaCost(c, i) }); }
  }
}
export const teaCost = (c: Core, i: number) => Math.round((costOf(c, 'tea')!.coin! * TEAS[i]!.coin) / 5) * 5;

function take(c: Core, it: ShopItem, n: number) {
  const s = c.s; if (s.shopDay !== s.day) { s.shopDay = s.day; s.shopBuy = {}; } if (it.left !== undefined) s.shopBuy[it.id] = (s.shopBuy[it.id] ?? 0) + n; c.pay(it.cost, n);
  if (it.kind !== 'special') { c.item(it.id, n); return; } const d = SPECIAL_MAP.get(it.id)!; if (d.once) c.flag('own:' + d.id); c.emit({ k: 'item', id: d.id, n });
  for (let i = 0; i < n; i++) { c.mats(d.give?.mats); if (d.give?.bait) { const bs = [...build().registry.baits.values()].filter((b) => !b.reusable && b.price && b.tier <= s.lv / 6 + 2), g = c.rng('baitbag'); if (bs.length) for (let k = 0; k < 6; k++) c.item(g.pick(bs).id, 3); } if (d.give?.flag) c.flag(d.give.flag); }
}
export function exec(e: Env, x: Cmd) {
  const { c } = e, s = c.s;
  switch (x.c) {
    case 'sell': {
      const go = s.hold.filter((f) => x.uids === 'all' || x.uids.includes(f.uid)); let sum = 0; const mul = e.coinMul();
      for (const f of go) { const v = sellValue(c, f, mul); sum += v; if (v > (s.records.bestsale ?? 0)) s.records.bestsale = v; } s.hold = s.hold.filter((f) => !go.includes(f)); c.coin(sum); c.count('sold', go.length); onSell(c, go.length); break;
    }
    case 'keep': { const f = s.hold.find((q) => q.uid === x.uid)!; s.hold = s.hold.filter((q) => q !== f); const { q: _q, cm: _m, ...rest } = f; void _q; void _m; s.pond.push({ ...rest, lv: 1, xp: 0 }); c.emit({ k: 'pond', uid: f.uid, lv: 1 }); break; }
    case 'free': {
      const f = s.hold.find((q) => q.uid === x.uid) ?? s.pond.find((q) => q.uid === x.uid)!; s.hold = s.hold.filter((q) => q.uid !== x.uid); s.pond = s.pond.filter((q) => q.uid !== x.uid);
      for (const p of s.presets) p.companions = p.companions.map((q) => (q === x.uid ? null : q)); c.freed(f.sp, f.tier); c.xp(baseXp(f.tier, f.pow) * 0.3); onFree(c, f.sp, f.tier, f.mood); break;
    }
    case 'feed': { const f = s.pond.find((q) => q.uid === x.uid)!, m = s.hold.find((q) => q.uid === x.food)!; s.hold = s.hold.filter((q) => q !== m); growFish(c, f, feedXp(m.tier, m.pow, m.q)); break; }
    case 'buy': take(c, shelf(c).find((q) => q.id === x.id)!, x.n ?? 1); break;
    case 'craft': { const n = x.n ?? 1; c.pay(costOf(c, 'craft:' + x.id)!, n); c.item(x.id, build().registry.gear.has(x.id) ? 1 : n); c.count('crafted'); break; }
    case 'temper': c.pay(costOf(c, 'temper:' + x.id)!); s.gear[x.id]!.plus++; c.count('tempered'); break;
    case 'forge': { const t = effTier(c, x.id) + 1; c.pay(costOf(c, 'forge:' + x.id)!); s.gear[x.id]!.forge = t; s.count.forgemax = Math.max(c.n('forgemax'), t - (build().registry.gear.get(x.id)!.tier as Tier)); break; }
    case 'equip': preset(c).gear[x.slot] = x.id; break;
    case 'bait': preset(c).bait = x.id ?? undefined; break;
    case 'learn': { const p = preset(c), n = nodeOf(x.node)!, lv = p.nodes[x.node] ?? 0; p.nodes[x.node] = n.kind === 'active' && lv >= 2 ? x.variant! : lv + 1; break; }
    case 'respec': { const p = preset(c); for (const id of Object.keys(p.nodes)) if (!x.school || nodeOf(id)?.school === x.school) delete p.nodes[id]; prune(c, p); break; }
    case 'slot': {
      const p = preset(c); if (x.kind === 'ult') p.ult = x.id; else if (x.kind === 'bond') p.bond = x.id; else { const a = x.kind === 'active' ? p.actives : x.kind === 'heart' ? p.hearts : x.kind === 'soul' ? p.souls : p.companions; while (a.length <= x.i) a.push(null); const old = x.id ? a.indexOf(x.id) : -1; if (old >= 0) a[old] = a[x.i]!; a[x.i] = x.id; } break;
    }
    case 'preset': s.preset = x.i; break;
    case 'presetName': s.presets[x.i]!.name = x.name.trim().slice(0, 20); break;
    case 'ship': s.ship = x.id; break;
    case 'buyShip': c.pay(costOf(c, x.id)!); c.item(x.id); if (fitsHold(c, x.id)) s.ship = x.id; else c.emit({ k: 'note', text: t("It's yours! Your catch won't fit in it, though, so you're still in the old boat.") }); break;
    case 'mod': c.pay(costOf(c, 'mod:' + x.id)!); s.shipMods[x.id] = (s.shipMods[x.id] ?? 0) + 1; c.count('modded'); break;
    case 'paint': if (PAINT_MAP.has(x.id)) s.paint = x.id; break;
    case 'build': { c.pay(costOf(c, 'build:' + x.id)!); const lv = (s.home[x.id] ?? 0) + 1; if (x.id === 'smokehouse' && lv === 1) s.homeAt = s.playtime + c.n('offline'); s.home[x.id] = lv; c.emit({ k: 'home', id: x.id, lv }); if (x.id === 'juicebar') refill(c); break; }
    case 'collect': collect(c); break;
    case 'accept': { const b = s.board.find((q) => q.id === x.id); if (b) b.taken = true; else begin(c, c.def(x.id)!); break; }
    case 'turnin': { const b = s.board.find((q) => q.id === x.id); if (b) payout(c, b); else finish(c, c.def(x.id)!); break; }
    case 'drop': if (s.board.some((q) => q.id === x.id)) s.board = s.board.filter((q) => q.id !== x.id); else { s.quests = s.quests.filter((q) => q.id !== x.id); if (s.track === x.id) s.track = null; } break;
    case 'refreshBoard': c.pay(costOf(c, 'refreshBoard')!); mark(c, 'refresh'); refill(c, true); break;
    case 'talk': { onTalk(c, x.npc); for (const q of [...s.quests]) { const d = c.def(q.id); if (d?.giver === x.npc && canTurnin(c, q.id)) finish(c, d); } break; }
    case 'choose': { const o = choiceOf(c, x.quest, x.choice)!; if (o.flag) { const [id, v] = o.flag.split('='); c.flag(id!, v ? +v : 1); } break; }
    case 'flag': c.flag(x.id, x.v); break;
    case 'gain': {
      c.coin(x.coin ?? 0); c.xp(x.xp ?? 0); c.pearl(x.pearl ?? 0); c.token(x.token ?? 0); c.mats(x.mats); for (const [k, v] of Object.entries(x.baits ?? {})) c.item(k, v); for (const [k, v] of Object.entries(x.flags ?? {})) c.flag(k, v);
      if (x.hours) { s.time += x.hours; while (s.time >= 24) { s.time -= 24; s.day++; e.newDay(); } } break;
    }
    case 'rest': { const next = x.until <= s.time, night = next || (s.time < 5 && x.until >= 5); /* 过了子时才睡，也是一夜 */ s.time = x.until; if (next) s.day++; if (night) onRest(c); if (next) e.newDay(); break; }
    case 'unlockToken': { const it = tokens(c).find((q) => q.id === x.id)!; take(c, it, 1); if (!s.expedition.unlocks.includes(x.id)) s.expedition.unlocks.push(x.id); break; }
    case 'track': s.track = x.id; break;
    case 'tea': { const i = TEAS.findIndex((t) => t.id === x.id); c.pay({ coin: teaCost(c, i) }); s.tea = { id: x.id, day: s.day }; if (!s.flags['tea:' + x.id]) { s.flags['tea:' + x.id] = 1; c.count('teakinds'); } break; }
  }
}

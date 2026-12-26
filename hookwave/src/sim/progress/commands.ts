// 全部指令。check 只看不动，返回中文原因；exec 假定 check 已过。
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
  if (picked.length) return picked.includes(s) ? null : '先把阿弦教的这一派练熟，三级再看别的'; return (TRIAL_SCHOOLS as readonly string[]).includes(s) ? null : '三级之后才翻得开这一派的谱';
}
/** 点数变动后，把不再成立的技能、心法、共鸣摘下来 */
function prune(c: Core, p: Preset) {
  const r = build().registry, has = (id: string | null) => !!id && (p.nodes[id] ?? 0) > 0;
  p.actives = p.actives.map((x) => (has(x) ? x : null)); if (!has(p.ult)) p.ult = null; p.hearts = p.hearts.map((x) => (has(x) ? x : null));
  if (p.bond) { const b = r.bonds.get(p.bond), ss = b ? ([] as SchoolId[]).concat(b.school ?? []) : []; if (!b || ss.some((x) => spent(p, x) < 8)) p.bond = null; }
}
const docked = (c: Core) => (c.s.docked ? null : '要靠了岸才行');
const atHome = (c: Core) => (sameHarbor(c.s.docked, 'home') ? null : '要回到归岛才行');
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
const lackOr = (c: Core, cost: Cost | null, n = 1, none = '这里没有这样东西') => (cost ? c.lack(cost, n) : none);
const slotName = { active: '技能位', heart: '心法位', soul: '魄位', companion: '同行位', ult: '绝技位', bond: '共鸣位' } as const;

function checkSlot(e: Env, x: Extract<Cmd, { c: 'slot' }>): string | null {
  const { c } = e, s = c.s, p = preset(c), r = build().registry, need = x.kind === 'active' ? SLOT_LV.actives[x.i] : x.kind === 'heart' ? SLOT_LV.hearts[x.i] : x.kind === 'soul' ? SLOT_LV.souls[x.i] : x.kind === 'companion' ? SLOT_LV.companions[x.i] : x.i === 0 ? SLOT_LV[x.kind] : undefined;
  if (need === undefined) return '没有这一格'; if (s.lv < need) return `${need} 级才开这个${slotName[x.kind]}`; if (x.id === null) return null;
  switch (x.kind) {
    case 'active': { const a = r.actives.get(x.id); return !a || a.ult ? '这不是能装在这里的技能' : !p.nodes[x.id] ? '还没学会这一手' : null; }
    case 'ult': { const a = r.actives.get(x.id); return !a?.ult ? '这不是绝技' : !p.nodes[x.id] ? '还没学会这一手' : null; }
    case 'heart': return nodeOf(x.id)?.kind !== 'heart' ? '这不是心法' : !p.nodes[x.id] ? '还没悟到这门心法' : null;
    case 'soul': return !r.souls.has(x.id) ? '没有这枚鱼魄' : !c.soulRank(x.id) ? '还没得到这枚鱼魄' : null;
    case 'companion': { const f = s.pond.find((q) => q.uid === x.id); return !f ? '塘里没有这条鱼' : x.i >= shipStats(s.ship, s.shipMods).live ? '这艘船的活舱装不下更多' : null; }
    case 'bond': { const b = r.bonds.get(x.id); if (!b) return '没有这样的共鸣'; const ss = ([] as SchoolId[]).concat(b.school ?? []), bad = ss.find((q) => spent(p, q) < 8); return bad ? `「${r.schools.get(bad)?.name ?? bad}」还没投满八点` : null; }
  }
}

/** 舱里现有的鱼，换到这条船上装不装得下 */
const fitsHold = (c: Core, id: ShipId) => c.s.hold.reduce((a, f) => a + holdCost(f.tier), 0) <= shipStats(id, c.s.shipMods, c.fx('hold')).hold;
export function check(e: Env, x: Cmd): string | null {
  const { c } = e, s = c.s, r = build().registry;
  switch (x.c) {
    case 'sell': { const d = docked(c); if (d) return d; if (!s.hold.length) return '舱里没有鱼'; return x.uids !== 'all' && !x.uids.some((u) => s.hold.some((f) => f.uid === u)) ? '舱里没有这条鱼' : null; }
    case 'keep': return docked(c) ?? (!s.hold.some((f) => f.uid === x.uid) ? '舱里没有这条鱼' : s.pond.length >= c.fx('pondCap') ? '鱼塘满了' : null);
    case 'free': return s.hold.some((f) => f.uid === x.uid) || s.pond.some((f) => f.uid === x.uid) ? null : '没有这条鱼';
    case 'feed': return atHome(c) ?? (!s.pond.some((f) => f.uid === x.uid) ? '塘里没有这条鱼' : !s.hold.some((f) => f.uid === x.food) ? '舱里没有这条鱼' : s.pond.find((f) => f.uid === x.uid)!.lv >= c.fx('pondLv') ? '它已经长到这口塘养得起的极限了' : null);
    case 'buy': { const d = c.s.fogShop ? null : docked(c); if (d) return d; const it = shelf(c).find((q) => q.id === x.id), n = x.n ?? 1; if (!it) return '这里不卖这样东西'; if (it.owned) return '你已经有了'; if (n < 1 || n !== Math.floor(n)) return '数目不对'; if (it.kind === 'gear' && n > 1) return '一件就够了'; if (it.left !== undefined && it.left < n) return it.left ? `今天只剩 ${it.left} 件了` : '今天卖完了，明天请早'; return c.lack(it.cost, n); }
    case 'craft': { const d = docked(c); if (d) return d; const g = r.gear.get(x.id); if (g && s.gear[x.id]) return '你已经有了'; return lackOr(c, costOf(c, 'craft:' + x.id), x.n ?? 1, '这样东西打不出来'); }
    case 'temper': { const d = docked(c); if (d) return d; if (!isOpen('temper', s.lv)) return '三级之后阿弦才肯开炉'; const g = s.gear[x.id]; if (!g || !r.gear.has(x.id)) return '你没有这件装备'; if (g.plus >= 10) return '已经淬到顶了'; if (g.plus >= c.fx('temperCap')) return '斫琴坊的炉火还不够旺，得先扩建'; return c.lack(costOf(c, 'temper:' + x.id)!); }
    case 'forge': { const d = docked(c); if (d) return d; const g = r.gear.get(x.id); if (!g || !s.gear[x.id]) return '你没有这件装备'; if (g.rarity < 3) return '这件太普通，重斫不值当'; if (!isOpen('forge', s.lv)) return '十六级之后才能重斫'; const f = c.fx('forge'), t = effTier(c, x.id); if (!f) return '斫琴坊二级才能重斫'; if (t >= 10) return '已经到头了'; if (t + 1 > g.tier + f) return '斫琴坊还得再扩一级'; return c.lack(costOf(c, 'forge:' + x.id)!); }
    case 'equip': { const g = r.gear.get(x.id); return !g || !s.gear[x.id] ? '你没有这件装备' : g.slot !== x.slot ? '装错地方了' : null; }
    case 'bait': return x.id === null || (s.baits[x.id] ?? 0) > 0 ? null : '这种饵用完了';
    case 'learn': {
      const n = nodeOf(x.node); if (!n) return '谱上没有这一条'; const o = schoolOpen(c, n.school); if (o) return o; const p = preset(c), lv = p.nodes[x.node] ?? 0;
      if (n.kind === 'active' && lv >= 3) return x.variant && x.variant !== lv ? null : '已经练到顶了'; if (lv >= n.max) return '已经练到顶了';
      if (n.kind === 'heart' && s.lv < SLOT_LV.hearts[0]) return `${SLOT_LV.hearts[0]} 级才能参悟心法`; if (n.kind === 'ult' && s.lv < SLOT_LV.ult) return `${SLOT_LV.ult} 级才能学绝技`;
      if (n.need > spent(p, n.school)) return `这一行要先在本派投 ${n.need} 点`; if (n.kind === 'active' && lv === 2 && !x.variant) return '第三级要二选一'; const q = points(c); return q.used >= q.total ? '谱点用完了' : null;
    }
    case 'respec': return s.docked || c.fx('respecSea') ? (Object.keys(preset(c).nodes).length ? null : '还没有投过点') : '回港才能洗点（听潮台一级后出海也行）';
    case 'slot': return checkSlot(e, x);
    case 'preset': return x.i < 0 || x.i >= s.presets.length ? '没有这套方案' : x.i && !isOpen('preset', s.lv) ? '七级之后才能换方案' : null;
    case 'presetName': return s.presets[x.i] ? (x.name.trim() ? null : '总得有个名字') : '没有这套方案';
    case 'ship': return docked(c) ?? (!s.ships.includes(x.id) ? '你没有这艘船' : fitsHold(c, x.id) ? null : '舱里的鱼装不下，先去卖掉几尾');
    case 'buyShip': { const d = docked(c); if (d) return d; const h = SHIPS[x.id]; if (!h) return '没有这艘船'; if (s.ships.includes(x.id)) return '你已经有了'; if (!h.price) return '这艘船不卖'; if (e.gear() < h.gearReq - 0.01) return `鲁大脚摇头：装备到 ${h.gearReq} 阶再来开它`; return c.lack(costOf(c, x.id)!); }
    case 'mod': { const d = docked(c); if (d) return d; const m = SHIPMOD_MAP.get(x.id), lv = s.shipMods[x.id] ?? 0; if (!m) return '没有这项改装'; if (!s.ships.includes(m.ship)) return '你没有这艘船'; if (lv >= MOD_MAX) return '已经改到顶了'; if (lv >= c.fx('modCap')) return '归岛的船坞还得再扩一级'; return c.lack(costOf(c, 'mod:' + x.id)!); }
    case 'paint': return s.paints.includes(x.id) ? null : '你还没有这桶漆';
    case 'build': { const d = atHome(c); if (d) return d; const b = buildCost(c, x.id); if (!b) return HOME_MAP.has(x.id) ? '已经修到顶了' : '没有这座建筑'; return s.lv < b.lv ? `${b.lv} 级才能动工` : c.lack(b.cost); }
    case 'collect': { const d = atHome(c); if (d) return d; const p = pending(c); return p.coin || Object.keys(p.mats).length || Object.keys(p.baits).length ? null : '还没攒下什么'; }
    case 'accept': { const b = s.board.find((q) => q.id === x.id); if (b) return b.taken ? '已经揽下了' : s.board.filter((q) => q.taken).length >= TAKE_MAX ? `一次最多揽 ${TAKE_MAX} 份` : null; const q = c.def(x.id); return q && available(c, q) ? null : '现在接不了'; }
    case 'turnin': { const b = s.board.find((q) => q.id === x.id); if (b) return !b.taken ? '还没揽下呢' : b.prog < contractNeed(b.want) ? '还没做完' : docked(c); return canTurnin(c, x.id) ? null : '还没做完'; }
    case 'drop': { if (s.board.some((q) => q.id === x.id && q.taken)) return null; const q = c.def(x.id); return !q || !s.quests.some((z) => z.id === x.id) ? '你没有接这件事' : q.kind === 'main' ? '这件事放不下' : null; }
    case 'refreshBoard': return docked(c) ?? c.lack(costOf(c, 'refreshBoard')!);
    case 'talk': case 'flag': return null;
    case 'gain': return (x.coin ?? 0) < 0 && s.coin < -x.coin! ? '钱不够' : null;
    case 'choose': return choiceOf(c, x.quest, x.choice) ? null : '没有这个选项';
    case 'rest': return docked(c) ?? (x.until >= 0 && x.until < 24 ? null : '没有这个时辰');
    case 'unlockToken': { const it = tokens(c).find((q) => q.id === x.id); return !it ? '没有这样东西' : it.owned ? '你已经有了' : c.lack(it.cost); }
    case 'track': return x.id === null || s.quests.some((q) => q.id === x.id) ? null : '你没有接这件事';
    case 'tea': { const d = atHome(c); if (d) return d; const i = TEAS.findIndex((t) => t.id === x.id); if (i < 0) return '没有这种茶'; if (i >= c.fx('tea')) return '茶摊还没有这种茶'; if (s.tea?.day === s.day) return '今天喝过了，再喝睡不着'; return c.lack({ coin: teaCost(c, i) }); }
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
    case 'presetName': s.presets[x.i]!.name = x.name.trim().slice(0, 12); break;
    case 'ship': s.ship = x.id; break;
    case 'buyShip': c.pay(costOf(c, x.id)!); c.item(x.id); if (fitsHold(c, x.id)) s.ship = x.id; else c.emit({ k: 'note', text: '船买下了，舱里的鱼装不下，先不换' }); break;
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

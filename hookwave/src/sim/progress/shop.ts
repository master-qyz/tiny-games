// 货架与行情。常驻货随海域与等级，每日特供按「日子 + 港口」固定随机，读档不变。
import { REGION_ORDER } from '../../core/types';
import type { Clan, MatId, RegionId } from '../../core/types';
import { CLANS } from '../../data/clans';
import { REGIONS } from '../../data/regions';
import { speciesIn } from '../../data/species';
import { CORE_FISH, MAT_STOCK, PAINTS, SHOPS, SPECIALS } from '../../data/shop';
import { isOpen } from '../../data/unlocks';
import { REGION_G } from '../fight/api';
import type { FishInstance } from '../fight/api';
import { build } from './deps';
import { baseValue, fishValue } from './economy';
import type { Cost, ShopItem } from './api';
import type { Core } from './core';
import { T, t } from '../../i18n';

const MAT_DESC: Partial<Record<MatId, string>> = { wood: t('Boats and houses eat this stuff.'), iron: t('For hooks, engines and anything else that goes clang.'), silk: t('Light, strong and impossible to put away neatly.') };

export function market(c: Core): { hot: Clan; cold: Clan } {
  const pool = [...new Set(c.s.unlocked.flatMap((r) => speciesIn(r).map((s) => s.clan)))], g = c.dayRng('market'); if (!pool.length) return { hot: 'silver', cold: 'jelly' };
  const hot = g.pick(pool), rest = pool.filter((x) => x !== hot); return { hot, cold: rest.length ? g.pick(rest) : hot };
}
export function sellValue(c: Core, f: FishInstance & { q: number; cm?: number }, coinMul: number): number {
  const sp = c.sp(f.sp), m = market(c), k = m.hot === sp.clan ? 1 + c.fx('hot') : m.cold === sp.clan ? 0.88 : 1;
  return Math.max(1, Math.round(fishValue(sp, f) * k * (1 + c.fx('sell')) * (f.q >= 95 ? 1 + c.fx('auction') : 1) * coinMul));
}
const corePrice = (r: RegionId) => Math.round((baseValue(4, REGION_G[r]) * CORE_FISH) / 5) * 5;
const bought = (c: Core, id: string) => (c.s.shopDay === c.s.day ? c.s.shopBuy[id] ?? 0 : 0);

/** 雾里的货担：竿轮弦钩各两三件，来路不明。常有越级货，价钱看他心情 */
function fogShelf(c: Core): ShopItem[] {
  const s = c.s, def = SHOPS[s.region], g = c.dayRng('fog:' + s.region), out: ShopItem[] = [], pool = [...build().registry.gear.values()].filter((x) => x.price && x.price > 0 && x.tier >= def.gear[0] && x.tier <= def.gear[1] + 2 && x.rarity >= 2);
  // 当天的货序与价钱先定死，今天买走的仍占着位子：否则买一件就等于重抽一回货架
  for (const slot of ['rod', 'reel', 'line', 'hook'] as const) {
    const L = pool.filter((x) => x.slot === slot);
    for (let n = 0; n < 3 && L.length; ) { const x = L.splice(g.int(0, L.length - 1), 1)[0]!, k = x.tier > def.gear[1] ? g.pick([1, 1.15, 1.3]) : g.pick([0.55, 0.65, 0.8]), got = bought(c, x.id); if (s.gear[x.id] && !got) continue; n++; out.push({ id: x.id, kind: 'gear', name: x.name, desc: x.desc, cost: { coin: Math.round((x.price! * k) / 5) * 5 }, today: true, owned: !!s.gear[x.id], left: Math.max(0, 1 - got) }); }
  }
  return out;
}
export function shelf(c: Core): ShopItem[] {
  if (c.s.fogShop && !c.s.docked) return fogShelf(c);
  const s = c.s, rg = s.region, def = SHOPS[rg], ord = REGION_ORDER.indexOf(rg), r = build().registry, out: ShopItem[] = [], home = rg === 'sunny' || rg === 'hush' || rg === 'skysea';
  const push = (o: ShopItem) => { if (!out.some((x) => x.id === o.id)) { const lim = o.left; out.push(lim === undefined ? o : { ...o, left: Math.max(0, lim - bought(c, o.id)) }); } };
  const gearCost = (p: number): Cost => ({ coin: Math.round((p * (1 - c.fx('craftOff') * 0.5)) / 5) * 5 });
  const sale = [...r.gear.values()].filter((g) => g.price && g.price > 0);
  for (const g of sale) if (g.tier >= def.gear[0] && g.tier <= def.gear[1] && g.rarity <= 3) push({ id: g.id, kind: 'gear', name: g.name, desc: g.desc, cost: gearCost(g.price!), owned: !!s.gear[g.id] });
  const baitTop = Math.max(home ? c.fx('baitTier') : 0, ord + 2);
  for (const b of r.baits.values()) if (b.price && b.tier <= baitTop && (home || b.tier >= ord - 1)) push({ id: b.id, kind: 'bait', name: b.name, desc: b.desc, cost: { coin: b.price } });
  for (const m of MAT_STOCK) push({ id: m.id, kind: 'mat', name: c.matName(m.id), desc: MAT_DESC[m.id]!, cost: { coin: Math.round(m.coin * def.mat) }, left: m.n });
  const mk = c.fx('matShop'); if (mk >= 2) for (const x of mk >= 3 ? s.unlocked : [rg]) push({ id: `core:${x}`, kind: 'mat', name: c.matName(`core:${x}`), desc: T`A lump of pure ${REGIONS[x].name}, still humming. The good stuff is built with it.`, cost: { coin: corePrice(x) }, left: 3 });
  for (const p of PAINTS) if (!p.token && p.id !== 'plain') push({ id: p.id, kind: 'paint', name: p.name, desc: p.desc, cost: { coin: p.coin, pearl: p.pearl }, owned: s.paints.includes(p.id) });
  for (const x of SPECIALS) if (!x.token && s.lv >= x.lv && (!x.region || x.region === rg)) push({ id: x.id, kind: 'special', name: x.name, desc: x.desc, cost: { coin: x.coin, pearl: x.pearl }, owned: x.once && !!s.flags['own:' + x.id], left: x.once ? undefined : 2 });
  // 今日特供：打折的器、越级的饵、成捆的料、偶尔一颗珠
  const g = c.dayRng('shop:' + rg), n = c.fx('shopSlots');
  const good = sale.filter((x) => x.tier >= def.gear[0] && x.tier <= def.gear[1] + 1 && x.rarity >= 2 && !s.gear[x.id]), rare = [...r.baits.values()].filter((b) => b.price && b.tier > baitTop && b.tier <= baitTop + 2 && isOpen('rarebait', s.lv));
  for (let i = 0, k = 0; i < n && k < 30; k++) {
    const roll = g.next(), was = out.filter((x) => x.today).length;
    if (roll < 0.34 && good.length) { const x = g.pick(good), k = x.tier > def.gear[1] ? 1.25 : g.pick([0.75, 0.8, 0.85]); const at = out.findIndex((o) => o.id === x.id); if (at >= 0 && out[at]!.today) continue; const it: ShopItem = { id: x.id, kind: 'gear', name: x.name, desc: x.desc, cost: gearCost(x.price! * k), today: true, left: Math.max(0, 1 - bought(c, x.id)) }; if (at >= 0) out[at] = it; else out.push(it); }
    else if (roll < 0.52 && rare.length) { const b = g.pick(rare); push({ id: b.id, kind: 'bait', name: b.name, desc: b.desc, cost: { coin: Math.round(b.price! * 1.15) }, today: true, left: 12 }); }
    else if (roll < 0.76) { const x = g.pick(s.unlocked); push({ id: `core:${x}`, kind: 'mat', name: c.matName(`core:${x}`), desc: T`A lump of pure ${REGIONS[x].name}, still humming. The good stuff is built with it.`, cost: { coin: Math.round(corePrice(x) * 0.85) }, today: true, left: 2 }); }
    else if (roll < 0.95) { const cl = g.pick([...new Set(speciesIn(rg).map((q) => q.clan))].concat('silver')), id: MatId = `scale:${cl}`; push({ id, kind: 'mat', name: c.matName(id), desc: T`They shed these all the time and never come back for them. Family: ${CLANS[cl].name}.`, cost: { coin: Math.round((baseValue(2, REGION_G[rg]) * 0.5) / 5) * 5 || 5 }, today: true, left: 8 }); }
    else if (s.lv >= 10) push({ id: 'pearl', kind: 'mat', name: c.matName('pearl'), desc: t('The clam has no idea what this is worth. Keep it that way.'), cost: { coin: Math.round((baseValue(6, REGION_G[rg]) * 2.4) / 10) * 10 }, today: true, left: 1 });
    if (out.filter((x) => x.today).length > was) i++;
  }
  return out;
}
export function tokens(c: Core): ShopItem[] {
  const s = c.s, out: ShopItem[] = [];
  for (const x of SPECIALS) if (x.token) out.push({ id: x.id, kind: 'special', name: x.name, desc: x.desc, cost: { token: x.token }, owned: !!s.flags['own:' + x.id] });
  for (const p of PAINTS) if (p.token) out.push({ id: p.id, kind: 'paint', name: p.name, desc: p.desc, cost: { token: p.token }, owned: s.paints.includes(p.id) });
  return out;
}

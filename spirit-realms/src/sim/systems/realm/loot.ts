/** 战利品：秘境按 RealmDef.loot 与阶位、主世界按本界资源点产出 + 通用补给；品质偏向、机缘、灵纹刻印、词缀加成 */
import type { ItemStack, RealmDef, WorldDef } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { ITEMS, getItem, getNode, getSpecies } from '../../../shared/data';
import { clamp } from '../../../shared/math';
import { svc } from '../../services';
import type { RealmState } from './state';

type Row = { item: string; w: number; minTier?: number };
const rows = (s: string): Row[] => s.split(' ').map(t => { const [a, m] = t.split('@'), i = a.lastIndexOf(':'); return { item: a.slice(0, i), w: +a.slice(i + 1), minTier: m ? +m : undefined }; });
/** 主世界宝箱的通用补给（@后为等效阶位） */
const SUPPLY = rows('talisman1:9 talisman2:6@2 talisman3:3@3 talisman4:0.9@5 potion_hp1:7 potion_hp2:4.5@2 potion_hp3:1.6@4 potion_sp1:4 potion_sp2:2@3 salve:2.2 revive:0.8@2 recallscroll:3 realmkey:1.6 starchart:1.2@2 crystal:8 relic_jade:0.7 relic_bronze:0.4@2 relic_mask:0.3@4');
const mains = new WeakMap<WorldDef, Row[]>();
function mainTable(d: WorldDef): Row[] {
  let l = mains.get(d); if (l) return l; l = [...SUPPLY]; const m = new Map<string, number>();
  for (const { id } of d.nodes) { const n = getNode(id); if (n && n.kind !== 'lock' && n.kind !== 'fish') for (const q of n.drops) m.set(q.item, (m.get(q.item) ?? 0) + 2.2 * q.chance); }
  for (const [item, w] of m) l.push({ item, w: Math.min(5, w) }); for (const i of ITEMS) if (i.cat === 'seed') l.push({ item: i.id, w: 0.7, minTier: i.rarity }); mains.set(d, l); return l;
}
/** 一格的数量：以灵玉价值为锚，便宜的给一把，贵重的只有一件 */
function amount(w: World, id: string, tier: number): number { const d = getItem(id)!; if (d.value >= 80 || id.startsWith('relic_') || d.stack === 1) return 1; return clamp(Math.round(w.rng.range(0.7, 1.4) * 20 * (1 + 0.35 * (tier - 1)) / Math.max(1.5, d.value)), 1, Math.min(d.stack, 8 + tier * 2)); }
/** 灵纹刻印：从本地灵兽中抽，稀有与独占的权重较低 */
function seal(w: World): ItemStack | null {
  const x = (w.def as RealmDef).exclusive ?? [], l = [...w.def.spawns.filter(s => s.w > 0 && !x.includes(s.sp)).map(s => ({ sp: s.sp, w: Math.max(1, s.w) })), ...x.map(sp => ({ sp, w: 1.2 }))].filter(s => getSpecies(s.sp)); return l.length ? { id: 'seal:' + w.rng.weighted(l, s => s.w).sp, n: 1 } : null;
}
export function rollLoot(w: World, tier: number, bias: number, p?: PlayerEnt): ItemStack {
  tier = clamp(Math.round(tier) || 1, 1, 5); bias = clamp(bias || 0, 0, 4); const m = (w.state.realm as RealmState | undefined)?.muts, luck = clamp(p?.stats.mods.luck ?? 0, 0, 1.5), base = w.tier ? 0.018 + tier * 0.007 + bias * 0.013 : 0.004 + bias * 0.01;
  if (w.rng.chance(base * (1 + luck * 0.5) * (m?.has('runes') ? 3 : 1))) { const s = seal(w); if (s) return s; }
  const l = (w.tier ? (w.def as RealmDef).loot : mainTable(w.def)).filter(r => (r.minTier ?? 1) <= tier && getItem(r.item)); if (!l.length) return { id: getItem('crystal') ? 'crystal' : ITEMS[0].id, n: 1 };
  const k = 1 + 0.42 * bias + 0.25 * luck, r = w.rng.weighted(l, r => { const d = getItem(r.item)!; return r.w * k ** (d.rarity - 2) * (r.item.startsWith('relic_') && m?.has('drought') ? 2 : 1); }); return { id: r.item, n: amount(w, r.item, tier) };
}
export const valueOf = (s: ItemStack | null): number => s ? (getItem(s.id)?.value ?? 0) * s.n : 0;
Object.assign(svc, { rollLoot });

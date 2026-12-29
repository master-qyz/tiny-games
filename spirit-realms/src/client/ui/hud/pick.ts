/** 触屏随手键该递上哪一样：只管判断，不碰界面。界面在 quick.tsx，测试在 tests/pick.test.ts */
import { getItem } from '../../../shared/data';
import type { ItemDef } from '../../../shared/types';

export interface Body { hp: number; maxHp: number; sp: number; maxSp: number; hunger: number; temp: number }
export interface Pile { id: string; n: number; d: ItemDef }
/** want=该用了，亮起来；dire=再不用要出事 */
export interface Call { lv: 'want' | 'dire'; text: string }
/** 冷热到这一步就会一直掉血（与 tips.tsx 的提醒同一条线） */
export const HOT = 33, COLD = 9;

const piles = (bag: readonly ({ id: string; n: number } | null)[], ok: (d: ItemDef) => boolean): Pile[] => {
  const m = new Map<string, Pile>(); for (const s of bag) { if (!s) continue; const o = m.get(s.id), d = o?.d ?? getItem(s.id); if (o) o.n += s.n; else if (d && ok(d)) m.set(s.id, { id: s.id, n: s.n, d }); } return [...m.values()];
};
/** 生的多是做菜、喂兽的料，排在熟食后面 */
const raw = (d: ItemDef) => !!d.feed;
export const foodsOf = (bag: Parameters<typeof piles>[0]) => piles(bag, d => d.cat === 'food' && !!d.food).sort((a, b) => +raw(a.d) - +raw(b.d) || b.d.food!.hunger - a.d.food!.hunger);
export const medsOf = (bag: Parameters<typeof piles>[0]) => piles(bag, d => d.cat === 'potion' && (!!d.food || d.use === 'heal')).sort((a, b) => kind(a.d) - kind(b.d) || a.d.rarity - b.d.rarity);
export const seedsOf = (bag: Parameters<typeof piles>[0]) => piles(bag, d => d.use === 'plant').sort((a, b) => b.n - a.n);
/** 契符：够用的先摆，好的留着 */
export const charmsOf = (bag: Parameters<typeof piles>[0]) => piles(bag, d => !!d.talisman).sort((a, b) => a.d.talisman!.bonus - b.d.talisman!.bonus);
/** 药的次序：回血、回灵、其余增益 */
const kind = (d: ItemDef) => d.food?.hp || d.use === 'heal' ? 0 : d.food?.sp ? 1 : 2;
/** 这一样顶得住眼下的冷或热 */
const eases = (d: ItemDef, b: Body) => { const s = d.food?.buff?.stats; return b.temp > HOT ? (s?.heatRes ?? 0) > 0 : b.temp < COLD ? (s?.coldRes ?? 0) > 0 : false; };

/** 食物：手动挑过的一直用到吃完；没挑过就找一样正好填饱、不浪费的，有增益的好菜留给玩家自己决定什么时候吃 */
export function bestFood(l: Pile[], b: Body, keep?: string): Pile | undefined {
  const kept = l.find(p => p.id === keep); if (kept) return kept; const need = 100 - b.hunger;
  const score = ({ d }: Pile) => { const h = d.food!.hunger; return Math.min(h, need) - Math.max(0, h - need) * 0.5 - (raw(d) ? 8 : 0) - (d.food!.buff ? 6 : 0) - d.rarity * 3; };
  return [...l].sort((x, y) => score(y) - score(x))[0];
}
/** 药：先救急——血少给回血药，冻着热着给对症的，灵力见底给回灵药；都不急才给手动挑过的那样 */
export function bestMed(l: Pile[], b: Body, keep?: string): Pile | undefined {
  const kept = l.find(p => p.id === keep), heals = l.filter(p => kind(p.d) === 0), hurt = b.hp < b.maxHp * 0.6;
  if (hurt && heals.length) { if (kept && kind(kept.d) === 0) return kept; const miss = b.maxHp - b.hp, by = [...heals].sort((x, y) => (x.d.food?.hp ?? 60) - (y.d.food?.hp ?? 60)); return by.find(p => (p.d.food?.hp ?? 60) >= miss * 0.5) ?? by[by.length - 1]; }
  return l.find(p => eases(p.d, b)) ?? (b.sp < b.maxSp * 0.3 ? l.find(p => !!p.d.food?.sp) : undefined) ?? kept ?? heals[0] ?? l[0];
}
export const foodCall = (b: Body): Call | null => b.hunger < 10 ? { lv: 'dire', text: '饿坏了' } : b.hunger < 30 ? { lv: 'want', text: '饿了' } : null;
/** p 是药键上此刻摆着的那样：手头没有对症的就不叫 */
export function medCall(b: Body, p: Pile): Call | null {
  const f = p.d.food, r = b.hp / b.maxHp; if (kind(p.d) === 0 && r < 0.5) return r < 0.25 ? { lv: 'dire', text: '快回血' } : { lv: 'want', text: '回血' };
  if (eases(p.d, b)) return { lv: 'want', text: b.temp > HOT ? '避暑' : '驱寒' }; return f?.sp && b.sp < b.maxSp * 0.2 ? { lv: 'want', text: '回灵' } : null;
}
/** 现在用它有没有用处：没用处时点一下是展开来挑，不会白白吃掉 */
export const useful = ({ d }: Pile, b: Body) => { const f = d.food; return d.use === 'heal' ? b.hp < b.maxHp * 0.95 : !!f && (f.hunger > 0 && b.hunger < 90 || !!f.hp && b.hp < b.maxHp * 0.95 || !!f.sp && b.sp < b.maxSp * 0.8 || eases(d, b)); };
/** 手挑的就是下次要用的，尤其增益丹没有回血回灵量。能否服用仍由服务器判定。 */
export const directUse = (p: Pile, b: Body, keep?: string) => p.id === keep || useful(p, b);
/** 一行说清吃下去得什么 */
export function gain(d: ItemDef): string {
  const f = d.food, l = !f ? [] : [f.hunger && `饱食+${f.hunger}`, f.hp && `生命+${f.hp}`, f.sp && `灵力+${f.sp}`, f.buff && `${f.buff.name} ${Math.round(f.buff.dur / 60)} 分钟`].filter(Boolean); return l.length ? l.join('　') : d.talisman ? d.talisman.bonus > 0 ? `收服更容易，+${Math.round(d.talisman.bonus * 100)}%` : '拿在手上，按攻击键投出' : d.use === 'plant' ? '拿在手上，按攻击键翻地、播种' : d.desc.split(/[，。]/)[0];
}
/** 秘境里用得上的，按要紧排：回血药、回灵药、还魂、契符、熟食、增益丹、生食 */
const rate = (d: ItemDef) => d.cat === 'potion' && (d.food?.hp || d.use === 'heal') ? 0 : d.food?.sp && d.cat === 'potion' ? 1 : d.use === 'revive' ? 2 : d.talisman ? 3 : d.cat === 'food' ? d.feed ? 6 : 4 : 5;
export const packable = (bag: Parameters<typeof piles>[0]) => [...new Set(bag.flatMap(b => b ? [b.id] : []))].filter(id => ['eat', 'throw', 'heal', 'revive'].includes(getItem(id)?.use ?? '')).sort((a, b) => { const x = getItem(a)!, y = getItem(b)!; return rate(x) - rate(y) || y.rarity - x.rarity || (y.food?.hunger ?? 0) - (x.food?.hunger ?? 0); });

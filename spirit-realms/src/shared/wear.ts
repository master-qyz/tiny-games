/**
 * 自己的装备：人物底子、穿戴判断、逐件给了多少、刃由谁化。纯函数，模拟层、灵阵编译与界面共用。
 * 数据在 data/wear.ts；规则见 docs/MORPH.md 第 5 节。
 */
import type { BeastInst, ItemDef, ItemStack, Loadout, StatMods, Wear, WearSlot, WeaponType } from './types';
import { WEAR_SLOTS } from './types';
import { getItem, getSpecies } from './data';
import { bladeOk } from './data/blades';
import { ELEMENT_INFO } from './data/elements';
import { FIRST, GARB_SLOT, GARBS, GROW, tierAt, TIERS, TOP_TIER, WEAR_NAME } from './data/wear';
import { WEAPONS } from './data/weapons';
import { playerBase } from './formulas';
import { describeStats } from './morph/mods';

export { TIERS, tierAt, TOP_TIER, WEAR_NAME } from './data/wear';
type Main = 'hp' | 'atk' | 'def' | 'spi';
export type WearDef = NonNullable<ItemDef['wear']>;
export const wearOf = (id: string | null | undefined): WearDef | undefined => id ? getItem(id)?.wear : undefined;
export const isWear = (id: string) => !!wearOf(id);

// ───────── 人物底子 ─────────
/** 第 t 代的份额在哪一级补满：换代的前一级 */
const FULL = TIERS.map((_, t) => t < TOP_TIER ? TIERS[t + 1].lv - 1 : 60);
/** 这一级人物让给装备多少：在各代的补满级之间匀着涨 */
function yields(k: Main, lv: number): number {
  let l0 = 1, v0 = FIRST[k]; for (let t = 0; t <= TOP_TIER; t++) { const v = GROW[k][t]; if (lv <= FULL[t]) return v0 + (v - v0) * (lv - l0) / (FULL[t] - l0); l0 = FULL[t]; v0 = v; } return v0;
}
/** 玩家自身的底子：比 playerBase 少一截，由同级的一身装备补上。夺宝者、灵枢柱没有装备，仍用 playerBase */
export function heroBase(lv: number): ReturnType<typeof playerBase> { const b = playerBase(lv); for (const k of ['hp', 'atk', 'def', 'spi'] as const) b[k] -= yields(k, lv); return b; }

// ───────── 穿戴 ─────────
/** 手里是哪种兵器；空着手就是拳套的打法 */
export const armOf = (w?: Wear): WeaponType => wearOf(w?.hand)?.weapon ?? 'fist';
export const armId = (type: WeaponType, tier: number) => `arm_${type}_${tier}`;
/** 某一代的四件衣装 */
export const garbOf = (tier: number): Wear => Object.fromEntries(GARBS.map(g => [GARB_SLOT[g], `${g}_${tier}`])) as Wear;
/** 穿不上的缘由；undefined=穿得上 */
export function wearBlock(id: string, lv: number, slot?: WearSlot): string | undefined {
  const d = wearOf(id); if (!d) return '这不是能穿戴的东西'; if (slot && d.slot !== slot) return `这件该穿在「${WEAR_NAME[d.slot]}」处`; return lv < d.lv ? `「${getItem(id)!.name}」要 ${d.lv} 级才能用，你现在 ${lv} 级` : undefined;
}
/** 行囊里能放进某一处的格子，好的在前；穿不上的也列出来，由界面置灰 */
export const wearables = (bag: readonly (ItemStack | null)[], slot: WearSlot): { i: number; id: string; d: ItemDef }[] =>
  bag.flatMap((s, i) => { const d = s ? getItem(s.id) : undefined; return d?.wear?.slot === slot ? [{ i, id: d.id, d }] : []; }).sort((a, b) => b.d.wear!.tier - a.d.wear!.tier || a.i - b.i);
/** 同一种兵器里穿得上的最好一把在第几格 */
export const bestArm = (bag: readonly (ItemStack | null)[], type: WeaponType, lv: number): number => wearables(bag, 'hand').find(x => x.d.wear!.weapon === type && x.d.wear!.lv <= lv)?.i ?? -1;

// ───────── 给了多少 ─────────
const FLAT: Record<Main, string> = { atk: '攻击', hp: '生命', def: '防御', spi: '灵力强度' };
/** 一件装备的说明：「攻击 +8.5，暴击率 +1.5%」 */
export const describeWear = (d: WearDef | undefined): string => !d ? '' : [...(Object.keys(FLAT) as Main[]).filter(k => d.flat?.[k]).map(k => `${FLAT[k]} +${d.flat![k]}`), ...(d.stats ? [describeStats(d.stats)] : [])].join('，');
/** 换上之后各项差多少（正数为涨）。cur 为身上那件，空着就不传 */
export function wearDiff(next: WearDef | undefined, cur?: WearDef): { flat: Partial<Record<Main, number>>; stats: StatMods } {
  const flat: Partial<Record<Main, number>> = {}, stats: StatMods = {}, r = (v: number) => Math.round(v * 1e4) / 1e4;
  for (const k of Object.keys(FLAT) as Main[]) { const v = r((next?.flat?.[k] ?? 0) - (cur?.flat?.[k] ?? 0)); if (v) flat[k] = v; }
  for (const k of new Set([...Object.keys(next?.stats ?? {}), ...Object.keys(cur?.stats ?? {})]) as Set<keyof StatMods>) { const v = r((next?.stats?.[k] ?? 0) - (cur?.stats?.[k] ?? 0)); if (v) stats[k] = v; } return { flat, stats };
}
export interface WearGain { kind: 'wear'; name: string; item: string; share: 1; flat?: Record<Main, number>; stats?: StatMods }
/** 身上逐件给了多少。灵阵编译拿它求和，来源账拿它逐条列出 */
export const wearGains = (w?: Wear): WearGain[] => !w ? [] : WEAR_SLOTS.flatMap(s => { const d = getItem(w[s] ?? ''), x = d?.wear; return x?.slot === s ? [{ kind: 'wear' as const, name: d!.name, item: d!.id, share: 1 as const, ...(x.flat && { flat: { hp: 0, atk: 0, def: 0, spi: 0, ...x.flat } }), ...(x.stats && { stats: x.stats }) }] : []; });
/** 底子加上身上装备的点数，不含灵兽与百分比 */
export function bodyOf(lv: number, w?: Wear) { const b = heroBase(lv); for (const g of wearGains(w)) if (g.flat) for (const k of ['hp', 'atk', 'def', 'spi'] as const) b[k] += g.flat[k]; return b; }

// ───────── 刃 ─────────
/** 化得了的刃，普攻威力多一成 */
export const BLADE_MUL = 1.1;
export interface Blade { type: WeaponType; /** 兵器的名字，空着手为「拳套」 */ name: string; /** 手里真有一把 */ armed: boolean; by?: BeastInst; /** 兵位灵兽化得了这种刃，普攻威力 +10% */ ok: boolean; text: string }
/** 刃由谁化、化不化得了，一句话说清 */
export function bladeInfo(beasts: readonly BeastInst[], lo: Loadout, w?: Wear): Blade {
  const type = armOf(w), armed = !!wearOf(w?.hand), name = armed ? getItem(w!.hand!)!.name : WEAPONS[type].name, by = lo.weapon ? beasts.find(b => b.uid === lo.weapon) : undefined, sp = by && getSpecies(by.sp);
  if (!by || !sp) return { type, name, armed, ok: false, text: armed ? `兵位空着，「${name}」就是一把普通兵器` : '兵位空着，手里也没有兵器，用的是拳脚' };
  const who = by.nick || sp.name, ok = armed && bladeOk(sp.id, type), el = ELEMENT_INFO[sp.element].name;
  return { type, name, armed, by, ok, text: !armed ? `手里没有兵器，「${who}」无刃可化，拳脚带着${el}系元素` : ok ? `「${name}」的刃由「${who}」化成，普攻威力 +10%` : `「${who}」化不了${WEAPONS[type].name}的刃，只镀一层${el}系元素光，幻技照放` };
}

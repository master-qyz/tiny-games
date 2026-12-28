/** 工具：做过一次就记在角色身上（PlayerSave.kit），不占行囊。哪件工具、什么阶位、多快、谁来加成，模拟层与界面都从这里取，免得两边各说各话 */
import type { ItemDef, NodeDef, PlayerSave, WorkKind, WorldFx } from './types';
import { getItem, getSpecies, ITEMS } from './data';

export const TOOLS = ['axe', 'pick', 'sickle', 'hoe', 'can'] as const;
export type Tool = typeof TOOLS[number];
export type Kit = NonNullable<PlayerSave['kit']>;
/** fx=工具对应的生活作用；work=能给它加成的灵兽工种；at=得到时怎么说 */
export const TOOL_INFO: Record<Tool, { name: string; act: string; fx: 'chop' | 'mine' | 'reap' | 'till' | 'water'; work?: WorkKind; at: string }> = {
  axe: { name: '斧', act: '砍伐', fx: 'chop', work: 'chop', at: '对着树' }, pick: { name: '镐', act: '开采', fx: 'mine', work: 'mine', at: '对着山石矿脉' }, sickle: { name: '镰', act: '割取', fx: 'reap', work: 'reap', at: '对着草丛和熟了的庄稼' },
  hoe: { name: '锄', act: '翻地', fx: 'till', at: '选中种子、对着空地' }, can: { name: '水壶', act: '浇水', fx: 'water', work: 'water', at: '对着缺水的庄稼' },
};
const ITEM = new Map<string, { t: Tool; tier: number }>(), DEF = {} as Record<Tool, ItemDef[]>;
for (const t of TOOLS) { DEF[t] = ITEMS.filter(d => d.tool?.fx[TOOL_INFO[t].fx]).sort((a, b) => a.tool!.tier - b.tool!.tier); for (const d of DEF[t]) ITEM.set(d.id, { t, tier: d.tool!.tier }); }
/** 物品 id 是哪件工具、几阶；不是工具返回 undefined */
export const toolOf = (id: string) => ITEM.get(id);
export const topTier = (t: Tool) => DEF[t][DEF[t].length - 1].tool!.tier;
/** 某阶工具的物品定义：没有正好那一阶的（镰、锄、壶只到二阶）取最接近的 */
export const toolItem = (t: Tool, tier: number): ItemDef => { const l = DEF[t]; let b = l[0]; for (const d of l) if (d.tool!.tier <= tier) b = d; return b; };
/** 身上的那件；没做过返回 undefined */
export const owned = (kit: Kit | undefined, t: Tool): ItemDef | undefined => { const n = kit?.[t] ?? 0; return n > 0 ? toolItem(t, n) : undefined; };
export const hasTool = (kit: Kit | undefined, id: string) => { const o = ITEM.get(id); return !!o && (kit?.[o.t] ?? 0) >= o.tier; };
/** 记进 kit（只升不降），返回是否有长进 */
export function learn(kit: Kit, id: string): boolean { const o = ITEM.get(id); if (!o || (kit[o.t] ?? 0) >= o.tier) return false; kit[o.t] = o.tier; return true; }
export const gotTool = (d: ItemDef) => `得到${d.name}：以后${TOOL_INFO[ITEM.get(d.id)!.t].at}按攻击就会自动用它`;

// ───── 阶位 ─────
export const TIER_NAME = ['', '一阶', '二阶', '三阶'];
/** 低一阶只有三成半的效率；低两阶以上采不动 */
export const LOW = 0.35;
export const tierMul = (have: number, need: number) => have >= need ? 1 : have === need - 1 ? LOW : 0;
/** 灵兽等级折算的阶位：十二级二阶，二十四级三阶 */
export const beastTier = (lv: number) => 1 + Math.floor(lv / 12);
/** 幻技的采集量随灵兽阶位长：一发对口的伐木、开采幻技合同阶工具（带着加成）挥三四下，还常常一扫一片，比挥工具痛快，只是要等冷却、费灵力 */
export const castGain = (tier: number) => 2 * [1, 1, 2, 3.4][Math.max(0, Math.min(3, Math.floor(tier)))];
const NEED: Partial<Record<keyof WorldFx, Tool>> = { chop: 'axe', mine: 'pick', reap: 'sickle', till: 'hoe' };
/** 花草灌木：徒手一把就能采下（长得太粗硬的除外） */
export const soft = (d: NodeDef) => (d.kind === 'herb' || d.kind === 'bush') && d.hp <= 12;
/** 用得上的几种工具，按资源点 need 的次序；花草灌木只用镰，不拿斧子砍草 */
export const toolsFor = (d: NodeDef): Tool[] => { const l = d.need.flatMap(n => NEED[n] ?? []); return soft(d) ? l.filter(t => t === 'sickle') : l; };
/** 这处资源该用手头哪件：先比阶位够不够，同样够用时按次序；一件都没有返回 undefined（徒手） */
export function pickTool(d: NodeDef, kit: Kit | undefined): Tool | undefined {
  let b: Tool | undefined, bs = -1; for (const t of toolsFor(d)) { const n = kit?.[t] ?? 0; if (n > 0) { const s = d.kind === 'lock' ? 1 : tierMul(n, d.tier); if (s > bs) { bs = s; b = t; } } } return b;
}
/** 徒手采得了吗：要有斧镐镰锄能干的活，且不是元素机关 */
export const byHands = (d: NodeDef) => d.kind !== 'lock' && toolsFor(d).length > 0;
/** 阶位不够时该说的话：不够一阶是慢，不够两阶是采不动。够用返回 undefined */
export function tierNote(d: NodeDef, have: number, t = toolsFor(d)[0]): { block: boolean; text: string } | undefined {
  if (!t || d.kind === 'lock' || have >= d.tier) return undefined; const good = toolItem(t, d.tier), min = toolItem(t, d.tier - 1);
  return tierMul(have, d.tier) ? { block: false, text: `换${good.name}（${TIER_NAME[good.tool!.tier]}）会快得多` } : { block: true, text: `采不动，至少要${min.name}（${TIER_NAME[min.tool!.tier]}）` };
}

// ───── 兵位灵兽附在工具上 ─────
/** 对口工种一到五级各给多少 */
const WORK = [0, 0.3, 0.5, 0.62, 0.68, 0.72];
/** 加成 1.0~1.8：对口的工种给大头，稀有度与等级把余下的补满；工种不对口最多三成。锄头一挥翻几格是定数，不吃加成 */
export function toolBonus(t: Tool, b: { sp: string; lv: number } | null | undefined): number {
  const sp = b && getSpecies(b.sp), work = TOOL_INFO[t].work; if (!sp || !work) return 1;
  const w = WORK[Math.max(0, Math.min(5, Math.round(sp.work[work] ?? 0)))], g = (sp.rarity - 1) / 8 + Math.min(60, Math.max(1, b.lv)) / 120;
  return Math.round((1 + w + g * (w ? 0.8 - w : 0.3)) * 1000) / 1000;
}
/** 每秒作用量（徒手一击为 1；水壶是一挥浇几成） */
export const toolRate = (d: ItemDef, bonus = 1) => { const o = ITEM.get(d.id)!; return (d.tool!.fx[TOOL_INFO[o.t].fx] ?? 0) * bonus / d.tool!.swing; };
/** 徒手砍凿：每秒两下 */
export const HAND_SWING = 0.5;
/** 当前兵位上的灵兽（真身幻化中不附工具） */
export const weaponBeast = (s: Pick<PlayerSave, 'beasts' | 'presets' | 'preset'>) => { const u = s.presets[s.preset]?.weapon; return u ? s.beasts.find(b => b.uid === u) : undefined; };
export const nameOf = (id: string) => getItem(id)?.name ?? id;

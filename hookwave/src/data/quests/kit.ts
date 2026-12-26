// 任务的书写工具：地点简写、按标尺定报酬。报酬标尺在 sim/progress/economy.ts，改那边即可全盘调价。
import type { RegionId } from '../../core/types';
import { chapterLv, questReward } from '../../sim/progress/economy';
import { NPCS } from '../npcs';
import { REGION_LIST } from '../regions';
import { L } from './text';
import type { Goal, Line, QuestDef } from './types';
export type Step = QuestDef['steps'][number];
type Lines = (string | Line)[];
const WHERE = new Map<string, NonNullable<Step['at']>>();
for (const r of REGION_LIST) { for (const z of r.zones) WHERE.set(z.id, { region: r.id, zone: z.id }); for (const i of r.islands) if (i.harbor) WHERE.set(i.id, { region: r.id, harbor: i.id }); }
/** 钓点 id 或港口（岛）id → 地点 */
export const at = (id: string): NonNullable<Step['at']> => { const w = WHERE.get(id); if (!w) throw new Error('没有这个地方 ' + id); return w; };
/** 一步：说明、目标、地点、完成时的对白 */
export const st = (text: string, goal: Goal, where?: string | null, ...lines: Lines): Step => ({ text, goal, ...(where ? { at: at(where) } : {}), ...(lines.length ? { lines: L(...lines) } : {}) });
/** 去找某人说话；where 缺省为其老家；会搬家的人写 '-'，不带地点，由界面用 npcAt() 现查 */
export const talk = (npc: string, text: string, where?: string | null, ...lines: Lines): Step => {
  const h = NPCS[npc]; if (!h) throw new Error('没有这个人 ' + npc);
  return { text, goal: { g: 'talk', npc }, ...(where === '-' ? {} : { at: where ? at(where) : { region: h.home.region, harbor: h.home.harbor } }), lines: L(...lines) };
};
export const go = (text: string, where: string, ...lines: Lines): Step => { const w = at(where); return { text, goal: { g: 'go', ...w }, at: w, ...(lines.length ? { lines: L(...lines) } : {}) }; };
export const find = (id: string, text: string, where: string, n = 1, ...lines: Lines): Step => st(text, { g: 'find', id, n }, where, ...lines);
/** 只看不钓 */
export const watch = (zone: string, sec: number, text: string, o: { hours?: [number, number] }, ...lines: Lines): Step => { const w = at(zone); return st(text, { g: 'watch', region: w.region, zone, sec, ...o }, zone, ...lines); };
type Extra = Omit<QuestDef['reward'], 'coin' | 'xp'>;
interface Opt { giver?: string; need?: QuestDef['need']; intro?: Lines; outro?: Lines; reward?: Extra; line?: string; coin?: number; later?: { flag: string; giver?: string; intro?: Lines; steps?: Record<number, Step> } }
const build = (kind: 'main' | 'side', ch: number, region: RegionId, id: string, name: string, lv: number, min: number, o: Opt, steps: Step[]): QuestDef => {
  const p = questReward(lv, min);
  return { id, name, kind, chapter: ch, region, ...(o.giver ? { giver: o.giver } : {}), ...(o.need ? { need: o.need } : {}), ...(o.intro ? { intro: L(...o.intro) } : {}), ...(o.outro ? { outro: L(...o.outro) } : {}), steps,
    reward: { coin: o.coin ?? p.coin, xp: p.xp, ...o.reward }, self: true, ...(kind === 'main' ? { auto: true } : {}), ...(o.line ? { line: o.line } : {}), ...(o.later ? { later: { ...o.later, intro: o.later.intro && L(...o.later.intro) } } : {}) };
};
/** 一章主线：按次序自动串起来，报酬等级随进度在本海等级带里爬升 */
export function chapter(ch: number, region: RegionId, prev: string | null, list: [id: string, name: string, min: number, o: Opt, ...steps: Step[]][]): QuestDef[] {
  const [a, b] = REGION_LIST.find((r) => r.id === region)!.level; let last = prev;
  return list.map(([id, name, min, o, ...steps], i) => { const done = [...(last ? [last] : []), ...(o.need?.done ?? [])]; last = id; return build('main', ch, region, id, name, a + ((b - a) * i) / Math.max(1, list.length - 1), min, { ...o, need: { ...o.need, ...(done.length ? { done } : {}) } }, steps); });
}
/** 支线 */
export const side = (ch: number, region: RegionId, id: string, name: string, min: number, o: Opt, ...steps: Step[]): QuestDef => build('side', ch, region, id, name, chapterLv(ch), min, o, steps);

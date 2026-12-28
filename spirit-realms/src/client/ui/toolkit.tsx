/** 随身工具：几阶、多快、兵位灵兽附在上面加几成。制作界面、灵阵与角色界面共用，数字取自 shared/kit.ts，与真正采集时是同一笔账 */
import type { App } from '../app';
import type { BeastInst, ItemDef } from '../../shared/types';
import { getSpecies } from '../../shared/data';
import { TOOL_INFO, TOOLS, owned, toolBonus, toolOf, toolRate, type Tool } from '../../shared/kit';
import { cx, ItemIcon } from './kit';
import { Ico } from './icons';

/** 眼下阵谱里兵位上的灵兽 */
export function soulOf(app: App): BeastInst | undefined { const s = app.store, u = (s.presets.value[s.profile.value?.preset ?? 0] ?? {}).weapon; return u ? s.beasts.value.find(b => b.uid === u) : undefined; }
const n1 = (v: number) => String(Math.round(v * 10) / 10), pct = (k: number) => `+${Math.round((k - 1) * 100)}%`;
/** 一挥一挥折算成一句话：锄头论块、水壶论成，其余论每秒点数（徒手每秒 2 点） */
export function paceOf(d: ItemDef, k = 1): string {
  const o = toolOf(d.id)!, r = toolRate(d, k), once = r * d.tool!.swing; if (o.t === 'hoe') return `一挥翻 ${once > 1 ? '一小片' : '一块'}地`; if (o.t === 'can') return `一挥浇 ${Math.min(100, Math.round(once * 100))}% 水分`;
  return `每秒 ${n1(r)} 点`;
}
/** 单件工具的说明：制作详情里用 */
export function ToolFacts({ app, d }: { app: App; d: ItemDef }) {
  const o = toolOf(d.id); if (!o) return null; const b = soulOf(app), k = toolBonus(o.t, b), i = TOOL_INFO[o.t], has = (app.store.profile.value?.kit?.[o.t] ?? 0);
  return <p class="it-hint tk-facts">做一次就一直带在身上：{i.at}按攻击自动换上。{paceOf(d)}{k > 1 && b && <>；兵位的{getSpecies(b.sp)?.name}附上来 <b class="good">{pct(k)}</b>，{paceOf(d, k)}</>}。{has > o.tier && ' 你已有更高阶的。'}</p>;
}
/** 五件工具一字排开；没做过的留空位 */
export function ToolBelt({ app }: { app: App }) {
  const kit = app.store.profile.value?.kit, b = soulOf(app);
  return <div class="tk-belt">{TOOLS.map((t: Tool) => { const d = owned(kit, t), k = d ? toolBonus(t, b) : 1; return <span key={t} class={cx(!d && 'none')} title={d ? `${d.name}：${paceOf(d, k)}` : `还没有${TOOL_INFO[t].name}`}>{d ? <ItemIcon id={d.id} size={40} /> : <Ico id={t} size={30} />}<b>{d ? d.name : '未制'}</b>{d && <small>{k > 1 ? pct(k) : paceOf(d).replace(/^(每秒|一挥[翻浇]) /, '')}</small>}</span>; })}</div>;
}
/** 兵位灵兽附在各件工具上的加成，只列有长进的 */
export function ToolSoul({ b }: { b: BeastInst }) {
  const l = TOOLS.map(t => [t, toolBonus(t, b)] as const).filter(([, k]) => k > 1.005).sort((x, y) => y[1] - x[1]); if (!l.length) return null;
  return <p class="d-stat">普攻自动换上工具干活时，它附在上面：{l.map(([t, k], i) => <span key={t}>{i > 0 && '、'}{TOOL_INFO[t].name} <b class={k >= 1.3 ? 'good' : ''}>{pct(k)}</b></span>)}</p>;
}

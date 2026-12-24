/** 灵兽资料的共用段落：四形态、灵纹、工种、牧养。灵兽囊与图鉴都用 */
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import type { ActiveSlot, FeedTag, RuneDef, SpeciesDef, WorkKind } from '../../../../shared/types';
import { getItem, getWorld, WORLDS } from '../../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO, WORK_INFO } from '../../../../shared/data/elements';
import { describeStats } from '../../../../shared/morph/compile';
import { cx, ElTag, GearPic, ItemIcon, ItemTip, tipProps } from '../../kit';
import { Ico } from '../../icons';
import { ElDot, n1, Seal } from './shell';
import { KIND } from './names';

export const FEED_NAME: Record<FeedTag, string> = { grass: '草料', meat: '肉食', fish: '鱼鲜', fruit: '瓜果', mineral: '矿石', spirit: '灵物' };
/** 签名不变则沿用上次的节点，长列表随数据刷新时免于重绘 */
export function Memo({ k, children }: { k: string; children: () => ComponentChildren }) { return useMemo(() => children(), [k]) as any; }

/** 一种形态：收起时一行看懂「变成什么、放什么招、平日有何用」，展开见全文与觉醒 */
export function FormRow({ d, slot, shiny, open, toggle, rank = 0, done, action }: { d: SpeciesDef; slot: ActiveSlot; shiny?: boolean; open: boolean; toggle: () => void; /** 觉醒阶位，0=不显示 */ rank?: number; /** 图鉴：是否亲身幻化过 */ done?: boolean; action?: ComponentChildren }) {
  const F = d.forms[slot], k = F.skill, own = d.signature === slot;
  return <div class={cx('i-form', open && 'open', done === false && 'raw')} style={{ '--c': ELEMENT_INFO[d.element].color }}>
    <button class="hd" aria-expanded={open} onClick={toggle}><span class="pic"><GearPic sp={d.id} slot={slot} shiny={shiny} size={60} /><Seal s={slot} size={20} /></span>
      <span class="tx"><span class="nm"><b>{F.name}</b><em>{KIND[F.kind] ?? F.kind}</em>{own && <i title="本命之位，威力 +25%">命</i>}{done !== undefined && <em class={done ? 'good' : ''}>{done ? '已幻化' : '未幻化'}</em>}</span>
        <span class="sk"><ElDot el={k.element} size={16} /><b>{k.name}</b><em>{n1(k.cd)} 秒</em></span>{!open && <span class="lf">{k.life}</span>}</span><Ico id="back" size={15} /></button>
    {open && <div class="bd"><dl class="d-use"><dt>战</dt><dd>{k.desc}</dd><dt class="life">生</dt><dd>{k.life}</dd></dl>
      <p class="d-stat">披挂在身：{describeStats(F.stats)}{F.passive && <>。{F.passive.desc}</>}</p>
      <div class="d-awk">{F.awaken.map((a, i) => <p key={i} class={rank >= i + 2 ? '' : 'mute'}><b>{['二阶', '三阶'][i]}</b>{a.desc}</p>)}</div>
      <p class="mute d-lore">{F.desc}</p>{action && <div class="ac">{action}</div>}</div>}
  </div>;
}
/** 灵纹一段：名、对幻技的作用、生活与纹柱上的作用 */
export function RuneCard({ r, el, tag, children }: { r: RuneDef; el: SpeciesDef['element']; tag?: string; children?: ComponentChildren }) {
  return <div class="i-rune" style={{ '--c': ELEMENT_INFO[el].color }}><h5><span>{r.name}</span>{tag && <em>{tag}</em>}{children}</h5><p>{r.desc}</p><p class="lf">{r.life}</p></div>;
}
export function Works({ d }: { d: SpeciesDef }) {
  const l = (Object.entries(d.work) as [WorkKind, number][]).sort((a, b) => b[1] - a[1]); if (!l.length) return <p class="mute">它不擅长任何活计。</p>;
  return <div class="i-work">{l.map(([k, n]) => <span key={k} {...tipProps(() => <div><h4>{WORK_INFO[k].name} {n} 级</h4>{WORK_INFO[k].desc}</div>)}><b>{WORK_INFO[k].name}</b><i>{[1, 2, 3, 4, 5].map(i => <u key={i} class={i <= n ? 'on' : ''} />)}</i></span>)}</div>;
}
/** 牧养：产物与口味 */
export function Pasture({ d }: { d: SpeciesDef }) {
  const p = getItem(d.ranch.product); return <div class="i-past">{p && <span class="it" {...tipProps(() => <ItemTip id={p.id} />)}><ItemIcon id={p.id} size={30} /><span>放养每 {Math.round(d.ranch.every / 6) / 10} 分钟产出<b>{p.name}</b></span></span>}
    <span class="it">{d.ranch.likes.map(x => <span key={x} {...tipProps(() => <ItemTip id={x} />)}><ItemIcon id={x} size={30} /></span>)}<span>最爱<b>{d.ranch.likes.map(x => getItem(x)?.name).filter(Boolean).join('、')}</b>，也吃{d.ranch.feed.map(t => FEED_NAME[t]).join('、')}</span></span></div>;
}
const NEAR: Record<string, string> = { water: '水边', forest: '林间', high: '高处', any: '' }, TIME: Record<string, string> = { day: '白昼', night: '夜里' };
/** 出没之处，按出现机会从多到少 */
export function haunts(d: SpeciesDef): { world: string; name: string; text: string }[] {
  const out: { world: string; name: string; text: string; w: number }[] = [];
  for (const w of WORLDS) { if (w.boss?.sp === d.id) { out.push({ world: w.id, name: w.name, text: `${w.name}之主，约 ${w.boss.lv} 级`, w: 99 }); continue; } for (const s of w.spawns) if (s.sp === d.id) { const at = `${s.time ? TIME[s.time] : ''}${s.near ? NEAR[s.near] : ''}`; out.push({ world: w.id, name: w.name, text: `${w.name}${at ? ' · ' + at : ''}${s.w < 1.5 ? '，极少见' : s.w < 4 ? '，少见' : ''}`, w: s.w }); } }
  if (!out.length) { const w = getWorld(d.world); if (w) out.push({ world: w.id, name: w.name, text: `只在秘境「${w.name}」中出没`, w: 1 }); }
  return out.sort((a, b) => b.w - a.w);
}
export const slotName = (s: ActiveSlot) => SLOT_INFO[s].name + '位';
export const Els = ({ d }: { d: SpeciesDef }) => <><ElTag el={d.element} />{d.element2 && <ElTag el={d.element2} />}</>;

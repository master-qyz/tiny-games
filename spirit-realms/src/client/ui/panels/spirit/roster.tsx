/** 左栏：灵兽名册。每只灵兽按「当前选中阵位」显示它会化成什么；悬停预演，点选或拖拽上阵 */
import type { BeastInst, LoadoutSlot, SpeciesDef } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO } from '../../../../shared/data/elements';
import { masteryRank } from '../../../../shared/formulas';
import { BeastPic, beastName, Btn, cx, rColor } from '../../kit';
import { touch } from '../../local';
import { useEffect, useMemo } from 'preact/hooks';
import { isActive, isRune, slotOf, unfit } from './calc';
import { Filters, sift } from './filter';
import { drag, filter, focusSet, grab, hover, page, sel, type Model } from './model';
import { Memo } from './info';
import { ROLE } from './ring';
import { ElDot, Seal } from './shell';

/** 在该阵位上的称谓与招式 */
export function asSlot(b: BeastInst, s: LoadoutSlot): [string, string] { const d = getSpecies(b.sp)!; return isActive(s) ? [d.forms[s].skill.name, d.forms[s].name] : isRune(s) ? ['灵纹 · ' + d.rune.name, d.rune.desc] : s === 'core' ? [d.ult.name, `${d.ult.dur} 秒`] : [ROLE[d.companion.role] + '随行', d.companion.desc]; }
export function Roster({ m }: { m: Model }) {
  live = m; useEffect(() => () => clearTimeout(wait), []); const s = sel.value, fs = focusSet.value, base = fs ? m.beasts.filter(b => fs.uids.includes(b.uid)) : m.beasts, f = filter.value, l = useMemo(() => sift(base, f, m.used, s), [m.beasts, fs, f, m.lo, s]), dg = drag.value, pv = m.plan && m.by.get(m.plan.uid);
  return <aside class={cx('a-roster', dg?.from && dg.out && 'drop')}>
    {fs ? <div class="a-point"><span>可激活<b>「{fs.name}」</b></span><button class="f-lnk act" onClick={() => { focusSet.value = null; }}>看全部</button></div> : <Filters f={filter} sorts={['fit', 'lv', 'rare']} count={`${l.length} 只`} />}
    <div class="a-list scroll" onPointerLeave={() => rest(null, 0)}>
      {l.map(b => { const d = getSpecies(b.sp)!, here = m.lo[s] === b.uid, on = slotOf(m.lo, b.uid), act = hover.value === b.uid, bad = unfit(b); return <Memo key={b.uid} k={[s, here, on, act, bad, b.lv, b.nick, b.shiny, masteryRank(b.mastery), dg?.uid === b.uid, touch.value].join('|')}>{() => <Item b={b} d={d} s={s} here={here} on={on} act={act} bad={bad} lift={dg?.uid === b.uid} />}</Memo>; })}
      {!l.length && <p class="mute a-nil">{m.beasts.length ? '没有合乎条件的灵兽。' : '囊中尚无灵兽。野外把灵兽打到虚弱，出现「收服」时投出契符即可结契。'}</p>}
    </div>
    {touch.value && pv ? <div class="a-put"><Btn kind="pri" onClick={() => { m.equip(s, pv.uid); page.value = 'skill'; }}>放入「{SLOT_INFO[s].full.split(' · ')[0]}」位</Btn><Btn onClick={() => { page.value = 'skill'; }}>细看</Btn><Btn kind="ghost" onClick={() => { hover.value = null; }}>取消</Btn></div> : <p class="a-tip">{dg?.from ? (dg.out ? '松手即卸下' : '拖到别的阵位可互换，拖回此处可卸下') : touch.value ? `轻点预演在「${SLOT_INFO[s].name}」位的模样` : `悬停预演 · 点选放入「${SLOT_INFO[s].full.split(' · ')[0]}」位 · 亦可拖拽`}</p>}
  </aside>;
}
/** 条目只在自身样貌变化时重绘；事件里一律经 live 取最新的灵阵，不会拿到旧数据 */
let live: Model, wait = 0;
/** 指针稍一停留才预演：滚动或扫过名册时不反复重编整套灵阵 */
const rest = (uid: string | null, ms = 45) => { clearTimeout(wait); if (!ms) hover.value = uid; else wait = window.setTimeout(() => { hover.value = drag.value ? null : uid; }, ms); };
function Item({ b, d, s, here, on, act, bad, lift }: { b: BeastInst; d: SpeciesDef; s: LoadoutSlot; here: boolean; on?: LoadoutSlot; act: boolean; bad: string; lift: boolean }) {
  const [t, sub] = asSlot(b, s), own = isActive(s) && d.signature === s, rank = masteryRank(b.mastery);
  return <div data-uid={b.uid} class={cx('a-item', act && 'act', here && 'here', bad && 'bad-i', lift && 'lift')} style={{ '--c': ELEMENT_INFO[d.element].color }}
    onPointerEnter={e => { if (e.pointerType === 'mouse' && !drag.value) rest(here || bad ? null : b.uid); }}>
    <button onPointerDown={e => { if (!bad) grab(e as any, b.uid, undefined, t2 => { if (t2) { sel.value = t2; live.equip(t2, b.uid); } }); }} onClick={() => { if (touch.value) { if (bad) { live.equip(s, b.uid); return; } hover.value = act || here ? null : b.uid; live.app.audio.ui('click'); } else if (here) live.equip(s, null); else live.equip(s, b.uid); }}>
      <span class="pic"><BeastPic sp={b.sp} shiny={b.shiny} size={50} />{on && <Seal s={on} size={19} />}</span>
      <span class="tx"><span class="nm"><b style={{ color: rColor(d.rarity) }}>{beastName(b)}</b><em>Lv.{b.lv}</em>{b.shiny && <em class="gold">异色</em>}{rank > 1 && <em class="gold">{rank === 3 ? '三阶' : '二阶'}</em>}{bad && <em class="bad">{bad}</em>}<span class="sp" /><ElDot el={d.element} size={17} />{d.element2 && <ElDot el={d.element2} size={17} />}</span><span class="fm">{own && <i>命</i>}<b>{t}</b><span>{sub}</span></span></span>
    </button>
  </div>;
}

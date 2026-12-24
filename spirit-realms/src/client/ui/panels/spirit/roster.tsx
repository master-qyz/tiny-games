/** 左栏：灵兽名册。每只灵兽按「当前选中阵位」显示它会化成什么；悬停预演，点选或拖拽上阵 */
import type { BeastInst, LoadoutSlot } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO } from '../../../../shared/data/elements';
import { masteryRank } from '../../../../shared/formulas';
import { BeastPic, beastName, Btn, cx, rColor } from '../../kit';
import { touch } from '../../local';
import { isActive, isRune, slotOf, unfit } from './calc';
import { Filters, sift } from './filter';
import { drag, filter, focusSet, grab, hover, page, sel, type Model } from './model';
import { ROLE } from './ring';
import { ElDot, Seal } from './shell';

/** 在该阵位上的称谓与招式 */
export function asSlot(b: BeastInst, s: LoadoutSlot): [string, string] { const d = getSpecies(b.sp)!; return isActive(s) ? [d.forms[s].skill.name, d.forms[s].name] : isRune(s) ? ['灵纹 · ' + d.rune.name, d.rune.desc] : s === 'core' ? [d.ult.name, `${d.ult.dur} 秒`] : [ROLE[d.companion.role] + '随行', d.companion.desc]; }
export function Roster({ m }: { m: Model }) {
  const s = sel.value, fs = focusSet.value, base = fs ? m.beasts.filter(b => fs.uids.includes(b.uid)) : m.beasts, l = sift(base, filter.value, m.used, s), dg = drag.value, pv = m.plan && m.by.get(m.plan.uid);
  return <aside class={cx('a-roster', dg?.from && dg.out && 'drop')}>
    {fs ? <div class="a-point"><span>可激活<b>「{fs.name}」</b></span><button class="f-lnk act" onClick={() => { focusSet.value = null; }}>看全部</button></div> : <Filters f={filter} sorts={['fit', 'lv', 'rare']} count={`${l.length} 只`} />}
    <div class="a-list scroll" onPointerLeave={() => { hover.value = null; }}>
      {l.map(b => <Item key={b.uid} m={m} b={b} s={s} />)}
      {!l.length && <p class="mute a-nil">{m.beasts.length ? '没有合乎条件的灵兽。' : '囊中尚无灵兽。野外遇见虚弱的灵兽时，投出契符即可结契。'}</p>}
    </div>
    {touch.value && pv ? <div class="a-put"><Btn kind="pri" onClick={() => { m.equip(s, pv.uid); page.value = 'skill'; }}>放入「{SLOT_INFO[s].full.split(' · ')[0]}」位</Btn><Btn onClick={() => { page.value = 'skill'; }}>细看</Btn><Btn kind="ghost" onClick={() => { hover.value = null; }}>取消</Btn></div> : <p class="a-tip">{dg?.from ? (dg.out ? '松手即卸下' : '拖到别的阵位可互换，拖回此处可卸下') : touch.value ? `轻点预演在「${SLOT_INFO[s].name}」位的模样` : `悬停预演 · 点选放入「${SLOT_INFO[s].full.split(' · ')[0]}」位 · 亦可拖拽`}</p>}
  </aside>;
}
function Item({ m, b, s }: { m: Model; b: BeastInst; s: LoadoutSlot }) {
  const d = getSpecies(b.sp)!, on = slotOf(m.lo, b.uid), bad = unfit(b), [t, sub] = asSlot(b, s), own = isActive(s) && d.signature === s, here = m.lo[s] === b.uid, act = hover.value === b.uid, rank = masteryRank(b.mastery);
  return <div class={cx('a-item', act && 'act', here && 'here', bad && 'bad-i', drag.value?.uid === b.uid && 'lift')} style={{ '--c': ELEMENT_INFO[d.element].color }}
    onPointerEnter={e => { if (e.pointerType === 'mouse' && !drag.value) hover.value = here || bad ? null : b.uid; }}>
    <button onPointerDown={e => { if (!bad) grab(e as any, b.uid, undefined, t2 => { if (t2) { sel.value = t2; m.equip(t2, b.uid); } }); }} onClick={() => { if (touch.value) { if (bad) { m.equip(s, b.uid); return; } hover.value = act || here ? null : b.uid; m.app.audio.ui('click'); } else if (here) m.equip(s, null); else m.equip(s, b.uid); }}>
      <span class="pic"><BeastPic sp={b.sp} shiny={b.shiny} size={50} />{on && <Seal s={on} size={19} />}</span>
      <span class="tx"><span class="nm"><b style={{ color: rColor(d.rarity) }}>{beastName(b)}</b><em>Lv.{b.lv}</em>{b.shiny && <em class="gold">异色</em>}{rank > 1 && <em class="gold">{rank === 3 ? '三阶' : '二阶'}</em>}{bad && <em class="bad">{bad}</em>}<span class="sp" /><ElDot el={d.element} size={17} />{d.element2 && <ElDot el={d.element2} size={17} />}</span><span class="fm">{own && <i>命</i>}<b>{t}</b><span>{sub}</span></span></span>
    </button>
  </div>;
}

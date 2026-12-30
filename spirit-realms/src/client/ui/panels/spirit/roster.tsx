/** 名册网格与按位候选。悬停与定住分开，拖动期间由阵位接管预演。 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { BeastInst, Element, LoadoutSlot } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { bladeName } from '../../../../shared/data/blades';
import { GAIT_NAME, paceText, rideOf } from '../../../../shared/ride';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { masteryRank } from '../../../../shared/formulas';
import { BeastPic, beastName, cx } from '../../kit';
import { vh, vw } from '../../local';
import { Ico } from '../../icons';
import { isActive, isRune, slotOf, unfit } from './calc';
import { ULT_STYLES, styleOf } from '../../../../shared/data/ult-styles';
import { Filters, sift } from './filter';
import { choose, drag, filter, filtering, focusSet, grab, hover, overlay, page, pinned, resetPreview, sel, type Model } from './model';
import { GAIT, Memo, SpiritNav } from './info';
import { Mark, paint, ROLE } from './ring';

export function asSlot(b: BeastInst, s: LoadoutSlot): [string, string] { const d = getSpecies(b.sp)!; return isActive(s) ? [d.forms[s].skill.name, s === 'weapon' ? bladeName(d.id) : d.forms[s].name] : isRune(s) ? ['灵纹 · ' + d.rune.name, d.rune.desc] : s === 'core' ? [GAIT_NAME[rideOf(d.id).gait], paceText(rideOf(d.id).speed)] : [ROLE[d.companion.role] + '随行', d.companion.desc]; }
export function Roster({ m, pc, children }: { m: Model; pc: boolean; children: ComponentChildren }) {
  live = m;
  const small = !pc && vh.value > vw.value && vh.value <= 700;
  const s = sel.value, fs = focusSet.value, f = filter.value, dg = drag.value, pick = page.value === 'pick', show = filtering.value;
  const list = useRef<HTMLDivElement>(null), active = pinned.value ?? hover.value;
  const l = useMemo(() => {
    const items = sift(m.beasts.filter(b => (!fs || fs.uids.includes(b.uid)) && (!pick || b.uid !== m.lo[s])), f, m.used, s);
    if (!pick) return [items,[]];
    return [items.filter(b => !m.used.has(b.uid)), items.filter(b => m.used.has(b.uid))];
  }, [m.beasts,fs,f,m.lo,s,pick]);
  const count = l[0].length + l[1].length;
  useLayoutEffect(() => {
    rest(null,0); if (list.current) list.current.scrollTop = 0;
    return () => clearTimeout(wait);
  }, [pick,fs,f,s]);
  useLayoutEffect(() => {
    if (pinned.value) list.current?.querySelector('.act')?.scrollIntoView({ block:'nearest' });
  }, [pinned.value,pick]);
  useEffect(() => { if (pinned.value && !l.some(group => group.some(b => b.uid === pinned.value))) resetPreview(); }, [l]);
  const rows = (group: BeastInst[]) => group.map(b => {
    const on = slotOf(m.lo,b.uid), act = pick ? active === b.uid : on === s, bad = unfit(b), lift = dg?.uid === b.uid;
    return <Memo key={b.uid} k={[s,on,act,bad,b.sp,b.lv,b.nick,b.shiny,masteryRank(b.mastery),lift,pick,pc].join('|')}>{() =>
      <Item b={b} s={s} on={on} act={act} bad={bad} lift={lift} pick={pick} pc={pc} />}</Memo>;
  });
  return <aside class={cx('a-roster', dg?.from && dg.out && 'drop')}>
    <div class="a-lh">{pick ? <>给<Mark s={s} />换灵兽</> : <>灵兽<b>{count}</b></>}
      <button class={cx('a-filter', (show || f.art || f.star || f.fam || f.sig || f.work || f.st) && 'act')} aria-expanded={show} onClick={() => { filtering.value = !show; if (!show) focusSet.value = null; }}><Ico id="sort" />筛选</button>
      {!pc && <button onClick={() => choose(s)} aria-label={pick ? '取消' : '收起'}>{pick ? '取消' : <Ico id="close" />}</button>}</div>
    {(!small || show) && <div class="a-elements" role="group" aria-label="元素">{(['', ...Object.keys(paint)] as (Element | '')[]).map(e =>
      <button key={e} aria-label={e ? ELEMENT_INFO[e].name : '全'} aria-pressed={e === f.el} style={{ '--k':e ? paint[e] : 'white' }} onClick={() => { filter.value = { ...f,el:f.el === e ? '' : e }; }}><span>{e ? <Ico id={e} /> : '全'}</span></button>)}</div>}
    {show && <div class="a-filters scroll">{small && <SpiritNav app={m.app} page="array" />}<Filters hideElements f={filter} sorts={['fit','lv','rare']} count={`${count} 只`} /><button onClick={() => { filtering.value = false; }}>完成</button></div>}
    {fs && !show && <div class="a-point"><span>「{fs.name}」</span><button onClick={() => { focusSet.value = null; }}>看全部</button></div>}
    <div ref={list} class={cx('a-list scroll',pick ? 'rows' : 'tiles')} onPointerLeave={() => rest(null,0)}>
      {rows(l[0])}{l[1].length > 0 && <><p>已在阵中，点了互换</p>{rows(l[1])}</>}
      {!count && <p>{m.beasts.length ? '没有合乎条件的灵兽。' : '囊中尚无灵兽。野外把灵兽打到虚弱，出现「收服」时投出契符即可结契。'}</p>}
    </div>
    {dg?.from && <p class="a-tip">{dg.out ? '松手即卸下' : '拖到别的阵位可互换，拖回此处可卸下'}</p>}
    {!pc && !pick && !small && <SpiritNav app={m.app} page="array" />}{children}
  </aside>;
}
let live: Model, wait = 0;
const rest = (uid: string | null, ms = 45) => {
  clearTimeout(wait); if (!ms) hover.value = uid;
  else wait = window.setTimeout(() => { hover.value = drag.value || pinned.value ? null : uid; }, ms);
};
function Item({ b,s,on,act,bad,lift,pick,pc }: { b: BeastInst; s: LoadoutSlot; on?: LoadoutSlot; act: boolean; bad: string; lift: boolean; pick: boolean; pc: boolean }) {
  const d = getSpecies(b.sp)!, [t,sub] = asSlot(b,s), own = d.signature === s, rank = masteryRank(b.mastery);
  const art = ULT_STYLES[styleOf(b.sp)];
  const click = () => {
    rest(null,0);
    if (!pick && on) return choose(on);
    if (bad || !live.slots.includes(s) || (pick && pc && pinned.value === b.uid)) return live.equip(s,b.uid);
    if (pick && !pc && pinned.value === b.uid) { overlay.value = 'preview'; return; }
    if (pick) pinned.value = b.uid; else choose(s,true,b.uid);
    live.app.audio.ui('click');
  };
  return <div data-uid={b.uid} class={cx('a-item', act && 'act', on && 'used', bad && 'bad-i', lift && 'lift')} style={{ '--e':paint[d.element] }}
    onPointerEnter={e => { if (e.pointerType === 'mouse' && !drag.value && !pinned.value) rest((!pick && on) || bad ? null : b.uid); }}>
    <button title={`${beastName(b)} ${b.lv}级 ${b.shiny ? '异色' : ''}${rank > 1 ? rank === 3 ? '三阶' : '二阶' : ''} ${t} · ${sub}`}
      onPointerDown={e => { if (!bad) grab(e,b.uid,undefined,t2 => { if (t2) live.equip(t2,b.uid); }); }} onClick={click}>
      <span class="a-face"><BeastPic sp={b.sp} shiny={b.shiny} size={100} />{!pick && <b>{b.lv}</b>}</span>
      <span class="a-label">{beastName(b)}{pick && <small>{s === 'armor' ? '★'.repeat(art.star) + ' ' + art.name : t}</small>}</span>
      {pick && act && !pc && <span class="a-desc" title="再点细看">{isActive(s) ? d.forms[s].skill.desc : s === 'core' ? `${sub}。${GAIT[rideOf(d.id).gait]}` : sub}</span>}
      {pick && own && <i class="a-tag">本命</i>}{on && <Mark s={on} />}{bad && <i class="a-bad">{bad}</i>}
    </button></div>;
}

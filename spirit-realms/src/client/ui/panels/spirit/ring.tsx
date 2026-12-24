/** 环形灵阵图：四主位居四正，四纹位居四隅，阵眼居中，两随行在外。与 HUD 右下角的灵阵环同构 */
import type { ActiveSlot, BeastInst, Element, LoadoutSlot, RuneSlot } from '../../../../shared/types';
import { ACTIVE_SLOTS, ELEMENTS, RUNE_LINKS, RUNE_SLOTS } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO } from '../../../../shared/data/elements';
import { BeastPic, beastName, cx, GearPic } from '../../kit';
import { Ico, Key } from '../../icons';
import { touch } from '../../local';
import { countEl, isActive, isRune, lockText } from './calc';
import { drag, grab, page, sel, type Model } from './model';
import { n1, Seal } from './shell';

const C = 250, R = 185, ANG: Record<ActiveSlot | RuneSlot, number> = { weapon: 0, r1: 45, wing: 90, r2: 135, relic: 180, r3: 225, armor: 270, r4: 315 };
const at = (deg: number, r = R): [number, number] => [C + Math.sin(deg * Math.PI / 180) * r, C - Math.cos(deg * Math.PI / 180) * r];
const pos = (s: LoadoutSlot) => { if (s === 'core') return { left: '50%', top: '50%' }; const [x, y] = at(ANG[s as RuneSlot]); return { left: x / 5 + '%', top: y / 5 + '%' }; };
/** 纹位 → 主位的弧线，方向即灵纹流向 */
const arc = (r: RuneSlot, s: ActiveSlot, rr = R) => { const a = ANG[r], b = ANG[s] === 0 && a > 180 ? 360 : ANG[s], cw = b > a, [x1, y1] = at(a + (cw ? 10.5 : -10.5), rr), [x2, y2] = at(b + (cw ? -17 : 17), rr); return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${rr} ${rr} 0 0 ${cw ? 1 : 0} ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
const TICKS = Array.from({ length: 72 }, (_, i) => { const [x1, y1] = at(i * 5, i % 9 ? 208 : 205), [x2, y2] = at(i * 5, i % 9 ? 212 : 216); return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`; }).join('');
export const elOf = (b?: BeastInst): Element | undefined => b && getSpecies(b.sp)?.element;
const KEY: Partial<Record<LoadoutSlot, string>> = { weapon: '右键', wing: 'E', relic: 'R', armor: 'Q', core: 'V' };

export function Ring({ m }: { m: Model }) {
  const lo = m.nlo, of = (s: LoadoutSlot) => { const u = lo[s]; return u ? m.by.get(u) : undefined; }, cur = m.plan?.slot ?? sel.value, team = Object.values(lo).map(u => u && m.by.get(u)).filter(Boolean).map(b => getSpecies((b as BeastInst).sp)!), core = elOf(of('core'));
  const lit = (r: RuneSlot, s: ActiveSlot) => cur === r || cur === s;
  return <div class="a-ring">
    <svg viewBox="0 0 500 500" aria-hidden="true">
      <defs><radialGradient id="a-disc"><stop offset="0" stop-color="#1d4a45" /><stop offset=".62" stop-color="#153633" /><stop offset="1" stop-color="#112b2b" stop-opacity=".2" /></radialGradient></defs>
      <circle cx={C} cy={C} r="216" fill="url(#a-disc)" /><path d={TICKS} class="tick" /><circle cx={C} cy={C} r="201" class="hair" /><circle cx={C} cy={C} r={R} class="band" /><circle cx={C} cy={C} r="112" class="hair" /><path d={`M${C} ${C - R}L${C + R} ${C}L${C} ${C + R}L${C - R} ${C}Z`} class="hair dia" />
      {ACTIVE_SLOTS.map(s => { const [x1, y1] = at(ANG[s], 56), [x2, y2] = at(ANG[s], 128); return <path key={s} d={`M${x1} ${y1}L${x2} ${y2}`} class={cx('spoke', core && of(s) && 'on', (cur === 'core' || cur === s) && 'hot')} style={{ '--c': core ? ELEMENT_INFO[core].color : 'var(--line)' }} />; })}
      {RUNE_SLOTS.flatMap(r => { const b = of(r), e = elOf(b), b2 = b?.rune2 ? getSpecies(b.rune2)?.element : undefined; return RUNE_LINKS[r].map(s => { const on = e && of(s); return <g key={r + s} class={cx('link', on && 'on', e && !on && 'half', lit(r, s) && 'hot', m.plan && m.lo[r] !== lo[r] && 'pv')} style={{ '--c': e ? ELEMENT_INFO[e].color : 'var(--line)', '--c2': e ? ELEMENT_INFO[e].soft : 'var(--line)' }}><path d={arc(r, s)} class="bed" />{on && <path d={arc(r, s)} class="flow" pathLength="100" />}{b2 && on && <path d={arc(r, s, R - 9)} class="kin" style={{ stroke: ELEMENT_INFO[b2].color }} />}</g>; }); })}
      {ELEMENTS.map((e, i) => { const [x, y] = at(i * 40, 86), n = countEl(team, e); return <g key={e} class={cx('el', n > 0 && 'on')} style={{ '--c': ELEMENT_INFO[e].color, '--d': ELEMENT_INFO[e].dark }}><circle cx={x} cy={y} r="13.5" /><text x={x} y={y + 5.2}>{ELEMENT_INFO[e].name}</text>{n > 1 && <text class="n" x={x + 13} y={y - 7}>{n}</text>}</g>; })}
    </svg>
    {RUNE_SLOTS.map(s => <Node key={s} m={m} s={s} b={of(s)} />)}{ACTIVE_SLOTS.map(s => <Node key={s} m={m} s={s} b={of(s)} />)}<Node m={m} s="core" b={of('core')} />
    {ACTIVE_SLOTS.map(s => <Caption key={s} m={m} s={s} b={of(s)} />)}
  </div>;
}
const pickSlot = (m: Model, s: LoadoutSlot) => { if (sel.value !== s) m.app.audio.ui('click'); sel.value = s; page.value = page.value === 'list' || (!m.lo[s] && m.slots.includes(s)) ? 'list' : 'skill'; };
/** 阵位节点（随行亦用） */
export function Node({ m, s, b }: { m: Model; s: LoadoutSlot; b?: BeastInst }) {
  const open = m.slots.includes(s), main = isActive(s), pv = !!m.plan && m.lo[s] !== m.nlo[s], d = b && getSpecies(b.sp), e = d?.element, dg = drag.value;
  return <button type="button" data-slot={s} class={cx('a-node', main ? 'main' : isRune(s) ? 'rune' : s, s[0] === 'f' && 'follow', !b && 'empty', !open && 'locked', pv && 'pv', sel.value === s && 'sel', dg && open && 'aim', dg?.over === s && 'over', dg?.from === s && 'lift')} style={{ ...(s[0] === 'f' ? {} : pos(s)), '--c': e ? ELEMENT_INFO[e].color : 'var(--line)' }} aria-label={`${SLOT_INFO[s].full}${b ? '：' + beastName(b) : open ? '：空' : '：未解锁'}`}
    onClick={() => pickSlot(m, s)} onContextMenu={ev => { ev.preventDefault(); if (m.lo[s]) m.equip(s, null); }} onPointerDown={ev => { const u = m.lo[s]; if (u) grab(ev as any, u, s, (t, out) => { if (t && t !== s) m.equip(t, u); else if (out) m.equip(s, null); }); }}>
    <span class="pic">{b ? main ? <GearPic sp={b.sp} slot={s} shiny={b.shiny} size={100} /> : <BeastPic sp={b.sp} shiny={b.shiny} size={100} /> : <i class="ph">{open ? (s === 'core' ? '眼' : SLOT_INFO[s].name) : <Ico id="lock" size={main ? 26 : 18} />}</i>}</span>
    {main && b && <span class="ava"><BeastPic sp={b.sp} shiny={b.shiny} size={100} /></span>}{main && b && <Seal s={s} size={24} />}{main && d?.signature === s && <span class="own" title="本命之位">命</span>}
    {!main && b && isRune(s) && <span class="rn">{d!.rune.name}</span>}
  </button>;
}
function Caption({ m, s, b }: { m: Model; s: ActiveSlot; b?: BeastInst }) {
  const k = m.next.c.skills[s], open = m.slots.includes(s), was = m.now.c.skills[s];
  return <div class={cx('a-cap', s, !b && 'none', !b && open && 'free')}><b>{b ? k?.name : open ? '虚位以待' : SLOT_INFO[s].full.slice(4)}</b><span>{b && k ? <>{!touch.value && <Key k={KEY[s]!} sm />}<em class={m.plan && was && was.cd !== k.cd ? (was.cd > k.cd ? 'good' : 'bad') : ''}>{n1(k.cd)} 秒</em></> : open ? '点选灵兽放入' : lockText(s).short}</span></div>;
}
export function Followers({ m }: { m: Model }) {
  return <>{(['f1', 'f2'] as const).map(s => { const u = m.nlo[s], b = u ? m.by.get(u) : undefined, d = b && getSpecies(b.sp), open = m.slots.includes(s); return <div key={s} class={cx('a-fol', s)}><Node m={m} s={s} b={b} /><div class="a-cap"><b>{b ? beastName(b) : '随行'}</b><span>{d ? ROLE[d.companion.role] : open ? '虚位以待' : lockText(s).short}</span></div></div>; })}</>;
}
export const ROLE: Record<string, string> = { assault: '突击', guard: '护卫', support: '支援', gather: '采集' };

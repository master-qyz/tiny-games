/** 坐骑位为原点。布阵和披挂共用同一组阵位按钮、预演与拖放行为。 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ActiveSlot, BeastInst, Element, LoadoutSlot, RuneSlot } from '../../../../shared/types';
import { ACTIVE_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { GAIT_NAME, rideOf } from '../../../../shared/ride';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { BeastPic, beastName, Burst, cx, GearPic, Rays } from '../../kit';
import { Ico } from '../../icons';
import { touch } from '../../local';
import { shown } from '../../hud/unlock';
import { GLYPH, isActive, isFollow, isRune, lockText, slotColor, unfit } from './calc';
import { choose, drag, grab, pinned, sel, view, type Model } from './model';
import { n1 } from './shell';
import './ring.css';

export const ROLE: Record<string, string> = { assault: '突击', guard: '护卫', support: '支援', gather: '采集' };
export const paint: Record<Element, string> = { wood: '#5fd63a', wind: '#2fd6b4', water: '#3aa0ff', ice: '#7fdcff', fire: '#ff6a3d', thunder: '#b98cff', rock: '#e0b060', light: '#ffd21f', shadow: '#7a5cff' };
const pale = { weapon: '#ffe0d9', wing: '#d5efff', relic: '#fff4bd', armor: '#d0f6e7', core: '#ebe4ff' };
export const color = slotColor;
export const Mark = ({ s }: { s: LoadoutSlot }) => <i class={cx('a-mark', isRune(s) && 'dark')} style={{ '--tone': color(s) }}>{GLYPH[s]}</i>;
export type Layout = 'pc' | 'land' | 'port';
type Pair = [number, number];
interface Shape { main: Pair; core: Pair; follow: Pair; fx: number; fy: number; x: number; y: number; rx: number; ry: number; bar: number; size: Pair }
const shapes: Record<Layout, Shape> = {
  pc: { main:[244,300], core:[236,242], follow:[156,210], fx:414, fy:302, x:352, y:318, rx:236, ry:260, bar:19, size:[1030,1010] },
  land: { main:[104,114], core:[104,88], follow:[70,84], fx:161, fy:127, x:145, y:115, rx:96, ry:100, bar:8.5, size:[426,369] },
  port: { main:[104,126], core:[104,96], follow:[66,84], fx:149, fy:149, x:128, y:132, rx:94, ry:109, bar:8.5, size:[386,408] },
};
const worn: Record<Layout, Shape> = {
  pc: { main:[262,384], core:[324,134], follow:[124,166], fx:126, fy:-206, x:392, y:241, rx:0, ry:389, bar:16, size:[1096,922] },
  land: { main:[90,130], core:[160,64], follow:[62,66], fx:82, fy:-82, x:164, y:101, rx:0, ry:158, bar:7, size:[446,366] },
  port: { main:[108,160], core:[124,66], follow:[60,66], fx:43, fy:-110, x:129, y:110, rx:0, ry:172, bar:7, size:[392,408] },
};
const signs: Record<RuneSlot,Pair> = { r1:[1,-1], r2:[1,1], r3:[-1,1], r4:[-1,-1] };
function positions(g: Shape, wear: boolean, pc: boolean): Record<LoadoutSlot, Pair> {
  const { x,y,fx,fy,rx,ry } = g;
  return wear ? { weapon:[-x,-y], wing:[x,-y], armor:[-x,y], relic:[x,y], core:[0,pc ? -256 : -89], f1:[-fx,-fy], f2:[fx,-fy],
    r1:[0,-ry], r2:[x,0], r3:[0,ry], r4:[-x,0] }
    : { weapon:[0,-y], wing:[x,0], armor:[-x,0], relic:[0,y], core:[0,0], f1:[-fx,-fy], f2:[fx,-fy],
      r1:[rx,-ry], r2:[rx,ry], r3:[-rx,ry], r4:[-rx,-ry] };
}
function Oval({ g }: { g: Shape }) {
  const a = g.rx * Math.SQRT2, b = g.ry * Math.SQRT2, w = g.bar;
  const oval = (r: number, c: string, t: number) => <ellipse rx={a+r*w} ry={b+r*w} stroke={c} stroke-width={t*w} />;
  return <g fill="none">{oval(0,'#e6dffc',3.4)}{oval(-3,'#d7caf8',.1)}{oval(2.3,'#e1d6fc',.1)}
    {Array.from({ length:36 }, (_,j) => <circle key={j} cx={Math.cos(j*Math.PI/18)*(a-3*w)} cy={Math.sin(j*Math.PI/18)*(b-3*w)} r={w*(j%3 ? .12 : .24)} fill="#cdc1f1" />)}</g>;
}
/** 每一头独立判断通断，箭尖给主位的选中描边让位。 */
function Branch({ g, r, k, hot, filled, pc }: { g: Shape; r: RuneSlot; k: ActiveSlot; hot: boolean; filled: boolean; pc: boolean }) {
  const [sx,sy] = signs[r], x = sx*g.rx, y = sy*g.ry, vertical = k === 'weapon' || k === 'relic';
  const pad = (pc ? 10 : 4) + (sel.value === k ? (pc ? 18 : 9) : 0);
  const dx = sx*(vertical ? g.main[0]/2+pad : g.x*.93)-x, dy = sy*(vertical ? g.y*.94 : g.main[1]/2+pad)-y;
  const l = Math.hypot(dx,dy), w = g.bar, t = l-w*1.25;
  return <g transform={`translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`}>
    {filled ? <path class={hot ? 'band hot' : 'band'} d={`M0 ${-w/2}H${t}V${-w}L${l} 0 ${t} ${w}V${w/2}H0Z`} /> : <path class="dash" d={`M0 0H${l}`} />}</g>;
}
export function Ring({ m, layout, children }: { m: Model; layout: Layout; children?: ComponentChildren }) {
  const wear = view.value === 'wear', pc = layout === 'pc', g = (wear ? worn : shapes)[layout], pos = positions(g, wear, pc), stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = stage.current!, size = () => {
      const z = Math.min(1, el.clientWidth/g.size[0], el.clientHeight/g.size[1]) || 1;
      el.style.setProperty('--az', String(z)); el.style.setProperty('--min', `calc(max(${pc ? 18 : 12}px, var(--t12, 12px)) / ${z})`);
      el.classList.toggle('tiny', !pc && z < .86);
    };
    const ob = new ResizeObserver(size); ob.observe(el); size(); return () => ob.disconnect();
  }, [g]);
  const of = (s: LoadoutSlot) => m.by.get(m.nlo[s] ?? ''), hot = (r: RuneSlot) => sel.value === r || RUNE_LINKS[r].some(k => sel.value === k);
  return <div class="a-stage" ref={stage}><div class={cx('a-ring', wear && 'a-wear')}>
    {wear ? children : <svg class="a-orbit" width="1" height="1" aria-hidden="true"><Oval g={g} />
      {RUNE_SLOTS.map(r => { const b = of(r); return <g key={r} style={{ '--e': b && paint[getSpecies(b.sp)!.element] }}>{RUNE_LINKS[r].map(k => <Branch key={k} g={g} r={r} k={k} pc={pc} hot={hot(r)} filled={!!b && !!of(k)} />)}</g>; })}</svg>}
    {[...RUNE_SLOTS, ...ACTIVE_SLOTS, 'core', 'f1', 'f2'].map(slot => {
      const s = slot as LoadoutSlot, b = of(s), [x,y] = pos[s], [width,height] = isActive(s) ? g.main : isFollow(s) ? g.follow : g.core;
      const open = m.slots.includes(s), dg = drag.value, rune = isRune(s), selected = sel.value === s, pv = m.lo[s] !== m.nlo[s];
      const item = dg && m.by.get(dg.uid), aim = item && open && m.lo[s] !== item.uid && (!m.realm || m.used.has(item.uid)) && !unfit(item);
      return <button key={s} type="button" data-slot={s} aria-pressed={selected}
        class={cx('a-node', rune ? 'rune' : isActive(s) ? 'main' : isFollow(s) ? 'follow' : 'core', rune && hot(s) && 'hot', isRune(sel.value) && RUNE_LINKS[sel.value].some(k => k === s) && 'linked', !b && 'empty', !open && 'locked', pv && 'pv', selected && 'sel', shown.value.includes(s) && 'fresh', aim && 'aim', aim && dg?.over === s && 'over', dg?.from === s && 'lift')}
        style={{ left:x, top:y, ...(rune ? { '--e': b ? paint[getSpecies(b.sp)!.element] : '#ded7f5' } : { width, height, '--tint': isFollow(s) ? '#ffe6f0' : pale[s] }), '--c':color(s) }}
        aria-label={`${SLOT_INFO[s].full}${b ? '：' + beastName(b) : open ? '：空' : '：未解锁'}`}
        onClick={() => { choose(s, open && !m.lo[s]); m.app.audio.ui('click'); }}
        onContextMenu={ev => { ev.preventDefault(); if (m.lo[s]) m.equip(s, null); }}
        onPointerDown={ev => { const u = m.lo[s]; if (u) grab(ev, u, s, (t, out) => { if (t && t !== s) m.equip(t, u); else if (out) m.equip(s, null); }); }}>
        {shown.value.includes(s) && !m.lo[s] && <i class="a-new">新</i>}{rune ? <Clasp s={s} b={b} open={open} /> : !b ? <Vacant s={s} open={open} /> : <Card s={s} b={b} m={m} pc={pc} pv={pv} />}
      </button>;
    })}
  </div></div>;
}
function Vacant({ s, open }: { s: LoadoutSlot; open: boolean }) {
  return <span class="a-vacant"><Mark s={s} />{open ? <strong>+</strong> : <Ico id="lock" />}<b>{open ? '放一只灵兽' : lockText(s).short}</b></span>;
}
function Card({ s,b,m,pc,pv }: { s: LoadoutSlot; b: BeastInst; m: Model; pc: boolean; pv: boolean }) {
  const d = getSpecies(b.sp)!, skill = isActive(s) && m.next.c.skills[s], key = SLOT_INFO[s].key;
  const name = skill ? skill.name : s === 'core' ? GAIT_NAME[rideOf(d.id).gait] : ROLE[d.companion.role];
  return <><span class="a-up">{sel.value === s && <Rays count={26} />}
    <span class="a-hd"><Mark s={s} /><b>{beastName(b)}</b>{pv ? <i class="a-tag pv">预演</i> : d.signature === s && <i class="a-tag">本命</i>}</span>
    <span class="a-art">{s === 'core' && <Burst color="white" count={15} />}<BeastPic key={b.sp} sp={b.sp} shiny={b.shiny} size={isActive(s) ? 100 : 156} />
      {isActive(s) && <><svg viewBox="0 0 24 15" class="tri"><path d="M3 3H21L12 12Z" /></svg><GearPic key={'gear:' + b.sp} defer={pv && !pinned.value} sp={b.sp} slot={s} shiny={b.shiny} size={148} wear={m.app.store.profile.value?.wear ?? {}} /></>}</span></span>
    <span class="a-pl"><em class={cx(name.length > 4 && 'long')}>{name}</em>{key && <span class="a-kr">{!touch.value && <kbd>{key}</kbd>}
      {skill ? <><Ico id="clock" /><b>{n1(skill.cd)}</b>{pc && <small>秒</small>}</> : <><small>{pc ? '比疾跑快' : '快'}</small><b>{Math.round((rideOf(d.id).speed - 1) * 100)}%</b></>}</span>}</span></>;
}
function Clasp({ s,b,open }: { s: RuneSlot; b?: BeastInst; open: boolean }) {
  const inherited = b?.rune2 && getSpecies(b.rune2), name = b ? getSpecies(b.sp)!.rune.name : open ? '纹' : '未解锁';
  return <><span class="a-coin">{b ? <BeastPic sp={b.sp} shiny={b.shiny} size={82} /> : open ? '＋' : <Ico id="lock" />}{inherited && <i title={inherited.rune.name} style={{ background:paint[inherited.element] }} />}</span>
    <span class={cx('a-strap',name.length > 2 && 'long')}><svg viewBox="0 0 120 64"><path transform={`translate(60 32) scale(1 ${s === 'r1' || s === 'r3' ? 1 : -1})`} d="M-58 -20L-36 -29V-20H36V-9L58 20L36 29V20H-36V9Z" stroke-dasharray={b ? undefined : '8 6'} /></svg>
      <b>{name}</b></span>
    <em>{b ? beastName(b) : open ? '放一只灵兽' : lockText(s).short}</em></>;
}

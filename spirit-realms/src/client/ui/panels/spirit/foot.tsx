/** 下栏：面板属性与预演变化、共鸣羁绊、合体技、差一只即成的提示 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ELEMENTS } from '../../../../shared/types';
import { Detail } from './detail';
import { paint } from './ring';
import type { ResonanceDef, StatKey } from '../../../../shared/types';
import { getResonance, getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO, STAT_NAME } from '../../../../shared/data/elements';
import { availableCombos } from '../../../../shared/morph/compile';
import { inkTint, BeastPic, cx, tipProps } from '../../kit';
import { Ico, Key } from '../../icons';
import { touch } from '../../local';
import { countEl, nearMisses, SHEET_MODS, type Near } from './calc';
import { focusBeasts, overlay, page, pinned, sel, presetName, presetUse, type Model } from './model';
import { Delta, ElDot } from './shell';
import { shown } from '../role/info';

const fmt = (k: StatKey) => (v: number) => k === 'ultDur' ? `+${v} 秒` : k === 'heatRes' || k === 'coldRes' ? `${v > 0 ? '+' : ''}${Math.round(v)}℃` : `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10}%`;
const BASE = [['生命','hp','heart','var(--coral)'], ['攻击','atk','atk','var(--coral)'], ['防御','def','def','var(--mint)'], ['灵力','spi','drop','var(--sky)']] as const;
const USE = { war:['crit','move'], farm:['farm','harvest'], trip:['move','stamina'] } as const;
export function Stats({ m, mobile }: { m: Model; mobile?: boolean }) {
  const a = m.now, b = m.next, use = USE[presetUse(presetName(m.app.store.profile.value?.preset ?? 0))];
  const stat = (name: string, icon: string, color: string, v: number, next: number, percent = false) => {
    const num = (x: number) => percent ? Math.round(x*1000)/10 : name === '生命' ? shown('hp', x) : Math.round(x);   // 生命与主界面、角色页一样向上取整
    const show = (x: number) => (x > 0 && percent ? '+' : '') + x + (percent ? '%' : ''), delta = Math.round((num(next) - num(v)) * 10) / 10;
    return <span class="a-stat" key={name}><span>{!mobile && !m.plan && <i style={{color}}><Ico id={icon} /></i>}{name}</span><b>{show(num(v))}</b>
      {!!delta && <u class={delta < 0 ? 'neg' : ''}>{delta > 0 && !percent ? '+' : ''}{show(delta)}</u>}</span>;
  };
  return <span class="a-stats">{BASE.map(([n,k,id,c]) => stat(n,id,c,a[k],b[k]))}{use.filter((_,i) => !mobile || i).map(k =>
    stat(k === 'crit' ? '暴击' : k === 'move' ? '移速' : STAT_NAME[k]!, k === 'crit' ? 'crit' : 'speed', k === 'crit' ? '#e0a800' : 'var(--sky)',a.mods[k] ?? 0,b.mods[k] ?? 0,true))}</span>;
}
function Sheets({ m }: { m: Model }) {
  const a = m.now, b = m.next, every = [...new Set([...SHEET_MODS, ...Object.keys(a.mods), ...Object.keys(b.mods)] as StatKey[])].filter(k => (Math.abs(b.mods[k] ?? 0) > 4e-4 || Math.abs(a.mods[k] ?? 0) > 4e-4) && !['atk','def','hp','spi'].includes(k));
  return <div class="a-sheet">
    {BASE.map(([n,k]) => <span key={k}><small>{n}</small><Delta a={m.plan ? a[k] : undefined} b={b[k]} /></span>)}
    {every.map(k => <span key={k}><small>{STAT_NAME[k]}</small><Delta a={m.plan ? a.mods[k] ?? 0 : undefined} b={b.mods[k] ?? 0} f={fmt(k)} low={k === 'dmgTaken'} /></span>)}
  </div>;
}
export const resMark = (r: ResonanceDef, size = 20) => r.kind === 'element' && r.need.element ? <ElDot el={r.need.element} size={size} /> : r.kind === 'family' ? <i class="f-dot fam" style={{ '--c': FAMILY_INFO[r.need.family!].color, width: size, height: size, fontSize: size * 0.6 }}>{FAMILY_INFO[r.need.family!].name[0]}</i> : r.kind === 'element' ? <i class="f-dot all" style={{ width: size, height: size }} /> : <span class="f-pair">{r.need.species!.map(s => <BeastPic key={s} sp={s} size={size + 4} />)}</span>;
const Tip = ({ r, extra }: { r: ResonanceDef; extra?: string }) => <div><h4 style={{ color: r.need.element ? inkTint(ELEMENT_INFO[r.need.element].color) : 'var(--gold)' }}>{r.name}</h4>{extra && <div class="gold">{extra}</div>}<div>{r.desc}</div>{r.life && <div class="good">{r.life}</div>}{r.combo && <div>合体技「{r.combo.name}」：{r.combo.desc}</div>}</div>;
const needText = (n: Near) => n.def.kind === 'bond' ? getSpecies(n.sp!)?.name ?? '' : n.def.need.element ? ELEMENT_INFO[n.def.need.element].name + '系' : n.def.kind === 'family' ? FAMILY_INFO[n.def.need.family!].name : '缺的那一系';
function Bonds({ m }: { m: Model }) {
  const now = new Set(m.now.c.resonances.map(r => r.id)), next = m.next.c.resonances, nid = new Set(next.map(r => r.id)), lost = m.plan ? m.now.c.resonances.filter(r => !nid.has(r.id)) : [], near = m.plan ? [] : nearMisses(m.beasts, m.lo).slice(0, 14);
  const go = (n: Near) => { if (!n.owned.length) return; focusBeasts({ name:n.def.name, uids:n.owned.map(b => b.uid) }, m.slots.includes(sel.value)); };
  const team = Object.values(m.nlo).flatMap(uid => { const b = m.by.get(uid); return b ? [getSpecies(b.sp)!] : []; });
  return <div class="a-bonds full">
    <div class="a-counts">{ELEMENTS.map(e => <span key={e}><ElDot el={e} />{countEl(team,e)}</span>)}</div>
    <Combo m={m} full />
    {next.map(r => { const d = getResonance(r.id); if (!d) return null; const add = !!m.plan && !now.has(r.id); return <span key={r.id} class={cx('a-res', add && 'add', d.kind)} {...tipProps(() => <Tip r={d} />)}>{resMark(d)}<b>{d.name}</b><em>{d.desc}{d.life}</em></span>; })}
    {lost.map(r => { const d = getResonance(r.id)!; return <span key={r.id} class="a-res del">{resMark(d)}<b>{d.name}</b></span>; })}
    {!next.length && !lost.length && <span class="mute">同元素或同家族的灵兽凑足两只，便会生出共鸣。</span>}
    {near.length > 0 && <span class="a-near-h">只差一位</span>}
    {near.map(n => <button key={n.def.id} class={cx('a-res near', !n.owned.length && 'far')} onClick={() => go(n)} {...tipProps(() => <Tip r={n.def} extra={n.owned.length ? `囊中有 ${n.owned.length} 只可补上，点击查看` : '囊中尚无合适的灵兽'} />)}>{resMark(n.def)}<b>{n.def.name}</b><small>＋{needText(n)}</small><em>{n.def.desc}{n.owned.length ? ` · 囊中有 ${n.owned.length} 只可补上，点击查看` : " · 囊中尚无合适的灵兽"}</em></button>)}
  </div>;
}
function Combo({ m,full }: { m: Model; full?: boolean }) {
  const c = m.next.c.combo; if (!c) return null;
  const combos = availableCombos(m.beasts,m.nlo), many = combos.length > 1;
  const next = () => { const i = combos.findIndex(x => x.skill.name === c.name); m.app.send({ c:'combo', id:combos[(i+1)%combos.length].id }); m.app.audio.ui('click'); };
  const r = m.next.c.resonances.map(x => getResonance(x.id)).find(x => x?.combo?.name === c.name), d = r?.combo;
  return <span class={cx('a-combo', full && 'full')} {...tipProps(() => <div><h4 style={{ color: inkTint(ELEMENT_INFO[c.element].color) }}>{c.name}</h4><div class="mute">合体技 · {r?.name} · 冷却 {Math.round(c.cd)} 秒 · 灵力 {Math.round(c.cost)}</div><div>{d?.desc}</div><div class="good">{d?.life}</div></div>)}>{!touch.value && <Key k="Z" sm />}<b>{c.name}</b><Ico id="clock" />{Math.round(c.cd)} 秒{full && <em>{d?.desc}{d?.life}</em>}{many && <button onClick={next} aria-label="换一式合体技" title="换一式合体技"><Ico id="refresh" size={14} w={2.2} /></button>}</span>;
}
/** 所有共鸣都保留测量宽度，未容纳的移出可见行，预留末尾计数。 */
function Ribbon({ m }: { m: Model }) {
  const el = useRef<HTMLButtonElement>(null), [limit,set] = useState(Infinity);
  const cur = m.next.c.resonances, ids = new Set(cur.map(r => r.id)), all = [...cur,...m.now.c.resonances.filter(r => !ids.has(r.id))];
  useLayoutEffect(() => {
    const button = el.current!;
    const fit = () => {
      const [count,...rows] = Array.from(button.querySelectorAll<HTMLElement>('span'));
      let free = button.clientWidth - count.offsetWidth;
      const widths = rows.map(r => r.offsetWidth+17);
      if (widths.reduce((n,w) => n+w,0) > free) free -= 53;
      const end = widths.findIndex(w => (free -= w) < 0);
      set(end < 0 ? rows.length : end);
    };
    const ob = new ResizeObserver(fit); ob.observe(button); fit(); return () => ob.disconnect();
  }, [all.map(r => r.id).join()]);
  return <button class="a-ribbon" ref={el} onClick={() => { overlay.value = 'bond'; }}><span>共鸣 <b>{cur.length}</b></span>
    {all.map(({ id },i) => { const d = getResonance(id)!, e = d.need.element;
      return <span key={id} class={cx(!ids.has(id) && 'lost',i >= limit && 'folded')} {...tipProps(() => <Tip r={d} />)}>
        <i style={{ '--k': e ? paint[e] : '#ffd0e6' }}><Ico id={e || (d.kind === 'bond' ? 'link' : 'paw')} /></i>{d.name}</span>;
    })}{all.length > limit && <b>+{all.length-limit}</b>}</button>;
}
export function Foot({ m }: { m: Model }) {
  return <footer class="a-foot"><button onClick={() => { overlay.value = 'sheet'; }}><Stats m={m} /></button><Ribbon m={m} /><Combo m={m} /></footer>;
}
export function Summary({ m,pc }: { m: Model; pc: boolean }) {
  const close = () => { overlay.value = null; };
  return <div class="a-cover" onClick={close}><div class="a-summary" role="dialog" aria-label="共鸣·面板" onClick={e => e.stopPropagation()}>
    <div class="a-tabs">{!pc && pinned.value && <button class={overlay.value === 'preview' ? 'act' : ''} onClick={() => { overlay.value = 'preview'; }}>细看</button>}{!pc && !pinned.value && <button onClick={() => { overlay.value = null; page.value = 'list'; }}>名册</button>}
      <button class={overlay.value === 'bond' ? 'act' : ''} onClick={() => { overlay.value = 'bond'; }}>共鸣</button>
      <button class={overlay.value === 'sheet' ? 'act' : ''} onClick={() => { overlay.value = 'sheet'; }}>面板</button>
      <button aria-label="收起" onClick={close}><Ico id="close" /></button></div>
    <div class="scroll" key={overlay.value ?? undefined}>{overlay.value === 'bond' ? <Bonds m={m} /> : overlay.value === 'preview' ? <div class="a-detail"><Detail m={m} /></div> : <Sheets m={m} />}</div>
  </div></div>;
}

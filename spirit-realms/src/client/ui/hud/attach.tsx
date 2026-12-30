import { useEffect, useState } from 'preact/hooks';
import type { App } from '../../app';
import { CELL, partCmd } from '../../input/attach';
import { movable, chest } from '../../input/array';
import { getSpecies, getItem, getReaction } from '../../../shared/data';
import { ATTACH_BEASTS, type ArrayView, type Verb, type Perch, type BoutView } from '../../../shared/data/attach';
import type { ActiveSlot } from '../../../shared/types';
import { ELEMENT_INFO, SLOT_INFO } from '../../../shared/data/elements';
import { ItemIcon, Panel, Tabs, BeastPic, Burst, Keycap, cx } from '../kit';
import { Ico } from '../icons';
import { holdProps, released, tapProps } from '../press';
import { touch } from '../local';
import './attach.css';

const name = (sp: string) => getSpecies(sp)?.name ?? sp;
const color = (sp?: string) => ELEMENT_INFO[getSpecies(sp ?? '')?.element ?? 'wood'].color;
export function Guests({ app, slot }: { app: App; slot: ActiveSlot }) {
  const list = app.store.attaching.value ? app.store.vit.value?.attach?.on[slot] : undefined;
  return list?.length ? <span class="guests">{list.slice(0, 2).map(r => <i key={r.uid} style={{ background: color(r.sp) }}><BeastPic face sp={r.sp} size={24} /></i>)}</span> : null;
}
export function PalmKey({ app }: { app: App }) {
  const s = app.store, a = s.vit.value?.attach, palm = app.ctl.palm;
  if (!a || !palm) return null;
  const sp = a.hand.find(r => r.uid === a.palm)?.sp, label = a.primed ? '放一招' : a.palm && a.home[a.palm] ? '按住换兽' : '附身', tk = touch.value;
  const drag = (p: PointerEvent) => palm.move(p.clientX, p.clientY);
  return <div class="palm-key on" role="button" aria-label={label + (sp ? ' · ' + name(sp) : '') + '，按住换灵兽'} style={{ '--c': color(sp) }}
    {...holdProps((d, e) => {
      const p = e as PointerEvent;
      if (d) palm.begin(p.timeStamp, p.clientX, p.clientY, false);
      else if (released(e)) { if (p.type === 'pointerup') drag(p); palm.end(p.timeStamp, false); }
      else palm.cancel();
    }, drag)}>
    <Burst color={a.primed ? 'var(--sun)' : 'var(--c)'} count={14} />
    {sp ? <BeastPic face sp={sp} size={tk ? 42 : 64} /> : <Ico id="paw" size={28} />}
    <b class="outline">{label}</b>{!tk && <Keycap k="G" />}
  </div>;
}
export function Parts({ app }: { app: App }) {
  const s = app.store, a = s.vit.value?.attach, h = app.ctl.hud;
  const id = h.lockId?.value || a?.aim?.id || h.target.value;
  const [, refresh] = useState(0);
  useEffect(() => {
    // 只掉裂度时，自己的 Vitals 可以完全没变。
    const sync = (e: { id: number }) => { if (e.id === id) refresh(n => n + 1); };
    const off = [s.on('add', sync), s.on('upd', sync), s.on('del', sync)];
    return () => { for (const f of off) f(); };
  }, [s, id]);
  const v = s.ents.get(id)?.v, tk = touch.value;
  if (!a || !v?.parts?.length) return null;
  const aim = a.aim?.id === id ? a.aim.uid : v.lit ?? v.parts[0].uid;
  return <div class="enemy-parts">{v.parts.map((p, i) => {
    const lit = p.uid === v.lit, target = p.uid === aim;
    const go = () => { const now = s.vit.peek()?.attach, cmd = now && partCmd(v, now, p.uid); if (cmd) app.send(cmd); };
    return <button key={p.uid} class={cx('enemy-part on', 'part-' + i, lit && 'lit', target && 'aimed')} aria-label={SLOT_INFO[p.slot].name + ' · ' + name(p.sp) + (p.last ? ' 已锁定' : '')} aria-pressed={target} {...tapProps(go)}>
      <span style={{ '--c': color(p.sp) }}><BeastPic face sp={p.sp} size={tk ? 38 : 55} />
        <svg class="cracks" viewBox="0 0 60 60" fill="none">
          <circle cx="30" cy="30" r="27" stroke="var(--ink)" stroke-width="7" />
          {Array.from({ length: 12 }, (_, j) => <path key={j} transform={`rotate(${30 * j} 30 30)`} d="M31 3 A27 27 0 0 1 42.6 6.1" stroke={j < Math.round(12 * p.crack) ? 'var(--sun)' : 'var(--paper2)'} stroke-width="4.5" />)}
          {target && <path d="M-3 9V-3H9 M51 -3H63V9 M63 51V63H51 M9 63H-3V51" stroke="var(--sun)" stroke-linejoin="round" stroke-linecap="round" stroke-width="4" />}
        </svg>
        <b>{p.last ? <Ico id="lock" size={15} /> : SLOT_INFO[p.slot].name[0]}</b>
      </span>
    </button>;
  })}</div>;
}
export function HousePrompt({ app }: { app: App }) {
  const h = app.ctl.hud, f = h.focus.value!, tk = touch.value, held = h.hold.value;
  if (app.store.carried.value !== undefined) return <div class="house-row">
    <button class="house-act on" {...tapProps(() => app.ctl.place?.())}><b>{!tk && <Keycap k="F" />}放下</b><span>{tk ? '或点攻击' : '或点左键'}</span></button>
    <button class="house-move on" {...tapProps(() => app.ctl.place?.(true))}><b>取消</b><span>{tk ? '放回原处' : 'Esc'}</span></button>
  </div>;
  const v = f && app.store.ents.get(f.id)?.v; if (!v) return null;
  const box = chest(v);
  return <div class="house-row">
    {!f.acts.length ? <div class="house-tip"><b>{!tk && <Keycap k="G" />}{f.label}</b><span>{f.note}</span></div>
    : <button data-raw class="house-act on" {...holdProps((d, e) => d || released(e) ? app.ctl.press?.('interact', d, e?.timeStamp) : app.ctl.cancelInteract?.())}>
      <b>{!tk && <Keycap k="F" />}{box ? '打开' : '敲一下'}<em> · {f.label}</em></b><span>{box ? f.note : '按住叫回'}</span>
      {held > 0 && <i style={{ transform: 'scaleX(' + held + ')' }} />}
    </button>}
    {movable(v) && <button class="house-move on" {...tapProps(() => app.ctl.carry?.(f.id))}><b>搬走</b>{!tk && <span>按住左键</span>}</button>}
  </div>;
}
export function PalmMenu({ app }: { app: App }) {
  const t = app.ctl.palm?.menu.value, a = app.store.vit.value?.attach;
  if (!t || !a) return null;
  const r = t.list[t.over], art = r && ATTACH_BEASTS[r.sp];
  return <div class="palm-menu pop-card" style={{ left: t.left - 6, top: t.top - 31 }}>
    <b>{r ? name(r.sp) + ' · ' + (r.from ? '松手叫回' : art?.word ?? '松手换到手上') : '滑到头像松手，带阵位的可叫回'}</b>
    <div style={{ gridTemplateColumns: `repeat(${t.cols},${CELL}px)`, gridAutoRows: CELL }}>{t.list.map((q, i) =>
      <span key={q.uid} aria-label={name(q.sp)} data-r={q.from ? 4 : q.loose ? 3 : 2} class={cx('cell', q.uid === a.palm && 'cur', i === t.over && 'over')}>
        <BeastPic face sp={q.sp} size={38} /><small>{q.from ? SLOT_INFO[q.from].name[0] + '·叫回' : a.home[q.uid] ? '已安家' : q.loose ? '可入招' : '家养'}</small>
      </span>)}</div>
  </div>;
}
const where: Record<Perch, string> = { well: '水井', scarecrow: '草人', lamp_paper: '竹灯', lamp_stone: '石灯', plot: '田里' };
const what: Record<Verb, string> = { rain: '的雨', zap: '的电', heat: '的火', slam: '砸下', reap: '来割', pull: '吸走' };
function Chain({ a }: { a: ArrayView }) {
  const rx = getReaction(a.react ?? ''), result = a.item ? getItem(a.item)?.name : rx?.name;
  const words = a.steps.map(({ sp, perch }) => {
    const verb = ATTACH_BEASTS[sp]?.verb;
    return (verb === 'rain' && perch === 'well' ? '井里' : where[perch]) + (what[verb] ?? name(sp));
  });
  return <div class={cx('find-chain', a.steps.length > 3 && 'long')}>
    <div>{a.steps.map(({ sp }, i) => <span key={i}><i style={{ background: color(sp) }}><BeastPic face sp={sp} size={30} /></i>→</span>)}
      {a.item ? <ItemIcon id={a.item} size={38} /> : <i style={{ background: rx?.color }}><Ico id="bolt" size={24} /></i>}
    </div>
    <span>{words.map((w, i) => <span key={i} class="find-step">{w} → </span>)}<span class="find-step">{result ?? a.item ?? a.react}</span></span>
  </div>;
}
export function Finds({ app, close }: { app: App; close: () => void }) {
  const list = app.store.arrays.value, [tab, select] = useState<'react' | 'item'>(() => list.at(-1)?.item ? 'item' : 'react');
  const show = list.filter(a => a[tab]).reverse();
  return <Panel title="摆阵发现" width={820} onClose={close} tabs={<Tabs items={[['react', '反应'], ['item', '收成']]} value={tab} onChange={select} />}>
    <div class="find-grid">{show.map(a => <Chain key={a[tab]} a={a} />)}</div>
    {!show.length && <p class="mute">还没有发现</p>}
  </Panel>;
}
export function AttachNotes({ app }: { app: App }) {
  const s = app.store, a = s.vit.value?.attach;
  // 纯幻技波及农田也会记进图鉴，战斗中不弹一张没有家什的卡。
  const list = s.arrays.value.filter(x => x.steps.length);
  const [step, advance] = useState(0);
  const [bout, set] = useState<BoutView>(), [index, next] = useState(0), current = list[index];
  useEffect(() => {
    const off = s.on('fx', e => {
      if (e.f === 'snatch') advance(i => Math.max(i, 1));
      if (e.f === 'attach' && !e.back) {
        if (e.slot) advance(i => i === 1 ? 2 : i);
        if (e.id && s.ents.get(e.id)?.v.def === 'well') advance(i => i === 3 ? 4 : i);
      }
      if (e.f === 'knock' && !e.n && s.ents.get(e.id)?.v.def === 'well') advance(i => i === 4 ? 5 : i);
    });
    const end = s.on('bout', b => { set(b); advance(i => Math.max(i, 3)); });
    return () => { off(); end(); };
  }, [s]);
  const line = ['打它身上亮着的那只', '按附身，再放一招', '', '回院子，对着井按附身', '敲一下', '把两样挪近些试试'][step];
  useEffect(() => {
    if (!current || a?.fighting) return;
    const t = setTimeout(() => next(i => i + 1), 3000);
    return () => clearTimeout(t);
  }, [current, a?.fighting]);
  useEffect(() => {
    if (!bout || current && !a?.fighting) return;
    const t = setTimeout(() => set(undefined), 4100);
    return () => clearTimeout(t);
  }, [bout, current, a?.fighting]);
  if (current && !a?.fighting) return <div key={index} class="find-card note-card" role="status">
    <b>新发现</b><Chain a={current} />
  </div>;
  return <>
    {s.vit.value?.downed === undefined && line && (!list.some(x => x.react) || step < 5) && (step < 3 || !a?.aim) && <div class="attach-guide">{line}</div>}
    {bout && !a?.aim && <div class="bout note-card"><b>夺宝小结　{bout.sec.toFixed(1)} 秒</b>
    <div>{bout.got.map((sp, i) => <BeastPic face key={i} sp={sp} size={32} />)}附身 {bout.attached} 次</div>
    {bout.best !== undefined && <span>最快 {bout.best.toFixed(1)} 秒{bout.mid !== undefined && '　通常 ' + bout.mid.toFixed(1) + ' 秒'}</span>}
  </div>}
  </>;
}

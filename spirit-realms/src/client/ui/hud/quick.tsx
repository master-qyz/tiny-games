/**
 * 触屏的随手键：食物、药物各一枚，点一下就用；此刻用不着时点一下、或任何时候长按，展开来挑别的，挑了就用、以后也默认是它。
 * 第三枚看情境才冒出来：田边是种子，正对着没受伤的野兽是契符，手上拿着别的东西时是它本身，点一下放下。工具与兵器都不在这里：攻击键会自己换。
 * 设置里可以换回八格快捷栏（skills.tsx 的 Hotbar），电脑版一直是八格。
 */
import './quick.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { getItem } from '../../../shared/data';
import { capturable } from '../../input/aim';
import { cx, ItemIcon } from '../kit';
import { toast } from '../local';
import { cancelHold, holdProps, released } from '../press';
import { guideOf } from './guide';
import { fav, setFav } from './handy';
import { bestFood, bestMed, type Call, charmsOf, directUse, foodCall, foodsOf, gain, medCall, medsOf, type Pile, seedsOf, useful } from './pick';

type Kind = 'food' | 'med' | 'seed' | 'charm';
const HOLD = 300, bagNow = (app: App) => app.store.realm.value?.bag ?? app.store.bag.value;
/** 把一样东西拿在手上：借快捷栏的一格来装，先用同类的那格，再用空格 */
export function takeUp(app: App, id: string) {
  const s = app.store, hot = Array.from({ length: 8 }, (_, i) => s.hot.peek()[i] ?? null), u = getItem(id)?.use; let i = hot.indexOf(id);
  if (i < 0) { i = hot.findIndex(h => h && getItem(h)?.use === u); if (i < 0) i = hot.indexOf(null); if (i < 0) i = 7; app.send({ c: 'hot', i, item: id }); s.hot.value = Object.assign(hot, { [i]: id }); } s.hotSel.value = i;
}
/** 眼前的情境：站在田边（或任务正叫人种地）、正对着一只没受伤的野兽 */
function useScene(app: App) {
  const [v, set] = useState({ field: false, prey: false, seed: '' }); useEffect(() => { const f = () => {
    const s = app.store, m = s.me, g = guideOf(app), e = s.ents.get(app.ctl.hud.target.peek()); let field = g?.quest.goals[g.i]?.g.t === 'harvest'; if (!field) for (const x of s.ents.values()) if (x.v.k === 'plot' && Math.hypot(x.x - m.x, x.z - m.z) < 7) { field = true; break; }
    const prey = !!e && e.hpr > 0.98 && capturable(e) && !app.ctl.hud.snare?.peek(); const seed = g?.seed ?? ''; set(o => o.field === field && o.prey === prey && o.seed === seed ? o : { field, prey, seed });
  }; f(); const t = setInterval(f, 300); return () => clearInterval(t); }, []); return v;
}
export function Quick({ app }: { app: App }) {
  const s = app.store, v = s.vit.value, bag = bagNow(app), mine = fav.value, [open, setOpen] = useState<Kind | null>(null), [over, setOver] = useState<string | null>(null), scene = useScene(app), box = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLElement | null>(null), close = () => { setOpen(null); setOver(null); };
  useLayoutEffect(() => {
    const cancel = () => { if (active.current) cancelHold(active.current); close(); };
    const off = (e: Event) => { if (!(e.target instanceof Node && box.current?.contains(e.target))) cancel(); };
    addEventListener('pointerdown', off, true); addEventListener('blur', cancel); addEventListener('pagehide', cancel);
    return () => { removeEventListener('pointerdown', off, true); removeEventListener('blur', cancel); removeEventListener('pagehide', cancel); if (active.current) cancelHold(active.current); };
  }, []);
  if (!v) return null; const foods = foodsOf(bag), meds = medsOf(bag), seeds = seedsOf(bag), charms = charmsOf(bag), food = bestFood(foods, v, mine.food), med = bestMed(meds, v, mine.med), held = s.hotSel.value >= 0 ? s.hot.value[s.hotSel.value] : null, hand = held && bag.some(b => b?.id === held) ? getItem(held) : undefined;
  const count = (id: string) => bag.reduce((n, b) => n + (b?.id === id ? b.n : 0), 0), down = () => { s.hotSel.value = -1; app.audio.ui('click'); }, lift = (id: string) => { takeUp(app, id); app.audio.ui('equip'); };
  const eat = (id: string) => { const slot = bagNow(app).findIndex(b => b?.id === id); if (slot >= 0) app.send({ c: 'useItem', slot, aim: app.ctl.aim() }); };
  const choose = (k: Kind, id: string) => { close(); if (k === 'seed' || k === 'charm') return lift(id); setFav(k, id); const p = (k === 'food' ? foods : meds).find(x => x.id === id); if (p && (useful(p, v) || p.d.food?.buff)) eat(id); else app.audio.ui('equip'); };
  const list = open === 'food' ? foods : open === 'med' ? meds : open === 'seed' ? seeds : open === 'charm' ? charms : [];
  /* 按住不放＝展开，手指滑到哪样上松开就选哪样；轻点＝用 */ const keys = (k: Kind, tap: () => void) => {
    let t = 0, start = 0;
    const at = (el: Element | null) => el?.closest<HTMLElement>('[data-pick]')?.dataset.pick ?? null;
    return holdProps((d, e) => {
      if (d) {
        if (active.current) cancelHold(active.current);
        start = e!.timeStamp; active.current = e!.currentTarget as HTMLElement; close();
        t = window.setTimeout(() => { setOpen(k); app.audio.ui('open'); }, HOLD); return;
      }
      clearTimeout(t); const key = active.current; active.current = null; setOver(null);
      if (!key?.isConnected || !released(e)) return close();
      const pt = e!.type === 'touchend' ? (e as TouchEvent).changedTouches[0] : e as PointerEvent, el = document.elementFromPoint(pt.clientX, pt.clientY);
      /* 画面卡住时计时器和抬手会乱序，以事件时刻判长短。原地长按松手才保留菜单。 */
      if (e!.timeStamp - start >= HOLD) {
        const id = at(el); if (id) choose(k, id); else if (key.contains(el)) setOpen(k); else close(); return;
      }
      close(); if (key.contains(el)) tap();
    }, e => setOver(at(document.elementFromPoint(e.clientX, e.clientY))));
  };
  const key = (k: Kind, p: Pile, l: Pile[], name: string, call: Call | null, tap: () => void) => <button key={k} class={cx('qk on', call?.lv, open === k && 'open')} data-quick={k} data-raw aria-label={`${name}：${p.d.name}，剩 ${p.n}`} aria-description={l.length > 1 ? '长按换一样' : undefined} {...keys(k, tap)}><ItemIcon id={p.id} size={34} />{l.length > 1 && <u />}<b class="num outline">{p.n}</b>{call && <small>{call.text}</small>}</button>;
  const spare = (k: Kind, l: Pile[], why: string) => () => { if (open === k) close(); else if (l.length > 1) { setOpen(k); app.audio.ui('open'); } else toast(why); };
  /* 第三枚：手里拿着的优先，其次田边的种子，再次对着野兽的契符 */ const plant = !hand ? scene.field : hand.use === 'plant', seed = plant ? seeds.find(p => p.id === held) ?? seeds.find(p => p.id === scene.seed) ?? seeds[0] : undefined, charm = hand?.talisman ? charms.find(p => p.id === held) : !hand && !seed && scene.prey ? charms[0] : undefined, other = hand && !seed && !charm ? hand : undefined;
  const shown = list.find(p => p.id === over), cur = { food, med, seed, charm }[open ?? 'food']?.id, on = (text: string): Call | null => hand ? { lv: 'want', text } : null;
  return <div class="quick" ref={box}>
    {open && list.length > 0 && <div class="qp pop-card" role="menu"><p>{shown ? <><b>{shown.d.name}</b>{gain(shown.d)}</> : <b>{{ food: '吃点什么', med: '用哪样药', seed: '种点什么', charm: '用哪种契符' }[open]}</b>}</p><div style={{ '--n': Math.min(5, list.length), '--m': list.length > 6 ? 4 : list.length > 4 ? 3 : list.length } as any}>{list.slice(0, 10).map(p => <button key={p.id} role="menuitem" class={cx('cell on', over === p.id && 'over', p.id === cur && 'cur')} data-r={p.d.rarity} data-pick={p.id} aria-label={`${p.d.name}，${gain(p.d)}`} onClick={() => choose(open, p.id)}><ItemIcon id={p.id} size={36} /><b class="n">{p.n}</b><span>{p.d.name}</span></button>)}</div></div>}
    {seed && key('seed', seed, seeds, '种子', on('种地中'), () => hand ? down() : lift(seed.id))}
    {charm && key('charm', charm, charms, '契符', on('瞄着投'), () => hand ? down() : lift(charm.id))}
    {other && <button class="qk on want" data-quick="hand" aria-label={`放下${other.name}`} onClick={down}><ItemIcon id={other.id} size={34} /><b class="num outline">{count(other.id)}</b><small>拿着</small></button>}
    {food && key('food', food, foods, '食物', foodCall(v), () => directUse(food, v, mine.food) ? eat(food.id) : spare('food', foods, '还不饿，先留着')())}
    {med && key('med', med, meds, '药物', medCall(v, med), () => directUse(med, v, mine.med) ? eat(med.id) : spare('med', meds, '现在用不着药')())}
  </div>;
}

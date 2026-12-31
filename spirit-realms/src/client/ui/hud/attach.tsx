import { setLocal } from '../../net/saves';
import { Vector3 } from 'three';
import { GOALS, RICE, TOUR, type Beat } from '../../../shared/data/attach-tour';
import { ATTACH } from '../../../shared/data/attach';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import { gearPortrait } from '../../render/portrait';
import { partCmd, perch } from '../../input/attach';
import { movable, chest } from '../../input/array';
import { getSpecies, getItem, getReaction } from '../../../shared/data';
import { ATTACH_BEASTS, type ArrayView, type Verb, type Perch } from '../../../shared/data/attach';
import type { ActiveSlot } from '../../../shared/types';
import { ELEMENT_INFO, SLOT_INFO } from '../../../shared/data/elements';
import { ItemIcon, Panel, Tabs, GearPic, BeastPic, Burst, Keycap, cx } from '../kit';
import { Ico } from '../icons';
import { holdProps, released, tapProps } from '../press';
import { touch } from '../local';
import './attach.css';

const name = (sp: string) => getSpecies(sp)?.name ?? sp;
const color = (sp?: string) => ELEMENT_INFO[getSpecies(sp ?? '')?.element ?? 'wood'].color;
export function Guests({ app, slot }: { app: App; slot: ActiveSlot }) {
  const list = app.store.attaching.value ? app.store.trial.value?.on[slot] : undefined;
  return list?.length ? <span class="guests">{list.slice(0, 2).map(r => <i key={r.uid} style={{ background: color(r.sp) }}><BeastPic face sp={r.sp} size={24} /></i>)}</span> : null;
}
export function PalmKey({ app }: { app: App }) {
  const s = app.store, a = s.trial.value, palm = app.ctl.palm;
  if (!a || !palm) return null;
  const sp = a.hand.find(r => r.uid === a.palm)?.sp, tk = touch.value;
  const label = !sp ? '手上没有了' : a.flying ? '正在放招' : a.primed ? '选一招' : '附到招上';
  return <div class={cx('palm-key on', !sp && 'empty')} role="button" aria-label={label + (sp ? ' · ' + name(sp) : '')} style={{ '--c': color(sp) }}
    {...tapProps(() => { app.ctl.press?.('attach', true); app.ctl.press?.('attach', false); })}>
    <Burst color={a.primed ? 'var(--sun)' : 'var(--c)'} count={14} />
    {sp ? <BeastPic face sp={sp} size={tk ? 42 : 64} /> : <Ico id="paw" size={28} />}
    <b class="outline">{label}</b>{!tk && <Keycap k="G" />}
  </div>;
}
export function Parts({ app }: { app: App }) {
  const s = app.store, a = s.trial.value, h = app.ctl.hud;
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
  return <div class="enemy-parts"><strong class="outline">他身上的</strong>{v.parts.map((p, i) => {
    const lit = p.uid === v.lit, target = p.uid === aim;
    const go = () => { const now = s.trial.peek(), cmd = now && partCmd(v, now, p.uid); if (cmd) app.send(cmd); };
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
    <button class="house-act on" {...tapProps(() => app.ctl.place?.())}><b>{!tk && <Keycap k="F" />}放下</b>{!tk && <span>或点左键</span>}</button>
    <button class="house-move on" {...tapProps(() => app.ctl.place?.(true))}><b>取消</b><span>{tk ? '放回原处' : 'Esc'}</span></button>
  </div>;
  const v = f && app.store.ents.get(f.id)?.v; if (!v) return null;
  const box = chest(v);
  if (!box && !v.hosts?.length && !movable(v)) return null;
  return <div class="house-row">
    {!!f.acts.length && <button data-raw class="house-act on" {...holdProps((d, e) => d || released(e) ? app.ctl.press?.('interact', d, e?.timeStamp) : app.ctl.cancelInteract?.())}>
      <b>{!tk && <Keycap k="F" />}{box ? '打开' : '再来一次'}</b>{box && <span>{f.note}</span>}
      {held > 0 && <i style={{ transform: 'scaleX(' + held + ')' }} />}
    </button>}
    {movable(v) && <button class="house-move on" {...tapProps(() => app.ctl.carry?.(f.id))}><b>搬走</b>{!tk && <span>按住左键</span>}</button>}
  </div>;
}
const skills: Record<string, string> = { dewmoth: '会下雨', voltel: '会打雷', cindercub: '会点火', pebblehog: '能砸开', leafox: '一变三', magnetoad: '会吸' };
const lodging: Record<Perch, string> = { well: '在井里', scarecrow: '在草人', lamp_paper: '在竹灯', lamp_stone: '在石灯', plot: '在瓜里' };
function SpiritBar({ app }: { app: App }) {
  const s = app.store, a = s.trial.value;
  if (!a?.tour || TOUR[a.tour].act !== 'free' || a.tour === 'ownPut') return null;
  const pick = a.tour === 'ownPick';
  return <div class={cx('spirits', a.aim && 'battle', a.hand.length > 6 && 'overflow')} data-raw aria-label="灵兽条">
    {a.hand.map(({ sp, uid }, i) => {
      const v = s.ents.get(a.home[uid])?.v, k = v && perch(v);
      const at = k ? lodging[k] : Object.values(a.on).some(l => l.some(r => r.uid === uid)) ? '在招上' : '';
      const held = a.palm === uid, hot = pick ? sp === 'cindercub' : a.need === sp && !held && !a.aim;
      return <button key={uid} data-sp={sp} class={cx('on', at && 'away', held && 'in-hand', hot && 'choose')} disabled={a.tour !== 'free' && !hot}
        aria-label={[name(sp), skills[sp], held ? '手上' : at].join(' ')} aria-pressed={held} {...tapProps(() => app.send({ c: 'palm', uid }))}>
        <BeastPic face sp={sp} size={44} />{!touch.value && i < 6 && <small>{i + 1}</small>}
        <b>{skills[sp]}</b>{(at || held || hot) && <span>{held ? '手上' : hot && pick ? name(sp) : at || name(sp)}</span>}
      </button>;
    })}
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
const put: Record<Perch, string> = { well: '放进井里', scarecrow: '放进草人', lamp_paper: '放进灯里', lamp_stone: '放进灯里', plot: '放进瓜里' };
const gift: Record<string, string> = { ...skills, leafox: '一个变三', magnetoad: '会吸东西' };
export function TourKey({ app }: { app: App }) {
  const s = app.store, a = s.trial.value, id = a?.tour;
  useEffect(() => {
    // 装备图共用一条绘制队列。靶场已有弓，趁看三箭时画好其余三张，别挤在夺宝者落地那一帧。
    if (id !== 'shotPut') return;
    const skills = s.loadout.peek()?.compiled.skills;
    for (const k of ['armor', 'wing', 'relic'] as const) {
      const sp = skills?.[k]?.species;
      if (sp) void gearPortrait(sp, k);
    }
  }, [s, id]);
  if (!id) return null;
  const beat: Beat = TOUR[id], weapon = beat.key === 'weapon';
  if (!beat.key || beat.key === 'tray') return null;
  if (beat.key === 'move' || beat.key === 'put') {
    const up = beat.key === 'move', ready = up || a.inRing, label = up ? '搬走' : ready ? '放下' : '走进亮圈';
    return <button class={cx('tour-key on', !ready && 'waiting')} disabled={!ready} aria-label={label} data-raw
      {...tapProps(() => up ? app.ctl.carry?.(a.point!) : app.ctl.place?.())}>
      <Ico id={up ? 'hand' : ready ? 'down' : 'pin'} size={42} /><b>{label}</b>{!touch.value && <Keycap k={ready ? 'F' : 'WASD'} />}
    </button>;
  }
  if (!a.palm && (id === 'ownPut' || id === 'ownFire')) return null;
  const sp = weapon ? 'galehawk' : a.hand.find(r => r.uid === a.palm)?.sp;
  const label = weapon ? '放一招' : id === 'wellPut' ? put.well : id === 'ownPut' ? put.scarecrow : id === 'lampPut' || id === 'ownFire' ? put.lamp_paper : '附到招上';
  return <button class={cx('tour-key on', weapon ? 'n-weapon' : 'palm-key')} aria-label={label} data-raw
    {...tapProps(() => {
      app.ctl.press?.(weapon ? 'weapon' : 'attach', true);
      app.ctl.press?.(weapon ? 'weapon' : 'attach', false);
    })}>
    {weapon ? <GearPic sp="galehawk" slot="weapon" size={58} wear={s.profile.value?.wear} /> : sp && <BeastPic face sp={sp} size={58} />}<b>{label}</b>{!touch.value && <Keycap k={weapon ? '右键' : 'G'} />}
  </button>;
}

function PartLabels({ app }: { app: App }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = app.store; let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const parts = s.ents.get(s.trial.peek()?.aim?.id ?? 0)?.v.parts;
      box.current?.querySelectorAll('b').forEach((b, i) => {
        const q = parts?.[i], p = q && s.partScreen.get(q.uid);
        b.hidden = !p;
        if (!p) return;
        const label = q.sp === 'pebblehog' ? '能砸' : skills[q.sp];
        if (b.textContent !== label) b.textContent = label;
        b.style.left = p.x * innerWidth + 'px'; b.style.top = p.y * innerHeight + 'px';
      });
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [app]);
  return <div class="part-labels" ref={box}><b /><b /><b /></div>;
}
function Marks({ app }: { app: App }) {
  const s = app.store, a = s.trial.value, sp = a?.hand.find(r => r.uid === a.palm)?.sp;
  const arrow = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = new Vector3(); let raf = 0, since = performance.now(), x0 = s.me.x, z0 = s.me.z;
    const active = () => { since = performance.now(); };
    addEventListener('pointerdown', active); addEventListener('keydown', active);
    let last: import('../../state').CEnt | undefined;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const b = tag.current, p = s.palmScreen, w = innerWidth, h = innerHeight;
      if (b && p) {
        b.style.animationPlayState = p.air ? 'paused' : 'running';
        const side = s.tour.peek() === 'shotPut', tall = w < h;
        b.style.left = Math.max(82, Math.min(w - 82, p.x * w - (tall && (side || s.tour.peek() === 'robUse') ? 56 : side ? 30 : 0))) + 'px';
        b.style.top = Math.max(60, p.y * h - (side ? 6 : 0)) + 'px';
      }
      const n = arrow.current, trial = s.trial.peek();
      if (!n || !trial) return;
      const spot = trial.tour === 'moveDown' && trial.site;
      let e = trial.point ? last = s.ents.get(trial.point) ?? last : undefined;
      if (trial.tour === 'free' && !trial.point && !trial.aim && !s.carried.peek() && trial.palm) {
        const f = s.ents.get(app.ctl.hud.focus.peek()?.id ?? 0);
        if (!f || !perch(f.v)) {
          let best = Infinity;
          for (const q of s.ents.values()) {
            if (!perch(q.v) || q.v.hosts?.length || q.v.carried !== undefined) continue;
            const d = Math.hypot(q.x - s.me.x, q.z - s.me.z);
            if (d < best) { best = d; e = q; }
          }
        }
      }
      const pos = spot || (trial.need && trial.aim ? undefined : e);
      n.hidden = !pos || !!trial.inRing;
      if (!pos || n.hidden) return;
      if (Math.hypot(s.me.x - x0, s.me.z - z0) > .12) { x0 = s.me.x; z0 = s.me.z; active(); }
      n.classList.toggle('urgent', performance.now() - since > 8000);
      v.set(pos.x, pos.y + (spot ? .24 : e?.v.k === 'raider' ? 3.17 : e?.v.def === 'dummy' ? 1.95 : e?.v.def === 'lamp_stone' ? 1.85 : e?.v.k === 'plot' ? 1 : 2.23), pos.z).project(app.engine.camera);
      const back = v.z > 1, x = (1 + (back ? -v.x : v.x)) * w / 2, y = back ? h : (1 - v.y) * h / 2;
      // 领着做时上面有卡和台词两层，箭头让到它们下面
      const left = Math.max(44, Math.min(w - 44, x)), top = Math.max(trial.need ? 158 : e?.v.k === 'raider' ? 131 : 91, Math.min(h - (trial.tour === 'free' ? 125 : 38), y));
      n.style.left = left + 'px'; n.style.top = top + 'px';
      n.style.rotate = (back || x !== left || y > h - 26 ? Math.atan2(w / 2 - x, y - h / 2) : 0) + 'rad';
      const far = spot || e && !!perch(e.v) && Math.hypot(e.x - s.me.x, e.z - s.me.z) > ATTACH.reach;
      n.classList.toggle('far', !!far && x > 130 && x < w - 40 && !back && y < h - 38);
    };
    frame(); return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointerdown', active); removeEventListener('keydown', active);
    };
  }, [s, a?.tour]);
  const early = !a?.tour?.startsWith('rob') && !a?.aim;
  return <>
    {sp && <div key={a?.palm} ref={tag} class={cx('palm-tag', !early && 'brief')}>{name(sp)} · {gift[sp]}</div>}
    {(a?.point || a?.tour === 'moveDown' || a?.tour === 'free') && <div key={a.tour} ref={arrow} class="tour-pointer"><svg width="42" height="36" viewBox="0 0 42 36">
      <path d="M4 6L21 14L38 6L36 16L21 31L6 16Z" stroke="var(--ink)" fill="var(--sun)" stroke-width="3" stroke-linejoin="round" /></svg></div>}
  </>;
}
function YardKey({ app }: { app: App }) {
  const s = app.store, a = s.trial.value, id = app.ctl.hud.focus.value?.id;
  if (!a || a.aim || s.carried.value !== undefined) return null;
  const sp = a.hand.find(r => r.uid === a.palm)?.sp, v = id && s.ents.get(id)?.v, k = v && perch(v);
  // 领着做头一样时，只认箭头指的那件和该拿的那只，免得路过石灯时键上写着别处
  const lost = a.need && (sp !== a.need ? '先点「' + skills[a.need] + '」' : id !== a.point ? '走到箭头那里' : ''), off = !sp || !k || !!lost;
  const label = lost || (!k ? '走近一样东西' : sp ? put[k] : '点头像选一只');
  return <button class={cx('tour-key palm-key on yard-key', off && 'waiting')} disabled={off} aria-label={label} data-raw
    {...tapProps(() => { app.ctl.press?.('attach', true); app.ctl.press?.('attach', false); })}>
    {sp && <BeastPic face sp={sp} size={48} />}<b>{label}</b>{!touch.value && <Keycap k="G" />}
  </button>;
}
function Goals({ app }: { app: App }) {
  const s = app.store, list = s.trial.value?.earned, fight = !!s.trial.value?.aim;
  const done = GOALS.map(g => !!list?.includes(g.item)), first = done.indexOf(false);
  const [index, flip] = useState(() => Math.max(0, first)), [check, mark] = useState(-1);
  const previous = useRef(done);
  const g = GOALS[index], label = getItem(g.item)?.name ?? g.item;
  useEffect(() => {
    const i = done.findIndex((ok, j) => ok && !previous.current[j]);
    previous.current = done;
    if (i >= 0) { flip(i); mark(i); }
  }, [list]);
  useEffect(() => {
    if (check < 0) return;
    const t = setTimeout(() => { mark(-1); if (first >= 0) flip(first); }, 1250);
    return () => clearTimeout(t);
  }, [check, first]);
  useEffect(() => {
    if (!fight && !done[index]) s.goalCrop = g.item === 'firerice' ? 'rice' : g.item === 'lanternpumpkin' ? 'pumpkin' : undefined;
    return () => { s.goalCrop = undefined; };
  }, [index, list, fight]);
  if (fight) return null;
  return <div class="tour-goals">
    {first < 0 && check < 0 ? <strong>全摆出来了！敲锣再打一个，或者接着玩</strong> :
      <button class={cx('on', done[index] && 'done')} aria-label={label + ' · ' + g.hint + '，点一下看下一样'} data-raw
        {...tapProps(() => { mark(-1); flip((index + 1) % GOALS.length); })}>
        <ItemIcon id={g.item} size={40} /><b>{label} <em>{done[index] ? '做成了' : '还差 ' + done.filter(ok => !ok).length + ' 样'}</em></b>
        <span>{done[index] ? '✓ ' + g.hint : <>{g.near}旁边放：{g.beasts.map((sp, i) => <u key={sp}>{i > 0 && ' ＋ '}<BeastPic face sp={sp} size={30} />{skills[sp]}</u>)}{g.beasts.length === 1 && ' ＋ 再猜一只'}</>}</span>
        <i>›</i>
      </button>}
  </div>;
}
export function AttachNotes({ app }: { app: App }) {
  const s = app.store, id = s.tour.value, free = id === 'free', a = s.trial.value;
  const [welcome, show] = useState(false), [seen, next] = useState<Set<ArrayView>>(() => new Set());
  // 教学结果在原地展示过，留在发现册里，进院时不再连弹五张卡。
  const before = useRef(0);
  if (!free) before.current = s.arrays.value.length;
  const queue = s.arrays.value.slice(before.current).filter(x => !seen.has(x));
  const current = queue.find(x => GOALS.some(g => g.item === x.item)) ?? queue.find(x => x.react && x.steps.length >= 2);
  const finished = useRef(false);
  if (id === 'moveLook') finished.current = true;
  useEffect(() => {
    if (!free || !finished.current) return;
    setLocal('tour', { done: true }); finished.current = false;
  }, [free]);
  // 赤焰稻做成后，再说一句最后那样，说完就把屏幕让出来
  const led = useRef(false);
  useEffect(() => {
    if (a?.need) { led.current = true; return; }
    if (!led.current) return;
    led.current = false; show(true);
    const t = setTimeout(() => show(false), 6000);
    return () => clearTimeout(t);
  }, [a?.need]);
  const card = free && !welcome && !a?.aim && !a?.fighting && current;
  useEffect(() => {
    if (!card) return;
    const t = setTimeout(() => next(old => new Set(old).add(card)), 3000);
    return () => clearTimeout(t);
  }, [card]);
  if (!id) return null;
  return <>
    <Marks app={app} />{id.startsWith('rob') && <PartLabels app={app} />}<SpiritBar app={app} />
    {!free && <button class="tour-skip on" {...tapProps(() => app.send({ c: 'tourSkip' }))}>跳过</button>}
    {free && <><Goals app={app} /><YardKey app={app} /></>}
    {(!free || !a?.aim && (a?.need || welcome)) && <div key={a?.need ?? id} class="attach-guide">{a?.need ? RICE[a.need] : TOUR[id].say}</div>}
    {card && <div key={card.item ?? card.react} class="find-card note-card" role="status"><b>新发现</b><Chain a={card} /></div>}
  </>;
}

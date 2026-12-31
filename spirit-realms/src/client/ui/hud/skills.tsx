import { canBurst, styleOf, STYLES, ULT_STYLES, type UltGauge } from '../../../shared/data/ult-styles';
/** 四位幻技、变身、骑乘、合体技、快捷栏和触屏按键。 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { PressKey } from '../../contract';
import type { Do } from '../../input/act';
import type { ActiveSlot, CompiledSkill, LoadoutSlot, SkillKey, WeaponType } from '../../../shared/types';
import { ACTIVE_SLOTS, RUNE_SLOTS } from '../../../shared/types';
import { getItem, getSpecies, RESONANCES } from '../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO, SLOT_LV } from '../../../shared/data/elements';
import { GAIT_NAME, rideOf } from '../../../shared/ride';
import { WEAPONS } from '../../../shared/data/weapons';
import { FORMS, STEP } from '../../../shared/data/forms';
import { MORPH, ULT_MAX } from '../../../shared/constants';
import { Burst, Dots, Keycap, BeastPic, cx, ElTag, GearPic, ItemIcon, ItemTip, tipProps } from '../kit';
import { Ico, Key } from '../icons';
import { route, toast, touch } from '../local';
import { lockText, roleOf } from '../panels/spirit/calc';
import { holdProps, released, tapProps } from '../press';
import { PalmKey, Guests } from './attach';
import { SnareKey } from './snare';
import { staging } from './debut';
import { learn, learnt, Swiper, swipeProps, urged } from './swipe';
import { idle, popped, seatName } from './unlock';

export const press = (app: App, k: PressKey, down: boolean) => app.ctl.press?.(k, down);
const hold = (app: App, k: PressKey) => holdProps((d, e) => app.ctl.press?.(k, d, e?.timeStamp));
/** 当前阵谱：槽位 -> 灵兽 */
export function lineup(app: App): Partial<Record<LoadoutSlot, { sp: string; shiny: boolean }>> {
  const s = app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, by = new Map(s.beasts.value.map(b => [b.uid, b])), out: ReturnType<typeof lineup> = {};
  for (const k in lo) { const b = by.get(lo[k as LoadoutSlot]!); if (b) out[k as LoadoutSlot] = { sp: b.sp, shiny: b.shiny }; } return out;
}
export function SkillTip({ s, k }: { s: CompiledSkill; k: SkillKey }) { return <div><h4>{s.name}</h4><div class="row" style={{ gap: 6 }}><ElTag el={s.element} sm /><span class="mute">冷却 {Math.round(s.cd * 10) / 10} 秒　灵力 {Math.round(s.cost)}</span></div>{s.lines.slice(0, 7).map((l, i) => <div key={i} style={{ marginTop: 3 }}><b class="gold">{l.from}</b>　{l.text}</div>)}{k === 'combo' && <div class="mute">合体技</div>}</div>; }
/** 只有遮罩跟随冷却刷新，贴纸不重画。变身时转得快，多两道往前跑的箭头 */
function Shade({ app, k, cost }: { app: App; k: SkillKey; cost: number }) {
  const v = app.store.vit.value, cd = v?.cd[k], left = cd?.[0] ?? 0;
  if (cd && left > 0) return <span class={cx('cd num outline', !!v!.ultLeft && k !== 'ult' && 'fast')} style={{ '--p': 1 - Math.min(1, left / (cd[1] || left)) }}>{left >= 1 ? Math.ceil(left) : left.toFixed(1)}</span>;
  return v && v.sp < cost ? <span class="poor num" title="灵力不足"><Ico id="drop" size={14} />{Math.ceil(cost - v.sp)}</span> : null;
}
/** 没有灵兽的位置也在原处占着：没开的压暗、挂锁、写明条件，点一下说清怎么开；开了的给个加号，点一下就去灵阵放。刚开的那一下，锁弹开、加号蹦出来 */
function Seat({ app, slot, tk }: { app: App; slot: ActiveSlot | 'core'; tk?: boolean }) {
  const open = !!app.store.loadout.value?.slots.includes(slot), name = seatName(slot), lock = lockText(slot), pop = open && !route.value && popped.value.includes(slot);
  const go = () => { if (open) { app.ui.open('array', { slot, pick: idle(app) > 0 }); return; } toast(`${name}：${lock.long.replace('即可解锁', '开启').replace('后解锁', '后开启')}`); app.audio.ui('click'); };
  return <div role="button" aria-label={open ? `${name}，空着，去放灵兽` : `${name}，未开启，${lock.tag}`} class={cx(slot === 'core' ? 'ride on' : 'node on n-' + slot, open ? 'vacant' : 'shut', pop && 'pop')} {...(tk ? tapProps(go) : { onClick: go, ...tipProps(() => <div><h4>{name}</h4>{open ? '空着，点一下去放灵兽。' : lock.long}<div class="mute">{roleOf(slot)}</div></div>) })}>
    {pop && <Burst color="var(--sun)" count={16} />}<div class="chip-art"><i />{open ? <b class="plus">+</b> : <Ico id="lock" size={tk ? 16 : 26} />}<small>{open ? SLOT_INFO[slot].name : lock.tag}</small>{pop && <span class="unlk"><Ico id="lock" size={tk ? 20 : 30} /></span>}</div>
  </div>;
}
/** 解锁动画当面放完才算放过：界面盖着时先留着 */
function usePopped() { const n = popped.value.length, away = !!route.value; useEffect(() => { if (!n || away) return; const t = setTimeout(() => { popped.value = []; }, 2200); return () => clearTimeout(t); }, [n, away]); }
function FormTip({ app, slot, sp }: { app: App; slot: ActiveSlot; sp?: string }) {
  const rule = sp && FORMS[sp];
  if (!app.store.vit.value?.forms || !rule || slot !== 'wing' && slot !== 'armor') return null;
  const [attack, jump, dodge] = STEP[rule.form];
  if (app.store.vit.value.ultOn) return <div class="gold">{slot === 'wing' ? `遁态常开 · ${jump}、${dodge}各隔 0.8 秒` : '甲态常开 · 减伤 25%，硬控时间减半'}</div>;
  return <div class="gold">{slot === 'wing' ? `遁态至多 ${rule.wing} 秒 · ${jump}、${dodge}各耗一秒，攻击化为${attack}`
    : rule.kind === 'attack' ? `攻击甲 · ${rule.trait}结束后两秒内可接招` : `持续甲 · ${rule.trait} ${rule.armor} 秒，攻击消耗余力反震`}</div>;
}
function StateRing({ app, slot }: { app: App; slot: ActiveSlot }) {
  const states = app.store.vit.value?.forms, f = slot === 'wing' || slot === 'armor' && states?.sustain ? states?.[slot] : undefined;
  if (!f) return null;
  return <span class={cx('state-ring', f.left < 1.6 && 'ending')} style={{ '--left': f.left / f.total }}>
    <b class="num">{app.store.vit.value?.ultOn ? '常开' : Math.ceil(f.left) + '秒'}</b>
  </span>;
}
function Node({ app, slot, tk }: { app: App; slot: ActiveSlot; tk?: boolean }) {
  const s = app.store, c = s.loadout.value?.compiled.skills[slot], who = lineup(app)[slot], info = SLOT_INFO[slot];
  if (!s.loadout.value) return null; if (!c || !s.loadout.value.slots.includes(slot)) return <Seat app={app} slot={slot} tk={tk} />;
  return <div role="button" aria-label={info.name + c.name} class={cx('node on', 'n-' + slot)} {...(tk ? hold(app, slot) : { onClick: () => s.attaching.peek() ? press(app, slot, true) : app.ui.open('array'), ...tipProps(() => <><SkillTip s={c} k={slot} /><FormTip app={app} slot={slot} sp={who?.sp} /></>) })}>
    <div class="chip-art"><i><Dots /></i>{who ? <GearPic {...who} slot={slot} size={tk ? 40 : 67} wear={s.profile.value?.wear ?? {}} /> : info.name}<Shade app={app} k={slot} cost={c.cost} /></div>
    <Guests app={app} slot={slot} /><StateRing app={app} slot={slot} />{!tk && <Keycap k={info.key} />}
  </div>;
}
/** 四主位里开了几个、放了几只；变身要两只 */
export const masters = (app: App) => { const s = app.store, who = lineup(app), open = ACTIVE_SLOTS.filter(k => s.loadout.value?.slots.includes(k)); return { open, on: open.filter(k => who[k]).length, free: open.find(k => !who[k]) }; };
/** 第二个主位几级开：到那时才凑得齐两只 */
const PAIR_LV = ACTIVE_SLOTS.map(k => SLOT_LV[k] ?? 99).sort((a, b) => a - b)[MORPH.beasts - 1];
/** 用服务器累计值的差，哪怕两次快照间倒计时净减也看得到续时。首次进场不重播。 */
function Renewal({ added }: { added: number }) {
  const prev = useRef(added), [sum, set] = useState(0);
  useEffect(() => {
    const gain = added - prev.current; prev.current = added;
    if (gain <= 0) { set(0); return; }
    set(n => n + gain); const t = setTimeout(() => set(0), MORPH.extend.merge * 1000); return () => clearTimeout(t);
  }, [added]);
  return sum > 0 ? <><span class="renew-flash" key={added} /><span class="renew num outline">+{Math.round(sum * 100) / 100}</span></> : null;
}
/** 变身键：一圈真气环，满了整枚亮起来跳一下；变身中整枚翻成亮色，环往回走、写着还剩几秒。底色是领头那只的元素色 */
export function SwitchStyle({ app }: { app: App }) {
  const s = app.store, c = s.loadout.value?.compiled, [open, show] = useState(false);
  const timer = useRef(0), held = useRef(false), panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!panel.current?.contains(e.target as Node)) show(false); };
    window.addEventListener('pointerdown', close, true);
    return () => { clearTimeout(timer.current); window.removeEventListener('pointerdown', close, true); };
  }, []);
  if (!s.vit.value?.practice || !c) return null;
  const sp = c.skills.armor?.species ?? c.ult?.lead, key = styleOf(sp), style = ULT_STYLES[key];
  const cycle = holdProps((down, e) => {
    if (down) {
      held.current = false;
      timer.current = window.setTimeout(() => { held.current = true; show(true); }, 430);
    } else {
      clearTimeout(timer.current);
      if (released(e) && !held.current) { show(false); app.session?.switchStyle?.(); }
    }
  });
  return <div class="style-pick" ref={panel}>
    <button class="on change-style" {...cycle} title="点按轮换，长按选择" onClick={e => { if (!e.detail) app.session?.switchStyle?.(); }}>换打法 · {style.name} <span>{'★'.repeat(style.star)}</span>{app.ctl.hud.locked.value && <small>　Alt 显示鼠标</small>}</button>
    <button class="on style-more" aria-label="选择打法" aria-expanded={open} onClick={() => show(!open)}>▾</button>
    {open && <div class="style-list">{STYLES.map(k => {
      const a = ULT_STYLES[k];
      return <button key={k} class="on" aria-pressed={key === k} data-style={k} onClick={() => { show(false); app.session?.switchStyle?.(k); }}>
        <Ico id={a.icon} /><b>{a.name}</b><span>{'★'.repeat(a.star)}</span><small>{getSpecies(a.sp)?.name}</small>
      </button>;
    })}</div>}
  </div>;
}
function artLabel(g: UltGauge & { cuts?: number[] }) {
  switch (g.style) {
    case 'recall': return `切${g.cuts?.length ?? 0}只`;
    case 'pack': return !g.order ? '靠近敌人' : g.order === 'split' ? '分扑' : '集火';
    case 'shadow': return g.distance === undefined ? '待留影' : `${Math.floor(g.distance * 10) / 10}米${g.blocked ? ' ×' : ''}`;
    case 'field': return g.embers ? `${Math.min(9, g.embers.reduce((n, [, v]) => n + v, 0))}火` : '';
    case 'bloom': return g.seg === 9 ? '盛放' : g.seg >= 6 ? '急救' : '';
    default: return '';
  }
}
function Rhythm({ start, mask = 0, tolerance = ULT_STYLES.beat.tolerance }: { start: number; mask?: number; tolerance?: number }) {
  const [now, set] = useState(performance.now() / 1000);
  useEffect(() => {
    let frame = 0;
    const tick = () => { set(performance.now() / 1000); frame = requestAnimationFrame(tick); };
    tick(); return () => cancelAnimationFrame(frame);
  }, []);
  const { period, beats } = ULT_STYLES.beat, t = now - start;
  const n = Math.max(1, Math.floor((t - tolerance) / period) + 1), left = n * period - t;
  if (n > beats) return <b>收鼓</b>;
  return <b class={cx('pulse-beat', Math.abs(left) <= tolerance && 'hit')}>
    <span style={{ transform: 'scale(' + (1 + Math.max(0, left) / period) + ')' }} />
    {mask & 1 << n ? '已判' : left <= tolerance ? '点！' : '第' + '一二三'[n - 1] + '拍'}
  </b>;
}
function Morph({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, v = s.vit.value, ult = s.loadout.value?.compiled.ult; if (!s.loadout.value) return null;
  if (!ult) {
    const m = masters(app), need = MORPH.beasts - m.on, lock = m.open.length < MORPH.beasts, say = `变身：兵、甲、遁、器里放上 ${MORPH.beasts} 只灵兽就能用${lock ? `，修为 ${PAIR_LV} 级开第二个位置` : `，还差 ${need} 只`}`;
    const go = () => { if (!lock) { app.ui.open('array', { slot: m.free, pick: idle(app) > 0 }); return; } toast(say); app.audio.ui('click'); };
    return <div role="button" aria-label={say} class="core on shut" {...(tk ? tapProps(go) : { onClick: go, ...tipProps(() => <div><h4>变身</h4>{say}</div>) })}><div class="chip-art"><i /><Ico id="morph" size={tk ? 22 : 40} /><small>{lock ? `${PAIR_LV} 级` : `差 ${need} 只`}</small></div></div>;
  }
  const total = v?.ultBase ?? ult.dur + (s.loadout.value.stats.mods.ultDur ?? 0), k = Math.min(1, (v?.ult ?? 0) / ULT_MAX), on = v?.ultLeft, full = k >= 1 && !on, lead = getSpecies(ult.lead);
  const g = v?.ultOn;
  if (g && on) {
    const { style, seg } = g, ready = canBurst(g), { name, line } = ULT_STYLES[style];
    const cut = artLabel(g), start = style === 'beat' ? g.beatStart ?? s.drumAt.value : undefined;
    const { color, icon } = ULT_STYLES[style];
    return <div role="button" aria-label={`${name} ${seg}/9 ${cut} ${ready ? '可释放' : '蓄力中'} 变身剩余${Math.ceil(on)}秒`}
      class={cx('core on art', ready && 'charged', on <= MORPH.extend.warn && 'ending')} style={{ '--c': color }}
      {...hold(app, 'ult')} {...(!tk && tipProps(() => <div><h4>{name} · {seg}/9</h4>{ready ? line : (g.blocked ?? ULT_STYLES[style].hint)}</div>))}>
      <svg viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="48" stroke="white" stroke-width="3" stroke-dasharray={302 * Math.min(1, on / total) + ' 310'} transform="rotate(-90 50 50)" />
        {Array.from({ length: 9 }, (_, i) => <path key={i} transform={`rotate(${i * 40} 50 50)`} d="M52 9 A41 41 0 0 1 74.6 17.2" stroke={i < seg ? color : 'var(--paper2)'} stroke-width="7" />)}
      </svg>
      <i>{start === undefined ? <Ico id={icon} size={tk ? 17 : 30} /> : <Rhythm start={start} mask={g.beatMask} tolerance={g.tolerance} />}<strong class="num">{Math.ceil(on)}秒</strong></i>
      <span class="art-name">{name}{cut && <em> · {cut}</em>}</span>
      <Renewal added={v.ultAdded ?? 0} />{!tk && <Keycap k="V" />}
    </div>;
  }
  return <div role="button" aria-label={on ? `变身中，还有 ${Math.ceil(on)} 秒` : full ? '变身，真气已满' : `变身，真气 ${Math.floor(k * 100)}`} class={cx('core on', full && 'full', !!on && 'live', !!on && on <= MORPH.extend.warn && 'ending')} style={{ '--c': ELEMENT_INFO[lead?.element ?? 'wood'].color }} {...(tk || v?.practice ? hold(app, 'ult') : { onClick: () => app.ui.open('array'), ...tipProps(() => <div><h4>变身</h4><div class="mute">真气 {Math.floor(v?.ult ?? 0)} / {ULT_MAX}　基础 {total} 秒，命中可续至 {MORPH.extend.max} 秒</div>灵甲全部上身：幻技冷却快 {MORPH.flow} 倍，灵力省三成。<div style={{ marginTop: 3 }}>{lead?.name}开场「{ult.name}」：{ult.desc}</div></div>) })}>
    {full && <Burst color="var(--sun)" />}
    <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="var(--sun)" stroke-width="9" stroke-dasharray={276.46 * (on ? Math.min(1, on / total) : k) + ' 300'} transform="rotate(-90 50 50)" /></svg>
    {!!on && <Renewal added={v?.ultAdded ?? 0} />}
    <i><Ico id="morph" size={tk ? 26 : 50} /></i>{!full && <b class="num outline">{on ? Math.ceil(on) : Math.floor(k * 100)}</b>}{full && <em class="rdy">真气满</em>}{!tk && <Keycap k="V" />}
  </div>;
}
/** 坐骑键：能骑时亮着坐骑的脸，骑着时翻成「下来」，骑不了就压暗（点一下说为什么）。秘境里始终骑不了，收起来 */
function Ride({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, h = app.ctl.hud.ride.value, b = lineup(app).core; if (!s.loadout.value || s.realm.value) return null;
  if (!b || !s.loadout.value.slots.includes('core')) return <Seat app={app} slot="core" tk={tk} />;
  const d = getSpecies(b.sp), r = rideOf(b.sp), go = () => press(app, 'ride', true);
  return <div role="button" aria-label={h.on ? '下来' : `骑上${d?.name ?? ''}${h.why ? '，' + h.why : ''}`} class={cx('ride on', h.on ? 'live' : h.why && 'dim')} {...(tk ? tapProps(go) : { onClick: () => app.ui.open('array', { slot: 'core' }), ...tipProps(() => <div><h4>骑乘 · {d?.name}</h4>{GAIT_NAME[r.gait]}，比疾跑快 {Math.round((r.speed - 1) * 100)}%，不费体力。{h.why && <div class="mute">{h.why}</div>}</div>) })}>
    <i>{h.on ? <Ico id="alight" size={tk ? 25 : 34} /> : <BeastPic {...b} size={tk ? 42 : 58} />}</i><small>{h.on ? '下来' : '骑'}</small>{!tk && <Keycap k="H" />}
  </div>;
}
function Combo({ app, tk }: { app: App; tk?: boolean }) {
  const s = app.store, c = s.loadout.value?.compiled.combo, v = s.vit.value;
  if (!c || !v || v.sp < c.cost || (v.cd.combo?.[0] ?? 0) > 0) return null;
  const pair = RESONANCES.find(r => r.combo?.name === c.name)?.need.species ?? [];
  return <div role="button" aria-label={'合体技 ' + c.name} class="combo on" {...(tk ? hold(app, 'combo') : { ...tipProps(() => <SkillTip s={c} k="combo" />), ...hold(app, 'combo') })}>
    <i>{pair.slice(0, 2).map(sp => <BeastPic key={sp} sp={sp} size={tk ? 39 : 58} />)}<Ico id="bolt" size={tk ? 30 : 46} /></i>{!tk && <Keycap k="Z" />}
  </div>;
}
const FOLLOW = {
  wing: ['追击', '高跃', '再冲'], armor: ['反震', '震落', '崩甲'],
  weapon: ['重斩', '跳劈', '退斩'], relic: ['令击', '天降', '诱爆'],
};
function Follow({ app, tk }: { app: App; tk?: boolean }) {
  if (app.store.tour.value?.startsWith('rob')) return null;
  const v = app.store.vit.value, f = v?.follow; if (!f) return null;
  const wing = v?.forms?.wing, step = wing && STEP[wing.form];
  const names = f.long ? [f.slot === 'wing' ? step?.[0] : '反震', step?.[1] ?? '跳跃', step?.[2] ?? '闪避'] : FOLLOW[f.slot];
  return <span class="follow" key={f.slot}>
    {tk && !f.long && !f.used && <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="none" stroke="var(--sun)" stroke-width="4" stroke-linecap="round" stroke-dasharray={f.left * 112 + ' 300'} transform="rotate(45 50 50)" /></svg>}
    {(['attack', 'jump', 'dodge'] as const).map((a, i) => <span class={cx('hint-' + a, a === f.used && 'lit')} key={a}>
      {!tk && <span>{['左键', '空格', 'Shift'][i]} </span>}{names[i]}
    </span>)}
  </span>;
}
const ORDER = { follow: '跟随', attack: '迎敌', gather: '采集', stay: '驻守' } as const;
export function Formation({ app }: { app: App }) {
  const s = app.store, who = lineup(app), p = s.profile.value;
  usePopped(); if (!s.loadout.value || !p) return null;
  if (s.attaching.value) return <div class="ring" data-raw>
    <Main app={app} />{ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} />)}<PalmKey app={app} /><Follow app={app} />
  </div>;
  return <><div class="ring">
    <Ride app={app} />{ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} />)}<Morph app={app} /><Combo app={app} /><Main app={app} /><Follow app={app} />
    <div class="preset outline">{RUNE_SLOTS.map(k => who[k] && <BeastPic key={k} {...who[k]!} size={28} />)}
      {(who.f1 || who.f2) && <span key={app.ctl.hud.cmd.value}><Key k="G" sm />随行：{ORDER[app.ctl.hud.cmd.value]}</span>}
      <span key={p.preset}><Key k="X" sm />阵谱{'一二三四五'[p.preset] ?? p.preset + 1}</span>
    </div>
  </div><SnareKey app={app} /></>;
}
/** 攻击键上的图标：此刻按下去会做什么。与真正出手的是同一个判断（input/act.ts），图标说砍树，按下去就是砍树 */
const MARK: Record<Do, string> = { atk: 'sword', hand: 'hand', sow: 'sprout', use: 'hand', axe: 'axe', pick: 'pick', sickle: 'sickle', hoe: 'hoe', can: 'can' };
function ActMark({ app, size }: { app: App; size: number }) {
  const a = app.ctl.hud.act.value, s = app.store, it = a.do === 'use' ? s.hot.value[s.hotSel.value] : null;
  return <span class={cx('act', a.warn && 'warn')} data-do={a.do} key={a.do}>{it ? <ItemIcon id={it} size={size} /> : <Ico id={MARK[a.do]} size={size} />}{a.warn && <em>!</em>}</span>;
}
/** 电脑版主攻键：图标跟着情境走 */
const Main = ({ app }: { app: App }) => { const a = app.ctl.hud.act.value; return <div class={cx('main', a.do !== 'atk' && 'busy')} aria-label={`左键 ${a.label}`}><ActMark app={app} size={36} /><kbd class="key"><Ico id="mouseL" size={24} /></kbd></div>; };
/** 手势示意：没学会之前，进来先演一遍，隔半分钟再演，任务卡教到时跟着演；上滑、左滑各自学会了就不再出现 */
function Demo({ app }: { app: App }) {
  const l = learnt.value, k = urged.value, up = k ? k === 'jump' : !l.jump, left = k ? k === 'dodge' : !l.dodge, away = !!route.value || staging.value, [on, set] = useState(0), n = useRef(0);
  useEffect(() => { if (!up && !left || away || on || !k && n.current > 5) return; const t = setTimeout(() => { if (app.store.vit.peek()?.downed === undefined) set(++n.current); }, k ? 900 : n.current ? 30000 : 2500); return () => clearTimeout(t); }, [up, left, away, on, k]);
  useEffect(() => { if (!on) return; const t = setTimeout(() => set(0), up && left ? 6200 : 3200); return () => clearTimeout(t); }, [on, up, left]);
  return on && !away ? <span class={cx('demo', up && left && 'both')} aria-hidden="true">{up && <i class="u" />}{left && <i class="l" />}</span> : null;
}
/** 攻击键：默认上滑是跳、左滑是闪（swipe.ts），设置里可换回单独按键。act 里只放当前动作的图标，换图标不必动别处 */
function AttackKey({ app }: { app: App }) {
  const s = app.store, slide = app.settings.swipe.value, el = useRef<HTMLDivElement>(null);
  const sw = useMemo(() => new Swiper({
    attack: d => press(app, 'attack', d), rest: () => press(app, 'rest', true),
    flick: (k, d) => { press(app, k, d); if (d) { learn(k); el.current?.setAttribute('data-flick', k); } else el.current?.removeAttribute('data-flick'); },
    again: () => getItem(s.hot.peek()[s.hotSel.peek()] ?? '')?.use !== 'throw',   // 手里是要投的东西：收回来不接着瞄，免得一抬手就投了
  }), []);
  useEffect(() => () => sw.up(false), [slide]); const props = useMemo(() => slide ? swipeProps(sw) : hold(app, 'attack'), [slide]);
  return <div ref={el} role="button" class="tb atk on" {...props} aria-label="攻击" aria-description={[app.ctl.hud.act.value.label, slide && '往上滑跳跃，往左滑闪避'].filter(Boolean).join('；')}>
    <ActMark app={app} size={37} /><Follow app={app} tk />
    {slide && <><i class="fl u"><svg viewBox="0 0 16 8"><path d="M2 6.500 8 1.500l6 5" /></svg>跃</i><i class="fl l"><svg viewBox="0 0 8 16"><path d="M6.500 2 1.500 8l5 6" /></svg>闪</i>{!app.trial && <Demo app={app} />}</>}
  </div>;
}
export function TouchPad({ app }: { app: App }) {
  const attach = app.store.attaching.value; usePopped(); return <div class="pad" data-touch-keys data-raw>
    <AttackKey app={app} />
    {ACTIVE_SLOTS.map(k => <Node key={k} app={app} slot={k} tk />)}{attach ? <><PalmKey app={app} /></> : <><Morph app={app} tk /><Ride app={app} tk /><Combo app={app} tk /></>}
    {!app.settings.swipe.value && <><div role="button" class="tb jump on" {...hold(app, 'jump')} aria-label="跳跃"><Ico id="jump" size={31} /></div>
    <div role="button" class="tb dodge on" {...hold(app, 'dodge')} aria-label="闪避"><Ico id="dash" size={33} /></div></>}{!attach && <SnareKey app={app} />}
  </div>;
}
const W_PATH: Partial<Record<WeaponType, string>> = {
  sword: 'M20.500 3.500 9 15M20.500 3.500l-1 4L10.800 16.200M20.500 3.500l-4 1L7.800 13.200M5 12l7 7M8 16l-4.500 4.500', greatsword: 'M21 3 10.500 13.500M21 3l-1 6-7 7-5-5 7-7ZM6.500 11.500l6 6M8.500 15.500 3.500 20.500', dagger: 'M19 5l-6 6M19 5l-1 4-3 4-4-4 4-3ZM9.500 10.500l4 4M10.500 13.500 6 18M4 20l2-2', spear: 'M21 3l-1.500 5-3.500-3.500ZM17.500 6.500 3 21M12 9l3 3', hammer: 'M13 3.500l7.500 7.500-4 4L9 7.500ZM12.500 11.500 3.500 20.500', scythe: 'M6 21 15 5M15 5c-4-2.500-9-1.500-12 3 4-1 7.500-.5 10.500 1.500', bow: 'M6 3c9 1 14 6 15 15M6 3l15 15M4 20l9.500-9.500M4 20h4M4 20v-4', gun: 'M3 8h16v4H9l-1.500 5H4l1.500-5H3ZM12 12c0 2-1 3-3 3', staff: 'M15.500 8.500 4 20M17.500 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7Z', fist: 'M6 10V7.500a1.500 1.500 0 0 1 3 0V10M9 9V6a1.500 1.500 0 0 1 3 0v3M12 9V6.500a1.500 1.500 0 0 1 3 0V10M15 9.500V8a1.500 1.500 0 0 1 3 0v5.500c0 3.500-2.300 6-6 6s-6-2.500-6-6V10', whip: 'M4 20l4-4M8 16c-2-6 8-3 6-8-1.500-4 4-5 6.500-3', fan: 'M12 20 3.500 9c5-4.500 12-4.500 17 0ZM12 20V5.800M12 20 7.500 6.800M12 20l4.500-13.200', ring: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', umbrella: 'M12 3v16a2 2 0 0 0 4 0M3 12a9 9 0 0 1 18 0c-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0-1.500-1.500-4.500-1.500-6 0Z', lute: 'M13.500 10.500 20 4M18 3l3 3M5 13c1.500-2 5-1.500 5.500-3.500 2-1 5 2 4 4-2 .5-1.500 4-3.500 5.500S3 21 3 18s1-3.500 2-5Z', cannon: 'M4 14 17 5l3.500 5L8 18.500ZM7 15.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
};
export function WeaponMark({ type, size = 24 }: { type: WeaponType; size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-label={WEAPONS[type]?.name}><path d={W_PATH[type] ?? W_PATH.sword} /></svg>; }

export function Hotbar({ app }: { app: App }) {
  const s = app.store, sel = s.hotSel.value, bag = s.realm.value?.bag ?? s.bag.value, count = new Map<string, number>(); for (const i of bag) if (i) count.set(i.id, (count.get(i.id) ?? 0) + i.n);
  const tk = touch.value;
  const w = s.loadout.value?.compiled.basic.type, cur = sel >= 0 ? s.hot.value[sel] : null, d = cur ? getItem(cur) : undefined, a = app.ctl.hud.act.value, by = d?.name ?? (a.do === 'atk' ? w && WEAPONS[w].name : a.tool?.name ?? '徒手');
  return <div class="hotbar">
    {!tk && <div class="held outline" key={`${by}${a.label}`}><b>{by}</b> 左键{a.label}</div>}
    <div class="cells">{Array.from({ length: 8 }, (_, i) => {
      const id = s.hot.value[i], n = id ? count.get(id) ?? 0 : 0, selected = i === sel;
      return <button key={i} data-slot={i} aria-label={`快捷格${i + 1} ${id ? getItem(id)?.name : '空'}`} class={cx('hb on', selected && 'sel', id && !n && 'none', !id && 'void')} onClick={() => { if (tk) app.audio.ui(id && !selected ? 'equip' : 'click'); /* 触屏点空格子是收起手里的东西；本来就空着手，便说明怎么放 */ if (tk && !id && sel < 0) toast('行囊里点一样物品，选「放入快捷栏」便会出现在这里'); s.hotSel.value = selected || tk && !id ? -1 : i; }} {...(id ? tipProps(() => <ItemTip id={id} />) : {})}>
        {id && <ItemIcon id={id} size={tk ? 36 : selected ? 49 : 42} />}{!tk && <em class="num">{i + 1}</em>}{id && n !== 1 && <b class="num outline">{n}</b>}
      </button>;
    })}</div>
  </div>;
}

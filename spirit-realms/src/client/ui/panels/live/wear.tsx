/** 自己的装备：换上之后差多少、从行囊里挑、穿脱、照不照捏脸的来。行囊、制作、角色、灵阵四处共用；规则都在 shared/wear.ts */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { App } from '../../../app';
import type { Loadout, StatKey, WearSlot } from '../../../../shared/types';
import { WEAR_SLOTS } from '../../../../shared/types';
import { getItem, getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { WEAPONS } from '../../../../shared/data/weapons';
import { armOf, bladeInfo, describeWear, WEAR_NAME, wearables, wearBlock, wearOf } from '../../../../shared/wear';
import { Btn, cx, ItemIcon } from '../../kit';
import { Ico } from '../../icons';
import { toast } from '../../local';
import { sheetOf } from '../spirit/calc';
import { INFO, type Now, shown, text } from '../role/info';
import { basicPower } from '../role/power';
import { myBag, rarName } from './core';
import { Pop } from './items';
import './wear.css';

/** 每一处管什么 */
export const WEAR_ROLE: Record<WearSlot, string> = { hand: '决定左键怎么打，攻击最多的一件', head: '添灵力强度，耐热耐寒', body: '生命与防御都靠它', feet: '跑得快些，体力长些', wrist: '多些暴击，采集更利落' };
const wearing = (app: App) => app.store.profile.value?.wear ?? {};
/** 穿上行囊第 from 格的东西；null=脱下 */
export function putOn(app: App, slot: WearSlot, from: number | null) {
  if (app.store.realm.value) { toast('秘境里不能更换装备，出去再说', 'bad'); app.audio.ui('error'); return false; }
  app.send({ c: 'wear', slot, from }); app.audio.ui(from === null ? 'click' : 'equip'); return true;
}
/** 衣装照捏脸的来：数值照算，样子还是捏好的那身 */
export const wearPlain = (app: App, plain: boolean) => { app.send({ c: 'wearLook', plain }); app.audio.ui('click'); };

interface Row { k: StatKey | 'dps'; name: string; icon: string; a: string; b: string; up: boolean }
const MAIN = ['atk', 'hp', 'def', 'spi'] as const;
/** 这一处换成 id（不给就是脱下）之后，角色界面上的数前后各是多少 */
export function trial(app: App, slot: WearSlot, id?: string) {
  const s = app.store, p = s.profile.value!, beasts = s.beasts.value, lo = s.presets.value[p.preset] ?? {}, cur = p.wear ?? {}, next = { ...cur, [slot]: id };
  const see = (w: typeof cur) => { const x = sheetOf(beasts, lo, p.lv, s.progress.value.tech, p.stats, w), now: Now = { lv: p.lv, stats: { maxHp: x.hp, atk: x.atk, def: x.def, spi: x.spi, mods: x.mods } }; return { x, dps: basicPower(x.c, now).dps }; };
  const A = see(cur), B = see(next), rows: Row[] = [], put = (k: Row['k'], name: string, icon: string, a: number, b: number, f: (v: number) => string, low = false) => { if (f(a) !== f(b)) rows.push({ k, name, icon, a: f(a), b: f(b), up: b > a !== low }); };
  put('dps', '普攻每秒', 'sword', A.dps, B.dps, v => String(Math.round(v)));
  for (const k of MAIN) put(k, INFO[k].name, INFO[k].icon, A.x[k], B.x[k], v => text(k, shown(k, v), false));
  for (const k of new Set([...Object.keys(wearOf(cur[slot])?.stats ?? {}), ...Object.keys(wearOf(id)?.stats ?? {})]) as Set<StatKey>) if (!(MAIN as readonly string[]).includes(k)) put(k, INFO[k].name, INFO[k].icon, A.x.mods[k] ?? 0, B.x.mods[k] ?? 0, v => INFO[k].unit === 'pt' ? `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10}%` : text(k, shown(k, v)), INFO[k].low);
  return { rows, was: bladeInfo(beasts, lo, cur), blade: bladeInfo(beasts, lo, next) };
}
/** 前后对照：一行一项，涨的绿、跌的红；兵器多说一句刃由谁化 */
export function Compare({ app, slot, id, vs }: { app: App; slot: WearSlot; id?: string; /** 写明是和谁比 */ vs?: boolean }) {
  const s = app.store, p = s.profile.value, t = useMemo(() => trial(app, slot, id), [p?.wear, p?.lv, p?.preset, s.presets.value, s.beasts.value, slot, id]), swap = slot === 'hand' && t.was.type !== t.blade.type;
  return <div class="wr-cmp">{vs && <p class="mute">{p?.wear?.[slot] ? `和身上的「${getItem(p.wear[slot]!)!.name}」比` : `${WEAR_NAME[slot]}还空着，穿上之后`}</p>}{swap && <p><Ico id="swap" size={15} />左键打法：{t.was.armed ? WEAPONS[t.was.type].name : '空手'} → <b>{t.blade.armed ? WEAPONS[t.blade.type].name : '空手'}</b></p>}
    {t.rows.map(r => <div key={r.k} class={r.up ? 'up' : 'down'}><Ico id={r.icon} size={15} /><span>{r.name}</span><s>{r.a}</s><i>→</i><b>{r.b}</b></div>)}
    {!t.rows.length && <p class="mute">和身上这件一样</p>}{slot === 'hand' && <p class={cx('wr-blade', t.blade.ok && 'ok')}>{t.blade.text}</p>}</div>;
}
/** 装备的头衔：几级能用、哪一处、哪一代 */
export const wearTag = (id: string) => { const d = getItem(id), w = d?.wear; return w ? `${w.weapon ? WEAPONS[w.weapon].name : WEAR_NAME[w.slot]} · ${rarName(d!.rarity)}品 · ${w.lv} 级` : ''; };

/** 加了些什么：一条一块，名目和数值不拆到两行 */
const Gains = ({ id }: { id: string }) => <>{describeWear(getItem(id)?.wear).split(/[，、]/).map((t, i) => <span key={i}>{t}</span>)}</>;

/** 挑一件换上：身上那件在最上面，行囊里能放这一处的排在下面，好的在前；点一件看前后差多少 */
export function WearPop({ app, slot, close }: { app: App; slot: WearSlot; close: () => void }) {
  const p = app.store.profile.value!, cur = wearing(app)[slot], seen = new Set<string>(), list = wearables(myBag(app), slot).filter(x => x.id !== cur && !seen.has(x.id) && seen.add(x.id)), ok = (id: string) => !wearBlock(id, p.lv, slot);
  const best = list.find(x => ok(x.id)), [sel, set] = useState(best?.id), at = list.find(x => x.id === sel), realm = !!app.store.realm.value, box = useRef<HTMLDivElement>(null);
  /* 选中哪件，它的前后对照就滚进眼里 */ useEffect(() => box.current?.querySelector('.wr-cmp')?.scrollIntoView({ block: 'nearest' }), [sel]);
  const Line = ({ id, on, off, tap }: { id: string; on?: boolean; off?: string; tap?: () => void }) => { const d = getItem(id)!; const body = <><ItemIcon id={id} size={46} /><span><b>{d.name}</b><small class="wr-gain">{off || <Gains id={id} />}</small></span><em>{d.wear!.weapon ? WEAPONS[d.wear!.weapon].name : `${d.wear!.lv} 级`}</em></>; return tap ? <button class={cx('wr-row', off && 'off')} aria-pressed={on} data-r={d.rarity} onClick={tap}>{body}</button> : <div class="wr-row" data-r={d.rarity}>{body}</div>; };
  return <Pop title={'换' + WEAR_NAME[slot]} close={close}><div class="wr-pick" ref={box}>
    <h4>身上<small>{WEAR_ROLE[slot]}</small></h4>{cur ? <div class="wr-cur"><Line id={cur} /><Btn disabled={realm} onClick={() => putOn(app, slot, null)}>脱下</Btn></div> : <p class="mute">{slot === 'hand' ? '空着手，左键用的是拳脚' : '这一处空着'}</p>}
    <h4>行囊里<small>{list.length ? `${list.length} 件` : '没有别的了'}</small></h4>
    {list.map(x => <div key={x.id}><Line id={x.id} on={sel === x.id} off={ok(x.id) ? undefined : `${x.d.wear!.lv} 级才能用，你现在 ${p.lv} 级`} tap={() => { set(sel === x.id ? undefined : x.id); app.audio.ui('click'); }} />{sel === x.id && <Compare app={app} slot={slot} id={x.id} />}</div>)}
    {realm ? <p class="mute">秘境里不能更换装备，出去再说。</p> : at && ok(at.id) ? <Btn kind="pri" onClick={() => { if (putOn(app, slot, at.i)) close(); }}>换上「{at.d.name}」</Btn> : <Btn kind={list.length ? undefined : 'pri'} onClick={() => { close(); app.ui.open('craft', { wear: slot }); }}><Ico id="craft" />去打造{WEAR_NAME[slot]}</Btn>}
  </div></Pop>;
}
/** 手里的兵器与刃：灵阵的兵位用 */
export function BladeNote({ app, onSwap, lo }: { app: App; onSwap: () => void; /** 预演里的阵 */ lo?: Loadout }) {
  const s = app.store, p = s.profile.value!, w = p.wear ?? {}, t = bladeInfo(s.beasts.value, lo ?? s.presets.value[p.preset] ?? {}, w), el = t.by && ELEMENT_INFO[getSpecies(t.by.sp)?.element ?? 'wood'];
  return <div class={cx('wr-note', t.ok && 'ok')} style={{ '--c': el?.color }}>{w.hand ? <ItemIcon id={w.hand} size={44} /> : <Ico id="hand" size={30} />}<span><b>{t.armed ? t.name : '空着手'}<small>{WEAPONS[armOf(w)].name}</small></b>{t.text}</span><Btn onClick={onSwap}>换兵器</Btn></div>;
}
/** 有没有更新一代、现在就能穿的：格子上点一个红点 */
const newer = (app: App, slot: WearSlot) => { const p = app.store.profile.value!, t = wearOf(p.wear?.[slot])?.tier ?? -1; return !app.store.realm.value && wearables(myBag(app), slot).some(x => x.d.wear!.tier > t && x.d.wear!.lv <= p.lv); };
const EMPTY: Record<WearSlot, string> = { hand: 'arm_sword_0', head: 'hat_0', body: 'coat_0', feet: 'boot_0', wrist: 'cuff_0' };
/** 身上五格，点一格去挑。plain 时下面带“照捏脸的来”开关 */
export function Five({ app, open, plain, size = 58 }: { app: App; open: (s: WearSlot) => void; plain?: boolean; size?: number }) {
  const w = wearing(app);
  return <><div class="wr-five">{WEAR_SLOTS.map(s => { const d = getItem(w[s] ?? ''), more = newer(app, s); return <button key={s} class={cx(!d && 'none')} data-wear={s} data-r={d?.rarity} aria-label={`${WEAR_NAME[s]}：${d?.name ?? '空着'}${more ? '，行囊里有更好的' : ''}`} onClick={() => { app.audio.ui('click'); open(s); }}><ItemIcon id={d?.id ?? EMPTY[s]} size={size} /><u>{WEAR_NAME[s]}</u>{more && <em />}<b>{d?.name ?? '空着'}</b><small class={cx(d && 'wr-gain')}>{d ? <Gains id={d.id} /> : WEAR_ROLE[s]}</small></button>; })}</div>
    {plain && <button class="wr-plain" role="switch" aria-checked={!!w.plain} onClick={() => wearPlain(app, !w.plain)}><span>衣装照捏脸的来<small>{w.plain ? '身上看到的是捏好的那身，数值照算' : '身上看到的是这几件衣装；兵器一直看得见'}</small></span><i /></button>}</>;
}

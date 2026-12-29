/** 角色：立绘与修为、六项主属性、分组细项，每个数都能点开看是谁给的；自己的装备、灵兽幻化、效果与工具一并列在这里 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { GearView } from '../../../shared/protocol';
import type { ActiveSlot, BeastInst, CompiledLoadout, Loadout, StatKey, StatusId, WearSlot } from '../../../shared/types';
import { ELEMENTS } from '../../../shared/types';
import { getItem, getSpecies } from '../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO, SLOT_LV } from '../../../shared/data/elements';
import { MAX_LV } from '../../../shared/constants';
import { xpToNext } from '../../../shared/formulas';
import { describeStats, STATUS_NAME } from '../../../shared/morph/compile';
import { INNATE, isMain, openLedger, tidy, type Entry, type EntryKind, type Ledger } from '../../../shared/morph/ledger';
import { settings } from '../../settings';
import { BeastPic, beastName, cx, Dots, GearPic, ItemIcon, Keycap, Rays } from '../kit';
import { Close } from '../page';
import { Ico } from '../icons';
import { STATUS_SEAL } from '../hud/vitals';
import { compact, mmss, toast, touch, vh, vw } from '../local';
import { HumanStage } from '../stage';
import { Five, WearPop } from './live/wear';
import { armOf, WEAR_NAME, wearOf } from '../../../shared/wear';
import { bladeName } from '../../../shared/data/blades';
import { GLYPH, lockText } from './spirit/calc';
import { KIND } from './spirit/names';
import { effect, FACT, INFO, KEYS, MAINS, p1, shown, text, unitOf, type Group, type Now } from './role/info';
import { basicPower, skillPower, SLOTS4 } from './role/power';
import './role.css';

type View = 'gear' | Exclude<Group, 'main'>;
const VIEWS: [View, string][] = [['gear', '装备'], ['fight', '战斗'], ['live', '生存'], ['life', '生活']];
const COLOR: Record<EntryKind, string> = { lv: 'var(--sun2)', base: 'var(--sun2)', wear: 'var(--coral)', beast: 'var(--sun)', form: 'var(--coral)', trait: 'var(--mint)', reso: 'var(--grape)', tech: 'var(--sky)', food: 'var(--pink)', potion: 'var(--pink)', buff: 'var(--pink)', aura: 'var(--pink)', status: 'var(--pink)', cap: '#cfc8e2' };
const MARK: Partial<Record<EntryKind, string>> = { lv: '级', base: '本', wear: '装', trait: '性', reso: '鸣', tech: '技', food: '食', potion: '药', buff: '益', aura: '光', status: '态', cap: '限' };
const FROM: Partial<Record<EntryKind, string>> = { lv: '自身修为', base: '人人都有', wear: '身上的装备', reso: '共鸣', tech: '科技', food: '料理', potion: '丹药', buff: '临时增益', aura: '随行光环', status: '状态', cap: '上下限' };
const M = { fontVariantNumeric: 'tabular-nums' };
const signed = (k: StatKey) => INFO[k].g !== 'main' && !(k in INNATE);
const total = (l: Ledger) => text(l.key, shown(l.key, l.total), signed(l.key));

export function RolePanel({ app, data, close }: { app: App; data?: { /** 打开就换这一处 */ wear?: WearSlot }; close: () => void }) {
  const s = app.store, prof = s.profile.value, L = s.loadout.value, sh = s.sheet.value, beasts = s.beasts.value, tech = s.progress.value.tech, lo = s.presets.value[prof?.preset ?? 0] ?? NONE, lv = prof?.lv ?? 1;
  const [pick, setPick] = useState<StatKey>('atk'), [peek, setPeek] = useState<StatKey | null>(null), [view, setView] = useState<View>('gear'), [open, setOpen] = useState(false), [swap, setSwap] = useState<WearSlot | null>(data?.wear ?? null), [morph, setMorph] = useState(false), lead = L?.compiled.ult?.lead;
  const port = vh.value > vw.value, pc = !port && !compact.value, stats = sh?.stats ?? L?.stats, temp = sh?.temp ?? [];
  const book = useMemo(() => { const f = openLedger({ lv, beasts, loadout: lo, wear: prof?.wear ?? {}, tech, temp, c: L?.compiled }); return Object.fromEntries(KEYS.map(k => [k, f(k)])) as Record<StatKey, Ledger>; }, [lv, beasts, lo, prof?.wear, tech, sh, L]);
  useLayoutEffect(() => { if (pc || !open) return; const key = (e: KeyboardEvent) => { if (e.code !== 'Escape') return; setOpen(false); e.preventDefault(); e.stopImmediatePropagation(); }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [pc, open]);
  if (!prof || !L || !stats) return null;
  const now: Now = { lv, stats }, by = new Map(beasts.map(b => [b.uid, b])), cur = pc ? peek ?? pick : pick;
  // 电脑设计高 900，手机按 1 倍，平板竖屏沿用手机排法放大铺满
  const zoom = pc ? Math.max(0.72, Math.min(vh.value / 900, vw.value / 1440)) : Math.max(1, port ? Math.min(vw.value / 520, vh.value / 820) : Math.min(vw.value / 844, vh.value / 390));
  const hit = (k: StatKey) => ({ 'aria-pressed': (pc || open) && cur === k, onClick: () => { setPick(k); setOpen(true); app.audio.ui('click'); }, onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') setPeek(k); }, onPointerLeave: () => setPeek(null) });
  const p: Cell = { book, now, hit };
  return <><section class={cx('p-role', pc ? 'pc' : port ? 'port' : 'land', port && vw.value / zoom > 500 && 'wide')} role="dialog" aria-label="角色" style={{ zoom, '--tap': 44 / zoom + 'px', '--t12': 12 / zoom + 'px', '--t13': 13 / zoom + 'px' }}>
    <Figure app={app} lo={lo} by={by} morph={morph ? lead : undefined} />
    <div class="rl-form" role="tablist" aria-label="立绘">{[false, true].map(v => <button key={String(v)} role="tab" aria-selected={v === (morph && !!lead)} class={cx(v && !lead && 'dim')} onClick={() => { if (v && !lead) { toast(slotsOpen(L.slots) ? '灵阵里放上两只主位灵兽才能变身' : `变身 ${SLOT_LV.wing} 级开启，到时放上两只主位灵兽`); return; } setMorph(v); app.audio.ui('click'); }}><Ico id={v ? 'morph' : 'role'} size={20} />{v ? '变身' : '平时'}</button>)}</div>
    <header class="rl-title"><Close onClose={close} /><h1>角色</h1></header>
    <main class="rl-main scroll">
      <div class="rl-big">{MAINS.map(k => <button key={k} class="rl-t" data-k={k} style={{ '--c': `var(--${INFO[k].c})` }} {...hit(k)}><i><Ico id={INFO[k].icon} /></i><span>{INFO[k].name}</span><b style={M}>{total(book[k])}</b></button>)}</div>
      <nav class="rl-tabs" role="tablist">{VIEWS.map(([v, n]) => <button key={v} role="tab" aria-selected={v === view} onClick={() => { setView(v); app.audio.ui('click'); }}>{n}</button>)}</nav>
      <div class="rl-body" key={view}>
        {view === 'gear' ? <><Mine app={app} open={setSwap} /><Gear app={app} c={L.compiled} slots={L.slots} lo={lo} by={by} now={now} /><Effects app={app} /></>
          : view === 'fight' ? <><List g="fight" {...p} /><Nine pre="dmg_" title="九元素增伤" {...p} /></>
          : view === 'live' ? <><Vital app={app} /><List g="live" {...p} /><Nine pre="res_" title="九元素抗性" {...p} /></>
          : <><Tools kit={prof.kit} /><List g="life" {...p} /></>}
      </div>
    </main>
    {(pc || open) && <>{!pc && <div class="rl-shade" onClick={() => setOpen(false)} />}<aside class="rl-src" aria-label="来源"><Source l={book[cur]} now={now} back={pc ? undefined : () => setOpen(false)} /></aside></>}
  </section>{swap && <WearPop key={swap} app={app} slot={swap} close={() => setSwap(null)} />}</>;
}
const NONE: Loadout = {};
const slotsOpen = (l: string[]) => SLOTS4.filter(k => l.includes(k)).length > 1;

// ───────── 立绘 ─────────
function Figure({ app, lo, by, morph }: { app: App; lo: Loadout; by: Map<string, BeastInst>; morph?: string }) {
  const s = app.store, p = s.profile.value!, sp = (k: keyof GearView & ActiveSlot) => { const b = lo[k] ? by.get(lo[k]!) : undefined; return b; };
  const gear = useMemo<GearView>(() => { const g: GearView = {}; for (const k of SLOTS4) { const b = sp(k); if (b) g[k] = b.sp; } if (p.wear) g.wear = p.wear; const sh = SLOTS4.filter(k => sp(k)?.shiny).map(k => k === 'wing' ? 'y' : k[0]).join(''); if (sh) g.shiny = sh; return g; }, [lo, by.size, p.wear]);
  const need = xpToNext(p.lv), full = p.lv >= MAX_LV;
  return <div class="rl-stage"><Rays count={28} /><Dots /><i class="rl-floor" />
    <HumanStage class="rl-man" turn={.12} zoom={.9} look={p.look} gear={gear} morph={morph} calm={touch.value || settings.quality.value === 'low'} />
    <div class="rl-who"><h2 class={cx(p.name.length > 5 && 'long')}>{p.name}</h2><p><b class="rl-lv"><small>等级</small>{p.lv}</b><span class="tag">{s.world.value?.def.name}</span></p>
      <div class="rl-xp" role="progressbar" aria-label="修为"><i style={{ transform: `scaleX(${full ? 1 : Math.min(1, p.xp / need)})` }} /><span>{full ? '已满级' : <>修为 {Math.floor(p.xp)}<small> / {need}</small></>}</span></div></div>
  </div>;
}

// ───────── 细项 ─────────
interface Cell { book: Record<StatKey, Ledger>; now: Now; hit: (k: StatKey) => object }
const tint = (k: StatKey, v: number) => Math.abs(v) < 1e-9 ? '' : (v > 0) !== !!INFO[k].low ? 'up' : 'down';
const good = (k: StatKey, v: number) => k in INNATE ? '' : tint(k, v);
const Row = ({ k, book, hit }: Cell & { k: StatKey }) => { const l = book[k], i = INFO[k], v = l.total; return <button class={cx('rl-row', !l.rows.length && 'nil')} data-k={k} {...hit(k)}><i style={{ '--c': `var(--${i.c})` }}><Ico id={i.icon} /></i><span>{i.name}</span><b class={good(k, v)} style={M}>{total(l)}</b></button>; };
/** 为零又不常找的项收进一行，点开再看 */
function List({ g, ...p }: Cell & { g: Group }) {
  const all = KEYS.filter(k => INFO[k].g === g && !/^(dmg|res)_/.test(k)), on = all.filter(k => p.book[k].rows.length || INFO[k].keep), off = all.filter(k => !on.includes(k)), [more, set] = useState(false);
  return <section><div class="rl-rows">{on.map(k => <Row key={k} k={k} {...p} />)}{more && off.map(k => <Row key={k} k={k} {...p} />)}</div>{off.length > 0 && <button class="rl-more" onClick={() => set(!more)}>{more ? '收起' : `还没有加成的 ${off.length} 项：${off.map(k => INFO[k].name).join('、')}`}<Ico id={more ? 'up' : 'down'} size={16} /></button>}</section>;
}
function Nine({ pre, title, ...p }: Cell & { pre: 'dmg_' | 'res_'; title: string }) {
  const any = ELEMENTS.some(e => p.book[`${pre}${e}`].rows.length);
  return <section><h3>{title}{!any && <small>眼下都没有</small>}</h3><div class="rl-nine">{ELEMENTS.map(e => { const k = `${pre}${e}` as const, l = p.book[k]; return <button key={e} data-k={k} class={cx(!l.rows.length && 'nil')} style={{ '--c': ELEMENT_INFO[e].color }} aria-label={`${INFO[k].name} ${total(l)}`} {...p.hit(k)}><i><Ico id={e} /></i><span>{ELEMENT_INFO[e].name}</span><b class={good(k, l.total)} style={M}>{l.rows.length ? total(l) : '—'}</b></button>; })}</div></section>;
}
/** 饱食、体感、护盾与体力回复：不是加成，是身子眼下的样子 */
function Vital({ app }: { app: App }) {
  const v = app.store.vit.value; if (!v) return null; const t = Math.round(v.temp), [lo, hi] = FACT.comfort, hot = v.temp > hi + .5, cold = v.temp < lo - .5;
  return <section class="rl-now"><div class={cx(v.hunger < 20 && 'bad')}><i><Ico id="food" /></i><span>饱食<small>{v.hunger > 60 ? '吃得饱，脱战回血快' : v.hunger > 10 ? '低于 60，脱战回血只有六成' : v.hunger > 0 ? '太饿了，不再自己回血' : '饿着肚子会一直掉血'}</small></span><b>{v.hunger}</b></div>
    <div class={cx((hot || cold) && 'bad')}><i><Ico id="temp" /></i><span>体感<small>{hot ? '太热：掉血、走不快' : cold ? '太冷：掉血、走不快' : `舒服，${lo}～${hi}℃ 都没事`}</small></span><b>{t}℃</b></div>
    <div><i><Ico id="bolt" /></i><span>体力回复<small>停手 {FACT.staminaWait} 秒后开始</small></span><b>{FACT.stamina}/秒</b></div>
    {v.shield > 0 && <div><i><Ico id="def" /></i><span>护盾<small>先替你挨打，最多到生命的 120%</small></span><b>{v.shield}</b></div>}</section>;
}

// ───────── 自己的装备、灵兽幻化、效果、工具 ─────────
/** 穿在身上的五件：一直看得见，和灵兽没关系 */
const Mine = ({ app, open }: { app: App; open: (s: WearSlot) => void }) => <section class="rl-mine"><h3>自己的装备<button class="rl-go" onClick={() => app.ui.open('craft', { wear: 'hand' })}>去打造</button></h3><p class="rl-lead">一直穿在身上。左键怎么打看手里的兵器，换灵兽不影响它。</p><Five app={app} open={open} plain /></section>;
const big = (n: number) => String(Math.round(n));
function Gear({ app, c, slots, lo, by, now }: { app: App; c: CompiledLoadout; slots: string[]; lo: Loadout; by: Map<string, BeastInst>; now: Now }) {
  const go = (slot: ActiveSlot) => app.ui.open('array', { slot }), base = basicPower(c, now), wear = app.store.profile.value?.wear ?? {};
  return <section class="rl-soul"><h3>灵兽幻化<button class="rl-go" onClick={() => app.ui.open('array')}>去灵阵调整{!touch.value && <Keycap k="K" />}</button></h3><p class="rl-lead">灵阵主位上的灵兽化成。平时看不见，放幻技时现身，变身时一齐披上。</p><div class="rl-gear">{SLOTS4.map(k => {
    const b = lo[k] ? by.get(lo[k]!) : undefined, d = b && getSpecies(b.sp), sk = c.skills[k], f = d?.forms[k], lock = !slots.includes(k), arm = k === 'weapon' && <p class="rl-dps"><em>普攻</em><span>{KIND[c.basic.type]}</span><b>{big(base.dps)}<small>/秒</small></b></p>;
    if (lock || !b || !f || !sk) return <button key={k} class={cx('rl-g', lock ? 'lock' : 'none')} data-slot={k} onClick={() => go(k)}><i class="pic">{lock ? <Ico id="lock" /> : <b>+</b>}<u>{GLYPH[k]}</u></i><div><h4>{lock ? lockText(k).short : k === 'weapon' ? '没有灵兽化刃' : '空着'}</h4>{lock ? <p>{lockText(k).long}</p> : <p>放一只灵兽，就多一式幻技</p>}{!lock && arm}</div></button>;
    const w = skillPower(c, sk, now), tail = w.dps >= .5 ? <>{big(w.dps)}<small>/秒</small></> : w.shield >= .5 ? <>{big(w.shield)}<small>护盾</small></> : w.heal >= .5 ? <>{big(w.heal)}<small>治疗</small></> : <small>不伤敌</small>;
    return <button key={k} class="rl-g" data-slot={k} onClick={() => go(k)}><i class="pic"><GearPic sp={b.sp} slot={k} shiny={b.shiny} size={84} wear={wear} /><u>{GLYPH[k]}</u></i><div><h4>{k === 'weapon' ? bladeName(b.sp, armOf(wear)) : f.name}</h4><p class="rl-by"><BeastPic sp={b.sp} shiny={b.shiny} size={26} />{beastName(b)} {b.lv} 级{k !== 'weapon' && ` · ${KIND[f.kind] ?? ''}`}</p>
      {arm}<p class="rl-dps"><em>幻技</em><span>{sk.name}</span><b>{tail}</b></p><p class="rl-cd"><Ico id="clock" size={14} />{Math.round(w.cd * 10) / 10} 秒<Ico id="drop" size={14} />{Math.round(sk.cost)}{!touch.value && <Keycap k={SLOT_INFO[k].key} />}</p></div></button>; })}</div>
    <p class="rl-note">每秒伤害按全部命中一个不减伤的靶子估算，已算上暴击、增伤与冷却，只作比较。</p></section>;
}
/** 没有面板数值的状态，说清它在干什么 */
const NOTE: Partial<Record<StatusId, string>> = { burn: '每秒掉血', poison: '每秒掉血，治疗变弱', bleed: '每秒掉血', shock: '每秒掉血，不时僵住', root: '走不动，还能出招', stun: '动不了，也出不了招', frozen: '动不了，也出不了招', sleep: '动不了，挨一下就醒', float: '动不了，也出不了招', timestop: '动不了，也出不了招', fear: '出不了招', charm: '出不了招', blind: '有些攻击会打空', silence: '放不出幻技', stealth: '野兽不容易发现你，下一击必定暴击', invuln: '打不伤', feather: '落得慢', reflect: '挨打时弹回一部分伤害', rebirth: '倒下时原地再起一次', overclock: '冷却和普攻都更快', farsight: '招式打得更远' };
function Effects({ app }: { app: App }) {
  const l = app.store.vit.value?.buffs ?? [], temp = app.store.sheet.value?.temp ?? [];
  return <section><h3>当前效果{!l.length && <small>眼下没有增益，也没有异常</small>}</h3>{l.length > 0 && <div class="rl-fx">{l.map(([id, left, n]) => { const seal = STATUS_SEAL[id as StatusId], t = temp.filter(x => x.n === id), note = [NOTE[id as StatusId], ...t.map(x => describeStats(x.s))].filter(Boolean).join('，'), food = t.some(x => x.k === 'food'), aura = t.some(x => x.k === 'aura');
    return <div key={id} class={cx(seal?.[2] && 'bad')}><i style={{ '--c': seal?.[1] ?? (food ? 'var(--sun)' : 'var(--mint)') }}>{seal?.[0] ?? (food ? '食' : aura ? '光' : id[0])}</i><span>{STATUS_NAME[id as StatusId] ?? id}{n && n > 1 ? ` ×${n}` : ''}<small>{note}</small></span><b style={M}>{!aura && left > 0 ? mmss(left) : ''}</b></div>; })}</div>}</section>;
}
const TOOL = [['axe', '斧'], ['pick', '镐'], ['sickle', '镰'], ['hoe', '锄'], ['can', '壶']] as const;
function Tools({ kit }: { kit?: Partial<Record<typeof TOOL[number][0], number>> }) {
  return <section><h3>工具</h3><div class="rl-kit">{TOOL.map(([k, n]) => { const t = Math.max(0, Math.min(3, kit?.[k] ?? 0)); let id = k + t; for (let i = t; i > 1 && !getItem(id); i--) id = k + (i - 1); return <div key={k} class={cx(!t && 'none')}><ItemIcon id={t ? id : k + 1} size={46} /><b>{t ? getItem(id)?.name ?? n : n}</b><small>{t ? '一二三'[t - 1] + '阶' : '未制作'}</small></div>; })}</div></section>;
}

// ───────── 来源 ─────────
function Source({ l, now, back }: { l: Ledger; now: Now; back?: () => void }) {
  const k = l.key, i = INFO[k], c = l.chain, n = tidy(l.rows.map(r => r.v), shown(k, l.total), unitOf(k)), rows = l.rows.map((r, j) => ({ r, n: n[j] })), tmp = new Set<EntryKind>(['food', 'potion', 'buff', 'aura', 'status']);
  const at = (r: Entry, j: number) => r.pct === undefined && r.kind !== 'cap' ? 0 : !c?.temp ? 1 : tmp.has(r.kind) || (r.kind === 'cap' && l.rows.slice(0, j).some(x => tmp.has(x.kind))) ? 2 : 1;
  const step = (q: number) => rows.filter((x, j) => at(x.r, j) === q).sort((a, b) => Math.abs(b.r.v) - Math.abs(a.r.v)), up = rows.filter(x => x.r.v > 0), sum = up.reduce((a, x) => a + x.r.v, 0) || 1;
  const Lines = ({ q }: { q: number }) => <ul>{step(q).map(({ r, n }, j) => <li key={j}><Mark r={r} /><span>{r.kind === 'status' ? STATUS_NAME[r.name as StatusId] ?? r.name : r.name}<small>{whence(r)}</small></span><b class={r.kind === 'cap' || r.kind === 'lv' || r.kind === 'base' ? '' : tint(k, r.v)} style={M}>{n === 0 && r.v ? '不足 ' + text(k, 1, false) : text(k, n, r.kind !== 'lv' && r.kind !== 'base')}{r.pct !== undefined && <small>{r.pct > 0 ? '+' : '−'}{p1(Math.abs(r.pct))}</small>}</b></li>)}</ul>;
  const sub = (q: number) => step(q).reduce((a, x) => a + x.n, 0), x2 = (v: number) => '×' + (Math.round(v * 1000) / 1000), eff = effect(k, now);
  return <><header>{back && <button class="rl-back" aria-label="收起" onClick={back}><Ico id="close" /></button>}<i style={{ '--c': i.c.startsWith('#') ? i.c : `var(--${i.c})` }}><Ico id={i.icon} /></i><h2>{i.name}</h2><b style={M}>{total(l)}</b></header>
    <div class="scroll rl-sb"><p class="rl-how">{i.how}</p>{eff && <p class="rl-eff">{eff}</p>}
      {l.rows.length ? <><h3>这个数从哪来</h3><div class="rl-bar">{up.map((x, j) => <i key={j} style={{ flexGrow: x.r.v / sum, background: COLOR[x.r.kind] }} title={x.r.name} />)}</div>
        {c ? <>{step(1).length + step(2).length > 0 && <p class="rl-sum">{isMain(k) ? <>底子 <b>{text(k, sub(0), false)}</b> {x2(c.perm)}{step(2).length > 0 && ` ${x2(c.temp!)}`}</> : <>底子 <b>{text(k, sub(0), false)}</b> {x2(c.perm)}</>} ＝ <b>{total(l)}</b></p>}
          <h4>底子，直接相加<b>{text(k, sub(0), false)}</b></h4><Lines q={0} />
          {step(1).length > 0 && <><h4>{isMain(k) ? '常驻加成' : '加成'}，加起来再乘<b>{x2(c.perm)}</b></h4><Lines q={1} /></>}
          {step(2).length > 0 && <><h4>临时加成，最后再乘<b>{x2(c.temp!)}</b></h4><Lines q={2} /></>}</>
          : <>{l.rows.length > 1 && <p class="rl-sum">各项直接相加 ＝ <b>{total(l)}</b></p>}{[0, 1].map(q => <Lines key={q} q={q} />)}</>}
          {l.rows.length === 1 && (isMain(k) || k in INNATE) && <p class="rl-void">{isMain(k) ? '升级会涨；穿上装备、给灵阵放上灵兽、凑出共鸣涨得更快。' : '灵兽、共鸣、科技和料理都能往上加。'}</p>}</>
        : <p class="rl-void">眼下没有加成。灵兽幻化的形态与特性、共鸣、科技、料理都可能带来它。</p>}</div></>;
}
const whence = (r: Entry) => { const at = r.slot && `${SLOT_INFO[r.slot].name}位`, half = r.share !== undefined && r.share < 1 && `计入 ${r.share * 100}%`; return r.kind === 'beast' ? [at, `${r.inst!.lv} 级`, half].filter(Boolean).join(' · ') : r.kind === 'form' ? `${at} · ${beastName(r.inst!)}化形` : r.kind === 'trait' ? [`${beastName(r.inst!)}的特性`, half].filter(Boolean).join(' · ') : r.item ? `身上的${WEAR_NAME[wearOf(r.item)!.slot]}` : FROM[r.kind]; };
const Mark = ({ r }: { r: Entry }): ComponentChildren => r.kind === 'beast' ? <BeastPic sp={r.inst!.sp} shiny={r.inst!.shiny} size={38} /> : r.item ? <ItemIcon id={r.item} size={38} /> : <i class="rl-mk" style={{ '--c': COLOR[r.kind] }}>{r.kind === 'form' ? GLYPH[r.slot!] : r.kind === 'status' ? STATUS_SEAL[r.name as StatusId]?.[0] ?? '态' : MARK[r.kind]}</i>;

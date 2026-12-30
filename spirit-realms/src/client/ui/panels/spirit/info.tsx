import { FORMS, STEP } from '../../../../shared/data/forms';
import { ULT_BEASTS } from '../../../../shared/data/ult-beasts';
import { ULT_STYLES, styleOf } from '../../../../shared/data/ult-styles';
/** 灵兽资料的共用段落：四形态、灵纹、工种、牧养。灵兽囊与图鉴都用 */
import type { App } from '../../../app';
import { touch } from '../../local';
import { settings } from '../../../settings';
import { Rays, Dots, Burst, Keycap } from '../../kit';
import './grow.css';
import type { ComponentChildren } from 'preact';
import { useMemo, useLayoutEffect, useRef } from 'preact/hooks';
import type { ActiveSlot, FeedTag, RuneDef, SpeciesDef, StatMods, UltDef, WorkKind } from '../../../../shared/types';
import { getItem, getWorld, WORLDS } from '../../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO, WORK_INFO } from '../../../../shared/data/elements';
import { describeMod, describeStats } from '../../../../shared/morph/compile';
import { MORPH } from '../../../../shared/constants';
import { GAIT_NAME, paceText, rideOf, type RideGait } from '../../../../shared/ride';
import { Ico } from '../../icons';
import { cx, ElTag, GearPic, ItemIcon, ItemTip, tipProps } from '../../kit';
import { ElDot, n1, Seal } from './shell';
import { KIND } from './names';

export const FEED_NAME: Record<FeedTag, string> = { grass: '草料', meat: '肉食', fish: '鱼鲜', fruit: '瓜果', mineral: '矿石', spirit: '灵物' };
/** 签名不变则沿用上次的节点，长列表随数据刷新时免于重绘 */
export function Memo({ k, children }: { k: string; children: () => ComponentChildren }) { return useMemo(() => children(), [k]) as any; }

/** 四种幻化一行并列，展开后在下一行展示招式、生活效果与觉醒 */
export function FormRow({ d, slot, shiny, open, toggle, rank = 0, done, action }: { d: SpeciesDef; slot: ActiveSlot; shiny?: boolean; open: boolean; toggle: () => void; /** 觉醒阶位，0=不显示 */ rank?: number; /** 图鉴：是否亲身幻化过 */ done?: boolean; action?: ComponentChildren }) {
  const F = d.forms[slot], k = F.skill, own = d.signature === slot;
  const row = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const detail = row.current?.closest('.page-detail');
    if (open && row.current && detail) detail.scrollTop += row.current.getBoundingClientRect().top - detail.getBoundingClientRect().top - 8;
  }, [open]);
  return <div class={cx('i-form', open && 'open', done === false && 'raw')} style={{ '--c': ELEMENT_INFO[d.element].color }}>
    <button ref={row} class="hd" aria-label={SLOT_INFO[slot].name + "位 · " + F.name + " · " + k.name} aria-expanded={open} onClick={toggle}><span class="pic"><GearPic sp={d.id} slot={slot} shiny={shiny} size={60} /><Seal s={slot} size={20} /></span>
      {own && <i class="sr-native" title="本命之位，威力 +25%">命</i>}</button>
    {open && <div class="bd"><b>{F.name} · {KIND[F.kind] ?? F.kind} {own && "本命 +25%"} {done === undefined ? "" : done ? "已幻化" : "未幻化"}</b><p><ElDot el={k.element} size={20} /> {k.name} · {n1(k.cd)} 秒</p><dl class="d-use"><dt>战</dt><dd>{k.desc}</dd><dt class="life">生</dt><dd>{k.life}</dd></dl>
      <p class="d-stat">放在这一位：{describeStats(F.stats)}{F.passive && <>。{F.passive.desc}</>}</p>
      <div class="d-awk">{F.awaken.map((a, i) => <p key={i} class={rank >= i + 2 ? '' : 'mute'}><b>{['二阶', '三阶'][i]}</b>{a.desc}</p>)}</div>
      <p class="mute d-lore">{F.desc}</p>{action && <div class="ac">{action}</div>}</div>}
  </div>;
}
/** 灵纹一段：名、对幻技的作用、生活与纹柱上的作用 */
export function RuneCard({ r, el, tag, children }: { r: RuneDef; el: SpeciesDef['element']; tag?: string; children?: ComponentChildren }) {
  return <div class="i-rune" style={{ '--c': ELEMENT_INFO[el].color }}><h5><span>{r.name}</span>{tag && <em>{tag}</em>}{children}</h5><p>{r.desc}</p><p class="lf">{r.life}</p></div>;
}
export function Works({ d }: { d: SpeciesDef }) {
  const l = (Object.entries(d.work) as [WorkKind, number][]).sort((a, b) => b[1] - a[1]); if (!l.length) return <p class="mute">它不擅长任何活计。</p>;
  return <div class="i-work">{l.map(([k, n]) => <span key={k} {...tipProps(() => <div><h4>{WORK_INFO[k].name} {n} 级</h4>{WORK_INFO[k].desc}</div>)}><b>{WORK_INFO[k].name}</b><i>{[1, 2, 3, 4, 5].map(i => <u key={i} class={i <= n ? 'on' : ''} />)}</i></span>)}</div>;
}
/** 变身时它给的好处：属性按 MORPH.share 折好；修饰只落在它自己那一位，兵位那份另减半沾给普攻 */
export function UltGain({ u, slot }: { u: UltDef; slot?: ActiveSlot }) {
  const s = Object.fromEntries(Object.entries(u.stats).map(([k, v]) => [k, Math.round(v! * MORPH.share * 1e4) / 1e4])) as StatMods, own = slot ? `「${SLOT_INFO[slot].name}」位` : '它自己那一位';
  return <ul class="d-mods">{describeStats(s) && <li>{describeStats(s)}</li>}{!!u.mods?.length && <li>{own}的幻技：{u.mods.map(describeMod).join('，')}{slot === 'weapon' && '；左键也沾一半'}</li>}</ul>;
}
/** 六种走法各自的长处 */
export const GAIT: Record<RideGait, string> = { run: '四蹄奔行，陆上最快的一类。', hop: '一蹦一蹦地走，跳得最高，翻坎爬坡省力。', float: '悬着走，不怕水，也能滑翔。', fly: '贴地低飞，陆上最快的一类，不怕水，还能滑翔。', swim: '陆上慢些，下了水谁也追不上。', heavy: '块头大，步子慢些，照样比自己跑得快。' };
export function RideFacts({ sp }: { sp: string }) {
  const r = rideOf(sp), x = paceText, up = r.jump > 1.02, l: [string, string, string, boolean][] = [['speed', '陆上', x(r.speed), r.speed > 1], ['drop', r.hover ? '掠水' : '水里', x(r.water), r.water > 1], ['up', '起跳', up ? `高 ${Math.round((r.jump - 1) * 100)}%` : '和平时一样', up], ['wind', '滑翔', r.glide ? !touch.value ? '跳起后按住空格' : settings.swipe.value ? '往上滑住不放' : '跳起后按住跃起键' : '不能', r.glide]];
  return <div class="d-ride">{l.map(([icon, n, v, on]) => <div key={n} class={cx(on && 'on')}><Ico id={icon} /><span>{n}</span><b>{v}</b></div>)}</div>;
}
/** 灵兽囊与图鉴：变身时怎样、骑上去怎样 */
export function FormNote({ sp, slot }: { sp: string; slot: ActiveSlot }) {
  const f = FORMS[sp]; if (!f) return null;
  const [attack, jump, dodge] = STEP[f.form], shape = { wings: '翼', boots: '靴', wheel: '轮', board: '板' }[f.form];
  return <p class="gold">{slot === 'wing' ? `遁 · ${shape}，至多 ${f.wing} 秒。跳接${jump}、闪接${dodge}，各耗一秒，攻击化为${attack}。`
    : slot === 'armor' ? `${f.kind === 'attack' ? '攻击甲' : '持续甲'} · ${f.trait} ${f.armor} 秒，${f.kind === 'attack' ? '收招后两秒内可接攻击、跳跃或闪避' : '攻击消耗余力反震，跳闪不耗时'}。`
    : '施放后两秒内可接攻击、跳跃或闪避。'}</p>;
}
export function ArtCard({ sp }: { sp: string }) {
  const u = ULT_STYLES[styleOf(sp)], b = ULT_BEASTS[sp];
  return <div class="art-card"><strong>{'★'.repeat(u.star)} {u.name}</strong><small>甲位 · 变身绝技</small><p>{u.line}</p>{b && <p><strong>{b.motif}</strong> · {b.change}</p>}</div>;
}
export const UltCard = ({ d }: { d: SpeciesDef }) => <div class="d-morph"><FormNote sp={d.id} slot="wing" /><FormNote sp={d.id} slot="armor" /><ArtCard sp={d.id} /><h4>{d.ult.name}</h4><p>{d.ult.desc}</p><p class="mute">由它领头时先放这一下。放在主位上，变身那 {MORPH.sec} 秒还让你：</p><UltGain u={d.ult} /></div>;
export const RideCard = ({ d }: { d: SpeciesDef }) => <><p>走法「{GAIT_NAME[rideOf(d.id).gait]}」。{GAIT[rideOf(d.id).gait]}</p><RideFacts sp={d.id} /></>;
/** 牧养：产物与口味 */
export function Pasture({ d }: { d: SpeciesDef }) {
  const p = getItem(d.ranch.product); return <div class="i-past">{p && <span class="it" {...tipProps(() => <ItemTip id={p.id} />)}><ItemIcon id={p.id} size={30} /><span>放养每 {Math.round(d.ranch.every / 6) / 10} 分钟产出<b>{p.name}</b></span></span>}
    <span class="it">{d.ranch.likes.map(x => <span key={x} {...tipProps(() => <ItemTip id={x} />)}><ItemIcon id={x} size={30} /></span>)}<span>最爱<b>{d.ranch.likes.map(x => getItem(x)?.name).filter(Boolean).join('、')}</b>，也吃{d.ranch.feed.map(t => FEED_NAME[t]).join('、')}</span></span></div>;
}
const NEAR: Record<string, string> = { water: '水边', forest: '林间', high: '高处', any: '' }, TIME: Record<string, string> = { day: '白昼', night: '夜里' };
/** 出没之处，按出现机会从多到少 */
export function haunts(d: SpeciesDef): { world: string; name: string; text: string }[] {
  const out: { world: string; name: string; text: string; w: number }[] = [];
  for (const w of WORLDS) { if (w.boss?.sp === d.id) { out.push({ world: w.id, name: w.name, text: `${w.name}之主，约 ${w.boss.lv} 级`, w: 99 }); continue; } for (const s of w.spawns) if (s.sp === d.id) { const at = `${s.time ? TIME[s.time] : ''}${s.near ? NEAR[s.near] : ''}`; out.push({ world: w.id, name: w.name, text: `${w.name}${at ? ' · ' + at : ''}${s.w < 1.5 ? '，极少见' : s.w < 4 ? '，少见' : ''}`, w: s.w }); } }
  if (!out.length) { const w = getWorld(d.world); if (w) out.push({ world: w.id, name: w.name, text: `只在秘境「${w.name}」中出没`, w: 1 }); }
  return out.sort((a, b) => b.w - a.w);
}
export const slotName = (s: ActiveSlot) => SLOT_INFO[s].name + '位';
export const Els = ({ d }: { d: SpeciesDef }) => <><ElTag el={d.element} />{d.element2 && <ElTag el={d.element2} />}</>;

/** 养成页的主图。手机把爆花和标题并排，余下空间留给详情。 */
export function Hero({ art, title, badge, children }: { art: ComponentChildren; title: ComponentChildren; badge?: ComponentChildren; children?: ComponentChildren }) {
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { head.current?.closest('.page-detail')?.scrollTo(0, 0); }, []);
  return <div class="sr-hero" ref={head}><div class="sr-art"><Rays /><Dots /><Burst color="white" />{art}</div>
    <div class="grow"><div class="sr-name"><h2>{title}</h2>{badge}</div>{children}</div></div>;
}
export const elPaint: Record<SpeciesDef['element'], string> = { wood: '#81e85b', fire: '#ff7566', ice: '#88e5ff', water: '#41baff', wind: '#22dba0', shadow: '#aa83ff', rock: '#ffb351', light: '#ffdc20', thunder: '#ba91ff' };
export function SpiritNav({ app, page }: { app: App; page: 'array' | 'beasts' | 'codex' }) {
  return <nav class="sr-nav">{([['array', '灵阵', 'K'], ['beasts', '灵兽', 'O'], ['codex', '图鉴', 'L']] as const).map(([id, n, k]) =>
    <button key={id} class={cx('f-nav', id === page && 'act')} aria-current={id === page ? 'page' : undefined} onClick={() => { if (id !== page) app.ui.open(id); }}>{n}{id !== page && !touch.value && <Keycap k={k} />}</button>)}</nav>;
}

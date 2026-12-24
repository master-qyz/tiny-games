/** 图鉴 · 灵兽：按界域分卷。未见=剪影与线索，已见=习性与结契之法，已结契=盖印 */
import { useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { ActiveSlot, Element, SpeciesDef } from '../../../../shared/types';
import { ACTIVE_SLOTS, ELEMENTS } from '../../../../shared/types';
import { getItem, REALMS, RESONANCES, WORLDS } from '../../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO } from '../../../../shared/data/elements';
import { MILESTONES } from '../../../../shared/constants';
import { SPECIAL_BREEDS } from '../../../../shared/breeding';
import { BeastPic, cx, FamTag, ItemIcon, ItemTip, rColor, RarTag, tipProps } from '../../kit';
import { GLYPH } from './calc';
import { ALL, chosen, focus, hasEl, Owned, pageOpen, Spread, type Codex } from './codex-core';
import { Els, FormRow, haunts, Memo, Pasture, RuneCard, Works } from './info';
import { BeastStage } from './stage';
import { Head, Seal } from './shell';

type Show = '' | 'none' | 'seen' | 'caught' | 'form';
const el = signal<Element | ''>(''), show = signal<Show>('');
const SHOW: [Show, string][] = [['', '全部'], ['caught', '已结契'], ['seen', '见过'], ['none', '未见'], ['form', '幻化未全']];
const BOOKS = [...WORLDS, ...REALMS].map(w => ({ w, l: ALL.filter(d => d.world === w.id).sort((a, b) => a.no - b.no) })).filter(x => x.l.length);
export function SpeciesBook({ c }: { c: Codex }) {
  const s = chosen.species, cur = ALL.find(d => d.id === s.value) ?? ALL.find(d => c.caught(d.id)) ?? ALL[0], open = c.app.store.progress.value.worlds as string[];
  const fit = (d: SpeciesDef) => (!el.value || hasEl(d, el.value) && c.seen(d.id)) && (!show.value || (show.value === 'none' ? !c.seen(d.id) : show.value === 'seen' ? c.seen(d.id) && !c.caught(d.id) : show.value === 'caught' ? c.caught(d.id) : c.caught(d.id) && c.forms(d.id).length < 4));
  const books = BOOKS.map(b => ({ ...b, f: b.l.filter(fit) })).filter(b => b.f.length), pick = (id: string) => { s.value = id; pageOpen.value = true; c.app.audio.ui('click'); };
  return <Spread c={c} k={cur.id} main={<><Miles n={c.sum.species[0]} />
    <div class="c-bar"><div class="f-els" role="group" aria-label="元素">{ELEMENTS.map(e => <button key={e} class={cx('f-el', el.value === e && 'act')} style={{ '--c': ELEMENT_INFO[e].color, '--d': ELEMENT_INFO[e].dark }} aria-pressed={el.value === e} title={ELEMENT_INFO[e].name} onClick={() => { el.value = el.value === e ? '' : e; }}>{ELEMENT_INFO[e].name}</button>)}</div><div class="c-show">{SHOW.map(([k, n]) => <button key={k} class={cx('f-lnk', show.value === k && 'act')} onClick={() => { show.value = k; }}>{n}</button>)}</div></div>
    <div class="c-books scroll">{books.map(({ w, l, f }) => { const got = l.filter(d => c.caught(d.id)).length, realm = 'realm' in w; return <section key={w.id}><h4><b>{w.name}</b><span>{realm ? '秘境独有' : open.includes(w.id) ? `${w.lv[0]} 至 ${w.lv[1]} 级` : '尚未踏足'}</span><em class={got === l.length ? 'gold' : ''}>{got} / {l.length}</em></h4>
      <div class="c-grid">{f.map(d => <SpCard key={d.id} c={c} d={d} on={cur.id === d.id && !c.narrow} pick={pick} />)}</div></section>; })}{!books.length && <p class="mute c-nil">没有合乎条件的灵兽。</p>}</div></>}
    side={<Page c={c} d={cur} />} />;
}
function SpCard({ c, d, on, pick }: { c: Codex; d: SpeciesDef; on: boolean; pick: (id: string) => void }) {
  const seen = c.seen(d.id), got = c.caught(d.id), F = c.forms(d.id);
  return <Memo k={[d.id, seen, got, F.join(), on].join('|')}>{() => <button class={cx('b-card c-card', on && 'act', !seen && 'un', seen && !got && 'half')} style={{ '--c': seen ? rColor(d.rarity) : 'var(--line)' }} onClick={() => pick(d.id)} aria-label={seen ? d.name : `第 ${d.no} 号，尚未得见`}>
    <span class="pic"><BeastPic sp={d.id} size={88} dim={!seen} />{got && <Seal t="契" size={20} />}<span class="lv">{d.no}</span></span><b>{seen ? d.name : '？？？'}</b><small class="fm">{ACTIVE_SLOTS.map(s => <i key={s} class={F.includes(s) ? 'on' : ''}>{GLYPH[s]}</i>)}</small></button>}</Memo>;
}
/** 结契里程碑 */
function Miles({ n }: { n: number }) {
  const next = MILESTONES.find(m => m.n > n), max = MILESTONES[MILESTONES.length - 1].n;
  return <div class="c-mile"><div class="tx"><span>已与 <b>{n}</b> 种灵兽结契</span><span class="mute">{next ? <>再结 <b>{next.n - n}</b> 种可得　悟性 +{next.insight}　灵玉 +{next.jade}</> : '万灵齐聚，图鉴已全'}</span></div>
    <div class="rail"><i style={{ transform: `scaleX(${Math.min(1, n / max)})` }} />{MILESTONES.map(m => <u key={m.n} class={n >= m.n ? 'on' : ''} style={{ left: `${m.n / max * 100}%` }} {...tipProps(() => <div><h4>结契 {m.n} 种</h4>悟性 +{m.insight}　灵玉 +{m.jade}{n >= m.n && <div class="good">已领取</div>}</div>)}><b>{m.n}</b></u>)}</div></div>;
}
/** 未见之兽的出没线索 */
const clue = (a: ReturnType<typeof haunts>[number]) => { if (a.text.startsWith('只在')) return a.text + '。'; if (a.text.includes('之主')) return `它盘踞在${a.name}深处，是那一界之主。`; const [at, few] = a.text.split('，'); return `有人在${at.replace(' · ', '的')}见过它的影子${few === '极少见' ? '，不过一年也未必有一回' : few ? '，只是不常露面' : ''}。`; };
const TEMPER = { timid: '胆小，受惊便逃', neutral: '不惹它便相安无事', aggressive: '好斗，见人便扑', territorial: '护地，靠近它的地盘会被驱赶' };
function Page({ c, d }: { c: Codex; d: SpeciesDef }) {
  const seen = c.seen(d.id), got = c.caught(d.id), F = c.forms(d.id), l = c.own.get(d.id) ?? [], [open, setOpen] = useState<ActiveSlot | ''>(''), at = haunts(d), breed = SPECIAL_BREEDS.find(b => b.into === d.id), info = ELEMENT_INFO[d.element], bonds = RESONANCES.filter(r => r.need.species?.includes(d.id));
  return <div class="c-page d-body" style={{ '--c': info.color }}>
    <div class="c-hero"><BeastStage sp={d.id} shade={!seen} class="fill" /><div class="b-name"><h2>{seen ? d.name : '？？？'}</h2><p>第 {d.no} 号{seen && <>　{d.title}</>}</p>{seen && <div class="tags"><Els d={d} /><FamTag f={d.family} /><RarTag r={d.rarity} /></div>}</div>{got && <span class="c-stamp">已结契</span>}</div>
    {!seen ? <><Head>线索</Head><ul class="c-clue">
      <li>身上缠着<b style={{ color: info.color }}>{info.name}</b>属的灵气，像是{FAMILY_INFO[d.family].name}一类。</li>
      {at.slice(0, 2).map(a => <li key={a.world}>{clue(a)}</li>)}
      {breed && <li>古书上还有一句：“{breed.hint}”</li>}</ul><p class="mute">亲眼见到它，这一页便会显出真容。</p></> : <>
      <p class="d-lore">{d.desc}</p>
      {l.length > 0 && <><Head right={`${l.length} 只`}>囊中</Head><Owned c={c} l={l} none="" /></>}
      <Head>{got ? '出没' : '如何结契'}</Head><div class="c-how">{!got && <p>{d.capture.hint}</p>}<p class="mute">{at.map(a => a.text).join('；')}。{d.boss ? '' : TEMPER[d.temper] + '。'}</p>{breed && <p class="mute">繁育时偶有所得：“{breed.hint}”</p>}</div>
      <Head right={`亲历 ${F.length} / 4`}>四种幻化</Head><div class="i-forms">{ACTIVE_SLOTS.map(s => <FormRow key={s} d={d} slot={s} open={open === s} toggle={() => setOpen(open === s ? '' : s)} done={F.includes(s)} />)}</div>
      <Head>灵纹</Head><RuneCard r={d.rune} el={d.element} ><button class="f-lnk" onClick={() => focus('rune', d.id)}>详解</button></RuneCard>
      <Head>营生</Head><Works d={d} />{!d.boss && <Pasture d={d} />}
      {bonds.length > 0 && <><Head>羁绊</Head><div class="c-links">{bonds.map(r => { const k = c.res.has(r.id); return <button key={r.id} onClick={() => focus('bond', r.id)}><span class="f-pair">{r.need.species!.map(x => <BeastPic key={x} sp={x} size={30} dim={!c.seen(x)} />)}</span><b>{r.name}</b>{!k && <small>未唤醒</small>}</button>; })}</div></>}
      <Head>遗落</Head><div class="c-drops">{d.drops.map(q => { const it = getItem(q.item); return it && <span key={q.item} {...tipProps(() => <ItemTip id={q.item} />)}><ItemIcon id={q.item} size={32} /><span>{it.name}<small>{q.n[0] === q.n[1] ? `×${q.n[0]}` : `×${q.n[0]}~${q.n[1]}`}{q.chance < 1 ? `　${Math.round(q.chance * 100)}%` : ''}</small></span></span>; })}</div></>}
  </div>;
}

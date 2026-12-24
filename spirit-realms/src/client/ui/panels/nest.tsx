/** 育灵巢：择双亲、推演子代、守候破壳 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { BeastInst, Talents } from '../../../shared/types';
import { getSpecies, getTrait } from '../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO } from '../../../shared/data/elements';
import { BREED_LV, BREED_MOOD, breedBlock, hatchTime, shinyOdds, SPECIAL_BREEDS, specialOf } from '../../../shared/breeding';
import { BeastPic, beastName, Btn, cx, Panel, promptAsk, rColor, tipProps } from '../kit';
import { Ico } from '../icons';
import { mmss } from '../local';
import { BeastList, dur, Empty, Over, type P, sexMark, TraitTags, useBeast, useEnt, useSince } from './live/core';

interface Egg { sp: string; left: number; total: number; shiny?: boolean }
const TAL: [keyof Talents, string][] = [['hp', '生命'], ['atk', '攻击'], ['def', '防御'], ['spi', '灵力']], pc = (v: number) => `${Math.round(v * 100)}%`;
/** 灵蛋：以子代元素着色，进度越深裂纹越多 */
export function EggArt({ sp, k = 0, size = 170, unknown }: { sp?: string; k?: number; size?: number; unknown?: boolean }) {
  const s = getSpecies(sp ?? ''), e = s ? ELEMENT_INFO[s.element] : { color: '#8fae9f', soft: '#e8f2ea', dark: '#2c4a42' }, u = 'eg' + (sp ?? 'x'), c = Math.floor(k * 5);
  return <svg class={cx('egg', k >= 1 && 'ready')} width={size} height={size * 1.16} viewBox="0 0 100 116" aria-hidden="true"><defs><radialGradient id={u} cx=".38" cy=".3" r=".85"><stop offset="0" stop-color={e.soft} /><stop offset=".55" stop-color={e.color} /><stop offset="1" stop-color={e.dark} /></radialGradient><clipPath id={u + 'c'}><path d="M50 8C68 8 84 40 84 66C84 88 70 104 50 104C30 104 16 88 16 66C16 40 32 8 50 8Z" /></clipPath></defs>
    <ellipse cx="50" cy="104" rx="40" ry="9" fill="#3a2a18" /><path d="M6 98Q28 114 50 112T94 98Q84 118 50 118T6 98Z" fill="#8a6238" /><path d="M8 99Q22 106 34 104M66 105Q80 106 92 99M20 108L40 100M60 101L82 109M28 113L52 104" stroke="#c89a58" stroke-width="2.4" fill="none" stroke-linecap="round" />
    <g class="body"><path d="M50 8C68 8 84 40 84 66C84 88 70 104 50 104C30 104 16 88 16 66C16 40 32 8 50 8Z" fill={`url(#${u})`} /><g clip-path={`url(#${u}c)`} fill="none" stroke={e.soft} stroke-opacity=".5" stroke-width="2.6"><path d="M10 74Q26 62 42 74T74 74T106 74M10 84Q26 72 42 84T74 84T106 84" /><circle cx="50" cy="42" r="9" /><circle cx="50" cy="42" r="3.500" fill={e.soft} /></g>
      <ellipse cx="37" cy="32" rx="6" ry="11" fill="#fff" opacity=".45" transform="rotate(18 37 32)" />{['M50 8L46 22L54 30L48 40', 'M84 60L72 58L66 66', 'M16 62L28 58L34 66L30 74', 'M48 40L58 46L54 56', 'M66 66L58 72L62 82'].slice(0, c).map(d => <path key={d} d={d} fill="none" stroke={e.dark} stroke-width="2" stroke-linejoin="round" />)}</g>
    {unknown && <text x="50" y="80" text-anchor="middle" font-size="26" fill="#fff" opacity=".8" font-family="var(--title)">?</text>}</svg>;
}
function Parent({ b, side, on, open }: { b?: BeastInst; side: string; on: boolean; open: () => void }) { return <button class={cx('parent', on && 'act', !b && 'vac')} onClick={open}>{b ? <><BeastPic sp={b.sp} shiny={b.shiny} size={84} /><b>{beastName(b)} {sexMark(b)}</b><em>{b.lv} 级 · 心情 {Math.round(b.mood)}</em></> : <><span class="q"><Ico id="plus" size={26} /></span><b>{side}</b><em>点此选择</em></>}</button>; }

/** 破壳贺卡：新生灵兽的资质、特性与灵纹 */
function Born({ app, b, again }: { app: App; b: BeastInst; again: () => void }) {
  const s = getSpecies(b.sp)!, r2 = b.rune2 ? getSpecies(b.rune2) : undefined; return <div class="hatch born">
    <div class="halo" style={{ '--c': ELEMENT_INFO[s.element].color } as any}><BeastPic sp={b.sp} shiny={b.shiny} size={128} /></div><h3 class={b.shiny ? 'gold' : ''}>{beastName(b)} {sexMark(b)}</h3>
    <p class="mute">{b.shiny ? '异色 · ' : ''}{ELEMENT_INFO[s.element].name}系{FAMILY_INFO[s.family].name} · 第 {b.gen} 代</p>
    <div class="four">{TAL.map(([t, n]) => <span key={t}><b>{Math.round(b.tal[t])}</b><em>{n}</em><i><u style={{ height: `${b.tal[t]}%` }} /></i></span>)}</div>
    {(b.traits.length > 0 || b.mut) && <TraitTags b={b} />}<p>身负灵纹「{s.rune.name}」{r2 && <>，并承袭了「<b class="gold">{r2.rune.name}</b>」</>}。</p>
    <div class="acts"><Btn onClick={() => promptAsk('给它取个名字', b.nick ?? '', v => app.send({ c: 'beast', op: 'rename', uid: b.uid, arg: v }))}>取名</Btn><Btn onClick={again}>再育一枚</Btn><Btn kind="pri" onClick={() => app.ui.open('array')}>编入灵阵</Btn></div></div>;
}

export function NestPanel({ app, id, close }: P) {
  const v = useEnt(app, id), d = (v?.data ?? {}) as { a?: string; b?: string; by?: string; egg?: Egg }, [ua, setA] = useState<string | undefined>(), [ub, setB] = useState<string | undefined>(), [slot, setSlot] = useState<'a' | 'b'>('a'), a = useBeast(app, ua), b = useBeast(app, ub), el = useSince(d.egg);
  // 破壳时记下已有的灵兽，名册里多出来的那只便是新生儿
  const had = useRef<Set<string> | null>(null), [bornId, setBorn] = useState<string | undefined>(), born = useBeast(app, bornId), herd = app.store.beasts.value; useEffect(() => { const x = had.current && herd.find(q => !had.current!.has(q.uid)); if (x) { had.current = null; setBorn(x.uid); setA(undefined); setB(undefined); setSlot('a'); } }, [herd]);
  if (!v) return <Panel title="育灵巢" class="ec" width={560} onClose={close}><Empty icon="beasts" title="育灵巢已不在此处" /></Panel>;
  if (d.egg) {
    const g = d.egg, left = Math.max(0, g.left - el), k = 1 - left / g.total, s = getSpecies(g.sp), mine = d.by === app.store.profile.value?.name, ok = g.left <= 0; return <><Panel title="育灵巢" class="ec p-nest" width={560} onClose={close}><div class="hatch"><EggArt sp={g.sp} k={ok ? 1 : k} /><h3 class={g.shiny ? 'gold' : ''}>{s?.name}的灵蛋{g.shiny ? '，泛着异色' : ''}</h3>
      <p class="mute">{getSpecies(d.a ?? '')?.name} 与 {getSpecies(d.b ?? '')?.name} 所诞{d.by && !mine ? `，主人是${d.by}` : ''}</p><div class="bar"><i style={{ transform: `scaleX(${ok ? 1 : k})` }} /></div><p>{ok ? '蛋壳轻轻晃动，里面有了动静。' : `还需 ${mmss(left)}`}</p>
      {!ok && <p class="hint">怕冷的小家伙喜欢暖和：旁边点一座暖炉、驻一根焙火灵枢柱，或用焰系幻技烘一烘，都能让它早些出来。</p>}<Btn kind="pri" class="wide" disabled={!ok || !mine} onClick={() => { had.current = new Set(herd.map(q => q.uid)); app.send({ c: 'hatch', bld: v.id }); app.audio.ui('ok'); }}>{!mine ? '等主人来孵化' : ok ? '迎它破壳' : '孵化中'}</Btn></div></Panel><Over /></>;
  }
  if (born) return <><Panel title="育灵巢" class="ec p-nest" width={560} onClose={close} sub="破壳而出"><Born app={app} b={born} again={() => setBorn(undefined)} /></Panel><Over /></>;
  const sx = a && b && specialOf(a.sp, b.sp), child = sx && getSpecies(sx.into), why = a && b ? breedBlock(a, b) : null, other = slot === 'a' ? b : a, set = (x: BeastInst) => { if (slot === 'a') { setA(x.uid); if (!b) setSlot('b'); } else { setB(x.uid); if (!a) setSlot('a'); } };
  const block = (x: BeastInst): string | null => (x.wound ?? 0) > 0 ? '灵伤' : x.uid === other?.uid ? '已选' : x.lv < BREED_LV ? `未满 ${BREED_LV} 级` : x.mood <= BREED_MOOD ? '心情不佳' : other ? breedBlock(x, other) && (x.sex === other.sex ? '同性' : '不相投') : null;
  const fit = (x: BeastInst) => (other && specialOf(x.sp, other.sp) ? 1e4 : 0) + (x.tal.hp + x.tal.atk + x.tal.def + x.tal.spi) + x.lv;
  const kids: { sp: string; p: number; sp2?: boolean }[] = !a || !b ? [] : [...(sx && child ? [{ sp: sx.into, p: sx.chance, sp2: true }] : []), ...(a.sp === b.sp ? [{ sp: a.sp, p: 1 - (sx?.chance ?? 0) }] : [{ sp: a.sp, p: (1 - (sx?.chance ?? 0)) / 2 }, { sp: b.sp, p: (1 - (sx?.chance ?? 0)) / 2 }])], traits = a && b ? [...new Set([...a.traits, ...b.traits])].flatMap(t => { const q = getTrait(t); return q ? [{ q, p: a.traits.includes(t) && b.traits.includes(t) ? .85 : .5 }] : []; }) : [], runes = a && b ? [...new Set([a.sp, b.sp, a.rune2, b.rune2])].flatMap(x => x ? getSpecies(x) ?? [] : []) : [];
  const hints = other ? SPECIAL_BREEDS.filter(r => r.a === other.sp || r.b === other.sp) : [], known = app.store.codex.value.species;
  return <><Panel title="育灵巢" class="ec p-nest" width={1040} onClose={close} bodyClass="split">
    <div class="main"><div class="pair"><Parent b={a} side="其一" on={slot === 'a'} open={() => setSlot('a')} /><div class="mid"><EggArt sp={kids.length === 1 ? kids[0].sp : undefined} size={104} unknown={kids.length !== 1} />{a && b && !why && <em>{dur(hatchTime(kids.length > 1 && !sx ? (getSpecies(a.sp)!.rarity > getSpecies(b.sp)!.rarity ? a.sp : b.sp) : a.sp))} 破壳</em>}</div><Parent b={b} side="其二" on={slot === 'b'} open={() => setSlot('b')} /></div>
      {why ? <p class="note bad">{why}</p> : a && b ? <div class="forecast">
        <section><h4 class="sub">子代</h4><div class="kids">{kids.map(c => { const seen = !c.sp2 || known[c.sp]?.caught; return <span key={c.sp} class={cx(c.sp2 && 'sp')}><BeastPic sp={c.sp} size={52} dim={!seen} /><b>{seen ? getSpecies(c.sp)?.name : '未知灵兽'}</b><em>{pc(c.p)}</em></span>; })}</div>{sx && <p class="lore">{sx.hint}</p>}<p class="mute">异色 {pc(shinyOdds(a, b))} · 第 {Math.max(a.gen, b.gen) + 1} 代</p></section>
        <section><h4 class="sub">资质</h4>{TAL.map(([t, n]) => { const hi = Math.max(a.tal[t], b.tal[t]), lo = Math.min(a.tal[t], b.tal[t]), top = Math.min(100, hi + 16); return <div class="talr" key={t}><span>{n}</span><div class="rng"><i class="mx" style={{ left: `${Math.max(0, lo - 4)}%`, width: `${top - Math.max(0, lo - 4)}%` }} /><i style={{ left: `${Math.max(0, hi - 4)}%`, width: `${Math.min(100, hi + 6) - Math.max(0, hi - 4)}%` }} /></div><b>{Math.max(0, hi - 4)}–{Math.min(100, hi + 6)}</b></div>; })}<p class="mute">六成随较高一方；偶有突破，至多再高十六。</p></section>
        <section><h4 class="sub">特性 <small>至多三条</small></h4><div class="row wrap">{traits.map(({ q, p }) => <span key={q.id} class="tag tr" style={{ color: rColor(q.rarity) }} {...tipProps(() => <><h4>{q.name}</h4>{q.desc}</>)}>{q.name} {pc(p)}</span>)}{!traits.length && <span class="mute">双亲皆无特性，仍有机会自悟一条。</span>}</div></section>
        <section><h4 class="sub">传承灵纹 <small>六成带有其一</small></h4><div class="row wrap">{runes.map(r => <span key={r.id} class="tag tr" style={{ color: ELEMENT_INFO[r.element].soft }} {...tipProps(() => <><h4>{r.rune.name}（{r.name}）</h4>{r.rune.desc}</>)}>{r.rune.name}</span>)}</div></section>
      </div> : <div class="tips"><p>一雌一雄，同家族或同元素即可相投；双方须满 {BREED_LV} 级、心情高于 {BREED_MOOD}。</p><p>子代会承袭双亲的资质与特性，还可能身负两条灵纹。繁育之后双亲会疲惫，记得喂点爱吃的。</p>{other && hints.length > 0 && <p class="lore">古籍残页提到{beastName(other)}：{hints[0].hint}</p>}{other && <p class="mute">{beastName(other)}属{FAMILY_INFO[getSpecies(other.sp)!.family].name}，{ELEMENT_INFO[getSpecies(other.sp)!.element].name}系。</p>}</div>}
      <div class="acts"><Btn kind="pri" class="wide" disabled={!a || !b || !!why} onClick={() => { app.send({ c: 'breed', bld: v.id, a: a!.uid, b: b!.uid }); app.audio.ui('ok'); }}>{a && b ? why ? '无法结合' : '结为双亲' : '先选好双亲'}</Btn></div></div>
    <div class="ctrl scroll"><p class="hint">为「{slot === 'a' ? '其一' : '其二'}」挑选</p><BeastList app={app} sel={slot === 'a' ? ua : ub} pick={set} block={block} rank={fit} note={x => <span class="tals">{TAL.map(([t, n]) => <i key={t} title={n} style={{ height: `${6 + x.tal[t] * .22}px`, opacity: .45 + x.tal[t] / 180 }} />)}<em>{Math.round((x.tal.hp + x.tal.atk + x.tal.def + x.tal.spi) / 4)}</em></span>} /></div>
  </Panel><Over /></>;
}

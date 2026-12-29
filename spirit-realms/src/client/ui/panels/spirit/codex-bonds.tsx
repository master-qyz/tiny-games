/** 图鉴 · 共鸣：羁绊（指名的灵兽同阵）/ 元素共鸣 / 家族共鸣 */
import { signal } from '@preact/signals';
import type { Element, Family, ResonanceDef, SpeciesDef } from '../../../../shared/types';
import { ELEMENTS, FAMILIES } from '../../../../shared/types';
import { getSpecies, RESONANCES } from '../../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO } from '../../../../shared/data/elements';
import { SideTab, BeastPic, Btn, cx, ElTag } from '../../kit';
import { bondSub, chosen, hasEl, Owned, lifeSkill, SpChip, Spread, type Codex } from './codex-core';
import { Hero, elPaint } from './info';
import { Ico } from '../../icons';
import { unfit } from './calc';
import { resMark } from './foot';
import { Head, n1 } from './shell';

type Sub = 'bond' | 'element' | 'family';
const sub = bondSub, only = signal(false);
const NAME: Record<Sub, string> = { bond: '羁绊', element: '元素共鸣', family: '家族共鸣' };
const OF = (k: Sub) => RESONANCES.filter(r => r.kind === k);
/** 羁绊的进展：已唤醒 / 囊中齐备 / 还差几位 */
const state = (c: Codex, r: ResonanceDef) => { const l = r.need.species!, own = l.filter(s => c.own.has(s)).length; return { got: c.res.has(r.id), ready: own === l.length, miss: l.length - own, rate: own / l.length }; };
export function BondBook({ c }: { c: Codex }) {
  const bonds = OF('bond').map(r => ({ r, s: state(c, r) })), ready = bonds.filter(b => !b.s.got && b.s.ready).length, sel = RESONANCES.find(r => r.id === chosen.bond.value), k = sub.value;
  const list = bonds.filter(b => !only.value || (b.s.ready && !b.s.got)).sort((a, b) => +b.s.got - +a.s.got || +b.s.ready - +a.s.ready || b.s.rate - a.s.rate), pool = k === 'bond' ? list.map(b => b.r) : OF(k), cur = sel && sel.kind === k ? sel : pool.find(r => c.res.has(r.id)) ?? pool[0] ?? OF('bond')[0];
  const pick = (id: string) => { chosen.bond.value = id; c.app.audio.ui('click'); }, team = lineup(c);
  const free = c.beasts.filter(b => {
    const d = getSpecies(b.sp), { species, element, family } = cur.need;
    return !unfit(b) && d && (species ? species.includes(b.sp) : element ? hasEl(d, element) : family ? d.family === family : true);
  });
  const readyToArrange = cur.kind === 'bond' ? state(c, cur).ready : c.beasts.filter(b => {
    const d = getSpecies(b.sp); return !!d && (cur.need.element ? hasEl(d, cur.need.element) : cur.need.family ? d.family === cur.need.family : true);
  }).length >= (cur.need.count ?? 2);
  const go = () => c.app.ui.open('array', { focus: { name: cur.name, uids: free.map(b => b.uid) } });
  return <Spread c={c} foot={readyToArrange && !c.app.store.realm.value && <Btn kind="pri" onClick={go}>去灵阵编排</Btn>} k={cur.id} left={(Object.keys(NAME) as Sub[]).map(x => <SideTab key={x} active={k === x} onClick={() => { sub.value = x; }}>{NAME[x]} <small>{OF(x).filter(r => c.res.has(r.id)).length}/{OF(x).length}</small></SideTab>)} main={<div class="c-bond"><div class="c-bar">{k === 'bond' && (ready > 0 || only.value) && <button class={cx('f-lnk', 'act')} onClick={() => { only.value = !only.value; }}>{only.value ? '看全部' : `${ready} 组现在就能唤醒`}</button>}</div>
    {k === 'bond' ? <div class="c-bonds scroll">{list.map(({ r, s }) => <button key={r.id} class={cx('c-bcard', s.got ? 'got' : s.ready ? 'rdy' : 'un', cur === r && 'act')} onClick={() => pick(r.id)}><span class="f-pair">{r.need.species!.map(x => <BeastPic key={x} sp={x} size={r.need.species!.length > 2 ? 40 : 48} dim={!c.seen(x)} />)}</span><span class="tx"><b>{r.name}</b><small>{s.got ? r.combo ? `合体技　${r.combo.name}` : '常驻加成' : s.ready ? '囊中齐备，可唤醒' : `差 ${s.miss} 位${r.combo ? ' · 合体技' : ''}`}</small></span></button>)}{!list.length && <p class="mute c-nil">眼下没有能立刻唤醒的羁绊。</p>}</div>
      : <div class="c-tiers scroll">{(k === 'element' ? ELEMENTS : FAMILIES).map(g => { const l = OF(k).filter(r => (k === 'element' ? r.need.element : r.need.family) === g), col = k === 'element' ? ELEMENT_INFO[g as Element].color : FAMILY_INFO[g as Family].color, n = team.filter(d => k === 'element' ? hasEl(d, g as Element) : d.family === g).length;
        return <div key={g} class="row" style={{ '--c': col }}><span class="g">{resMark(l[0], 32)}<span><b>{k === 'element' ? ELEMENT_INFO[g as Element].name + '属' : FAMILY_INFO[g as Family].name}</b><small>阵中 {n} 只</small></span></span>{l.map(r => <Tier key={r.id} c={c} r={r} n={n} on={cur === r} pick={pick} />)}</div>; })}
        {k === 'element' && OF('element').filter(r => !r.need.element).map(r => <div key={r.id} class="row all"><span class="g">{resMark(r, 32)}<span><b>九元素</b><small>阵中 {new Set(team.flatMap(d => d.element2 ? [d.element, d.element2] : [d.element])).size} 种</small></span></span><Tier c={c} r={r} n={new Set(team.flatMap(d => d.element2 ? [d.element, d.element2] : [d.element])).size} on={cur === r} pick={pick} /></div>)}</div>}</div>}
    side={<Page c={c} r={cur} team={team} />} />;
}
const lineup = (c: Codex): SpeciesDef[] => { const s = c.app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, by = new Map(c.beasts.map(b => [b.uid, b.sp])); return Object.values(lo).flatMap(u => getSpecies(by.get(u!) ?? '') ?? []); };
function Tier({ c, r, n, on, pick }: { c: Codex; r: ResonanceDef; n: number; on: boolean; pick: (id: string) => void }) { const ok = c.res.has(r.id), need = r.need.count ?? 2; return <button class={cx('tier', ok && 'got', n >= need && 'live', on && 'act')} onClick={() => pick(r.id)}><i>{need}</i><b>{ok ? r.name : '未唤醒'}</b></button>; }
function Page({ c, r, team }: { c: Codex; r: ResonanceDef; team: SpeciesDef[] }) {
  const ok = c.res.has(r.id), bond = r.kind === 'bond', s = bond ? state(c, r) : null, n = r.need.count ?? 2, e = r.need.element, f = r.need.family;
  const who = bond ? [] : c.beasts.filter(b => { const d = getSpecies(b.sp); return !!d && (e ? hasEl(d, e) : f ? d.family === f : true); }), now = e ? team.filter(d => hasEl(d, e)).length : team.filter(d => d.family === f).length;
  return <div class="c-page d-body"><Hero art={bond ? <span class="f-pair">{r.need.species!.map(x => <BeastPic key={x} sp={x} size={156} dim={!c.seen(x)} />)}</span> : r.need.element
    ? <span class="sr-emblem" style={{background: elPaint[r.need.element]}}><Ico id={r.need.element} /></span>
    : resMark(r, 128)} title={ok || bond ? r.name : '尚未唤醒'} />
    <p class="c-mid mute">{bond ? '下列灵兽同在一套灵阵即成，主位、纹位、坐骑、随行都算。' : e ? `灵阵中有 ${n} 只${ELEMENT_INFO[e].name}属灵兽即成，双元素者亦算；高一档会取代低一档。` : f ? `灵阵中有 ${n} 只${FAMILY_INFO[f].name}即成；高一档会取代低一档。` : '九种元素在一套灵阵中聚齐即成，双元素者一只抵两种。'}</p>
    {bond && <div class="c-need">{r.need.species!.map(x => <div key={x}><SpChip c={c} sp={x} size={54} name />{!c.seen(x) && <p class="mute">{ELEMENT_INFO[getSpecies(x)!.element].name}属 · {FAMILY_INFO[getSpecies(x)!.family].name}</p>}</div>)}</div>}
    {ok ? <><Head>效用</Head><dl class="d-use"><dt>战</dt><dd>{r.desc}</dd>{r.life && <><dt class="life">生</dt><dd>{r.life}</dd></>}</dl></> : <p class="c-mid">{bond ? (s!.ready ? <span class="gold">伙伴已经到齐，让它们同阵一次，效用自会显明。</span> : '伙伴到齐之后，效用自会显明。') : `眼下阵中有 ${now} 只，囊中共 ${who.length} 只。凑足之时，效用自会显明。`}</p>}
    {r.combo && (ok ? <div class="c-combo" style={{ '--c': ELEMENT_INFO[r.combo.element].color }}><h3><small>合体技</small>{r.combo.name}<ElTag el={r.combo.element} /></h3><p class="mute">按 Z 施放　冷却 {n1(r.combo.cd)} 秒　灵力 {r.combo.cost}</p><dl class="d-use"><dt>战</dt><dd>{r.combo.desc}</dd><dt class="life">生</dt><dd>{r.combo.life}</dd></dl></div> : <p class="c-mid mute">它藏着一式合体技{lifeSkill(r.combo) ? '，据说在劳作时尤其好用' : ''}。</p>)}
    {!bond && <><Head right={`${who.length} 只`}>囊中合用</Head><Owned c={c} l={who} max={14} none="囊中尚无合用的灵兽。" /></>}

  </div>;
}

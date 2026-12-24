/** 图鉴 · 灵纹：按效用分类的词典，可当场试刻在自己的幻技上 */
import { signal } from '@preact/signals';
import type { ActiveSlot, SkillMod, SpeciesDef } from '../../../../shared/types';
import { ACTIVE_SLOTS } from '../../../../shared/types';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { compileSkillPreview, describeMod } from '../../../../shared/morph/compile';
import { getItem } from '../../../../shared/data';
import { BeastPic, beastName, cx, ItemIcon, rColor } from '../../kit';
import { factsOf } from './calc';
import { ALL, chosen, focus, Owned, pageOpen, Spread, type Codex } from './codex-core';
import { Figures, WorldChips } from './detail';
import { haunts, Memo, RuneCard } from './info';
import { Head, Seal } from './shell';

/** 效用分类 → 修饰词 */
const GROUP: [string, SkillMod['k'][]][] = [['叠放', ['multi', 'split', 'clone', 'mirror', 'echo', 'boomerang', 'totem', 'orbit']], ['扩散', ['area', 'range', 'dur', 'pierce', 'bounce', 'chain', 'homing', 'blast']], ['增伤', ['power', 'crit', 'execute', 'ramp', 'overcharge', 'grow', 'skyfall']], ['灌注', ['infuse', 'prism', 'trail']], ['牵制', ['status', 'knock', 'gravity', 'mine']], ['护命', ['guard', 'leech']], ['减耗', ['cdr', 'cost', 'haste', 'refund']], ['触发', ['proc']], ['劳作', ['world']]];
const group = signal(''), q = signal(''), trial = signal<ActiveSlot>('weapon');
const inGroup = (d: SpeciesDef, g: string) => !g || d.rune.mods.some(m => GROUP.find(x => x[0] === g)![1].includes(m.k));
export function RuneBook({ c }: { c: Codex }) {
  const s = q.value.trim(), l = ALL.filter(d => { const k = c.rune.has(d.id); return (!group.value || (k && inGroup(d, group.value))) && (!s || (k && (d.rune.name.includes(s) || d.name.includes(s) || d.rune.desc.includes(s)))); }).sort((a, b) => +c.rune.has(b.id) - +c.rune.has(a.id) || a.no - b.no), cur = ALL.find(d => d.id === chosen.rune.value) ?? l[0] ?? ALL[0];
  return <Spread c={c} k={cur.id} main={<div class="c-runes"><div class="c-bar"><div class="tabs">{['', ...GROUP.map(g => g[0])].map(g => <button key={g} class={group.value === g ? 'act' : ''} onClick={() => { group.value = g; }}>{g || '全部'}</button>)}</div><input class="input" placeholder="寻灵纹" value={q.value} onInput={e => { q.value = (e.target as HTMLInputElement).value; }} onKeyDown={e => { if (e.key !== 'Escape') e.stopPropagation(); }} /></div>
    <div class="c-rgrid scroll">{l.map(d => { const k = c.rune.has(d.id), on = cur === d && !c.narrow; return <Memo key={d.id} k={[k, on].join()}>{() => <button class={cx('c-rune', on && 'act', !k && 'un')} onClick={() => { chosen.rune.value = d.id; pageOpen.value = true; c.app.audio.ui('click'); }}><BeastPic sp={d.id} size={50} dim={!c.seen(d.id)} /><span><b>{k ? d.rune.name : '未识'}</b><small style={{ color: k && c.seen(d.id) ? rColor(d.rarity) : undefined }}>{c.seen(d.id) ? d.name : '未曾得见'}</small><em>{k ? d.rune.desc : '与它结契，或得到它的灵纹刻印，方能识得。'}</em></span></button>}</Memo>; })}{!l.length && <p class="mute c-nil">识得的灵纹里没有这一类。</p>}</div></div>}
    side={<Page c={c} d={cur} />} />;
}
function Page({ c, d }: { c: Codex; d: SpeciesDef }) {
  const k = c.rune.has(d.id), l = c.beasts.filter(b => b.sp === d.id || b.rune2 === d.id), seals = c.app.store.bag.value.reduce((n, x) => n + (x?.id === 'seal:' + d.id ? x.n : 0), 0);
  if (!k) return <div class="c-page d-body"><div class="c-bhead"><BeastPic sp={d.id} size={84} dim={!c.seen(d.id)} /></div><h2 class="c-title">未识的灵纹</h2><p class="c-mid">属于{c.seen(d.id) ? <button class="f-lnk act" onClick={() => focus('species', d.id)}>{d.name}</button> : '一只你未曾见过的灵兽'}。</p><p class="c-mid mute">{haunts(d)[0]?.text}。与它结契，或在秘境中搜得它的灵纹刻印，便能识得。</p></div>;
  return <div class="c-page d-body"><div class="c-bhead"><button class="c-plain" onClick={() => focus('species', d.id)} title={`翻到${d.name}`}><BeastPic sp={d.id} size={84} /></button></div>
    <RuneCard r={d.rune} el={d.element} tag={d.name} />
    <Head>纹理</Head><ul class="d-mods">{d.rune.mods.map((m, i) => <li key={i}>{describeMod(m)}</li>)}</ul>
    <Trial c={c} d={d} />
    <Head right={`${l.length} 只`}>囊中持此纹者</Head><Owned c={c} l={l} none="眼下没有灵兽带着它。" />
    {seals > 0 && <button class="c-sealb" onClick={() => c.app.ui.open('beasts', { mode: 'seal', item: 'seal:' + d.id })}><ItemIcon id={'seal:' + d.id} size={30} /><span><b>{getItem('seal:' + d.id)!.name}</b>囊中有 {seals} 枚，去刻给一只灵兽</span></button>}
  </div>;
}
/** 试刻：把这道灵纹单独加在当前灵阵的某一式上，看它改变了什么 */
function Trial({ c, d }: { c: Codex; d: SpeciesDef }) {
  const s = c.app.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, lv = s.profile.value?.lv ?? 1, at = ACTIVE_SLOTS.filter(x => lo[x] && c.beasts.some(b => b.uid === lo[x])), slot = at.includes(trial.value) ? trial.value : at[0]; if (!slot) return null;
  const b = c.beasts.find(x => x.uid === lo[slot])!, off = compileSkillPreview(b, slot, [], lv), on = compileSkillPreview(b, slot, [d.rune.mods], lv), F0 = factsOf(off), F1 = factsOf(on);
  return <><Head right={<span class="c-trial">{at.map(x => <button key={x} class={x === slot ? 'act' : ''} onClick={() => { trial.value = x; }} aria-label={SLOT_INFO[x].full}><Seal s={x} size={22} /></button>)}</span>}>试刻一式</Head><div class="d-eff"><p><b class="c-tn">{off.name}</b><span class="mute">{beastName(b)}</span></p><Figures s={on} was={off} f={F1} wf={F0} /><WorldChips w={F1.world} was={F0.world} /></div></>;
}

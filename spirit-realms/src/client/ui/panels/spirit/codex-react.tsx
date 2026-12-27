/** 图鉴 · 元素反应：九行九列。已发现者点亮，点开看战斗与劳作两面；对角为该元素本身 */
import { useState } from 'preact/hooks';
import type { Element, ReactionDef } from '../../../../shared/types';
import { ELEMENTS } from '../../../../shared/types';
import { REACTIONS, SPECIES } from '../../../../shared/data';
import { ELEMENT_INFO, ELEMENT_WORLD } from '../../../../shared/data/elements';
import { beats } from '../../../../shared/formulas';
import { WORLD_NAME } from '../../../../shared/morph/compile';
import { Hero } from './info';
import { Ico } from '../../icons';
import { SideTab, inkTint, cx } from '../../kit';
import { chosen, Owned, Spread, withEl, type Codex } from './codex-core';
import { WorldChips } from './detail';
import { ElDot, Head } from './shell';

const KEY = (a: Element, b: Element) => ELEMENTS.indexOf(a) < ELEMENTS.indexOf(b) ? a + '+' + b : b + '+' + a;
const BY = new Map(REACTIONS.map(r => [KEY(...r.pair), r]));
const NM = (e: Element) => ELEMENT_INFO[e].name;
export function ReactionBook({ c }: { c: Codex }) {
  const [hv, setHv] = useState<[Element, Element] | null>(null), have = new Set(ELEMENTS.filter(e => withEl(c, e).length)), can = REACTIONS.filter(r => !c.react.has(r.id) && r.pair.every(e => have.has(e)));
  const first = REACTIONS.find(r => c.react.has(r.id)) ?? can[0] ?? REACTIONS[0], v = chosen.react.value || first.id, cur = REACTIONS.find(r => r.id === v), self = !cur ? v as Element : undefined, at: Element[] = hv ?? (cur ? cur.pair : self ? [self, self] : []);
  const set = (id: string) => { chosen.react.value = id; c.app.audio.ui('click'); };
  const cell = (a: Element, b: Element) => {
    if (a === b) return <button key={b} class={cx('self', self === a && 'sel')} style={{ '--c': ELEMENT_INFO[a].color, '--d': ELEMENT_INFO[a].dark }} onClick={() => set(a)} onPointerEnter={() => setHv([a, b])} aria-label={`${NM(a)}元素`}><Ico id={a} /></button>;
    const r = BY.get(KEY(a, b)); if (!r) return <span key={b} />; const ok = c.react.has(r.id), try_ = !ok && have.has(a) && have.has(b);
    return <button key={b} class={cx('cell', ok ? 'on' : try_ ? 'try' : 'off', cur === r && 'sel', r.name.length > 2 && 'l3')} style={{ '--c': r.color }} onClick={() => set(r.id)} onPointerEnter={() => setHv([a, b])} aria-label={ok ? r.name : `${NM(a)}与${NM(b)}：未发现`}>{ok ? r.name : try_ ? '可试' : '？'}</button>;
  };
  return <Spread c={c} k={v} left={ELEMENTS.map(e => <SideTab key={e} icon={<Ico id={e} />} active={self === e} onClick={() => set(e)}>{NM(e)}元素</SideTab>)} main={<div class="c-react"><p class="lead">让两种元素先后落在同一处，便会相激。敌人身上如此，草木、矿石、炉灶、水面也是如此。{can.length > 0 && <b class="gold">有 {can.length} 种反应，凭囊中灵兽现在就能试出。</b>}</p>
    <div class="matrix" role="grid" onPointerLeave={() => setHv(null)}><span />{ELEMENTS.map(e => <span key={e} class={cx('hd', at.includes(e) && 'lit')}><Ico id={e} /></span>)}
      {ELEMENTS.flatMap(a => [<span key={a} class={cx('hd', at.includes(a) && 'lit')}><Ico id={a} /></span>, ...ELEMENTS.map(b => cell(a, b))])}</div>
    <div class="legend mute"><span><i class="on" />已发现</span><span><i class="try" />囊中灵兽可试</span><span><i class="off" />未发现</span></div></div>}
    side={cur ? <Reaction c={c} r={cur} go={set} /> : <Self c={c} e={self!} go={set} />} />;
}
function Reaction({ c, r, go }: { c: Codex; r: ReactionDef; go: (id: string) => void }) {
  const ok = c.react.has(r.id), [a, b] = r.pair, both = withEl(c, a).length > 0 && withEl(c, b).length > 0, inf = SPECIES.filter(s => c.rune.has(s.id) && s.rune.mods.some(m => m.k === 'infuse' && r.pair.includes(m.element)));
  return <div class="c-page d-body"><Hero art={<div class={cx('c-pair', !ok && 'un')} style={{ '--a': ELEMENT_INFO[a].color, '--b': ELEMENT_INFO[b].color, '--c': r.color }}><button onClick={() => go(a)}><Ico id={a} />{NM(a)}</button><svg viewBox="0 0 60 60" width="60" height="60" aria-hidden="true"><path d="M30 6 35 24 54 30 35 36 30 54 25 36 6 30 25 24Z" /></svg><button onClick={() => go(b)}><Ico id={b} />{NM(b)}</button></div>} title={ok ? r.name : '尚未发现'} />
    {ok ? <><dl class="d-use"><dt>战</dt><dd>{r.desc}</dd><dt class="life">生</dt><dd>{r.life}{r.world && <WorldChips w={r.world} />}</dd></dl></>
      : <><p class="c-mid">先以<b style={{ color: ELEMENT_INFO[a].dark }}>{NM(a)}</b>、再以<b style={{ color: ELEMENT_INFO[b].dark }}>{NM(b)}</b>（次序不拘），接连施于同一个目标。</p><p class="mute c-mid">{r.world && Object.keys(r.world).length ? `听说它与${Object.keys(r.world).map(k => WORLD_NAME[k as keyof typeof WORLD_NAME]).join('、')}的活计有些关系。` : '听说它只在交战时显出威力。'}首次引出可得悟性。</p>{both && <p class="gold c-mid">两种元素囊中都有，编进同一套灵阵即可一试。</p>}</>}
    {r.pair.map(e => <div key={e} class="d-body"><Head right={`${withEl(c, e).length} 只`}>{NM(e)}属灵兽</Head><Owned c={c} l={withEl(c, e)} none={`囊中尚无${NM(e)}属灵兽。`} /></div>)}
    {inf.length > 0 && <><Head>一招自成</Head><p class="d-stat">在相邻纹位放上能灌注元素的灵纹，单凭一式也能引出它：{inf.map(s => <span key={s.id} class="c-inl"><ElDot el={(s.rune.mods.find(m => m.k === 'infuse') as { element: Element }).element} size={17} />{s.rune.name}</span>)}</p></>}
  </div>;
}
function Self({ c, e, go }: { c: Codex; e: Element; go: (id: string) => void }) {
  const i = ELEMENT_INFO[e], lose = ELEMENTS.filter(x => beats[x].includes(e)), l = REACTIONS.filter(r => r.pair.includes(e));
  return <div class="c-page d-body"><Hero art={<Ico id={e} size={125} />} title={i.name} />
    <dl class="d-use"><dt>战</dt><dd>克制 {beats[e].map(x => <span key={x} class="c-inl"><ElDot el={x} size={18} />{NM(x)}</span>)}，伤害 +35%；受制于 {lose.map(x => <span key={x} class="c-inl"><ElDot el={x} size={18} />{NM(x)}</span>)}，伤害 -25%。</dd><dt class="life">生</dt><dd>凡带此元素的招式，落在草木器物上便有这些作用：<WorldChips w={ELEMENT_WORLD[e]} /></dd></dl>
    <Head right={`${l.filter(r => c.react.has(r.id)).length} / ${l.length}`}>与它相激</Head><div class="c-rx">{l.map(r => { const o = r.pair.find(x => x !== e)!, ok = c.react.has(r.id); return <button key={r.id} onClick={() => go(r.id)} class={ok ? '' : 'un'}><ElDot el={o} size={24} /><b style={{ color: ok ? inkTint(r.color) : undefined }}>{ok ? r.name : '未发现'}</b></button>; })}</div>
    <Head right={`${withEl(c, e).length} 只`}>囊中</Head><Owned c={c} l={withEl(c, e)} max={14} none={`囊中尚无${i.name}属灵兽。`} />
  </div>;
}

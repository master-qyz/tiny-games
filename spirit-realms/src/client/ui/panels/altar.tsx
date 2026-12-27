/** 共鸣祭坛：九元方位、家族与羁绊、叩界、重召界主 */
import type { AltarData } from '../../../shared/protocol';
import type { Element, Family, ResonanceDef } from '../../../shared/types';
import { getSpecies, RESONANCES } from '../../../shared/data';
import { ELEMENT_INFO, FAMILY_INFO } from '../../../shared/data/elements';
import { elementIcon } from '../../render/icons';
import { useState } from 'preact/hooks';
import { Ico } from '../icons';
import { Hero, elPaint } from './spirit/info';
import './spirit/farm.css';
import { Page, SideTab, Num, ItemIcon, Sticker, BeastPic, Btn, cx, Panel, tipProps } from '../kit';
import { mmss, toast } from '../local';
import { Empty, Mats, Over, type P, useNear, useSince } from './live/core';
import { Scene } from './live/scene';

const ELS: Element[] = ['fire', 'thunder', 'light', 'wind', 'wood', 'water', 'ice', 'shadow', 'rock'], ET = [2, 3, 5, 7], FT = [2, 4, 6];
const tipOf = (d: ResonanceDef) => <><h4>{d.name}</h4>{d.desc}{d.life && <div class="mute">{d.life}</div>}</>;
/** 某组共鸣已达到的一档与下一档 */
const tier = (kind: 'element' | 'family', k: string, n: number) => { const l = RESONANCES.filter(r => r.kind === kind && (r.need.element === k || r.need.family === k)).sort((a, b) => a.need.count! - b.need.count!); return { on: l.filter(r => n >= r.need.count!).pop(), next: l.find(r => n < r.need.count!) }; };

export function AltarPanel({ app, data, id, close }: P) {
  const a = data as AltarData | undefined, near = useNear(app), el = useSince(a), pr = app.store.presets.value[app.store.profile.value?.preset ?? 0], on = new Set(Object.values(pr ?? {})), team = app.store.beasts.value.filter(b => on.has(b.uid));
  const [target, select] = useState('');
  if (!a) return <Panel title="共鸣祭坛" class="sr-small" width={560} onClose={close}><Empty icon="array" title="祭坛沉寂">走近祭坛再试一次。</Empty></Panel>;
  // 以本地阵容实时统计，换阵后无需重开
  const cnt: Partial<Record<Element, number>> = {}, fam: Partial<Record<Family, number>> = {}; for (const b of team) { const d = getSpecies(b.sp); if (!d) continue; for (const e of new Set([d.element, d.element2])) if (e) cnt[e] = (cnt[e] ?? 0) + 1; fam[d.family] = (fam[d.family] ?? 0) + 1; }
  const fams = (Object.keys(FAMILY_INFO) as Family[]).filter(f => fam[f]), sps = new Set(team.map(b => b.sp)), bonds = RESONANCES.filter(r => r.kind === 'bond').map(r => ({ r, n: (r.need.species ?? []).filter(s => sps.has(s)).length })).filter(x => x.n > 0).sort((x, y) => y.n / y.r.need.species!.length - x.n / x.r.need.species!.length).slice(0, 4), boss = a.boss, bd = boss && getSpecies(boss.sp), left = boss ? Math.max(0, boss.left - el) : 0, lines = ELS.flatMap(e => { const n = cnt[e] ?? 0, t = tier('element', e, n); return n ? [{ e, n, ...t }] : []; }).sort((x, y) => y.n - x.n);
  const ready = a.worlds.find(w => !w.unlocked && (cnt[w.element] ?? 0) >= w.count);
  const key = target || ready?.id || (bd ? 'boss' : a.worlds[0]?.id ?? 'team');
  const w = a.worlds.find(w => w.id === key), have = w ? w.unlocked ? w.count : cnt[w.element] ?? 0 : 0, ok = !!w && have >= w.count;
  const call = key === 'boss' && boss && bd && boss.kills > 0 && !boss.alive;
  const leftNav = <><SideTab icon={<Ico id="array" />} active={key === 'team'} count={team.length} onClick={() => select('team')}>灵阵</SideTab>
    {boss && bd && <SideTab icon={<BeastPic sp={bd.id} size={48} dim={!boss.kills} />} active={key === 'boss'} onClick={() => select('boss')}>界主</SideTab>}
    {a.worlds.map(x => <SideTab key={x.id} icon={<Ico id={x.element} />} active={key === x.id} onClick={() => select(x.id)}>叩界 · {x.name}</SideTab>)}</>;
  return <><Page title="共鸣祭坛" class="sr p-altar" onClose={close} left={leftNav} tabs={<span class="sr-pill">灵阵 <Num>{team.length} / 11</Num> 位</span>}
    right={w ? <><Hero art={<Sticker src={elementIcon(w.element)} size={260} />} title={w.name} badge={<Num class="sr-big">{have}/{w.count}</Num>} />
      <div class="sr-panel"><Scene id={w.id} dim={!w.unlocked} /><p>{w.unlocked ? '此界之门已为你敞开。' : w.text}</p>
        <span class="notch lg" style={{ '--c': ELEMENT_INFO[w.element].color }}>{Array.from({ length: w.count }, (_, i) => <i key={i} class={i < have ? 'on' : ''} />)}</span></div></> :
      key === 'boss' && boss && bd ? <><Hero art={<BeastPic sp={bd.id} size={300} dim={!boss.kills} />} title={boss.kills ? bd.name : '未曾照面的界主'}><p>{boss.lv} 级 · 已胜 {boss.kills} 次</p></Hero>
        <div class="sr-panel"><p>{boss.alive ? '它正盘踞在自己的领地，等候挑战者。' : left > 0 ? `养伤中，约 ${mmss(left)} 后自行归来。` : '灵息涌动，它随时会现身。'}</p>
          {call && <Mats list={[boss.cost]} near={near} />}{!boss.kills && <p class="hint">先凭自己的本事胜它一次，往后才能在此提前唤它再战。</p>}</div></> :
      <><Hero title="灵阵" art={team[0] ? <BeastPic sp={team[0].sp} size={280} /> : <ItemIcon id="talisman1" size={260} />} /><div class="sr-panel row wrap">{team.length ? team.map(b => <BeastPic key={b.uid} sp={b.sp} size={68} shiny={b.shiny} />) : '先在灵阵里上阵几只灵兽，再来叩问共鸣。'}</div></>}
    foot={<>{w ? <Btn kind="pri" disabled={w.unlocked || !ok} onClick={() => { app.send({ c: 'attune', world: w.id }); app.audio.ui('ok'); }}>{w.unlocked ? '已开启' : ok ? '共鸣叩界' : `还差 ${w.count - have} 只${ELEMENT_INFO[w.element].name}系`}</Btn> : call && <Btn kind="pri" class="wide" disabled={!near.ok([boss.cost]) && !near.blind} onClick={() => { if (id === undefined) return toast('走近祭坛再试', 'bad'); app.send({ c: 'interact', id, act: 'boss' }); app.audio.ui('ok'); }}>以灵晶重召</Btn>}
      <Btn kind={w || call ? undefined : 'pri'} onClick={() => app.ui.open('array')}><Ico id="array" />调整灵阵</Btn></>}>
    <div class="nine"><svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="150" class="r0" /><circle cx="200" cy="200" r="92" class="r1" /><path class="r2" d={'M' + ELS.map((_, i) => { const q = i * 4 % 9 / 9 * Math.PI * 2; return `${200 + Math.sin(q) * 150} ${200 - Math.cos(q) * 150}`; }).join('L') + 'Z'} />{ELS.map((e, i) => { const n = cnt[e] ?? 0, q = i / 9 * Math.PI * 2; return n > 0 && <line key={e} x1="200" y1="200" x2={200 + Math.sin(q) * 150} y2={200 - Math.cos(q) * 150} stroke={ELEMENT_INFO[e].color} stroke-width={2 + n * 2.2} stroke-linecap="round" opacity={.35 + Math.min(.6, n * .12)} />; })}</svg>
      {ELS.map((e, i) => { const n = cnt[e] ?? 0, q = i / 9 * Math.PI * 2, t = tier('element', e, n), s = 46 + Math.min(5, n) * 4; return <div key={e} class={cx('seat', n > 0 && 'has', !!t.on && 'lit')} style={{ left: `${50 + Math.sin(q) * 37.5}%`, top: `${50 - Math.cos(q) * 37.5}%`, '--c': elPaint[e] } as any} {...tipProps(() => <><h4>{ELEMENT_INFO[e].name}系 · {n} 只</h4>{t.on && <div class="good">{t.on.name}：{t.on.desc}</div>}{t.next && <div class="mute">再添 {t.next.need.count! - n} 只可成「{t.next.name}」：{t.next.desc}</div>}</>)}><span class="sr-gem" role="img" aria-label={ELEMENT_INFO[e].name}><Ico id={e} size={s} /></span>{n > 0 && <b>{n}</b>}</div>; })}
      <div class="core">{lines[0]?.on ? <><b >{lines[0].on.name}</b><em>{ELEMENT_INFO[lines[0].e].name}系共鸣</em></> : <><b class="mute">未鸣</b><em>两只同系起</em></>}</div></div>
      <h4 class="sub">共鸣</h4>{lines.length ? <div class="reso">{lines.filter(x => x.on || x.n > 1 || x === lines[0]).slice(0, 4).map(x => <div key={x.e} class={cx(x.on && 'on')} style={{ '--c': ELEMENT_INFO[x.e].color } as any} {...tipProps(() => tipOf(x.on ?? x.next!))}><Sticker src={elementIcon(x.e)} size={40} /><b>{x.on?.name ?? '未成'}</b><span class="notch">{ET.map(k => <i key={k} class={x.n >= k ? 'on' : ''} title={`${k} 只`} />)}</span><em>{x.next ? `差 ${x.next.need.count! - x.n} 只成「${x.next.name}」` : '已臻极境'}</em></div>)}
        {fams.map(f => { const n = fam[f]!, t = tier('family', f, n); return <div key={f} class={cx(t.on && 'on')} style={{ '--c': FAMILY_INFO[f].color } as any} {...tipProps(() => tipOf(t.on ?? t.next!))}><i class="fam" style={{ background: FAMILY_INFO[f].color }}>{FAMILY_INFO[f].name[0]}</i><b>{t.on?.name ?? FAMILY_INFO[f].name.replace(/族$/, '') + '族'}</b><span class="notch">{FT.map(k => <i key={k} class={n >= k ? 'on' : ''} title={`${k} 只`} />)}</span><em>{t.next ? `差 ${t.next.need.count! - n} 只成「${t.next.name}」` : '已臻极境'}</em></div>; })}
        {bonds.map(({ r, n }) => <div key={r.id} class={cx(n === r.need.species!.length && 'on')} style={{ '--c': 'var(--gold)' } as any} {...tipProps(() => tipOf(r))}><i class="fam" style={{ background: '#8a6a2a' }}>羁</i><b>{r.name}</b><span class="faces">{r.need.species!.map(s => <BeastPic key={s} sp={s} size={26} dim={!sps.has(s)} />)}</span><em>{n}/{r.need.species!.length}</em></div>)}</div> : <Empty icon="array" title="灵阵空空">先在灵阵里上阵几只灵兽，再来叩问共鸣。</Empty>}
  </Page><Over /></>;
}

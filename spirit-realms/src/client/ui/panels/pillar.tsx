/** 灵枢柱 / 纹柱：驻守灵兽、工种切换、效率换算与灵纹来源 */
import { useEffect, useState } from 'preact/hooks';
import type { App } from '../../app';
import { Elements } from './spirit/filter';
import type { Element, BeastInst, WorkKind } from '../../../shared/types';
import type { EntView } from '../../../shared/protocol';
import { getBuilding, getSpecies } from '../../../shared/data';
import { ELEMENT_INFO, WORK_INFO } from '../../../shared/data/elements';
import { compileFacility, pillarWorks, workLevel } from '../../../shared/morph/facility';
import { runeModsOf } from '../../../shared/morph/compile';
import { Hero } from './spirit/info';
import { BldPic } from './live/thumb';
import './spirit/farm.css';
import { Page, SideTab, beastName, BeastPic, Btn, cx, Panel, tipProps } from '../kit';
import { Ico } from '../icons';
import { BeastList, Chip, Empty, Meter, Over, type P, Pips, useBeast, useEnt, WorkTag } from './live/core';

interface PD { sp?: string; name?: string; lv?: number; opts?: WorkKind[]; work?: WorkKind; r?: number; eff?: number; runes?: string[]; interval?: number; parallel?: number; dbl?: number; mood?: number; extra?: WorkKind; shield?: number; note?: string }
interface Detail { owner?: string; uid?: string; lines?: { from: string; text: string }[]; levels?: Partial<Record<WorkKind, number>>; hunger?: number; mood?: number }
const workIcon: Record<WorkKind, string> = { heat: 'fire', water: 'water', grow: 'sprout', chop: 'build', mine: 'rock', reap: 'food', power: 'bolt', cool: 'ice', craft: 'craft', ranch: 'paw', light: 'sun', guard: 'shield', haul: 'chest' };
const RUNE_R = 8, WORKS = Object.keys(WORK_INFO) as WorkKind[];
/** 八步内某类建筑的实体 */
const around = (app: App, v: EntView, t: string, r: number) => [...app.store.ents.values()].flatMap(e => e.v.k === 'bld' && e.v.id !== v.id && getBuilding(e.v.def ?? '')?.func.t === t && Math.hypot(e.v.x - v.x, e.v.z - v.z) <= r ? [e.v] : []);
/** 设施实体内容变化后，请服务器重发细目 */
function useRefresh(app: App, id: number | undefined, v: EntView | undefined, data: unknown, key: string) { useEffect(() => { const d = data as Detail | undefined, has = !!(v?.data as PD | undefined)?.sp; if (id !== undefined && v && has !== !!d?.uid) app.send({ c: 'interact', id }); else if (id !== undefined && has) app.send({ c: 'interact', id }); }, [key]); }

/** 灵枢图：中央灵兽，外环为作用范围，纹灵如星环绕 */
function Orbit({ app, sp, shiny, runes, r, el, idle }: { app: App; sp?: string; shiny?: boolean; runes: { sp: string; name: string }[]; r: number; el?: string; idle?: string }) {
  void app; const c = el ?? '#3a665a', k = Math.min(148, 86 + r * 4); return <div class="orbit" style={{ '--c': c } as any}>
    <svg viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r={k} class="fill" />{[k, k - 18, 62].map((q, i) => <circle key={i} cx="160" cy="160" r={q} class={'o' + i} />)}{Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, l = i % 6 ? 5 : 10; return <line key={i} x1={160 + Math.sin(a) * k} y1={160 - Math.cos(a) * k} x2={160 + Math.sin(a) * (k - l)} y2={160 - Math.cos(a) * (k - l)} />; })}</svg>
    <div class="mid">{sp ? <BeastPic sp={sp} shiny={shiny} size={104} /> : <span class="vac"><Ico id="array" size={40} w={1.2} /></span>}</div>
    {runes.map((x, i) => { const a = (i / Math.max(1, runes.length)) * Math.PI * 2 - .6; return <span key={i} class="sat" style={{ left: `${50 + Math.sin(a) * (k - 9) / 3.2}%`, top: `${50 - Math.cos(a) * (k - 9) / 3.2}%` }} {...tipProps(() => <><h4>{x.name}</h4>{getSpecies(x.sp)?.rune.life}</>)}><BeastPic sp={x.sp} size={40} /><em>{x.name}</em></span>; })}
    <span class="rad">方圆 {Math.round(r * 10) / 10} 步</span>{idle && <span class="idle">{idle}</span>}
  </div>;
}
const Fig = ({ k, v, good }: { k: string; v: string; good?: boolean }) => <div class={cx('fig', good && 'up')}><b>{v}</b><span>{k}</span></div>;
const secs = (n: number) => `${Math.round(n * 10) / 10} 秒`;

export function PillarPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), d = (v?.data ?? {}) as PD, det = (data ?? {}) as Detail, live = !!d.sp, [pick, setPick] = useState(false), [want, setWant] = useState<WorkKind | null>(null), [uid, setUid] = useState<string | undefined>(), [as, setAs] = useState<WorkKind | null>(null), cand = useBeast(app, uid), mine = useBeast(app, det.uid), choosing = !live || pick;
  useRefresh(app, id, v, data, `${d.sp}|${d.name}|${d.work}|${d.runes?.join()}`);
  if (!v) return <Panel title="灵枢柱" class="sr-small" width={560} onClose={close}><Empty icon="array" title="此柱已不在" /></Panel>;
  const rp = around(app, v, 'runepillar', RUNE_R).flatMap(e => { const s = (e.data as PD | undefined)?.sp, x = s && getSpecies(s); return x ? [{ sp: x.id, name: x.rune.name, mods: x.rune.mods }] : []; }), best = (b: BeastInst) => want ? workLevel(b, want) : Math.max(...pillarWorks(b).map(w => workLevel(b, w)));
  const plan = cand && choosing ? as && pillarWorks(cand).includes(as) ? as : want && workLevel(cand, want) ? want : pillarWorks(cand)[0] : undefined, spec = cand && plan ? compileFacility(cand, plan, rp.map(x => x.mods)) : undefined;
  const show = spec && cand ? { sp: cand.sp, r: spec.radius, eff: spec.eff, interval: spec.interval, parallel: spec.parallel, dbl: spec.dbl, extra: spec.extraWork, shield: spec.shield, lines: spec.lines } : { sp: d.sp, r: d.r ?? 8, eff: d.eff ?? 0, interval: d.interval ?? 0, parallel: d.parallel ?? 0, dbl: d.dbl ?? 0, extra: d.extra, shield: d.shield ?? 0, lines: det.lines ?? [] }, el = getSpecies(show.sp ?? '')?.element, work = plan ?? d.work;
  const settle = () => { app.send({ c: 'station', bld: v.id, uid: cand!.uid }); if (plan && plan !== pillarWorks(cand!)[0]) setTimeout(() => app.send({ c: 'interact', id: v.id, act: 'work', arg: plan }), 120); app.audio.ui('ok'); setPick(false); setUid(undefined); };
  const left = choosing ? <><SideTab active={!want} icon={<Ico id="paw" />} onClick={() => setWant(null)}>皆可</SideTab>
    {WORKS.map(w => <span key={w} class="sr-work" title={WORK_INFO[w].desc}><SideTab icon={<Ico id={workIcon[w]} />} active={want === w} onClick={() => { setWant(w); setAs(null); setUid(undefined); }}>{WORK_INFO[w].name}</SideTab></span>)}</> :
    <><SideTab active icon={<Ico id="paw" />} onClick={() => setPick(true)}>换一只</SideTab>{(d.opts ?? []).map(w => <SideTab key={w} active={d.work === w} icon={<Ico id={workIcon[w]} />} onClick={() => d.work !== w && app.send({ c: 'interact', id: v.id, act: 'work', arg: w })}>{WORK_INFO[w].name}</SideTab>)}</>;
  return <><Page title="灵枢柱" class="sr p-pillar" onClose={close} left={left}
    tabs={<span class="sr-pill">{live ? `${d.name} · ${d.lv} 级${det.owner && !mine ? '（同伴的灵兽）' : ''}` : '尚无灵兽驻守'}</span>}
    right={<><Hero art={show.sp ? <Orbit app={app} sp={show.sp} shiny={(cand && choosing ? cand : mine)?.shiny} runes={rp} r={show.r} el={el && ELEMENT_INFO[el].color} idle={live && !choosing ? d.note : undefined} /> : <BldPic id="pillar" size={290} />}
      title={cand && choosing ? beastName(cand) : d.name ?? '选择驻守灵兽'} badge={work && <span class="sr-tag">{WORK_INFO[work].name}</span>} />
      <div class="sr-panel">
      {show.sp ? <><div class="figs"><Fig k={work ? WORK_INFO[work].name + '效率' : '效率'} v={'×' + show.eff.toFixed(2)} good={show.eff >= 1.5} /><Fig k="每次作业" v={`${show.parallel} 处`} good={show.parallel > 2} /><Fig k="间隔" v={secs(show.interval)} /><Fig k="双倍产出" v={`${Math.round(show.dbl * 100)}%`} good={show.dbl > 0} /></div>{(show.extra || show.shield > 0) && <p class="note">{show.extra && <>兼任「{WORK_INFO[show.extra].name}」。</>}{show.shield > 0 && <>范围内建筑减伤 {Math.round(show.shield * 100)}%。</>}</p>}</> : <p class="hint" style={{ textAlign: 'center' }}>灵兽驻入后，会把它的本领施展在这一圈天地里。</p>}
      {!show.sp && rp.length > 0 && <Orbit app={app} sp={show.sp} shiny={(cand && choosing ? cand : mine)?.shiny} runes={rp} r={show.r} el={el && ELEMENT_INFO[el].color} idle={live && !choosing ? d.note : undefined} />}
      {show.sp && !!rp.length && <div class="sr-sources">{rp.map((x, i) => <span key={i} {...tipProps(() => <><h4>{x.name}</h4>{getSpecies(x.sp)?.rune.life}</>)}><BeastPic sp={x.sp} size={40} />{x.name}</span>)}</div>}
      {choosing && cand && <div class="row wrap">{pillarWorks(cand).map(w => <Chip key={w} on={plan === w} onClick={() => setAs(w)}>{WORK_INFO[w].name} {workLevel(cand, w)}</Chip>)}</div>}
      {!choosing && <>      <Meter name="心情" v={det.mood ?? d.mood ?? 0} color="var(--gold)" /><Meter name="饱食" v={det.hunger ?? 0} color="var(--jade)" />{(det.hunger ?? 100) < 25 && <p class="note bad">它饿了，效率会减半。在旁边放一座食槽，或亲手喂喂它。</p>}
</>}
      </div></>}
    foot={choosing ? <>{live && <Btn onClick={() => { setPick(false); setUid(undefined); }}>不换了</Btn>}<Btn kind="pri" disabled={!cand} onClick={settle}>请它驻守</Btn></> : <><Btn kind="pri" onClick={() => setPick(true)}>换一只</Btn><Btn onClick={() => app.send({ c: 'station', bld: v.id, uid: null })}>召回</Btn></>}>
    <div class="ctrl">{choosing ? <>{want && <p class="hint">{WORK_INFO[want].desc}</p>}
      <BeastList app={app} sel={uid} pick={b => { setUid(b.uid); setAs(null); }} rank={b => best(b) * 200 + b.lv} filter={b => !want || workLevel(b, want) > 0} note={b => <>{pillarWorks(b).slice(0, 2).map(w => <WorkTag key={w} w={w} n={workLevel(b, w)} />)}</>} />
    </> : <>
      <h4 class="sub">工种</h4><div class="works">{(d.opts ?? []).map(w => <button key={w} class={cx(d.work === w && 'act')} onClick={() => d.work !== w && app.send({ c: 'interact', id: v.id, act: 'work', arg: w })}><span><b>{WORK_INFO[w].name}</b><em>{WORK_INFO[w].desc}</em></span><Pips n={det.levels?.[w] ?? getSpecies(d.sp!)?.work[w] ?? 1} /></button>)}</div>
      <h4 class="sub">换算</h4><ul class="lines">{show.lines.map((l, i) => <li key={i}><b>{l.from}</b><span>{l.text}</span></li>)}</ul>{!rp.length && <p class="hint">八步之内立一座纹柱，便能把灵纹借给它：多重添目标，巨化扩范围，回响得双份。</p>}
    </>}</div>
  </Page><Over /></>;
}

export function RunePillarPanel({ app, data, id, close }: P) {
  const v = useEnt(app, id), d = (v?.data ?? {}) as PD, det = (data ?? {}) as Detail, live = !!d.sp, [pick, setPick] = useState(false), [uid, setUid] = useState<string | undefined>(), cand = useBeast(app, uid), mine = useBeast(app, det.uid), choosing = !live || pick; useRefresh(app, id, v, data, `${d.sp}|${d.name}`);
  const [element, setElement] = useState<Element | ''>('');
  if (!v) return <Panel title="纹柱" class="sr-small" width={560} onClose={close}><Empty icon="array" title="此柱已不在" /></Panel>;
  const near = around(app, v, 'pillar', RUNE_R), show = choosing && cand ? cand : mine, sp = show ? show.sp : choosing && cand === undefined && !live ? undefined : d.sp, runes = [...new Set([sp, show?.rune2])].flatMap(x => x ? getSpecies(x) ?? [] : []), el = getSpecies(sp ?? '')?.element, mods = show ? runeModsOf(show) : runes.flatMap(r => r.rune.mods);
  // 对柱上现有灵兽逐一试算借纹前后的变化
  const gain = near.flatMap(e => { const q = (e.data ?? {}) as PD, b = app.store.beasts.value.find(x => x.sp === q.sp && x.at?.startsWith('bld:') && (x.nick || getSpecies(x.sp)?.name) === q.name); if (!q.sp || !q.work) return [{ e, t: '空柱，待灵兽驻入' }]; if (!b || !mods.length) return [{ e, t: `${q.name} · ${WORK_INFO[q.work].name}` }]; const a = compileFacility(b, q.work, []), c = compileFacility(b, q.work, [mods]); return [{ e, t: `${q.name}：` + ([c.eff > a.eff * 1.005 && `效率 +${Math.round((c.eff / a.eff - 1) * 100)}%`, c.parallel > a.parallel && `目标 +${c.parallel - a.parallel}`, c.radius > a.radius * 1.01 && `范围 +${Math.round((c.radius / a.radius - 1) * 100)}%`, c.interval < a.interval * .99 && `作业快 ${Math.round((a.interval / c.interval - 1) * 100)}%`, c.dbl > a.dbl && `双倍 +${Math.round((c.dbl - a.dbl) * 100)}%`, c.extraWork && `兼任${WORK_INFO[c.extraWork].name}`].filter(Boolean).join('，') || '暂无增益') }]; });
  return <><Page title="纹柱" class="sr p-pillar sr-runes" onClose={close}
    left={<>{choosing && <Elements v={element} set={e => { setElement(e); setUid(undefined); }} />}<SideTab active={!element && choosing} icon={<Ico id="paw" />} onClick={() => { setPick(true); setElement(''); }}>{live ? '换一只' : '挑选灵兽'}</SideTab>
      {live && <SideTab active={!choosing} icon={<Ico id="array" />} onClick={() => { setPick(false); setUid(undefined); }}>已寄附</SideTab>}</>}
    tabs={<span class="sr-pill">{live ? `${d.name} · ${d.lv} 级` : '尚无灵纹寄附'}</span>}
    right={<><Hero art={sp ? <Orbit app={app} sp={sp} shiny={show?.shiny} runes={near.flatMap(e => { const q = (e.data ?? {}) as PD; return q.sp ? [{ sp: q.sp, name: q.name ?? '' }] : []; })} r={RUNE_R} el={el && ELEMENT_INFO[el].color} /> : <BldPic id="runepillar" size={280} />} title={show ? beastName(show) : d.name ?? '选择寄附灵兽'} />
      <div class="sr-panel">{runes.map(r => <div class="runec" key={r.id} style={{ '--c': ELEMENT_INFO[r.element].color } as any}><b>{r.rune.name}</b><div><em>{r.name}之纹</em><p>{r.rune.life}</p></div></div>)}

      {!choosing && <><Meter name="心情" v={det.mood ?? 0} color="var(--gold)" /><Meter name="饱食" v={det.hunger ?? 0} color="var(--jade)" /></>}
      <h4 class="sub">惠及灵枢柱</h4>{gain.length ? <ul class="lines">{gain.map(g => <li key={g.e.id}><span>{g.t}</span></li>)}</ul> : <p class="hint">八步之内还没有灵枢柱。把两者靠近些，灵纹才借得过去。</p>}</div></>}
    foot={choosing ? <>{live && <Btn onClick={() => { setPick(false); setUid(undefined); }}>不换了</Btn>}<Btn kind="pri" class="wide" disabled={!cand} onClick={() => { app.send({ c: 'station', bld: v.id, uid: cand!.uid }); app.audio.ui('ok'); setPick(false); setUid(undefined); }}>{cand ? '寄附灵纹' : '先选一只灵兽'}</Btn></> : <><Btn kind="pri" onClick={() => setPick(true)}>换一只</Btn><Btn onClick={() => app.send({ c: 'station', bld: v.id, uid: null })}>召回</Btn></>}>
    <div class="ctrl">{choosing ? <><p class="hint">挑一只灵兽，它不作工，只把灵纹借给八步内的灵枢柱。</p><BeastList app={app} sel={uid} pick={b => setUid(b.uid)} filter={b => !element || getSpecies(b.sp)?.element === element || getSpecies(b.sp)?.element2 === element} rank={b => (b.rune2 ? 1000 : 0) + b.lv} note={b => <span class="wk">{getSpecies(b.sp)?.rune.name}{b.rune2 && <b>{getSpecies(b.rune2)?.rune.name}</b>}</span>} />
</> : <>{runes.map(r => <div key={r.id} class="sr-tile"><BeastPic sp={r.id} size={96} /><div><b>{r.rune.name}</b>{r.rune.life}</div></div>)}<div class="stagep"><Orbit app={app} sp={sp} shiny={show?.shiny} runes={near.flatMap(e => { const q = (e.data ?? {}) as PD; return q.sp ? [{ sp: q.sp, name: q.name ?? '' }] : []; })} r={RUNE_R} el={el && ELEMENT_INFO[el].color} />
</div></>}</div>
  </Page><Over /></>;
}

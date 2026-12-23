/** 顶部中央：界主血条、秘境计时与状态；以及屏幕边缘的受伤、圈外、倒地氛围 */
import type { App } from '../../app';
import type { Element } from '../../../shared/types';
import type { CEnt } from '../../state';
import { getSpecies } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { cx, tipProps } from '../kit';
import { Ico } from '../icons';
import { beat, compact, lobby, mmss, num, route, TIER } from '../local';
import { STATUS_SEAL } from './vitals';
import { bearing } from './minimap';
import { mutName } from './mapdata';

export const bossNow = (app: App): CEnt | null => { const s = app.store; let b: CEnt | null = null, d0 = 58; for (const e of s.ents.values()) if (e.v.k === 'beast' && e.v.boss && e.v.faction !== 'player' && e.v.owner === undefined && e.hpr > 0) { const d = Math.hypot(e.x - s.me.x, e.z - s.me.z); if (d < d0 && (e.hpr < 0.999 || d < 34)) { d0 = d; b = e; } } return b; };
export function BossBar({ app }: { app: App }) {
  beat.value; const b = bossNow(app); if (!b) return null; const v = b.v, d = getSpecies(v.sp ?? ''), sub = v.mood === 'sleep' && b.hpr < 0.02, phase = v.phase ?? 1;
  return <div class={cx('boss', sub && 'sub')} style={{ '--c': d ? ELEMENT_INFO[d.element].color : 'var(--verm)' }}>
    <div class="bn"><span class="el">{[d?.element, d?.element2].filter(Boolean).map(e => <i key={e} style={{ '--c': ELEMENT_INFO[e as Element].color }}>{ELEMENT_INFO[e as Element].name}</i>)}</span><b>{v.name ?? d?.name}</b><em>Lv.{v.lv}</em></div>
    <div class="bb"><s style={{ transform: `scaleX(${b.hpr})` }} /><i style={{ transform: `scaleX(${b.hpr})` }} />{v.shield ? <u style={{ width: Math.min(100, v.shield / (v.maxHp || 1) * 100) + '%' }} /> : null}<q style={{ left: '66%' }} class={cx(phase >= 2 && 'past')} /><q style={{ left: '33%' }} class={cx(phase >= 3 && 'past')} /></div>
    <div class="bs">{sub ? <b class="gold">已臣服：投出契符即可结契</b> : <>{(v.au ?? []).map(e => <span key={'a' + e} class="au" style={{ '--c': ELEMENT_INFO[e].color }}>{ELEMENT_INFO[e].name}</span>)}{(v.st ?? []).filter(([i]) => STATUS_SEAL[i]).slice(0, 8).map(([i, n]) => <span key={i} class="au st" style={{ '--c': STATUS_SEAL[i][1] }}>{STATUS_SEAL[i][0]}{n > 1 ? n : ''}</span>)}</>}</div>
  </div>;
}

const PHASE = { calm: ['安定', '灵雾尚未收缩'], shrink: ['收缩', '灵雾正在收拢'], collapse: ['崩塌', '速速撤离！'] } as const;
export function RealmTop({ app }: { app: App }) {
  const s = app.store, r = s.realm.value; beat.value; if (!r) return null; const me = s.me, dc = Math.hypot(r.cx - me.x, r.cz - me.z), out = dc > r.r;
  return <div class={cx('realm', r.phase)}>
    <div class="rt"><b class={cx(r.left < 60 && 'hurry')}>{mmss(r.left)}</b><span>{PHASE[r.phase][0]}</span></div>
    <div class="rm"><b>{s.world.value?.def.name} {TIER[r.tier]}阶</b>{r.pvp && <i class="pvp">争锋</i>}<div class="muts">{r.mutators.map(m => { const d = mutName(m); return d && <span key={m} class={cx('mut on', d.good && 'good')} {...tipProps(() => <><h4>{d.name}</h4>{d.desc}</>)}>{d.name}</span>; })}</div></div>
    {out && <div class="outside"><Ico id="dash" size={16} />身在圈外！安全区在{bearing(r.cx - me.x, r.cz - me.z)} {Math.round(dc - r.r)} 米</div>}
  </div>;
}
export function RealmSide({ app }: { app: App }) {
  const s = app.store, r = s.realm.value; beat.value; if (!r) return null; const me = s.me, used = r.bag.filter(Boolean).length, small = compact.value;
  return <div class="exits">
    <div class="val"><Ico id="bag" size={16} /><b>{num(r.value)}</b><span>灵囊 {used}/{r.bag.length}</span></div>
    {r.extracts.map(e => { const d = Math.hypot(e.x - me.x, e.z - me.z); return <div key={e.id} class={cx('ex', e.state)}><i style={{ transform: `rotate(${Math.atan2(e.x - me.x, -(e.z - me.z))}rad)` }}>↑</i><b>{e.name}</b><em>{Math.round(d)}米</em>{!small && <span>{e.note}</span>}</div>; })}
    {(r.squads.length > 1 || (r.caught?.length ?? 0) > 0) && <div class="sq">{r.squads.map(q => <span key={q.name} class={cx(!q.alive && 'dead')} style={{ '--c': q.color }}>{q.name} {q.alive}</span>)}{r.caught?.length ? <span style={{ '--c': '#e6bd63' }}>结契 {r.caught.length}</span> : null}</div>}
  </div>;
}
export function Leaving({ app }: { app: App }) {
  const r = app.store.realm.value; if (!r?.extracting || route.value) return null;
  return <div class="leaving"><b>撤离引导</b><div class="bar" style={{ height: 10 }}><i style={{ background: 'var(--jade)', transform: `scaleX(${1 - r.extracting.left / r.extracting.total})` }} /></div><span>站定勿动　{Math.ceil(r.extracting.left)} 息</span></div>;
}
/** 裂门集结条：界面关闭后仍可见 */
export function LobbyBar({ app }: { app: App }) { const l = lobby.value; if (!l || route.value?.id === 'rift') return null; return <button class="lobby on" onClick={() => app.ui.open('rift', l.data)}><b>裂门集结 {l.left}</b><span>{l.members.length} 人同行　{TIER[l.tier]}阶</span></button>; }
export function Edges({ app }: { app: App }) { const s = app.store, v = s.vit.value, r = s.realm.value; beat.value; if (!v) return null; const k = v.hp / (v.maxHp || 1), out = r && Math.hypot(r.cx - s.me.x, r.cz - s.me.z) > r.r; return <>{k < 0.32 && v.downed === undefined && <div class="edge hurt" style={{ opacity: 0.35 + (0.32 - k) * 2 }} />}{out && <div class="edge mist" />}{v.ultLeft ? <div class="edge ulte" /> : null}</>; }

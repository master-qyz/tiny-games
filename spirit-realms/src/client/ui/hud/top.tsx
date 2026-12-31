/** 顶部中央：界主血条、秘境计时与状态；以及屏幕边缘的受伤、圈外、倒地氛围 */
import { hostile, capturable } from '../../input/aim';
import { SNARE } from '../../input/snare';
import type { App } from '../../app';
import type { Element } from '../../../shared/types';
import type { CEnt } from '../../state';
import { getSpecies } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { BeastPic, ItemIcon, cx, tipProps } from '../kit';
import { Ico } from '../icons';
import { beat, lobby, mmss, num, route, TIER, touch } from '../local';
import { STATUS_SEAL } from './vitals';
import { bearing } from './minimap';
import { mutName } from './mapdata';

export const bossNow = (app: App): CEnt | null => { const s = app.store; let b: CEnt | null = null, d0 = 58; for (const e of s.ents.values()) if (e.v.k === 'beast' && e.v.boss && e.v.faction !== 'player' && e.v.owner === undefined && e.hpr > 0) { const d = Math.hypot(e.x - s.me.x, e.z - s.me.z); if (d < d0 && (e.hpr < 0.999 || d < 34)) { d0 = d; b = e; } } return b; };
export function BossBar({ app }: { app: App }) {
  beat.value; const b = bossNow(app); if (!b) return null; const v = b.v, d = getSpecies(v.sp ?? ''), sub = v.mood === 'sleep' && b.hpr < 0.02, phase = v.phase ?? 1;
  return <div class={cx('boss', sub && 'sub')} style={{ '--c': d ? ELEMENT_INFO[d.element].color : 'var(--verm)' }}>
    <div class="bn"><span class="el">{[d?.element, d?.element2].filter(Boolean).map(e => <i key={e} style={{ '--c': ELEMENT_INFO[e as Element].color }}>{ELEMENT_INFO[e as Element].name}</i>)}</span><b>{v.name ?? d?.name}</b><em>Lv.{v.lv}</em></div>
    <div class="bb"><s style={{ transform: `scaleX(${b.hpr})` }} /><i style={{ transform: `scaleX(${b.hpr})` }} />{v.shield ? <u style={{ width: Math.min(100, v.shield / (v.maxHp || 1) * 100) + '%' }} /> : null}<q style={{ left: '66%' }} class={cx(phase >= 2 && 'past')} /><q style={{ left: '33%' }} class={cx(phase >= 3 && 'past')} /></div>
    <div class="bs">{sub ? <b class="gold">已臣服：{touch.value ? '点「收服」' : '轻点 T '}即可结契</b> : <>{(v.au ?? []).map(e => <span key={'a' + e} class="au" style={{ '--c': ELEMENT_INFO[e].color }}>{ELEMENT_INFO[e].name}</span>)}{(v.st ?? []).filter(([i]) => STATUS_SEAL[i]).slice(0, 8).map(([i, n]) => <span key={i} class="au st" style={{ '--c': STATUS_SEAL[i][1] }}>{STATUS_SEAL[i][0]}{n > 1 ? n : ''}</span>)}</>}</div>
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
/** 撤离点的说明只留要紧的几个字；走近时才给全句 */
const brief = (note: string) => note === '常开' ? '' : note.replace(/，或.*$/, '').replace(' 后开启', ' 后开').replace(' 后闭合', ' 后关').replace('时隙', '');
export function RealmSide({ app }: { app: App }) {
  const s = app.store, r = s.realm.value; beat.value; if (!r) return null; const me = s.me, used = r.bag.filter(Boolean).length, me0 = s.profile.value?.name ?? '', solo = r.squads.some(q => q.name === me0), foes = r.squads.filter(q => q.name !== '我方' && q.name !== me0 && (solo || !q.name.endsWith(' 的小队'))), caught = r.caught?.length ?? 0;
  const l = r.extracts.map(e => ({ e, d: Math.hypot(e.x - me.x, e.z - me.z) })).sort((a, b) => a.d - b.d);
  return <div class="exits">
    <div class={cx('val', used >= r.bag.length && 'full')}><Ico id="bag" size={17} /><b>{num(r.value)}</b><span>灵囊 {used}/{r.bag.length}</span>{caught > 0 && <span>结契 {caught}</span>}</div>
    {l.map(({ e, d }) => <div key={e.id} class={cx('ex', e.state)}><i style={{ transform: `rotate(${Math.atan2(e.x - me.x, -(e.z - me.z))}rad)` }}>↑</i><b>{e.name}</b><span>{brief(e.note)}</span><em>{Math.round(d)}米</em>{d < 22 && e.note !== brief(e.note) && <small>{e.note}</small>}</div>)}
    {foes.length > 0 && <div class="sq on" {...tipProps(() => <><h4>秘境中的其他人</h4>{foes.map(q => <div key={q.name}>{q.name}　{q.alive ? `尚余 ${q.alive} 人` : '已溃散'}</div>)}</>)}><span>他队</span>{foes.map(q => <u key={q.name} class={cx(!q.alive && 'dead')} style={{ '--c': q.color }}>{q.alive}</u>)}</div>}
  </div>;
}
export function Leaving({ app }: { app: App }) {
  const w = app.store.vit.value?.way, q = app.store.realm.value?.extracting ?? w; if (!q || route.value) return null;
  return <div class="leaving"><b>{w ? `传送到「${w.name}」` : '撤离引导'}</b><div class="bar" style={{ height: 10 }}><i style={{ background: 'var(--jade)', transform: `scaleX(${1 - q.left / q.total})` }} /></div><span>站定勿动　{Math.ceil(q.left)} 息</span></div>;
}
/** 裂门集结条：界面关闭后仍可见 */
export function LobbyBar({ app }: { app: App }) { const l = lobby.value; if (!l || route.value?.id === 'rift') return null; return <button class="lobby on" onClick={() => app.ui.open('rift', l.data)}><b>{l.left > 0 ? `裂门集结 ${l.left}` : '裂门正在成形'}</b><span>{l.members.length} 人同行　{TIER[l.tier]}阶</span></button>; }
export function Edges({ app }: { app: App }) { const s = app.store, v = s.vit.value, r = s.realm.value; beat.value; if (!v) return null; const k = v.hp / (v.maxHp || 1), out = r && Math.hypot(r.cx - s.me.x, r.cz - s.me.z) > r.r; return <>{k < 0.32 && v.downed === undefined && <div class="edge hurt" style={{ opacity: 0.35 + (0.32 - k) * 2 }} />}{out && <div class="edge mist" />}{v.ultLeft ? <div class="edge ulte" /> : null}</>; }

// 普通敌人不因准星路过而弹条。收服对象优先，其次是正在交战的目标。
export function foeNow(app: App): CEnt | undefined {
  const s = app.store, h = app.ctl.hud, sn = h.snare?.value; let enemy: CEnt | undefined, nearest = 24;
  for (const e of s.ents.values()) {
    const v = e.v;
    if (v.boss || !hostile(app, e) || e.hpr <= 0) continue;
    if (sn?.id === e.id) return e;
    if (e.hpr >= .999 && v.mood !== 'angry' && v.k !== 'raider') continue;
    const d = Math.hypot(e.x - s.me.x, e.z - s.me.z);
    if (d < 24 && (d < nearest || e.id === h.target.value)) { enemy = e; nearest = e.id === h.target.value ? 0 : d; }
  }
  return enemy;
}
export function EnemyBar({ app }: { app: App }) {
  beat.value; if (bossNow(app)) return null; const aim = app.store.attaching.value && app.store.trial.value?.aim;
  const enemy = aim ? app.store.ents.get(aim.id) : foeNow(app), sn = app.ctl.hud.snare?.value;
  if (!enemy) return null;
  const v = enemy.v, sp = v.sp && getSpecies(v.sp), ready = sn?.id === enemy.id && sn.state === 'ready';
  return <div class="foe" data-id={enemy.id}>
    {!touch.value && sp && <BeastPic sp={sp.id} shiny={v.shiny} size={44} />}
    <div class="foe-detail"><div class="outline">{sp && <i style={{ '--c': ELEMENT_INFO[sp.element].color }}><Ico id={sp.element} size={15} /></i>}{v.name || (sp && sp.name)} <b class="num">{v.lv}</b></div>
      <div class="bb"><s style={{ transform: `scaleX(${enemy.hpr})` }} /><i style={{ transform: `scaleX(${enemy.hpr})` }} />
        {capturable(enemy) && <q style={{ left: SNARE.hp * 100 + '%' }} />}{v.shield ? <u style={{ width: Math.min(100, v.shield / (v.maxHp || 1) * 100) + '%' }} /> : null}
      </div>
      {ready && <ItemIcon id={sn.item!} size={touch.value ? 24 : 36} />}
    </div>
  </div>;
}

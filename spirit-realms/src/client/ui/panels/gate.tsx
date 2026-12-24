/** 星门：八界画卷、解锁条件、献祭与传送 */
import { useState } from 'preact/hooks';
import type { CondView, GateData } from '../../../shared/protocol';
import { getItem, getSpecies, getWorld } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { BeastPic, Btn, cx, ItemIcon, ItemTip, Panel, tipProps } from '../kit';
import { Ico } from '../icons';
import { Empty, myBag, narrow, Over, type P, Side } from './live/core';
import { Scene } from './live/scene';

/** 条件不足时去哪里努力 */
const HOW: Record<string, string> = { boss: '去它的领地一决高下', tech: '打开科技图谱参悟', quest: '沿着当地人的托付走下去', offer: '凑齐后在此献上', resonance: '到共鸣祭坛以灵阵叩界', codex: '多结识各地灵兽', extract: '从秘境中活着带出信物', cores: '每位界主都守着一枚界核' };
export function Conds({ list }: { list: CondView[] }) { return <ul class="conds">{list.map((c, i) => <li key={i} class={cx(c.ok && 'ok')}><i class="box" /><div class="grow"><span>{c.text}</span>{!c.ok && <em>{HOW[c.t]}</em>}{!c.ok && c.max > 1 && <div class="bar"><i style={{ transform: `scaleX(${c.cur / c.max})` }} /></div>}</div>{c.max > 1 && <b>{c.cur}/{c.max}</b>}</li>)}</ul>; }
export function GatePanel({ app, data, close }: P) {
  const g = data as GateData | undefined, l = g?.worlds ?? [], lv = app.store.profile.value?.lv ?? 1, [sel, setSel] = useState<string | null>(narrow() ? null : (l.find(w => !w.here && w.unlocked && w.lv[1] >= lv) ?? l.find(w => !w.unlocked) ?? l[0])?.id ?? null), cur = l.find(w => w.id === sel), d = cur && getWorld(cur.id), kills = app.store.progress.value.bossKills, boss = d?.boss && getSpecies(d.boss.sp);
  if (!g) return <Panel title="星门" class="ec" width={560} onClose={close}><Empty icon="gate" title="星门沉寂">走近星门再试一次。</Empty></Panel>;
  const bag = myBag(app), has = (id: string) => bag.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
  const near = cur && !cur.unlocked ? Math.max(0, ...cur.groups.map(q => q.filter(c => c.ok).length / q.length)) : 0, gifts = cur?.groups.flat().filter(c => c.items?.some(i => i.given < i.n)) ?? [], can = gifts.some(c => c.items!.some(i => has(i.id) > 0 && i.given < i.n));
  return <><Panel title="星门" class="ec p-gate fullh" width={1120} onClose={close} bodyClass="split" sub={g.world ? '上古遗门' : '自家星门'} right={<span class="jd">已通 {l.filter(w => w.unlocked).length} / {l.length} 界</span>}>
    <div class="worlds scroll">{l.map((w, i) => { const k = Math.max(0, ...w.groups.map(q => q.filter(c => c.ok).length / q.length)); return <button key={w.id} class={cx('world', sel === w.id && 'act', !w.unlocked && 'lock')} onClick={() => setSel(w.id)} onDblClick={() => { if (w.unlocked && !w.here) app.send({ c: 'travel', world: w.id }); }}><Scene id={w.id} dim={!w.unlocked}><span class="ord">{'一二三四五六七八'[i]}</span>{!w.unlocked && <span class="lk"><Ico id="lock" size={20} /></span>}{w.players > 0 && <span class="ppl"><Ico id="party" size={14} />{w.players}</span>}<div class="cap"><b>{w.name}</b><em>{w.lv[0]}–{w.lv[1]} 级</em></div>{w.here && <span class="here">身在此界</span>}{!w.unlocked && k > 0 && <div class="bar"><i style={{ transform: `scaleX(${k})` }} /></div>}</Scene></button>; })}</div>
    <Side open={!!cur} onClose={() => setSel(null)}>{cur && d ? <div key={cur.id}><Scene id={cur.id} class="hero"><div class="cap"><h3>{cur.name}</h3><em>{cur.title}</em></div></Scene>
      <p class="desc">{d.desc}</p>
      <dl class="facts"><div><dt>历练</dt><dd class={cx(cur.lv[0] > lv + 3 && 'bad')}>{cur.lv[0]}–{cur.lv[1]} 级</dd></div><div><dt>体感</dt><dd class={cx((d.temp > 32 || d.temp < 10) && 'bad')}>{d.temp}℃</dd></div></dl>
      {(d.temp > 32 || d.temp < 5) && <p class="note"><Ico id="temp" size={16} />{d.temp > 32 ? '酷热难当，备些凉饮、冰鉴或耐热的灵兽。' : '寒气逼人，备些热汤、暖炉或耐寒的灵兽。'}</p>}
      {boss && <div class="bossline"><BeastPic sp={boss.id} size={48} dim={!kills[boss.id] && !cur.unlocked} /><div><b>{cur.unlocked || kills[boss.id] ? boss.name : '界主未明'}</b><em>{d.boss!.lv} 级{cur.unlocked && <> · {ELEMENT_INFO[boss.element].name}</>}{kills[boss.id] ? ` · 已胜 ${kills[boss.id]} 次` : ''}</em></div></div>}
      {!cur.unlocked && <><h4 class="sub">叩开此界{near > 0 && <small>已成 {Math.round(near * 100)}%</small>}</h4>{cur.groups.map((q, i) => <div key={i}>{i > 0 && <p class="or">或者</p>}<Conds list={q} /></div>)}
        {gifts.map((c, i) => <div class="gifts" key={i}>{c.items!.map(x => <span key={x.id} class={cx(x.given >= x.n && 'ok')} {...tipProps(() => <ItemTip id={x.id} />)}><ItemIcon id={x.id} size={36} /><b>{x.given}/{x.n}</b><em>{getItem(x.id)?.name}，身上有 {has(x.id)}</em></span>)}</div>)}</>}
      <div class="acts">{cur.unlocked ? <Btn kind="pri" class="wide" disabled={cur.here} onClick={() => { app.send({ c: 'travel', world: cur.id }); app.audio.ui('ok'); }}>{cur.here ? '已在此界' : `前往${cur.name}`}</Btn> : <>{gifts.length > 0 && <Btn kind="pri" class="wide" disabled={!can} onClick={() => { app.send({ c: 'offer', world: cur.id }); app.audio.ui('ok'); }}>{can ? '献上' : '尚无可献之物'}</Btn>}{cur.groups.flat().some(c => c.t === 'tech' && !c.ok) && <Btn onClick={() => app.ui.open('tech', { focus: d.unlock.flat().flatMap(c => c.t === 'tech' ? [c.id] : [])[0] })}>查看科技</Btn>}</>}</div>
    </div> : <Empty icon="gate" title="选一界看看">门后各有天地。</Empty>}</Side>
  </Panel><Over /></>;
}

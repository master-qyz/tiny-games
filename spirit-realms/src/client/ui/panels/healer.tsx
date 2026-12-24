/** 灵泉：疗伤与医治灵伤 */
import { getSpecies } from '../../../shared/data';
import { BeastPic, beastName, Btn, Panel } from '../kit';
import { Ico } from '../icons';
import { mmss, num } from '../local';
import { Empty, Over, type P, useSince } from './live/core';

interface HD { hp: number; maxHp: number; cost: number; wounded: { uid: string; sp: string; wound: number; hp: number }[] }
export function HealerPanel({ app, data, id, close }: P) {
  const d = data as HD | undefined, v = app.store.vit.value, el = useSince(d), jade = app.store.profile.value?.jade ?? 0, l = app.store.beasts.value; if (!d) return <Panel title="灵泉" class="ec" width={560} onClose={close}><Empty icon="drop" title="泉水清浅">走近灵泉再试一次。</Empty></Panel>;
  const hp = v?.hp ?? d.hp, max = v?.maxHp ?? d.maxHp, hurt = d.wounded.filter(w => w.wound > 0), tired = d.wounded.filter(w => !(w.wound > 0)), act = (a: string, arg?: string) => { app.send({ c: 'interact', id: id!, act: a, arg }); app.audio.ui('ok'); }, well = hp >= max - 1 && !tired.length;
  return <><Panel title="灵泉" class="ec p-heal" width={640} onClose={close} right={<b class="jd"><Ico id="shop" size={17} />{num(jade)} 灵玉</b>}>
    <div class="spring"><svg viewBox="0 0 560 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="spr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ff0dc" /><stop offset="1" stop-color="#1c6a72" /></linearGradient></defs><rect width="560" height="120" fill="#123236" /><path d="M0 60Q140 34 280 56T560 48V120H0Z" fill="url(#spr)" />{[0, 1, 2].map(i => <ellipse key={i} class={'rip r' + i} cx="280" cy="84" rx={70 + i * 62} ry={9 + i * 7} fill="none" stroke="#e8fff8" stroke-width="2" opacity=".5" />)}<path d="M0 60Q40 38 90 52T150 58Q110 74 60 72T0 80ZM560 48Q520 32 470 46T410 58Q460 70 510 66T560 72Z" fill="#4a5a56" /></svg>
      <div class="hpv"><b>{Math.round(hp)}<em> / {Math.round(max)}</em></b><div class="bar"><i style={{ background: 'var(--hp)', transform: `scaleX(${hp / max})` }} /></div></div></div>
    <div class="row wrap" style={{ margin: '12px 0' }}><span class="grow">掬一捧泉水，伤势与毒火尽消，随行灵兽也会精神焕发。</span><Btn kind="pri" disabled={well} onClick={() => act('heal')}>{well ? '身无伤痛' : '沐泉疗伤'}</Btn></div>
    <h4 class="sub">灵伤<small>每只 {d.cost} 灵玉，也可静养自愈</small></h4>{hurt.length ? <><div class="wounds">{hurt.map(w => { const b = l.find(x => x.uid === w.uid); return <div key={w.uid}><BeastPic sp={w.sp} shiny={b?.shiny} size={50} /><span class="grow"><b>{b ? beastName(b) : getSpecies(w.sp)?.name}</b><em>静养尚需 {mmss(w.wound - el)}</em></span><Btn sm disabled={jade < d.cost} onClick={() => act('wound', w.uid)}>医治</Btn></div>; })}</div>{hurt.length > 1 && <div class="acts"><Btn kind="pri" class="wide" disabled={jade < d.cost} onClick={() => act('wound', 'all')}>{jade >= d.cost * hurt.length ? `全部医治，共 ${d.cost * hurt.length} 灵玉` : jade < d.cost ? '灵玉不足' : `灵玉够医 ${Math.floor(jade / d.cost)} 只`}</Btn></div>}</> : <Empty icon="beasts" title="灵兽皆安">在秘境倒下时，上阵的灵兽会受灵伤，届时可来此医治。</Empty>}
  </Panel><Over /></>;
}

/** 灵泉：疗伤与医治灵伤 */
import { getSpecies } from '../../../shared/data';
import { BeastPic, beastName, Btn, ItemIcon, Num, Page, Panel } from '../kit';
import { Ico } from '../icons';
import { compact, mmss } from '../local';
import { Empty, type P, useSince } from './live/core';
import { Coin, Hero } from './live/items';

interface HD { hp: number; maxHp: number; cost: number; wounded: { uid: string; sp: string; wound: number; hp: number }[] }
export function HealerPanel({ app, data, id, close }: P) {
  const d = data as HD | undefined, v = app.store.vit.value, el = useSince(d), jade = app.store.profile.value?.jade ?? 0, l = app.store.beasts.value;
  if (!d) return <Panel title="灵泉" class="it-pop" width={460} onClose={close}><Empty icon="drop" title="泉水清浅">走近灵泉再试一次。</Empty></Panel>;
  const hp = v?.hp ?? d.hp, max = v?.maxHp ?? d.maxHp, hurt = d.wounded.filter(w => w.wound > 0), tired = d.wounded.filter(w => !(w.wound > 0));
  const act = (a: string, arg?: string) => { app.send({ c: 'interact', id: id!, act: a, arg }); app.audio.ui('ok'); }, well = hp >= max - 1 && !tired.length;
  const heal = <Btn kind={hurt.length && well ? undefined : 'pri'} disabled={well} onClick={() => act('heal')}><Ico id="heart" />{well ? '身无伤痛' : '沐泉疗伤'}</Btn>;
  const health = <div class="it-card"><div class="row"><Ico id="heart" />生命 <Num>{Math.round(hp)} / {Math.round(max)}</Num></div>
    <i class="it-progress"><i style={{ width: hp / max * 100 + '%' }} /></i>
    <p>掬一捧泉水，伤势与毒火尽消，随行灵兽也会精神焕发。</p></div>;
  const coin = <Coin n={jade} />;
  if (!hurt.length) return <Panel title="灵泉" class="it-pop p-heal" width={486} right={coin} onClose={close}>
    <div class="row"><ItemIcon id="dewdrop" size={80} />{health}</div>
    <p><b>灵兽皆安</b>　在秘境倒下时，上阵的灵兽会受灵伤，届时可来此医治。</p>{heal}
  </Panel>;
  const batch = hurt.length > 1 && <Btn class="it-all" kind={well ? 'pri' : undefined} disabled={jade < d.cost} onClick={() => act('wound', 'all')}>
    {jade >= d.cost * hurt.length ? `全部医治，共 ${d.cost * hurt.length} 灵玉` : jade < d.cost ? '灵玉不足' : `灵玉够医 ${Math.floor(jade / d.cost)} 只`}</Btn>;
  const cost = <p>每只 {d.cost} 灵玉，也可静养自愈</p>;
  const right = <><Hero name="沐泉疗伤" art={<ItemIcon id="dewdrop" size={300} />} tag={'随行疲惫 ' + tired.length} />{health}</>;
  return <Page title="灵泉" class="it-page p-heal" onClose={close} chips={coin}
    left={!compact.value && <div class="it-aside"><h4>灵伤 <Num>{hurt.length}</Num></h4>{cost}{batch}</div>} right={right} foot={heal}>
    {compact.value && <div class="it-care">{cost}{batch}</div>}
    <div class="it-wounds">{hurt.map(w => {
      const b = l.find(x => x.uid === w.uid);
      return <div class="it-tile" key={w.uid}><BeastPic sp={w.sp} shiny={b?.shiny} size={104} />
        <span class="it-text">{b ? beastName(b) : getSpecies(w.sp)?.name}<small>静养尚需 {mmss(w.wound - el)}</small></span>
        <Btn disabled={jade < d.cost} onClick={() => act('wound', w.uid)}>医治</Btn></div>;
    })}</div>
  </Page>;
}

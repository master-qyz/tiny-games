import './snare.css';
import type { App } from '../../app';
import { getItem } from '../../../shared/data';
import { BeastPic, Burst, ItemIcon, Keycap } from '../kit';
import { touch } from '../local';
import { holdProps } from '../press';

export function SnareKey({ app }: { app: App }) {
  const v = app.ctl.hud.snare?.value;
  if (!v) return null;
  const press = holdProps(d => app.ctl.press?.('snare', d));
  if (v.state === 'busy') return <div class="snare-note outline">{'结契中' + '·'.repeat(v.step)}</div>;
  // 缺符、囊满：键仍在原处，点一下说明怎么办
  if (v.state !== 'ready') { const why = v.state === 'none' ? '没有契符' : '灵兽囊已满'; return touch.value
    ? <button class="snare off on" data-raw aria-label={'收服：' + why} {...press}><ItemIcon id="talisman1" size={26} /><small>{v.state === 'none' ? '缺契符' : '囊满'}</small></button>
    : <div class="snare-note outline"><Keycap k="T" />{v.state === 'none' ? '没有契符 · 徒手可制' : why + ' · 先放生'}</div>; }
  const sp = app.store.ents.get(v.id)?.v.sp, pct = Math.round(v.odds * 100), ph = touch.value;
  const label = `收服 ${v.name}，成功率 ${pct}%，用${getItem(v.item!)?.name}，剩 ${v.n} 张`;
  return <button class="snare ready on" data-raw aria-label={label} title={label} {...press}>
    <Burst count={ph ? 14 : 17} />
    {ph ? <><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="22.5" fill="var(--ink)" stroke="var(--sun)" stroke-width="4" stroke-dasharray={141.37 * v.odds + ' 150'} transform="rotate(-90 25 25)" /></svg><ItemIcon id={v.item!} size={21} /></> : <><span class="capture-title">收服</span><Keycap k="T" /></>}
    {sp && <BeastPic sp={sp} size={ph ? 37 : 72} />}<strong class="num">{pct}<small>%</small></strong>
  </button>;
}

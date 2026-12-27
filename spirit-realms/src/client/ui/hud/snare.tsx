/**
 * 触屏的「收服」键：打到差不多、有可结契的灵兽时才露面，点一下立刻投符，不动快捷栏。
 * 数据只来自 ctl.hud.snare（谁、成功率、用哪张符、还剩几张），样式全在 snare.css，换皮只改那一处。
 * 键鼠没有这个键，提示写在目标血条上（render/ents/labels.ts）。
 */
import './snare.css';
import type { App } from '../../app';
import type { SnareView } from '../../contract';
import { getItem } from '../../../shared/data';
import { grade } from '../../input/snare';
import { cx, ItemIcon } from '../kit';
import { holdProps } from '../press';

const R = 27, C = 2 * Math.PI * R;
const say = (v: SnareView) => v.state === 'ready' ? `收服 ${v.name}，成功率 ${Math.round(v.odds * 100)}%，用${getItem(v.item!)?.name}，剩 ${v.n} 张` : v.state === 'busy' ? `正与 ${v.name} 结契` : v.state === 'none' ? '收服：没有契符' : '收服：灵兽囊已满';
export function SnareKey({ app }: { app: App }) {
  const v = app.ctl.hud.snare?.value; if (!v) return null; const live = v.state === 'ready';
  return <div class={cx('snare on', v.state, live && grade(v.odds))} role="button" aria-label={say(v)} {...holdProps(d => app.ctl.press?.('snare', d))}>
    <svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r={R} class="t" />{live && <circle cx="30" cy="30" r={R} class="p" stroke-dasharray={`${C * v.odds} ${C}`} />}</svg>
    <b>{v.state === 'busy' ? '结契中' : v.state === 'full' ? '囊满' : '收服'}</b>
    {live ? <><strong>{Math.round(v.odds * 100)}%</strong><span><ItemIcon id={v.item!} size={17} />{v.n}</span></> : v.state === 'busy' ? <i class="dots">{[1, 2, 3].map(i => <u key={i} class={cx(i <= v.step && 'ok')} />)}</i> : v.state === 'none' ? <em>缺契符</em> : <em>先放生</em>}
  </div>;
}

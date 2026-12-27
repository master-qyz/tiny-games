// 见到一条有名字的鱼：一张后台通行证从上面荡下来，挂在画面左边；右边写这一回的成绩和 Dr. Quill 的一页笔记。
// 模态、键盘与点穿防护借 hud-land.ts 的 Cards.show。
import type { AudioApi } from '../audio/api';
import type { MatId } from '../core/types';
import type { Progress } from '../sim/progress/api';
import type { NamedCardInfo, UiApi } from './api';
import { NAMED_MAP } from '../data/named';
import { SPECIES_MAP } from '../data/species';
import { NPCS } from '../data/npcs';
import { T, t } from '../i18n';
import { stars as starOf } from '../sim/progress/economy';
import { h, lenText } from './dom';
import { btn, chip, matLabel, stars } from './dom-kit';
import { pass } from './pass';
import { live } from './string';
import { seaCol } from './theme';
import './named-card.css';

export interface NamedCardDeps { ui: UiApi; audio: AudioApi; progress: Progress; show(card: HTMLElement, fill: (done: (id: string) => void) => () => boolean, minT: number, def: string): Promise<string> }
/** 用时：1:20，不到一分钟写 45 s */
export const secText = (s: number) => { const n = Math.max(1, Math.round(s)), m = Math.floor(n / 60); return m ? `${m}:${String(n % 60).padStart(2, '0')}` : T`${n} s`; };
export function namedCard(d: NamedCardDeps, i: NamedCardInfo): Promise<string> {
  const n = NAMED_MAP.get(i.id), sp = SPECIES_MAP.get(i.id); if (!n || !sp) return Promise.resolve('again'); const s = d.progress.s, seen = s.flags[i.id] ?? 1, who = NPCS[n.by]?.name, str = live({ pin: false, amp: 0.38 });
  const got = i.events.flatMap((e) => (e.k === 'pearl' ? [T`{pearl} +${e.v}`] : e.k === 'mat' ? [T`${matLabel(e.id as MatId)} +${e.n}`] : [])); let full = false; const bar = h('div.nc-bar'), nStar = starOf(i.quality);
  const card = h('div.nc', { style: { '--pc': seaCol(n.region) } }, h('div.nc-str', null, str.el), h('div.nc-l', null, pass(d.ui, n, { stamp: i.first ? undefined : T`MET ×${seen}` })),
    h('div.nc-r', null, h('div.lb.nc-lb', null, i.first ? t('You just met') : t('Good to see you again')), h('h2.tt', null, n.name), h('p.nc-ep', null, n.epithet), h('div.nc-kv', null, h('div', null, h('small', null, t('Length')), h('b.tt.n', null, lenText(n.len))), h('div', null, h('small', null, t('Time|~duration')), h('b.tt.n', null, secText(i.sec))), h('div', null, h('small', null, t('Quality')), stars(nStar))),
      h('blockquote.nc-page', null, h('p', null, n.page), h('footer', null, who && n.by !== 'quill' ? T`Notes by Dr. Quill. Named by ${who}.` : t('Notes by Dr. Quill'))), got.length > 0 && h('div.nc-got', null, got.map((x) => chip(x, { fill: true, col: 'var(--volt)' })))), bar);
  d.audio.play('ui.card.big'); setTimeout(() => str.pluck(0.25, 1.8), 420); const tm = setTimeout(() => { full = true; }, d.ui.settings.calm ? 200 : 900);
  return d.show(card, (done) => {
    const end = (id: string) => { clearTimeout(tm); done(id); }; bar.append(btn(t('Legends|~collection'), () => end('book'), { id: 'book', icon: 'ticket' }), btn(t('Cast again'), () => end('again'), { id: 'again', kind: 'main', first: true, key: ['Space', 'A'] }));
    return () => { const was = full; full = true; return was; };
  }, 0.5, 'again');
}

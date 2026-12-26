// 见成一条有名字的鱼：拓一张，盖上小印，收进名册。模态、键盘与点穿防护借 hud-land.ts 的 Cards.show。
import type { AudioApi } from '../audio/api';
import type { MatId } from '../core/types';
import type { Progress } from '../sim/progress/api';
import type { NamedCardInfo, UiApi } from './api';
import { NAMED_MAP } from '../data/named';
import { SPECIES_MAP } from '../data/species';
import { NPCS } from '../data/npcs';
import { cn, h, lenText } from './dom';
import { btn, matLabel, stars } from './dom-kit';
import { rubbing, sealOf } from './rubbing';
import { stars as starOf } from '../sim/progress/economy';
import './named-card.css';

export interface NamedCardDeps { ui: UiApi; audio: AudioApi; progress: Progress; show(card: HTMLElement, fill: (done: (id: string) => void) => () => boolean, minT: number, def: string): Promise<string> }
/** 用时的读法：一分二十秒 */
export const secText = (s: number) => { const n = Math.max(1, Math.round(s)), m = Math.floor(n / 60); return m ? `${m} 分${n % 60 ? ` ${n % 60} 秒` : '整'}` : `${n} 秒`; };
export function namedCard(d: NamedCardDeps, i: NamedCardInfo): Promise<string> {
  const n = NAMED_MAP.get(i.id), sp = SPECIES_MAP.get(i.id); if (!n || !sp) return Promise.resolve('again'); const s = d.progress.s, seen = s.flags[i.id] ?? 1, boss = i.id.startsWith('yx_'), who = NPCS[n.by]?.name;
  const got = i.events.flatMap((e) => (e.k === 'pearl' ? [`珍珠 +${e.v}`] : e.k === 'mat' ? [`${matLabel(e.id as MatId)} +${e.n}`] : [])), seal = sealOf(n.seal ?? n.name); let full = false;
  const bar = h('div.nc-bar'), card = h('div.ncard', { class: boss ? 'boss' : '' },
    h('div.nc-art', null, rubbing(d.ui, sp, 620, 330), h('div.nc-ins', null, h('b.brush', { class: n.name.length > 4 ? 'long' : '' }, n.name), seal)),
    h('div.nc-data', null, h('div.nc-top', null, i.first ? h('span.nc-first.brush', null, /*brush*/ '头一回') : h('span.nc-again', null, `第${cn(seen)}回见`), h('span', null, n.epithet)),
      h('div.nc-kv', null, h('div', null, h('small', null, '体长'), h('b.n', null, lenText(n.len))), h('div', null, h('small', null, '用时'), h('b.n', null, secText(i.sec))), h('div', null, h('small', null, '品相'), stars(starOf(i.quality)))),
      h('p.nc-page', null, n.page), h('p.nc-by', null, who && n.by !== 'zhuang' ? `名字是${who}起的，这一页是庄先生写的` : '这一页是庄先生写的'), got.length > 0 && h('p.nc-got', null, got.join('　')), bar));
  d.audio.play('ui.card.big'); let stamped = false; const stamp = () => { if (stamped) return; stamped = true; seal.classList.add('on'); d.audio.play('ui.stamp'); }, tm = setTimeout(() => { full = true; stamp(); }, d.ui.settings.calm ? 200 : 1150);
  return d.show(card, (done) => {
    const end = (id: string) => { clearTimeout(tm); done(id); }; bar.append(btn('再抛一竿', () => end('again'), { id: 'again', kind: 'main', first: true }), btn('翻名册', () => end('book'), { id: 'book' }), btn('收竿', () => end('leave'), { id: 'leave', kind: 'quiet' }));
    return () => { const was = full; full = true; card.classList.add('full'); stamp(); return was; };
  }, 0.5, 'again');
}

// 街上和车里用同一只手。挂在真按钮上，跟着按钮的位置和大小走。
import { h } from '../core/util.js';
import { boxOf } from '../core/screen.js';
import { keyed } from '../core/keys.js';
import { icon } from './icons.js';

export const HAND = '<svg viewBox="0 0 48 60"><path d="M14.500 8.500a5.500 5.500 0 0 1 11 0V24l3 .6c1-1.600 4-1.500 5.200.7 1.800-1 4.300 0 4.800 2 2.400-.3 4 1.300 4 3.700v7c0 5-2.500 9-5.500 11H17.500c-2-3-6-8.500-9.800-13.500-2.500-3.600 1.800-7 4.800-4.300l2 2z" fill="#fffaf0" stroke="#3a1d12" stroke-width="2.600" stroke-linejoin="round"/><path d="M28.500 25v6M33.800 26v5.500M38.600 28v5" stroke="#3a1d12" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M15.500 48.500h23a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-23a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z" fill="#ef4a2a" stroke="#3a1d12" stroke-width="2.600"/></svg>';

export class Cue {
  constructor(S, tip) {
    this.S = S; this.hand = h('i.coach-hand',{html:HAND});
    if (tip) { this.line = tip; return; }
    this.line = h('span'); this.check = h('i',icon('check'));
    this.el = h('div.coach-say',{hidden:true,role:'status'},h('b',icon('rabbit')),this.line,this.check);
    S.ui.hud.append(this.el);
  }
  say(text, done = false) {
    if (this.text !== text) { this.text = text; this.line.replaceChildren(...keyed(text)); this.el.hidden = !text; }
    this.check.hidden = !done;
  }
  demo(key, kind, big = false) {
    const S = this.S, I = S.input, road = I.layout === 'escape', move = key === 'run' || key === 'move' || key === 'brake';
    let node = !key ? null : I.touch ? move ? I.base : I.tb[key === 'nitro' ? 'throw' : key] : road ? this.line.querySelector('.kc') : S.hud.e.keys.querySelector('[data-k="' + key + '"]')?.parentNode;
    if (node && !road && !I.touch && !boxOf(node).width) node = this.line.querySelector('.kc') || node;
    if (kind === 'drag' && I.device === 'kbm') kind = 'hold';
    if (node === this.node && kind === this.kind && big === this.big && (!node || this.hand.parentNode === node)) return;
    this.clear(); this.kind = kind; this.big = big; this.node = node;
    if (node) {
      node.classList.add('coach-key'); if (big) node.classList.add('coach-big');
      // 小屏键帽嵌在句子里，换行后手指从末行下面伸出来。只在教新键或切设备时量。
      this.hand.style.top = !I.touch && this.line.contains(node) ? boxOf(this.line).bottom-boxOf(node).top+'px' : '';
      this.hand.dataset.how = kind; node.append(this.hand);
    }
  }
  clear() { this.hand.remove(); this.node?.classList.remove('coach-key','coach-big'); this.node = null; }
  close() { this.clear(); this.el?.remove(); }
}

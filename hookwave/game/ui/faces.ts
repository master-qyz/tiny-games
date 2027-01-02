// 左上角两张小脸：动次在左，阿浪在右。阿浪的脸一直在变；动次那张从头到尾一个样，只多出水滴、空爪子、滑到脖子上的耳机。
import { ART } from '../art';
import { el } from '../dom';
import type { Dong, Lang } from '../story/types';

const KINDS = { dongci: ['ping', 'shui', 'zhua', 'bo'], alang: ['xiao', 'yao', 'jing', 'le'] } as const;
export class Faces {
  readonly e: HTMLElement; private d: HTMLElement; private a: HTMLElement; private at = { d: '', a: '' }; private on = false; private two = false;
  constructor(root: HTMLElement) {
    this.e = el(root, 'div', 'faces'); const one = (w: keyof typeof KINDS) => el(this.e, 'i', '', KINDS[w].map((k) => `<img data-k="${k}" src="${ART[`${w}-${k}`] ?? ''}" alt="" decoding="sync">`).join('')); this.d = one('dongci'); this.a = one('alang'); this.put('d', 'ping', false); this.put('a', 'xiao', false);
  }
  /** 四张叠在一起，只换谁看得见：换脸那一下不用等解码，不闪 */
  private put(w: 'd' | 'a', k: string, pop = true) { if (this.at[w] === k) return; this.at[w] = k; const e = this[w]; for (const i of e.children) i.classList.toggle('on', (i as HTMLElement).dataset.k === k); if (pop && this.on) this.kick(e, 'pop'); }
  private kick(e: HTMLElement, c: string) { e.classList.remove('pop', 'in'); void e.offsetWidth; e.classList.add(c); }
  /** two：动次上了船，他那张才有。露没露变了就回真（圆标要重新让位置） */
  show(on: boolean, two: boolean, lang: Lang, dong: Dong): boolean {
    this.put('a', lang); this.put('d', dong, dong !== 'ping'); if (on === this.on && two === this.two) return false;
    if (on && !this.on) this.kick(this.a, 'in'); if (on && two && !(this.on && this.two)) this.kick(this.d, 'in'); this.on = on; this.two = two; this.e.classList.toggle('on', on); this.e.classList.toggle('two', two); return true;
  }
}

// 提示、横幅、淡入淡出、倒数、一句话教学、片名。横幅排队演出，一次只有一个。
import type { UiApi } from './api';
import type { AudioApi } from '../audio/api';
import { h, wait } from './dom';
import { icon } from './icons';
type Kind = NonNullable<Parameters<UiApi['toast']>[1]>; type BKind = NonNullable<Parameters<UiApi['banner']>[2]>;
const ICON: Record<Kind, string> = { info: 'fish', good: 'check', bad: 'close', gold: 'star', quest: 'quest' }, HOLD: Record<BKind, number> = { region: 3.4, giant: 3, chapter: 3.4, chain: 1.5, soul: 2.4 };
export class Notices {
  readonly toasts = h('div.toasts'); readonly layer = h('div.layer'); readonly fader = h('div.fader'); private q: { t: string; s?: string; k: BKind }[] = []; private busy = false; private teachEl: HTMLElement | null = null; private teachT = 0;
  constructor(private audio: AudioApi) {}
  toast(text: string, kind: Kind = 'info') {
    const last = this.toasts.lastElementChild as HTMLElement | null; if (last && last.dataset.t === text) return; // 连点同一处只留一条
    const e = h(`div.toast.${kind}`, { 'data-t': text }, icon(ICON[kind]), h('span', null, text)); this.toasts.append(e); while (this.toasts.childElementCount > 5) this.toasts.firstElementChild!.remove();
    this.audio.play('ui.toast.' + kind); setTimeout(() => { e.classList.add('bye'); setTimeout(() => e.remove(), 230); }, 1900 + text.length * 70);
  }
  banner(title: string, sub?: string, kind: BKind = 'region') { this.q.push({ t: title, s: sub, k: kind }); void this.pump(); }
  private async pump() {
    if (this.busy) return; this.busy = true;
    for (let b = this.q.shift(); b; b = this.q.shift()) {
      const t = h('div.t', null, b.k === 'region' ? Array.from(b.t).map((c, i) => h('span', { style: { animationDelay: `${i * 0.09}s` } }, c)) : b.t), e = h(`div.banner.over.${b.k}`, null, h('div.in', null, t, b.k === 'region' && h('div.rule'), b.s && h('div.s', null, b.s)));
      this.layer.append(e); this.audio.play('ui.banner.' + b.k); await wait(HOLD[b.k]); e.classList.add('bye'); await wait(0.45); e.remove();
    }
    this.busy = false;
  }
  async fade(v: number, sec: number, color = '#0b1215') { const f = this.fader; f.style.background = color; f.style.transition = `opacity ${sec}s linear`; void f.offsetWidth; f.style.opacity = String(v); f.classList.toggle('on', v > 0.5); await wait(sec); }
  async countdown(n = 3) { const e = h('div.count.over'); this.layer.append(e); for (let i = n; i > 0; i--) { e.replaceChildren(h('b', null, /*brush*/ '零一二三四五'[i]!)); this.audio.play('ui.tick'); await wait(0.62); } e.remove(); }
  teach(o: { ch?: string; title: string; text: string; sec?: number } | null) {
    this.teachEl?.remove(); this.teachEl = null; if (!o) return; this.teachEl = h('div.teach', null, o.ch && h('div.c', null, o.ch), h('div', null, h('b', null, o.title), h('span', null, o.text))); this.layer.append(this.teachEl); this.teachT = o.sec ?? 5;
  }
  tick(dt: number) { if (this.teachEl && (this.teachT -= dt) <= 0) this.teach(null); }
  async logo(sec = 5.2) {
    const e = h('div.logo', null, h('div.logo-t', null, Array.from(/*brush*/ '北冥有鱼').map((c, i) => h('span', { style: { animationDelay: `${0.5 + i * 0.34}s` } }, c))), h('div.logo-s', null)); this.layer.append(e); this.audio.play('ui.logo'); await wait(sec); e.classList.add('bye'); await wait(0.9); e.remove();
  }
}

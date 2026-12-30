// 设置：右上角的舵轮点开一块正的厚纸板，左边是选项，右边是图鉴与用过的招。打开时海面停住。两套界面共用。
import { img } from './art';
import { btn, el } from './dom';
import { LOOKS, LOOK_NAME, type Look } from './look';
import { brief, line as readout, type Stat } from './pace';

export interface Host { onSteady: ((v: boolean) => void) | null; onMute: ((v: boolean) => void) | null; onReset: (() => void) | null; onLook: ((v: Look) => void) | null; onVolume: ((music: number, fx: number) => void) | null; stat: (() => Stat) | null }
export interface Set0 { steady: boolean; mute: boolean; version: string; look?: Look; music?: number; fx?: number }
export class Panel {
  open = false; readonly gear: HTMLButtonElement; readonly dex: HTMLElement; readonly skill: HTMLElement; private t: HTMLElement; private looks: HTMLButtonElement[] = []; private vol: HTMLInputElement[] = []; private sw: Record<string, HTMLElement> = {}; private read: HTMLElement; private ver: HTMLElement; private sure: HTMLElement | null = null; private readT = 0; /** 点一下版本号，画质那行换成给我们看的整行 */ private full = false;
  /** book：要不要图鉴那半边和「重新开始」 */
  constructor(root: HTMLElement, private h: Host, book: boolean) {
    const t = (this.t = el(root, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${img('helm')}</button><div id="veil"></div><section id="menu" role="dialog" aria-label="设置"><header><h2>设置</h2></header><button type="button" id="shut" aria-label="关上">${img('close')}</button><div id="cols"><div id="opts"></div><div id="book"></div></div></section>`)), q = (s: string) => t.querySelector<HTMLElement>(s)!, o = q('#opts'), k = q('#book'); t.dataset.ui = ''; if (!book) t.classList.add('slim'); this.gear = q('#gear') as HTMLButtonElement;
    this.gear.onclick = () => { this.show(!this.open); this.gear.blur(); }; q('#shut').onclick = () => this.show(false); q('#veil').onclick = () => this.show(false); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') this.show(!this.open); });
    t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest<HTMLElement>('button,#veil')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */
    const look = el(o, 'div', '', `<p>${img('i-look')}画质</p><div class="segs"></div>`); look.className = 'look'; for (const v of LOOKS) { const b = el<HTMLButtonElement>(look.lastElementChild as HTMLElement, 'button', '', LOOK_NAME[v]); b.type = 'button'; b.dataset.k = v; b.onclick = () => { this.pick(v); this.h.onLook?.(v); this.readT = 0; b.blur(); }; this.looks.push(b); } this.read = el(look, 'small', '');
    for (const [n, i] of [['音乐', 'i-music'], ['音效', 'i-fx']] as const) { const e = el<HTMLLabelElement>(o, 'label', '', `<p>${img(i)}${n}</p><span class="rail"><input type="range" min="0" max="100" step="1" value="100"></span>`); e.className = 'vol'; const r = e.querySelector('input')!; r.oninput = () => { this.fill(r); this.h.onVolume?.(+this.vol[0]!.value / 100, +this.vol[1]!.value / 100); }; this.vol.push(r); }
    const sw = (id: string, name: string, icon: string, f: (v: boolean) => void) => { const b = el<HTMLButtonElement>(o, 'button', '', `<p>${img(icon)}${name}</p><i></i>`); b.type = 'button'; b.className = 'sw'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; this.sw[id] = b; }; sw('steady', '稳镜头', 'i-steady', (v) => this.h.onSteady?.(v)); sw('mute', '静音', 'i-mute', (v) => this.h.onMute?.(v));
    if (book) { const s = (this.sure = el(o, 'div', 'again', `${btn('重新开始', '', img('i-again'))}<p>收获全清掉，从头来？</p>${btn('清掉', 'c')}${btn('算了')}`)), [a, yes, no] = [...s.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; a.onclick = () => this.ask(true); no.onclick = () => this.ask(false); yes.onclick = () => { this.show(false); this.h.onReset?.(); }; }
    this.dex = el(k, 'div', 'dex'); this.skill = el(k, 'div', 'skill'); this.ver = el(o, 'small', 'ver'); this.ver.onclick = () => { this.full = !this.full; this.readT = 0; };
  }
  private fill(r: HTMLInputElement) { r.parentElement!.style.setProperty('--k', String(+r.value / 100)); }
  private ask(v: boolean) { this.sure?.classList.toggle('sure', v); if (v) this.sure?.scrollIntoView({ block: 'nearest' }); }
  private show(v: boolean) { this.open = v; this.t.classList.toggle('open', v); this.gear.setAttribute('aria-expanded', String(v)); this.ask(false); this.readT = 0; }
  private pick(k: Look) { for (const b of this.looks) b.setAttribute('aria-pressed', String(b.dataset.k === k)); }
  settings(o: Set0) { this.pick(o.look ?? 'auto'); [o.music ?? 1, o.fx ?? 1].forEach((v, i) => { const q = this.vol[i]!; q.value = String(Math.round(v * 100)); this.fill(q); }); this.sw.steady!.setAttribute('aria-checked', String(o.steady)); this.sw.mute!.setAttribute('aria-checked', String(o.mute)); this.ver.textContent = `版本 ${o.version}`; }
  /** 开着的时候半秒报一次现在跑成什么样 */
  tick(rdt: number) { if (!this.open || !this.h.stat || (this.readT -= rdt) > 0) return; this.readT = 0.5; this.read.textContent = (this.full ? readout : brief)(this.h.stat()); }
}

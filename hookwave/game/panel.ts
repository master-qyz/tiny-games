// 设置：右上角的舵轮点开，一块正的厚纸板。打开时海面停住。
import { img } from './art';
import { btn, el } from './dom';
import { LOOKS, LOOK_NAME, type Look } from './look';
import { brief, line as readout, type Stat } from './pace';

export interface Host { onSteady: ((v: boolean) => void) | null; onMute: ((v: boolean) => void) | null; onReset: (() => void) | null; onLook: ((v: Look) => void) | null; onVolume: ((music: number, fx: number) => void) | null; stat: (() => Stat) | null; /** 摇杆断过几回、怎么断的 */ trace?: (full?: boolean) => string; /** 正蓄着力甩竿：这时按 Esc 是反悔，不开设置 */ readonly busy: boolean }
export interface Set0 { steady: boolean; mute: boolean; version: string; look?: Look; music?: number; fx?: number }
export class Panel {
  open = false; readonly gear: HTMLButtonElement; private t: HTMLElement; private looks: HTMLButtonElement[] = []; private vol: HTMLInputElement[] = []; private sw: Record<string, HTMLElement> = {}; private read: HTMLElement; private ver: HTMLElement; private sure: HTMLElement | null = null; private readT = 0; /** 点一下版本号，画质那行换成给我们看的整行 */ private full = false;
  constructor(root: HTMLElement, private h: Host) {
    const t = (this.t = el(root, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${img('helm')}</button><div id="veil"></div><section id="menu" role="dialog" aria-label="设置"><header><b>设置</b></header><button type="button" id="shut" aria-label="关上">${img('close')}</button><div id="cols" class="page"><div id="opts"></div><div id="side"><ul id="how"></ul></div></div></section>`)), q = (s: string) => t.querySelector<HTMLElement>(s)!, o = q('#opts'); t.dataset.ui = ''; this.gear = q('#gear') as HTMLButtonElement;
    this.gear.onclick = () => { this.show(!this.open); this.gear.blur(); }; q('#shut').onclick = () => this.show(false); q('#veil').onclick = () => this.show(false); window.addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat /* 按着不放，系统会一遍遍报 */ || (!this.open && h.busy)) return; this.show(!this.open); });
    t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest<HTMLElement>('button,#veil')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */
    const look = el(o, 'div', '', `<p>${img('i-look')}画质</p><div class="segs"></div>`); look.className = 'look'; for (const v of LOOKS) { const b = el<HTMLButtonElement>(look.lastElementChild as HTMLElement, 'button', '', LOOK_NAME[v]); b.type = 'button'; b.dataset.k = v; b.onclick = () => { this.pick(v); this.h.onLook?.(v); this.readT = 0; b.blur(); }; this.looks.push(b); } this.read = el(look, 'small', '');
    for (const [n, i] of [['音乐', 'i-music'], ['音效', 'i-fx']] as const) { const e = el<HTMLLabelElement>(o, 'label', '', `<p>${img(i)}${n}</p><span class="rail"><input type="range" min="0" max="100" step="1" value="100"></span>`); e.className = 'vol'; const r = e.querySelector('input')!; r.oninput = () => { this.fill(r); this.h.onVolume?.(+this.vol[0]!.value / 100, +this.vol[1]!.value / 100); }; this.vol.push(r); }
    const sw = (id: string, name: string, icon: string, f: (v: boolean) => void) => { const b = el<HTMLButtonElement>(o, 'button', '', `<p>${img(icon)}${name}</p><i></i>`); b.type = 'button'; b.className = 'sw'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; this.sw[id] = b; }; sw('steady', '稳镜头', 'i-steady', (v) => this.h.onSteady?.(v)); sw('mute', '静音', 'i-mute', (v) => this.h.onMute?.(v));
    { const s = (this.sure = el(o, 'div', 'again', `${btn('从头再来', '', img('i-again'))}<p>存的都清掉，从小时候重新来？</p>${btn('从头来', 'c')}${btn('算了')}`)), [a, yes, no] = [...s.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; a.onclick = () => this.ask(true); no.onclick = () => this.ask(false); yes.onclick = () => { this.show(false); this.h.onReset?.(); }; }
    this.ver = el(o, 'small', 'ver'); this.ver.onclick = () => { this.full = !this.full; this.readT = 0; };
  }
  private fill(r: HTMLInputElement) { r.parentElement!.style.setProperty('--k', String(+r.value / 100)); }
  private ask(v: boolean) { this.sure?.classList.toggle('sure', v); if (v) this.sure?.scrollIntoView({ block: 'nearest' }); }
  /** 两只手怎么用：换了家伙就跟着换 */
  hands(html: string) { this.t.querySelector('#how')!.innerHTML = html; }
  private show(v: boolean) { this.open = v; this.t.classList.toggle('open', v); this.gear.setAttribute('aria-expanded', String(v)); this.ask(false); this.readT = 0; }
  private pick(k: Look) { for (const b of this.looks) b.setAttribute('aria-pressed', String(b.dataset.k === k)); }
  settings(o: Set0) { this.pick(o.look ?? 'auto'); [o.music ?? 1, o.fx ?? 1].forEach((v, i) => { const q = this.vol[i]!; q.value = String(Math.round(v * 100)); this.fill(q); }); this.sw.steady!.setAttribute('aria-checked', String(o.steady)); this.sw.mute!.setAttribute('aria-checked', String(o.mute)); this.ver.textContent = `版本 ${o.version}`; }
  /** 开着的时候半秒报一次现在跑成什么样 */
  tick(rdt: number) { if (!this.open || !this.h.stat || (this.readT -= rdt) > 0) return; this.readT = 0.5; const t = this.h.trace?.(this.full); this.read.textContent = (this.full ? readout : brief)(this.h.stat()) + (t ? `\n${t}` : ''); /* 临时：摇杆断过就直接写出来，截图就能看 */ }
}

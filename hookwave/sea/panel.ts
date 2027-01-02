// 一块正的厚纸板，两页：图鉴（左上角那本书点开）和设置（右上角的舵轮点开）。打开时海面停住。
// 图鉴：六种鱼四档花色，外加内湾那条大金的，一共二十五格。没钓过的只有黑影和问号；点一格，底下说它的影子怎么游、怎么引。
import type { Coat, Tally, Temper, Trick } from './api';
import { fishArt, img } from './art';
import { btn, el } from './dom';
import { LOOKS, LOOK_NAME, type Look } from './look';
import { brief, line as readout, type Stat } from './pace';
import { NICK } from './spec';

/** 花色四档 */
export const COAT = ['常见', '少见', '稀有', '星辰'] as const;
const KINDS = ['plain', 'double', 'feint', 'dive', 'high', 'skip'] as const satisfies readonly Temper[], BIG = '大金', HUGE = '海霸王';
/** 图鉴里除了六种脾气，还有两条大家伙：内湾的大金、远海的海霸王 */
type Who = Temper | 'big' | 'huge';
export const TITAN: Record<'mahi' | 'mako', [string, string]> = { mahi: [BIG, 'f-big'], mako: [HUGE, 'f-huge'] };
const titan = (t: Who): t is 'big' | 'huge' => t === 'big' || t === 'huge', face = (t: Who, c: number) => (t === 'big' ? 'f-big' : t === 'huge' ? 'f-huge' : fishArt(t, c));
/** 影子怎么游、怎么引它：没钓过的也写着，照着影子去找 */
const HABIT: Record<Who, [string, string]> = { plain: ['直来直去，不怕船', '拖着饵慢慢走'], double: ['来来回回地折返', '拖着饵走，别冲太快'], feint: ['走走停停，最怕船', '甩远一点，静静等'], dive: ['又大又黑，贴着船底', '饵放近处，等它上来'], high: ['一窜一窜', '点一下，让饵蹦起来'], skip: ['飞快地直穿过去', '点一下，让饵蹦起来'], big: ['金灿灿的，就在内湾里', '先把那条小船拖出来'], huge: ['远海最大的那团黑影，偶尔才来', '三段都要扛住，断了线它也不走远'] };
/** 还没钓着过的那一列，顶上不写名字，写它的影子怎么游：海里看见了对得上 */
const GAITS: Record<Temper, string> = { plain: '直来', double: '折返', feint: '走停', dive: '贴底', high: '一窜', skip: '直穿' };
/** 这一格钓过几条。老存档里只记了脾气没记花色，那些都算常见的 */
export const caught = (T: Tally, t: Who, c: Coat): number => { if (t === 'big') return +(T.bestMahi > 1.9); if (t === 'huge') return T.giants ?? 0; const n = T.coats[`${t}${c}`] ?? 0; return c ? n : Math.max(n, (T.tempers[t] ?? 0) - (T.coats[`${t}1`] ?? 0) - (T.coats[`${t}2`] ?? 0) - (T.coats[`${t}3`] ?? 0)); };
export const CELLS = KINDS.length * 4 + 2;
/** 集了几格 */
export const filled = (T: Tally) => { let n = (caught(T, 'big', 3) ? 1 : 0) + (caught(T, 'huge', 3) ? 1 : 0); for (const t of KINDS) for (let c = 0; c < 4; c++) if (caught(T, t, c as Coat)) n++; return n; };
/** 用出过的本事：名字，和刚才是怎么成的 */
export const TRICK: Record<Trick, [string, string]> = { turn: ['擦身翻', '它冲得正直，从侧面一拽'], yank: ['硬拽上来', '趁它躲在船底，按住不放'], reel: ['磨到没劲', '它一喘你就收'], breach: ['引它跳空', '它顶上来，船早拐开了'], pillar: ['绕柱绊倒', '线绕着柱子一绷'], wave: ['飞天一拽', '冲上浪尖，飞起来那下按住'], crash: ['骗它撞柱', '冲你冲过了头，撞石头上'], aircatch: ['凌空接住', '没等落水就进了船'], steal: ['大鱼吃小鱼', '钩上那条被一口吞了'], hop: ['飞过浅礁', '浪把船送了过去'] };
const TRICKS = Object.keys(TRICK) as Trick[];

export interface Host { onSteady: ((v: boolean) => void) | null; onMute: ((v: boolean) => void) | null; onReset: (() => void) | null; onLook: ((v: Look) => void) | null; /** 临时：受击外头那层音波三选一，选定就撤 */ onWave: ((v: number) => void) | null; onVolume: ((music: number, fx: number) => void) | null; stat: (() => Stat) | null; /** 摇杆断过几回、怎么断的 */ trace?: (full?: boolean) => string; /** 正蓄着力甩竿：这时按 Esc 是反悔，不开设置 */ readonly busy: boolean }
export interface Set0 { steady: boolean; mute: boolean; version: string; look?: Look; music?: number; fx?: number; wave?: number }
export class Panel {
  open = false; readonly gear: HTMLButtonElement; private dex: HTMLElement; private skill: HTMLElement; private tabs: HTMLButtonElement[] = []; private T: Tally | null = null; /** 图鉴里点着哪一格 */ private at: [Who, Coat] = ['plain', 0]; /** 收获变过，下回打开再重排 */ private stale = true; private t: HTMLElement; private looks: HTMLButtonElement[] = []; private hits: HTMLButtonElement[] = []; private vol: HTMLInputElement[] = []; private sw: Record<string, HTMLElement> = {}; private read: HTMLElement; private ver: HTMLElement; private sure: HTMLElement | null = null; private readT = 0; /** 点一下版本号，画质那行换成给我们看的整行 */ private full = false;
  constructor(root: HTMLElement, private h: Host) {
    const t = (this.t = el(root, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${img('helm')}</button><div id="veil"></div><section id="menu" role="dialog" aria-label="图鉴与设置"><header role="tablist"><button type="button" role="tab" data-p="dex">图鉴</button><button type="button" role="tab" data-p="cols">设置</button></header><button type="button" id="shut" aria-label="关上">${img('close')}</button><div id="dex" class="page"></div><div id="cols" class="page"><div id="opts"></div><div id="side"><div id="skill"></div><ul id="how"></ul></div></div></section>`)), q = (s: string) => t.querySelector<HTMLElement>(s)!, o = q('#opts'); t.dataset.ui = ''; this.gear = q('#gear') as HTMLButtonElement; this.dex = q('#dex'); this.skill = q('#skill'); this.tabs = [...t.querySelectorAll<HTMLButtonElement>('[role=tab]')]; for (const b of this.tabs) b.onclick = () => { this.page(b.dataset.p as 'dex'); b.blur(); };
    this.gear.onclick = () => { if (!this.open) this.page('cols'); this.show(!this.open); this.gear.blur(); }; q('#shut').onclick = () => this.show(false); q('#veil').onclick = () => this.show(false); window.addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat /* 按着不放，系统会一遍遍报 */ || (!this.open && h.busy)) return; if (!this.open) this.page('cols'); this.show(!this.open); });
    this.dex.onclick = (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (!c) return; this.at = [c.dataset.t as Temper, +c.dataset.c! as Coat]; for (const b of this.dex.querySelectorAll('[data-t]')) b.classList.toggle('at', b === c); this.tell(); c.blur(); };
    t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest<HTMLElement>('button,#veil')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */
    const look = el(o, 'div', '', `<p>${img('i-look')}画质</p><div class="segs"></div>`); look.className = 'look'; for (const v of LOOKS) { const b = el<HTMLButtonElement>(look.lastElementChild as HTMLElement, 'button', '', LOOK_NAME[v]); b.type = 'button'; b.dataset.k = v; b.onclick = () => { this.pick(v); this.h.onLook?.(v); this.readT = 0; b.blur(); }; this.looks.push(b); } this.read = el(look, 'small', ''); { const hit = el(o, 'div', '', '<p>音波</p><div class="segs"></div>'); hit.className = 'look hits'; '123'.split('').forEach((v, i) => { const b = el<HTMLButtonElement>(hit.lastElementChild as HTMLElement, 'button', '', v); b.type = 'button'; b.onclick = () => { this.wave(i + 1); this.h.onWave?.(i + 1); b.blur(); }; this.hits.push(b); }); }
    for (const [n, i] of [['音乐', 'i-music'], ['音效', 'i-fx']] as const) { const e = el<HTMLLabelElement>(o, 'label', '', `<p>${img(i)}${n}</p><span class="rail"><input type="range" min="0" max="100" step="1" value="100"></span>`); e.className = 'vol'; const r = e.querySelector('input')!; r.oninput = () => { this.fill(r); this.h.onVolume?.(+this.vol[0]!.value / 100, +this.vol[1]!.value / 100); }; this.vol.push(r); }
    const sw = (id: string, name: string, icon: string, f: (v: boolean) => void) => { const b = el<HTMLButtonElement>(o, 'button', '', `<p>${img(icon)}${name}</p><i></i>`); b.type = 'button'; b.className = 'sw'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; this.sw[id] = b; }; sw('steady', '稳镜头', 'i-steady', (v) => this.h.onSteady?.(v)); sw('mute', '静音', 'i-mute', (v) => this.h.onMute?.(v));
    { const s = (this.sure = el(o, 'div', 'again', `${btn('重新开始', '', img('i-again'))}<p>收获全清掉，从头来？</p>${btn('清掉', 'c')}${btn('算了')}`)), [a, yes, no] = [...s.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; a.onclick = () => this.ask(true); no.onclick = () => this.ask(false); yes.onclick = () => { this.show(false); this.h.onReset?.(); }; }
    this.ver = el(o, 'small', 'ver'); this.ver.onclick = () => { this.full = !this.full; this.readT = 0; };
  }
  private fill(r: HTMLInputElement) { r.parentElement!.style.setProperty('--k', String(+r.value / 100)); }
  private ask(v: boolean) { this.sure?.classList.toggle('sure', v); if (v) this.sure?.scrollIntoView({ block: 'nearest' }); }
  /** 两只手怎么用：换了家伙就跟着换 */
  hands(html: string) { this.t.querySelector('#how')!.innerHTML = html; }
  /** 直接翻到图鉴 */
  book() { this.page('dex'); this.show(true); }
  private page(p: 'dex' | 'cols') { for (const b of this.tabs) b.setAttribute('aria-selected', String(b.dataset.p === p)); this.t.dataset.p = p; }
  /** 收获变了就告诉它；fresh 是刚到手的那一格，下回翻开先看它 */
  tally(T: Tally, fresh?: [Who, Coat]) { this.T = T; this.stale = true; if (fresh) this.at = fresh; }
  private fill0(T: Tally) {
    this.stale = false; const cell = (t: Who, c: Coat) => { const n = caught(T, t, c), a = this.at[0] === t && this.at[1] === c; return `<button type="button" class="c${c}${n ? '' : ' no'}${a ? ' at' : ''}" data-t="${t}" data-c="${c}" aria-label="${n ? (t === 'big' ? BIG : t === 'huge' ? HUGE : NICK[t] + COAT[c]) : '没钓过'}">${img(face(t, n ? c : 0))}${n ? (n > 1 ? `<i>×${n}</i>` : '') : '<b>？</b>'}</button>`; };
    this.dex.innerHTML = `<p><b>${filled(T)}</b>/${CELLS} 格</p><div class="grid"><span></span>${KINDS.map((t) => `<em${T.tempers[t] ? '' : ' class="un"'}>${T.tempers[t] ? NICK[t] : GAITS[t]}</em>`).join('')}${([0, 1, 2, 3] as const).map((c) => `<strong class="c${c}">${COAT[c]}</strong>${KINDS.map((t) => cell(t, c)).join('')}`).join('')}</div><footer><div class="tell"></div>${cell('big', 3).replace('c3', 'gold')}${cell('huge', 3).replace('c3', 'deep')}</footer>`; this.tell();
    const n = TRICKS.filter((k) => T.tricks[k]).length; this.skill.innerHTML = `<h3>${img('i-trick')}用过的招<b>${n}/${TRICKS.length}</b></h3>` + TRICKS.map((k) => (T.tricks[k] ? `<span>${TRICK[k][0]}</span>` : '<span class="no">？？？</span>')).join('');
  }
  /** 底下那一条：点着的这格是谁、怎么找 */
  private tell() {
    const T = this.T, [t, c] = this.at, e = this.dex.querySelector<HTMLElement>('.tell'); if (!T || !e) return; const n = caught(T, t, c), big = titan(t), known = titan(t) ? n > 0 : !!T.tempers[t], h = HABIT[t];
    e.innerHTML = `<div class="${t === 'huge' ? 'deep' : big ? 'gold' : `c${c}`}${n ? '' : ' no'}">${img(face(t, n ? c : 0))}</div><section><h4>${known ? (t === 'big' ? BIG : t === 'huge' ? HUGE : NICK[t]) : '？？？'}${big ? '' : `<i class="c${c}">${COAT[c]}</i>`}<small>${n ? (t === 'big' ? `最大 ${T.bestMahi.toFixed(2)} 米` : `钓过 ${n} 条`) : '还没钓到'}</small></h4><p>${h[0]}</p><p>${h[1]}</p></section>`;
  }
  private show(v: boolean) { if (v && this.stale && this.T) this.fill0(this.T); this.open = v; this.t.classList.toggle('open', v); this.gear.setAttribute('aria-expanded', String(v)); this.ask(false); this.readT = 0; }
  private pick(k: Look) { for (const b of this.looks) b.setAttribute('aria-pressed', String(b.dataset.k === k)); }
  private wave(k: number) { this.hits.forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === k))); }
  settings(o: Set0) { this.wave(o.wave ?? 1); this.pick(o.look ?? 'auto'); [o.music ?? 1, o.fx ?? 1].forEach((v, i) => { const q = this.vol[i]!; q.value = String(Math.round(v * 100)); this.fill(q); }); this.sw.steady!.setAttribute('aria-checked', String(o.steady)); this.sw.mute!.setAttribute('aria-checked', String(o.mute)); this.ver.textContent = `版本 ${o.version}`; }
  /** 开着的时候半秒报一次现在跑成什么样 */
  tick(rdt: number) { if (!this.open || !this.h.stat || (this.readT -= rdt) > 0) return; this.readT = 0.5; const t = this.h.trace?.(this.full); this.read.textContent = (this.full ? readout : brief)(this.h.stat()) + (t ? `\n${t}` : ''); /* 临时：摇杆断过就直接写出来，截图就能看 */ }
}

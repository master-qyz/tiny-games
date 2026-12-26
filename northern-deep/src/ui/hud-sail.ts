// 航行、抛竿、港口三个 HUD。航行像一张摊在画面边缘的海图注记：上缘罗盘带，左下船况，其余留给海。
import type { HarborHudInfo, CastHudInfo, SailHudInfo, UiSettings, UiApi } from './api';
import type { AudioApi } from '../audio/api';
import type { Progress } from '../sim/progress/api';
import { clamp, damp, wrapPi } from '../core/math';
import { SPECIES_MAP } from '../data/species';
import { clock, cls, empty, h, num, shichen, sty, svg, txt } from './dom';
import { icon } from './icons';
import { faceSvg } from './portrait';
import { npc } from './dialog';
import { fishSvg } from './portrait-fish';
import { C, KAI, fit, inkText, type View } from './theme';
import type { Layout, Touch } from './touch';
import type { StringView } from './hud-string';
import './hud-sail.css';
const WX: Record<string, string> = { clear: '晴', cloudy: '多云', mist: '雾', rain: '雨', storm: '风暴', snow: '雪', aurora: '极光', ash: '落灰', still: '无风' };
const MARK: Record<string, string> = { zone: 'fish', harbor: 'dock', quest: 'quest', birds: 'bird', shadow: 'fish', bottle: 'bottle', crate: 'crate', lord: 'crown', giant: 'crown', whale: 'fish', home: 'home', pin: 'pin' };
const KEY: Record<string, string> = { cast: '空格', dock: 'F', map: 'M', eye: 'V', anchor: 'X', bag: 'B', quest: 'J', dex: 'G', pause: 'Esc', reelin: 'R' };
/** 风级：蒲福 */
const beaufort = (v: number) => { const i = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5].findIndex((x) => v < x); return i < 0 ? 10 : i; };
export class SailHud {
  readonly el = h('div.hud.hud-sail'); private cv = h('canvas.tape'); private g!: CanvasRenderingContext2D; private w = 460; private k = 1; private dpr = 1; private L!: Layout;
  private place_ = h('div.s-place'); private sub = h('div.s-sub'); private when = h('div.s-when', null, h('span.wx'), h('span.tm.n'), h('span.wd')); private windArrow = svg('<svg viewBox="0 0 24 24" class="ico wa"><path d="M12 20V4.500M12 4.500l-4.500 5M12 4.500l4.500 5"/></svg>');
  private speed = h('div.s-speed', null, h('b.n'), h('span', null, '节')); private thr = h('div.s-thr', null, h('i'), h('u')); private depth = h('div.s-depth', null, icon('depth'), h('b.n'), h('span', null, '米深')); private hold = h('div.s-hold', null, icon('crate'), h('b.n')); private obj = h('div.s-obj', null, h('i'), h('span')); private hint = h('div.s-hint.over'); private pr = h('div.s-pr'); private prKey = ''; private wxKey = ''; private spd = 0; private depthS = 0;
  constructor(private touch: Touch, private act: (a: string) => void) { this.el.append(h('div.s-top.over', null, this.cv, this.obj), h('div.s-left.over', null, this.place_, this.sub, this.when), h('div.s-low.over', null, h('div.s-row', null, this.thr, this.speed), h('div.s-row', null, this.depth, this.hold)), this.hint, this.pr); this.when.lastElementChild!.append(this.windArrow, h('span.wl')); }
  place(L: Layout, v: View, set: UiSettings) { this.L = L; this.k = v.k; this.dpr = v.dpr; this.w = Math.min(460 * v.k, v.w * 0.42); this.g = fit(this.cv, this.w, 46 * v.k, v.dpr); cls(this.el, 'touching', L.touch); const low = this.el.querySelector<HTMLElement>('.s-low')!; low.style.cssText = L.touch ? `bottom:${v.h - L.stick.y + L.stick.r + 16}px;${set.lefty ? 'right' : 'left'}:${(set.lefty ? v.safe.r : v.safe.l) + 22}px` : ''; }
  update(i: SailHudInfo, dt: number) {
    this.tape(i); const z = i.zone ?? i.region.name; txt(this.place_, z); txt(this.sub, i.zone ? i.region.name : i.region.sub); const e = i.env; if (this.wxKey !== e.weather) { this.wxKey = e.weather; const w = this.when.children[0]!; empty(w); w.append(icon(e.weather === 'clear' && (e.time < 5.5 || e.time > 19) ? 'moon' : e.weather), WX[e.weather] ?? ''); }
    txt(this.when.children[1]!, `${i.day ? `第 ${i.day} 日  ` : ''}${shichen(e.time)}  ${clock(e.time)}`); sty(this.windArrow, 'transform', `rotate(${((i.yaw - e.windDir) * 180 / Math.PI).toFixed(0)}deg)`); txt(this.when.querySelector('.wl')!, `${beaufort(e.wind)} 级风`);
    this.spd = damp(this.spd, Math.abs(i.speed) * 1.944, 6, dt); this.depthS = damp(this.depthS, i.depth, 5, dt); txt(this.speed.children[0]!, this.spd.toFixed(1)); txt(this.depth.children[1]!, Math.round(this.depthS)); cls(this.depth, 'warn', i.depth < 2.500); txt(this.hold.children[1]!, `${i.hold[0]} / ${i.hold[1]}`); cls(this.hold, 'warn', i.hold[0] >= i.hold[1]);
    const t = i.throttle; sty(this.thr.children[0] as HTMLElement, 'transform', `scaleY(${clamp(Math.abs(t)).toFixed(2)})`); cls(this.thr, 'rev', t < 0); txt(this.obj.children[1]!, i.objective ?? ''); cls(this.obj, 'on', !!i.objective); txt(this.hint, i.hint ?? ''); cls(this.hint, 'on', !!i.hint);
    const pk = i.prompt.map((p) => p.act + p.label).join('|') + this.L.touch; if (pk !== this.prKey) { this.prKey = pk; empty(this.pr); const first = i.prompt[0]; this.touch.actId = first?.act ?? null; this.touch.actLabel = first?.label ?? null; i.prompt.forEach((p, n) => { if (this.L.touch && n === 0) return; this.pr.append(h('button.pill.s-p', { onclick: () => this.act(p.act) }, !this.L.touch && h('em.key', null, p.key ?? KEY[p.act] ?? 'F'), h('span', null, p.label))); }); }
  }
  /** 罗盘带：正中是船头；标记按方位滑动，出界的贴边 */
  private tape(i: SailHudInfo) {
    const { g, w, k } = this, H = 46 * k, span = 1.250, cx = w / 2; g.clearRect(0, 0, w, H); const X = (a: number) => cx + (a / span) * (w / 2 - 14 * k); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.beginPath(); for (let d = 0; d < 360; d += 5) { const a = wrapPi(i.yaw + (d * Math.PI) / 180); if (Math.abs(a) > span) continue; const x = X(a), big = d % 45 === 0, mid = d % 15 === 0; g.moveTo(x, 20 * k); g.lineTo(x, (big ? 30 : mid ? 27 : 24) * k); } g.lineWidth = 2.800 * k; g.strokeStyle = 'rgba(9,16,19,.38)'; g.stroke(); g.lineWidth = 1.300 * k; g.strokeStyle = C.paper; g.stroke();
    '北东南西'.split('').forEach((c, j) => { const a = wrapPi(i.yaw + (j * Math.PI) / 2); if (Math.abs(a) > span) return; g.font = `${Math.round((j ? 15 : 18) * k)}px ${KAI}`; inkText(g, c, X(a), 9 * k, j ? C.paper : C.hot, 3.200 * k, 0.7); }); ['东北', '东南', '西南', '西北'].forEach((c, j) => { const a = wrapPi(i.yaw + Math.PI / 4 + (j * Math.PI) / 2); if (Math.abs(a) > span) return; g.font = `13px ${KAI}`; inkText(g, c, X(a), 9 * k, 'rgba(241,241,234,.75)', 3 * k, 0.6); });
    for (const m of i.markers) { const dx = m.x - i.x, dz = m.z - i.z, a = wrapPi(i.yaw - Math.atan2(-dx, -dz)), d = Math.hypot(dx, dz), out = Math.abs(a) > span, x = X(clamp(a, -span, span)), c = m.main ? C.hot : C.paper; g.globalAlpha = m.main ? 1 : clamp(1.300 - d / 1500, 0.4, 1); g.beginPath(); const y = 36 * k, s = (m.main ? 5.500 : 4) * k; if (out) { const q = Math.sign(a); g.moveTo(x + q * s, y); g.lineTo(x - q * s, y - s); g.lineTo(x - q * s, y + s); } else { g.moveTo(x, y - s * 1.150); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.150); g.lineTo(x - s, y); } g.closePath(); g.lineWidth = 3 * k; g.strokeStyle = 'rgba(9,16,19,.7)'; g.stroke(); g.fillStyle = c; g.fill(); if (m.main || (!out && Math.abs(a) < 0.12)) { g.font = `13px ${KAI}`; g.textAlign = out ? (a > 0 ? 'right' : 'left') : 'left'; inkText(g, `${m.label && !m.main ? m.label + ' ' : ''}${Math.round(d)} 米`, x + (out ? -Math.sign(a) * 12 * k : 9 * k), y, c, 3 * k, 0.7); g.textAlign = 'center'; } g.globalAlpha = 1; }
    g.beginPath(); g.moveTo(cx, 17 * k); g.lineTo(cx - 5 * k, 11 * k); g.moveTo(cx, 17 * k); g.lineTo(cx + 5 * k, 11 * k); g.moveTo(cx, 17 * k); g.lineTo(cx, 32 * k); g.lineWidth = 5 * k; g.strokeStyle = 'rgba(9,16,19,.5)'; g.stroke(); g.lineWidth = 2 * k; g.strokeStyle = C.gold; g.stroke();
  }
}
export class CastHud {
  readonly el = h('div.hud.hud-cast'); private list = h('div.c-list'); private lk = ''; private dep = h('div.c-depth', null, h('div.dr', null, h('i'), h('b', null, h('span.n'))), h('small', null, '海底')); private bait = h('button.c-bait.pill', { onclick: () => this.act('baitbox') }); private tip = h('div.c-tip.over'); private L!: Layout; private v!: View; private t = 0; private lastNib = false;
  constructor(readonly string: StringView, private touch: Touch, private progress: Progress, private act: (a: string) => void) { this.dep.append(h('button.rbtn.up', { onclick: () => act('depth-'), 'aria-label': '浅一些' }, icon('up')), h('button.rbtn.dn', { onclick: () => act('depth+'), 'aria-label': '深一些' }, icon('down'))); this.el.append(h('div.f-shade'), string.canvas, h('div.c-left.over', null, h('div.c-h', null, '水情'), this.list), h('div.c-right.over', null, this.dep), this.bait, this.tip); }
  place(L: Layout, v: View, set: UiSettings) { this.L = L; this.v = v; this.string.calm = set.calm; this.string.place({ ...L, str: { ...L.str, y: v.h - v.safe.b - (v.short ? 40 : 96) * L.k } }, v.w, v.h, v.dpr); cls(this.el, 'touching', L.touch); this.lk = ''; }
  update(i: CastHudInfo, dt: number) {
    this.t += dt; const wait = i.state === 'wait', S = this.string; S.mode = i.state === 'power' ? 'power' : 'idle'; S.power = damp(S.power, i.state === 'power' ? i.power : 0, i.state === 'power' ? 22 : 30, dt); if (i.nibble && !this.lastNib) S.pluck(0.72, 7); if (i.state === 'fly' && S.power > 0.3) S.pluck(0.5, 12 * S.power); this.lastNib = !!i.nibble; S.draw({ tension: wait ? 0.3 : 0.55, lo: 0.4, hi: 0.8, zone: 'loose', hp: 1, hpMax: 1, vib: i.vib ?? (wait ? 0.05 : 0), hook: 0, out: i.dist, reel: 0, heat: 0, ice: 0, shock: 0 }, dt);
    for (const s of ['aim', 'power', 'fly', 'wait']) cls(this.el, 'st-' + s, i.state === s); const key = i.table.slice(0, 5).map((x) => x.sp + x.known + Math.round(x.p * 20)).join() + i.zone; if (key !== this.lk) { this.lk = key; empty(this.list); const top = Math.max(0.01, ...i.table.map((x) => x.p)); for (const x of i.table.slice(0, this.v.short ? 4 : 5)) { const sp = SPECIES_MAP.get(x.sp); if (!sp) continue; this.list.append(h('div.c-f', { class: x.known ? '' : 'unk' }, h('div.pic', null, svg(fishSvg(sp.look, { sil: !x.known }))), h('div', null, h('span', null, x.known ? sp.name : '没见过'), h('i', { style: { transform: `scaleX(${clamp(x.p / top).toFixed(2)})` } })))); } if (!i.table.length) this.list.append(h('div.c-none', null, '这里没什么动静')); }
    const f = clamp(i.depth / Math.max(1, i.maxDepth)); sty(this.dep, '--d', f.toFixed(3)); txt(this.dep.querySelector('b span')!, `${i.depth < 10 ? i.depth.toFixed(1) : Math.round(i.depth)} 米`); const b = i.bait ?? '空钩'; if (this.bait.dataset.k !== b) { this.bait.dataset.k = b; empty(this.bait); this.bait.append(icon('bait'), h('span', null, b)); }
    const T = this.L.touch; txt(this.tip, i.state === 'aim' ? (T ? '按住「抛竿」蓄力，松手抛出' : '按住空格蓄力，松开抛出　W S 调深浅') : i.state === 'power' ? `${Math.round(i.dist)} 米` : wait ? (i.nibble ? '它在试探，先别动' : '听弦') : ''); cls(this.tip, 'big', i.state === 'power'); cls(this.tip, 'hot', !!i.nibble && wait); this.touch.actId = i.state === 'aim' || i.state === 'power' ? 'cast' : null; this.touch.actLabel = '抛竿'; void this.progress;
  }
}
/** 港口：左侧一列去处，右侧留给港口的景 */
export class HarborHud {
  readonly el = h('div.hud.hud-harbor'); private name = h('div.brush.h-name'); private sub = h('div.h-sub'); private list = h('div.h-list'); key = '';
  constructor(private act: (a: string) => void, private audio: AudioApi, private ui: Pick<UiApi, 'toast'>) { this.el.append(h('div.h-in.over', null, this.name, this.sub, this.list)); }
  update(i: HarborHudInfo) {
    txt(this.name, i.name); txt(this.sub, `${shichen(i.env.time)}　${WX[i.env.weather] ?? ''}${i.sub ? '　' + i.sub : ''}`); const k = i.items.map((x) => x.act + x.label + x.badge + (x.off ?? '')).join(); if (k === this.key) return; this.key = k; empty(this.list);
    for (const x of i.items) { const n = npc(x.npc); this.list.append(h('button.h-it', { class: x.off ? 'no' : '', 'data-f': x.act, onclick: () => { if (x.off) { this.audio.play('ui.deny'); this.ui.toast(x.off, 'bad'); } else { this.audio.play('ui.tap'); this.act(x.act); } } }, h('span.fc', null, n ? svg(faceSvg(n.face, 'calm', n.color)) : icon(MARK[x.act] ?? (x.act === 'leave' ? 'sail' : 'pin'))), h('span.tx', null, h('b', null, x.label), x.note && h('small', null, x.note)), x.badge && h('i.bd', { class: x.badge }, x.badge === 'new' ? '新' : x.badge === 'ready' ? '可交' : '有事'))); }
  }
}
/** 右上：等级、钱、常用入口 */
export class Corner {
  readonly el = h('div.corner'); private info = h('div.k-info.over', null, h('span.lv', null, h('b.n'), h('i')), h('span', null, icon('coin'), h('b.n')), h('span.pe', null, icon('pearl'), h('b.n'))); private btns: Record<string, HTMLElement> = {}; private mode = '';
  constructor(private act: (a: string) => void, private progress: Progress) { const b = h('div.k-btn'); for (const [id, ic, t] of [['map', 'compass', '海图'], ['bag', 'crate', '行囊'], ['quest', 'quest', '事项'], ['dex', 'book', '图鉴'], ['eye', 'eye', '分水镜'], ['pause', 'pause', '暂停']] as const) { const e = h('button.rbtn', { 'aria-label': t, title: `${t}　${KEY[id] ?? ''}`, onclick: () => this.act(id) }, icon(ic)); this.btns[id] = e; b.append(e); } this.el.append(this.info, b); }
  setMode(m: string, touch: boolean, short: boolean) { const key = m + touch + short; if (this.mode === key) return; this.mode = key; const show: Record<string, string[]> = { sail: short ? ['map', 'bag', 'eye', 'pause'] : ['map', 'bag', 'quest', 'dex', 'eye', 'pause'], harbor: ['map', 'bag', 'quest', 'dex', 'pause'], cast: ['eye', 'pause'], fight: ['eye', 'pause'] }, l = show[m] ?? []; for (const k in this.btns) cls(this.btns[k]!, 'off', !l.includes(k)); cls(this.info, 'on', m === 'sail' || m === 'harbor'); cls(this.el, 'on', l.length > 0); }
  tick() { const s = this.progress.s; txt(this.info.querySelector('.lv b')!, `${s.lv} 级`); const it = this.info.children; txt(it[1]!.lastElementChild!, num(s.coin)); txt(it[2]!.lastElementChild!, s.pearl); cls(it[2]!, 'on', s.pearl > 0); }
  badge(id: string, on: boolean) { const e = this.btns[id]; if (!e) return; const d = e.querySelector('i.dot'); if (on && !d) e.append(h('i.dot')); else if (!on) d?.remove(); }
}

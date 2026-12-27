// 航行 HUD 与右上角常用钮。左上一块写「在哪、什么时候、多深」，正中一根弦当罗盘，右下油门滑轨挂着速度，旁边是唯一的大键。
// 抛竿在 hud-cast.ts，港口在 hud-harbor.ts，从这里转出，index.ts 不必改。
import type { SailHudInfo, UiSettings } from './api';
import type { Progress } from '../sim/progress/api';
import { clamp, damp, wrapPi } from '../core/math';
import { GEARS } from '../world/sail';
import { T, t } from '../i18n';
import { clock, cls, depthText, empty, h, num, sty, txt } from './dom';
import { btn, cap, gl, rich } from './dom-kit';
import { icon, iconPath } from './icons';
import { capOf, keyName } from './keymap';
import { strings } from './string';
import { C, F, fit, inkText, type View } from './theme';
import type { Layout, Touch } from './touch';
import './hud-sail.css';
export { CastHud } from './hud-cast'; export { HarborHud } from './hud-harbor';

export const WX: Record<string, string> = { clear: t('Clear|~weather'), cloudy: t('Cloudy|~weather'), mist: t('Fog|~weather'), rain: t('Rain|~weather'), storm: t('Storm|~weather'), snow: t('Snow|~weather'), aurora: t('Aurora|~weather'), ash: t('Ashfall|~weather'), still: t('Calm|~weather') };
/** 天气图标：晴夜用月亮 */
export const wxIcon = (w: string, time: number) => icon(w === 'clear' && (time < 5.5 || time > 19) ? 'moon' : w);
const MARK: Record<string, string> = { zone: 'fish', harbor: 'dock', quest: 'quest', birds: 'bird', shadow: 'fish', bottle: 'bottle', crate: 'crate', lord: 'crown', giant: 'crown', whale: 'fish', home: 'home', pin: 'pin' };
/** 罗盘只放三类：主线、自己插的标记与去处、最近的鱼群。同一类只留最近的一个 */
const KIND: Record<string, string> = { zone: 'fish', birds: 'fish', shadow: 'fish', whale: 'fish', harbor: 'port', home: 'port', pin: 'pin', lord: 'big', giant: 'big', quest: 'quest', bottle: 'quest', crate: 'quest' };
type Mark = SailHudInfo['markers'][number] & { d: number; a: number };
export function pickMarks(i: Pick<SailHudInfo, 'x' | 'z' | 'yaw' | 'markers'>): Mark[] {
  const best = new Map<string, Mark>(); let n = 0;
  for (const m of i.markers) { const dx = m.x - i.x, dz = m.z - i.z, d = Math.hypot(dx, dz), a = wrapPi(i.yaw - Math.atan2(-dx, -dz)), k = m.main ? `main${n++}` : KIND[m.kind] ?? 'quest', o = best.get(k); if (!o || d < o.d) best.set(k, { ...m, d, a }); }
  return [...best.values()].sort((a, b) => +!!a.main - +!!b.main || b.d - a.d);
}
/** 触屏的提示由触控层画大键；次要的几颗仍由这里画 */
const PAD: Record<string, string> = { cast: 'A' }, PADS = ['X', 'Y'];

export class SailHud {
  readonly el = h('div.hud.hud-sail'); private cv = h('canvas.s-tape'); private g!: CanvasRenderingContext2D; private w = 460; private k = 1; private dpr = 1; private L!: Layout;
  private place_ = h('div.s-place.tt.over'); private wx = h('span.s-wx'); private tm = h('b.n'); private windI = icon('up', 's-wa'); private wind = h('b.n'); private dep = h('b.n'); private hold = h('b.n'); private depE = h('span', null, icon('depth'), this.dep); private holdE = h('span', null, icon('crate'), this.hold);
  /** 字幕原本居中；右下的按钮长过来（地名、别的语言）就往另一边挪开 */
  private aside() {
    const b = this.pr.parentElement!, W = this.el.clientWidth, c = W / 2, left = b.offsetLeft < c / 2, gap = 24; // 剩下的地方不够一行就折行，不许贴到屏边
    sty(this.hint, '--hw', b.offsetWidth ? `${Math.max(160, (left ? W - b.offsetLeft - b.offsetWidth : b.offsetLeft) - 2 * gap)}px` : '100vw'); const n = this.hint.offsetWidth / 2; sty(this.hint, '--hx', `${b.offsetWidth ? Math.round(left ? Math.max(0, b.offsetLeft + b.offsetWidth + gap - (c - n)) : Math.min(0, b.offsetLeft - gap - (c + n))) : 0}px`);
  }
  private hk = '';
  private obj = h('div.s-obj', null, h('i', null, icon('quest')), h('b.tt.n'), h('span')); private hint = h('div.s-hint.over'); private pr = h('div.s-pr'); private prKey = ''; private wxKey = ''; private spd = 0; private depthS = 0; private objT = '';
  private spdN = h('b.n'); private thr = h('div.s-thr', null, h('div.s-rail', null, h('u'), GEARS.map((g) => h('i', { style: { bottom: `${railOf(g) * 100}%` } }))), h('div.s-spd', null, this.spdN, h('small', null, t('kn|~knots, speed unit'))));
  constructor(private touch: Touch, private act: (a: string) => void) {
    this.el.append(h('div.floor'), this.cv, h('div.s-left', null, this.place_, h('div.s-bar', null, h('span', null, this.wx, this.tm), h('span', null, this.windI, this.wind), this.depE, this.holdE), this.obj), this.hint, h('div.s-act', null, this.pr), this.thr);
  }
  place(L: Layout, v: View, set: UiSettings) {
    this.L = L; this.k = v.k; this.dpr = v.dpr; const side = (v.short ? 262 : 392) * v.k + Math.max(v.safe.l, v.safe.r); this.w = Math.max(200 * v.k, Math.min(640 * v.k, v.w - 2 * side)); /* 右上那排钮占这么宽，罗盘居中，两边都让开 */ this.g = fit(this.cv, this.w, 74 * v.k, v.dpr);
    cls(this.el, 'touching', L.touch); this.prKey = ''; const s = this.el.style; if (!L.touch) { for (const p of ['--tx', '--ty', '--ax', '--ay']) s.removeProperty(p); return; }
    // 触屏：滑轨和大键由触控层画，这里只把速度挂在滑轨顶上，把次要提示摞在大键上头
    const e = (x: number) => (set.lefty ? x : v.w - x), tr = L.throttle; s.setProperty('--tx', `${e(tr.x + (set.lefty ? -1 : 1) * tr.w / 2)}px`); s.setProperty('--ty', `${v.h - (tr.y - tr.h / 2) + 6}px`); s.setProperty('--ax', `${e(L.act.x + (set.lefty ? -1 : 1) * L.act.r)}px`); s.setProperty('--ay', `${v.h - (L.act.y - L.act.r) + 14}px`);
  }
  update(i: SailHudInfo, dt: number) {
    const e = i.env; txt(this.place_, i.zone ?? i.region.name); const wk = e.weather + (e.time < 5.5 || e.time > 19); if (this.wxKey !== wk) { this.wxKey = wk; this.wx.replaceChildren(wxIcon(e.weather, e.time)); this.wx.title = WX[e.weather] ?? ''; }
    txt(this.tm, clock(Math.floor(e.time * 6) / 6)); sty(this.windI, 'transform', `rotate(${((i.yaw - e.windDir) * 180 / Math.PI).toFixed(0)}deg)`); txt(this.wind, T`${Math.round(e.wind * 1.94384)} kn`);
    this.spd = damp(this.spd, Math.abs(i.speed) * 1.94384, 6, dt); this.depthS = damp(this.depthS, i.depth, 5, dt); txt(this.spdN, Math.round(this.spd)); txt(this.dep, depthText(this.depthS)); cls(this.depE, 'warn', i.depth < 2.5); txt(this.hold, `${i.hold[0]}/${i.hold[1]}`); cls(this.holdE, 'warn', i.hold[0] >= i.hold[1]);
    const f = railOf(i.throttle); sty(this.thr, '--f', f.toFixed(3)); sty(this.thr, '--f0', railOf(Math.min(0, i.throttle)).toFixed(3)); cls(this.thr, 'rev', i.throttle < -0.02);
    const marks = pickMarks(i), main = marks.find((m) => m.main), o = i.objective ?? ''; if (o !== this.objT) { this.objT = o; this.obj.lastElementChild!.replaceChildren(...rich(o)); } txt(this.obj.children[1]!, main ? depthText(main.d) : ''); cls(this.obj, 'on', !!o); txt(this.hint, i.hint ?? ''); cls(this.hint, 'on', !!i.hint); const hk = this.prKey + (i.hint ?? '') + this.w; if (hk !== this.hk) { this.hk = hk; this.aside(); } this.tape(i, marks);
    const P0 = i.prompt[0]; this.touch.actId = P0?.act ?? null; this.touch.actLabel = P0?.label ?? null; // 离开航行时会被清空，所以每帧都写，不跟着下面的缓存走
    const pk = i.prompt.map((p) => p.act + p.label + p.key).join('|') + this.L.touch; if (pk === this.prKey) return; this.prKey = pk; empty(this.pr); let n = 0;
    // 头一条是主行动：最靠近拇指、唯一的 coral；其余往上摞
    i.prompt.forEach((p, j) => { const pad = PAD[p.act] ?? PADS[n++] ?? ''; if (this.L.touch && j === 0) return; const b = btn(p.label.replace(/\u3000/g, ' '), () => this.act(p.act), { kind: j === 0 ? 'main' : 'line', key: [p.act === 'cast' ? keyName('strike') : capOf(p.key ?? 'F'), pad], id: p.act }); b.classList.add('s-b'); this.pr.prepend(b); });
  }
  /** 罗盘：一根活的弦，正中是船头。方位刻在弦下，去处是坐在弦上的圆片，出界的贴边并带箭头 */
  private tape(i: SailHudInfo, marks: Mark[]) {
    const { g, w, k } = this, span = 1.3, cx = w / 2, y0 = 34 * k, X = (a: number) => cx + (a / span) * (w / 2 - 26 * k), B = strings.bands, tm = performance.now() / 1000; g.clearRect(0, 0, w, 74 * k); g.textAlign = 'center'; g.textBaseline = 'middle';
    const wave = (x: number) => { const u = x / w, e = Math.sin(Math.PI * u); return y0 + e * k * (B[0] * 3.4 * Math.sin(u * 9 + tm * 3) + B[1] * 2.6 * Math.sin(u * 21 - tm * 5) + B[3] * 1.6 * Math.sin(u * 47 + tm * 8)); };
    const p = new Path2D(); for (let x = 0; x <= w; x += 6) p[x ? 'lineTo' : 'moveTo'](x, wave(x)); const fade = (c: string, a: number) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, c + '00'); q.addColorStop(0.16, c + hex(a)); q.addColorStop(0.84, c + hex(a)); q.addColorStop(1, c + '00'); return q; };
    g.lineWidth = 9 * k; g.strokeStyle = fade(C.ink, 0.8); g.stroke(p); g.lineWidth = 2.6 * k; g.strokeStyle = fade(C.live, 1); g.stroke(p);
    const busy = marks.map((m) => X(clamp(m.a, -span, span)));
    for (let d = 0; d < 360; d += 15) { const a = wrapPi(i.yaw + (d * Math.PI) / 180); if (Math.abs(a) > span) continue; const x = X(a), al = clamp((1 - Math.abs(a) / span) * 4), lab = d % 45 === 0 ? DIR[d / 45]! : ''; g.globalAlpha = al; const y = wave(x); if (lab) { if (busy.some((q) => Math.abs(q - x) < 19 * k)) { g.globalAlpha = 1; continue; } const card = d % 90 === 0; g.font = `900 ${(card ? 19 : 14) * k}px ${F.title}`; inkText(g, lab, x, y - 15 * k, d === 0 ? C.live : C.foam, 3 * k); } g.beginPath(); g.moveTo(x, y + 5 * k); g.lineTo(x, y + (lab ? 11 : 8) * k); g.lineWidth = 5 * k; g.strokeStyle = 'rgba(7,20,39,.7)'; g.stroke(); g.lineWidth = 1.8 * k; g.strokeStyle = C.foam; g.stroke(); } g.globalAlpha = 1;
    for (const m of marks) {
      const out = Math.abs(m.a) > span, x = X(clamp(m.a, -span, span)), y = wave(x), r = (m.main ? 14 : 12) * k; g.globalAlpha = m.main ? 1 : clamp(1.4 - m.d / 1800, 0.55, 1);
      if (out) { const q = Math.sign(m.a), e = x + q * (r + 9 * k); g.beginPath(); g.moveTo(e, y); g.lineTo(e - q * 7 * k, y - 6 * k); g.lineTo(e - q * 7 * k, y + 6 * k); g.closePath(); g.lineWidth = 5 * k; g.strokeStyle = 'rgba(7,20,39,.85)'; g.stroke(); g.fillStyle = m.main ? C.live : C.foam; g.fill(); }
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = m.main ? C.live : 'rgba(7,20,39,.92)'; g.fill(); if (m.main) { g.lineWidth = 3 * k; g.strokeStyle = 'rgba(7,20,39,.85)'; g.stroke(); }
      const z = (r * 1.25) / 24; g.save(); g.translate(x - 12 * z, y - 12 * z); g.scale(z, z); g.lineWidth = 2.6; g.strokeStyle = g.fillStyle = m.main ? C.ink : C.foam; g.stroke(iconPath(MARK[m.kind] ?? 'pin')); g.restore();
      if (m.main || out || Math.abs(m.a) < 0.16) { g.font = `900 ${15 * k}px ${F.title}`; inkText(g, depthText(m.d), clamp(x, 26 * k, w - 26 * k), y + r + 11 * k, m.main ? C.live : C.foam, 3 * k); } g.globalAlpha = 1;
    }
    g.beginPath(); g.moveTo(cx - 6 * k, 2 * k); g.lineTo(cx + 6 * k, 2 * k); g.lineTo(cx, 10 * k); g.closePath(); g.lineWidth = 6 * k; g.strokeStyle = 'rgba(7,20,39,.85)'; g.stroke(); g.fillStyle = C.foam; g.fill();
  }
}
const hex = (a: number) => Math.round(a * 255).toString(16).padStart(2, '0');
const DIR = [t('N|~compass north'), t('NE|~compass'), t('E|~compass east'), t('SE|~compass'), t('S|~compass south'), t('SW|~compass'), t('W|~compass west'), t('NW|~compass')];
/** 油门 → 滑轨上的位置（与触控层的滑轨同一条曲线）：下面 24% 是倒车 */
function railOf(v: number) { return v < 0 ? 0.24 * (1 + v / 0.35) : 0.24 + v * 0.76; }

/** 右上：等级、钱、常用入口 */
export class Corner {
  readonly el = h('div.corner'); private lv = h('b.n'); private coin = h('b.n'); private pearl = h('b.n'); private pe = h('span', null, gl('pearl'), this.pearl); private info = h('div.k-info', null, h('span.lv', null, this.lv), h('span', null, gl('clam'), this.coin), this.pe); private btns: Record<string, HTMLElement> = {}; private mode = '';
  constructor(private act: (a: string) => void, private progress: Progress) {
    const b = h('div.k-btn'); for (const [id, ic, name, key, pad] of [['map', 'map', t('Tour map'), 'M', '⧉'], ['quest', 'quest', t('Quests'), 'J', ''], ['bag', 'rod', t('Loadout'), 'B', ''], ['dex', 'book', t('Fish-dex'), 'G', ''], ['eye', 'eye', t('Split View'), 'V', 'RS'], ['pause', 'pause', t('Pause|~menu'), 'Esc', '☰']] as const) { const e = h('button.rbtn', { 'aria-label': name, title: `${name} (${key})`, onclick: () => this.act(id) }, icon(ic), cap(key, pad || undefined)); this.btns[id] = e; b.append(e); }
    this.el.append(this.info, b);
  }
  setMode(m: string, touch: boolean, short: boolean, tiny = false) {
    const key = m + touch + short + tiny; if (this.mode === key) return; this.mode = key; const show: Record<string, string[]> = { sail: short ? ['map', 'quest', 'eye', 'pause'] : ['map', 'quest', 'bag', 'dex', 'eye', 'pause'], harbor: ['map', 'quest', 'bag', 'dex', 'pause'], cast: ['eye', 'pause'], fight: tiny ? ['pause'] : ['eye', 'pause'] }, l = show[m] ?? [];
    for (const k in this.btns) cls(this.btns[k]!, 'off', !l.includes(k)); cls(this.info, 'on', (m === 'sail' && !short) || m === 'harbor'); cls(this.el, 'on', l.length > 0);
  }
  tick() { const s = this.progress.s; txt(this.lv, T`LV ${s.lv}`); txt(this.coin, num(s.coin)); txt(this.pearl, num(s.pearl)); cls(this.pe, 'on', s.pearl > 0); }
  badge(id: string, on: boolean) { const e = this.btns[id]; if (!e) return; const d = e.querySelector('i.dot'); if (on && !d) e.append(h('i.dot')); else if (!on) d?.remove(); }
}

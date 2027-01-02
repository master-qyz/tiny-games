import { ECO } from '../data/tune/eco.js';
import '../ui/coach.css';
import { CROSS, BYWAY } from '../data/tune.js';
// 撤离 HUD：赃款、路线、驾驶台（dash.js）、险情提示、终局计时。
// 主次：车速与车况在下面一块表里 > 赃款 > 路线；预警是路牌，重大事件是红飘带，终局是一张计时牌。提示什么时候亮、亮哪一块归 say.js，两侧的飘字归 floats.js。
import { PACE } from '../data/tune/quality.js';
import { h, money, clamp } from '../core/util.js';
import { key, keyed } from '../core/keys.js';
import { L } from '../i18n.js';
import { icon } from '../ui/icons.js';
import { Dash } from './dash.js';
import './escape.css';

const svg = (vb, d) => `<svg viewBox="${vb}">${d}</svg>`;
const ARROW = svg('0 0 24 24', '<path d="M12 1.500l9.500 11h-6V22h-7v-9.500h-6z"/>'), CHEV = svg('0 0 24 40', '<path d="M2 2h9l11 18-11 18H2l11-18z"/>');
const TRAIN = svg('0 0 24 24', '<path fill-rule="evenodd" d="M7 2h10a3.500 3.500 0 013.500 3.500V15A3.500 3.500 0 0117 18.500l2 3h-2.600l-1.300-2H8.900l-1.300 2H5l2-3A3.500 3.500 0 013.500 15V5.500A3.500 3.500 0 017 2zM6 6v5h5V6zm7 0v5h5V6zM7.500 13.500a1.400 1.400 0 100 2.800 1.400 1.400 0 000-2.800zm9 0a1.400 1.400 0 100 2.800 1.400 1.400 0 000-2.800z"/>');
const HOUSE = svg('0 0 24 24', '<path d="M12 2.500L1.500 11.500h3V21h5.700v-6h3.600v6h5.700v-9.500h3z"/>');
const raw = (html, c = '') => h('i.ic' + (c ? '.' + c : ''), { html });

/** 一次性动效（WAAPI：重播不用强制重排）。只用 scale / translate / rotate，不动各元素自己的 transform */
const STILL = !!matchMedia?.('(prefers-reduced-motion: reduce)').matches, POP = 'cubic-bezier(.2, 1.7, .4, 1)';
const FX = {
  pop: [[{ scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1 }], 260, POP], sign: [[{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], 260, 'ease-in-out', 3],
  call: [[{ scale: .94, opacity: 0 }, { scale: 1, opacity: 1 }], 200], combo: [[{ translate: '0 5px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 200],
  gust: [[{ scale: 1 }, { scale: 1.34 }, { scale: 1 }], 380, 'ease-in-out', 3], gain: [[{ filter: 'brightness(1)' }, { filter: 'brightness(2.2) drop-shadow(0 0 4px currentColor)', offset: .25 }, { filter: 'brightness(1)' }], 520],
  hit: [[{ scale: 1.26, translate: '5px 0', color: '#ff6a4a' }, { scale: 1.2, translate: '-5px 0', offset: 0.25 }, { scale: 1.1, translate: '4px 0', color: '#ff6a4a', offset: 0.55 }, { scale: 1, translate: '0 0' }], 440],
  ram: [[{ opacity: 1 }, { opacity: 0.25, offset: 0.16 }, { opacity: 1, offset: 0.3 }, { opacity: 0.25, offset: 0.46 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], 800, 'linear'], ramL: [[{ translate: '-34px 0' }, { translate: '26px 0' }], 270, 'ease-out', 3], ramR: [[{ translate: '34px 0' }, { translate: '-26px 0' }], 270, 'ease-out', 3],
  vig: [[{ opacity: 0.75 }, { opacity: 0 }], 380], vigB: [[{ opacity: 1 }, { opacity: 0 }], 760], knock: [[{ translate: '0 0' }, { translate: '-6px 3px' }, { translate: '5px -2px' }, { translate: '-3px 1px' }, { translate: '0 0' }], 300, 'linear'],
};
const play = (el, name) => { const [k, duration, easing = 'ease-out', iterations = 1] = FX[name]; el.animate(k, { duration: STILL ? 1 : duration, easing, iterations }); };

export class Hud {
  constructor(g) {
    this.g = g; this._c = new Map(); const run = g.run, hint = (name, cls) => h('div.eh-key.' + cls, key(name), h('span')); // 触屏、键盘、手柄三套提示都建好，换设备时图标自己换、样式表管显隐
    this.dash = new Dash(Math.max(120, g.van.top0 * g.van.dispK * 1.42),g.engine.coarse);
    this.el = h('div.eh', h('div.eh-scrim'), (this.splat = h('div.eh-cream')),
      (this.edgeL = h('div.eh-edge.l', h('div', raw(CHEV), raw(CHEV)))), (this.edgeR = h('div.eh-edge.r', h('div', raw(CHEV), raw(CHEV)))),
      (this.vig = h('div.eh-vig', { hidden: !!g.engine.coarse })),
      h('div.eh-top',
        h('div.eh-loot', { hidden: g.bare }, h('small', L('车上货值', 'Cargo value')), (this.cash = h('b.num'))),
        h('div.eh-mid',
          h('div.eh-prog', (this.track = h('div.eh-track', h('div.eh-fw', (this.fill = h('i.f'))), this._ticks())), (this.pin = h('div.eh-pin', h('span', icon('tab_van')))), raw(HOUSE, 'home')),
          h('div.eh-dist', (this.distL = h('span', L('距安全屋 ', 'Safehouse '))), (this.dist = h('b.num')))),
        h('div.eh-right', h('div.eh-want', (this.stars = h('div.eh-stars', { role: 'img', 'aria-label': L(`通缉 ${run.stars} 星`, `Wanted level ${run.stars}`) }, Array.from({ length: 5 }, (_, i) => icon('star', i < run.stars ? 'on' : 'off')))), (this.wind = this._wind(g.wind))),
          h('button.eh-pause', { 'aria-label': L('暂停', 'Pause'), onclick: () => g.game.pause(true) }, icon('pause')))),
      (this.mirror = h('div.eh-mirror', { 'aria-hidden': 'true' }, h('i.gl'))),
      (this.stack = h('div.eh-stack',
        (this.fin = h('div.eh-fin', { hidden: true })),
        (this.callEl = h('div.eh-call', { hidden: true }, (this.callA = raw(ARROW)), h('div', (this.callT = h('b')), (this.callS = h('span'))))),
        (this.noteEl = h('div.eh-note', { hidden: true }, icon('siren'), (this.noteT = h('span')))),
        (this.warnEl = h('div.eh-warn', { hidden: true }, h('span.sg', (this.warnA = raw(ARROW))), (this.warnT = h('b')))),
        (this.lock = h('div.eh-lock', { hidden: true }, h('span', h('i', L('探照灯', 'Spotlight')), L('锁定', ' locked')), h('div.ebar', (this.lockF = h('i'))))),
        (this.tip = h('div.eh-tip', { hidden: true })))),
      (this.combo = h('div.eh-combo', { hidden: true }, (this.comboN = h('b')), (this.comboC = h('span.num')))),
      (this.bust = h('div.eh-bust', { hidden: true }, h('b', L('被包围！', 'Boxed in!')), h('span.hw', keyed(L('轮着狂按 {nitro} {action} 冲出去', 'Mash {nitro} and {action} to break out'))), h('div.ebar', (this.bustF = h('i'))))),
      this.dash.el,
      h('div.eh-keys', (this.kN = hint('nitro', 'n')), (this.kC = hint('action', 'c')), (this.kO = hint('tool', 'o')), (this.k2 = hint('tool2','o')), (this.k3 = hint('tool3','o'))));
    this.tools = { tool:this.kO, tool2:this.k2, tool3:this.k3 };
    this.kN.lastChild.textContent = L('氮气', 'Nitro'); this.labels(null);
    const w=g.ways;
    if(w?.active && !w.easy) {
      const plate=l=>h('b'+(l.fast?'.near':''),raw(ARROW),h('span',l.label,h('small',l.fast?L('路窄，跑得快，有奖金','Narrow · Fast · Bonus'):L('绕一点，开得稳','Longer · Easier'))));
      this.stack.append(this.split=h('div.eh-split',{hidden:true},plate(w.left),plate(w.right)));
      const at=s=>s/g.plan.total*100+'%';
      this.track.append(h('i.eh-divide',{style:{left:at(w.a),width:at(w.b-w.a)}}));
      this.stack.append(this.flank=h('div.eh-flank',{hidden:true},icon('siren'),raw(CHEV)));
      this.el.prepend(this.linen=h('div.eh-linen'));
    }
    g.ui.hud.append(this.el);
    this.hpGhost = 1; this.cashV = 0; this.edge = 0; this.tick = 0;
  }
  splashWay(sheet) {
    if(!this.linen) return;
    this.linen.classList.toggle('mud',!sheet);
    this.linen.animate([{opacity:0,translate:'0 60%'},{opacity:.88,translate:'0 0',offset:.16},{opacity:.76,offset:.72},{opacity:0,translate:'0 -65%'}],{duration:BYWAY.sheet*1000,easing:'ease-out'});
  }
  _ticks() { const P = this.g.plan; return P.sections.slice(1).map((s) => h('i.t' + (s.type === 'finale' ? '.end' : ''), { style: { left: (s.s0 / P.total) * 100 + '%' } })); }
  /** 风声：星星底下一行小字加五格，搬得越勤亮得越多；没有风声就不画 */
  _wind(w) { return w?.lv ? h('div.eh-wind', { role: 'img', 'aria-label': L(`风声 ${w.lv} 级，${w.name}`, `Heat ${w.lv}, ${w.name}`) }, icon('siren'), h('b', L('风声', 'Heat')), h('span.pips', Array.from({ length: w.max }, (_, i) => h('i' + (i < w.lv ? '.on' : ''))))) : null; }
  /** 右下角键位旁边的字，由 E.relabel() 送来；没有道具键就收起那一行。触屏按钮上的“字\n角标”在这里写成一行 */
  labels(act, b={}) {
    const say = (el,t) => { this.show(el,!!t); if (t) this.text(el.children[1],t.replace('\n',' ')); }; say(this.kC,act);
    for (const key in this.tools) {
      const el = this.tools[key], [label,pic] = Array.isArray(b[key]) ? b[key] : [b[key]];
      if (pic && el.pic!==pic) { el.pic = pic; el.art?.remove(); el.art = icon(pic); el.append(el.art); play(el,'pop'); }
      say(el,label);
    }
    this.toolPic = this.kO.pic;
  }
  /** 只在内容变化时写 DOM */
  set(el, key, v, fn) { const k = el; let m = this._c.get(k); if (!m) this._c.set(k, (m = {})); if (m[key] === v) return; m[key] = v; fn(v); }
  text(el, t) { this.set(el, 't', t, (v) => { el.textContent = v; }); }
  scale(el, v) { this.set(el, 's', Math.round(clamp(v, 0, 1) * 200) / 200, (x) => { el.style.transform = `scaleX(${x})`; }); }
  show(el, on) { this.set(el, 'h', !on, (v) => { el.hidden = v; }); }
  cls(el, c, on) { this.set(el, 'c' + c, !!on, (v) => el.classList.toggle(c, v)); }

  /** 提示位上亮一块，别的都收起来（次序由 say.js 排）：sign 黄路牌　ribbon 红飘带，大场面用　note 一行小字，不急的事 */
  cream() { this.splat.animate([{opacity:0,scale:.4},{opacity:1,scale:1,offset:.1},{opacity:1,translate:'0 4%',offset:.65},{opacity:0,translate:'0 26%'}],CROSS.splash); }
  sign(b) {
    const { warnEl: W, callEl: C, noteEl: N } = this, aim = (el, dir) => this.set(el, 'd', dir, (v) => { el.className = 'ic d-' + v; }); this.show(W, b.kind === 'sign'); this.show(C, b.kind === 'ribbon'); this.show(N, b.kind === 'note');
    if (b.kind === 'sign') { this.text(this.warnT, b.text); aim(this.warnA, b.dir); play(W, 'pop'); play(this.warnA.parentNode, 'sign'); }
    else if (b.kind === 'ribbon') { this.text(this.callT, b.text); this.text(this.callS, b.sub); this.show(this.callA, !!b.dir); if (b.dir) { aim(this.callA, b.dir); play(this.callA, 'sign'); } this.cls(C, 'rt', b.dir === 'right'); play(C, 'call'); }
    else { this.set(N, 'p', b.pic || '', (v) => { N.firstChild.replaceWith(icon(v || 'siren')); N.className = 'eh-note ' + v; }); this.text(this.noteT, b.text); play(N, 'pop'); if (this.wind && !b.pic) play(this.wind, 'gust'); }
  }
  repeat(text) { this.text(this.warnT, text); } // 同一块牌只改次数，不重播入场
  hush() { this.show(this.warnEl, false); this.show(this.callEl, false); this.show(this.noteEl, false); }
  /** 警车准备侧撞：对应屏幕边缘闪红，箭头往里推 */
  ram(side) { const el = side > 0 ? this.edgeR : this.edgeL; play(el, 'ram'); play(el.firstChild, side > 0 ? 'ramR' : 'ramL'); }
  hurt(big) { if (this.g.engine.coarse) this.g.engine.pulse('red', big ? PACE.warn.hit : PACE.warn.small); else play(this.vig, big ? 'vigB' : 'vig'); play(this.dash.el, 'knock'); this.g.engine.pulse('vignette', big ? 0.85 : 0.4); this.g.engine.pulse('chroma', big ? 1 : 0.5); }
  lose() { play(this.cash, 'hit'); }
  /** 弧形表和竖屏长条都只亮对应的读数。 */
  short() { const d = this.dash; for (const el of [d.niA, d.niB]) play(el, 'knock'); }
  gain(kind) { const d = this.dash; for (const el of kind === 'nitro' ? [d.niA, d.niB] : [d.hpA, d.hpB]) play(el, 'gain'); }
  near(n, cash) { this.comboTime = 1.5; this.text(this.comboN, n > 1 ? L(`擦车奖 ×${n}`, `Near miss ×${n}`) : L('擦车奖', 'Near miss bonus')); this.text(this.comboC, cash >= ECO.minCash ? '+' + money(cash,true) : ''); this.combo.hidden = false; this.combo.style.setProperty('--k', Math.min(1.5, 1 + n * 0.05)); play(this.combo, 'combo'); }
  /** 教学提示：一串字和按键图标（keyed 拆好的），null 收起 */
  setTip(nodes) { this.tip.hidden = !nodes; if (nodes) { this.tip.replaceChildren(...nodes); play(this.tip, 'pop'); } }
  end() { this.el.classList.add('over'); }
  dispose() { this._c.clear(); this.el.remove(); }

  update(dt) {
    const g = this.g, van = g.van, run = g.run;
    if (this.comboTime > 0 && (this.comboTime -= dt) <= 0) { this.combo.hidden = true; }
    if ((this.tick -= dt) > 0) return; this.tick = 0.04;
    if(this.split) {
      const w=g.ways;
      this.show(this.split,van.s>=w.read && !w.chosen);
      this.show(this.flank,w.warned && van.s<w.b+BYWAY.merge);
      this.cls(this.flank,'right',w.chosen<0);
    }
    const left = g.bare ? 0 : Math.max(0, g.gross - Math.round(run.lost));
    this.cashV = left;
    this.text(this.cash, money(this.cashV,true));
    const p = clamp(van.s / g.plan.total, 0, 1);
    this.set(this.pin, 'x', Math.round(p * 500) / 5, (v) => { this.pin.style.transform = `translateX(${v}%)`; }); this.scale(this.fill, p);
    const home = van.s >= g.plan.total; this.show(this.distL, !home); this.text(this.dist, home ? L('已脱身', 'Clear') : `${Math.max(0, Math.round((g.plan.total - van.s) / g.R.k / 10) * 10)} m`);
    this.cls(this.el, 'cine', g.cam.mode === 'side');
    const hp = van.hp / van.maxHp, ni = van.nitro / van.nitroMax; this.hpGhost = Math.max(hp, this.hpGhost - 0.012); this.dash.update(van.kmh, hp, this.hpGhost, ni);
    this.cls(this.el, 'low', hp < 0.3 && !g.over); this.cls(this.el, 'mid', hp < 0.6); this.cls(this.el, 'boost', van.boosting); this.cls(this.el, 'dry', van.dry && !van.boosting);
    const I = g.input, cd = g.throwCd; this.cls(this.kN, 'off', van.dry); I.setRing('throw', ni, 'fuel'); I.setMood('throw', van.dry ? 'idle' : '');
    if (!g.actOwn) { this.cls(this.kC, 'off', cd > 0); this.set(this.kC, 'cd', Math.round(cd * 10), (v) => this.kC.style.setProperty('--cd', v / 10 / g.throwMax)); I.setRing('action', cd > 0 ? 1 - cd / g.throwMax : null, cd > 0 ? 'cd' : ''); } // 撒钱键被插件换掉以后，圈和灰由插件自己画
    const b = g.police.bust; this.show(this.bust, b > 0.12 && !g.over); if (b > 0.12) this.scale(this.bustF, b);
    const k = g.heli.lock; this.show(this.lock, g.heli.on && k > 0.06 && !g.over); this.scale(this.lockF, k); this.cls(this.lock, 'hot', k > 0.6);
    this._finale();
  }
  _finale() {
    const f = this.g.fin?.hud(), el = this.fin;
    this.show(el, !!f); this.cls(this.el, 'fin-on', !!f);
    if (!f) { if (this._fk) { this._fk = null; this.dash.need(null); } return; }
    if (this._fk !== f.kind) {
      this._fk = f.kind; this._c.delete(el); const say = (this.f3 = h('strong'));
      const lane = (cls, ic, t) => { const n = h('b.num'), bar = h('i'), r = h('div.ln.' + cls, ic, h('span', t), h('div.ebar', bar, h('u')), n); return [r, n, bar]; };
      if (f.kind === 'train') { const A = lane('r', raw(TRAIN), L('火车', 'Train')), B = lane('g', icon('tab_van'), L('你', 'You')); this.f1 = A[1]; this.b1 = A[2]; this.f2 = B[1]; this.b2 = B[2]; el.replaceChildren(h('div.bd', A[0], B[0]), say); }
      else if (f.kind === 'bridge') el.replaceChildren(h('div.bd', h('div.nw', (this.f1 = h('b.num.now')), h('small', 'km/h')), h('div.ebar.wide', (this.b1 = h('i')), h('u')), h('div.gl', h('small', L('起飞', 'Need')), (this.f2 = h('b.num')))), say);
      else el.replaceChildren(h('div.bd', h('div.door', (this.b1 = h('i.shut')), h('u')), h('div.gl', h('small', L('车库门', 'Door')), (this.f1 = h('b.num')))), say);
      el.className = 'eh-fin k-' + f.kind; play(el, 'pop'); this.dash.need(f.kind === 'bridge' ? f.need : null);
    }
    if (f.kind === 'train') {
      const ok = f.me < f.other; this.text(this.f1, L(f.other.toFixed(1) + '秒', f.other.toFixed(1) + 's')); this.text(this.f2, L(f.me.toFixed(1) + '秒', f.me.toFixed(1) + 's')); this.scale(this.b1, 1 - f.other / 14); this.scale(this.b2, 1 - f.me / 14);
      this.cls(el, 'ok', ok && !f.late); this.text(this.f3, f.late ? (f.dir > 0 ? L('靠右冲土坡！', 'Ramp on the right!') : L('靠左冲土坡！', 'Ramp on the left!')) : ok ? L('抢得过！', 'You can make it!') : L('慢了！开氮气 / 撒钱减重', 'Too slow! Nitro or throw cash'));
    } else if (f.kind === 'bridge') {
      this.text(this.f1, String(f.now)); this.text(this.f2, String(f.need)); this.scale(this.b1, (f.now / f.need) * 0.8); this.cls(el, 'ok', f.ok); this.text(this.f3, f.ok ? L('够了！稳住', 'Enough! Hold it') : L('不够快！氮气 / 撒钱减重', 'Too slow! Nitro or throw cash'));
    } else { this.set(this.b1, 'y', Math.round((1 - f.h) * 100), (v) => { this.b1.style.transform = `translateY(${v - 100}%)`; }); this.text(this.f1, Math.round(f.dist / this.g.R.k) + ' m'); this.cls(el, 'ok', f.h > f.need + 0.12); this.text(this.f3, f.h > f.need ? L('冲进去！', 'Go, go!') : L('门太低了，撞过去！', 'Too low! Ram it!')); }
  }
}

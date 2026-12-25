// 撤离 HUD：赃款、车况、氮气、车速、进度、险情提示、终局计时
import { h, money, clamp } from '../core/util.js';
import { KEYCAP } from '../core/input.js';
import './escape.css';

const I = {
  star: '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.7 7.3.8-5.4 5 1.5 7.2L12 17.9l-6.5 3.6L7 14.3l-5.4-5 7.3-.8z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8.5 3v6.6c0 5-3.4 8.6-8.5 10.6-5.100-2-8.500-5.600-8.500-10.600V5z"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M13 1.500c.6 4-3.600 5.700-5.600 9.200C5.700 13.700 6.500 22.300 12.300 22.300c5.200 0 7.500-4.500 6.400-8.700-.7-2.600-2.400-3.700-2.700-6.200-1.300.9-1.700 2.300-1.600 3.900C12.300 9.200 14.600 5 13 1.500z"/></svg>',
  cash: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M1.500 5h21v14h-21zM12 8.200a3.800 3.800 0 100 7.600 3.800 3.800 0 000-7.600zM4 7.500v2.200A2.200 2.200 0 006.200 7.500zm16 0h-2.200A2.200 2.200 0 0020 9.700zM4 16.500h2.200A2.200 2.200 0 004 14.300zm16 0v-2.200a2.200 2.200 0 00-2.200 2.200z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 1.500c4 5.600 7 9 7 13.200a7 7 0 01-14 0C5 10.500 8 7.100 12 1.500z"/></svg>',
  house: '<svg viewBox="0 0 24 24"><path d="M12 2.500L1.500 11.500h3V21h5.700v-6h3.600v6h5.700v-9.500h3z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M12 2l9.500 10.500h-6V22h-7v-9.500h-6z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/></svg>',
  train: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M7 2h10a3.500 3.500 0 013.500 3.500V15A3.500 3.500 0 0117 18.500l2 3h-2.600l-1.300-2H8.900l-1.300 2H5l2-3A3.500 3.500 0 013.500 15V5.500A3.500 3.500 0 017 2zM6 6v5h5V6zm7 0v5h5V6zM7.500 13.500a1.400 1.400 0 100 2.800 1.400 1.400 0 000-2.800zm9 0a1.400 1.400 0 100 2.800 1.400 1.400 0 000-2.800z"/></svg>',
  van: '<svg viewBox="0 0 32 18"><path fill-rule="evenodd" d="M2 2h18.500l6.500 5.500 3 1.500v5.500h-2.400a3.300 3.300 0 01-6.500 0H11a3.300 3.300 0 01-6.500 0H2zM20 4.500V8h4.600l-3.900-3.500z"/></svg>',
};
const icon = (n, c = '') => h('i.ic' + (c ? '.' + c : ''), { html: I[n] });

export class Hud {
  constructor(g) {
    this.g = g; this._c = new Map();
    const touch = g.input.touch, run = g.run;
    const key = (k, t, cls) => h('div.eh-key.' + cls, h('kbd', k), h('span', t));
    this.el = h('div.eh' + (touch ? '.touch-on' : ''),
      (this.edgeL = h('div.eh-edge.l', icon('arrow'))), (this.edgeR = h('div.eh-edge.r', icon('arrow'))),
      (this.vig = h('div.eh-vig')),
      h('div.eh-top',
        h('div.eh-loot', icon('cash'), h('div', h('small', '车上赃款'), (this.cash = h('b.num')))),
        h('div.eh-mid',
          h('div.eh-prog', (this.track = h('div.eh-track', (this.fill = h('i.f')), this._ticks())), (this.pin = h('div.eh-pin', icon('van'))), icon('house', 'home')),
          h('div.eh-dist', (this.distL = h('span', '距安全屋 ')), (this.dist = h('b.num')))),
        h('div.eh-right', (this.stars = h('div.eh-stars', { 'aria-label': `通缉 ${run.stars} 星` }, Array.from({ length: 5 }, (_, i) => icon('star', i < run.stars ? 'on' : 'off')))),
          h('button.eh-pause', { 'aria-label': '暂停', onclick: () => g.game.pause(true), html: I.pause }))),
      (this.mirror = h('div.eh-mirror', { 'aria-hidden': 'true' })),
      h('div.eh-stack',
        (this.fin = h('div.eh-fin', { hidden: true })),
        (this.callEl = h('div.eh-call', { hidden: true }, (this.callT = h('b')), (this.callS = h('span')))),
        (this.warnEl = h('div.eh-warn', { hidden: true }, (this.warnA = icon('arrow')), (this.warnT = h('b')))),
        (this.lock = h('div.eh-lock', { hidden: true }, h('span', h('i', '探照灯'), '锁定'), h('div.bar', (this.lockF = h('i'))))),
        (this.tip = h('div.eh-tip', { hidden: true }))),
      (this.combo = h('div.eh-combo', { hidden: true }, (this.comboN = h('b')), (this.comboC = h('span.num')))),
      (this.bust = h('div.eh-bust', { hidden: true }, h('b', '被包围！'), h('span', touch ? '猛点 氮气 / 撒钱 冲出去' : '狂按 空格 / E 冲出去'), h('div.bar', (this.bustF = h('i'))))),
      h('div.eh-dash',
        h('div.eh-gauge.hp', { title: '车体耐久' }, icon('shield'), h('div.bar', (this.hpG = h('i.ghost')), (this.hpF = h('i')))),
        h('div.eh-speed', (this.spd = h('b.num', '0')), h('small', 'km/h')),
        h('div.eh-gauge.ni', { title: '氮气' }, icon('flame'), h('div.bar', (this.niF = h('i'))))),
      !touch && h('div.eh-keys', (this.kN = key(KEYCAP.throw, '氮气', 'n')), (this.kC = key(KEYCAP.action, '撒钱', 'c')), run.stats.oil ? (this.kO = key(KEYCAP.tool, '漏油', 'o')) : null));
    g.ui.hud.append(this.el);
    this.hpGhost = 1; this.cashV = 0; this.warnT0 = 0; this.edge = 0; this.tick = 0;
  }
  _ticks() { const P = this.g.plan; return P.sections.slice(1).map((s) => h('i.t' + (s.type === 'finale' ? '.end' : ''), { style: { left: (s.s0 / P.total) * 100 + '%' } })); }
  /** 只在内容变化时写 DOM */
  set(el, key, v, fn) { const k = el; let m = this._c.get(k); if (!m) this._c.set(k, (m = {})); if (m[key] === v) return; m[key] = v; fn(v); }
  text(el, t) { this.set(el, 't', t, (v) => { el.textContent = v; }); }
  scale(el, v) { this.set(el, 's', Math.round(clamp(v, 0, 1) * 200) / 200, (x) => { el.style.transform = `scaleX(${x})`; }); }
  show(el, on) { this.set(el, 'h', !on, (v) => { el.hidden = v; }); }
  cls(el, c, on) { this.set(el, 'c' + c, !!on, (v) => el.classList.toggle(c, v)); }

  warn(text, dir, secs) { this.warnTime = secs; this.text(this.warnT, text); this.warnA.className = 'ic d-' + dir; this.show(this.warnEl, true); this.warnEl.classList.remove('pop'); void this.warnEl.offsetWidth; this.warnEl.classList.add('pop'); }
  /** 重大事件：红色大字条，压在画面上缘，不挡路 */
  call(title, sub) { this.callTime = 1.9; this.text(this.callT, title); this.text(this.callS, sub); this.show(this.callEl, true); this.callEl.classList.remove('pop'); void this.callEl.offsetWidth; this.callEl.classList.add('pop'); }
  /** 警车准备侧撞：对应屏幕边缘闪红 */
  ram(side) { const el = side > 0 ? this.edgeR : this.edgeL; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
  hurt(big) { this.vig.classList.remove('on', 'big'); void this.vig.offsetWidth; this.vig.classList.add('on'); if (big) this.vig.classList.add('big'); }
  lose() { this.cash.classList.remove('hit'); void this.cash.offsetWidth; this.cash.classList.add('hit'); }
  near(n, cash) { this.comboTime = 1.5; this.text(this.comboN, n > 1 ? `擦车 ×${n}` : '擦车'); this.text(this.comboC, '+' + money(cash)); this.combo.hidden = false; this._c.delete(this.combo); this.combo.classList.remove('pop'); void this.combo.offsetWidth; this.combo.classList.add('pop'); this.combo.style.setProperty('--k', Math.min(1.5, 1 + n * 0.05)); }
  setTip(html) { this.tip.hidden = !html; if (html) { this.tip.innerHTML = html; this.tip.classList.remove('pop'); void this.tip.offsetWidth; this.tip.classList.add('pop'); } }
  /** 险情预警 / 大字条正在显示：教学提示先让位 */
  get busy() { return this.warnTime > 0 || this.callTime > 0; }
  end() { this.el.classList.add('over'); }

  update(dt) {
    const g = this.g, van = g.van, run = g.run;
    if (this.warnTime > 0 && (this.warnTime -= dt) <= 0) this.show(this.warnEl, false);
    if (this.callTime > 0 && (this.callTime -= dt) <= 0) this.show(this.callEl, false);
    if (this.comboTime > 0 && (this.comboTime -= dt) <= 0) { this.combo.hidden = true; }
    if ((this.tick -= dt) > 0) return; this.tick = 0.04;
    const left = Math.max(0, g.gross - run.lost);
    this.cashV += (left - this.cashV) * 0.35; if (Math.abs(this.cashV - left) < Math.max(1, left * 0.002)) this.cashV = left;
    this.text(this.cash, money(Math.round(this.cashV)));
    this.text(this.spd, String(Math.round(van.kmh)));
    const p = clamp(van.s / g.plan.total, 0, 1);
    this.set(this.pin, 'x', Math.round(p * 500) / 5, (v) => { this.pin.style.left = v + '%'; }); this.scale(this.fill, p);
    const home = van.s >= g.plan.total; this.show(this.distL, !home); this.text(this.dist, home ? '已脱身' : `${Math.max(0, Math.round((g.plan.total - van.s) / g.R.k / 10) * 10)} m`);
    this.cls(this.el, 'cine', g.cam.mode === 'side');
    const hp = van.hp / van.maxHp; this.hpGhost = Math.max(hp, this.hpGhost - 0.012); this.scale(this.hpF, hp); this.scale(this.hpG, this.hpGhost); this.cls(this.el, 'low', hp < 0.3 && !g.over);
    this.scale(this.niF, van.nitro / van.nitroMax); this.cls(this.el, 'boost', van.boosting); this.cls(this.el, 'full', van.nitro / van.nitroMax > 0.3);
    if (this.kN) { this.cls(this.kN, 'off', van.nitro < 0.05); this.cls(this.kC, 'off', g.throwCd > 0); this.set(this.kC, 'cd', Math.round(g.throwCd * 10), (v) => this.kC.style.setProperty('--cd', v / 10 / g.throwMax)); if (this.kO) { this.text(this.kO.lastChild, `漏油 ×${g.oilLeft}`); this.cls(this.kO, 'off', !g.oilLeft); } }
    else { g.input.setLabel('action', g.throwCd > 0 ? Math.ceil(g.throwCd) + '秒' : '撒钱'); g.input.setLabel('tool', g.oilLeft > 0 ? '漏油\n×' + g.oilLeft : null); }
    const b = g.police.bust; this.show(this.bust, b > 0.12 && !g.over); if (b > 0.12) this.scale(this.bustF, b);
    const L = g.heli.lock; this.show(this.lock, g.heli.on && L > 0.06 && !g.over); this.scale(this.lockF, L); this.cls(this.lock, 'hot', L > 0.6);
    this._finale();
  }
  _finale() {
    const f = this.g.fin?.hud(), el = this.fin;
    this.show(el, !!f); this.cls(this.el, 'fin-on', !!f);
    if (!f) return;
    if (this._fk !== f.kind) {
      this._fk = f.kind; this._c.delete(el);
      if (f.kind === 'train') el.replaceChildren(icon('train', 'big'), h('div.eh-rs', h('div.eh-r', h('span', '火车'), (this.f1 = h('b.num')), h('div.bar', (this.b1 = h('i.r')))), h('div.eh-r', h('span', '你'), (this.f2 = h('b.num')), h('div.bar', (this.b2 = h('i.g'))))), (this.f3 = h('strong')));
      else if (f.kind === 'bridge') el.replaceChildren((this.f1 = h('b.num.now')), h('span', '/ 需要'), (this.f2 = h('b.num')), h('span', 'km/h'), h('div.bar.wide', (this.b1 = h('i.g')), h('u')), (this.f3 = h('strong')));
      else el.replaceChildren(h('div.door', (this.b1 = h('i.shut')), h('u')), h('div.eh-rs', h('span', '车库门'), (this.f1 = h('b.num'))), (this.f3 = h('strong')));
      el.className = 'eh-fin k-' + f.kind;
    }
    if (f.kind === 'train') {
      const ok = f.me < f.other; this.text(this.f1, f.other.toFixed(1) + '秒'); this.text(this.f2, f.me.toFixed(1) + '秒'); this.scale(this.b1, 1 - f.other / 14); this.scale(this.b2, 1 - f.me / 14);
      this.cls(el, 'ok', ok && !f.late); this.text(this.f3, f.late ? (f.dir > 0 ? '靠右冲土坡！' : '靠左冲土坡！') : ok ? '抢得过！' : '慢了！开氮气 / 撒钱减重');
    } else if (f.kind === 'bridge') {
      this.text(this.f1, String(f.now)); this.text(this.f2, String(f.need)); this.scale(this.b1, (f.now / f.need) * 0.8); this.cls(el, 'ok', f.ok); this.text(this.f3, f.ok ? '够了！稳住' : '不够快！氮气 / 撒钱减重');
    } else { this.set(this.b1, 'y', Math.round((1 - f.h) * 100), (v) => { this.b1.style.height = v + '%'; }); this.text(this.f1, Math.round(f.dist / this.g.R.k) + ' m'); this.cls(el, 'ok', f.h > f.need + 0.12); this.text(this.f3, f.h > f.need ? '冲进去！' : '门太低了，撞过去！'); }
  }
}

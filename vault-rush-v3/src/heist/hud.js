// 金库 HUD。主次：翻牌倒计时 > 车上赃款 > 底部"还能拿多少"（手里 + 车厢）；星级、挣脱、悬赏只留字，不垫底板。
// 操作仪表：开锁转盘、水平仪（叠金）、力度条（抛袋）、按住进度（票签底色 + 触屏按键外圈）；体力画在角色身边，用到才出现。
import { boxOf } from '../core/screen.js';
import './heist.css';
import * as THREE from 'three';
import { h, clamp, money, damp } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { KEYCAP, MOUSECAP } from '../core/input.js';
import { METHODS, LOOT } from '../data/config.js';
import { FlipClock } from './clock.js';
import { TRIAL } from '../trial/flag.js';
import { dressHud } from '../trial/stageHud.js'; // 追逐小试玩的那一层：铃响计秒、出口标记、扑上车

const _v = new THREE.Vector3(), _p = {};
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
const arc = (r, a0, a1) => { const p = (a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`; };

/** 边缘指针让位时尝试的偏移 */
const OX = [0, -34, 34, -68, 68, -102, 102, -140, 140, -190, 190, -250, 250, -320, 320], OY = [0, 40, -40, 80, 130];
/** 矩形 r=[x0,y0,x1,y1] 与 (x,y,w,h) 的重叠面积 */
const over = (r, x, y, w, h) => Math.max(0, Math.min(r[2], x + w) - Math.max(r[0], x)) * Math.max(0, Math.min(r[3], y + h) - Math.max(r[1], y));

/** 一次性动效。用 WAAPI 播放，重播不必强制重排；只动 scale / translate / rotate。靠 transform 定位的元素（票签、转盘、指针）只能用 translate 类，缩放要放在内层 */
const STILL = !!matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const X = (...v) => v.map((x) => ({ translate: x + 'px 0' })), POP = 'cubic-bezier(.2, 1.7, .4, 1)';
const FX = {
  pop: [[{ scale: 1 }, { scale: 1.13, offset: 0.35 }, { scale: 1 }], 230], bump: [[{ scale: 1 }, { scale: 1.035, offset: 0.4 }, { scale: 1 }], 130],
  star: [[{ scale: 3.4, rotate: '80deg', opacity: 0 }, { scale: 0.85, rotate: '-6deg', opacity: 1, offset: 0.6 }, { scale: 1, rotate: '0deg' }], 520],
  beat: [[{ scale: 1 }, { scale: 1.1, offset: 0.22 }, { scale: 0.99, offset: 0.5 }, { scale: 1 }], 380],
  loss: [[{ scale: 1.2, rotate: '-4deg', filter: 'brightness(1.8) saturate(1.6)' }, { rotate: '3.5deg', offset: 0.3 }, { rotate: '-2deg', offset: 0.6 }, { scale: 1, rotate: '0deg', filter: 'none' }], 460],
  stamp: [[{ scale: 2.4, rotate: '-16deg', opacity: 0 }, { scale: 0.9, opacity: 1, offset: 0.55 }, { scale: 1.05, offset: 0.78 }, { scale: 1 }], 420],
  shake: [X(0, -7, 6, -4, 3, 0), 320], no: [X(0, -8, 7, -5, 3, 0), 300], rise: [[{ translate: '0 14px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 220, 'ease-out'],
  drop: [[{ translate: '0 -22px', rotate: '-1.2deg', opacity: 0 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], 340, POP], slide: [[{ translate: '60px 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], 320, 'cubic-bezier(.2, 1.2, .4, 1)'],
  dial: [[{ scale: 0.5, rotate: '-60deg', opacity: 0 }, { scale: 1, rotate: '0deg', opacity: 1 }], 280, POP], ok: [[{ scale: 1, opacity: 1 }, { scale: 1.32, opacity: 0 }], 220, 'ease-out'],
  hint: [[{ scale: 1 }, { scale: 1.34, offset: 0.16 }, { scale: 1, offset: 0.4 }, { scale: 1.34, offset: 0.62 }, { scale: 1 }], 900],
  hit: [[{ opacity: 1 }, { opacity: 0 }], 520, 'ease-out'], throb: [[{ opacity: 0.9 }, { opacity: 0.16 }], 900, 'ease-out'], ring: [[{ scale: 0.86, opacity: 1 }, { scale: 1.36, opacity: 0 }], 420, 'ease-out'],
};
const play = (el, name) => { const [k, duration, easing = 'ease-out'] = FX[name]; return el.animate(k, { duration: STILL ? 1 : duration, easing }); };

export class Hud {
  constructor(S) {
    this.S = S; this.c = {}; this._rt = 0; this.shown = 0; this.rects = []; this.body = [0, 0, 0, 0]; this._mt = 0; this.ban = this.ckB = 0; this._ti = 0; this._tox = this._toy = 0; this._force = -1; this._lt = 0; const run = S.run, st = run.stats;
    const E = (this.e = {}), num = (name, ic, cls) => h('span.hh-it' + cls, icon(ic), (E[name] = h('b.num')));
    this.root = h('div.hh',
      h('div.hh-scrim'), (E.vig = h('div.hh-vig')), (E.hurt = h('div.hh-hurt')),
      (E.left = h('div.hh-left',
        (E.stars = h('div.hh-stars', { 'aria-label': '通缉星级' }, [0, 1, 2, 3, 4].map(() => icon('star')))),
        (E.hearts = num('heartN', 'vest', '.he')), (E.flash = num('flashN', 'flash', '.fl')))),
      (E.job = h('div.hh-job', icon('target'), h('span', run.jobText), (E.jobP = h('b.num')))),
      (E.clock = h('div.hh-clock', (E.cl = h('small', '安保到达')), (this.flip = new FlipClock()).el, (E.road = h('div.road', h('i.ln'), h('i.bnk', { html: BANK }), (E.car = h('div.tr', h('i.pc', { html: COP }))))), h('div.fuse', (E.fuse = h('i'))),
        (E.radio = h('div.hh-radio', { hidden: true }, icon('siren'), h('i.wv', h('i'), h('i'), h('i')), (E.radioT = h('span')))))),
      (E.greed = h('div.hh-greed', { hidden: true }, h('small', '贪婪'), (E.gx = h('b.num')), (E.gn = h('i.num')))),
      (E.right = h('div.hh-right', h('small', '车上赃款'), (E.total = h('b.hh-total.num', '$0')))),
      (E.pause = h('button.hh-pause', { 'aria-label': '暂停', onclick: () => S.game.pause(true) }, icon('pause'))),
      (E.tut = h('div.hh-tut', { hidden: true })), (E.card = h('div.hh-card', { hidden: true })),
      (E.stat = h('div.hh-stat', (E.hold = h('div.hh-hold')),
        (E.load = h('div.hh-load', { title: '车厢载重' }, icon('tab_van'), (E.ldL = h('span')), h('div.trk', (E.ldG = h('i.g')), (E.ldF = h('i.f'))), (E.ldN = h('b.num')))))),
      (E.sta = h('div.hh-sta', { title: '体力（奔跑消耗）', html: '<svg viewBox="0 0 40 40"><circle class="t" cx="20" cy="20" r="15"/><circle class="v" cx="20" cy="20" r="15" pathLength="100"/></svg>' }, icon('shoes'))),
      (E.tip = h('div.hh-tip', { hidden: true })), (E.lock = h('div.hh-lock', { hidden: true })),
      (E.goal = h('div.hh-edge.goal', { hidden: true }, h('i.hpt'), (E.goalI = h('span.gi')), (E.goalT = h('b.num')))),
      (E.arrow = h('div.hh-edge.van', { hidden: true }, h('i.hpt'), icon('tab_van'), (E.arrowT = h('b.num')))),
      (E.mark = h('div.hh-edge.mark', { hidden: true }, h('i.hpt'), icon('winch'), icon('drill'), (E.markT = h('b')))),
      (E.keys = h('div.hh-keys')));
    E.flash.hidden = !st.flash; E.staV = E.sta.querySelector('.v'); for (const k of ['goal', 'arrow', 'mark']) E[k]._pt = E[k].firstChild;
    S.ui.hud.append(this.root);
    this._buildLock(); this._holdKey = null; this._keys(); if (TRIAL) dressHud(this);
  }
  dispose() { clearTimeout(this._lt); this.S.engine.hold.vignette = 0; this.root.remove(); }
  set(k, el, v) { if (this.c[k] === v) return false; this.c[k] = v; el.textContent = v; return true; }
  cls(k, el, name, on) { on = !!on; if (this.c[k] === on) return; this.c[k] = on; el.classList.toggle(name, on); }
  /** 横条长度：按 1/200 取整后才写样式 */
  bar(k, el, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.c[k] === v) return; this.c[k] = v; el.style.transform = `scaleX(${v})`; }
  /** 重放一次动效（名字见 FX） */
  kick(el, name) { if (FX[name]) play(el, name); }

  _keys() {
    const S = this.S, k = (key, t) => h('span', h('kbd', key), t);
    this.e.keys.replaceChildren(k('WASD', '移动'), k('Shift', '奔跑'), k(`${KEYCAP.action} / ${MOUSECAP.action}`, '动作'), k(`${KEYCAP.throw} / ${MOUSECAP.throw}`, '抛/放下'), S.run.stats.flash ? k(KEYCAP.tool, '闪光弹') : '');
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, E = this.e, run = S.run, P = S.player, al = S.alarm; this.lay = S.cam.lay; this.cls('tch', this.root, 'tch', S.input.touch); this.cls('lk', this.root, 'lk', !!S.crack.lock);
    // 倒计时
    this.cls('cr', E.clock, 'hot', !al && S.time <= 15); this.cls('ca', E.clock, 'over', al); this.flip.set(al ? run.overstay : S.time, al);
    this.set('cl', E.cl, al ? '安保已到' : this._seen ? '被拍到 时间 ×3' : S.time <= 15 ? '快回车上' : '安保到达');
    const sec = Math.ceil(S.time); if (!al && sec !== this._sec) { if (sec <= 15 && this._sec !== undefined) { this.kick(E.clock, 'beat'); if (!STILL) this.kick(E.vig, 'throb'); } this._sec = sec; }
    // 到场前：巡逻车沿着小路往银行开，开到就是安保到；到场后换成引信，走满一格涨一次倍率
    if (!al) { const rd = Math.round((1 - clamp(S.time / run.time, 0, 1)) * 200) / 2; if (this.c.rd !== rd) { this.c.rd = rd; E.car.style.transform = `translateX(${rd}%)`; E.road.style.setProperty('--p', rd / 100); } }
    if (this._rt > 0 && (this._rt -= dt) <= 0) E.radio.hidden = true; if (this._rq && !this._narrow()) { this.radio(...this._rq); this._rq = null; }
    const fz = al ? Math.round((run.overstay % 15) / 15 * 100) : 0; if (this.c.fz !== fz) { this.c.fz = fz; E.fuse.style.transform = `translateX(${fz - 100}%)`; }
    if (al) { const g = S.greed(), nx = Math.ceil(15 - (run.overstay % 15)); if (E.greed.hidden) E.greed.hidden = false; if (this.set('gx', E.gx, '×' + g.toFixed(1))) { this.kick(E.greed, 'stamp'); this.kick(E.right, 'pop'); } this.set('gn', E.gn, g >= 1.59 ? '封顶' : `${nx}秒 ↑`); }
    // 星 / 命
    const n = S.stars(); if (this.c.st !== n) { const old = this.c.st ?? n; this.c.st = n; [...E.stars.children].forEach((s, i) => { s.classList.toggle('on', i < n); if (i >= old && i < n) this.kick(s, 'star'); }); }
    this.set('hn', E.heartN, String(P.hearts)); this.set('fn', E.flashN, String(S.haz.flashes)); this.set('jp', E.jobP, S.jobProgress());
    // 车内总额
    this.shown = Math.abs(S.van.value - this.shown) < 1 ? S.van.value : damp(this.shown, S.van.value, 7, dt); if (this.set('tv', E.total, money(Math.round(this.shown))) && S.van.value !== this._tv) { if (S.van.value > (this._tv || 0)) this.kick(E.total, 'pop'); this._tv = S.van.value; }
    if ((this._lt0 = (this._lt0 || 0) - dt) <= 0) { this._lt0 = 0.1; this._load(P); }
    this.cls('kq', E.keys, 'quiet', S.t > 26); if (!E.radio.hidden && this._narrow()) E.radio.hidden = true;
    this._hold(P); this._measure(dt); this._stamina(P); this._tip(dt); this._edges(dt); this._edgeFx(dt);
  }
  /** 车厢这一行：已装（实）+ 手里这趟（虚）+ 还能装多少公斤 */
  _load(P) {
    const E = this.e, V = this.S.van, free = Math.max(0, Math.floor(V.cap - V.weight)), mine = P.load + (P.held?.kind === 'pallet' ? LOOT.pallet.weight : 0), full = free < 1;
    this.bar('lf', E.ldF, V.ratio); this.bar('lg', E.ldG, (V.weight + mine) / V.cap); this.cls('lu', E.load, 'full', full); this.cls('lo', E.load, 'ovr', mine > free + 0.01);
    if (this.set('ll', E.ldL, full ? '车满了' : '还能装') && full) this.kick(E.load, 'shake'); this.set('ln', E.ldN, full ? '换贵的' : `${free} kg`);
  }
  /** 体力环：跟在角色旁边，满了就淡出 */
  _stamina(P) {
    const E = this.e, sp = P.stamina / P.st.stamina, b = this.body, on = this.S.phase === 'play' && !P.grab && (sp < 0.985 || P.winded); this.cls('so', E.sta, 'on', on); if (!on) return;
    const q = Math.round(sp * 50) * 2; if (this.c.sq !== q) { this.c.sq = q; E.staV.style.strokeDashoffset = 100 - q; } this.cls('sw', E.sta, 'low', P.winded || sp < 0.25);
    E.sta.style.transform = `translate(${(b[2] + 4).toFixed(1)}px,${(b[1] + (b[3] - b[1]) * 0.3).toFixed(1)}px)`;
  }
  // ---------- 手持物状态 ----------
  _hold(P) {
    const E = this.e, H = P.held, kind = H ? H.kind : 'bag';
    if (kind !== this._holdKey) {
      this._holdKey = kind; const o = (this.o = {}), N = (t) => h('span', t), bar = (cls, ...k) => (o.trk = h('div.trk' + cls, (o.f = h('i.f')), ...k));
      const cells = (n) => { const k = n > 60 ? 10 : n > 24 ? 5 : 1; o.trk.style.setProperty('--n', n / k); }; // 格子太密时一格代表 5 或 10
      const put = (...k) => { E.hold.className = 'hh-hold k-' + kind; E.hold.replaceChildren(...k); };
      if (kind === 'bag') { put(icon('backpack'), (o.n = h('b.num')), bar('.hpp'), (o.v = h('em.num'))); cells(P.bagCap); }
      if (kind === 'stack') { put(h('div.lvl', h('i.z'), (o.nd = h('i.bb'))), h('div.col', h('div.ln', N('金条'), (o.n = h('b.num')), (o.v = h('em.num'))), bar('.hpp.au')), h('span.hhint', KEYCAP.throw + ' 放下')); cells(P.st.stackMax); }
      if (kind === 'sack') put(icon('toss'), (o.t = N('')), bar('.pow'));
      if (kind === 'art') put(icon(H.item.type === 'trophy' ? 'tab_trophy' : 'fragile'), h('div.col', h('div.ln', N('完好'), (o.n = h('b.num')), (o.v = h('em.num'))), bar('.art')));
      if (kind === 'pallet') put(icon('push'), h('div.col', h('div.ln', N('钞票垛'), (o.v = h('em.num'))), bar('.spd')));
      if (kind === 'hook') put(icon('winch'), N('走到金像旁，挂上钢索'));
      this.kick(E.hold, 'rise');
    }
    const o = this.o, S = this.S, touch = S.input.touch; let ring = null, lock = false;
    const fill = (v) => { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (o.q !== v) { o.q = v; o.f.style.transform = `scaleX(${v})`; } }, z = (el, v) => { if (el._z !== v) el.dataset.z = el._z = v; };
    if (kind === 'bag') { const f = P.bagSlots / P.bagCap; if (this.txt(o.n, `${P.bagSlots}/${P.bagCap}`)) { this.txt(o.v, P.bag.length ? money(P.bagValue()) : ''); z(E.hold, f >= 0.999 ? 'full' : ''); } fill(f); }
    else if (kind === 'stack') { // 水平仪：气泡往哪边跑，塔就往哪边倒
      this.txt(o.n, `${H.bars.length}/${P.st.stackMax}`); this.txt(o.v, money(H.bars.length * S.level.val('gold'))); fill(H.bars.length / P.st.stackMax);
      const m = clamp(H.danger / 1.28, 0, 1), k = 19 / 1.28; o.nd.style.transform = `translate(${clamp(H.tx * k, -19, 19).toFixed(1)}px,${clamp(H.tz * k, -19, 19).toFixed(1)}px)`; z(E.hold, m > 0.66 ? 2 : m > 0.45 ? 1 : 0);
    }
    else if (kind === 'sack') { const c = H.charge > 0 ? H.charge : 0; lock = !!(c && H.v?.lock); this.txt(o.t, c ? (lock ? '松手投篮！' : '松手抛出') : touch ? '按住「抛」蓄力' : `按住 ${KEYCAP.throw} 蓄力`); fill(c); z(E.hold, lock ? 'lock' : ''); if (c) ring = c; }
    else if (kind === 'art') { const q = H.item.q; this.txt(o.n, `${Math.floor(q * 100)}%`); this.txt(o.v, money(S.level.val(H.item.type, q))); fill(q); z(E.hold, q >= 0.99 ? 0 : q > 0.7 ? 1 : 2); }
    else if (kind === 'pallet') { const v = clamp(Math.abs(H.v) / 4.6, 0, 1); this.txt(o.v, money(S.level.val('pallet', 1 - H.p.loss))); fill(v); z(E.hold, v > 0.62 ? 2 : 0); }
    S.input.setRing('throw', ring, lock ? 'lock' : ''); S.input.setMood('throw', lock ? 'hot' : '');
  }
  txt(el, v) { if (el._t === v) return false; el._t = v; el.textContent = v; return true; }
  // ---------- 提示票签 ----------
  _tip(dt) {
    const S = this.S, E = this.e, t = S.interact.cur, el = E.tip, P = S.player, H0 = P.held, I = S.input; this.tipR = null;
    const show = t && !t.quiet && S.phase === 'play' && !(t.busy && (P.speed > 1.2 && this._force < S.t)); // “手里占着”只在停下来或按了键时提示，路过不打扰
    if (S.phase === 'play' || S.phase === 'intro') {
      const lk = S.crack.lock, can = t && !t.dim, g = P.grab;
      I.setLabel('action', lk ? '撬！' : g ? '挣脱' : can ? t.touch : H0?.kind === 'pallet' ? '松手' : '动作'); I.setMood('action', lk || g || (can && !(t.prog > 0)) ? 'hot' : can || H0?.kind === 'pallet' ? '' : 'idle');
      I.setRing('action', g ? g.t / g.dur : can && t.prog > 0 ? t.prog : null);
      I.setLabel('throw', H0 ? (H0.kind === 'sack' ? '抛' : H0.kind === 'pallet' ? null : '放下') : null); I.setLabel('tool', S.haz.flashes > 0 ? '闪光\n' + S.haz.flashes : null);
    }
    if (!show) { if (!el.hidden) el.hidden = true; this._tk = null; return; }
    const key = t.verb + '|' + (t.sub || '') + '|' + (t.alt || '') + '|' + t.val + t.mode + t.dim + I.touch + (t.busy ? H0?.kind : '');
    if (key !== this._tk) {
      const fresh = !this._tk || this._tt !== t; this._tk = key; this._tt = t; const touch = I.touch, kb = (m) => h('kbd' + (touch ? '.tch' : ''), touch ? (m === 'hold' ? '按住' : '点按') : KEYCAP.action), how = (m) => (touch ? null : h('small.hhw', m === 'hold' ? '按住' : '点按'));
      const row = (m, txt, cls = '') => h('div.rw' + cls, kb(m), how(m), h('b', txt));
      const main = t.dim ? [icon(t.busy ? { stack: 'stack', sack: 'toss', art: 'fragile', hook: 'winch' }[H0?.kind] || 'lock' : 'lock'), h('div.htx', h('b', t.verb), t.sub ? h('small', t.sub) : null)]
        : t.mode === 'dual' ? [h('div.htwo', row('hold', t.verb), row('tap', t.alt, '.alt'))]
        : [h('div.kc', kb(t.mode), t.mode === 'hold' ? how('hold') : null), h('div.htx', h('b', t.verb), t.sub ? h('small', t.sub) : null)];
      const val = t.val ? h('em.num', money(t.val)) : t.q ? h('em.num', t.q) : null;
      el.className = 'hh-tip' + (t.dim ? ' dim' : '') + (val ? ' val' : ''); el.replaceChildren(h('div.tb', (this.ring = h('i.pg')), ...main), val ? h('div.sv', val) : ''); this._pg = -1;
      if (fresh) { this.kick(el, 'rise'); this._ti = 0; this._tox = this._toy = 0; }
      el.hidden = false; this._tw = el.offsetWidth; this._th = el.offsetHeight;
    }
    const pg = Math.round(clamp(t.prog || 0, 0, 1) * 100); if (this._pg !== pg) { this._pg = pg; this.ring.style.transform = `scaleX(${pg / 100})`; }
    // 位置：默认在目标上方；会压住倒计时、卡片、按钮或玩家时，改为偏左/偏右、玩家两侧或脚下
    S.engine.project(_v.set(t.x, t.y, t.z), S.camera, _p); const W = S.engine.w, H = S.engine.h, w = this._tw, hh = this._th, b = this.body, my = (b[1] + b[3]) / 2 - hh / 2;
    let bi = 0, bs = 1e9, bx = 0, by = 0;
    for (let i = 0; i < 7; i++) { // 6：目标就在身边时抬高一点，浮在头顶上
      const top = i === 0 || i > 3, x = clamp(i === 0 || i === 6 ? _p.x - w / 2 : i === 4 ? _p.x - 26 : i === 5 ? _p.x - w + 26 : i === 1 ? b[2] + 12 : i === 2 ? b[0] - 12 - w : (b[0] + b[2] - w) / 2, 8, W - w - 8), y = clamp(i === 6 ? Math.min(_p.y, b[1] - 6) - hh : top ? _p.y - hh : i === 3 ? b[3] + 14 : my, 8, H - hh - 8);
      let sc = (i === 0 ? 0 : i === 6 ? 120 : i > 3 ? 300 : i === 3 ? 1000 : 900) + (i === this._ti ? 0 : 700) + over(b, x, y, w, hh) * 2.4; for (const r of this.rects) sc += over(r, x, y, w, hh) * r[4];
      if (sc < bs) { bs = sc; bi = i; bx = x; by = y; }
    }
    if (bi !== this._ti) { this._tox = (this._tx ?? bx) - bx; this._toy = (this._ty ?? by) - by; this._ti = bi; }
    this._tox = damp(this._tox, 0, 16, dt); this._toy = damp(this._toy, 0, 16, dt); this._tx = bx + this._tox; this._ty = by + this._toy;
    el.style.transform = `translate(${this._tx.toFixed(1)}px,${this._ty.toFixed(1)}px)`; if (el.hidden) el.hidden = false; this.tipR = [bx - 4, by - 4, bx + w + 4, by + hh + 4];
  }
  nudge() { this._force = this.S.t + 1.4; this.kick(this.e.tip, 'no'); }
  /** 点了一下就松手：晃一晃票签，闪亮「按住」 */
  nudgeHold() { this.nudge(); for (const k of this.e.tip.querySelectorAll('.hhw, kbd.tch')) this.kick(k, 'hint'); this.S.audio.play('deny', { vol: 0.45 }); }
  // ---------- 避让 ----------
  /** 量一遍 HUD 各块和玩家占的屏幕位置，供气泡与指针避让 */
  _measure(dt) {
    const S = this.S, E = this.e, P = S.player, b = this.body, H = P.held, top = H?.kind === 'stack' ? Math.max(1.8, 1.3 + H.bars.length * 0.13) : 1.8;
    S.engine.project(_v.set(P.pos.x, 0, P.pos.z), S.camera, _p); const x = _p.x, y1 = _p.y; S.engine.project(_v.setY(top), S.camera, _p); const y0 = _p.y, w = 0.45 * (y1 - y0) * (1.8 / top); b[0] = x - w; b[1] = y0 - 2; b[2] = x + w; b[3] = y1 + 6;
    if ((this._mt -= dt) > 0) return; this._mt = 0.2; const L = (this.rects = []);
    const add = (el, m = 4, k = 1) => { if (el.hidden) return; const r = boxOf(el); if (r.width) L.push([r.left - m, r.top - m, r.right + m, r.bottom + m, k]); };
    for (const el of [E.clock, E.radio, E.greed, E.left, E.job, E.right, E.pause, E.tut, E.card, E.stat, ...S.ui.toasts.children]) add(el);
    if (S.input.touch) for (const n in S.input.tb) if (!S.input.tb[n].classList.contains('off')) add(S.input.tb[n], 2, 3);
    if (S.input.touch && S.input.base) add(S.input.base, 10, 1.5);
    this.ckB = boxOf(E.clock).bottom || 0; const n = S.ui.bannerEl; this.ban = 0; if (!n.hidden) { for (const c of n.children) if (!c.classList.contains('band')) add(c); this.ban = boxOf(n).bottom; }
  }
  // ---------- 开锁：保险柜转盘 ----------
  _buildLock() {
    const o = (this.lk = {}), g = svg('svg', { viewBox: '-104 -104 208 208' });
    g.innerHTML = '<defs><linearGradient id="hhBr" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".34" stop-color="#e2a83a"/><stop offset=".62" stop-color="#8f5a12"/><stop offset="1" stop-color="#f0c05a"/></linearGradient><radialGradient id="hhFc" cy=".38"><stop offset="0" stop-color="#4a342b"/><stop offset=".72" stop-color="#2a1a15"/><stop offset="1" stop-color="#180c09"/></radialGradient></defs>';
    g.append(svg('circle', { r: 101, class: 'rim' }), svg('circle', { r: 101, class: 'rl' }), svg('circle', { r: 89, class: 'face' }));
    let tk = '', tl = ''; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.2832, big = i % 5 === 0, q = `M${(Math.sin(a) * 85).toFixed(1)} ${(-Math.cos(a) * 85).toFixed(1)}L${(Math.sin(a) * (big ? 78 : 81.5)).toFixed(1)} ${(-Math.cos(a) * (big ? 78 : 81.5)).toFixed(1)}`; big ? (tl += q) : (tk += q); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; tk += `M${(Math.sin(a) * 93).toFixed(1)} ${(-Math.cos(a) * 93).toFixed(1)}L${(Math.sin(a) * 98).toFixed(1)} ${(-Math.cos(a) * 98).toFixed(1)}`; } // 外圈滚花
    g.append(svg('path', { d: tk, class: 'tk' }), svg('path', { d: tl, class: 'tl' }), svg('circle', { r: 62, class: 'slot' }));
    o.zone = svg('path', { class: 'zone' }); o.core = svg('path', { class: 'core' }); g.append(o.zone, o.core);
    o.nd = h('i.nd', { html: '<svg viewBox="-104 -104 208 208"><path class="s" d="M-4 14 0-80 4 14z" transform="translate(2 4)"/><path d="M-4.500 16 0-80 0 16z"/><path class="d" d="M0-80 4.500 16H0z"/></svg>' });
    o.pins = h('div.hpins'); o.tip = h('span'); o.rp = h('i.rp'); o.face = h('div.fcx', g, o.nd, h('i.hcb'), o.pins, o.rp); this.e.lock.append(o.face, h('div.hcue', (o.key = h('kbd')), o.tip));
  }
  lock(k, ok = false) {
    const el = this.e.lock, o = this.lk; if (!k) { if (ok) { this._done = true; const L = o.pins.lastChild; L?.classList.add('on'); this.kick(o.rp, 'ring'); this.kick(o.face, 'ok'); clearTimeout(this._lt); this._lt = setTimeout(() => { el.hidden = true; this._done = false; }, 205); } else el.hidden = true; return; }
    if (el.hidden || this._done) { clearTimeout(this._lt); this._done = false; el.hidden = false; this.kick(o.face, 'dial'); o.pins.replaceChildren(...Array.from({ length: k.pins }, () => h('i'))); const tc = this.S.input.touch; o.key.hidden = tc; this.txt(o.key, KEYCAP.action); this.txt(o.tip, tc ? '指针进绿区就点「撬」' : '指针进绿区时按下'); this._kz = null; this._kp = k.pin; }
    if (this._kp !== k.pin) { this._kp = k.pin; const p = o.pins.children[k.pin - 1]; if (p) { p.classList.add(k.core0 ? 'au' : 'on'); this.kick(p, 'star'); } el.dataset.r = k.core0 ? 'gold' : ''; this.kick(o.rp, 'ring'); }
    if (this._kz !== k.c) { this._kz = k.c; o.zone.setAttribute('d', arc(66, k.c - k.w / 2, k.c + k.w / 2)); o.core.setAttribute('d', arc(66, k.c - k.core / 2, k.c + k.core / 2)); [...o.pins.children].forEach((p, i) => { if (i < k.pin && !p.className) p.className = 'on'; }); }
    o.nd.style.transform = `rotate(${k.ang.toFixed(3)}rad)`;
    // 转盘连同下方提示整体摆放：竖屏放玩家脚下，矮横屏放旁边，桌面放头顶或侧面
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = S.cam.lay, tc = S.input.touch, sc = lay === 'd' ? 1 : H < 400 ? 0.8 : 0.88, hw = 104 * sc, hh = 126 * sc, right = Math.sin(k.b.yaw) > 0.3; S.engine.project(_v.copy(S.player.pos).setY(1.2), S.camera, _p); let x = _p.x, y = _p.y;
    if (lay === 'p') { x = tc ? W / 2 : x; y += 48 + hh; } else if (lay === 's') x += (hw + 38) * (right ? 1 : -1); else { y -= 190; if (W > 700 && k.b.yaw !== 0) x += right ? 190 : -190; }
    if (lay === 'd' && y < 85 + hh && x === _p.x) x += W - x > 420 ? 190 : -190; // 头顶放不下就挪到旁边，别盖住角色
    x = clamp(x, hw + 8, W - hw - (lay === 's' && tc ? 112 : 8)); y = clamp(y, (lay === 's' ? 64 : lay === 'p' ? 130 : 105) + hh, H - hh - (lay === 'p' && tc ? 150 : 8));
    el.style.transform = `translate(${(x + Math.sin(k.shake * 40) * k.shake * 9).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(sc * (1 + k.hit * 0.06)).toFixed(3)})`; const f = k.flash > 0.05 ? 'bad' : k.hit > 0.05 ? (k.core0 ? 'gold' : 'good') : ''; if (el._f !== f) el.dataset.f = el._f = f;
  }
  // ---------- 屏幕边缘指针 ----------
  _edge(el, x, z, y, label, lt, dt, force = false) {
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = this.lay; S.engine.project(_v.set(x, y, z), S.camera, _p); const pad = 46, top = Math.max(lay === 'p' ? 152 : lay === 's' ? 92 : 128, this.ckB + 30, this.ban ? this.ban + 40 : 0), bot = S.input.touch && lay === 'p' ? 262 : lay === 's' ? 92 : 146;
    const inside = _p.x > pad && _p.x < W - pad && _p.y > top - 34 && _p.y < H - bot + 30 && _p.z < 1;
    if (inside && !force) { el.hidden = true; return; }
    const cx = W / 2, cy = (top + H - bot) / 2; let dx = _p.x - cx, dy = _p.y - cy; if (_p.z > 1) { dx = -dx; dy = -dy; }
    const k = inside ? 1 : Math.min((W / 2 - pad) / Math.max(1, Math.abs(dx)), ((H - bot - top) / 2) / Math.max(1, Math.abs(dy)), 1), x0 = cx + dx * k, y0 = cy + dy * k;
    // 让位：在附近的候选位置里挑一个，不压 HUD、玩家、气泡和先摆好的指针，又离原位最近
    const fresh = el.hidden; if (fresh) { el._px = el._py = 0; el._ct = 0; }
    if ((el._ct -= dt) <= 0) {
      el._ct = 0.12; let bs = 1e9, bx = 0, by = 0;
      for (const oy of OY) for (const ox of OX) {
        const px = x0 + ox, py = y0 + oy; if (ox || oy) if (px < pad - 6 || px > W - pad + 6 || py < top - 30 || py > H - bot + 24) continue;
        let c = Math.hypot(ox, oy) + Math.hypot(ox - el._px, oy - el._py) * 0.35; if (c > bs) continue;
        const o = (r, k) => { c += over(r, px - 31, py - 31, 62, 78) * k; }; for (const r of this.placed) o(r, 0.2); for (const r of this.rects) o(r, 0.06 * r[4]); if (!inside) o(this.body, 0.3);
        if (c < bs) { bs = c; bx = ox; by = oy; }
      }
      el._px = bx; el._py = by;
    }
    el._ox = fresh ? el._px : damp(el._ox, el._px, 12, dt); el._oy = fresh ? el._py : damp(el._oy, el._py, 12, dt); const qx = x0 + el._px, qy = y0 + el._py; this.placed.push([qx - 31, qy - 31, qx + 31, qy + 47]);
    const sx = x0 + el._ox, sy = y0 + el._oy; if (fresh) { el.hidden = false; this.kick(el._pt, 'pop'); } el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
    const a = (inside ? 1.5708 : _p.z > 1 ? Math.atan2(dy, dx) : Math.atan2(_p.y - sy, _p.x - sx)).toFixed(2); if (el._a !== a) { el._a = a; el._pt.style.transform = `rotate(${a - 0.7854}rad)`; } this.txt(lt, label); // 水滴的尖角本来朝右下 45 度
  }
  _edges(dt) {
    const S = this.S, v = S.van.at, P = S.player, p = P.pos, E = this.e, D = (x, z) => `${Math.round(Math.hypot(x - p.x, z - p.z))}m`;
    if (S.phase !== 'play' || P.grab) { E.arrow.hidden = E.mark.hidden = E.goal.hidden = true; return; }
    this.placed = this.tipR ? [this.tipR] : [];
    // 引导目标优先：在画面外时给一个金色指针
    const g = S.tut.goal, load = !!(P.held || P.bag.length); if (g) { if (this.set('gi', E.goalI, g.ic)) E.goalI.replaceChildren(icon(g.ic)); this._edge(E.goal, g.x, g.z, 0.6, D(g.x, g.z), E.goalT, dt); } else E.goal.hidden = true;
    // 面包车：手里有货指车尾，空手（或已经在车旁）指驾驶座
    if (g && (!load || g.ic === 'tab_van')) E.arrow.hidden = true;
    else { const dr = v.door, seat = !load || Math.hypot(dr.x - p.x, dr.z - p.z) < 3.4, x = seat ? dr.x : v.x, z = seat ? dr.z : v.rear + 1.5; this._edge(E.arrow, x, z, 0, D(x, z), E.arrowT, dt); }
    const d = S.heavy.drag, gt = !d && S.level.gates.find((g) => g.state === 'drill');
    if (d) this._edge(E.mark, d.s.x, d.s.z, 3, d.s.state === 'jam' ? '卡住！踹它' : `${Math.round((d.done / d.len) * 100)}%`, E.markT, dt, true); else if (gt) this._edge(E.mark, gt.x, gt.z, 2.6, `熔门 ${Math.round(gt.t * 100)}%`, E.markT, dt, true); else E.mark.hidden = true;
    this.cls('mj', E.mark, 'jam', d?.s.state === 'jam'); this.cls('mg', E.mark, 'gate', !d && !!gt);
  }
  /** 画面边缘的氛围：警报是左右交替的警灯，最后 15 秒随秒针收紧，被拍到泛黄 */
  _edgeFx() {
    const E = this.e, S = this.S, live = S.phase !== 'intro', m = S.alarm && live ? 'alarm' : this._seen ? 'cam' : S.phase === 'play' && S.time <= 15 ? 'hot' : ''; if (this.c.vg !== m) { this.c.vg = m; E.vig.dataset.m = m; }
    S.engine.hold.vignette = m === 'alarm' ? 0.34 : m === 'hot' ? 0.12 + (1 - S.time / 15) * 0.2 : 0;
  }
  // ---------- 事件反馈 ----------
  /** 手机上横幅和对讲机挤在同一行：横幅在，就等它走了再说 */
  _narrow() { const e = this.S.engine; return (e.w <= 760 || e.h <= 480) && !this.S.ui.bannerEl.hidden; }
  /** 对讲机插话：倒计时下面冒出一行，说完就收 */
  radio(text, sec = 3.2) { const E = this.e; if (this._narrow()) { this._rq = [text, sec]; return; } this.txt(E.radioT, text); E.radio.hidden = false; this._rt = sec; this.kick(E.radio, 'rise'); this.S.audio.play('radio', { vol: 0.7 }); }
  /** 「安保 N 秒后赶到」飞进倒计时，开始读秒 */
  armed() { this.kick(this.e.clock, 'loss'); this.S.engine.pulse('chroma', 0.4); }
  seen(on) { this._seen = on; this.cls('cs', this.e.clock, 'fast', on); }
  pop() { this.kick(this.e.hold, 'bump'); }
  flash() { this.kick(this.e.stat, 'shake'); }
  hurt() { this.kick(this.e.hurt, 'hit'); this.S.engine.pulse('chroma', 0.9); this.S.engine.pulse('vignette', 0.6); }
  white() { this.S.engine.pulse('flash', 0.96); }
  loss() { this.kick(this.e.clock, 'loss'); this.S.engine.pulse('chroma', 0.45); }
  onGrab(left) { this.hurt(); this.kick(this.e.hearts, 'star'); this.S.ui.banner('被抓住了！', this.S.input.touch ? `狂点按钮挣脱 · 还剩 ${left} 次` : `狂按 ${KEYCAP.action} 挣脱 · 还剩 ${left} 次`, 'bad', 1300); }
  alert(kind, text) { this.S.ui.toast(text, 'bad', 2400); }
  toastGood(t) { this.S.ui.toast(t, 'good', 2000); }
  // ---------- 引导 ----------
  /** 分步引导票签。step: {n,total,title,text} | null */
  tut(step, done = false) {
    const el = this.e.tut; if (!step) { el.hidden = true; return; }
    if (done) { el.classList.add('done'); this.kick(el.querySelector('.ck'), 'stamp'); return; }
    el.className = 'hh-tut'; const N = step.total || 6;
    el.replaceChildren(h('div.no', h('b.num', String(step.n)), h('small.num', '/' + N)), h('div.tx', h('b', step.title), h('span', step.text), h('div.dots', Array.from({ length: N }, (_, i) => h('i' + (i < step.n - 1 ? '.on' : i === step.n - 1 ? '.now' : ''))))), h('i.ck', icon('check'))); el.hidden = false; this.kick(el, 'drop');
  }
  /** 新搬法讲解卡 */
  card(method, ms = 7000) {
    const M = METHODS[method], el = this.e.card; if (!M) return; el.replaceChildren(h('div.no', icon(method)), h('div.tx', h('small', '新手法'), h('b', M.name), h('span', M.desc))); el.hidden = false; this.kick(el, S_W(this.S) ? 'drop' : 'slide'); this._cardT = ms / 1000;
  }
  tick(dt) { if (this._cardT > 0 && (this._cardT -= dt) <= 0) this.e.card.hidden = true; }
}
/** 小图：侧面的巡逻车、银行。画在「安保还有多远」那条路上 */
const COP = '<svg viewBox="0 0 44 24"><path class="gl" d="M14 7 18 2h11l5 5z"/><path class="bd" d="M3 19V12q0-3 4-3.500L12 8l4.500-6q.6-.8 1.700-.8h11.300q1 0 1.700.7L36 8l4 .8q2.500.5 2.500 3V19z"/><path class="wh" d="M12 9.500h20v6H12z"/><path class="wn" d="m15 8 3.700-4.800h4.300V8zM25 3.200h4L32.500 8H25z"/><circle class="ty" cx="12" cy="19" r="4"/><circle class="ty" cx="34" cy="19" r="4"/><circle class="hb" cx="12" cy="19" r="1.600"/><circle class="hb" cx="34" cy="19" r="1.600"/></svg><i class="lr"></i><i class="lb"></i>';
const BANK = '<svg viewBox="0 0 26 26"><path d="M13 1.500 25 8.500v2.500H1V8.500z"/><path d="M3.500 12h3.600v8H3.500zM11.200 12h3.600v8h-3.600zM18.900 12h3.600v8h-3.600zM1.500 21.200h23V24.500h-23z"/></svg>';
const S_W = (S) => S.engine.w <= 760 || S.engine.h <= 480; // 手机上卡片从上方落下，不从右侧滑入
export { LOOT };

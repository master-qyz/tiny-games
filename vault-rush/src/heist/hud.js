// 金库 HUD：倒计时牌、通缉/挣脱/悬赏、车厢载重、手持状态、提示气泡、开锁转盘、边缘指针
import { boxOf } from '../core/screen.js';
import './heist.css';
import * as THREE from 'three';
import { h, clamp, mmss, money, damp } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { KEYCAP, MOUSECAP } from '../core/input.js';
import { METHODS, LOOT } from '../data/config.js';

const _v = new THREE.Vector3(), _p = {};
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
const arc = (r, a0, a1) => { const p = (a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`; };

/** 边缘指针让位时尝试的偏移 */
const OX = [0, -34, 34, -68, 68, -102, 102, -140, 140, -190, 190, -250, 250, -320, 320], OY = [0, 40, -40, 80, 130];
/** 矩形 r=[x0,y0,x1,y1] 与 (x,y,w,h) 的重叠面积 */
const over = (r, x, y, w, h) => Math.max(0, Math.min(r[2], x + w) - Math.max(r[0], x)) * Math.max(0, Math.min(r[3], y + h) - Math.max(r[1], y));

export class Hud {
  constructor(S) {
    this.S = S; this.c = {}; this.shown = 0; this.rects = []; this.body = [0, 0, 0, 0]; this._mt = 0; this.ban = 0; this._ti = 0; this._tox = this._toy = 0; this._force = -1; const run = S.run, st = run.stats;
    const E = (this.e = {});
    this.root = h('div.hh',
      (E.vig = h('div.hh-vig')), (E.white = h('div.hh-white')),
      (E.left = h('div.hh-left',
        (E.stars = h('div.hh-stars', { 'aria-label': '通缉星级' }, [0, 1, 2, 3, 4].map(() => icon('star')))),
        (E.hearts = h('div.hh-hearts', { 'aria-label': '剩余挣脱次数' }, icon('vest'), (E.heartN = h('b.num')))),
        (E.flash = h('div.hh-hearts', { hidden: !st.flash }, icon('flash'), (E.flashN = h('b.num')))))),
      (E.job = h('div.hh-job', icon('target'), h('span', run.jobText), (E.jobP = h('b.num')))),
      (E.clock = h('div.hh-clock', (E.cl = h('small', '安保到达')), (E.cd = h('b.num')))),
      (E.greed = h('div.hh-greed', { hidden: true }, h('small', '贪婪倍率'), (E.gx = h('b.num')), (E.gn = h('i')))),
      (E.right = h('div.hh-right',
        (E.total = h('b.hh-total.num', '$0')),
        h('div.hh-cap', { title: '车厢载重' }, (E.capF = h('i')), (E.capT = h('span.num'))))),
      (E.pause = h('button.hh-pause', { 'aria-label': '暂停', onclick: () => S.game.pause(true) }, icon('pause'))),
      (E.tut = h('div.hh-tut', { hidden: true })), (E.card = h('div.hh-card', { hidden: true })),
      (E.stat = h('div.hh-stat', (E.hold = h('div.hh-hold')), h('div.hh-sta', { title: '体力（奔跑消耗）' }, icon('shoes'), h('div.tr', (E.sta = h('i')))))),
      (E.tip = h('div.hh-tip', { hidden: true })), (E.lock = h('div.hh-lock', { hidden: true })),
      (E.goal = h('div.hh-edge.goal', { hidden: true }, h('div.hpt'), (E.goalI = h('span.gi')), (E.goalT = h('b.num')))),
      (E.arrow = h('div.hh-edge.van', { hidden: true }, h('div.hpt'), icon('tab_van'), (E.arrowT = h('b.num')))),
      (E.mark = h('div.hh-edge.mark', { hidden: true }, h('div.hpt'), icon('winch'), icon('drill'), (E.markT = h('b')))),
      (E.keys = h('div.hh-keys')));
    S.ui.hud.append(this.root);
    this._buildLock(); this._holdKey = null; this._keys();
    E.stars.children[0].parentNode.dataset.n = 0;
  }
  dispose() { this.root.remove(); }
  set(k, el, v) { if (this.c[k] === v) return false; this.c[k] = v; el.textContent = v; return true; }
  cls(k, el, name, on) { on = !!on; if (this.c[k] === on) return; this.c[k] = on; el.classList.toggle(name, on); }
  /** 重放一次 CSS 动画 */
  kick(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

  _keys() {
    const S = this.S, k = (key, t) => h('span', h('kbd', key), t);
    this.e.keys.replaceChildren(k('WASD', '移动'), k('Shift', '奔跑'), k(`${KEYCAP.action} / ${MOUSECAP.action}`, '动作'), k(`${KEYCAP.throw} / ${MOUSECAP.throw}`, '抛/放下'), S.run.stats.flash ? k(KEYCAP.tool, '闪光弹') : '');
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, E = this.e, run = S.run, P = S.player, al = S.alarm; this.lay = S.cam.lay; this.cls('tch', this.root, 'tch', S.input.touch); this.cls('lk', this.root, 'lk', !!S.crack.lock);
    // 倒计时
    const t = al ? run.overstay : S.time; this.cls('cr', E.clock, 'hot', !al && S.time <= 15); this.cls('ca', E.clock, 'over', al);
    this.set('cd', E.cd, al ? '+' + mmss(t) : S.time < 10 ? S.time.toFixed(1) : mmss(Math.ceil(S.time)));
    this.set('cl', E.cl, al ? '安保已到' : '安保到达');
    const sec = Math.ceil(S.time); if (!al && sec !== this._sec) { if (sec <= 15 && this._sec !== undefined) this.kick(E.clock, 'beat'); this._sec = sec; }
    if (al) { const g = S.greed(); if (E.greed.hidden) { E.greed.hidden = false; this.kick(E.greed, 'in'); } if (this.set('gx', E.gx, '×' + g.toFixed(1))) this.kick(E.greed, 'in'); const nx = 15 - (run.overstay % 15); this.set('gn', E.gn, g >= 1.59 ? '已到上限' : S.engine.w <= 760 ? `${Math.ceil(nx)}秒↑` : `${Math.ceil(nx)} 秒后再涨`); }
    // 星 / 命
    const n = S.stars(); if (this.c.st !== n) { const old = this.c.st ?? n; this.c.st = n; [...E.stars.children].forEach((s, i) => { s.classList.toggle('on', i < n); if (i >= old && i < n) this.kick(s, 'pop'); }); }
    this.set('hn', E.heartN, String(P.hearts)); this.set('fn', E.flashN, String(S.haz.flashes));
    this.set('jp', E.jobP, S.jobProgress());
    // 车内总额
    this.shown = Math.abs(S.van.value - this.shown) < 1 ? S.van.value : damp(this.shown, S.van.value, 7, dt); if (this.set('tv', E.total, money(Math.round(this.shown))) && S.van.value !== this._tv) { if (S.van.value > (this._tv || 0)) this.kick(E.total, 'pop'); this._tv = S.van.value; }
    const r = clamp(S.van.ratio, 0, 1); const rr = Math.round(r * 200) / 2; if (this.c.cr2 !== rr) { this.c.cr2 = rr; E.capF.style.transform = `scaleX(${r})`; this.cls('cf', E.capF, 'full', r > 0.97); } this.set('ct', E.capT, `${Math.round(S.van.weight)} / ${S.van.cap} kg`);
    // 体力
    const sp = P.stamina / P.st.stamina; E.sta.style.transform = `scaleX(${sp.toFixed(3)})`; this.cls('sw', E.sta, 'low', P.winded || sp < 0.25);
    this._hold(P); this._measure(dt); this._tip(dt); this._edges(dt); this._edgeFx(dt);
  }
  // ---------- 手持物状态 ----------
  _hold(P) {
    const E = this.e, H = P.held, kind = H ? H.kind : 'bag';
    if (kind !== this._holdKey) {
      this._holdKey = kind; const o = (this.o = {});
      const row = (ic, ...k) => h('div.hrow', icon(ic), ...k);
      const bar = (name) => h('div.hbar', { className: 'hbar ' + name }, (o.f = h('i')));
      if (kind === 'bag') E.hold.replaceChildren(row('bag', h('div.hcol', h('div.hln', h('span', '背包'), (o.n = h('b.num')), (o.v = h('em.num'))), bar('bag'))));
      if (kind === 'stack') E.hold.replaceChildren(row('stack', h('div.hcol', h('div.hln', h('span', '金条'), (o.n = h('b.num')), (o.v = h('em.num'))), h('div.hgauge', (o.nd = h('i')))), (o.hint = h('span.hhint', KEYCAP.throw + ' 放下'))));
      if (kind === 'sack') E.hold.replaceChildren(row('toss', h('div.hcol', h('div.hln', (o.t = h('span'))), bar('charge'))));
      if (kind === 'art') E.hold.replaceChildren(row('fragile', h('div.hcol', h('div.hln', h('span', H.item.type === 'trophy' ? '宝物完好' : '画作完好'), (o.n = h('b.num')), (o.v = h('em.num'))), bar('art'))));
      if (kind === 'pallet') E.hold.replaceChildren(row('push', h('div.hcol', h('div.hln', h('span', '钞票垛'), (o.v = h('em.num'))), bar('speed'))));
      if (kind === 'hook') E.hold.replaceChildren(row('winch', h('div.hcol', h('div.hln', h('span', '钢索钩：走到金像旁挂上')))));
      this.kick(E.hold, 'in');
    }
    const o = this.o, S = this.S, touch = S.input.touch;
    if (kind === 'bag') { const f = P.bagSlots / P.bagCap; if (this.txt(o.n, `${P.bagSlots}/${P.bagCap}`)) this.txt(o.v, P.bag.length ? money(P.bagValue()) : '空'); o.f.style.transform = `scaleX(${f})`; o.f.parentNode.classList.toggle('full', f >= 0.999); }
    else if (kind === 'stack') { this.txt(o.n, `${H.bars.length}/${P.st.stackMax}`); this.txt(o.v, money(H.bars.length * S.level.val('gold'))); const m = clamp(H.danger / 1.28, 0, 1), a = Math.sign(H.tx * Math.cos(P.yaw * 0) || 1) * m; o.nd.style.left = `${50 + a * 48}%`; o.nd.parentNode.dataset.z = m > 0.66 ? 2 : m > 0.45 ? 1 : 0; }
    else if (kind === 'sack') { this.txt(o.t, H.charge > 0 ? (H.v?.lock ? '瞄准车厢，松手！' : '松手抛出') : touch ? '按住「抛」蓄力' : `按住 ${KEYCAP.throw} 蓄力抛出`); o.f.style.transform = `scaleX(${H.charge || 0})`; o.f.parentNode.classList.toggle('lock', !!(H.charge > 0 && H.v?.lock)); }
    else if (kind === 'art') { const q = H.item.q; this.txt(o.n, `${Math.floor(q * 100)}%`); this.txt(o.v, money(S.level.val(H.item.type, q))); o.f.style.transform = `scaleX(${q})`; o.f.parentNode.dataset.z = q >= 0.99 ? 0 : q > 0.7 ? 1 : 2; }
    else if (kind === 'pallet') { this.txt(o.v, money(S.level.val('pallet', 1 - H.p.loss))); o.f.style.transform = `scaleX(${clamp(Math.abs(H.v) / 4.6, 0, 1)})`; }
  }
  txt(el, v) { if (el._t === v) return false; el._t = v; el.textContent = v; return true; }
  // ---------- 提示气泡 ----------
  _tip(dt) {
    const S = this.S, E = this.e, t = S.interact.cur, el = E.tip, H0 = S.player.held; this.tipR = null;
    const show = t && !t.quiet && S.phase === 'play' && !(t.busy && (S.player.speed > 1.2 && this._force < S.t)); // “手里占着”只在停下来或按了键时提示，路过不打扰
    if (S.phase === 'play' || S.phase === 'intro') {
      S.input.setLabel('action', S.crack.lock ? '撬！' : t && !t.dim ? t.touch : S.player.held?.kind === 'pallet' ? '松手' : '动作');
      const H = S.player.held; S.input.setLabel('throw', H ? (H.kind === 'sack' ? '抛' : H.kind === 'pallet' ? null : '放下') : null); S.input.setLabel('tool', S.haz.flashes > 0 ? '闪光' : null);
    }
    if (!show) { if (!el.hidden) el.hidden = true; this._tk = null; return; }
    const key = t.verb + '|' + (t.sub || '') + '|' + (t.alt || '') + '|' + t.val + t.mode + t.dim + S.input.touch + (t.busy ? H0?.kind : '');
    if (key !== this._tk) {
      const fresh = !this._tk || this._tt !== t; this._tk = key; this._tt = t; const touch = S.input.touch, kb = (m) => h('kbd' + (touch ? '.tch' : ''), touch ? (m === 'hold' ? '按住' : '点按') : KEYCAP.action), cap = (m) => (!touch && m === 'hold' ? h('span.hcap', kb(m), h('small', '按住')) : kb(m));
      const val = t.val ? h('em.num', money(t.val)) : t.q ? h('em', t.q) : null;
      el.className = 'hh-tip' + (t.dim ? ' dim' : '');
      if (t.mode === 'dual' && !t.dim) el.replaceChildren(h('div.htwo', h('div', kb('hold'), h('small', touch ? '' : '按住'), h('b', t.verb)), h('div.alt', kb('tap'), h('small', touch ? '' : '点按'), h('b', t.alt))), val || '', (this.ring = h('i.pg')));
      else el.replaceChildren(t.dim ? icon(t.busy ? { stack: 'stack', sack: 'toss', art: 'fragile', hook: 'winch' }[H0?.kind] || 'lock' : 'lock') : cap(t.mode), h('div.htx', h('b', t.verb), t.sub ? h('small', t.sub) : null), val || '', (this.ring = h('i.pg')));
      if (fresh) { this.kick(el, 'in'); this._ti = 0; this._tox = this._toy = 0; }
      el.hidden = false; this._tw = el.offsetWidth; this._th = el.offsetHeight;
    }
    this.ring.style.transform = `scaleX(${clamp(t.prog || 0, 0, 1)})`;
    // 位置：默认在目标上方；会压住倒计时、卡片、按钮或玩家时，改为偏左/偏右、玩家两侧或脚下
    S.engine.project(_v.set(t.x, t.y, t.z), S.camera, _p); const W = S.engine.w, H = S.engine.h, w = this._tw, hh = this._th, b = this.body, my = (b[1] + b[3]) / 2 - hh / 2;
    let bi = 0, bs = 1e9, bx = 0, by = 0;
    for (let i = 0; i < 6; i++) {
      const top = i === 0 || i > 3, x = clamp(i === 0 ? _p.x - w / 2 : i === 4 ? _p.x - 26 : i === 5 ? _p.x - w + 26 : i === 1 ? b[2] + 12 : i === 2 ? b[0] - 12 - w : (b[0] + b[2] - w) / 2, 8, W - w - 8), y = clamp(top ? _p.y - hh : i === 3 ? b[3] + 14 : my, 8, H - hh - 8);
      let sc = (i === 0 ? 0 : i > 3 ? 300 : i === 3 ? 1400 : 900) + (i === this._ti ? 0 : 700) + over(b, x, y, w, hh) * 1.3; for (const r of this.rects) sc += over(r, x, y, w, hh) * r[4];
      if (sc < bs) { bs = sc; bi = i; bx = x; by = y; }
    }
    if (bi !== this._ti) { this._tox = (this._tx ?? bx) - bx; this._toy = (this._ty ?? by) - by; this._ti = bi; }
    this._tox = damp(this._tox, 0, 16, dt); this._toy = damp(this._toy, 0, 16, dt); this._tx = bx + this._tox; this._ty = by + this._toy;
    el.style.transform = `translate(${this._tx.toFixed(1)}px,${this._ty.toFixed(1)}px)`; if (el.hidden) el.hidden = false; this.tipR = [bx - 4, by - 4, bx + w + 4, by + hh + 4];
  }
  nudge() { this._force = this.S.t + 1.4; this.kick(this.e.tip, 'no'); }
  /** 点了一下就松手：晃一晃气泡，闪亮「按住」 */
  nudgeHold() { this.nudge(); this.kick(this.e.tip, 'hold'); this.S.audio.play('deny', { vol: 0.45 }); }
  // ---------- 避让 ----------
  /** 量一遍 HUD 各块和玩家占的屏幕位置，供气泡与指针避让 */
  _measure(dt) {
    const S = this.S, E = this.e, P = S.player, b = this.body, H = P.held, top = H?.kind === 'stack' ? Math.max(1.8, 1.3 + H.bars.length * 0.13) : 1.8;
    S.engine.project(_v.set(P.pos.x, 0, P.pos.z), S.camera, _p); const x = _p.x, y1 = _p.y; S.engine.project(_v.setY(top), S.camera, _p); const y0 = _p.y, w = 0.45 * (y1 - y0) * (1.8 / top); b[0] = x - w; b[1] = y0 - 2; b[2] = x + w; b[3] = y1 + 6;
    if ((this._mt -= dt) > 0) return; this._mt = 0.2; const L = (this.rects = []);
    const add = (el, m = 4, k = 1) => { if (el.hidden) return; const r = boxOf(el); if (r.width) L.push([r.left - m, r.top - m, r.right + m, r.bottom + m, k]); };
    for (const el of [E.clock, E.greed, E.left, E.job, E.right, E.pause, E.tut, E.card, E.stat, ...S.ui.toasts.children]) add(el);
    if (S.input.touch) for (const n in S.input.tb) if (!S.input.tb[n].classList.contains('off')) add(S.input.tb[n], 2, 3);
    if (S.input.touch && S.input.base) add(S.input.base, 10, 1.5);
    const n = S.ui.bannerEl; this.ban = 0; if (!n.hidden) { for (const c of n.children) add(c); this.ban = boxOf(n).bottom; }
  }
  // ---------- 开锁 ----------
  _buildLock() {
    const o = (this.lk = {}), g = svg('svg', { viewBox: '-100 -100 200 200' });
    g.append(svg('circle', { r: 96, class: 'rim' }), svg('circle', { r: 88, class: 'face' }));
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, l = i % 5 ? 4 : 9; g.append(svg('line', { x1: Math.sin(a) * 84, y1: -Math.cos(a) * 84, x2: Math.sin(a) * (84 - l), y2: -Math.cos(a) * (84 - l), class: 'tk' })); }
    o.zone = svg('path', { class: 'zone' }); o.core = svg('path', { class: 'core' }); o.nd = svg('g', { class: 'nd' }, svg('path', { d: 'M-3.500 6 0 -74 3.500 6z' }), svg('circle', { r: 11 }));
    g.append(o.zone, o.core, o.nd); o.pins = h('div.hpins'); o.tip = h('span');
    this.e.lock.append(g, o.pins, h('div.hcue', (o.key = h('kbd')), o.tip));
  }
  lock(k, ok = false) {
    const el = this.e.lock, o = this.lk; if (!k) { if (ok) { this.kick(el, 'ok'); clearTimeout(this._lt); this._lt = setTimeout(() => { el.hidden = true; el.classList.remove('ok'); }, 220); [...o.pins.children].forEach((p) => p.classList.add('on')); } else el.hidden = true; return; }
    if (el.hidden || el.classList.contains('ok')) { clearTimeout(this._lt); el.hidden = false; el.classList.remove('ok'); this.kick(el, 'in'); o.pins.replaceChildren(...Array.from({ length: k.pins }, () => h('i'))); const tc = this.S.input.touch; o.key.hidden = tc; this.txt(o.key, KEYCAP.action); this.txt(o.tip, tc ? '指针进绿区就点「撬」' : '指针进绿区时按下'); this._kz = null; }
    if (this._kz !== k.c) { this._kz = k.c; o.zone.setAttribute('d', arc(66, k.c - k.w / 2, k.c + k.w / 2)); o.core.setAttribute('d', arc(66, k.c - k.core / 2, k.c + k.core / 2)); [...o.pins.children].forEach((p, i) => p.classList.toggle('on', i < k.pin)); }
    o.nd.setAttribute('transform', `rotate(${(k.ang * 57.2958).toFixed(1)})`);
    // 转盘连同下方提示整体摆放：竖屏放玩家脚下，矮横屏放旁边，桌面放头顶或侧面
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = S.cam.lay, tc = S.input.touch, sc = lay === 'd' ? 1 : H < 400 ? 0.8 : 0.88, hw = 104 * sc, hh = 126 * sc, right = Math.sin(k.b.yaw) > 0.3; S.engine.project(_v.copy(S.player.pos).setY(1.2), S.camera, _p); let x = _p.x, y = _p.y;
    if (lay === 'p') { x = tc ? W / 2 : x; y += 48 + hh; } else if (lay === 's') x += (hw + 38) * (right ? 1 : -1); else { y -= 190; if (W > 700 && k.b.yaw !== 0) x += right ? 190 : -190; }
    x = clamp(x, hw + 8, W - hw - (lay === 's' && tc ? 112 : 8)); y = clamp(y, (lay === 's' ? 64 : lay === 'p' ? 130 : 99) + hh, H - hh - (lay === 'p' && tc ? 150 : 8));
    el.style.transform = `translate(${x + Math.sin(k.shake * 40) * k.shake * 9}px,${y}px) translate(-50%,-50%) scale(${sc * (1 + k.hit * 0.06)})`; el.dataset.f = k.flash > 0.05 ? 'bad' : k.hit > 0.05 ? (k.core0 ? 'gold' : 'good') : '';
  }
  // ---------- 屏幕边缘指针 ----------
  _edge(el, x, z, y, label, lt, dt, force = false) {
    const S = this.S, W = S.engine.w, H = S.engine.h, lay = this.lay; S.engine.project(_v.set(x, y, z), S.camera, _p); const pad = 46, top = Math.max(lay === 'p' ? 152 : lay === 's' ? 88 : 118, this.ban ? this.ban + 40 : 0), bot = S.input.touch && lay === 'p' ? 262 : lay === 's' ? 92 : 146;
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
    const sx = x0 + el._ox, sy = y0 + el._oy; el.hidden = false; el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; el.style.setProperty('--a', inside ? '90deg' : (_p.z > 1 ? Math.atan2(dy, dx) : Math.atan2(_p.y - sy, _p.x - sx)) + 'rad'); this.txt(lt, label);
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
  _edgeFx() { const E = this.e, S = this.S; const m = S.alarm && S.phase !== 'intro' ? 'alarm' : this._seen ? 'cam' : S.phase === 'play' && S.time <= 15 ? 'hot' : ''; if (this.c.vg !== m) { this.c.vg = m; E.vig.dataset.m = m; } }
  // ---------- 事件反馈 ----------
  seen(on) { this._seen = on; this.cls('cs', this.e.clock, 'fast', on); }
  pop() { this.kick(this.e.hold, 'pop'); }
  flash() { this.kick(this.e.hold, 'shake'); }
  hurt() { this.kick(this.e.vig, 'hit'); }
  white() { this.kick(this.e.white, 'on'); }
  loss() { this.kick(this.e.clock, 'loss'); }
  onGrab(left) { this.hurt(); this.kick(this.e.hearts, 'pop'); this.S.ui.banner('被抓住了！', this.S.input.touch ? `狂点按钮挣脱 · 还剩 ${left} 次` : `狂按 ${KEYCAP.action} 挣脱 · 还剩 ${left} 次`, 'bad', 1300); }
  alert(kind, text) { this.S.ui.toast(text, 'bad', 2400); }
  toastGood(t) { this.S.ui.toast(t, 'good', 2000); }
  // ---------- 引导 ----------
  /** 分步引导条。step: {n,total,title,text} | null */
  tut(step, done = false) {
    const el = this.e.tut; if (!step) { el.hidden = true; return; }
    if (done) { el.classList.add('done'); return; }
    el.className = 'hh-tut'; el.replaceChildren(h('i.no.num', String(step.n)), h('div', h('b', step.title), h('span', step.text)), h('i.ck', icon('check'))); el.hidden = false; this.kick(el, 'in');
  }
  /** 新搬法讲解卡 */
  card(method, ms = 7000) {
    const M = METHODS[method], el = this.e.card; if (!M) return; el.replaceChildren(icon(method), h('div', h('b', `新手法 · ${M.name}`), h('span', M.desc))); el.hidden = false; this.kick(el, 'in'); this._cardT = ms / 1000;
  }
  tick(dt) { if (this._cardT > 0 && (this._cardT -= dt) <= 0) this.e.card.hidden = true; }
}
export { LOOT };

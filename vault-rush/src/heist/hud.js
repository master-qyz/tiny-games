// 金库 HUD：倒计时牌、通缉/挣脱/悬赏、车厢载重、手持状态、提示气泡、开锁转盘、边缘指针
import './heist.css';
import * as THREE from 'three';
import { h, clamp, mmss, money, damp } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { KEYCAP } from '../core/input.js';
import { METHODS, LOOT } from '../data/config.js';

const _v = new THREE.Vector3(), _p = {};
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
const arc = (r, a0, a1) => { const p = (a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`; };

export class Hud {
  constructor(S) {
    this.S = S; this.c = {}; this.shown = 0; const run = S.run, st = run.stats;
    const E = (this.e = {});
    this.root = h('div.hh',
      (E.vig = h('div.hh-vig')), (E.white = h('div.hh-white')),
      h('div.hh-left',
        (E.stars = h('div.hh-stars', { 'aria-label': '通缉星级' }, [0, 1, 2, 3, 4].map(() => icon('star')))),
        (E.hearts = h('div.hh-hearts', { 'aria-label': '剩余挣脱次数' }, icon('vest'), (E.heartN = h('b.num')))),
        (E.flash = h('div.hh-hearts', { hidden: !st.flash }, icon('flash'), (E.flashN = h('b.num'))))),
      (E.job = h('div.hh-job', icon('target'), h('span', run.jobText), (E.jobP = h('b.num')))),
      (E.clock = h('div.hh-clock', (E.cl = h('small', '安保到达')), (E.cd = h('b.num')))),
      (E.greed = h('div.hh-greed', { hidden: true }, h('small', '贪婪倍率'), (E.gx = h('b.num')), (E.gn = h('i')))),
      h('div.hh-right',
        (E.total = h('b.hh-total.num', '$0')),
        h('div.hh-cap', { title: '车厢载重' }, (E.capF = h('i')), (E.capT = h('span.num')))),
      h('button.hh-pause', { 'aria-label': '暂停', onclick: () => S.game.pause(true) }, icon('pause')),
      (E.tut = h('div.hh-tut', { hidden: true })), (E.card = h('div.hh-card', { hidden: true })),
      (E.stat = h('div.hh-stat', (E.hold = h('div.hh-hold')), h('div.hh-sta', (E.sta = h('i'))))),
      (E.tip = h('div.hh-tip', { hidden: true })), (E.lock = h('div.hh-lock', { hidden: true })),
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
    this.e.keys.replaceChildren(k('WASD', '移动'), k('Shift', '奔跑'), k(KEYCAP.action, '动作'), k(KEYCAP.throw, '抛/放下'), S.run.stats.flash ? k(KEYCAP.tool, '闪光弹') : '');
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, E = this.e, run = S.run, P = S.player, al = S.alarm;
    // 倒计时
    const t = al ? run.overstay : S.time; this.cls('cr', E.clock, 'hot', !al && S.time <= 15); this.cls('ca', E.clock, 'over', al);
    this.set('cd', E.cd, al ? '+' + mmss(t) : S.time < 10 ? S.time.toFixed(1) : mmss(Math.ceil(S.time)));
    this.set('cl', E.cl, al ? '安保已到' : '安保到达');
    const sec = Math.ceil(S.time); if (!al && sec !== this._sec) { if (sec <= 15 && this._sec !== undefined) this.kick(E.clock, 'beat'); this._sec = sec; }
    if (al) { const g = S.greed(); if (E.greed.hidden) { E.greed.hidden = false; this.kick(E.greed, 'in'); } if (this.set('gx', E.gx, '×' + g.toFixed(1))) this.kick(E.greed, 'in'); const nx = 15 - (run.overstay % 15); this.set('gn', E.gn, g >= 1.59 ? '已到上限' : `${Math.ceil(nx)} 秒后再涨`); }
    // 星 / 命
    const n = S.stars(); if (this.c.st !== n) { const old = this.c.st ?? n; this.c.st = n; [...E.stars.children].forEach((s, i) => { s.classList.toggle('on', i < n); if (i >= old && i < n) this.kick(s, 'pop'); }); }
    this.set('hn', E.heartN, String(P.hearts)); this.set('fn', E.flashN, String(S.haz.flashes));
    this.set('jp', E.jobP, S.jobProgress());
    // 车内总额
    this.shown = Math.abs(S.van.value - this.shown) < 1 ? S.van.value : damp(this.shown, S.van.value, 7, dt); if (this.set('tv', E.total, money(Math.round(this.shown))) && S.van.value !== this._tv) { if (S.van.value > (this._tv || 0)) this.kick(E.total, 'pop'); this._tv = S.van.value; }
    const r = clamp(S.van.ratio, 0, 1); const rr = Math.round(r * 200) / 2; if (this.c.cr2 !== rr) { this.c.cr2 = rr; E.capF.style.transform = `scaleX(${r})`; this.cls('cf', E.capF, 'full', r > 0.97); } this.set('ct', E.capT, `${Math.round(S.van.weight)} / ${S.van.cap} kg`);
    // 体力
    const sp = P.stamina / P.st.stamina; E.sta.style.transform = `scaleX(${sp.toFixed(3)})`; this.cls('sw', E.sta, 'low', P.winded || sp < 0.25);
    this._hold(P); this._tip(); this._edges(); this._edgeFx(dt);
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
  _tip() {
    const S = this.S, E = this.e, t = S.interact.cur, el = E.tip, show = t && !t.quiet && S.phase === 'play';
    if (S.phase === 'play' || S.phase === 'intro') {
      S.input.setLabel('action', S.crack.lock ? '撬！' : t && !t.dim ? t.touch : S.player.held?.kind === 'pallet' ? '松手' : '动作');
      const H = S.player.held; S.input.setLabel('throw', H ? (H.kind === 'sack' ? '抛' : H.kind === 'pallet' ? null : '放下') : null); S.input.setLabel('tool', S.haz.flashes > 0 ? '闪光' : null);
    }
    if (!show) { if (!el.hidden) el.hidden = true; this._tk = null; return; }
    const key = t.verb + '|' + (t.sub || '') + '|' + (t.alt || '') + '|' + t.val + t.mode + t.dim + S.input.touch;
    if (key !== this._tk) {
      const fresh = !this._tk || this._tt !== t; this._tk = key; this._tt = t; const touch = S.input.touch, cap = (m) => h('kbd' + (touch ? '.tch' : ''), touch ? (m === 'hold' ? '按住' : '点按') : KEYCAP.action);
      const val = t.val ? h('em.num', money(t.val)) : t.q ? h('em', t.q) : null;
      el.className = 'hh-tip' + (t.dim ? ' dim' : '');
      if (t.mode === 'dual' && !t.dim) el.replaceChildren(h('div.htwo', h('div', cap('hold'), h('small', touch ? '' : '按住'), h('b', t.verb)), h('div.alt', cap('tap'), h('small', touch ? '' : '点按'), h('b', t.alt))), val || '', (this.ring = h('i.pg')));
      else el.replaceChildren(t.dim ? icon('lock') : cap(t.mode), h('div.htx', h('b', t.verb), t.sub ? h('small', t.sub) : null), val || '', (this.ring = h('i.pg')));
      if (fresh) this.kick(el, 'in');
    }
    this.ring.style.transform = `scaleX(${clamp(t.prog || 0, 0, 1)})`;
    S.engine.project(_v.set(t.x, t.y, t.z), S.camera, _p); const w = (this._tw = el.offsetWidth || this._tw || 160) / 2 + 8;
    el.style.transform = `translate(${clamp(_p.x, w, S.engine.w - w).toFixed(1)}px,${clamp(_p.y, S.engine.h < 480 ? 118 : 146, S.engine.h - 60).toFixed(1)}px) translate(-50%,-100%)`; if (el.hidden) el.hidden = false;
  }
  nudge() { this.kick(this.e.tip, 'no'); }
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
    if (el.hidden || el.classList.contains('ok')) { clearTimeout(this._lt); el.hidden = false; el.classList.remove('ok'); this.kick(el, 'in'); o.pins.replaceChildren(...Array.from({ length: k.pins }, () => h('i'))); this.txt(o.key, this.S.input.touch ? '点「撬」' : KEYCAP.action); this.txt(o.tip, '指针进绿区时按下'); this._kz = null; }
    if (this._kz !== k.c) { this._kz = k.c; o.zone.setAttribute('d', arc(66, k.c - k.w / 2, k.c + k.w / 2)); o.core.setAttribute('d', arc(66, k.c - k.core / 2, k.c + k.core / 2)); [...o.pins.children].forEach((p, i) => p.classList.toggle('on', i < k.pin)); }
    o.nd.setAttribute('transform', `rotate(${(k.ang * 57.2958).toFixed(1)})`);
    const S = this.S; S.engine.project(_v.copy(S.player.pos).setY(1.2), S.camera, _p); const half = 104, up = _p.y > S.engine.h * 0.55 ? -1 : -1;
    const x = clamp(_p.x + (S.engine.w > 700 ? (k.b.yaw === 0 ? 0 : -Math.sign(Math.sin(k.b.yaw)) * -190) : 0), half, S.engine.w - half), y = clamp(_p.y + up * 190, 120 + half, S.engine.h - half - 20);
    el.style.transform = `translate(${x + Math.sin(k.shake * 40) * k.shake * 9}px,${y}px) translate(-50%,-50%) scale(${1 + k.hit * 0.06})`; el.dataset.f = k.flash > 0.05 ? 'bad' : k.hit > 0.05 ? (k.core0 ? 'gold' : 'good') : '';
  }
  // ---------- 屏幕边缘指针 ----------
  _edge(el, x, z, y, label, lt, force = false) {
    const S = this.S, W = S.engine.w, H = S.engine.h; S.engine.project(_v.set(x, y, z), S.camera, _p); const pad = 46, top = 118, bot = S.input.touch && H > W ? 352 : H < 480 ? 96 : 146;
    const inside = _p.x > pad && _p.x < W - pad && _p.y > top - 34 && _p.y < H - bot + 30 && _p.z < 1;
    if (inside && !force) { el.hidden = true; return; }
    const cx = W / 2, cy = (top + H - bot) / 2; let dx = _p.x - cx, dy = _p.y - cy; if (_p.z > 1) { dx = -dx; dy = -dy; }
    const k = inside ? 1 : Math.min((W / 2 - pad) / Math.max(1, Math.abs(dx)), ((H - bot - top) / 2) / Math.max(1, Math.abs(dy)), 1);
    el.hidden = false; el.style.transform = `translate(${(cx + dx * k).toFixed(1)}px,${(cy + dy * k).toFixed(1)}px)`; el.style.setProperty('--a', inside ? '90deg' : Math.atan2(dy, dx) + 'rad'); this.txt(lt, label);
  }
  _edges() {
    const S = this.S, v = S.van.at, p = S.player.pos, E = this.e;
    if (S.phase !== 'play') { E.arrow.hidden = E.mark.hidden = true; return; }
    this._edge(E.arrow, v.x, v.rear + 1.5, 0, `${Math.round(Math.hypot(v.x - p.x, v.rear + 1 - p.z))}m`, E.arrowT);
    const d = S.heavy.drag, gt = !d && S.level.gates.find((g) => g.state === 'drill');
    if (d) this._edge(E.mark, d.s.x, d.s.z, 3, d.s.state === 'jam' ? '卡住！踹它' : `${Math.round((d.done / d.len) * 100)}%`, E.markT, true); else if (gt) this._edge(E.mark, gt.x, gt.z, 2.6, `熔门 ${Math.round(gt.t * 100)}%`, E.markT, true); else E.mark.hidden = true;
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

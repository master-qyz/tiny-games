// 右上角那张舱单：六格小地图（和院子里一样两排三列）、敲出来的轻重、六样货、线索、还剩几格电。推理要用的全在这一张纸上，不用来回跑去看牌子。
//   平时：小地图 + 线索（手机只留小地图）；走近牌子、贴着箱子、正在选箱时自动展开六样货（手机上敲箱时不摆线索，省得挡住人）。点一下可以手动展开 / 收起，选箱时点小地图上的号码就是选它。没有默认导出，不会被当成插件。
import { L } from '../../../i18n.js';
import { CARGO, clueText } from '../../../data/special.js';
import { CRANE } from '../../../data/tune.js';
import { STD } from '../../../core/pad.js';
import { key } from '../../../core/keys.js';
import { h } from '../../../core/util.js';
import { icon } from '../../../ui/icons.js';
import { weight } from '../../../game/portPuzzle.js';
import { TITLE, glyph, rich } from './portSheet.js';
import './port.css';

const bars = (n) => h('span.pt-w', { 'data-w': n, role: 'img', 'aria-label': ['', L('轻', 'Light'), L('中等', 'Medium'), L('沉', 'Heavy')][n] || '?' }, h('i'), h('i'), h('i'));
const pic = (c) => h('span.pt-g', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 30 20">${glyph(c).map(([x, y, w, hh, on]) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${on === 2 ? 0 : 1.5}" class="${on === 2 ? 'l' : on ? 'y' : 'n'}"/>`).join('')}</svg>` });
const LOOK = { gold: 'gold', coin: 'toss', cash: 'cash', jewel: 'gem', diamond: 'diamond', art: 'art', cat: 'cat' };

export class Sheet {
  constructor(M) {
    const S = (this.S = M.S); this.M = M; this.k = ''; this.open = false; this.hold = 0; this.pin = null; this.w = 0; this.hintT = 0; this.gone = new Set();
    this.cells = Array.from({ length: CRANE.lifts }, () => h('i')); this.boxes = M.list.map((c) => { const w = h('span.pt-bw'), el = h('button.pt-b', { type: 'button', tabindex: -1, 'aria-label': L(`${c.no} 号箱`, `Box ${c.no}`), onclick: (e) => { if (!M.crane.on) return; e.stopPropagation(); M.crane.pick(c.i); } }, h('b.num', String(c.no)), w); return { el, w, c }; });
    const B = this.boxes.map((q) => q.el), tag = (t) => h('small', t); this.goods = M.goods.map((id) => ({ id, el: h('li' + (rich(id) ? '.rich' : ''), bars(weight(id)), h('span', L(...CARGO[id].name)), rich(id) ? h('b.num', '$') : null) }));
    this.el = h('div.pt-sheet', { onclick: () => { this.pin = !this.open; } },
      h('div.pt-hd', h('b', TITLE), h('span.only-pad', key(S.run.kit.tool3 ? 'sheet' : 'view')), h('span.pt-pw', { role: 'img' }, icon('winch'), h('small', L('还能吊', 'Lifts')), ...this.cells)),
      h('div.pt-map', tag(L('靠街', 'Street')), ...B.slice(0, 3), tag(L('靠海', 'Sea')), ...B.slice(3), h('small'), tag(L('左', 'Left')), tag(L('中', 'Mid')), tag(L('右', 'Right'))),
      h('ul.pt-goods', ...this.goods.map((q) => q.el)), h('p.pt-k', bars(3), L('沉', 'Heavy'), bars(2), L('中等', 'Medium'), bars(1), L('轻', 'Light')), h('ul.pt-clues', ...M.clues.map((c) => h('li' + (c.tip ? '.tip' : ''), pic(c), h('span', clueText(c)), c.tip ? icon('hacker') : null))),
      M.first ? h('p.pt-tip', L('带 $ 的才值钱，看线索猜在几号箱', 'Go for the $ ones. Clues say where')) : null);
    S.hud.slot('tr').append(this.el); // 选箱时屏幕下面那一行：怎么换、怎么吊、怎么退
    this.bar = h('div.pt-bar', { hidden: true }, h('span.mv', key('move'), L('选箱', 'Choose')), h('span.tc', L('推摇杆选箱', 'Push the stick to choose')), h('span.go', key('action'), L('吊这只', 'Lift it')), h('span', h('i.only-pad', key('back')), h('i.only-kbm', key('throw')), h('i.only-touch', key('throw')), L('退出', 'Back')), (this.left = h('em'))); S.hud.slot('mid').append(this.bar);
  }
  /** 手机屏幕小，展开就挡住半边天：牌子旁边就是落箱区，吊过一次以后走近牌子不再自己展开（点一下照样看），开箱和捡钱看得见 */
  get small() { const { w, h: t } = this.S.engine; return t < 481 || (w < 561 && t > w); }
  /** 刚敲出一种轻重：舱单上对得上的几样闪一阵 */
  hint(w) { this.w = w; this.hintT = 5; this.hold = 5; }
  /** 开出来了：划掉 */
  found(id) { this.gone.add(id); if (!this.small) this.hold = Math.max(this.hold, 2); this.goods.find((q) => q.id === id)?.el.classList.add('out'); }
  update(dt) {
    const M = this.M, S = this.S, P = S.player.pos, K = M.crane, f = M.focus, live = S.phase === 'play'; this.hintT = Math.max(0, this.hintT - dt); this.hold = Math.max(0, this.hold - dt);
    const near = Math.hypot(P.x - M.board.x, P.z - M.board.z) < 4.2 && !(this.small && (K.busy || K.done.length)), want = K.on || near || (f && !S.player.held && K.left > 0 && !(this.small && (f.known || M.gap(f, P.x, P.z) > 1.5))); if (want) this.hold = Math.max(this.hold, 0.7); if (want !== this.want) { this.want = want; if (!want || K.on) this.pin = null; } // 手动收放只管到下一次走近、走开
    S.input.sheetChord = !!S.run.kit.tool3; // 三键齐全时，按住左肩再看舱单
    if (live && S.input.device === 'pad' && S.input.pad.hit(STD.VIEW) && (!S.input.sheetChord || S.input.pad.now[STD.LB])) this.pin = !this.open;
    const open = this.pin ?? this.hold > 0, all = open && (K.on || near || this.pin === true), w = f?.known || (this.hintT > 0 ? this.w : 0), k = [open, all, live, K.on, K.sel, K.left, K.busy, f?.i, w, ...M.list.map((c) => c.st + c.known + (c.q > 0))].join(); if (k === this.k) return; this.k = k; this.open = open;
    const C = this.el.classList; C.toggle('full', open); C.toggle('clue', all); C.toggle('sel', K.on); C.toggle('lit', w > 0); this.cells.forEach((e, i) => e.classList.toggle('on', i < K.left)); this.cells[0].parentNode.setAttribute('aria-label', L(`吊车还能吊 ${K.left} 次`, `Lifts left: ${K.left}`));
    for (const { el, w: b, c } of this.boxes) {
      const q = el.classList; q.toggle('foc', f === c); q.toggle('cur', K.on && K.sel === c.i); q.toggle('air', c === K.cur); q.toggle('open', c.st === 'open'); q.toggle('huh', c.q > 0); const s = c.st === 'open' ? 'o' + c.id : c.q > 0 ? '?' : String(c.known); if (b.dataset.s === s) continue; b.dataset.s = s;
      b.replaceChildren(c.st === 'open' ? icon(LOOK[c.id] || 'close') : c.q > 0 ? '?' : c.known ? bars(c.known) : h('u', '?')); if (c.known || c.st === 'open') S.hud.kick(el, 'pop');
    }
    for (const q of this.goods) q.el.classList.toggle('hit', w > 0 && weight(q.id) === w && !this.gone.has(q.id)); this.bar.hidden = !K.on; if (K.on) this.left.textContent = L(`还能吊 ${K.left} 次`, `Lifts left: ${K.left}`);
  }
}

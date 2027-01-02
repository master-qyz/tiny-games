// 驾驶台：桌面和横屏是一块圆表（指针 = 车速，左弧 = 车况，右弧 = 氮气）；竖屏手机换成顶部一行。
// 两种样子都在 DOM 里，用哪个由 escape.css 决定；数值取整后有变化才写样式。
import { h, clamp } from '../core/util.js';
import { icon } from '../ui/icons.js';

const NS = 'http://www.w3.org/2000/svg', RAD = Math.PI / 180;
const pt = (r, a) => `${(Math.sin(a * RAD) * r).toFixed(2)} ${(-Math.cos(a * RAD) * r).toFixed(2)}`;
const arc = (r, a, b) => `M${pt(r, a)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${pt(r, b)}`;
const A0 = -106, A1 = 106, G0 = 93, G1 = 7; // 车速表盘张角；两侧弧从下往上涨（度，0 = 正上）
const SEG = [1, 2, 3, 4].map((i) => G0 + ((G1 - G0) * i) / 5);

export class Dash {
  /** top 表盘最大读数（km/h） */
  constructor(top,touch) {
    // 和 escape.css 的竖屏条件一致。两块表只更新眼前这块，转屏时补齐读数。
    this.narrow=touch && globalThis.matchMedia?.('(max-width: 640px) and (orientation: portrait)');
    this.top = Math.ceil(top / 20) * 20; this.v = {};
    let tk = '', tl = '', nums = ''; const step = 40, label = this.top > 300 ? 80 : 40; // 后几家的表到 440，数字隔一格写一个，不挤在一起
    for (let k = 0; k <= this.top; k += 10) { const a = this.deg(k), big = k % step === 0, q = `M${pt(73, a)}L${pt(big ? 64 : 69, a)}`; big ? (tl += q) : (tk += q); if (k % label === 0) { const [x, y] = pt(53, a).split(' '); nums += `<text x="${x}" y="${+y + 4.6}">${k}</text>`; } }
    const cut = (s) => SEG.map((a) => `M${pt(80, a * s)}L${pt(96, a * s)}`).join('');
    const g = h('div.ds-face', { html: `<svg xmlns="${NS}" viewBox="-112 -108 224 152">
      <defs><linearGradient id="dsPl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3f34"/><stop offset=".5" stop-color="#34211a"/><stop offset="1" stop-color="#1e110d"/></linearGradient><radialGradient id="dsFc" cy=".3"><stop offset="0" stop-color="#3f2b23"/><stop offset="1" stop-color="#1c0f0b"/></radialGradient></defs>
      <path class="pl" d="M-95.500 40A104 104 0 1 1 95.500 40Q93 44 88 44H-88Q-93 44-95.500 40Z"/><path class="hl" d="${arc(102.5, -100, 100)}"/>
      <circle class="fc" r="76"/><path class="tk" d="${tk}"/><path class="tl" d="${tl}"/><g class="nu">${nums}</g>
      <path class="gt" d="${arc(88, -G0, -G1)}"/><path class="gt" d="${arc(88, G0, G1)}"/>
      <path class="hg" pathLength="100" d="${arc(88, -G0, -G1)}"/><path class="hp" pathLength="100" d="${arc(88, -G0, -G1)}"/><path class="ni" pathLength="100" d="${arc(88, G0, G1)}"/>
      <path class="cu" d="${cut(1)}${cut(-1)}"/><path class="nd2" d="M0-79L5-68H-5Z" visibility="hidden"/></svg>` });
    this.svg = g.firstChild; const q = (c) => this.svg.querySelector('.' + c); this.hpA = q('hp'); this.hgA = q('hg'); this.niA = q('ni'); this.mark = q('nd2');
    this.nd = h('i.ds-nd'); const num = () => h('b.num', '0');
    this.arc = h('div.ds-arc', g, this.nd, h('div.ds-sp', (this.n1 = num()), h('small', 'km/h')), h('span.ds-ic.l', icon('armor')), h('span.ds-ic.r', icon('nitro')));
    this.row = h('div.ds-row', h('div.dr.hp', icon('armor'), h('div.ebar', (this.hgB = h('i.ghost')), (this.hpB = h('i')))), h('div.dr-sp', (this.n2 = num()), h('small', 'km/h')), h('div.dr.ni', icon('nitro'), h('div.ebar', (this.niB = h('i')))));
    this.el = h('div.eh-dash', this.arc, this.row);
  }
  deg(k) { return A0 + (A1 - A0) * clamp(k / this.top, 0, 1); }
  /** 值取整到 1/100，变了才写。a 弧，b 条 */
  _g(k, a, b, v) { v = Math.round(clamp(v, 0, 1) * 100); if (this.v[k] === v) return; this.v[k] = v; if(!this.bar)a.style.strokeDashoffset = 100 - v; if(this.bar || !this.narrow)b.style.transform = `scaleX(${v / 100})`; }
  update(kmh, hp, ghost, ni) {
    if(this.narrow && this.bar!==this.narrow.matches){this.bar=this.narrow.matches;this.v={need:this.v.need};}
    const n=Math.round(kmh);
    if(this.v.n!==n){
      this.v.n=n;
      if(!this.bar){this.n1.firstChild.data=n;this.nd.style.transform=`rotate(${this.deg(kmh).toFixed(1)}deg)`;}
      if(this.bar || !this.narrow)this.n2.firstChild.data=n;
    }
    this._g('h', this.hpA, this.hpB, hp); this._g('g', this.hgA, this.hgB, ghost); this._g('i', this.niA, this.niB, ni);
  }
  /** 表盘上的目标刻度（吊桥要求的车速）；null 收起 */
  need(k) { if (this.v.need === k) return; this.v.need = k; this.mark.setAttribute('visibility', k == null ? 'hidden' : 'visible'); if (k != null) this.mark.setAttribute('transform', `rotate(${this.deg(k).toFixed(1)})`); }
}

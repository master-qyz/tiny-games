// 拇指下的一圈：四个技能、一个绝技，和绕着轮柄（键鼠时是右下角小表）的 Hype 弧。
// 技能键只有图标与冷却扫描；键缘的细圈是 Hype 攒到它要的那个数还差多少，满了外沿长出锯齿、弹一下。
import type { ActiveSkill, FightState, Loadout } from '../sim/fight/api';
import type { Layout } from './touch';
import { clamp, damp } from '../core/math';
import { attr, cls, empty, h, replay, sty, svg, txt } from './dom';
import { gl } from './rich';
import { cap } from './dom-kit';
import { iconSvg } from './icons';
import { burst } from './icons/tech';
import { keyName, type KeyId } from './keymap';

/** 每个技能一张图：字母开头的是现成图标，M 开头的是这里画的 24 网格线稿 */
const ART: Record<string, string> = {
  'bs.juding': 'M4 8.500v7M7 6v12M17 6v12M20 8.500v7M7 12h10', 'bs.pishan': 'M12 3v11M6.500 9L12 14.500 17.500 9M4 20h16', 'bs.hanyue': 'M2.500 14h3l2.500-7 3.500 13 3.500-16 2.500 10h4', 'bs.tiesuo': 'M10 8H7a4 4 0 0 0 0 8h3M14 8h3a4 4 0 0 1 0 8h-3M9 12h6', 'bs.buzhou': burst(12, 12, 9.500, 0, 8, 0.55), 'bs.bashan': 'M2.500 20.500l6.500-10 4 6 2.500-3.500 6 7.500zM12 8V2.500M8.500 5.500L12 2.500l3.500 3',
  'ls.yinchao': 'tide', 'ls.chaoxin': 'M3 17c4 0 5-3 5-7a6 6 0 0 1 12-1c-3-1.500-6 .5-6 3.500 0 3 3 4.500 7 4.500M3 21h18', 'ls.suhui': 'M7 20V9.500a5 5 0 0 1 10 0V16M13 12.500l4 4 4-4', 'ls.choudao': 'M3 14c3 0 3-2 6-2s3 2 6 2 3-2 6-2M14.500 3L9 21', 'ls.haina': 'guard', 'ls.tianshang': 'M5 3h14M7 3v10M12 3v13M17 3v10M4 20.500c2.500 0 2.500-2 5-2s2.500 2 5 2 2.500-2 5-2',
  'jl.jingzhe': 'M13.500 3L6 13.500h5L10 21l8-11h-5.500z', 'jl.pili': 'M9 3L4 11.500h4L6.500 18 13 9.500H9zM17 8l-4 7h3.500L15 21l6-8.500h-4z', 'jl.dianguang': 'M4 12a8 8 0 0 1 14-5.300M20 12a8 8 0 0 1-14 5.300M18.500 2.500v4.500H14M13.500 8l-3 4.500h3L11 16.500', 'jl.yinlei': 'M12 9v12M8 21h8M12 3v2M6 4.500l2.500 2M18 4.500l-2.500 2M4.500 10H8M16 10h3.500', 'jl.leiting': 'storm', 'jl.leichi': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM13 6.500L9 12.500h3.500L11 17.500l4.500-6.500H12z',
  'st.hanchao': 'snow', 'st.bingfeng': 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500', 'st.suiyu': 'M12 3l7 6-3 11H8L5 9zM12 3v7M12 10l7-1M12 10l-7-1M12 10l-4 10M12 10l4 10', 'st.dudiao': 'M5 3c0 8 4 11 9 11M14 14v3a2.500 2.500 0 0 1-5 0M3 20.500h4M12 20.500h9', 'st.xuanbing': 'M3 4h18M5.500 4l2 10 2-10M10.500 4L12 21l1.500-17M14.500 4l2 8 2-8', 'st.guanghan': 'moon',
  'bl.haoling': 'M4 10v4h3l9 5V5l-9 5zM19 9a4.500 4.500 0 0 1 0 6', 'bl.yuli': 'M12 3.500l3.500 6h-7zM6 13.500l3.500 6h-7zM18 13.500l3.500 6h-7z', 'bl.xiangru': 'M12 20.500C5 16 3 12.500 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 3.500-2 7-9 11.500z', 'bl.yinling': 'fish', 'bl.guojiang': 'M3 7c3-3 7-3 10 0l3-2v4l-3-2c-3 3-7 3-10 0zM8 16c3-3 7-3 10 0l3-2v4l-3-2c-3 3-7 3-10 0z', 'bl.wanyu': 'fishbig',
  'cf.jiefeng': 'wind', 'cf.paomao': 'anchor', 'cf.qiangshang': 'sail', 'cf.pobang': 'M3 14h18l-3 5H6zM8 14L15 4M3 9h5M2 5h7', 'cf.updraft': 'M6 21c8 0 12-2.500 12-6S8 13 8 9.500 17 8 17 4M13.500 5.500L17 2.500l3 3.500', 'cf.wanli': 'M3 4h18M5.500 8.500H19M8 13h8.500M10 17h5M12 21h1.500',
  'tg.futong': 'buoy', 'tg.yupao': 'M2.500 12H12M12 6.500v11c5 0 9-2.200 9-5.500s-4-5.500-9-5.500zM5 9v6', 'tg.shuilei': 'speaker', 'tg.zilun': 'spool', 'tg.diting': 'radio', 'tg.yanshi': 'mixer',
  'zy.tiaozhen': 'M8 3v6.500a4 4 0 0 0 8 0V3M12 13.500V21', 'zy.fanyin': 'wave', 'zy.raoliang': 'disc', 'zy.shimian': 'pads', 'zy.mimi': 'vinyl', 'zy.juexiang': 'headphones',
};
export function skillIcon(d: Pick<ActiveSkill, 'id' | 'icon' | 'school'>): SVGSVGElement { const a = d.icon ?? ART[d.id] ?? d.school; return svg(a[0] === 'M' && a.length > 12 ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a}"/></svg>` : iconSvg(a), 'ico'); }

const KEYS: [KeyId, string][] = [['s1', 'X'], ['s2', 'Y'], ['s3', 'B'], ['s4', 'LB'], ['drop', 'RB']], TEETH = burst(0, 0, 50, 0, 20, 0.86), NS = 'http://www.w3.org/2000/svg';
interface Key { el: HTMLElement; ic: HTMLElement; pie: SVGPathElement; need: SVGPathElement; pips: HTMLElement; def: ActiveSkill | null; ready: boolean; q: number }
export class SkillRing {
  readonly el = h('div.f-keys'); private arc = svg(`<svg class="f-hype" aria-hidden="true"><path class="u"/><path class="b"/><path class="v" pathLength="100"/><g class="tk"></g></svg>`); private keys: Key[] = []; private dial = h('div.f-dial', null, gl('hype'), h('b.tt.n')); private v = 0; private poor = 0; private L!: Layout; private lo?: Loadout; private tick = '';
  constructor() {
    KEYS.forEach(([a, b], i) => {
      const s = svg(`<svg viewBox="-50 -50 100 100" aria-hidden="true"><path class="saw" d="${TEETH}"/><circle class="pn" r="41"/><path class="nb" d="M0 -38A38 38 0 1 1 -.01 -38"/><path class="nd" pathLength="100" d="M0 -38A38 38 0 1 1 -.01 -38"/></svg>`), pie = document.createElementNS(NS, 'path'), ic = h('span.sk-i'), top = svg('<svg viewBox="-50 -50 100 100" aria-hidden="true"></svg>'), pips = h('span.sk-p'), el = h('div.sk.none', { class: i === 4 ? 'ult' : '' }, s, ic, top, pips, cap(keyName(a), b)); pie.setAttribute('class', 'pi'); top.append(pie); this.keys.push({ el, ic, pie, need: s.querySelector('.nd')!, pips, def: null, ready: false, q: -1 });
    }); this.el.append(this.arc, this.dial, ...this.keys.map((k) => k.el));
  }
  bind(lo: Loadout | undefined) { this.lo = lo; this.keys.forEach((k, i) => { const a = i === 4 ? lo?.ult : lo?.actives[i], d = a?.def ?? null; if (k.def === d) return; k.def = d; k.ready = false; cls(k.el, 'none', !d); empty(k.ic); if (d) { k.ic.append(skillIcon(d)); sty(k.el, '--sc', `var(--s-${d.school})`); attr(k.el, 'aria-label', d.name); } }); this.tick = ''; }
  place(L: Layout) {
    this.L = L; this.keys.forEach((k, i) => txt(k.el.querySelector('.c-key')!, keyName(KEYS[i]![0]))); this.keys.forEach((k, i) => { const d = L.skills[i]!; Object.assign(k.el.style, { left: `${d.x - d.r}px`, top: `${d.y - d.r}px`, width: `${d.r * 2}px`, height: `${d.r * 2}px`, fontSize: `${d.r}px` }); if (!L.dial) return; /* 键帽都朝外挂，谁也压不着邻居 */ const x = d.x - L.dial.x, y = d.y - L.dial.y, n = Math.hypot(x, y) || 1; sty(k.el, '--ax', (x / n).toFixed(3)); sty(k.el, '--ay', (y / n).toFixed(3)); }); for (const p of ['u', 'b', 'v']) attr(this.arc.querySelector('.' + p)!, 'd', L.hype); sty(this.arc, '--hw', `${(L.dial ? 8 : 8) * L.k}px`);
    const d = L.dial; cls(this.dial, 'on', !!d); if (d) Object.assign(this.dial.style, { left: `${d.x - d.r}px`, top: `${d.y - d.r}px`, width: `${d.r * 2}px`, height: `${d.r * 2}px`, fontSize: `${d.r}px` }); this.tick = '';
  }
  /** 每个技能要多少 Hype，就在弧上切一道口 */
  private ticks(max: number, cost: number) {
    const key = this.keys.map((k) => k.def?.cost ?? 0).join() + max + cost; if (key === this.tick) return; this.tick = key; const p = this.arc.querySelector('.b') as SVGPathElement, g = this.arc.querySelector('.tk')!, n = p.getTotalLength(), r = 6.5 * this.L.k; empty(g); if (!n) { this.tick = ''; return; }
    for (const c of new Set(this.keys.map((k) => (k.def && !k.def.perFight ? k.def.cost * cost : 0)))) { const u = c / max; if (u <= 0.02 || u >= 0.98) continue; const a = p.getPointAtLength(n * u), b = p.getPointAtLength(n * u + 1), dx = b.x - a.x, dy = b.y - a.y, e = document.createElementNS(NS, 'path'); e.setAttribute('d', `M${a.x - dy * r} ${a.y + dx * r}L${a.x + dy * r} ${a.y - dx * r}`); g.append(e); }
  }
  update(s: FightState, dt: number) {
    const cost = this.lo?.stats.cost ?? 1, max = Math.max(1, s.jinMax); this.v = damp(this.v, s.jin, 12, dt); this.poor = Math.max(0, this.poor - dt * 2.5); this.ticks(max, cost); attr(this.arc.querySelector('.v')!, 'stroke-dasharray', `${(clamp(this.v / max) * 100).toFixed(1)} 200`); cls(this.arc, 'poor', this.poor > 0); cls(this.dial, 'poor', this.poor > 0); if (this.L.dial) txt(this.dial.lastElementChild!, Math.floor(s.jin));
    this.keys.forEach((k, i) => {
      const d = k.def; if (!d) return; const c = s.cds[i === 4 ? s.cds.length - 1 : i]; if (!c) return; const left = c.t > 0 ? clamp(c.t / Math.max(0.01, c.dur)) : 0, multi = !!c.maxCharges, none = multi ? (c.charges ?? 0) <= 0 : left > 0, want = d.perFight ? 0 : d.cost * cost, lack = s.jin < want, ready = !none && !lack;
      const q = Math.round((none || multi ? left : 0) * 90); if (q !== k.q) { k.q = q; const a = (q / 90) * Math.PI * 2; k.pie.setAttribute('d', q <= 0 ? '' : q >= 90 ? 'M0 -41A41 41 0 1 1 -.01 -41Z' : `M0 0L0 -41A41 41 0 ${a > Math.PI ? 1 : 0} 0 ${(-41 * Math.sin(a)).toFixed(2)} ${(-41 * Math.cos(a)).toFixed(2)}Z`); }
      attr(k.need, 'stroke-dasharray', `${(want ? clamp(this.v / want) * 100 : 100).toFixed(0)} 200`); cls(k.el, 'cool', none); cls(k.el, 'lack', !none && lack); if (multi) { if (k.pips.childElementCount !== c.maxCharges) { empty(k.pips); for (let j = 0; j < c.maxCharges!; j++) k.pips.append(h('i')); } Array.from(k.pips.children).forEach((x, j) => cls(x, 'on', j < (c.charges ?? 0))); } else if (k.pips.firstChild) empty(k.pips);
      if (ready && !k.ready) replay(k.el, 'ding'); k.ready = ready; cls(k.el, 'ready', ready);
    });
  }
  press(slot: number) { const k = this.keys[slot - 1]; if (k) replay(k.el, 'press'); }
  cast(slot: number) { const k = this.keys[slot - 1]; if (k) replay(k.el, 'cast'); return k?.def ?? null; }
  /** Hype 不够：键摇头，弧闪一下 */
  deny(slot: number) { this.poor = 1; const k = this.keys[slot - 1]; if (k) replay(k.el, 'no'); }
}

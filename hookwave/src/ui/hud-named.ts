// 名鱼的规矩在屏幕上的那一份：开打时的一行规矩、弦正上方的几样数（珠子、长条、一串字、轮流）与短话。
// 数和话挂在字幕带的最底下，眼睛不离开弦就看得见；带子高了，鱼旁的招式纸片照旧自己让位。没有名鱼时什么也不建。
import type { FightState } from '../sim/fight/api';
import type { Gauge } from '../sim/named/kit';
import { NAMED_MAP } from '../data/named';
import { clamp } from '../core/math';
import { attr, cls, h, replay, sty, txt } from './dom';
import { t } from '../i18n';
import './hud-named.css';

interface GaugeEl { el: HTMLElement; label: HTMLElement; body: HTMLElement; key: string; kids: HTMLElement[]; v: number; style: Gauge['style'] }
/** 咬钩之后规矩再留这么久（秒） */
const HOLD = 8;
export class NamedHud {
  /** 顶上那一行规矩，挂在画面里 */ readonly rule = h('div.n-rule.over'); private ruleT = h('p'); private word = h('b.tt', null, t('HOUSE RULE|~named'));
  /** 挂进字幕带 */ readonly el = h('div.n-hud'); private said = h('p.n-say.over', { 'aria-live': 'polite' }); private row = h('div.n-row'); private g = new Map<string, GaugeEl>(); private t = 0; private on = false; private sayText = ''; private hgt = 0; private armed = false;
  /** 带子的高矮变了 */ onSize: (() => void) | null = null;
  constructor() { this.rule.append(this.word, this.ruleT); this.el.append(this.said, this.row); }
  /** 开打（从等咬钩起）。是不是名鱼要到第一帧才知道 */
  start() { this.clear(); this.armed = true; }
  private show(id: string) { const n = NAMED_MAP.get(id); if (!n) return; txt(this.ruleT, n.rule); this.t = HOLD; this.rule.classList.add('on'); replay(this.rule, 'in'); }
  clear() { for (const e of this.g.values()) e.el.remove(); this.g.clear(); this.sayText = ''; txt(this.said, ''); cls(this.said, 'on', false); cls(this.el, 'on', (this.on = false)); this.rule.classList.remove('on', 'in', 'low'); this.t = 0; this.size(); }
  update(s: FightState, dt: number) {
    if (this.armed && s.named) { this.armed = false; this.show(s.named.id); }
    if (this.t > 0 && s.phase !== 'bite') { this.t -= dt; cls(this.rule, 'low', true); if (this.t <= 0 || s.phase === 'done' || s.phase === 'landing') { this.t = 0; this.rule.classList.remove('on'); } } else cls(this.rule, 'low', false);
    const n = s.named, on = !!n && s.phase !== 'done' && s.phase !== 'bite' && s.phase !== 'landing'; if (on !== this.on) { this.on = on; cls(this.el, 'on', on); this.size(); } if (!n || !on) return; let dirty = false;
    const say = n.say ?? ''; if (say !== this.sayText) { this.sayText = say; if (say) { txt(this.said, say); replay(this.said, 'in'); } cls(this.said, 'on', !!say); dirty = true; }
    for (const [id, e] of this.g) if (!n.gauges.some((x) => x.id === id)) { e.el.remove(); this.g.delete(id); dirty = true; }
    for (const x of n.gauges) { let e = this.g.get(x.id); const key = x.style + (x.style === 'bar' ? '' : x.max); if (!e || e.key !== key) { const old = e?.el; e = this.make(x, key); if (old) old.replaceWith(e.el); else this.row.append(e.el); this.g.set(x.id, e); dirty = true; } this.put(e, x); }
    if (dirty) this.size();
  }
  private make(x: Gauge, key: string): GaugeEl {
    const label = h('span.n-l.lb'), body = h('span.n-b'), kids: HTMLElement[] = [], N = Math.max(1, Math.min(12, Math.round(x.max)));
    if (x.style === 'bar') { const i = h('i'); kids.push(i); body.append(i); } else for (let k = 0; k < N; k++) { const i = x.style === 'pips' ? h('i') : h('b.tt'); kids.push(i); body.append(i); }
    return { el: h(`div.n-g.${x.style}`, { class: x.style === 'pips' && N > 6 ? 'many' : '' }, label, body), label, body, key, kids, v: x.v, style: x.style };
  }
  private put(e: GaugeEl, x: Gauge) {
    txt(e.label, x.label); cls(e.el, 'warn', !!x.warn); const up = x.v > e.v + 1e-4, dn = x.v < e.v - 1e-4;
    if (x.style === 'bar') { sty(e.kids[0]!, 'transform', `scaleX(${clamp(x.v / (x.max || 1)).toFixed(3)})`); cls(e.el, 'full', x.v >= x.max - 1e-3); e.v = x.v; return; }
    for (let k = 0; k < e.kids.length; k++) { const i = e.kids[k]!;
      if (x.style === 'pips') { cls(i, 'on', x.v >= k + 1 - 1e-4); sty(i, '--f', clamp(x.v - k).toFixed(2)); if (up && x.v >= k + 1 - 1e-4 && e.v < k + 1 - 1e-4) replay(i, 'pop'); if (dn && e.v >= k + 1 - 1e-4 && x.v < k + 1 - 1e-4) replay(i, 'drop'); }
      else { txt(i, x.chars?.[k] ?? '·'); const now = Math.floor(x.v + 1e-4) === k; cls(i, 'now', now); cls(i, 'past', x.style === 'seq' && k < Math.floor(x.v + 1e-4)); } }
    if (Math.floor(x.v) !== Math.floor(e.v) || e.v === x.v) e.v = x.v; attr(e.el, 'aria-label', x.label);
  }
  private size() { const b = this.el.offsetHeight; if (b !== this.hgt) { this.hgt = b; this.onSize?.(); } }
}

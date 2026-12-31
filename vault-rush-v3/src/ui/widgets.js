import { CASH } from '../data/tune/eco.js';
// 小组件：滚动数字、进度条、星级、滑杆、效果文案对比等。纯 DOM，无场景依赖。
import { h, damp, money, clamp } from '../core/util.js';
import { icon } from './icons.js';
import { L } from '../i18n.js';

/** 滚动数字：set() 设目标，update(dt) 逼近。rate 越大越快 */
export class Roll {
  constructor(el, v = 0, { fmt = money, rate = 7 } = {}) { this.el = el; this.v = this.to = v; this.fmt = fmt; this.rate = rate; this.last = null; this.paint(); }
  set(v, now = false) { this.to = v; if (now) { this.v = v; this.paint(); } }
  update(dt) {
    if (this.v === this.to) return false;
    this.v = damp(this.v, this.to, this.rate, dt);
    if (Math.abs(this.v - this.to) < Math.max(this.fmt === money ? CASH / 2 : 0.5, Math.abs(this.to) * 0.0004)) this.v = this.to;
    this.paint();
    return true;
  }
  paint() { const t = this.fmt(this.v); if (t !== this.last) this.el.textContent = this.last = t; }
}

export const bar = (cls = '') => { const f = h('i'); const el = h('div.bar' + cls, f); el.set = (t) => { f.style.transform = `scaleX(${clamp(t, 0, 1)})`; }; return el; };
export const pips = (n, max) => h('div.pips', { 'aria-label': `${n}/${max}` }, Array.from({ length: max }, (_, i) => h('i' + (i < n ? '.on' : ''))));
export function setPips(el, n) { [...el.children].forEach((c, i) => c.classList.toggle('on', i < n)); }
export const stars = (n, max = 5) => h('span.stars', { role: 'img', 'aria-label': L(`${n} 颗通缉星`, `${n} wanted star${n === 1 ? '' : 's'}`) }, Array.from({ length: max }, (_, i) => icon('star', i < n ? 'on' : 'off')));
export const stripes = () => h('div.stripes', h('i'), h('i'), h('i'));

/** 重新触发一次 CSS 动画类 */
export function kick(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/** 设置项滑杆 */
export function slider(label, value, onchange, { min = 0, max = 1, step = 0.05, fmt = (v) => Math.round(v * 100) + '%', ic } = {}) {
  const out = h('output.num', fmt(value));
  const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  const paint = () => input.style.setProperty('--p', ((input.value - min) / (max - min)) * 100 + '%');
  input.addEventListener('input', () => { out.textContent = fmt(+input.value); paint(); onchange(+input.value, false); });
  input.addEventListener('change', () => onchange(+input.value, true));
  paint();
  return h('label.set-row', h('span.set-name', ic && icon(ic), label), input, out);
}
/** 分段选择 */
export function segment(label, options, value, onchange, ic) {
  const btns = options.map(([v, t]) => h('button.seg' + (v === value ? '.on' : ''), { type: 'button', 'aria-pressed': v === value, onclick: () => { btns.forEach((b, i) => { const on = options[i][0] === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); onchange(v); } }, t));
  return h('div.set-row' + (options.length > 4 ? '.wide' : ''), h('span.set-name', ic && icon(ic), label), h('div.segs', btns));
}

const isNumCh = (c) => /[\d.,+\-$%万亿兆京垓KMBTQ]/.test(c); // 单位跟着数字一起动，$1.2M 不拆开
/** 单段效果对比：去掉公共前缀，旧值再去掉公共后缀（不拆开数字）。'背包 10 格','背包 16 格' → ['背包 10', '16 格'] */
export function effDiff(a, b) {
  let i = 0, k = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (i > 0 && isNumCh(a[i - 1])) i--;
  while (k < a.length - i && k < b.length - i && a[a.length - 1 - k] === b[b.length - 1 - k]) k++;
  while (k > 0 && isNumCh(a[a.length - k])) k--;
  return [a.slice(0, a.length - k).trimEnd(), b.slice(i)];
}
const arrow = () => h('span.arr', { 'aria-hidden': 'true' });
/** 一段效果拆成 [前缀, 旧值, 新值, 单位]，数字不拆开。'背包 10 格','背包 16 格' → ['背包','10','16','格'] */
export function effParts(a, b) {
  let i = 0, k = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (i > 0 && isNumCh(a[i - 1])) i--;
  while (k < a.length - i && k < b.length - i && a[a.length - 1 - k] === b[b.length - 1 - k]) k++;
  while (k > 0 && isNumCh(a[a.length - k])) k--;
  return [a.slice(0, i), a.slice(i, a.length - k), b.slice(i, b.length - k), a.slice(a.length - k)].map((x) => x.trim());
}
/** 效果行「现在 → 升级后」：旧值淡、新值大而绿；只列会变化的部分 */
export function effLine(def, lv, max) {
  const cur = def.eff(lv);
  if (max) return h('div.eff', h('b.ep.now', cur));
  const next = def.eff(lv + 1);
  if (cur === next) return h('div.eff', h('span.ep', h('span.ek', cur)), h('span.ep', arrow(), h('b.enew', L('动作更快', 'Faster'))));
  if (lv === 0 && !/\d/.test(cur)) return h('div.eff', h('span.ep', h('b.enew', cur)), h('span.ep', h('span.ek', next))); // 解锁型：先说得到什么，再说一级是什么水平
  const A = cur.split('，'), B = next.split('，');
  return h('div.eff', B.map((y, i) => {
    if (A[i] === y) return null;
    if (A[i] == null) return h('span.ep', h('b.enew', L('新增 ', 'New: ') + y));
    const [pre, x, z, post] = effParts(A[i], y);
    return h('span.ep', pre && h('span.ek', pre), h('b.ea.num', x), arrow(), h('b.eb.num', z), post && h('span.eu', post));
  }));
}
/** 橡皮章。cls 形如 '.in' */
export const stampMark = (text, cls = '') => h('span.rs' + cls, text);
/** 奖章加成文案 */
export const bonusText = (b) => Object.entries(b).map(([k, v]) => (k === 'value' ? L(`全部赃款价值 +${Math.round(v * 100)}%`, `All loot +${Math.round(v * 100)}%`) : k === 'time' ? L(`安保到达 +${v} 秒`, `Guards +${v}s later`) : L(`经验 +${Math.round(v * 100)}%`, `XP +${Math.round(v * 100)}%`))).join('，');
export const duration = (s) => { s = Math.round(s); const H = Math.floor(s / 3600), M = Math.floor((s % 3600) / 60); return H ? L(`${H} 小时${M ? ` ${M} 分` : ''}`, `${H}h${M ? ` ${M}m` : ''}`) : M ? L(`${M} 分钟`, `${M} min`) : L(`${s} 秒`, `${s}s`); };

// 通用数学 / 格式化工具
import { KIT } from '../data/tune/kit.js';
import { ECO } from '../data/tune/eco.js';
import { EN, L, Z } from '../i18n.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOutBack = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** 与帧率无关的指数逼近：每秒收敛 rate */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  return (a < 0 ? a + Math.PI * 2 : a) - Math.PI;
};
export const dampAngle = (a, b, rate, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));

/** 可复现随机数 (mulberry32) */
export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1)); // 含两端
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  r.weighted = (pairs) => {
    // [[value, weight], ...]
    let sum = 0;
    for (const p of pairs) sum += p[1];
    let x = r() * sum;
    for (const p of pairs) if ((x -= p[1]) <= 0) return p[0];
    return pairs[pairs.length - 1][0];
  };
  return r;
}

const UNITS = [[1e20, Z('垓')], [1e16, Z('京')], [1e12, Z('兆')], [1e8, Z('亿')], [1e4, Z('万')]], UNITS_EN = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
/** 中英文都按三位有效数字往下取，免得差一元就显示成付得起。加一点点只补浮点尾差，满千单位保留整数和逗号。 */
function short(n, units) {
  for (const [u, name] of units) if (n >= u) { const v = n / u, k = v >= 100 ? 1 : v >= 10 ? 10 : 100, t = Math.floor(v * k + 1e-9) / k; return (t >= 1e3 ? t.toLocaleString('en-US') : String(t)) + name; }
}
/** 大数：中文 8450 → "8,450"、12500 → "1.25万"；英文 12345 → "12.3K" */
export function fmtIn(en, n) {
  if (!isFinite(n)) return '∞';
  const neg = n < 0 ? '-' : '';
  n = Math.abs(n);
  if (n >= 1e4) return neg + short(n, en ? UNITS_EN : UNITS);
  return neg + (n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US'));
}
export const fmt = (n) => fmtIn(EN, n);
// 小票逐行报到元，别处沿用短写。零头照入账，不能让差几元的提示写成还差零元。
export function money(n, exact = false) {
  const v = Math.round(Math.abs(n));
  if (v && v < ECO.minCash) return L('零头','change');
  return (n < 0 ? '-$' : '$') + (exact === true ? v.toLocaleString('en-US') : fmt(v));
}
export const pct = (v, d = 0) => (v * 100).toFixed(d) + '%';
export const mmss = (t) => {
  t = Math.max(0, t);
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
};

// 一局里只给操作提示限频。进账、受伤和任务结果照报。
export function freshHint(scene,text) {
  const m=scene.hints, t=scene.t;
  if(t-m.get(text)<KIT.again || t-m.last<KIT.apart) return false;
  m.set(text,t); m.last=t; return true;
}

/** 极简事件总线 */
export class Bus {
  constructor() { this.m = new Map(); }
  on(k, f) {
    (this.m.get(k) || this.m.set(k, new Set()).get(k)).add(f);
    return () => this.m.get(k)?.delete(f);
  }
  emit(k, ...a) { this.m.get(k)?.forEach((f) => f(...a)); }
}

/** DOM 快捷创建：h('div.cls#id', {onclick, style:{}, html}, ...children) */
export function h(sel, props, ...kids) {
  const [, tag = 'div', rest = ''] = sel.match(/^([a-z0-9]+)?(.*)$/i);
  const el = document.createElement(tag || 'div');
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? el.classList.add(m[2]) : (el.id = m[2]);
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  return add(el, kids);
}
function add(el, kids) { for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c)); return el; }
/** 换掉全部子节点。规则同 h()：数组会展开，null / false 跳过（原生 replaceChildren 会把它们印成文字） */
export function fill(el, ...kids) { el.replaceChildren(); return add(el, kids); }

// 装饰、音效和闲话共用单独的随机流，不推进关卡种子。
export const fxRand = makeRng();

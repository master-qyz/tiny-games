// 图标库：全部为手写内联 SVG（32x32），双色块面风格。图标本身在 ui/icons/*.js，这里只管收齐和画出来。
// 约定：默认填充 currentColor；class b = 次色块(--i2)；s = 主色描边；sb = 次色描边。
// 受光面：每个图标都把自己再画一遍，只留右半边、压成半透明，等于光从左上来（颜色与深浅见 ui.css 的 .sh）。
import { h } from '../core/util.js';
import * as base from './icons/base.js';

// 图标放在 ui/icons/<块>.js：导出 ICONS = { id: svg 里头的字 }，可以再给 ALIAS = { 别名: id }、PLAIN = [不画明暗面的 id]。放进来就收走，撞名报错
let F = {}; try { F = import.meta.glob(['./icons/*.js', '!./icons/base.js'], { eager: true }); } catch { /* node 里没有 glob */ }
const I = {}, ALIAS = {}, PLAIN = new Set();
for (const [p, m] of [['base', base], ...Object.entries(F)]) {
  for (const k in m.ICONS || {}) { if (I[k]) throw new Error(`图标 ${k} 登记了两次：${p}`); I[k] = m.ICONS[k]; }
  Object.assign(ALIAS, m.ALIAS); for (const k of m.PLAIN || []) PLAIN.add(k);
}
// 全页共用的一个裁剪框（右半边，略斜）。放在 0 尺寸的 svg 里，不能 display:none，否则部分浏览器会失效
if (typeof document !== 'undefined' && document.body) document.body.append(h('div', { style: { position: 'absolute', width: '0', height: '0', overflow: 'hidden' }, 'aria-hidden': 'true', html: '<svg width="0" height="0"><clipPath id="ic-half"><path d="M17.500-4H40v40H14.500z"/></clipPath></svg>' }));

/** 图标节点。name 见上表；找不到时退回星形 */
export function icon(name, cls = '') {
  const key = I[name] ? name : ALIAS[name] || 'star';
  return h('span.ic' + (cls ? '.' + cls.split(' ').join('.') : ''), { 'aria-hidden': 'true', html: `<svg viewBox="0 0 32 32">${I[key]}${PLAIN.has(key) ? '' : `<g class="sh" clip-path="url(#ic-half)">${I[key]}</g>`}</svg>` });
}
export const iconNames = () => Object.keys(I);

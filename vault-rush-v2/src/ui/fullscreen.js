// 全屏按钮。浏览器不支持时改为说明怎么从主屏幕打开（iPhone、部分 iPad 浏览器）
import { h } from '../core/util.js';
import './paper.js'; // 局内也要用纸纹变量，跟着最先加载的界面模块一起进来
import { icon } from './icons.js';

const HOME = 'https://master-qyz.github.io/tiny-games/vault-rush-v2/';
const face = (b, on) => { b.replaceChildren(icon(on ? 'unfull' : 'full'), ...(b.dataset.text ? [h('span', on ? '退出全屏' : '进入全屏')] : [])); b.setAttribute('aria-label', on ? '退出全屏' : '全屏'); };

/** 切换全屏；切不了就告诉玩家别的办法。须在点击 / 按键里调用 */
export async function toggleFull(ctx) {
  const s = ctx.screen;
  if (await s.toggle()) { ctx.audio.play('click'); return; }
  const way = s.embedded ? [h('p', '现在这个页面嵌在别的网页里，外层没有开放全屏。用浏览器直接打开下面的地址，就能全屏了：'), h('p.link', HOME)]
    : s.ios ? [h('p', '这个浏览器不让网页直接全屏，可以从主屏幕打开，效果一样：'),
      h('ol.steps', h('li', '点浏览器的「分享」按钮'), h('li', '选「添加到主屏幕」'), h('li', '以后点主屏幕上的「金库快搬」图标进来，没有地址栏')),
      h('p.note', '主屏幕版的存档和浏览器是分开的。想带着进度走，先在「设置 → 备份 / 导入」里复制存档码。')]
      : [h('p', '浏览器没有允许全屏，可以试试按键盘上的 F11。')];
  ctx.audio.play('open'); ctx.ui.modal({ title: '全屏', cls: 'settings', body: h('div', way), buttons: [{ text: '知道了' }] });
}
/** cls 形如 '.tb-gear'；text 为 true 时带文字。已经是主屏幕应用时返回 null */
export function fullButton(ctx, cls, text = false) {
  if (ctx.screen.app) return null;
  const b = h('button' + cls, { type: 'button', 'data-full': '', onclick: () => toggleFull(ctx) }); if (text) b.dataset.text = '1';
  face(b, ctx.screen.on); return b;
}
/** 全屏状态变化时刷新所有按钮 */
export const syncFull = (on) => { for (const b of document.querySelectorAll('[data-full]')) face(b, on); };

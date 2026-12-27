// 全屏按钮。iPhone / iPad 上改为教玩家从主屏幕打开（原因见 core/screen.js 的 can），进度自动带过去
import { h } from '../core/util.js';
import { carry } from '../core/carry.js';
import './paper.js'; // 局内也要用纸纹变量，跟着最先加载的界面模块一起进来
import { icon } from './icons.js';
import { TRIAL } from '../trial/flag.js';
import { homeGuide as trialGuide } from '../trial/help.js';

const HOME = TRIAL ? location.href.split(/[?#]/)[0] : 'https://master-qyz.github.io/tiny-games/vault-rush-v2/';
const label = (b, on) => (on ? '退出全屏' : b.dataset.how ? '怎么全屏' : '进入全屏');
const face = (b, on) => { b.replaceChildren(icon(on ? 'unfull' : 'full'), ...(b.dataset.text ? [h('span', label(b, on))] : [])); b.setAttribute('aria-label', label(b, on)); };

/** 从主屏幕打开的三步说明 */
function homeGuide(ctx) {
  if (TRIAL) return trialGuide(ctx); // 小试玩不把进度挂在网址上，图标也不叫 V2
  const { state, screen: s, audio } = ctx; carry(state);
  const copy = h('button.btn.ghost', { type: 'button', onclick: async () => { let ok = true; try { await navigator.clipboard.writeText(state.exportCode()); } catch { ok = false; } audio.play(ok ? 'stepdone' : 'deny'); copy.textContent = ok ? '已复制' : '复制失败，去「设置」里手动复制'; } }, '复制存档码');
  return h('div',
    h('p', s.ipad ? 'iPad 浏览器的全屏带着一个关不掉的系统手势：手指往下滑就退出，拉摇杆很容易碰到。从主屏幕打开没有地址栏，也不会误退：' : '这个浏览器不让网页直接全屏。从主屏幕打开没有地址栏，效果一样：'),
    h('ol.steps',
      h('li', '点浏览器地址栏旁的分享按钮', icon('share')),
      h('li', '往下找到「添加到主屏幕」，点「添加」', h('small', '有「作为网页 App 打开」的开关就让它开着')),
      h('li', '从主屏幕上的「金库快搬 V2」图标进来')),
    h('p.note', '现在的进度会一起带过去。万一打开后是从头开始，复制存档码，到那边的「设置 → 备份 / 导入」里粘贴。'), h('div.row-btns', copy));
}

/** 切换全屏；切不了就告诉玩家别的办法。须在点击 / 按键里调用 */
export async function toggleFull(ctx) {
  const s = ctx.screen;
  if (await s.toggle()) { ctx.audio.play('click'); return; }
  if (ctx.ui.stack.some((x) => x.el.querySelector('[data-guide]')) || (!s.can && ctx.game.name !== 'hub' && !ctx.game.paused)) return; // 已经开着，或正在行动中按了 F
  const body = s.embedded ? h('div', h('p', '现在这个页面嵌在别的网页里，外层没有开放全屏。用浏览器直接打开下面的地址，就能全屏了：'), h('p.link', HOME))
    : s.ios ? homeGuide(ctx) : h('div', h('p', '浏览器没有允许全屏，可以试试按键盘上的 F11。'));
  body.dataset.guide = ''; ctx.audio.play('open'); ctx.ui.modal({ title: s.ios && !s.embedded ? '全屏玩' : '全屏', cls: 'settings', body, buttons: [{ text: '知道了' }] });
}
/** cls 形如 '.tb-gear'；text 为 true 时带文字。已经是主屏幕应用时返回 null */
export function fullButton(ctx, cls, text = false) {
  if (ctx.screen.app) return null;
  const b = h('button' + cls, { type: 'button', 'data-full': '', onclick: () => toggleFull(ctx) }); if (text) b.dataset.text = '1'; if (ctx.screen.ios) b.dataset.how = '1';
  face(b, ctx.screen.on); return b;
}
/** 全屏状态变化时刷新所有按钮 */
export const syncFull = (on) => { for (const b of document.querySelectorAll('[data-full]')) face(b, on); };

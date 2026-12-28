// 全屏按钮。iPhone / iPad 上改为教玩家从主屏幕打开（原因见 core/screen.js 的 can），进度自动带过去
import { h } from '../core/util.js';
import { carry } from '../core/carry.js';
import { isDesk, setWindow, lastWindow, onFull } from '../core/platform.js';
import { prefs, setPref } from '../core/prefs.js';
import { L } from '../i18n.js';
import './paper.js'; // 局内也要用纸纹变量，跟着最先加载的界面模块一起进来
import { icon } from './icons.js';

const HOME = 'https://master-qyz.github.io/tiny-games/vault-rush-v3/';
const label = (b, on) => (on ? L('退出全屏', 'Exit Full Screen') : b.dataset.how ? L('怎么全屏', 'How to Go Full Screen') : L('进入全屏', 'Go Full Screen'));
const face = (b, on) => { b.replaceChildren(icon(on ? 'unfull' : 'full'), ...(b.dataset.text ? [h('span', label(b, on))] : [])); b.setAttribute('aria-label', label(b, on)); };

/** 从主屏幕打开的三步说明 */
function homeGuide(ctx) {
  const { state, screen: s, audio } = ctx; carry(state);
  const copy = h('button.btn.ghost', { type: 'button', onclick: async () => { let ok = true; try { await navigator.clipboard.writeText(state.exportCode()); } catch { ok = false; } audio.play(ok ? 'stepdone' : 'deny'); copy.textContent = ok ? L('已复制', 'Copied') : L('复制失败，去“设置”里手动复制', "Couldn't copy. Copy it by hand in Settings"); } }, L('复制存档码', 'Copy Save Code'));
  return h('div',
    h('p', s.ipad ? L('iPad 浏览器的全屏带着一个关不掉的系统手势：手指往下滑就退出，拉摇杆很容易碰到。从主屏幕打开没有地址栏，也不会误退：', "Full screen in an iPad browser quits whenever you swipe down, and the stick does that a lot. Open the game from your Home Screen instead: no address bar, no accidental exits.") : L('这个浏览器不让网页直接全屏。从主屏幕打开没有地址栏，效果一样：', "This browser won't let pages go full screen. Opening the game from your Home Screen hides the address bar and works just as well:")),
    h('ol.steps',
      h('li', L('点浏览器地址栏旁的分享按钮', 'Tap the Share button next to the address bar'), icon('share')),
      h('li', L('往下找到“添加到主屏幕”，点“添加”', 'Scroll to "Add to Home Screen" and tap Add'), h('small', L('有“作为网页 App 打开”的开关就让它开着', 'If there is an "Open as Web App" switch, leave it on'))),
      h('li', L('从主屏幕上的“金库快搬”图标进来', 'Open the "Vault Rush" icon on your Home Screen'))),
    h('p.note', L('现在的进度会一起带过去。万一打开后是从头开始，复制存档码，到那边的“设置 → 存档码”里粘贴。', "Your progress comes along. If it ever starts from scratch, copy the save code here and paste it there under Settings, Save Code.")), h('div.row-btns', copy));
}

/** 切换全屏；切不了就告诉玩家别的办法。须在点击 / 按键里调用 */
export async function toggleFull(ctx) {
  if (isDesk) { const on = prefs.win !== 'full'; setPref('win', on ? 'full' : lastWindow()); setWindow(prefs.win); syncFull(on); ctx.audio.play('click'); return; } // 桌面版换的是窗口，不走浏览器全屏
  const s = ctx.screen;
  if (await s.toggle()) { ctx.audio.play('click'); return; }
  if (ctx.ui.stack.some((x) => x.el.querySelector('[data-guide]')) || (!s.can && ctx.input.layout && !ctx.game.paused)) return; // 已经开着，或正在行动中按了 F
  const body = s.embedded ? h('div', h('p', L('现在这个页面嵌在别的网页里，外层没有开放全屏。用浏览器直接打开下面的地址，就能全屏了：', "This page is embedded in another one that doesn't allow full screen. Open this address directly in your browser:")), h('p.link', HOME))
    : s.ios ? homeGuide(ctx) : h('div', h('p', L('浏览器没有允许全屏，可以试试按键盘上的 F11。', "The browser didn't allow it. Try pressing F11.")));
  body.dataset.guide = ''; ctx.audio.play('open'); ctx.ui.modal({ title: s.ios && !s.embedded ? L('全屏玩', 'Play Full Screen') : L('全屏', 'Full Screen'), cls: 'settings', body, buttons: [{ text: L('知道了', 'Got It') }] });
}
/** cls 形如 '.tb-gear'；text 为 true 时带文字。已经是主屏幕应用时返回 null */
export function fullButton(ctx, cls, text = false) {
  if (ctx.screen.app) return null;
  const b = h('button' + cls, { type: 'button', 'data-full': '', onclick: () => toggleFull(ctx) }); if (text) b.dataset.text = '1'; if (ctx.screen.ios) b.dataset.how = '1';
  face(b, isDesk ? prefs.win === 'full' : ctx.screen.on); return b;
}
/** 全屏状态变化时刷新所有按钮 */
export const syncFull = (on) => { for (const b of document.querySelectorAll('[data-full]')) face(b, on); };
onFull((on) => { if ((prefs.win === 'full') !== on) setPref('win', on ? 'full' : lastWindow()); syncFull(on); }); // 桌面版：从系统那边进出全屏，按钮和设置跟上

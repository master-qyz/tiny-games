// 街上几块面板共用的小件：按住付钱的按钮、修到几级的小砖、面板外框、屏幕分几种摆法。
import { h, clamp, money } from '../../core/util.js';
import { L } from '../../i18n.js';
import { prefs } from '../../core/prefs.js';
import { watchFit } from '../../core/ui.js';
import { icon } from '../../ui/icons.js';
import { STREET } from '../../data/tune/street.js';

/** 屏幕怎么摆：wide 横着的平板、电脑 | flat 手机横着 | tall 竖着 */
export const shapeOf = (W, H) => (W > H ? (H < 560 ? 'flat' : 'wide') : 'tall');
/** 一块面板占多大（像素，不含刘海）。kind：panel 普通 | kit 口袋 | bar 底下一条 | ticket 小票 | full 占满 */
export function boxFor(kind, W, H) {
  const s = shapeOf(W, H); if (kind === 'full') return { s, w: W, h: H };
  if (kind === 'bar') return { s, w: W, h: s === 'tall' ? 164 : s === 'flat' ? 84 : 112 };
  if (kind === 'ticket') return s === 'tall' ? { s, w: W, h: Math.min(400, H * .5) } : { s, w: s === 'flat' ? 312 : 344, h: H };
  if (kind === 'kit') return s === 'tall' ? { s, w: W, h: Math.max(H * .62, Math.min(480, H - 60)) } : { s, w: s === 'flat' ? W * .56 : 484, h: H };
  return s === 'tall' ? { s, w: W, h: H * .56 } : { s, w: s === 'flat' ? W * .46 : 380, h: H };
}
/** 面板以外还看得见的那块，交给镜头 */
export function blankOf(kind, W, H) { if (!kind || kind === 'full') return null; const b = boxFor(kind, W, H); return b.w >= W ? { x: 0, y: 0, w: W, h: Math.max(80, H - b.h) } : { x: 0, y: 0, w: Math.max(80, W - b.w), h: H }; }

/** 修到几级的小砖 */
export const bricks = (n, max, busy = false) => h('i.sp-br', { role: 'img', 'aria-label': `${n}/${max}` }, Array.from({ length: max }, (_, i) => h('i' + (i < n ? '.on' : busy && i === n ? '.now' : ''))));

/**
 * 花钱的按钮：按住 0.4 秒，从左往右填满才付，松手就退回去——不能退款，这一按就是确认。键盘、手柄同样按住。
 * 设置里开了“按住改成按一下”，或者 tap（面馆第一晚）就点一下。can() 不行时叫 no()
 */
export function payBtn(S, { cls = '', kids = [], tap = false, can = () => true, pay = () => {}, no = () => {}, attrs = {} } = {}) {
  const bar = h('i.sp-fill'), b = h('button.btn.gold.sp-pay' + cls, { type: 'button', ...attrs }, bar, h('span.sp-in', kids)), NEED = STREET.payHold; let t = -1, by = '';
  const paint = () => { bar.style.transform = `scaleX(${clamp(t / NEED, 0, 1)})`; b.classList.toggle('down', t >= 0); };
  const stop = (ok = false) => { if (t < 0) return; const early = !ok; t = -1; by = ''; S.holds.delete(step); paint(); if (early) { b.classList.add('again'); setTimeout(() => b.classList.remove('again'), 900); } };
  const step = (dt) => { if (!b.isConnected || (by === 'key' && !S.okDown())) return stop(!b.isConnected); t += dt; paint(); if (t >= NEED) { stop(true); pay(); } };
  const start = (from) => { if (t >= 0) return; if (!can()) { no(); return; } if (tap || prefs.tapHold) { pay(); return; } t = 0; by = from; S.holds.add(step); S.audio.play('hover'); paint(); };
  b.addEventListener('pointerdown', (e) => { if (e.button || tap || prefs.tapHold) return; try { b.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } start('ptr'); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { if (by === 'ptr') stop(); });
  b.addEventListener('keydown', (e) => { if (!/^(Enter|NumpadEnter|Space)$/.test(e.code) || e.ctrlKey || e.metaKey) return; e.preventDefault(); if (!e.repeat) start('key'); }); // 真按钮上的回车、空格浏览器会自己点，这里接过来改成按住
  b.addEventListener('click', (e) => { if (e.detail) { if (tap || prefs.tapHold) start('ptr'); } else if (tap || prefs.tapHold || S.okDown()) start('key'); }); // detail = 0：手柄、E 键经焦点点的
  return b;
}
/** 价钱按钮里的两行字：上面说干什么，下面说差多少、为什么不行 */
export const payText = (verb, cost, low = '') => [h('b', verb), cost > 0 ? h('span.num', money(cost)) : null, low ? h('small', low) : null];
/** 为什么买不了，说成一句话；钱不够只说差多少 */
export const whyNot = (r, d) => ({ cash: L(`还差 ${money(r.cost - d.cash)}`, `${money(r.cost - d.cash)} short`), queue: L('工匠忙着，明晚再来', 'Both crews are busy'), here: L('正在盖', 'Under construction'), max: L('齐了', 'Complete') })[r.why] || '';

/** 面板外框：标题、右上角的关，下面是会滚的正文 */
export function sheet({ title, side = null, cls = '', onclose, body = [], foot = null }) {
  const main = h('div.sp-body.scroll', body), shut = onclose ? h('button.sp-x', { type: 'button', 'data-focus': 'shut', 'aria-label': L('关上', 'Close'), onclick: () => onclose() }, icon('close')) : null, top = h('header.sp-top', h('h2', title), side, shut), el = h('section.sp.paper' + cls, { 'aria-label': title }, top, main, foot);
  watchFit(main); return { el, main, top, shut };
}

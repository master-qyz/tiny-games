// 买下去的手感：票根撕掉、现金扣一笔、数字从旧滚到新、圆点点亮；一下要花掉九成以上的钱时，要按住一小会儿才算数。
// 时间全跟着 U.update(dt) 走，暂停和慢机器上都对得上。画面只加不改：真按钮一直留在原地，连着按不会点空。
import { h, clamp, easeOutCubic, money } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { prefs } from '../../core/prefs.js';
import { L } from '../../i18n.js';
import { kick } from '../../ui/widgets.js';

/** 手感上的几个数：share 一下花掉手里几成以上才要按住；hold 按住几秒；again 没有“按住”可言的输入（空格松手、读屏）几秒内再按一下；roll 数字滚几秒；stay 滚完停几秒再换成“下一级” */
export const FEEL = { share: .9, hold: .4, again: 2.6, roll: .5, stay: .5 };
/** 这一下是不是大手笔 */
export const heavy = (cost, have) => cost > 0 && have >= cost && cost > have * FEEL.share;

// ---------- 按钮怎么按 ----------
let H = null;      // 正按着的 { el, fn, t, key 是键盘或手柄按的 }
let ate = null;    // 刚按成的那个：松手时浏览器还会补一下点击，不能再买一次
let stuck = false; // 键盘、手柄按着没松：不连买，一下就是一件
let armed = null;  // { el, t }
const hold = () => !prefs.tapHold; // 设置里开了“按住改成按一下”就都按一下
const start = (el, fn, key) => { H = { el, fn, t: 0, key }; el.classList.add('holding'); };
/** 松得太早：不买，按钮抖一下，票根上那句“按住购买”亮一下 */
function drop() { if (!H) return; const { el } = H; H = null; el.classList.remove('holding'); el.style.removeProperty('--h'); kick(el, 'tease'); }
export const press = {
  down(el, e, fn) { ate = null; if (!el.heavy || e.button || !hold()) return; try { el.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } start(el, fn, false); },
  up(el) { if (H?.el === el && !H.key) drop(); },
  click(el, e, fn, keysDown) {
    if (ate === el) { if (e.detail) { ate = null; return; } if (stuck) return; ate = null; } if (!e.detail) { if (stuck) return; stuck = keysDown; } // detail 为 0：键盘、手柄、读屏
    if (!el.heavy || !hold()) { fn(el); return; } if (e.detail) return; if (keysDown) { start(el, fn, true); return; }
    if (armed?.el === el) { armed = null; fn(el); } else { armed = { el, t: FEEL.again }; kick(el, 'tease'); }
  },
};

export function mountFx(U) {
  const jobs = []; let coins = 0;
  return {
    /** 先照样子留一张票根，买成了再撕：买完按钮上的字就换了 */
    stub(b) { const q = boxOf(b), o = boxOf(U.el), g = b.cloneNode(true); for (const k of ['data-focus', 'aria-label', 'style', 'type']) g.removeAttribute(k); g.classList.remove('holding', 'paid', 'tease', 'coached'); g.classList.add('fx-stub'); g.inert = true; g.setAttribute('aria-hidden', 'true'); Object.assign(g.style, { left: q.left - o.left + 'px', top: q.top - o.top + 'px', width: q.width + 'px', height: q.height + 'px' }); return g; },
    tear(g) { U.el.querySelectorAll('.fx-stub').forEach((x, i, a) => i < a.length - 2 && x.remove()); U.el.append(g); setTimeout(() => g.remove(), 700); },
    /** 顶栏现金底下掉一张“−$2,500” */
    spend(cost) { if (!(cost > 0)) return; const s = h('span.fx-spend.num', { 'aria-hidden': 'true', style: { '--i': (coins = (coins + 1) % 3) } }, '−' + money(cost)); U.cash.parentElement.append(s); setTimeout(() => s.remove(), 1100); },
    /** 一行里的数从旧滚到新，停一下再叫 after 换回“下一级给什么”。行高先钉住，底下的按钮不会跳。技能那种整句换的没有中间数，直接亮新的 */
    roll(box, was, after) {
      const i = jobs.findIndex((j) => j.box === box); if (i >= 0) jobs.splice(i, 1); const jump = was.roll(0) === was.roll(.5), out = h('b.eb.num', was.roll(jump ? 1 : 0)); box.style.minHeight = Math.max(box.offsetHeight, parseFloat(box.style.minHeight) || 0) + 'px';
      box.replaceChildren(h('div.eff.rolling', out)); jobs.push({ box, out, was, after, t: jump ? FEEL.roll : 0, last: '' }); if (jump) kick(out, 'land');
    },
    /** keysDown：确定键、A 键还按着没有 */
    update(dt, keysDown) {
      if (stuck && !keysDown) { stuck = false; if (ate) ate = null; } if (armed && (armed.t -= dt) <= 0) armed = null;
      if (H) { if (!H.el.isConnected || !H.el.heavy) drop(); else if (H.key && !keysDown) drop(); else { H.t += dt; H.el.style.setProperty('--h', clamp(H.t / FEEL.hold, 0, 1).toFixed(3)); if (H.t >= FEEL.hold) { const { el, fn } = H; H = null; ate = el; el.classList.remove('holding'); el.style.removeProperty('--h'); fn(el); } } }
      for (let i = jobs.length - 1; i >= 0; i--) { const j = jobs[i]; if (!j.box.isConnected) { jobs.splice(i, 1); continue; } const p = j.t; j.t += dt; if (p < FEEL.roll) { const s = j.was.roll(easeOutCubic(clamp(j.t / FEEL.roll, 0, 1))); if (s !== j.last) j.out.textContent = j.last = s; if (j.t >= FEEL.roll) kick(j.out, 'land'); } else if (j.t >= FEEL.roll + FEEL.stay) { jobs.splice(i, 1); j.box.style.minHeight = ''; j.after(); } }
    },
    dispose() { H = ate = armed = null; stuck = false; jobs.length = 0; },
  };
}
/** 票根上“按住购买”那几个字 */
export const holdText = () => (hold() ? L('按住购买', 'Hold to buy') : '');

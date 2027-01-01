// 提示里的按键：写的人只说“动作键”，画成什么由眼下的设备定；换设备时页面上所有图标一起重画
import { h } from './util.js';
import { L } from '../i18n.js';
import { icon } from '../ui/icons.js';
import { ART, capArt } from '../ui/keyArt.js';

const K = { dev: 'kbm', kind: 'xbox', ic: { action: 'gloves', throw: 'arm', tool: 'bag', tool2: 'bag', tool3: 'bag', flash: 'flash' } }; // 眼下的设备、手柄牌子、触屏按钮上现在的图标
// 名字 → [图标们, 念出来的字]。图标写成 'cap:字' 的是键帽
const KBM = {
  action: ['cap:E', 'E'], throw: ['cap:' + L('空格', 'Space'), L('空格', 'Space')], tool: ['cap:Q', 'Q'], tool2: ['cap:R', 'R'], tool3: ['cap:C', 'C'], flash: ['cap:G', 'G'], run: ['cap:Shift', 'Shift'], pause: ['cap:Esc', 'Esc'], look: ['mouse', L('鼠标', 'the mouse')], move: ['cap:WASD', 'WASD'],
  ok: ['cap:' + L('回车', 'Enter'), L('回车', 'Enter')], back: ['cap:Esc', 'Esc'], tabs: ['cap:Tab', 'Tab'], toss: ['cap:' + L('空格', 'Space'), L('空格', 'Space')], nitro: ['cap:' + L('空格', 'Space'), L('空格', 'Space')], brake: ['cap:S', 'S'], x: ['cap:K', 'K'], y: ['cap:Q', 'Q'], view: ['cap:V', 'V'],
};
const XBOX = {
  action: ['A', 'A'], throw: ['X', 'X'], tool: ['Y', 'Y'], tool2: ['RB', 'RB'], tool3: ['view', L('视图键','View')], sheet: ['LB view','LB + View'], flash: ['RS', L('按下右摇杆', 'Right stick click')], run: ['LT', 'LT'], pause: ['menu', L('菜单键', 'Menu')], look: ['R', L('右摇杆', 'the right stick')], move: ['L', L('左摇杆', 'the left stick')],
  ok: ['A', 'A'], back: ['B', 'B'], tabs: ['LB RB', 'LB / RB'], toss: ['RT', 'RT'], nitro: ['RT', 'RT'], brake: ['LT', 'LT'], x: ['X', 'X'], y: ['Y', 'Y'], view: ['view', L('视图键', 'View')],
};
const DECK = { ...XBOX, run: ['L2', 'L2'], tabs: ['L1 R1', 'L1 / R1'], toss: ['R2', 'R2'], nitro: ['R2', 'R2'], brake: ['L2', 'L2'] };
const PS = {
  ...DECK, action: ['cross', '✕'], throw: ['square', '□'], tool: ['tri', '△'], tool2: ['RB', 'R1'], tool3: ['share','CREATE'], sheet: ['L1 share','L1 + CREATE'], flash: ['R3', 'R3'], pause: ['options', 'OPTIONS'], ok: ['cross', '✕'], back: ['circle', '○'], x: ['square', '□'], y: ['tri', '△'], view: ['share', 'CREATE'],
};
const TOUCH = {
  action: L('大按钮', 'the big button'), throw: L('中按钮', 'the middle button'), tool: L('小按钮', 'the small button'), tool2: L('第二个小按钮', 'the second small button'), tool3: L('第三个小按钮','the third small button'), flash: L('闪光按钮', 'Flash button'), run: L('拖出虚线圈', 'push past the ring'), pause: L('暂停按钮', 'the pause button'), look: '', move: L('左边的摇杆', 'the stick on the left'),
  ok: L('点一下', 'tap'), back: L('返回按钮', 'the back button'), tabs: L('页签', 'the tabs'), toss: L('中按钮', 'the middle button'), nitro: L('氮气按钮', 'the nitro button'), brake: L('往下拉摇杆', 'pull the stick down'), x: '', y: '', view: '',
};
const table = () => (K.dev !== 'pad' ? KBM : K.kind === 'ps' ? PS : K.kind === 'deck' ? DECK : XBOX);
/** 给 aria-label、提示条这种只能放字的地方 */
export const keyText = (name) => (K.dev === 'touch' ? TOUCH[name] ?? name : table()[name]?.[1] ?? name);

const art = (s) => (s.startsWith('cap:') ? capArt(s.slice(4)) : ART[s] || capArt(s));
/** 画一个 .kc。mouse：键鼠时顺带画上等价的鼠标键 */
function draw(el) {
  const n = el.dataset.k, t = K.dev === 'touch'; el.setAttribute('aria-label', keyText(n));
  if (t && K.ic[n]) { el.replaceChildren(icon(el.dataset.ic || K.ic[n])); return; }
  if (t) { if (n === 'pause') el.replaceChildren(icon('pause')); else el.textContent = TOUCH[n] ?? ''; return; }
  const [a] = table()[n] || ['cap:' + n]; el.innerHTML = a.split(' ').map(art).join('') + (K.dev === 'kbm' && el.dataset.mouse && (n === 'action' || n === 'throw') ? '<i>/</i>' + ART[n === 'action' ? 'mouseL' : 'mouseR'] : '');
}
let made = []; // 写提示的人常把节点先造好、过会儿才挂上去，所以按弱引用全记着，不只查页面上的
/** 一个按键图标节点：key('action')、key('action', { mouse: true })。ic：触屏上固定画这个图标，不跟着按钮眼下的样子变——说的是等会儿到了那儿才按的，按钮这时还是别的图标 */
export function key(name, { mouse = false, ic = null } = {}) {
  const el = h('span.kc', { role: 'img', 'data-k': name, 'data-mouse': mouse ? '1' : null, 'data-ic': ic }); draw(el);
  if (made.length > 240) made = made.filter((r) => r.deref()?.isConnected); made.push(new WeakRef(el)); return el;
}
/** 整句提示：keyed(L('按住 {action} 蓄力', 'Hold {action} to wind up')) → [文字, 图标, 文字]，直接丢进 h()。{action+} 顺带画鼠标键，{action:tab_van} 触屏上固定画上车那个图标 */
export const keyed = (s) => s.split(/(\{\w+(?::\w+)?\+?\})/).filter(Boolean).map((p) => { const m = p.match(/^\{(\w+)(?::(\w+))?(\+?)\}$/); return m ? key(m[1], { ic: m[2], mouse: !!m[3] }) : p; });
/** 只要字：把 {action} 换成当前设备的叫法（提示条用） */
export const keyedText = (s) => s.replace(/\{(\w+)(?::\w+)?\+?\}/g, (_, n) => keyText(n));
export function refreshKeys() { const live = new Set(document.querySelectorAll('.kc')); for (const r of made) { const el = r.deref(); if (el) live.add(el); } for (const el of live) draw(el); }

/** 只给 input.js 用：换设备、换手柄牌子 */
export function setDevice(dev, kind = K.kind) { if (dev === K.dev && kind === K.kind) return; K.dev = dev; K.kind = kind; if (globalThis.document) refreshKeys(); }
/** 只给 input.js 用：触屏按钮换了图标，提示里的那个跟着换 */
export function touchIcon(n, ic) {
  if (K.ic[n] === ic) return; K.ic[n] = ic;
  // 固定图标不跟按钮换。触屏下藏着键盘栏和手持物的键位说明，切回键鼠时 setDevice 会统一重画。
  if (K.dev === 'touch') for (const el of document.querySelectorAll(`.kc[data-k="${n}"]`)) {
    if (!el.dataset.ic && !el.closest?.('.hh-keys,.hh-hold .hhint')) el.replaceChildren(icon(ic));
  }
}
/** 给老提示用的取字表：KEYCAP.action 读到的永远是当前设备的叫法。新代码用 key / keyed */
export const KEYCAP = Object.defineProperties({}, Object.fromEntries(['action', 'throw', 'tool', 'tool2', 'tool3', 'flash', 'run', 'move'].map((n) => [n, { enumerable: true, get: () => keyText(n) }])));
export const MOUSECAP = { action: L('左键', 'Left Click'), throw: L('右键', 'Right Click') };

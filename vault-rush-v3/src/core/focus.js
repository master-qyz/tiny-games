// 方向焦点：键盘方向键、十字键、摇杆在所有页面里走同一套。真按钮用浏览器自己的焦点；3D 里的店、工地是“虚拟节点” { id, label, rect(), onfocus(), onblur(), onpress() }。
// 一页登记一次：const off = focus.scope(el, { start, back, tabs, nodes, wrap, keys })，压栈，最上面那个才生效；谁写页面谁登记，ui.modal 自己会登记。
// 局内（操作权归游戏时）整个不跑；谁先谁后由 input.update 末尾那一下定，main 再叫一次 update 也无妨。
import { h } from './util.js';
import { boxOf } from './screen.js';
import { NAV } from '../data/tune/input.js';
import { STD } from './pad.js';

const SEL = 'button:not([disabled]):not([tabindex="-1"]),input:not([disabled]):not([tabindex="-1"]),textarea:not([disabled]),[data-focus]:not([disabled])', PASS = '[data-focus-pass]';
const V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const ARROW = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const OK = new Set(['Enter', 'NumpadEnter', 'KeyE', 'KeyJ', 'Space']), EXTRA = { KeyK: 'X', KeyQ: 'Y', KeyL: 'Y', KeyV: 'VIEW' }; // 键盘上抛键顶 X、道具键顶 Y，和局内的手感一致
const text = (e) => !!e?.matches?.('textarea,input:not([type=range]):not([type=checkbox]):not([type=radio])');
const val = (f) => (typeof f === 'function' ? f() : f);
const same = (a, b) => a === b || !!(a?.rect && b?.rect && a.id === b.id);
const root = globalThis.document?.documentElement;

const stack = []; export const host = { input: null, ui: null, sound: null };
let node = null;            // 焦点在虚拟节点上时是它；在真按钮上时为空，听浏览器的
let locked = null;          // 演出中：{ skip(整段) }
let nav = false;            // 最近一次是用方向键、手柄走的（画环、自动落焦点），还是用鼠标、手指点的
let held = null;            // 正按住的方向 { dir, t, from:'k'|'p' }
let armed = true, okT = -1, okFrom = '', ran = false, slid = null, ring = null, seen = null, tick = 0;

const vis = (e) => !(host.input?.device === 'pad' && text(e)) && e.checkVisibility?.({ checkVisibilityCSS: true }) !== false && !e.closest('[inert],[hidden]');
const live = (s) => s.el.isConnected && !s.el.closest('[inert],[hidden]');
/** 眼下生效的那一页：弹窗总在页面之上；离开了画面的、藏起来的不算 */
export function top() { let s = null; for (let i = stack.length - 1; i >= 0; i--) if (live(stack[i])) { if (stack[i].modal) return stack[i]; s ||= stack[i]; } return s; }
export function list(s = top()) { return s ? [...[...s.el.querySelectorAll(locked ? PASS : SEL)].filter(vis), ...(locked ? [] : s.nodes?.() || [])] : []; }
const rectOf = (n) => { const r = n.rect ? n.rect() : boxOf(n); return { l: r.left, t: r.top, r: r.left + r.width, b: r.top + r.height, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
/** 往上找真的在滚的那一层；没有就是 null */
const scroller = (n) => { for (let p = n?.parentElement; p && p !== document.body; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return null; };
const name = (n) => (n.rect ? 'v:' + n.id : n.dataset?.focus || n.id || (n.closest('.set-row')?.firstChild.textContent || '') + '|' + (n.ariaLabel || n.textContent?.trim().slice(0, 40))); // 页面重画以后靠它认回同一个按钮；设置里好几行都有“开”“关”，带上行名

/** 现在停在谁身上；没有就是 null */
export function cur() {
  const s = top(); if (!s) return null; if (node) return node;
  const a = document.activeElement; return a && a !== document.body && s.el.contains(a) && a.matches(locked ? PASS : SEL) && vis(a) ? a : null;
}
/**
 * 往一个方向挑下一个：中心要越过当前边缘的一半；主轴距离 + 横向错开的代价，投影有重叠的明显优先；
 * 同一个滚动区里的邻居优先于区外的（列表没走完之前不跳到底下的大按钮）。一个都没有时，上下方向退到页面顺序的前后一个
 */
export function pick(from, dir) {
  const [dx, dy] = V[dir], L = list(), a = rectOf(from), pa = from.nodeType ? scroller(from) : null; let best = null, bs = 1e9;
  for (const n of L) {
    if (same(n, from)) continue; const b = rectOf(n); if (b.w < 2 || b.h < 2) continue;
    const main = dx ? (b.x - a.x) * dx : (b.y - a.y) * dy, edge = dx ? (dx > 0 ? b.l - a.r : a.l - b.r) : dy > 0 ? b.t - a.b : a.t - b.b;
    if (main <= 4 || edge < -Math.min(dx ? a.w : a.h, dx ? b.w : b.h) * .5) continue;
    const lap = dx ? Math.min(a.b, b.b) - Math.max(a.t, b.t) : Math.min(a.r, b.r) - Math.max(a.l, b.l), off = dx ? Math.abs(a.y - b.y) : Math.abs(a.x - b.x);
    const s = Math.max(0, edge) + (lap > 0 ? 0 : 60 - lap * 2.2) + off * .18 + (pa && dy && !(n.nodeType && pa.contains(n)) ? 40 : 0); if (s < bs) { bs = s; best = n; }
  }
  if (best) return best;
  const i = L.findIndex((n) => same(n, from)), step = dir === 'up' || dir === 'left' ? -1 : 1, wrap = top()?.wrap;
  if (dy || wrap) { const j = i + step; return L[wrap ? (j + L.length) % L.length : j] || null; }
  return null;
}
/** 滚出来：用 boxOf 自己算，不用浏览器那个会连外层页面一起滚的方法 */
function reveal(n) {
  for (let p = scroller(n); p; p = scroller(p)) {
    const a = boxOf(n), b = boxOf(p), m = 24, f = p.querySelector(':scope > .modal-btns'), stick = f && getComputedStyle(f).position === 'sticky'; if (stick && f.contains(n)) continue;
    const low = b.bottom - m - (stick ? boxOf(f).height : 0); // 贴在底边的那排按钮会盖住下面一截
    if (a.top < b.top + m) p.scrollTop -= b.top + m - a.top; else if (a.bottom > low) p.scrollTop += a.bottom - low;
  }
}
const markNav = (on) => { if (nav === on) return; nav = on; if (root) on ? (root.dataset.nav = '1') : delete root.dataset.nav; };
export function set(n, scroll = true) {
  slide(); const old = node; if (old && !same(old, n)) old.onblur?.();
  if (!n) { node = null; paint(); return; }
  if (n.rect) { document.activeElement?.blur?.(); node = n; if (!same(old, n)) n.onfocus?.(); } else {
    node = null; if (n !== document.activeElement && !n.style.getPropertyValue('--fsh')) { const b = getComputedStyle(n).boxShadow; if (b && b !== 'none') n.style.setProperty('--fsh', b); } // 焦点环要叠在按钮自己的影子外面，先把影子记下
    n.focus?.({ preventScroll: true }); if (scroll) reveal(n);
  }
  const s = top(); if (s) { s.at = rectOf(n); s.sig = name(n); s.fresh = false; } paint();
}
/** 还没有焦点时先落一个：第一次落在页面指定的那个；页面重画把按钮换没了，就找回同名的，再不行找最近的 */
function land() {
  const s = top(); if (!s) return null; const L = list(s); if (!L.length) return null; let n = null;
  if (s.at && !s.fresh) { n = L.find((e) => name(e) === s.sig); if (!n) { let d = 1e9; for (const e of L) { const r = rectOf(e), q = Math.hypot(r.x - s.at.x, r.y - s.at.y); if (q < d) { d = q; n = e; } } } }
  if (!n) { const w = val(s.start); n = w && (w.rect || (w.isConnected && vis(w))) && (!locked || w.matches?.(PASS)) ? w : L[0]; }
  s.fresh = false; set(n); return n;
}
/** 滑杆松手才算改完（存盘、试听都听 change） */
function slide() { if (!slid) return; const e = slid; slid = null; e.dispatchEvent(new Event('change', { bubbles: true })); }
export function move(dir) {
  const c = cur(); if (!c) { return !!land(); }
  if (c.type === 'range' && V[dir][0]) {
    const lo = +c.min || 0, hi = c.max === '' ? 100 : +c.max, by = Math.max(+c.step || 1, (hi - lo) / 20), v = Math.min(hi, Math.max(lo, +c.value + by * V[dir][0]));
    if (v !== +c.value) { c.value = v; slid = c; c.dispatchEvent(new Event('input', { bubbles: true })); host.sound?.('tick'); } return true;
  }
  const n = pick(c, dir); if (n) { set(n); host.sound?.('hover'); } return !!n;
}
export function press() {
  const c = cur(); if (!c) { if (locked) return false; land(); return false; }
  if (c.rect) { c.onpress?.(); return true; }
  if (text(c)) return false; if (c.type === 'range') return false; c.click(); return true;
}
/** 返回：弹窗关得掉就关，页面有 back 就调 */
export function back() { const s = top(); if (!s || !s.back || locked) return false; s.back(); return true; }
function turn(by) { // 换页签
  const s = top(), T = (val(s?.tabs) || []).filter((b) => b && !b.disabled && vis(b)); if (!T.length || locked) return false;
  const i = T.findIndex((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on')), was = cur(), n = T[(Math.max(0, i) + by + T.length) % T.length];
  n.click(); if (T.includes(was) && n.isConnected) set(n); else if (!cur()) s.fresh = true; return true;
}
/** Tab：有页签的页面换页签；没有的按页面顺序走，走到头绕回来，永远不会跑到页面外面去 */
export function tab(by) { markNav(true); if (turn(by)) return; const L = list(); if (!L.length) return; const c = cur(), i = L.findIndex((n) => same(n, c)); set(L[i < 0 ? (by > 0 ? 0 : L.length - 1) : (i + by + L.length) % L.length]); }
const extra = (k) => { const f = top()?.keys?.[k]; if (!f || locked) return false; f(); return true; };
/** 这一页自己接管了某个键没有（小票自己管暂停，老街就不该再接一回） */
export const takes = (k) => !host.input?.live && !!top()?.keys?.[k];

/** 登记一页 → 注销函数。start 默认焦点（节点或函数）；back() 按 B / Esc；tabs 页签按钮；nodes() 虚拟节点；wrap 走到头绕回来；keys:{ X, Y, VIEW, MENU, ESC } 附加键；modal 由 ui.js 填 */
export function scope(el, o = {}) {
  const s = { ...o, el, at: null, sig: null, fresh: true }; stack.push(s); held = null;
  return () => {
    const i = stack.indexOf(s); if (i < 0) return; stack.splice(i, 1);
    // 回街时会直接关整扇弹窗。里面的选牌页也一起退栈，免得每帧还要检查早已拆掉的按钮。
    if (s.modal) for (let j = stack.length - 1; j >= 0; j--) if (el.contains(stack[j].el)) stack.splice(j, 1);
    if (node && !list().some((n) => same(n, node))) { node.onblur?.(); node = null; paint(); }
  };
}
/** 演出时锁住：方向键只在带 data-focus-pass 的按钮之间走，确定键没停在它们上面时当“跳过”。skip(all)：点一下 false，按住 0.4 秒 true */
export function lock(on, skip) { const before = locked; locked = on ? { skip } : null; okT = -1; if (on && node) { node.onblur?.(); node = null; paint(); } return before?.skip; }

function okDown(from) { if (locked && !cur()) { okT = 0; okFrom = from; return; } press(); }
function okUp(from) { if (okT < 0 || okFrom !== from) return; okT = -1; locked?.skip?.(false); }
/** 菜单归不归我管：操作权不在游戏手里、没在转场、有登记过的页面 */
const mine = () => !host.input?.live && !host.ui?.wiping && !!top();

function onkey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !mine()) return;
  const dir = ARROW[e.code], s = top(), t = e.target, typing = text(t), eat = () => e.preventDefault();
  if (dir) {
    if (typing && (!e.code.startsWith('Arrow') || t.tagName === 'TEXTAREA' || V[dir][0])) return; // 正在打字：左右归光标，字母归输入框
    eat(); markNav(true); if (!e.repeat) { held = { dir, t: 0, from: 'k' }; move(dir); } return;
  }
  if (typing) { if (e.code === 'Escape' && !s.modal) { eat(); t.blur(); } return; }
  if (OK.has(e.code)) {
    const c = cur(), native = c && !c.rect && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space'); if (native) return; // 真按钮上的回车、空格，浏览器自己会点
    eat(); if (!e.repeat) { markNav(true); okDown('k'); } return;
  }
  if (e.code === 'Escape') { if (!s.modal && !e.repeat && (s.back || s.keys?.ESC)) { eat(); if (!extra('ESC')) back(); } return; }                     // 弹窗的 Esc 由 ui.js 管
  if (e.code === 'Tab') { eat(); if (!s.modal) tab(e.shiftKey ? -1 : 1); return; }                                   // 弹窗里的 Tab 也由 ui.js 转过来
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') { if (turn(e.code === 'BracketLeft' ? -1 : 1)) eat(); return; }
  if (EXTRA[e.code] && !e.repeat && extra(EXTRA[e.code])) eat();
}
function onup(e) { if (held?.from === 'k' && ARROW[e.code] === held.dir) { held = null; slide(); } if (OK.has(e.code)) okUp('k'); }
if (root) {
  addEventListener('keydown', onkey); addEventListener('keyup', onup); addEventListener('blur', () => { held = null; okT = -1; });
  addEventListener('pointerdown', () => { markNav(false); if (node) { node.onblur?.(); node = null; paint(); } }, true);
}

// 右摇杆连滚时，焦点快出画面就顺到同列看得见的按钮。底下吸住的“好了”不随内容滚。
function roll(by) {
  const c = cur(), p = scroller(c?.nodeType ? c : list().find((n) => n.nodeType)); if (!p) return;
  const was = p.scrollTop; p.scrollTop += by; if (was === p.scrollTop || !c?.nodeType) return;
  const f = p.querySelector(':scope > .modal-btns'), stick = f && getComputedStyle(f).position === 'sticky'; if (stick && f.contains(c)) return;
  const a = rectOf(c), b = rectOf(p), low = stick ? rectOf(f).t : b.b; if (a.t >= b.t && a.b <= low) return;
  let next, best = Infinity;
  for (const n of list()) if (n.nodeType && p.contains(n)) {
    const r = rectOf(n); if (r.t < b.t || r.b > low || !r.h) continue;
    const d = Math.hypot(r.x - a.x, r.y - a.y); if (d < best) { best = d; next = n; }
  }
  if (next) set(next, false); else if (stick) set(f.querySelector('button:not([disabled])'), false); else p.scrollTop = was;
}

/** 手柄：十字键和左摇杆走格子，A 确定 B 返回 LB/RB 换页签 右摇杆滚动 */
function pads(P, dt) {
  let dir = P.now[STD.UP] ? 'up' : P.now[STD.DOWN] ? 'down' : P.now[STD.LEFT] ? 'left' : P.now[STD.RIGHT] ? 'right' : null; const ax = Math.abs(P.x), ay = Math.abs(P.y), m = Math.max(ax, ay);
  if (!dir) { if (m < NAV.rearm) armed = true; else if (m > NAV.push || !armed) { dir = ax > ay ? (P.x > 0 ? 'right' : 'left') : P.y > 0 ? 'up' : 'down'; armed = false; } }
  if (dir) { markNav(true); if (held?.from !== 'p' || held.dir !== dir) { held = { dir, t: 0, from: 'p' }; move(dir); } } else if (held?.from === 'p') { held = null; slide(); }
  if (P.hit(STD.A)) { markNav(true); okDown('p'); } else if (P.up(STD.A)) okUp('p');
  if (P.hit(STD.B)) back(); else if (P.hit(STD.LB)) turn(-1); else if (P.hit(STD.RB)) turn(1); else if (P.hit(STD.X)) extra('X'); else if (P.hit(STD.Y)) extra('Y'); else if (P.hit(STD.VIEW)) extra('VIEW'); else if (P.hit(STD.MENU)) extra('MENU');
  if (P.ly) roll(-P.ly * NAV.scroll * dt);
}
/** 由 input.update 叫；main 随后再叫的那一次不重复算 */
export function step(dt) { ran = true; run(dt); }
export function update(dt) { if (ran) { ran = false; return; } run(dt); }
function run(dt) {
  if (!mine()) { held = null; okT = -1; seen = null; if (ring && !ring.hidden) ring.hidden = true; return; }
  const I = host.input, P = I?.pad, s = top();
  if (s !== seen) { seen = s; held = null; if (node && !list(s).some((n) => same(n, node))) { node.onblur?.(); node = null; } }
  if (P?.on && I.device === 'pad') { markNav(true); if (!locked && !cur()) land(); pads(P, dt); } else if (held?.from === 'p') { held = null; slide(); }
  if (held) { held.t += dt; if (held.t > NAV.wait) { held.t -= NAV.every; move(held.dir); } }
  if (okT >= 0 && (okT += dt) > NAV.skip) { okT = -1; locked?.skip?.(true); }
  if (node && ++tick % 12 === 0) { const n = (s.nodes?.() || []).find((x) => same(x, node)); if (!n) { node.onblur?.(); node = null; } }
  if (!locked && I && I.device !== 'touch' && (nav || I.device === 'pad') && top() === s && !cur()) land();              // 用手柄、键盘的人永远看得见自己停在哪；鼠标和手指不抢焦点
  paint();
}
/** 虚拟节点没有自己的元素，全体共用一个环，每帧跟着 rect() 走 */
function paint() {
  if (!root) return; if (!node || !nav && host.input?.device !== 'pad') { if (ring && !ring.hidden) ring.hidden = true; return; }
  if (!ring) { ring = h('div.focus-ring', { hidden: true, 'aria-live': 'polite' }, h('span')); (host.ui?.root || document.body).append(ring); }
  const r = node.rect(), k = node.label || ''; if (!r) { ring.hidden = true; return; } if (ring._k !== k) ring.firstChild.textContent = ring._k = k;
  ring.hidden = false; Object.assign(ring.style, { transform: `translate(${r.left.toFixed(1)}px,${r.top.toFixed(1)}px)`, width: r.width.toFixed(1) + 'px', height: r.height.toFixed(1) + 'px' });
}
/** 只给 input.js、ui.js 和 main 用：告诉焦点去哪看设备、弹窗，走动时响什么 */
export const bind = (o) => { Object.assign(host, o); };
export const focus = { scope, set, cur, lock, update, step, move, press, back, tab, pick, list, top, takes, bind, host };

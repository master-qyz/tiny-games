// 街上的主界面：左上现金和小票角，右上路牌、设置、全屏，左下底子和口袋，右下今晚；店门上挂的工地牌；演出时的“点一下跳过”、抛键、点灯的大按钮。
// 位置和字全在这里，什么时候露哪些由外层的 data-mode / data-page 定（见 street.css）。人的头上永远没有标记。
import * as THREE from 'three';
import { clamp, h, fill, money } from '../../core/util.js';
import { L } from '../../i18n.js';
import { key } from '../../core/keys.js';
import { icon } from '../../ui/icons.js';
import { pic } from '../../ui/kit/panel.js';
import { fullButton } from '../../ui/fullscreen.js';
import { Roll, kick } from '../../ui/widgets.js';
import { SHOPS, PLAZA } from '../../data/street.js';
import { SCHOOLS } from '../../data/kit.js';
import { boxOf } from '../../core/screen.js';
import { cells, fix, kitName, signs, used } from '../../game/kit.js';
import { offers } from '../../game/street.js';
import { shapeOf } from './parts.js';

const HAMMER = '<svg viewBox="0 0 32 32"><path d="M5 9c4-5 11-6 16-3l5 4-3 4-4-2-2 2-5-4-3 3z"/><path class="b" d="m13 14 4 3.500L7.500 29 4 26z"/></svg>', POLES = '<svg viewBox="0 0 32 32"><path class="s" d="M7 3v27M25 3v27M4 9h24M4 19h24M7 19l18-10M7 29l18-10" stroke-width="2.600"/></svg>', V = new THREE.Vector3(), P = {};

export function mountHud(S) {
  const { state, input } = S, btn = (cls, o, ...kids) => h('button' + cls, { type: 'button', ...o }, kids);
  const cashNum = h('b.num'), cash = btn('.sh-cash', { 'data-focus': 'cash', 'aria-label': L('现金', 'Cash'), onclick: () => last() }, icon('cash'), cashNum), roll = new Roll(cashNum, state.d.cash, { rate: 5 }), sum = btn('.sh-last', { 'data-focus': 'last', hidden: true, onclick: () => S.open('ticket') });
  const corner = btn('.sh-corner', { 'data-focus': 'corner', hidden: true, 'aria-label': L('上一单的小票', 'Last job receipt'), onclick: () => S.open('ticket') }, h('i'), h('i'), h('i'), h('b', '$'));
  const top = h('div.sh-top', btn('.sh-ib', { 'data-focus': 'sign', 'aria-label': L('路牌：老物件', 'Signpost: Keepsakes'), onclick: () => S.open('relics') }, icon('route')), fullButton(S.ctx, '.sh-ib'), btn('.sh-ib', { 'data-focus': 'gear', 'aria-label': L('设置', 'Settings'), onclick: () => S.settings() }, icon('gear')));
  const base = btn('.sh-b.sh-base', { 'data-focus': 'base', onclick: () => S.open('base') }, icon('backpack'), h('span', h('b', L('底子', 'Basics')), h('small')), h('em.only-pad', key('x')));
  const kit = btn('.sh-b.sh-kit', { 'data-focus': 'kit', onclick: () => S.open('kit') });
  const nightT = h('b'), nightS = h('small'), night = btn('.btn.sh-night', { 'data-focus': 'night', 'data-focus-pass': '', 'data-go': '', onclick: () => S.night() }, nightT, nightS);
  const pins = h('div.sh-pins'), edges = ['l', 'r'].map((s) => btn('.sh-edge.' + s, { tabindex: -1, hidden: true, 'aria-label': L('那边还能修', 'More to fix that way'), onclick: () => S.slide(s === 'l' ? -1 : 1) }, icon('arrow'), h('b.num')));
  const skip = h('div.sh-skip', { 'aria-hidden': 'true' }, h('span.only-touch', L('点一下跳过', 'Tap to skip')), h('span.only-kbm', L('点一下跳过，按住全跳', 'Click to skip. Hold to skip all')), h('span.only-pad', key('a'), L('跳过，按住全跳', 'Skip. Hold to skip all')));
  const pow = h('i.sh-pow'), throwB = btn('.sh-throw', { 'data-focus': 'throw', 'data-focus-pass': '', hidden: true }, pow, h('span.sh-ti', icon('toss')), h('b')), lamp = h('div.sh-lamp', { hidden: true });
  const el = h('div.sh', pins, edges, cash, sum, corner, top, base, kit, night, skip, throwB, lamp); S.el.append(el);
  const pinOf = new Map(); let list = [], building = [], seen = '', offs = [], walls = [], safe = [0, 0], sized = '';

  // ---------- 抛键：按住蓄力，松手出去 ----------
  const press = (on) => { if (throwB.hidden) return; throwB.classList.toggle('on', on); on ? S.runner.press() : S.runner.release(); };
  throwB.addEventListener('pointerdown', (e) => { e.preventDefault(); try { throwB.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } press(true); }); for (const n of ['pointerup', 'pointercancel']) throwB.addEventListener(n, () => press(false));

  /** 现金点一下：弹一行“上一单 +12,300”，再点打开上次的小票 */
  function last() { const s = S.snap; if (!s) return; if (!sum.hidden) { sum.hidden = true; S.open('ticket'); return; } fill(sum, L('上一单', 'Last Job'), h('b.num', '+' + money(s.total || 0))); sum.hidden = false; clearTimeout(last.t); last.t = setTimeout(() => { sum.hidden = true; }, 3200); }

  /** 存档变了：能修哪些、口袋里带着什么、今晚几张单子 */
  function refresh() {
    const { d } = state; roll.set(d.cash); const k = fix(d, d.kit.sets[d.kit.cur]), lit = signs(k), ids = [...k.items, ...k.crew, k.seat], free = cells(d) - used(k), runs = d.stat.runs, n = (d.night.cards || []).length;
    fill(kit, h('span.sh-ks', { style: { '--hue': lit[0] ? SCHOOLS[lit[0]].hue : 'transparent' } }), h('span.sh-kn', h('b', L('口袋', 'Pockets')), h('small', kitName(d))), h('span.sh-ki', ids.slice(0, 5).map((id) => pic(id)), Array.from({ length: Math.min(free, Math.max(0, 5 - ids.length)) }, () => h('i'))), h('em.only-pad', key('y'))); kit.setAttribute('aria-label', L(`口袋：${kitName(d)}`, `Pockets: ${kitName(d)}`));
    kit.hidden = !runs; base.hidden = !runs; base.querySelector('small').textContent = L('猫和车', 'Cat & Van');
    nightT.textContent = runs ? L('今晚', 'Tonight') : L('出发', 'Go'); nightS.textContent = !runs ? '' : n > 1 ? L('两张单子等着', 'Two jobs waiting') : L('一张单子等着', 'One job waiting'); nightS.hidden = !runs;
    corner.hidden = !S.snap || S.page === 'ticket' || S.mode === 'home'; list = offers(d); building = d.street.build.slice(); pinup();
  }
  /** 工地牌：付得起 = 亮木牌加锤子；差钱 = 灰一点；两处都占着 = 只有正盖着的那两处挂脚手架。广场的牌子只在布告栏挂一块 */
  function pinup() {
    const full = building.length > 0 && list.every((o) => o.state === 'queue' || o.state === 'here'), want = [], at = new Map();
    for (const b of building) want.push({ id: b.id, state: 'here', kind: b.k }); if (!full) { for (const o of list) if (o.kind === 'shop' && o.state !== 'here') want.push({ id: o.id, state: o.state, kind: 'shop' }); const plaza = list.filter((o) => o.kind === 'plaza' && o.state !== 'here'); if (plaza.length) want.push({ id: 'board', kind: 'board', state: plaza.some((o) => o.state === 'can') ? 'can' : 'poor', n: plaza.length }); }
    const sig = JSON.stringify(want); offs = want; if (sig === seen) return; seen = sig; pinOf.clear();
    fill(pins, want.map((w) => { const name = w.kind === 'board' ? L('布告栏', 'Notice Board') : (SHOPS[w.id] || PLAZA[w.id]).name, say = { here: L('正在盖', 'Under construction'), can: L('可以动工', 'ready to build'), poor: L('钱还不够', 'not enough cash'), queue: '' }[w.state]; const b = btn('.sh-pin.' + w.state, { tabindex: -1, 'data-pin': w.id, 'aria-label': `${name}, ${say}`, onclick: () => S.go(w.kind === 'board' ? 'board' : w.id) }, h('span', { html: w.state === 'here' ? POLES : HAMMER }), w.n > 1 ? h('b.num', String(w.n)) : null); pinOf.set(w.id, b); at.set(w.id, b); return b; }));
  }
  /** 牌子不许盖住现金、口袋这些按钮，也不许互相叠：量一次按钮各占哪块，牌子碰上了就让开 */
  function measure() { const R = S.engine.w / Math.max(1, boxOf(el).width), probe = h('i', { style: { position: 'absolute', left: 'var(--sl)', right: 'var(--sr)', top: 0 } }); el.append(probe); const q = boxOf(probe); safe = [q.left * R, S.engine.w - q.right * R]; probe.remove(); walls = [cash, corner, top, base, kit, night].filter((e) => !e.hidden).map((e) => { const b = boxOf(e); return { l: b.left * R - 8, t: b.top * R - 8, r: b.right * R + 8, b: b.bottom * R + 8 }; }).filter((b) => b.r - b.l > 20); }
  /** 给一块牌子找地方：碰上按钮往屏幕中间让，碰上别的牌子往旁边挪 */
  function place(x, y, put, H) {
    for (let i = 0; i < 6; i++) { const w = walls.find((b) => x + 22 > b.l && x - 22 < b.r && y > b.t && y - 44 < b.b); if (w) { y = (w.t + w.b) / 2 < H / 2 ? w.b + 44 : w.t; continue; } const o = put.find((q) => Math.abs(q.x - x) < 52 && Math.abs(q.y - y) < 52); if (!o) break; const dx = 52 - Math.abs(o.x - x), dy = 52 - Math.abs(o.y - y); if (dx <= dy) x += x < o.x ? -dx : dx; else y += y < o.y ? -dy : dy; } const p = { x, y }; put.push(p); return p;
  }
  /** 每帧：牌子跟着店门走；屏幕外的在两边收成一个小箭头 */
  function update(dt) {
    roll.update(dt); const show = S.mode === 'free' && !S.page, W = S.engine.w, H = S.engine.h; pins.hidden = !show; if (!show) { for (const e of edges) e.hidden = true; return; } let l = 0, r = 0; const put = [], sig = W + '|' + H + '|' + (corner.hidden ? 0 : 1) + kitName(state.d); if (sig !== sized) { sized = sig; measure(); }
    for (const w of offs) { const b = pinOf.get(w.id); if (!b) continue; S.town.anchor(w.id, V); const p = S.engine.project(V, S.camera, P), x = p.x, y = p.y, out = p.z > 1 || x < -6 || x > W + 6 || y < 40 || y > H; b.hidden = out; if (out) { if (w.state === 'can') x < W / 2 ? l++ : r++; continue; } const q = place(clamp(x, 26 + safe[0], W - 26 - safe[1]), y, put, H); b.style.transform = `translate(${(clamp(q.x, 26 + safe[0], W - 26 - safe[1]) - 22).toFixed(1)}px,${(q.y - 44).toFixed(1)}px)`; }
    if (shapeOf(W, H) !== 'tall') l = r = 0; [l, r].forEach((n, i) => { edges[i].hidden = !n; edges[i].lastChild.textContent = n > 1 ? n : ''; });
  }

  // ---------- 演出要的 ----------
  return {
    el, refresh, update, roll, night, press,
    ready(on = true) { night.disabled = !on; },
    /** 抛键露出来：字写在按钮底下 */
    throwKey(on, text = '') { throwB.hidden = !on; throwB.lastChild.textContent = text; throwB.classList.remove('on', 'lock'); pow.style.setProperty('--p', 0); el.classList.toggle('throwing', on); if (on) S.focusTo(throwB); },
    power(k, lock) { pow.style.setProperty('--p', clamp(k, 0, 1).toFixed(3)); throwB.classList.toggle('lock', !!lock); },
    /** 第一晚：把灯点上。点了才兑现 */
    lamp(owe, cost) { return new Promise((ok) => { const b = btn('.btn.gold', { 'data-focus': 'lamp', 'data-focus-pass': '', 'data-lamp': '', onclick: () => { lamp.hidden = true; lamp.replaceChildren(); S.audio.play('buy'); ok(true); } }, owe > 0 ? L('先点上，算我的', "Light it up. It's on me") : h('span', L('把灯点上', 'Light it up'), ' · ', h('span.num', money(cost)))); fill(lamp, owe > 0 ? h('p', L('王婶：钱不够？下一单再说。', 'Auntie Wang: Short on cash? Pay me after the next job.')) : null, b); lamp.hidden = false; S.focusTo(b); }); },
    lampOff() { lamp.hidden = true; lamp.replaceChildren(); },
    /** 口袋第一次出现：从下面冒上来 */
    showKit() { refresh(); kick(kit, 'pop'); kick(base, 'pop'); },
    kick: (n) => kick({ cash, kit, base, night, corner }[n], 'pop'),
    dispose() { clearTimeout(last.t); el.remove(); },
  };
}

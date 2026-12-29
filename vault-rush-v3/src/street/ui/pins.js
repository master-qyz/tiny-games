// 店门上的价牌：店名、修到第几级、价钱。买得起是金的；买不起是灰的，写还差多少；正在盖的挂脚手架。
// 同屏最多四块，叠在一起的、排不上的收成小点，点了也一样去那家。人的头上永远没有标记。
import * as THREE from 'three';
import { fill, h, money } from '../../core/util.js';
import { L } from '../../i18n.js';
import { icon } from '../../ui/icons.js';
import { PLAZA, SHOPS } from '../../data/street.js';
import { offers } from '../../game/street.js';

const MAX = 4, GAP = 8, NUDGE = [[0, 0], [0, -30], [0, 30], [-34, 0], [34, 0]], P = {}; // 小点压着别的牌子时往旁边挪一挪，挪不开就不露
const hit = (a, q) => a.l < q.r + GAP && a.r > q.l - GAP && a.t < q.b + GAP && a.b > q.t - GAP;
function hits(a, list) { for (const q of list) if (hit(a, q)) return true; return false; }
function fits(q, x, y, i, R, put) {
  x += NUDGE[i][0]; y += NUDGE[i][1]; q.l = x - 22; q.r = x + 22; q.t = y - 34; q.b = y + 10;
  return q.l >= R.x + 4 && q.r <= R.x + R.w - 4 && q.t >= R.y + 4 && q.b <= R.y + R.h - 4 && !hits(q, put);
}
/** 压着收面板的把手了：往里让一让，让到出界就算了（那就收成小点） */
function aside(a, k, R) { if (!hit(a, k)) return; const w = a.r - a.l, l = k.l + k.r < R.x * 2 + R.w ? k.r + GAP + .5 : k.l - GAP - .5 - w; if (l < R.x + 4 || l + w > R.x + R.w - 4) return; a.l = l; a.r = l + w; }
export function mountPins(S) {
  const el = h('div.signs', { hidden: true }), all = new Map(), put = [], R = {}, K = { l: 0, t: 0, r: 0, b: 0 }; let list = [], sig = '', edge = 0, look = 0; // edge：右边让出刘海；K：收面板的把手占着哪块，它会滑动，隔几帧重看一次
  function make(o) {
    const name = (SHOPS[o.id] || PLAZA[o.id]).name, { d } = S.state, up = (d.street.shops[o.id] || 0) > 0, lack = o.cost - d.cash;
    const top = h('b', name), low = o.state === 'here' ? h('span', L('正在盖', 'Under way')) : h('span', up ? L(`升到 ${o.to} 级`, `To Lv. ${o.to}`) : L('开张', 'Open'), h('b.num', money(o.cost))), need = o.state === 'poor' ? h('small', L(`还差 ${money(lack)}`, `${money(lack)} short`)) : null;
    const b = h('button.sign.' + o.state, { type: 'button', tabindex: -1, 'data-pin': o.id, 'aria-label': `${name}, ${o.state === 'here' ? L('正在盖，下一单回来开张', 'Opens after your next job') : money(o.cost)}`, onclick: () => S.go(o.id) }, h('span.sign-in', top, low, need), h('i.sign-dot', o.state === 'can' ? icon('up') : null)); return { o, b, at: S.town.anchor(o.id, new THREE.Vector3()), box: {}, w: 0, h: 0, dot: null, nudge: 0 };
  }
  /** 量每块牌子多大。先全露出来再量：藏着的量出来是 0，会压到别的牌子上 */
  function size() { edge = S.hud?.edge?.() || 0; for (const s of all.values()) { s.b.hidden = false; s.b.classList.remove('dot'); s.w = s.b.offsetWidth; s.h = s.b.offsetHeight; s.b.classList.toggle('dot', !!s.dot); } }
  const again = () => { el.dataset.new = '1'; }; document.fonts?.addEventListener?.('loadingdone', again); // 字体晚到，牌子会变宽，重量一遍
  return {
    el, get list() { return list; }, size: again, // 藏着的时候量出来是 0，记一笔，等露出来那一帧再量
    /** 存档变了：哪几家挂牌子、写什么 */
    sync() {
      const { d } = S.state, build = d.street.build.map((b) => ({ id: b.id, kind: b.k, state: 'here', cost: 0, to: b.to })), sale = offers(d).filter((o) => o.kind === 'shop' && o.state !== 'here' && o.state !== 'queue'); list = [...sale.filter((o) => o.state === 'can').sort((a, b) => a.cost - b.cost), ...build, ...sale.filter((o) => o.state !== 'can').sort((a, b) => a.cost - b.cost)];
      const k = JSON.stringify([list, d.cash]); if (k === sig) return; sig = k; all.clear(); fill(el, list.map((o) => { const s = make(o); all.set(o.id, s); return s.b; })); el.dataset.new = '1';
    },
    /** 每帧：牌子跟着店门走 */
    update() {
      const page = S.page, show = S.mode === 'free' && !S.indoor && (!page || page === 'street'); if (el.hidden === show) el.hidden = !show; if (!show || !list.length) return; if (el.dataset.new) { delete el.dataset.new; size(); } if (--look <= 0) { look = 12; S.hud.grip(K); }
      const F = S.free; R.x = F?.x ?? 0; R.y = F?.y ?? 0; R.w = (F?.w ?? S.engine.w) - edge; R.h = F?.h ?? S.engine.h; put.length = 0; put.push(K); const near = !S.cam.over && page === 'street' ? S.hud.item : null; let n = 0;
      for (const o of list) {
        const s = all.get(o.id), p = S.engine.project(s.at, S.camera, P), x = p.x, y = p.y, out = p.z > 1 || x < R.x + 8 || x > R.x + R.w - 8 || y < R.y + 6 || y > R.y + R.h - 6 || (near && near !== o.id); if (out) { if (!s.b.hidden) s.b.hidden = true; continue; }
        const cx = Math.max(R.x + s.w / 2 + 6, Math.min(R.x + R.w - s.w / 2 - 6, x)), top = Math.max(R.y + 8, y - s.h - 10), a = s.box; a.l = cx - s.w / 2; a.r = cx + s.w / 2; a.t = top; a.b = top + s.h; aside(a, K, R); const dot = n >= MAX || s.w > R.w - 8 || hits(a, put); let gone = false;
        if (!dot) n++; else if (!fits(a, x, y, s.nudge, R, put)) { gone = true; for (let i = 0; i < NUDGE.length; i++) if (fits(a, x, y, i, R, put)) { s.nudge = i; gone = false; break; } }
        if (s.b.hidden !== gone) s.b.hidden = gone; if (gone) continue; put.push(a); if (dot !== s.dot) { s.dot = dot; s.b.classList.toggle('dot', dot); }
        // 镜头轻微晃动时，同一个十分之一像素只写一次。
        const l = a.l.toFixed(1), t = a.t.toFixed(1); if (l !== s.l || t !== s.t) { s.l = l; s.t = t; s.b.style.transform = `translate(${l}px,${t}px)`; }
        if (!dot) { const ax = (x - a.l).toFixed(1); if (s.ax !== ax) { s.ax = ax; s.b.style.setProperty('--ax', ax + 'px'); } }
      }
    },
    dispose() { document.fonts?.removeEventListener?.('loadingdone', again); el.remove(); all.clear(); },
  };
}

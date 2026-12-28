// 老街的手：手指和鼠标（拖街、点东西、两指和滚轮缩放）、手柄右摇杆、给方向键用的虚拟节点。scene.js 进街时 bind，离开时一起注销。
import * as THREE from 'three';
import { clamp, h } from '../core/util.js';
import { focus } from '../core/focus.js';
import { pointOf } from '../core/screen.js';
import { STD } from '../core/pad.js';
import { PLAZA, SHOPS, SHOP_IDS } from '../data/street.js';
import { STREET } from '../data/tune/street.js';
import { SHOP_AT } from '../data/town.js';
import { L } from '../i18n.js';

const OK = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyE', 'KeyJ']), V = new THREE.Vector3(), P = {};

export function bind(S) {
  const { engine, input, runner } = S, cv = engine.canvas, ptr = new Map(), keys = new Set(), off = []; let pinch = 0, last = 0, showing = false;
  const on = (t, n, f, o) => { t.addEventListener(n, f, o); off.push(() => t.removeEventListener(n, f, o)); };
  S.keys = () => keys.size > 0 || !!(input.pad?.on && input.pad.now[STD.A]);
  on(window, 'keydown', (e) => { if (OK.has(e.code)) keys.add(e.code); }, true); on(window, 'keyup', (e) => keys.delete(e.code), true); on(window, 'blur', () => { keys.clear(); ptr.clear(); if (showing) { showing = false; S.hud?.press(false); } });

  // ---------- 手指、鼠标 ----------
  const span = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  on(cv, 'pointerdown', (e) => {
    if (e.button) return; const p = pointOf(e); try { cv.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } if (e.isPrimary) ptr.clear(); ptr.set(e.pointerId, { ...p, x0: p.x, y0: p.y, far: false, at: performance.now() }); last = performance.now();
    if (runner.busy) { showing = true; runner.press(); return; } if (ptr.size === 2) { pinch = span(); for (const q of ptr.values()) q.far = true; }
  });
  on(cv, 'pointermove', (e) => {
    const q = ptr.get(e.pointerId); if (!q) return; const p = pointOf(e), dx = p.x - q.x, dy = p.y - q.y; q.x = p.x; q.y = p.y; if (!q.far && Math.hypot(p.x - q.x0, p.y - q.y0) > STREET.tap) { q.far = true; } if (showing || !q.far || S.mode !== 'free' || (S.page && !S.pane?.pan)) return;
    if (ptr.size === 2) { const n = span(); if (pinch > 0 && n > 0) S.cam.zoom(n / pinch); pinch = n; return; } const t = performance.now(); S.cam.drag(dx, dy, Math.max(.001, (t - last) / 1000)); last = t;
  });
  const up = (e) => {
    const q = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (showing) { if (!ptr.size) { showing = false; runner.release(); } return; } if (!q) return; if (!ptr.size) S.cam.release(); if (e.type === 'pointerup' && !q.far && S.mode === 'free') tap(q.x, q.y);
  };
  for (const n of ['pointerup', 'pointercancel']) on(cv, n, up); on(cv, 'wheel', (e) => { if (S.mode !== 'free' || S.page) return; S.cam.zoom(Math.exp(-clamp(e.deltaY, -160, 160) * .0016)); }, { passive: true });
  /** 点了街上一下：开着面板时点空处 = 关面板 */
  function tap(x, y) {
    if (S.page) { if (!S.pane?.pan) S.close(); return; } const hit = S.town.pick(S.cam.ray(x, y)); if (!hit) return; S.last = hit; if (hit.type === 'folk') { S.audio.play('click', { vol: .5 }); S.talk.tap(hit.id); return; } S.go(hit.id);
  }

  // ---------- 方向键、手柄 ----------
  /** 八家店的页签：LB / RB、Tab 换店用。只给焦点看，不画出来 */
  const tabs = SHOP_IDS.slice().sort((a, b) => SHOP_AT[a].at[0] - SHOP_AT[b].at[0] || SHOP_AT[a].at[1] - SHOP_AT[b].at[1]).map((id) => h('button.st-tab', { type: 'button', tabindex: -1, 'aria-label': SHOPS[id].name, onclick: () => { for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.id === id)); focus.set(nodeOf(id)); }, 'data-id': id })); const tray = h('div.st-tabs', tabs); S.el.append(tray); off.push(() => tray.remove());
  const NAME = { van: L('面包车', 'The Van'), sign: L('路牌', 'Signpost'), board: L('布告栏', 'Notice Board'), cat: L('金猫的位置', "The Cat's Plinth") }, nodes = new Map();
  /** 一样东西 → 虚拟节点。画面外的把框贴在屏幕边上，走过去镜头就跟着挪 */
  function nodeOf(id, folk = null) {
    let n = nodes.get(id); if (!n) nodes.set(id, n = { id, onpress: () => (n.folk ? S.talk.tap(id) : S.go(id)), onfocus: () => { const s = n.folk ? S.folk.find(id) : S.town.spot(id); if (s && S.mode === 'free' && !S.page) S.cam.peek(s.x, s.z); } });
    n.folk = !!folk; n.label = folk?.name || (SHOPS[id] || PLAZA[id])?.name || NAME[id] || ''; n.rect = () => { const f = n.folk && S.folk.find(id); if (f) V.set(f.x, f.y + f.tall * .6, f.z); else S.town.anchor(id, V); engine.project(V, S.camera, P); const back = P.z > 1, x = clamp(back ? engine.w - P.x : P.x, 40, engine.w - 40), y = clamp(P.y, 40, engine.h - 40); return { left: x - 32, top: y - 32, width: 64, height: 64 }; }; return n;
  }
  let seen = []; const list = () => {
    if (S.mode !== 'free' || S.page) return []; const { town, folk } = S, W = engine.w, H = engine.h, out = [...SHOP_IDS, 'van', 'board', 'sign', 'cat'].map((id) => nodeOf(id)); for (const c of town.chunks.values()) if (c.kind === 'plaza' && c.group.visible && PLAZA[c.plaza]) out.push(nodeOf(c.plaza));
    if (S.cam.tw) return out.concat(seen.filter((n) => S.folk.find(n.id))); /* 镜头正在挪：人还按刚才那几个算，不然走着走着就没了 */ const men = folk.nodes().map((q) => { engine.project(V.set(q.x, q.y, q.z), S.camera, P); return { q, d: Math.hypot(P.x - W / 2, P.y - H / 2), out: P.z > 1 || P.x < 30 || P.x > W - 30 || P.y < 50 || P.y > H - 90 }; }).filter((x) => !x.out && x.q.id !== 'player').sort((a, b) => a.d - b.d).slice(0, STREET.nodesMax); seen = men.map(({ q }) => nodeOf(q.id, q)); return out.concat(seen);
  };
  S.nodes = list; off.push(focus.scope(S.el, { start: () => S.mode === 'title' ? S.el.querySelector('[data-start]') : S.hud?.night, nodes: list, tabs: () => (S.mode === 'free' && !S.page ? tabs : []), keys: { X: () => S.mode === 'free' && S.state.d.stat.runs && S.open('base'), Y: () => S.mode === 'free' && S.state.d.stat.runs && S.open('kit'), VIEW: () => S.mode === 'free' && S.open('relics') } }));
  /** 每帧：右摇杆拖街，按下去放大一半；抛键那一段空格、E、手柄 A / X 都是抛 */
  let hold = false; S.poll = (dt) => {
    if (S.mode === 'free' && !S.page && input.device === 'pad' && input.pad?.on) { const v = STREET.panKey; S.cam.nudge(input.look.x * v, -input.look.y * v, dt); if (input.pad.hit(STD.RS)) S.cam.zoom(S.cam.pan.zoom > 1.2 ? .01 : 1.5); }
    if (runner.live && runner.id === 'gift') { const d = S.keys(); if (d !== hold && !showing) { hold = d; S.hud.press(d); } } else hold = false;
  };
  return () => { for (const f of off.splice(0)) f(); S.keys = S.poll = null; S.nodes = () => []; };
}

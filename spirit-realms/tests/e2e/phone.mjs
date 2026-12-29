/** 手机玩家：真实的多点触控事件（CDP），按键、摇杆、拖动视角都像拇指那样按下、挪动、抬起。共用部分见 lib.mjs。 */
import { open, Player, sleep } from './lib.mjs';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** 常见机型的安全区：刘海与底部横条 */
export const NOTCH = { land: { top: 0, left: 47, right: 47, bottom: 21 }, tall: { top: 47, left: 0, right: 0, bottom: 34 } };

export class Phone extends Player {
  pts = new Map();
  async init(inset) { this.cdp = await this.ctx.newCDPSession(this.p); if (inset) await this.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: inset }); return this; }
  // ── 手指 ──
  send(type, l) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 8, radiusY: 8, force: 0.6 })) }); }
  async press(id, x, y) { await this.lift(id); this.pts.set(id, [x, y]); await this.send('touchStart', [...this.pts]); }
  async drag(id, x, y, n = 1) { const [a, b] = this.pts.get(id); for (let i = 1; i <= n; i++) { this.pts.set(id, [a + (x - a) * i / n, b + (y - b) * i / n]); await this.send('touchMove', [...this.pts]); if (n > 1) await sleep(16); } }
  /** 抬起一指，其余仍按着：touchEnd 里只列抬起的那根 */
  async lift(id) { const p = this.pts.get(id); if (!p) return; this.pts.delete(id); await this.send('touchEnd', [[id, p]]); }
  async lay() { for (const id of [...this.pts.keys()]) await this.lift(id); }
  /** 手指不等画面回话：按下后照点数抬起。等回话再抬，画面慢时轻点会拖成长按 */
  async tapAt(x, y, ms = 60, id = 5) { await this.lift(id); this.pts.set(id, [x, y]); const down = this.send('touchStart', [...this.pts]); await sleep(ms); await Promise.all([down, this.lift(id)]); }
  /** 元素中心点；被别的东西挡住、在屏幕外时抛错——手指点不到就是点不到 */
  async spot(sel, text, o = {}) {
    let l = this.p.locator(sel); if (text) l = l.filter({ hasText: text }); l = l.nth(o.nth ?? 0); await l.waitFor({ timeout: o.ms ?? 6000 }); if (!o.still) for (let i = 0; i < 3; i++) { await l.evaluate(e => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (!t || !(e === t || e.contains(t))) e.scrollIntoView({ block: 'center', inline: 'center' }); }); await sleep(80); }   // 名册条目滚进来才定高，多对一次
    const r = await l.evaluate(e => { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return { x, y, w: b.width, h: b.height, by: !t ? '屏幕外' : e === t || e.contains(t) || t.contains(e) ? '' : (t.className || t.tagName) + '' }; });
    if (r.by) throw new Error(`点不到「${text ?? sel}」：被 ${r.by} 挡住`); return r;
  }
  async tap(sel, text, o = {}) { const r = await this.spot(sel, text, o); await this.tapAt(r.x, r.y, o.hold ?? 60); await sleep(o.after ?? 250); return r; }
  // ── 摇杆与视角 ──
  async stick(x, y) { const v = this.p.viewportSize(); if (!this.pts.has(1)) { const b = await this.ev(() => { const r = document.querySelector('.tl-base').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2]; }); this.base = b; await this.press(1, b[0], b[1]); } const [a, b, R] = this.base; await this.drag(1, Math.max(2, a + x * R), Math.min(v.height - 2, b - y * R)); }
  /** 设置成八格时直接点格子；默认的随手键没有格子，等同从行囊里拿起、放下（随手键本身另有章节去点） */
  async hotSlot(i) { if (await this.ev(i => { const a = window.__app, s = a.store.hotSel; if (!a.settings.quick.value) return false; s.value = s.value === i ? -1 : i; return true; }, i)) return void await sleep(150); return this.tap(`.hb[data-slot="${i}"]`, undefined, { still: true }); }
  /** 主界面上每个触点的外框；圆键 r 为半径。入场动画先走完，免得量到半途 */
  pads() {
    return this.ev(() => { for (const a of document.getAnimations()) try { if (a.effect.getComputedTiming().endTime !== Infinity) a.finish(); } catch { /* 循环动画停不下来 */ }
      return [...document.querySelectorAll('.hud :is(.hb,.qk,.dock button,.pad .tb,.pad .node,.pad .core,.pad .ride,.pad .combo,.pad .snare,.tap button),.tl-base')].filter(e => e.checkVisibility() && getComputedStyle(e).visibility !== 'hidden').map(e => { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y), c = e.classList, k = c.contains('hb') ? 'hot' : c.contains('qk') ? 'quick' : e.closest('.dock') ? 'dock' : e.closest('.tap') ? 'act' : ['atk', 'jump', 'dodge', 'node', 'core', 'ride', 'combo', 'snare'].find(n => c.contains(n)) ?? 'stick'; return { k, n: e.getAttribute('aria-label') ?? (e.textContent || '摇杆'), x, y, l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, R: getComputedStyle(e).borderRadius.includes('50%') ? Math.min(b.width, b.height) / 2 : 0, hit: k === 'stick' || !!t && e.contains(t) }; }); });
  }
  async unstick() { await this.lift(1); }
  /** 右半边拖动转视角。横屏的起手处避开右下那圈幻技键，按在键上是转不动的 */
  async swipe(dx, dy, n = 5) { const v = this.p.viewportSize(), x0 = v.width * (dx > 0 ? 0.5 : v.width > v.height ? 0.64 : 0.8), y0 = v.height * 0.45; await this.press(2, x0, y0); await this.drag(2, x0 + dx, y0 + dy, n); await this.lift(2); }
  async face(x, z, y, tol = 0.07) {
    const v = this.p.viewportSize(), k = 0.0024 * 1.7 * 820 / Math.max(420, Math.min(v.width, 1100));
    for (let i = 0; i < 14; i++) { const s = await this.me(), d = wrap(Math.atan2(x - s.x, z - s.z) - s.yaw), dp = y === undefined ? 0 : Math.max(0.02, Math.min(1.1, Math.atan2(s.y + 1.5 - y, Math.hypot(x - s.x, z - s.z)))) - s.pitch; if (Math.abs(d) < tol && Math.abs(dp) < 0.08) return true; const c = Math.min(120, v.width * 0.3); await this.swipe(Math.max(-c, Math.min(c, -d / k)), Math.max(-80, Math.min(80, dp / k)), 4); await sleep(90); }
    return false;
  }
  /** 推摇杆走到某点；卡住就跳一下并侧移 */
  async walk(x, z, o = {}) {
    const r = o.r ?? 1.6, t0 = Date.now(); let best = 1e9, bt = Date.now(), side = 1, dodge = 0;
    try { while (Date.now() - t0 < (o.ms ?? 60000)) {
      const s = await this.me(); if (s.down) throw new Error('途中倒下'); const d = Math.hypot(x - s.x, z - s.z); if (d < r) return true; if (o.stop && await o.stop(s)) return true; if (d < best - 0.4) { best = d; bt = Date.now(); }
      const stuck = Date.now() - bt; if (stuck > 1500 && Date.now() > dodge) { side = -side; dodge = Date.now() + 1100 + stuck / 5; await this.hop().catch(() => 0); best = d + 0.5; }
      const a = wrap(Math.atan2(x - s.x, z - s.z) - s.yaw) + (Date.now() < dodge ? side * 1.25 : 0), k = d > 7 && o.run !== false ? 1.3 : d < 3 ? 0.55 : 0.95; await this.stick(-Math.sin(a) * k, Math.cos(a) * k); await sleep(d < 4 ? 50 : 110);
    } return false; } finally { await this.unstick(); }
  }
  /** 按住攻击键滑一下：dx 右为正、dy 下为正（布局像素，乘 --tk）。o: { before 按下后先停多久, hold 滑到头停多久, id 用哪根手指, stay 不抬手 } */
  async flick(dx, dy, o = {}) {
    const r = await this.spot('.tb.atk', undefined, { still: true }), k = await this.ev(() => +getComputedStyle(document.documentElement).getPropertyValue('--tk') || 1), id = o.id ?? 6; await this.lift(id); this.pts.set(id, [r.x, r.y]);
    /* 真手指按下后十几毫秒就有挪动，画面卡住时也照样往前滑：每步隔十六毫秒发出去，不等页面回话，最后一起等 */ const sent = [this.send('touchStart', [...this.pts])]; if (o.before) { await sent[0]; await sleep(o.before); } for (const p of [.4, .6, .8, 1]) { this.pts.set(id, [r.x + dx * k * p, r.y + dy * k * p]); sent.push(this.send('touchMove', [...this.pts])); await sleep(16); } await Promise.all(sent); if (o.hold) await sleep(o.hold); if (!o.stay) await this.lift(id); return { ...r, k };
  }
  /** 跳一下：默认是攻击键上滑，设成单独按键时点那个键 */
  async hop() { if (await this.p.locator('.tb.jump').count()) { const j = await this.spot('.tb.jump', undefined, { still: true }); await this.tapAt(j.x, j.y); } else await this.flick(0, -42, { hold: 60 }); }
  async grab() {} async up() {}
  /** 按住某个 HUD 按键一段时间，或直到条件成立 */
  async holdKey(sel, ms, until) { const r = await this.spot(sel, undefined, { still: true }); await this.press(3, r.x, r.y); const t0 = Date.now(); try { while (Date.now() - t0 < ms) { if (until && await until()) return true; await sleep(120); } return !until; } finally { await this.lift(3); } }
  hold(ms, until) { return this.holdKey('.tb.atk', ms, until); }
  async close() { for (let i = 0; i < 4 && (await this.me()).panel; i++) { await this.tap('#ui button', '关闭', { ms: 1500 }).catch(() => this.p.keyboard.press('Escape')); await sleep(250); } }
  async begin(name = '手机') { await this.tap('.title .mi', '开始游戏', { ms: 30000 }); await this.p.locator('.create .pri').waitFor({ timeout: 20000 }); if (await this.p.locator('.cr-next').isVisible()) await this.tap('.cr-next', '入世'); await this.p.getByText('踏入灵境').first().waitFor({ timeout: 20000 }); const b = this.p.locator('#ui input:not([type]), #ui input[type=text]').first(); if (await b.count()) await b.fill(name); await this.tap('#ui button', '踏入灵境'); await this.ready(); }
  /** HUD 与面板里能点的东西：尺寸、是否出屏、是否压进安全区、互相重叠 */
  audit(min = 38, inset = { top: 0, left: 0, right: 0, bottom: 0 }) {
    return this.ev(([min, q]) => {
      const W = innerWidth, H = innerHeight, l = [], out = [], top = [...document.querySelectorAll('#ui .layer')].pop(); const name = e => e.classList.contains('tl-base') ? '摇杆' : (e.getAttribute('aria-label') || e.innerText?.replace(/\s+/g, ' ').trim().slice(0, 12) || e.className) + '';
      for (const e of document.querySelectorAll('#ui button, #ui [role=button], #ui .hud .on, #ui .tb, #ui .node, #ui .core, #ui .ride, #ui .combo, #ui .hb, #ui .qk, #ui .cell, #ui select, #ui input, .tl-on .tl-k, .tl-on .tl-base')) { if (top && !top.contains(e)) continue; const s = getComputedStyle(e), b = e.getBoundingClientRect(); if (s.visibility === 'hidden' || s.pointerEvents === 'none' || !b.width || !b.height || +s.opacity < 0.05) continue; const x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); if (!t || !(e === t || e.contains(t) || t.contains(e))) { if (x > 0 && y > 0 && x < W && y < H && t && !e.closest('.scroll, .grid') && t.closest('#ui')) out.push(`遮挡 ${name(e)} ← ${(t.getAttribute('class') || t.tagName).slice(0, 30)}`); continue; } if (l.some(o => o.e.contains(e) || e.contains(o.e))) continue; l.push({ e, b, n: name(e) }); }
      for (const { e, b, n } of l) { if (b.width < min || b.height < min) out.push(`小 ${n} ${b.width.toFixed(0)}×${b.height.toFixed(0)}`); const roll = !!e.closest('.scroll, .cats'); if (b.width < W * 0.9 && (b.left < q.left - 1 || (!roll && (b.right > W - q.right + 1 || b.top < q.top - 1 || b.bottom > H - q.bottom + 1)))) out.push(`越界 ${n} ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`); }
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const pane = e => e.closest('.page-right') ? 2 : e.closest('.page-main') ? 1 : 0; if (pane(l[i].e) + pane(l[j].e) === 3) continue; /* 竖屏抽屉本来就盖住列表的下沿 */ const a = l[i].b, b = l[j].b, round = e => getComputedStyle(e).borderRadius.includes('50%'); let o = Math.min(a.right, b.right) - Math.max(a.left, b.left), v = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (round(l[i].e) && round(l[j].e)) { const d = (a.width + b.width) / 2 - Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2); o = v = d; } else if (round(l[i].e) !== round(l[j].e)) { /* 一圆一方：按圆心到方块的真实距离算，角上空着的不算叠 */ const c = round(l[i].e) ? a : b, q = c === a ? b : a, x = c.x + c.width / 2, y = c.y + c.height / 2; o = v = Math.min(o, v, c.width / 2 - Math.hypot(Math.max(0, q.left - x, x - q.right), Math.max(0, q.top - y, y - q.bottom))); } if (o > 3 && v > 3) out.push(`重叠 ${l[i].n} × ${l[j].n} ${Math.min(o, v).toFixed(0)}`); }
      return out;
    }, [min, inset]);
  }
}
/** 开一部手机；o: { w, h, name, notch=模拟刘海与横条 } */
export async function phone(b, url, o = {}) { const w = o.w ?? 844, h = o.h ?? 390, g = await open(b, url, { w, h, touch: true, cls: Phone, ...o }); return g.init(o.notch === false ? null : w > h ? NOTCH.land : NOTCH.tall); }

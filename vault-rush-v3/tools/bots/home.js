// 回家那三分钟的司机：开车、摇绞盘、逛庙会、放礼花、按签收单。只按玩家按得到的键：键盘、手柄、触屏的摇杆和大按钮、画面上的按钮。
// 在页面里跑（开发服务器）：await import('/tools/bots/home.js')，然后用 __home。剧本见 tools/story/home.mjs。
//   how  'keys' 键盘 | 'pad' 手柄（开页时要带 pad）| 'tap' 手指或鼠标按在画面上
//   go(改存档)            换上刚打完零号金库的存档，走进回家那一段
//   play({ way, max })    一路放到能随便逛。way: 'push' 能推就推、能按就按 | 'idle' 什么都不碰 | 'skip' 每段按住跳 | 'end' 暂停框里跳到最后 → { secs 几秒, segs 每段几秒, mode, bad }
//   end()                 现在街是什么样（两种走法比一比就知道终点一不一样）
const V = () => globalThis.__vr, NAP = () => new Promise((r) => setTimeout(r, 0)), S = () => V().cur, KEYS = { act: 'KeyE', up: 'KeyW', pause: 'Escape' };
const key = (t, code) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true, cancelable: true }));

class Home {
  constructor() { this.how = 'keys'; this.held = new Set(); }
  async run(secs, stop = null) { const n = Math.max(1, Math.round(secs * 30)); for (let i = 0; i < n; i++) { V().step(1 / 30); if (i % 6 === 5) await NAP(); if (stop?.()) return true; } await NAP(); return !!stop?.(); }
  get seg() { return S()?.runner?.id?.replace('home:', '') || null; }
  /** 按住 / 松开：act 动作，up 往前推 */
  hold(k, on) {
    if (this.held.has(k) === on) return; on ? this.held.add(k) : this.held.delete(k); if (this.how === 'pad') { if (k === 'up') __pad.stick('L', 0, on ? -1 : 0); else __pad.set(k === 'act' ? 'A' : 'MENU', on ? 1 : 0); return; }
    if (this.how === 'tap' && k !== 'pause') { const c = V().engine.canvas, o = { bubbles: true, cancelable: true, clientX: innerWidth * .5, clientY: innerHeight * .35, button: 0, buttons: +on, pointerId: 1, isPrimary: true, pointerType: 'mouse' }; (on ? c : globalThis).dispatchEvent(new PointerEvent(on ? 'pointerdown' : 'pointerup', o)); return; } key(on ? 'keydown' : 'keyup', KEYS[k]);
  }
  free() { for (const k of [...this.held]) this.hold(k, false); }
  async go(thin = false) { const P = await import('/tools/pages/home.js'); this.off = await P.start(thin); return this.seg; }
  async play({ way = 'push', max = 200 } = {}) {
    const out = { secs: 0, segs: {}, bad: [] }, t0 = S().t, U = S().ui; let paused = false; while (S().mode === 'home' && S().t - t0 < max) {
      const id = this.seg, x = S().runner?.now?.x, t = x?.t || 0; if (id) out.segs[id] = +t.toFixed(1); this.last = id; if (way === 'end' && id === 'drive' && t > 3 && !paused) { paused = true; this.hold('pause', true); await this.run(.1); this.hold('pause', false); await this.run(.3); const b = document.querySelectorAll('.modal-btns .btn')[2]; if (!b) { out.bad.push('没弹出暂停框'); break; } const at = S().t; await this.run(1); if (S().t !== at) out.bad.push('暂停了街还在走'); b.click(); await this.run(.5); continue; }
      if (way === 'idle' || way === 'end' || !id) { this.free(); } else if (id === 'receipt') { this.free(); const b = document.querySelector('[data-focus=homedone]'); if (b && !b.disabled) b.click(); } else if (way === 'skip') { this.hold('up', false); const can = !document.querySelector('.hm-skip')?.hidden; this.hold('act', id === 'hoist' || (can && t > .3)); } else { this.hold('up', id === 'drive' || (id === 'fair' && t > 6 && t < 14)); if (this.how === 'tap' && id === 'drive') this.hold('act', false); this.hold('act', id === 'hoist' || (id === 'fair' && t > 6 && Math.floor(t * 2) % 4 === 0)); }
      await this.run(.1); } this.free(); out.secs = +(S().t - t0).toFixed(1); await this.run(.6); out.mode = S().mode; out.page = S().page; if (U.stack.length) out.bad.push('还开着弹窗'); return out;
  }
  end() { const s = S(), d = V().state.d, v = s.town.van.root.position; return { ended: d.story.ended, ch: d.story.ch, tier: [d.street.tier, s.light.tier], cat: s.town.plinth.kind, sign: s.town.tower.left, van: [v.x, v.z].map((n) => +n.toFixed(2)), out: s.folk.people.filter((p) => p.s < .9 || p.hush > 0).length, folk: s.folk.people.length, home: s.el.dataset.home ?? null, ui: document.querySelectorAll('.hm, .ff-end').length, loose: s.street.children.map((o) => o.name).filter((n) => /hometow|festival|fireworks/.test(n)), pads: V().input.live }; }
}
globalThis.__home = new Home();
export default globalThis.__home;

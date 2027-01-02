// 街坊说话：点了才说。全街同时只有一个气泡，尾巴指着说话的人，跟着他的头走，贴着屏幕边也不出去。
// 台词在 data/folk.js；嘴和眼神在 folk.js 的 speak()。用法：talk.tap(id) 点了谁 · talk.say(id, 中, 英, 秒) 演出里说一句 → Promise · 每帧 talk.update(dt)
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, h } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { SAY, pickLine, talkCtx } from '../../data/folk.js';
import { STREET } from '../../data/tune/street.js';

const CSS = `
.say { position: absolute; left: 0; top: 0; max-width: min(240px, calc(100% - 24px)); padding: 7px 14px 9px; border-radius: 16px; background: var(--card); color: var(--ink); box-shadow: 0 0 0 2px rgba(42, 29, 26, .82), 0 6px 16px rgba(20, 10, 6, .32); font: 700 18px/1.32 var(--body); text-align: center; text-wrap: balance; pointer-events: none; visibility: hidden; will-change: transform; transform-origin: var(--tx, 50%) 100%; }
.say small { display: block; font: 700 13px/1.25 var(--body); color: var(--red-d); } .say.on { visibility: visible; }
.say i { position: absolute; left: var(--tx, 50%); bottom: -9px; width: 16px; height: 16px; margin-left: -8px; background: var(--card); border: solid rgba(42, 29, 26, .82); border-width: 0 2px 2px 0; border-radius: 0 0 4px 0; transform: rotate(45deg); clip-path: polygon(100% 0, 100% 100%, 0 100%); } .say.off i { display: none; }
@media (max-height: 420px) { .say { font-size: 16px; padding: 5px 12px 7px; } }`;
/** 有些人开口之前手里的家伙先响一下 */
const NOISE = { wang: 'potgong', bard: 'gavel', qiang: 'scissors', parrot: 'squawk', guard: 'salutehat' }, V = new THREE.Vector3();

export class Talk {
  /** host 气泡放进哪个层；camera 街上的相机；save() 现在的存档；audio 可省 */
  constructor({ folk, host, camera, save, audio = null }) { Object.assign(this, { folk, camera, save, audio }); this.name = h('small'); this.text = h('span'); this.el = h('div.say', { role: 'status', 'aria-live': 'polite' }, this.name, this.text, h('i')); this.css = h('style', CSS); host.append(this.css, this.el); this.host = host; this.prev = {}; this.who = null; this.left = 0; this.ok = null; this.k = 0; }
  /** 点了谁：说一句合时宜的，同一句不连着说。没话说的（主角）只招招手 */
  tap(id) {
    const p = this.folk.find(id); if (!p || p.gone) return null; const w = p.e.who; if (w === 'player') { p.act('wave', 1.6); return null; }
    const x = pickLine(w, talkCtx(this.save()), this.prev[id]); if (!x) return null; this.prev[id] = x[0]; if (NOISE[w]) this.audio?.play(NOISE[w]); this.say(id, x[0], x[1]); if (w === 'guard') this.folk.salute(); return x;
  }
  /** 顶栏的下沿在哪，气泡不钻到它底下 */
  _bar() { const e = globalThis.document?.querySelector?.('.topbar'); return e?.offsetHeight ? boxOf(e).bottom : 0; }
  /** 说一句，secs 秒以后收掉才兑现。前一句没说完就换掉 */
  say(id, zh, en, secs = STREET.talkSec) {
    this.hush(); const p = this.folk.speak(id, Math.min(secs, 1.5), { x: this.camera.position.x, z: this.camera.position.z }); if (!p) return Promise.resolve(false); this.folk.near(this.folk.want);
    this.name.textContent = p.named ? this.folk.nameOf(p) : ''; this.name.hidden = !p.named; this.text.textContent = L(zh, en); this.who = p; this.left = secs; this.k = 0; this.el.classList.add('on'); this.w = this.el.offsetWidth; this.h = this.el.offsetHeight; this.W = this.host.clientWidth || innerWidth; this.H = this.host.clientHeight || innerHeight; this.top = this._bar() + 6; this.place(); return new Promise((ok) => { this.ok = ok; });
  }
  /** 演出里那几句写死的。who 换成谁来说（owner 那几句给店主的 id） */
  line(key, who = null, secs) { const [id, zh, en] = SAY[key]; return this.say(who || id, zh, en, secs); }
  hush() { if (!this.who) return; this.who = null; this.el.classList.remove('on'); const ok = this.ok; this.ok = null; ok?.(true); }
  get busy() { return !!this.who; }
  update(dt) { if (!this.who) return; this.left -= dt; this.k = Math.min(1, this.k + dt / .14); if (this.left <= 0 || this.who.gone) this.hush(); else this.place(); }
  place() {
    const { W, H, w, h: hh } = this; this.folk.head(this.who, V); V.y += .14; V.project(this.camera); const x = (V.x + 1) * W / 2, y = (1 - V.y) * H / 2, off = V.z > 1 || x < -20 || x > W + 20 || y < -10 || y > H + 40, X = clamp(x - w / 2, 12, Math.max(12, W - w - 12)), low = Math.max(12, this.top || 0), Y = clamp(y - hh - 12, low, Math.max(low, H - hh - 12)), k = this.k * (2 - this.k);
    const hidden = off || Y > y - hh + 40, /* 屏幕矮，说话的人又高：往下挤一点，别钻到顶栏底下 */ tx = clamp(x - X, 20, w - 20).toFixed(1), u = X.toFixed(1), v = Y.toFixed(1), z = (.7 + .3 * k).toFixed(3);
    if (hidden !== this.hidden) { this.hidden = hidden; this.el.classList.toggle('off', hidden); } if (tx !== this.tx) { this.tx = tx; this.el.style.setProperty('--tx', tx + 'px'); }
    if (this.u !== u || this.v !== v || this.z !== z) { this.u = u; this.v = v; this.z = z; this.el.style.transform = 'translate(' + u + 'px, ' + v + 'px) scale(' + z + ')'; }
  }
  dispose() { this.hush(); this.el.remove(); this.css.remove(); }
}

// 手艺「连开」：同一面墙上连着撬开两格、一道锁都没滑手，第三格 0.3 秒后自己弹开，按完美算（里面的东西升一档），然后重新数。
// 代价：滑一次手就断；离开这面墙六米也断。铁锤砸开的、伙计撬开的不算数，也不会把它断掉。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { SKILL } from '../../../data/tune.js';
import { TIER } from '../../level.js';
import { lesson } from './learn.js';

const K = SKILL.spree, AWAY = 6, POP = 0.3, N = 9, _a = new THREE.Vector3(); // 走开几米算断；第二格开了以后隔多久弹第三格；火星分几截窜过去

export default class Spree {
  constructor(S) {
    this.S = S; this.wall = null; this.run = 0; this.last = null; this.cur = null; this.slip = false; this.gift = null; this.n = { clean: 0, given: 0, broke: 0 };
    S.bus.on('box', (e) => { if (e.b === this.cur) this._opened(e.b); }); // cur 是正在亲手撬的那一格，别的开法都不是它
  }
  start() { lesson(this.S, 'spree'); }
  /** 这面墙上离 b 最近、还没人动的那一格 */
  _next(b) {
    let best = null, bd = 1e9;
    for (const q of this.S.level.boxes) { if (q === b || q.done || q.claim || q.fake || q.big || q.wall !== b.wall) continue; const d = Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  /** 亲手撬开了一格 */
  _opened(b) {
    const S = this.S, clean = !this.slip; this.cur = null; this.slip = false; if (!clean) { this._break(); return; }
    if (b.wall !== this.wall) { this.wall = b.wall; this.run = 0; } this.last = b; this.run++; this.n.clean++;
    const q = this._next(b); if (!q) { this.run = 0; return; } // 这面墙开光了，没得送
    if (this.run < K.run) { S.floatP(L('没滑手！再稳一格，送你一格', 'Clean! One more like that and the next is free'), 'info', 0.95); S.audio.play('lockhit', { rate: 1.5, vol: 0.6 }); return; }
    this.run = 0; q.claim = 'spree'; this.gift = { b: q, from: b, t: 0 }; S.audio.play('flip', { rate: 1.3 }); S.floatP(L('连开！这格白送', 'Hot streak! This one is free'), 'gold', 1.25);
  }
  _break() { if (this.run) { this.n.broke++; this.S.floatP(L('手滑了，重新数', 'Slipped. Start over'), 'bad', 0.85); } this._off(); }
  _off() { this.run = 0; this.wall = null; this.last = null; }
  /** 一串火星从刚开的那格窜到要送的那格，到了就弹 */
  _spark(dt) {
    const S = this.S, g = this.gift, f = g.from, b = g.b, i0 = Math.floor((g.t / POP) * N), nx = Math.sin(b.yaw), nz = Math.cos(b.yaw); g.t += dt; const k = Math.min(1, g.t / POP);
    for (let i = i0; i < Math.floor(k * N); i++) { const u = (i + 1) / N; S.fx.emit('spark', _a.set(f.x + (b.x - f.x) * u + nx * 0.12, f.y + (b.y - f.y) * u, f.z + (b.z - f.z) * u + nz * 0.12), 4, { speed: 1.2, up: 0.8 }); }
    if (k < 1) return; this.gift = null; b.claim = null; if (b.done) return;
    const C = S.crack, t = TIER.indexOf(b.type); if (t >= 0 && t < TIER.length - 1) b.type = TIER[t + 1]; this.n.given++;
    C.reveal(b, (it, h, from) => C._mine(b, it, h, from), { perfect: true }); S.engine.shake(0.18); S.fx.emit('star', _a.set(b.x + nx * 0.3, b.y, b.z + nz * 0.3), 14, { speed: 3, up: 2.5 });
  }
  update(dt) {
    const S = this.S, k = S.crack.lock, P = S.player.pos; if (this.gift) this._spark(dt);
    if (k) { if (this.cur !== k.b) { this.cur = k.b; this.slip = false; } if (k.perfect < 0) this.slip = true; } // 滑过手，完美次数就是负的
    else if (this.cur) { if (this.slip) this._break(); this.cur = null; this.slip = false; } // 撬到一半走开：滑过手的照样算断，没滑过的不算
    if (this.run && this.last && Math.hypot(P.x - this.last.x, P.z - this.last.z) > AWAY) this._off();
  }
}

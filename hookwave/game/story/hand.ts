// 机器人的手：照屏幕上给的提示走一遍正式游戏。开船看 want，甩竿看瞄哪儿，搏斗交给样片那个会玩的机器人，该点的点、该拖的拖。
// 只在测试里用，也能在页面上用 ?bot 看它玩。
import { clamp } from '../../src/core/math';
import { SeaBot } from '../bot';
import type { Game } from './game';
import type { Hands, Spot } from './types';

/** 手生、普通、手熟 */
export type Skill = 'raw' | 'mid' | 'ace';
const SK = { raw: { react: 0.42, think: [1.4, 3.2], dash: false, fight: 'straight' }, mid: { react: 0.28, think: [0.6, 1.6], dash: true, fight: 'master' }, ace: { react: 0.2, think: [0.25, 0.6], dash: true, fight: 'master' } } as const;
const soft = (h: { x: number; y: number }, k: number) => ({ ...h, x: h.x * k, y: h.y * k });
const off = (): Hands => ({ x: 0, y: 0, reel: false });
export class HandBot {
  readonly sea: SeaBot; private at = ''; private ready = 0; private seed = 1; private t = 0; private spot: Spot | null = null; private down = 0; private gap = 0; private wet = 0;
  /** 每帧问一句：这一格要不要乱来 */ mess: ((g: Game, h: Hands) => Hands) | null = null;
  constructor(readonly skill: Skill = 'mid', seed = 1) { const k = SK[skill]; this.seed = seed; this.sea = new SeaBot({ fight: k.fight, folk: skill !== 'ace', react: k.react, skill: 'never', dash: k.dash }); this.sea.react = k.react; }
  private rnd() { this.seed = (this.seed * 16807 + 11) % 2147483647; return this.seed / 2147483647; }
  /** 朝那边开，前头是浅滩就绕着走 */ private turn = 0;
  private way(g: Game, x: number, z: number) { const b = g.boat, a = Math.atan2(x - b.x, z - b.z), far = Math.min(16, Math.hypot(x - b.x, z - b.z)), ok = (o: number) => { for (let d = 3; d <= far; d += 3) if (g.world.depth(b.x + Math.sin(a + o) * d, b.z + Math.cos(a + o) * d) < 1.6) return false; return true; }; if (ok(0)) { this.turn = 0; return SeaBot.go(g.sea.s, x, z); } const q = this.turn || 1; for (let k = 1; k <= 7; k++) for (const o of [k * 0.42 * q, -k * 0.42 * q]) if (ok(o)) { this.turn = Math.sign(o); return SeaBot.go(g.sea.s, b.x + Math.sin(a + o) * 20, b.z + Math.cos(a + o) * 20); } return SeaBot.go(g.sea.s, x, z); }
  private pause() { const [a, b] = SK[this.skill].think; return a + (b - a) * this.rnd(); }
  play(g: Game, rdt: number): Hands {
    this.t += rdt; const S = g.show, H = S.hands, s = g.sea.s; if (g.beat.id !== this.at) { this.at = g.beat.id; this.ready = this.t + this.pause(); this.gap = 0; }
    let h = this.think(g, rdt); if (this.mess) h = this.mess(g, h); h.touch = h.reel || Math.hypot(h.x, h.y) > 0.1; if (H.stick === 'off') h.x = h.y = 0; void s; return h;
  }
  private think(g: Game, rdt: number): Hands {
    const S = g.show, s = g.sea.s; if (S.spots.length) { this.poke(g, rdt); return off(); } this.spot = null; if (this.t < this.ready || !S.hud) return off(); if (g.deaf) return { ...off(), reel: (this.gap += rdt) % 0.6 > 0.35 }; /* 翻面：点一下 */
    const steer = (): Hands => { const b = s.boat, m = S.mark, w = g.want; if (m) { const d = { x: -Math.sin(m.yaw) * 20, z: -Math.cos(m.yaw) * 20 }; return { ...this.sea.clear(s, SeaBot.go(s, b.x + d.x, b.z + d.z)), reel: false }; } if (!w) return off(); const d = Math.hypot(w.x - b.x, w.z - b.z); if (d < w.r) return off(); return { ...this.sea.clear(s, soft(this.way(g, w.x, w.z), clamp(d / 8, 0.35, 1))), reel: false, dash: !!w.dash }; };
    if (s.hooked && g.sea.mock) { const r = g.sea.mock, flip = r.red && r.fray > 0.28 && s.rope.reeling; this.down = s.rope.reeling ? this.down + rdt : 0; return { ...off(), reel: flip && this.down > 0.5 ? false : !s.rope.reeling && r.heat > 0.6 && !r.red ? false : this.down > 0 || r.heat < 0.95 || g.t % 1.2 > 0.5 }; }
    if (s.hooked) { const f = this.sea.play(s), h: Hands = { ...f }; if (S.mark) { const m = steer(); h.x = m.x; h.y = m.y; } return h; }
    const c = s.cast, A = g.sea.aimAt, out = steer(); if (!S.hands.key) return out; if (g.beat.kind === '自由钓' && !A && (!g.want || s.hooked)) { const h: Hands = { ...this.sea.play(s) }; return h; }
    if (c.phase === 'charge') { const d = A ? Math.hypot(A.x - s.boat.x, A.z - s.boat.z) : 20; return { ...out, reel: c.far < d - 1 && c.k < 1 }; } if (c.phase === 'fly') { this.wet = this.t; return out; }
    if (s.rope.tail === 'bait') { if (s.float.sunk) return { ...out, reel: true }; return { ...out, reel: this.t - this.wet > 12 }; } if (A) return { ...out, reel: (this.gap += rdt) % 0.8 > 0.25 };
    return out;
  }
  /** 该点的点，该拖的拖 */
  private poke(g: Game, rdt: number) {
    const q = g.show.spots[0]!; if (q !== this.spot) { this.spot = q; this.ready = this.t + this.pause(); this.down = 0; } if (this.t < this.ready) return; this.down += rdt; const T = q.kind === 'tap' ? 0.1 : q.kind === 'pull' ? 0.9 : 0.8, k = clamp(this.down / T), to = q.to ?? q.at; q.k = k; q.p = [q.at[0] + (to[0] - q.at[0]) * k, q.at[1] + (to[1] - q.at[1]) * k, q.at[2] + (to[2] - q.at[2]) * k]; if (k >= 1) { q.done = true; q.p = null; this.ready = this.t + 0.4; this.down = 0; }
  }
}

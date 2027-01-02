// 身边那一圈：浪墙在滚、水拍着岸、街上的人声、炭火、别人的船。都跟着远近走，在哪边就偏哪边。
// 每样一个循环采样，用得着才响，走远了就停掉，不白占着。
import { clamp, damp, smooth } from '../../src/core/math';
import type { Core } from '../../src/audio/core';
import type { Voice } from '../../src/audio/graph';
import { Par } from '../../ride/engine-sound';
import type { Wall } from '../chart';
import { SPOT } from '../chart';
import type { Shop } from '../sound-bank';
import type { Game } from '../story/game';
import type { Prop } from '../story/types';

/** 耳朵在哪、画面的右边朝哪。在船上就是船，看近镜头、上街就是镜头看着的那一处 */
export interface Here { x: number; z: number; rx: number; rz: number; /** 这一帧换了镜头：声音一下换过去，别慢慢滑 */ cut: boolean }
export const panOf = (h: Here, x: number, z: number) => { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * h.rx + dz * h.rz) / Math.max(d, 6), -1, 1) * 0.8; };
export const near = (h: Here, x: number, z: number, full: number, none: number) => smooth(none, full, Math.hypot(x - h.x, z - h.z));
/** 一样东西这会儿在世界里哪儿：可能摆在船上、摆在别的东西上 */
export function where(g: Game, p: Pick<Prop, 'on' | 'x' | 'z'>, o: { x: number; z: number }) { let x = p.x, z = p.z, on = p.on; for (let n = 0; n < 3 && on !== 'world'; n++) { const b: { x: number; z: number; yaw: number } | undefined = on === 'me' ? g.boat : g.show.props[on]; if (!b) break; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), X = b.x + c * x + s * z; z = b.z - s * x + c * z; x = X; on = on === 'me' ? 'world' : g.show.props[on]!.on; } o.x = x; o.z = z; return o; }

/** 一个循环：低通 → 音量 → 左右 → 环境总线 */
class Loop {
  private f: BiquadFilterNode; private g: GainNode; private p: StereoPannerNode; private v: Voice | null = null; private F: Par; private G: Par; private P: Par; private r = 1; private idle = 0;
  constructor(private core: Core, private get: () => ReturnType<Shop['get']>) { const c = core.g.ctx; this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 0.5; this.g = c.createGain(); this.g.gain.value = 0; this.p = c.createStereoPanner(); this.f.connect(this.g); this.g.connect(this.p); this.p.connect(core.g.bus.amb.in); this.F = new Par(this.f.frequency, 20); this.G = new Par(this.g.gain, 0.003); this.P = new Par(this.p.pan, 0.02); }
  set(v: number, pan: number, hz: number, rate: number, tc: number, now: number) {
    const on = v > 0.006, q = this.v; if (!on && (!q || q.dead)) return; if (on) this.idle = now;
    if (!q || q.dead) { const b = this.get(); if (!b) return; this.v = this.core.g.start(b, { rate, dur: Infinity, att: 0.15, pr: 8, tag: 'sea', to: this.f, off: (now * 0.37) % Math.max(0.1, b.b.duration - 0.2) }); this.r = rate; }
    else if (!on && now - this.idle > 2.5) { this.core.g.kill(q, now, 0.05); this.v = null; } else if (Math.abs(rate - this.r) > 0.012) { this.r = rate; q.src.playbackRate.setTargetAtTime(rate, now, 0.15); }
    this.G.to(on ? v : 0, tc, now); this.P.to(pan, tc, now); this.F.to(hz, tc, now);
  }
  dispose() { for (const n of [this.f, this.g, this.p]) n.disconnect(); }
}
const BOATS = ['fishboat', 'bigboat', 'speedboat'] as const, DIRS = 12, FAR = 62;
/** 别人的船：停着突突几成、跑起来几成；多沉；多远听不见 */
const ENGINE: Record<(typeof BOATS)[number], [idle: number, run: number, rate: number, hz: number, far: number]> = { fishboat: [0.34, 0.75, 0.86, 850, 60], bigboat: [0.3, 1, 0.66, 620, 95], speedboat: [0.16, 1.05, 1.42, 1900, 110] };

export class Around {
  private wall1: Loop; private wall2: Loop; private shore: Loop; private crowd: Loop; private fire: Loop; private sizz: Loop; private boats: Loop[]; private all: Loop[];
  /** 十二个方向各离岸多远：一帧只看一个方向，水深不便宜 */ private gap = new Float32Array(DIRS).fill(FAR); private n = 0;
  private was = BOATS.map(() => ({ x: NaN, z: 0, v: 0 })); private o = { x: 0, z: 0 }; private hit = { d: 0, x: 0, z: 0 }; private last = 0;
  constructor(private core: Core, kit: Shop, private g: Game) { const bank = (id: string) => new Loop(core, () => core.g.bank.one(id)), mine = (id: string) => new Loop(core, () => kit.get(id)); this.wall1 = mine('roll'); this.wall2 = mine('roll'); this.shore = bank('shore'); this.crowd = bank('crowd'); this.fire = bank('fire'); this.sizz = mine('sizz'); this.boats = BOATS.map(() => bank('engine')); this.all = [this.wall1, this.wall2, this.shore, this.crowd, this.fire, this.sizz, ...this.boats]; }
  /** 浪脊是长长一条：找它上头离你最近的那一点 */
  private closest(h: Here, w: Wall) { const c = Math.cos(w.yaw), s = Math.sin(w.yaw), t = clamp((h.x - w.x) * c - (h.z - w.z) * s, -w.half, w.half), o = this.hit; o.x = w.x + c * t; o.z = w.z - s * t; o.d = Math.hypot(o.x - h.x, o.z - h.z); return o; }
  private walls(h: Here, big: boolean, tc: number, now: number) {
    let d = 999, x = 0, z = 0; for (const w of this.g.sea.walls) if (w.top > 4 === big) { const q = this.closest(h, w); if (q.d < d) { d = q.d; x = q.x; z = q.z; } }
    // 头道浪七十来米外就听得见，越近越敞亮；第二道更远就听得见，一直是沉的
    const k = smooth(big ? 150 : 82, big ? 12 : 5, d), pan = d < 999 ? panOf(h, x, z) * (1 - 0.6 * smooth(14, 2, d)) : 0; if (big) this.wall2.set(1.5 * Math.pow(k, 1.7), pan, 420 + 900 * k * k, 0.66, tc, now); else this.wall1.set(1.15 * Math.pow(k, 1.6), pan, 650 + 3200 * k * k, 1, tc, now);
  }
  private beach(h: Here, tc: number, now: number) {
    const W = this.g.world, turns = h.cut ? DIRS : 1; for (let j = 0; j < turns; j++) { const i = this.n++ % DIRS, a = (i / DIRS) * 6.2832, c = Math.cos(a), s = Math.sin(a), wet = W.depth(h.x, h.z) > 0; let d = FAR; for (let r = 2.5; r < FAR; r += 2.5 + 0.14 * r) if (W.depth(h.x + c * r, h.z + s * r) > 0 !== wet) { d = r; break; } this.gap[i] = h.cut ? d : this.gap[i]! + (d - this.gap[i]!) * 0.6; }
    let k = 0, sum = 0, side = 0; for (let i = 0; i < DIRS; i++) { const q = smooth(FAR - 8, 4, this.gap[i]!), a = (i / DIRS) * 6.2832; if (q > k) k = q; sum += q; side += q * (Math.cos(a) * h.rx + Math.sin(a) * h.rz); } this.shore.set(0.85 * Math.pow(k, 1.6), sum > 0 ? clamp((side / sum) * 0.9, -0.7, 0.7) : 0, 1100 + 6000 * k, 1, tc, now);
  }
  frame(h: Here, now: number) {
    const dt = clamp(now - this.last, 0.001, 0.1); this.last = now; const g = this.g, S = g.show, tc = h.cut ? 0.04 : 0.25; this.walls(h, false, tc, now); this.walls(h, true, tc, now); this.beach(h, tc, now);
    this.crowd.set(1.5 * clamp(S.crowd), 0, 1500 + 3500 * clamp(S.crowd), 1, h.cut ? 0.05 : 0.5, now);
    // 炭火：小炭炉；街上米娜那口大炉子，有人的时候才生着
    { const p = S.props.stove; let v = 0, x = h.x, z = h.z; if (p && p.k > 0.02) { const o = where(g, p, this.o); v = 0.9 * clamp(p.k) * near(h, o.x, o.z, 1.5, 16); x = o.x; z = o.z; } const m = S.crowd > 0.05 ? 0.7 * near(h, SPOT.mina.x, SPOT.mina.z, 2, 18) : 0; if (m > v) { v = m; x = SPOT.mina.x; z = SPOT.mina.z; } this.fire.set(v, panOf(h, x, z), 7000, 1, tc, now); }
    { const p = S.props.slab; let v = 0, pan = 0; if (p && p.k > 0.01 && p.k < 1.2 && p.on === 'stove') { const o = where(g, p, this.o); v = 0.55 * smooth(0, 0.12, p.k) * near(h, o.x, o.z, 1.5, 14); pan = panOf(h, o.x, o.z); } this.sizz.set(v, pan, 9000, 1, 0.12, now); }
    for (let i = 0; i < BOATS.length; i++) {
      const p = S.props[BOATS[i]!], w = this.was[i]!, [idle, run, rate, hz, far] = ENGINE[BOATS[i]!]!; if (!p) { w.x = NaN; w.v = 0; this.boats[i]!.set(0, 0, hz, rate, 0.2, now); continue; }
      const o = where(g, p, this.o), m = Math.hypot(o.x - w.x, o.z - w.z), v = m < 6 ? m / dt : 0; w.v = Number.isFinite(w.x) ? damp(w.v, v, 3, dt) : 0; w.x = o.x; w.z = o.z; // 换场时一下挪了老远的，不算开得快
      const go = smooth(0.4, 7, w.v), moor = S.hour > 17.2 || S.hour < 6, k = near(h, o.x, o.z, 4, far) ** 1.5; /* 傍晚靠了码头就熄火 */ this.boats[i]!.set((moor ? run * go : idle + (run - idle) * go) * k, panOf(h, o.x, o.z), hz * (0.45 + 0.55 * k) * (1 + 0.9 * go), rate * (1 + 0.45 * go), tc, now);
    }
  }
  /** 画面停了：全收住 */
  rest() { const now = this.core.g.now; for (const l of this.all) l.set(0, 0, 900, 1, 0.1, now); }
  dispose() { for (const l of this.all) l.dispose(); }
}

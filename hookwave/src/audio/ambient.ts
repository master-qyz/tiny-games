// 环境：铺底循环 + 随机点缀。水下把乐、效、境三条总线一起闷住，换成水声与心跳。
import type { EnvState, RegionDef, RegionId } from '../core/types';
import type { Graph, Voice } from './graph';
import type { Sfx } from './sfx';
import { Rand } from './dsp/core';
export interface AmbOpt { speed: number; under: number; shore: number; wave: number }
const cl = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export type BedId = 'sea' | 'lap' | 'shore' | 'wind' | 'rain' | 'wake' | 'under' | 'night' | 'lava' | 'ice' | 'wreck' | 'abyss' | 'crowd' | 'engine';
/** 海域自己的底色 */
const OWN: Partial<Record<RegionId, Partial<Record<BedId, number>>>> = { ember: { lava: 0.5 }, rustwater: { wreck: 0.4 }, aurora: { ice: 0.42 }, hush: { abyss: 0.5 }, neon: { night: 0.1 }, skysea: { ice: 0.14 } };
/** 各铺底的目标音量。wave 按米理解，传 0~1 也成立 */
export function bedMix(e: EnvState, o: AmbOpt, town = 0): Record<BedId, number> {
  const w = 1 - Math.exp(-Math.max(0, o.wave) / 1.3), sh = cl(o.shore), u = cl(o.under), air = 1 - u, sp = cl(o.speed / 14), own = OWN[e.region] ?? {}, still = e.weather === 'still' ? 0.35 : 1, green = ({ sunny: 1, stacks: 1.1, ember: 0.35, rustwater: 0.4, voltage: 0.35, neon: 0.5 } as Partial<Record<RegionId, number>>)[e.region] ?? 0, dark = e.slot === 'night' ? 1 : e.slot === 'dusk' ? 0.55 : 0;
  const k = (b: BedId) => own[b] ?? 0;
  return { sea: (0.2 + 0.75 * w) * still * (0.35 + 0.65 * air), lap: 0.5 * (1 - 0.6 * w) * (1 - sp) * air, shore: 0.75 * ss(0.15, 1, sh) * (0.4 + 0.6 * w) * air, wind: Math.pow(cl((e.wind - 1.5) / 22), 1.15) * 1.1 * air + (e.region === 'skysea' ? 0.12 : 0), rain: Math.sqrt(cl(e.rain)) * 0.8 * (0.25 + 0.75 * air), wake: Math.pow(sp, 1.3) * 0.85 * (0.3 + 0.7 * air), under: u * 0.95, night: Math.max(k('night'), 0.42 * dark * green * (0.25 + 0.75 * sh) * (1 - cl(e.rain * 1.5)) * (1 - 0.7 * cl(e.wind / 16))) * air, lava: k('lava') * (0.5 + 0.5 * sh), ice: k('ice') * (0.6 + 0.4 * w), wreck: k('wreck') * (0.6 + 0.5 * w), abyss: k('abyss'), crowd: town * (e.slot === 'night' ? 0.35 : 0.7) * (1 - 0.6 * cl(e.rain)) * air, engine: (o.speed > 0.4 ? 0.12 + 0.42 * Math.pow(sp, 0.8) : 0) * (0.4 + 0.6 * air) };
}
/** 点缀：[音效, 平均间隔秒, 何时] */
type Ev = [string, number, (e: EnvState, o: AmbOpt) => boolean, { v: number; pan?: number; rate?: number }];
const day = (e: EnvState) => e.slot !== 'night' && e.rain < 0.3, reg = (...r: RegionId[]) => (e: EnvState) => r.includes(e.region);
const EV: Ev[] = [
  ['gull', 13, (e, o) => day(e) && o.shore > 0.12 && reg('sunny', 'ember', 'rustwater', 'voltage', 'aurora')(e), { v: 0.5 }], ['gull', 42, (e, o) => day(e) && o.shore <= 0.12 && reg('sunny', 'ember', 'voltage')(e), { v: 0.26 }], ['frog', 9, (e, o) => e.slot === 'night' && o.shore > 0.2 && reg('sunny', 'stacks')(e), { v: 0.3 }],
  ['boat.creak', 11, (_e, o) => o.under < 0.4, { v: 0.4 }], ['whale.song', 95, (e, o) => reg('sunny', 'aurora', 'hush', 'skysea', 'neon')(e) && o.shore < 0.4, { v: 0.32 }],
  ['ice.crack', 19, reg('aurora'), { v: 0.5 }], ['ice.groan', 41, reg('aurora'), { v: 0.5 }], ['bell.wreck', 36, reg('rustwater'), { v: 0.45 }], ['lava.burst', 37, (e, o) => e.region === 'ember' && o.shore > 0.05, { v: 0.32, rate: 0.75 }], ['bell.temple', 46, (e, o) => e.region === 'stacks' && o.shore > 0.1, { v: 0.2 }], ['horn.light', 80, (e, o) => e.region === 'rustwater' && e.fog > 0.3 && o.shore < 0.5, { v: 0.22 }],
];
interface Bed { v: Voice; tgt: number; idle: number }
export class Ambient {
  private beds = new Map<BedId, Bed>(); private cool = new Map<Ev, number>(); private rnd = new Rand(4242); private under = -1; private beat = 0; private hush = 1; /** 剧情里打了雷，自己的雷歇一会儿 */ thunderBy = -99; private thunderAt = 0; private last = 0; /** 港口与家岛有人声 */ scene = '';
  constructor(private g: Graph, private sfx: Sfx) {}
  region(r: RegionDef) { const all = Object.values(OWN).flatMap((x) => Object.keys(x!)) as BedId[], keep = Object.keys(OWN[r.id] ?? {}) as BedId[]; for (const b of new Set(all)) if (!keep.includes(b) && b !== 'night') { const x = this.beds.get(b); if (x) { this.g.kill(x.v, this.g.now, 0.6); this.beds.delete(b); } } this.g.bank.want(keep); }
  tick(e: EnvState, o: AmbOpt) {
    const now = this.g.now, dt = Math.min(0.25, Math.max(0, now - this.last)); if (dt < 0.03 && this.last) return; this.last = now; const m = bedMix(e, o, this.scene === 'harbor' || this.scene === 'afterparty' ? 1 : this.scene === 'home' ? 0.35 : 0);
    for (const id of Object.keys(m) as BedId[]) {
      const v = m[id]; let b = this.beds.get(id);
      if (!b) { if (v < 0.015) continue; const s = this.g.bank.one(id); if (!s) { this.g.bank.want([id]); continue; } const vo = this.g.start(s, { v: 0, dur: Infinity, bus: 'amb', pr: 8, tag: 'amb', off: s.loop![0] + this.rnd.uni() * (s.loop![1] - s.loop![0]) }); if (!vo) continue; b = { v: vo, tgt: 0, idle: 0 }; this.beds.set(id, b); }
      if (Math.abs(v - b.tgt) > 0.012 || (v < 0.01 && b.tgt > 0)) { b.tgt = v < 0.01 ? 0 : v; this.g.ramp(b.v.g.gain, b.tgt, id === 'under' ? 0.12 : 0.5); if (id === 'engine') this.g.ramp(b.v.src.playbackRate, 0.62 + 0.75 * cl(o.speed / 16), 0.35); else if (id === 'wake' || id === 'wind') this.g.ramp(b.v.src.playbackRate, id === 'wake' ? 0.82 + 0.4 * cl(o.speed / 18) : 0.85 + 0.35 * cl(e.wind / 25), 0.6); }
      if (b.tgt === 0) { b.idle += dt; if (b.idle > 5) { this.g.kill(b.v, now, 0.1); this.beds.delete(id); } } else b.idle = 0;
    }
    const u = cl(o.under); if (Math.abs(u - this.under) > 0.02) { this.under = u; const f = 20000 * Math.pow(2, -5.3 * ss(0, 0.8, u)); this.g.ramp(this.g.bus.amb.tone.frequency, Math.max(1400, f), 0.08); this.g.ramp(this.g.bus.sfx.tone.frequency, Math.max(1500, f * 1.6), 0.08); this.g.ramp(this.g.bus.music.tone.frequency, Math.max(900, f), 0.12); }
    if (u > 0.6) { this.beat -= dt; if (this.beat <= 0) { this.beat = 1.25; this.sfx.play('heart', { v: 0.42 * u, pr: 3 }); } } else this.beat = 0.5;
    for (const x of EV) { const c = this.cool.get(x); if (c === undefined) { this.cool.set(x, x[1] * (0.3 + this.rnd.uni())); continue; } if (!x[2](e, o)) continue; const n = c - dt; if (n > 0) { this.cool.set(x, n); continue; } this.cool.set(x, x[1] * (0.45 + 1.1 * this.rnd.uni())); const far = x[0] === 'boat.creak' ? 0.3 : 0.8; this.sfx.play(x[0], { v: x[3].v * (0.6 + 0.5 * this.rnd.uni()) * this.hush, pan: this.rnd.bi() * far, rate: (x[3].rate ?? 1) * (0.92 + 0.16 * this.rnd.uni()), pr: 3 }); }
    if (e.lightning > 0.25 && now - this.thunderBy > 20) { if (this.thunderAt <= 0) this.thunderAt = 3 + 6 * this.rnd.uni(); this.thunderAt -= dt * e.lightning; if (this.thunderAt <= 0) { const near = this.rnd.uni() < 0.28 * e.lightning; this.sfx.play(near ? 'thunder.near' : 'thunder.far', { v: near ? 0.6 : 0.35 + 0.4 * this.rnd.uni(), pan: this.rnd.bi() * 0.7, pr: 5 }); this.thunderAt = (e.region === 'voltage' ? 6 : 10) * (0.5 + 1.2 * this.rnd.uni()); } }
  }
  /** 搏鱼时点缀退后 */
  quiet(q: number) { this.hush = q; }
  dispose() { for (const b of this.beds.values()) this.g.kill(b.v); this.beds.clear(); }
}

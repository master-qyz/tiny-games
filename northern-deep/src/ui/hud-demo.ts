// 手法演示：用一段脚本化的 FightState 驱动真正的 HUD。教学页、图鉴「重看」与 dev/ui 共用，不依赖模拟。
import type { Tech } from '../core/types';
import type { ActiveMove, FightEvent, FightState, Note } from '../sim/fight/api';
import { MOVES, MOVE_MAP } from '../data/moves';
import { SPECIES_MAP } from '../data/species';
import { TECH_INFO } from '../core/types';
import { clamp, damp, lerp } from '../core/math';
import { h } from './dom';
import { PromptView } from './hud-prompt';
import type { Layout } from './touch';

export function fakeState(spId = 'guitoudao'): FightState {
  const sp = SPECIES_MAP.get(spId) ?? SPECIES_MAP.get('guitoudao')!, len = lerp(sp.len[0], sp.len[1], 0.7);
  return {
    t: 0, phase: 'fight', region: 'qingluo', viewYaw: 0, fish: { inst: { uid: 'demo', sp: sp.id, len, mass: sp.k * len ** 3 * 1000, tier: sp.tier, pow: 3, seed: 1, mood: 'lie' }, sp, x: 0, y: -2, z: -14, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, anim: 'swim', animT: 0, stamina: 800, staminaMax: 1000, posture: 80, postureMax: 100, stage: 1, stages: 3, statuses: [], hooked: true },
    boat: { x: 0, z: 0, yaw: 0, speed: 0, roll: 0, towed: false, steer: 0 }, line: { out: 14, dist: 14, max: 120, tension: 0.55, zone: 'sweet', hp: 100, hpMax: 100, hook: 0, vib: 0.1, note: 0, heat: 0, ice: 0, shock: 0, reelSpeed: 0 }, rod: { lean: [0, 0], bend: 0.4 }, jin: 40, jinMax: 100, cds: [], buffs: [], resources: [], combo: 0, quality: 60, notes: [], chain: { n: 0, links: [], predators: [], hold: 0, ready: false }, obstacles: [], companions: [], props: [], timeScale: 1,
  };
}
const zone = (T: number): FightState['line']['zone'] => (T < 0.15 ? 'slack' : T < 0.4 ? 'loose' : T <= 0.8 ? 'sweet' : T <= 1 ? 'red' : 'over');
const PATH: [number, number][] = [[-1, 0], [-0.707, 0.707], [0, 1], [0.707, 0.707], [1, 0]];
/** 依次演出一串招式，玩家动作是「标准答案」；good 为 false 时演失手 */
export class Script {
  s: FightState; private i = -1; private wait = 0.7; private struck = new Set<number>(); private want: [number, number] = [0, 0]; private T = 0.55; private tone = 0; ev: FightEvent[] = []; side: 1 | -1 = 1; combo = 0;
  constructor(private moves: string[], private o: { good?: boolean; gap?: number; sp?: string } = {}) { this.s = fakeState(o.sp); }
  make(id: string): ActiveMove {
    const def = MOVE_MAP.get(id)!, p = def.p ?? {}, tech = def.tech === 'doubt' ? 'oppose' : def.tech, sd = this.side, dur = Math.min(def.dur, 4.200), m: ActiveMove = { id, def, tech, phase: 'tell', t: 0, tell: def.tell * 1.300, dur, progress: 0, window: 0.2, shown: def.tech === 'doubt' ? 'give' : tech, fake: def.tech === 'doubt', reveal: def.tell * 0.65 };
    switch (tech) {
      case 'oppose': m.need = [sd, 0]; break; case 'give': m.need = [sd, 0]; m.hitAt = dur - 0.5; break; case 'bow': m.need = [0, -1]; m.hitAt = dur - 0.45; break; case 'hoist': m.need = [0, 1]; break; case 'chase': m.need = [sd, 0]; m.hitAt = dur - 0.4; break; case 'unwind': m.spin = sd; break;
      case 'pluck': case 'rhythm': { const n = p.n ?? 4, gap = p.gap ?? 60 / (p.bpm ?? 100); m.beats = Array.from({ length: n }, (_, i) => ({ at: 0.6 + i * gap })); m.dur = 0.9 + n * gap; break; }
      case 'tune': m.target = 0.72; m.tol = p.tol ?? 0.09; break; case 'track': m.decoys = [[-1, 0], [-0.707, 0.707], [0.707, 0.707], [1, 0]].map(([x, y], i) => ({ bearing: -x! * 0.5, dist: 14, real: i === 2, dir: [x!, y!] as [number, number] })); break; case 'arc': m.path = PATH.slice(0, clamp(p.n ?? 3, 3, 5)); m.pathAt = 0; break; case 'breath': m.exhale = false; break;
    } return m;
  }
  begin(id: string) { this.s.move = this.make(id); this.struck.clear(); this.tone = this.s.move.phase === 'tell' ? 0 : 1; this.ev.push({ k: 'tell', move: id, tech: this.s.move.tech }); }
  step(dt: number): FightEvent[] {
    const s = this.s, m = s.move, good = this.o.good ?? true; s.t += dt; const L = s.line; let T = 0.52 + 0.08 * Math.sin(s.t * 1.700), want: [number, number] = [0, 0], reel = 1.600; if (s.phase !== 'fight') return this.flush();
    if (!m) { if ((this.wait -= dt) <= 0) { this.i = (this.i + 1) % this.moves.length; this.side = -this.side as 1; this.begin(this.moves[this.i]!); } }
    else {
      m.t += dt; if (m.phase === 'tell') { L.vib = damp(L.vib, 0.4, 6, dt); if (m.t >= m.tell) { m.phase = 'act'; m.t = 0; this.ev.push({ k: 'act', move: m.id, tech: m.tech }); } if (m.t > m.reveal && good) want = m.need ?? [0, 0]; }
      else {
        const u = clamp(m.t / m.dur), hit = (at: number, i: number) => { if (m.t >= at && !this.struck.has(i)) { this.struck.add(i); this.ev.push({ k: 'strike', hit: good, power: 1 }, { k: 'note', n: 3 }); return true; } return false; }; L.vib = damp(L.vib, 0.75, 6, dt); T = 0.7;
        switch (m.tech) {
          case 'oppose': want = [m.need![0] * 0.9, 0.1]; m.progress = clamp(u * 1.200); T = 0.68; break; case 'give': reel = -4; T = 0.34; m.progress = clamp(m.t / m.hitAt!); if (m.hitAt! - m.t < 0.5) want = m.need!; if (hit(m.hitAt!, 0)) T = 0.8; break; case 'bow': want = [0, -0.9]; reel = 0; T = 0.12; m.progress = clamp(m.t / m.hitAt!); hit(m.hitAt!, 0); break; case 'hoist': want = [0, 0.95]; T = 0.9; m.progress = u; break;
          case 'pluck': case 'rhythm': { T = 0.72; reel = 0; m.beats!.forEach((b, i) => { if (hit(b.at + Math.sin(i * 5) * 0.03, i)) { b.hit = good ? (i % 3 === 1 ? 'good' : 'perfect') : i % 2 ? 'miss' : 'good'; this.ev.push({ k: 'beat', i, grade: b.hit }); } }); m.progress = m.beats!.filter((b) => b.hit).length / m.beats!.length; break; }
          case 'pump': { const up = Math.sin(m.t * 5) > 0; m.need = [0, up ? 1 : -1]; want = [0, up ? 0.9 : -0.6]; reel = up ? 0 : 3; m.progress = u; break; } case 'unwind': { const a = m.t * 7.500 * (m.spin ?? 1); want = [Math.sin(a), Math.cos(a)]; m.progress = u; break; } case 'still': reel = 0; T = 0.3; m.progress = u; break; case 'tune': T = lerp(0.4, m.target!, clamp(u * 2.200)); reel = 0.8; if (Math.abs(L.tension - m.target!) < m.tol!) m.progress = clamp(m.progress + dt / 1.600); break;
          case 'track': want = u < 0.3 ? [-0.8, 0] : [0.7, 0.7]; m.progress = clamp((u - 0.45) * 3); break; case 'chase': reel = m.hitAt! - m.t < 0.4 ? 0 : 5; T = 0.45; if (m.hitAt! - m.t < 0.4) want = m.need!; m.progress = u; hit(m.hitAt!, 0); break; case 'breath': m.exhale = m.t % 2 > 1; reel = m.exhale ? 3 : -3; T = m.exhale ? 0.75 : 0.4; m.progress = u; break; case 'arc': { const n = m.path!.length; m.pathAt = Math.min(n, Math.floor(u * (n + 0.5))); const d = m.path![Math.min(n - 1, m.pathAt)]!; want = [d[0] * 0.9, d[1] * 0.9]; m.progress = m.pathAt / n; break; }
          case 'steer': s.fish.yaw = 0.7 * Math.sin(s.t * 1.200); s.boat.yaw = damp(s.boat.yaw, s.fish.yaw, 2, dt); s.boat.steer = -Math.sign(s.fish.yaw - s.boat.yaw) * 0.5; m.progress = u; break;
        }
        if (!good) { want = [-want[0], -want[1]]; T = 1.120; m.progress *= 0.4; } if (m.t >= m.dur) { const g = good ? (this.combo % 3 === 2 ? 'good' : 'perfect') : 'miss'; this.combo = good ? this.combo + 1 : 0; s.combo = this.combo; s.move = undefined; this.wait = this.o.gap ?? 1.300; this.ev.push({ k: 'counter', move: m.id, tech: m.tech, grade: g, combo: this.combo }); if (good) { s.fish.posture = Math.max(0, s.fish.posture - 22); s.fish.stamina -= 70; s.jin = Math.min(100, s.jin + 14); this.ev.push({ k: 'dmg', v: 70, src: 'counter' }, { k: 'posture', v: 22 }); if (s.fish.posture <= 0) { s.fish.posture = s.fish.postureMax; } if (s.fish.stamina <= 60) s.fish.stamina = 1000; } else { L.hp = Math.max(12, L.hp - 18); this.ev.push({ k: 'hurt', v: 18, src: 'miss' }); } }
      }
    }
    if (!s.move) L.vib = damp(L.vib, 0.12, 4, dt); if ((this.tone -= dt) < 0) { this.tone = 0.9; const n: Note = reel > 0.1 ? 0 : reel < -0.1 ? 1 : 4; s.notes = [...s.notes, n].slice(-8); this.ev.push({ k: 'note', n }); }
    this.want = [damp(this.want[0], want[0], 14, dt), damp(this.want[1], want[1], 14, dt)]; s.rod.lean = [this.want[0], this.want[1]]; this.T = damp(this.T, T, 7, dt); L.tension = this.T; L.zone = zone(this.T); L.reelSpeed = reel; L.out = Math.max(3, L.out - reel * dt * 0.4); return this.flush();
  }
  private flush() { const e = this.ev; this.ev = []; return e; }
}
/** 单个手法的小演示：el 放进页面，每帧 tick(dt) */
export class TechDemo {
  readonly el: HTMLElement; private p = new PromptView(); private sc: Script;
  constructor(readonly tech: Tech, size: number, calm = false) {
    const id = tech === 'doubt' ? 'falsecue' : MOVES.find((m) => m.tech === tech)!.id; this.sc = new Script([id], { gap: 0.9 }); this.calm = calm; this.el = h('div.demo', { 'aria-label': TECH_INFO[tech].name, style: { width: `${size}px`, height: `${size}px` } }, this.p.canvas);
    const L = { touch: false, k: Math.max(0.86, size / 312), safe: { l: size / 2, r: size / 2, t: size / 2, b: size / 2 } } as Layout; this.p.place(L, Math.min(devicePixelRatio || 1, 2)); this.at = size / 2;
  }
  private at: number; private calm: boolean;
  tick(dt: number) { const ev = this.sc.step(dt); this.p.draw(this.sc.s, [this.at, this.at + 26, 1], dt, { steps: true, touch: false, calm: this.calm, shapes: false, hintBait: '' }); for (const e of ev) if (e.k === 'counter') this.p.done(e.grade !== 'miss'); }
}

// 搏鱼事件 → 声音与配乐。原则：判定立刻响，装饰才贴拍；同一瞬间的一串事件只留最要紧的几声。
import type { FightEvent, FightState } from '../sim/fight/api';
import type { StatusId } from '../sim/fight/api';
import type { Graph } from './graph';
import type { Sfx } from './sfx';
import type { Music } from './music';
import type { Line } from './line';
import { Cry, type Timbre } from './voice';
import { degMidi, degree } from './theory';
import { playNote } from './perform';
import { hash } from '../core/rng';
/** 弦韧高过这条线就不催命 */
const LOW = 0.3;
/** 天物模块随手写的 what 认不出来时，按关键字猜 */
const GUESS: [RegExp, string, number][] = [[/roar|吼|howl/, 'giant.roar', 1], [/breath|息|inhale|exhale/, 'giant.breath', 1], [/phase|形|stage|awake|醒/, 'giant.phase', 1], [/part|limb|head|scale|破|cut|down/, 'giant.part', 1], [/eye|眼|look/, 'giant.eye', 1], [/wing|flap|翼/, 'crescendo.wing', 1], [/cry|鸣/, 'crescendo.cry', 1], [/heart|心/, 'atlas.heart', 1], [/lightning|thunder|bolt|雷/, 'thunder.near', 0.9], [/ice|冰|freeze/, 'ice.crack', 1], [/lava|erupt|fire|火/, 'lava.burst', 1], [/wave|浪|water/, 'water.wall', 1], [/whirl|vortex|涡/, 'water.whirl', 1], [/horn|号/, 'horn.light', 1], [/bell|钟/, 'bell.temple', 1], [/star|meteor|星/, 'meteor', 1], [/song|sing|歌|曲/, 'whale.song', 1], [/dive|潜|sink|沉/, 'water.dive', 1], [/rise|jump|leap|升/, 'leap.l', 1], [/hit|bump|撞|slam/, 'crash.rock', 0.8], [/gone|leave|end|放/, 'giant.gone', 1], [/move|stir|动|walk/, 'giant.move', 1]];
export const guessGiant = (what: string): [string, number] => { for (const [re, id, v] of GUESS) if (re.test(what)) return [id, v]; return ['giant.breath', 0.5]; };
const REG: Record<string, number> = { slack: 0, loose: 1, sweet: 2, red: 3, over: 4 };
export class FightMap {
  private fish = ''; private tier = 3; private timbre: Timbre = 'pluck'; private quietTo = 0; private heart = 0; private lastNote = -9; private lastDmg = -9; private lastStat = new Map<string, number>(); private cueN = -1; private cueMove = ''; private act = -9; private ended = false;
  /** 直接播过的五音，AudioApi.note 用它去重 */
  constructor(private g: Graph, private sfx: Sfx, private music: Music, private cry: Cry, private line: Line) {}
  private pan(s: FightState) { const a = Math.atan2(s.fish.x - s.boat.x, -(s.fish.z - s.boat.z)) - s.viewYaw; return Math.max(-0.7, Math.min(0.7, Math.sin(a) * 0.8)); }
  /** 五音：玩家的动作落在哪根弦上 */
  note(n: number, v = 1, up = 0) { const t = this.g.now; if (t - this.lastNote < 0.045) return; this.lastNote = t; playNote(this.g, n === 4 ? 'qh' : 'qs', degMidi(this.sfx.key, n + up), { t, d: 0.55, v: 0.5 * v, wet: 0.3, pr: 6, orn: n === 2 ? '^' : n === 1 ? 'v' : '' }); }
  /** 每帧由外层在有搏鱼时调用（经 line 或 fight），维护心跳与配乐强弱 */
  tick(dt: number, s?: FightState) {
    if (!s || this.ended) return; const hp = s.line.hp / Math.max(1, s.line.hpMax), low = hp < LOW && s.phase !== 'done' && s.phase !== 'bite'; if (low) { this.heart -= dt; if (this.heart <= 0) { this.heart = 0.62 + 0.55 * hp / LOW; this.sfx.play('heart', { v: 0.62, pr: 5 }); } } else this.heart = 0.2;
    const M = this.music.mood, now = this.g.now, m = { hp, combo: s.combo, chain: s.chain.n, red: s.line.zone === 'red' || s.line.zone === 'over', stage: s.fish.stage, broken: !!s.broken, hush: now < this.quietTo || (!!s.move && (s.move.tech === 'rhythm' || s.move.tech === 'tune') && s.move.phase !== 'end') };
    if (m.stage !== M.stage || m.broken !== M.broken || m.hush !== M.hush || m.red !== M.red || m.chain !== M.chain || heat(m.combo) !== heat(M.combo)) this.music.set(m); else { M.hp = hp; M.combo = s.combo; }
    // 合：节拍的每一下都先由鼓轻轻点出来，和声音走，不和字走
    const mv = s.move; if (mv?.tech === 'rhythm' && mv.beats && mv.phase === 'act') { if (this.cueMove !== mv.id + s.chain.n || mv.t < this.act) { this.cueMove = mv.id + s.chain.n; this.cueN = 0; } this.act = mv.t; while (this.cueN < mv.beats.length && mv.beats[this.cueN]!.at - mv.t < 0.1) { const d = (mv.beats[this.cueN]!.at - mv.t) / Math.max(0.2, s.timeScale); if (d > -0.05) this.sfx.play('judge.beat', { v: 0.42, delay: Math.max(0, d) }); this.cueN++; } } else this.act = -9;
  }
  private know(s: FightState) { const f = s.fish.inst, sp = s.fish.sp; if (f.uid !== this.fish) { this.fish = f.uid; this.tier = f.tier; this.timbre = sp.motif.timbre ?? 'pluck'; this.ended = false; this.cueMove = ''; } }
  on(e: FightEvent, s: FightState) {
    this.know(s); const g = this.g, sf = this.sfx, now = g.now, pan = this.pan(s), T = this.tier, mo = s.bite?.motif ?? s.fish.sp.motif, deep = Math.max(0, Math.min(0.85, 0.12 - s.fish.y * 0.03));
    switch (e.k) {
      case 'bite': switch (e.state) {
        case 'nibble': { const i = (s.bite?.nibbles ?? 1) - 1; sf.play('bite.nibble', { v: 0.8, pan }); this.cry.sing(mo, { n: 2, max: 1.6, from: (i * 2) % Math.max(1, mo.notes.length - 1), gain: 0.62, muffle: 0.5, pan, tier: T, at: now + 0.05 }); break; }
        case 'take': sf.play('bite.take', { pan }); this.cry.sing(mo, { n: 3, max: 1.5, gain: 0.8, muffle: 0.3, pan, tier: T, at: now + 0.02 }); g.duck('music', 0.45, 0.8, now); break;
        case 'hooked': case 'perfect': sf.play(e.state === 'perfect' ? 'bite.perfect' : 'bite.hook', { pan: pan * 0.5 }); this.cry.sing(mo, { max: 4.2, gain: 0.9, muffle: 0.12, pan, tier: T, at: now + 0.38 }); g.duck('music', 0.5, 1.2, now); break;
        case 'early': sf.play('bite.early', { pan }); break; case 'late': sf.play('bite.late', { pan }); break; case 'gone': sf.play('bite.gone', { pan }); break;
      } break;
      case 'tell': { const x = s.move?.need?.[0] ?? 0; g.duck('music', 0.66, 0.5, now); this.cry.gesture(e.tech, this.timbre, { x: x ? -x : pan, tier: T, gain: 0.95, muffle: 0.1 + deep * 0.35, fake: e.fake, rate: 1 }); if (T >= 7) sf.play('whale.blow', { v: 0.22, pan, rate: 0.7 }); break; }
      case 'act': if (e.tech !== 'rhythm' && e.tech !== 'tune' && e.tech !== 'still') sf.play('strike', { v: 0.34, pan, rate: 0.8 }); break;
      case 'sing': { if (s.move?.tech === 'tune' && s.move.target !== undefined) { const semi = s.move.target * 24 - 12; playNote(g, 'xiao', this.line.key.line + 12 + semi, { t: now, d: 1.5, v: 0.4, wet: 0.5, pan, pr: 8, orn: '~' }); playNote(g, 'qs', this.line.key.line + semi, { t: now, d: 1.6, v: 0.6, wet: 0.3, pan, pr: 8 }); } else this.cry.tone(this.timbre, degree(this.cry.key, e.note), 0.34, { gain: e.demo ? 1 : 0.62, pan, tier: Math.min(6, T), pr: 8 }); break; }
      case 'beat': if (e.grade !== 'miss') { this.lastNote = -9; this.note((e.i * 2) % 5, 0.9, e.grade === 'perfect' ? 5 : 0); sf.play('ui.beat', { v: 0.5 }); } else sf.play('nojin', { v: 0.7 }); break;
      case 'counter': {
        if (e.grade === 'miss') { sf.play('judge.miss', { pan: pan * 0.4 }); g.duck('music', 0.6, 0.35, now); break; } const c = Math.max(0, e.combo - 1), p = e.grade === 'perfect'; sf.play(p ? 'judge.perfect' : 'judge.good', { pan: pan * 0.4, up: Math.min(10, c), v: p ? 1 : 0.8 });
        if (p) { const t = this.music.grid(2, 0.4); if (t > now + 0.06) playNote(g, 'bell', degMidi(sf.key, 10 + Math.min(8, c)), { t, d: 0.4, v: 0.26, wet: 0.7, pan: -pan * 0.6, pr: 3 }); } break;
      }
      case 'early': sf.play('judge.early', { at: now + 0.03 }); break; case 'string': if (e.ok) sf.play('judge.string', { at: this.music.grid(2, 0.18), v: 0.8 }); break;
      case 'strike': sf.play(e.hit ? 'strike.hit' : 'strike', { v: 0.55 + 0.35 * Math.min(1, e.power) }); break;
      case 'dmg': if (e.crit && now - this.lastDmg > 0.12) { this.lastDmg = now; sf.play('judge.crit', { v: 0.55, pan }); } break;
      case 'break': sf.play('break', { pan: pan * 0.3 }); g.duck('music', 0.4, 0.5, now); this.music.set({ broken: true }); break;
      case 'breakEnd': if (!s.broken?.spent) sf.play('break.end', { v: 0.8, at: this.music.grid(1, 0.5) }); this.music.set({ broken: false }); break;
      case 'stage': sf.play('stage', { v: e.stage === 3 ? 1 : 0.85 }); if (T >= 6) sf.play('giant.roar', { v: 0.35 + 0.08 * (T - 5), pan, delay: 0.25, rate: 1.25 - 0.06 * (T - 5) }); this.music.set({ stage: e.stage }); break;
      case 'hurt': if (e.v >= 6 && e.src !== 'miss' && e.src !== 'crash' && e.src !== 'cost') sf.play('line.creak', { v: Math.min(1, 0.4 + e.v / 40) }); break; case 'heal': if (e.v >= 3) sf.play('heal', { v: Math.min(1, 0.4 + e.v / 25) }); break;
      case 'zone': if (e.to === 'over') { sf.play('line.over', { v: 0.8 }); } else if (e.to === 'red' && (REG[e.from] ?? 0) < 3) sf.play('line.creak', { v: 0.4 }); else if (e.to === 'slack' && s.phase === 'fight') sf.play('line.slack', { v: 0.7 }); break;
      case 'note': this.note(e.n, 0.9); break; case 'song': sf.play('song', { at: this.music.grid(1, 0.25) }); g.duck('music', 0.6, 0.6, now); break;
      case 'jump': sf.play(e.size > 0.55 || T >= 5 ? 'leap.l' : 'leap.s', { pan, rate: rateOf(T) }); break; case 'splash': { const z = e.size; sf.play(z < 0.12 ? 'splash.xs' : z < 0.3 ? 'splash.s' : z < 0.6 ? 'splash.m' : z < 1.3 ? 'splash.l' : 'splash.xl', { pan, v: 0.85 }); break; }
      case 'skill': sf.play(e.slot === 4 ? 'skill.ult' : 'skill.cast', { v: 0.85 }); if (e.slot === 4) g.duck('music', 0.45, 0.9, now); break; case 'nojin': sf.play('nojin'); break;
      case 'status': if (e.on) { const k = e.id as StatusId, l = this.lastStat.get(k) ?? -9; if (now - l > (k === 'freeze' ? 0.3 : 1.4)) { this.lastStat.set(k, now); sf.play('status.' + k, { pan, v: 0.8 }); } } break;
      case 'buff': if (e.on) { const id = 'ail.' + e.id, l = this.lastStat.get(e.id) ?? -9; if (now - l > 1.2) { this.lastStat.set(e.id, now); if (sf.has(id)) sf.play(id); else sf.play('buff', { v: 0.55 }); } } break;
      case 'fx': if (e.id === 'snap') sf.play('strike.hit', { v: 0.7 }); else if (e.id === 'flip') sf.play('splash.s', { pan }); else if (sf.has(e.id)) sf.play(e.id, { pan: pan * 0.8, v: Math.min(1, 0.55 + 0.35 * (e.v ?? 1)) }); break;
      case 'crash': sf.play('crash.' + ({ rock: 'rock', ice: 'ice', wreck: 'wreck', lava: 'lava', whirl: 'whirl', reef: 'reef' })[e.obstacle], { v: Math.min(1, 0.5 + Math.abs(e.v) / 14), pan: e.who === 'fish' ? pan : 0 }); break;
      case 'mood': sf.play('mood'); break; case 'teach': sf.play('teach', { v: 0.8 }); g.duck('music', 0.6, 0.8, now); break;
      case 'baitStart': sf.play('chain.keep'); this.music.set({ broken: false, hush: true }); break; case 'predator': sf.play('chain.shadow', { v: 0.8 }); break; case 'baitStolen': sf.play('chain.stolen'); break;
      case 'chain': sf.play(e.name ? 'chain.name' : 'chain.link', { delay: 0.1 }); this.ended = false; break;
      case 'landing': sf.play('land.pull'); break; case 'landed': sf.play(T >= 5 ? 'land.big' : 'land.small'); if (T <= 4) sf.play('land.flop', { delay: 0.55, v: 0.7 }); if (e.perfect) sf.play('land.perfect', { delay: T >= 5 ? 0.75 : 0.32, v: 0.9 }); if (s.fish.inst.gold) sf.play('land.gold', { delay: 0.6 }); break;
      case 'end': this.ended = true; switch (e.outcome) { case 'snapped': sf.play('line.snap'); g.duck('music', 0.12, 1.4, now); break; case 'unhooked': sf.play('line.unhook'); g.duck('music', 0.35, 0.9, now); break; case 'released': sf.play(T >= 9 ? 'giant.gone' : 'release'); this.cry.sing(mo, { tier: T, max: 6, gain: 0.7, muffle: 0.4, pan, at: now + 0.9 }); break; case 'fled': case 'spooked': sf.play('bite.gone', { pan }); break; default: } this.music.set({ hush: true, broken: false }); break;
      case 'giant': { const k = e.id + '.' + e.what; if (sf.has(k)) sf.play(k, { pan }); else if (sf.has('giant.' + e.what)) sf.play('giant.' + e.what, { pan }); else if (sf.has(e.what)) sf.play(e.what, { pan }); else { const l = this.lastStat.get(k) ?? -9; if (now - l < 0.8) break; this.lastStat.set(k, now); const [id, v] = guessGiant(e.what.toLowerCase()); sf.play(id, { v, pan, rate: 0.94 + (hash(k) % 13) / 100 }); } break; }
      case 'posture': break;
    }
  }
  /** 新的一场 */
  reset() { this.fish = ''; this.ended = false; this.quietTo = 0; this.lastStat.clear(); }
}
const heat = (c: number) => (c >= 9 ? 2 : c >= 4 ? 1 : 0), rateOf = (t: number) => Math.max(0.7, 1.12 - 0.045 * t);

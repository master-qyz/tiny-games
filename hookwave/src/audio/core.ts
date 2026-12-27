// 发声的全部零件，绑在一个 context 上。实时与离线共用；生命周期与解锁在 index.ts。
import type { EnvState, Motif, RegionDef } from '../core/types';
import type { FightEvent, FightState, Note } from '../sim/fight/api';
import type { MusicScene } from './api';
import { Bank } from './bank';
import { Graph } from './graph';
import { FX_SET, Music, needs, trackOf } from './music';
import { Sfx, recipeSamples } from './sfx';
import { SFX_IDS } from './ids';
import { Cry } from './voice';
import { LOOPS, Line, type LineOpt } from './line';
import { Ambient, type AmbOpt } from './ambient';
import { FightMap } from './fightmap';
import { keyOf } from './theory';
export interface Vols { master: number; music: number; sfx: number; ambient: number }
/** 先要界面与手感，再要其余 */
export const FIRST = ['pick', 'pickLo', 'keyDn', 'keyUp', 'spool', 'snap', 'coin', 'inst:blp', 'inst:mar', 'inst:plk'];
export const REST = ['inst:saw', 'inst:b808', 'inst:vox', 'inst:bel', 'inst:pbas', ...FX_SET, 'kBig', 'kPunch', 'clap', 'scratch', 'rim', ...LOOPS, 'sea', 'wind', 'wake', 'shore', 'lap', 'engine', ...recipeSamples(SFX_IDS), 'gull2', 'whale2', 'iceCrack2', 'roarS', 'inst:gtr', 'inst:whis', 'inst:brs', 'inst:tomz', 'inst:air', 'inst:voh', 'inst:choir', 'inst:rees', 'inst:mgt', 'rain', 'under', 'night', 'crowd'];
/** 音效与鱼的动机常用的乐器，换海时不许清掉 */
const KEEP = new Set(REST.concat(FIRST));
const FIGHTS: MusicScene[] = ['fight', 'big', 'lord', 'giant', 'atlas', 'crescendo', 'expedition'];
const LVL = { music: 0.78, sfx: 0.95, amb: 0.62, line: 0.6 };
export class Core {
  readonly g: Graph; readonly music: Music; readonly sfx: Sfx; readonly cry: Cry; readonly line: Line; readonly amb: Ambient; readonly map: FightMap; private st: FightState | null = null; private lastTick = 0; private vol: Vols = { master: 1, music: 1, sfx: 1, ambient: 1 }; scene_: MusicScene = 'silence';
  constructor(ctx: BaseAudioContext, readonly bank: Bank, public region: RegionDef) {
    const k = keyOf(region.mode); this.g = new Graph(ctx, bank); this.music = new Music(this.g, region); this.sfx = new Sfx(this.g, (n, t) => this.music.tone(n, t), () => this.music.key.tonic); this.cry = new Cry(this.g, k); this.line = new Line(this.g, k); this.amb = new Ambient(this.g, this.sfx); this.map = new FightMap(this.g, this.sfx, this.music, this.cry, this.line); this.volumes(this.vol, 0);
    const ir = 'ir@' + ctx.sampleRate; void bank.ready([ir]).then(() => this.g.setIR(bank.one(ir)!.b));
  }
  volumes(v: Vols, tc = 0.04) { this.vol = v; const c = (x: number) => Math.pow(Math.max(0, Math.min(1, x)), 1.5), g = this.g; if (!tc) { g.out.gain.value = c(v.master); for (const [b, x] of [['music', c(v.music) * LVL.music], ['sfx', c(v.sfx) * LVL.sfx], ['line', c(v.sfx) * LVL.line], ['amb', c(v.ambient) * LVL.amb]] as const) { g.bus[b].dry.gain.value = x; g.bus[b].wet.gain.value = g.bus[b].dl.gain.value = x; } return; } g.ramp(g.out.gain, c(v.master), tc); g.volume('music', c(v.music) * LVL.music, tc); g.volume('sfx', c(v.sfx) * LVL.sfx, tc); g.volume('line', c(v.sfx) * LVL.line, tc); g.volume('amb', c(v.ambient) * LVL.amb * (FIGHTS.includes(this.scene_) ? 0.7 : 1), tc); }
  setRegion(r: RegionDef) { if (r.id === this.region.id) return; this.region = r; const k = keyOf(r.mode); this.cry.key = this.line.key = k; this.music.setRegion(r); this.amb.region(r); this.evict(); }
  /** 只留这片海与通用的乐器，别的海的丢掉，内存才压得住 */
  private evict() { const keep = new Set(KEEP); for (const s of ['sail', 'lord', 'giant', 'harbor', 'home'] as const) { const n = trackOf(s, this.region.id, this.music.key); if (n) for (const x of needs(n.t)) keep.add(x); } const live = [this.music.cur, ...this.music.old]; for (const d of live) if (d) for (const x of needs(d.tr)) keep.add(x); this.bank.keep(keep); }
  scene(s: MusicScene, fade?: number) {
    if (s !== this.scene_) { const f = FIGHTS.includes(s), was = FIGHTS.includes(this.scene_); this.scene_ = s; if (f !== was) this.volumes(this.vol, 0.5); if (!f) { this.st = null; this.map.reset(); this.amb.quiet(1); } else this.amb.quiet(0.45); }
    this.music.play(s, fade); // 顺手把可能接着要的备好，免得换场时等采样
    if (s === 'sail') for (const x of ['lord', 'giant'] as const) { const n = trackOf(x, this.region.id, this.music.key); if (n) this.bank.want(needs(n.t)); }
    this.amb.scene = s;
  }
  /** 航速与昼夜也影响配乐层次 */
  ambient(e: EnvState, o: AmbOpt) { const sp = Math.min(1, o.speed / 11), n = e.slot === 'night' ? 1 : e.slot === 'dusk' ? 0.5 : 0; if (sp > 0.2 && this.music.casting) this.music.cast(false); if (Math.abs(sp - this.music.speed) > 0.06 || Math.abs(n - this.music.night) > 0.1) { this.music.speed = sp; this.music.night = n; this.music.apply(0.8); } this.amb.tick(e, o); this.tick(); }
  setLine(on: boolean, o?: LineOpt) { this.line.set(on, o); this.tick(); }
  note(n: Note, v?: number) { this.map.note(n, v); }
  motif(m: Motif, o?: { gain?: number; muffle?: number; pan?: number; rate?: number }) { const l = this.cry.sing(m, o); this.g.duck('music', 0.6, Math.min(3, l), this.g.now); }
  play(id: string, o?: { v?: number; pan?: number; rate?: number; delay?: number }) { if (id.startsWith('thunder.')) this.amb.thunderBy = this.g.now; else if (id === 'cast.windup' || id === 'cast.whoosh') this.music.cast(true); else if (id === 'boat.undock' || id === 'boat.sail') this.music.cast(false); return this.sfx.play(id, o); }
  fight(e: FightEvent, s: FightState) { this.st = s; this.map.on(e, s); }
  private tick() { const t = this.g.now, dt = Math.min(0.1, t - this.lastTick); if (dt <= 0) return; this.lastTick = t; if (this.st) this.map.tick(dt, this.st); }
  pump(ahead = 0.35) { this.music.pump(this.g.now + ahead); this.tick(); }
  dispose() { this.music.dispose(); this.line.dispose(); this.amb.dispose(); this.g.dispose(); }
}

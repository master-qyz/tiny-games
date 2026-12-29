// 声音只当反馈：越快鼓点越密，甩上天那一刻全抽掉，落到手里一声重低音，音乐满编砸回来。
// 采样、配乐、总线都用 src/audio 现成的；马达、风、线的警报、五种前兆在 engine-sound.ts。
import { clamp, smooth } from '../src/core/math';
import type { EnvState } from '../src/core/types';
import type { MusicScene } from '../src/audio/api';
import type { Voice } from '../src/audio/graph';
import type { Core } from '../src/audio/core';
import type { SfxId } from '../src/audio/ids';
import { playNote } from '../src/audio/perform';
import { createAudio } from '../src/audio/index';
import type { RideEvent, RideState } from './api';
import { Hull, Kit, Par, type ShotId } from './engine-sound';
import { FISH } from './spec';

interface Say { v?: number; rate?: number; pan?: number; /** 晚几秒 */ t?: number; /** 9 必须听见，6 平常，3 可以让路 */ pr?: number; /** 乐音往上挪几级 */ up?: number; wet?: number; /** 只响这么久，收得干净 */ d?: number }
/** 一小节十六格，谁先响：数越小越早进来，越快进来的越多 */
const BEAT = [0.12, 0.8, 0.5, 0.92, 0.3, 0.74, 0.42, 0.86, 0.18, 0.7, 0.55, 0.9, 0.36, 0.62, 0.24, 0.78], HAND = ['conH', 'shk', 'conL', 'shk', 'shk', 'conH', 'conH', 'shk', 'conL', 'shk', 'conH', 'shk', 'shk', 'conH', 'conL', 'conH'];
/** 一局里全部要响的事都从这里过。绑在一个 Core 上，离线自检也直接用它 */
export class Desk {
  hull: Hull | null = null; private q: RideEvent[] = []; private at: MusicScene | '' = ''; private last = 0; private busy = 0; private lit = false; private lock = -1; private wins = 0; private sea: Voice | null = null;
  /** 满编到这一刻为止 */ private party = 0; private stage = 1; private stageT = 0; private slot = -1; private mu = -1; private muT = 0; private skipY = 0; private suck = false; /** 还在响的单发声有几件 */ private crowd = 0; private wound = false; /** 大鱼蹿起来的时刻与几秒后咬到（世界时间） */ private bite0 = 0; private bite1 = 0; private tone: Par; /** 供自检：丢掉的次要声 */ dropped: string[] = [];
  constructor(readonly core: Core, private kit: Kit, private scene: (s: MusicScene, fade: number) => void) { this.tone = new Par(core.g.bus.music.tone.frequency, 25); }
  event(e: RideEvent) { this.q.push(e); }
  private has(k: RideEvent['k']) { for (const e of this.q) if (e.k === k) return true; return false; }
  /** 同一刻挤进来的声音越多，后来的越轻，次要的干脆不响 */
  private say(id: ShotId | SfxId, o: Say = {}) {
    const g = this.core.g, pr = o.pr ?? 6; if (pr < 9 && (this.busy > (pr < 5 ? 2.5 : 5.5) || this.crowd > (pr < 5 ? 10 : 15))) { if (this.dropped.length < 400) this.dropped.push(id); return; } const v = (o.v ?? 1) * (pr >= 9 ? 1 : 1 / (1 + 0.14 * this.busy)); this.busy += pr >= 9 ? 1.4 : 1;
    if (this.kit.has(id)) { const b = this.kit.m.get(id); if (b) g.start(b, { t: g.now + (o.t ?? 0), v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined }); } else this.core.sfx.play(id, { v, rate: o.rate, pan: o.pan, delay: o.t, up: o.up, pr });
  }
  private side(x: number, z: number, s: RideState) { const dx = x - s.boat.x, dz = z - s.boat.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * Math.cos(s.ref) - dz * Math.sin(s.ref)) / d, -1, 1) * 0.75; }
  /** 每帧。先把这一帧的事一起排开，再调一直响着的几层和配乐 */
  frame(s: RideState) {
    const c = this.core, g = c.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; this.busy = Math.max(0, this.busy - dt * 14); let n = 0; for (const v of g.voices) if (!v.tag && !v.dead && v.t0 <= now && v.t1 > now) n++; this.crowd = n; if (!this.hull && this.kit.ready) this.hull = new Hull(c, this.kit);
    const f = s.fish, pan = f ? this.side(f.x, f.z, s) : 0, size = f ? clamp(Math.pow(f.draw / 3.3, -0.25), 0.74, 1.25) : 1; for (const e of this.q) this.on(e, s, pan, size); this.q.length = 0;
    if (!this.sea) { const b = g.bank.one('sea'); if (b) this.sea = g.start(b, { v: 0.5, att: 1.5, dur: Infinity, bus: 'amb', pr: 9, tag: 'sea' }); }
    const flash = s.phase === 'fight' && f ? f.flash : 0; if (flash > 0.02 && !this.lit) { this.lit = true; this.say('ting', { pan: pan * 0.5, rate: size > 1 ? 1.12 : size < 0.85 ? 0.89 : 1, pr: 9, wet: 0.35 }); } else if (flash <= 0) this.lit = false;
    if (s.cast.lock !== this.lock) { if (s.cast.lock >= 0 && this.lock < 0 && s.phase === 'cruise') this.say('mood', { v: 0.9 }); this.lock = s.cast.lock; }
    const aim = s.phase === 'cast' || (s.phase === 'cruise' && s.cast.k > 0.12); if (aim && !this.wound && s.phase === 'cruise') this.say('cast.windup', { v: 0.8 }); this.wound = aim;
    // 打水漂，一下一下拍过去
    if (s.phase === 'dizzy' && f) { if (this.skipY > 0.07 && f.y <= 0.07) this.say('chop', { v: 0.5 + 0.4 * s.charge, rate: size * (1.1 + 0.4 * s.charge), pan, pr: 3 }); this.skipY = f.y; }
    // 线：张力越高唱得越高，一招快做成了再往上走
    if (this.hull?.off) this.hull.rest(false); this.hull?.tick(s, pan); const l = s.line, on = l.mode === 'tight' && !!f && s.phase !== 'caught'; c.setLine(on, on ? { note: 10 * l.tension + (f.act !== 'swim' && f.phase === 'go' ? 7 * f.k : 0), tension: clamp(l.tension * 0.62 + l.heat * 0.24, 0, 1), vib: clamp(0.15 + 0.85 * smooth(0.45, 1, l.heat)), pan, reel: l.tension > 0.35 ? 0.8 : -0.6 } : undefined); this.music(s, now, dt, aim);
  }

  // ───── 配乐 ─────
  private go(sc: MusicScene, fade: number) { if (sc === this.at) return; this.at = sc; this.scene(sc, fade); this.core.pump(); this.slot = -1; }
  /** 离落手（或被抢走）还有几秒真实时间；看样子接不住就返回很大的数 */
  private due(s: RideState) { const a = s.air; if (!a) return 9; const go = !!a.steal?.go; return go || a.over || a.bounce === 2 || Math.abs(a.off) < a.r ? ((go ? this.bite0 + this.bite1 : a.dur) - a.t) / Math.max(0.15, s.slow) : 9; }
  /** 新开一局：把上一局留下的念头清掉，正在响的由它们自己收尾 */
  reset() { this.q.length = 0; this.party = 0; this.stage = 1; this.stageT = this.muT = 0; this.mu = this.lock = -1; this.suck = this.lit = this.wound = false; this.wins = 0; this.core.music.set({ stage: 1, broken: false, hush: false, chain: 0 }); }
  private music(s: RideState, now: number, dt: number, aim: boolean) {
    const M = this.core.music, f = s.fish, big = f?.id === 'whaleshark' || !!s.air?.over || s.air?.steal?.go === true && s.air.steal.id === 'whaleshark', P = s.phase, l = s.line, fast = clamp((s.boat.speed - 8) / 12);
    // 甩上天：全抽掉。排一拍要八十毫秒，所以赶在落手之前起拍，正好和重低音一起砸下
    if (P === 'air') {
      const left = this.due(s), taken = !!s.air?.steal?.go; if (left < (taken ? 0.11 : 0.085) + dt / 2) { if (this.at === 'silence') { M.set({ stage: 3, broken: !taken, hush: false, chain: s.chain }); this.stage = 3; this.go(big ? 'lord' : 'fight', 0.01); this.party = now + 4.6; } } else if (left > 0.4 || left > 8) this.go('silence', 0.07);
      if (left < 0.5 && !this.suck) { this.suck = true; const b = this.core.g.bank.one('revc'); if (b) this.core.g.start(b, { v: 0.5, off: Math.max(0, 1.6 - left), pr: 7, bus: 'music' }); } return;
    }
    this.suck = false; const war = P === 'hook' || P === 'fight' || P === 'dizzy', I = war ? (P === 'dizzy' ? 0.35 + 0.65 * s.charge : 0.2 + 0.5 * fast + (f && f.act !== 'swim' && f.phase === 'go' ? 0.2 : 0) + 0.12 * (s.chain - 1) + 0.1 * smooth(0.6, 1, l.heat)) : 0.08 + 0.42 * fast + 0.2 * s.boat.surge;
    if (s.calm > 0 && P === 'cruise' && now > this.party - 2.4) { this.party = 0; this.go('silence', 1.6); this.stage = 1; this.tone.to(20000, 0.3, now); return; } // 海静下来：鼓和曲子都收掉，只剩水声和马达
    if (war) { if (this.party || M.mood.broken) { this.party = 0; M.set({ broken: false }); } this.go(big ? 'lord' : 'fight', 0.02); }
    else if (P === 'caught') { if (this.at !== 'fight' && this.at !== 'lord') { M.set({ stage: 3, broken: true, hush: false }); this.go(big ? 'lord' : 'fight', 0.01); } if (!this.party) this.party = now + 4.6; }
    else if (now > this.party || P === 'lost' || aim) { this.party = 0; this.go('sail', 0.3); M.cast(aim); }
    // 整首歌再过一道闸：拉着敞亮，松手隔了一层水，蓄力时一点点拧开
    this.tone.to(P === 'dizzy' ? 500 * Math.pow(2, 5 * s.charge) : war && !this.party ? 1000 * Math.pow(2, 4.2 * smooth(0.1, 0.5, l.tension)) : 20000, 0.07, now);
    // 段落的层数隔一小节才换一次，换上去时自带一串过门
    if (war) {
      const want = I > 0.74 ? 3 : I > 0.46 ? 2 : 1; if (want !== this.stage && now > this.stageT && (want > this.stage || I < (this.stage === 3 ? 0.62 : 0.36))) { this.stage = want; this.stageT = now + 2.2; } const hush = P === 'dizzy', m = M.mood; if (m.stage !== this.stage || m.hush !== hush || m.chain !== s.chain) M.set({ stage: this.stage as 1 | 2 | 3, hush, chain: s.chain }); M.tension(0.45 + 0.42 * smooth(0.6, 1, l.heat));
    } else if (this.at === 'sail' && now > this.muT) { const v = 0.3 + 0.7 * fast; if (Math.abs(v - this.mu) > 0.08) { this.mu = v; this.muT = now + 0.3; M.speed = v; M.apply(0.6); } }
    this.drums(now, clamp(I), P === 'dizzy' ? s.charge : 0);
  }
  /** 手鼓跟着船速加密：慢时一小节三四下，最快时十六格全满；蓄力时变成一串越来越密的滚奏 */
  private drums(now: number, I: number, roll: number) {
    const c = this.core, b = c.music.beat(now), g = c.g; if (!b) { this.slot = -1; return; } const step = 60 / b.bpm / 4, p = b.pos * 4, to = Math.floor(p + 0.13 / step); if (this.slot < p - 2 || this.slot > to + 2) this.slot = Math.floor(p);
    while (this.slot < to) { const k = ++this.slot, t = now + (k - p) * step, i = ((k % 16) + 16) % 16; if (t < now - 0.01) continue; const hit = (id: string, at: number, v: number, rate = 1) => { const x = g.bank.one(id); if (x) g.start(x, { t: at, v, rate, bus: 'music', pr: 2, tag: 'hand', pan: i & 1 ? 0.3 : -0.25 }); };
      if (roll > 0.02) { hit('clap', t, 0.1 + 0.2 * roll, 1 + 0.3 * roll); if (roll > 0.45) hit('clap', t + step / 2, 0.08 + 0.18 * roll, 1 + 0.32 * roll); } else if (I > BEAT[i]!) { hit(HAND[i]!, t, 0.28 + 0.34 * I + (i % 4 ? 0 : 0.08)); if (I > 0.82 && i % 4 === 3) hit(HAND[i]!, t + step / 2, 0.32); if (I > 0.9 && i % 8 === 6) hit('tomH', t, 0.3); } }
  }

  // ───── 一件一件的事 ─────
  private on(e: RideEvent, s: RideState, pan: number, size: number) {
    const g = this.core.g, h = this.hull;
    switch (e.k) {
      case 'throw': this.say('cast.whoosh', { v: 0.9 }); break;
      case 'plop': this.say('cast.plop', { v: e.hit ? 0.5 : 0.9, pan: this.side(e.x, e.z, s) }); break;
      case 'bite': { this.wins = 0; const t = this.has('plop') || this.has('steal') ? 0.07 : 0; this.say('bite.hook', { t, pan: pan * 0.5, pr: 9 }); if (!this.has('steal')) this.say('bite.take', { t, v: 0.8, rate: size }); if (e.id === 'whaleshark') { this.say('sub', { t, v: 0.7, rate: 0.8 }); this.say('whale.song', { t: t + 0.35, v: 0.8 }); } break; }
      // 前兆：五种声音各走各的路。横冲是往一边挪的两声唰，狂奔是越敲越快的蹄子，跃出往上滑，冲船是低低的几步，下扎往下沉
      case 'act': g.duck('music', 0.32, 0.42); h?.hush(0.45, 0.45); if (e.id === 'cut') { this.say('slash', { rate: size, pan: -0.1 * e.side, pr: 9 }); this.say('slash', { t: 0.13 / size, rate: size * 1.16, pan: 0.85 * e.side, pr: 9 }); } else this.say(e.id === 'run' ? 'gallop' : e.id === 'leap' ? 'up' : e.id === 'charge' ? 'stalk' : 'down', { v: e.id === 'run' ? 1.15 : 1, rate: size, pan: e.id === 'charge' ? 0 : e.id === 'run' ? 0.5 * e.side : pan * 0.6, pr: 9 }); break;
      case 'go': if (e.id === 'cut') this.say('slash', { v: 0.6, rate: 0.74 * size, pan: pan * 1.2, pr: 6 }); else if (e.id === 'run') this.say('skill.wind', { v: 0.5, rate: 0.9 * size, pan }); else if (e.id === 'charge') this.say('water.bulge', { v: 0.8, rate: size, pan }); else if (e.id === 'dive') this.say('water.dive', { v: 0.8, rate: size, pan }); break;
      case 'win': this.wins++; this.say('judge.perfect', { up: Math.min(6, this.wins - 1), pr: 9, pan: pan * 0.3, t: this.has('pop') ? 0.09 : 0 }); if (e.id === 'charge') this.say('whoosh', { v: 0.9, pan: -pan }); break;
      case 'miss': if (!this.has('ram') && !this.has('over')) this.say('judge.miss', { v: e.wrong ? 0.75 : 0.4 }); break;
      case 'whip': this.say('whip', { v: 1.35, pan: pan * 0.5, pr: 9, rate: size }); if (e.sweet) this.say('judge.crit', { v: 0.7, t: 0.1 }); g.duck('music', 0.5, 0.4); break;
      case 'slam': { const v = e.sweet ? 1 : 0.8; this.say('slap', { v, rate: size * 0.95, pan, pr: 9 }); this.say('sub', { v: (e.size > 6 ? 1 : 0.5) * v, rate: e.size > 6 ? 0.8 : 1.25, d: e.size > 6 ? undefined : 0.3, pr: 9 }); this.say(e.size > 3 ? 'splash.xl' : 'splash.l', { t: 0.03, v: 0.85, rate: size, pan }); break; }
      case 'leave': { if (this.has('snatch')) break; const quiet = this.has('toss') || this.has('win') || this.has('bite') || this.has('lunge') || this.has('pop'); this.say(e.size > 3 ? 'leap.l' : 'leap.s', { v: quiet ? 0.6 : 0.95, t: quiet ? 0.05 : 0, rate: size, pan: this.side(e.x, e.z, s), pr: 3 }); break; }
      case 'splash': this.say(e.size > 3 ? 'splash.l' : e.size > 1.2 ? 'splash.m' : 'splash.s', { rate: size, pan: this.side(e.x, e.z, s), v: 0.85, pr: 3 }); break;
      // 先呼地翻过去，再整个拍在水面上
      case 'over': h?.choke(0.9); g.duck('music', 0.3, 0.7); this.say('line.over', { v: 1.1, pr: 9 }); this.say('whoosh', { t: 0.03, v: 0.9, rate: 0.8 }); this.say('sub', { t: 0.16, v: 0.7, rate: 1.2, d: 0.35, pr: 9 }); this.say('slap', { t: 0.16, v: 1.1, rate: 0.7, pr: 9 }); this.say('splash.xl', { t: 0.2, v: 0.8 }); break;
      case 'snap': this.say('line.snap', { pr: 9 }); this.core.music.tape(); break;
      case 'spit': this.say('cork', { pr: 9, pan }); this.say('bite.gone', { t: 0.12 }); this.core.music.tape(); break;
      case 'ram': h?.choke(0.8); g.duck('music', 0.3, 0.6); this.say('slap', { pr: 9, rate: 0.74 }); this.say('sub', { pr: 9, v: 0.8, rate: 1.1 }); this.say('crash.wreck', { t: 0.04, v: 0.55 }); this.say('splash.l', { t: 0.12, v: 0.7 }); break;
      case 'bump': h?.thud(1); this.say('crash.reef', { v: 0.85, pan: this.side(e.x, e.z, s) }); this.say('boat.bump', { v: 0.7 }); break;
      case 'boost': this.say('skill.wind', { v: 0.95, pr: 9, t: 0.03 }); this.say('chop', { v: 0.8, rate: 0.7 }); break;
      case 'pop': this.say('cork', { pr: 9, rate: size, pan }); this.say('water.surface', { t: 0.05, v: 0.8, rate: size, pan }); break;
      // 又挂上一条，音就高一级
      case 'mate': this.say('chop', { v: 0.7, rate: 1.4, pan }); this.note('mar', 4 + e.n, 0.42, 0.02); break;
      case 'dizzy': this.say('judge.early', { t: this.has('slam') ? 0.22 : 0.04, pr: 9 }); this.say('status.drunk', { t: 0.3, v: 0.9 }); break;
      case 'full': this.say('skill.ready', { v: 0.9, pr: 9 }); this.say('ting', { t: 0.14, rate: 1.335, pr: 9, wet: 0.35 }); break;
      case 'toss': this.say('whip', { pr: 9, v: e.full ? 1.5 : 1.2, rate: size * 0.9 }); this.say('sub', { pr: 9, v: 0.5 + 0.35 * e.power, rate: 1.5, d: 0.26 }); this.say('skill.wind', { t: 0.1, v: 0.75, rate: size }); if (e.full) this.say('ting', { t: 0.12, rate: 1.335, pr: 9, wet: 0.4 }); break;
      // 到顶：只有两粒星星似的光点
      case 'apex': if (!s.air?.over) { this.note('bel', 12, 0.26, 0.05, 1, 0.85); this.note('bel', 14, 0.18, 0.22, 1.2, 0.85); } break;
      case 'unhook': { const t = this.has('catch') ? 0.4 : 0; this.say('line.unhook', { t, v: t ? 0.4 : 0.85 }); this.say('cast.reset', { t: t + 0.1, v: 0.6 }); break; }
      case 'bounce': this.suck = false; this.say('boing', { pr: 9, rate: size, pan }); this.say('splash.m', { v: 0.8, rate: size, pan }); break;
      // 黑影浮上来：只有低音的话手机放不出来，叠几步脚步似的
      case 'shade': this.say('chain.shadow', { v: 0.36, pr: 9 }); this.say('stalk', { v: 0.4, rate: 0.8, pr: 9, wet: 0.35 }); break;
      case 'lunge': { const late = this.has('snatch'), a = s.air; this.bite0 = a?.t ?? 0; this.bite1 = (a?.bounce ? 0.32 : 0.17) * (a?.dur ?? 1); const z = clamp(Math.pow((s.air?.steal?.draw ?? 3.3) / 3.3, -0.25), 0.74, 1.25); this.say('leap.l', { v: late ? 0.7 : 1, t: late ? 0.14 : 0, rate: z, pan: this.side(e.x, e.z, s), pr: late ? 6 : 9 }); if (!late) this.say('water.bulge', { v: 0.8, rate: 1.3 * z }); break; }
      // 连环越长，这三声越高
      case 'steal': this.say('gulp', { pr: 9, rate: size }); this.say('sub', { pr: 9, v: 0.75, rate: 1.1 }); for (let i = 0; i < 3; i++) this.note('plk', 3 + 2 * i + Math.min(5, e.chain - 2), 0.6, 0.3 + 0.07 * i, 0.5); break;
      case 'snatch': this.say('gulp', { t: 0.8, v: 0.7, rate: 1.2 }); this.say('judge.string', { t: 0.3, v: 0.9, pr: 9 }); break;
      case 'catch': this.caught(e.id, e.grade, s, size); break;
      case 'overhead': this.say('pass', { pr: 9, wet: 0.3 }); this.say('whale.song', { t: 0.45, v: 1, rate: 0.85, pr: 9 }); break;
      case 'calm': this.say('gull', { t: 1.2, v: 0.5, pan: -0.5 }); this.say('dolphin', { t: 3.2, v: 0.6, pan: 0.5 }); break;
      case 'soar': this.say('cast.whoosh', { v: 0.8, rate: e.peak ? 0.8 : 0.95 }); this.say('splash.m', { v: 0.6, rate: 0.9 }); if (e.peak) { this.note('plk', 7, 0.6, 0, 0.5); this.note('plk', 11, 0.6, 0.09, 0.5); } break;
      case 'wave': this.say('water.wall', { t: 0.25, v: 1, pr: 9 }); break;
      case 'land': if (e.v > 0.12) { h?.thud(e.v); this.say(e.v > 0.45 ? 'slap' : 'chop', { v: 0.35 + 0.65 * e.v, rate: 0.7, pr: 5 }); if (e.v > 0.45) this.say('boat.slam', { v: 0.5 + 0.6 * e.v, pr: 5 }); } break;
      case 'done': break;
    }
  }
  private note(i: 'mar' | 'bel' | 'plk', n: number, v: number, t = 0, d = 0.4, wet = 0.3) { const g = this.core.g; playNote(g, i, this.core.music.tone(n), { t: g.now + t, d, v, wet, pr: 6 }); }
  /** 落手：重低音和一记脆的同时砸下，三档的差别在后面那串音上 */
  private caught(id: string, grade: 'perfect' | 'good' | 'ok', s: RideState, size: number) {
    const big = id === FISH.whaleshark.id, n = s.caught?.n ?? 1; this.hull?.thud(1); this.say('sub', { pr: 9, v: big ? 1.15 : 1, rate: big ? 0.78 : 1 }); if (!big) this.say('slap', { pr: 9, v: 1.15, rate: size });
    const t = big ? 0.55 : 0.12; if (big) this.say('land.gold', { t, v: 0.9, pr: 9 }); else if (grade === 'perfect') this.say('land.perfect', { t, pr: 9 }); else if (grade === 'good') this.say('land.small', { t, v: 0.95 }); else { this.note('mar', 2, 0.5, t); this.note('mar', 5, 0.5, t + 0.12); }
    if (n > 1) for (let i = 1; i < Math.min(9, n); i++) { this.say('chop', { t: 0.1 + i * 0.055, v: 0.6, rate: 1.1 + 0.05 * i, pan: i & 1 ? 0.35 : -0.35, pr: 9 }); } else if (!big) this.say('land.flop', { t: 0.55, v: 0.8 });
    if (s.caught?.record) this.say('gain.record', { t: 0.8, v: 0.6 });
  }
  /** 画面停了：马达、风、线都收住，下一帧来了自己接上 */
  rest() { if (!this.hull || this.hull.off) return; this.hull.rest(true); this.core.setLine(false); }
  dispose() { this.hull?.dispose(); this.hull = null; }
}

export class Sound {
  readonly a = createAudio(); private kit = new Kit(); private desk: Desk | null = null;
  /** 没点开始就先把这片海的采样备好；画面停住不走时（显卡被收走、弹出提示），一直响着的几层也要停，免得马达空响 */
  constructor() { this.a.scene('sail', 0.6); if (typeof window !== 'undefined') window.setInterval(() => { if (performance.now() - this.beat > 700) this.desk?.rest(); }, 350); }
  private beat = 0;
  unlock() { this.a.unlock(); }
  mute(v: boolean) { this.a.setVolumes({ master: v ? 0 : 0.9, music: 0.62, sfx: 1, ambient: 0.8 }); }
  /** src/audio 只交出一层薄接口，马达这些要接在它的总线上才能一起静音、一起挂起，所以从里面取。中断后它会换一个新的，跟着换 */
  private get live(): Desk | null { const c = (this.a as unknown as { core?: Core | null }).core ?? null; if (c !== (this.desk?.core ?? null)) { this.desk?.dispose(); this.desk = c ? new Desk(c, this.kit, (s, f) => this.a.scene(s, f)) : null; } return this.desk && (this.desk.core.g.ctx as AudioContext).state === 'running' ? this.desk : null; }
  /** 新开一局 */ reset() { this.live?.reset(); }
  event(e: RideEvent, s: RideState) { void s; this.live?.event(e); }
  frame(s: RideState, env: EnvState) { void env; this.beat = performance.now(); this.live?.frame(s); }
}

// 声音。只读规则的状态与事件，把每件事排开。规矩五条：
// 一，配乐之外不叠任何节拍乐器，也不垫弦乐长音；紧张感交给配乐自己的分层，和手上这套家伙自己的动静；
// 二，一次只听一条鱼：钩上的那条，没钩着时是离饵最近、正盯着饵的那条。别的鱼只有很轻的水声，全场一起限流；
// 三，真撞上了才有撞击声，一件一声，同类隔得开；
// 四，搏斗里线、竿、渔轮是主角，压得住歌：绷到五成跟歌一般响，八成往上明显盖过去，被大鱼拖着出线时最响；歌自己往下让。只用真钓鱼的那几样：棘爪嗒嗒嗒（看手摇多快）、泄力盘咔咔咔、线嗡嗡抖、竿身嘎——吱、突然吃上劲咚——嘣、快断时线丝啪啪地裂。全是短响，不许有拖长的音、往上滑的调子。松手立刻干净。撞船、断线、金光、到手来了，它们也得让；
// 五，揭晓越值钱越沉得住气：先静，后亮。静的那一下别的都得让开。
// 采样、配乐、总线用 src/audio 现成的；原料在 sound-bank，一直响着的几层在 sound-rig。
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { MusicScene } from '../src/audio/api';
import type { Core } from '../src/audio/core';
import type { Voice } from '../src/audio/graph';
import { Rand } from '../src/audio/dsp/core';
import { createAudio } from '../src/audio/index';
import { playNote } from '../src/audio/perform';
import { Par, type ShotId } from '../ride/engine-sound';
import type { Coat, FishState, RevealHow, SeaEvent, SeaState, Temper } from './api';
import { FACE } from './map';
import { Shop, type Mine } from './sound-bank';
import { EAR, Rig, type Ear } from './sound-rig';
import { feel, type Feel } from './feel';
import { G } from './spec';
import { Boom } from './audio/boom';
import { LATER, pick, type Tune } from './audio/songs';
import { needs, trackOf } from '../src/audio/music';
export { Shop } from './sound-bank';

/** 每种脾气一个小动机：收上船时唱一遍。乐器、和弦第几音、隔多久 */
const TUNE: Record<Temper, [i: 'mar' | 'bel' | 'plk' | 'brs', n: number[], gap: number, v: number]> = { plain: ['brs', [0, 0, 2], 0.17, 0.3], double: ['plk', [5, 5, 9, 9, 12], 0.095, 0.42], feint: ['bel', [9, 6, 11, 8], 0.12, 0.3], dive: ['brs', [4, 2, -3], 0.21, 0.32], high: ['mar', [5, 9, 14], 0.1, 0.4], skip: ['mar', [10, 10, 10, 12], 0.09, 0.4] };
/** 撞击五件：同一件至少隔几秒 */
const HIT = { knock: 0.7, stone: 0.7, flat: 0.55, belly: 0.5, pat: 0.3 };
/** 就算不是正听着的那条，也得听见的事 */
/** 受击的六种打法，洗乱了轮着放，不连着重样：咻用哪个音色、多响、快慢；跟几粒亮音，各落在多高（音名号，都在同一带，谁也不比谁高出一截）、隔多久；用什么敲 */
const HITS: readonly { z: Mine; v: number; r: number; n: readonly number[]; gap: number; i: Inst; k: number }[] = [
  { z: 'zing', v: 1, r: 0.88, n: [63, 68, 75], gap: 0.026, i: 'mar', k: 1 }, { z: 'zing2', v: 1.1, r: 1, n: [68, 75], gap: 0.034, i: 'mar', k: 1.1 }, { z: 'zing3', v: 1, r: 0.9, n: [63, 70, 73], gap: 0.02, i: 'plk', k: 0.9 },
  { z: 'zing2', v: 1.15, r: 0.92, n: [70, 63, 73], gap: 0.03, i: 'mar', k: 1 }, { z: 'zing', v: 0.9, r: 0.8, n: [73], gap: 0, i: 'plk', k: 1.1 }, { z: 'zing3', v: 1.35, r: 0.96, n: [66, 73], gap: 0.045, i: 'mar', k: 1.1 }];
const OWN = new Set<SeaEvent['k']>(['catch', 'bite', 'steal', 'spook', 'nibble', 'gulp', 'set', 'gold', 'slip', 'hoist', 'glint', 'bare', 'reveal', 'lock']);
/** 星辰亮开前的一粒粒星点，跟鱼身上那几颗一起亮：第几秒、往上第几级、哪边。先稀后密，越来越高 */
const STARS: readonly (readonly [number, number, number])[] = [[0.47, 1, -0.5], [0.57, 3, 0.55], [0.64, 0, -0.1], [0.71, 2, 0.75], [0.77, 4, -0.7], [0.83, 3, 0.2], [0.88, 5, 0.6], [0.93, 4, -0.35], [0.98, 6, 0]];
/** 亮开之前静几秒：稀有、星辰。跟海里那条走同一张表：花色刚从头上亮起来、还没铺到尾巴，声音就铺开 */
const HUSH = { 2: G.show.open[2] - 0.33, 3: G.show.open[3] - 0.1 } as const;
/** 和弦里的一三五，一路往上数 */
const CHORD: readonly number[] = [0, 1, 2, 5, 6, 7, 10, 11, 12, 15, 16, 17, 20, 21, 22];
/** 采样 ting 原来的音：D7 */
const TING = 98;
/** 在船底下那一段；抢食还剩 t 秒时有多凶：前十秒足足的，后八秒慢慢收；音高折进一个八度 */
const UNDER = (f: FishState) => f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise', FADE = (t: number) => smooth(0, 8, t), c12 = (n: number) => ((Math.round(n) % 12) + 12) % 12;
type Inst = 'mar' | 'bel' | 'plk' | 'brs' | 'blp' | 'saw' | 'choir' | 'air';
interface Say { v?: number; rate?: number; pan?: number; /** 晚几秒 */ t?: number; /** 9 必须听见，6 平常，3 可以让路 */ pr?: number; wet?: number; /** 只响这么久 */ d?: number; /** 低通，隔着水、隔得远；送进回声多少 */ lp?: number; dly?: number; /** 同一声至少隔几秒 */ gap?: number; tag?: string }
/** 台子上的事，由外头（audio.ts）照分镜机每帧写好，这里只照着来。不写就是样片那样：一直在海上、一直放出海那首 */
export interface Place {
  /** 没鱼的时候放哪首；silence 就是一声不放，咬了钩也不自己起歌 */ tune: Exclude<Tune, 'fight'>; /** 咬了钩也先别进副歌（小时候钓的那几条小鱼，让清早那首接着走） */ gentle: boolean;
  /** 画面的右边是世界里的哪边 */ rx: number; rz: number; /** 马达开着几成、是不是大的、脚下有没有船 */ motor: number; big: number; hull: number;
  /** 人在岸上、在看近镜头，海里停住了：马达、水声、线全收住 */ land: boolean; /** 海的底噪留几成；有没有海鸥叫（夜里没有） */ bed: number; gulls: boolean;
  /** 歌从音箱里放：离得多近、在哪边；音箱开着没有 */ boom: number | null; boomPan: number; power: boolean;
}
export const PLACE = (): Place => ({ tune: 'sail', gentle: false, rx: 1, rz: 0, motor: 1, big: 0, hull: 1, land: false, bed: 1, gulls: true, boom: null, boomPan: 0, power: true });
/** 绑在一个 Core 上，离线自检也直接用它 */
export class Desk {
  rig: Rig | null = null; private q: SeaEvent[] = []; private at: Tune | '' = ''; private boom: Boom; private last = 0; private bed: { v: Voice; p: Par } | null = null; private tone: Par; private push: Par; private gaps = new Map<string, number>(); private rnd = new Rand(41); private ear: Ear = EAR(); /** 画面的右边是世界里的哪边：镜头能左右转，每帧跟着换 */ private rx = 1; private rz = 0; /** 采样库里的单件先过一道低切再进总线 */ private box: BiquadFilterNode; /** 歌过的一道中频：手上绷紧时把一千到五千赫兹让出来 */ private notch: BiquadFilterNode; private give: Par; private loud = 0; /** 供自检：让了路的声音 */ dropped: string[] = [];
  /** 此刻只听它：编号；上一帧这一秒里响过几声 */ private lead = 0; private recent: number[] = [];
  /** 沙丁：这一把捞了几条、响过几声、下一声最早何时 */ private got = 0; private rung = 0; private ringT = 0;
  /** 线：上一帧多长、净收多快；它上回歇着是几时、上一刻是使劲还是歇着 */
  private len = 0; private rate = 0; private tookT = -9; private side: Feel['mode'] = 'none'; /** 够得着没有、潜下去过没有；侧着拽动了、那声哗响过没有；挣脱了正往下掉、要噗通一声 */ private near = false; private under = false; private carved = false; private shed = false;
  private stage = 1; private stageT = 0; private party = 0; private hot = 0; private mu = -1; private muT = 0; private fillT = -99; private flapT = 0; private gullT = 14; private dipT = -9;
  /** 正往上顶的那声渐强；破水那一刻音乐敞开到几时；回马枪回头几次了；滑头虚晃过没有、另一侧那声响过没有；大浪到船边那声响过没有 */ private surge: Voice | null = null; /** 飞天一拽时水底下轰上来的那声，破水就掐掉 */ private boil: Voice | null = null; private openT = 0; private again = 0; private faked = false; private swoop = false; private crest = false;
  /** 甩竿：上一刻在蓄力没有、走过几个十米、蓄满那声响过没有；刚松手甩出去的那一刻 */ private aim = false; private mark = 0; private full = false; private slung = false;
  /** 正被一竿挑上来；刚亮出好货，曲子抬一层到几时；揭晓的余音响到几时 */ private lift = false; private brink = 0; private lit = 0; /** 还没亮开的揭晓：哪一档、几时起头、星点撒到第几粒（-1 还没静下来） */ private show: { c: 2 | 3; t: number; n: number; sly: boolean } | null = null;
  /** 紧张程度，供自检：0 没事 1 盯上了 2 上钩 3 冲过来 */ lv = 0;
  constructor(readonly core: Core, private kit: Shop, private scene: (s: Tune, fade: number) => void, private place: Place = PLACE()) { const g = core.g; this.tone = new Par(g.bus.music.tone.frequency, 25); this.push = new Par(g.bus.music.in.gain, 0.02); this.box = g.ctx.createBiquadFilter(); this.box.type = 'highpass'; this.box.frequency.value = 170; this.box.Q.value = 0.6; this.box.connect(g.bus.sfx.in); const m = g.bus.music; this.notch = g.ctx.createBiquadFilter(); this.notch.type = 'peaking'; this.notch.frequency.value = 2300; this.notch.Q.value = 0.55; this.notch.gain.value = 0; m.duck.disconnect(); m.duck.connect(this.notch); this.boom = new Boom(core, this.notch); this.give = new Par(this.notch.gain, 0.08); }
  event(e: SeaEvent) { this.q.push(e); }
  private has(k: SeaEvent['k']) { for (const e of this.q) if (e.k === k) return true; return false; }
  /** 同一声隔得够不够久 */
  private free(k: string, gap: number) { const now = this.core.g.now; if (now - (this.gaps.get(k) ?? -9) < gap) return false; this.gaps.set(k, now); return true; }
  /** 一秒里最多这么几声：要紧的总能响，次要的满了就不响；星辰亮开前那一静，也只许要紧的出声 */
  private room(id: string, pr: number) { const now = this.core.g.now, q = this.recent; while (q.length && q[0]! < now - 1) q.shift(); if (pr < 9 && (q.length >= (pr < 5 ? 4 : 7) || (this.show?.c === 3 && this.show.n >= 0))) { if (this.dropped.length < 400) this.dropped.push(id); return false; } if (this.pack < 2) q.push(now); if (this.pack) this.pack = 2; return true; }
  /** 几声拼成的一下（受击），只占一个名额：0 平常，1 正要响头一声，2 后头几声 */ private pack = 0; private hitAt = -9;
  private say(id: Mine | ShotId, o: Say = {}): Voice | null { const g = this.core.g, b = this.kit.get(id), pr = o.pr ?? 6; if (!b || (o.gap && !this.free(id, o.gap)) || !this.room(id, pr)) return null; return g.start(b, { t: g.now + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined, lp: o.lp, dly: o.dly, tag: o.tag }); }
  /** 采样库里的单件：大水花、木头、扣子。都切掉低频 */
  private raw(id: string, o: Say = {}) { const g = this.core.g, b = g.bank.one(id), pr = o.pr ?? 6; if (b && (!o.gap || this.free(id, o.gap)) && this.room(id, pr)) g.start(b, { t: g.now + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined, to: this.box }); }
  /** 真撞上了：一声，同类隔开；要紧的让配乐让一步 */
  private hit(id: keyof typeof HIT, v: number, o: Say = {}, dip = 0) { if (v < 0.05 || !this.free(id, HIT[id])) return; this.say(id, { v, pr: 9, ...o }); if (dip) this.dip(dip, 0.3); }
  /** 歌往下让到几成、让几秒。几桩一起来，按让得最多、最晚的算，后来的不许提前放开 */
  private sink(to: number, hold: number, t = this.core.g.now) { const g = this.core.g.bus.music.duck.gain, m = this.low; if (t < m.end) { to = Math.min(to, m.k); m.end = Math.max(m.end, t + hold); } else m.end = t + hold; m.k = to; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.025); g.setTargetAtTime(1, m.end, 0.22); }
  private low = { k: 1, end: 0 };
  /** 配乐让一步。让得太勤反倒是一抽一抽的，隔开些 */
  private dip(to: number, hold: number, t = 0) { const g = this.core.g; if (this.show || g.now - this.dipT < 1.2) return; this.dipT = g.now; this.sink( to, hold, g.now + t); }
  /** 别的鱼在旁边闹：全场一起限流，一秒最多两声半，很轻 */
  private ripple(x: number, z: number, v: number, s: SeaState) { const k = 0.3 * v * this.far(x, z, s); if (k < 0.03 || !this.free('ripple', 0.4)) return; this.say(this.rnd.uni() < 0.5 ? 'ripA' : 'ripB', { v: k, rate: 0.85 + 0.4 * this.rnd.uni(), pan: this.pan(x, z, s), pr: 3 }); }
  private note(i: Inst, n: number, v: number, t = 0, d = 0.4, wet = 0.3, pan = 0, dly = 0) { this.key(i, this.core.music.tone(n), v, t, d, wet, pan, dly); }
  /** 直接给音高 */
  private key(i: Inst, m: number, v: number, t = 0, d = 0.4, wet = 0.3, pan = 0, dly = 0) { const g = this.core.g; playNote(g, i, m > 100 ? m - 12 : m, { t: g.now + t, d, v, wet, pan, dly, pr: 6 }); }
  /** 一串：一个接一个，左右散开 */
  private run(i: Inst, n: readonly number[], v: number, gap: number, t = 0, d = 0.3, wet = 0.3, wide = 0, up = 0, dly = 0) { for (let j = 0; j < n.length; j++) this.note(i, n[j]!, v + up * j, t + gap * j, d, wet, wide * (j & 1 ? 1 : -1), dly); }
  private pan(x: number, z: number, s: SeaState) { const dx = x - s.boat.x, dz = z - s.boat.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * this.rx + dz * this.rz) / Math.max(d, 6), -1, 1) * 0.8; }
  /** 远处的事轻一些 */
  private far(x: number, z: number, s: SeaState) { const d = Math.max(0, Math.hypot(x - s.boat.x, z - s.boat.z) - 9) / 20; return 1 / (1 + d * d); }
  private fish(id: number, s: SeaState) { for (const f of s.fish) if (f.id === id) return f; return null; }

  /** 每帧。先看清该听哪条鱼，再把这一帧的事排开，最后调一直响着的几层和配乐 */
  frame(s: SeaState) {
    const c = this.core, g = c.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; if (!this.rig && this.kit.ready) this.rig = new Rig(c, this.kit);
    const P = this.place, e = this.ear; this.rx = P.rx; this.rz = P.rz; e.motor = P.motor; e.big1 = P.big; e.hull = P.hull;
    if (P.land) this.ashore(); else { this.focus(s); this.slung = false; for (const e of this.q) this.on(e, s); this.q.length = 0; this.unveil(now); this.listen(s); this.toss(s, now); this.pull(s, now, dt); this.depth(s); if (this.rig?.off) this.rig.rest(false); this.rig?.tick(s, this.ear); this.bells(now); this.flap(s, dt); this.prowl(s, now); this.rear(s, now); }
    this.boom.set(P.boom, P.boomPan, P.power, now);
    if (!this.bed) { const b = g.bank.one('sea'), v = b && g.start(b, { v: 0.45, att: 1.5, dur: Infinity, bus: 'amb', pr: 9, tag: 'sea' }); if (v) this.bed = { v, p: new Par(v.g.gain, 0.02) }; } else if (now - this.bed.v.t0 > 3) this.bed.p.to((0.4 + 0.3 * this.ear.surf) * P.bed, 0.4, now);
    if (this.lv || !P.gulls) this.gullT = Math.max(this.gullT, 9); else if ((this.gullT -= dt) < 0) { this.gullT = 20 + 26 * this.rnd.uni(); this.raw('gull', { v: 0.2, pan: 0.7 * this.rnd.bi(), pr: 3, wet: 0.4 }); }
    this.music(s, now, dt);
  }
  /** 上了岸：海里那一套全收住。歌、海的底噪还在。回到船上，下一帧自己接上 */
  private ashore() { this.q.length = 0; if (this.show) this.calm(); if (this.act) { this.act = this.topT = 0; this.level('music', 1, 0.05); } this.ear.surf = this.ear.big = 0; this.ear.bigGo = 99; this.aim = this.lift = this.shed = false; this.len = this.rate = this.loud = 0; this.lead = this.got = this.rung = 0; this.side = 'none'; this.rest(); }
  /** 该听哪条：钩上的；没钩着就是离饵最近、正盯着饵的。正听着的那条不轻易换，别家得近上一大截才换 */
  private focus(s: SeaState) { if (s.hooked) { this.lead = s.hooked.id; return; } let id = 0, d0 = 1e9; for (const f of s.fish) { if (f.mood !== 'keen' && f.mood !== 'strike') continue; let d = Math.hypot(f.x - s.bait.x, f.z - s.bait.z); if (f.id === this.lead) d *= 0.6; if (d < d0) { d0 = d; id = f.id; } } if (id) this.lead = id; }
  /** 看一圈：沙丁、鲨鱼、浪各在哪边、离多近 */
  private listen(s: SeaState) {
    const e = this.ear, b = s.boat, h = s.hooked; e.fry = e.fear = e.surf = 0; for (const c of s.schools) { const d = Math.max(0, Math.hypot(c.cx - b.x, c.cz - b.z) - c.spread), q = d > 26 ? 0 : smooth(26, 3, d) * (0.32 + 0.68 * c.fear); if (q > e.fry) { e.fry = q; e.fear = c.fear; e.fryPan = this.pan(c.cx, c.cz, s); } }
    e.rush = e.deep = e.brew = 0; const mine = h?.kind === 'mako' && h.mood === 'hooked', near = (f: FishState) => smooth(27, 2.5, Math.hypot(f.x - b.x, f.z - b.z));
    if (h && mine) { e.who = h.temper; e.nearPan = this.pan(h.x, h.z, s); if (h.deed === 'charge' || h.deed === 'turn' || h.deed === 'veer') { const go = h.deed !== 'turn'; e.near = near(h) * (h.deed === 'charge' ? 1 : 0.6); e.rush = go ? smooth(0, 0.3, h.t) : 0; } else if (UNDER(h)) { const k = h.t / Math.max(0.1, h.dur); e.deep = h.deed === 'sink' ? 0.02 + 0.16 * smooth(0.2, 1, k) : h.deed === 'lurk' ? 0.18 + 0.72 * clamp(k) : 1; } e.brew = h.brew; }
    const z = s.frenzy; e.boil = 0; if (z) { e.boil = (0.25 + 0.75 * FADE(z.t)) * Math.min(1, (G.frenzy.t - z.t) / 1.2) * smooth(80, 12, Math.hypot(z.x - b.x, z.z - b.z)); e.boilPan = this.pan(z.x, z.z, s); }
    e.big = 0; e.bigGo = 99; if (!h || h.mood !== 'flip') this.lift = false; if (!h) this.shed = false; e.lift = this.lift; { const go = clamp(4 * b.gas), run = clamp(b.speed / 3); e.dash = b.dash * go; e.wind = b.wind; e.ride = b.surf * run; e.shove = clamp(Math.hypot(b.shoveX, b.shoveZ) / 20) * run; } /* 设置开着的时候船是停住的，这几样也得停 */
    e.fly = h && (h.mood === 'flip' || h.mood === 'leap') ? h : null; if (e.fly) e.flyPan = this.pan(e.fly.x, e.fly.z, s); const t = s.rope.tail === 'skiff' ? s.skiff : h; e.tailPan = t ? this.pan(t.x, t.z, s) : 0;
    for (const w of s.swells) { if (w.wall) continue; /* 守在原地的浪墙另有一层（audio/around），不归这儿 */ const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), dx = w.x - b.x, dz = w.z - b.z, along = dx * fx + dz * fz, wide = Math.max(0, Math.abs(dx * -fz + dz * fx) - w.half);
      // 大浪另算：老远就听得见，推到船边最响，过去了很快就退
      if (w.big) { const k = w.h / Math.max(0.1, w.top), d = Math.abs(along); e.big = Math.max(e.big, k * Math.exp(-(wide * wide) / 260) * (0.2 * smooth(125, 18, d) + 0.8 * Math.exp(-((d / (along > 0 ? 9 : 17)) ** 2)))); e.bigGo = -along; e.bigPan = this.pan(b.x + fx * along, b.z + fz * along, s); continue; }
      const q = (w.h / G.swell.h) * Math.exp(-(along * along) / 90 - (wide * wide) / 160); if (q > e.surf) { e.surf = q; e.surfPan = this.pan(b.x + fx * along, b.z + fz * along, s); } }
  }
  /** 沙丁落进船里：一条一声，五声一组往上挪，像倒了一串铃铛。来得太快就跳着响 */
  private bells(now: number) {
    while (this.rung < this.got && this.ringT < now + 0.02) { const left = this.got - this.rung; this.rung += left > 8 ? Math.ceil(left / 8) : 1; const i = this.rung - 1, k = i % 5, n = 5 + k + Math.min(6, Math.floor(i / 5)), t = Math.max(0, this.ringT - now), p = (i & 1 ? 1 : -1) * (0.15 + 0.08 * k); this.ringT = Math.max(now, this.ringT) + 0.066; this.note('mar', n, 0.52 / (1 + 0.03 * left), t, 0.1, 0.25, p); if (k === 4) this.note('bel', n, 0.22, t, 0.12, 0.4, -p); }
  }

  /** 它潜下去、被拽上来、够得着了：看着深浅和距离走，不靠事件 */
  private depth(s: SeaState) {
    const f = s.hooked, e = this.ear, rest = !!f && f.mood === 'hooked' && !f.surge && (f.deed === 'flee' || f.deed === 'dart'), d = rest ? feel(s).deep : 0, H = G.haul.shallow; e.dive = rest ? smooth(H, 5.5, d) : 0;
    if (!rest) this.under = false; else if (!this.under && d > H + 0.5) { this.under = true; this.say('glug', { v: 0.62, rate: clamp(1.2 - 0.08 * f.draw, 0.8, 1.15), pan: e.tailPan * 0.6, pr: 7, wet: 0.2, gap: 2.4 }); } else if (this.under && d < H) { this.under = false; if (s.rope.reeling) this.say('wash', { v: 0.72, rate: clamp(1.25 - 0.07 * f.draw, 0.85, 1.2), pan: e.tailPan * 0.6, pr: 8, wet: 0.2, gap: 1.2 }); }
    const near = s.tug.grab && !s.tug.gold; if (near && !this.near && this.free('grab', 1.4)) { this.say('tok', { v: 0.42, rate: Math.pow(2, (this.core.music.tone(7) - 81) / 12), pr: 8, wet: 0.2 }); this.note('bel', 12, 0.15, 0.06, 0.2, 0.4); } this.near = near; // 够得着了：轻轻点一下，不催
  }
  /** 猛拽那一声没响完，零碎的先别响 */ private mute = 0;
  /** 磨掉它一小段：它身上挨一下，啪；凑满一成的再加竿根一顿、那头水花一翻。一级比一级紧实，到顶时多一声脆的。它使劲时硬磨下来的轻一些 */
  nudge() { this.say('tok', { v: 0.7, rate: 0.75, pr: 9, wet: 0.05, pan: -0.5, gap: 0.3 }); this.say('tok', { v: 0.6, rate: 0.6, t: 0.09, pr: 9, wet: 0.05, pan: -0.5 }); }
  /** 受击的牌：还没放过的几种；上一回放的是哪种 */ private deck: number[] = []; private dealt = -1;
  private grind(calm: boolean, half: boolean, pan: number, now: number) {
    const a = (calm ? 1 : 0.9) * (half ? 1 : 1.25) * (0.94 + 0.12 * this.rnd.uni()), M = this.core.music; if (!this.deck.length) { this.deck = HITS.map((_, i) => i); for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.rnd.uni() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j]!, this.deck[i]!]; } if (this.deck[this.deck.length - 1] === this.dealt) this.deck.unshift(this.deck.pop()!); }
    /* 来得勤，所以只轻轻冒个头：收线声让一小步，歌几乎不动。揭晓前那一静里不动歌 */ const H = HITS[(this.dealt = this.deck.pop()!)]!; this.rig?.yield(0.6, half ? 0.09 : 0.13); if (!this.show && now - this.hitAt > 1.2) this.sink(half ? 0.85 : 0.72, 0.1); this.hitAt = now;
    /* 完美上钩那一路的小号：咻的一下，带一两粒亮音。挑这会儿和弦里离得最近的音，所以总合着歌；更重的那下只是更响、底下多垫一粒 */
    const near = (to: number) => { let b = 0, d = 99; for (let n = 0; n < 20; n++) { const m = M.tone(n, now), e = Math.abs(m - to); if (e < d) { d = e; b = m; } } return b; }; this.pack = 1; this.say(H.z, { v: 0.58 * H.v * a, rate: H.r * (1 + 0.03 * this.rnd.bi()), pan: pan * 0.3, pr: 9, wet: 0.1, gap: 0.1 });
    H.n.forEach((to, i) => { const m = near(to), t = 0.01 + H.gap * i, p = 0.15 * (i & 1 ? 1 : -1); if (H.i === 'mar') this.key('saw', m, 0.075 * a, t, 0.05, 0.1, p); this.key(H.i, m, 0.35 * H.k * a, t, 0.05, 0.1, p); }); if (!half) this.key('mar', near(H.n[0]!) - 12, 0.26 * a, 0.01, 0.06, 0.1); this.pack = 0;
  }
  /** 拉扯：使没使上劲，闭着眼也听得出来 */
  private pull(s: SeaState, now: number, dt: number) {
    const e = this.ear, r = s.rope, u = s.tug, fl = feel(s), fish = r.tail === 'fish', held = fish || r.tail === 'skiff', bare = r.tail === 'bait', lim = bare ? 40 : 20, v = r.tail === 'none' ? 0 : clamp((this.len - r.len) / Math.max(0.004, dt), -lim, lim); this.len = r.len; this.rate = Math.abs(v) > lim - 0.1 ? this.rate : damp(this.rate, v, 14, dt);
    const gain = fish ? u.gain : this.rate, mode = fl.mode, on = r.tail !== 'none' && s.cast.phase === 'idle' && !this.lift, h = s.hooked; e.k = this.lift ? 0 : fish ? u.heat : held ? 0.8 * clamp(r.tension) : 0; /* 挑在半空的，线一崩就松了 */ e.strain = fish ? r.fray : 0; e.hold = r.reeling; e.reel = on && r.reeling && gain > 0.25 ? gain : 0; e.crank = on && r.tail !== 'skiff' ? u.crank : 0; e.slip = on && fish ? u.slip : 0; e.pay = bare ? 0 : this.shed ? 7 : Math.max(0, -gain);
    e.heave = damp(e.heave, fish && r.reeling && h?.mood === 'hooked' ? clamp(fl.way) * smooth(0.18, 0.5, u.heat) : 0, 7, dt); e.chase = fish && h?.mood === 'hooked' && !h.surge && u.heat < 0.3 ? clamp(-fl.way) : 0; e.edge = fish && !this.lift ? u.edge : 0; e.drag = fish && !this.lift ? u.drag : 0; e.might = h?.might ?? 1;
    // 侧着一拽，它的头真被扳动了：水哗地切开一道。一直响着的那片水声在 Rig 里
    if (e.edge < 0.2) this.carved = false; else if (e.edge > 0.5 && !this.carved) { this.carved = true; this.say('carve', { v: 0.62, rate: clamp(1.25 - 0.08 * (h?.draw ?? 3), 0.8, 1.15), pan: e.tailPan * 0.8, pr: 7, gap: 1.1 }); }
    if (mode !== this.side) { const was = this.side; this.side = mode; if (was === 'take') this.tookT = now; if (mode === 'take' && (was === 'give' || now - this.tookT > 1.2)) this.ease(was === 'give' ? 1 : 0.7); /* 掉头那会儿一会儿算一会儿不算，别跟着叮叮叮 */ else if (mode === 'give' && was === 'take') this.brace(s); }
  }
  /** 往上爬的第 k 级：从 from 往上数，这会儿和弦里的一三五。和弦换了也还在这一带，不会忽地掉下来 */
  private rungs(k: number, now: number, from = 59, on = CHORD) { const M = this.core.music; for (const n of on) { const m = M.tone(n, now); if (m >= from && k-- <= 0) return m; } return 88; }
  /** 它没劲了：轻轻两粒铃，快收。多近的两回也只响一次 */
  private ease(k: number) { if (!this.free('ease', 0.6)) return; this.note('bel', 7, 0.17 * k, 0, 0.3, 0.45); this.note('bel', 10, 0.2 * k, 0.075, 0.5, 0.5); }
  /** 它又使上劲了：喷一口气 */
  private brace(s: SeaState) { const f = s.hooked; if (f && this.free('brace', 0.6)) this.say('huff', { v: 0.6, rate: f.kind === 'mako' ? 0.88 : 1.25, pan: this.ear.tailPan * 0.6, pr: this.show ? 7 : 9 }); }
  /** 翻着肚皮的：时不时拨一下水；快缓过来时勤一些，催你收 */
  private flap(s: SeaState, dt: number) { const f = s.hooked; if (f?.mood !== 'belly') { this.flapT = 0.8; return; } if ((this.flapT -= dt * s.slow) > 0) return; const k = f.kind === 'mako' ? clamp(f.t / Math.max(1, f.dur)) : 0.2; this.flapT = lerp(1, 0.42, smooth(0.45, 1, k)) * (0.85 + 0.3 * this.rnd.uni()); this.say('flop', { v: 0.32 + 0.2 * k, rate: (f.draw > 4 ? 0.85 : 1.1) + 0.2 * k + 0.1 * this.rnd.bi(), pan: this.pan(f.x, f.z, s), pr: 4 }); }

  /** 甩竿：落点每走十米嗒一声，一声比一声高；蓄满了竿弯到底，轻轻吱两声；松手以后线嘶地跟着饵跑。落点被石头挡回来又放出去，走过的不再响 */
  private toss(s: SeaState, now: number) {
    const e = this.ear, c = s.cast, on = c.phase === 'charge', b = s.bait; e.draw = on ? c.k : 0; e.sling = c.phase === 'fly' ? clamp(Math.hypot(b.vx, b.vz) / 58) * (1 - 0.62 * c.t) + 0.12 : 0; if (!on) { if (this.aim && !this.slung && c.phase === 'idle') this.say('clack', { v: 0.28, rate: 0.85, pr: 7 }); /* 拇指滑出去，不甩了 */ this.aim = false; return; }
    if (!this.aim) { this.aim = true; this.mark = 0; this.full = false; } const n = Math.min(4, Math.floor((c.far - G.cast.near + 0.05) / 10)), top = c.k >= 1 && !this.full; if (n > this.mark || top) { this.mark = Math.max(this.mark + (top ? 1 : 0), n); const m = this.rungs(this.mark - 1, now, 70); this.say('tok', { v: 0.44 + 0.06 * this.mark, rate: Math.pow(2, (m - 81) / 12), pr: 9, wet: 0.1 }); if (top) { this.full = true; this.key('bel', m, 0.2, 0, 0.3, 0.4); } }
  }

  // ───── 揭晓 ─────
  /** 亮出真身。常见一声清亮的；少见一串往上；稀有先把音乐压下去半秒，再亮开；星辰全静下来，一粒一粒撒星点，再铺开一大片。滑头先照普通货响一声，顿一下，才露真的 */
  private reveal(c: Coat, how: RevealHow, pan: number, now: number) {
    this.calm(); const trick = how === 'trick', wait = trick && c ? G.show.fool : 0; if (!c || trick) { this.note('bel', 10, 0.42, 0, 0.3, 0.35, pan * 0.5); this.note('mar', 10, 0.36, 0, 0.2, 0.3, pan * 0.5); } this.lit = now + (c ? 1.1 + wait : 0.2); if (!c) return; if (c > 1) { this.show = { c: c as 2 | 3, t: now + wait, n: -1, sly: trick }; this.lit = now + 3; return; }
    const n = how === 'skip' || how === 'pass' ? [7, 10, 11, 12, 15] /* 一截一截亮过来的，接着往上走 */ : [5, 7, 10, 11, 12]; this.run('bel', n, 0.27, 0.07, wait, 0.25, 0.4, 0.25, 0.02); this.run('plk', n, 0.3, 0.07, wait, 0.12, 0.25, 0.25);
  }
  /** 揭晓还没亮开的这一段，看着钟走：先静，再撒星点，到点亮开。到手比亮开早一点的，手一接住就亮 */
  private unveil(now: number) {
    const q = this.show; if (!q || now < q.t) return; const g = this.core.g, u = now - q.t, M = this.core.music; if (q.n < 0) { q.n = 0; this.dipT = now + HUSH[q.c]; if (q.c === 3) { const m = g.mix.gain; m.setTargetAtTime(0.1, now, 0.05); m.setTargetAtTime(1, now + STARS[0]![0] - 0.09, 0.02); /* 连混响的尾巴也压住，才算真静 */ M.cur?.fade(0, 0.1, now); this.rig?.still(0, 0.035); for (const b of ['amb', 'line'] as const) this.level(b, 0, 0.04); for (const v of g.voices) if (!v.dead && v.t1 > now && v.tag !== 'music' && v.tag !== 'line' && v.tag !== 'sea' && !(q.sly && v.t0 > q.t - 0.13) /* 装普通货的那一声留着，孤零零地响在静里 */) g.kill(v, now, 0.045); } else { this.level('music', 0.15, 0.05); this.rig?.still(0.35, 0.05); this.say('draw', { v: 0.62, pr: 9, wet: 0.2 }); } }
    if (q.c === 3) while (q.n < STARS.length && u >= STARS[q.n]![0]) { const [t, k, p] = STARS[q.n]!; if (u < t + 0.15) this.key('bel', this.rungs(k, now, 79), 0.25 + 0.02 * q.n, 0, 0.3, 0.7, p, 0.35); q.n++; } if (u < HUSH[q.c]) return;
    const star = q.c === 3; this.calm(); this.lit = now + (star ? 1.8 : 0.9); this.brink = Math.max(this.brink, now + (star ? 5 : 3)); if (star) { // 一下铺开：低的托住，合唱从两边漫过来，铃一路洒上去
      [0, 5, 10, 12].forEach((n, i) => this.note('plk', n, 0.36, 0, 0.3, 0.4, 0.3 * (i - 1.5))); [0, 2, 5].forEach((n, i) => this.note('brs', n, 0.22, 0, 1.5, 0.45, 0.3 * (i - 1))); [5, 7, 9, 10, 12].forEach((n, i) => this.note('choir', n, 0.25, 0.02 * i, 2, 0.7, 0.35 * (i - 2))); [12, 14].forEach((n, i) => this.note('air', n, 0.2, 0.1, 2.2, 0.7, i ? 0.6 : -0.6)); this.run('bel', [5, 6, 7, 10, 11, 12, 15, 16], 0.3, 0.062, 0, 0.6, 0.6, 0.5, 0.012, 0.3); this.raw('shimmer', { v: 0.7, pr: 9, wet: 0.5 }); this.raw('crash', { v: 0.42, rate: 1.12, pr: 9, wet: 0.4 }); return; }
    [0, 2, 4].forEach((n) => this.note('brs', n, 0.17, 0, 0.75, 0.4)); [5, 7, 9].forEach((n, i) => this.note('choir', n, 0.2, 0, 0.9, 0.6, 0.4 * (i - 1))); this.run('bel', [5, 6, 7, 10, 11, 12], 0.3, 0.045, 0, 0.5, 0.5, 0.35, 0.015, 0.15); this.raw('spark2', { v: 0.5, pr: 9 });
  }
  private level(b: 'music' | 'amb' | 'line', to: number, tc: number) { const g = this.core.g, p = g.bus[b].duck.gain; p.cancelScheduledValues(g.now); g.ramp(p, to, tc); }
  /** 静完了，或者半道断了：收住的全放回来 */
  private calm() { const q = this.show; if (!q) return; this.show = null; if (q.n < 0) return; if (q.c === 3) { const g = this.core.g; g.mix.gain.cancelScheduledValues(g.now); g.ramp(g.mix.gain, 1, 0.02); this.core.music.cur?.fade(1, 0.45, this.core.g.now); this.level('amb', 1, 0.3); this.level('line', 1, 0.2); } else this.level('music', 1, 0.05); this.rig?.still(1, 0.18); }

  /** 鲨鱼绕着船兜、大浪压过来：这几件不靠事件，看着状态走 */
  private prowl(s: SeaState, now: number) {
    const h = s.hooked, d = h?.mood === 'hooked' ? h.deed : ''; if (this.surge && d !== 'rise') { this.core.g.kill(this.surge, now, 0.015); this.surge = null; }
    if (d === 'veer') { if (!this.swoop && h!.t > 0.45) { this.swoop = true; this.say('swoop', { v: 0.8, pan: this.pan(h!.x, h!.z, s), pr: 9, wet: 0.2 }); } } else this.swoop = false;
    const a = this.ear.bigGo; if (a > 12 || this.ear.big <= 0) this.crest = false; else if (!this.crest && a < 2.5 && a > -4) { this.crest = true; this.raw('splash4', { v: 0.42 * this.ear.big, rate: 0.85, pr: 7 }); }
  }

  // ───── 大家伙换段 ─────
  /** 走到哪一步：0 没有，1 水底下低吼，2 在天上，3 砸完了、曲子还顶在最高那档；几时起的、哪条、是不是最后一段；最高那档顶到几时 */
  private act = 0; private actT = 0; private actId = 0; private final = false; private topT = 0;
  /** 先低吼，看见它真出了水再破水，歌停一拍，看见它真砸下来再砸：都看着鱼走，不靠掐表。事件报得早报得晚都对得上 */
  private rear(s: SeaState, now: number) {
    if (this.act === 3 && s.hooked?.id !== this.actId) { this.act = this.topT = 0; if (s.hooked && !this.party && this.core.music.mood.broken) this.core.music.set({ broken: false }); } if (this.act !== 1 && this.act !== 2) return; const f = this.fish(this.actId, s), u = now - this.actT, high = !!f && (f.mood === 'leap' || f.mood === 'flip') && f.y > 0.3, h = this.rig; if (!f || f !== s.hooked) { this.act = 0; this.level('music', 1, 0.2); return; }
    const pan = this.pan(f.x, f.z, s); if (this.act === 1) { if (!high && u < 0.9) return; const wait = Math.max(0, 0.2 - u); /* 它一眨眼就蹿出来的，也让那声低吼先露个头 */ this.act = 2; this.actT = now; this.openT = now + 0.4; h?.hush(0.2, 0.9); this.level('music', 0.1, 0.05); this.say('breach', { v: 1.05, rate: 0.84, t: wait, pan: pan * 0.4, pr: 9, wet: 0.3 }); this.say('thrash', { v: 0.7, rate: 0.74, pan, t: wait, pr: 9, wet: 0.2 }); return; }
    if (u < 0.3 || (high && f.y > 0.5 && u < 3)) return; this.act = 3; this.level('music', 1, 0.015); this.dipT = now; this.slam(now, pan);
  }
  /** 砸回海里：巨响，船跟着一沉；曲子当场换到最高那档，最后一段就一直顶着 */
  private slam(now: number, pan: number) { const h = this.rig, M = this.core.music; h?.thud(1); h?.yield(0.3, 0.6); h?.hush(0.3, 0.7); this.say('slam', { v: 1.15, pan: pan * 0.35, pr: 9, wet: 0.3 }); this.raw('splash4', { v: 0.7, rate: 0.72, pan: pan * 0.5, t: 0.05, pr: 9 }); this.stage = 3; this.stageT = now; if (this.at !== 'fight') this.fight(false, now); M.mood.stage = 3; M.set({ broken: true, hush: false }); this.topT = this.final ? Infinity : now + 9; }
  /** 这条鱼正在亮相：平常那几声跳、落水、翻肚皮让给它 */
  private acting(id: number) { return (this.act === 1 || this.act === 2) && id === this.actId; }

  // ───── 配乐 ─────
  private go(sc: Tune, fade: number) { if (sc === this.at) return; this.at = sc; this.scene(sc, fade); this.core.pump(); }
  /** 进副歌。只有咬钩那一下配得上配乐自带的过门；别的缘故悄悄推上去，不滚鼓 */
  private fight(big: boolean, now: number) { const M = this.core.music; if (this.at === 'fight' || this.place.tune === 'silence' || this.place.gentle) return; if (big && now - this.fillT > 12) this.fillT = now; else if (M.scene !== 'silence') M.scene = 'big'; this.go('fight', 0.02); }
  /** 换层：直接拧各层音量，对着小节线，不带过门。鲨鱼一来一回地冲，每回都滚一串通鼓就乱了 */
  private layer(n: number, now: number) { const M = this.core.music, up = n > M.mood.stage, p = M.beat(now); M.mood.stage = n as 1; M.mood.hush = false; M.apply(up ? 0.05 : 0.5, p && up ? now + ((Math.ceil(p.pos / 4) * 4 - p.pos) * 60) / p.bpm : now); }
  /** 重新开局：把上一局留下的念头清掉，正在响的由它们自己收尾 */
  reset() { this.calm(); this.lift = this.aim = false; this.brink = this.lit = 0; this.q.length = 0; this.party = this.hot = this.stageT = this.muT = this.got = this.rung = this.lead = 0; this.near = this.under = this.carved = this.shed = false; this.stage = 1; this.mu = -1; this.side = 'none'; this.again = this.openT = 0; this.faked = this.swoop = this.crest = false; if (this.act) this.level('music', 1, 0.05); this.act = this.topT = 0; this.core.music.set({ stage: 1, broken: false, hush: false, chain: 0 }); }
  /** 收上来了：大鱼整段砸回来唱两小节，小鱼只多唱一会儿 */
  private cheer(big: boolean, now: number) { const M = this.core.music; if (big) { this.fight(false, now); M.mood.stage = 3; M.set({ broken: true, hush: false }); this.stage = 3; } this.party = now + (big ? 5 : 2.6); }
  private music(s: SeaState, now: number, dt: number) {
    const M = this.core.music, P = this.place, land = P.land, mild = P.tune === 'silence' || P.gentle, f = land ? null : s.hooked, b = s.boat, fast = land ? 0 : clamp((b.speed - 3) / 10), tug = s.rope.tail === 'skiff'; let eye = tug && !land; if (!land) for (const q of s.fish) if (q.mood === 'keen' || q.mood === 'strike') eye = true; if (eye) this.hot = now + 3.5;
    // 鱼之外还有两样能把曲子推高一层：抢食（十八秒里慢慢收）、大浪推到跟前。过去了就落回来
    const deep = !!f && f.mood === 'hooked' && UNDER(f), rage = f?.kind === 'mako' && f.mood === 'hooked' && !deep && f.deed !== 'flee' && f.deed !== 'dart', warm = now < this.hot, fury = s.frenzy ? FADE(s.frenzy.t) : 0, by = this.ear.bigGo < 26 && this.ear.bigGo > -13, wave = by ? smooth(0.12, 0.7, this.ear.big) : 0, hype = Math.max(fury, wave), lift = fury > 0.3 || (by && this.ear.big > 0.12); this.lv = f ? (rage ? 3 : 2) : warm ? 1 : 0;
    if (!mild && (f || (lift && now > this.party))) {
      if (this.party) { this.party = 0; if (M.mood.broken) M.set({ broken: false }); } else if (this.topT && now > this.topT) { this.topT = 0; if (M.mood.broken) M.set({ broken: false }); }
      const want = clamp((!f ? (fury > 0.3 ? 2 : 1) : rage ? 3 : deep ? 1 : f.kind === 'mako' ? 2 : f.tired > 0.1 ? 2 : 1) + (f?.big || (f && f.stage > 0) || now < this.brink || (f && lift && !deep) ? 1 : 0), 1, 3); if (this.at !== 'fight') { this.stage = want; this.stageT = now; M.mood.stage = want as 1; this.fight(!!f, now); }
      // 加一层等下个小节线；减一层先等够一阵，一来一回的冲锋之间就不会忽上忽下
      else if (want > this.stage || (want < this.stage && now > this.stageT + (deep ? 1 : 5))) { this.stage = want; this.stageT = now; } else if (want === this.stage) this.stageT = now;
      if (M.mood.stage !== this.stage || M.mood.hush) this.layer(this.stage, now); M.tension(0.46); /* 绷紧不拧配乐：拧上去就阴森了 */
    } else if (mild || now > this.party || (land && this.at !== 'fight')) { this.party = 0; /* 换成静：半秒收掉；换别的歌：旧的唱到小节线再接；同一首只是换段 */ this.go(P.tune, P.tune === 'silence' ? 0.5 : this.at === 'fight' && P.tune === 'sail' ? 0.3 : this.at === 'silence' || this.at === '' ? 0.8 : 1.6); this.stage = 1; if (now > this.muT) { const v = warm ? 1 : P.boom !== null && P.boom < 0.98 ? 0.8 /* 远远听见的全靠鼓，鼓得在 */ : 0.3 + 0.7 * fast; if (Math.abs(v - this.mu) > 0.08) { this.mu = v; this.muT = now + 0.3; M.speed = v; M.apply(warm ? 0.25 : 0.7); } } }
    // 整首歌再过一道闸：鱼翻上天、自己飞起来、撞懵了，都像隔了一层；一落地就敞开。越紧张推得越满一点
    // 鲨鱼一沉下去，整首歌也跟着沉到水底下；它往上顶时一点点透亮，破水那一刻猛地敞开，愣半秒再闷
    const wind = s.cast.phase === 'charge' ? s.cast.k : 0 /* 蓄力时歌跟着憋住，一松手就敞开 */, flip = f?.mood === 'flip' && !this.lift, open = now < this.openT; const loud = f && !this.lift ? (this.rig?.loud ?? 0) : 0; this.loud = damp(this.loud, loud, loud > this.loud ? 18 : 6, dt); /* 绷紧时歌往下让三五分贝，中间那段让得最多，把地方腾给线和竿；松了手半秒里回来 */ this.give.to(-3.2 * this.loud, 0.1, now); this.push.to((1 - 0.36 * this.loud) * (P.tune === 'open' ? 1.7 /* 开张那首录得比别的轻三分贝，偏偏它该最响 */ : 1) * (this.party ? 1.25 : deep ? 1.05 : Math.min(1.35, [0.98, 1.05, 1.1, 1.16][this.lv]! + 0.1 * hype)), this.loud > 0.05 ? 0.1 : 0.4, now); this.tone.to(open ? 20000 : deep ? (f!.deed === 'rise' ? 950 + 2600 * (1 - clamp(f!.landT / G.mako.rise)) ** 2 : 950) : flip ? 900 : wind > 0 && !land ? 9000 * Math.pow(0.32, wind) : land ? 20000 : b.stun > 0 ? 900 : b.air && b.airT > 0.08 ? 2600 : 20000, open ? 0.008 : deep ? (f!.deed === 'sink' ? 0.22 : 0.08) : flip || b.air ? 0.05 : 0.03, now);
  }

  // ───── 一件一件的事 ─────
  private on(e: SeaEvent, s: SeaState) {
    const g = this.core.g, now = g.now, h = this.rig, f = 'id' in e && typeof e.id === 'number' ? this.fish(e.id, s) : null, x = 'x' in e ? e.x : (f?.x ?? s.boat.x), z = 'z' in e ? e.z : (f?.z ?? s.boat.z), pan = this.pan(x, z, s), far = this.far(x, z, s), size = clamp(Math.pow((f?.draw ?? 3.3) / 3.3, -0.25), 0.74, 1.25), mako = 'kind' in e && e.kind === 'mako', skiff = this.pan(s.skiff.x, s.skiff.z, s) * 0.6;
    // 不归这会儿听的那条：只给一点水声，它干什么都一样
    if (f && f.id !== this.lead && f !== s.hooked && !OWN.has(e.k)) { this.ripple(x, z, e.k === 'belly' || e.k === 'flip' ? 1.6 : e.k === 'keen' ? 0.5 : 1, s); return; }
    if (f && this.acting(f.id) && (e.k === 'leap' || e.k === 'flip' || e.k === 'belly' || e.k === 'drain' || e.k === 'surge')) return;
    switch (e.k) {
      // 饵
      case 'hopbait': this.raw('splash0', { v: 0.36, rate: 1.3, pan, pr: 4, gap: 0.15 }); break;
      case 'plop': if (e.high) { const z = s.hooked?.draw ?? 3; this.say('dunk', { v: 1.25, rate: 0.76, pan, pr: 9, wet: 0.2 }); if (z > 2.5) this.hit('belly', (0.5 + 0.05 * z) * (0.4 + 0.6 * far), { rate: 1.12 * size, pan }); this.raw('splash2', { v: far, rate: 0.9 * size, pan, pr: 9 }); break; } if (this.has('belly') || this.has('catch') || (s.hooked && this.acting(s.hooked.id) && Math.hypot(x - s.hooked.x, z - s.hooked.z) < 5)) break; { const h0 = s.hooked, own = Math.hypot(x - s.bait.x, z - s.bait.z) < 1.5 || (h0 && Math.hypot(x - h0.x, z - h0.z) < 3); if (!own) this.ripple(x, z, 0.6 + 0.6 * e.v, s); else if (this.shed) { this.shed = false; this.say('dunk', { v: 1.2, rate: 0.78, pan, pr: 9, wet: 0.2 }); if (h0 && h0.draw > 2.5) this.hit('belly', 0.75 * (0.4 + 0.6 * far), { rate: 1.12 * size, pan }); else this.raw('splash2', { v: 0.9 * far, rate: 0.92 * size, pan, pr: 9 }); } /* 挣脱的掉回水里：噗通 */ else this.raw(e.v < 0.35 ? 'splash0' : e.v < 0.75 ? 'splash1' : 'splash2', { v: (0.3 + 0.35 * e.v) * far, rate: 1.15 - 0.15 * e.v, pan, pr: 5, gap: 0.2 }); } break;
      // 甩竿：竿往后一沉 → 蓄力、放线看状态走（toss）→ 抽出去 → 落水，越远越闷越轻
      case 'charge0': this.say('cock', { v: 0.62, pr: 8, wet: 0.08 }); break;
      case 'cast': { const k = clamp((e.far - 8) / 52); this.slung = true; h?.hush(0.55, 0.3); this.say('fling', { v: 0.5 + 0.36 * k, rate: 1.22 - 0.26 * k, pr: 9, wet: 0.12 + 0.1 * k }); break; }
      case 'splash': { const k = clamp((e.far - 8) / 52); this.say('dunk', { v: 0.8 - 0.3 * k, rate: 1.1 - 0.12 * k, lp: 9000 - 5600 * k, wet: 0.12 + 0.3 * k, pan: pan * 0.7, pr: 9 }); break; }
      case 'free': this.calm(); this.party = 0; this.say('zip', { v: 0.6, rate: 0.9, pr: 9 }); this.say('clack', { v: 0.55, t: 0.16, pr: 8, wet: 0.08 }); this.raw('splash3', { v: 0.35, t: 0.1, pan: this.ear.tailPan * 0.7, pr: 7 }); break;
      case 'reeled': this.say('clack', { v: 0.55, pr: 8, wet: 0.08 }); break;
      case 'ready': break;
      // 冲刺：油门一把推到底；力气用光，马达呛住
      case 'dash0': this.say('roar', { v: 0.52, rate: 0.97 + 0.07 * this.rnd.uni(), pr: 7, wet: 0.05, gap: 0.5 }); break;
      case 'puffed': h?.choke(0.55); this.say('cough', { v: 0.7, pr: 8, wet: 0.05, gap: 0.5 }); break;
      // 它猛一扭头换到另一边：尾巴抽在水上
      case 'jink': this.say('thrash', { v: 0.72, rate: size, pan, pr: 9, wet: 0.12, gap: 0.5 }); break;
      // 浪：推过来，呼——哗，从它来的那边；骑上去了，唰地滑起来
      case 'shove': { const b = s.boat, l = Math.hypot(b.shoveX, b.shoveZ) || 1; this.say('heave', { v: 0.32 + 0.36 * e.v, rate: 1.08 - 0.14 * e.v, pan: -0.5 * (b.shoveX * this.rx + b.shoveZ * this.rz) / l, pr: 7, gap: 1.5 }); break; }
      case 'giant': break;
      // 大家伙进下一段：先一声水底下压上来的低吼，后头破水、停一拍、砸下来，看着鱼走（rear）
      case 'stage': this.act = 1; this.actT = now; this.actId = e.id; this.final = e.stage >= e.of - 1; h?.hush(0.3, 1); h?.yield(0.25, 1.4); this.calm(); this.sink( 0.45, 0.5); this.dipT = now; this.say('growl', { v: 1.05, pan: pan * 0.4, pr: 9, wet: 0.25 }); break;
      case 'surf': this.say('mount', { v: 0.62, pr: 7, gap: 1 }); break;
      // 又磨掉它一截
      case 'drain': if (now > this.mute) this.grind(e.calm, e.half, pan, now); break;
      // 猛拽：劲攒满了，轮子「咔」一声上了膛，两粒亮音；拽出去是一记实打实的重响，线一抽、水一炸
      case 'ripe': { h?.yield(0.55, 0.3); this.say('cock', { v: 0.75, rate: 1.25, pr: 9, wet: 0.1 }); this.say('cock', { v: 0.55, rate: 0.95, t: 0.09, pr: 9, wet: 0.1 }); this.say('clack', { v: 0.4, rate: 0.9, t: 0.1, pr: 8, wet: 0.08 }); break; } /* 铃只留给「提」，这儿是上膛的两下 */
      case 'wrench': { this.mute = now + 0.6; const low = !!f?.low || (f?.y ?? 0) < -1.6; this.dip(0.45, 0.35); h?.yield(0.25, 0.5); h?.hush(0.35, 0.3); h?.thud(0.9); const w = e.broke ? 1 : 0.62; /* 趁它使劲拽断的最响 */ this.say('yank', { v: 1.2 * w, rate: 0.92, pan: pan * 0.2, pr: 9, wet: 0.1 }); this.say('launch', { v: 1.05 * w, rate: 0.88, pr: 9, wet: 0.12 }); this.say('lash', { v: 0.6, rate: 1.1, pr: 8, wet: 0.1 }); if (low) this.say('gout', { v: 0.95, rate: 0.9 * size, t: 0.06, pan: pan * 0.6, pr: 9, wet: 0.2 }); else { this.raw('splash3', { v: 0.75, rate: size, t: 0.05, pan: pan * 0.7, pr: 9 }); this.say('thrash', { v: 0.7, rate: 0.95 * size, t: 0.08, pan, pr: 9, wet: 0.14 }); } this.run('mar', [0, 2, 5, 7, 10], 0.42, 0.034, 0.05, 0.12, 0.25, 0.25, 0.015); break; }
      // 飞天一拽：飞起来，海一静；按住，线轮咬住，水底下一路轰上来；破水，整片海炸开
      case 'crest': this.dip(0.35, 0.8); h?.hush(0.25, 0.9); h?.yield(0.4, 0.8); this.say('bend', { v: 0.75, pr: 9, wet: 0.2 }); break;
      case 'soar': this.mute = now + 2; this.dip(0.3, 0.7); h?.yield(0.2, 0.9); h?.hush(0.3, 0.6); h?.thud(1); this.say('yank', { v: 1.35, rate: 0.84, pr: 9, wet: 0.14 }); this.say('launch', { v: 1.05, rate: 0.8, pr: 9, wet: 0.14 }); this.say('lash', { v: 0.7, rate: 0.95, pr: 8, wet: 0.14 }); this.boil = this.say('upsurge', { v: 0.95, rate: 2.7, pan: pan * 0.5, pr: 9, wet: 0.12 }); break;
      case 'loft': if (this.boil) { this.core.g.kill(this.boil, now, 0.03); this.boil = null; } this.say('breach', { v: 1.15, rate: 0.95, pan: pan * 0.5, pr: 9, wet: 0.3 }); this.raw('splash4', { v: 0.75, rate: 0.9, pan: pan * 0.5, pr: 9 }); this.run('mar', [0, 2, 5, 7, 10, 12], 0.46, 0.045, 0.03, 0.14, 0.3, 0.3, 0.015); this.run('plk', [5, 7, 10, 12], 0.3, 0.045, 0.06, 0.2, 0.3, 0.3); break;
      case 'swap': break; // 线上一道亮光就够了
      case 'spook': { const k = 0.4 + 0.6 * far; this.say('lunge', { v: 0.62 * k, rate: 1.45, pan, pr: 8, gap: 0.25 }); break; } // 吓跑了：唰地一下窜没了
      // 咬钩：碰一下 → 沉下去 → 挂上。全在一秒里，一声一声咬得住拍子
      case 'nibble': this.say('nib', { v: 0.85, pan: pan * 0.5, pr: 9, wet: 0.2 }); break;
      case 'gulp': this.dip(0.55, 0.5); this.say('sunk', { v: 0.95, pan: pan * 0.4, pr: 9, wet: 0.12 }); break;
      case 'set': if (this.has('steal')) break; if (!e.grade) { this.raw('whoosh', { v: 0.42, rate: 1.4, pr: 8 }); this.say('tug', { v: 0.7, pr: 8, pan: pan * 0.4, wet: 0.08 }); break; } { const best = e.grade === 2, n = best ? [0, 2, 5, 6, 7, 10] : [2, 5, 7]; h?.hush(best ? 0.3 : 0.6, 0.3); this.say('launch', { v: best ? 1 : 0.58, rate: best ? 1 : 1.12, pr: 9, wet: 0.14 }); this.run('saw', n, best ? 0.17 : 0.12, 0.028, 0.012, 0.06, 0.12, 0.2, 0.012); this.run('mar', n, best ? 0.4 : 0.3, 0.028, 0.012, 0.05, 0.1, 0.2); if (best) this.note('plk', 12, 0.5, 0.18, 0.06, 0.2); } break;
      // 整条变金：叮。后头那层轻轻的亮音看状态走，按下去就收
      case 'gold': { const m = this.rungs(1, now, 89), t = this.has('belly') ? 0.22 : 0; /* 等翻肚皮那片水花过了头再响 */ this.dip(0.72, 0.2, t); h?.yield(0.35, 0.7 + t); if (this.free('gold', 0.5)) { this.say('ting', { v: 0.8, t, rate: Math.pow(2, (m - TING) / 12), pr: 9, wet: 0.35 }); this.key('bel', m, 0.36, t, 0.3, 0.4); } break; }
      // 挑到顶，它一甩挣脱了：线啪地弹开 → 泄力盘飞转着往外放（Rig 看着放）→ 噗通（plop）
      case 'slip': this.lift = false; this.shed = true; this.dip(0.6, 0.4); this.say('slack', { v: 0.85, rate: size, pan: pan * 0.4, pr: 9, wet: 0.1 }); break;
      // 好货在水下闪了一下：隔着水的一声冷光
      case 'glint': { const m = this.rungs(0, now, 84); this.say('ting', { v: 0.75, rate: Math.pow(2, (m - TING) / 12), lp: 3000, wet: 0.7, dly: 0.5, pan: pan * 0.7, pr: 9 }); this.key('air', m, 0.2, 0, 0.35, 0.6, pan * 0.7); break; }
      case 'bare': { const k = clamp(Math.round(e.seen * 3) - 1, 0, 2), n = [5, 7, 9][k]!; this.note('bel', n, 0.3, 0, 0.25, 0.4, pan * 0.5); this.note('plk', n, 0.34, 0, 0.1, 0.2, pan * 0.5); break; }
      case 'reveal': h?.yield(e.coat ? 0.3 : 0.6, e.coat ? 1.2 : 0.3); this.reveal(e.coat, e.how, pan, now); break;
      case 'lock': this.say('clack', { v: 0.6, rate: 1.3, pr: 9, pan: pan * 0.4 }); this.note('plk', 7, 0.42, 0, 0.1, 0.25); this.note('plk', 10, 0.46, 0.06, 0.2, 0.3); break;
      // 盯上、扑、咬
      case 'keen': if (mako) this.say('lunge', { v: 0.3 * far, rate: 0.72, pan, pr: 5, gap: 2 }); else this.note('blp', 9, 0.22, 0, 0.16, 0.35, pan); break;
      case 'strike': this.say('lunge', { v: (mako ? 0.85 : 0.5) * far, rate: mako ? 0.95 : 1.3, pan, pr: 7, gap: 0.3 }); break;
      case 'whiff': this.say('miss', { v: (mako ? 0.8 : 0.5) * far, rate: mako ? 0.9 : 1.25, pan, pr: 6, gap: 0.3 }); break;
      case 'bite': this.again = 0; this.faked = false; break; // 响声全在 set 里，看刺得准不准
      case 'steal': this.dip(0.6, 0.35); this.say('lunge', { pr: 9, v: 1, rate: 0.85, pan }); for (let i = 0; i < 3; i++) this.note('plk', 3 + 2 * i, 0.5, 0.25 + 0.07 * i, 0.5); break;
      // 鲨鱼：吸一口气 → 顶着水墙过来（那一层在 Rig 里跟着远近走）→ 擦过去，或者撞上
      // 四种脾气气口不同：愣头青老老实实一口长气；回马枪又短又急，回头再来一次比一次高；滑头带着飘忽的口哨；潜水艇又低又慢
      case 'turn': { const w = f?.temper; if (w === 'double' && this.again) { this.say('huff', { v: 0.8, rate: 1.05 + 0.14 * this.again, pan: pan * 0.7, pr: 9 }); break; } this.dip(0.62, 0.7); h?.hush(0.55, 0.7); this.say('inhale', { v: w === 'feint' ? 0.7 : 0.95, pan: pan * 0.7, pr: 9, rate: size * (w === 'dive' ? 0.78 : w === 'double' ? 1.3 : 1), wet: 0.2 }); if (w === 'feint') this.note('bel', 9, 0.14, 0.2, 0.3, 0.6, pan * 0.7); break; }
      case 'charge': { const w = f?.temper, fake = w === 'feint' && !this.faked; this.say('gush', { v: fake ? 0.5 : 0.85, rate: size * (fake ? 1.25 : w === 'dive' ? 0.82 : w === 'double' ? 1.12 + 0.1 * this.again : 1), pan: pan * 0.5, pr: 9 }); break; }
      case 'feint': this.faked = true; this.swoop = false; this.say('bend', { v: 0.9, pan, pr: 9, wet: 0.2 }); break;
      // 潜水艇：沉下去 → 躲在底下（咕噜噜的一团与长音看状态走）→ 往上拱 → 破水。前头越闷，后头越敞亮
      case 'sink': h?.hush(0.6, 2.4); this.say('plunge', { v: 0.9, pan: pan * 0.6, rate: size, pr: 9, wet: 0.18 }); break;
      case 'rise': h?.hush(0.5, 0.75); this.surge = this.say('upsurge', { v: 0.9, pan: pan * 0.5, pr: 9, wet: 0.12, tag: 'rise', rate: 0.8 / G.mako.rise }); break;
      case 'burst': this.say('gush', { v: 0.5, rate: 1.4, pan: pan * 0.6, pr: 6, gap: 0.8 }); break;
      case 'swerve': case 'surge': case 'spent': break; // 松紧的提示看状态走（pull），这里不再响一遍
      case 'red': this.say('groanC', { v: 1.25, rate: 0.98, pan: this.ear.tailPan * 0.3, pr: 9, wet: 0.04, gap: 0.8, tag: 'rod' }); this.say('papB', { v: 1.1, t: 0.05, pr: 9, wet: 0.04, tag: 'rod' }); break; // 太紧了：竿子嘎地一声，线上裂了一丝
      case 'lax': this.raw('flyline', { v: 0.32, pan: this.ear.tailPan * 0.4, pr: 7, gap: 1 }); break; // 太松了：线软软地甩了一下
      case 'shake': this.say('rusty', { v: 0.9, rate: 1.3, pan: pan * 0.6, pr: 9 }); this.say('flop', { v: 0.7, rate: 1.1, pan, pr: 8 }); break; // 最后甩那下头
      case 'hoist': this.lift = true; this.shed = false; h?.hush(0.3, 1); this.dip(0.5, 0.7); this.say('crack', { v: 0.8, rate: 1.05 * size, pan: pan * 0.2, pr: 9 }); this.say('gout', { v: 0.95, rate: size, pan: pan * 0.6, t: 0.07, pr: 9, wet: 0.2 }); break; // 一竿挑飞：竿子一扬 → 破水嘭 → 呼啸着往上（Rig 看高度走）→ 到顶屏住半拍 → 往下落 → 到手啪（caught）
      case 'pass': { this.again = f?.temper === 'double' && f.deed === 'burst' ? this.again + 1 : 0; this.faked = false; const k = smooth(8, 1.6, e.near); this.say('swish', { v: 0.5 + 0.6 * k, rate: 0.95 + 0.12 * k, pan, pr: 9, wet: 0.22 }); if (k > 0.5 && !this.has('bare') && !this.has('reveal')) this.note('bel', 12, 0.2 * k, 0.05, 0.5, 0.5, -pan); break; }
      case 'ram': this.again = 0; this.faked = false; h?.choke(0.8); h?.yield(0.3, 0.45); if (this.surge) { this.openT = now + 0.16; this.say('breach', { v: 0.9, pr: 9 }); this.dip(0.5, 0.45); } else this.hit('knock', 0.95 + 0.3 * e.v, { rate: 1.02 - 0.1 * e.v, pan: pan * 0.4 }, 0.5); this.core.sfx.play('status.drunk', { delay: 0.5, v: 0.55 }); break;
      // 甩上天：抽一鞭，哨音跟着它往上爬；砸下来时一大片水
      case 'flip': if (e.how === 'breach') { this.openT = now + 0.5; h?.hush(0.45, 0.7); h?.yield(0.45, 0.5); this.say('breach', { v: 1, pan: pan * 0.4, rate: size, pr: 9, wet: 0.25 }); break; } this.dip(0.6, 0.45); this.say('lash', { v: 0.95 * (0.4 + 0.6 * far), pan: pan * 0.5, pr: 9, rate: size, gap: 0.2 }); this.raw('leapL', { v: 0.4 * far, rate: 1.1 * size, pan, t: 0.03, pr: 8 }); break;
      case 'belly': { const v = clamp(e.size / 4, 0.35, 1) * (0.35 + 0.65 * far); if (e.size > 2) this.hit('belly', (0.6 + 0.4 * v) * (this.has('gold') ? 0.6 : 1), { rate: e.size > 4.4 ? 0.88 : 1.05, pan }, 0.6); else { this.raw('splash1', { v: 0.6, rate: size, pan, pr: 8 }); [7, 10, 12].forEach((n, i) => this.note('blp', n, 0.3, 0.12 + 0.06 * i, 0.2, 0.4)); } break; }
      case 'recover': this.say('lunge', { v: 0.6 * far, rate: 0.85 * size, pan, pr: 7 }); break;
      // 鲯鳅跳：一次比一次累，那两粒音也一次比一次高
      case 'leap': { const n = 5 + Math.round(5 * (f?.tired ?? 0)); if (f?.temper === 'skip') { const j = 2 - f.hops; /* 打水漂：哒、哒、哒，一下比一下脆 */ this.raw('splash0', { v: 0.55 * far, rate: 1.1 + 0.15 * j, pan, pr: 7 }); if (!this.has('bare') && !this.has('reveal')) this.note('mar', n + 2 * j, 0.4 * far, 0.01, 0.12, 0.3, pan); break; } this.raw('leapS', { v: 0.6 * far, rate: 1.15 * size, pan, pr: 7 }); this.note('mar', n, 0.3 * far, 0.02, 0.2, 0.3, pan); this.note('mar', n + 2, 0.3 * far, 0.09, 0.3, 0.3, pan); break; }
      case 'catch': this.caught(e, s, size); break;
      case 'scoop': this.got = Math.max(e.total, this.rung); break;
      case 'haul': this.haul(e.n); break;
      // 血腥味招来了大鱼：两支号低低地托一声，水面慢慢开锅
      case 'frenzy': if (s.hooked) break; this.dip(0.7, 0.5, 0.5); [0, 4].forEach((n, i) => this.note('brs', n, 0.24, 0.6 + 0.12 * i, 1.1, 0.5)); break;
      // 大浪：老远一声号角，叫人掉头去迎
      case 'bigwave': { if (s.hooked) break; /* 正遛着鱼，不吹号打岔：浪自己的声音老远就听得见 */ this.dip(0.7, 1.6); const b = this.kit.get('horn'); if (b) g.start(b, { v: 0.36, rate: Math.pow(2, (((c12(this.core.music.key.tonic) - 9 + 18) % 12) - 6) / 12), lp: 1800, wet: 0.5, pr: 9 }); break; }
      // 绳
      case 'snap': this.calm(); h?.hush(0.2, 0.55); this.say('snap', { v: 1.75, pr: 9, wet: 0.12 }); this.say('crack', { v: 1.35, rate: 0.8, pr: 9, wet: 0.1 }); this.say('thunk', { v: 1.4, rate: 0.82, t: 0.012, pr: 9, wet: 0.08 }); /* 线头抽回来，呼地一下；啪声在石崖上弹回两回 */ this.raw('flyline', { v: 0.8, rate: 1.35, t: 0.05, pan: this.ear.tailPan * 0.5, pr: 8 }); this.say('crack', { v: 0.42, rate: 0.7, t: 0.19, pan: -0.6, pr: 7, wet: 0.6 }); this.say('crack', { v: 0.22, rate: 0.62, t: 0.37, pan: 0.6, pr: 6, wet: 0.8 }); this.say('wash', { v: 0.3, rate: 1.3, t: 0.2, pan: this.ear.tailPan * 0.7, pr: 6 }); this.sink( 0.05, 0.7, now); this.party = 0; break; // 啪，断得干脆；歌也跟着空大半秒
      case 'loosen': this.say('rusty', { v: 0.4 + 0.5 * e.v, rate: 0.85 + 0.4 * e.v, pan: pan * 0.6, pr: 8, gap: 0.3 }); break;
      case 'spit': this.calm(); this.party = 0; if (!mako) { this.dip(0.6, 0.5); this.say('sigh', { v: 0.8, pr: 9 }); this.note('mar', 4, 0.32, 0.3); this.note('mar', 1, 0.32, 0.48, 0.5); break; } this.dip(0.3, 0.6); this.raw('flyline', { v: 0.45, rate: 1.15, pan: this.ear.tailPan * 0.4, pr: 9 }); this.say('sigh', { v: 0.7, t: 0.12, pr: 8 }); this.say('lunge', { v: 0.5, t: 0.1, rate: 0.9, pan: this.ear.tailPan * 0.8, pr: 7 }); break;
      case 'wrap': this.say('zip', { v: 0.4 + 0.5 * clamp(s.rope.tension), rate: 0.95 + 0.25 * clamp(s.rope.tension), pan, pr: 8, gap: 0.5 }); break;
      case 'unwrap': break;
      case 'taut': if (this.lift) break; if (h && s.rope.tail === 'fish') h.yank(e.v, this.ear.tailPan); else this.say('tug', { v: 0.45 + 0.6 * e.v, rate: 1.12 - 0.18 * e.v, pr: 7, gap: 0.3, wet: 0.06, pan: this.ear.tailPan * 0.4 }); break; // 由松一下绷直：咚——嘣
      // 船和浪
      case 'jump': if (!this.has('ram')) this.raw('whoosh', { v: 0.35 + 0.35 * e.v, rate: 1.05 - 0.25 * e.v, gap: 0.4 }); break;
      case 'land': h?.thud(e.v); this.hit('flat', 0.2 + 0.6 * e.v, { rate: 1.15 - 0.25 * e.v }); break;
      case 'bump': { const own = Math.hypot(e.x - s.boat.x, e.z - s.boat.z) < 4; if (own) h?.thud(e.v); this.hit('stone', (0.3 + 0.55 * e.v) * (own ? 1 : 0.5 * far), { rate: 1.15 - 0.2 * e.v, pan }, own && e.v > 0.6 ? 0.6 : 0); break; }
      case 'ground': h?.thud(0.6); this.raw('scrape', { v: 0.5, rate: 1.15, pan, gap: 0.9 }); break;
      case 'overreef': this.raw('whooshL', { v: 0.6, pr: 7 }); [5, 7, 9, 10, 12, 14].forEach((n, i) => { this.note('plk', n, 0.36 + 0.03 * i, 0.04 + 0.065 * i, 0.35); if (i > 3) this.note('bel', n, 0.2, 0.04 + 0.065 * i, 0.6, 0.6); }); break;
      // 小船
      case 'grab': this.say('hey', { v: 0.9, pan: skiff, pr: 9, wet: 0.22 }); this.say('rodB', { v: 0.5, rate: 0.75, t: 0.16, pan: skiff }); break;
      case 'letgo': this.say('zip', { v: 0.5, rate: 0.75, pan: skiff, pr: 8 }); this.say('eh', { v: 0.9, t: 0.24, pan: skiff, pr: 9, wet: 0.22 }); break;
      case 'jolt': this.hit('stone', 0.3 + 0.3 * e.v, { rate: 0.95 + 0.3 * e.loose, pan: skiff }); this.say('rodC', { v: 0.5 + 0.35 * e.v, rate: 0.68 + 0.2 * e.loose, pan: skiff, pr: 8, gap: 0.35 }); this.note('mar', Math.round(5 * e.loose), 0.32, 0.05); break;
      case 'freed': this.raw('splash3', { v: 0.7, pan: skiff, pr: 9 }); [0, 2, 4, 5, 7, 9].forEach((n, i) => { this.note('mar', n + 2, 0.45, 0.1 + 0.075 * i, 0.5); this.note('brs', n, 0.17, 0.1 + 0.075 * i, 1.1 - 0.07 * i, 0.45); }); this.say('yahoo', { t: 0.55, v: 0.85, pan: skiff, pr: 9, wet: 0.25 }); this.cheer(true, now); break;
      case 'thanks': this.say('toot', { t: this.has('snap') ? 0.6 : 0.1, v: 0.85, pan: skiff, pr: 9, wet: 0.35 }); this.note('mar', 5, 0.32, 1.25); this.note('mar', 9, 0.32, 1.33, 0.6); break;
      case 'moor': { const k = 0.45 + 0.55 * this.far(s.skiff.x, s.skiff.z, s); this.note('bel', 5, 0.26 * k, 0, 0.8, 0.6, skiff); this.note('bel', 9, 0.28 * k, 0.12, 1, 0.6, skiff); break; }
      // 头一次用出这招：慢半拍再夸。飞过浅礁、空中接住本来就有一串，不重复
      case 'trick': if (e.id === 'yank') { [4, 9, 12].forEach((n, i) => this.note('plk', n, 0.52, 0.5 + 0.075 * i, 0.4, 0.35, 0.5 - 0.5 * i)); this.note('bel', 14, 0.3, 0.76, 0.8, 0.5, -0.4); break; }
        if (e.id === 'breach') { /* 哗完那声再夸：低的托住，一格一格蹿上去 */ [0, 5].forEach((n) => this.note('brs', n, 0.26, 0.85, 0.9, 0.4)); [0, 5, 7, 12, 17].forEach((n, i) => this.note('bel', n, 0.26 + 0.03 * i, 0.85 + 0.08 * i, 0.6, 0.5, 0.2 * (i & 1 ? 1 : -1))); break; }
        if (e.id !== 'hop' && e.id !== 'aircatch') [5, 7, 9, 10, 12, 14].forEach((n, i) => this.note('mar', n, 0.42 + 0.02 * i, 0.5 + 0.06 * i, 0.5, 0.45)); break;
      default: { const no: never = e; void no; }
    }
  }
  /** 哼一遍这种脾气的小动机 */
  private tune(w: Temper, t: number, k: number, pan = 0) { const [i, n, gap, v] = TUNE[w]; n.forEach((x, j) => this.note(i, x, v * k, t + gap * j, i === 'brs' ? gap * (j === n.length - 1 ? 2.2 : 0.8) : 0.3, 0.3, pan)); }
  /** 到手：啪的一声拍在掌心，接着就是歌里的音。刚揭晓、还亮着的，揭晓那段就是喝彩，不再叠一串 */
  private caught(e: Extract<SeaEvent, { k: 'catch' }>, s: SeaState, size: number) {
    const S = this.core.sfx, now = this.core.g.now, shark = e.kind === 'mako', big = shark || !!s.held?.big, fine = e.coat > 1, lit = now < this.lit; this.lift = false; this.rig?.thud(big ? 1 : 0.5); this.rig?.yield(0.4, 0.6); this.hit('pat', big ? 1.2 : 1.05, { rate: (big ? 0.88 : 1.1) * size, wet: 0.16 }); this.cheer(big || e.air || fine, now);
    if (this.show?.c === 3 && now - this.show.t > 0.8) this.show.t = now - HUSH[3]; if (lit) { if (e.coat < 2 && shark) this.tune(e.temper, 0.5, 0.8); return; }
    if (big || fine) S.play(e.best || e.coat === 3 ? 'land.gold' : 'land.perfect', { delay: 0.12, pr: 9, v: 0.8 }); else if (e.air) S.play('land.perfect', { delay: 0.1, pr: 9, v: 0.85 }); else this.run('mar', [5, 7, 10], 0.48, 0.08, 0.12, 0.6, 0.35); if (e.best && !big && !fine) this.run('bel', [8, 10, 12, 15], 0.3, 0.09, 0.6, 0.8, 0.5); if (shark) this.tune(e.temper, 1.25, 0.9);
  }
  /** 一把捞完：落在拍子上收一下，捞得越多收得越满 */
  private haul(n: number) {
    const now = this.core.g.now, t = Math.max(0, this.core.music.grid(2, 0.3) - now); this.got = this.rung = 0; if (n < 3) return; if (n < 7) { this.note('mar', 5, 0.38, t); this.note('mar', 9, 0.38, t + 0.08, 0.5); return; } if (n < 15) { [5, 7, 10].forEach((k, i) => this.note('mar', k, 0.5, t + 0.08 * i, 0.6, 0.35)); this.raw('coins', { v: 0.22, t }); return; }
    for (const k of [0, 2, 4, 5, 7]) this.note('brs', k, 0.17, t, 0.9, 0.4); for (const k of [10, 12, 14]) this.note('bel', k, 0.3, t, 0.9, 0.5); if (n >= 30) this.core.sfx.play('land.gold', { delay: t + 0.18, v: 0.8, pr: 9 }); else this.raw('spark2', { t: t + 0.05, v: 0.45 });
  }
  /** 画面停了：一直响着的都收住，下一帧来了自己接上 */
  rest() { if (!this.rig || this.rig.off) return; this.rig.rest(true); if (this.surge) { this.core.g.kill(this.surge); this.surge = null; } }
 
  dispose() { this.show = null; this.rig?.dispose(); this.rig = null; this.box.disconnect(); this.notch.disconnect(); this.boom.dispose(); }
}

export class SeaSound {
  readonly a = createAudio(); readonly kit = new Shop(); /** 外头每帧写好，Desk 照着来；中断后换了新的 Desk 也还是这一份 */ readonly place = PLACE(); private desk: Desk | null = null; private beat = 0; private off = false; private held = false; private peek = 0; private mu = 1; private fx = 1; /** 画面停住不走了：外头那几层也跟着收 */ onRest: () => void = () => {};
  /** 没点开始就先把采样备好；画面停住不走时（显卡被收走、弹出提示），一直响着的几层也要停，免得马达空响 */
  constructor(tune: Place['tune'] = 'sail') { this.place.tune = tune; this.a.scene(pick(tune), 0.6); this.vol(); if (typeof window !== 'undefined') window.setInterval(() => { if (performance.now() - this.beat > 700) { this.desk?.rest(); this.onRest(); } }, 350); }
  /** 平板上要在头一次触摸里调；切后台与回来由 src/audio 自己管 */
  unlock() { this.a.unlock(); }
  mute(v: boolean) { this.off = v; this.vol(); }
  /** 设置里的两条：音乐、音效，各 0..1，1 是配好的平衡。海浪底噪归音效。与静音互不相干，关了静音还是原来的大小。停着的时候也放一秒出来听听，不然拖着没个准 */
  volume(music: number, fx: number) { this.mu = clamp(music); this.fx = clamp(fx); if (this.held) this.peek = performance.now() + 1100; this.vol(); }
  /** 面板开着、手机竖过来了：一起静。歌在底下接着走，放开时拍子不断 */
  hold(on: boolean) { const now = performance.now(), open = this.peek > 0; if (this.peek && now > this.peek) this.peek = 0; if (on === this.held && open === (this.peek > 0)) return; this.held = on; if (!on) this.peek = 0; this.vol(); if (on) { this.desk?.rest(); this.onRest(); } }
  private vol() { this.a.setVolumes({ master: this.off || (this.held && !this.peek) ? 0 : 1, music: 0.76 * this.mu, sfx: this.fx, ambient: 0.8 * this.fx }); }
  /** src/audio 只交出一层薄接口，马达这些要接在它的总线上才能一起静音、一起挂起，所以从里面取。中断后它会换一个新的，跟着换 */
  get live(): Desk | null { const c = (this.a as unknown as { core?: Core | null }).core ?? null; if (c !== (this.desk?.core ?? null)) { this.desk?.dispose(); this.desk = c ? new Desk(c, this.kit, (s, f) => this.a.scene(pick(s, this.place.tune), f), this.place) : null; } return this.desk && (this.desk.core.g.ctx as AudioContext).state === 'running' ? this.desk : null; }
  reset() { this.live?.reset(); }
  /** 后头几场的歌，闲着时先做好 */
  ahead() { const c = this.live?.core; if (c) for (const x of LATER) { const n = trackOf(x, c.region.id, c.music.key); if (n) c.bank.want(needs(n.t)); } }
  /** 四个频段：底鼓 军鼓 高频 旋律，画面跟拍用 */
  bands(): readonly number[] | null { return this.a.bands?.() ?? null; }
  event(e: SeaEvent, s: SeaState) { void s; this.live?.event(e); }
  /** 左手被系统取消了：短短一声木响，不用盯着摇杆也知道要抬起再按 */ nudge() { this.live?.nudge(); }
  /** 画面右边朝哪：固定镜头时由外头照真镜头给，不给就是跟船那个镜头 */
  frame(s: SeaState, rdt: number, right?: { x: number; z: number }) { void rdt; this.beat = performance.now(); this.place.rx = right ? right.x : Math.cos(FACE.yaw); this.place.rz = right ? right.z : -Math.sin(FACE.yaw); this.live?.frame(s); }
}

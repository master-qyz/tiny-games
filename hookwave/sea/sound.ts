// 声音。只读规则的状态与事件，把每件事排开。规矩四条：
// 一，配乐之外不叠任何节拍乐器，紧张感交给配乐自己的分层和一条连续的弦乐长音；
// 二，一次只听一条鱼：钩上的那条，没钩着时是离饵最近、正盯着饵的那条。别的鱼只有很轻的水声，全场一起限流；
// 三，真撞上了才有撞击声，一件一声，同类隔得开；
// 四，收放线听得出对错：该收时棘轮越爬越亮，该松时硬按着越拧越尖，松开就顺了。
// 采样、配乐、总线用 src/audio 现成的；原料在 sound-bank，一直响着的几层在 sound-rig。
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { MusicScene } from '../src/audio/api';
import type { Core } from '../src/audio/core';
import type { Voice } from '../src/audio/graph';
import { Rand } from '../src/audio/dsp/core';
import { createAudio } from '../src/audio/index';
import { playNote } from '../src/audio/perform';
import { Par, type ShotId } from '../ride/engine-sound';
import type { FishState, SeaEvent, SeaState, Temper } from './api';
import { K } from './map';
import { Shop, type Mine } from './sound-bank';
import { EAR, Rig, type Ear } from './sound-rig';
import { feel } from './feel';
import { G } from './spec';
export { Shop } from './sound-bank';

/** 每种脾气一个小动机：上钩时报一声名字，收上船再唱一遍。乐器、和弦第几音、隔多久 */
const TUNE: Record<Temper, [i: 'mar' | 'bel' | 'plk' | 'brs', n: number[], gap: number, v: number]> = { plain: ['brs', [0, 0, 2], 0.17, 0.3], double: ['plk', [5, 5, 9, 9, 12], 0.095, 0.42], feint: ['bel', [9, 6, 11, 8], 0.12, 0.3], dive: ['brs', [4, 2, -3], 0.21, 0.32], high: ['mar', [5, 9, 14], 0.1, 0.4], skip: ['mar', [10, 10, 10, 12], 0.09, 0.4] };
/** 撞击五件：同一件至少隔几秒 */
const HIT = { knock: 0.7, stone: 0.7, flat: 0.55, belly: 0.5, deck: 0.4 };
/** 右边是哪边：镜头朝向不变，世界方向直接换成左右 */
const RX = Math.cos(K), RZ = -Math.sin(K);
/** 在船底下那一段；抢食还剩 t 秒时有多凶：前十秒足足的，后八秒慢慢收；音高折进一个八度 */
const UNDER = (f: FishState) => f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise', FADE = (t: number) => smooth(0, 8, t), c12 = (n: number) => ((Math.round(n) % 12) + 12) % 12;
interface Say { v?: number; rate?: number; pan?: number; /** 晚几秒 */ t?: number; /** 9 必须听见，6 平常，3 可以让路 */ pr?: number; wet?: number; /** 只响这么久 */ d?: number; /** 同一声至少隔几秒 */ gap?: number; tag?: string }
/** 绑在一个 Core 上，离线自检也直接用它 */
export class Desk {
  rig: Rig | null = null; private q: SeaEvent[] = []; private at: MusicScene | '' = ''; private last = 0; private bed: { v: Voice; p: Par } | null = null; private tone: Par; private push: Par; private gaps = new Map<string, number>(); private rnd = new Rand(41); private ear: Ear = EAR(); /** 采样库里的单件先过一道低切再进总线 */ private box: BiquadFilterNode; /** 供自检：让了路的声音 */ dropped: string[] = [];
  /** 此刻只听它：编号；上一帧这一秒里响过几声 */ private lead = 0; private recent: number[] = [];
  /** 沙丁：这一把捞了几条、响过几声、下一声最早何时 */ private got = 0; private rung = 0; private ringT = 0;
  /** 线：上一帧多长、净收多快；棘轮下一格何时、爬到哪了、上一颗是第几个音；拉扯上一刻是哪边 */ private len = 0; private rate = 0; private tickT = 0; private climb = 0; private rungAt = -1; private tookT = -9; private humK = 0; private side: Ear['mode'] = 'none';
  private stage = 1; private stageT = 0; private party = 0; private hot = 0; private mu = -1; private muT = 0; private fillT = -99; private flapT = 0; private gullT = 14; private dipT = -9;
  /** 正往上顶的那声渐强；破水那一刻音乐敞开到几时；回马枪回头几次了；滑头虚晃过没有、另一侧那声响过没有；大浪到船边那声响过没有 */ private surge: Voice | null = null; private openT = 0; private again = 0; private faked = false; private swoop = false; private crest = false;
  /** 紧张程度，供自检：0 没事 1 盯上了 2 上钩 3 冲过来 */ lv = 0;
  constructor(readonly core: Core, private kit: Shop, private scene: (s: MusicScene, fade: number) => void) { const g = core.g; this.tone = new Par(g.bus.music.tone.frequency, 25); this.push = new Par(g.bus.music.in.gain, 0.02); this.box = g.ctx.createBiquadFilter(); this.box.type = 'highpass'; this.box.frequency.value = 170; this.box.Q.value = 0.6; this.box.connect(g.bus.sfx.in); }
  event(e: SeaEvent) { this.q.push(e); }
  private has(k: SeaEvent['k']) { for (const e of this.q) if (e.k === k) return true; return false; }
  /** 同一声隔得够不够久 */
  private free(k: string, gap: number) { const now = this.core.g.now; if (now - (this.gaps.get(k) ?? -9) < gap) return false; this.gaps.set(k, now); return true; }
  /** 一秒里最多这么几声：要紧的总能响，次要的满了就不响 */
  private room(id: string, pr: number) { const now = this.core.g.now, q = this.recent; while (q.length && q[0]! < now - 1) q.shift(); if (pr < 9 && q.length >= (pr < 5 ? 4 : 7)) { if (this.dropped.length < 400) this.dropped.push(id); return false; } q.push(now); return true; }
  private say(id: Mine | ShotId, o: Say = {}): Voice | null { const g = this.core.g, b = this.kit.get(id), pr = o.pr ?? 6; if (!b || (o.gap && !this.free(id, o.gap)) || !this.room(id, pr)) return null; return g.start(b, { t: g.now + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined, tag: o.tag }); }
  /** 采样库里的单件：大水花、木头、扣子。都切掉低频 */
  private raw(id: string, o: Say = {}) { const g = this.core.g, b = g.bank.one(id), pr = o.pr ?? 6; if (b && (!o.gap || this.free(id, o.gap)) && this.room(id, pr)) g.start(b, { t: g.now + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, pr, dur: o.d, rel: o.d ? 0.09 : undefined, to: this.box }); }
  /** 真撞上了：一声，同类隔开；要紧的让配乐让一步 */
  private hit(id: keyof typeof HIT, v: number, o: Say = {}, dip = 0) { if (v < 0.05 || !this.free(id, HIT[id])) return; this.say(id, { v, pr: 9, ...o }); if (dip) this.dip(dip, 0.3); }
  /** 配乐让一步。让得太勤反倒是一抽一抽的，隔开些 */
  private dip(to: number, hold: number, t = 0) { const g = this.core.g; if (g.now - this.dipT < 1.2) return; this.dipT = g.now; g.duck('music', to, hold, g.now + t); }
  /** 别的鱼在旁边闹：全场一起限流，一秒最多两声半，很轻 */
  private ripple(x: number, z: number, v: number, s: SeaState) { const k = 0.3 * v * this.far(x, z, s); if (k < 0.03 || !this.free('ripple', 0.4)) return; this.say(this.rnd.uni() < 0.5 ? 'ripA' : 'ripB', { v: k, rate: 0.85 + 0.4 * this.rnd.uni(), pan: this.pan(x, z, s), pr: 3 }); }
  private note(i: 'mar' | 'bel' | 'plk' | 'brs' | 'blp', n: number, v: number, t = 0, d = 0.4, wet = 0.3, pan = 0) { const g = this.core.g; playNote(g, i, this.core.music.tone(n), { t: g.now + t, d, v, wet, pan, pr: 6 }); }
  private pan(x: number, z: number, s: SeaState) { const dx = x - s.boat.x, dz = z - s.boat.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : clamp((dx * RX + dz * RZ) / Math.max(d, 6), -1, 1) * 0.8; }
  /** 远处的事轻一些 */
  private far(x: number, z: number, s: SeaState) { const d = Math.max(0, Math.hypot(x - s.boat.x, z - s.boat.z) - 9) / 20; return 1 / (1 + d * d); }
  private fish(id: number, s: SeaState) { for (const f of s.fish) if (f.id === id) return f; return null; }

  /** 每帧。先看清该听哪条鱼，再把这一帧的事排开，最后调一直响着的几层和配乐 */
  frame(s: SeaState) {
    const c = this.core, g = c.g, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; if (!this.rig && this.kit.ready) this.rig = new Rig(c, this.kit);
    this.focus(s); for (const e of this.q) this.on(e, s); this.q.length = 0; this.listen(s); this.pull(s, now, dt); if (this.rig?.off) this.rig.rest(false); this.rig?.tick(s, this.ear); this.bells(now); this.flap(s, dt); this.prowl(s, now);
    if (!this.bed) { const b = g.bank.one('sea'), v = b && g.start(b, { v: 0.45, att: 1.5, dur: Infinity, bus: 'amb', pr: 9, tag: 'sea' }); if (v) this.bed = { v, p: new Par(v.g.gain, 0.02) }; } else if (now - this.bed.v.t0 > 3) this.bed.p.to(0.4 + 0.3 * this.ear.surf, 0.4, now);
    if (this.lv) this.gullT = Math.max(this.gullT, 9); else if ((this.gullT -= dt) < 0) { this.gullT = 20 + 26 * this.rnd.uni(); this.raw('gull', { v: 0.2, pan: 0.7 * this.rnd.bi(), pr: 3, wet: 0.4 }); }
    this.music(s, now);
  }
  /** 该听哪条：钩上的；没钩着就是离饵最近、正盯着饵的。正听着的那条不轻易换，别家得近上一大截才换 */
  private focus(s: SeaState) { if (s.hooked) { this.lead = s.hooked.id; return; } let id = 0, d0 = 1e9; for (const f of s.fish) { if (f.mood !== 'keen' && f.mood !== 'strike') continue; let d = Math.hypot(f.x - s.bait.x, f.z - s.bait.z); if (f.id === this.lead) d *= 0.6; if (d < d0) { d0 = d; id = f.id; } } if (id) this.lead = id; }
  /** 看一圈：沙丁、鲨鱼、浪各在哪边、离多近 */
  private listen(s: SeaState) {
    const e = this.ear, b = s.boat, h = s.hooked; e.fry = e.fear = e.surf = 0; for (const c of s.schools) { const d = Math.max(0, Math.hypot(c.cx - b.x, c.cz - b.z) - c.spread), q = d > 26 ? 0 : smooth(26, 3, d) * (0.32 + 0.68 * c.fear); if (q > e.fry) { e.fry = q; e.fear = c.fear; e.fryPan = this.pan(c.cx, c.cz, s); } }
    e.rush = e.deep = e.brew = 0; let dread = 0; const mine = h?.kind === 'mako' && h.mood === 'hooked', near = (f: FishState) => smooth(27, 2.5, Math.hypot(f.x - b.x, f.z - b.z));
    if (h && mine) { e.who = h.temper; e.nearPan = this.pan(h.x, h.z, s); if (h.deed === 'charge' || h.deed === 'turn' || h.deed === 'veer') { const go = h.deed !== 'turn'; e.near = near(h) * (h.deed === 'charge' ? 1 : 0.6); e.rush = go ? smooth(0, 0.3, h.t) : 0; dread = go ? 0.35 + 0.65 * near(h) : 0.2 + 0.25 * clamp(h.t); } else if (UNDER(h)) { const k = h.t / Math.max(0.1, h.dur); e.deep = h.deed === 'sink' ? 0.02 + 0.16 * smooth(0.2, 1, k) : h.deed === 'lurk' ? 0.18 + 0.72 * clamp(k) : 1; dread = 0.2 + 0.7 * e.deep; } else dread = 0.1; e.brew = (h as { brew?: number }).brew ?? 0; dread += 0.15 * e.brew; }
    // 没钩着时，盯着饵的那条鲨鱼；钩着鲯鳅时，来抢的那条。只听最近的一条
    if (!mine) for (const f of s.fish) if (f.kind === 'mako' && f !== h && (f.mood === 'strike' || f.mood === 'keen') && (h || f.id === this.lead)) { const k = (f.mood === 'strike' ? 0.6 : 0.12 + 0.38 * f.appetite) * smooth(40, 10, Math.hypot(f.x - s.bait.x, f.z - s.bait.z)); if (k > dread) { dread = k; e.nearPan = this.pan(f.x, f.z, s); } }
    const z = s.frenzy; e.boil = 0; if (z) { e.boil = (0.25 + 0.75 * FADE(z.t)) * Math.min(1, (G.frenzy.t - z.t) / 1.2) * smooth(80, 12, Math.hypot(z.x - b.x, z.z - b.z)); e.boilPan = this.pan(z.x, z.z, s); dread = Math.max(dread, 0.38 * e.boil); }
    e.dread = dread; e.big = 0; e.bigGo = 99;
    e.fly = h && (h.mood === 'flip' || h.mood === 'leap') ? h : null; if (e.fly) e.flyPan = this.pan(e.fly.x, e.fly.z, s); const t = s.rope.tail === 'skiff' ? s.skiff : h; e.tailPan = t ? this.pan(t.x, t.z, s) : 0;
    for (const w of s.swells) { const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), dx = w.x - b.x, dz = w.z - b.z, along = dx * fx + dz * fz, wide = Math.max(0, Math.abs(dx * -fz + dz * fx) - w.half);
      // 大浪另算：老远就听得见，推到船边最响，过去了很快就退
      if (w.big) { const k = w.h / Math.max(0.1, w.top), d = Math.abs(along); e.big = Math.max(e.big, k * Math.exp(-(wide * wide) / 260) * (0.2 * smooth(125, 18, d) + 0.8 * Math.exp(-((d / (along > 0 ? 9 : 17)) ** 2)))); e.bigGo = -along; e.bigPan = this.pan(b.x + fx * along, b.z + fz * along, s); continue; }
      const q = (w.h / G.swell.h) * Math.exp(-(along * along) / 90 - (wide * wide) / 160); if (q > e.surf) { e.surf = q; e.surfPan = this.pan(b.x + fx * along, b.z + fz * along, s); } }
  }
  /** 沙丁落进船里：一条一声，五声一组往上挪，像倒了一串铃铛。来得太快就跳着响 */
  private bells(now: number) {
    while (this.rung < this.got && this.ringT < now + 0.02) { const left = this.got - this.rung; this.rung += left > 8 ? Math.ceil(left / 8) : 1; const i = this.rung - 1, k = i % 5, n = 5 + k + Math.min(6, Math.floor(i / 5)), t = Math.max(0, this.ringT - now), p = (i & 1 ? 1 : -1) * (0.15 + 0.08 * k); this.ringT = Math.max(now, this.ringT) + 0.066; this.note('mar', n, 0.52 / (1 + 0.03 * left), t, 0.1, 0.25, p); if (k === 4) this.note('bel', n, 0.22, t, 0.12, 0.4, -p); }
  }

  /** 拉扯：该收还是该松，闭着眼也听得出来 */
  private pull(s: SeaState, now: number, dt: number) {
    const e = this.ear, r = s.rope, u = s.tug, fl = feel(s), fish = r.tail === 'fish', held = fish || r.tail === 'skiff', v = r.tail === 'none' ? 0 : clamp((this.len - r.len) / Math.max(0.004, dt), -20, 20); this.len = r.len; this.rate = Math.abs(v) > 19.9 ? this.rate : damp(this.rate, v, 14, dt);
    const gain = fish ? u.gain : this.rate, mode = fl.mode; e.mode = mode; e.k = fish ? u.heat : 0; e.strain = Math.max(r.fray, fish ? 0.45 * smooth(0.62, 1, u.heat) : 0); /* 还没红就先轻轻吱起来，越紧越尖 */ e.hold = r.reeling; e.pay = r.tail === 'bait' ? 0 : Math.max(0, -gain);
    // 弦鸣：吃着劲才唱，越紧越高，快拽翻时再往上拧一把。只停在这会儿和弦的音上，换音时滑过去；乱滑的一根低音跟歌是打架的
    const M = this.core.music, T = r.tension, on = held && T > 0.05, up = (mode === 'take' ? 1.5 : 3) * Math.min(1.3, T) + 2 * (s.hooked?.mood === 'hooked' ? s.hooked.tilt : 0); if (Math.abs(up - this.humK - 0.5) > 0.7) this.humK = Math.floor(up); const n = this.rungs(this.humK, now, 50) - M.key.line; this.core.setLine(on, on ? { note: n + (n % 12 === 5 ? 0.16 : 0) /* 弦那边会往五声音阶上靠，四度得先垫一点才准 */, tension: clamp(T * (mode === 'take' ? 0.5 : 0.75) + 0.3 * e.strain, 0, 1.2), vib: clamp(0.06 + 0.8 * smooth(0.2, 0.95, e.strain)), pan: e.tailPan, reel: 0 } : undefined);
    if (mode !== this.side) { const was = this.side; this.side = mode; if (was === 'take') this.tookT = now; if (mode === 'take' && (was === 'give' || now - this.tookT > 1.2)) this.ease(was === 'give' ? 1 : 0.7); /* 掉头那会儿一会儿算一会儿不算，别跟着叮叮叮 */ else if (mode === 'give' && was === 'take') this.brace(s); }
    // 棘轮：收得越快越密；它没劲时一颗颗踩着和弦往上爬：线收得越短越高，一口气按住还要再高一截。它一挣把线拽出去，下回就从低一点的地方接着爬
    const good = mode === 'take', reel = r.reeling && r.tail !== 'none' && gain > 0.4 && mode !== 'give'; this.climb = mode === 'give' ? 0 : reel && good ? Math.min(1, this.climb + dt / 1.8) : Math.max(0, this.climb - dt * 0.8);
    if (!reel) { this.tickT = 0; this.rungAt = -1; return; } if (this.tickT < now) this.tickT = now + 0.004; const b = this.kit.get('tick'), hz = clamp(5 + 1.7 * gain, 6, 21), k = good ? Math.floor(5.99 * clamp(0.72 * clamp((20 - r.len) / 16) + 0.42 * this.climb)) : 0; if (!b) return;
    if (good && k !== this.rungAt) { if (k > this.rungAt && this.rungAt >= 0) playNote(this.core.g, 'mar', this.rungs(k, now), { t: now, d: 0.25, v: 0.2 + 0.03 * k, wet: 0.4, pan: e.tailPan * 0.3, pr: 6 }); this.rungAt = k; }
    const rate = Math.pow(2, (this.rungs(k, now) - 81) / 12); /* 采样是 A6，高八度着用：一颗颗都落在歌的和弦里 */
    for (const end = now + Math.max(0.045, dt * 1.6); this.tickT < end; this.tickT += (1 / hz) * (1 + 0.05 * this.rnd.bi())) this.core.g.start(b, { t: this.tickT, v: (good ? 0.8 + 0.25 * this.climb : fish ? 0.45 : 0.28) * (0.8 + 0.2 * this.rnd.uni()), rate, pan: e.tailPan * 0.25, wet: 0.08, pr: 3, tag: 'tick' });
  }
  /** 往上爬的第 k 级：从 from（棘轮是 E4）往上数，这会儿和弦里的一三五。和弦换了也还在这一带，不会忽地掉下来 */
  private rungs(k: number, now: number, from = 64) { const M = this.core.music; for (const n of [0, 1, 2, 5, 6, 7, 10, 11, 12, 15, 16, 17]) { const m = M.tone(n, now); if (m >= from && k-- <= 0) return m; } return 88; }
  /** 它没劲了：轻轻两粒铃，快收。多近的两回也只响一次 */
  private ease(k: number) { if (!this.free('ease', 0.6)) return; this.note('bel', 7, 0.17 * k, 0, 0.3, 0.45); this.note('bel', 10, 0.2 * k, 0.075, 0.5, 0.5); }
  /** 它又使上劲了：喷一口气 */
  private brace(s: SeaState) { const f = s.hooked; if (f && this.free('brace', 0.6)) this.say('huff', { v: 0.6, rate: f.kind === 'mako' ? 0.88 : 1.25, pan: this.ear.tailPan * 0.6, pr: 7 }); }
  /** 翻着肚皮的：时不时拨一下水；快缓过来时勤一些，催你收 */
  private flap(s: SeaState, dt: number) { const f = s.hooked; if (f?.mood !== 'belly') { this.flapT = 0.8; return; } if ((this.flapT -= dt * s.slow) > 0) return; const k = f.kind === 'mako' ? clamp(f.t / Math.max(1, f.dur)) : 0.2; this.flapT = lerp(1, 0.42, smooth(0.45, 1, k)) * (0.85 + 0.3 * this.rnd.uni()); this.say('flop', { v: 0.32 + 0.2 * k, rate: (f.draw > 4 ? 0.85 : 1.1) + 0.2 * k + 0.1 * this.rnd.bi(), pan: this.pan(f.x, f.z, s), pr: 4 }); }

  /** 鲨鱼绕着船兜、大浪压过来：这几件不靠事件，看着状态走 */
  private prowl(s: SeaState, now: number) {
    const h = s.hooked, d = h?.mood === 'hooked' ? h.deed : ''; if (this.surge && d !== 'rise') { this.core.g.kill(this.surge, now, 0.015); this.surge = null; }
    if (d === 'veer') { if (!this.swoop && h!.t > 0.45) { this.swoop = true; this.say('swoop', { v: 0.8, pan: this.pan(h!.x, h!.z, s), pr: 9, wet: 0.2 }); } } else this.swoop = false;
    const a = this.ear.bigGo; if (a > 12 || this.ear.big <= 0) this.crest = false; else if (!this.crest && a < 2.5 && a > -4) { this.crest = true; this.raw('splash4', { v: 0.42 * this.ear.big, rate: 0.85, pr: 7 }); }
  }

  // ───── 配乐 ─────
  private go(sc: MusicScene, fade: number) { if (sc === this.at) return; this.at = sc; this.scene(sc, fade); this.core.pump(); }
  /** 进副歌。只有咬钩那一下配得上配乐自带的过门；别的缘故悄悄推上去，不滚鼓 */
  private fight(big: boolean, now: number) { const M = this.core.music; if (this.at === 'fight') return; if (big && now - this.fillT > 12) this.fillT = now; else if (M.scene !== 'silence') M.scene = 'big'; this.go('fight', 0.02); }
  /** 换层：直接拧各层音量，对着小节线，不带过门。鲨鱼一来一回地冲，每回都滚一串通鼓就乱了 */
  private layer(n: number, now: number) { const M = this.core.music, up = n > M.mood.stage, p = M.beat(now); M.mood.stage = n as 1; M.mood.hush = false; M.apply(up ? 0.05 : 0.5, p && up ? now + ((Math.ceil(p.pos / 4) * 4 - p.pos) * 60) / p.bpm : now); }
  /** 重新开局：把上一局留下的念头清掉，正在响的由它们自己收尾 */
  reset() { this.q.length = 0; this.party = this.hot = this.stageT = this.muT = this.got = this.rung = this.lead = this.climb = 0; this.stage = 1; this.mu = -1; this.side = 'none'; this.again = this.openT = 0; this.faked = this.swoop = this.crest = false; this.core.music.set({ stage: 1, broken: false, hush: false, chain: 0 }); }
  /** 收上来了：大鱼整段砸回来唱两小节，小鱼只多唱一会儿 */
  private cheer(big: boolean, now: number) { const M = this.core.music; if (big) { this.fight(false, now); M.mood.stage = 3; M.set({ broken: true, hush: false }); this.stage = 3; } this.party = now + (big ? 5 : 2.6); }
  private music(s: SeaState, now: number) {
    const M = this.core.music, f = s.hooked, b = s.boat, fast = clamp((b.speed - 3) / 10), tug = s.rope.tail === 'skiff'; let eye = tug; for (const q of s.fish) if (q.mood === 'keen' || q.mood === 'strike') eye = true; if (eye) this.hot = now + 3.5;
    // 鱼之外还有两样能把曲子推高一层：抢食（十八秒里慢慢收）、大浪推到跟前。过去了就落回来
    const deep = !!f && f.mood === 'hooked' && UNDER(f), rage = f?.kind === 'mako' && f.mood === 'hooked' && !deep && f.deed !== 'flee' && f.deed !== 'dart', warm = now < this.hot, fury = s.frenzy ? FADE(s.frenzy.t) : 0, by = this.ear.bigGo < 26 && this.ear.bigGo > -13, wave = by ? smooth(0.12, 0.7, this.ear.big) : 0, hype = Math.max(fury, wave), lift = fury > 0.3 || (by && this.ear.big > 0.12); this.lv = f ? (rage ? 3 : 2) : warm ? 1 : 0;
    if (f || (lift && now > this.party)) {
      if (this.party) { this.party = 0; if (M.mood.broken) M.set({ broken: false }); }
      const want = clamp((!f ? (fury > 0.3 ? 2 : 1) : rage ? 3 : deep ? 1 : f.kind === 'mako' ? 2 : f.tired > 0.1 ? 2 : 1) + (f?.big || (f && lift && !deep) ? 1 : 0), 1, 3); if (this.at !== 'fight') { this.stage = want; this.stageT = now; M.mood.stage = want as 1; this.fight(!!f, now); }
      // 加一层等下个小节线；减一层先等够一阵，一来一回的冲锋之间就不会忽上忽下
      else if (want > this.stage || (want < this.stage && now > this.stageT + (deep ? 1 : 5))) { this.stage = want; this.stageT = now; } else if (want === this.stage) this.stageT = now;
      if (M.mood.stage !== this.stage || M.mood.hush) this.layer(this.stage, now); M.tension(0.46 + 0.3 * smooth(0.25, 1, this.ear.strain));
    } else if (now > this.party) { this.party = 0; this.go('sail', 0.3); this.stage = 1; if (now > this.muT) { const v = warm ? 1 : 0.3 + 0.7 * fast; if (Math.abs(v - this.mu) > 0.08) { this.mu = v; this.muT = now + 0.3; M.speed = v; M.apply(warm ? 0.25 : 0.7); } } }
    // 整首歌再过一道闸：鱼翻上天、自己飞起来、撞懵了，都像隔了一层；一落地就敞开。越紧张推得越满一点
    // 鲨鱼一沉下去，整首歌也跟着沉到水底下；它往上顶时一点点透亮，破水那一刻猛地敞开，愣半秒再闷
    const flip = f?.mood === 'flip', open = now < this.openT; this.push.to(this.party ? 1.25 : deep ? 1.05 : Math.min(1.35, [0.98, 1.06, 1.16, 1.26][this.lv]! + 0.1 * hype), 0.5, now); this.tone.to(open ? 20000 : deep ? (f!.deed === 'rise' ? 480 + 1500 * (1 - clamp(f!.landT / G.mako.rise)) ** 2 : 480) : flip ? 700 : b.stun > 0 ? 900 : b.air && b.airT > 0.08 ? 2600 : 20000, open ? 0.008 : deep ? (f!.deed === 'sink' ? 0.22 : 0.08) : flip || b.air ? 0.05 : 0.03, now);
  }

  // ───── 一件一件的事 ─────
  private on(e: SeaEvent, s: SeaState) {
    const g = this.core.g, now = g.now, h = this.rig, f = 'id' in e && typeof e.id === 'number' ? this.fish(e.id, s) : null, x = 'x' in e ? e.x : (f?.x ?? s.boat.x), z = 'z' in e ? e.z : (f?.z ?? s.boat.z), pan = this.pan(x, z, s), far = this.far(x, z, s), size = clamp(Math.pow((f?.draw ?? 3.3) / 3.3, -0.25), 0.74, 1.25), mako = 'kind' in e && e.kind === 'mako', skiff = this.pan(s.skiff.x, s.skiff.z, s) * 0.6;
    // 不归这会儿听的那条：只给一点水声，它干什么都一样
    if (f && f.id !== this.lead && f !== s.hooked && e.k !== 'catch' && e.k !== 'bite' && e.k !== 'steal') { this.ripple(x, z, e.k === 'belly' || e.k === 'flip' ? 1.6 : e.k === 'keen' ? 0.5 : 1, s); return; }
    switch (e.k) {
      // 饵
      case 'hopbait': this.raw('splash0', { v: 0.36, rate: 1.3, pan, pr: 4, gap: 0.15 }); break;
      case 'plop': if (this.has('belly') || this.has('catch')) break; { const h0 = s.hooked, own = Math.hypot(x - s.bait.x, z - s.bait.z) < 1.5 || (h0 && Math.hypot(x - h0.x, z - h0.z) < 3); if (!own) this.ripple(x, z, 0.6 + 0.6 * e.v, s); else this.raw(e.v < 0.35 ? 'splash0' : e.v < 0.75 ? 'splash1' : 'splash2', { v: (0.3 + 0.35 * e.v) * far, rate: 1.15 - 0.15 * e.v, pan, pr: 5, gap: 0.2 }); } break;
      case 'newbait': this.say('drip', { v: 0.6, pr: 4 }); this.note('blp', 5, 0.2, 0.05, 0.1); this.note('blp', 9, 0.2, 0.13, 0.12); break;
      case 'nobait': this.note('mar', 4, 0.38, 0.3); this.note('mar', 2, 0.38, 0.46); this.note('mar', 0, 0.38, 0.66, 0.6); break;
      // 盯上、扑、咬
      case 'keen': if (mako) this.say('lunge', { v: 0.3 * far, rate: 0.72, pan, pr: 5, gap: 2 }); else this.note('blp', 9, 0.22, 0, 0.16, 0.35, pan); break;
      case 'strike': this.say('lunge', { v: (mako ? 0.85 : 0.5) * far, rate: mako ? 0.95 : 1.3, pan, pr: 7, gap: 0.3 }); break;
      case 'whiff': this.say('miss', { v: (mako ? 0.8 : 0.5) * far, rate: mako ? 0.9 : 1.25, pan, pr: 6, gap: 0.3 }); break;
      case 'bite': this.again = 0; this.faked = false; this.core.sfx.play('bite.hook', { pan: pan * 0.5, pr: 9, rate: mako ? 0.95 : 1.12, v: 0.85 }); if (f) this.tune(f.temper, 0.42, 1, pan * 0.5); break;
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
      case 'surge': case 'spent': break; // 松紧的提示看状态走（pull），这里不再响一遍
      case 'red': this.raw('creakL', { v: 0.7, rate: 1.35, pan: this.ear.tailPan * 0.4, pr: 9, gap: 0.8 }); break; // 太紧了：竿子嘎地一声
      case 'lax': this.raw('flyline', { v: 0.32, pan: this.ear.tailPan * 0.4, pr: 7, gap: 1 }); break; // 太松了：线软软地甩了一下
      case 'shake': this.say('rusty', { v: 0.9, rate: 1.3, pan: pan * 0.6, pr: 9 }); this.say('flop', { v: 0.7, rate: 1.1, pan, pr: 8 }); break; // 最后甩那下头
      case 'hoist': this.say('lash', { v: 0.6, rate: 1.15 * size, pan: pan * 0.4, pr: 8 }); this.raw('leapS', { v: 0.5, rate: size, pan, t: 0.05, pr: 7 }); break; // 一竿子挑出水
      case 'pass': { this.again = f?.temper === 'double' && f.deed === 'burst' ? this.again + 1 : 0; this.faked = false; const k = smooth(8, 1.6, e.near); this.say('swish', { v: 0.5 + 0.6 * k, rate: 0.95 + 0.12 * k, pan, pr: 9, wet: 0.22 }); if (k > 0.5) this.note('bel', 12, 0.2 * k, 0.05, 0.5, 0.5, -pan); break; }
      case 'ram': this.again = 0; this.faked = false; h?.choke(0.8); if (this.surge) { this.openT = now + 0.16; this.say('breach', { v: 0.9, pr: 9 }); this.dip(0.5, 0.45); } else this.hit('knock', 0.75 + 0.25 * e.v, { rate: 1.02 - 0.1 * e.v, pan: pan * 0.4 }, 0.5); this.core.sfx.play('status.drunk', { delay: 0.5, v: 0.55 }); break;
      // 甩上天：抽一鞭，哨音跟着它往上爬；砸下来时一大片水
      case 'flip': if (e.how === 'breach') { this.openT = now + 0.5; h?.hush(0.45, 0.7); this.say('breach', { v: 1, pan: pan * 0.4, rate: size, pr: 9, wet: 0.25 }); break; } this.dip(0.6, 0.45); this.say('lash', { v: 0.95 * (0.4 + 0.6 * far), pan: pan * 0.5, pr: 9, rate: size, gap: 0.2 }); this.raw('leapL', { v: 0.4 * far, rate: 1.1 * size, pan, t: 0.03, pr: 8 }); break;
      case 'belly': { const v = clamp(e.size / 4, 0.35, 1) * (0.35 + 0.65 * far); if (e.size > 2) this.hit('belly', 0.6 + 0.4 * v, { rate: e.size > 4.4 ? 0.88 : 1.05, pan }, 0.6); else { this.raw('splash1', { v: 0.6, rate: size, pan, pr: 8 }); [7, 10, 12].forEach((n, i) => this.note('blp', n, 0.3, 0.12 + 0.06 * i, 0.2, 0.4)); } break; }
      case 'recover': this.say('lunge', { v: 0.6 * far, rate: 0.85 * size, pan, pr: 7 }); break;
      // 鲯鳅跳：一次比一次累，那两粒音也一次比一次高
      case 'leap': { const n = 5 + Math.round(5 * (f?.tired ?? 0)); if (f?.temper === 'skip') { const j = 2 - f.hops; /* 打水漂：哒、哒、哒，一下比一下脆 */ this.raw('splash0', { v: 0.55 * far, rate: 1.1 + 0.15 * j, pan, pr: 7 }); this.note('mar', n + 2 * j, 0.4 * far, 0.01, 0.12, 0.3, pan); break; } this.raw('leapS', { v: 0.6 * far, rate: 1.15 * size, pan, pr: 7 }); this.note('mar', n, 0.3 * far, 0.02, 0.2, 0.3, pan); this.note('mar', n + 2, 0.3 * far, 0.09, 0.3, 0.3, pan); break; }
      case 'catch': this.caught(e, s, size); break;
      case 'scoop': this.got = Math.max(e.total, this.rung); break;
      case 'haul': this.haul(e.n); break;
      // 血腥味招来了大鱼：两支号低低地托一声，水面慢慢开锅
      case 'frenzy': this.dip(0.7, 0.5, 0.5); [0, 4].forEach((n, i) => this.note('brs', n, 0.24, 0.6 + 0.12 * i, 1.1, 0.5)); break;
      // 大浪：老远一声号角，叫人掉头去迎
      case 'bigwave': { this.dip(0.7, 1.6); const b = this.kit.get('horn'); if (b) g.start(b, { v: 0.36, rate: Math.pow(2, (((c12(this.core.music.key.tonic) - 9 + 18) % 12) - 6) / 12), lp: 1800, wet: 0.5, pr: 9 }); break; }
      // 绳
      case 'snap': this.raw('twang', { v: 0.75, pr: 9 }); this.raw('tapeStop', { v: 0.45, t: 0.03, pr: 9 }); this.core.music.tape(); this.party = 0; break;
      case 'loosen': this.say('rusty', { v: 0.4 + 0.5 * e.v, rate: 0.85 + 0.4 * e.v, pan: pan * 0.6, pr: 8, gap: 0.3 }); break;
      case 'spit': this.party = 0; if (!mako) { this.dip(0.6, 0.5); this.say('sigh', { v: 0.8, pr: 9 }); this.note('mar', 4, 0.32, 0.3); this.note('mar', 1, 0.32, 0.48, 0.5); break; } this.core.sfx.play('bite.gone', { delay: 0.05 }); this.core.music.tape(); break;
      case 'wrap': this.say('zip', { v: 0.4 + 0.5 * clamp(s.rope.tension), rate: 0.95 + 0.25 * clamp(s.rope.tension), pan, pr: 8, gap: 0.5 }); break;
      case 'unwrap': break;
      case 'taut': this.say('pluck', { v: 0.3 + 0.5 * e.v, rate: Math.pow(2, (this.core.music.tone(e.v > 0.5 ? 0 : 2) - 57) / 12), pr: 7, gap: 0.3, pan: this.ear.tailPan * 0.4 }); break;
      // 船和浪
      case 'jump': if (!this.has('ram')) this.raw('whoosh', { v: 0.35 + 0.35 * e.v, rate: 1.05 - 0.25 * e.v, gap: 0.4 }); break;
      case 'land': h?.thud(e.v); this.hit('flat', 0.2 + 0.6 * e.v, { rate: 1.15 - 0.25 * e.v }); break;
      case 'bump': { const own = Math.hypot(e.x - s.boat.x, e.z - s.boat.z) < 4; if (own) h?.thud(e.v); this.hit('stone', (0.3 + 0.55 * e.v) * (own ? 1 : 0.5 * far), { rate: 1.15 - 0.2 * e.v, pan }, own && e.v > 0.6 ? 0.6 : 0); break; }
      case 'ground': h?.thud(0.6); this.raw('scrape', { v: 0.5, rate: 1.15, pan, gap: 0.9 }); break;
      case 'overreef': this.raw('whooshL', { v: 0.6, pr: 7 }); [5, 7, 9, 10, 12, 14].forEach((n, i) => { this.note('plk', n, 0.36 + 0.03 * i, 0.04 + 0.065 * i, 0.35); if (i > 3) this.note('bel', n, 0.2, 0.04 + 0.065 * i, 0.6, 0.6); }); break;
      // 小船
      case 'grab': this.say('hey', { v: 0.9, pan: skiff, pr: 9, wet: 0.22 }); this.raw('lineCreak', { v: 0.3, rate: 0.95, t: 0.16 }); break;
      case 'letgo': this.say('zip', { v: 0.5, rate: 0.75, pan: skiff, pr: 8 }); this.say('eh', { v: 0.9, t: 0.24, pan: skiff, pr: 9, wet: 0.22 }); break;
      case 'jolt': this.raw('creakL', { v: 0.5 + 0.35 * e.v, rate: 1 + 0.5 * e.loose, pan: skiff, pr: 8, gap: 0.35 }); this.note('mar', Math.round(5 * e.loose), 0.32, 0.05); break;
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
  /** 上船：湿漉漉搁上木板的一声，接着就是歌里的音 */
  private caught(e: Extract<SeaEvent, { k: 'catch' }>, s: SeaState, size: number) {
    const S = this.core.sfx, shark = e.kind === 'mako', big = shark || !!s.held?.big; this.rig?.thud(big ? 1 : 0.5); this.hit('deck', big ? 1 : e.air ? 0.85 : 0.75, { rate: (big ? 0.88 : e.air ? 1.2 : 1.08) * size });
    if (big) S.play(e.best ? 'land.gold' : 'land.perfect', { delay: 0.12, pr: 9, v: 0.8 }); else if (e.air) S.play('land.perfect', { delay: 0.1, pr: 9, v: 0.85 }); else [5, 7, 10].forEach((n, i) => this.note('mar', n, 0.48, 0.12 + 0.08 * i, 0.6, 0.35)); if (e.best && !big) [8, 10, 12, 15].forEach((n, i) => this.note('bel', n, 0.3, 0.6 + 0.09 * i, 0.8, 0.5)); if (shark) this.tune(e.temper, 1.25, 0.9); this.cheer(big || e.air, this.core.g.now);
  }
  /** 一把捞完：落在拍子上收一下，捞得越多收得越满 */
  private haul(n: number) {
    const now = this.core.g.now, t = Math.max(0, this.core.music.grid(2, 0.3) - now); this.got = this.rung = 0; if (n < 3) return; if (n < 7) { this.note('mar', 5, 0.38, t); this.note('mar', 9, 0.38, t + 0.08, 0.5); return; } if (n < 15) { [5, 7, 10].forEach((k, i) => this.note('mar', k, 0.5, t + 0.08 * i, 0.6, 0.35)); this.raw('coins', { v: 0.22, t }); return; }
    for (const k of [0, 2, 4, 5, 7]) this.note('brs', k, 0.17, t, 0.9, 0.4); for (const k of [10, 12, 14]) this.note('bel', k, 0.3, t, 0.9, 0.5); if (n >= 30) this.core.sfx.play('land.gold', { delay: t + 0.18, v: 0.8, pr: 9 }); else this.raw('spark2', { t: t + 0.05, v: 0.45 });
  }
  /** 画面停了：一直响着的都收住，下一帧来了自己接上 */
  rest() { if (!this.rig || this.rig.off) return; this.rig.rest(true); this.core.setLine(false); if (this.surge) { this.core.g.kill(this.surge); this.surge = null; } }
  dispose() { this.rig?.dispose(); this.rig = null; this.box.disconnect(); }
}

export class SeaSound {
  readonly a = createAudio(); private kit = new Shop(); private desk: Desk | null = null; private beat = 0; private off = false; private mu = 1; private fx = 1;
  /** 没点开始就先把采样备好；画面停住不走时（显卡被收走、弹出提示），一直响着的几层也要停，免得马达空响 */
  constructor() { this.a.scene('sail', 0.6); this.vol(); if (typeof window !== 'undefined') window.setInterval(() => { if (performance.now() - this.beat > 700) this.desk?.rest(); }, 350); }
  /** 平板上要在头一次触摸里调；切后台与回来由 src/audio 自己管 */
  unlock() { this.a.unlock(); }
  mute(v: boolean) { this.off = v; this.vol(); }
  /** 设置里的两条：音乐、音效，各 0..1，1 是配好的平衡。海浪底噪归音效。与静音互不相干，关了静音还是原来的大小 */
  volume(music: number, fx: number) { this.mu = clamp(music); this.fx = clamp(fx); this.vol(); }
  private vol() { this.a.setVolumes({ master: this.off ? 0 : 1, music: 0.76 * this.mu, sfx: this.fx, ambient: 0.8 * this.fx }); }
  /** src/audio 只交出一层薄接口，马达这些要接在它的总线上才能一起静音、一起挂起，所以从里面取。中断后它会换一个新的，跟着换 */
  private get live(): Desk | null { const c = (this.a as unknown as { core?: Core | null }).core ?? null; if (c !== (this.desk?.core ?? null)) { this.desk?.dispose(); this.desk = c ? new Desk(c, this.kit, (s, f) => this.a.scene(s, f)) : null; } return this.desk && (this.desk.core.g.ctx as AudioContext).state === 'running' ? this.desk : null; }
  reset() { this.live?.reset(); }
  /** 四个频段：底鼓 军鼓 高频 旋律，画面跟拍用 */
  bands(): readonly number[] | null { return this.a.bands?.() ?? null; }
  event(e: SeaEvent, s: SeaState) { void s; this.live?.event(e); }
  frame(s: SeaState, rdt: number) { void rdt; this.beat = performance.now(); this.live?.frame(s); }
}

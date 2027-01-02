// 分镜机报的一件一件的事，各响各的。海里的事（咬钩、落水、断线）不在这儿，在 sound.ts。
// 每件事就一个主意：一声干净的，不叠一堆。最要紧的几下（快门、线轮自己转、水底下一口叼走）响的时候，歌让一步。
import { clamp } from '../../src/core/math';
import type { Core } from '../../src/audio/core';
import { Rand } from '../../src/audio/dsp/core';
import { playNote } from '../../src/audio/perform';
import type { Shop } from '../sound-bank';
import type { Desk } from '../sound';
import type { Cue } from '../story/types';
import { near, panOf, type Here } from './around';

interface Put { v?: number; rate?: number; pan?: number; t?: number; wet?: number; lp?: number; d?: number; rel?: number }
/** 灯一盏一盏往上：和弦里的第几音 */
const LADDER = [5, 7, 9, 10, 12, 14, 15, 17] as const;
export class Cues {
  /** 总口静到几时：静里报来的事，等放开了再响 */ private till = 0; private clangT = -9; private rnd = new Rand(77);
  constructor(private core: Core, private kit: Shop, private desk: Desk) {}
  private put(id: string, o: Put = {}) { const g = this.core.g, b = this.kit.get(id) ?? g.bank.one(id); if (b) g.start(b, { t: Math.max(g.now, this.till) + (o.t ?? 0), v: o.v, rate: o.rate, pan: o.pan, wet: o.wet ?? 0.14, lp: o.lp, dur: o.d, rel: o.rel ?? (o.d ? 0.12 : undefined), pr: 9, tag: 'cue' }); }
  /** 歌让到几成、让几秒 */
  private duck(to: number, hold: number) { const g = this.core.g; g.duck('music', to, hold, Math.max(g.now, this.till)); }
  private note(i: 'mar' | 'bel' | 'plk', n: number, v: number, t = 0, d = 0.3, pan = 0) { const m = this.core.music.tone(n); this.key(i, m > 100 ? m - 12 : m, v, t, d, 0.35, pan); }
  private key(i: 'mar' | 'bel' | 'plk', m: number, v: number, t: number, d: number, wet: number, pan = 0) { const g = this.core.g; playNote(g, i, m, { t: Math.max(g.now, this.till) + t, d, v, wet, pan, pr: 9 }); }
  /** 爪子按了一下音箱上的键 */
  power(on: boolean) { this.put(on ? 'keyUp' : 'keyDn', { v: 0.9, wet: 0.05 }); }
  on(c: Cue, h: Here, all: readonly Cue[]) {
    const g = this.core.g, r = this.rnd, rig = this.desk.rig, has = (k: Cue['k']) => all.some((q) => q.k === k), x = 'x' in c ? c.x : h.x, z = 'z' in c ? c.z : h.z, pan = panOf(h, x, z), far = 0.35 + 0.65 * near(h, x, z, 10, 70);
    switch (c.k) {
      case 'cut': case 'beat': case 'say': break;
      case 'splash': { const k = clamp(c.size / 3) /* 3 是一整条船砸进水里 */, i = Math.round(k * 4); this.put('splash' + i, { v: (0.5 + 0.45 * k) * far, rate: 1.06 - 0.1 * k + 0.05 * r.bi(), pan, d: has('heave') ? 0.45 : undefined /* 掀船那一下的水声收短：紧跟着半空里两声嗒，得听得真真的 */ }); break; }
      // 轰：一整条船砸在石头上。木头的闷脆、石头碴子、底下一团，再溅起一片水
      case 'bang': { const v = clamp(c.v, 0.3, 1.2) * far; this.duck(0.4, 0.5); rig?.hush(0.2, 0.6); rig?.thud(1); this.put('oomph', { v: 1.15 * v, rate: 0.86, pan: pan * 0.4, wet: 0.2 }); this.put('knock', { v: 1.1 * v, rate: 0.7, pan: pan * 0.5 }); this.put('hitWood', { v: 0.75 * v, rate: 0.82, pan: pan * 0.5, t: 0.008 }); this.put('stone', { v: 0.7 * v, rate: 0.8, t: 0.03, pan }); this.put('splash3', { v: 0.6 * v, t: 0.09, pan, wet: 0.25 }); this.put('creakB', { v: 0.4 * v, rate: 0.7, t: 0.42, pan }); break; }
      case 'shutter': this.duck(0.45, 0.35); this.put('shutter', { v: 1.1, wet: 0.1 }); break;
      // 没人碰，线轮自己转：嗒。就这么一声，得听得真真的
      case 'click': this.duck(0.4, 0.5); rig?.hush(0.4, 0.5); this.put('cock', { v: 0.95, rate: 1.18 + 0.05 * r.bi(), wet: 0.3 }); this.put('tickB', { v: 0.8, rate: 0.9, t: 0.016, wet: 0.3 }); break;
      case 'slap': this.duck(0.5, 0.35); this.put('pat', { v: 1.15, rate: 0.95, wet: 0.1 }); this.put('slap', { v: 0.8, rate: 1.2, t: 0.006, wet: 0.1 }); for (let i = 0; i < 3; i++) this.put('drip', { v: 0.4, rate: 0.9 + 0.4 * r.uni(), t: 0.22 + 0.13 * i + 0.05 * r.uni(), pan: 0.4 * r.bi() }); break;
      // 水底下一口叼走：闷、低、小，隔着一层水。不吓人
      case 'gulp': this.duck(0.55, 0.5); this.put('gulp', { v: 0.36, rate: 0.88, lp: 1100, pan: pan * 0.6, wet: 0.2 }); this.put('glug', { v: 0.16, rate: 1.1, lp: 900, t: 0.34, pan: pan * 0.6, wet: 0.2 }); break;
      // 贝币往罐子里灌：枚数多就灌得久，一筐比一筐响；第四筐起罐子满了，底下垫一声闷的
      case 'coins': { const k = clamp(c.of, 1, 6) - 1, sec = clamp(0.3 + 0.02 * c.n, 0.42, 2.8), v = 0.6 + 0.16 * k, rate = 0.96 + 0.05 * k; this.put('shells', { v, rate, d: sec, rel: 0.2 }); for (let i = 0; i < 3; i++) this.put('shell', { v: v * (0.7 - 0.16 * i), rate: rate * (1.1 - 0.12 * i + 0.1 * r.bi()), t: sec + 0.07 + 0.1 * i + 0.03 * r.uni(), pan: 0.15 * r.bi() }); if (k > 2) this.put('thunk', { v: 0.5, rate: 0.72, t: sec * 0.6 }); break; }
      case 'weigh': this.put('thunk', { v: 0.6, rate: 0.66 }); this.put('creakB', { v: 0.28, rate: 1.25, t: 0.05, d: 0.28 }); this.put('tok', { v: 0.3, rate: 1.1, t: 0.3 }); break;
      // 旧家伙扔进桶：各有各的分量
      case 'clang': this.clangT = Math.max(g.now, this.till); if (c.what === 'line') { this.put('flop', { v: 0.5, rate: 1.1 }); this.put('thunk', { v: 0.6, rate: 1.05, t: 0.02 }); } else if (c.what === 'net') { this.put('flop', { v: 0.8, rate: 0.8 }); this.put('clack', { v: 0.5, rate: 0.8, t: 0.05 }); } else { const big = c.what === 'motor'; this.put('hitMetal', { v: big ? 0.66 : 0.4, rate: big ? 0.72 : 1.1, d: big ? 0.5 : 0.3 }); this.put('knock', { v: big ? 0.6 : 0.3, rate: big ? 0.8 : 1.2, t: 0.01 }); } break;
      // 总口静半秒。扔东西那一声还没响完的，让它先响完一小截再掐，不然只听见半声
      case 'hush': { const p = g.mix.gain, t = Math.max(g.now, Math.min(this.clangT + 0.26, g.now + c.sec * 0.5)); this.till = Math.max(this.till, g.now + c.sec); p.cancelScheduledValues(g.now); p.setTargetAtTime(0, t, 0.012); p.setTargetAtTime(1, this.till, 0.008); break; }
      // 新家伙响一声。前头刚静过，这一声就格外清楚；歌晚半拍再回来
      case 'new': this.duck(0.25, c.what === 'motor' ? 1 : 0.6);
        if (c.what === 'line') this.put('hum', { v: 1.1, rate: Math.pow(2, (this.core.music.key.line - 45) / 12), wet: 0.12 });
        else if (c.what === 'reel') this.put('spin', { v: 1.05, wet: 0.12 });
        else if (c.what === 'motor') { this.put('vroom', { v: 0.72, wet: 0.12 }); rig?.rev1(1.2); }
        else { this.put('net', { v: 1.05, pan: -0.7 }); this.put('net', { v: 1.05, rate: 1.08, pan: 0.7, t: 0.18 }); } break;
      // 画面一顿。别的大动静本来就带着这一声的，不再垫
      case 'quake': if (!has('bang') && !has('heave')) this.put('oomph', { v: clamp(0.45 + 0.55 * c.v, 0.3, 1), rate: 1.05 - 0.15 * clamp(c.v), wet: 0.12 }); break;
      case 'sizzle': this.put('sizz', { v: 1.3, d: 0.75, rel: 0.7, wet: 0.08 }); this.put('splash0', { v: 0.18, rate: 1.9 }); break;
      case 'flipped': this.put('clack', { v: 0.45, rate: 1.1 }); this.put('sizz', { v: 1.6, rate: 1.12, d: 0.5, rel: 0.6, t: 0.06, wet: 0.08 }); break;
      case 'pop': this.put('pop', { v: 0.62, rate: 1 + 0.12 * r.bi() }); break;
      // 五个木琴音一个比一个低。名字是零点七秒落到底的，最低那个音正好落在那一下上，留得久一点
      case 'title': this.duck(0.35, 2.2); [7, 4, 2, 0, -5].forEach((k, i) => { const m = this.core.music.key.tonic + 12 + k, t = 0.06 + 0.16 * i, end = i === 4; this.key('mar', m, 0.72 + 0.06 * i, t, end ? 1.2 : 0.3, 0.45); if (end) { this.key('plk', m, 0.55, t, 1, 0.5); this.key('bel', m + 12, 0.3, t, 1.2, 0.6); } }); this.put('shimmer', { v: 0.3, t: 0.7, wet: 0.5 }); break;
      case 'lit': { const n = LADDER[c.i % LADDER.length]!; this.put('tok', { v: 0.28, rate: 1.5 }); this.note('bel', n, 0.3, 0.01, 0.35, 0.3 * (c.i & 1 ? 1 : -1)); this.note('plk', n, 0.3, 0.01, 0.12); break; }
      case 'cheer': this.put('claps', { v: 0.9, wet: 0.25 }); this.put('yahoo', { v: 0.55, t: 0.12, rate: 1.06, pan: -0.45, wet: 0.3 }); this.put('hey', { v: 0.45, t: 0.3, rate: 1.22, pan: 0.5, wet: 0.3 }); this.put('yahoo', { v: 0.4, t: 0.55, rate: 1.28, pan: 0.2, wet: 0.3 }); break;
      // 马达喘，爬不上去：咳、咳——咳，一声比一声没劲
      case 'stallout': rig?.choke(1.6); rig?.hush(0.55, 1.2); this.put('cough', { v: 0.95, rate: 1.05 }); this.put('cough', { v: 0.85, rate: 0.92, t: 0.42 }); this.put('cough', { v: 0.7, rate: 0.78, t: 0.95 }); break;
      // 船让鱼掀起来：水从底下哗地顶上来，木头嘎地一声。没有吼，也没有往上滑的哨
      case 'heave': this.duck(0.35, 0.9); rig?.hush(0.15, 1.1); this.put('breach', { v: 0.72, rate: 0.86, wet: 0.2, d: 0.55, rel: 0.2 }); this.put('splash4', { v: 0.42, d: 0.45, rel: 0.2, rate: 0.95, t: 0.05, wet: 0.3 }); this.put('oomph', { v: 0.6, rate: 0.9 }); this.put('creakA', { v: 0.4, rate: 0.8, t: 0.3 }); break;
      default: { const no: never = c; void no; }
    }
  }
}

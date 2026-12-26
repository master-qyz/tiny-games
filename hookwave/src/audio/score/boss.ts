// 大场面的编曲模板：给动机、和弦、低音型，配出引子、两段副歌与落点。每位大鱼只写自己的那几行。
import type { InstId } from '../dsp/specs';
import type { ModeName } from '../theory';
import type { Chan, Track } from './build';
import { E8, FOUR, BACK, OFF, S16, crashAt, kit } from './kit';
export interface Boss {
  id: string; name: string; bpm: number; scale: ModeName; key?: number; sc?: number; swing?: number; g?: number; kit: Record<string, Chan>; /** 鼓型 [底鼓, 军鼓, 踩镲]，落点另一套 */ beat?: [string, string, string]; beatD?: [string, string, string];
  /** 主奏、低音、和弦、装饰、合唱五件 */ lead: InstId; low: InstId; chd: InstId; orn: InstId; top?: InstId; lo?: Partial<Record<'lead' | 'low' | 'chd' | 'orn' | 'top' | 'pad', Partial<Chan>>>;
  /** 八小节和弦，两套 */ ch: [string, string]; /** 动机（八小节）与第二主题 */ riff: string; theme: string; bass: string; bassD?: string; bassF?: string; /** 和弦节奏 */ stab?: string; /** 对位 */ cnt: string; arp?: string; /** 引子的旋律与和弦 */ v?: string; vch?: string;
}
export function boss(b: Boss): Track {
  const k = b.beat ?? [FOUR, BACK, OFF], kd = b.beatD ?? k, o = b.lo ?? {}, tp = b.top ?? 'choir';
  const body = { pad: '%4 53-75 1359', low: b.bass, ...(b.bassF ? { 'low~': b.bassF } : {}), kick: k[0], snr: k[1], hat: k[2], shk: S16, oh: OFF, ride: E8, prc: '#..x..x..x..x..x.', pr2: '#x..x..x...x..x..', cr: crashAt(8), chd: '=4 56-79 1357 ' + (b.stab ?? 'X--x--x---x-x---'), arp: b.arp ?? ':62 a.c.f.c.d.c.b.c.' };
  return {
    id: b.id, name: b.name, bpm: b.bpm, scale: b.scale, key: b.key, sc: b.sc ?? 0.5, swing: b.swing, g: b.g,
    ch: { pad: { i: 'pad', g: -15, l: 'pad', w: 0.3, ...o.pad }, low: { i: b.low, g: -8, l: 'bass', poly: 1, ...o.low }, chd: { i: b.chd, g: -13, l: 'chd', w: 0.22, ...o.chd }, arp: { i: 'plk', g: -14, l: 'arp', w: 0.2, d: 0.3, pan: 0.3 }, lead: { i: b.lead, g: -8, l: 'mel', w: 0.22, d: 0.18, ...o.lead }, orn: { i: b.orn, g: -11, l: 'hi', w: 0.3, d: 0.2, pan: -0.25, ...o.orn }, top: { i: tp, g: -13, l: 'top', w: 0.35, ...o.top }, ...b.kit },
    form: [
      { part: 'v', n: 8, ch: b.vch ?? (b.v ? b.ch[0] : b.ch[1]), p: { pad: '%4 53-75 1359', low: ':28 a---------------', kick: '#X...............', hat: E8, lead: b.v ?? b.theme } },
      { part: 'c', n: 8, ch: b.ch[0], p: { ...body, lead: b.riff, orn: b.cnt, top: '%4 58-80 1359' } },
      { part: 'c', n: 8, ch: b.ch[1], p: { ...body, lead: b.theme, orn: ':64 ....c-..e-..d-..', top: b.theme } },
      { part: 'd', n: 8, ch: b.ch[0], p: { ...body, cr: crashAt(4), kick: kd[0], snr: kd[1], hat: kd[2], low: b.bassD ?? b.bass, lead: b.riff, orn: b.riff, top: '%4 58-80 1359' } },
    ],
  };
}
export { kit };

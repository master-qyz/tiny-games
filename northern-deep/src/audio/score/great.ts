// 大物：拖舟、海主、天物、鲲、鹏。海主与天物每片海各有自己的主题句，中段共用一套骨架。
import type { RegionId } from '../../core/types';
import type { InstId } from '../dsp/specs';
import { XIAN_A, XIAN_B, type Chan, type Sec, type Track } from './build';
const DR = (g = 1): Record<string, Chan> => ({
  tk: { i: null, s: 'taiko', g: 0.68 * g, wet: 0.26, layer: 'dr1' }, tg: { i: null, s: 'tang', g: 0.42 * g, wet: 0.2, layer: 'dr1', pan: 0.2 }, fr: { i: null, s: 'frame', g: 0.32 * g, wet: 0.12, layer: 'dr2', pan: -0.25 }, tm: { i: null, s: 'taiko', g: 0.46 * g, wet: 0.24, layer: 'dr3', pan: -0.15 }, sh: { i: null, s: 'shaker', g: 0.5 * g, wet: 0.06, layer: 'dr2', pan: 0.4 }, cr: { i: null, s: 'crash', g: 0.34 * g, wet: 0.35, layer: 'dr1' }, lu: { i: null, s: 'luo', g: 0.42 * g, wet: 0.35, layer: 'dr1', pan: -0.1 },
  br: { i: 'bell', g: 0.26, wet: 0.55, layer: 'brk', poly: 5, oct: 1 }, brq: { i: 'qh', g: 0.42, wet: 0.5, layer: 'brk', poly: 3, pan: -0.2, len: 2 },
});
const BR = { br: ':d= e= f= g= f= e= d= e= d= e= f= g= f= e= d= c=', brq: ':d- f-' }, HIT = (n: number) => '#X...............' + '|................'.repeat(n - 1);
export const BIG: Track = {
  id: 'big', name: '拖舟', bpm: 112, meter: 4,
  ch: { ho: { i: 'horn', g: 0.58, wet: 0.36, layer: 'mel', oct: 0, pan: -0.1 }, hu: { i: 'huqin', g: 0.52, wet: 0.34, layer: 'mel', oct: 0, pan: 0.12 }, pi: { i: 'pipa', g: 0.44, wet: 0.16, layer: 'base', poly: 4, pan: -0.32 }, q: { i: 'pipa', g: 0.55, wet: 0.2, layer: 'mel', poly: 3, oct: 0, pan: 0.2 }, lo: { i: 'ruan', g: 0.74, wet: 0.06, layer: 'bass', bass: true, poly: 2 }, pad: { i: 'pad', g: 0.22, wet: 0.3, layer: 'pad' }, vo: { i: 'voice', g: 0.32, wet: 0.5, layer: 'hi', pan: 0.3 }, top: { i: 'choir', g: 0.22, wet: 0.45, layer: 'top', poly: 2 }, ...DR() },
  pat: { r: ':a= a= c= a= d= a= c= a= a= a= c= a= e= d= c= b=', r2: ':a_ c= d= e_ d= c= a_ c= d= f_ e_', l: ':a_ a= a= a_ a_ b_ a_ a_ b_', l2: ':a. a_ b. c_', k: '#X.....x.X...x...', k2: '#X..x..x.X..x..x.', g: '#....x.......x..o', f: '#x.oox.oox.oox.oo', t: '#x...x...x.x.xxxx', s: '#x.o.x.o.x.o.x.oo', c: HIT(8) },
  form: [
    { n: 4, ch: '6|6|4|5', p: { pi: '@r', lo: '@l', tk: '@k', lu: HIT(4) } },
    { n: 8, ch: '6|1|5|4|4|1|2 5|6', p: { ho: "6,-- 1_ 2_ | 3-- 2_ 3_ | 5-- 3_ 5_ | 6--- | 6-- 5_ 3_ | 5-- 3_ 2_ | 1_ 2_ 3_ 1_ 2_ 1_ 6,_ 5,_ | 6,---", pi: '@r', lo: '@l', tk: '@k', tg: '@g', fr: '@f', tm: '@t', sh: '@s', vo: '%1>69-81', top: '%2>55-72', cr: '@c', ...BR } },
    { n: 8, ch: '6|4|1|6|2|4|5|3m', p: { q: "6_ 6_ 6_ 5_ 6 1' | 6_ 5_ 3_ 5_ 6- | 5_ 5_ 5_ 3_ 5 6 | 5_ 3_ 2_ 1_ 3- | 2_ 2_ 2_ 1_ 2 3 | 5_ 3_ 5_ 6_ 1'- | 2'_ 1'_ 6_ 5_ 6_ 5_ 3_ 2_ | 3---", pi: '@r2', lo: '@l2', pad: '%3', tk: '@k', tg: '@g', fr: '@f', tm: '@t', sh: '@s', vo: '%1>69-81', top: '%2>55-72', cr: '@c', ...BR } },
    { n: 8, ch: '6|1|5|4|4|1|2 5|6', p: { hu: "6-- 1'_ 2'_ | 3'-- 2'_ 3'_ | 5'-- 3'_ 2'_ | 1'- 6- | 6-- 5_ 3_ | 5-- 3_ 2_ | 1_ 2_ 3_ 5_ 6_ 5_ 3_ 5_ | 6---", ho: "0--- | 0- 5- | 0--- | 0- 6- | 0--- | 0- 1- | 0--- | 6,---", pi: '@r', lo: '@l', pad: '%3', tk: '@k2', tg: '@g', fr: '@f', tm: '@t', sh: '@s', vo: '%1>69-81', top: '%2>55-72', cr: '@c', ...BR } },
    { n: 8, ch: '4|5|6|1|4|1|2 5|6', p: { ho: "1'-- 6_ 1'_ | 2'-- 1'_ 2'_ | 3'- 2'_ 1'_ 6 | 5--- | 6-- 5_ 6_ | 1'-- 6_ 5_ | 3_ 5_ 6_ 5_ 3_ 2_ 1_ 2_ | 6,---", pi: '@r2', lo: '@l', pad: '%3', tk: '@k', tg: '@g', fr: '@f', tm: '@t', sh: '@s', vo: '%1>69-81', top: '%2>55-72', cr: '@c', lu: HIT(8), ...BR } },
    { n: 8, ch: '6|4|1|6|2|4|5|6', p: { hu: "6_ 6_ 6_ 5_ 6 1' | 6_ 5_ 3_ 5_ 6- | 5_ 5_ 5_ 3_ 5 6 | 5_ 3_ 2_ 1_ 3- | 2'_ 2'_ 2'_ 1'_ 2' 3' | 5'_ 3'_ 2'_ 1'_ 6- | 2'_ 1'_ 6_ 5_ 6_ 5_ 3_ 5_ | 6---", q: "6, 0 3 0 | 4 0 1 0 | 5 0 3 0 | 6 0 3 0 | 2 0 6 0 | 4 0 1' 0 | 5 0 2 0 | 6 3 6,-", pi: '@r', lo: '@l2', pad: '%3', tk: '@k2', tg: '@g', fr: '@f', tm: '@t', sh: '@s', vo: '%1>69-81', top: '%2>55-72', cr: '@c', ...BR } },
  ],
};
/** 海主：[主题句, 和弦, 速度, 主奏, 应答, 八度] */
interface Lead { name: string; mel: string; ch: string; bpm: number; a: [InstId, number, number]; b: [InstId, number, number]; kick: string }
const LORDS: Partial<Record<RegionId, Lead>> = {
  qingluo: { name: '吞舟', bpm: 96, a: ['horn', 0, 0.62], b: ['qs', 0, 0.85], kick: 'X.....x...X.....', mel: "1- 5, 1 | 3,--- | 1- 5, 1 | 2--- | 3- 1 3 | 5- 3_ 2_ 1 | 6,_ 1_ 2_ 1_ 6,_ 5,_ 3, | 1---", ch: '1|6|4|5|1|3|2 5|1' },
  qianyu: { name: '雾里青', bpm: 100, a: ['xiao', 1, 0.6], b: ['huqin', 0, 0.55], kick: 'X.........x.x...', mel: "6,_ 3_ 2- 1_ 2_ | 3--- | 6,_ 5_ 3- 2_ 3_ | 1--- | 2_ 6_ 5- 3_ 5_ | 6- 5_ 3_ 2_ 3_ | 1_ 2_ 1_ 6,_ 5,_ 1_ 6,_ 5,_ | 6,---", ch: '6|1|6|4|2|6|4 5|6' },
  chijiao: { name: '赤鳞炉', bpm: 108, a: ['guan', 0, 0.6], b: ['horn', 0, 0.6], kick: 'X..x..x.X.....x.', mel: "5,_ 5,= 5,= 5,_ 1_ 2- | 1_ 2_ 3_ 2_ 5- | 5,_ 5,= 5,= 5,_ 1_ 3- | 2_ 3_ 2_ 1_ 6,- | 1_ 1= 1= 1_ 2_ 5- | 3_ 5_ 3_ 2_ 1- | 2_ 2_ 3_ 2_ 1_ 6,_ 1_ 2_ | 5,---", ch: '5|1|5|4|b7|1|2|5' },
  chenzhou: { name: '百骸', bpm: 92, a: ['huqin', 0, 0.58], b: ['horn', 0, 0.6], kick: 'X.....x.....X...', mel: "2 0_ 2_ 3_ 2_ 1 | 2 0_ 6,_ 1- | 2 0_ 2_ 3_ 5_ 6 | 5_ 3_ 2-- | 6 0_ 6_ 5_ 3_ 5 | 3 0_ 3_ 2_ 1_ 2 | 6,_ 1_ 2_ 3_ 2_ 1_ 6,_ 1_ | 2---", ch: '2m|4|2m|5|4|1|2m 5|2m' },
  leize: { name: '夔', bpm: 88, a: ['horn', 0, 0.66], b: ['pipa', 1, 0.62], kick: 'X...X...X.......', mel: "2 2 2- | 2_ 2_ 1_ 2_ 6,- | 2 2 2- | 3_ 5_ 3_ 2_ 3- | 5 5 5- | 6_ 5_ 3_ 5_ 2- | 1_ 2_ 1_ 6,_ 5,_ 6,_ 1_ 2_ | 2---", ch: '2m|4|2m|6|5|2m|4 5|2m' },
  liuli: { name: '月胎', bpm: 90, a: ['voice', 0, 0.56], b: ['glass', 1, 0.44], kick: 'X.........x.....', mel: "3-- 5_ 6_ | 5_ 3_ 2-- | 3-- 6_ 1'_ | 2'--- | 1'-- 6_ 5_ | 6_ 5_ 3-- | 2_ 3_ 5_ 3_ 2_ 1_ 2_ 5_ | 3---", ch: '6|5|4|2|4|1|2 5|3m' },
  shuangmen: { name: '玄冰犀', bpm: 84, a: ['horn', 0, 0.62], b: ['voice', 0, 0.55], kick: 'X.......x...x...', mel: "6,- 3- | 5-- 3_ 5_ | 6- 3- | 2--- | 1- 5- | 3-- 2_ 1_ | 2_ 3_ 2_ 1_ 6,_ 5,_ 1_ 2_ | 6,---", ch: '6|3|4|5|4|1|2 5|6' },
  // 无名会你的一切，所以它唱的是外婆的弦，倒着唱
  beiming: { name: '无名', bpm: 104, a: ['qs', 0, 0.9], b: ['choir', 0, 0.4], kick: 'X..x......x.....', mel: "5 3 2 1 | 5,- 1_ 2_ 3 | 6,-- 2 | 3--- | 5 3 2 1 | 6,- 5_ 6_ 3 | 2_ 3_ 5_ 3_ 2_ 1_ 6,_ 5,_ | 1---", ch: '6|3|2|b7|6|4|2 5|1' },
};
const S = ["6_ 6_ 5_ 6_ 3_ 5_ 6 | 1'_ 1'_ 6_ 1'_ 5- | 6_ 6_ 5_ 6_ 3_ 2_ 3 | 5--- | 3_ 3_ 2_ 3_ 1_ 2_ 3 | 5_ 5_ 3_ 5_ 6- | 1'_ 6_ 5_ 3_ 2_ 3_ 5_ 6_ | 3---", '6|4|6|1|4|1|2 5|3m'], G = ["6-- 3_ 6_ | 1'-- 6_ 5_ | 6-- 5_ 3_ | 2--- | 3-- 2_ 3_ | 5-- 6_ 1'_ | 2'_ 1'_ 6_ 5_ 3_ 5_ 2_ 3_ | 6,---", '4|1|6|5|4|5|2|6'];
export const LORD = Object.fromEntries(Object.entries(LORDS).map(([r, l]) => {
  const dr = { tk: '#' + l.kick, tg: '@g', fr: '@f', tm: '@t', sh: '@s', cr: '@c', top: '%2>55-72', ...BR }, t: Track = {
    id: 'lord.' + r, name: '海主·' + l.name, bpm: l.bpm, meter: 4,
    ch: { a: { i: l.a[0], oct: l.a[1], g: l.a[2], wet: 0.34, layer: 'mel', poly: 3, len: 1.1 }, b: { i: l.b[0], oct: l.b[1], g: l.b[2], wet: 0.36, layer: 'mel', poly: 3, len: 1.1, pan: 0.12 }, ec: { i: 'qo', oct: -1, g: 0.6, wet: 0.3, layer: 'base', poly: 2, pan: -0.15 }, pi: { i: 'pipa', g: 0.46, wet: 0.16, layer: 'base', poly: 4, pan: -0.32 }, lo: { i: 'ruan', g: 0.76, wet: 0.06, layer: 'bass', bass: true, poly: 2 }, bw: { i: 'bow', g: 0.4, wet: 0.2, layer: 'pad', bass: true, poly: 1 }, pad: { i: 'pad', g: 0.22, wet: 0.3, layer: 'pad' }, hi: { i: 'huqin', g: 0.3, wet: 0.45, layer: 'hi', poly: 1, pan: 0.32 }, top: { i: 'choir', g: 0.26, wet: 0.45, layer: 'top', poly: 2 }, ...DR(1.05) },
    pat: { r: ':a= a= 0= a= c= 0= a= a= d= 0= a= a= c= b= a= 0=', r2: ':a= c= d= c= e= d= c= a= a= c= d= c= f= e= d= c=', l: ':a_ a_ 0= a= a_ b_ a_ a_ b_', l2: ':a. a= a= b. c_', g: '#....x.......x.x.', f: '#x.oox.oox.ooxxoo', t: '#X..xX..xX..xxxxx', s: '#x.o.x.o.x.o.x.oo', c: HIT(8), e: ':a--- ' },
    form: [
      { n: 4, ch: l.ch.split('|').slice(0, 4).join('|'), p: { ec: l.mel.split('|').slice(0, 4).join('|'), bw: ':a---', tk: '#' + l.kick, lu: HIT(4) } },
      { n: 8, ch: l.ch, p: { a: l.mel, pi: '@r', lo: '@l', bw: ':a---', hi: '%1>67-81', ...dr } },
      { n: 8, ch: S[1]!, p: { b: S[0]!, pi: '@r2', lo: '@l2', pad: '%3', hi: '%1>67-81', ...dr } },
      { n: 8, ch: l.ch, p: { a: l.mel, b: l.ch.split('|').map((_, i) => (i % 2 ? "0- 0_ 3_ 5_ 6_" : '0---')).join('|'), pi: '@r', lo: '@l', bw: ':a---', pad: '%3', hi: '%1>67-81', ...dr, lu: HIT(8) } },
      { n: 8, ch: G[1]!, p: { b: G[0]!, pi: '@r2', lo: '@l', bw: ':a---', pad: '%3', hi: '%1>67-81', ...dr } },
      { n: 8, ch: l.ch, p: { a: l.mel, ec: l.mel, pi: '@r2', lo: '@l2', bw: ':a---', pad: '%3', hi: '%1>67-81', ...dr } },
    ],
  }; return [r, t];
})) as Partial<Record<RegionId, Track>>;
/** 天物：慢、宽。先是一句远远的主题，再是众声；末段藏着外婆的弦的头五个音 */
const GIANTS: Partial<Record<RegionId, Lead>> = {
  qianyu: { name: '负屿', bpm: 76, a: ['horn', 0, 0.58], b: ['xiao', 1, 0.55], kick: 'X...............', mel: "6,--- | 3--- | 2_ 3_ 5- 3 | 2--- | 1--- | 5--- | 3_ 2_ 1- 2 | 6,---", ch: '6|1|5|2|4|1|2|6' },
  chijiao: { name: '熔脊', bpm: 78, a: ['horn', 0, 0.62], b: ['guan', 0, 0.55], kick: 'X.....x.....x...', mel: "5,-- 5,_ 1_ | 2-- 1_ 2_ | 3- 2_ 1_ 6, | 5,--- | 5-- 3_ 5_ | 6- 5_ 3_ 2 | 1_ 2_ 3_ 2_ 1_ 6,_ 2 | 5,---", ch: '5|b7|1|5|1|4|2|5' },
  chenzhou: { name: '灯塔', bpm: 72, a: ['voice', 0, 0.56], b: ['huqin', 0, 0.54], kick: 'X.......o.......', mel: "2- 3_ 5_ 3 | 2- 1- | 2- 3_ 5_ 6 | 5--- | 6- 1'_ 6_ 5 | 3- 2- | 1_ 2_ 3_ 1_ 6, 1 | 2---", ch: '2m|4|2m|1|4|b7|6 5|2m' },
  leize: { name: '应龙', bpm: 84, a: ['huqin', 1, 0.56], b: ['horn', 0, 0.6], kick: 'X...x.....x.x...', mel: "2_ 3_ 5_ 6_ 1'_ 6_ 5_ 3_ | 2-- 6, | 2_ 3_ 5_ 6_ 2'_ 1'_ 6_ 5_ | 6--- | 1'_ 2'_ 1'_ 6_ 5_ 6_ 5_ 3_ | 5-- 2 | 3_ 5_ 3_ 2_ 1_ 2_ 1_ 6,_ | 2---", ch: '2m|6|2m|4|4|1|5|2m' },
  liuli: { name: '星罗', bpm: 70, a: ['glass', 1, 0.46], b: ['voice', 0, 0.55], kick: 'x...............', mel: "3-- 6_ 5_ | 3--- | 2-- 5_ 3_ | 1'--- | 6-- 1'_ 2'_ | 3'-- 2'_ 1'_ | 6_ 5_ 6_ 1'_ 2'_ 1'_ 6_ 5_ | 3---", ch: '6|1|5|4|4|6|2 5|3m' },
  shuangmen: { name: '玄英', bpm: 68, a: ['voice', 0, 0.58], b: ['horn', 0, 0.58], kick: 'X.........o.....', mel: "6,- 6- | 5_ 3_ 2-- | 3- 5- | 6,--- | 1- 1'- | 6_ 5_ 3-- | 2- 5,_ 6,_ 1_ 2_ | 6,---", ch: '6|2|1|6|4|1|2|6' },
};
export const GIANT = Object.fromEntries(Object.entries(GIANTS).map(([r, l]) => {
  const dr = { tk: '#' + l.kick, tg: '@g', tm: '@t', cr: '@c', top: '%2>55-72', ...BR }, t: Track = {
    id: 'giant.' + r, name: '天物·' + l.name, bpm: l.bpm, meter: 4,
    ch: { a: { i: l.a[0], oct: l.a[1], g: l.a[2], wet: 0.55, layer: 'mel', poly: 2, len: 1.1 }, b: { i: l.b[0], oct: l.b[1], g: l.b[2], wet: 0.5, layer: 'mel', poly: 2, len: 1.1, pan: 0.12 }, cho: { i: 'choir', g: 0.4, wet: 0.5, layer: 'mel', poly: 2 }, qin: { i: 'qs', g: 0.7, wet: 0.35, layer: 'mel', poly: 3, len: 1.4 }, yq: { i: 'yang', g: 0.3, wet: 0.3, layer: 'base', poly: 5, pan: -0.3, len: 1.5 }, lo: { i: 'ruan', g: 0.7, wet: 0.1, layer: 'bass', bass: true, poly: 2 }, bw: { i: 'bow', g: 0.48, wet: 0.25, layer: 'pad', bass: true, poly: 1 }, pad: { i: 'pad', g: 0.3, wet: 0.4, layer: 'pad' }, hi: { i: 'huqin', g: 0.26, wet: 0.5, layer: 'hi', poly: 1, pan: 0.32 }, top: { i: 'choir', g: 0.24, wet: 0.5, layer: 'top', poly: 2 }, he: { i: null, s: 'heart', g: 0.6, wet: 0.2, layer: 'base' }, ...DR(1.05) },
    pat: { y: ':a= c= d= e= f= e= d= c= a= c= d= e= g= f= e= d=', y2: ':a_ c_ d_ e_ f_ e_ d_ c_', l: ':a_ 0_ a_ a_ b- ', l2: ':a- 0_ a_ b', g: '#........x.....o.', t: '#X..x..x.X..x..xx', c: HIT(8), h: '#x...............' },
    form: [
      { n: 4, ch: l.ch.split('|').slice(0, 4).join('|'), p: { bw: ':a---', he: '@h', lu: HIT(4), pad: '%3' } },
      { n: 8, ch: l.ch, p: { a: l.mel, bw: ':a---', lo: '@l2', yq: '@y2', hi: '%1>67-81', ...dr } },
      { n: 8, ch: '4|4|1|1|6|1|2 5|3m', p: { b: "6- 5_ 3_ 5 | 6--- | 5- 3_ 2_ 3 | 5--- | 1'- 6_ 5_ 6 | 3- 5_ 3_ 2 | 1- 2_ 3_ 5_ 2_ | 3---", bw: ':a---', lo: '@l', pad: '%3', yq: '@y', hi: '%1>67-81', ...dr } },
      { n: 8, ch: l.ch, p: { cho: l.mel, qin: l.ch.split('|').map((_, i) => (i % 2 ? "0_ 3_ 5_ 6_ 5_ 3_ 2_ 1_" : '0---')).join('|'), bw: ':a---', lo: '@l', pad: '%3', yq: '@y2', hi: '%1>67-81', ...dr, lu: HIT(8) } },
      { n: 8, ch: '1|4|2|6|1|4|5|6', p: { cho: "5, 1 2 3 | 5- 6- | 3- 2_ 1_ 2 | 6,--- | 5, 1 2 3 | 5- 1'- | 6- 5_ 3_ 2 | 6,---", a: "0--- | 0- 1'- | 0--- | 0- 6- | 0--- | 0- 6- | 0--- | 0- 3-", bw: ':a---', lo: '@l', pad: '%3', yq: '@y', hi: '%1>67-81', ...dr } },
    ],
  }; return [r, t];
})) as Partial<Record<RegionId, Track>>;
/** 鲲：三段各自循环。沉睡（主题慢一倍，沉在海底）→ 起身（号唱主题）→ 醒来（全体） */
const KA: Sec[] = [
  { n: 8, st: 1, ch: '1|1|2|5|1|6|4|5', p: { deep: "5,,- 1,- | 2,- 3,- | 5,--- | 3,- 2,- | 1,--- | 2,--- | 6,,--- | 5,,---", he: '@h', bw: '@b', vo: "0--- | 0--- | 0--- | 5,--- | 0--- | 3--- | 0--- | 2---" } },
  { n: 8, st: 1, ch: '6|6|2|2|4|6|5|5', p: { fan: "0- 5*- | 1'*- 2'*- | 3'*--- | 5'*--- | 0--- | 3'*- 2'*- | 1'*--- | 2'*---", he: '@h', bw: '@b', deep: "6,,--- | 0--- | 2,--- | 0--- | 4,,--- | 6,,--- | 5,,--- | 5,,- 6,,-", pad: '%3' } },
  { n: 8, st: 1, ch: '1|3|2|5|1|6|2|1', p: { ho: "5,- 1- | 2- 3- | 5--- | 3- 2- | 1--- | 2--- | 6,--- | 5,---", he: '@h', bw: '@b', deep: "1,--- | 5,,--- | 2,--- | 5,,--- | 1,--- | 6,,--- | 2,- 5,,- | 1,,---", pad: '%3', vo: "0--- | 0--- | 2--- | 0--- | 3--- | 0--- | 2- 7,- | 1---" } },
];
const KB: Sec[] = [
  { n: 8, st: 2, ch: '1|3|2|5|1|6|2 5|1', p: { ho: XIAN_A, yq: '@y', bw: '@b', lo: '@l', tk: '@k1', he: '@h', pad: '%3', cr: HIT(8), ...BR } },
  { n: 8, st: 2, ch: '4|1|6 2|3m|4|2m|1 5|1', p: { hu: XIAN_B, yq: '@y', bw: '@b', lo: '@l', tk: '@k1', tg: '@g', pad: '%3', ...BR } },
  { n: 8, st: 2, ch: '6|4|1|5|6|4|2|5', p: { vo2: "1_ 2_ 3 5- | 6_ 5_ 3 2- | 1_ 2_ 3 6- | 5--- | 6_ 1'_ 2' 1'- | 6_ 5_ 6 3- | 2_ 3_ 5 6 5 | 2---", ho: "0- 6,- | 0- 1- | 0- 3- | 0- 2- | 0- 6- | 0- 4- | 0- 2- | 5,---", yq: '@y2', bw: '@b', lo: '@l2', tk: '@k2', tg: '@g', pad: '%3', lu: HIT(8), ...BR } },
];
const KC: Sec[] = [
  { n: 8, st: 3, ch: '1|3|4|5|1|6|2 5|1', p: { cho: XIAN_A, ho: "1'--- | 7--- | 6--- | 5--- | 1'--- | 3'--- | 2'- 1'_ 6_ 5 | 5---", yq: '@y', bw: '@b', lo: '@l2', tk: '@k2', tg: '@g', tm: '@t', fr: '@f', cr: HIT(8), lu: HIT(8), pad: '%4>46-76', ...BR } },
  { n: 8, st: 3, ch: '4|1|6 2|3m|4|2m|1 5|1', p: { cho: XIAN_B, hu: "4'- 3'_ 2'_ 1' | 3'- 5'- | 3'- 2' 1' | 7- 5- | 6- 1' 3' | 4'- 3' 2' | 3'- 2'- | 1'---", yq: '@y', bw: '@b', lo: '@l2', tk: '@k2', tg: '@g', tm: '@t', fr: '@f', cr: HIT(8), pad: '%4>46-76', ...BR } },
  { n: 8, st: 3, ch: '4|5|6|1|4|5|1 5|1', p: { ho: "5- 1'- | 2'- 3'- | 5'--- | 3'- 2'- | 1'--- | 2'- 7- | 1'- 5- | 1'---", hu: "6_ 1'_ 6_ 5_ 6- | 7_ 2'_ 7_ 5_ 7- | 3'_ 5'_ 3'_ 2'_ 1'- | 5_ 1'_ 2'_ 3'_ 5'- | 6'_ 5'_ 3'_ 2'_ 1'- | 2'_ 3'_ 2'_ 7_ 5- | 3'- 2'_ 1'_ 7 | 1'---", cho: "1- 1- | 2- 2- | 3- 3- | 5- 5- | 6- 6- | 5- 5- | 5- 2- | 3---", yq: '@y', bw: '@b', lo: '@l2', tk: '@k2', tg: '@g', tm: '@t', fr: '@f', cr: HIT(8), lu: HIT(8), pad: '%4>46-76', ...BR } },
];
export const KUN: Track = {
  id: 'kun', name: '鲲', bpm: 60, meter: 4,
  ch: { deep: { i: 'qo', g: 0.85, wet: 0.5, layer: 'mel', len: 2, poly: 3, oct: 1 }, fan: { i: 'qh', g: 0.55, wet: 0.7, layer: 'base', len: 3, poly: 4, pan: 0.2 }, vo: { i: 'voice', g: 0.36, wet: 0.8, layer: 'pad', oct: -1 }, vo2: { i: 'voice', g: 0.55, wet: 0.5, layer: 'mel' }, ho: { i: 'horn', g: 0.62, wet: 0.5, layer: 'mel', oct: -1, pan: -0.1 }, hu: { i: 'huqin', g: 0.5, wet: 0.45, layer: 'mel', pan: 0.15 }, cho: { i: 'choir', g: 0.52, wet: 0.45, layer: 'mel', poly: 2 }, yq: { i: 'yang', g: 0.32, wet: 0.3, layer: 'base', poly: 5, pan: -0.3, len: 1.4 }, lo: { i: 'ruan', g: 0.7, wet: 0.08, layer: 'bass', bass: true, poly: 2 }, bw: { i: 'bow', g: 0.5, wet: 0.25, layer: 'bass', bass: true, poly: 1 }, pad: { i: 'pad', g: 0.3, wet: 0.4, layer: 'pad' }, he: { i: null, s: 'heart', g: 0.8, wet: 0.2, layer: 'base' }, ...DR(1.1) },
  pat: { b: ':a---', h: '#x...............', l: ':a. a_ b a', l2: ':a_ a_ 0_ a_ b_ a_ b_ c_', y: ':a= c= d= e= f= e= d= c= a= c= d= e= g= f= e= d=', y2: ':a_ d_ e_ f_ g_ f_ e_ d_', k1: '#X.........x.....', k2: '#X.....x.X...x...', g: '#....x.......x..o', f: '#x.oox.oox.oox.oo', t: '#X..xX..xX..xxxxx' },
  form: [...KA, ...KB, ...KC],
};
// 鹏把同一根弦唱成八六拍：每一步都离地
export const PENG: Track = {
  id: 'peng', name: '鹏', bpm: 216, meter: 6, rest: 4,
  ch: { xi: { i: 'xiao', g: 0.56, wet: 0.45, layer: 'mel', oct: 1 }, cho: { i: 'choir', g: 0.48, wet: 0.45, layer: 'mel', poly: 2, oct: 0 }, ho: { i: 'horn', g: 0.5, wet: 0.45, layer: 'mel', pan: -0.15 }, hu: { i: 'huqin', g: 0.5, wet: 0.4, layer: 'mel', pan: 0.15 }, qin: { i: 'qs', g: 0.75, wet: 0.35, layer: 'mel', len: 1.5, poly: 3 }, yq: { i: 'yang', g: 0.36, wet: 0.3, layer: 'base', poly: 5, pan: -0.28, len: 1.6 }, be: { i: 'bell', g: 0.2, wet: 0.5, layer: 'base', poly: 4, oct: 1, pan: 0.35 }, lo: { i: 'ruan', g: 0.62, wet: 0.1, layer: 'bass', bass: true, poly: 2 }, bw: { i: 'bow', g: 0.34, wet: 0.2, layer: 'pad', bass: true, poly: 1 }, pad: { i: 'pad', g: 0.32, wet: 0.4, layer: 'pad' }, tk: { i: null, s: 'taiko', g: 0.6, wet: 0.3, layer: 'base' }, tg: { i: null, s: 'tang', g: 0.32, wet: 0.2, layer: 'base', pan: 0.2 }, sh: { i: null, s: 'shaker', g: 0.45, wet: 0.08, layer: 'base', pan: 0.4 }, cr: { i: null, s: 'crash', g: 0.34, wet: 0.35, layer: 'base' }, sw: { i: null, s: 'swell', g: 0.36, wet: 0.4, layer: 'base' } },
  pat: { y: ':a c d e d c', y2: ':a d f g f d', l: ':a-- b--', l2: ':a- a b- c', k: '#X.......................|X...........x...........', k2: '#X...........x.......o...', g: '#............o...........|............x.......o...', s: '#x...-...o...x...-...o...', b: ':g- f e- f' },
  form: [
    { n: 4, ch: '1|4|1|5', p: { qin: "5, 1 2 3-- | 6----- | 5, 1 2 3 5- | 2-----", bw: ':a-----', pad: '%3', sw: '#........................|........................|........................|x.......................' } },
    { n: 8, ch: '1|3|2|5|1|6|2 5|1', p: { xi: "5,- 1 2- 3 | 5-- 3 2 1 | 2--- 6,- | 5,----- | 5,- 1 2- 3 | 5-- 6 5 3 | 2-- 3 2 6, | 1-----", yq: '@y', lo: '@l', pad: '%3', sh: '@s', tk: '@k' } },
    { n: 8, ch: '1|3|2|5|1|6|2 5|1', p: { ho: "5,- 1 2- 3 | 5-- 3 2 1 | 2--- 6,- | 5,----- | 5,- 1 2- 3 | 5-- 6 5 3 | 2-- 3 2 6, | 1-----", xi: "0----- | 0-- 5 6 1' | 2'----- | 2'-- 1'- 6 | 5----- | 0-- 1'- 2' | 6-- 5-- | 3-----", yq: '@y', lo: '@l', pad: '%3', sh: '@s', tk: '@k', tg: '@g', be: '@b' } },
    { n: 8, ch: '4|1|6 2|3m|4|2m|1 5|1', p: { hu: "6-- 5 6 1' | 5-- 3-- | 6 5 3 2 1 2 | 3----- | 6-- 5 6 1' | 2'-- 1'- 6 | 5 3 5 2 3 2 | 1-----", yq: '@y2', lo: '@l', pad: '%3', sh: '@s', tk: '@k', tg: '@g', sw: '#' + ('.'.repeat(24) + '|').repeat(7) + 'x' + '.'.repeat(23) } },
    { n: 16, ch: '1|6|5|4|6|2|4|5|1|4|1|5|4|5|4|1', p: { cho: "5'----- | 3'-- 2'- 1' | 2'----- | 6-- 1'-- | 3'----- | 2'-- 1'- 6 | 1'----- | 5----- | 5'----- | 6'-- 5'- 3' | 5'----- | 3'-- 2'-- | 1'- 2' 3'- 5' | 2'- 1' 6- 5 | 6- 1' 2'- 3' | 1'-----", hu: "0----- | 0----- | 0-- 5 6 7 | 1'----- | 0----- | 0----- | 6-- 5-- | 2----- | 3'----- | 1'----- | 3'----- | 5----- | 6-- 1'-- | 7-- 5-- | 6-- 6-- | 5-----", ho: "1----- | 1----- | 5,----- | 4,----- | 6,----- | 2----- | 4----- | 5----- | 1----- | 4----- | 5----- | 5----- | 4----- | 5----- | 4-- 5-- | 1-----", yq: '@y2', lo: '@l2', bw: ':a-----', pad: '%4>46-76', sh: '@s', tk: '@k2', tg: '@g', be: '@b', cr: '#x' + '.'.repeat(23) + ('|' + '.'.repeat(24)).repeat(7) } },
    { n: 8, ch: '4|1|6 2|3m|4|2m|1 5|1', p: { cho: "6-- 5 6 1' | 5-- 3-- | 6 5 3 2 1 2 | 3----- | 6-- 5 6 1' | 2'-- 1'- 6 | 5 3 5 2 3 2 | 1-----", xi: "4'----- | 3'----- | 1'-- 6-- | 7----- | 1'----- | 6'----- | 5'-- 5-- | 5'-----", yq: '@y', lo: '@l2', bw: ':a-----', pad: '%4>46-76', sh: '@s', tk: '@k2', tg: '@g', be: '@b' } },
    { n: 6, ch: '4|5|1|4|5|1', p: { qin: "5, 1 2 3-- | 0- 2 5-- | 5, 1 2 3 5- | 6----- | 2'----- | 1'-----", yq: '@y', bw: ':a-----', pad: '%3', be: '@b' } },
  ],
};
void XIAN_A;

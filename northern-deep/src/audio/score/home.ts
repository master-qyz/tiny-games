// 标题、归岛、港口、远航、结局。「外婆的弦」在这里是本来面目。
import { CH_A, CH_B, XIAN_A, XIAN_A2, XIAN_B, type Track } from './build';
const orn = (s: string) => s; // 装饰直接写在谱里，这里只为好读
export const TITLE: Track = {
  id: 'title', name: '外婆的弦', bpm: 56, meter: 4, rest: 8,
  ch: { qin: { i: 'qs', g: 0.95, wet: 0.4, layer: 'mel', len: 1.5, poly: 3 }, fan: { i: 'qh', g: 0.6, wet: 0.6, layer: 'base', len: 3, poly: 4, pan: 0.15 }, lo: { i: 'qo', g: 0.55, wet: 0.35, layer: 'bass', bass: true, len: 1.4, poly: 2, pan: -0.1 }, xi: { i: 'xiao', g: 0.5, wet: 0.65, layer: 'mel', pan: -0.2 }, vo: { i: 'voice', g: 0.3, wet: 0.8, layer: 'pad', oct: 0, pan: 0.25 }, pad: { i: 'pad', g: 0.3, wet: 0.4, layer: 'pad' } },
  pat: { l: ':a---', l2: ':a- b-' },
  form: [
    { n: 4, ch: '1|1|5|1', p: { fan: "5* 1'* 2'* 3'* | 5'*--- | 2'*- 6*- | 5*---", lo: '@l' } },
    { n: 8, ch: CH_A, p: { qin: orn("5,^ 1 2 3~ | 5-~ 3_ 2_ 1 | 2--w 6, | 5,--~ 0 | 5,^ 1 2 3 | 5-~ 6_ 5_ 3s | 2- 3_ 2_ 6, | 1--w 0"), lo: '@l', fan: "0--- | 0--- | 0--- | 0-- 5*_ 6*_ | 0--- | 0--- | 0--- | 0- 5*_ 1'*_ 3'*" } },
    { n: 3, ch: '4|1|5', p: { vo: '6--- | 5--- | 2---', fan: "1'*- 6*- | 5*--- | 0---", lo: '@l' } },
    { n: 8, ch: CH_B, p: { qin: "6-~ 5_ 6_ 1'v | 5- 3-~ | 6_ 5_ 3 2 1_ 2_ | 3---w | 6-~ 5_ 6_ 1' | 2'-~ 1' 6 | 5 3_ 5_ 2 3_ 2_ | 1---w", xi: "0--- | 0--- | 0--- | 0- 5- | 1'--- | 6--- | 5--- | 3---", pad: '%3', lo: '@l2' } },
    { n: 4, ch: '6|4|5|1', p: { fan: "3'*- 6*- | 1'*--- | 2'* 6* 5* 2* | 1*---", vo: "0--- | 0--- | 0--- | 5,---", lo: '@l' } },
  ],
};
export const HOME: Track = {
  id: 'home', name: '归岛', bpm: 72, meter: 4, rest: 6,
  ch: { qin: { i: 'qs', g: 0.85, wet: 0.3, layer: 'mel', len: 1.4, poly: 3 }, bam: { i: 'bamboo', g: 0.33, wet: 0.3, layer: 'base', poly: 4, pan: 0.3 }, xi: { i: 'xiao', g: 0.52, wet: 0.5, layer: 'mel', pan: -0.25 }, yq: { i: 'yang', g: 0.28, wet: 0.35, layer: 'base', poly: 4, pan: -0.3, len: 1.6 }, lo: { i: 'ruan', g: 0.55, wet: 0.12, layer: 'bass', bass: true, len: 1.1, poly: 2 }, pad: { i: 'pad', g: 0.26, wet: 0.35, layer: 'pad' }, fan: { i: 'qh', g: 0.4, wet: 0.5, layer: 'base', len: 3, poly: 3, pan: 0.1 }, fr: { i: null, s: 'zhu', g: 0.22, wet: 0.3, layer: 'base', pan: 0.35 } },
  pat: { a: ':a_ c_ d_ c_ e_ d_ c_ b_', b: ':0_ c_ d_ e_ 0_ d_ c_ b_', y: ':0 [cd]_ 0_ 0 [ce]_ 0_', l: ':a- b_ a_ b', l2: ':a-- b', z: '#......-.....o...' },
  form: [
    { n: 2, ch: '1|5', p: { bam: '@b', fan: "5*- 1'*- | 2'*---" } },
    { n: 8, ch: CH_A, p: { qin: XIAN_A, bam: '@b', lo: '@l2', pad: '%3' } },
    { n: 8, ch: CH_B, p: { xi: XIAN_B, bam: '@a', lo: '@l', pad: '%3', fan: "0--- | 0--- | 0--- | 0- 5*_ 3*_ 5* | 0--- | 0--- | 0--- | 0- 1'*_ 5*_ 1'*", fr: '@z' } },
    { n: 8, ch: '6|2|6|5|4|6|2 5|1', p: { qin: "3_ 5_ 6 1'_ 6_ 5 | 3_ 5_ 2- 0 | 3_ 5_ 6 1'_ 2'_ 6 | 5--- | 1'_ 2'_ 3' 2'_ 1'_ 6 | 5_ 6_ 3- 2 | 1_ 2_ 3_ 5_ 6_ 5_ 3_ 2_ | 1---", yq: '@y', lo: '@l', fr: '@z', bam: '@b' } },
    { n: 8, ch: CH_A, p: { qin: XIAN_A2, xi: "0--- | 0--- | 0- 5_ 6_ 5 | 2--- | 3--- | 1'--- | 6- 5- | 3---", bam: '@a', yq: '@y', lo: '@l', pad: '%3', fr: '@z' } },
    { n: 2, ch: '4|1', p: { fan: "1'* 6* 5* 3* | 1*---", bam: '@b', lo: '@l2' } },
  ],
};
export const HARBOR: Track = {
  id: 'harbor', name: '鱼市', bpm: 100, meter: 4, rest: 5,
  ch: { yq: { i: 'yang', g: 0.62, wet: 0.2, layer: 'mel', poly: 4, len: 1.5 }, pi: { i: 'pipa', g: 0.55, wet: 0.18, layer: 'mel', poly: 3, pan: -0.2 }, xi: { i: 'xiao', g: 0.5, wet: 0.35, layer: 'mel', oct: 1, pan: 0.25 }, bam: { i: 'bamboo', g: 0.36, wet: 0.2, layer: 'base', poly: 4, pan: 0.3 }, lo: { i: 'ruan', g: 0.62, wet: 0.08, layer: 'bass', bass: true, poly: 2 }, mu: { i: null, s: 'muyu', g: 0.34, wet: 0.12, layer: 'base', pan: -0.35 }, sh: { i: null, s: 'shaker', g: 0.5, wet: 0.1, layer: 'base', pan: 0.4 }, fr: { i: null, s: 'frame', g: 0.3, wet: 0.12, layer: 'base', pan: 0.1 }, tk: { i: null, s: 'tick', g: 0.2, wet: 0.3, layer: 'base', pan: -0.4 } },
  pat: { o: ':0_ c_ 0_ d_ 0_ c_ 0_ e_', l: ':a b a b', l2: ':a b_ a_ b a', m: '#x.....x.....x...', s: '#o.-.o.-.o.-.o.-.', f: '#....x..-....x...', sn: ':a 0 b 0', t: '#x...............' },
  form: [
    { n: 2, ch: '1|5', p: { bam: '@o', lo: '@l', mu: '@m', sh: '@s' } },
    { n: 8, ch: '1|6|2|5|1|4|2 5|1', p: { yq: "5_ 6_ 5_ 3_ 5 1' | 6_ 5_ 3_ 2_ 3- | 2_ 3_ 5_ 3_ 2 6, | 1_ 2_ 3_ 1_ 2- | 5_ 6_ 5_ 3_ 5 1' | 6_ 1'_ 6_ 5_ 3- | 2_ 3_ 5_ 6_ 3_ 2_ 1_ 6,_ | 1- 1 0", bam: '@o', lo: '@l', mu: '@m', sh: '@s' } },
    { n: 8, ch: '4|6|1|3|4|1|2 5|1', p: { xi: "1'. 6_ 1' 2' | 6_ 5_ 6- 0 | 5. 3_ 5 6 | 3_ 2_ 3- 0 | 1'. 6_ 1' 2' | 3'_ 2'_ 1'_ 6_ 5- | 6_ 5_ 3_ 5_ 2_ 3_ 1_ 2_ | 1- 1 0", bam: '@o', lo: '@l2', mu: '@m', sh: '@s', fr: '@f' } },
    { n: 8, ch: '6|2|5|6|4|6|2 5|1 5', p: { pi: "0_ 3_ 3= 3= 5_ 6 5 | 0_ 3_ 3= 3= 5_ 2 0 | 0_ 2_ 2= 2= 3_ 5 3 | 0_ 2_ 2= 2= 3_ 6, 0 | 0_ 1_ 1= 1= 2_ 3 5 | 6_ 5_ 6_ 1'_ 6 0 | 5_ 3_ 2_ 5_ 3_ 2_ 1_ 6,_ | 1 0 5, 0", lo: '@sn', mu: '@m', tk: '@t' } },
    { n: 8, ch: '1|6|2|5|1|4|2 5|1', p: { yq: "5_ 6= 5= 5_ 3_ 5 1' | 6_ 5_ 3= 5= 3= 2= 3- | 2_ 3_ 5_ 3_ 2 6, | 1= 2= 3= 5= 3_ 1_ 2- | 5_ 6= 5= 5_ 3_ 5 1' | 6_ 1'_ 6= 1'= 6= 5= 3- | 2_ 3_ 5_ 6_ 3_ 2_ 1_ 6,_ | 1- 1 0", pi: "0 3 0 3 | 0 3 0 1 | 0 2 0 2 | 0 5, 0 2 | 0 3 0 3 | 0 1 0 1 | 0 2 0 2 | 0 1 1 0", bam: '@o', lo: '@l2', mu: '@m', sh: '@s', fr: '@f' } },
    { n: 8, ch: '4|1|2|6|4|5|2 5|1', p: { xi: "6 1'_ 6_ 5 3 | 5-- 0 | 3 5_ 3_ 2 6, | 1-- 0 | 6 1'_ 2'_ 1' 6 | 2'- 5'_ 3'_ 2' | 1'_ 6_ 5_ 3_ 2_ 3_ 5_ 2_ | 1- 1 0", yq: ":0 [cd] 0 [ce]", lo: '@l', mu: '@m', sh: '@s', fr: '@f', tk: '@t' } },
  ],
};
export const EXPEDITION: Track = {
  id: 'expedition', name: '天涯', bpm: 108, meter: 4,
  ch: { pi: { i: 'pipa', g: 0.42, wet: 0.18, layer: 'base', poly: 4, pan: -0.3 }, hu: { i: 'huqin', g: 0.5, wet: 0.4, layer: 'mel', pan: 0.1 }, xi: { i: 'xiao', g: 0.55, wet: 0.4, layer: 'mel', oct: 1, pan: 0.2 }, qi: { i: 'qs', g: 0.7, wet: 0.25, layer: 'mel', poly: 3, len: 1.3 }, lo: { i: 'ruan', g: 0.62, wet: 0.08, layer: 'bass', bass: true, poly: 2 }, pad: { i: 'pad', g: 0.24, wet: 0.35, layer: 'pad' }, hn: { i: 'horn', g: 0.34, wet: 0.5, layer: 'hi', pan: -0.2 }, tk: { i: null, s: 'taiko', g: 0.5, wet: 0.25, layer: 'dr1' }, tg: { i: null, s: 'tang', g: 0.34, wet: 0.2, layer: 'dr1', pan: 0.2 }, fr: { i: null, s: 'frame', g: 0.26, wet: 0.12, layer: 'dr2', pan: -0.2 }, sh: { i: null, s: 'shaker', g: 0.5, wet: 0.08, layer: 'dr1', pan: 0.4 }, cr: { i: null, s: 'crash', g: 0.3, wet: 0.3, layer: 'dr1' }, br: { i: 'bell', g: 0.25, wet: 0.5, layer: 'brk', poly: 5, oct: 1 } },
  pat: { r: ':a_ c= c= d_ c_ b_ d= d= e_ d_', l: ':a. a_ b a', k: '#X.....x...x.....', g: '#....o...x..o...x', s: '#x.o-x.o-x.o-x.o-', f: '#..o...o...o..oo.', c: '#X...............|................|................|................|................|................|................|................', b: ':d= e= f= g= f= e= d= e= d= e= f= g= f= e= d= c=' },
  form: [
    { n: 4, ch: '1|4|6|5', p: { pi: '@r', lo: '@l', tk: '@k', sh: '@s' } },
    { n: 8, ch: '1|6|1|5|4|3|2 5|1', p: { qi: "5,_ 1_ 1_ 2_ 3 5 | 3_ 2_ 1_ 2_ 3- | 5,_ 1_ 1_ 2_ 3 6 | 5--- | 6_ 6_ 5_ 6_ 1' 6 | 5_ 3_ 2_ 3_ 5- | 3_ 5_ 3_ 2_ 1_ 6,_ 1_ 2_ | 1-- 0", pi: '@r', lo: '@l', tk: '@k', tg: '@g', sh: '@s', br: '@b' } },
    { n: 8, ch: '6|4|5|6|4|1|2|5', p: { hu: "3'- 2'_ 1'_ 6 | 1'-- 6_ 1'_ | 2'- 1'_ 6_ 5 | 6--- | 5- 6_ 1'_ 2' | 3'- 2'_ 1'_ 2' | 6_ 1'_ 6_ 5_ 3_ 5_ 6_ 1'_ | 2'---", pi: '@r', lo: '@l', pad: '%3', tk: '@k', tg: '@g', fr: '@f', sh: '@s', br: '@b' } },
    { n: 8, ch: '1|6|1|5|4|3|2 5|1', p: { xi: "5,_ 1_ 1_ 2_ 3 5 | 3_ 2_ 1_ 2_ 3- | 5,_ 1_ 1_ 2_ 3 6 | 5- 1'- | 6_ 6_ 5_ 6_ 1' 6 | 5_ 3_ 2_ 3_ 5- | 6_ 5_ 3_ 2_ 3_ 2_ 1_ 6,_ | 1-- 0", hn: '%1>55-67', pi: '@r', lo: '@l', pad: '%3', tk: '@k', tg: '@g', fr: '@f', sh: '@s', cr: '@c', br: '@b' } },
    { n: 8, ch: '1|5|4|5|1|4|2|5', p: { qi: "1_ 5,_ 1_ 2_ 3_ 2_ 3 | 5_ 3_ 5_ 6_ 5- | 1'_ 6_ 1'_ 2'_ 1'_ 6_ 5 | 3_ 5_ 2-- | 1_ 5,_ 1_ 2_ 3_ 5_ 6 | 1'_ 2'_ 1'_ 6_ 5- | 6_ 5_ 3_ 2_ 3_ 2_ 1_ 6,_ | 5,---", lo: ':a- b-', pad: '%3', sh: '@s', tg: '@g', br: '@b' } },
    { n: 8, ch: '6|4|5|6|4|1|2|5', p: { hu: "3'- 2'_ 1'_ 6 | 1'-- 6_ 1'_ | 2'- 1'_ 6_ 5 | 6--- | 5- 6_ 1'_ 2' | 3'- 5'_ 3'_ 2' | 1'_ 2'_ 1'_ 6_ 5_ 6_ 3_ 5_ | 2---", qi: "0--- | 6_ 5_ 3_ 5_ 6- | 0--- | 3_ 2_ 1_ 2_ 3- | 0--- | 5_ 3_ 2_ 3_ 5- | 0--- | 5,_ 6,_ 1_ 2_ 3_ 5_ 6_ 1'_", pi: '@r', lo: '@l', hn: '%1>55-67', pad: '%3', tk: '@k', tg: '@g', fr: '@f', sh: '@s', cr: '@c', br: '@b' } },
  ],
};
/** 结局：琴独奏 → 箫 → 胡琴 → 众声 → 只剩泛音 */
export const ENDING: Track = {
  id: 'ending', name: '不系之舟', bpm: 63, meter: 4, rest: 20,
  ch: { qin: { i: 'qs', g: 0.92, wet: 0.35, layer: 'mel', len: 1.5, poly: 3 }, fan: { i: 'qh', g: 0.55, wet: 0.6, layer: 'base', len: 3, poly: 4, pan: 0.15 }, xi: { i: 'xiao', g: 0.55, wet: 0.5, layer: 'mel', pan: -0.2 }, hu: { i: 'huqin', g: 0.55, wet: 0.45, layer: 'mel', pan: 0.15 }, cho: { i: 'choir', g: 0.4, wet: 0.5, layer: 'mel' }, vo: { i: 'voice', g: 0.3, wet: 0.7, layer: 'pad' }, pad: { i: 'pad', g: 0.34, wet: 0.4, layer: 'pad' }, yq: { i: 'yang', g: 0.3, wet: 0.35, layer: 'base', poly: 5, pan: -0.25, len: 1.5 }, lo: { i: 'ruan', g: 0.55, wet: 0.15, layer: 'bass', bass: true, len: 1.2, poly: 2 }, bw: { i: 'bow', g: 0.4, wet: 0.2, layer: 'bass', bass: true, poly: 1 }, hn: { i: 'horn', g: 0.36, wet: 0.5, layer: 'pad', pan: -0.15 }, tk: { i: null, s: 'taiko', g: 0.4, wet: 0.4, layer: 'base' }, sw: { i: null, s: 'swell', g: 0.35, wet: 0.4, layer: 'base' }, cm: { i: 'chime', g: 0.35, wet: 0.5, layer: 'base', poly: 4, pan: 0.3 } },
  pat: { y: ':a_ c_ d_ e_ f_ e_ d_ c_', l: ':a---', l2: ':a- b-', k: '#X.......o...x...', c: ':a- 0 e' },
  form: [
    { n: 2, ch: '1|1', p: { fan: "5* 1'* 2'* 3'* | 5'*---" } },
    { n: 8, ch: CH_A, p: { qin: "5,^ 1 2 3~ | 5-~ 3_ 2_ 1 | 2--w 6, | 5,--~ 0 | 5,^ 1 2 3 | 5-~ 6_ 5_ 3s | 2- 3_ 2_ 6, | 1--w 0", lo: '@l' } },
    { n: 8, ch: CH_B, p: { xi: XIAN_B, pad: '%3', lo: '@l2', yq: ':0- d_ e_ d' } },
    { n: 4, ch: '6|4|2m|5', p: { vo: "3--- | 1'--- | 6--- | 5- 2-", qin: "0 6,_ 1_ 3- | 0 1_ 4_ 6- | 0 2_ 4_ 6- | 0 5,_ 2_ 5-", pad: '%3', bw: ':a---', sw: '#................|................|................|x...............' } },
    { n: 8, ch: CH_A, p: { hu: XIAN_A2, xi: "3--- | 3--- | 5- 6- | 5-- 0 | 5--- | 1'--- | 6- 5- | 3---", pad: '%4>46-76', lo: '@l2', bw: ':a---', yq: '@y', tk: '@k' } },
    { n: 8, ch: CH_B, p: { cho: XIAN_B, hu: "4'- 3'_ 2'_ 1' | 3'- 5'- | 3'- 2' 1' | 7- 5- | 6- 1' 3' | 4'- 3' 2' | 3'- 2'- | 1'---", hn: '%1>50-62', pad: '%3', lo: '@l2', bw: ':a---', yq: '@y', tk: '@k', cm: '@c' } },
    { n: 4, ch: '4|3m|2|5', p: { vo: "6--- | 5--- | 5--- | 2---", qin: "6 1'_ 6_ 5- | 3 5_ 3_ 2- | 1 2_ 3_ 5- | 2---~", pad: '%3', bw: ':a---' } },
    { n: 4, ch: '1|4|1|1', p: { fan: "5* 1'* 2'* 3'* | 6*- 5*- | 3*--- | 1*---", vo: "0--- | 0--- | 5,--- | 5,---" } },
  ],
};

// 曲谱的形状与编译：把简谱、和弦、音型、鼓点编成按拍排好的事件。纯函数，测试与离线渲染都用它。
import type { InstId } from '../dsp/specs';
import { parseChords, parseScore, type Chord, type NoteEv } from '../theory';
/**
 * 层：base 底、mel 主旋律、pad 垫、bass 低音 一直在；go 船快时才响；
 * dr1 dr2 dr3 鼓三档；hi 第二段斗志起的副旋律；top 第三段的合唱；brk 只在破势时响。
 */
export type Layer = 'base' | 'mel' | 'pad' | 'bass' | 'go' | 'dr1' | 'dr2' | 'dr3' | 'hi' | 'top' | 'brk';
export interface Chan { i: InstId | null; /** 鼓：单发采样 id */ s?: string; g: number; pan?: number; wet?: number; oct?: number; layer: Layer; /** 同时发声上限 */ poly?: number; /** 时值倍率 */ len?: number; bass?: boolean; rel?: number; att?: number }
/**
 * p 的写法：
 *  简谱原文                 旋律
 *  ":a_ c_ d- 0"           音型，a~g 为和弦音池由低到高（低音声部 a 根 b 五 c 八度 d 八度上五度）
 *  "#X...x...o...-..."     鼓点，每格十六分之一音符，X 重 x 中 o 轻 - 极轻
 *  "%3" "%1>60-80"         弦垫：n 声部，就近连接；可指定音区（MIDI，相对 do=60）
 *  "@名字"                  引用 pat
 */
export interface Sec { n: number; ch: string; p: Record<string, string>; /** 斗志段；同段循环，换段时跳走 */ st?: 1 | 2 | 3; g?: number }
export interface Track { id: string; name: string; bpm: number; meter: number; ch: Record<string, Chan>; pat?: Record<string, string>; form: Sec[]; /** 一遍之后留白秒数 */ rest?: number; /** 离主调的移调 */ shift?: number }
export interface MEv { t: number; d: number; c: string; m: number[]; v: number; orn: string; next?: number }
export interface CSec { beats: number; bars: number; ev: MEv[]; st?: 1 | 2 | 3 }
const AMP: Record<string, number> = { X: 1.18, x: 0.86, o: 0.56, '-': 0.32 };
function arp(src: string, bars: number, meter: number, ch: Chord[][], bass: boolean, lo: number): NoteEv[] {
  const L = src.split('|').length, ev: NoteEv[] = [], idx = "abcdefg"; let score = src; for (let i = 0; i < 7; i++) score = score.replaceAll(idx[i]!, String(i + 1)); const p = parseScore(score, meter), DIA = [0, 2, 4, 5, 7, 9, 11];
  for (let b = 0; b < bars; b += L) for (const e of p.ev) {
    const t = b * meter + e.t, bar = Math.floor(t / meter + 1e-6); if (bar >= bars) continue; const cs = ch[bar % ch.length]!, c = cs[Math.min(cs.length - 1, Math.floor((t - bar * meter) / (meter / cs.length) + 1e-6))]!, i = e.m.map((x) => DIA.indexOf(x));
    let pool = c.pool; if (bass) { const r = lo + ((((c.root - lo) % 12) + 12) % 12); pool = [r, r + (c.pool[1]! - c.pool[0]!) % 12, r + 12, r + 12 + (c.pool[1]! - c.pool[0]!) % 12]; } ev.push({ ...e, t, m: i.map((k) => pool[Math.min(pool.length - 1, k)]!), next: undefined });
  }
  return ev;
}
/** 弦垫连接：每个声部走到最近的和弦音，避免同音重叠 */
function voices(n: number, lo: number, hi: number, bars: number, meter: number, ch: Chord[][]): NoteEv[] {
  const ev: NoteEv[] = []; let prev = Array.from({ length: n }, (_, i) => lo + (hi - lo) * (i + 0.5) / n);
  for (let b = 0; b < bars; b++) { const cs = ch[b % ch.length]!, w = meter / cs.length; cs.forEach((c, j) => {
    const cand: number[] = []; for (const p of c.pool.slice(0, 5)) for (let m = p - 36; m <= hi; m += 12) if (m >= lo && !cand.includes(m)) cand.push(m); cand.sort((a, z) => a - z); const used: number[] = [];
    for (const p of prev) { let best = cand[0]!, bd = 99; for (const m of cand) { if (used.some((u) => Math.abs(u - m) < 2)) continue; const d = Math.abs(m - p) + (((m - c.root) % 12 + 12) % 12 === 0 ? -0.6 : 0); if (d < bd) { bd = d; best = m; } } used.push(best); } used.sort((a, z) => a - z); prev = used;
    ev.push({ t: b * meter + j * w, d: w, m: used, v: 1, orn: '' });
  }); }
  return ev;
}
function steps(src: string, bars: number, meter: number): NoteEv[] { const s = src.replace(/[\s|]/g, ''), per = meter * 4; if (s.length % per) throw new Error(`鼓点长度 ${s.length} 不是 ${per} 的倍数：${src}`); const ev: NoteEv[] = []; for (let i = 0; i < bars * per; i++) { const c = s[i % s.length]!; if (c === '.') continue; const v = AMP[c]; if (!v) throw new Error('鼓点记号有误：' + c); ev.push({ t: i / 4, d: 0.25, m: [0], v, orn: '' }); } return ev; }
export function compile(tr: Track, doMidi: number): CSec[] {
  const base = doMidi + (tr.shift ?? 0);
  return tr.form.map((s, si) => {
    const ch = parseChords(s.ch), out: MEv[] = [];
    for (const [c, raw] of Object.entries(s.p)) {
      const def = tr.ch[c]; if (!def) throw new Error(`${tr.id} 没有声部 ${c}`); let src = raw; if (src[0] === '@') { const q = tr.pat?.[src.slice(1)]; if (!q) throw new Error(`${tr.id} 没有音型 ${src}`); src = q; }
      const up = base + (def.oct ?? 0) * 12; let ev: NoteEv[], add = up;
      try {
        if (src[0] === ':') ev = arp(src.slice(1), s.n, tr.meter, ch, !!def.bass, 33 - base);
        else if (src[0] === '#') { ev = steps(src.slice(1), s.n, tr.meter); add = 0; }
        else if (src[0] === '%') { const m = /^%(\d)(?:>(\d+)-(\d+))?$/.exec(src); if (!m) throw new Error('弦垫写法有误'); ev = voices(Number(m[1]), Number(m[2] ?? 48) - 60, Number(m[3] ?? 74) - 60, s.n, tr.meter, ch); add = base > 60 ? base : base; }
        else { const p = parseScore(src, tr.meter); if (p.bars !== s.n) throw new Error(`${p.bars} 小节，应为 ${s.n}`); ev = p.ev; }
      } catch (e) { throw new Error(`${tr.id} 第 ${si + 1} 段 ${c}：${(e as Error).message}`); }
      for (const e of ev) out.push({ t: e.t, d: e.d, c, m: e.m.map((x) => x + add), v: e.v * (s.g ?? 1), orn: e.orn, next: e.next === undefined ? undefined : e.next + add });
    }
    out.sort((a, b) => a.t - b.t); return { beats: s.n * tr.meter, bars: s.n, ev: out, st: s.st };
  });
}
export const trackSeconds = (t: Track, st?: number) => t.form.filter((s) => !st || !s.st || s.st === st).reduce((a, s) => a + s.n, 0) * t.meter * 60 / t.bpm;
/** 外婆的弦：古琴正调的空弦由低到高是 5, 6, 1 2 3 5 6，主题的头五个音就是把弦挨个拨一遍 */
export const XIAN_A = "5, 1 2 3 | 5- 3_ 2_ 1 | 2-- 6, | 5,-- 0 | 5, 1 2 3 | 5- 6_ 5_ 3 | 2- 3_ 2_ 6, | 1-- 0";
export const XIAN_B = "6- 5_ 6_ 1' | 5- 3- | 6_ 5_ 3 2 1_ 2_ | 3--- | 6- 5_ 6_ 1' | 2'- 1' 6 | 5 3_ 5_ 2 3_ 2_ | 1---";
export const XIAN_A2 = "5,_ 6,_ 1 2_ 3_ 3 | 5. 6_ 3_ 2_ 1 | 2- 3_ 2_ 6, | 5,-- 0 | 5,_ 1_ 2 3_ 5_ 6 | 5. 1'_ 6_ 5_ 3 | 2 3_ 5_ 2_ 1_ 6, | 1---";
export const CH_A = '1|3|2|5|1|6|2 5|1', CH_B = '4|1|6 2|3m|4|2m|1 5|1';

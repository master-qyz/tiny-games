// 曲谱的形状与编译：旋律、和弦垫、节奏刺、琶音、鼓点、滤波自动化，编成按拍排好的事件。纯函数，测试与离线渲染都用它。
import type { InstId } from '../dsp/specs';
import { parseChords, parseMelody, type Chord, type ModeName, type NoteEv } from '../theory';
/** 层：每一层的音量由场面决定，见 music.ts 的 layerLevel */
export type Layer = 'base' | 'pad' | 'bass' | 'chd' | 'mel' | 'arp' | 'hi' | 'top' | 'dr0' | 'dr1' | 'dr2' | 'dr3' | 'fx';
/** 段：v 主歌（航行） c 副歌（搏鱼） d 落点（BREAK 与 Drop） */
export type Part = 'v' | 'c' | 'd';
export interface Chan { /** 乐器 */ i?: InstId; /** 或者一件单发鼓 */ s?: string; /** 分贝 */ g: number; l: Layer; pan?: number; /** 混响送出 */ w?: number; /** 乒乓延迟送出 */ d?: number; oct?: number; poly?: number; /** 时值倍率 */ len?: number; att?: number; rel?: number; /** 固定低通赫兹；谱里写 '名字~' 可逐格拧它 */ lp?: number; /** 不被底鼓压下去 */ free?: boolean; /** 滑音秒数 */ gl?: number }
/**
 * p 的写法（一格十六分音符，短于段落就循环）：
 *  旋律            "5--3--2-1---...."
 *  "%4 55-76"      和弦垫：4 个声部，限定音区，就近连接；末尾可加 "3579" 指定取哪几音
 *  "=3 60-79 x..x" 和弦刺：同样的配置，按节奏敲；- 为按住
 *  ":45 a.c.f-c."  琶音与低音：根音放在 45~56；a 根 b 三 c 五 d 七 e 九，f~i 高八度的 a~d；大写重音，~ 滑
 *  "#X..o"         鼓点：X 重 x 中 o 轻 - 极轻 r 三十二分滚
 *  "9-2-9-2-"      只用于 '名字~'：滤波 0~9
 */
export interface Sec { part: Part; n: number; ch: string; p: Record<string, string> }
export interface Track { id: string; name: string; bpm: number; scale: ModeName; /** 固定主音；缺省跟海域 */ key?: number; swing?: number; /** 侧链深度 0~1 */ sc?: number; /** 整曲分贝修正 */ g?: number; /** 没有场面分层，永远全奏 */ full?: boolean; ch: Record<string, Chan>; form: Sec[] }
export interface MEv { t: number; d: number; c: string; m: number[]; v: number; sl?: boolean; /** 滤波目标赫兹 */ f?: number }
export interface CSec { part: Part; beats: number; bars: number; ev: MEv[]; ch: Chord[][] }
export const METER = 4;
const AMP: Record<string, number> = { X: 1.12, x: 0.86, o: 0.55, '-': 0.3 };
const fold = (m: number, lo: number) => lo + ((((m - lo) % 12) + 12) % 12);
const chordAt = (ch: Chord[][], beat: number): Chord => { const bar = Math.floor(beat / METER + 1e-6), cs = ch[bar % ch.length]!; return cs[Math.min(cs.length - 1, Math.floor((beat - bar * METER) / (METER / cs.length) + 1e-6))]!; };
export { chordAt };
/** 就近连接：每个声部走到最近的和弦音，声部之间不挤成二度 */
export function voicing(c: Chord, n: number, lo: number, hi: number, tones: number[], base: number, prev: number[] | null): number[] {
  const cand: number[] = []; for (const k of tones) { const p = fold(base + c.root + c.t[k]!, lo); for (let m = p; m <= hi; m += 12) if (!cand.includes(m)) cand.push(m); } cand.sort((a, b) => a - b); if (!cand.length) return [];
  const want = prev ?? Array.from({ length: n }, (_, i) => lo + (hi - lo) * (i + 0.5) / n), used: number[] = [];
  for (const p of want) { let best = NaN, bd = 99; for (const m of cand) { if (used.some((u) => Math.abs(u - m) < 2)) continue; const d = Math.abs(m - p) + (used.some((u) => (u - m) % 12 === 0) ? 2.5 : 0); if (d < bd) { bd = d; best = m; } } if (!Number.isNaN(best)) used.push(best); }
  return used.sort((a, b) => a - b);
}
interface Hit { t: number; d: number; v: number; ch: string; sl?: boolean }
/** 节奏串 → 击点；- 延长前一个 */
function grid(src: string, ok: RegExp): { hits: Hit[]; beats: number } { const s = src.replace(/[\s|]/g, ''), hits: Hit[] = []; let i = 0, cur: Hit | null = null; for (const c of s) { if (c === '~') { if (cur) cur.sl = true; continue; } if (c === '-') { if (cur) cur.d += 0.25; } else if (c === '.') cur = null; else { if (!ok.test(c)) throw new Error('记号有误：' + c); hits.push(cur = { t: i / 4, d: 0.25, v: c === c.toUpperCase() ? 1.15 : 0.9, ch: c }); } i++; } if (!i || i % (METER * 4)) throw new Error(`${i} 格，不是整小节：${src}`); return { hits, beats: i / 4 }; }
export function compile(tr: Track, tonic: number): CSec[] {
  const base = (tr.key ?? tonic);
  return tr.form.map((s, si) => {
    const ch = parseChords(s.ch, tr.scale), out: MEv[] = [], total = s.n * METER;
    for (const [name, src] of Object.entries(s.p)) {
      const auto = name.endsWith('~'), c = auto ? name.slice(0, -1) : name, def = tr.ch[c]; if (!def) throw new Error(`${tr.id} 没有声部 ${c}`); const oct = (def.oct ?? 0) * 12;
      try {
        if (auto) { const st = src.replace(/[\s|]/g, ''); for (let i = 0; i < total * 4; i++) { const k = st[i % st.length]!; if (k !== '-') out.push({ t: i / 4, d: 0.25, c, m: [], v: 1, f: 110 * Math.pow(2, Number(k) * 0.8) }); } }
        else if (src[0] === '%' || src[0] === '=') {
          const m = /^[%=](\d)\s+(\d+)-(\d+)(?:\s+([13579]+))?(?:\s+([-Xxo.|\s]+))?$/.exec(src); if (!m) throw new Error('和弦声部写法有误：' + src); const tones = [...(m[4] ?? '13579')].map((x) => (Number(x) - 1) / 2), n = Number(m[1]), lo = Number(m[2]), hi = Number(m[3]); let prev: number[] | null = null, last: Chord | null = null, vs: number[] = [];
          const at = (t: number) => { const k = chordAt(ch, t); if (k !== last) { vs = voicing(k, n, lo, hi, tones, base, prev); prev = vs.length === n ? vs : prev; last = k; } return vs; };
          if (src[0] === '%') for (let b = 0; b < s.n; b++) { const cs = ch[b % ch.length]!, w = METER / cs.length; for (let j = 0; j < cs.length; j++) { const t = b * METER + j * w; out.push({ t, d: w, c, m: at(t), v: 1 }); } }
          else { const g = grid(m[5] ?? '', /[Xxo]/); for (let b = 0; b < total; b += g.beats) for (const h of g.hits) if (b + h.t < total) out.push({ t: b + h.t, d: h.d, c, m: at(b + h.t), v: AMP[h.ch]! }); }
        } else if (src[0] === ':') {
          const m = /^:(\d+)\s+(.*)$/s.exec(src); if (!m) throw new Error('琶音写法有误：' + src); const lo = Number(m[1]), g = grid(m[2]!, /[a-iA-I]/); const bass = def.l === 'bass';
          for (let b = 0; b < total; b += g.beats) for (const h of g.hits) { const t = b + h.t; if (t >= total) break; const k = chordAt(ch, t), r = fold(base + (bass ? k.bass : k.root), lo), i = h.ch.toLowerCase().charCodeAt(0) - 97; out.push({ t, d: h.d, c, m: [r + k.t[i % 5]! + (i >= 5 ? 12 : 0) + oct], v: h.v, sl: h.sl }); }
        } else if (src[0] === '#') { const st = src.slice(1).replace(/[\s|]/g, ''); if (st.length % 16) throw new Error(`鼓点 ${st.length} 格：${src}`); for (let i = 0; i < total * 4; i++) { const k = st[i % st.length]!; if (k === '.') continue; if (k === 'r') { out.push({ t: i / 4, d: 0.12, c, m: [0], v: 0.6 }, { t: i / 4 + 0.125, d: 0.12, c, m: [0], v: 0.75 }); continue; } const v = AMP[k]; if (!v) throw new Error('鼓点记号有误：' + k); out.push({ t: i / 4, d: 0.25, c, m: [0], v }); } }
        else { const p = parseMelody(src, METER, tr.scale); if (s.n % p.bars) throw new Error(`${p.bars} 小节，除不尽 ${s.n}`); for (let b = 0; b < s.n; b += p.bars) for (const e of p.ev as NoteEv[]) out.push({ t: b * METER + e.t, d: e.d, c, m: e.m.map((x) => x + base + 12 + oct), v: e.v, sl: e.sl }); }
      } catch (e) { throw new Error(`${tr.id} 第 ${si + 1} 段 ${name}：${(e as Error).message}`); }
    }
    if (tr.swing) for (const e of out) if (Math.abs(((e.t % 0.5) + 0.5) % 0.5 - 0.25) < 0.01) e.t += tr.swing * 0.25;
    out.sort((a, b) => a.t - b.t); return { part: s.part, beats: total, bars: s.n, ev: out, ch };
  });
}
export const trackSeconds = (t: Track, part?: Part) => t.form.filter((s) => !part || s.part === part).reduce((a, s) => a + s.n, 0) * METER * 60 / t.bpm;
/** Nana 的歌。正着唱是哄睡（往下落），倒着弹是叫醒（往上走）：5 3 2 1 5 ⇄ 5 1 2 3 5 */
export const HEAD = [7, 4, 2, 0, -5];
export const SONG_A = '/2 5---3-2-|1-----5,-|1---2-3-|2-------|5---3-2-|1-----6,-|5,---1-2-|1-------';
export const SONG_B = "/2 6---5-3-|5-----3-|2---3-5-|3-------|6---5-3-|5---1'---|6-5-3-2-|1-------";
/** 倒着的头一句 */
export const WAKE = '/2 5,---1-2-|3-----5-|3---2-1-|2-------|5,---1-2-|3-----6-|5---3-2-|1-------';

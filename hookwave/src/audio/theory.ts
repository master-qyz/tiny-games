// 乐理：五声调式、海域定调、简谱解析、和声音池。纯函数。
import type { Motif, RegionDef } from '../core/types';
export type ModeName = RegionDef['mode']['scale'];
/** 每种调式的「五音」：九和弦的五个音，落在一个八度内。五个动作、弦音、鱼的 riff 都从这里取，随便按也好听 */
export const SCALES: Record<ModeName, number[]> = { major: [0, 2, 4, 7, 11], lydian: [0, 2, 6, 7, 11], mixolydian: [0, 2, 4, 7, 10], dorian: [0, 3, 5, 9, 10], minor: [0, 2, 3, 7, 10], phrygian: [0, 1, 3, 7, 10] };
/** 主音比首调的 do 高几个半音 */
const ABOVE: Record<ModeName, number> = { major: 0, dorian: 2, phrygian: 4, lydian: 5, mixolydian: 7, minor: 9 };
const fold = (m: number, lo: number) => lo + ((((m - lo) % 12) + 12) % 12);
export interface Key { root: number; scale: ModeName; /** 首调的 do，落在 55~66 */ do: number; /** 主音，落在 50~61，五音与动机以它为准 */ tonic: number; /** 鱼线持续音的主音，落在 43~54 */ line: number }
export function keyOf(m: RegionDef['mode']): Key { return { root: m.root, scale: m.scale, do: fold(m.root - ABOVE[m.scale], 55), tonic: fold(m.root, 50), line: fold(m.root, 43) }; }
/** 五声音级 → 半音（可负、可超过 4 跨八度） */
export const degree = (k: { scale: ModeName }, d: number) => { const o = Math.floor(d / 5); return SCALES[k.scale][d - o * 5]! + o * 12; };
export const degMidi = (k: Key, d: number) => k.tonic + degree(k, d);
/** 建议的「张力 → 弦音」：松处近主音，正区在五度上下，满区逼近八度，崩区再往上拧。模拟层若自定 note 亦可，音频只认传入的 note */
export const tensionNote = (t: number) => (t <= 0 ? -3 : t < 0.4 ? -3 + t * 17.5 : t < 0.8 ? 4 + (t - 0.4) * 12.5 : t < 1 ? 9 + (t - 0.8) * 15 : 12 + Math.min(6, (t - 1) * 14));

// ───────────── 简谱 ─────────────
// 记号之间用空格，小节用 |。数字 1~7 为首调唱名，0 休止；' 高八度 , 低八度；# b 变音；[135] 和音。
// 时值：缺省一拍；- 每个加一拍；_ 半拍；= 四分之一拍；. 附点；t 三连（三分之一拍）
// 装饰：^ 绰（自下滑入） v 注（自上滑入） ~ 吟（细颤） w 猱（宽颤） * 泛音 ! 重 ? 轻 s 走音滑向下一个音 & 轮指
export interface NoteEv { t: number; d: number; /** 相对 do 的半音 */ m: number[]; v: number; orn: string; next?: number }
const DIA = [0, 0, 2, 4, 5, 7, 9, 11];
const pitchOf = (s: string) => { const m = /^([#b]?)([1-7])([',]*)$/.exec(s); if (!m) throw new Error('简谱记号有误：' + s); let p = DIA[Number(m[2])]!; if (m[1] === '#') p++; if (m[1] === 'b') p--; for (const c of m[3]!) p += c === "'" ? 12 : -12; return p; };
export function parseScore(src: string, meter: number): { ev: NoteEv[]; bars: number } {
  const ev: NoteEv[] = [], bars = src.split('|'); let t = 0;
  bars.forEach((bar, bi) => {
    let at = 0; for (const tk of bar.trim().split(/\s+/)) {
      if (!tk) continue; const m = /^(\[[^\]]+\]|[#b]?[0-7][',]*)([-_=.t^v~w*!?s&]*)$/.exec(tk); if (!m) throw new Error(`第 ${bi + 1} 小节记号有误：${tk}`);
      const du = m[2]!; let d = 1; if (du.includes('t')) d = 1 / 3; for (const c of du) if (c === '_') d *= 0.5; else if (c === '=') d *= 0.25; if (du.includes('.')) d *= 1.5; for (const c of du) if (c === '-') d += 1;
      const b = m[1]!; if (b[0] !== '0') { const ns = b[0] === '[' ? (b.slice(1, -1).match(/[#b]?[1-7][',]*/g) ?? []).map(pitchOf) : [pitchOf(b)], o = du.replace(/[-_=.t]/g, ''), beat = at % 1 < 1e-6; ev.push({ t: t + at, d, m: ns, v: (o.includes('!') ? 1.2 : o.includes('?') ? 0.62 : 1) * (at < 1e-6 ? 1.04 : beat ? 0.97 : 0.88), orn: o }); }
      at += d;
    }
    if (Math.abs(at - meter) > 1e-6) throw new Error(`第 ${bi + 1} 小节 ${at} 拍，应为 ${meter}：${bar.trim()}`); t += meter;
  });
  for (let i = 0; i + 1 < ev.length; i++) if (ev[i + 1]!.t - ev[i]!.t - ev[i]!.d < 0.01) ev[i]!.next = ev[i + 1]!.m[0]!;
  return { ev, bars: bars.length };
}
/** 和弦音池（首调，低→高），以五声可容的开放排列为主：不写三度也能听出远近 */
const POOL: Record<string, string> = {
  '1': "1 5 1' 2' 3' 5' 1''", '1s': "1 5 1' 4' 5' 1''", '2': "2 6 2' 3' 5' 6' 2''", '2m': "2 6 1' 2' 4' 6' 1''", '3': "3 5 1' 3' 5' 1'' 3''", '3m': "3 7 3' 5' 7' 3''",
  '4': "4 1' 4' 5' 6' 1'' 4''", '5': "5 2' 5' 6' 2'' 5''", '5t': "5 2' 5' 7' 2'' 5''", '6': "6 3' 5' 6' 1'' 3''", 'b7': "b7 4' b7' 1'' 2'' 4''", 'b3': "b3 b7 b3' 4' b7' b3''",
};
export interface Chord { root: number; pool: number[] }
export function parseChords(src: string): Chord[][] { return src.split('|').map((bar) => bar.trim().split(/\s+/).map((tk) => { const [c, bass] = tk.split('/'), p = POOL[c!]; if (!p) throw new Error('和弦有误：' + tk); const pool = p.split(' ').map(pitchOf); return { root: bass ? pitchOf(bass) : pool[0]!, pool }; })); }
/** 动机：五声音级 + 拍 → 相对主音的半音与秒 */
export function motifEvents(m: Motif, k: { scale: ModeName }, rate = 1): { t: number; d: number; semi: number }[] { const spb = 60 / (m.bpm ?? 100) / rate; let t = 0; return m.notes.map((n, i) => { const d = (m.beats[i] ?? 0.5) * spb, r = { t, d, semi: degree(k, n) }; t += d; return r; }); }

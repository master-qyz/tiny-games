// 乐理：海域定调、九和弦、步进谱解析、动机。纯函数。
import type { Motif, RegionDef } from '../core/types';
export type ModeName = RegionDef['mode']['scale'];
/** 每种调式的「五音」：九和弦的五个音，落在一个八度内。五个动作、弦音、鱼的 riff 都从这里取，随便按也好听 */
export const SCALES: Record<ModeName, number[]> = { major: [0, 2, 4, 7, 11], lydian: [0, 2, 6, 7, 11], mixolydian: [0, 2, 4, 7, 10], dorian: [0, 3, 5, 9, 10], minor: [0, 2, 3, 7, 10], phrygian: [0, 1, 3, 7, 10] };
const fold = (m: number, lo: number) => lo + ((((m - lo) % 12) + 12) % 12);
export interface Key { root: number; scale: ModeName; /** 主音，落在 50~61，五音与动机以它为准 */ tonic: number; /** 鱼线持续音的主音，落在 43~54 */ line: number }
export function keyOf(m: RegionDef['mode']): Key { return { root: m.root, scale: m.scale, tonic: fold(m.root, 50), line: fold(m.root, 43) }; }
/** 五声音级 → 半音（可负、可超过 4 跨八度） */
export const degree = (k: { scale: ModeName }, d: number) => { const o = Math.floor(d / 5); return SCALES[k.scale][d - o * 5]! + o * 12; };
export const degMidi = (k: Key, d: number) => k.tonic + degree(k, d);
/** 建议的「张力 → 弦音」：松处近主音，正区在五度上下，满区逼近八度，崩区再往上拧。模拟层若自定 note 亦可，音频只认传入的 note */
export const tensionNote = (t: number) => (t <= 0 ? -3 : t < 0.4 ? -3 + t * 17.5 : t < 0.8 ? 4 + (t - 0.4) * 12.5 : t < 1 ? 9 + (t - 0.8) * 15 : 12 + Math.min(6, (t - 1) * 14));

/** 七声音阶，谱面的 1~7 与和弦都从这里来 */
export const DIA: Record<ModeName, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10] };
const at7 = (sc: ModeName, d: number) => { const o = Math.floor(d / 7); return DIA[sc][d - o * 7]! + o * 12; };

// ───────────── 和弦 ─────────────
/** root 相对主音的半音；t 是 1 3 5 7 9 相对根音的半音；bass 低音 */
export interface Chord { root: number; t: [number, number, number, number, number]; bass: number }
const QUAL: Record<string, Chord['t']> = { M: [0, 4, 7, 11, 14], m: [0, 3, 7, 10, 14], '7': [0, 4, 7, 10, 14], s: [0, 5, 7, 10, 14], '6': [0, 4, 7, 9, 14], '5': [0, 7, 7, 12, 14] };
/** '6' 调内六级七九和弦；'5M' '4m' '57' '2s' 指定性质；'b7M' 借用；'1/3' 转位（低音为音阶级数） */
export function parseChord(tk: string, sc: ModeName): Chord {
  const m = /^([b#]?)([1-7])(M|m|7|s|6|5)?(?:\/([b#]?)([1-7]))?$/.exec(tk); if (!m) throw new Error('和弦有误：' + tk);
  const alt = (c: string | undefined) => (c === 'b' ? -1 : c === '#' ? 1 : 0), d = Number(m[2]) - 1, root = at7(sc, d) + alt(m[1]), t = m[3] ? ([...QUAL[m[3]]!] as Chord['t']) : ([0, 2, 4, 6, 8].map((k) => at7(sc, d + k) - at7(sc, d)) as Chord['t']);
  if (t[4] === 13) t[4] = 17; if (t[2] === 6) t[2] = 7; // 降九刺耳，换成十一音；减五度也拉平
  return { root, t, bass: m[5] ? at7(sc, Number(m[5]) - 1) + alt(m[4]) : root };
}
export const parseChords = (src: string, sc: ModeName): Chord[][] => src.split('|').map((b) => b.trim().split(/\s+/).map((tk) => parseChord(tk, sc)));
/** 没有曲子时的缺省和弦：海域的九和弦五音 */
export const homeChord = (sc: ModeName): Chord => ({ root: 0, t: parseChord('1', sc).t, bass: 0 });

// ───────────── 步进谱 ─────────────
// 一格一个十六分音符，小节用 |，空格随意。1~7 音级，' 高八度 , 低八度，# b 变音（写在数字前），- 延长，. 休止，~ 从上一个音滑过来，! 重音。
// 行首可写 /2 表示一拍两格（慢曲子省字）。
export interface NoteEv { t: number; d: number; m: number[]; v: number; sl?: boolean }
export function parseMelody(src: string, meter: number, sc: ModeName): { ev: NoteEv[]; bars: number } {
  let div = 4; const h = /^\/(\d)\s*/.exec(src); if (h) { div = Number(h[1]); src = src.slice(h[0].length); } const ev: NoteEv[] = [], bars = src.split('|'), per = meter * div; let cur: NoteEv | null = null;
  bars.forEach((bar, bi) => {
    let at = 0; const re = /([#b]?)([1-7])([',]*)(~?)(!?)|([-.])|(\s+)|(.)/g; let m: RegExpExecArray | null;
    while ((m = re.exec(bar))) {
      if (m[7]) continue; if (m[8]) throw new Error(`第 ${bi + 1} 小节有不认识的记号 ${m[8]}`); const t = bi * meter + at / div;
      if (m[6] === '-') { if (cur) cur.d += 1 / div; } else if (m[6] === '.') cur = null;
      else { let p = at7(sc, Number(m[2]) - 1) + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0); for (const c of m[3]!) p += c === "'" ? 12 : -12; const b = (at / div) % 1 === 0; cur = { t, d: 1 / div, m: [p], v: m[5] ? 1.2 : at === 0 ? 1.05 : b ? 1 : 0.9, sl: !!m[4] || undefined }; ev.push(cur); }
      at++;
    }
    if (at !== per) throw new Error(`第 ${bi + 1} 小节 ${at} 格，应为 ${per}：${bar.trim()}`);
  });
  return { ev, bars: bars.length };
}
/** 动机：五声音级 + 拍 → 相对主音的半音与秒 */
export function motifEvents(m: Motif, k: { scale: ModeName }, rate = 1): { t: number; d: number; semi: number }[] { const spb = 60 / (m.bpm ?? 100) / rate; let t = 0; return m.notes.map((n, i) => { const d = (m.beats[i] ?? 0.5) * spb, r = { t, d, semi: degree(k, n) }; t += d; return r; }); }

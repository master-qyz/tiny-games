// 三处真品怎么挑（没有默认导出，不算插件；纯函数，脚本直接测）：按价值从高到低排，头、中、尾各一处；至少分在两间；画展夜里至少两处是画或展柜。
// 一处 = 一幅画、一座展柜、箱墙里的一格、一架金条、一只小保险柜。镇店货、金虎币、老物件、大件不在里面，叫的人别放进来。
const SHOW = new Set(['art', 'case']);
/** spots = [{ kind, v 值多少, room }]，rng 只用来在一样贵的里面随便挑。返回挑中的（不够三处就有几处给几处） */
export function pickReal(spots, rng, { n = 3, rooms = 2, art = false } = {}) {
  const list = rng.shuffle(spots.map((s, i) => ({ s, i }))).sort((a, b) => b.s.v - a.s.v).map((q) => q.s); if (list.length <= n) return list;
  const out = Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]), many = (f) => new Set(out.map(f)).size;
  /** 把第 i 个换成排得最近的、合条件的 */
  const swap = (i, ok) => { const at = list.indexOf(out[i]); let b = null, bd = 1e9; list.forEach((s, k) => { const d = Math.abs(k - at); if (d < bd && !out.includes(s) && ok(s)) { bd = d; b = s; } }); if (b) out[i] = b; return !!b; };
  if (art) for (const i of [1, 2, 0]) if (out.filter((s) => SHOW.has(s.kind)).length < 2 && !SHOW.has(out[i].kind)) swap(i, (s) => SHOW.has(s.kind));
  if (many((s) => s.room) < rooms) { const same = out[0].room; [2, 1, 0].some((i) => swap(i, (s) => s.room !== same && (!art || SHOW.has(s.kind)))) || [2, 1, 0].some((i) => swap(i, (s) => s.room !== same)); }
  return out;
}

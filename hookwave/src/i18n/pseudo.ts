// 伪语言 xx：每词加长 45%、首尾加方括号、混入 Ж ß Ñ，占位符原样。只用来在截图里找三种毛病：没走词典的字（没有括号）、放不下的字（少了右括号）、缺字形的字体。
const MIX = ['Ж', 'ß', 'Ñ'], ACC: Record<string, string> = { a: 'á', e: 'ê', i: 'ï', o: 'ö', u: 'ú', c: 'ç', y: 'ÿ', A: 'Å', E: 'É', I: 'Î', O: 'Ø', U: 'Ü', C: 'Ç' };
const word = (w: string, seed: number): string => {
  const n = (w.match(/\p{L}/gu) ?? []).length; if (!n) return w; const up = n > 1 && w === w.toUpperCase();
  let more = '', k = Math.max(1, Math.round(n * 0.45)); while (k--) { const c = MIX[(seed + k) % 3]!; more += up ? c : c.toLowerCase(); }
  const tail = /[^\p{L}]*$/u.exec(w)![0], body = w.slice(0, w.length - tail.length); return body.replace(/[aeiouycAEIOUC]/g, (c) => ACC[c]!) + more + tail;
};
export const pseudo = (s: string): string => `[${s.split(/(\{[^{}]*\}|<[^<>]*>|\s+)/).map((x, i) => (i % 2 ? x : word(x, i + s.length))).join('')}]`;
/** 键 → 假译文。带数量的键有两份，各包各的括号 */
export const pseudoDict = { get: (k: string): string => { const i = k.indexOf('|~'); return i >= 0 ? pseudo(k.slice(0, i)) : k.split('|').map(pseudo).join('|'); } };

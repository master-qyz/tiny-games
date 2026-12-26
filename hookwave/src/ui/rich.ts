// 文字里的小图标：'{reel} to pull it in' → 图标 + 文字。译文可以把占位挪到任何位置，全游戏同一套图。
//   h('p', null, rich(t('Hold {reel} until it turns.')))     // 直接当 h() 的孩子
// 认得的名字见 GLYPHS；不认得的花括号原样留着，好在截图里一眼看出写错了。
import * as I from './icons';
export const GLYPHS = ['reel', 'give', 'lean', 'strike', 'off', 'line', 'guard', 'stam', 'hype', 'clam', 'pearl'] as const;
const NAMES = new Set<string>(GLYPHS), lib = I as unknown as { glyph?: (n: string, c?: string) => SVGSVGElement };
export function gl(name: string): SVGSVGElement { const e = lib.glyph ? lib.glyph(name) : I.icon(name); e.classList.add('gl'); return e; }
export function rich(s: string): (string | SVGSVGElement)[] {
  if (!s.includes('{')) return [s]; const out: (string | SVGSVGElement)[] = [];
  s.split(/\{([a-z]+)\}/g).forEach((x, i) => { if (i % 2 === 0) { if (x) out.push(x); } else out.push(NAMES.has(x) ? gl(x) : `{${x}}`); }); return out;
}
/** 只要文字：给 aria-label、画布与长度估算用 */
export const plain = (s: string) => s.replace(/\{[a-z]+\}\s?/g, '');

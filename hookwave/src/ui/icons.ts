// 图标总入口。菜单图标见 icons/set.ts，手法盘见 icons/tech.ts，文字里的彩色小图标、键帽、手柄键见 icons/glyph.ts，字标见 icons/logo.ts。
import { toNode as svg } from './icons/pen';
import { SET, iconIds, iconSvg, segs } from './icons/set';
/** 名称 → svg 元素；不认得的画一条鱼 */
export function icon(id: string, cls = ''): SVGSVGElement { return svg(iconSvg(id), 'ico' + (cls ? ' ' + cls : '')); }
export const hasIcon = (id: string) => id in SET;
export const ICON_IDS = iconIds();
const paths = new Map<string, Path2D>();
/** 画布版：把一个图标的各段合成一条 Path2D（24×24 坐标），供描边 */
export function iconPath(id: string): Path2D { let p = paths.get(id); if (!p) { p = new Path2D(); for (const [, d] of segs(id)) p.addPath(new Path2D(d)); paths.set(id, p); } return p; }
export { iconInner, iconSvg } from './icons/set';
export { techIcon, omenIcon, techSvg, techAct, TECH_STEPS } from './icons/tech';
export type { Act, TechNode, TechState, OmenNode } from './icons/tech';
export { glyph, glyphSvg, GLYPHS, keycap, padkey, keycapSvg, padkeySvg } from './icons/glyph';
export { logo, logoSvg } from './icons/logo';

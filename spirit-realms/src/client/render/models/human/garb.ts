/**
 * 自己的衣装：衣、鞋、腕用捏脸的现成模块，按代数换款式和配色；帽子另做四款(hats.ts)。只换看得见的样子，数值在模拟层。
 * 穿照捏脸(wear.plain)时整个不经过这里。
 */
import type { Avatar, BodyType, SlotKey } from '../../../../shared/avatar';
import type { Wear } from '../../../../shared/types';

/** 主、辅、点缀三色 */
export type Dye3 = [string, string, string];
/** 各部件单独染色；只在客户端挂在扮相上，不进存档 */
export type Dressed = Avatar & { d?: Partial<Record<SlotKey, Dye3>> };
export interface Garb { head: number; body: number; feet: number; wrist: number }
/** 物品 id 末尾的代数；没穿或认不得给 -1 */
export const tierOf = (id: string | undefined) => { const m = id && /_(\d)$/.exec(id); return m ? +m[1] : -1; };
/** 手里那件兵器：arm_<种类>_<代> */
export const armOf = (id: string | undefined) => { const m = id && /^arm_([a-z]+)_(\d)$/.exec(id); return m ? { type: m[1], tier: +m[2] } : null; };
export const garbOf = (w: Wear | undefined): Garb | null => { if (!w || w.plain) return null; const g = { head: tierOf(w.head), body: tierOf(w.body), feet: tierOf(w.feet), wrist: tierOf(w.wrist) }; return Object.values(g).some(t => t >= 0) ? g : null; };

/** 九代的配色与款式。t/p/s/g=上衣、下装、鞋、护手取三套里的哪一套(同体型)，c=披肩(0 不披)，cd=披肩的面与里 */
interface Style { t: 1 | 2 | 3; p: 1 | 2 | 3; s: 1 | 2 | 3; g: 1 | 2 | 3; c: 0 | 1 | 3; coat: Dye3; pants: Dye3; boot: Dye3; cuff: Dye3; cd?: Dye3 }
export const STYLES: Style[] = [
  { t: 1, p: 1, s: 3, g: 3, c: 0, coat: ['#d9c49a', '#7c8f55', '#6b4a30'], pants: ['#8a7352', '#a98e5e', '#6b4a30'], boot: ['#7a5a3c', '#5e4630', '#a9b56c'], cuff: ['#7a5a3c', '#cdb98c', '#7c8f55'] },   // 木：麻布与草绳
  { t: 3, p: 1, s: 1, g: 1, c: 0, coat: ['#c06a40', '#f0dcc0', '#2f8f7e'], pants: ['#5a3a34', '#d08a4a', '#2f8f7e'], boot: ['#a5532f', '#5a3a34', '#3fa892'], cuff: ['#8a4a30', '#e2b98a', '#2f8f7e'] },   // 赤铜：陶红配铜绿
  { t: 2, p: 3, s: 2, g: 2, c: 0, coat: ['#4a6180', '#dfe7ee', '#d8483e'], pants: ['#3a4354', '#c4ced8', '#d8483e'], boot: ['#3d4c60', '#b9c6d2', '#d8483e'], cuff: ['#3d4c60', '#cfd9e2', '#d8483e'] },   // 精铁：青灰配朱绳
  { t: 3, p: 2, s: 3, g: 3, c: 3, coat: ['#a82f27', '#33232c', '#ff9d3a'], pants: ['#33232c', '#c4552c', '#ff9d3a'], boot: ['#8e2a24', '#33232c', '#ff9d3a'], cuff: ['#33232c', '#d9682e', '#ff9d3a'], cd: ['#d9502c', '#5a1c22', '#ff9d3a'] },   // 炎铜：炉火
  { t: 1, p: 2, s: 1, g: 1, c: 0, coat: ['#eef5fb', '#6d9fd4', '#a8defa'], pants: ['#5f86b8', '#e6f0f9', '#a8defa'], boot: ['#dfeaf5', '#5f86b8', '#a8defa'], cuff: ['#5f86b8', '#eef5fb', '#a8defa'] },   // 霜银：雪白冰蓝
  { t: 2, p: 1, s: 2, g: 2, c: 1, coat: ['#fbf3df', '#e0a23a', '#ffd968'], pants: ['#e9dcbc', '#d8952e', '#ffd968'], boot: ['#f3e6c6', '#d8952e', '#ffd968'], cuff: ['#d8952e', '#fbf3df', '#ffd968'], cd: ['#e8883c', '#8a3f22', '#ffd968'] },   // 天浮金：白金
  { t: 3, p: 3, s: 3, g: 3, c: 0, coat: ['#352d50', '#6a55a8', '#b98aff'], pants: ['#241e38', '#5a4890', '#b98aff'], boot: ['#2c2544', '#6a55a8', '#b98aff'], cuff: ['#241e38', '#6a55a8', '#b98aff'] },   // 冥铁：玄紫
  { t: 1, p: 3, s: 1, g: 1, c: 3, coat: ['#dff6f3', '#2a8f9c', '#54f0d8'], pants: ['#23707e', '#c9eeea', '#54f0d8'], boot: ['#cfeeea', '#23707e', '#54f0d8'], cuff: ['#23707e', '#dff6f3', '#54f0d8'], cd: ['#36a9b0', '#155662', '#54f0d8'] },   // 秘银：月青
  { t: 2, p: 2, s: 2, g: 2, c: 1, coat: ['#2a1c42', '#c03a86', '#ffd24a'], pants: ['#1c132e', '#8a2a72', '#ffd24a'], boot: ['#2a1c42', '#c03a86', '#ffd24a'], cuff: ['#1c132e', '#c03a86', '#ffd24a'], cd: ['#8a2a86', '#ffb63a', '#ffd24a'] },   // 混沌：玄夜虹金
];
const CAPE: Record<BodyType, [string, string]> = { f: ['cape-f1', 'cape-m3'], m: ['cape-m1', 'cape-m3'] };
/** 把捏脸扮相换成穿着装备的样子；没穿的那几处照捏脸。发型、五官、腰饰永远是自己的 */
export function dress(a: Avatar, g: Garb | null): Dressed {
  if (!g) return a; const o: Dressed = { ...a, d: {} }, d = o.d!, b = a.b, S = (t: number) => STYLES[Math.min(STYLES.length - 1, t)];
  if (g.body >= 0) { const s = S(g.body); o.t = `top-${b}${s.t}`; o.p = `bottom-${b}${s.p}`; o.l = b === 'f' || s.p === 3 ? `legs-${b}${s.p}` : 0; o.c = s.c ? CAPE[b][s.c === 1 ? 0 : 1] : 0; d.t = s.coat; d.p = s.pants; d.l = [s.pants[0], s.coat[1], s.pants[2]]; if (s.cd) d.c = s.cd; }
  if (g.feet >= 0) { const s = S(g.feet); o.s = `shoes-${b}${s.s}`; d.s = s.boot; }
  if (g.wrist >= 0) { const s = S(g.wrist); o.g = `hands-${b}${s.g}`; d.g = s.cuff; }
  return o;
}

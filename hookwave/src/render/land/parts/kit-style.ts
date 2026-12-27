// 九站的建筑语言：墙、屋顶、点缀、灯的颜色与形制。一栋一色，屋顶另一色；改一处，全港变样。
import type { RegionId } from '../../../core/types';
import { hx, M } from './arch';
import type { C3 } from './geo';

export type RoofKind = 'gable' | 'flat' | 'shed' | 'barrel' | 'hip' | 'saw' | 'dome' | 'none';
export interface Style {
  id: RegionId | 'home';
  walls: C3[]; wallL: number[]; roofs: C3[]; roofL: number; roofK: RoofKind[]; pitch: number; trim: C3; base: C3; baseL: number; post: C3; plank: C3;
  /** 铺地：颜色与花样（0 六边 0.5 方格 1 条砖） */ pave: C3; paveZ: number; pave2: C3;
  /** 点缀色：棚、旗、门、阳伞 */ acc: C3[]; neon: C3[]; lamp: C3; glass: C3; glow: number;
  signs: string[]; /** 绿植：叶与花 */ leaf: C3; bloom: C3[]; snow: number; lampK: 'globe' | 'hook' | 'tube' | 'cage';
}
const N: C3[] = [hx('#FF2BD6', 1), hx('#19E3FF', 1), hx('#F6FF3D', 1), hx('#8A5BFF', 1), hx('#2EE6A0', 1), hx('#FF7A3C', 1)], WARM: C3 = [1, 0.6, 0.24];
const B: Style = {
  id: 'home', walls: ['#FF6B5E', '#FFD24A', '#2FC4C0', '#FFF3DF', '#7A8BFF', '#FF9ECb', '#8FE0A8'].map((h) => hx(h, 0.74)), wallL: [M.SIDING, M.SIDING, M.STUCCO], roofs: ['#2450C8', '#E8344E', '#15958F', '#FF8A2B', '#6A3FD0', '#E03C9A', '#1F9BE0'].map((h) => hx(h, 0.72)), roofL: M.SHINGLE, roofK: ['gable'], pitch: 1.12,
  trim: hx('#FFF7EA', 0.72), base: hx('#9AA3B8', 0.5), baseL: M.CONC, post: hx('#FFF1DC', 0.6), plank: hx('#D9A878', 0.62), pave: hx('#F2DFC4', 0.56), paveZ: 0.2, pave2: hx('#3FBFD0', 0.5),
  acc: ['#FF5A5F', '#FFD93B', '#13C4B8', '#2C7BFF', '#FF3DA5', '#C6F432'].map((h) => hx(h, 0.75)), neon: N, lamp: WARM, glass: [1, 0.82, 0.6], glow: 2.6, signs: ['surf', 'open', 'bait', 'radio'], leaf: hx('#4FA83C', 0.5), bloom: ['#FF3DA5', '#FFD93B', '#FF6A3C'].map((h) => hx(h, 0.8)), snow: 0, lampK: 'globe',
};
const S = (id: RegionId, o: Partial<Style> & { w?: string[]; r?: string[]; a?: string[] }): Style => { const { w, r, a, ...q } = o; return { ...B, id, ...(w ? { walls: w.map((h) => hx(h, 0.74)) } : {}), ...(r ? { roofs: r.map((h) => hx(h, 0.72)) } : {}), ...(a ? { acc: a.map((h) => hx(h, 0.75)) } : {}), ...q }; };
export const STYLE: Record<RegionId | 'home', Style> = {
  home: B, hush: { ...B, id: 'hush' },
  sunny: S('sunny', { w: ['#FF7F6B', '#FFE07A', '#3FD0C9', '#FFFFFF', '#FFA9C6', '#8AD8FF', '#B8F0A0'], r: ['#FFFFFF', '#FF5A5F', '#1FA7B8', '#FFB03A', '#2C7BFF'], wallL: [M.STUCCO, M.SIDING, M.STUCCO], roofL: M.SEAM, roofK: ['flat', 'shed', 'gable', 'flat'], pitch: 0.5, pave: hx('#FFF0D2', 0.52), paveZ: 0.5, pave2: hx('#FF9E7A', 0.55), signs: ['surf', 'juice', 'donuts', 'open', 'dive'] }),
  stacks: S('stacks', { w: ['#FFF3DC', '#2BD4B4', '#FF4FA8', '#C6F432', '#FFB04A', '#8D6BFF'], r: ['#17B890', '#FF3DA5', '#FFFFFF', '#2C7BE8'], wallL: [M.SIDING, M.PLANK, M.PANEL], roofL: M.SEAM, roofK: ['shed', 'barrel', 'flat'], pitch: 0.42, plank: hx('#E0A06A', 0.6), pave: hx('#F4D3A8', 0.52), paveZ: 0.2, pave2: hx('#E8906A', 0.52), base: hx('#D98A62', 0.5), a: ['#C6F432', '#FF3DA5', '#19D3C5', '#FFB03A', '#8D4BFF'], signs: ['tram', 'tour', 'juice', 'open'], lampK: 'hook' }),
  ember: S('ember', { w: ['#FF6A3C', '#3A3548', '#FFF0DE', '#E8388A', '#FFB64A', '#5B4A78'], r: ['#24202E', '#C8324A', '#3C6E8F', '#FF8A3C'], wallL: [M.STUCCO, M.BRICK, M.PLANK], roofL: M.SEAM, roofK: ['saw', 'gable', 'shed', 'flat'], pitch: 0.72, plank: hx('#B4785A', 0.52), pave: hx('#B8948E', 0.5), paveZ: 0.2, pave2: hx('#FF7A45', 0.56), base: hx('#6E6278', 0.5), baseL: M.BASALT, a: ['#FF4A1C', '#FFC23C', '#FF2E7E', '#6FE3D0'], lamp: [1, 0.48, 0.16], glass: [1, 0.62, 0.34], glow: 3.2, signs: ['spa', 'open', 'scrap'], lampK: 'cage' }),
  rustwater: S('rustwater', { w: ['#FF7A2E', '#19A7B8', '#FFC83A', '#D8344A', '#2F62C8', '#7ED06A', '#F2EBDD'], r: ['#2F3A50', '#B0482A', '#FFC83A', '#19A7B8'], wallL: [M.CORR], roofL: M.CORR, roofK: ['flat', 'shed', 'flat'], pitch: 0.3, plank: hx('#B89468', 0.52), pave: hx('#A9A296', 0.5), paveZ: 0.5, pave2: hx('#FFC83A', 0.55), base: hx('#8E8A86', 0.5), a: ['#FF5A2B', '#19E3FF', '#FFD93B', '#FF2BD6', '#C6F432'], signs: ['scrap', 'open', 'bait', 'arcade'], lampK: 'cage' }),
  voltage: S('voltage', { w: ['#5E7A86', '#F6E23D', '#C9D6DA', '#3E5663', '#8C4BE0'], r: ['#22343E', '#F6E23D', '#4A6470'], wallL: [M.PANEL, M.CONC, M.PANEL], roofL: M.SEAM, roofK: ['shed', 'barrel', 'flat'], pitch: 0.34, trim: hx('#F6F03D', 0.72), post: hx('#2C3E48', 0.6), plank: hx('#7F8A8C', 0.52), pave: hx('#7C8C94', 0.5), paveZ: 0.5, pave2: hx('#F6E23D', 0.6), base: hx('#4E626C', 0.5), a: ['#F6FF3D', '#8D4BFF', '#19E3FF', '#FF7A3C'], lamp: [1, 0.86, 0.42], glass: [1, 0.86, 0.5], glow: 3.6, signs: ['volt', 'open', 'radio'], lampK: 'cage' }),
  neon: S('neon', { w: ['#2A1C5E', '#FF3DB8', '#1B3E8F', '#5A2BFF', '#12B5C8', '#3B1A66'], r: ['#160F38', '#2B1B66', '#0E3A5E'], wallL: [M.PANEL, M.STUCCO, M.PANEL], roofL: M.SEAM, roofK: ['flat', 'flat', 'barrel'], pitch: 0.4, trim: hx('#B9A8FF', 0.6), post: hx('#3A2A7A', 0.6), plank: hx('#5A4A86', 0.5), pave: hx('#3A2F6E', 0.5), paveZ: 0.2, pave2: hx('#FF2BD6', 0.5), base: hx('#2A2456', 0.5), a: ['#FF2BD6', '#19E3FF', '#F6FF3D', '#8D4BFF'], lamp: [1, 0.36, 0.8], glass: [1, 0.6, 0.72], glow: 1.9, signs: ['arcade', 'hotel', 'open', 'dive', 'juice'], lampK: 'tube' }),
  aurora: S('aurora', { w: ['#FF5A4A', '#FFC23C', '#2F8BFF', '#F4F8FF', '#FF7AB8', '#25C7A8'], r: ['#E8344E', '#2450C8', '#FF8A2B', '#15A5A0'], wallL: [M.SIDING, M.PANEL], roofL: M.SEAM, roofK: ['gable', 'dome', 'gable', 'barrel'], pitch: 1.05, plank: hx('#C08A62', 0.55), pave: hx('#C8D8EA', 0.55), paveZ: 0.5, pave2: hx('#FF7A5A', 0.55), base: hx('#8CA0BC', 0.5), glow: 3.6, signs: ['cocoa', 'open', 'radio'], snow: 1, lampK: 'hook' }),
  skysea: S('skysea', { w: ['#FFF4F0', '#FFB8D0', '#C9B6FF', '#FFD9A8', '#A8E8F0'], r: ['#FF8FB8', '#8D7BFF', '#FFC23C', '#5FD0E0', '#FFFFFF'], wallL: [M.STUCCO], roofL: M.SEAM, roofK: ['dome', 'barrel', 'flat'], pitch: 0.6, trim: hx('#FFFFFF', 0.72), pave: hx('#FFE9DE', 0.56), paveZ: 0.2, pave2: hx('#C9B6FF', 0.6), base: hx('#E8D8E8', 0.55), a: ['#FF7AB8', '#FFD93B', '#8D7BFF', '#5FD0E0', '#FF9A5A'], signs: ['cloud', 'open', 'juice', 'tour'], lampK: 'globe' }),
};

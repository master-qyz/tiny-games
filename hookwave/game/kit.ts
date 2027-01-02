// 一局用哪一套手感常数、哪张海图。不传就是 spec.ts、map.ts 里的本尊（同一个对象，不是抄的一份），所以样片一个数都不差。
import * as map from './map';
import { BELOW, FISH, G, GIANT, HUGE, LOW, SHAM, SOFT, TRAIT } from './spec';

/** 把 as const 那种「只许等于 18」的类型放宽成「是个数就行」，可写 */
export type Wide<T> = T extends number ? number : T extends string ? string : T extends boolean ? boolean : T extends null ? null : { -readonly [K in keyof T]: Wide<T[K]> };
export interface Spec { G: Wide<typeof G>; FISH: typeof FISH; TRAIT: typeof TRAIT; BELOW: typeof BELOW; GIANT: typeof GIANT; HUGE: Wide<typeof HUGE>; LOW: typeof LOW; SHAM: Wide<typeof SHAM>; SOFT: typeof SOFT }
export const SPEC: Spec = { G: G as unknown as Wide<typeof G>, FISH, TRAIT, BELOW, GIANT, HUGE, LOW, SHAM, SOFT };
/** 抄一份自己的：改它不碰样片。正式游戏一局一份，换装备就改这份里的数，当场生效 */
export const copy = (): Spec => structuredClone(SPEC);

export type SeaMap = Wide<Pick<typeof map, 'BAY' | 'BIGWAVE' | 'BIG_MAHI' | 'EDGE' | 'GATE' | 'MAHI' | 'MAKO' | 'MOOR' | 'O' | 'SCHOOLS' | 'START' | 'SURF'>> & Pick<typeof map, 'REEFS' | 'ROCKS' | 'at' | 'uv'> & { /** 湾心的世界坐标 */ BC: { x: number; z: number } };
const { BAY, BIGWAVE, BIG_MAHI, EDGE, GATE, MAHI, MAKO, MOOR, O, SCHOOLS, START, SURF, REEFS, ROCKS, at, uv } = map;
export const MAP: SeaMap = { BAY, BIGWAVE, BIG_MAHI, EDGE, GATE, MAHI, MAKO, MOOR, O, SCHOOLS, START, SURF, REEFS, ROCKS, at, uv, BC: at(BAY.u, BAY.v) };

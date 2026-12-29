/**
 * 坐骑的鞍点：每只灵兽骑在哪、怎么坐。坐标用灵兽模型自己的尺寸(米，未缩放，脚底为 0，+z 朝前)，
 * 鞍点挂在 bone 上跟着起伏；长躯盘着身子，要坐在贴近正中线的那一节(颈根)，x 也得对上。w 是鞍处身子的半宽，跨坐时两腿按它分开，站着的窄到放不下前后脚就并拢。整只放多大由 rideOf 的 height 定，
 * 身子特别长、翼特别宽的再收一档，免得占满镜头。
 */
import { rideOf } from '../../../shared/ride';

/** 跨坐、侧坐、垂腿坐(肩上)、盘坐、站 */
export type SeatKind = 'astride' | 'side' | 'perch' | 'lotus' | 'stand';
export interface Seat { kind: SeatKind; bone: string; x: number; y: number; z: number; w: number; /** 人坐上去陷进绒毛、软团里多少(米) */ sink: number }
type Row = [kind: SeatKind, bone: string, z: number, y: number, w: number, more?: { x?: number; sink?: number }];
const S: Record<string, Row> = {
  mossbun: ['astride', 'rear', -0.1, 0.47, 0.17], leafox: ['astride', 'chest', 0.02, 0.57, 0.1], galehawk: ['astride', 'body', -0.1, 0.65, 0.16], pebblehog: ['astride', 'chest', 0.3, 0.72, 0.2], dewmoth: ['astride', 'body', -0.09, 0.54, 0.09],
  verdantstag: ['astride', 'chest', 0.1, 2.9, 0.55], cindercub: ['astride', 'chest', 0.02, 0.52, 0.14], magmole: ['astride', 'chest', 0.3, 0.75, 0.22], sandviper: ['stand', 'seg4', -0.05, 0.14, 0.1], ashvulture: ['astride', 'body', -0.1, 0.8, 0.18],
  glassscarab: ['lotus', 'body', -0.15, 0.72, 0.4], magmadon: ['stand', 'chest', 2.3, 5.6, 0.9], snowpaw: ['astride', 'chest', 0.02, 0.34, 0.09], frostowl: ['astride', 'body', -0.25, 0.58, 0.15], icicrab: ['stand', 'body', 0.14, 0.88, 0.3],
  auroray: ['stand', 'body', -0.05, 0.79, 0.3], yetimp: ['astride', 'chest', -0.2, 1.08, 0.16], frostwyrm: ['astride', 'seg8', 1.3, 1.96, 0.45, { x: -0.42 }], bubblefin: ['lotus', 'body', 0.1, 0.83, 0.3], coralturtle: ['lotus', 'body', 0.52, 1.05, 0.4],
  voltel: ['stand', 'seg4', -0.15, 0.43, 0.12], inkoct: ['lotus', 'head', -0.06, 1.36, 0.25, { sink: 0.06 }], pearlclam: ['lotus', 'head', 0.05, 0.54, 0.3, { sink: 0.04 }], leviakun: ['stand', 'body', 0.3, 6.25, 1.5], cloudsheep: ['astride', 'chest', 0.02, 1.05, 0.34, { sink: 0.08 }],
  thunderlark: ['astride', 'body', -0.1, 0.42, 0.13], windkoi: ['astride', 'body', 0.3, 0.65, 0.14], starbeetle: ['lotus', 'body', -0.12, 0.82, 0.35], pinwheel: ['stand', 'body', -0.125, 0.295, 0.04], skyqilin: ['astride', 'chest', 0.05, 3.14, 0.55],
  soulcat: ['astride', 'chest', 0.02, 0.52, 0.1], gravebat: ['astride', 'body', -0.18, 0.47, 0.13], bonewolf: ['astride', 'chest', 0.08, 0.96, 0.14], lanternfungus: ['lotus', 'cap', 0, 1.04, 0.3], mirrorwraith: ['side', 'chest', -0.2, 1.1, 0.15],
  ninefox: ['astride', 'chest', 0.1, 2.9, 0.42], gearmouse: ['astride', 'rear', -0.2, 0.53, 0.16], magnetoad: ['lotus', 'body', -0.3, 0.79, 0.4], dronebee: ['lotus', 'body', -0.3, 0.68, 0.3], furnagolem: ['perch', 'chest', 0.05, 1.6, 0.2, { x: 0.45 }],
  clockowl: ['astride', 'body', -0.26, 0.66, 0.15], mechtitan: ['perch', 'chest', 0, 5, 0.3, { x: -1.3 }], chaosmochi: ['lotus', 'head', -0.04, 0.97, 0.3, { sink: 0.1 }], phoenixling: ['astride', 'body', -0.2, 0.7, 0.14], baize: ['astride', 'chest', 0.05, 1.09, 0.2],
  taotiecub: ['astride', 'chest', 0.02, 0.77, 0.22], jadeserpent: ['astride', 'seg7', 0.4, 0.48, 0.16, { x: -0.05 }], primordragon: ['astride', 'seg6', 1.4, 3.95, 0.6], swordspirit: ['stand', 'root', -0.68, 0.3, 0.1], mimicchest: ['lotus', 'body', 0.02, 0.98, 0.3],
  dreamtapir: ['astride', 'chest', 0.05, 1.1, 0.26], voidmantis: ['astride', 'ab0', -0.35, 1.0, 0.12],
};
/** 走兽、长躯给缺省，新灵兽没登记也坐得上 */
const DEF: Row = ['astride', 'body', 0, 0.6, 0.15];
export const hasSeat = (sp: string) => sp in S;
/** H 是模型自身的高，用来给没登记的灵兽估一个背高 */
export function seatOf(sp: string, H = 1): Seat { const [kind, bone, z, y, w, m] = S[sp] ?? [DEF[0], DEF[1], 0, H * DEF[3], H * DEF[4]] as unknown as Row; return { kind, bone, x: m?.x ?? 0, y, z, w, sink: m?.sink ?? 0 }; }

const LONG = 6.4, WIDE = 7.6;
/** 骑乘时整只的倍率。size：模型自身的高、长、宽(米) */
export const mountScale = (sp: string, size: { h: number; l: number; w: number }) => Math.min(rideOf(sp).height / size.h, LONG / size.l, WIDE / size.w);

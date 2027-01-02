// 这片海摆在哪、长什么样。镜头开局朝 K（往南看，背景是港口小镇），地图就按没转时的画面来摆：u 往右，v 往里。
import type { Reef, Rock } from './api';

/** 开局时镜头的朝向，也是海图的正上方；转过以后看 FACE */
export const K = Math.PI;
/** 画面这会儿朝哪边看（玩家能左右转镜头）：主控每帧写，姿势、水花、标记要「侧面对着镜头」时看它，别再用 K */
export const FACE: { yaw: number } = { yaw: K };
/** 画面原点落在世界哪儿 */
export const O = { x: 0, z: -118 };
const C = Math.cos(K), S = Math.sin(K);
/** 画面坐标 → 世界坐标 */
export const at = (u: number, v: number) => ({ x: O.x + C * u - S * v, z: O.z - S * u - C * v });
/** 世界坐标 → 画面坐标 */
export const uv = (x: number, z: number) => { const dx = x - O.x, dz = z - O.z; return { u: C * dx - S * dz, v: -S * dx - C * dz }; };
/** 画面里的方向（右 u，里 v）→ 朝向角 */
export const heading = (u: number, v: number) => { const x = C * u - S * v, z = -S * u - C * v; return Math.atan2(-x, -z); };

const rock = (u: number, v: number, r: number, h: number, tall = true): Rock => ({ ...at(u, v), r, h, tall });
/** 能玩的范围：离原点多远开始有洋流把船推回来 */
export const EDGE = 128;
export const START = { u: 6, v: -62 };

/** 内湾：左上角一圈礁石围着的静水。右边一条水道，被搁浅的小船堵着；靠下那一段是浅礁，浪一直往上推，飞过去就进得去 */
export const BAY = { u: -74, v: 46, r: 30 };
/** 水道中央，小船卡在这儿；往外拖的方向是画面右下 */
export const GATE = { u: -41, v: 40, yaw: heading(0.35, 1), out: heading(1, -0.18) };
/** 小船救出来以后停在哪儿 */
export const MOOR = { u: -57, v: 58 };
/** 浪从哪儿推到哪儿：画面里自下往上 */
export const SURF = { u: -72, v0: -72, v1: 14, half: 34, yaw: heading(0, 1) };

export const ROCKS: Rock[] = [
  // 内湾那一圈（从水道口上沿顺着往左、往下绕）
  rock(-41, 49, 4.2, 7), rock(-46, 58, 4.6, 8), rock(-53, 67, 4.8, 9), rock(-62, 74, 5.2, 10), rock(-73, 78, 5.4, 11), rock(-84, 76, 5.2, 9), rock(-94, 70, 5, 10), rock(-102, 61, 5.2, 8), rock(-106, 50, 5, 9), rock(-105, 39, 5, 7), rock(-101, 28, 4.8, 8),
  // 水道口下沿到浅礁：矮的，不然挡在镜头和小船中间
  rock(-42, 30.5, 4.2, 2.3), rock(-46, 22, 3.6, 2.3),
  // 水道外一根柱子：拖小船时绳子能绕它
  rock(-22, 47, 2.4, 9),
  // 内湾里两根
  rock(-82, 52, 2.3, 7), rock(-68, 36, 2.2, 6),
  // 礁柱群：右上，鲨鱼爱在里头转
  rock(46, 26, 2.6, 10), rock(60, 38, 3.2, 13), rock(74, 24, 2.5, 9), rock(58, 12, 2.3, 8), rock(80, 44, 3, 11),
  // 起点附近孤零零一根，早早就让人看见绳子会绕上去
  rock(26, -26, 2.3, 8),
];
const reef = (u0: number, v0: number, u1: number, v1: number, r: number): Reef => { const a = at(u0, v0), b = at(u1, v1); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, r }; };
export const REEFS: Reef[] = [reef(-97, 20, -74, 14, 3.2), reef(-74, 14, -51, 17, 3.2)];

/** 两群沙丁、几条鲯鳅、几条鲨鱼起初在哪儿 */
export const SCHOOLS = [{ u: 2, v: -34, n: 44, bay: false }, { u: -84, v: 42, n: 60, bay: true }, { u: 92, v: -26, n: 40, bay: false }];
export const MAHI = [{ u: 34, v: -8 }, { u: 52, v: -46 }, { u: -14, v: 14 }, { u: 10, v: -58 }], BIG_MAHI = { u: -78, v: 60 };
export const MAKO = [{ u: 62, v: 30 }, { u: 20, v: 58 }, { u: -30, v: -22 }, { u: 70, v: -20 }, { u: 36, v: -78 }];
/** 隔一两分钟扫过整片海的大浪：从画面下边一直推到上头，让开左边内湾那一片 */
export const BIGWAVE = { u: 34, v0: -118, v1: 62, half: 74 };

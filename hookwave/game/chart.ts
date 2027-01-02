// 湾里的海图：什么东西在哪儿，全在这一份里。世界坐标：x 东为正，z 南为正（-z 是北），米。朝向 yaw=0 朝北，正前方 (-sin yaw, -cos yaw)。
// 北边家岛，朝湾那一头是一大片礁石；南边糖沙嘴，码头和街都在它北岸（代码里叫 home）。湾口在东西两边，各横着一段头道浪。翻出西口，再往外是第二道浪。
import type { IslandDef } from '../src/core/types';
import { REGIONS } from '../src/data/regions';
import type { Rock } from './api';
import type { SeaMap } from './kit';
import { ROCKS, at, uv, O, GATE, MOOR, SURF, BIGWAVE } from './map';

/** 新加的那座家岛。一定放在岛表末尾：别处拿第 0 个当家 */
export const REEFHOME = { id: 'reefhome', name: 'Reef Home', x: -20, z: -345, r: 130, h: 34, kind: 'tropical', seed: 12, flora: 0.85, harbor: { angle: 0.7, name: 'Reef Home', scale: 1 } } as unknown as IslandDef;
/** 载入之前叫一次：把家岛加进第一片海的岛表 */
export function chartIslands() { const S = REGIONS.sunny; if (!S.islands.some((i) => i.id === 'reefhome')) REGIONS.sunny = { ...S, islands: [...S.islands, REEFHOME] }; return REGIONS.sunny; }

/** 礁石滩：椭圆中心、半轴；礁尖是阿浪守鱼站的那块圆头石 */
export const REEF = { x: -22, z: -232, rx: 60, rz: 47, seed: 5 }, TIP = { x: -6, z: -186 };
/** 最粗最高的那根礁柱：金枪鱼绕的就是它 */
export const PILLAR = { x: -26, z: -144, r: 4.4, h: 19 };
export const SPOT = {
  /** 小时候：礁石东边，船贴着礁石往南开 */ kid0: { x: 54, z: -236, yaw: Math.PI }, kid1: { x: 24, z: -172, yaw: Math.PI },
  /** 钓上来的那条船，船头搁在礁尖右手边 */ beach: { x: 4, z: -182.5, yaw: 0.9 }, sea0: { x: -6, z: -165, yaw: Math.PI },
  /** 收鱼船：白天远远漂着；追沙丁那会儿；大礁柱边上；傍晚靠着码头 */ buyDay: { x: 24, z: -58, yaw: 1.4 }, buyNear: { x: 8, z: -84, yaw: 1.2 }, buyPillar: { x: -48, z: -126, yaw: 0.6 }, buyDock: { x: -17, z: 98, yaw: 1.57 },
  /** 泊位、老爸的筏子 */ berth: { x: -9, z: 98, yaw: 1.57 }, raft: { x: 18, z: 92, yaw: 0.3 },
  /** 街上：老板岸上的秤、米娜的摊、隔壁空摊（都在广场边，地面高 2.2） */ scale: { x: 5.4, y: 2.2, z: 134.8, yaw: 0 }, mina: { x: -8.6, y: 2.2, z: 147.4, yaw: 0 }, empty: { x: -12.4, y: 2.2, z: 146.8, yaw: 0 },
} as const;

/** 一段守在原地的浪墙：浪脊中点、往哪边推、半宽、前后多厚、多高 */
export interface Wall { id: number; x: number; z: number; yaw: number; half: number; w: number; top: number }
const seg = (id: number, x0: number, z0: number, x1: number, z1: number, inX: number, inZ: number, top: number, w: number): Wall => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz); let nx = dz / l, nz = -dx / l; const x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (nx * (inX - x) + nz * (inZ - z) < 0) { nx = -nx; nz = -nz; } return { id, x, z, yaw: Math.atan2(-nx, -nz), half: l / 2, w, top }; };
/** 头道浪：西口（剧情里翻的就是它）、东口；西口北头再拐一小道，堵住贴着石头钻出去的水沟；东口北头拐过去接上家岛的东岸，南头一直插进糖沙嘴的浅滩 */
export const FIRST: Wall[] = [seg(9001, -118, -204, -118, 78, 0, -60, 2.7, 5), seg(9002, 120, -216, 120, 84, 0, -60, 2.7, 5), seg(9003, -132, -214, -72, -214, -105, -150, 2.7, 4), seg(9004, 121, -213, 80, -268, 0, -60, 2.7, 5)];
/** 第二道浪：西南和南边一整面，从西边老远斜过来，绕过糖沙嘴背后往东去。翻过去就是外海，别的岛全在它里头 */
export const SECOND: Wall[] = [seg(9011, -1600, 500, -450, 400, -400, 0, 6.3, 9), seg(9012, -450, 400, -150, 760, 0, 300, 6.3, 9), seg(9013, -150, 760, 1600, 860, 0, 300, 6.3, 9)];

/** 雾圈：从第二道浪的东头起，往北绕过家岛背后，到第二道浪的西头。北、西北、东三面往后才有岛，先拿雾挡着；船进去了顺着滑回来。画雾的也照这一圈画。[x, z] 一路连过去 */
export const MIST: [number, number][] = [[1500, 900], [1150, 720], [820, 560], [560, 420], [400, 250], [345, 60], [338, -120], [315, -300], [235, -450], [90, -540], [-60, -556], [-180, -500], [-300, -400], [-440, -320], [-590, -240], [-740, -180], [-860, -80], [-940, 80], [-1050, 260], [-1230, 420], [-1420, 540]];

/** 湾里只留八根细礁柱，再加一根又粗又高的大礁柱，老远一眼认得出。样片里内湾那一圈大石头不要 */
const big: Rock = { ...PILLAR, tall: true }, rocks = ROCKS.slice(13).map((q) => Math.hypot(q.x - PILLAR.x, q.z - PILLAR.z) < 2 ? big : { ...q, r: Math.min(q.r, 2.6), h: Math.min(q.h, 9.5) });
/** 给规则用的海图：没有内湾、搁浅小船、鲨鱼；界线不靠洋流靠浪 */
export const BAYMAP: SeaMap = { BAY: { u: 9000, v: 9000, r: 1 }, BIGWAVE, BIG_MAHI: { u: 8000, v: 8000 }, EDGE: 1e6, GATE: { ...GATE, u: 9100, v: 9100 }, MAHI: [], MAKO: [], MOOR: { ...MOOR, u: 9200, v: 9200 }, O, SCHOOLS: [{ u: 2, v: -34, n: 44, bay: false }, { u: -84, v: 42, n: 44, bay: false }, { u: 92, v: -6, n: 40, bay: false }], START: { u: 6, v: -47 }, SURF: { ...SURF, u: 9300, half: 1 }, REEFS: [], ROCKS: rocks, at, uv, BC: at(9000, 9000) };
/** 湾里：两道头道浪当中 */
export const inBay = (x: number, z: number) => x > -118 && x < 120;

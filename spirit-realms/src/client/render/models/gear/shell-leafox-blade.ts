/**
 * 青叶狐化的兵器刃：剑、枪、镰、弓。握柄、枪杆、弓把是自己那把的实物，这里只画刃。
 * 与刃轮同一套语言：平整硬面、贯通的中折棱、内缘平行细线、斜切拼接口透金、方折回纹金字；剑照定稿原画，只在近护手处一枚铭文，尖上是绿白的光。
 * 兵器坐标：握把在原点，+y 朝刃尖，+z 为刃口，x 为厚度(见 arms.ts 的 EDGE、LIMB)；只跟一根叫 blade 的骨头。
 */
import type * as THREE from 'three';
import type { WeaponType } from '../../../../shared/types';
import { DAY, ShellBuilder, type P3 } from './shell';
import { Edge, lineOf, saber, type Cut, type Lay, type V2 } from './shell-edge';

const FLAT: Lay = (z, y, h): P3 => [h, y, z], TU = [0, .5, 1], TH = [0, 1, 0];
const piece = (b: ShellBuilder, id: string, tip: number, f: () => void) => b.piece(id, { bone: 'blade', set: 'blade', clean: true, tip }, f).one();
/** 左右对称的直刃：half=[半宽, 高]。返回横断面，供贴铭文 */
function straight(b: ShellBuilder, half: V2[], n: number, th: number, aura = .032, o: { warp?: (k: number) => number; far?: (i: number) => number } = {}) {
  const E = new Edge(b, FLAT), R = E.run(lineOf(half.map(([w, y]) => [-w, y])), lineOf(half), n, { us: TU, hs: TH, th, s: [0, 1], warp: o.warp }); E.long(R, 0, 1); E.long(R, 2, 1); E.long(R, 1, .55); E.cross(R[0], .9); for (const s of [0, 1]) E.face([R[0].q[0][0], R[0].q[s][1], R[0].q[0][2]], [R[0].id[0][0], R[0].id[s][1], R[0].id[0][2]], s); E.aura(R, () => 0, aura / DAY, aura / DAY, o.far); return { E, R };
}
/** 一枚小侧刃：三段收尖，不带拼接口 */
const fin = (b: ShellBuilder, lay: Lay, out: V2[], inn: V2[], g = 0) => { const E = new Edge(b, lay), R = E.run(lineOf(out), lineOf(inn), 3, { us: TU, hs: TH, th: .009, s: [.1, .8], gold: t => g * t * 2 }); E.long(R, 0, 1); E.long(R, 2, 1); E.long(R, 1, .4); E.cross(R[0], .8); E.aura(R, i => g * i / 3, .024 / DAY, .032 / DAY); };

/** 剑刃铭文：整整一枚，紧贴护手；一笔从护手边绕上去再折回来，中间一道横、里头一只小钩 */
const SEAL: V2[][] = [[[.03, 0], [.03, 1], [.97, 1], [.97, 0], [.17, 0]], [[.54, 0], [.54, 1]], [[.80, 1], [.80, .5], [.66, .5]]];
/** 剑尖那两成才亮起来：把先后表压一压，亮度从剑长七成二处起升 */
const late = (k: number) => k < .72 ? k / .72 * .4 : .4 + (k - .72) / .28 * .6;
function sword(b: ShellBuilder) {
  piece(b, 'blade', .98, () => { const { E, R } = straight(b, [[.0268, .108], [.0282, .16], [.0286, .36], [.0275, .58], [.0240, .75], [.0155, .89], [0, 1.0]], 8, .0165, .034, { warp: late, far: i => i < 6 ? 1 : 1 + (i - 5) * .16 }); for (const p of SEAL) E.rune(R, TU, [.07, 1.16, .25, .75], { pts: p, wa: .058, wb: .22, s: .2, lift: .0014 }); E.long(R.slice(0, 2), 1, .9, true); });
  // 变身时才现的圆剑格，盖住自己那把的横档
  b.piece('tsuba', { bone: 'blade', set: 'grand', clean: true }, () => {
    const n = 12, ring = (r: number, y: number, g: number) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return b.v([Math.sin(a) * r, y, Math.cos(a) * r], 0, g); }), R = [ring(.026, .108, 1), ring(.040, .108, 1), ring(.047, .103, 1.12), ring(.047, .089, 1), ring(.040, .084, 1), ring(.018, .084, 1)];
    for (let k = 0; k < 5; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.f([R[k + 1][i], R[k + 1][j], R[k][j], R[k][i]], 0, k === 0 || k === 4 ? -.75 : .1, [0, 0, 0, 0]); } for (const k of [1, 2, 3, 4]) b.crease([...R[k], R[k][0]], k === 2 ? .9 : .5, true);
    // 柄尾一枚小金帽，盖住收起来的柄首
    const C = [[.0225, -.086], [.0265, -.096], [.0245, -.110], [.012, -.119]].map(([r, y]) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return b.v([Math.sin(a) * r, y, Math.cos(a) * r], 0, 1); })), e = b.v([0, -.120, 0], 0, 1);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; for (let k = 0; k < 3; k++) b.f([C[k + 1][i], C[k + 1][j], C[k][j], C[k][i]], 0, -.4, [0, 0, 0, 0]); b.f([C[3][j], C[3][i], e], 0, -.4, [0, 0, 0]); } b.crease([...C[1], C[1][0]], .7, true);
  }).one();
}
/** 枪头：一片长叶形主刃，斜切的金口接在枪箍上，两侧各翻出一片带金尖的小刃尾 */
const BARB: Cut = { out: [[.026, .770], [.070, .792], [.108, .838], [.126, .892]], inn: [[.026, .770], [.052, .822], [.078, .866], [.094, .912]], cut: [.113, .906], tout: [[.128, .902], [.139, .950], [.138, 1.005], [.124, 1.075]], tinn: [[.097, .922], [.109, .962], [.116, 1.005], [.124, 1.075]], tcut: [.115, .915] };
function spear(b: ShellBuilder) {
  piece(b, 'blade', .75, () => { const { E, R } = straight(b, [[.020, .800], [.044, .868], [.052, .945], [.047, 1.06], [.034, 1.22], [.019, 1.37], [0, 1.52]], 7, .0165, .034); E.rune(R, TU, [.5, 2.0, .20, .80], { wa: .14, wb: .2, s: .2, lift: .0016 }); });
  piece(b, 'collar', 0, () => { const E = new Edge(b, FLAT), R = E.run(lineOf([[-.028, .735], [-.020, .793]]), lineOf([[.028, .735], [.020, .793]]), 1, { us: TU, hs: [0, 2.4, 0], th: .012, s: [0, .1], gold: () => 1 }); for (const j of [0, 2]) E.long(R, j, 1); E.cross(R[0], .8); E.cross(R[1], .9); });
  for (const q of [1, -1]) piece(b, 'barb' + q, 0, () => saber(b, (z, y, h) => [h, y, z * q], BARB, { nb: 3, nt: 3, th: .010, aura: [.026 / DAY, .024 / DAY], wisp: false }));
}
/** 镰刃：就是一片放大的刃尾，向前弯下去；背后一枚短尾 */
const REAP: Cut = { out: [[-.090, .905], [.020, .990], [.160, 1.062], [.320, 1.088], [.475, 1.062], [.605, .990], [.700, .895]], inn: [[-.090, .905], [.020, .908], [.150, .950], [.290, .968], [.420, .946], [.528, .884], [.612, .806]], cut: [.668, .844], tout: [[.712, .880], [.775, .790], [.825, .670], [.850, .515]], tinn: [[.626, .794], [.692, .714], [.762, .614], [.850, .515]], tcut: [.681, .832] };
function scythe(b: ShellBuilder) {
  piece(b, 'blade', 0, () => { saber(b, FLAT, REAP, { nb: 8, nt: 4, th: .016, rune: [3.0, 5.2, .13, .62], aura: [.036 / DAY, .036 / DAY] }); });
  piece(b, 'heel', 0, () => { fin(b, FLAT, [[-.020, .855], [-.095, .862], [-.165, .905], [-.235, .990]], [[-.020, .895], [-.080, .905], [-.145, .935], [-.235, .990]], .6); const E = new Edge(b, FLAT), R = E.run(lineOf([[-.030, .842], [-.018, .905]]), lineOf([[.030, .842], [.018, .905]]), 1, { us: TU, hs: [0, 2.4, 0], th: .012, s: [0, .1], gold: () => 1 }); for (const j of [0, 2]) E.long(R, j, 1); E.cross(R[0], .8); E.cross(R[1], .9); });
}
/** 弓臂：上下各一片刃尾，尖端正好挂弦；弓把前面各翘一枚小刃 */
const LIMB: Cut = { out: [[.066, .062], [.114, .130], [.132, .222], [.120, .330], [.088, .428], [.046, .505]], inn: [[.066, .062], [.072, .140], [.080, .222], [.068, .312], [.037, .392], [-.001, .450]], cut: [.028, .486], tout: [[.039, .517], [-.014, .588], [-.066, .655], [-.112, .728], [-.152, .815]], tinn: [[-.009, .461], [-.050, .528], [-.086, .598], [-.116, .672], [-.152, .815]], tcut: [.019, .497] };
function bow(b: ShellBuilder) {
  for (const q of [1, -1]) { const lay: Lay = (z, y, h) => [h, y * q, z - .04]; piece(b, 'limb' + q, 0, () => { saber(b, lay, LIMB, { nb: 6, nt: 4, th: .013, rune: [2.3, 4.5, .12, .62], aura: [.030 / DAY, .030 / DAY] }); }); piece(b, 'fin' + q, .5, () => fin(b, lay, [[.116, .100], [.168, .118], [.210, .168], [.236, .252]], [[.110, .138], [.150, .154], [.184, .192], [.236, .252]])); }
}
/** 第二个数是刃根多高：变身时刃从这里往上长；第三个是长几成(剑不加长，免得剑尖拖地) */
const MAKE: Partial<Record<WeaponType, [(b: ShellBuilder) => void, number, number?]>> = { sword: [sword, .108, 0], spear: [spear, .735], scythe: [scythe, .842], bow: [bow, 0] };
/** 这种兵器的刃；化不了的种类返回 null */
export function buildLeafoxEdge(type: WeaponType): THREE.BufferGeometry | null { const f = MAKE[type]; if (!f) return null; const b = new ShellBuilder(); f[0](b); const g = b.build(['blade']); g.userData.foot = f[1]; g.userData.film = .45; g.userData.rim = .5; g.userData.grow = f[2] ?? 1; return g; }

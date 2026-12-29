/**
 * 青叶狐化的兵器刃：剑、枪、镰、弓。只画实物刃外面那一层。
 * 与刃轮同一套语言：平整硬面、贯通的中折棱、内缘平行细线、斜切拼接口透金、方折回纹金字；剑照定稿原画，只在近护手处一枚铭文，尖上是绿白的光。
 * 兵器坐标：握把在原点，+y 朝刃尖，+z 为刃口，x 为厚度(见 arms.ts 的 EDGE、LIMB)；只跟一根叫 blade 的骨头。
 */
import type * as THREE from 'three';
import type { WeaponType } from '../../../../shared/types';
import { DAY, ShellBuilder, type P3 } from './shell';
import { Edge, lineOf, saber, type Cut, type Lay, type V2 } from './shell-edge';

const FLAT: Lay = (z, y, h): P3 => [h * 1.85, y, z], TU = [0, .5, 1], TH = [0, 1, 0];
const piece = (b: ShellBuilder, id: string, tip: number, f: () => void) => b.piece(id, { bone: 'blade', set: 'blade', clean: true, tip }, f).one();
/** 左右对称的直刃：half=[半宽, 高]。返回横断面，供贴铭文 */
function straight(b: ShellBuilder, half: V2[], n: number, th: number, aura = .032, o: { warp?: (k: number) => number; far?: (i: number) => number } = {}) {
  const E = new Edge(b, FLAT), R = E.run(lineOf(half.map(([w, y]) => [-w, y])), lineOf(half), n, { us: TU, hs: TH, th, s: [0, 1], warp: o.warp }); E.long(R, 0, 1); E.long(R, 2, 1); E.long(R, 1, .12); E.cross(R[0], .9); for (const s of [0, 1]) E.face([R[0].q[0][0], R[0].q[s][1], R[0].q[0][2]], [R[0].id[0][0], R[0].id[s][1], R[0].id[0][2]], s); E.aura(R, () => 0, aura / DAY, aura / DAY, o.far); return { E, R };
}
/** 一枚小侧刃：三段收尖，不带拼接口 */
const fin = (b: ShellBuilder, lay: Lay, out: V2[], inn: V2[], g = 0) => { const E = new Edge(b, lay), R = E.run(lineOf(out), lineOf(inn), 3, { us: TU, hs: TH, th: .009, s: [.1, .8], gold: t => g * t * 2 }); E.long(R, 0, 1); E.long(R, 2, 1); E.long(R, 1, .4); E.cross(R[0], .8); E.aura(R, i => g * i / 3, .024 / DAY, .032 / DAY); };

/** 剑刃铭文：整整一枚，紧贴护手；一笔从护手边绕上去再折回来，中间一道横、里头一只小钩 */
const SEAL: V2[][] = [[[.03, 0], [.03, 1], [.97, 1], [.97, 0], [.17, 0]], [[.54, 0], [.54, 1]], [[.80, 1], [.80, .5], [.66, .5]]];
/** 剑尖那两成才亮起来：把先后表压一压，亮度从剑长七成二处起升 */
const late = (k: number) => k < .72 ? k / .72 * .4 : .4 + (k - .72) / .28 * .6;
function sword(b: ShellBuilder) {
  piece(b, 'blade', .98, () => { const { E, R } = straight(b, [[.073, .145], [.107, .217], [.102, .45], [.094, .75], [.09, .976], [.066, 1.074], [0, 1.23]], 10, .062, .034, { warp: late, far: i => i < 6 ? 1 : 1 + (i - 5) * .16 }); for (const p of SEAL) E.rune(R, TU, [.52, 1.68, .27, .73], { pts: p, wa: .058, wb: .22, s: .2, lift: .0014 }); });
}
/** 枪头：一片折脊主刃，斜切的金口接在枪箍上，两侧各翻出一片带金尖的小刃尾 */
const BARB: Cut = { out: [[.026, .770], [.070, .792], [.108, .838], [.126, .892]], inn: [[.026, .770], [.052, .822], [.078, .866], [.094, .912]], cut: [.113, .906], tout: [[.128, .902], [.139, .950], [.138, 1.005], [.124, 1.075]], tinn: [[.097, .922], [.109, .962], [.116, 1.005], [.124, 1.075]], tcut: [.115, .915] };
function spear(b: ShellBuilder) {
  piece(b, 'blade', .75, () => { const { E, R } = straight(b, [[.052, .75], [.084, .82], [.126, .915], [.12, 1.045], [.094, 1.22], [.055, 1.38], [0, 1.55]], 9, .068, .034); E.rune(R, TU, [.5, 2.0, .20, .80], { wa: .14, wb: .2, s: .2, lift: .0016 }); });
  piece(b, 'collar', 0, () => { const E = new Edge(b, FLAT), R = E.run(lineOf([[-.028, .735], [-.020, .793]]), lineOf([[.028, .735], [.020, .793]]), 1, { us: TU, hs: [0, 2.4, 0], th: .012, s: [0, .1], gold: () => 1 }); for (const j of [0, 2]) E.long(R, j, 1); E.cross(R[0], .8); E.cross(R[1], .9); });
  for (const q of [1, -1]) piece(b, 'barb' + q, 0, () => saber(b, (z, y, h) => [h, y, z * q * 1.4], BARB, { nb: 3, nt: 3, th: .010, aura: [.026 / DAY, .024 / DAY], wisp: false }));
}
/** 镰刃：就是一片放大的刃尾，向前弯下去；背后一枚短尾 */
const REAP: Cut = { out: [[-.09,.91], [.01,1.037], [.16,1.135], [.32,1.174], [.5,1.145], [.66,1.068], [.77,.94]], inn: [[-.09,.91], [.04,.86], [.16,.91], [.33,.935], [.47,.907], [.555,.855], [.65,.756]], cut: [.72,.827], tout: [[.78,.926], [.86,.78], [.924,.602], [.945,.435]], tinn: [[.66,.743], [.74,.651], [.83,.54], [.945,.435]], tcut: [.73,.812] };
function scythe(b: ShellBuilder) {
  piece(b, 'blade', 0, () => { saber(b, FLAT, REAP, { nb: 8, nt: 4, th: .062, rune: [3.0, 4.5, .18, .56], aura: [.036 / DAY, .036 / DAY], ext: .4 }); });
  piece(b, 'heel', 0, () => { fin(b, FLAT, [[-.020, .855], [-.095, .862], [-.165, .905], [-.235, .990]], [[-.020, .895], [-.080, .905], [-.145, .935], [-.235, .990]], .6); const E = new Edge(b, FLAT), R = E.run(lineOf([[-.030, .842], [-.018, .905]]), lineOf([[.030, .842], [.018, .905]]), 1, { us: TU, hs: [0, 2.4, 0], th: .012, s: [0, .1], gold: () => 1 }); for (const j of [0, 2]) E.long(R, j, 1); E.cross(R[0], .8); E.cross(R[1], .9); });
}
/** 弓臂：上下各一片刃尾，沿弓臂外缘向前伸；弓把前面各翘一枚小刃 */
const LIMB: Cut = { out: [[.066, .062], [.114, .130], [.132, .222], [.120, .330], [.088, .428], [.046, .505]], inn: [[.066, .062], [.072, .140], [.080, .222], [.068, .312], [.037, .392], [-.001, .450]], cut: [.028, .486], tout: [[.039, .517], [-.014, .588], [-.066, .655], [-.112, .728], [-.152, .815]], tinn: [[-.009, .461], [-.050, .528], [-.086, .598], [-.116, .672], [-.152, .815]], tcut: [.019, .497] };
function bow(b: ShellBuilder) {
  for (const q of [1, -1]) { const lay: Lay = (z, y, h) => [h, y * q, z - .04 + .082 * Math.sin(y * 3.7)]; piece(b, 'limb' + q, 0, () => { saber(b, lay, LIMB, { nb: 6, nt: 4, th: .022, rune: [2.3, 4.5, .12, .62], aura: [.030 / DAY, .030 / DAY], ext: .42 }); }); piece(b, 'fin' + q, .5, () => fin(b, lay, [[.116, .100], [.196, .118], [.242, .168], [.278, .278]], [[.110, .138], [.150, .154], [.184, .192], [.278, .278]])); }
}
const MAKE: Partial<Record<WeaponType, (b: ShellBuilder) => void>> = { sword, spear, scythe, bow };
export function buildLeafoxEdge(type: WeaponType): THREE.BufferGeometry | null {
  const f = MAKE[type]; if (!f) return null; const b = new ShellBuilder(); f(b); return b.build(['blade']);
}

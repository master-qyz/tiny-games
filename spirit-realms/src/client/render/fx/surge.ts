/**
 * 变身与骑乘的特效。变身：开场那一秒跟着动作的时间轴走(constants 的 RISE)，全用细长光晶、光弧、光浪与往上走的光丝，不遮满屏；期间每帧画脚下两圈光环与身侧几道流光，结束散成光点。
 * 骑乘：浮与飞拖两道尾迹，水面起浪花，踩地的扬尘。全部走现成的批次，不新增绘制调用；低画质省掉流光与尾迹。
 */
import type { Element } from '../../../shared/types';
import type { FxEvent } from '../../../shared/protocol';
import { getSpecies } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { RISE } from '../../../shared/constants';
import { BEATS, FLY, riseY, riseYaw } from '../models/human/rise';
import { beamOf } from '../models/gear/shells';
import { rideOf } from '../../../shared/ride';
import type { CEnt } from '../../state';
import type { HumanModel } from '../../contract';
import { S } from './atlas';
import { DT } from './decals';
import { FLASH, INWARD, MOTE } from './elems';
import { EC, SAND, STEAM, colOf, type Col } from './gl';
import type { Kit } from './kit';
import { WHITE } from './numbers';
import type { Rec } from './particles';
import { dome, hoop, hump } from './prims';
import { SH } from './batch';
import { RB, Trail } from './ribbon';
import * as THREE from 'three';
const { sin, cos, min, max, PI } = Math, TAU = PI * 2, R = Math.random;
const spEl = (sp?: string | null): Element => (sp && getSpecies(sp)?.element) || 'light', on = new Map<number, string>();
/** 变身用的光色：与灵甲往外发的光同一个来源 */
const lightOf = (sp?: string | null): Col => sp && getSpecies(sp) ? colOf(beamOf(sp)) : EC.light;
/** 金白：光弧的芯、炸开的光芒、光浪的前沿。只有一种本色，人站在草地上层次分不开 */
const GOLD = new THREE.Color('#ffbc57').multiplyScalar(1.35), GILT: Col = { ...colOf('#ffcf62'), m: GOLD, s: GOLD };
/** 一缕从脚下绕身而上的光：s 0..1 是带子上的位置 */
const wisp = (k: Kit, x: number, y: number, z: number, h: number, a0: number, u: number, r: number, w: number, c: THREE.Color, al: number) => { k.r.begin(RB.core, 0.9); for (let i = 0; i <= 11; i++) { const s = i / 11, q = u - s * 0.34, a = a0 + q * 5.2, H = max(0, q), g = sin(PI * s) * hump(u, 0.16, 0.34) * al; k.r.pt(x + sin(a) * r * (1 - H * 0.28), y + 0.08 + H * h, z + cos(a) * r * (1 - H * 0.28), w * (1 - s * 0.7), c.r, c.g, c.b, g); } k.r.end(a0); };

/** 一道两头尖的光：从 a 到 b，头在 b 那端 */
const dart = (k: Kit, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, c: THREE.Color, al: number, style: number) => { k.r.begin(style, 0.95); for (const [s, q, f] of [[0, 0, 0], [0.4, 0.55, 0.6], [0.78, 1, 1], [1, 0, 1]]) k.r.pt(ax + (bx - ax) * s, ay + (by - ay) * s, az + (bz - az) * s, w * q, c.r, c.g, c.b, al * f); k.r.end(w); };
/** 聚光的那一点：贴着胸口，跟着姿势走 */
const HEART = new THREE.Vector3();
/** 碎光晶：细长菱形。GEMS 随气流往上飘，SHARDS 触地迸开 */
const GEMS: Rec = { s: S.shard, n: 1, life: [0.4, 0.75], size: [0.09, 0.2], grow: 0.6, col: 's', add: 0.8, dir: 'up', v: [1.4, 3.2], r: 1, drag: 0.6, spin: 2.5 }, SHARDS: Rec = { s: S.shard, n: 16, life: [0.4, 0.8], size: [0.12, 0.28], grow: 0.4, col: 's', add: 0.8, v: [4.5, 10], dir: 'dome', drag: 2.6, g: 7, spin: 6, r: 0.4 }, PULL: Rec = { ...INWARD, s: S.streak, n: 1, life: [0.16, 0.26], size: [0.2, 0.4], rim: true, str: 0.12 }, THREAD: Rec = { s: S.streak, n: 1, life: [0.22, 0.42], size: [0.32, 0.62], grow: 0.5, col: 's', add: 0.9, dir: 'up', v: [5, 9.5], r: 1, rim: true, str: 0.16 };
/** 兵器尖扫过的那一圈：身体拧到哪儿画到哪儿，圈面朝镜头这边斜着，从身后看正好把人包住 */
const TIP = Math.atan2(-1.6, -0.5), SLANT = 0.62;
function sweep(k: Kit, x: number, y: number, z: number, rot: number, t: number, c: Col, al: number) {
  const t0 = RISE.leap + 0.015, t1 = min(t, RISE.open + 0.09); if (t < t0 + 0.01 || t > RISE.open + 0.26) return; const f = t > RISE.open + 0.05 ? 1 - (t - RISE.open - 0.05) / 0.21 : 1, sr = sin(rot), cr = cos(rot), st = sin(SLANT), ct = cos(SLANT), a1 = riseYaw(t1);
  const line = (r: number, w: number, col: THREE.Color, a: number, style: number, dy: number, len: number) => { k.r.begin(style, 0.9); const n = k.low ? 26 : 44; for (let i = 0; i <= n; i++) { const s = i / n, an = TIP + a1 - (1 - s) * min(len, a1 + 0.3), lx = sin(an) * r, lz = cos(an) * r, ly = lz * st, zz = lz * ct, e = s ** 0.8; k.r.pt(x + lx * cr + zz * sr, y + dy + ly, z - lx * sr + zz * cr, w * (0.12 + 0.88 * e) * sin(PI * min(1, s * 0.94 + 0.06)) ** 0.35, col.r, col.g, col.b, a * al * f * (0.15 + 0.85 * e)); } k.r.end(r); };
  line(1.5, 0.55, c.m, 0.54, RB.soft, 0, 6.4); line(1.5, 0.22, c.m, 0.72, RB.soft, 0, 6.4); line(1.5, 0.12, GOLD, 1, RB.core, 0, 6.4); if (k.low) return; line(1.72, 0.04, GOLD, 0.8, RB.core, 0.12, 4.6); line(1.3, 0.035, c.m, 0.7, RB.core, -0.14, 3.4);
}
/** 迸开的光晶：一片片细长菱形的光，翻着身飞出去再落下 */
function gems(k: Kit, x: number, y: number, z: number, n: number, c: Col, al: number) {
  n = Math.round(n * (k.low ? 0.5 : 1)); const lit = c.s.clone().lerp(WHITE, 0.6), d = Array.from({ length: n }, (_, i) => { const a = (i + R() * 0.6) / n * TAU, v = 2.6 + R() * 2.8; return { x: x + sin(a) * 0.6, y: y + R() * 0.3, z: z + cos(a) * 0.6, vx: sin(a) * v, vy: 3.2 + R() * 3.4, vz: cos(a) * v, s: 0.13 + R() * 0.17, a: R() * TAU, w: (R() - 0.5) * 16, t: R() * 0.9 }; });
  k.add(0.85, (dt, q) => { const f = al * min(1, q * 10) * min(1, (1 - q) * 3); for (const g of d) { g.vy -= 12 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += g.w * dt; const l = g.s, ux = sin(g.a) * sin(g.t) * l, uy = cos(g.a) * l, uz = sin(g.a) * cos(g.t) * l; for (const p of [0, 1]) { const col = p ? lit : c.m, m = p ? 1 : 1.5; k.r.begin(p ? RB.crisp : RB.soft, 0.9); k.r.pt(g.x - ux * m, g.y - uy * m, g.z - uz * m, 0, col.r, col.g, col.b, f); k.r.pt(g.x, g.y, g.z, l * (p ? 0.21 : 0.6), col.r, col.g, col.b, f * (p ? 1 : 0.6)); k.r.pt(g.x + ux * m, g.y + uy * m, g.z + uz * m, 0, col.r, col.g, col.b, f); k.r.end(p); } } });
}
/** 做着变身那套动作的人几时触地：此前脚下的光环先不画，收势之前也不套无敌的金罩 */
const upTill = new Map<number, number>();
export const inRise = (k: Kit, id: number) => k.time < (upTill.get(id) ?? -9) + RISE.end - RISE.land + 0.3;
/** 变身开场，与那套动作同一条时间轴：脚下起阵、光往胸口收 → 蹬地 → 兵器划一圈光弧 → 半空展开最亮，光丝光晶往上走 → 触地冲出光浪与碎晶。人的剪影始终露着，低画质减量、步骤不少 */
export function ult(k: Kit, e: Extract<FxEvent, { f: 'ult' }>) {
  const u = k.ent(e.src); if (!u || k.dist(u.x, u.y, u.z) > 120) return; const { x, y, z } = u, { me, foe } = k.side(e.src), h = k.height(e.src);
  if (!e.sp) { const c = lightOf(on.get(e.src)); on.delete(e.src); upTill.delete(e.src); k.p.fire({ ...MOTE, n: 18, v: [0.4, 1.6] }, x, y + h * 0.3, z, c, 0.9, 1.2); k.ring(x, y, z, 1.8, c, 0.5, 0.6); return; }
  on.set(e.src, e.sp); if (on.size > 60) on.delete(on.keys().next().value!); const el = spEl(e.sp), c = lightOf(e.sp), al = me || foe ? 1 : 0.65, at = e.at ?? 0, /** 光环光浪铺在哪个高度：水里铺在水面上 */ foot = (v: CEnt) => v.anim === 'swim' ? k.ground(v.x, v.z, v.y) : v.y, land = k.time + RISE.land - at, q = k.low ? 0.45 : 1, when = (s: number, f: (v: CEnt) => void) => { if (s >= at) k.after(s - at, () => { if (upTill.get(e.src) === land) f(k.ent(e.src) ?? u); }); }, per = (r: number, dt: number) => r * q * dt / Math.max(0.3, k.p.density);
  upTill.set(e.src, land); if (upTill.size > 60) upTill.delete(upTill.keys().next().value!);
  if (!at) k.mark(DT.rune, x, y, z, 1.75, c, 1.15, { a: al, p1: 1, foe, in: 0.05, out: 0.3 });
  k.add(RISE.land + 0.3 - at, (dt, _, E) => {
    if (upTill.get(e.src) !== land) { E.t = 9; return; } const v = k.ent(e.src) ?? u, t = E.t + at, Y = v.y + riseY(t, v.anim === 'swim'), sn = sin(v.rot), cs = cos(v.rot), y0 = foot(v);
    if (t < RISE.leap) { // 光粒与地上的两圈光往身子里收，聚成胸口一点
      const p = t / RISE.leap; k.p.fire(PULL, v.x, v.y + 0.75, v.z, c, 1.7, per(95, dt), al); for (let j = 0; j < 2; j++) { const s = (p * 1.5 + j * 0.5) % 1; hoop(k, v.x, y0 + 0.07, v.z, 2.1 * (1 - s) + 0.3, 0.05, c, al * 0.75 * sin(PI * s) * min(1, p * 5), 0, 0, RB.core, 0.85, k.low ? 18 : 30); }
      const g = max(0, (t - 0.08) / (RISE.leap - 0.08)), m = k.ctx.ents?.model(e.src), A = m && 'anchors' in m ? (m as HumanModel).anchors.chest.localToWorld(HEART.set(0, 0.08, 0.17)) : HEART.set(v.x + sn * 0.3, v.y + 1.1 - 0.42 * g, v.z + cs * 0.3), X = A.x, yy = A.y, Z = A.z; k.g.draw(S.glow, X, yy, Z, 0.4 + 0.7 * g * g, c.m, al * 0.5 * g); k.g.draw(S.glow, X, yy, Z, 0.24 + 0.3 * g, c.s, al * min(1, g * 1.6)); k.g.draw(S.star4, X, yy, Z, 0.4 + 0.9 * g * g, GOLD, al * min(1, g * 1.5), 1, t * 5); if (t > RISE.coil) k.p.fire(THREAD, v.x, y0 + 0.1, v.z, c, 0.95, per(46, dt), al * 0.8);
    }
    sweep(k, v.x, Y + 0.98, v.z, v.rot, t, c, al);
    if (t > RISE.leap && t < RISE.drop) { k.p.fire(THREAD, v.x, y0 + 0.1, v.z, c, 1.05, per(t > RISE.open ? 62 : 40, dt), al); k.p.fire(GEMS, v.x, y0 + 0.2, v.z, c, 1.25, per(34, dt), al); }
    if (t > RISE.open && t < RISE.drop + 0.06) { // 展开：身后一团亮，几道光丝从脚下直上去
      const s = (t - RISE.open) / (RISE.drop + 0.06 - RISE.open), g = max(0, sin(PI * min(1, s * 1.05))) ** 0.6, dx = v.x - k.cam.x, dz = v.z - k.cam.z, L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L, X = v.x + fx * 0.6, Z = v.z + fz * 0.6; const q = max(0, 1 - max(0, t - RISE.open - 0.1) / 0.16) * min(1, (t - RISE.open) / 0.07); /* 光芒只在张开那一下炸出去，随即收掉，悬停时背后是干净的 */ k.g.draw(S.glow, X, Y + 1.2, Z, 1.9, c.m, al * 0.16 * g); if (q > 0) for (let j = 0, n = k.low ? 7 : 14; j < n; j++) { const a = (j + 0.35 * sin(j * 5.1)) / n * TAU + t * 0.5, r0 = 0.45, r1 = (1.5 + 0.75 * sin(j * 2.9) ** 2) * (0.5 + 0.6 * min(1, s * 4)), ca = cos(a), sa = sin(a), u0 = r0 + (r1 - r0) * (1 - q) * 0.7; dart(k, X - fz * ca * r1, Y + 1.2 + sa * r1, Z + fx * ca * r1, X - fz * ca * u0, Y + 1.2 + sa * u0, Z + fx * ca * u0, 0.1, j % 2 ? GOLD : c.s, al * q, RB.soft); }   // 人身后四射的光芒，前面的身子挡着，剪影更清楚
      // 每一拍甲片从身外飞来扣上，拖着一段光尾
      if (!k.low || me) for (let b = 0; b < 4; b++) { const u = (t - BEATS[b]) / FLY; if (u <= 0 || u >= 1.25) continue; const h = [0.3, 0.95, 1.3, 1.45][b], e = 1 - (1 - min(1, u)) ** 2, n = k.low ? 3 : 5; for (let j = 0; j < n; j++) { const a = (j + 0.5 * (b % 2)) / n * TAU + v.rot, r1 = 0.24 + 0.55 * (1 - e), r0 = r1 + 0.42 * (1 - e) + 0.05, dy = (j % 2 ? 0.12 : -0.1) + 0.2 * (1 - e); dart(k, v.x + sin(a) * r0, Y + h + dy * 1.6, v.z + cos(a) * r0, v.x + sin(a) * r1, Y + h + dy, v.z + cos(a) * r1, 0.05, c.s, al * min(1, u * 5) * min(1, (1.25 - u) * 5), RB.core); } }
      for (let j = 0, n = k.low ? 3 : 5; j < n; j++) { const a = j / n * TAU + 0.5, r = 0.95 + 0.3 * sin(j * 2.3), len = 1.3 + 0.9 * sin(j * 1.7 + 1) ** 2, b = y0 + 0.1 + 2.1 * s * (0.8 + 0.3 * (j % 3)); k.r.line(v.x + sin(a) * r, b, v.z + cos(a) * r, v.x + sin(a) * r * 0.94, b + len, v.z + cos(a) * r * 0.94, 0.032, 0.012, c.s, 0, RB.core, 0.9, 5, al * 0.6 * g); }
    }
    if (t > RISE.drop && t < RISE.land) for (let j = 0; j < (k.low ? 2 : 5); j++) { const a = j * 1.26 + 0.4; k.r.line(v.x + sin(a) * 0.5, Y + 0.5, v.z + cos(a) * 0.5, v.x + sin(a) * 0.6, Y + 2.1 + 0.4 * (j % 2), v.z + cos(a) * 0.6, 0.05, 0.01, c.s, al * 0.8, RB.core, 0.9, 3, 0); }   // 砸下来拖着的光丝
  });
  when(RISE.leap + 0.03, v => { k.ring(v.x, v.y, v.z, 1.7, c, 0.32, al * 0.9, foe); k.p.fire({ ...THREAD, n: 12 }, v.x, v.y + 0.1, v.z, c, 0.9, q, al); });
  when(RISE.open + 0.07, v => { const Y = v.y + riseY(RISE.open + 0.07, v.anim === 'swim') + 1.15; k.p.fire({ ...FLASH, size: [1.1, 1.1], life: [0.08, 0.08] }, v.x, Y, v.z, c, 1, 1, al * 0.35); });
  when(RISE.land, v => { const g = k.floor(v.x, v.y, v.z), y0 = foot(v), low = v.y - g > 0.7; if (low) { k.p.fire({ ...FLASH, size: [1.6, 1.6] }, v.x, v.y + 0.9, v.z, c, 1, 1, al * 0.8); k.p.fire(SHARDS, v.x, v.y + 0.8, v.z, c, 0.8, q, al); return; }
    k.ring(v.x, y0, v.z, 4.2, c, 0.5, al * 0.56, foe); if (!k.low) { k.ring(v.x, y0, v.z, 2.7, c, 0.42, al * 0.48, 0, 0.06); k.mark(DT.glow, v.x, y0, v.z, 1.9, c, 0.15, { a: al * 0.2, in: 0.01 }); } k.mark(DT.crack, v.x, y0, v.z, 1.45, c, 1.1, { a: al * 0.8, p1: 0.9, grow: true, in: 0.02 });
    dome(k, v.x, y0, v.z, 3.3, c, 0.34, al * 0.26, 0, SH.shock, false, 0.3); k.add(0.34, (_, s) => { const r = 0.6 + 3.1 * (1 - (1 - s) ** 2.4); hoop(k, v.x, y0 + 0.16, v.z, r - 0.09, 0.2 * (1 - s) + 0.03, c, al * 0.7 * (1 - s) ** 1.2, 0, 0, RB.soft, 0.85, k.low ? 24 : 40); hoop(k, v.x, y0 + 0.17, v.z, r, 0.15 * (1 - s) + 0.03, GILT, al * (1 - s) ** 1.1, 0, 0, RB.core, 0.85, k.low ? 24 : 40); });   // 光浪：前沿一道金白，后头拖着本色
    gems(k, v.x, y0 + 0.2, v.z, 15, c, al); k.p.fire(SHARDS, v.x, y0 + 0.2, v.z, c, 0.9, q, al); if (me) k.shake(0.5, v.x, v.z, 14); if (!me) k.text('变身', v.x, v.y + h + 0.9, v.z, { size: 0.055, clear: true, color: new THREE.Color(ELEMENT_INFO[el].color).lerp(WHITE, 0.5), life: 1, rise: 0.06, pop: 1.6 }); });
}

const EMBER: Rec = { ...MOTE, n: 1, size: [0.05, 0.11], h: 0.3 };
/** 变身期间每帧一次：脚下两圈光环、身侧几道流光、零星上浮的光点 */
export function drawSurge(k: Kit, e: CEnt, h: number, dt: number) {
  const D = k.dist(e.x, e.y, e.z), { me, foe } = k.side(e.id); if (D > 70 || k.time < (upTill.get(e.id) ?? 0)) return; const c = lightOf(e.v.ult), al = me ? 0.9 : foe ? 0.85 : 0.5, t = k.time + e.id * 1.7, y = e.y + 0.07, near = D < 34, p = 0.86 + 0.14 * sin(t * 3.2);
  hoop(k, e.x, y, e.z, 0.72, 0.035, c, al * 0.4 * p, 0, 0, RB.core, 0.85, near ? 24 : 12); if (!near) return; hoop(k, e.x, y, e.z, 0.95, 0.085, c, al * 0.25, 0, t * 0.9, RB.streak, 0.85, 24);
  if (!k.low) for (let j = 0, n = me ? 3 : 2; j < n; j++) { const u = (t * 0.42 + j / n) % 1.3; wisp(k, e.x, e.y, e.z, h * 1.02, j * TAU / n + t * 0.6, u, 0.68, 0.03, j % 2 ? c.s : c.m, al * 0.5); }
  if (R() < dt * (k.low ? 2 : 7)) k.p.fire(EMBER, e.x, e.y + 0.2, e.z, c, 0.62, 1 / k.p.density, al);
}

interface Wake { a: Trail; b: Trail; at: number }
const wakes = new Map<number, Wake>();
const PUFF: Rec = { s: S.smoke, n: 1, life: [0.45, 0.85], size: [0.4, 0.7], grow: 2.1, col: 's', a: 0.34, v: [0.4, 1.3], dir: 'ring', up: [0.3, 0.9], drag: 2.2, r: 0.5, spin: 0.8 }, SPRAY: Rec = { s: S.drop, n: 2, life: [0.35, 0.6], size: [0.12, 0.24], col: 's', add: 0.4, v: [1.2, 2.6], dir: 'dome', up: [1, 2.4], g: 8, r: 0.5, str: 0.05 }, GLINT: Rec = { ...MOTE, n: 1, v: [0, 0.4], r: 0.7 };
/** 骑乘时每帧一次。r 是坐骑的半径，尾迹从身后两侧起 */
export function drawRide(k: Kit, e: CEnt, r: number, dt: number) {
  const D = k.dist(e.x, e.y, e.z); if (D > 60) return; const d = rideOf(e.v.ride!), c = EC[spEl(e.v.ride)], me = k.side(e.id).me, al = me ? 0.75 : 0.45, sn = sin(e.rot), cs = cos(e.rot), w = min(1.1, r * 0.75), T = k.ctx.store.info?.terrain, wet = !!T && T.water !== null && T.height(e.x, e.z) < T.water && e.y < T.water + 0.7, fast = e.speed > 3.2;
  if ((d.gait === 'fly' || d.gait === 'float') && !k.low && D < 38) {
    let q = wakes.get(e.id); if (!q || k.time - q.at > 0.5) { if (q) { q.a.reset(); q.b.reset(); } else wakes.set(e.id, q = { a: k.trail(), b: k.trail(), at: 0 }); } q.at = k.time; if (wakes.size > 24) for (const [i, x] of wakes) if (k.time - x.at > 2) { k.free(x.a); k.free(x.b); wakes.delete(i); }
    const y = e.y + 0.55 + sin(k.time * 5) * 0.06, bx = e.x - sn * r * 0.6, bz = e.z - cs * r * 0.6; q.a.push(bx + cs * w, y, bz - sn * w, dt, 0.55); q.b.push(bx - cs * w, y, bz + sn * w, dt, 0.55); const a = al * min(1, max(0, e.speed - 2) / 5); if (a > 0.02) for (const x of [q.a, q.b]) x.draw(k.r, 0.075, c.m, a, RB.core, 0.85, 0.55);
    if (fast && R() < dt * 9) k.p.fire(GLINT, bx, e.y + 0.4, bz, c, w, 1 / k.p.density, al);
  }
  if (!fast) return; if (wet) { if (R() < dt * (k.low ? 8 : 20)) k.p.fire(SPRAY, e.x - sn * r * 0.4, T!.water! + 0.05, e.z - cs * r * 0.4, STEAM, w, 1, al); } else if (!d.hover && e.anim !== 'jump' && e.anim !== 'fall' && e.anim !== 'glide' && R() < dt * (k.low ? 5 : 11) * (d.gait === 'heavy' ? 1.5 : 1)) k.p.fire(PUFF, e.x - sn * r * 0.55, e.y + 0.08, e.z - cs * r * 0.55, SAND, w, 1 / k.p.density, al);
}
export const resetSurge = () => { on.clear(); upTill.clear(); wakes.clear(); };

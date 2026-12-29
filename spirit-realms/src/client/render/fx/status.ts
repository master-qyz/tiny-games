/** 单位持续状态与附着元素的常驻表现（立即模式：每帧调用 drawStatus 即可，不创建对象、无需释放 GPU 资源）。 */
import { drawUltMark } from './ult-style';
import { inRise } from './surge';
import type { StatusId } from '../../../shared/types';
import type { EntView } from '../../../shared/protocol';
import { S, type Spr } from './atlas';
import { aimDir, aimFace, aimUp, SH } from './batch';
import { EL } from './elems';
import { DREAM, EC, GOLD, GREY, HEAL, INK, PINK, RED, STEAM, STEEL, type Col } from './gl';
import type { Kit } from './kit';
import type { Rec } from './particles';
import { hoop } from './prims';
import { RB } from './ribbon';
const { sin, cos, min, max, PI } = Math, TAU = PI * 2, R = Math.random;
interface C { k: Kit; x: number; y: number; z: number; h: number; r: number; n: number; t: number; dt: number; q: number; id: number; rot: number }
type Fn = (c: C) => void;
/** 以每秒 rate 个的概率喷射一个粒子 */
const em = (c: C, rate: number, rec: Rec, col: Col, yk = 0.1, k = c.r) => { if (R() < c.dt * rate * c.q * 1.35) c.k.p.fire(rec, c.x, c.y + c.h * yk, c.z, col, k, 1 / rec.n / c.k.p.density); };
const one = (s: Spr | Spr[], life: [number, number], size: [number, number], o: Partial<Rec>): Rec => ({ s, n: 1, life, size: [size[0] * 1.5, size[1] * 1.5], ...o });
const FLAME = one(S.flame, [0.4, 0.75], [0.32, 0.6], { grow: 0.2, add: 0.75, dir: 'up', v: [0.8, 1.7], h: 1.1, r: 0.8, rot: 0, spin: 0.6 }), EMB = one(S.dot, [0.6, 1.1], [0.05, 0.09], { col: 's', add: 1, dir: 'up', v: [1.2, 2.4], h: 1.2 }), POIS = one(S.bubble, [0.7, 1.2], [0.12, 0.26], { grow: 1.3, col: 's', add: 0.25, dir: 'up', v: [0.4, 0.9], h: 1.1, rot: 0 }), BLOOD = one(S.drop, [0.5, 0.8], [0.12, 0.2], { add: 0, col: 'm', v: [0.3, 0.9], dir: 'ball', g: 8, str: 0.05, r: 0.5, h: 0.9 });
const FROST = one(S.snow, [0.8, 1.4], [0.12, 0.22], { col: 's', add: 0.6, dir: 'up', v: [-0.5, 0.1], h: 1.4, spin: 1.5 }), FOOT = one(S.foot, [0.7, 1], [0.22, 0.32], { col: 's', add: 0.5, a: 0.8, dir: 'up', v: [0.02, 0.1], h: 0.1, rot: 0 }), ZZZ = one(S.zzz, [1.3, 1.9], [0.26, 0.5], { grow: 1.5, col: 's', add: 0.5, dir: 'up', v: [0.45, 0.75], r: 0.25, rot: 0 }), BLOT = one(S.blot, [0.5, 0.9], [0.28, 0.48], { col: 'd', a: 0.85, dir: 'up', v: [-0.2, 0.2], r: 0.45, h: 0.2 }), HEART = one(S.heart, [0.8, 1.3], [0.16, 0.3], { col: 'x', add: 0.3, dir: 'up', v: [0.5, 1], r: 0.6, h: 0.4, rot: 0 });
const STREAK = one(S.streak, [0.3, 0.5], [0.3, 0.5], { col: 's', add: 0.75, dir: 'swirl', r: 0.9, om: 6, up: [0.2, 1], h: 1.1, str: 0.12 }), GREEN = one(S.plus, [0.8, 1.3], [0.14, 0.24], { add: 0.6, dir: 'up', v: [0.5, 1.2], h: 0.8, rot: 0 }), RISE = one(S.streak, [0.35, 0.6], [0.22, 0.42], { col: 'm', add: 0.85, dir: 'up', v: [1.4, 2.8], h: 0.7, str: 0.16 }), STARY = one(S.star4, [0.5, 0.9], [0.2, 0.36], { col: 's', add: 1, dir: 'up', v: [0.1, 0.5], h: 1.2, spin: 2 }), FEATH = one(S.feather, [1, 1.7], [0.18, 0.3], { col: 'x', add: 0.5, dir: 'swirl', r: 0.7, om: 1.2, up: [-0.5, 0.2], h: 1.3, spin: 1 }), CRUMB = one(S.chip, [0.5, 0.8], [0.09, 0.16], { col: 'm', dir: 'up', v: [0.2, 0.8], g: 6, h: 1, spin: 6 }), GSMK = one(S.smoke, [0.8, 1.3], [0.4, 0.7], { col: 'm', a: 0.3, dir: 'up', v: [0.2, 0.6], h: 0.8, spin: 0.5 }), FLUFF = one(S.flower, [0.8, 1.3], [0.14, 0.24], { col: 'x', add: 0.4, dir: 'up', v: [0.3, 0.7], h: 1, spin: 1.5 });
/** 头顶图标：带轻微浮动 */
const icon = (c: C, s: Spr, col: Col, a = 1, size = 0.42, dy = 0.5, add = 0.35) => c.k.g.draw(s, c.x, c.y + c.h + dy + sin(c.t * 3) * 0.04, c.z, size, col.s, a, add);
const shell = (c: C, style: number, col: Col, a: number, s = 1.12) => { const r = max(c.r * 1.5, c.h * 0.42) * s, v = c.h * 0.6 * s; aimUp(c.t * 0.3 + c.id); c.k.s.draw('sph', style, c.x, c.y + c.h * 0.5, c.z, r, v, r, col, a, 0, c.id % 17); };
export const ST: Partial<Record<StatusId, Fn>> = {
  ultmark: c => drawUltMark(c.k, c.id, c.x, c.y + c.h, c.z, c.n),
  burn: c => { em(c, 13 + c.n * 3, FLAME, EC.fire); em(c, 7, EMB, EC.fire); c.k.g.draw(S.glow, c.x, c.y + c.h * 0.4, c.z, c.h * 1.5, EC.fire.m, 0.16 + 0.05 * sin(c.t * 13)); },
  poison: c => { em(c, 6 + c.n, POIS, EC.wood); em(c, 2.5, { ...GSMK }, EC.wood); },
  bleed: c => em(c, 5 + c.n * 1.5, BLOOD, RED, 0.45),
  shock: c => { if (R() < c.dt * 7 * c.q) { const a = R() * TAU, b = a + 1.5 + R() * 2, y0 = R() * c.h, y1 = R() * c.h, sd = R() * 99, { x, y, z, r } = c; c.k.add(0.11, (_, q) => c.k.r.bolt(x + sin(a) * r, y + y0, z + cos(a) * r, x + sin(b) * r, y + y1, z + cos(b) * r, 0.26, 0.05, EC.thunder, 1 - q, sd, 0)); } },
  slow: c => { em(c, 4, FOOT, EC.ice, 0.02); hoop(c.k, c.x, c.y + 0.1, c.z, c.r * 1.25, 0.05, EC.ice, 0.4, 0, -c.t, RB.streak); },
  root: c => { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + c.id, g = min(1, 1); aimUp(a + PI, 0.35 + sin(c.t * 2 + i) * 0.05); c.k.m.draw('xthorn', c.x + sin(a) * c.r * 1.15, c.y - 0.05, c.z + cos(a) * c.r * 1.15, max(0.5, c.h * 0.42) * g, EC.wood, 1, 0.12, 0, 0, 0, i); } },
  stun: c => { const y = c.y + c.h + 0.22, r = max(0.32, c.r * 0.75); for (let i = 0; i < 3; i++) { const a = c.t * 4 + i / 3 * TAU; c.k.g.draw(S.star5, c.x + sin(a) * r, y + sin(a * 2) * 0.05, c.z + cos(a) * r, 0.3, GOLD.m, 1, 0.35, c.t * 3); } hoop(c.k, c.x, y, c.z, r, 0.03, GOLD, 0.55, 0, 0, RB.streak, 0.8, 18); },
  frozen: c => { const s = max(c.r * 2.5, 0.95), hh = c.h * 1.06; aimUp(c.id); c.k.m.draw('xblock', c.x, c.y - 0.04, c.z, s, EC.ice, 0.5, 0.3, 0, 0, 0, c.id % 9, hh); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.6 + c.id; aimUp(a, 0.45); c.k.m.draw('xspike', c.x + sin(a) * s * 0.55, c.y - 0.05, c.z + cos(a) * s * 0.55, s * 0.42, EC.ice, 0.95, 0.35, 0, 0, 0, i); } em(c, 4, FROST, EC.ice, 0.4, c.r * 1.4); },
  sleep: c => em(c, 1.6, ZZZ, DREAM, 1.02, 1), blind: c => { em(c, 6, BLOT, INK, 0.85, max(0.5, c.r)); icon(c, S.eye, INK, 0.8, 0.36, 0.42, 0); },
  fear: c => { icon(c, S.bang, DREAM, 0.6 + 0.4 * sin(c.t * 10), 0.46); em(c, 4, GSMK, EC.shadow, 0.2); }, charm: c => em(c, 3.5, HEART, PINK, 0.75, max(0.5, c.r)),
  float: c => { const r = max(c.r * 1.35, c.h * 0.62); aimUp(c.t * 0.4); const w = 1 + sin(c.t * 2.6) * 0.03; c.k.s.draw('sph', SH.bubble, c.x, c.y + c.h * 0.5, c.z, r * w, r / w, r * w, EC.water, 1, 0, c.id % 11); em(c, 2, POIS, EC.water, 0.2, c.r * 1.4); },
  mark: c => { const s = 0.72 + 0.06 * sin(c.t * 7); c.k.g.draw(S.ring, c.x, c.y + c.h * 0.6, c.z, s, RED.m, 0.9, 0.5); c.k.g.draw(S.cross, c.x, c.y + c.h * 0.6, c.z, s * 0.55, RED.s, 0.7, 0.6, c.t * 1.5); },
  armorBreak: c => { em(c, 3, CRUMB, STEEL, 0.5); if (c.k.low) return; for (let i = 0; i < 3; i++) { const a = c.t * 0.9 + i / 3 * TAU; aimDir(cos(a), sin(c.t + i), -sin(a), c.t + i); c.k.m.draw('xpane', c.x + sin(a) * c.r * 1.4, c.y + c.h * (0.45 + 0.1 * i), c.z + cos(a) * c.r * 1.4, 0.24, STEEL, 0.9, 0.2); } },
  weaken: c => { em(c, 4, GSMK, GREY, 0.3); em(c, 3, one(S.arrowUp, [0.7, 1], [0.18, 0.26], { col: 'm', a: 0.8, dir: 'up', v: [-0.9, -0.5], h: 1, rot: PI }), GREY, 0.5); }, silence: c => { const s = 0.4; aimUp(Math.atan2(c.k.cam.x - c.x, c.k.cam.z - c.z)); c.k.m.draw('xcharm', c.x, c.y + c.h + 0.42, c.z, s, GOLD, 1, 0.25); c.k.g.draw(S.cross, c.x, c.y + c.h + 0.42, c.z, 0.4, RED.m, 0.9, 0.1); },
  haste: c => em(c, 9, STREAK, EC.wind), regen: c => em(c, 3.5, GREEN, HEAL), might: c => em(c, 8, RISE, RED), fortify: c => { const n = c.k.low ? 3 : 5; for (let i = 0; i < n; i++) { const a = c.t * 0.7 + i / n * TAU, r = c.r * 1.45; aimUp(a, 0.1); c.k.m.draw('rock', c.x + sin(a) * r, c.y + c.h * 0.35 + sin(c.t * 1.6 + i * 2) * 0.12, c.z + cos(a) * r, 0.24, EC.rock, 1, 0.12, 0, 0, 0, i); } },
  focus: c => { hoop(c.k, c.x, c.y + c.h * 0.92, c.z, max(0.3, c.r * 0.7), 0.03, EC.water, 0.65, 0.15, c.t); em(c, 2, STARY, EC.water, 0.6); }, stealth: c => em(c, 3.5, GSMK, EC.shadow, 0.05), lucky: c => em(c, 4, STARY, GOLD),
  warm: c => em(c, 2.5, EMB, EC.fire), cool: c => em(c, 2.5, FROST, EC.ice), feather: c => em(c, 3.5, FEATH, STEEL, 0.3),
  invuln: c => shell(c, SH.hex, GOLD, 0.75), reflect: c => { shell(c, SH.mirror, STEAM, 0.75); }, overclock: c => { for (let i = 0; i < 2; i++) { const a = c.t * 3 + i * PI; aimDir(sin(a), 0, cos(a), PI / 2, c.t * 7); c.k.m.draw('gear', c.x + sin(a) * c.r * 1.5, c.y + c.h * (0.4 + i * 0.3), c.z + cos(a) * c.r * 1.5, 0.34, GOLD, 1, 0.45); } em(c, 5, STREAK, GOLD); },
  rebirth: c => { em(c, 6, { ...FEATH, up: [0.4, 1.2] }, EC.fire, 0.05); em(c, 5, FLAME, EC.fire, 0.05); for (const s of [-1, 1]) { const f = sin(c.t * 2.4) * 0.16; c.k.r.begin(RB.streak, 0.8); for (let i = 0; i <= 8; i++) { const u = i / 8, w = c.rot + PI + s * (0.75 + f) , d = u * c.h * 0.85; c.k.r.pt(c.x + sin(w) * d, c.y + c.h * (0.62 + 0.55 * sin(u * 2.2 + f)), c.z + cos(w) * d, 0.3 * (1 - u * 0.75), EC.fire.m.r, EC.fire.m.g, EC.fire.m.b, 0.75 * (1 - u * 0.4)); } c.k.r.end(s); } },
  farsight: c => icon(c, S.eye, GOLD, 0.85, 0.38), timestop: c => { shell(c, SH.grey, GREY, 0.9); aimFace(Math.atan2(c.k.cam.x - c.x, c.k.cam.z - c.z)); c.k.m.draw('clock', c.x, c.y + c.h + 0.5, c.z, 0.55, STEEL, 0.9, 0.5); },
};
/** 对一个单位绘制其全部状态；root 位置/朝向由调用者给出 */
export function drawStatus(k: Kit, x: number, y: number, z: number, h: number, r: number, v: EntView, dt: number) {
  const D = k.dist(x, y, z); if (D > 55) return; const c = X; c.k = k; c.x = x; c.y = y; c.z = z; c.h = h; c.r = max(0.35, min(r, 2.6)); c.t = k.time + (v.id % 50) * 0.37; c.dt = dt; c.q = (D > 28 ? 0.45 : 1) * (k.low ? 0.55 : 1) * min(1.8, 0.7 + c.r * 0.5); c.id = v.id; c.rot = v.rot ?? 0;
  if (v.st) { let n = 0; for (let i = 0; i < v.st.length; i++) { const s = v.st[i]; const f = ST[s[0]]; if (!f || s[0] === 'invuln' && inRise(k, v.id) || ++n > 7) continue; c.n = s[1] || 1; f(c); } }
  // 护盾：六角能量壳；受击变薄
  if (v.shield && v.shield > 0 && !(v.st && v.st.some(s => s[0] === 'invuln'))) shell(c, SH.hex, v.el ? EC[v.el] : GOLD, min(0.8, 0.35 + v.shield / max(1, v.maxHp ?? 100) * 0.9), 1.04);
  // 附着元素：小图标绕胸环行，离散小粒子点缀
  if (v.au?.length) { const n = v.au.length, rr = c.r * 1.25 + 0.18; for (let i = 0; i < n; i++) { const e = v.au[i], a = c.t * 1.7 + i / n * TAU, px = x + sin(a) * rr, pz = z + cos(a) * rr, py = y + h * 0.62 + sin(c.t * 2.3 + i) * 0.07, E = EL[e]; k.g.draw(S.dot, px, py, pz, 0.46, INK.d, 0.75, 0); k.g.draw(S.glow, px, py, pz, 0.85, EC[e].m, 0.55); k.g.draw((S.elFire + E.i) as Spr, px, py, pz, 0.34, EC[e].s, 1, 0.2); if (R() < dt * 2.2 * c.q) k.fire(E.trail, x + (R() - 0.5) * c.r * 1.6, y + R() * h, z + (R() - 0.5) * c.r * 1.6, EC[e], 0.8, 1.4); } }
}
const X = {} as C;

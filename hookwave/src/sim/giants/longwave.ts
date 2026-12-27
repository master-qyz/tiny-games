// Longwave：Voltage Bay 里那些数不清的桥，是同一条鱼。它把自己打成了结，替岛拦着风暴，自己不敢松。
// 一段「过桥」：身子在浪里拱成一座座桥，船被拖着从桥洞里一个个穿过去；
// 二段「解结」：左边那圈压着右边的，先松左边；连雷顺着银鳞跑，亮了就停手；
// 三段「活扣」：风暴眼里只剩一个圈，轻轻的。收尾放手，最后一个扣自己开了，千米长的身子从头顶跃过去。
import { t as tr } from '../../i18n';
import { clamp, lerp, TAU, wrapPi } from '../../core/math';
import { Course, ease, fwd, giantFight, headingTo, right, type Deal, type Gate, type Giant, type P3 } from './kit';

export const YINGLONG = {
  len: 1050, /** 身高、身厚（米），带鱼是扁的 */ tall: 21, thick: 6.5,
  /** 桥：沿航路每 gap 米一座，拱高 h，半跨 w（水面处约 0.7w） */ gap: 74, h: 52, w: 46, /** 航路是个大圈 */ ring: 262, /** 全身占几座桥 */ span: 4.6, gates: 12, /** 桥洞可通行半宽 */ hole: 19,
} as const;
type D = Record<string, number>;
const Y = YINGLONG;
/** 航路第 a 座桥处的圆心角 */
const turn = (d: D, a: number) => d.ra! + (d.rs! * a * Y.gap) / Y.ring;
/** 航路上第 a 座桥（可取小数）的位置与航向 */
export function yinglongTrack(d: D, a: number, out: P3): number { const t = turn(d, a), s = d.rs!; out.x = d.rx! + Math.sin(t) * Y.ring; out.z = d.rz! + Math.cos(t) * Y.ring; out.y = 0; return wrapPi(t + (s > 0 ? -Math.PI / 2 : Math.PI / 2)); }
/** 结里留给脖子的那一截 */
const NECK = 0.13;
const A: P3 = { x: 0, y: 0, z: 0 };
const knot = (d: D, u: number, o: P3) => { // 结是立起来的：左右两个大圈竖在浪上，中间压着；头从水里另探出来看你。松开哪边，哪边的圈就垮进海里
  if (u < NECK) { const q = 1 - u / NECK; o.x = lerp(25, 2, q); o.y = -45 + 101 * Math.sin(Math.min(q * 1.62, 1.75)); o.z = 12 + 50 * Math.pow(q, 1.3); return; }
  const t = Math.PI + 0.2 + ((u - NECK) / (1 - NECK)) * (TAU - 0.4), l1 = d.k1 ?? 0, l2 = d.k2 ?? 0, x = Math.sin(t) + 2 * Math.sin(2 * t), v = Math.cos(t) - 2 * Math.cos(2 * t), k = clamp(l1 * clamp(-x / 1.5) + l2 * clamp(x / 1.5)), y = 41 + 30 * v; o.x = x * 44 * (1 + 0.3 * k); o.z = -Math.sin(3 * t) * 22 + 26 * k; o.y = y > 0 ? y * (1 - 0.86 * ease(k)) : y; };
const noose = (d: D, u: number, o: P3) => { // 活扣：一个圈把船围在中间，头尾在前面交叉着翘起来
  const s = 1 + 0.35 * (d.k3 ?? 0), a = (u - 0.5) * TAU * 1.16, R = (84 + 28 * Math.abs(u - 0.5)) * s, e = clamp(Math.abs(u - 0.5) * 2 - 0.72) / 0.28; o.x = Math.sin(a) * R; o.z = Math.cos(a) * R; o.y = 7 + 11 * Math.sin(a * 3 + 0.6) + (u < 0.5 ? 92 : 44) * e * e; };
const leap = (d: D, u: number, o: P3) => { // 松开：整条身子从船头顶上跃过去
  const q = (d.leap ?? 0) * 1.5 - 0.25 + (0.5 - u) * 0.95, x = (q - 0.5) * 760; o.x = x; o.z = -46 + 30 * Math.sin(u * 5); o.y = 168 - (x / 380) ** 2 * 205; };
/** 身体中线：u 0 头 .. 1 尾，世界坐标。mix：0 过桥 1 结 2 活扣 3 跃起，小数为变形途中。画面与模拟共用 */
export function yinglongSpine(d: D, u: number, out: P3): P3 {
  const m = d.mix ?? 0, i = Math.floor(clamp(m, 0, 2.999)), k = ease(m - i); shape(d, i, u, out); if (k > 1e-4) { const x = out.x, y = out.y, z = out.z; shape(d, i + 1, u, out); out.x = lerp(x, out.x, k); out.y = lerp(y, out.y, k) + Math.sin(k * Math.PI) * -10; out.z = lerp(z, out.z, k); } return out;
}
function shape(d: D, i: number, u: number, o: P3) {
  if (i === 0) { const a = d.adv! - u * Y.span, th = a * Math.PI, yaw = yinglongTrack(d, a, A), [rx, rz] = right(yaw), s = Math.sin(th) * Y.w * (1 - 0.35 * clamp((0.14 - u) / 0.14)), up = Math.cos(2 * th); o.x = A.x + rx * s; o.z = A.z + rz * s; o.y = up > 0 ? Y.h * Math.pow(up, 0.62) : 26 * up; return; }
  if (i === 1) knot(d, u, o); else if (i === 2) noose(d, u, o); else leap(d, u, o); const c = Math.cos(d.byaw!), s = Math.sin(d.byaw!), x = o.x, z = o.z; o.x = d.bx! + x * c + z * s; o.z = d.bz! - x * s + z * c;
}
const P: P3 = { x: 0, y: 0, z: 0 }, Q: P3 = { x: 0, y: 0, z: 0 };
const p1: Deal[] = [{ id: 'stormshock', w: 1.2 }, { id: 'wavewall', w: 0.8, cd: 16 }, { id: 'serpentine', w: 0.8, cd: 12 }];
const knots: Deal[] = [{ id: 'serpentine', w: 2.2 }, { id: 'wrap', w: 1.6, p: { n: 5, gap: 0.85 } }, { id: 'stormshock', w: 1.4 }, { id: 'twist', w: 1, cd: 12 }, { id: 'wavewall', w: 0.6, cd: 20 }];
const eye: Deal[] = [{ id: 'song', w: 2, p: { targets: 1, hold: 1.5, tol: 0.1 } }, { id: 'stormshock', w: 1.4, p: { pulses: 4, gap: 0.55, dur1: 0.7, dur: 5 } }, { id: 'vortex', w: 1, cd: 18 }, { id: 'serpentine', w: 1 }];
const lanes = new WeakMap<Giant, Course>();
/** 第 a 座桥的门；身子在桥位上是横着跨过去的 */
function gate(d: D, a: number): Gate { const yaw = yinglongTrack(d, a, A); return { x: A.x, z: A.z, yaw, r: Y.hole }; }
/** 闪电落在哪；连雷亮的时候沿着身子跑 */
function thunder(g: Giant, dt: number) { const d = g.d, m = g.move; d.charge = Math.max(0, d.charge! - dt * 1.8); if (m && m.tech === 'still' && m.phase === 'act' && m.beats) { for (let i = 0; i < m.beats.length; i++) if (m.t >= m.beats[i]!.at && i >= d.bolt!) { d.bolt = i + 1; d.charge = 1; g.emit('bolt', i); } } else d.bolt = 0; if (m && m.tech === 'still' && m.phase === 'tell') d.charge = Math.max(d.charge!, 0.5 * (m.t / m.tell)); }

export const longwave = () => giantFight({
  id: 'longwave', stam: 1.42, slack: 6.2, hurt: 0.66,
  init(g) { // 船在圈上，面朝切线
    const f = g.s.fish, b = g.boat, d = g.d, dir = headingTo(b.x, b.z, f.x, f.z), s = g.rng.chance(0.5) ? 1 : -1; d.rs = s; d.ra = wrapPi(dir - (s > 0 ? -Math.PI / 2 : Math.PI / 2)); d.rx = b.x - Math.sin(d.ra) * Y.ring; d.rz = b.z - Math.cos(d.ra) * Y.ring; Object.assign(d, { adv: 3.7, mix: 0, k1: 0, k2: 0, k3: 0, charge: 0, bolt: 0, leap: 0, gate: 0, eye: 0 }); d.byaw = dir; d.bx = b.x; d.bz = b.z;
  },
  phases: [
    { // ── 过桥 ──
      share: 0.3, gap: [1.4, 2.2], parts: [{ id: 'arch1', r: 20 }, { id: 'arch2', r: 20 }],
      enter(g) { const G: Gate[] = []; for (let i = 0; i < Y.gates; i++) G.push(gate(g.d, i + 1)); lanes.set(g, new Course(G)); g.busy = 4.5; g.say(tr('Steer under the arches!'), 7); g.after(0.8, () => g.emit('surface')); g.after(2.6, () => g.emit('roar')); g.cool = 0.5; },
      step(g, dt) {
        const d = g.d, c = lanes.get(g)!, b = g.boat; thunder(g, dt); const yaw = c.next ? c.aim(b.x, b.z) : b.yaw;
        c.step(g, (ok, i) => { d.gate = i + 1; g.emit('arch', ok ? 1 : 0); if (ok) g.chip(0.035, 'arch'); else { g.S.hurt(7, 'crash', ['arch']); g.rock(3.5); } c.gates.push(gate(d, i + 1 + Y.gates)); });
        d.adv = d.adv! + (d.gate! + 3.8 + 0.08 * Math.sin(g.t * 0.5) - d.adv!) * (1 - Math.exp(-0.7 * dt)); const [fx, fz] = fwd(yaw); g.hook(b.x + fx * 27, 1.5 + Math.sin(g.t * 0.9), b.z + fz * 27, dt, 2.4);
        if (!g.guide(yaw) && !g.helm) { const w = yinglongTrack(d, d.gate! + 0.42, Q); void w; g.station(Q.x, Q.z, dt, 6, yaw); } g.vul = 1; d.since = (d.since ?? 0) + (g.move ? 0 : dt);
        if (!g.move && g.busy <= 0 && g.cool <= dt && (d.last !== 1)) { d.last = 1; if (g.play({ id: 'tow', p: { speed: 13, dense: 0, dur: 10, turnEvery: 1e6, align: 0.4, tell: 1.3 } })) return; } if (g.deal(dt, p1)) d.last = 0;
      },
      broke(g, i) { if (!i) { g.busy = 3; g.emit('move'); g.rock(2); } },
    },
    { // ── 解结 ──
      share: 0.33, force: 0.8, hurt: 0.62, gap: [1.4, 2.2], parts: [{ id: 'left', r: 16 }, { id: 'right', r: 16 }],
      enter(g) { const d = g.d; settle(g, 0, 142); d.mix = Math.max(d.mix!, 0); d.to = 1; d.k1 = d.k2 = 0; g.busy = 8; g.emit('move'); g.after(3, () => { g.emit('knot'); g.rock(2); }); g.say(tr('Follow the curve!'), 8); },
      step(g, dt) {
        const d = g.d, side = g.pi ? 1 : -1; d.mix = Math.min(1, d.mix! + dt / 6.5); thunder(g, dt); const u = near(g, side); yinglongSpine(d, u, P); g.hook(P.x, Math.max(1, P.y - 8), P.z, dt, 1.3); lobe(g, side, Q); g.station(Q.x, Q.z, dt, 9, headingTo(g.boat.x, g.boat.z, P.x, P.z));
        const k = side < 0 ? 'k1' : 'k2', to = 0.85 * (1 - g.left); d[k] = d[k]! + (Math.max(to, d[k + 'j'] ?? 0) - d[k]!) * (1 - Math.exp(-0.8 * dt)); if (!g.pi) d.k2 = 0; g.vul = d.loose! > 0 ? 1.4 : 0.8; d.loose = Math.max(0, (d.loose ?? 0) - dt); g.deal(dt, knots);
      },
      judged(g, e) { if (e.tech !== 'arc') return; if (e.grade === 'miss') { g.emit('tighten'); g.rock(1.5); } else { g.d.loose = e.grade === 'perfect' ? 9 : 6; g.emit('loosen', 1 - g.left); g.say(tr('A bit looser!'), 2); } },
      broke(g, i) { g.d[i ? 'k2j' : 'k1j'] = 1; g.busy = 5; g.emit('untie', i); g.rock(2.5); if (!i) g.say(tr('Left done. Now right!'), 4); },
    },
    { // ── 活扣 ──
      share: 0.37, force: 0.95, hurt: 0.85, gap: [1.2, 1.9], parts: [{ id: 'noose', r: 16 }, { id: 'beard', hp: 0.9, r: 9 }],
      enter(g) { const d = g.d; settle(g, 0, 26); d.k1 = d.k2 = 1; d.k3 = 0; d.mix = Math.max(1, d.mix!); d.to = 2; g.busy = 8.5; g.emit('move'); g.after(3.5, () => { g.emit('eye'); g.emit('calm'); }); g.after(5.2, () => g.emit('roar')); g.say(tr('Match its low note!'), 8); },
      step(g, dt) {
        const d = g.d; if (!d.leap) d.mix = clamp(d.mix! + dt / 6.5, 1, 2); d.eye = clamp(d.eye! + dt / 6); thunder(g, dt); const u = g.pi ? 0.13 : 0.2; yinglongSpine(d, u, P); const [fx, fz] = fwd(headingTo(g.boat.x, g.boat.z, P.x, P.z)), D = 30; g.hook(g.boat.x + fx * D, 3 + 1.5 * Math.sin(g.t * 0.7), g.boat.z + fz * D, dt, 1.2);
        bodyAt(d, 0, 14, Q); g.station(Q.x, Q.z, dt, 5, d.byaw!); d.k3 = d.k3! + ((g.pi ? 0.5 + 0.5 * (1 - g.left) : 0.5 * (1 - g.left)) - d.k3!) * (1 - Math.exp(-0.6 * dt)); g.vul = 1; if (g.deal(dt, eye) && g.move?.tech === 'tune' && g.move.target! > 0.5) g.move.target = 0.3 + 0.16 * g.rng.next(); // 它只唱低音：轻轻的
      },
      judged(g, e) { if (e.tech === 'tune') g.emit(e.grade === 'miss' ? 'tighten' : 'loosen', g.d.k3); },
      broke(g, i) { if (!i) { g.busy = 5; g.emit('beard'); g.say(tr('Tangled beard. Go slow.'), 5); } },
    },
  ],
  release(g, dt, k) { const d = g.d; d.k3 = Math.max(d.k3!, k); if (d.release! > 1) { if (!d.leap) { g.emit('leap'); g.rock(3); } d.mix = Math.min(3, d.mix! + dt / 0.7); d.leap = clamp((d.leap ?? 0) + dt / 4.6); } const [fx, fz] = fwd(d.byaw!); g.hook(g.boat.x + fx * 30, 4, g.boat.z + fz * 30, dt, 1); bodyAt(d, 0, 14, Q); g.station(Q.x, Q.z, dt, 4, d.byaw); },
});
const bodyAt = (d: D, x: number, z: number, o: P3) => { const c = Math.cos(d.byaw!), s = Math.sin(d.byaw!); o.x = d.bx! + x * c + z * s; o.z = d.bz! - x * s + z * c; o.y = 0; };
/** 结的中心摆到船前面：船在局部 (x,z) */
function settle(g: Giant, x: number, z: number) { const d = g.d; d.byaw = g.s.viewYaw; d.bx = 0; d.bz = 0; bodyAt(d, x, z, Q); d.bx = g.boat.x - Q.x; d.bz = g.boat.z - Q.z; }
/** 左、右圈贴着交叉处往下垂的那一段：够得着，也是压着的地方 */
function near(g: Giant, side: number): number { return side < 0 ? 0.514 : 0.616; }
function lobe(g: Giant, side: number, o: P3) { const d = g.d; yinglongSpine(d, near(g, side), o); const dx = d.bx! - o.x, dz = d.bz! - o.z, l = Math.hypot(dx, dz) || 1, [bx, bz] = fwd(d.byaw!); o.x += -bx * 30 - (dx / l) * 6; o.z += -bz * 30 - (dz / l) * 6; }

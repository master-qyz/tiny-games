/** 位移类、近战、投射物、光束、环绕、链、陷阱、召唤、增益等 op 的表现。范围类见 areas.ts。 */
import type { FxShape } from '../../../shared/types';
import { angDiff } from '../../../shared/math';
import { aimAxis, aimDir, aimUp, SH } from './batch';
import { DT, type Decal } from './decals';
import { DUST, FLASH, INWARD, MOTE, RINGP, RUNES, SMOKE, SPARK, STARF } from './elems';
import { EC, GOLD, HEAL, INK, RED, STEEL, type Col } from './gl';
import type { Kit, Op } from './kit';
import { RB } from './ribbon';
import { S } from './atlas';
import { SHAPES, type XShape } from './shapes';
import { arc, arcs, back, dome, easeOut, fling, ghost, hoop, hump, jaws, pillar, smash, spikes, strike, thrust, whip } from './prims';
const { sin, cos, min, max, PI, hypot } = Math, TAU = PI * 2, R = Math.random;
type Fn = (k: Kit, o: Op) => void;
/** 普攻连段序号（来自 cast 事件），决定左右交替 */
export const combo = new Map<number, number>();
const has = (l: string) => { const s = new Set(l.split(' ')); return (x?: string) => !!x && s.has(x); };
const isArc = has('blade sword scythe moon wave leaf petal feather butterfly bird claw ring star sun prism coin gear dragon crystal shard bat fish'), isWhip = has('vine tentacle web'), isThrust = has('spear needle arrow fist drone bullet missile'), isSmash = has('hammer boulder rock totem mushroom pillar meteor lantern snowball mirror seed skull'), isBite = has('fang wolf');

// ───────── 近战 ─────────
export const melee: Fn = (k, o) => {
  const reach = o.n('reach', 2.5), A = o.n('angle', 2), i = o.n('i'), sh: FxShape = o.sh ?? 'blade', c = o.c, src = o.src, h = k.height(src), dy = min(1.25, max(0.45, h * 0.55)), dir = ((combo.get(src) ?? 0) + i) % 2 ? -1 : 1, si = o.E.i, al = o.al, foe = o.foe, full = A > 5.4, P = { al, foe }, s = sin(o.rot), t = cos(o.rot), y = o.y, big = reach > 4.2 ? 0.08 : 0;
  if (isBite(sh)) { const L = min(3.4, 0.9 + reach * 0.42), d = reach * 0.62; jaws(k, o.x + s * d, y + dy, o.z + t * d, o.rot, L, c, 0.42, al, foe); if (sh === 'wolf') ghost(k, 'wolf', o.x, y + dy, o.z, L * 0.9, c, 0.4, { yaw: o.rot, fwd: d, ...P }); k.fire(o.E.hit, o.x + s * d, y + dy, o.z + t * d, c, L * 0.5, o.q * 0.6, al); return; }
  if (isWhip(sh)) { whip(k, src, o.x, y, o.z, o.rot, reach, A, sh === 'web' ? STEEL : c, dir, sh === 'tentacle' ? 0.22 : 0.085, { al, dy, style: sh === 'tentacle' ? RB.dark : RB.vine, dur: 0.4 }); arc(k, src, o.x, y, o.z, o.rot, reach * 1.02, 0.86, A, c, si, 0.34, { ...P, dir, dy: dy * 0.8, roll: dir * 0.08, delay: 0.05, al: al * 0.7 }); const e = o.rot + A * 0.42 * dir; k.after(0.2, () => k.hit(o.x + sin(e) * reach, y + dy * 0.7, o.z + cos(e) * reach, c, o.E, 0.8, o.q * 0.6, al)); return; }
  if (isThrust(sh)) {
    thrust(k, src, o.x, y, o.z, o.rot, reach, c, sh, { ...P, dy, size: sh === 'fist' ? min(1.7, 0.62 + reach * 0.17) : reach * 0.62, w: sh === 'fist' ? 0.42 : 0.2 + reach * 0.02 });
    const ex = o.x + s * reach, ez = o.z + t * reach; k.after(0.06, () => { k.p.fire(RINGP, ex, y + dy, ez, c, sh === 'fist' ? 1.7 : 0.9, 1, al); k.fire(o.E.hit, ex, y + dy, ez, c, 0.8, o.q * 0.5, al); }); if (A > 1.4 && sh !== 'fist') arc(k, src, o.x, y, o.z, o.rot, reach, 0.7, A, c, si, 0.28, { ...P, dir, dy }); return;
  }
  if (isSmash(sh)) {
    const { gx, gz } = smash(k, o.x, y, o.z, o.rot, reach, c, sh, P), r = max(1.1, reach * 0.62); k.after(0.13, () => { const gy = k.floor(gx, y, gz); k.ring(gx, gy, gz, r, c, 0.42, al, foe); k.mark(DT.crack, gx, gy, gz, r * 1.05, c, 1.6, { a: al * 0.9, p1: 1, grow: true, in: 0.02 }); k.fire(o.E.hit, gx, gy + 0.2, gz, c, 1.1, o.q, al); k.p.fire(DUST, gx, gy + 0.1, gz, o.E.i === 6 ? c : STEEL, r * 0.7, o.q, al * 0.8); k.p.fire(FLASH, gx, gy + 0.4, gz, c, 1.3, 1, al * 0.7); if (reach > 3) k.shake(0.12 + big, gx, gz, 12); }); return;
  }
  if (!isArc(sh)) { // 喷吐：火焰/云雾/水/魂/墨/雷/沙
    const col = sh === 'ink' ? INK : c, E = o.E; if (sh === 'bolt' || sh === 'spark') k.add(0.3, (_, q, e) => { const f = Math.floor(e.t * 20); for (let j = 0; j < 3; j++) { const a = o.rot + (j - 1) * A * 0.32 + sin(f * 3 + j) * 0.12; k.r.bolt(o.x + s * 0.5, y + dy, o.z + t * 0.5, o.x + sin(a) * reach, y + dy * 0.5, o.z + cos(a) * reach, reach * 0.09, 0.075, col, al * (1 - q), f + j * 13, 1); } });
    k.add(0.26, dt => { for (let j = 0; j < 3; j++) { const a = o.rot + (R() - 0.5) * A * 0.85; for (const r of E.trail) k.p.fire(r, o.x + sin(a) * 0.6, y + dy, o.z + cos(a) * 0.6, col, 1.5, dt * 60 * o.q, al); k.p.put(o.x + sin(a) * 0.6, y + dy, o.z + cos(a) * 0.6, sin(a) * reach * 3, 0, cos(a) * reach * 3, 0.36, 0.35, reach * 0.42, E.i === 0 ? S.flame : S.smoke, col.m.r, col.m.g, col.m.b, 0.55 * al, E.i === 0 ? 0.8 : 0.25, 0, 3, 0, 1); } });
    arc(k, src, o.x, y, o.z, o.rot, reach, 0.35, A, col, si, 0.4, { ...P, al: al * 0.6, dir, dy: dy * 0.7 }); return;
  }
  const flat = has('wave ring moon star sun coin gear leaf petal')(sh) || full, roll = full ? dir * 0.1 : flat ? dir * 0.16 : dir * (0.38 + R() * 0.15), dur = full ? 0.42 : reach > 3.2 ? 0.36 : 0.28, arcA = full ? TAU : max(A, 1.3);
  if (sh === 'claw') { for (let j = -1; j <= 1; j++) arc(k, src, o.x, y, o.z, o.rot, reach * (1 - Math.abs(j) * 0.08), 0.84, arcA * 0.85, c, si, 0.26, { ...P, dir, dy: dy + j * 0.24, roll: dir * 0.62, delay: 0.015 * (j + 1) }); }
  else {
    const inner = sh === 'scythe' ? 0.62 : sh === 'sword' ? 0.42 : sh === 'wave' ? 0.55 : 0.58; arc(k, src, o.x, y, o.z, o.rot, reach * 1.03, inner, arcA, c, si, dur, { ...P, dir, dy, roll, weapon: sh === 'sword' || sh === 'scythe' ? sh : undefined }); if (!k.low) arc(k, src, o.x, y, o.z, o.rot, reach * 0.8, 0.72, arcA * 0.88, c, si, dur * 0.9, { al: al * 0.55, dir, dy: dy - 0.12, roll, delay: 0.03 });
    if (sh === 'moon') arc(k, src, o.x, y, o.z, o.rot + 0.6, reach * 1.1, 0.82, arcA, c, 8, dur, { al: al * 0.8, dir, dy: dy + 0.18, roll: -roll, delay: 0.05 });
    if (sh === 'wave' || full) k.ring(o.x, y, o.z, reach, c, 0.38, al * 0.55, foe);
    if (sh === 'petal' || sh === 'leaf' || sh === 'feather' || sh === 'butterfly' || sh === 'star' || sh === 'coin' || sh === 'prism') for (let j = 0; j < 9 * o.q; j++) { const a = o.rot + (R() - 0.5) * A, d = reach * (0.55 + R() * 0.45), v = 3 + R() * 3; k.p.put(o.x + sin(a) * d, y + dy + (R() - 0.5) * 0.5, o.z + cos(a) * d, cos(a) * v * dir + sin(a) * 1.4, 0.6 + R() * 1.4, -sin(a) * v * dir + cos(a) * 1.4, 0.55 + R() * 0.4, 0.2 + R() * 0.16, 0.14, SHAPES[sh].spr, c.s.r, c.s.g, c.s.b, al, 0.2, 2, 1.6, R() * 6, 8); }
  }
  k.after(0.05, () => { for (let j = 0; j < 3; j++) { const a = o.rot + (j - 1) * A * 0.3, d = reach * 0.78; k.fire(o.E.trail, o.x + sin(a) * d, y + dy, o.z + cos(a) * d, c, 1.2, o.q * 2, al); } });
};

// ───────── 投射物 ─────────
interface Pr { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; turn: number; tgt: number; grow: number; trav: number; r: number; hug: number; back: boolean; hold: number; sp: number; rain: boolean; age: number }
const GLOWY = has('orb flame fireball meteor sun soul star spark bolt lantern moon spore portal prism butterfly dragon'), HEAVY = has('rock boulder meteor hammer missile snowball fireball');
/** 弹体默认外形按元素 */
const DEFSH: FxShape[] = ['fireball', 'drop', 'shard', 'bolt', 'blade', 'leaf', 'rock', 'soul', 'star'];
const muz = new Map<number, number>();
export const proj: Fn = (k, o) => {
  const p = o.e.p, old = o.b('redir') ? (k.ids.get(o.id) as (ReturnType<Kit['add']> & { pr?: Pr }) | undefined) : undefined;
  if (old?.pr) { const q = old.pr; q.x = o.x; q.y = o.y; q.z = o.z; q.vx = o.n('vx'); q.vy = o.n('vy'); q.vz = o.n('vz'); q.g = o.n('gravity'); q.back = o.b('back'); q.hold = o.n('hold'); q.tgt = o.n('target'); q.r = o.n('radius', q.r); q.grow = 0; if (!q.hold) k.p.fire(STARF, o.x, o.y, o.z, o.c, 0.7, 1, o.al); return; }
  const sh = o.sh ?? DEFSH[o.E.i], I = SHAPES[sh] ?? SHAPES.orb, c = sh === 'coin' ? GOLD : sh === 'ink' ? INK : o.c, rain = p.pattern === 'rain', E = o.E, al = o.al, foe = o.foe, n = o.n('n', 1), q: Pr = { x: o.x, y: o.y, z: o.z, vx: o.n('vx'), vy: o.n('vy'), vz: o.n('vz'), g: o.n('gravity'), turn: o.n('homing'), tgt: o.n('target'), grow: o.n('grow'), trav: 0, r: o.n('radius', 0.4), hug: o.n('hug'), back: o.b('back'), hold: o.n('hold'), sp: o.n('speed', 15), rain, age: 0 };
  const dens = o.q * (n > 5 ? 0.45 : n > 2 ? 0.7 : 1), tr = k.trail(), tl = min(0.32, 3.2 / max(6, q.sp)) * (HEAVY(sh) ? 1.4 : 1), seed = R() * 40, base = max(0.5, q.r * I.size * 1.35), glowK = GLOWY(sh) ? 0.55 : 0.28; let acc = 0, mk: Decal | undefined;
  if (rain && (foe || n <= 6) && q.r > 0.5) { const T = o.y - k.ground(o.x, o.z, o.y - 20), tt = T / max(1, -q.vy), lx = o.x + q.vx * tt, lz = o.z + q.vz * tt; k.mark(foe ? DT.circle : DT.glow, lx, o.y - T, lz, q.r + 0.8, foe ? RED : c, tt, { grow: true, a: al * (foe ? 0.7 : 0.4), in: 0.1, out: 0.05 }); }
  if (!rain) { const key = o.src * 8 + E.i, last = muz.get(key) ?? -1; if (k.time - last > 0.06) { muz.set(key, k.time); if (muz.size > 200) muz.clear(); const l = 1 / max(1, q.sp); k.p.fire(FLASH, q.x, q.y, q.z, c, 0.7, 1, al * 0.8); k.p.fire(SPARK, q.x, q.y, q.z, c, 0.6, o.q * 0.5, al, q.vx * l, q.vy * l, q.vz * l); if (sh === 'bullet' || sh === 'missile' || sh === 'fireball') k.p.fire(SMOKE, q.x, q.y, q.z, STEEL, 0.5, o.q * 0.4, al * 0.6); } }
  const e = k.add(rain ? 4 : 10.5, (dt, _, ef) => {
    q.age += dt; if (q.hold > 0) { q.hold -= dt; } else {
      if (q.back) { const u = k.ent(o.src); if (u) { const dx = u.x - q.x, dy = u.y + k.height(o.src) * 0.5 - q.y, dz = u.z - q.z, d = hypot(dx, dy, dz) || 1, s = q.sp * 1.15; q.vx = dx / d * s; q.vy = dy / d * s; q.vz = dz / d * s; if (d < 0.8) { ef.t = ef.dur; return; } } }
      else if (q.turn && q.tgt) { const u = k.ent(q.tgt); if (u) { const dx = u.x - q.x, dz = u.z - q.z, d = hypot(dx, dz), a = Math.atan2(q.vx, q.vz), da = angDiff(a, Math.atan2(dx, dz)), mx = q.turn * dt * (1 + min(1, q.age)), na = a + max(-mx, min(mx, da)), pt = max(-1.2, min(1.2, (u.y + k.height(q.tgt) * 0.5 - q.y) / max(d, 1))), hv = q.sp / hypot(1, pt); q.vx = sin(na) * hv; q.vz = cos(na) * hv; if (!q.g) q.vy = pt * hv; } }
      if (q.g) q.vy -= q.g * dt; const mx = q.vx * dt, my = q.vy * dt, mz = q.vz * dt; q.x += mx; q.y += my; q.z += mz; q.trav += hypot(mx, my, mz); if (!q.rain && !q.back) { const g = k.ground(q.x, q.z, q.y); if (q.y < g + 0.35 && !q.g) q.y = g + min(0.45, q.r + 0.2); else if (q.hug && q.y > g + q.hug) q.y = max(g + q.hug, q.y - hypot(mx, mz) * 1.2); if (q.g && q.y < g - 1) { ef.t = ef.dur; return; } }
    }
    ef.x = q.x; ef.y = q.y; ef.z = q.z; const gr = q.grow ? min(4, 1 + q.grow * q.trav) : 1, s = base * gr * min(1, 0.45 + q.age * 7), t = q.age * (I.spin ?? 0) + seed;
    if (I.ori === 'fwd') aimDir(q.vx, q.vy, q.vz, sh === 'leaf' ? t : 0); else if (I.ori === 'roll') aimDir(q.vx, q.vy, q.vz, t); else if (I.ori === 'flat') aimDir(q.vx, q.vy, q.vz, sin(seed) * 0.5, t); else if (I.ori === 'up') aimUp(I.spin! > 4 ? t : Math.atan2(q.vx, q.vz) + sin(q.age * 6) * 0.3); else aimDir(sin(seed) + q.vx * 0.01, cos(t * 0.7), cos(seed), t);
    k.m.draw(sh, q.x, q.y, q.z, s, c, al, I.glow, foe, 0, 0, seed); if (sh === 'bubble') { aimUp(q.age); k.s.draw('sph', SH.bubble, q.x, q.y, q.z, s * 0.5, s * 0.5, s * 0.5, c, al, 0, seed, foe); } if (sh === 'tornado') { aimUp(0); k.s.draw('cyl', SH.funnel, q.x, q.y - s * 0.6, q.z, s * 0.75, s * 1.7, s * 0.75, c, al, 0, seed, foe, 0.2); }
    k.g.draw(S.glow, q.x, q.y, q.z, s * (GLOWY(sh) ? 2.6 : 1.9), foe ? RED.m : c.m, glowK * al); if (GLOWY(sh)) k.g.draw(S.glow, q.x, q.y, q.z, s * 1.1, c.s, 0.6 * al);
    tr.push(q.x, q.y, q.z, dt, tl); tr.draw(k.r, s * I.tw * 0.55, c.m, 0.75 * al, E.rb, E.rbAdd, tl, seed); if (!k.low) tr.draw(k.r, s * I.tw * 0.2, c.s, 0.8 * al, RB.soft, 0.9, tl * 0.7);
    acc += dt * 42 * dens; while (acc >= 1) { acc--; for (const r of E.trail) k.p.fire(r, q.x, q.y, q.z, c, max(0.6, s), 1, al * 0.9); if (HEAVY(sh) && E.i !== 2 && R() < 0.4) k.p.fire(SMOKE, q.x, q.y, q.z, c, 0.4 * s, 0.2, al * 0.6); }
  }, hit => { k.free(tr); if (mk) k.d.free(mk); if (!hit) { k.fire(E.trail, q.x, q.y, q.z, c, 1, dens * 3, al); return; } const s = max(0.7, base * 0.8) * (q.grow ? min(3, 1 + q.grow * q.trav) : 1); k.p.fire(FLASH, q.x, q.y, q.z, c, s, 1, al * 0.75); k.p.fire(SPARK, q.x, q.y, q.z, c, s, dens * 0.7, al); k.fire(rain || HEAVY(sh) ? E.burst : E.hit, q.x, q.y, q.z, c, s, dens * (rain ? 0.6 : 0.8), al);
    k.p.fire({ ...DEB, s: I.spr }, q.x, q.y, q.z, c, s, dens, al); if (rain) { const r = q.r + 0.8, gy = k.floor(q.x, q.y, q.z); k.ring(q.x, gy, q.z, r, c, 0.4, al * 0.9, foe); if (E.scar && r > 1.2) k.mark(E.scar, q.x, gy, q.z, r, c, 2.2, { a: al * 0.8, p1: 1, grow: true }); if (sh === 'bolt' || sh === 'spark') strike(k, q.x, gy, q.z, 14, c, al, 0.13); if (sh === 'sword' || sh === 'spear' || sh === 'arrow' || sh === 'needle') stuck(k, sh, q.x, gy, q.z, s * 1.15, c, al, foe, q); else if (sh === 'star' || sh === 'moon' || sh === 'sun') pillar(k, q.x, gy, q.z, r * 0.4, 3.4, c, 0.4, al * 0.8, foe); if (r > 2.2) k.shake(0.12, q.x, q.z, 16); }
    else if (sh === 'bubble') k.p.fire(RINGP, q.x, q.y, q.z, c, s, 1, al); else if (sh === 'bolt' || sh === 'spark') arcs(k, q.x, q.y - 0.4, q.z, 1.1 * s, 3, c, 0.2, al); }, o.id) as ReturnType<Kit['add']> & { pr?: Pr };
  e.pr = q;
};
const DEB = { s: S.dot as number, n: 5, life: [0.45, 0.85] as [number, number], size: [0.16, 0.3] as [number, number], grow: 0.6, col: 'x' as const, add: 0.25, v: [2, 5] as [number, number], dir: 'dome' as const, g: 7, drag: 1.4, spin: 7 } as { s: typeof S.dot } & Omit<import('./particles').Rec, 's'>;
const stuck = (k: Kit, sh: XShape, x: number, y: number, z: number, s: number, c: Col, al: number, foe: number, q: Pr) => { const l = hypot(q.vx, q.vy, q.vz) || 1, dx = q.vx / l + 0.12, dy = q.vy / l, dz = q.vz / l; k.add(1.1, (_, t) => { aimDir(dx, dy, dz, 0.6); k.m.draw(sh, x - dx * s * 0.3, y - dy * s * 0.34, z - dz * s * 0.3, s, c, al * (t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1), 0.5, foe, 0, max(0, 0.6 - t * 5)); }); };

// ───────── 光束 ─────────
export const beam: Fn = (k, o) => {
  const L = o.n('length', 10), W = o.n('width', 1), dur = o.n('dur', 0.5), pitch = o.n('pitch'), fol = o.b('follow'), sh = o.sh ?? 'orb', c = o.c, E = o.E, al = o.al, foe = o.foe; let len = L, chk = 0, acc = 0; const w = max(0.22, W * 0.5), gw = w > 0.8 ? 0.8 + (w - 0.8) * 0.3 : w, big = w > 0.8 ? 1 / (1 + (w - 0.8) * 0.3) : 1, a0 = { x: o.x, y: o.y, z: o.z, r: o.rot };
  k.p.fire(INWARD, o.x, o.y, o.z, c, 1, o.q, al); if (dur > 0.7) k.shake(0.1, o.x, o.z, 14);
  k.add(dur + 0.16, (dt, _, e) => {
    const u = fol ? k.ent(o.src) : undefined; if (u) { const h = k.height(o.src); a0.r = u.rot; a0.x = u.x + sin(u.rot) * min(0.9, 0.35 + h * 0.15); a0.z = u.z + cos(u.rot) * min(0.9, 0.35 + h * 0.15); a0.y = u.y + min(1.6, h * 0.62); }
    const cp = cos(pitch), dx = sin(a0.r) * cp, dy = sin(pitch), dz = cos(a0.r) * cp; if ((chk -= dt) <= 0) { chk = 0.1; len = clip(k, a0.x, a0.y, a0.z, dx, dy, dz, L); }
    const f = min(1, e.t / 0.09), off = e.t > dur ? 1 - (e.t - dur) / 0.16 : 1, l = len * f, x = a0.x, y = a0.y, z = a0.z, ex = x + dx * l, ey = y + dy * l, ez = z + dz * l, a = al * off * big, ga = a * 0.85, pu = w * (0.86 + 0.14 * sin(e.t * 38)) * off; e.x = ex; e.y = ey; e.z = ez;
    if (sh === 'spark' || sh === 'bolt') { const s = Math.floor(e.t * 20); for (let j = 0; j < 3; j++) k.r.bolt(x, y, z, ex, ey, ez, w * 1.3, 0.12, c, a, s * 5 + j * 11, 2); k.r.line(x, y, z, ex, ey, ez, pu, pu, c.m, a * 0.5, RB.soft, 0.9); }
    else if (sh === 'flame' || sh === 'fireball') { k.r.line(x, y, z, ex, ey, ez, pu * 0.3, pu * 1.5, c.m, a, RB.streak, 0.8, 6); k.r.line(x, y, z, x + dx * l * 0.7, y + dy * l * 0.7, z + dz * l * 0.7, pu * 0.2, pu * 0.6, c.s, a, RB.streak, 0.85, 4, 0.2); if (e.t < dur) for (acc += dt * 60 * o.q; acc > 1; acc--) { const v = len / 0.42; k.p.put(x, y, z, dx * v + (R() - 0.5) * w * 3, dy * v + (R() - 0.2) * w * 2, dz * v + (R() - 0.5) * w * 3, 0.42, 0.25, w * 2.3, S.flame, c.m.r, c.m.g, c.m.b, a * 0.75, 0.8, -1.5, 0.3, R() * 6, 4); } }
    else {
      k.r.line(x, y, z, ex, ey, ez, pu * 2.1, pu * 1.7, c.m, a * 0.55, RB.soft, 0.95); if (sh === 'prism') { k.r.line(x, y, z, ex, ey, ez, pu * 1.15, pu * 1.4, c.s, a, RB.rainbow, 0.55, 2); for (let j = 0; j < 2; j++) { const q = e.t * 3 + j * PI, r = w * 0.9; k.r.line(x, y, z, ex + cos(a0.r) * cos(q) * r, ey + sin(q) * r, ez - sin(a0.r) * cos(q) * r, 0.05, 0.09, c.s, a * 0.8, RB.core, 0.9); } } else k.r.line(x, y, z, ex, ey, ez, pu, pu * (sh === 'wave' ? 1.5 : 1), c.m, a, RB.beam, 0.8, 2);
      const spin = e.t * 5; if (sh === 'clock' || sh === 'moon' || sh === 'wave' || sh === 'sun' || sh === 'shard' || sh === 'orb') { const m = sh === 'shard' ? 7 : 3; for (let j = 0; j < m; j++) { const q = (j / m + e.t * (sh === 'shard' ? 0.9 : 0.55)) % 1, d = q * l, g = a * min(1, q * 6) * min(1, (1 - q) * 5); if (sh === 'shard') { const t = spin + j * 2.4, r = w * 0.95; aimDir(dx, dy, dz, t * 2); k.m.draw('shard', x + dx * d + cos(a0.r) * cos(t) * r, y + dy * d + sin(t) * r, z + dz * d - sin(a0.r) * cos(t) * r, 0.5 + w * 0.3, c, g, 0.7, foe); } else { aimAxis(dx, dy, dz, spin * (j % 2 ? 1 : -1)); k.m.draw(sh === 'sun' ? 'ring' : sh, x + dx * d, y + dy * d, z + dz * d, w * (2.3 + q), c, g, 0.9, 0, 0.6); } } }
      if (sh === 'sword') { aimDir(dx, dy, dz, PI / 2); k.m.draw('sword', x + dx * l * 0.42, y + dy * l * 0.42, z + dz * l * 0.42, l * 0.92, c, a * 0.85, 0.9, foe, 0.5); }
    }
    if (foe) { k.r.line(x, y, z, ex, ey, ez, pu * 2, pu * 2, RED.m, a * 0.2, RB.soft, 0.4); const px = cos(a0.r) * pu * 1.05, pz = -sin(a0.r) * pu * 1.05; for (const g of [-1, 1]) k.r.line(x + px * g, y, z + pz * g, ex + px * g, ey, ez + pz * g, 0.26, 0.26, RED.m, a, RB.soft, 0.05); }
    k.g.draw(S.glow, x, y, z, gw * 4, c.m, ga); k.g.draw(S.star4, x, y, z, gw * 3.2, c.s, ga, 1, e.t * 3); k.g.draw(S.glow, ex, ey, ez, gw * 4.5, c.m, ga); k.g.draw(S.glow, ex, ey, ez, gw * 2.1, c.s, ga); if (e.t < dur && R() < dt * 26 * o.q) { k.fire(E.hit, ex, ey, ez, c, 0.8, 0.45, a); k.p.fire(SPARK, ex, ey, ez, c, 0.8, 0.4, a); }
  }, undefined, o.id);
};
/** 光束被地形/构件截断的长度 */
function clip(k: Kit, x: number, y: number, z: number, dx: number, dy: number, dz: number, L: number) { const w = k.ctx.store.info; if (!w) return L; for (let d = 1; d < L; d += 0.8) { const px = x + dx * d, py = y + dy * d, pz = z + dz * d; if (w.terrain.height(px, pz) > py) return d; let hit = false; w.cols.query(px, pz, 0.15, c => { if (c.id < 0 && py > c.y0 && py < c.y1 && (c.t === 'box' ? Math.abs(px - c.x) < c.hx && Math.abs(pz - c.z) < c.hz : hypot(px - c.x, pz - c.z) < c.r)) hit = true; }); if (hit) return d; } return L; }

// ───────── 环绕 / 陷阱 / 链 ─────────
export const orbit: Fn = (k, o) => {
  const n = max(1, min(24, o.n('count', 3))), r = o.n('radius', 2), dur = o.n('dur', 5), sp = o.n('speed', 3) || 3, sh = o.sh ?? DEFSH[o.E.i], I = SHAPES[sh], c = o.c, al = o.al * (o.me && k.ent(o.src)?.v.ult ? 0.5 : 1) /* 变身时绕着自己飞的淡一半，别盖过灵甲 */, foe = o.foe, s = min(1.15, 0.55 + r * 0.14) * (I.size > 1.7 ? 1.15 : 1) * (n > 6 ? 0.8 : 1), ph = R() * TAU, mk = k.d.add(DT.rune, o.x, o.y, o.z, r, r, 0, c); mk.p1 = 2; mk.k = 1; mk.foe = foe; mk.hard = !!foe; mk.a = 0; let acc = 0, mvx = 1e9, mvz = 0;
  k.add(dur, (dt, _, e) => {
    const u = k.ent(o.src), x = u ? u.x : o.x, z = u ? u.z : o.z, y0 = u ? u.y : o.y, h = min(1.3, k.height(o.src) * 0.6), g = min(1, e.t * 4), f = min(1, (dur - e.t) * 4), a0 = ph + e.t * sp; if (hypot(x - mvx, z - mvz) > 0.25) { mk.x = x; mk.y = y0; mk.z = z; mk.dirty = true; mvx = x; mvz = z; } e.x = x; e.y = y0; e.z = z; mk.a = 0.28 * al * g * f; acc += dt * n * 5 * o.q;
    for (let i = 0; i < n; i++) { const t = a0 + i / n * TAU, px = x + sin(t) * r * back(g), pz = z + cos(t) * r * back(g), py = y0 + h + sin(e.t * 2.4 + i * 1.7) * 0.16, d = Math.sign(sp), tx = cos(t) * d, tz = -sin(t) * d; if (I.ori === 'up') aimUp(t + PI / 2 * d); else if (I.ori === 'flat') aimDir(tx, 0, tz, 0.5, e.t * (I.spin ?? 6)); else aimDir(tx, 0, tz, I.ori === 'roll' ? e.t * 4 : 0.25 * d);
      k.m.draw(sh, px, py, pz, s * f * g, c, al, I.glow, foe, 0, 0, i); k.g.draw(S.glow, px, py, pz, s * 1.9, c.m, (GLOWY(sh) ? 0.6 : 0.3) * al * f); if (!k.low || i % 2 === 0) { k.r.begin(o.E.rb, o.E.rbAdd); for (let j = 0; j <= 7; j++) { const q = t - j * 0.085 * d, w = 1 - j / 7; k.r.pt(x + sin(q) * r, py, z + cos(q) * r, s * 0.2 * w, c.m.r, c.m.g, c.m.b, 0.6 * w * al * f); } k.r.end(i); } if (acc > 1 && i === Math.floor(R() * n)) { acc--; k.fire(o.E.trail, px, py, pz, c, 0.8, 1, al); } }
  }, () => k.d.free(mk), o.id); k.fire(o.E.rise, o.x, o.y + 0.3, o.z, c, 1, o.q * 0.7, al);
};
export const trap: Fn = (k, o) => {
  const r = o.n('radius', 1.2), arm = max(0.05, o.n('arm', 0.5)), dur = o.n('dur', 10), sh = o.sh ?? 'seed', c = sh === 'coin' ? GOLD : o.c, al = o.al, foe = o.foe, gy = k.floor(o.x, o.y, o.z), I = SHAPES[sh], mk = k.d.add(DT.rune, o.x, gy, o.z, r, r, 0, foe ? RED : c), seed = R() * 9, s = min(1.1, 0.55 + r * 0.2); mk.p1 = 1; mk.foe = foe; mk.hard = !!foe; mk.k = 1;
  k.p.fire(DUST, o.x, gy, o.z, c, 0.4, o.q * 0.4, al); k.add(dur, (dt, _, e) => { const q = min(1, e.t / arm), on = q >= 1, bl = on ? 0.5 + 0.5 * sin(e.t * 4 + seed) : 0.2, f = min(1, (dur - e.t) * 2); mk.a = al * f * (on ? 0.35 + 0.2 * bl : 0.55 * q); mk.k = q; const up = (I.ori === 'up' ? 0.1 : 0.22) + sin(e.t * 2 + seed) * 0.05 + (1 - q) * 1.3 * (1 - q); if (I.ori === 'up') aimUp(e.t * 0.8 + seed); else if (sh === 'fang' || sh === 'sword' || sh === 'needle' || sh === 'claw') aimDir(0.15, 1, 0.1, seed); else if (I.ori === 'flat') aimDir(sin(seed), 0, cos(seed), 0.12, e.t * 1.2); else aimDir(sin(seed + e.t * 0.6), 0.35, cos(seed + e.t * 0.6)); k.m.draw(sh, o.x, gy + up, o.z, s * back(min(1, q * 1.5)) * f, c, al, max(I.glow, bl * 0.6), foe); if (on) k.g.draw(S.glow, o.x, gy + 0.35, o.z, 0.9 + bl * 0.4, foe ? RED.m : c.m, 0.35 * al * f * bl); if (R() < dt * 1.5 * o.q) k.p.fire(MOTE, o.x, gy, o.z, c, r * 0.6, 0.15, al); }, () => { k.d.free(mk); k.p.fire(SPARK, o.x, gy + 0.3, o.z, c, 0.8, o.q, al); }, o.id);
};
export const chain: Fn = (k, o) => {
  const pts = (o.s('pts') ?? '').split(';').map(s => s.split(',').map(Number)).filter(a => a.length === 3 && a.every(Number.isFinite)); if (pts.length < 2) { if (pts[0]) k.hit(pts[0][0], pts[0][1], pts[0][2], o.c, o.E, 1, o.q, o.al); return; } const sh = o.sh ?? 'bolt', c = o.c, al = o.al, STEP = 0.055, N = pts.length - 1, dur = 0.34 + N * STEP;
  for (let i = 1; i < pts.length; i++) k.after(i * STEP, () => { const p = pts[i]; k.p.fire(FLASH, p[0], p[1], p[2], c, 0.9, 1, al * 0.9); k.fire(o.E.hit, p[0], p[1], p[2], c, 0.85, o.q * 0.7, al); if (sh !== 'bolt') k.p.fire({ ...DEB, s: SHAPES[sh].spr }, p[0], p[1], p[2], c, 0.8, o.q, al); k.p.fire(RINGP, p[0], p[1], p[2], c, 0.8, 1, al * 0.7); });
  k.add(dur, (_, __, e) => { const s = Math.floor(e.t * 20); for (let i = 0; i < N; i++) { const q = (e.t - i * STEP) / 0.36; if (q < 0 || q > 1) continue; const A = pts[i], D = pts[i + 1], a = al * (1 - q) ** 0.7, m = min(1, q * 9), x = A[0] + (D[0] - A[0]) * m, y = A[1] + (D[1] - A[1]) * m, z = A[2] + (D[2] - A[2]) * m, d = hypot(D[0] - A[0], D[2] - A[2]); if (sh === 'bolt' || sh === 'spark') { k.r.bolt(A[0], A[1], A[2], x, y, z, min(1.1, 0.25 + d * 0.09), 0.13, c, a, s + i * 17, 2); if (!k.low) k.r.bolt(A[0], A[1], A[2], x, y, z, min(1.4, 0.3 + d * 0.12), 0.06, c, a * 0.8, s + i * 17 + 7, 1); if (o.foe) k.r.line(A[0], A[1], A[2], x, y, z, 0.3, 0.3, RED.m, a * 0.4, RB.soft, 0.7); } else { k.r.line(A[0], A[1], A[2], x, y, z, 0.34, 0.34, c.m, a * 0.6, RB.soft, 0.9); k.r.line(A[0], A[1], A[2], x, y, z, 0.15, 0.15, c.s, a, sh === 'prism' ? RB.rainbow : RB.core, 0.7); const t = (q * 1.4) % 1; aimDir(D[0] - A[0], D[1] - A[1], D[2] - A[2], e.t * 9, SHAPES[sh].ori === 'flat' ? e.t * 12 : 0); k.m.draw(sh, A[0] + (D[0] - A[0]) * t, A[1] + (D[1] - A[1]) * t, A[2] + (D[2] - A[2]) * t, 0.6, c, a, 0.9, o.foe); } } });
};

// ───────── 位移 ─────────
const RIDE = has('bird boulder wolf dragon fireball snowball bubble gear sword spear sun fang claw butterfly cloud petal leaf wave scythe blade needle star prism smoke tornado fish bat meteor moon');
export const dash: Fn = (k, o) => {
  const dist = o.n('dist', 5), time = max(0.08, o.n('time', 0.25)), w = o.n('width', 1.4), sh = o.sh, c = o.c, E = o.E, al = o.al, s = sin(o.rot), t = cos(o.rot), h = k.height(o.src), dy = min(1.4, h * 0.55), tr = [k.trail(), k.trail(), k.trail()], tl = 0.3, big = min(3, max(1, h * 0.9)); let acc = 0; k.p.fire(DUST, o.x, o.y + 0.1, o.z, E.i === 6 ? c : STEEL, 0.8, o.q * 0.9, al * 0.7); k.p.fire(RINGP, o.x, o.y + dy, o.z, c, 1.1, 1, al * 0.6);
  if (sh === 'bolt') { const x2 = o.x + s * dist, z2 = o.z + t * dist, y2 = k.floor(x2, o.y, z2); k.add(time + 0.28, (_, q, e) => { const f = min(1, e.t / time), v = Math.floor(e.t * 20); for (let j = 0; j < 2; j++) k.r.bolt(o.x, o.y + dy, o.z, o.x + s * dist * f, o.y + (y2 - o.y) * f + dy, o.z + t * dist * f, 0.55, 0.13, c, al * (1 - q), v + j * 9, 2); }); }
  k.add(time + tl, (dt, _, e) => {
    const mv = e.t < time, f = min(1, e.t / time), u = k.ent(o.src), x = u ? u.x : o.x + s * dist * f, z = u ? u.z : o.z + t * dist * f, y = u ? u.y : k.floor(o.x + s * dist * f, o.y, o.z + t * dist * f), a = al * (mv ? 1 : 1 - (e.t - time) / tl);
    if (mv) for (let j = 0; j < 3; j++) { const q = (j - 1) * w * 0.3; tr[j].push(x + t * q - s * 0.2, y + dy + (j === 1 ? 0.35 : -0.15), z - s * q - t * 0.2, dt, tl); } else for (const q of tr) q.push(NaN_X, 0, 0, 0, tl);
    for (let j = 0; j < 3; j++) { tr[j].draw(k.r, j === 1 ? 0.34 : 0.2, c.m, a * 0.8, E.rb, E.rbAdd, tl, j); if (j === 1) tr[j].draw(k.r, 0.1, c.s, a, RB.soft, 0.9, tl); }
    if (sh && RIDE(sh)) { const I = SHAPES[sh], z0 = big * (I.ori === 'fwd' || I.ori === 'roll' ? 1.7 : 1.5) * (HEAVY(sh) || sh === 'bubble' || sh === 'cloud' ? 0.9 : 1); if (I.ori === 'tumble') aimDir(t, 0, -s, 0), aimDir(s * cos(e.t * 14), -sin(e.t * 14), t * cos(e.t * 14)); else if (I.ori === 'up') aimUp(o.rot); else if (I.ori === 'flat') aimDir(s, 0, t, 0, e.t * 16); else aimDir(s, 0, t, sh === 'needle' || sh === 'spear' ? e.t * 9 : 0); k.m.draw(sh, x + s * 0.3, y + dy, z + t * 0.3, z0, c, a * 0.75, 0.75, o.foe, HEAVY(sh) ? 0.15 : 0.5); if (sh === 'bubble') k.s.draw('sph', SH.bubble, x, y + dy, z, big, big, big, c, a, 0, 3); }
    if (mv) for (acc += dt * 46 * o.q; acc > 1; acc--) { k.fire(E.trail, x + (R() - 0.5) * w * 0.6, y + R() * h * 0.8, z + (R() - 0.5) * w * 0.6, c, 1.2, 1, al); const v = 3 + R() * 4; k.p.put(x + (R() - 0.5) * w, y + 0.2 + R() * h, z + (R() - 0.5) * w, -s * v, 0, -t * v, 0.25, 0.4, 0.2, S.streak, c.s.r, c.s.g, c.s.b, 0.7 * al, 0.9, 0, 0, 0, 0, 0.3); }
  }, () => { for (const q of tr) k.free(q); });
};
const NaN_X = 0;
export const blink: Fn = (k, o) => {
  const x2 = o.n('x2', o.x), y2 = o.n('y2', o.y), z2 = o.n('z2', o.z), c = o.c, al = o.al, h = max(1.6, k.height(o.src) * 1.1); for (const [x, y, z, d] of [[o.x, o.y, o.z, 0], [x2, y2, z2, 0.08]] as [number, number, number, number][]) { k.after(d, () => { rift(k, x, y, z, h, c, 0.5, al, o.rot, o.foe); k.fire(o.E.hit, x, y + h * 0.5, z, c, 1.2, o.q, al); k.p.fire(d ? SPARK : INWARD, x, y + h * 0.4, z, c, 1.3, o.q, al); k.ring(x, y, z, 1.6, c, 0.4, al * 0.8); if (o.sh) k.p.fire({ ...DEB, s: SHAPES[o.sh].spr }, x, y + 1, z, c, 1.2, o.q * 1.6, al); }); }
  k.add(0.3, (_, q) => { k.r.line(o.x, o.y + h * 0.5, o.z, x2, y2 + h * 0.5, z2, 0.4 * (1 - q), 0.5 * (1 - q), c.m, al * (1 - q) * 0.6, RB.streak, 0.8, 5); k.r.line(o.x, o.y + h * 0.5, o.z, x2, y2 + h * 0.5, z2, 0.06, 0.09, c.s, al * (1 - q), RB.core, 0.8); });
};
/** 竖直裂隙：朝镜头的狭缝 */
export const rift = (k: Kit, x: number, y: number, z: number, h: number, c: Col, dur: number, al: number, seed = 0, foe = 0) => k.add(dur, (_, q) => { const w = h * 0.36 * (q < 0.25 ? easeOut(q / 0.25) : 1 - ((q - 0.25) / 0.75) ** 2); aimUp(Math.atan2(k.cam.x - x, k.cam.z - z)); k.s.draw('quad', SH.slit, x, y + h * 0.5, z, w, h * 0.62, 1, c, al, q, seed, foe); k.g.draw(S.glow, x, y + h * 0.5, z, h * 1.6, c.m, al * 0.35 * (1 - q)); });
export const launch: Fn = (k, o) => {
  const up = o.n('up', 4), r0 = max(1.2, o.n('radius') || 1.4), r = min(r0, 2.2), c = o.c, al = o.al; k.ring(o.x, o.y, o.z, r0 * 1.4, c, 0.45, al * 0.8, o.foe); k.p.fire(DUST, o.x, o.y + 0.1, o.z, STEEL, r, o.q, al * 0.7); k.mark(DT.wind, o.x, o.y, o.z, r * 1.2, c, 0.9, { a: al * 0.8 }); const H = min(8, max(3, up * 1.1));
  k.add(0.75, (dt, q) => { const a = al * hump(q, 0.1, 0.4); aimUp(0); k.s.draw('cyl', SH.funnel, o.x, o.y, o.z, r * 0.9, H * easeOut(min(1, q * 2.4)), r * 0.9, c, a * 0.6, q, 3, 0, 0.75); for (let i = 0; i < 3; i++) { const f = (q * 1.5 + i * 0.3) % 1; hoop(k, o.x, o.y + f * H, o.z, r * (0.55 + f * 0.5), 0.05, c, a * (1 - f)); } if (q < 0.6) for (let i = 0; i < dt * 60 * o.q; i++) k.p.fire(i % 2 ? UPDRAFT : o.E.trail[0], o.x + (R() - 0.5) * r, o.y + 0.2, o.z + (R() - 0.5) * r, c, r * 0.8, 1, al); });
};
const UPDRAFT = { s: S.streak, n: 1, life: [0.35, 0.6] as [number, number], size: [0.4, 0.7] as [number, number], col: 's' as const, add: 0.85, dir: 'swirl' as const, r: 1, om: 6, rad: -0.4, up: [5, 9] as [number, number], str: 0.12 };

// ───────── 增益 / 召唤 / 墙 / 平台 ─────────
export const buff: Fn = (k, o) => {
  const r = o.n('radius'), who = o.s('who'), c = o.c, al = o.al, u = k.ent(o.src), x = u?.x ?? o.x, y = u?.y ?? o.y, z = u?.z ?? o.z, h = k.height(o.src);
  if (r > 0 && who !== 'self') { k.mark(DT.rune, x, y, z, min(r, 9), c, 0.95, { a: al * 0.75, p1: 2, foe: o.foe, in: 0.12 }); k.ring(x, y, z, r, c, 0.6, al * 0.7, o.foe); k.p.fire(RUNES, x, y + 0.2, z, c, min(r, 5) * 0.6, o.q, al); }
  else { const last = buffAt.get(o.src) ?? -9; if (k.time - last < 0.35) { k.fire(o.E.rise, x, y, z, c, 0.8, o.q * 0.4, al); return; } buffAt.set(o.src, k.time); if (buffAt.size > 200) buffAt.clear(); k.mark(DT.rune, x, y, z, max(1.1, h * 0.75), c, 0.8, { a: al * 0.8, p1: 0, foe: o.foe }); }
  const R0 = max(0.7, h * 0.42); k.add(0.7, (_, q) => { const e = k.ent(o.src), px = e?.x ?? x, py = e?.y ?? y, pz = e?.z ?? z, a = al * (1 - q); hoop(k, px, py + 0.1 + h * 1.15 * easeOut(q), pz, R0 * (1.15 - q * 0.25), 0.055, c, a); hoop(k, px, py + h * 0.9 * easeOut(max(0, q - 0.14)), pz, R0 * 1.25, 0.035, c, a * 0.7, 0.2, q * 5); aimUp(q); k.s.draw('cyl', SH.pillar, px, py, pz, R0 * 1.15, h * 1.5, R0 * 1.15, c, a * 0.45, q, 2); }); k.fire(o.E.rise, x, y, z, c, max(0.8, h * 0.5), o.q * 0.8, al);
};
const buffAt = new Map<number, number>();
export const summon: Fn = (k, o) => {
  const c = o.c, al = o.al, r = o.s('kind') === 'totem' ? 1.5 : 1.3, y = k.floor(o.x, o.y, o.z), sh = o.sh; k.mark(DT.rune, o.x, y, o.z, r, c, 1.2, { a: al, p1: 1, foe: o.foe, in: 0.1 }); k.ring(o.x, y, o.z, r * 1.3, c, 0.5, al * 0.8, o.foe); pillar(k, o.x, y, o.z, r * 0.7, 4.2, c, 0.7, al * 0.8, o.foe); k.p.fire(INWARD, o.x, y + 0.6, o.z, c, 1.6, o.q, al); k.p.fire(RUNES, o.x, y + 0.1, o.z, c, r, o.q, al); k.after(0.12, () => k.fire(o.E.burst, o.x, y + 0.4, o.z, c, 0.8, o.q * 0.6, al));
  if (sh) ghost(k, sh, o.x, y + 0.9, o.z, 1.7, c, 0.75, { al: al * 0.7, rise: 1.3, spin: 3, ghost: 0.8, foe: o.foe });
};
export const wall: Fn = (k, o) => {
  const L = o.n('length', 5), h = o.n('height', 2.4), px = cos(o.rot), pz = -sin(o.rot), c = o.c, n = Math.ceil(L / 0.9), y0 = o.y; k.mark(DT.line, o.x, y0, o.z, 0.9, c, 0.9, { hz: L / 2, rot: o.rot + PI / 2, a: o.al * 0.4, p1: 0 });
  for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * (L / n), x = o.x + px * d, z = o.z + pz * d, y = k.floor(x, y0, z); k.after(Math.abs(d) * 0.03, () => { k.p.fire(DUST, x, y + 0.1, z, o.E.i === 6 ? c : STEEL, 0.7, o.q * 0.5, o.al * 0.8); k.fire(o.E.hit, x, y + h * 0.4, z, c, 1.1, o.q * 0.6, o.al); k.p.fire(MOTE, x, y + 0.3, z, c, 0.8, o.q * 0.5, o.al); }); } k.shake(0.08, o.x, o.z, 12);
  k.add(0.5, (_, q) => { const f = easeOut(q); k.r.line(o.x - px * L / 2, y0 + h * f, o.z - pz * L / 2, o.x + px * L / 2, y0 + h * f, o.z + pz * L / 2, 0.12, 0.12, c.s, o.al * (1 - q), RB.core, 0.9, 8); }); k.ids.delete(o.id);
};
const PLAT: Record<string, [Col, number]> = { ice: [EC.ice, DT.ice], cloud: [STEEL, DT.shock], vine: [EC.wood, DT.carpet], light: [EC.light, DT.rune], rock: [EC.rock, DT.crack] };
export const platform: Fn = (k, o) => {
  const kind = o.s('kind') ?? 'ice', r = o.n('radius', 2), [c, d] = PLAT[kind] ?? PLAT.ice; k.ring(o.x, o.y, o.z, r * 1.25, c, 0.5, o.al * 0.9); if (d !== DT.shock) k.mark(d, o.x, o.y, o.z, r, c, 0.9, { a: o.al * 0.7, p1: 2, lift: 0.06 }); const E = kind === 'cloud' ? null : o.E; if (E) k.fire(E.hit, o.x, o.y + 0.3, o.z, c, r * 0.6, o.q, o.al); k.p.fire(kind === 'cloud' ? PUFF : DUST, o.x, o.y, o.z, c, r * 0.8, o.q, o.al); if (kind === 'ice') spikes(k, 'xspike', o.x, o.y, o.z, r, 6, c, { h: 0.6, rim: 0.9, dur: 0.6, al: o.al }); else if (kind === 'vine') spikes(k, 'xthorn', o.x, o.y, o.z, r, 5, c, { h: 0.8, rim: 0.85, dur: 0.7, al: o.al }); else if (kind === 'light') pillar(k, o.x, o.y, o.z, r * 0.8, 2.4, c, 0.6, o.al * 0.7); else if (kind === 'rock') fling(k, 'rock', o.x, o.y, o.z, 6, c, { v: r * 1.6, up: 3.5, size: 0.35, r: r * 0.7 });
};
const PUFF = { s: S.smoke, n: 12, life: [0.6, 1.1] as [number, number], size: [0.7, 1.3] as [number, number], grow: 1.6, col: 's' as const, a: 0.6, v: [0.5, 1.8] as [number, number], dir: 'ring' as const, up: [0, 0.5] as [number, number], drag: 2, r: 0.8, spin: 0.5 };
export { HEAL, dome };

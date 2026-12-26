// 拆招与战斗反馈。原则：每个只讲一件事，时长不过一秒，不挡鱼。完美=墨环+弦光；破势=留白+水爆；断线=抽打+线头。
import type { C, Kit } from './kit';
import { line, wind } from './kit';
import { bubbles, splash, WHITE } from './water';
import { fire, ice, thunder, water } from './elem_a';
import { blood, gold, inkE, windE } from './elem_b';
import { iron, sound, spirit, wood } from './elem_c';
import { glint, halo, haze, INK, inkBack, mid, motes, ORI, P0, P1, rnd, rr, rs, sph, TEX, toCam } from './style';
import { SH } from './shards';
import type { C3 } from './core';

const P = (c: C) => ({ x: c.x, y: c.y, z: c.z }), PALE: C3 = [1.7, 1.75, 1.6], AMB: C3 = [0.5, 0.42, 0.25];
/** 镜头的右与上：反馈都摆在画面平面里 */
const basis = (c: C): [C3, C3] => { const d = toCam(c.x, c.y, c.z), l = Math.hypot(d[0], d[2]) || 1, r: C3 = [d[2] / l, 0, -d[0] / l]; return [r, [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]]; };
const at = (c: C, r: C3, u: C3, x: number, y: number): C3 => [c.x + r[0] * x + u[0] * y, c.y + r[1] * x + u[1] * y, c.z + r[2] * x + u[2] * y];
const enso = (k: Kit, c: C, s: number, life: number, a = 0.95, t0 = 0, grow = 0.3) => k.emit(1, { ...P(c), tex: TEX.enso, s0: s * grow, s1: s, ease: 0.16, t0, life, a, ero: 1, fin: 0, fout: 0.22, glow: 1, c0: INK, rot: rnd() * 6.3, spin: -0.7 }, undefined, true);
const slash = (k: Kit, a: C3, b: C3, w: number, t0: number, c: C3, core: C3) => { const m = line(a, b, 7); k.ribbon({ tex: TEX.brush, w: w * 2.3, c: INK, glow: 1, occl: 1, a: 0.92, t0, life: 0.6, grow: 0.07, prof: 1, ero: 1, fout: 0.2, rep: 1 }, m); k.ribbon({ tex: -1, w, c, core, occl: 0.4, t0: t0 + 0.015, life: 0.3, grow: 0.07, tail: 0.12, prof: 1 }, m); };

export const FEED: Record<string, (k: Kit, c: C) => void> = {
  /** 一瞬的墨环 + 弦光 */
  perfect(k, c) { const S = c.S, [r, u] = basis(c), a = P0(c); enso(k, c, S * 1.5, 0.75); haze(k, ...a, S * 1.5, [0.5, 0.5, 0.42], 0.55, 0.16);
    k.ribbon({ tex: -1, w: S * 0.12, c: AMB, core: PALE, occl: 0.25, life: 0.8, grow: 0.05, prof: 1, fin: 0, fout: 0.3, mode: 1, amp: S * 0.26, waves: 2, speed: 42 }, line(at(c, r, u, -S * 2.6, 0), at(c, r, u, S * 2.6, 0), 5));
    k.ribbon({ tex: -1, w: S * 0.05, c: AMB, core: PALE, occl: 0.2, a: 0.7, t0: 0.03, life: 0.7, grow: 0.05, prof: 1, fin: 0, fout: 0.3, mode: 1, amp: S * 0.16, waves: 5, speed: 60 }, line(at(c, r, u, -S * 2, 0), at(c, r, u, S * 2, 0), 5));
    halo(k, ...a, { r0: S * 0.3, r1: S * 1.9, ease: 0.35, w0: S * 0.05, w1: S * 0.02, life: 0.45, c: [0.2, 0.18, 0.12], core: PALE, a: 0.8, fout: 0.2 }); glint(k, ...a, S * 1.1, [2, 1.9, 1.5], 0, 0.22);
    motes(k, c, 10, { c0: [2, 1.6, 0.8], c1: [0.8, 0.4, 0.1], s0: S * 0.035, s1: 0, life: 0.8 }, S * 3.4); },
  good(k, c) { const S = c.S, [r, u] = basis(c); enso(k, c, S * 1.05, 0.55, 0.6); k.ribbon({ tex: -1, w: S * 0.07, c: AMB, core: [1.1, 1.1, 1], occl: 0.2, a: 0.85, life: 0.55, grow: 0.05, prof: 1, fin: 0, fout: 0.3, mode: 1, amp: S * 0.14, waves: 3, speed: 46 }, line(at(c, r, u, -S * 1.5, 0), at(c, r, u, S * 1.5, 0), 5)); glint(k, ...P0(c), S * 0.6, [1.1, 1.1, 1], 0, 0.16); },
  /** 失手：一笔枯墨耷拉下去，墨点往下掉 */
  miss(k, c) { const S = c.S, [r, u] = basis(c); k.ribbon({ tex: TEX.brush, w: S * 0.2, c: [0.05, 0.02, 0.022], glow: 1, occl: 1, a: 0.9, life: 0.85, grow: 0.14, prof: 0, ero: 1, fout: 0.25, rep: 1 }, line(at(c, r, u, -S * 1.1, S * 0.2), at(c, r, u, S * 1.1, -S * 0.25), 7, (t) => [0, -Math.sin(t * 3.14) * S * 0.12 - t * t * S * 0.15, 0]));
    k.emit(9, { tex: TEX.bead, ori: ORI.vel, glow: 0.6, c0: [0.06, 0.02, 0.022], g: c.under ? 1.5 : 7, stretch: 0.06, asp: 0.6, life: 0.8, fin: 0, fout: 0.7, sea: c.under ? 0 : 1 }, (q, f) => { const p = at(c, r, u, S * (f * 2 - 1), rs() * S * 0.1); q.x = p[0]; q.y = p[1]; q.z = p[2]; q.vy = rr(-0.3, 0.8) * S; q.s0 = q.s1 = S * rr(0.02, 0.05); q.t0 = rnd() * 0.15; }); haze(k, ...P0(c), S * 0.9, [0.16, 0.02, 0.015], 0.6, 0.35); },
  /** 破势：海面炸开、冲击环、短暂留白，墨线从中心迸出 */
  break(k, c) { const S = c.S * 1.15, a = P0(c), [r, u] = basis(c); k.emit(1, { ...P(c), tex: TEX.soft, s0: S * 3.4, s1: S * 4.2, life: 0.2, glow: 1, occl: 1, c0: [1.15, 1.15, 1.1], a: 0.97, fin: 0, fout: 0.35 }, undefined, true);
    for (let i = 0; i < 13; i++) { const an = (i / 13) * 6.283 + rs() * 0.34, l = rnd(), r0 = S * rr(0.5, 1), r1 = r0 + S * (0.3 + 1.9 * l * l); k.ribbon({ tex: TEX.brush, w: S * (0.022 + 0.06 * l * rnd()), c: INK, glow: 1, occl: 1, a: 0.85, t0: 0.03 + rnd() * 0.03, life: 0.42, grow: 0.07, tail: 0.14, prof: 1, rep: 1, ero: 1, fout: 0.3 }, line(at(c, r, u, Math.cos(an) * r0, Math.sin(an) * r0), at(c, r, u, Math.cos(an) * r1, Math.sin(an) * r1), 3)); }
    halo(k, ...a, { t0: 0.04, r0: S * 0.4, r1: S * 3.4, ease: 0.4, w0: S * 0.12, w1: S * 0.4, life: 0.42, c: [0.2, 0.24, 0.26], core: [1.1, 1.15, 1.1], a: 0.55, fout: 0.1 });
    if (!c.under || c.sea - c.y < S * 4) { const cc = { ...c, y: c.sea }; k.later(0.05, () => { splash(k, cc, S * 2.6); k.sheet({ x: c.x, y: c.sea, z: c.z, r: S * 0.9, vr: S * 5.5, vy: 2.8 * Math.sqrt(S), T: 0.4, white: 0.6, jag: 0.4, drag: 0.8, rep: 7 }); }); k.decal({ x: c.x, y: c.sea, z: c.z, t0: 0.05, map: 2, r0: S * 0.5, r1: S * 5, ease: 0.5, w0: S * 0.2, w1: S * 0.8, life: 0.8, glow: 0.4, occl: 0.4, c: WHITE, core: [0.8, 0.85, 0.85], a: 0.55, fout: 0.1 }); k.decal({ x: c.x, y: c.sea, z: c.z, t0: 0.1, tex: TEX.foam, map: 4, rep: Math.min(3.4, 1 + S * 0.6), r0: S * 0.8, r1: S * 3.3, ease: 0.4, w0: S * 0.6, w1: S * 2.6, life: 2.2, a: 0.7, ero: 1, fout: 0.1, c: WHITE, rot: rnd() }); }
    if (c.under) bubbles(k, c, 40, S, 1.2); k.flash(...a, [1, 1, 0.95], 60 * S, 0.3); },
  /** 断线：弦从断处往两头抽回，线头飘落。at 为断点，to 为竿梢 */
  snap(k, c) { const S = c.S, a = P0(c), b = P1(c), u0 = k.under; k.under = false; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(L, S * 3.2), d: C3 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], LN = { tex: -1, c: [0.45, 0.42, 0.34] as C3, core: [1.25, 1.2, 1.05] as C3, occl: 0.5, a: 0.95 };
    glint(k, ...a, S * 1.2, [2, 1.8, 1.3], 0, 0.16); halo(k, ...a, { r0: S * 0.05, r1: S * 0.9, w0: S * 0.05, w1: S * 0.03, life: 0.28, c: [0.2, 0.17, 0.1], core: PALE, a: 0.9 });
    for (const s of [1, -1]) { const e = s > 0 ? n : n * 0.7; for (let g = 0; g < 3; g++) k.ribbon({ ...LN, w: S * 0.05, a: 0.55 - g * 0.17, t0: g * 0.03, life: 0.3, grow: 0.05, tail: 0.1, prof: 2, mode: 3, amp: S * (0.5 + g * 0.2), waves: 7, speed: -34 * s, fout: 0.3 }, line([a[0] + d[0] * e * s, a[1] + d[1] * e * s, a[2] + d[2] * e * s], a, 9)); // 抽打的残影
      k.strand([a[0] + d[0] * e * s, a[1] + d[1] * e * s, a[2] + d[2] * e * s, ...a], [d[0] * s * S * 9, S * 3.6, d[2] * s * S * 9], 2.1, S * 0.028, LN, S * 9); }
    const w = wind(); for (let i = 0; i < 4; i++) { const m = mid(a, b, rnd() * 0.3), q = sph(0.5), l = S * rr(0.25, 0.6); k.strand([m[0], m[1], m[2], m[0] + q[0] * l, m[1] + q[1] * l, m[2] + q[2] * l], [q[0] * S * 2 + w[0] * 0.2, S * rr(0.6, 2), q[2] * S * 2 + w[1] * 0.2], rr(1.4, 2.2), S * 0.02, LN, S * 3); }
    k.emit(12, { x: a[0], y: a[1], z: a[2], tex: TEX.spark, ori: ORI.vel, glow: 1, occl: 0, c0: PALE, c1: AMB, drag: 4, g: 3, stretch: 0.04, asp: 0.3, fin: 0, life: 0.4 }, (q) => { const f = sph(), v = S * rr(2, 6); q.vx = f[0] * v; q.vy = f[1] * v; q.vz = f[2] * v; q.s0 = q.s1 = S * rr(0.03, 0.06); }); k.under = u0; },
  /** 暴击：两道交叉的利落刀笔 */
  crit(k, c) { const S = c.S, [r, u] = basis(c), t = rs() * 0.25; const X = (an: number, l: number, t0: number) => slash(k, at(c, r, u, -Math.cos(an) * l, -Math.sin(an) * l), at(c, r, u, Math.cos(an) * l, Math.sin(an) * l), S * 0.13, t0, [1.1, 0.4, 0.08], [2.6, 2, 1.1]); X(0.62 + t, S * 1.5, 0); X(-0.72 + t, S * 1.25, 0.07); glint(k, ...P0(c), S * 1.2, [2.2, 1.7, 0.9], 0.07, 0.22);
    k.shard(9, { ...P(c), kind: SH.scale, c: [0.95, 0.58, 0.16], glow: 0.2, g: c.under ? 1 : 5, drag: 2, life: 1, fade: 0.4 }, (h) => { const d = sph(0.2), v = S * rr(2.4, 5); h.vx = d[0] * v; h.vy = d[1] * v; h.vz = d[2] * v; h.ax = d[1]; h.ay = d[2]; h.az = d[0]; h.len = h.wid = S * rr(0.05, 0.1); h.spin = rs() * 12; }); },
  /** 先机：来势还没露字就已应上——光往里收，一点亮 */
  early(k, c) { const S = c.S, a = P0(c); for (let i = 0; i < 3; i++) halo(k, ...a, { t0: i * 0.05, r0: S * (1.8 - i * 0.2), r1: S * 0.12, ease: 0.75, w0: S * 0.05, w1: S * 0.03, life: 0.34, c: [0.03, 0.2, 0.22], core: [0.5, 1.5, 1.4], a: 0.9, fout: 0.8 }); k.emit(14, { ...P(c), tex: TEX.wisp, ori: ORI.vel, glow: 1, occl: 0, c0: [0.5, 1.6, 1.5], life: 0.32, asp: 0.3, fin: 0.1, fout: 0.8, drag: 0 }, (q, f) => { const [r, u] = basis(c), an = f * 6.283, p = at(c, r, u, Math.cos(an) * S * 1.7, Math.sin(an) * S * 1.7); q.x = p[0]; q.y = p[1]; q.z = p[2]; q.vx = (c.x - p[0]) * 2.9; q.vy = (c.y - p[1]) * 2.9; q.vz = (c.z - p[2]) * 2.9; q.s0 = S * 0.22; q.s1 = S * 0.1; }); glint(k, ...a, S * 1.4, [0.9, 2, 1.9], 0.33, 0.3); haze(k, ...a, S * 0.9, [0.05, 0.4, 0.4], 0.7, 0.4, 0.3); },
  /** 起鱼：水帘甩开、鳞光漫天；v>1 为完美起鱼 */
  landed(k, c) { const S = c.S; if (!c.under) splash(k, { ...c, y: c.sea }, S * 1.2); gold['burst'](k, { ...c, S: S * 0.55, y: c.y + S * 0.4 }); if (c.v > 1) { FEED.perfect!(k, { ...c, y: c.y + S * 0.4 }); gold.rain(k, { ...c, y: c.sea }); } },
  /** 连环：水面先往下收成漩，再从里头炸开 */
  chain(k, c) { const S = c.S * 1.2, y = c.sea; k.decal({ x: c.x, y, z: c.z, tex: TEX.vortex, map: 0, r0: S * 3, r1: S * 0.7, ease: 1.3, life: 0.5, spin: -9, a: 0.95, c: [0.02, 0.1, 0.12], core: [0.8, 0.9, 0.9], fin: 0.2, fout: 0.9 }); for (let i = 0; i < 2; i++) k.decal({ x: c.x, y, z: c.z, tex: TEX.foam, map: 1, rep: 7, t0: i * 0.1, r0: S * (2.8 - i * 0.6), r1: S * 0.5, ease: 1.2, w0: S * 0.4, w1: S * 0.25, life: 0.45, a: 0.9, c: WHITE, fout: 0.9 });
    k.emit(26, { tex: TEX.spray, c0: WHITE, ero: 0.9, life: 0.5, fin: 0.1, fout: 0.75, g: -1 }, (q, f) => { const a = f * 6.283, R = S * rr(1.8, 2.8); q.x = c.x + Math.cos(a) * R; q.z = c.z + Math.sin(a) * R; q.y = y + S * 0.05; q.vx = -Math.cos(a) * R * 1.8; q.vz = -Math.sin(a) * R * 1.8; q.cx = c.x - q.x; q.cz = c.z - q.z; q.swirl = -3; q.s0 = S * 0.16; q.s1 = S * 0.36; q.rot = rnd() * 6; });
    k.later(0.46, () => { const cc = { ...c, y }; splash(k, cc, S * 3.2); water.ring(k, { ...cc, S }); halo(k, c.x, y + S * 0.8, c.z, { r0: S * 0.3, r1: S * 3, w0: S * 0.2, w1: S * 0.5, life: 0.4, c: [0.2, 0.3, 0.32], core: [1.2, 1.4, 1.4], a: 0.7 }); }); },
  nibble(k, c) { const u = k.under; k.under = false; for (let i = 0; i < 2; i++) k.decal({ x: c.x, y: c.sea, z: c.z, map: 3, t0: i * 0.16, r0: 0.04, r1: 0.5 + 0.3 * c.v, ease: 0.6, w0: 0.04, w1: 0.09, life: 0.9, a: 0.4, rep: 1 }); k.sea.disturb?.(c.x, c.z, 0.35, 0.25); k.under = u; },
  bite(k, c) { FEED.nibble!(k, c); splash(k, { ...c, y: c.sea }, 0.35 * c.v); glint(k, c.x, c.sea + 0.15, c.z, 0.5, [1.6, 1.6, 1.4], 0, 0.2); },
  tell(k, c) { const S = c.S; glint(k, ...P0(c), S * 0.7, c.col ? [c.col[0] * 2.5, c.col[1] * 2.5, c.col[2] * 2.5] : [1.8, 0.5, 0.25], 0, 0.35); halo(k, ...P0(c), { r0: S * 1.1, r1: S * 0.25, ease: 0.8, w0: S * 0.03, w1: S * 0.05, life: 0.4, c: [0.2, 0.03, 0.02], core: [1.5, 0.5, 0.3], a: 0.7, fout: 0.8 }); },
  strike(k, c) { const S = c.S, [r, u] = basis(c); slash(k, at(c, r, u, -S * 0.7, -S * 0.5), at(c, r, u, S * 0.7, S * 0.5), S * 0.08, 0, [0.5, 0.45, 0.35], [1.8, 1.7, 1.4]); glint(k, ...P0(c), S * 0.6, [1.5, 1.4, 1.1]); },
  hurt(k, c) { const S = c.S; k.emit(1, { ...P(c), tex: TEX.splat, s0: S * 0.3, s1: S * 0.85, ease: 0.15, life: 0.55, glow: 0.4, c0: [0.36, 0.015, 0.015], ero: 1, fout: 0.2, fin: 0, rot: rnd() * 6 }, undefined, true); haze(k, ...P0(c), S * 0.9, [0.35, 0.02, 0.01], 0.6, 0.35); },
  heal(k, c) { const S = c.S; k.emit(18, { tex: TEX.soft, glow: 1, occl: 0, c0: [0.7, 1.7, 0.8], c1: [0.1, 0.5, 0.25], g: -0.6, drag: 1, turb: S * 0.15, fout: 0.5, life: 1.2 }, (q) => { const a = rnd() * 6.283, R = S * rr(0.3, 0.9); q.x = c.x + Math.cos(a) * R; q.z = c.z + Math.sin(a) * R; q.y = c.y - S * 0.3 + rnd() * S * 0.4; q.vy = S * rr(0.5, 1.2); q.s0 = S * rr(0.02, 0.05); q.s1 = 0; q.t0 = rnd() * 0.3; }); haze(k, ...P0(c), S, [0.08, 0.3, 0.14], 0.7, 0.8); },
  stage(k, c) { const S = c.S * 1.2; inkE.ring(k, { ...c, S }); enso(k, c, S * 1.8, 1, 0.9); sound.burst(k, { ...c, S: S * 0.8 }); },
  song(k, c) { sound.burst(k, c); sound.ring(k, c); },
  crash(k, c) { const S = c.S; iron.burst(k, c); if (!c.under) splash(k, { ...c, y: c.sea }, S * 1.4); wood.shatter(k, { ...c, S: S * 0.7 }); },
  steal(k, c) { FEED.chain!(k, c); blood.burst(k, c); },
  flash(k, c) { const S = c.S, q = c.col ?? [0.8, 0.8, 0.7]; inkBack(k, c, S * 0.7, 0.4, 0.6); glint(k, ...P0(c), S * 1.1, [q[0] * 2.2, q[1] * 2.2, q[2] * 2.2]); haze(k, ...P0(c), S * 1.1, q, 0.5, 0.35); motes(k, c, 12, { c0: [q[0] * 2, q[1] * 2, q[2] * 2], s0: S * 0.04, s1: 0, life: 0.7 }, S * 3); },
};
export const ELEMS = { thunder, ice, water, fire, wind: windE, blood, ink: inkE, gold, spirit, sound, iron, wood } as const;

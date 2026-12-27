// 拆招与战斗反馈。原则：每个只讲一件事，时长不过一秒，主体图形是环与放射，中间留空不挡鱼。
// 完美 = 弦亮一下 + 两圈音波环 + 水面均衡器；破势 = 爆炸贴纸 + 两圈柱子顶出水面 + 彩纸；失手 = 叉 + 掉下来的碎音符；断线 = 抽打 + 线头。
import type { C, Kit } from './kit';
import { line, wind } from './kit';
import { bubbles, splash, WHITE } from './water';
import { fire, ice, thunder, water } from './elem_a';
import { blood, gold, inkE, windE } from './elem_b';
import { iron, sound, spirit, wood } from './elem_c';
import { AQUA, basis, columns, confettiAt, CORAL, dots, fling, glint, haze, HOT, INK, inPlane, LIME, mid, P0, P1, PAPER, pop, POPS, push, rnd, rr, rs, seaEq, seaSonic, sonic, sph, SUN, TEX, toCam, VIO, vinyl } from './style';
import type { C3 } from './core';

const P = (c: C) => ({ x: c.x, y: c.y, z: c.z }), PALE: C3 = [1.9, 1.95, 2], NOTES = [TEX.note, TEX.notes2] as const;
/** 被拨响的弦：一条亮弦带驻波横过画面 */
const chord = (k: Kit, c: C, S: number, w: number, col: C3, o: { t0?: number; amp?: number; waves?: number; life?: number; tilt?: number } = {}) => { const [r, u] = basis(c.x, c.y, c.z), t = o.tilt ?? 0; k.ribbon({ tex: -1, w, c: [col[0] * 1.6, col[1] * 1.6, col[2] * 1.6], core: PALE, occl: 0.45, t0: o.t0 ?? 0, life: o.life ?? 0.7, grow: 0.05, prof: 1, fin: 0, fout: 0.35, mode: 1, amp: o.amp ?? S * 0.2, waves: o.waves ?? 3, speed: 46 }, line(inPlane(c, r, u, -S, -S * t), inPlane(c, r, u, S, S * t), 5)); };
/** 干脆的一划：深底托着亮色 */
const slash = (k: Kit, a: C3, b: C3, w: number, t0: number, c: C3) => { const V = toCam(a[0], a[1], a[2]), d: C3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), n: C3 = [(d[1] * V[2] - d[2] * V[1]) / L, (d[2] * V[0] - d[0] * V[2]) / L, (d[0] * V[1] - d[1] * V[0]) / L], m = line(a, b, 9, (u) => { const q = 4 * u * (1 - u) * L * 0.1; return [n[0] * q, n[1] * q, n[2] * q]; }); k.ribbon({ tex: -1, w: w * 1.5, c: INK, core: INK, glow: 1, occl: 1, a: 0.95, t0, life: 0.4, grow: 0.06, prof: 1, fin: 0, fout: 0.55 }, m); k.ribbon({ tex: -1, w, c, core: PAPER, glow: 1, occl: 1, t0: t0 + 0.012, life: 0.36, grow: 0.06, prof: 1, fin: 0, fout: 0.55 }, m); };
/** 放射线：四周一圈短芒，中间是空的 */
const rays = (k: Kit, c: C, s: number, col: C3, o: { t0?: number; life?: number; a?: number } = {}) => k.emit(1, { ...push(c.x, c.y, c.z, -s * 0.2), tex: TEX.rays, s0: s * 0.55, s1: s, ease: 0.3, t0: o.t0 ?? 0, life: o.life ?? 0.32, glow: 1, occl: 1, a: o.a ?? 0.95, c0: col, fin: 0, fout: 0.45, rot: rnd() * 6 }, undefined, true);

export const FEED: Record<string, (k: Kit, c: C) => void> = {
  perfect(k, c) {
    const S = c.S, a = P0(c); rays(k, c, S * 2.3, SUN); glint(k, ...a, S * 1.5, PALE, 0, 0.22); haze(k, ...a, S * 1.6, [0.5, 0.45, 0.15], 0.6, 0.2);
    sonic(k, ...a, S * 0.5, S * 1.75, HOT, { life: 0.5 }, 20); sonic(k, ...a, S * 0.4, S * 2.45, AQUA, { t0: 0.08, life: 0.55, spin: -0.8 }, 32);
    chord(k, c, S * 2.7, S * 0.11, AQUA, { amp: S * 0.3, waves: 2 }); chord(k, c, S * 2.2, S * 0.05, SUN, { t0: 0.03, amp: S * 0.18, waves: 5 });
    fling(k, ...a, S * 1.1, 9, S * 4.4, [TEX.star, TEX.note, TEX.star], [SUN, HOT, AQUA, PAPER]);
    if (!c.under) { seaEq(k, c, S * 2.6, HOT, SUN, { t0: 0.04, life: 1 }, 36); columns(k, c, S * 1.9, 16, S * 0.85, S * 0.2, HOT, SUN, { t0: 0.05, stagger: 0.12, life: 0.85 }); } },
  good(k, c) { const S = c.S, a = P0(c); sonic(k, ...a, S * 0.4, S * 1.5, AQUA, { life: 0.45 }, 20); chord(k, c, S * 1.7, S * 0.07, AQUA, { amp: S * 0.15, life: 0.5 }); glint(k, ...a, S * 0.8, [1.2, 1.3, 1.3], 0, 0.16); fling(k, ...a, S * 1.7, 4, S * 3.6, NOTES, [AQUA, SUN]); if (!c.under) seaSonic(k, c, S * 0.6, S * 2, AQUA, { life: 0.6, a: 0.7 }); },
  miss(k, c) { const S = c.S, [r, u] = basis(c.x, c.y, c.z), G: C3 = [0.34, 0.3, 0.55]; pop(k, TEX.cross, ...P0(c), S * 0.5, G, { life: 0.6 });
    k.ribbon({ tex: TEX.swoosh, w: S * 0.12, c: G, glow: 1, occl: 1, a: 0.95, life: 0.75, grow: 0.12, prof: 0, fout: 0.55, rep: 1 }, line(inPlane(c, r, u, -S * 1.2, S * 0.25), inPlane(c, r, u, S * 1.2, -S * 0.3), 7, (t) => [0, -Math.sin(t * 3.14) * S * 0.14 - t * t * S * 0.2, 0]));
    k.emit(5, { tex: TEX.gBlood, glow: 1, occl: 1, c0: G, g: c.under ? 1.5 : 6, life: 0.85, fin: 0.02, fout: 0.75, sea: c.under ? 0 : 1, ease: -0.2 }, (q, f) => { const p = inPlane(c, r, u, S * (f * 2 - 0.9), rs() * S * 0.15); q.x = p[0]; q.y = p[1]; q.z = p[2]; q.vy = rr(0.4, 1.6) * S; q.s0 = 0; q.s1 = S * rr(0.09, 0.15); q.t0 = rnd() * 0.12; q.rot = rs(); q.spin = rs() * 5; }); },
  break(k, c) {
    const S = c.S * 1.15, a = P0(c); k.emit(1, { ...push(...a, -S * 0.9), tex: TEX.pow, s0: S * 1.2, s1: S * 2.7, ease: -0.35, life: 0.5, glow: 1, occl: 1, c0: SUN, fin: 0, fout: 0.72, rot: rs() * 0.3, spin: 0.3 }, undefined, true);
    dots(k, ...a, S * 3.4, HOT, { t0: 0.02, life: 0.5 }); rays(k, c, S * 4, PAPER, { life: 0.36 }); rays(k, c, S * 3.4, AQUA, { t0: 0.06, life: 0.4 });
    sonic(k, ...a, S * 0.6, S * 2.6, HOT, { life: 0.55 }, 24); sonic(k, ...a, S * 0.5, S * 3.6, AQUA, { t0: 0.07, life: 0.6, spin: -0.7 }, 36); sonic(k, ...a, S * 0.4, S * 4.6, VIO, { t0: 0.14, life: 0.65 }, 48);
    confettiAt(k, ...a, Math.max(0.7, S), 42, S * 5.5 + 2, POPS, 0.9); fling(k, ...a, S * 1.3, 14, S * 5.5, [TEX.note, TEX.star, TEX.notes2, TEX.gThunder], POPS, { life: 1.3 });
    if (!c.under || c.sea - c.y < S * 4) { const cc = { ...c, y: c.sea, under: false }, u = k.under; k.under = false;
      columns(k, cc, S * 1.75, 22, S * 1.9, S * 0.3, HOT, SUN, { t0: 0.05, stagger: 0.1, life: 1.35 }); columns(k, cc, S * 2.7, 30, S * 1.15, S * 0.27, VIO, AQUA, { t0: 0.14, stagger: 0.14, life: 1.25, a0: 0.1 });
      seaSonic(k, cc, S * 0.8, S * 6, PAPER, { t0: 0.06, life: 1, a: 0.85 }, 64); seaEq(k, cc, S * 4.4, AQUA, HOT, { t0: 0.18, life: 1.6 }, 72);
      k.later(0.05, () => { splash(k, cc, S * 2.6); k.sheet({ x: c.x, y: c.sea, z: c.z, r: S * 0.9, vr: S * 5.5, vy: 2.8 * Math.sqrt(S), T: 0.4, white: 0.6, jag: 0.4, drag: 0.8, rep: 7 }); });
      k.decal({ x: c.x, y: c.sea, z: c.z, t0: 0.1, tex: TEX.foam, map: 4, rep: Math.min(3.4, 1 + S * 0.6), r0: S * 0.8, r1: S * 3.3, ease: 0.4, w0: S * 0.6, w1: S * 2.6, life: 2.2, a: 0.7, ero: 1, fout: 0.1, c: WHITE, rot: rnd() }); k.under = u; }
    if (c.under) bubbles(k, c, 40, S, 1.2); k.flash(...a, [1, 0.7, 0.8], 60 * S, 0.3); },
  /** 断线：弦从断处往两头抽回，线头飘落。at 为断点，to 为竿梢 */
  snap(k, c) { const S = c.S, a = P0(c), b = P1(c), u0 = k.under; k.under = false; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(L, S * 3.2), d: C3 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], LN = { tex: -1, c: [1.3, 0.16, 0.12] as C3, core: [1.7, 1.5, 1.5] as C3, occl: 0.6, a: 0.95 };
    dots(k, ...a, S * 1.9, CORAL, { life: 0.5 }); k.emit(1, { ...push(...a, -S * 0.3), tex: TEX.pow, s0: S * 0.3, s1: S * 0.95, ease: -0.3, life: 0.36, glow: 1, occl: 1, c0: CORAL, fin: 0, fout: 0.65, rot: rnd() }, undefined, true); if (!c.under) columns(k, { ...c, y: c.sea }, S * 1.5, 18, S * 1.2, S * 0.24, INK, CORAL, { life: 0.8, rate: 2 });
    glint(k, ...a, S * 1.4, PALE, 0, 0.16); sonic(k, ...a, S * 0.1, S * 1.6, CORAL, { life: 0.45 }, 12); rays(k, c, S * 1.6, PAPER, { life: 0.22 }); pop(k, TEX.gBlood, a[0], a[1] + S * 0.55, a[2], S * 0.36, CORAL, { t0: 0.05, life: 0.9, vy: S * 0.7, drag: 1.5 });
    for (const s of [1, -1]) { const e = s > 0 ? n : n * 0.7; for (let g = 0; g < 3; g++) k.ribbon({ ...LN, w: S * 0.05, a: 0.55 - g * 0.17, t0: g * 0.03, life: 0.3, grow: 0.05, tail: 0.1, prof: 2, mode: 3, amp: S * (0.5 + g * 0.2), waves: 7, speed: -34 * s, fout: 0.3 }, line([a[0] + d[0] * e * s, a[1] + d[1] * e * s, a[2] + d[2] * e * s], a, 9)); // 抽打的残影
      k.strand([a[0] + d[0] * e * s, a[1] + d[1] * e * s, a[2] + d[2] * e * s, ...a], [d[0] * s * S * 9, S * 3.6, d[2] * s * S * 9], 2.1, S * 0.045, LN, S * 9); }
    const w = wind(); for (let i = 0; i < 4; i++) { const m = mid(a, b, rnd() * 0.3), q = sph(0.5), l = S * rr(0.25, 0.6); k.strand([m[0], m[1], m[2], m[0] + q[0] * l, m[1] + q[1] * l, m[2] + q[2] * l], [q[0] * S * 2 + w[0] * 0.2, S * rr(0.6, 2), q[2] * S * 2 + w[1] * 0.2], rr(1.4, 2.2), S * 0.02, LN, S * 3); }
    fling(k, ...a, S * 0.7, 7, S * 4, [TEX.gThunder, TEX.star], [CORAL, PAPER, SUN]); k.under = u0; },
  /** 暴击：两道交叉的亮划 + 爆炸贴纸 */
  crit(k, c) { const S = c.S, [r, u] = basis(c.x, c.y, c.z), t = rs() * 0.25, f = push(...P0(c), S * 0.35); k.emit(1, { ...push(...P0(c), -S * 0.5), tex: TEX.pow, s0: S * 0.5, s1: S * 1.35, ease: -0.35, life: 0.38, glow: 1, occl: 1, c0: CORAL, fin: 0, fout: 0.7, rot: rnd() }, undefined, true);
    const X = (an: number, l: number, t0: number, col: C3) => slash(k, inPlane(f, r, u, Math.cos(an) * l, Math.sin(an) * l), inPlane(f, r, u, -Math.cos(an) * l, -Math.sin(an) * l), S * 0.17, t0, col); X(0.75 + t, S * 1.6, 0, SUN); X(2.35 + t, S * 1.35, 0.07, PAPER);
    glint(k, ...P0(c), S * 1.3, PALE, 0.05, 0.2); fling(k, ...P0(c), S * 0.9, 7, S * 5, [TEX.star, TEX.gThunder], [SUN, CORAL, PAPER]); },
  /** 先机：来势还没露字就已应上——环往里收，一点亮 */
  early(k, c) { const S = c.S, a = P0(c); for (let i = 0; i < 3; i++) sonic(k, ...a, S * (2 - i * 0.2), S * 0.25, i % 2 ? SUN : AQUA, { t0: i * 0.05, ease: 0.75, w0: S * 0.1, w1: S * 0.05, life: 0.34, fout: 0.8 }, 16); glint(k, ...a, S * 1.1, PALE, 0.24, 0.24); fling(k, ...a, S * 0.8, 4, S * 3, [TEX.star], [SUN, AQUA], { t0: 0.26 }); },
  /** 起鱼：水帘甩开，彩纸和音符漫天；v>1 为完美起鱼 */
  landed(k, c) { const S = c.S, a: C3 = [c.x, c.y + S * 0.5, c.z]; if (!c.under) splash(k, { ...c, y: c.sea }, S * 1.2); confettiAt(k, ...a, Math.max(0.6, S * 0.8), 46, S * 3 + 3, POPS, 1.6); k.later(0.25, () => confettiAt(k, a[0], a[1] + S, a[2], Math.max(0.6, S * 0.8), 26, S * 2 + 2, POPS, 1.4));
    fling(k, ...a, S * 1.1, 12, S * 4.6 + 1, [TEX.star, TEX.note, TEX.heart, TEX.notes2], POPS, { life: 1.4 }); rays(k, { ...c, y: a[1] }, S * 3, SUN, { life: 0.4 }); sonic(k, ...a, S * 0.4, S * 2.4, HOT, {}, 24);
    if (!c.under) { seaSonic(k, c, S * 0.5, S * 3.4, SUN); columns(k, c, S * 2.1, 22, S * 1.1, S * 0.24, VIO, HOT, { t0: 0.1, stagger: 0.25, life: 1.3 }); } if (c.v > 1) FEED.perfect!(k, { ...c, y: a[1], S: S * 1.05 }); },
  /** 连环：水面先收成一张转盘，再从里头炸开 */
  chain(k, c) { const S = c.S * 1.2, y = c.sea; k.decal({ x: c.x, y, z: c.z, tex: TEX.spiral, map: 0, r0: S * 3, r1: S * 0.7, ease: 1.3, life: 0.5, spin: -9, a: 0.95, glow: 1, c: VIO, core: PAPER, fin: 0.1, fout: 0.8 }); for (let i = 0; i < 3; i++) seaSonic(k, { ...c, S }, S * (3 - i * 0.4), S * 0.5, i % 2 ? AQUA : HOT, { t0: i * 0.07, ease: 1.2, w0: S * 0.2, w1: S * 0.08, life: 0.42, fout: 0.8 });
    k.emit(26, { tex: TEX.spray, c0: WHITE, ero: 0.9, life: 0.5, fin: 0.1, fout: 0.75, g: -1 }, (q, f) => { const an = f * 6.283, R = S * rr(1.8, 2.8); q.x = c.x + Math.cos(an) * R; q.z = c.z + Math.sin(an) * R; q.y = y + 0.1; q.vx = -Math.cos(an) * S * 3.4 - Math.sin(an) * S * 3; q.vz = -Math.sin(an) * S * 3.4 + Math.cos(an) * S * 3; q.s0 = S * 0.2; q.s1 = S * 0.1; q.t0 = rnd() * 0.1; });
    k.later(0.46, () => { const cc = { ...c, y }; splash(k, cc, S * 3.2); seaSonic(k, { ...cc, S }, S * 0.5, S * 5, SUN, {}, 48); columns(k, cc, S * 2, 26, S * 1.6, S * 0.28, VIO, AQUA, { stagger: 0.12, life: 1.2 }); dots(k, c.x, y + S * 0.8, c.z, S * 2.6, HOT, { life: 0.4 }); fling(k, c.x, y + S * 0.6, c.z, S * 1.3, 14, S * 6, [TEX.note, TEX.star], POPS, { life: 1.3 }); }); },
  nibble(k, c) { const u = k.under; k.under = false; for (let i = 0; i < 2; i++) k.decal({ x: c.x, y: c.sea, z: c.z, map: 3, t0: i * 0.16, r0: 0.04, r1: 0.5 + 0.3 * c.v, ease: 0.6, w0: 0.04, w1: 0.09, life: 0.9, a: 0.32, fin: 0.03, fout: 0.2, rep: 1 }); k.sea.disturb?.(c.x, c.z, 0.25, 0.1); k.under = u; },
  bite(k, c) { FEED.nibble!(k, c); splash(k, { ...c, y: c.sea }, 0.35 * c.v); const u = k.under; k.under = false; const q = { ...c, y: c.sea, under: false }; seaSonic(k, q, 0.2, 1.1 + 0.4 * c.v, AQUA, { life: 0.55 }, 16); seaSonic(k, q, 0.2, 0.8 + 0.3 * c.v, SUN, { t0: 0.1, life: 0.5 }, 12); pop(k, TEX.bang, c.x, c.sea + 0.95 + 0.15 * c.v, c.z, 0.34 + 0.06 * c.v, HOT, { life: 0.75 }); k.under = u; },
  tell(k, c) { const S = c.S, q: C3 = c.col ?? CORAL; glint(k, ...P0(c), S * 0.8, [q[0] * 2.2, q[1] * 2.2, q[2] * 2.2], 0, 0.35); sonic(k, ...P0(c), S * 1.3, S * 0.3, q, { ease: 0.7, w0: S * 0.05, w1: S * 0.08, life: 0.4, fout: 0.8 }, 12); },
  strike(k, c) { const S = c.S, [r, u] = basis(c.x, c.y, c.z); slash(k, inPlane(c, r, u, S * 0.85, S * 0.6), inPlane(c, r, u, -S * 0.85, -S * 0.6), S * 0.15, 0, PAPER); k.emit(1, { ...push(...P0(c), -S * 0.4), tex: TEX.pow, s0: S * 0.3, s1: S * 0.8, ease: -0.35, life: 0.28, glow: 1, occl: 1, c0: AQUA, fin: 0, fout: 0.7, rot: rnd() * 6 }, undefined, true); glint(k, ...P0(c), S * 0.8, PALE, 0, 0.16); },
  /** 自己这头掉了线力：竿梢上抖落几个音符 */
  hurt(k, c) { const S = c.S; sonic(k, ...P0(c), S * 0.15, S * 0.8, CORAL, { life: 0.35 }, 10); blood.trail(k, { ...c, S: S * 0.8, hasTo: true, to: c.to.set(c.x + rs() * S * 0.5, c.y - S * 0.6, c.z + rs() * S * 0.5) }); },
  heal(k, c) { const S = c.S; k.emit(14, { tex: TEX.soft, glow: 1, occl: 0, c0: [0.7, 1.7, 0.8], c1: [0.1, 0.5, 0.25], g: -0.6, drag: 1, turb: S * 0.15, fout: 0.5, life: 1.2 }, (q) => { const an = rnd() * 6.283, R = S * 0.7; q.x = c.x + Math.cos(an) * R; q.z = c.z + Math.sin(an) * R; q.y = c.y - S * rr(0, 0.8); q.vy = S * rr(0.5, 1.2); q.s0 = S * rr(0.03, 0.08); q.s1 = 0; q.t0 = rnd() * 0.3; });
    fling(k, ...P0(c), S * 1.3, 5, S * 1.5, [TEX.heart, TEX.note], [LIME, HOT, PAPER], { g: -1.2, drag: 1.4, life: 1.1 }); sonic(k, ...P0(c), S * 0.2, S, LIME, { life: 0.5 }, 12); },
  /** 海主换阶段：黑胶立起来转，全场的柱子跟着升 */
  stage(k, c) { const S = c.S * 1.2, y = Math.max(c.y, c.sea + S * 1.1), u = k.under; k.under = false; const q = { ...c, y, under: false, S }; vinyl(k, c.x, y, c.z, S * 1.7, HOT, { life: 1.3 }); dots(k, c.x, y, c.z, S * 3, VIO, { life: 0.9 }); rays(k, q, S * 3.6, SUN, { life: 0.5 }); for (let i = 0; i < 3; i++) sonic(k, c.x, y, c.z, S * 1.2, S * (2.6 + i * 0.9), POPS[i]!, { t0: i * 0.12, life: 0.7 }, 28 + i * 8);
    columns(k, q, S * 2.4, 30, S * 2.1, S * 0.32, VIO, HOT, { t0: 0.05, stagger: 0.35, life: 2 }); seaEq(k, q, S * 4.6, HOT, SUN, { t0: 0.2, life: 2 }, 80); confettiAt(k, c.x, y, c.z, S, 30, S * 4 + 2); k.under = u; },
  song(k, c) { sound.burst(k, c); sound.ring(k, c); },
  crash(k, c) { const S = c.S; iron.burst(k, c); if (!c.under) splash(k, { ...c, y: c.sea }, S * 1.4); wood.shatter(k, { ...c, S: S * 0.7 }); },
  steal(k, c) { FEED.chain!(k, c); blood.burst(k, c); },
  flash(k, c) { const S = c.S, q = c.col ?? SUN; dots(k, ...P0(c), S * 1.3, VIO, { life: 0.4 }); glint(k, ...P0(c), S * 1.4, [q[0] * 2.2, q[1] * 2.2, q[2] * 2.2]); sonic(k, ...P0(c), S * 0.3, S * 1.4, q, {}, 16); },
};
export const ELEMS = { thunder, ice, water, fire, wind: windE, blood, ink: inkE, gold, spirit, sound, iron, wood } as const;

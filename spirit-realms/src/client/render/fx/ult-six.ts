import type { FxEvent } from '../../../shared/protocol';
import type { UltGauge } from '../../../shared/data/ult-styles';
import type { CEnt } from '../../state';
import type { HumanExt } from '../models/human';
import type { FollowBatch, Pt } from './follow-batch';
import type { Kit } from './kit';

type Burst = Extract<FxEvent, { f: 'ultburst' }>;
type Pos = { x: number; y: number; z: number };
const { sin, cos, min, max, PI, abs } = Math, tau = PI * 2;
const sat = (q: number) => min(1, max(0, q)), ease = (q: number) => sat(q) ** 2 * (3 - 2 * sat(q));
const pos = (e: Pos): Pt => [e.x, e.y, e.z];
const add = (p: Pt, x: number, h: number, z: number): Pt => [p[0] + x, p[1] + h, p[2] + z];
const at = (p: Pt, a: number, r: number, h = 0): Pt => add(p, sin(a) * r, h, cos(a) * r);
const face = (k: Kit, p: Pt) => Math.atan2(k.cam.x - p[0], k.cam.z - p[2]) + PI / 2;
const floor = (k: Kit, p: Pt, a: number, r: number, h = .15) => {
  const q = at(p, a, r); q[1] = k.ground(q[0], q[2], p[1]) + h; return q;
};
function ring(k: Kit, b: FollowBatch, p: Pt, r: number, w: number, alpha = 1, gold = false, h = .16) {
  b.strip(k.low ? 40 : 64, u => [floor(k, p, tau * u, r - w, h), floor(k, p, tau * u, r + w, h)], alpha, gold);
}
function flash(b: FollowBatch, p: Pt, a: number, r: number, gold = true) {
  for (let j = 0; j < 8; j++) {
    const d = PI * j / 4, w = r * (j % 2 ? .39 : 1);
    b.line(p, at(p, a, w * sin(d), w * cos(d)), r * .19, 0, 1, gold);
  }
}
function bell(k: Kit, b: FollowBatch, p: Pt, r: number, fade: number) {
  const a = face(k, p);
  b.color.set('#ffac18');
  for (const [h, d, w] of [[0, 1, .145], [.29, .81, .055], [1.22, .66, .076], [1.58, .42, .091]]) {
    b.strip(36, u => [at(p, u * tau, d * r, h * r), at(p, u * tau, (d - .045) * r, (h + w) * r)], fade, true);
  }
  // 钟肩向内折，正面留缝透人。
  for (let j = 0; j < 10; j++) {
    const f = (u: number, d: number) => at(p, a + (j + d) * tau / 10, r * (.68 + .28 * (1 - u) ** 6 - .31 * u ** 7), r * 1.65 * u);
    b.strip(12, u => [f(u, .03), f(u, .97)], .33 * fade);
    b.strip(12, u => [f(u, -.02), f(u, .045)], .94 * fade, true);
    for (const s of [-1, 1]) b.line(f(.59, .5), f(.475, .5 + s * .26), .042 * r, .022 * r, fade, true);
  }
  b.strip(16, u => [at(p, a, r * .215 * cos(PI * u), r * (1.65 + .215 * sin(PI * u))),
    at(p, a, r * .135 * cos(PI * u), r * (1.65 + .135 * sin(PI * u)))], fade, true);
}
function petals(k: Kit, b: FollowBatch, p: Pt, n: number, r: number, q: number, dark = false) {
  for (let i = 0; i < n; i++) {
    const a = tau * i / n + .19, t = ease(q * 2.1 - (i % 3) * .08);
    const point = (u: number, s: number) => {
      const d = r * (.12 + .86 * t) * u, w = r * sin(PI * u) ** 1.15 * .81 / n * 2;
      const h = .13 + u ** 2 * (r * (.59 - t * .44) + .2 * cos(3 * a)) + .21 * abs(s) * sin(PI * u);
      return at(floor(k, p, a, d, h), a + PI / 2, s * w);
    };
    b.color.set(dark ? '#0b082b' : '#08ff92');
    b.strip(14, u => [point(u, -1), point(u, 1)], dark ? .62 : .61, false, dark ? 3 : false);
    b.color.set(dark ? '#909dff' : '#ff78bb');
    for (const s of [-1, 1]) b.strip(9, u => [point(.5 + .5 * u, s), point(.5 + .5 * u, s * .75)], .99);
    if (q > .28) b.line(point(.88, 0), at(point(1, 0), a, .35, .19 + q), .096, .006, .86, !dark);
  }
}
function support(k: Kit, b: FollowBatch, e: Burst, q: number) {
  const shield = e.style === 'brace', p = pos(e), t = ease((q - .21) * 1.56), r = (e.radius ?? (shield ? 5 : 6)) * t;
  if (shield) {
    bell(k, b, add(p, 0, .21 + 1.88 * (1 - ease(q * 3.6)), 0), 1.42 + .12 * sin(PI * t), sat((.64 - q) * 3.6));
    if (t > .01) {
      ring(k, b, p, r, .214, 1, true);
      ring(k, b, p, r * .85, .055, .92, true, .28);
      for (let i = 0; i < 24; i++) b.line(floor(k, p, i * 2.4, r), floor(k, p, i * 2.4, r + .34, .42 + .78 * sin(i) ** 2), .138, 0, .9, true);
    }
  } else {
    const full = e.n >= 9;
    petals(k, b, p, full ? 9 : 6, (e.radius ?? 6) * (full ? .77 : .52), q);
    b.color.set('#00ff91');
    if (t > .01) ring(k, b, p, r, full ? .129 : .075, .93);
  }
  if (q < .23) return;
  const pts = e.pts ?? [];
  for (let j = shield ? 0 : -1; j < max(pts.length, e.allies?.length ?? 0); j++) {
    const who = k.ent(j < 0 ? e.src : e.allies?.[j] ?? 0), c = who ? pos(who) : pts[j];
    if (!c) continue;
    if (shield) bell(k, b, add(c, 0, .08, 0), 1.04 * ease((q - .23) * 6), .97);
    else {
      const a = face(k, c);
      ring(k, b, c, .83, .073);
      for (let i = 0; i < 8; i++) {
        const d = tau * i / 8, h = (q - .22) * (1.4 + i % 3);
        const f = at(c, d, .72 + (i % 2) * .37, h);
        b.line(at(c, d, .79, .11), f, .066, .022, .68);
        b.line(at(f, a, -.135), at(f, a, .135), .064);
        b.line(add(f, 0, -.15, 0), add(f, 0, .15, 0), .064);
      }
    }
  }
}
function flag(p: Pt, rot: number, i: number) {
  return at(p, rot + PI / 2, [0, .67, -.67][i], i ? 2.04 : 2.36);
}
function pack(k: Kit, b: FollowBatch, e: Burst, q: number) {
  const pts = e.pts ?? [], split = e.split ?? pts.length > 1;
  // 按施法人的左右分旗，避免目标列表的顺序把三条弧挤到同一侧。
  const lateral = (p: Pt) => p[0] * cos(e.rot) - p[2] * sin(e.rot);
  const ordered = split ? pts.slice(0, min(3, e.n)).sort((a, b) => lateral(a) - lateral(b)) : pts;
  b.color.set('#ff6429');
  for (let i = 0; i < min(3, e.n); i++) {
    const slot = split ? i === 0 ? 2 : i === ordered.length - 1 ? 1 : 0 : i;
    const p = flag(pos(e), e.rot, slot), dest = ordered[split ? i : 0]; if (!dest) continue;
    const t = sat((q - .12 - (slot ? .068 : 0)) * 1.83), d = Math.atan2(dest[0] - p[0], dest[2] - p[2]);
    const path = (u: number, w = 0) => {
      const h = sin(u * PI), x = (slot === 1 ? 1 : slot ? -1 : 0) * (split ? .94 : .74) * h;
      return at([p[0] + (dest[0] - p[0]) * u, p[1] + (dest[1] + .72 - p[1]) * u + (split ? slot ? 1.32 : 2.1 : .37) * h,
        p[2] + (dest[2] - p[2]) * u], d + PI / 2, w + x);
    };
    if (q < .28) {
      const top = at(p, e.rot, q * 5, .81 - q * 2.2);
      b.line(add(p, 0, -.91, 0), top, .05, .12, 1, true);
      b.strip(6, u => [at(top, e.rot + PI / 2, .53 * u, -.17 * u), at(top, e.rot + PI / 2, .53 * u, -.62 - .3 * u)], .95);
    }
    b.strip(18, u => {
      const f = sat(t - (1 - u) * .78);
      return [path(f, -.18 * u), path(f, .18 * u)];
    }, 1 - ease((q - .71) * 5));
    if (t < 1) {
      const tip = at(path(t), d, .4, -.08);
      for (const s of [-1, 1]) b.line(at(path(t, s * .303), d, -.52, .16), tip, .143, .038, 1, true);
      b.line(path(t), tip, .113, .024, 1, true);
      flash(b, path(t), face(k, p), .33);
    } else {
      const v = sat((q - .67) * 3.6);
      if (split || !i) ring(k, b, dest, (split ? e.radius ?? 3 : 1.26) * ease(v), .12);
      flash(b, path(1), face(k, dest), (1 - v) * 1.72);
    }
  }
}
function flame(b: FollowBatch, p: Pt, a: number, h: number, w: number, t: number) {
  const point = (u: number, s: number) => at(p, a, w * (sin(7 * u - t) * .53 * u + s * (1 - u) ** .66), h * u);
  b.strip(6, u => [point(u, -1), point(u, 1)], .96);
  b.strip(4, u => [point(.62 * u, -.55 * (1 - u)), point(.62 * u, .55 * (1 - u))], .94, true);
}
function wall(k: Kit, b: FollowBatch, p: Pt, r: number, q: number, rich: boolean) {
  const t = k.time * 8, n = rich ? k.low ? 35 : 46 : 18, blast = ease((q - .41) * 3);
  b.color.set('#ff3915');
  ring(k, b, p, r, .108, 1, true);
  b.strip(64, u => [floor(k, p, tau * u, r, .094), floor(k, p, tau * u, r, .46 + .085 * sin(t + tau * u * 12))], .85);
  for (let i = 0; i < n; i++) {
    const a = i / n * tau, v = sin(t + 37 * i), f = floor(k, p, a, r, .24);
    if (blast > .01 && rich) {
      const top = floor(k, p, a, .8 + blast * (1.7 + sin(i)), .8 + blast * (2.1 + sin(i * 37)));
      b.line(f, top, .23, .01, 1 - blast * .6, i % 3 !== 0);
    }
    flame(b, f, a + PI / 2, (.58 + .24 * v + .16 * sin(i)) * (1 + .9 * q + 3.1 * blast), .21, t + i);
    if (rich && i % 2) b.line(floor(k, p, a, r, .17), floor(k, p, a + .06, r, .43), .051, .028, 1, true);
  }
  if (blast) {
    ring(k, b, p, blast * 3.16, .152);
    flash(b, add(p, 0, .83, 0), face(k, p), 2.7 * (1 - blast), true);
  }
}
function ink(k: Kit, b: FollowBatch, from: Pt, to: Pt, q?: number) {
  const moving = q !== undefined, t = moving ? ease((q - .18) * 1.79) : 1;
  const a = Math.atan2(to[0] - from[0], to[2] - from[2]) + PI / 2;
  const len = min(1, Math.hypot(to[0] - from[0], to[2] - from[2]) * .4);
  const point = (u: number, s: number) => {
    const d = sin(u * tau), w = (.115 + .075 * d) * (moving ? 2.3 : 1);
    const p = at([from[0] + u * (to[0] - from[0]), from[1] + u * (to[1] - from[1]), from[2] + u * (to[2] - from[2])],
      a, (s * w + .48 * d) * len);
    p[1] = k.ground(p[0], p[2], p[1]) + .158; return p;
  };
  b.color.set('#110d32');
  b.strip(32, u => [point(u, -1), point(u, 1)], moving ? .93 : .68, false, 3);
  b.color.set('#89cbff');
  b.strip(32, u => [point(u, 1), point(u, 1.26)], .86);
  if (moving) {
    b.color.set('#100924');
    b.strip(20, u => {
      const v = sat(t - (1 - u) * .42), h = 1.02 * u + sin(v * PI);
      return [add(point(v, -u), 0, h * .34, 0), add(point(v, u), 0, h, 0)];
    }, 1, false, 3);
    b.color.set('#76c5ff'); flash(b, add(point(t, 0), 0, .88, 0), face(k, to), .84, false);
  }
  return moving ? point(t, 0) : to;
}
function echo(k: Kit, b: FollowBatch, p: Pt, id: number) {
  const m = k.ctx.ents?.model?.(id) as HumanExt | undefined;
  b.color.set('#769aff');
  if (m?.avatar) b.image(m, p, 0, 1, .82, true);
  else {
    const a = face(k, p);
    b.color.set('#101034');
    for (const [x, h, w, height] of [[0, 1.54, .18, .18], [0, 1.02, .23, .45], [-.114, .41, .062, .42], [.114, .41, .062, .42]])
      b.strip(10, u => [-1, 1].map(s => at(p, a, x + s * w * sin(PI * u) ** .4, h + (2 * u - 1) * height)) as [Pt, Pt], .9, false, 3);
  }
  b.color.set('#7ecaff'); ring(k, b, p, .52, .041);
}
const rims = [1.24, 2.03, 2.84];
function drum(k: Kit, b: FollowBatch, p: Pt, time: number) {
  const n = min(2, Math.floor(time / .65)), phase = sat(time / .65 - n);
  b.color.set('#ad63ff');
  rims.forEach((r, i) => ring(k, b, p, r, n === i ? .092 : .044, n === i ? 1 : .46));
  const r = rims[n], ready = phase >= 1 - .15 / .65;
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6;
    b.line(floor(k, p, a, r - .17), floor(k, p, a, r + .17), .085, .085, 1, ready);
  }
  b.color.set('#fff4bb');
  ring(k, b, p, r + 1.88 * (1 - phase), .04, 1, ready, .24);
}
export function sustainSix(k: Kit, b: FollowBatch, e: CEnt, g: UltGauge, me: boolean, elapsed: number) {
  const p = pos(e);
  if (g.style === 'pack') {
    b.color.set('#ff8223');
    for (let i = 0; i < min(3, Math.floor(g.seg / 3)); i++) {
      const f = flag(p, e.rot, i), a = k.time * 1.85 + i * 2;
      const orb = (t: number) => at(f, t + e.rot, .32, .17 * cos(t));
      b.strip(10, u => [orb(a - u), add(orb(a - u), 0, .076 * (1 - u), 0)], .94);
      flash(b, orb(a), face(k, f), .214);
    }
  } else if (g.style === 'field' && g.anchor) {
    wall(k, b, g.anchor, g.radius ?? 5, 0, me);
    if (me) for (const [id, n] of g.embers ?? []) {
      const u = k.ent(id); if (!u) continue;
      const a = face(k, pos(u)), c = at(pos(u), a - PI / 2, .52, k.height(id) + .21);
      for (let i = 0; i < min(3, n); i++) {
        const f = at(c, a, .49 * (i - (n - 1) / 2));
        b.color.set('#732121');
        b.strip(6, u => {
          const w = .235 * sin(PI * u) ** .63;
          return [at(f, a, -w, .74 * u - .09), at(f, a, w, .74 * u - .09)];
        }, .98, false, 3);
        b.color.set('#ff6d11');
        flame(b, f, a, .57, .164, k.time * 6 + i);
      }
    }
  } else if (g.style === 'shadow' && g.anchor) {
    ink(k, b, p, g.anchor); echo(k, b, g.anchor, e.id);
  } else if (g.style === 'beat' && g.beatTime !== undefined) drum(k, b, p, max(0, g.beatTime + elapsed));
}
export function burstSix(k: Kit, b: FollowBatch, e: Burst, q: number, me: boolean) {
  const p = pos(e);
  switch (e.style) {
    case 'brace': case 'bloom': support(k, b, e, q); break;
    case 'pack': pack(k, b, e, q); break;
    case 'field': wall(k, b, p, max(.37, (e.radius ?? 5) * (1 - ease(q * 1.65))), q, me); break;
    case 'beat': {
      const miss = e.ok === false;
      b.color.set(miss ? '#737882' : e.ok ? '#ffb82b' : '#ae68ff');
      if (!miss) ring(k, b, p, 5 * ease(q * 1.56), .136, 1, e.ok);
      const r = (rims[e.n - 1] ?? 1) + q * 1.17;
      for (let i = 0; i < 24; i++) {
        const a = i * tau / 24, h = .54 + sin(i * 1.77) ** 2 * 1.22;
        if (miss) b.strip(2, u => {
          const d = r + .58 * u + .45 * sin(i), f = .17 + .49 * q * u;
          return [floor(k, p, a, d, f), floor(k, p, a + .065, d, f + .13)];
        }, .93, false, 3);
        else b.line(floor(k, p, a, r), floor(k, p, a, r + q * .67, .22 + h * sin(PI * q)), .157, .012, 1, e.ok);
      }
      break;
    }
    case 'shadow': {
      const home = e.pts?.[0] ?? p;
      petals(k, b, p, 8, 3.18, q, true);
      ring(k, b, p, 4 * ease(q * 1.58), .064, .75);
      const f = ink(k, b, p, home, q);
      if (q < .76) echo(k, b, f, e.src);
      else ring(k, b, home, .7 + 4 * (q - .76), .07);
    }
  }
}

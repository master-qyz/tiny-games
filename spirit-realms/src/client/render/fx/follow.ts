import { Vector3 } from 'three';
import type { FxEvent } from '../../../shared/protocol';
import type { Kit } from './kit';
import type { HumanExt } from '../models/human';
import { EC, GOLD } from './gl';
import { EL, STARF } from './elems';
import { FollowBatch, type Pt } from './follow-batch';
import { beamColor } from '../glow';
import { soulPal } from '../models/gear/shells';

const bone = new Vector3();
const { sin, cos, PI, min, max } = Math, TAU = 2 * PI;
const sat = (t: number) => min(1, max(0, t)), out = (t: number) => 1 - (1 - sat(t)) ** 2;
const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
type Event = Extract<FxEvent, { f: 'follow' }>;
type Point = (side: number, up: number, forward: number) => Pt;
const frame = (x: number, y: number, z: number, rot: number): Point => {
  const s = sin(rot), c = cos(rot);
  return (l, h, d) => [x + c * l + s * d, y + h, z - s * l + c * d];
};

function burst(b: FollowBatch, at: Point, q: number, radius: number, n = 18) {
  for (let i = 0; i < n; i++) {
    const t = i * 2.4, d = radius * (.5 + .5 * sin(i * 37) ** 2), h = .2 + (i % 6) * .18;
    const p = (r: number) => at(cos(t) * r, h * r - .4 * q * q, sin(t) * r);
    b.line(p(d * max(0, q - .22)), p(d * (q + .16)), .09, 0, .96, i % 3 !== 1);
  }
}
function star(b: FollowBatch, at: Point, r: number) {
  for (let i = 0; i < 8; i++) {
    const t = i * PI / 4, d = r * (i % 2 ? .55 : 1);
    b.line(at(0, 0, 0), at(d * cos(t), d * sin(t), 0), r * .26, 0, 1, true);
  }
}
function arrow(b: FollowBatch, at: Point, r: number, gold: boolean) {
  b.line(at(0, 0, -r), at(0, 0, 0), .02, .23, 1, gold);
  for (const s of [-1, 1]) b.strip(1, u => [at(s * .45 * u, -.14 * u, -u), at(0, .2 * u, -.66 * u)], 1, gold);
}

function wings(b: FollowBatch, at: Point, q: number, rise: number) {
  const wide = out(q * 4), flap = sin(q * 5) * .65;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const l = 4.25 - i * .46, h = 1.42 - i * .49 + flap, z = -.32 - i * .05;
      b.strip(13, u => {
        const x = (.13 + u * l) * s * wide, y = 1.16 + h * u + sin(u * PI) * (.42 - i * .09);
        const w = .32 * sin(u * PI) ** .65;
        return [at(x, y + w, u * z), at(x - w * s, y - .9 * w, u * z)];
      }, 1, i === 1);
    }
    b.line(at(.2 * s, .1, 0), at(s * .58, -rise, 0), .42, .08, .8);
  }
  b.line(at(0, .8, 0), at(0, -rise - .2, 0), .3, 1, .87);
}
function shock(b: FollowBatch, at: Point, r: number, q: number, e: Event) {
  const a = .76 + (r - .76) * q ** .87, t = 5 * q;
  for (const j of [0, 1, 2]) b.strip(72, u => {
    const angle = u * TAU + t, d = a - j * .26;
    const point = (h: number) => at(d * sin(angle), .99 + h + .16 * cos(angle), d * cos(angle));
    return [point(j ? .28 - j * .36 : .42), point(j ? .22 - j * .36 : -.28)];
  }, j ? .83 : 1, j === 1);
  for (let i = 0; i < 12; i++) {
    const p = (v: number, h: number) => at(a * sin(v), 1 + h + .16 * cos(v), a * cos(v));
    const u = t + i * PI / 6, w = .42 / a;
    for (const s of [-1, 1]) {
      b.line(p(u, s * .2), p(u + w, 0), .067, .07, 1, true);
      b.line(p(u, s * .2), p(u - w, 0), .067, .07, 1, true);
    }
    if (e.hand === 'hammer') b.line(p(u, -.8), p(u, .9), .32, 0);
    if (e.hand === 'bow') b.line(p(u, .2), at((a + 1.65) * sin(u), 1.2, (a + 1.65) * cos(u)), .23, 0);
  }
}
function shatter(b: FollowBatch, at: Point, q: number) {
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.4, r = (.55 + out(q) * (2.2 + i % 4 * .46)), x = r * sin(angle), z = r * cos(angle);
    const y = .72 + (1.5 + 1.4 * sin(i * 41)) * sin(q * 2.7), h = .72 - q * q * .44;
    const p = frame(...at(x, y, z), angle + q * 2);
    const pt = (u: number, v: number) => p(h * (u + sin(angle) * v * .6), v * h, -.35 * h * v * v);
    const a = pt(0, 1), l = pt(-.64, .54), m = pt(0, -.93), rgt = pt(.64, .54);
    b.strip(2, u => u === 0 ? [a, a] : u === 1 ? [m, m] : [l, rgt]);
    b.line(l, pt(0, .1), .09, .08, 1, true); b.line(rgt, pt(0, .1), .09, .08, 1, true);
    b.line(at(x * .33, .93, z * .33), m, .015, .15, .62);
  }
  burst(b, at, q, 5, 32);
}
function quake(b: FollowBatch, ground: (l: number, d: number) => Pt, q: number) {
  const r = 3.65 * out(4 * q);
  for (let i = 0; i < 12; i++) {
    const t = i * TAU / 12, x = sin(t), z = cos(t), start = ground(r * x, r * z);
    let p = ground(0, 0);
    for (let j = 1; j <= 6; j++) {
      const d = r * j / 6, w = j % 2 ? .23 : 0, end = ground(x * d + z * w, z * d - x * w);
      b.line(p, end, .24, .14, 1, !(i % 2));
      if (j === 4) b.line(p, ground(x * d - z * .9, z * d + x * .9), .16, .01, 1, true);
      p = end;
    }
    const h = (i % 2 ? 2.6 : 1.58) * out(4 * q) * (1 - .7 * q * q);
    b.strip(2, u => {
      const w = u === 1 ? 0 : .26;
      const edge = (s: number): Pt => [start[0] + z * s + x * u * .32, start[1] + h * u, start[2] - x * s + z * u * .32];
      return [edge(w), edge(-w)];
    });
    b.line(start, [start[0], start[1] + h * 1.35, start[2]], .24, 0, .94, true);
  }
}
function plunge(b: FollowBatch, p: Point, q: number, rot: number) {
  const h = 4.6 * (1 - sat(q * 3)) ** 2;
  const at = (x: number, y: number) => p(x, h + y, 2.55);
  b.strip(3, u => {
    const w = u === 0 ? 0 : u < .6 ? .41 : .31, y = u === 0 ? 0 : .12 + u * 3.74;
    return [at(-w, y), at(w, y)];
  });
  b.line(at(0, 0), at(0, 4.94), .05, .21, 1, true);
  for (const s of [-1, 1]) {
    b.strip(2, u => [at(s * 1.37 * u, 4.36 - .8 * sin(u * PI)), at(s * 1.37 * u, 3.62 + u * .74)], 1, true);
    b.line(at(.36 * s, 3.4), at(.36 * s, 7), .23, .01, .7);
  }
  b.line(at(0, 4.94), at(0, 3.82), .25, .2);
  star(b, frame(...at(0, 3.8), rot), .66);
}
function cleave(b: FollowBatch, p: Point, ground: (l: number, d: number) => Pt, q: number, hammer: boolean) {
  // 斜劈略向持剑侧展，正后方也看得到整个扇面。
  const v = out((q - .09) * 2.7);
  const arc = (u: number, r: number, offset = 0) => {
    const a = -.04 + (1.72 * v + .13) * u, d = sin(a) * r;
    return p(offset + .45 - .62 * d, .83 + .79 * cos(a) * r, .65 + .78 * d);
  };
  if (hammer) {
    const a = -.04 + 1.72 * v;
    const mallet = (x: number, h: number) => {
      const d = sin(a) * (4 + h);
      return p(x + .45 - .62 * d, .83 + .79 * cos(a) * (4 + h) + sin(a) * h, .65 + .78 * d);
    };
    b.line(arc(1, 0), mallet(0, 0), .1, .41, 1, true);
    b.strip(4, u => {
      const h = u === 0 || u === 1 ? .52 : .85;
      return [mallet((u - .5) * 3.55, h), mallet((u - .5) * 3.55, -h)];
    });
    for (const s of [-1, 1]) {
      b.line(mallet(1.12 * s, .84), mallet(1.12 * s, -.84), .16, .16, 1, true);
      b.strip(24, u => [arc(u, 4.15, 1.5 * s), arc(u, 4.35, 1.5 * s)], .85);
    }
  } else {
    b.strip(36, u => [arc(u, .44 + 1.2 * (1 - u)), arc(u, 4.6)], .89);
    for (let i = 0; i < 3; i++) b.strip(36, u => [arc(u, 4.66 - i * .41), arc(u, 4.78 - i * .41)], .96, i === 1);
    b.line(arc(1, 0), arc(1, 4.72), .18, .52);
  }
  if (v < .72) return;
  for (let i = 0; i < 9; i++) {
    const x = .19 - .34 * i, d = .6 + i * .53, a = ground(x, d);
    b.line(a, ground(x - .34, d + .53), .32, .32, 1, true);
    b.line(a, ground(x - .3 + (i % 2 ? 1 : -1) * .74, d + .62), .14, 0, 1, true);
  }
  burst(b, frame(...ground(-1.8, 3.74), 0), (v - .72) * 2.6, 2.8);
}
function pursuit(b: FollowBatch, p: Point, e: Event, hand: Pt, q: number) {
  const path = (t: number, h: number) => {
    const d = sin(t * PI), v = p(2.8 * sin(t * TAU), 1.18 + d * max(-.9, e.dy) + 1.42 * d + h, e.reach * d * d);
    return mix(v, hand, max(0, 2 * t - 1) ** 4);
  };
  b.strip(40, u => {
    const t = q * u, w = .26 * u;
    return [path(t, w), path(t, -w)];
  });
  const center = path(q, 0), a = q * 2.4 - .6, v = frame(...center, e.rot);
  b.strip(36, u => {
    const t = (u - .5) * 3.82, x = 2.16 * sin(t), y = 2.04 * cos(t) - .66;
    const at = (h: number) => v(x * cos(a) - h * sin(a), x * sin(a) + h * cos(a), -.65 * cos(t));
    return [at(y), at(y - .83 * sin(u * PI))];
  });
  star(b, v, .48);
}
function rim(b: FollowBatch, at: Point, r: number, q: number, tilt: number) {
  const point = (a: number, d: number) => at(d * cos(a), d * sin(a) * tilt, d * sin(a) * (1 - tilt));
  for (const k of [1, .7]) b.strip(48, t => [point(t * TAU, r * k), point(t * TAU, r * (k - .11))], .95, k < 1);
  for (let i = 0; i < 8; i++) {
    const t = i * PI / 4 + q * 9;
    b.line(point(t, r * .7), point(t + .35, r * 1.19), .16, 0);
  }
}
function deck(b: FollowBatch, p: Point, size: number, tilt: number) {
  const at = (x: number, z: number) => p(x * size, size * (z * tilt + .15 * z ** 4), z * size);
  b.strip(10, u => {
    const z = 2 * u - 1, w = .36 * (1 - z ** 8);
    return [at(w, z), at(-w, z)];
  });
  for (const s of [-1, 1]) {
    b.line(at(0, s), at(0, 0), .05, .13, 1, true);
    b.line(at(.3, s * .24), at(0, s * .56), .09, .09, 1, true);
    b.line(at(-.3, s * .24), at(0, s * .56), .09, .09, 1, true);
  }
}
function stepStrike(b: FollowBatch, p: Point, e: Event, hand: Pt, q: number) {
  if (e.form === 'wings') {
    for (const s of [-1, 1]) {
      const feather = (t: number, u: number, w: number) => {
        const v = sin(PI * t), a = PI * (u - .5);
        return p(s * (.48 + 1.48 * v + 1.27 * sin(a) - w), 1.42 + sin(a) * 1.48 + cos(a) + e.dy * t + w, e.reach * t - u * .9);
      };
      b.strip(30, u => [feather(q, u, 0), feather(q, u, .54 * sin(u * PI))]);
      for (const j of [.2, .36, .52, .68]) b.line(feather(q, j, .2), feather(q, j + .31, .76), .19, 0, 1, j === .36);
      b.strip(18, t => [feather(t * q, .45, 0), feather(t * q, .45, t * .24)], .88, true);
    }
  } else if (e.form === 'wheel') {
    const path = (u: number, h: number) => mix(p(1.75 * sin(TAU * u), 1.65 + sin(PI * u) * e.dy + h, e.reach * (1 - Math.abs(2 * u - 1))), hand, u ** 6);
    b.strip(36, t => [path(t * q, t * .34), path(t * q, -t * .34)]);
    rim(b, frame(...path(q, 0), e.rot + .38), 1.58, q, .91);
  } else if (e.form === 'board') {
    const h = 4 * (1 - sat(q * 1.9)) ** 2;
    deck(b, frame(...p(0, h + .64, 0), e.rot + 1.07), 2.54, .29);
    for (const s of [-1, 0, 1]) b.line(p(s * 1.55, h + .52, 0), p(s * 1.55, h + 5, 0), .33, 0, .85, !s);
    if (q > .3) burst(b, p, q - .3, 5);
  } else {
    const at = frame(...p(0, .12, 2.2), e.rot);
    rim(b, at, 3 * out(q * 2), q, .12); burst(b, at, q, 4);
    for (const s of [-1, 1]) {
      const foot = (u: number, w: number) => at(s * (.48 + u * 1.15 + w), u * 3.64, -u * .84);
      b.strip(4, u => [foot(u, .43), foot(u, u ? -.43 : -1)]);
      b.line(foot(.04, 0), foot(.86, 0), .25, .03, .98, true);
    }
  }
}
function missiles(b: FollowBatch, p: Point, e: Event, q: number) {
  const wing = e.slot === 'wing', count = wing ? 1 : 3, f = min(1, q * .48 / e.dur), d = e.reach * f;
  // 顺着视线射时，近端的弓臂与箭羽撑开轮廓，远端仍收在弹道上。
  if (wing) for (const s of [-1, 1]) {
    const arm = (u: number, w: number) => p(s * (1.4 + u * 1.72), 1.3 + u * 1.7 + w, .25 + sin(u * PI));
    b.strip(16, u => [arm(u, .31 * sin(u * PI)), arm(u, -.31 * sin(u * PI))]);
    b.line(arm(1, 0), p(0, 1, 0), .067, .03, .95, true);
  }
  for (let i = -count; i <= count; i++) {
    const w = wing ? 2.3 : 1.32, x = i * w, h = wing ? 2.16 + .35 * Math.abs(i) : 1.3 + .5 * Math.abs(i);
    const end = p(x * (wing ? 1 - f : .3), max(.5, 1 + e.dy * f), d);
    const base = p(x, h, 1.3);
    if (!wing) b.line(p(0, 1, 0), base, .04, .21, 1, i % 2 === 0);
    b.line(base, end, .24, .08, .95, i % 2 === 0);
    arrow(b, frame(...base, e.rot - i * .27), 1.4, i === 0);
  }
}
function hammerWave(b: FollowBatch, p: Point, ground: (x: number, d: number) => Pt, q: number, r: number) {
  for (let i = 0; i < 6; i++) {
    const t = q * 7 - i; if (t < 0) continue;
    const d = r * (i + 1) / 6, h = out(t * 2) * max(0, 1 - .22 * t);
    for (const s of [-1, 0, 1]) {
      const a = ground(s, d);
      b.strip(2, u => {
        const x = s * (1 + .63 * u), w = u === 1 ? 0 : .44, y = h * (s ? 1.7 : 2.85) * u;
        return [p(x - w, y, d + u), p(x + w, y, d + u)];
      }, 1, s === 0);
      b.line(a, ground(s, d - 2), .28, .04);
    }
  }
}
export function follow(k: Kit, e: Event) {
  const { slot, action, hand, stage, x, y, z, rot, reach, dur, src } = e;
  const relic = slot === 'relic', wing = slot === 'wing', armor = slot === 'armor', jump = action === 'jump', dodge = action === 'dodge', start = stage === 'start';
  if (stage === 'impact') {
    const c = EC[e.el];
    if (relic && action === 'attack' && k.cross?.src === src) k.cross.target = [x, y, z];
    k.shake(.56, x, z, 40); k.hit(x, y, z, c, EL[e.el], 1.6); k.p.fire(STARF, x, y, z, GOLD, 1.65, 1);
    return;
  }
  if (src === k.ctx.store.you) k.focus = k.time + .62;
  if (start && jump && !wing && !relic) return;
  const b = k.follow ??= new FollowBatch(k.root, k.cam);
  const sp = k.ent(src)?.v.gear?.[slot], c = sp ? beamColor(soulPal(sp).beam) : EC[e.el].m;
  const p = frame(x, y, z, rot), ground = (l: number, d: number) => {
    const pt = p(l, 0, d); pt[1] = k.floor(pt[0], y, pt[2]) + .11; return pt;
  };
  const link = relic && action === 'attack' ? k.cross = { src, target: p(0, 1 + e.dy, reach) } : null;
  const bait = relic && dodge && start;
  k.add(bait ? dur : .48, (_, q) => {
    const u = k.ent(src), m = k.ctx.ents.model(src) as HumanExt | undefined;
    if (!u || !m?.anchors) return;
    const at = frame(u.x, u.y, u.z, rot), view = Math.atan2(k.cam.x - x, k.cam.z - z);
    const f = out(q * 5);
    b.alpha = min(1, q * 12, (1 - q) * 4); b.color.copy(c);
    if (wing) {
      if (jump) {
        if (e.form === 'boots') {
          for (const s of [-1, 1]) {
            b.line(p(s * .85, -.1, 0), at(s * .22, .18, 0), .08, .46);
            for (let i = 0; i < 3; i++) b.line(at(s * .2, .14, 0), at(s * (1.94 - .29 * i), 1.12 - i * .59, -.48), .23, .01, 1, i === 1);
          }
        } else if (e.form === 'board') deck(b, frame(...at(0, .01, 0), rot + .76), 1.72, .47);
        else if (e.form === 'wheel') rim(b, start ? frame(...at(0, .36, 0), rot) : p, start ? 1.46 : reach * out(q), q, start ? .47 : .1);
        else wings(b, at, q, max(1, u.y - y));
        burst(b, p, q, 3.4);
      } else if (dodge) {
        const end = at(0, .77, 0), begin = p(0, .77, 0);
        b.line(begin, end, .17, .32);
        for (const s of [-1, 1]) b.line(p(s * .85, .1, 0), at(s * .4, .15, 0), .06, .21, .94, true);
        if (e.form === 'wheel') rim(b, frame(...at(0, .78, 0), rot + 2 * q), 2.1, q, .44);
        else if (e.form === 'board') {
          deck(b, at, 1.9, .14);
          for (const s of [-1, 1]) b.strip(16, t => [mix(p(s * 1.5, .2, 0), at(s * .56, .1, 0), t), mix(p(s * 1.7, .2, 0), at(s * .76, .1, 0), t)]);
        } else if (e.form === 'wings') wings(b, at, q, 0);
        else for (let i = 1; i <= 3; i++) b.image(m, mix(p(0, 0, 0), at(0, 0, 0), i / 4), 0, 1, .25 + .18 * i, true);
      } else if (e.form) stepStrike(b, p, e, m.anchors.handR.getWorldPosition(bone).toArray(), q);
      else if (hand === 'bow') missiles(b, p, e, q);
      else if (hand === 'hammer') hammerWave(b, p, ground, q, reach);
      else pursuit(b, p, e, m.anchors.handR.getWorldPosition(bone).toArray(), q);
    } else if (armor) {
      if (jump) { quake(b, ground, q); burst(b, p, q, 3); }
      else if (dodge) shatter(b, p, q);
      else shock(b, p, reach, q, e);
    } else if (!relic) {
      if (jump) { plunge(b, p, q, rot); burst(b, frame(...p(0, 0, 2.55), rot), q, 3.3); }
      else if (dodge) {
        b.strip(32, u => {
          const t = 2 * u - 1, d = reach * q - t * t * 1.3, w = .41 * (1 - t * t);
          return [p(4.85 * t, 1.19 + w, d), p(4.85 * t, 1.19 - w, d)];
        });
        for (let j = -1; j <= 1; j++) b.line(p(1.6 * j, .95, 0), p(2.8 * j, 1.14, reach * q - .4), .02, .26, .9, true);
      } else if (hand === 'bow') missiles(b, p, e, q);
      else {
        // 自动锁敌后斩面可能正对视线，换另一侧展开，地裂随刃口一起换边。
        const side = Math.abs(sin(rot - view - .67)) < .49 ? -1 : 1;
        cleave(b, (l, h, d) => p(l * side, h, d), (l, d) => ground(l * side, d), q, hand === 'hammer');
      }
    } else if (link) {
      const side = frame(u.x, u.y, u.z, view), from = side(-2.17, 2.26, .14), to = link.target;
      b.image(m, from, view, f * 2.08, 1);
      const grip = m.anchors[hand === 'bow' ? 'handL' : 'handR'].getWorldPosition(bone).toArray();
      b.line(grip, to, .18, .38, 1, true);
      for (let i = -1; i <= 1; i++) b.line(side(-2.17 + .48 * i, 2.26 + .52 * i, .14), to, .15, .21);
      if (hand === 'hammer') b.line([to[0], to[1] + 5, to[2]], to, .12, .63);
      if (hand === 'bow') arrow(b, frame(...to, rot), 3, true);
      star(b, frame(...to, view), 1.14);
    } else if (jump) {
      if (start) {
        b.image(m, at(0, -.21, 0), view, f * 2, .92, false, -1.2);
        b.line(at(0, 0, 0), p(0, 0, 0), .66, .13);
      } else {
        const h = 1.12 + 7 * (1 - sat(3 * q)) ** 2;
        b.image(m, p(0, h + .26, 0), view, 3.65, 1);
        const face = frame(x, y, z, view);
        for (const s of [-1, 0, 1]) b.line(face(s * 1.03, h + 9, 0), face(s * .83, 0, 0), .52, s ? .42 : 1.33, .93, s === 0);
        burst(b, p, q, 4);
      }
    } else if (bait) {
      const pulse = .5 + .5 * cos(23 * q + 14 * q * q);
      b.image(m, p(0, 1.35, 0), view, f * (1.6 + .42 * pulse + q), .5 + .5 * pulse);
    } else {
      b.image(m, p(0, 1.63, 0), view, 2.1 + 2.6 * out(q), 1);
      const face = frame(x, y + 1.54, z, view);
      for (let i = 0; i < 12; i++) {
        const t = i * TAU / 12, r = (i % 2 ? 3.2 : 4.32) * out(2.2 * q);
        const edge = (w: number, d: number) => face(d * cos(t) - w * sin(t), d * sin(t) + w * cos(t), -.15);
        b.strip(2, u => {
          const w = u === .5 ? .27 : 0; return [edge(w, u * r), edge(-w, u * r)];
        }, 1, !!(i % 2));
      }
    }
  });
}

/** 收拢的背翼、背板与轮从正后方容易只剩侧棱，沿遁形勾一圈薄光。 */
export function drawForm(k: Kit) {
  const s = k.ctx.store, state = s.vit.peek()?.forms;
  if (!state?.wing && !state?.armor) return;
  const u = k.ent(s.you), gear = u?.v.gear;
  if (!u || !gear || u.v.ult || u.v.downed || u.anim === 'swim' || u.anim === 'dead' || u.anim === 'sleep') return;
  const b = k.follow ??= new FollowBatch(k.root, k.cam), at = frame(u.x, u.y, u.z, u.rot);
  const t = k.time, breath = sin(4 * t), dim = k.focus > t ? .28 : 1;
  if (state.armor && state.sustain && gear.armor) {
    const left = state.armor.left;
    b.color.copy(beamColor(soulPal(gear.armor).beam));
    b.alpha = dim * (left < 1.6 ? .54 + .39 * cos(20 * t) : .66 + .08 * breath);
    for (const s of [-1, 1]) {
      const point = (x: number, y: number) => at(s * x, y, -.28);
      b.line(point(0, 1.13), point(.3, 1.36), .028, .051, 1, true);
      b.line(point(.3, 1.36), point(.5, 1.27), .072, .018);
      b.line(point(.5, 1.27), point(.35, 1.04), .027, .012);
      b.line(point(0, 1.13), point(.13, 1.3), .04, .012);
    }
  }
  if (!state.wing || !gear.wing) return;
  const form = state.wing.form;
  b.color.copy(beamColor(soulPal(gear.wing).beam)); b.alpha = dim * (.74 + .09 * breath);
  if (form === 'wings') {
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const point = (a: number, h: number) => at(side * (.16 + a * (1.16 - i * .17)), 1.16 + a * (.68 + .09 * breath - .34 * i) + .15 * sin(PI * a) + h, -.31 - .23 * a);
      b.strip(9, a => [point(a, 0), point(a, -.13 * sin(PI * a))], .93, i === 1);
    }
  } else if (form === 'wheel') rim(b, frame(...at(0, .98, -.34), u.rot), .87, .31 * t, .93);
  else if (form === 'board') deck(b, frame(...at(0, .055, 0), u.rot + .84), 1.02, .07);
}

/** 绝技的宽面、折线、光剑和火星都写进同一批，顺序在敌方预警之下。 */
import { Vector3 } from 'three';
import type { FxEvent } from '../../../shared/protocol';
import { ULT_STYLES, ruleOf, type UltGauge, type UltPin } from '../../../shared/data/ult-styles';
import type { CEnt } from '../../state';
import type { HumanExt } from '../models/human';
import { beamOf } from '../models/gear/shells';
import { FollowBatch, type Pt } from './follow-batch';
import { burstSix, sustainSix } from './ult-six';
import type { Kit } from './kit';

type Wave = Extract<FxEvent, { f: 'ultwave' }>;
type Burst = Extract<FxEvent, { f: 'ultburst' }>;
type Spike = Extract<FxEvent, { f: 'ultpin' }>;
const { sin, cos, PI, min, max } = Math, TAU = PI * 2;
const sat = (x: number) => min(1, max(0, x)), smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x));
const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
type At = (l: number, h: number, d: number) => Pt;
function frame(x: number, y: number, z: number, rot: number): At {
  const s = sin(rot), c = cos(rot);
  return (l, h, d) => [x + c * l + s * d, y + h, z - s * l + c * d];
}
const model = (k: Kit, src: number) => k.ctx.ents?.model?.(src) as HumanExt | undefined;
const batch = (k: Kit, color: string, alpha: number) => {
  const b = k.follow ??= new FollowBatch(k.root, k.cam);
  b.color.set(color); b.alpha = alpha; return b;
};
const ICE = '#36aeff', VOLT = '#8040ff';
function sparks(b: FollowBatch, at: At, r: number, q: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, f = r * (.35 + .65 * sin(i * 31) ** 2);
    const p = (t: number) => at(sin(a) * t, t * (.24 + (i % 5) * .25), cos(a) * t);
    b.line(p(f * max(0, q - .27)), p(f * (q + .16)), .105, 0, 1 - q * .8, i % 4 !== 0);
  }
}
function star(b: FollowBatch, at: At, r: number) {
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, h = i % 2 ? r * .43 : r;
    b.line(at(0, 0, 0), at(cos(a) * h, sin(a) * h, 0), r * .25, 0, 1, true);
  }
}

// 按实体隔离，退出后同一编号的下一局不会继承旧剑或音效。
interface Art { seg: number; beat?: number; sampled?: number; pins?: number; wave?: Wave; fade: number; landing: Set<number>; raising?: boolean }
const arts = new WeakMap<CEnt, Art>();
function art(u: CEnt) {
  let a = arts.get(u);
  if (!a) arts.set(u, a = { seg: 0, fade: 0, landing: new Set() });
  return a;
}
function active(k: Kit, id: number, a?: Art) {
  const u = k.ent(id);
  return !a || u && arts.get(u) === a;
}
export function playUltWave(k: Kit, e: Wave) {
  const me = e.src === k.ctx.store.you, kind = model(k, e.src)?.gear?.('weapon')?.kind;
  const hammer = kind === 'hammer', spear = kind === 'spear', bow = kind === 'bow', at = frame(e.x, e.y, e.z, e.rot);
  const u = k.ent(e.src), a = u && art(u), color = beamOf(u?.v.gear?.armor ?? u?.v.ult ?? 'leafox');
  if (a) { a.wave = e; a.fade = k.time + .085; }
  if (me) k.ctx.audio?.sfx('ultwave');
  // 规则给的是全宽，按正常背视的透视缩短补偿。弓的远段沿用长射程。
  const dur = bow && e.len > 8 ? .58 : .39;
  k.add(dur, (_, t) => {
    if (!active(k, e.src, a)) return;
    const fade = a && a.wave !== e ? sat((a.fade - k.time) / .085) : 1;
    if (!fade) return;
    const b = batch(k, color, (me ? 1 : .24) * fade * sat((1 - t) * 5));
    const q = sat(t * dur / (dur - .04)), d = min(e.len, .58 + (e.len - .58) * q);
    const r = e.w * (.66 + .37 * q), len = min(d + .9, bow ? 5 : 3.4);
    const path = (u: number, trail: number) => {
      const x = u * 2 - 1, v = Math.abs(x), f = spear ? v * 2.2 : bow ? 1.85 * v ** 1.4 : 1.64 * x * x;
      const h = bow ? .36 * v : spear ? .08 : .49 * x + .28 * x * x;
      const p = at(x * r * (spear ? .86 : 1) * (1 - trail * .26), h - trail * .64, d - f * min(1, d / 2) - len * trail);
      if (hammer) p[1] = k.floor(p[0], e.y, p[2]) + .21 + trail * .26;
      return p;
    };
    b.strip(me ? 24 : Math.hypot(k.cam.x - e.x, k.cam.z - e.z) > 24 ? 5 : 12, u => [path(u, 0), path(u, 1)], 1, false, 2);
    if (!me) return;
    b.strip(24, u => {
      const p = path(u, 0), h = (.32 + .09 * q) * sin(u * PI);
      return [[p[0], p[1] + h, p[2]], [p[0], p[1] - h * .44, p[2]]];
    }, .72);
    for (const s of [-1, 1]) {
      if (spear || bow) {
        const o = (d0: number, x: number, h = 0) => at(x * s, h, d + d0);
        b.strip(2, u => [o(.88 - 1.19 * u, 0), o(.88 - 1.49 * u, (bow ? .62 : .32) * u)], 1, bow);
        b.line(o(-len, .035), o(.95, 0), .12, .016, 1, true);
        if (spear) b.strip(18, u => {
          const a = u * 7 + 9 * t, w = .55 * (1 - u);
          return [o(-len + u * len, w * cos(a), s * w * sin(a)), o(-len + u * len - .2, w * cos(a), s * w * sin(a) - .08)];
        }, .85);
        else {
          b.line(o(-len, 1.54), o(-.46, .46), 0, .155);
          b.line(o(-len, .024), o(.82, 0), .09, .17, .93, true);
        }
      } else if (hammer) {
        for (let i = 0; i < 5; i++) {
          const p = path(.5 + s * (.04 + .09 * i), 0), l = .62 + .63 * sin(1.5 * i + 5 * t) ** 2;
          b.line(p, [p[0] + s * .16, p[1] + l, p[2] - .17], .25, 0, .95, true);
        }
      } else b.strip(22, u => {
        const h = .2 + .18 * s * (u - .5) + .13 * s;
        return [path(u, h), path(u, h + .032 * sin(u * PI))];
      }, .76, s === 1);
    }
  });
}

// 每个钉点用同一个剑形，落地时剑尖朝下，飞回时剑柄先到手。
function blade(b: FollowBatch, at: At, l: number, w: number, rich: boolean) {
  b.strip(5, u => {
    const x = w * min(1, u * 5) * (1 - .2 * u);
    return [at(-x, u * l * .77, 0), at(x, u * l * .77, 0)];
  });
  b.line(at(0, 0, 0), at(0, l * .8, 0), .005, w * .42, .96, true);
  b.line(at(0, l * .77, 0), at(0, l, 0), w * .49, w * .42);
  for (const s of [-1, 1]) b.strip(2, u => {
    const x = w * 2.6 * u, y = l * (.77 - .04 * sin(PI * u));
    return [at(s * x, y, 0), at(s * x, y + w * (1 - u), 0)];
  }, 1, true);
  if (rich) star(b, (x, y, z) => at(x, y + l * .78, z), w * 2.45);
}
function pin(k: Kit, e: UltPin, a: number, lift: number, hot: boolean) {
  const at = frame(e.x, e.y + lift, e.z, Math.atan2(k.cam.x - e.x, k.cam.z - e.z));
  const b = batch(k, ICE, a);
  blade(b, at, 2.12, hot ? .22 : .156, hot);
  b.line(at(-.5, .15, 0), at(.5, .15, 0), .065, .065, .8, true);
}
export function playUltPin(k: Kit, e: Spike) {
  const me = e.src === k.ctx.store.you, u = k.ent(e.src), a = u && art(u);
  a?.landing.add(e.id);
  if (me) k.ctx.audio?.sfx('ultpin', e.x, e.y, e.z);
  k.add(.3, (_, t) => {
    if (!active(k, e.src, a) || a && !a.landing.has(e.id)) return;
    pin(k, e, me ? 1 : .3, 2.4 * (1 - smooth(t * 2.6)), me);
    if (t > .32 && me) sparks(k.follow!, frame(e.x, e.y, e.z, 0), 1.35, (t - .32) * 1.45, 12);
  }, () => a?.landing.delete(e.id));
}
export function updatePins(k: Kit) {
  const s = k.ctx.store, g = s.vit.peek()?.ultOn, e = k.ent(s.you);
  if (e && g) syncPins(k, e, g);
  if (!s.solo) for (const other of s.ents.values()) {
    if (other !== e && other.v.ultOn) syncPins(k, other, other.v.ultOn);
  }
  if (!e) return;
  if (!g) {
    if (arts.delete(e)) k.focus = 0;
    return;
  }
  if (g.style === 'recall') for (const id of g.cuts ?? []) {
    const u = k.ent(id); if (!u) continue;
    const b = batch(k, ICE, .84);
    b.strip(24, t => [.88, .955].map(r => [u.x + r * sin(TAU * t), u.y + .16, u.z + r * cos(TAU * t)]) as [Pt, Pt], 1, true);
  }
}
function syncPins(k: Kit, e: CEnt, g: UltGauge) {
  const me = k.ctx.store.you === e.id;
  const a = art(e);
  if (me && g.seg > a.seg) k.ctx.audio?.sfx('ultseg');
  a.seg = g.seg;
  // 快照之间让细圈按渲染帧连续收缩，每次服务器报时重新对齐。
  const start = me && g.style === 'beat' ? g.beatStart ?? k.ctx.store.drumAt?.peek() : undefined;
  if (start !== undefined) g = { ...g, beatTime: Math.max(0, performance.now() / 1000 - start) };
  if (a.beat !== g.beatTime) { a.beat = g.beatTime; a.sampled = k.time; }
  if (g.style === 'pack' && g.seg >= 3 || g.anchor || g.beatTime !== undefined)
    sustainSix(k, batch(k, ICE, me ? 1 : .23), e, g, me, k.time - (a.sampled ?? k.time));
  if (g.style === 'recall' && a.pins !== g.pins.length) {
    const wheel = model(k, e.id)?.gear?.('armor')?.wheel;
    if (wheel) wheel.pins = a.pins = min(3, g.pins.length);
  }
  if (g.style !== 'recall' || !g.pins.length) return;
  for (const p of g.pins) {
    if (!a.landing.has(p.id)) pin(k, p, me ? .96 : .28, 0, false);
    if (me) batch(k, ICE, .94).line([p.x, p.y + 1, p.z], [e.x, e.y + .95, e.z], .045, .03, .96, true);
  }
}

// 状态随下一包消失，齐爆从上一帧显示过的印取层数。
const stacks = new WeakMap<CEnt, { t: number; n: number }>();
export function drawUltMark(k: Kit, id: number, x: number, y: number, z: number, n: number) {
  const u = k.ent(id); if (u) stacks.set(u, { t: k.time, n });
  const at = frame(x, y + .47, z, Math.atan2(k.cam.x - x, k.cam.z - z)), b = batch(k, VOLT, .94);
  b.strip(20, u => {
    const p = (r: number) => at(r * sin(u * TAU), r * cos(u * TAU), 0);
    return [p(.33), p(.4)];
  });
  b.color.set('#ffc646');
  b.line(at(.105, .235, 0), at(-.114, 0, 0), .025, .12);
  b.line(at(-.114, 0, 0), at(.114, 0, 0), .088);
  b.line(at(.114, 0, 0), at(-.105, -.235, 0), .12, .025);
  for (let i = 0; i < min(n, 5); i++) {
    const a = (i - (n - 1) / 2) * .53;
    b.line(at(.39 * sin(a), .39 * cos(a), 0), at(.62 * sin(a), .62 * cos(a), 0), .16, .052);
  }
}
function layers(k: Kit, p: Pt) {
  let d = 4, best = 1;
  for (const u of k.ctx.store.ents.values()) {
    const a = stacks.get(u), n = u.v.st?.find(s => s[0] === 'ultmark')?.[1] ?? (a && k.time - a.t < .42 ? a.n : 0);
    if (!n) continue;
    const f = (u.x - p[0]) ** 2 + (u.z - p[2]) ** 2 + (u.y - p[1]) ** 2;
    if (f < d) { d = f; best = n; }
  }
  return best;
}
function bolt(b: FollowBatch, from: Pt, to: Pt, seed: number, w: number, n: number, bend: number) {
  let last = from;
  for (let j = 1; j <= n; j++) {
    const p = mix(from, to, j / n);
    if (j < n) {
      p[0] += bend * sin(seed + j * 75.9); p[2] += bend * cos(seed + j * 17);
      p[1] += bend * sin(j * 27 + seed);
    }
    b.line(last, p, w, w * .87); last = p;
  }
}
function thunder(k: Kit, b: FollowBatch, pts: Pt[], ns: number[], t: number, me: boolean) {
  const hit = sat(t * 1.85), seed = Math.floor(t * 24);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], at = frame(...p, Math.atan2(k.cam.x - p[0], k.cam.z - p[2])), w = .19 + .062 * ns[i];
    const h = .25, top = at(.33, 11, 0), base = at(0, h, 0);
    const r = w * (1 - .49 * hit) * (1 + .17 * sin(t * 68));
    b.strip(16, u => {
      const x = sin(25 * u + seed) * .16 + .33 * u;
      return [at(x - r, h + 11 * u, 0), at(x + r, h + 11 * u, 0)];
    }, .86);
    bolt(b, top, base, seed + i, r * 1.95, 16, .24);
    if (!me) continue;
    for (const s of [-1, 1]) bolt(b, at(s * 1.35, 6.8, -.24), base, seed * s + i, .098, 8, .4);
    if (hit > 0) {
      for (const s of [-1, 1]) b.line(at(s * .18, .16, 0), at(s * (1 + w), 1.82 + w, 0), .31 * (1 - hit), 0, .93, true);
      star(b, (x, y, z) => at(x, y + .45, z), (1 - hit * .64) * 1.75);
      sparks(b, at, 1.45 + 2 * w, hit, k.low ? 8 : 16);
      if (pts.length >= 3 || i > 0) {
        const q = pts[(i + 1) % pts.length];
        bolt(b, at(0, 1, 0), [q[0], q[1] + 1, q[2]], seed + i, .164, 13, .315);
      }
    }
  }
}
const palm = new Vector3();
function hand(k: Kit, src: number, fallback: Pt): Pt {
  const m = model(k, src), left = m?.gear?.('weapon')?.pieces[0]?.m === 'handL';
  const grip = m?.anchors?.[left ? 'handL' : 'handR'];
  return grip ? grip.getWorldPosition(palm).toArray() : fallback;
}
function nine(k: Kit, b: FollowBatch, e: Burst, t: number, me: boolean) {
  const at = frame(e.x, e.y, e.z, e.rot), swing = smooth((t - .27) / .18), rise = smooth(t / .26);
  const grip = hand(k, e.src, at(0, 1.35 + rise * 1.6 - swing * 1.76, .32));
  const origin = frame(...grip, e.rot);
  if (t < .31 && me) for (let i = -4; i <= 4; i++) {
    const a = i * .38, x = sin(a) * (1 + 1.4 * sin(PI * rise)), y = 1.4 + cos(a) * .76 + 2.3 * rise;
    const p = (u: number, edge: number) => {
      const d = x * (1 - .45 * u) + edge * sin(u * PI) * .126;
      return mix(at(d, y + u * .7, -.32 + 1.2 * rise + u * .3), origin(edge * .15, u * .6, u), rise ** 3);
    };
    b.strip(8, u => [p(u, -1), p(u, 1)], 1, i % 2 === 0);
    b.line(p(.5, 0), at(.5 * sin(a), 1.36 + cos(a) * .66, -.33), .12, 0, .8);
  }
  if (t >= .18 && t < .59) {
    const a = 1.09 - 1.22 * swing, l = 10.6 * smooth((t - .18) / .15), w = .72 * min(1, l / 2);
    const p = (d: number, x: number, h = 0) => origin(x, d * sin(a) + h * cos(a), d * cos(a) - h * sin(a));
    const fade = sat((.59 - t) / .125);
    b.strip(16, u => {
      const r = w * min(.33 + u * 4, 1, (1 - u) * 5);
      return [p(u * l, -r, -.7 * r), p(u * l, r, .7 * r)];
    }, fade);
    b.line(p(0, 0), p(l, 0), w * .66, .032, fade, true);
    for (const s of [-1, 1]) {
      b.line(p(.21, 0), p(.77, 1.17 * s), .3, .022, fade, true);
      if (me) b.strip(14, u => {
        const r = s * w * min(.33 + u * 4, 1, (1 - u) * 5);
        return [p(l * u, r, r * .7), p(l * u, r * .86, r * .6)];
      }, fade, true);
    }
    if (me) for (let j = 0; j < 3; j++) {
      const d = l * (.24 + .165 * j);
      for (const s of [-1, 1]) {
        const x = w * s * .54;
        b.line(p(d - .42, 0), p(d, x, x * .7), .086, .08, fade, true);
        b.line(p(d, x, x * .7), p(d + .42, 0), .08, .086, fade, true);
      }
    }
    if (me && swing > .08 && swing < 1) b.strip(16, u => {
      const d = u * l;
      return [p(d, 0), origin(0, d * sin(a + .5), d * cos(a + .5))];
    }, .63, false, 2);
  }
  if (t < .426) return;
  const q = sat((t - .426) / .31), ground = (x: number, z: number) => {
    const p = at(x, 0, z); p[1] = k.ground(p[0], p[2], e.y) + .18; return p;
  };
  b.strip(24, u => [ground(-.13, 1 + u * 10), ground(.13, 1 + u * 10)], 1, true);
  if (!me) return;
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, z = i * .735 + 2, d = s * (.74 + .53 * sin(i * 33) ** 2) * (.62 + q);
    const a = ground(d * .48, z + .31), c = ground(d * .69, z + .16);
    b.line(ground(0, z), a, .15, .1, 1, true); b.line(a, c, .1, .08, 1, true); b.line(c, ground(d, z + .42), .08, 0, 1, true);
    b.line(ground(0, z), at(d * .68, 1.43 + 2.64 * sin(i * 31) ** 2, z + .46), .39 * (1 - q), .01, 1, true);
    if (i % 4 === 0) sparks(b, frame(...ground(0, z), e.rot), 3.4, q, k.low ? 9 : 20);
  }
}
function crossings(k: Kit, e: Burst, p: Pt) {
  const dx = e.x - p[0], dz = e.z - p[2], hits: { at: At; t: number }[] = [];
  for (const u of k.ctx.store.ents.values()) {
    if (u.id === e.src || !k.side(u.id).foe) continue;
    const t = sat(((u.x - p[0]) * dx + (u.z - p[2]) * dz) / max(.01, dx * dx + dz * dz));
    if (Math.hypot(u.x - p[0] - dx * t, u.z - p[2] - dz * t) <= 1.25 && Math.abs(u.y - p[1] - (e.y - p[1]) * t) < 2)
      hits.push({ at: frame(u.x, u.y + k.height(u.id) * .52, u.z, e.rot), t });
  }
  return hits;
}
function recall(k: Kit, b: FollowBatch, e: Burst, pts: Pt[], cuts: ReturnType<typeof crossings>[], t: number, me: boolean) {
  const u = k.ent(e.src) ?? e, at = frame(u.x, u.y, u.z, e.rot), grip = hand(k, e.src, at(-.33, 1.2, .32));
  const q = smooth((t - .104) / .392), dock = smooth((t - .496) / .13);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], base: Pt = [p[0], p[1] + .8, p[2]], home = at(i === 1 ? .85 : -.85, i === 2 ? 1.54 : 1.27, -.38);
    const point = (v: number): Pt => {
      const m = mix(base, grip, v); m[1] += .68 * sin(PI * v); return m;
    };
    const a = mix(point(q), home, dock), v = sat((t - .1) * 8), h = 1 - dock * .72;
    if (t < .63) {
      const f = frame(...a, Math.atan2(p[0] - grip[0], p[2] - grip[2]));
      blade(b, (x, y, z) => f(x * (1 - .65 * v), (y - .8 * h) * (1 - v) + z + v * (x + .12 * y), v * (y - .8 * h)), 2.12 * h, .19 * h, me);
      if (t < .16 && me) star(b, f, 1.22);
    }
    if (me && t < .19) b.line(base, grip, .15, .08, 1 - t / .19, true);
    if (t > 0) {
      b.line(base, a, .088, .24, sat((.74 - t) * 4), true);
      if (!me) continue;
      b.strip(18, r => {
        const p = point(q * r), z = .28 * sin(PI * r);
        return [[p[0], p[1] - z, p[2]], [p[0], p[1] + z, p[2]]];
      }, sat((.61 - t) * 4));
      if (q > .04 && dock === 0) star(b, frame(...a, e.rot), .81);
      for (const hit of cuts[i]) {
        const f = hit.at, d = i % 2 ? 1.02 : -1.02;
        b.line(f(d, -.69, -.48), f(-d, 1.06, -.48), .035, .21, sat((.73 - t) * 3), true);
        if (Math.abs(q - hit.t) < .26) star(b, f, .82);
      }
      if (dock > 0) {
        b.line(grip, a, .092, .15, 1, true);
        sparks(b, frame(...home, e.rot), 1.12, sat((t - .51) * 3), 9);
      }
    }
  }
}
// 举刃用起手包，落点用伤害同拍的出手包，慢帧下也不再多等一次前摇。
export function raiseNine(k: Kit, src: number, wind: number = ULT_STYLES.nine.wind) {
  const u = k.ent(src); if (!u?.v.ultOn || ruleOf(u.v.ultOn.style) !== 'nine') return;
  const a = art(u), h = model(k, src), me = k.ctx.store.you === src;
  a.raising = true;
  if (h?.anim) h.anim.ult = { style: 'nine', t: 0, n: 9 };
  if (me) k.ctx.audio?.sfx('ultnine');
  k.add(wind, (_, q) => {
    if (!a.raising || !active(k, src, a)) return;
    nine(k, batch(k, '#0bffac', me ? 1 : .23), { f: 'ultburst', src, style: 'nine', x: u.x, y: u.y, z: u.z, rot: u.v.rot ?? u.rot, n: 9 }, .425 * q, me);
  });
}
export function playUltBurst(k: Kit, e: Burst) {
  const me = e.src === k.ctx.store.you, pts = e.pts ?? [], h = model(k, e.src);
  const u = k.ent(e.src), a = u && art(u), raised = e.style === 'nine' && a?.raising;
  if (a) { a.raising = false; a.landing.clear(); a.wave = undefined; a.fade = k.time + .065; }
  if (h?.anim && e.ok !== false) h.anim.ult = { style: e.style, t: e.style === 'nine' ? ULT_STYLES.nine.wind : 0, n: e.n };
  const ns = e.style === 'mark' ? pts.map(p => layers(k, p)) : [];
  const cuts = me && e.style === 'recall' ? pts.map(p => crossings(k, e, p)) : [];
  const color = e.style === 'mark' ? VOLT : e.style === 'recall' ? ICE : '#0bffac';
  if (me && e.ok !== false) {
    if (!raised) k.ctx.audio?.sfx('ult' + e.style);
    k.ctx.ctl?.kick?.(-2.8); k.focus = k.time + .48;
    k.shake?.(.32, e.x, e.z);
  }
  const dur = e.style === 'nine' ? .45 : e.style === 'beat' ? .53 : .84;
  k.add(dur, (_, q) => {
    if (!active(k, e.src, a)) return;
    const t = q * dur, b = batch(k, color, (me ? 1 : .23) * sat((1 - q) * 4));
    if (e.style === 'nine') nine(k, b, e, .426 + t, me);
    else if (e.style === 'mark') thunder(k, b, pts, ns, t, me);
    else if (e.style === 'recall') recall(k, b, e, pts, cuts, t, me);
    else burstSix(k, b, e, q, me);
  });
}

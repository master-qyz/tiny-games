import { ATTACH, ATTACH_BEASTS, type Perch, type Verb } from '../../../shared/data/attach';
import type { EntView, FxEvent } from '../../../shared/protocol';
import { chest, intake, preview, reach } from '../../input/array';
import type { Display } from './index';
import { around, hue, Ink, plus, sat, TAU, V, W, type Point } from './ink';
import { Shapes } from './shapes';
import { goods } from './elements';

export type Knock = Extract<FxEvent, { f: 'knock' }>;
export type Hit = { v: EntView; p: Point };
export interface Round { e: Knock; k: Perch; t: number; hits: Hit[]; aims: Hit[]; p: Point; extra?: string; verb: Verb }
const { sin, cos, PI, max, min } = Math;
const gold = 0xffbf30;
export const at = (r: Display) => new V(r.e.x, r.e.y, r.e.z);
export function origin(p: Point, k: Perch, rot: number) {
  if (k === 'lamp_paper') return around(p, rot + .18, .326, 1.87);
  return plus(p, 0, k === 'scarecrow' ? 1.13 : k === 'well' ? .83 : k === 'plot' ? .56 : .98);
}

export class Actions {
  rounds: Round[] = [];
  constructor(private ink: Ink, private models: Shapes) {}
  begin(e: Knock, k: Perch, hits: Hit[], source: EntView) {
    const verb = ATTACH_BEASTS[e.sp]?.verb;
    const extra = source.hosts?.[1]?.sp;
    const points = reach(k, extra).focus ? preview({ ...source, hosts: [{ sp: e.sp, uid: '' }, ...source.hosts?.slice(1) ?? []] }, e, hits.map(h => h.v)).centers : [];
    const aims = points?.length ? hits.filter(h => points.includes(h.v)) : hits;
    if (verb) this.rounds.push({ e, k, hits, aims, verb, extra, t: 0, p: new V(e.x, e.y, e.z) });
  }
  // 收割和吸附隔得很近时，预告里还没有这把麦子。只补已消失且沿途有箱子的掉落。
  collected(h: Hit, recs: ReadonlyMap<number, Display>) {
    const a = this.rounds.find(q => q.verb === 'pull' && Math.abs(q.t - ATTACH.delay) <= .19 &&
      Math.hypot(h.p.x - q.p.x, h.p.z - q.p.z) <= reach(q.k, q.extra).r && this.box(recs, h.p, q.p));
    if (a && !a.hits.some(t => t.v.id === h.v.id)) a.hits.push(h);
  }
  update(dt: number, recs: ReadonlyMap<number, Display>) {
    const ink = this.ink;
    this.rounds = this.rounds.filter(a => (a.t += dt) < 1.27);
    // 同一件可能同时有前一击和副灵的回响。先保命中，再铺外围。
    const count = this.rounds.reduce((n, a) => n + a.hits.length, 0);
    const crowded = count > 320, busy = crowded || count > 80 || this.rounds.length > 8;
    for (const a of this.rounds) {
      ink.distant = busy || (recs.get(a.e.id)?.dist ?? 0) > 18;
      const { t, k, verb, p, e, hits } = a, start = origin(p, k, recs.get(e.id)?.e.rot ?? 0);
      const c = hue[e.sp], { pick, focus } = reach(k, a.extra);
      for (const [i, h] of hits.entries()) {
        const target = recs.get(h.v.id), end = h.p;
        if (target && t < ATTACH.delay && h.v.k !== 'drop') end.set(target.e.x, end.y, target.e.z);
        const delay = pick ? i * .17 / max(hits.length - 1, 1) : 0;
        if (t < delay) continue;
        const q = sat((t - delay) / (ATTACH.delay - delay)), fade = 1 - sat((t - ATTACH.delay - delay) * 2.7);
        if (fade > 0) {
          const direct = !focus || a.aims.includes(h);
          const from = direct ? start : a.aims.reduce((l, r) => l.p.distanceTo(end) < r.p.distanceTo(end) ? l : r).p;
          const path = (u: number) => plus(from.clone().lerp(end, u), 0, verb === 'zap' ? 0 : sin(PI * u) * min(1.38, from.distanceTo(end) * .26));
          const tip = path(q), strong = focus && direct ? 2.1 : 1;
          if (crowded) ink.line(from, tip, .061 * strong, c, fade);
          else if (verb === 'zap') ink.bolt(from, tip, c, t, fade, .067 * strong);
          else {
            let last = tip;
            for (let j = 1; j <= (busy ? 2 : 9); j++) {
              const b = path(max(0, q - j * (busy ? .24 : .075)));
              ink.ray(last, b, .095 * strong * (1 - j / 10), c, fade); last = b;
            }
          }
          ink.star(tip, .28 * strong, c, fade);
          if (q < 1) { if (!crowded) this.seed(verb, tip, c, t, strong * 1.43); }
          else {
            const spot = end.clone().addScaledVector(ink.front, .38);
            ink.star(spot, .46 * strong, c, fade);
            if (!crowded) ink.ring(spot, .18 + .52 * (1 - fade), .063, c, fade, true);
            if (target?.root && h.v.k !== 'drop') target.root.userData.rim = true;
          }
        }
        if (verb === 'pull' && t >= ATTACH.delay && h.v.k === 'drop') {
          const box = !target && this.box(recs, end, start);
          const u = sat((t - ATTACH.delay - .04 * (i % 4)) / .77), b = sat(u / (box ? .59 : 1)), f = sat((u - .59) / .41);
          const dest = target ? plus(at(target), 0, .39) : start;
          const pos = around(end.clone().lerp(dest, b), TAU * b + i * 1.57, .47 * sin(PI * b), sin(PI * b) * 1.26);
          if (box) { pos.lerp(box, f); pos.y += sin(PI * f) * .92; }
          if (target?.root) target.root.visible = false;
          const scale = target ? 1 : min(1, (1 - u) * 6);
          if (!goods(ink, this.models, h.v.item, pos, scale, t * 8)) {
            if (h.v.item?.startsWith('seed_')) this.models.put('leaf', pos, .66 * scale, t, t * 7);
            else this.models.put('rock', pos, .21 * scale, t, t * 7);
          }
          ink.sprite(pos, 1.08, gold, .54);
          ink.ring(pos, .48 * scale, .035, c, .85, true, t * 11, PI * 1.41);
          if (box && f > .72) ink.star(box, (1 - f) * 3, gold);
        }
      }
    }
    for (const a of this.rounds) {
      if (ink.room < (busy ? 4200 : 480)) break;
      ink.distant = busy || (recs.get(a.e.id)?.dist ?? 0) > 18;
      const { k, t, hits, extra, e, p, verb } = a, { pick, focus, r } = reach(k, extra);
      const c = hue[e.sp], q = sat(t / ATTACH.delay), f = 1 - sat((t - .44) * 1.68);
      if (f <= 0) continue;
      const core = origin(p, k, recs.get(e.id)?.e.rot ?? 0);
      ink.star(core, (.68 - .39 * q) * f, c);
      if (pick || focus) {
        if (!hits.length) { this.seed(verb, plus(core, 0, .52 * f), c, t, f * 2); continue; }
        for (const [i, h] of a.aims.entries()) {
          const d = t - (pick ? i * .17 / max(1, hits.length - 1) : 0);
          if (d < .13) continue;
          const dest = plus(h.p, 0, h.v.y - h.p.y + .13);
          this.field(verb, dest, focus ?? .74, c, d, f, focus ? 1.55 : .66);
        }
      } else this.field(verb, plus(p, 0, .13), r, c, t, f, k === 'well' ? 1.08 : .86);
    }
    ink.distant = false;
  }
  private box(recs: ReadonlyMap<number, Display>, from: Point, to: Point) {
    let nearest: Point | undefined, d = Infinity;
    for (const { e } of recs.values()) if (!e.v.carried && chest(e.v)) {
      const l = intake(from, to, e);
      if (l < d) { d = l; nearest = new V(e.x, e.y + .7, e.z); }
    }
    return nearest;
  }
  seed(v: Verb, p: Point, c: number, t: number, size: number) {
    const ink = this.ink, m = this.models;
    if (v === 'rain') m.put('drop', p, size);
    else if (v === 'slam') m.put('rock', p, .15 * size, t * 4, t * 7);
    else if (v === 'reap') m.put('leaf', p, size * .75, t * 4, t * 8);
    else if (v === 'zap') ink.bolt(plus(p, -.13 * size, .23 * size), plus(p, .16 * size, -.18 * size), c, t, 1, .05 * size);
    else if (v === 'heat') this.flame(p, size * .37, t, 1);
    else ink.ring(p, .18 * size, .045, c, .96, true, t * 6, PI * 1.7);
    ink.sprite(p, size * .72, c, .76);
  }
  private flame(p: Point, h: number, t: number, f: number) {
    const ink = this.ink, q = plus(p, .21 * h * sin(t * 17 + p.x), h);
    ink.sprite(plus(p, 0, h * .39), h * 1.62, 0xff4012, .83 * f);
    let last = p;
    const n = ink.distant ? 2 : 6;
    for (let j = 1; j <= n; j++) {
      const b = j / n, d = p.clone().lerp(q, b).addScaledVector(ink.right, h * .11 * sin(PI * b) * cos(b * 5 + t * 14));
      const width = (u: number) => h * (.2 + .21 * sin(PI * u)) * (1 - u);
      ink.line(last, d, width(b - 1 / n), b > .64 ? 0xff5117 : gold, f * .82, width(b));
      if (b < .65) ink.line(last, d, width(b - 1 / n) * .54, 0xfff8af, f * .91, width(b) * .54);
      last = d;
    }
  }
  private field(v: Verb, p: Point, radius: number, c: number, t: number, f: number, size: number) {
    const ink = this.ink, m = this.models, q = sat(t / ATTACH.delay);
    const r = radius * (v === 'pull' ? 1 - sat(t - .24) * .86 : .15 + q * .85);
    const n = ink.distant ? 6 : radius < 1 ? 9 : 24;
    ink.pool(p, r * 1.42, c, .38 * f);
    ink.ring(p, r, .17 * size, c, .63 * f); ink.ring(p, r, .046 * size, W, f);
    if (v === 'rain') {
      const h = 2.12 * size + .58;
      for (let i = 0; i < (radius > 3 ? 5 : 1); i++) {
        const a = around(p, i * 1.257, r * .52 * +(radius > 3), h + .13 * sin(i * 4 + t));
        m.put('cloud', a, size * (.84 + q * .47) * f);
      }
      ink.pool(plus(p, 0, .02), r, 0x1698ff, .6 * f);
      for (let i = 0; i < n * 3; i++) {
        const a = i * 2.4, b = (t * 2.82 + i * .39) % 1, d = around(p, a, r * Math.sqrt((i * .721) % 1), (1 - b) * h);
        ink.ray(d, plus(d, -.028, .4 * size), .066 * size, c, f, .01);
        if (!(i % 4)) m.put('drop', d, .94 * size * f, a);
      }
    } else if (v === 'zap') {
      const high = plus(p, 0, 2.45 * size);
      ink.bolt(plus(high, 0, 1.5), p, c, t, f, .14 * size); ink.star(high, .5 * size, c, f);
      for (let i = 0; i < n / 3; i++) {
        const a = i * TAU * 3 / n, end = around(p, a, r, .12);
        ink.bolt(high, end, c, t + i, f, .056 * size);
        ink.bolt(end, around(p, a + TAU * 3 / n, r, .12), c, t, f, .043 * size);
      }
    } else if (v === 'heat') {
      for (let i = 0; i < n * 1.25; i++) {
        const a = i * 2.4 + t, b = (i * .37 + t) % 1, d = around(p, a, r * (.6 + .39 * cos(i * 4)));
        this.flame(d, size * (.44 + .78 * b), t + i, f);
        ink.star(plus(d, 0, b * 2), .085, gold, f);
      }
    } else if (v === 'slam') {
      const h = 2.8 * (1 - q * q) + .17;
      m.put('rock', plus(p, 0, h * size), [.69 * size * f, .54 * size * f, .69 * size * f], t * 2);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, b = .76 + .23 * sin(i), d = around(p, a, r * b, (.18 + .78 * sin(PI * sat((t - .2) * 1.72))) * b);
        m.put('rock', d, size * (.08 + .14 * b) * f, i, t * 6);
        ink.ray(d, plus(d, 0, .66 * size), .079 * size, c, f, 0);
        ink.ray(around(p, a, r * b), around(p, a + .09, r * (b - .45)), .076 * size, c, f, 0);
      }
    } else if (v === 'reap' || v === 'pull') {
      const cut = v === 'reap';
      for (let j = 0; j < 3; j++) {
        let last: Point | undefined;
        for (let i = 0; i <= n; i++) {
          const b = i / n, a = t * 10 + j * TAU / 3 - b * (cut ? 2.4 : 4);
          const d = around(p, a, r * (cut ? 1 - .32 * b : .06 + b), .59 + size * (.29 * sin(a + j) + (cut ? 0 : 1 - b)));
          if (!i && cut) m.put('leaf', d, 1.86 * size * f, a, -1.2);
          if (last) ink.ray(last, d, (.22 * (1 - b) + .014) * size, c, f);
          if (!(i % 5)) ink.star(d, .12 * size, c, f);
          last = d;
        }
      }
    }
  }
}

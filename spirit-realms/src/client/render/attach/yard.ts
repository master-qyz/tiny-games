import { ATTACH, ATTACH_BEASTS, VERBS } from '../../../shared/data/attach';
import type { Ctx } from '../../contract';
import { perch } from '../../input/attach';
import type { Display } from './index';
import { around, hue, Ink, plus, sat, TAU, V, W, type Point } from './ink';
import { Shapes } from './shapes';
import { Actions, at, origin, type Knock, type Hit } from './actions';
import { Arrange } from './arrange';
import { Elements } from './elements';

const water = 0x42dfff, gold = 0xffc338;
const { sin, cos, PI } = Math;
const pumpkinR = (sp: string) => sp === 'pebblehog' ? 1.33 : sp === 'leafox' ? .35 : .58;
export class Yard {
  private gone = new Map<number, Hit & { until: number }>();
  private time = 0;
  private actions: Actions;
  private preview: Arrange;
  elements: Elements;
  constructor(private ink: Ink, private models: Shapes, private c: Ctx) {
    this.actions = new Actions(ink, models); this.preview = new Arrange(c, ink); this.elements = new Elements(ink, models);
  }
  dispose() { this.preview.dispose(); }
  center(r: Display | undefined, fallback: Point) {
    if (!r) return fallback;
    const k = perch(r.e.v);
    return k ? origin(at(r), k, r.e.rot) : plus(at(r), 0, r.e.v.k === 'drop' ? .37 : .62);
  }
  embers(p: Point, t: number, age: number) {
    const fade = sat((3.7 - age) * 1.6);
    if (!fade) return;
    for (let i = 0; i < 11; i++) {
      const b = i * 2.4, q = plus(p, sin(b) * .43, .19, cos(b) * .39);
      this.actions.flame(q, (.65 + .22 * sin(i * 5 + t * 11)) * fade, t + i, fade);
      this.ink.star(plus(q, 0, .48 + (i * .33 + t * .68) % .73), .062, gold, fade);
    }
  }
  forget(r: Display, recs: ReadonlyMap<number, Display>) {
    this.elements.forget(r.e.id);
    const h = { v: r.e.v, p: this.center(r, at(r)), until: this.time + 1 };
    this.gone.set(r.e.id, h);
    if (h.v.k === 'drop') this.actions.collected(h, recs);
  }
  knock(e: Knock, recs: ReadonlyMap<number, Display>) {
    const v = recs.get(e.id)?.e.v, k = v && perch(v); if (!k) return;
    const hits: Hit[] = [];
    for (const id of e.hit ?? []) {
      const r = recs.get(id), h = r ? { v: r.e.v, p: this.center(r, at(r)) } : this.gone.get(id);
      if (h) hits.push(h);
    }
    const verb = ATTACH_BEASTS[e.sp]?.verb, el = verb && VERBS[verb].el;
    if (el) for (const target of [v, ...hits.map(h => h.v)]) this.elements.refresh(target.id, el);
    this.actions.begin(e, k, hits, v);
  }
  update(recs: ReadonlyMap<number, Display>, dt: number, time: number, flights: { id?: number; t: number; dur: number; toHand: boolean }[]) {
    this.time = time;
    for (const [id, last] of this.gone) if (last.until <= time) this.gone.delete(id);
    for (const { root, e } of recs.values()) if (root) {
      root.userData.rim = false; root.userData.sheen = 0;
      if (e.v.k === 'bld' || e.v.k === 'drop') root.visible = true;
      if (e.v.def === 'scarecrow') { root.rotation.y = e.rot; root.position.y = e.y; }
    }
    const held = this.preview.update(recs, time);
    this.actions.update(dt, recs);
    const beat = this.c.store.tour.peek();
    this.elements.update(dt, time, recs, beat === 'ownLook' ? 'copperbar' : beat === 'moveLook' ? 'coal' : undefined);
    for (const r of recs.values()) {
      const v = r.e.v, hosts = v.hosts;
      if (!hosts?.length || !r.root || r.dist > 40 && held?.id !== v.id) continue;
      const k = perch(v), sp = hosts[0].sp, verb = ATTACH_BEASTS[sp]?.verb;
      if (!k || !verb) continue;
      const f = flights.find(b => b.id === v.id && !b.toHand), arriving = f && f.t < f.dur * .8;
      if (arriving && hosts.length === 1) continue;
      this.ink.distant = r.dist > 14 || recs.size > 45 && r.dist > 8;
      const round = this.actions.rounds.find(a => a.e.id === v.id);
      const t = time + v.id * .73, u = round?.t ?? 0, q = sat(u / ATTACH.delay);
      const pulse = sin(PI * sat(u / .94)), p = held?.id === v.id ? held.lift : at(r), c = hue[sp], rot = v.rot;
      const well = k === 'well', plot = k === 'plot', straw = k === 'scarecrow', paper = k === 'lamp_paper';
      const lift = straw && verb === 'slam' ? sin(PI * q) * .8 : 0;
      if (straw && pulse) {
        r.root.position.y = p.y + lift;
        r.root.rotation.y = rot + (verb === 'reap' ? TAU * q : .22 * sin(u * 27) * pulse);
      }
      const center = origin(p, k, rot); center.y += lift;
      let top = well ? 2.15 : straw ? 1.84 + lift : paper ? 2.34 : 1.56;
      this.ink.pool(plus(p, 0, .055), plot ? 1 : 1.23, 0x432937, .55);
      if (plot) {
        center.y = p.y + (sp === 'magnetoad' ? 1.22 + .14 * sin(time * 3) : .11 + pumpkinR(sp) * .81);
        top = this.fruit(p, center, sp, t, pulse, u);
      } else {
        const core = center.clone().addScaledVector(this.ink.front, well ? 0 : .28);
        this.ink.sprite(core, well ? 1.8 : 1.26, c, .75);
        this.ink.ring(center, well ? .64 : .34, .034, c, .85);
        if (paper) {
          for (let i = 0; i < 8; i++) {
            const a = i * PI / 4, side = around(center, a, .24);
            for (const sign of [-1, 1]) this.ink.ray(side, around(center, a, .11, sign * .22), .025, c);
          }
        }
        const n = well ? 4 : paper ? 3 : straw ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const a = straw ? r.root.rotation.y + PI / 2 + i * PI : t + TAU * i / n;
          const d = n === 1 ? core : around(center, a, well ? .67 : straw ? .67 : .52, straw ? 0 : .15 * sin(t * 2 + i));
          this.actions.seed(verb, d, c, t + i, .84 + pulse * .43);
        }
      }
      const w = plot ? sp === 'pebblehog' ? 1.53 : .73 : well ? 1.23 : .98;
      for (const [i, b] of hosts.entries()) {
        if (arriving && i) continue;
        const pair = hosts.length > 1, scale = i ? .63 : b.sp === 'voltel' || b.sp === 'leafox' ? 1.33 : 1, d = pair ? w * (i ? .36 : -.21) : 0;
        const perch = around(p, rot + PI / 2, d, top + .03 + .032 * sin(3 * t + i) + pulse * .15);
        const bColor = hue[b.sp];
        this.ink.sprite(plus(perch, 0, .26 * w), 1.53 * w * scale, bColor, .39);
        this.ink.ring(perch, w * .28 * scale, .023, bColor, .86);
        this.models.guest(b.sp, perch, w * scale, Math.PI + rot + (b.sp === 'leafox' || b.sp === 'pebblehog' ? -.39 : 0) + .27 * cos(v.id) + .17 * sin(t * 1.8), sin(t * 3 + i));
        for (let j = 0; j < 4; j++) this.ink.star(around(perch, t + j * 1.57, w * .43, (.3 + .26 * sin(j + t * 2)) * w), .038 * w, bColor, .78);
      }
    }
  }
  private fruit(p: Point, core: Point, sp: string, t: number, pulse: number, u: number) {
    const ink = this.ink, m = this.models, c = hue[sp], r = pumpkinR(sp) * (1 + pulse * .11);
    const float = sp === 'magnetoad', multi = sp === 'leafox';
    const n = multi ? 3 : 1;
    core.y += pulse * (float ? .68 : .07);
    m.put('leaves', p, multi ? .85 : r * 1.43);
    for (let i = 0; i < n; i++) {
      const q = multi ? plus(core, (i - 1) * .56, i === 1 ? .14 + pulse * .21 : .03, i === 1 ? -.23 : .16) : core;
      m.put('pumpkin', q, r * (i === 1 ? 1.16 : 1), sp === 'pebblehog' ? .61 : i * 2, sin(t * 3) * (float ? .14 : multi ? pulse * .1 : 0));
      if (float || multi) {
        let last = plus(p, 0, .1);
        for (let j = 1; j <= 14; j++) {
          const b = j / 14, next = around(last.clone().lerpVectors(plus(p, 0, .1), q, b), t + b * 7, .14 * sin(PI * b));
          ink.line(last, next, .044, 0x62ad39); last = next;
        }
      }
      ink.sprite(q, 3.5 * r, c, .48);
    }
    if (sp === 'pebblehog') {
      // 山纹贴着南瓜弧面，两面都能认出来。
      for (let i = 0; i < 3; i++) for (const [x, y, w] of [[0, .5, .44], [-.55, .14, .31], [.52, .17, .32], [.09, -.12, .24]]) {
        const pts = [[-1, -1], [-.48, -.24], [-.31, -.34], [0, .08], [.28, -.4], [.42, -.31], [1, -1]];
        let last: Point | undefined;
        for (const [a, b] of pts) {
          const h = y + b * w * 1.48, pt = around(core, PI + i * TAU / 3 + x + a * w, r * (1.093 - h * h * .42), h * r);
          if (last) ink.ray(last, pt, .058 + .055 * pulse, gold); last = pt;
        }
      }
    } else if (sp === 'dewmoth') {
      for (let i = 0; i < 22; i++) {
        const h = .56 * sin(i * 4.5), d = around(core, i * 2.4, r * (1.052 - h * h * .48), h * r);
        m.put('drop', d, .64 + .25 * sin(i), i * 2.4); ink.star(d, .038, water);
      }
      this.rain(core, t, .97, pulse, .4);
    } else if (sp === 'cindercub') {
      for (let i = 0; i < 10; i++) {
        const d = around(core, i * .628, r * 1.047);
        ink.sprite(d, r * 1.38, 0xff892a, .88, 0, r * 2.2);
        let last = plus(d, 0, -.28);
        for (let j = -2; j <= 3; j++) {
          const q = around(core, i * .628, r * (1.098 - j * j * .011), j * r * .18);
          ink.line(last, q, .036, 0xffee76, .91, .015); last = q;
        }
      }
      ink.ring(plus(p, 0, .17), 1 + pulse * 1.9, .055, gold, .75);
    } else if (sp === 'voltel') {
      for (let j = 0; j < 6; j++) {
        const b = j * TAU / 6 + t;
        ink.bolt(around(core, b, r * 1.02, .33), around(core, b + 1, r * (1.46 + pulse), -.29), c, t, 1, .039);
        if (u) m.put('pumpkin', around(p, b, .48 + pulse, .19 + pulse * (.65 + .4 * sin(j))), .2 * sin(PI * sat(u)), b, t * 8);
      }
    } else if (float) {
      for (let i = 0; i < 3; i++) ink.ring(plus(p, 0, .16 + (i * .19 + t * .32) % .59), .56 - i * .065, .035, c, .84);
    }
    return core.y - p.y + r * (multi ? 1.48 : .87);
  }
  private rain(p: Point, t: number, radius: number, pulse: number, height: number) {
    const n = 8 + Math.floor(pulse * 26);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = around(p, a, radius * (.78 + .21 * sin(i)), -((t * 1.37 + i * .37) % 1) * height);
      this.ink.ray(d, plus(d, -.024, .21), .042, water, .94, .004);
      if (i % 4 === 0) this.models.put('drop', d, .55, a);
    }
  }
}

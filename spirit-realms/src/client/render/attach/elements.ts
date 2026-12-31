import { getBuilding, getCrop, getNode, getReaction } from '../../../shared/data';
import type { EntView, FxEvent } from '../../../shared/protocol';
import type { Element } from '../../../shared/types';
import type { Display } from './index';
import { around, hue, Ink, plus, sat, TAU, V, W, type Point } from './ink';
import type { Shapes } from './shapes';

const { sin, cos, min, max } = Math;
const water = hue.dewmoth, fire = hue.cindercub, zap = hue.voltel, gold = 0xffbb29;
type Wave = Extract<FxEvent, { f: 'reaction' }>;
const grain = (id: string) => ['thunderwheat', 'wheat', 'rice', 'firerice'].includes(id);
export function goods(ink: Ink, m: Shapes, id: string | undefined, p: Point, s: number, t: number) {
  if (!id || s <= 0) return false;
  if (grain(id)) {
    const c = id === 'thunderwheat' ? 0xc390ff : id === 'firerice' ? 0xff6520 : 0xffc83e;
    m.put('sheaf', p, s, t, -1.08 + .12 * sin(t), c);
    ink.sprite(p, 1.4 * s, c, .59);
    if (id === 'thunderwheat') ink.bolt(plus(p, -.36 * s, .23 * s), plus(p, .45 * s, -.08 * s), c, t, 1, .044 * s);
    if (id === 'firerice') ink.star(plus(p, .25 * s, .13 * s), .24 * s, fire);
  } else if (id.endsWith('bar')) {
    m.put('ingot', plus(p, 0, -.09 * s), s, -.45 + .14 * sin(t));
    ink.star(plus(p, -.21 * s, .11 * s), .14 * s, gold);
  } else if (id === 'coal') {
    m.put('charcoal', plus(p, 0, -.1 * s), s, .52 + .2 * sin(t));
    ink.sprite(plus(p, 0, .08 * s), s * .88, 0xff6319, .42, 0, .31 * s);
  } else if (id === 'pumpkin' || id === 'lanternpumpkin') {
    m.put('pumpkin', p, s * .43, t);
    if (id === 'lanternpumpkin') lantern(ink, p, .43 * s, t);
  } else return false;
  return true;
}
function lantern(ink: Ink, p: Point, r: number, t: number) {
  ink.pool(plus(p, 0, -.72 * r), r * 2.3, gold, .79);
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10, d = around(p, a, r * 1.08);
    ink.sprite(d, r * 1.47, gold, .81 + sin(t * 5) * .12, 0, r * 2.61);
    for (const k of [-1, 1]) ink.ray(d, around(p, a, r * .84, k * .68 * r), r * .104, gold, .93, .004);
  }
  ink.star(plus(p, 0, 1.11 * r), r * .38, gold);
}
function bounds(v: EntView) {
  const node = v.k === 'node' && getNode(v.def ?? ''), b = v.k === 'bld' && getBuilding(v.def ?? '');
  if (node) return [node.radius * (v.scale ?? 1), min(3.2, node.height * (v.scale ?? 1))];
  if (b) return [b.size[0] * .5, b.size[1]];
  if (v.k === 'plot') return [.45, .86];
  if (v.k === 'drop') return [.23, .63];
  return [.48, v.k === 'player' ? 1.7 : 1];
}

export class Elements {
  private waves: { e: Wave; age: number; c: number }[] = [];
  private marks = new Map<number, { el: Element; age: number }>();
  private crops = new Map<number, { id: string; base: string; g: number }>();
  private falling = new Map<number, number>();
  constructor(private ink: Ink, private m: Shapes) {}
  forget(id: number) { this.marks.delete(id); this.crops.delete(id); this.falling.delete(id); }
  refresh(id: number, el?: Element) {
    const state = this.marks.get(id);
    if (state && state.el === el) state.age = 0;
  }
  reaction(e: Wave, recs: ReadonlyMap<number, Display>) {
    const rx = getReaction(e.r); if (!rx) return;
    this.waves.push({ e, age: 0, c: parseInt(rx.color.slice(1), 16) });
    for (const { e: { v } } of recs.values()) {
      if (v.k !== 'plot' || !v.def) continue;
      const d = Math.hypot(e.x - v.x, e.z - v.z), g = Number(v.data?.g);
      if (!g || d > (e.radius ?? 1)) continue;
      // 反应和清除 wet 同拍送达，保留上一帧的沾染，换茬即丢弃。
      const el = this.marks.get(v.id)?.el;
      if (d > .5 && (v.wet || !el || !rx.pair.includes(el))) continue;
      const into = getCrop(v.def)?.mutate?.find(m => rx.pair.includes(m.element))?.into;
      if (into) this.crops.set(v.id, { id: into, g, base: v.def });
    }
  }
  update(dt: number, time: number, recs: ReadonlyMap<number, Display>, showpiece?: string) {
    const ink = this.ink;
    ink.distant = this.waves.length > 4;
    for (const w of this.waves) {
      const q = sat((w.age += dt) / .79), { x, y, z, radius } = w.e, c = w.c;
      const p = new V(x, y, z), r = .2 + (radius ?? 3) * (1 - (1 - q) ** 2);
      ink.ring(p, r, .32 * (1 - q), c, 1 - q); ink.ring(p, r, .073, W, 1 - q);
      ink.pool(p, r * 1.6, c, .52 * (1 - q)); ink.star(p, 1.15 * (1 - q) ** 2, c);
      for (let i = 0; i < 14; i++) ink.star(around(p, i * 2.4, r, sin(q * Math.PI) * (.35 + .29 * cos(i))), .18, c, 1 - q);
    }
    this.waves = this.waves.filter(w => w.age < .79);
    for (const { e, root, dist } of recs.values()) {
      const v = e.v, el = v.wet;
      let mark = this.marks.get(v.id);
      if (!el) this.marks.delete(v.id);
      else if (!mark || mark.el !== el) this.marks.set(v.id, mark = { el, age: 0 });
      if (mark) mark.age += dt;
      if (!root || dist > 40 || v.carried !== undefined) continue;
      const p = root.position, t = time + v.id * .72;
      ink.distant = dist > 15 || ink.room < 3300;
      if (v.k === 'drop' && v.item && root.visible) {
        if (v.item === showpiece) { root.visible = false; continue; }
        const age = (this.falling.get(v.id) ?? 0) + dt;
        this.falling.set(v.id, age);
        const u = sat(age * 1.45), bar = v.item.endsWith('bar');
        const q = plus(p, 0, (bar || v.item === 'coal' ? .17 : .41) + sin(u * Math.PI) * (bar ? .13 : .36) + .033 * sin(t * 3));
        if (bar && u < 1) {
          const source = this.waves.find(w => Math.hypot(w.e.x - v.x, w.e.z - v.z) < (w.e.radius ?? 2));
          if (source) {
            const start = new V(source.e.x, source.e.y + .39, source.e.z);
            q.lerp(start, 1 - u);
            ink.ray(start, q, .19, fire, 1 - u); ink.sprite(q, 1.48, gold, 1 - u);
          }
        }
        if (goods(ink, this.m, v.item, q, 1 + sin(u * Math.PI) * .24, t * .8)) {
          root.visible = false; ink.pool(plus(p, 0, .06), .78, gold, .46);
        }
      }
      if (v.k === 'plot') {
        const crop = this.crops.get(v.id), g = Number(v.data?.g);
        if (crop && (crop.base !== v.def || g < crop.g)) this.crops.delete(v.id);
        else if (crop) crop.g = g;
        const id = v.data?.wheat === 'purple' ? 'thunderwheat' : v.data?.wheat === 'green' ? 'greenwheat' : this.crops.get(v.id)?.id ?? v.def;
        if (id === 'lanternpumpkin' && !v.hosts?.length) {
          const q = plus(p, 0, .44);
          goods(ink, this.m, id, q, 1.12, t * .06);
        }
        if ((id === 'wheat' || id === 'rice') && g > .8 && dist < 13) {
          for (let i = 0; i < 2; i++) {
            const q = around(p, i * Math.PI + v.id, .22, .34);
            this.m.put('grain', q, .82 + .23 * g, i, .11 * sin(t + i), 0xffcf57);
          }
        }
        if (id === 'thunderwheat' || id === 'firerice') {
          const c = id === 'thunderwheat' ? zap : fire;
          for (let i = 0; i < 4; i++) {
            const q = around(p, i * 1.57 + .67, .29, .49 + g * .29);
            this.m.put('grain', plus(q, 0, -.38), .88 + .1 * g, i, .16 * sin(t + i), c);
            if (id === 'thunderwheat') ink.star(plus(q, .1, .15), .079, gold);
            ink.sprite(q, .77, c, .69, 0, 1.36);
            if (c === zap) ink.bolt(q, around(q, i + t, .28, .4), c, t + i, .92, .037);
            else ink.ray(q, plus(q, .09 * sin(t * 7), .53), .18, gold, .91, 0);
          }
        }
      }
      if (el && mark && (v.hpp ?? 1) > 0) {
        const f = sat(1 - mark.age / 8) * (v.data?.wheat === 'green' ? .14 : 1);
        if (el === 'water' || el === 'fire') root.userData.sheen = (el === 'water' ? 1 : -1) * f;
        this.coat(v, p, el, t, f);
      }
    }
    ink.distant = false;
  }
  private coat(v: EntView, p: Point, el: Element, t: number, f: number) {
    if (f < .01) return;
    const [r, h] = bounds(v), ink = this.ink, n = ink.distant ? 3 : 8;
    const core = plus(p, 0, h * .58);
    if (el === 'water') ink.pool(plus(p, 0, .09), 1.8 * r, water, f * .66);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, u = (t * 1.35 + i * .39) % 1;
      const q = around(p, a, r * (1 + .15 * u), h * (.87 - .79 * u * u));
      if (el === 'water') {
        this.m.put('drop', q, .76 * f, a);
        ink.ray(q, plus(q, 0, .19), .061, water, f, .009);
        ink.star(around(core, a, r, h * .28 * sin(i)), .105 * f, water, f * sin(u * Math.PI));
      } else if (el === 'fire') {
        const d = around(core, a, .79 * r, .2 + h * .41 + u * .98);
        ink.sprite(q, max(.92, r * 1.6), fire, .68 * f);
        ink.sprite(d, .62 + .54 * u, i % 2 ? 0x4b3851 : 0xfff0dd, f * .69 * (1 - u), 0, 1.04);
      } else if (el === 'thunder' && !(i % 2)) {
        ink.bolt(q, around(core, a + 1.13, r * 1.31, h * .4 * sin(a)), zap, t + i, f, .054 * f);
        ink.star(q, .155, zap, f);
      } else if (el === 'rock') {
        this.m.put('rock', q, (.067 + .067 * u) * f, t + a, t * 7);
        ink.ray(q, plus(q, 0, u * .31), .072, gold, .83 * f, 0);
      } else if (el === 'wood' && !(i % 2)) {
        const d = around(core, a, r * .91, .29 * h * cos(a));
        ink.ray(d, plus(d, 0, .24 * f), .044, hue.leafox, f);
        for (const k of [-1, 1]) this.m.put('leaf', plus(d, 0, .19 * f), .74 * f, a, k * (.84 + .11 * sin(t * 3)));
        ink.sprite(d, 1.08, hue.leafox, .5 * f);
      }
    }
  }
}

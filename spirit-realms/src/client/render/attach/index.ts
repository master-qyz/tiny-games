import { Group } from 'three';
import type { Ctx, HumanModel } from '../../contract';
import type { CEnt } from '../../state';
import type { FxEvent } from '../../../shared/protocol';
import type { ActiveSlot } from '../../../shared/types';
import type { PartView } from '../../../shared/data/attach';
import { Drift } from '../models/human/drift';
import { Ink, V, W, hue, plus, sat, TAU, type Point } from './ink';
import { Shapes } from './shapes';
import { Yard } from './yard';

export interface Display { e: CEnt; root: import('three').Object3D | null; human: HumanModel | null; dist: number; vis: boolean }
type Flight = { start: Point; who: number; sp: string; t: number; dur: number; toHand: boolean; shatter: boolean; slot?: ActiveSlot; id?: number; flash?: boolean };
const radius = { weapon: .24, armor: .39, wing: .42, relic: .31 };
export class AttachStage {
  private root = new Group();
  private ink = new Ink(this.root);
  private models = new Shapes(this.root);
  private yard: Yard;
  private hand = new Drift(5);
  private prev = new V(); private base = new V(); private ready = false;
  private flights: Flight[] = [];
  private trails: { slot: ActiveSlot; t: number; start: Point; end: Point }[] = [];
  cast(slot: ActiveSlot) {
    const s = this.c.store, a = s.vit.peek()?.attach, target = a?.aim && this.recs.get(a.aim.id)?.e;
    const start = this.slot(s.you, slot, this.hand.p).clone(), end = target ? new V(target.x, target.y + 1.1, target.z) : plus(start, Math.sin(this.c.ctl.yaw) * 4, 0, Math.cos(this.c.ctl.yaw) * 4);
    this.trails.push({ slot, start, end, t: 0 });
  }
  private lit = new Map<number, { uid: string; until: number }>();
  private at = new Map<string, Point>();
  private time = 0;
  constructor(private c: Ctx, private recs: ReadonlyMap<number, Display>) {
    this.yard = new Yard(this.ink, this.models, c);
    this.root.name = 'attach'; c.engine.scene.add(this.root);
  }
  private slot(id: number, slot: ActiveSlot, fallback: Point) {
    return this.recs.get(id)?.human?.slotPoint?.(slot, new V()) ?? fallback;
  }
  forget(r: Display) { this.yard.forget(r, this.recs); }
  event(e: Extract<FxEvent, { f: 'reaction' | 'lit' | 'snatch' | 'attach' | 'knock' }>) {
    if (e.f === 'reaction') return this.yard.elements.reaction(e, this.recs);
    if (e.f === 'lit') { this.lit.set(e.id, { uid: e.uid, until: this.time + e.dur }); return; }
    if (e.f === 'knock') return this.yard.knock(e, this.recs);
    const p = new V(e.x, e.y, e.z), snatch = e.f === 'snatch', who = snatch ? e.to : e.src;
    const toHand = snatch || !!e.back, id = snatch ? undefined : e.id;
    // 掉落和换装可能同拍下发，保留上一帧旧件的位置。
    const start = snatch ? this.at.get(e.uid)?.clone() ?? this.slot(e.id, e.slot, p)
      : e.back ? e.slot ? this.slot(who, e.slot, p) : this.yard.center(this.recs.get(e.id!), p)
      : this.hand.p.clone();
    this.flights.push({ start, who, sp: e.sp, t: 0, dur: snatch ? .64 : id ? .46 : .28, toHand, shatter: snatch, slot: e.slot, id });
  }
  private follow(me: Display, dt: number) {
    const o = me.root!.position, h = me.human!, p = h.anchors.handL.getWorldPosition(new V());
    const dx = p.x - o.x, dz = p.z - o.z, len = Math.hypot(dx, dz);
    const offset = Math.max(.02, .53 - len);
    p.x += len > .05 ? offset * dx / len : .53; p.z += len > .05 ? offset * dz / len : 0;
    p.y += .245 + Math.sin(this.time * 4) * .035;
    if (!this.ready || o.distanceTo(this.base) > 3) this.hand.place(p);
    else {
      this.hand.chase(dt, this.prev, p, this.base, o, 1.18);
      const b = this.hand.p;
      if (b.distanceToSquared(p) > .035) b.sub(p).setLength(.18).add(p);
      const r = Math.hypot(b.x - o.x, b.z - o.z);
      if (r < .46 && r > .001) { b.x = o.x + (b.x - o.x) * .46 / r; b.z = o.z + (b.z - o.z) * .46 / r; }
    }
    this.prev.copy(p); this.base.copy(o); this.ready = true;
  }
  private part(r: Display, q: PartView) {
    const point = this.slot(r.e.id, q.slot, r.root!.position.clone());
    this.at.set(q.uid, point);
    const ink = this.ink, t = this.time, flash = this.lit.get(r.e.id), lit = (r.e.v.lit ?? (flash && t < flash.until ? flash.uid : undefined)) === q.uid;
    const feet = q.slot === 'wing' && point.y - r.e.y < .42;
    const size = feet ? .24 : radius[q.slot], c = hue[q.sp], p = point.clone().addScaledVector(ink.front, size * .78);
    if (feet) p.y = Math.max(r.e.y + .22, p.y);
    if (lit) {
      const x = size * (1.08 + Math.sin(t * 8) * .055);
      ink.sprite(p, x * 3.9, c, .25);
      // 部位会转到背面，沿着亮圈再标出和选靶键相同的灵兽。
      const tag = p.clone().addScaledVector(ink.top, x + .23).addScaledVector(ink.right, .68).addScaledVector(ink.front, .35);
      ink.ray(p, tag, .042, 0xffdc42, .94);
      ink.ring(tag, .25, .048, 0xffdc42, 1, true); ink.orb(tag, q.sp, .23, t);
      ink.ring(p, x, .035, c, .7, true); ink.ring(p, x, .012, W, .96, true);
      ink.ring(p, x * 1.11, .018, W, .9, true, t * 4, 1.06);
      ink.star(p.clone().addScaledVector(ink.right, x * Math.cos(t * 4)).addScaledVector(ink.top, x * Math.sin(t * 4)), .075, c);
    }
    if (q.crack <= 0) return;
    const blade = q.slot === 'weapon', width = blade ? .1 : size * .87, height = blade ? .42 : size * .84;
    // 顺着握柄到刃尖的投影裂开，避免细长的刀上印成一张圆网。
    const dir = blade ? point.clone().sub(r.human!.anchors.handR.getWorldPosition(new V())) : ink.top;
    const angle = Math.atan2(dir.dot(ink.right), dir.dot(ink.top));
    const up = ink.top.clone().multiplyScalar(Math.cos(angle)).addScaledVector(ink.right, Math.sin(angle));
    const side = new V().crossVectors(up, ink.front);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + .08 + Math.cos(i * 4) * .17;
      let last = p;
      for (let j = 1; j <= 6; j++) {
        const f = sat(q.crack * 6 - j + 1); if (!f) break;
        const bend = Math.sin(i * 4.3 + j * 2.83) * .12, d = j / 6;
        const next = p.clone().addScaledVector(side, (Math.sin(a) * d + bend) * width).addScaledVector(up, (Math.cos(a) * d - bend * .62) * height).lerp(last, 1 - f);
        const w = .021 - .0015 * j;
        ink.line(last, next, w * 2, 0x442253, .86); ink.line(last, next, w, W);
        if (j === 3 || j === 5) {
          const tip = last.clone().addScaledVector(side, Math.cos(a) * width * .28).addScaledVector(up, Math.sin(a) * height * .27);
          ink.line(last, tip, w, W, .96, 0);
        }
        last = next;
      }
    }
  }
  private fly(f: Flight, dt: number) {
    const ink = this.ink, t = f.t += dt, c = hue[f.sp], a = f.start;
    const goal = f.toHand ? this.hand.p : f.slot ? this.slot(f.who, f.slot, this.hand.p) : this.yard.center(this.recs.get(f.id!), a);
    const q = sat(t / f.dur), h = Math.min(2, a.distanceTo(goal) * .19 + (f.shatter ? .65 : .16));
    const path = (u: number) => {
      const z = Math.sin(u * Math.PI);
      return plus(a.clone().lerp(goal, u * u * (3 - 2 * u)), 0, h * z).addScaledVector(ink.right, (f.shatter ? -.5 : .16) * z);
    };
    if (f.shatter && t < .46) {
      const k = t / .46;
      ink.star(a, .68 * (1 - k), c, 1 - k); ink.ring(a, .12 + k * .85, .042, W, 1 - k, true);
      for (let i = 0; i < 21; i++) {
        const b = i * 2.4, s = .25 + i % 6 * .17, p = plus(a, Math.sin(b) * s * k, k * (1.3 * Math.cos(b) + .7 - 1.3 * k), Math.cos(i * 5) * .4 * k);
        ink.ray(p, plus(p, .15 * Math.sin(b), .16 * Math.cos(b)), .084 * (1 - k), c, 1 - k, 0);
      }
    }
    let last = path(q);
    for (let i = 1; i <= 15; i++) {
      const b = path(sat((t - i * .014) / f.dur)), k = (1 - i / 16) * sat((f.dur + .19 - t) * 5);
      ink.ray(last, b, .095 * k, c, k); last = b;
    }
    if (q < 1) ink.orb(path(q), f.sp, f.toHand ? .179 : .166 * (1 - q * q), this.time);
    else {
      if (!f.flash && f.slot && !f.toHand) this.recs.get(f.who)?.human?.reveal(f.slot, .4);
      f.flash = true;
      const k = sat((t - f.dur) * 4);
      ink.star(goal, .55 * (1 - k), c, 1 - k); ink.ring(goal, .46 * k, .03, c, 1 - k, true);
    }
    return t < f.dur + .25;
  }
  update(dt: number) {
    this.time += dt;
    const cam = this.c.engine.camera, s = this.c.store, a = s.vit.peek()?.attach, me = this.recs.get(s.you);
    const ink = this.ink;
    ink.begin(cam); this.models.begin();
    if (me?.root && me.human) this.follow(me, dt);
    const sp = a?.hand.find(b => b.uid === a.palm)?.sp, t = this.time;
    if (sp && s.carried.peek() === undefined && this.ready && me?.vis && !this.flights.some(f => f.toHand && f.t + dt < f.dur && f.sp === sp)) {
      const p = this.hand.p;
      ink.orb(p, sp, a?.primed ? .222 : .17, t);
      if (a?.primed) for (let i = 0; i < 3; i++) ink.star(plus(p, .24 * Math.sin(i * TAU / 3 + 4 * t), Math.sin(t * 7 + i) * .18, .24 * Math.cos(i * TAU / 3 + 4 * t)), .064, hue[sp]);
    }
    for (let i = this.flights.length; i--;) if (!this.fly(this.flights[i], dt)) this.flights.splice(i, 1);
    // 首次入招和施放同拍，等快照带上新来客，沿招式方向留下它的光色和头像。
    for (let i = this.trails.length; i--;) {
      const f = this.trails[i], u = (f.t += dt) / .85;
      if (u > 1) { this.trails.splice(i, 1); continue; }
      a?.on[f.slot]?.forEach(({ sp }, j) => {
        const path = (v: number) => {
          const k = Math.sin(Math.PI * v);
          return plus(f.start.clone().lerp(f.end, v), 0, 1.45 * k).addScaledVector(ink.right, (j ? -1 : 1) * k);
        };
        let p = path(u);
        ink.orb(p, sp, .23, t);
        for (let l = 1; l <= 18; l++) {
          const q = path(Math.max(0, u - l * .024)), k = 1 - l / 19;
          ink.ray(p, q, k * .19, hue[sp], k); ink.ray(p, q, k * .05, W, k); p = q;
        }
      });
    }
    this.at.clear();
    for (const r of this.recs.values()) if (r.human && r.vis && r.e.v.parts && r.dist < 38) for (const q of r.e.v.parts) this.part(r, q);
    for (const [id, f] of this.lit) if (t >= f.until) this.lit.delete(id);
    this.yard.update(this.recs, dt, t, this.flights);
    ink.end(); this.models.end(dt, t);
  }
  dispose() { this.yard.dispose(); this.root.removeFromParent(); this.ink.dispose(); this.models.dispose(); }
}

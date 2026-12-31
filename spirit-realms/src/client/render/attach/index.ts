import { Group } from 'three';
import type { Ctx, HumanModel } from '../../contract';
import type { CEnt } from '../../state';
import type { FxEvent } from '../../../shared/protocol';
import type { ActiveSlot } from '../../../shared/types';
import type { PartView } from '../../../shared/data/attach';
import { Ink, V, W, hue, plus, sat, TAU, type Point } from './ink';
import { goods } from './elements';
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
  private hand = { p: new V() };
  private shoulder = false; private base = new V(); private ready = false;
  private flights: Flight[] = [];
  private trails: { slot: ActiveSlot; t: number; start: Point; end: Point }[] = [];
  private volley?: { count: number; at: number; from: Point; to: Point };
  private flying?: string;
  private lastPalm?: string;
  cast(slot: ActiveSlot, arrows?: number) {
    const s = this.c.store, a = s.vit.peek()?.attach, target = a?.aim && this.recs.get(a.aim.id)?.e;
    const start = this.slot(s.you, slot, this.hand.p).clone(), end = target ? new V(target.x, target.y + 1.1, target.z) : plus(start, Math.sin(this.c.ctl.yaw) * 4, 0, Math.cos(this.c.ctl.yaw) * 4);
    if (arrows) {
      const dummy = [...this.recs.values()].find(r => r.e.v.def === 'dummy')?.e;
      if (dummy) this.volley = { count: arrows, at: this.time, from: new V(s.me.x, s.me.y + 1.14, s.me.z), to: new V(dummy.x, dummy.y + 1.26, dummy.z) };
      return;
    }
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
  forget(r: Display) { this.seen.delete(r.e.id); this.yard.forget(r, this.recs); }
  event(e: Extract<FxEvent, { f: 'reaction' | 'lit' | 'snatch' | 'attach' | 'knock' }>) {
    if (e.f === 'reaction') return this.yard.elements.reaction(e, this.recs);
    if (e.f === 'lit') { this.lit.set(e.id, { uid: e.uid, until: this.time + e.dur }); return; }
    if (e.f === 'knock') return this.yard.knock(e, this.recs);
    const p = new V(e.x, e.y, e.z), snatch = e.f === 'snatch', who = snatch ? e.to : e.src;
    const toHand = snatch || !!e.back, id = snatch ? undefined : e.id;
    if (!toHand && e.slot && this.flying === e.sp) return;
    // 掉落和换装可能同拍下发，保留上一帧旧件的位置。
    const start = snatch ? this.at.get(e.uid)?.clone() ?? this.slot(e.id, e.slot, p)
      : e.back ? e.slot ? this.slot(who, e.slot, p) : this.yard.center(this.recs.get(e.id!), p)
      : this.hand.p.clone();
    this.flights.push({ start, who, sp: e.sp, t: 0, dur: snatch ? .64 : id ? .35 : .28, toHand, shatter: snatch, slot: e.slot, id });
  }
  private follow(me: Display, dt: number) {
    const o = me.root!, h = me.human!, anchor = h.palmAnchor, p = this.hand.p, store = this.c.store;
    const wrist = h.anchors[anchor ?? 'chest'].getWorldPosition(new V());
    const goal = plus(wrist, 0, .303 + .012 * Math.sin(this.time * 4));
    if (!anchor) goal.add(new V(.6 * (h.palmSide ?? 1), .08, .02).applyQuaternion(o.quaternion));
    // 只在手和肩之间过渡。跑动时完全跟骨骼，不能把脚步造成的位移当成惯性。
    if (!this.ready || o.position.distanceTo(this.base) > 3 || this.shoulder === !anchor) p.copy(goal);
    else p.sub(this.base).add(o.position).lerp(goal, 1 - Math.exp(-19 * dt));
    if (p.distanceToSquared(goal) < .0009) this.shoulder = !anchor;
    this.base.copy(o.position); this.ready = true;
    const pos = p.clone().addScaledVector(this.ink.top, .29).project(this.c.engine.camera);
    store.palmScreen = { x: (1 + pos.x) / 2, y: (1 - pos.y) / 2 };
  }
  private seen = new Map<number, number>();
  private beat?: string;
  private atBeat = 0;
  private guide(t: number) {
    const s = this.c.store, a = s.vit.peek()?.attach, ink = this.ink;
    if (!a) return;
    for (const { root, e } of this.recs.values()) {
      if (!root || !['bld', 'plot', 'node', 'raider'].includes(e.v.k)) continue;
      if (!this.seen.has(e.id)) this.seen.set(e.id, a.tour === 'wellPut' ? -2 : t);
      const u = (t - this.seen.get(e.id)!) / .58;
      if (u < 1.2) {
        const p = new V(e.x, e.y + .08, e.z), k = 1 - sat(u);
        root.position.y = e.y + 4 * k * k;
        if (e.v.k === 'raider') root.position.z = e.z + 6 * k;
        ink.ring(p, .4 + u * .68, .056, 0xffdc42, .9 - u * .6);
        for (let i = 0; i < 6; i++) {
          const q = plus(p, Math.sin(i * 2.4) * .47, 0, Math.cos(i * 2.4) * .47);
          ink.ray(q, plus(q, 0, .3 + k * 4), .08, 0xffdc42, .72 * k, 0);
        }
      }
    }
    if (a.tour !== this.beat) { this.beat = a.tour; this.atBeat = t; }
    const age = t - this.atBeat;
    if (a.tour === 'free' && s.goalCrop) {
      const crops = [...this.recs.values()].filter(r => r.e.v.k === 'plot' && r.e.v.def === s.goalCrop);
      if (crops.length) {
        const mid = new V();
        for (const r of crops) mid.add(r.e);
        mid.multiplyScalar(1 / crops.length); mid.y += .15;
        const radius = 2.12 + .06 * Math.sin(t * 3);
        ink.ring(mid, radius, .2, 0xffe259, .62); ink.ring(mid, radius, .054, W, .91);
        for (let i = 0; i < 18; i++) {
          const b = i * TAU / 18 + t * .33;
          ink.star(plus(mid, Math.sin(b) * radius, .18 + .16 * Math.sin(3 * t + i), Math.cos(b) * radius), .084, 0xffe259);
        }
      }
    }
    if (a.site && a.tour === 'moveDown') {
      const p = new V(a.site.x, a.site.y + .14, a.site.z), c = a.inRing ? 0x44ffac : 0xffd216;
      ink.pool(p, 2.3, c, .68);
      ink.ring(p, 1.12, .16, c); ink.ring(p, 1.12, .045, W);
      for (let i = 0; i < 18; i++) {
        const b = i * TAU / 18 + t, q = plus(p, Math.sin(b) * 1.1, 0, Math.cos(b) * 1.1);
        ink.ray(q, plus(q, 0, .32 + .14 * Math.sin(i * 2 + t * 3)), .13, c, .8, 0);
      }
    }
    if (a.site && (a.tour === 'ownPick' || a.tour === 'ownFire')) {
      const p = new V(a.site.x, a.site.y + .7, a.site.z).addScaledVector(ink.front, 1.02);
      for (let i = 0; i < 6; i++) {
        let last = p;
        for (let j = 1; j < 5; j++) {
          const a = i * 1.04 + .32 * Math.sin(j * 11 + i);
          const q = p.clone().addScaledVector(ink.right, .196 * j * Math.sin(a)).addScaledVector(ink.top, .155 * j * Math.cos(a));
          ink.line(last, q, .09 - .014 * j, 0x321826); ink.line(last, q, .033 - .006 * j, 0xffd865);
          last = q;
        }
      }
      if (a.tour === 'ownPick' && age < .82) for (let i = 0; i < 16; i++) {
        const u = age / .82, b = i * 2.4, r = .46 + u * (1.2 + Math.sin(i));
        const q = plus(p, r * Math.sin(b), u * (5.1 + 2 * Math.sin(i * 4) - 6 * u), r * Math.cos(b));
        this.models.put('rock', q, .16 * (1 - u), b, t * 7);
      }
    }
    if (a.site && (a.tour === 'ownLook' || a.tour === 'moveLook')) {
      const u = sat(age / .73), p = new V(a.site.x, a.site.y + .48 + .91 * u + Math.sin(Math.PI * u) * .86 + .08 * Math.sin(age * 4), a.site.z);
      this.yard.embers(new V(a.site.x, a.site.y, a.site.z), t, age);
      ink.sprite(p, 3.2, 0xff9b19, .85);
      goods(ink, this.models, a.tour === 'ownLook' ? 'copperbar' : 'coal', p, 2.28 * sat(age * 4), age);
      for (let i = 0; i < 8; i++) {
        const b = i * 2.4 + age * .86;
        ink.star(plus(p, Math.sin(b) * 1.06, Math.cos(b) * .61, Math.sin(i) * .34), .13, 0xffde53);
      }
    }
    if (a.tour?.startsWith('shot')) {
      const target = [...this.recs.values()].find(r => r.e.v.def === 'dummy');
      if (target?.root) {
        const bull = plus(target.root.position, 0, 1.26).addScaledVector(ink.front, .32);
        for (let j = 5; j >= 0; j--) ink.ring(bull, .06 + j * .118, .123, j % 2 ? W : 0xf53920, 1, true);
      }
      const v = this.volley;
      if (v) {
        const progress = sat((t - v.at) * 2), opacity = 1 - sat((t - v.at - 2.35) * 2);
        // 让三条线在镜头里垂直于射向分开，斜看靶子也不会叠成一条。
        const spread = new V().crossVectors(ink.front, v.to.clone().sub(v.from)).normalize();
        for (let j = 0; j < v.count; j++) {
          const side = j - (v.count - 1) / 2, color = v.count === 1 ? 0x3ccfff : 0x93ff29;
          let prev = v.from;
          for (let i = 1; i <= 24; i++) {
            const u = i * progress / 24, arc = Math.sin(Math.PI * u);
            const p = v.from.clone().lerp(v.to, u).addScaledVector(spread, side * (.83 * arc + .32 * u));
            p.y += .86 * arc;
            ink.ray(prev, p, .145, color, opacity); ink.ray(prev, p, .047, W, opacity);
            if (i === 24) ink.star(p, .21, color, opacity);
            prev = p;
          }
        }
      }
    }
    if (a.tour === 'wellLook' || a.tour === 'lampLook') {
      const patch = [...this.recs.values()].filter(r => r.e.v.data?.wheat && r.e.v.data.wheat !== 'dry');
      if (patch.length) {
        const q = patch[0].e, mid = new V(q.x + 1, q.y + 2.35, q.z + .5);
        for (const dx of [-.64, .64]) this.models.put('cloud', plus(mid, dx, .06 * Math.sin(t * 3 + dx)), 1.22);
        for (let i = 0; i < 44; i++) {
          const p = plus(mid, 1.38 * Math.sin(i * 8.14), -((t * 1.1 + i * .243) % 1) * 1.94, Math.sin(i * 1.8) * .86);
          ink.ray(p, plus(p, -.015, .21), .034, 0x28bfff, .96, .008);
          if (i % 5 === 0) this.models.put('drop', p, .65);
        }
        if (a.tour === 'lampLook') {
          const lamp = [...this.recs.values()].find(r => r.e.v.def === 'lamp_paper');
          if (lamp) ink.bolt(this.yard.center(lamp, mid), mid, hue.voltel, t, .78, .05);
          for (const i of [-1, 1]) ink.bolt(plus(mid, .6 * i), plus(mid, i, -1.41), hue.voltel, t, .94, .066);
        }
      }
    }
    const r = a.point && this.recs.get(a.point);
    if (!r || r.e.v.k !== 'bld' || !r.root) return;
    r.root.userData.rim = true; r.root.userData.sheen = .5;
    const dest = this.yard.center(r, r.root.position);
    ink.ring(plus(r.root.position, 0, .07), r.e.v.def === 'well' ? 1.06 : .58, .044, 0xffdc42);
    if (!a.palm || a.tour === 'shotPut') return;
    for (let j = 0; j < 13; j++) {
      const u = (j / 13 + t * .62) % 1;
      if (u < .17) continue;
      const p = this.hand.p.clone().lerp(dest, u), arc = Math.sin(Math.PI * u);
      p.y += arc * (a.tour === 'wellPut' ? .22 : .48); p.addScaledVector(ink.right, arc * (a.tour === 'wellPut' ? .37 : -.65));
      ink.sprite(p, .21, 0xffbf20, 1); ink.sprite(p, .09, W, 1);
    }
  }
  private part(r: Display, q: PartView) {
    const point = this.slot(r.e.id, q.slot, r.root!.position.clone());

    const ink = this.ink, t = this.time, flash = this.lit.get(r.e.id), lit = (r.e.v.lit ?? (flash && t < flash.until ? flash.uid : undefined)) === q.uid;
    const parts = r.e.v.parts!, j = parts.indexOf(q);
    const lane = parts.length === 3 ? j - 1 : parts.length === 2 ? j * 2 - 1 : 1;
    const base = plus(r.root!.position, 0, lane ? .87 : 1.91).addScaledVector(ink.right, lane * 1.29).addScaledVector(ink.front, .28);
    const center = plus(base, 0, .29 + .045 * Math.sin(t * 4 + j));
    this.at.set(q.uid, center);
    const s = this.c.store;
    if (s.tour.peek()?.startsWith('rob')) {
      const foot = center.clone().addScaledVector(ink.top, lane ? -.58 : -.39).project(this.c.engine.camera);
      if (foot.z < 1) s.partScreen.set(q.uid, { x: (1 + foot.x) / 2, y: (1 - foot.y) / 2 });
    }
    ink.ray(point, center, .028, hue[q.sp], .75);
    ink.sprite(center, 1.28, hue[q.sp], .65);
    if (!this.models.guest(q.sp, base, lit ? 1.45 : 1.31, Math.atan2(ink.front.x, ink.front.z) + lane * -.33, Math.sin(t * 3))) ink.orb(center, q.sp, .31, t);
    if (lit) {
      for (let i = 0; i < 9; i++) {
        const angle = i * TAU / 9 + t * 2;
        ink.ring(center, .68, .081, 0xffc124, 1, true, angle, .54);
        ink.ring(center, .68, .029, W, 1, true, angle, .54);
        const tip = (a: number, d: number) => center.clone().addScaledVector(ink.right, Math.cos(a) * d).addScaledVector(ink.top, Math.sin(a) * d);
        ink.line(tip(angle, .72), tip(angle + .13, .54), .052, W, 1, 0);
      }
    }
    const feet = q.slot === 'wing' && point.y - r.e.y < .42;
    const size = feet ? .24 : radius[q.slot], c = hue[q.sp], p = point.clone().addScaledVector(ink.front, size * .78);
    if (feet) p.y = Math.max(r.e.y + .22, p.y);
    if (lit) {
      const x = size * (1.08 + Math.sin(t * 8) * .055);
      ink.sprite(p, x * 3.9, c, .25);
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
    if (q < 1) {
      const p = path(q), size = f.toHand ? .62 : .56 * (1 - q * q);
      if (f.toHand) {
        const s = this.c.store, a = s.trial.peek();
        if (a?.hand.find(b => b.uid === a.palm)?.sp === f.sp) {
          const v = plus(p, 0, .41).project(this.c.engine.camera);
          s.palmScreen = { x: (1 + v.x) / 2, y: (1 - v.y) / 2, air: true };
        }
      }
      ink.sprite(p, 1.1 * size, c, .75);
      if (!this.models.guest(f.sp, plus(p, 0, -.3 * size), size, Math.atan2(ink.front.x, ink.front.z), Math.sin(q * TAU))) ink.orb(p, f.sp, size * .32, this.time);
    }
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
    if (a?.palm !== this.lastPalm) {
      if (sp && (a?.tour === 'lampPut' || a?.tour === 'shotPut' || (a?.tour === 'ownFire' || a?.tour === 'free') && !this.flights.some(f => f.toHand && f.sp === sp))) {
        const start = a.tour === 'ownFire' || a.tour === 'free'
          ? this.hand.p.clone().addScaledVector(ink.top, -1.74).addScaledVector(ink.right, -.45)
          : plus(this.hand.p, 0, .41).addScaledVector(ink.right, 1.28);
        this.flights.push({ start, who: s.you, sp, dur: .46, t: 0, shatter: false, toHand: true });
      }
      this.lastPalm = a?.palm;
    }
    if (sp && a?.flying && this.flying !== sp) {
      this.flying = sp;
      this.flights.push({ start: this.hand.p.clone(), who: s.you, sp, slot: a.flying, dur: .25, t: 0, shatter: false, toHand: false });
    }
    if (!a?.flying) this.flying = undefined;
    if (sp && !a?.flying && this.ready && me?.vis && !this.flights.some(f => f.toHand && f.t + dt < f.dur && f.sp === sp)) {
      const p = this.hand.p;
      const base = plus(p, 0, -.251);
      ink.ring(base, .135, .028, hue[sp]); ink.ring(base, .109, .014, W);
      ink.ray(base, p, .1, hue[sp], .68, .032);
      const yaw = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
      ink.sprite(p, .89, hue[sp], .58);
      if (!this.models.guest(sp, plus(p, 0, -.185), sp === 'voltel' ? .97 : sp === 'dewmoth' ? .59 : .77, yaw - .28, Math.sin(t * 5))) ink.orb(p, sp, .221, t);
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
    this.at.clear(); s.partScreen.clear();
    for (const r of this.recs.values()) if (r.human && r.vis && r.e.v.parts && r.dist < 38) for (const q of r.e.v.parts) this.part(r, q);
    for (const [id, f] of this.lit) if (t >= f.until) this.lit.delete(id);
    this.yard.update(this.recs, dt, t, this.flights);
    this.guide(t);
    ink.end(); this.models.end(dt, t);
  }
  dispose() { this.yard.dispose(); this.root.removeFromParent(); this.ink.dispose(); this.models.dispose(); }
}

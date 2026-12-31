import type { Ctx } from '../../contract';
import { getBuilding, getNode } from '../../../shared/data';
import { origin } from './actions';
import { perch } from '../../input/attach';
import { ahead, movable, obstruction, preview, spark } from '../../input/array';
import { createGhost, type Ghost } from '../models/props';
import { around, hue, Ink, plus, TAU, V, W, type Point } from './ink';
import type { Display } from './index';

export class Arrange {
  private ghost?: Ghost;
  private id?: number;
  constructor(private c: Ctx, private ink: Ink) {}
  dispose() { this.ghost?.dispose(); this.ghost = undefined; this.id = undefined; }
  update(recs: ReadonlyMap<number, Display>, time: number) {
    const s = this.c.store, id = s.carried.peek(), moving = id !== undefined, ink = this.ink;
    if (this.id !== id) this.dispose();
    const r = recs.get(id ?? this.c.ctl.focus.ent?.id ?? -1), v = r?.e.v, terrain = s.info?.terrain;
    if (!v || !movable(v) || !s.vit.peek()?.attach || !terrain) return;
    const lesson = s.tour.peek() === 'moveDown';
    const { x, z } = moving ? ahead(s.me, this.c.ctl.yaw + (lesson ? -1.55 : 0)) : v;
    const p = new V(x, terrain.height(x, z) + .095, z), c = hue[v.hosts?.[0]?.sp ?? ''] ?? 0xffcf53;
    const lift = plus(p, 0, .35 + .09 * Math.sin(time * 3));
    if (moving) {
      if (!this.ghost) {
        this.id = id; this.ghost = createGhost(v.def!);
        this.c.engine.scene.add(this.ghost.root);
      }
      if (r?.root) r.root.visible = false;
      this.ghost.set(lesson || !obstruction(v, p, s), lift.y - p.y);
      this.ghost.root.position.copy(lift); this.ghost.root.rotation.y = v.rot;
      const hand = recs.get(s.you)?.human?.anchors.handL.getWorldPosition(new V()), k = perch(v);
      if (hand) {
        const goal = k ? origin(lift, k, v.rot) : plus(lift, 0, .48);
        let last = hand;
        for (let i = 1; i <= 15; i++) {
          const u = i / 15, q = hand.clone().lerp(goal, u);
          q.y += Math.sin(Math.PI * u) * (.22 + .06 * Math.sin(time * 5 + u * 9));
          ink.ray(last, q, .035, c, .87); last = q;
        }
        ink.star(hand, .19, c);
      }
      ink.ring(p, .48, .12, c); ink.ring(p, .34, .059, W);
      ink.pool(p, 1.58, c, .9);
    }
    if (lesson) return { id, lift };
    const { r: radius, focus, pick, centers, hits } = preview(v, p, Array.from(s.ents.values(), e => e.v));
    const alpha = moving ? 1 : .32;
    const circle = (o: Point, radius: number, f: number) => {
      const n = Math.ceil(30 + radius * 9);
      for (let j = 0; j < n; j++) {
        const a = (j + time * .71) * TAU / n;
        const l = around(o, a, radius), b = around(o, a + .69 * TAU / n, radius);
        l.y = terrain.height(l.x, l.z) + .105; b.y = terrain.height(b.x, b.z) + .105;
        ink.ray(l, b, .093, c, f);
      }
    };
    circle(p, radius, alpha * ((pick || focus) && hits.length ? .55 : 1));
    for (const center of centers) circle(new V(center.x, center.y, center.z), focus!, alpha);
    for (const h of hits) {
      const q = new V(h.x, h.y + .139, h.z), o = recs.get(h.id)?.root;
      const light = spark(v, h), line = pick || centers.includes(h) || Math.hypot(q.x - x, q.z - z) > radius || light;
      if (line) {
        ink.ray(p, q, .074, c, alpha);
        ink.star(q.clone().lerp(p, 1 - (time * .71 + h.id * .22) % 1), .117, c, alpha);
      }
      if (moving) {
        if (o) o.userData.rim = true;
        const d = h.k === 'bld' ? (getBuilding(h.def!)?.size[0] ?? 1) * .57 : h.k === 'node' ? getNode(h.def!)?.radius ?? .6 : .49;
        ink.ring(q, d, .09, c, .94); ink.ring(q, d, .035, W);
        if (h.k === 'player' || h.k === 'beast' || h.k === 'drop') {
          const unit = h.k !== 'drop', center = plus(q, 0, h.k === 'player' ? .72 : unit ? .42 : .29);
          for (const a of [-.81, Math.PI - .81]) ink.ring(center, unit ? .73 : .42, .038, c, .96, true, a, 1.62);
        }
        if (light) {
          const mid = plus(q.clone().lerp(p, .5), 0, .71 + .12 * Math.sin(time * 10));
          const color = parseInt(light.color.slice(1), 16);
          ink.star(mid, .38, color);
          for (let i = 0; i < 8; i++) {
            const u = (time * 2.5 + i * .27) % 1, a = i * 2.4;
            const to = around(mid, a, .55 * u, u * (1.6 * Math.sin(a) + .33 - .9 * u));
            ink.ray(to, to.clone().lerp(mid, .61), .064, i % 2 ? color : 0xffba39, 1 - u);
          }
        }
      }
    }
    return moving ? { id, lift } : undefined;
  }
}

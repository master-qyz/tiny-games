// 用这单固定的货架位置，走和玩家一样的按键、扫钞和车尾卸货。路在计时前找好。
import { BENCH } from '../data/tune/bench.js';
export function courier(s) {
  const { grid:g, player:p } = s, k = BENCH.haul, step = {}, move = { x:0,y:0 }, bot = s.input.bot = { move };
  const point = (x,z) => ({ x,z,field:g.distField(x,z,k.radius) }), dock = point(g.van.x,g.van.rear+k.dock);
  const racks = k.racks.map(([x,z])=>point(x,z));
  let next = 0, home = false, rack;
  return { walk() {
    const { x,z } = p.pos, loaded = p.bag.length, t = s.interact.cur;
    bot.action = bot.run = false; move.x = move.y = 0;
    if (rack && (!rack.n || p.bagSlots>=p.bagCap)) { next++; home = true; rack = null; }
    if (home && !loaded) home = false;
    const dest = home ? dock : racks[next];
    if (!dest || home && s.van.inZone(x,z)) return;
    const d = Math.hypot(x-dest.x,z-dest.z);
    if (!home && d<k.reach && t?.sh?.type==='cash' && !t.dim) { rack=t.sh; bot.action=true; }
    if (d<k.stop || !g.steer(dest.field,x,z,k.radius,step,dest)) return;
    const l = Math.hypot(step.x-x,step.z-z) || 1;
    move.x=(step.x-x)/l; move.y=(z-step.z)/l; bot.run=d>k.sprint;
  } };
}

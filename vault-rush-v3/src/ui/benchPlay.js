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

// 从岔路牌前面上路，留一小段给镜头跟车和车流进场。只打方向盘，过弯用道路的曲率提前回一点方向。
export async function driver(game) {
  const k=BENCH.drive,d=game.state.d;
  d.seed=k.seed;d.story.ch=k.ch;d.stat.wins=d.stat.runs=k.runs;d.seen.escape=1;
  const run=game.fakeRun(BENCH.job.place,k);
  await game.go('escape',{run});
  const s=game.cur,w=s.ways,v=s.van;
  if(!w?.wide)throw Error('没有找到体检的岔路');
  Object.assign(v,{s:w.a-k.approach,x:0,v:s.vRef,vx:0,yaw:0});
  s.t=k.intro;
  const move={x:0,y:0};game.input.bot={move};
  const route={walk(){
    const aim=v.s>w.a-k.turn && v.s<w.b ? w.wide.x : 0;
    move.x=Math.max(-1,Math.min(1,(aim-v.x)*k.steer-v.vx*k.damp-s.track.at(v.s).k*v.v*v.v*k.curve));
  }};
  for(let i=0;i<k.settle;i++){route.walk();game.step(BENCH.maxStep);}
  return route;
}

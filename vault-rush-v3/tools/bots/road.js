// 撤离司机：选线、躲车、开氮气、撒钱、听终局提示。只用 react 整段接管，走路的那套用不上。
//   run({ skill, road }) 里 road 可以另给一种开法，不给就跟着 skill 走：
//     good 熟手　normal 一般人　casual 手生的普通玩家：反应慢半拍，直道上才想起来喷一下，被围住才撒钱，终局提示要冲才会冲
//     lazy 会躲但不用氮气和撒钱　slow / newbie 同 lazy，但看得更近、反应更慢、打方向更不准　none 双手离开方向盘
//   熟手（wise）还认得警车的招：蓄力要撞过来就迎着顶回去，前车点刹早早让开或者喷氮气顶飞，被贴边挤就反打方向，前头让不开先踩刹车
//   mem 里留着这一趟的观察：minV 开起来以后最慢多少、cops 平均几辆警车贴身、copM 最多几辆
import { register } from './core.js';

/** look 往前看几秒　dt 多久重新选一次线　err 看不准、手不稳　calm 不用氮气也不撒钱 */
const WAY = {
  good: { look: 2.1, dt: .08, err: .12, wise: true }, normal: { look: 1.45, dt: .24, err: .9 }, casual: { look: 1.25, dt: .3, err: 1.2 },
  lazy: { look: 1.45, dt: .24, err: .9, calm: true }, slow: { look: 1.2, dt: .32, err: 1.3, calm: true }, newbie: { look: .9, dt: .4, err: 1.8, calm: true }, none: null,
};
const abs = Math.abs, lim = (v, a, b) => Math.max(a, Math.min(b, v));

/** 开在 x 这条线上要付多大代价：越界、障碍、残骸、停着的警车、车流、探照灯 */
export function cost(S, x, T, wise = false, items = false) {
  const v = S.van; let k = abs(x - v.x) * .16 + abs(x) * .05; if (abs(x) > S.track.half(v.s + v.v) - 1.3) k += 6;
  const a=S.api?.life?.current;
  if(a && !a.done) for(const p of a.team) {
    if(p.act!==a || p.away || p.s<0) continue;
    const d=p.s-v.s, dx=abs(p.x-x);
    if(p.kind==='granny' && d>0 && d<v.v*T && abs(x)<2.8) k+=9;
    if(wise && p.kind==='chair' && p.look && !a.win && abs(d)<13 && dx>1.8 && dx<3.6) k-=1.7;
    if(wise && p.kind==='delivery' && d>0 && d<v.v && dx>1.8 && dx<2.45) k-=1.2;
    if(wise && p.hook && dx<1.9) k-=2;
  }
  if (items && S.api?.parcel) for (const box of S.api.parcel.boxes) {
    const ds = box.s - v.s; if (box.dead || box.lesson || ds < 0 || ds > v.v * T) continue;
    const dx = abs(box.x - x); if (dx < v.hw + .6) k -= 3.4 - dx;
  }
  for (const o of S.obs.list) {
    const ds = o.s - v.s; if (ds < -2 || ds > v.v * T + 6) continue; const ov = o.hw + v.hw + .2 - abs(o.x - x), near = 1 + 1.6 * (1 - ds / (v.v * T + 7));
    if (wise && o.tag==='tidy' && ov>0) k -= 1.6;
    if (o.def.pick) { if (ov > 0) k -= 2.2; } else if (o.kind === 'ramp') { if (abs(o.x - x) < 1.4) k -= 2; else if (ov > 0) k += 3; } else if (ov > 0) k += near * (o.kind === 'cone' ? .3 : o.kind === 'spikes' ? 6 : 5);
  }
  for (const w of [...S.traffic.list, ...S.police.list]) if (w.mode === 'wreck' && w.hull) { // 残骸也得躲
    const ds = w.hull.s - v.s, t = ds / Math.max(3, v.v - w.vs); if (ds > -2 && t < T && w.hull.y0 < 2 && w.hull.ex + 1.3 > abs(w.hull.x + w.vx * Math.min(t, .5) - x)) k += 4 + 3 * (1 - t / T);
  }
  // 黄牌报过的横街，熟手瞄圈心和婚车间隙，购物车抢车头，长车走车尾。
  if(wise) for(const z of S.traffic.zones) {
    const t = (z.s-v.s)/Math.max(3,v.v); if(!z.kind || !z.bus || z.hit || z.scattered || t<0 || t>3) continue;
    const u = -x*z.side, a = z.aim, h = z.bus.hl+v.hw;
    if(z.kind==='donut' && abs(u-a)<.5) k -= 4;
    else if(z.kind==='wedding' && abs(u-a+z.step/2)<.85) k -= 3;
    else if(z.kind==='carts' ? u<a+h+.6 : z.kind==='glass' || z.kind==='donut' || z.kind==='wedding' ? abs(u-a)<h+.4 : u>a-h-.5) k += 7;
  }
  for (const p of S.police.list) if (p.mode === 'parked') { const ds = p.s - v.s; if (ds > -2 && ds < v.v * T + 8 && 3.5 > abs(p.x - x)) k += 9; }
    else if (wise && p.mode !== 'wreck' && !v.boosting) { const ds = p.s - v.s; if (ds > 1 && ds < 20 && p.hw + v.hw + .4 > abs(p.x + p.vx * .3 - x)) k += 3 + 4 * (1 - ds / 20); } // 挡在前头的警车随时会点刹车
  for (const a of S.traffic.list) {
    if (a.mode === 'wreck' || (wise && a.zone?.kind && !a.zone.scattered && !a.zone.hit) || (a.tail && !a.go)) continue; const ds = a.s - v.s, t = ds / Math.max(3, v.v - a.v * a.dir); if (ds < -a.t.hl || t > T) continue;
    if ((a.cross ? a.t.hl : a.t.hw) + 1.3 > abs(a.x + a.vx * t * (a.cross ? 1 : .4) - x)) k += 6 + 4 * (1 - t / T);
  }
  if (S.heli.on && S.heli.lock > .3 && abs(S.heli.sx - x) < 3) k += 2.5; return k;
}

/** 正前方一秒左右就要顶上的东西（车、残骸、挡路的警车、重的路障），横着还没让开 */
function blocked(S) {
  const v = S.van; for (const l of [S.traffic.list, S.police.list, S.obs.list]) for (const a of l) {
    if (!a.hull || a.gone || a.cross || a.dead || (a.def && !a.def.heavy && !a.def.solid)) continue; const gap = a.hull.s - a.hull.es - v.s - v.hl, rel = v.v - (a.mode === 'wreck' ? a.vs : (a.v || 0) * (a.dir || 1)); if (gap < 0 || rel < 4 || gap / rel > .9) continue;
    if (a.hull.ex + v.hw + .15 > abs(a.hull.x - v.x - v.vx * Math.min(gap / rel, .6))) return true;
  }
  return false;
}

/** 警车伸手，熟手怎么接 */
function wise(S, b, m) {
  const v = S.van; for (const p of S.police.list) {
    if (p.mode === 'wreck' || p.mode === 'parked' || p.slip > 0) continue; const ds = p.s - v.s, dx = p.x - v.x, sd = Math.sign(dx) || 1;
    if (abs(ds) < 4 && abs(dx) < 4.6 && ((p.mode === 'wind' && p.t > .3) || p.mode === 'ram' || (p.duty === 'side' && S.police.squad.kind === 'squeeze' && S.police.squad.go))) { b.move.x = sd; return; }
    if (ds > 3 && ds < 17 && abs(dx) < 2.6 && (p.mode === 'front' || p.duty === 'front') && !S.fin.on) { if (v.nitro > v.nitroMax * .25) m.boost = true; else { const w = S.track.half(v.s + 6) - 1.4, out = Math.abs(v.x - sd * 3) < w ? -sd : sd; b.move.x = lim(b.move.x + out * .8, -1, 1); } }
  }
}

// 前面没路才弹，身后有车才往后扔。新拿到的先看一眼，给撒钱留点间隔。
function useParcel(S, b, m, dt) {
  const v = S.van, bag = S.api.parcel.bag, k = bag[0]; if (!k) { m.held = 0; return; }
  m.held = (m.held || 0) + dt; if (m.held < .48) return;
  let back = false, front = false;
  for (const p of S.police.list) if (!p.wreck && !p.slip && !p.freeRoll) {
    const d = v.s - p.s;
    if (d > v.tail + 2 && d < v.tail + (k === 'pepper' ? 16 : 28)) back = true;
    if (d < 0 && d > -v.v && abs(p.x - v.x) < 3) front = true;
  }
  const danger = S.obs.list.some(o => !o.def.pick && o.kind !== 'cone' && o.kind !== 'ramp' && o.s - v.s > v.hl && o.s - v.s < v.v && abs(o.x - v.x) < v.hw + o.hw + .7);
  const rush = bag.length > 1 || S.fin.on || m.held > 8;
  b.tool = k === 'spring' ? !v.air && (front || danger || blocked(S) || rush) : k === 'magnet' ? S.run.lost > S.gross * .1 || rush : k === 'goose' ? back || S.police.near > 0 : back;
  if (b.tool) { m.held = 0; b.action = false; m.cash = Math.max(m.cash, 1.3); }
}

// 锅等追兵、盘往后铲、锤等贴身、床看前面。接盘和踩车只小修方向，别抢终局的线。
function useKit(S,b,m,dt,W) {
  const kit=S.api.roadkit; if(!kit || S.t<S.introT || S.fin.on) return;
  for(const A of kit.all) if(!A.covered) useGadget(S,b,m,dt,W,A);
}
function useGadget(S,b,m,dt,W,A) {
  const v=S.van, key=A.key, check='check_'+key;
  if(A.phase==='return' && (!W.wise || abs(m.goal-A.lane)<2)) b.move.x=lim(b.move.x*.45+(A.lane-v.x)*.47-v.vx*.06,-1,1); // 熟手只顺路接，不为了茶钱放弃避让
  if(A.kind==='tramp' && S.api.roadkit.flying && v.vy<0) for(const p of S.police.list) if(!p.gone && !p.wreck && abs(p.s-v.s)<4) {
    b.move.x=lim((p.x-v.x)*.54,-1,1); if(A.dive && abs(p.x-v.x)<1.6 && v.h>3) b[key]=true; break;
  }
  if(A.phase || A.cd || (m[check]=(m[check]||0)-dt)>0) return;
  m[check]=.24;
  let close=false,back=false,side=false;
  for(const p of S.police.list) if(!p.wreck && !p.gone && !p.slip && !p.freeRoll) {
    const s=p.s-v.s, x=abs(p.x-v.x);
    if (s<7 && s>-16-v.tail && p.mode!=='parked') close=true;
    if (s<0 && s>-14-v.tail) back=true;
    if (abs(s)<5 && x<4.5 || s>0 && s<10 && x<3 && p.mode==='parked') side=true;
  }
  // 猫老板探头也要时间。挡在车头的钉刺和路障，等剩一小截刹车距离时就要起锤。
  if(A.kind==='hammer' && !side) for(const o of S.obs.list) {
    if(o.dead || o.wait || o.def.pick || o.kind==='ramp' || o.kind==='cone') continue;
    const gap=o.s-o.hl-v.s-v.hl;
    if(gap>=0 && gap<v.v*.32 && abs(o.x-v.x-v.vx*.17)<o.hw+v.hw+.45) { side=true; break; }
  }
  b[key]=A.kind==='wok' ? close : A.kind==='tray' ? back : A.kind==='hammer' ? side || S.traffic.list.some(c=>!c.gone && !c.wreck && c.s>v.s && c.s-v.s<10 && abs(c.x-v.x)<v.hw+c.hw) : !v.air && (blocked(S) || side || S.obs.list.some(o=>o.kind==='spikes' && o.s>v.s && o.s-v.s<v.v));
  if(b[key]) { b.action=false; m.cash=Math.max(m.cash,1.3); }
}
register('road', {
  order: 0, when: (S) => !!(S.van && S.track && S.obs),
  react(S, m, dt, body) {
    const way = body.o.road || body.o.skill, W = WAY[way] === undefined ? WAY.normal : WAY[way], v = S.van, b = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false };
    if (m.goal === undefined) Object.assign(m, { goal: 0, think: 0, cash: 0, tool: 3, seen: 0, boost: false, minV: 1e9, cops: 0, n: 0, copM: 0 });
    if (!S.over && S.t > 4) { m.minV = Math.min(m.minV, v.v); let n = 0; for (const p of S.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && abs(p.s - v.s) < 26) n++; m.n++; m.cops += (n - m.cops) / m.n; m.copM = Math.max(m.copM, n); }
    if (!W || S.over) return b; const f = S.fin.hud?.(), wob = () => (body.rnd() - .5) * W.err;
    if ((m.think -= dt) <= 0) {
      m.think = W.dt * (.7 + body.rnd() * .6); const w = S.track.half(v.s + 10); let best = 1e9; m.goal = v.x; for (let x = -w + 1; x <= w - 1; x += .7) { const k = cost(S, x, W.look, W.wise, !W.calm && body.o.items !== false) + wob(); if (k < best) { best = k; m.goal = x; } }
      const routes=S.ways;
      if(routes?.active && !routes.easy && v.s>=routes.sign && v.s<routes.end) {
        // 看路牌提前选边，开过尖角后只在本侧找空当。测两边时用 prefer 指定想去的路。
        const side=routes.chosen || (routes.prefer ?? ((S.run.seed&1)?routes.fast:-routes.fast));
        const l=v.s<routes.b ? side===routes.fast?routes.short:routes.wide : routes.main;
        if(v.s<routes.a || v.s>routes.b-8 && v.s<routes.b+20) m.goal=v.s<routes.a ? lim(l.x,-4,4) : side*3;
        else {
          best=Infinity;
          for(let x=l.x-l.w+1.5;x<=l.x+l.w-1.5;x+=.55) {
            const k=cost(S,x,W.look,W.wise,!W.calm && body.o.items!==false)+wob()+abs(x-l.x)*.22;
            if(k<best) { best=k; m.goal=x; }
          }
          if(l.kind==='river' && abs(m.goal-l.x)>l.w*.32) m.goal=l.x;
          if(l.kind==='site' && abs(v.s-l.ramp)<v.v*1.6) m.goal=l.x;
        }
      }
      if (f?.kind === 'train' && f.late && !W.calm && S.fin.sc - v.s > 12) m.goal = S.fin.rx; // 抢不过了：往土坡上靠
      if (f?.kind === 'bridge') m.goal = lim(m.goal, -3, 3); m.goal += wob();
    }
    const o = S.track.at(v.s); b.move.x = lim((m.goal - v.x) * .55 - v.vx * .05 - o.k * v.v * v.v * .2 / 11, -1, 1); if (W.calm) return b; if (way !== 'casual') b.move.y = .6;
    const near = S.police.near, need = f && (f.kind === 'train' ? f.me > f.other - .5 : f.kind === 'bridge' ? f.dist < 90 : f.h < .75), clear = cost(S, v.x, W.look) < 2.5, short = f?.kind === 'bridge' && !f.ok; m.cash -= dt;
    if (way === 'casual') { m.seen = f ? m.seen + dt : 0; m.boost = f ? need && m.seen > .8 : clear && v.nitro > v.nitroMax * (m.boost ? .55 : .9); if (m.cash <= 0 && (near >= 2 || (short && f.dist < 200 && v.nitro < .4))) { b.action = true; m.cash = f ? 1.4 : 14; } } // 看到终局面板要愣 0.8 秒
    else { m.boost = f ? need : clear && (m.boost ? v.nitro > v.nitroMax * .25 : v.nitro > v.nitroMax * .6 && S.plan.traffic(v.s) < .7); if (m.cash <= 0 && (near >= 2 || (short && f.dist < 260 && v.nitro < .5))) { b.action = true; m.cash = f ? 1.1 : way === 'good' ? 7 : 9; } }
    if (W.wise) { wise(S, b, m); if (!f && !m.boost && v.v > 24 && blocked(S)) b.move.y = -1; } // 前头堵着、让不开：先踩刹车
    if(W.wise && S.big?.id==='speed' && S.big.s0>v.s && S.big.s0-v.s<v.v*.65) { b.move.y = -1; m.boost = false; }
    const a=S.api?.life?.current;
    if(W.wise && a && !a.done && !f) for(const p of a.team) if(p.act===a && !p.away) {
      if(p.kind==='chair' && p.look && !a.win) m.boost=p.s-v.s>4 && clear;
      if(p.roof && clear && abs(v.x)<S.track.half(v.s)-3) b.move.x=v.x>0?-1:1;
    }
    b.throw = !!m.boost; if (S.api?.parcel || S.api?.roadkit) { if (body.o.items !== false) { if (S.api.parcel) useParcel(S,b,m,dt); useKit(S,b,m,dt,W); } } else if (S.mods.has('tool') && (m.tool -= dt) <= 0 && near >= 1) { b.tool = true; m.tool = 6; } return b; // 有道具键的插件：有警车靠近就试一下
  },
});

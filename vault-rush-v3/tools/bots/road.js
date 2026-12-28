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
export function cost(S, x, T, wise = false) {
  const v = S.van; let k = abs(x - v.x) * .16 + abs(x) * .05; if (abs(x) > S.track.half(v.s + v.v) - 1.3) k += 6;
  for (const o of S.obs.list) {
    const ds = o.s - v.s; if (ds < -2 || ds > v.v * T + 6) continue; const ov = o.hw + v.hw + .2 - abs(o.x - x), near = 1 + 1.6 * (1 - ds / (v.v * T + 7));
    if (o.def.pick) { if (ov > 0) k -= 2.2; } else if (o.kind === 'ramp') { if (abs(o.x - x) < 1.4) k -= 2; else if (ov > 0) k += 3; } else if (ov > 0) k += near * (o.kind === 'cone' ? .3 : o.kind === 'spikes' ? 6 : 5);
  }
  for (const w of [...S.traffic.list, ...S.police.list]) if (w.mode === 'wreck' && w.hull) { // 残骸也得躲
    const ds = w.hull.s - v.s, t = ds / Math.max(3, v.v - w.vs); if (ds > -2 && t < T && w.hull.y0 < 2 && w.hull.ex + 1.3 > abs(w.hull.x + w.vx * Math.min(t, .5) - x)) k += 4 + 3 * (1 - t / T);
  }
  if (wise) for (const Z of S.traffic.zones) if (Z.bus && !Z.bus.wreck && Z.s > v.s - 1 && Z.s - v.s < v.v * 3 && x * Z.side < 2.4) k += 4 + 5 * (1 - (Z.s - v.s) / (v.v * 3)); // 横穿的大车：从它来的那一侧、车尾后面过去
  for (const p of S.police.list) if (p.mode === 'parked') { const ds = p.s - v.s; if (ds > -2 && ds < v.v * T + 8 && 3.5 > abs(p.x - x)) k += 9; }
    else if (wise && p.mode !== 'wreck' && !v.boosting) { const ds = p.s - v.s; if (ds > 1 && ds < 20 && p.hw + v.hw + .4 > abs(p.x + p.vx * .3 - x)) k += 3 + 4 * (1 - ds / 20); } // 挡在前头的警车随时会点刹车
  for (const a of S.traffic.list) {
    if (a.mode === 'wreck' || (a.tail && !a.go)) continue; const ds = a.s - v.s, t = ds / Math.max(3, v.v - a.v * a.dir); if (ds < -a.t.hl || t > T) continue;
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

register('road', {
  order: 0, when: (S) => !!(S.van && S.track && S.obs),
  react(S, m, dt, body) {
    const way = body.o.road || body.o.skill, W = WAY[way] === undefined ? WAY.normal : WAY[way], v = S.van, b = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false };
    if (m.goal === undefined) Object.assign(m, { goal: 0, think: 0, cash: 0, tool: 3, seen: 0, boost: false, minV: 1e9, cops: 0, n: 0, copM: 0 });
    if (!S.over && S.t > 4) { m.minV = Math.min(m.minV, v.v); let n = 0; for (const p of S.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && abs(p.s - v.s) < 26) n++; m.n++; m.cops += (n - m.cops) / m.n; m.copM = Math.max(m.copM, n); }
    if (!W || S.over) return b; const f = S.fin.hud?.(), wob = () => (body.rnd() - .5) * W.err;
    if ((m.think -= dt) <= 0) {
      m.think = W.dt * (.7 + body.rnd() * .6); const w = S.track.half(v.s + 10); let best = 1e9; m.goal = v.x; for (let x = -w + 1; x <= w - 1; x += .7) { const k = cost(S, x, W.look, W.wise) + wob(); if (k < best) { best = k; m.goal = x; } }
      if (f?.kind === 'train' && f.late && !W.calm && S.fin.sc - v.s > 12) m.goal = S.fin.rx; // 抢不过了：往土坡上靠
      if (f?.kind === 'bridge') m.goal = lim(m.goal, -3, 3); m.goal += wob();
    }
    const o = S.track.at(v.s); b.move.x = lim((m.goal - v.x) * .55 - v.vx * .05 - o.k * v.v * v.v * .2 / 11, -1, 1); if (W.calm) return b; if (way !== 'casual') b.move.y = .6;
    const near = S.police.near, need = f && (f.kind === 'train' ? f.me > f.other - .5 : f.kind === 'bridge' ? f.dist < 90 : f.h < .75), clear = cost(S, v.x, W.look) < 2.5, short = f?.kind === 'bridge' && !f.ok; m.cash -= dt;
    if (way === 'casual') { m.seen = f ? m.seen + dt : 0; m.boost = f ? need && m.seen > .8 : clear && v.nitro > v.nitroMax * (m.boost ? .55 : .9); if (m.cash <= 0 && (near >= 2 || (short && f.dist < 200 && v.nitro < .4))) { b.action = true; m.cash = f ? 1.4 : 14; } } // 看到终局面板要愣 0.8 秒
    else { m.boost = f ? need : clear && (m.boost ? v.nitro > v.nitroMax * .25 : v.nitro > v.nitroMax * .6 && S.plan.traffic(v.s) < .7); if (m.cash <= 0 && (near >= 2 || (short && f.dist < 260 && v.nitro < .5))) { b.action = true; m.cash = f ? 1.1 : way === 'good' ? 7 : 9; } }
    if (W.wise) { wise(S, b, m); if (!f && !m.boost && v.v > 24 && blocked(S)) b.move.y = -1; } // 前头堵着、让不开：先踩刹车
    b.throw = !!m.boost; if (S.mods.has('tool') && (m.tool -= dt) <= 0 && near >= 1) { b.tool = true; m.tool = 6; } return b; // 有道具键的插件：有警车靠近就试一下
  },
});

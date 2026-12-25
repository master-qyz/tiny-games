// AI 学徒"小铲"：和玩家用同一套载具与动作，会接球、捡漏、带路、把你扔出去，也会帮倒忙。
// 规矩：真人面前的路要让出来，真人看上的矿和货不抢（见 lane / yieldTo）
import { F, REACH, DISH_R, ITEMS, WEIGHT, STATS, G_ITEM } from './constants.js';
import { clamp, angDiff } from './rng.js';
import { support } from './vehicle.js';

const H = Math.hypot, LANE_W = 3.6;
const LINES = {
  catch: ['看我的！', '我接！', '来来来！'], got: ['接住了！', '嘿嘿'], miss: ['哎呀', '这个不算'], fetch: ['这个归我！', '捡漏~'],
  point: ['这儿有货！', '跟我来！', '我闻到土豆味了'], come: ['来啦！', '到！'], throw: ['走你！', '起飞~'], oops: ['手滑了……', '不是我干的', '这个我可以解释'], held: ['放我下来！', '哇啊啊啊'], idle: ['挖掘机技术哪家强~', '今天也要好好挖土', '老板说土豆也算业绩', '你有没有觉得地在呼吸？'],
};

export function thinkBot(w, p, dt) {
  const ai = p.ai || (p.ai = { st: 'idle', t: 0, stuck: 0, lx: p.x, lz: p.z, side: 1, say: 0, tgt: 0, cool: 3 });
  const inp = p.inp, rnd = w.rnd, t = w.t, hub = t.hub;
  inp.mx = inp.mz = 0; inp.jump = false; inp.slow = 0;
  p.f &= ~(F.DIG | F.CHARGE); p.tg = null; p.th = 0;
  ai.t += dt; ai.say -= dt; ai.cool -= dt;
  const say = (k, always) => { if (ai.say < 0 && (always || rnd() < 0.5)) { ai.say = 6; const l = LINES[k]; w.emit('chat', { id: p.id, s: l[(rnd() * l.length) | 0] }); } };
  if (p.heldBy) { if (p.heldT > 2.6 && w.tick % 12 === 0) w.honk(p); if (p.heldT < 0.1) say('held', true); ai.st = 'idle'; return; }
  if (p.buriedT > 0 || p.flatT > 0) return;
  const hum = nearestHuman(w, p);
  if (!hum) return;
  const go = (x, z, near = 1.5, face) => {
    const d = H(x - p.x, z - p.z), v = ai.st === 'come' || ai.st === 'toss' ? null : around(w, p, x, z); let dx = (v ? v[0] : x) - p.x, dz = (v ? v[1] : z) - p.z;
    if (d > near && ai.st !== 'come' && ai.st !== 'toss' && crossing(w, p, dx / (H(dx, dz) || 1), dz / (H(dx, dz) || 1))) { ai.stuck = 0; aimAt(p, inp, face ? face.x : x, face ? face.z : z, dt); return d; }   // 前面有人要开过去：等他先过
    if (d > near) {
      // 绕开蛤总的凹盘
      const hx = hub.x - p.x, hz = hub.z - p.z, hd = H(hx, hz), al = (hx * dx + hz * dz) / d;
      if (hd < DISH_R + 7 && al > 0 && al < d && Math.abs(hx * dz - hz * dx) / d < DISH_R + 2) { const s = hx * dz - hz * dx > 0 ? 1 : -1, d = H(dx, dz) || 1; const ox = -hz / hd * s, oz = hx / hd * s; const k = clamp((DISH_R + 7 - hd) / 5, 0.3, 1); dx = dx / d * (1 - k) + ox * k - hx / hd * 0.35; dz = dz / d * (1 - k) + oz * k - hz / hd * 0.35; }
      const l = H(dx, dz) || 1; inp.mx = dx / l; inp.mz = dz / l; p.th = 1;
      ai.stuck += dt;
      if (ai.stuck > 1) { ai.stuck = 0; if (H(p.x - ai.lx, p.z - ai.lz) < 1.2) { inp.jump = true; ai.bad = (ai.bad || 0) + 1; } else ai.bad = 0; ai.lx = p.x; ai.lz = p.z; }
      if (ai.bad > 9) { ai.bad = 0; ai.st = 'idle'; ai.tgt = 0; w.rescue(p); }
    }
    aimAt(p, inp, face ? face.x : x, face ? face.z : z, dt);
    return d;
  };
  const bucketTo = (x, y, z) => { const dx = x - p.x, dz = z - p.z, d = H(dx, dz) || 1, k = Math.min(1, REACH / d), e = Math.min(1, dt * 9); p.b.x += (p.x + dx * k - p.b.x) * e; p.b.z += (p.z + dz * k - p.b.z) * e; p.b.y += (y - p.b.y) * e; };
  const rest = () => bucketTo(p.x + Math.sin(p.aim) * 3.4, p.y + 1.7, p.z + Math.cos(p.aim) * 3.4);
  for (const it of p.carry) inp.slow = Math.max(inp.slow, WEIGHT[it.def.w].slow);
  if (!p.holds && !ai.honk && ai.st !== 'come' && ai.st !== 'toss' && !(w.phase === 'hook' && w.hook.on) && yieldTo(w, p, ai, dt)) { p.charge = 0; rest(); return; }

  // 手里有货：找位置抛给蛤总
  if (p.carry.length) {
    const it = p.carry[0], tx = hub.x, tz = hub.z, d = H(tx - p.x, tz - p.z);
    if (ai.blunder === undefined) ai.blunder = rnd() < 0.12 && ITEMS[it.type].value < 150 ? 1 : 0;
    const heavy = it.def.w === 'H', bx = p.b.x, bz = p.b.z, by = p.b.y + 0.5;
    const target = ai.blunder ? { x: hum.x, y: hum.y + 1.5, z: hum.z } : { x: tx, y: hub.y + 3.2, z: tz };
    if (heavy && !ai.blunder) {
      if (d > DISH_R + 3.2) go(tx, tz, DISH_R + 2.8); else { aimAt(p, inp, tx, tz, dt); if (facing(p, tx, tz)) { w.doFling(p, 0.5, norm(tx - bx, 3, tz - bz)); ai.blunder = undefined; ai.cool = 11 + rnd() * 8; ai.st = 'idle'; } }
      rest(); return;
    }
    const s = solve(bx, by, bz, target, WEIGHT[it.def.w].v * STATS.arm[w.team.up.arm]);
    if (s && s.c <= 0.96 && d > DISH_R + 1.5) {
      aimAt(p, inp, target.x, target.z, dt); rest(); p.f |= F.CHARGE; p.charge = Math.min(s.c, (p.charge || 0) + dt * 1.4);
      if (p.charge >= s.c - 0.01 && facing(p, target.x, target.z)) {
        const e = (rnd() - 0.5) * 0.07; const c = Math.cos(e), q = Math.sin(e);
        w.doFling(p, s.c, [s.d[0] * c - s.d[2] * q, s.d[1], s.d[0] * q + s.d[2] * c]);
        if (ai.blunder) say('oops', true); ai.blunder = undefined; p.charge = 0; ai.cool = 11 + rnd() * 8; ai.st = 'idle';
      }
    } else {
      p.charge = 0; rest();
      if (d < DISH_R + 3) { const q = d || 1; go(tx + (p.x - tx) / q * (DISH_R + 5), tz + (p.z - tz) / q * (DISH_R + 5), 0.5, target); }   // 贴太近：退几步再扔
      else go(target.x, target.z, ai.blunder ? 5 : DISH_R + 3.2);
      if (ai.blunder && H(hum.x - p.x, hum.z - p.z) < 6) ai.blunder = 0;
    }
    if ((ai.ct = (ai.ct || 0) + dt) > 14) { ai.ct = 0; ai.blunder = 0; w.doFling(p, 0.7, norm(tx - bx, 6, tz - bz)); }                  // 实在扔不出去就随缘
    return;
  }
  ai.blunder = undefined; p.charge = 0; ai.ct = 0;

  // 拔钩子阶段：先挖后拽
  if (w.phase === 'hook') {
    ai.honk = null; ai.st = 'idle';
    const hk = t.hook, d = H(p.x - hk.x, p.z - hk.z);
    if (!w.hook.on) { // 在钩子周围来回刨
      if (!ai.hx || ai.t > 2.2) { ai.t = 0; const a = rnd() * 6.28, r = 1.5 + rnd() * 4; ai.hx = hk.x + Math.cos(a) * r; ai.hz = hk.z + Math.sin(a) * r; }
      if (H(ai.hx - p.x, ai.hz - p.z) > 5) go(ai.hx, ai.hz, 4.5); else aimAt(p, inp, ai.hx, ai.hz, dt);
      bucketTo(ai.hx, t.height(ai.hx, ai.hz) - 0.2, ai.hz); if (d < 12) p.f |= F.DIG;
    } else {
      const ang = Math.atan2(p.x - hk.x, p.z - hk.z);
      if (d > 14 || d < 8) go(hk.x + Math.sin(ang) * 11, hk.z + Math.cos(ang) * 11, 0.8, hk); else aimAt(p, inp, hk.x, hk.z, dt);
      bucketTo(p.x + Math.sin(p.aim) * 4, p.y + 1.4, p.z + Math.cos(p.aim) * 4);
      if (d < 16 && !(w.hook.warn > 0 && w.hook.warn < 1.1) && w.hook.shake <= 0) { p.f |= F.DIG; p.tg = ['h', 0]; p.th = 1; }
    }
    return;
  }

  // 听到喇叭：过来；再按一次就把玩家铲起来扔向他看的方向
  if (ai.honk) {
    const h = ai.honk; ai.honk = null; const q = w.players.get(h.id);
    if (q && !q.bot) { if (ai.st === 'come' && H(q.x - p.x, q.z - p.z) < 7) { ai.st = 'toss'; ai.t = 0; ai.tgt = q.id; ai.dir = q.aim; } else { ai.st = 'come'; ai.t = 0; ai.tgt = q.id; say('come', true); } }
  }
  if (p.holds) { rest(); const q = w.players.get(p.holds); inp.aim = p.aim + clamp(angDiff(p.aim, ai.dir ?? p.aim), -4 * dt, 4 * dt); if (q && q.heldT > 0.8) { const a = ai.dir ?? p.aim; w.doFling(p, 1, [Math.sin(a) * 0.75, 0.66, Math.cos(a) * 0.75]); say('throw', true); ai.st = 'idle'; ai.cool = 2; } return; }
  if (ai.st === 'toss') { const q = w.players.get(ai.tgt); if (!q || ai.t > 5) { ai.st = 'idle'; return; } if (go(q.x, q.z, 3.6) < 5.5) { bucketTo(q.x, q.y + 1, q.z); p.f |= F.DIG; p.tg = ['p', q.id]; } else rest(); return; }

  // 接球
  let ball = null, bd = 13;
  if (w.phase !== 'boss') for (const it of w.items.values()) if (it.st === 'loose' && it.live && !it.ground && ITEMS[it.type] && it.type !== 'gold' && it.live.by !== p.id && it.live.relay < 1 && it.live.thrOn) { const e = land(it, t); const d = H(e.x - p.x, e.z - p.z); if (d < bd && w.hubDist(e.x, e.z) > DISH_R - 1) { bd = d; ball = e; ball.it = it; } }
  if (ball) { go(ball.x, ball.z, 2.2); bucketTo(ball.it.x, clamp(ball.it.y, p.y + 0.5, p.y + 5), ball.it.z); p.f |= F.DIG; say('catch'); ai.st = 'idle'; return; }
  if ((hum.f & F.CHARGE) && hum.carry.length && hum.charge > 0.15 && H(hum.x - p.x, hum.z - p.z) < 28 && hum.carry[0].def.w !== 'H') {
    const v = WEIGHT[hum.carry[0].def.w].v * STATS.arm[w.team.up.arm] * (0.3 + 0.7 * hum.charge), r = (v * v / G_ITEM) * 0.62;
    if (r > 10 && w.hubDist(hum.x + Math.sin(hum.aim) * r, hum.z + Math.cos(hum.aim) * r) > DISH_R) { go(hum.x + Math.sin(hum.aim) * r, hum.z + Math.cos(hum.aim) * r, 1.5, hum); rest(); return; }
  }

  if (ai.st === 'come') { const q = w.players.get(ai.tgt); if (!q || ai.t > 9) ai.st = 'idle'; else { const L = lane(q, p), r = L.mv ? (L.rt > 0 ? 6 : -6) : 0, f = L.mv ? 2 : 5; go(q.x + L.sa * f - L.ca * r, q.z + L.ca * f + L.sa * r, 1.5, q); rest(); return; } }   // 边开边叫：跟在旁边，别跑到车头前面

  // 打地鼠
  const mole = w.moles.find((m) => (m.king ? H(m.x - p.x, m.z - p.z) < 40 : m.up > 0.2 && H(m.x - p.x, m.z - p.z) < 14));
  if (mole) {
    const d = H(mole.x - p.x, mole.z - p.z);
    if (mole.up > 0.3) { if (d > 5) go(mole.x, mole.z, 4.5); else aimAt(p, inp, mole.x, mole.z, dt); bucketTo(mole.x, t.height(mole.x, mole.z) + 1.2, mole.z); if (d < 7.5) { p.f |= F.DIG; p.tg = ['i', -1]; } }
    else { const a = Math.atan2(p.x - mole.x, p.z - mole.z) + ai.side * 0.5; if (d < 9) go(mole.x + Math.sin(a) * 12, mole.z + Math.cos(a) * 12, 1); else aimAt(p, inp, mole.x, mole.z, dt); rest(); }
    return;
  }

  if (ai.cool > 0 && ai.st === 'idle') { idle(); return; }
  if (w.fresh && !w.team.earned && w.time < 60) { idle(); return; } // 第一单留给新来的
  // 选活干
  if (ai.st === 'idle') {
    ai.t = 0; let b = null, best = 34;
    for (const it of w.items.values()) {
      if (it.st !== 'loose' || !ITEMS[it.type] || it.type === 'gold' || it.looseT < 5 || (it.starter && w.time < 90) || (w.time < 75 && it.def.w === 'H') || w.time - (it.flT || -99) < 6 || (it.live && it.live.eng)) continue;
      const hd = H(it.x - hum.x, it.z - hum.z);
      if (hd < (it.def.w === 'H' ? 16 : it.looseT < 25 ? 9 : 5)) continue; // 玩家身边的货是玩家的；重货留给他的滑道
      const d = H(it.x - p.x, it.z - p.z); if (d < best) { best = d; b = it; }
    }
    if (b && rnd() < 0.75) { ai.st = 'fetch'; ai.tgt = b.id; say('fetch'); }
    else if (w.time - Math.max(hum.lastSale, hum.lastFind) > 24 && w.time - (ai.ptT ?? -99) > 30 && farRadar(w, hum)) { ai.st = 'point'; ai.ptT = w.time; say('point', true); }   // 矿就在玩家手边时不用带路
    else { const v = ownFind(w, p, hum); if (v) { ai.st = 'dig'; ai.dx = v.x; ai.dz = v.z; ai.wk = 0; } ai.cool = 1.5; }
  }
  if (ai.st === 'fetch') {
    const it = w.items.get(ai.tgt);
    if (!it || it.st !== 'loose' || ai.t > 14 || (H(it.x - hum.x, it.z - hum.z) < 4.5 && H(it.x - p.x, it.z - p.z) > 5)) {   // 玩家先到了就让给他
      ai.st = 'idle'; ai.cool = 0.8; return; }
    const d = go(it.x, it.z, 3.8);
    if (d < 6) { bucketTo(it.x, it.y, it.z); p.f |= F.DIG; p.tg = ['i', it.id]; } else rest();
    return;
  }
  if (ai.st === 'dig' || ai.st === 'point') {
    if (ai.st === 'point') { // 带路：站在矿的旁边按喇叭，把正面留给玩家
      const r = w.radar(hum), hd = r ? H(r[0] - hum.x, r[1] - hum.z) : 0; if (!r || ai.t > 16 || hd < 8) { ai.st = 'idle'; ai.cool = 4; return; }
      const ux = (r[0] - hum.x) / hd, uz = (r[1] - hum.z) / hd, s = (p.z - r[1]) * ux - (p.x - r[0]) * uz > 0 ? 1 : -1;
      if (go(r[0] - uz * s * 5.5 + ux * 2, r[1] + ux * s * 5.5 + uz * 2, 1.5) < 3) { aimAt(p, inp, r[0], r[1], dt); if (w.tick % 45 === 0) w.honk(p); }
      rest(); return;
    }
    if (H(ai.dx - hum.x, ai.dz - hum.z) < 8) { ai.st = 'idle'; ai.cool = 1.5; idle(); return; }   // 玩家也想挖这儿：走人
    if (go(ai.dx, ai.dz, 4) < 5) { bucketTo(ai.dx, t.height(ai.dx, ai.dz) - 0.2, ai.dz); p.f |= F.DIG; ai.wk += dt; } else rest();
    if (ai.wk > 6 || ai.t > 18) {   // 到了地方再计时，别刚开到就放弃
      ai.st = 'idle'; ai.cool = 1 + rnd() * 2; }
    return;
  }
  idle();

  function idle() {
    const d = H(hum.x - p.x, hum.z - p.z);
    // 待命的位置在玩家侧面：身后是镜头，正前方是他要走的路、要挖的地
    const { fw, rt, sa, ca, mv } = lane(hum, p), s = rt > 0 ? 1 : -1, bad = d > 14 || d < 6 || fw < -3 || (Math.abs(rt) < 4.5 && fw < 14);
    ai.beh = bad ? (ai.beh || 0) + dt : 0;
    if (ai.beh > (d > 14 || mv ? 0.2 : 1.5)) ai.mvT = 2.5;                 // 玩家站着不动时多等一会儿：说不定他是想把小铲铲起来
    if ((ai.mvT = (ai.mvT || 0) - dt) > 0) { if (go(hum.x + sa * 3 - ca * s * 8.5, hum.z + ca * 3 + sa * s * 8.5, 1.2, hum) < 1.5) ai.mvT = 0; } else aimAt(p, inp, hum.x, hum.z, dt);
    rest(); if (rnd() < 0.0008) say('idle', true);
  }
}

// 真人前面的车道：在开就看车往哪走，站着就看他瞄哪。fw=在他前方多远，rt=偏向哪侧多少
function lane(q, p) {
  const v = H(q.vx, q.vz), mv = v > 2, a = mv ? Math.atan2(q.vx, q.vz) : q.aim, sa = Math.sin(a), ca = Math.cos(a), dx = p.x - q.x, dz = p.z - q.z;
  return { fw: dx * sa + dz * ca, rt: dz * sa - dx * ca, sa, ca, mv, len: mv ? 5 + v * 1.1 : REACH + 3 };
}
// 站着在挖土/抛货（冲着小铲伸斗的不算，那是要铲它）
// 连点时 DIG 一亮一灭，保持半秒，不然小铲跟着一走一停；空斗蓄力是要扔土块，也不躲
function working(w, q) {
  if (w.phase !== 'dig' || (q.tg && q.tg[0] === 'p')) return false;
  if ((q.f & F.DIG) || ((q.f & F.CHARGE) && q.carry.length)) q.wkT = w.time;
  return w.time - (q.wkT ?? -9) < 0.5;
}
// 直线过去会从真人的斗底下穿过：绕他工作区的一个角，返回下一个拐点（盘子里的角不走）
function around(w, p, x, z) {
  for (const q of w.players.values()) {
    if (q.bot || q.away || q.heldBy || !working(w, q)) continue;
    const L = lane(q, p); if (L.mv) continue;
    const T = lane(q, { x, z }), W = LANE_W + 0.3, end = L.len + 0.5, A = [L.fw, L.rt], B = [T.fw, T.rt];
    const hit = (a, b) => { for (let i = 1; i < 12; i++) { const k = i / 12, f = a[0] + (b[0] - a[0]) * k, r = a[1] + (b[1] - a[1]) * k; if (f > -2 && f < end && Math.abs(r) < W) return true; } return false; };
    if ((Math.abs(T.rt) < W && T.fw > -2 && T.fw < end) || w.hubDist(x, z) < DISH_R && T.fw > 0 && Math.abs(T.rt) < DISH_R || !hit(A, B)) continue;             // 目标就在里面：别的规矩管
    let best = null, bc = 1e9;
    for (const c of [[end + 2, W + 1], [end + 2, -W - 1], [-4, W + 1], [-4, -W - 1]]) {
      const X = q.x + L.sa * c[0] - L.ca * c[1], Z = q.z + L.ca * c[0] + L.sa * c[1], d = H(c[0] - A[0], c[1] - A[1]);
      const k = d + H(c[0] - B[0], c[1] - B[1]) + (hit(A, c) ? 40 : 0) + (hit(c, B) ? 15 : 0) + (w.hubDist(X, Z) < DISH_R ? 60 : 0);
      if (k < bc) { bc = k; best = [X, Z]; }
    }
    return best;
  }
  return null;
}
// 站在真人的车道上（或者挖土、抛货的正前方）就横着让开；让到一边再继续干自己的
function yieldTo(w, p, ai, dt) {
  const y = ai.yd; let hit = null;
  for (const q of w.players.values()) {
    if (q.bot || q.away || q.heldBy || q.holds === p.id || Math.abs(q.y - p.y) > 7) continue;
    const L = lane(q, p), on = y && y.id === q.id, W = LANE_W + (on ? 0.9 : 0);
    if (!L.mv && !working(w, q)) continue;
    if (L.fw > -2 && L.fw < L.len + (on ? 2 : 0) && Math.abs(L.rt) < W) { hit = { q, L }; break; }
  }
  if (!hit) { ai.yd = null; return false; }
  const { q, L } = hit, inp = p.inp, t = w.t, px = -L.ca, pz = L.sa;     // (px,pz)：rt 增大的方向
  if (!y || y.id !== q.id) {
    const cost = (s) => { let c = -s * L.rt * 1.2; for (const k of [2.5, 5]) { const x = p.x + px * s * k, z = p.z + pz * s * k; c += Math.max(0, support(t, x, z) - p.y - 0.6) * 1.5 + (w.hubDist(x, z) < DISH_R + 1 ? 4 : 0) + (t.waterDepth(x, z) > 1.2 ? 3 : 0); } return c; };
    ai.yd = { id: q.id, s: cost(1) <= cost(-1) ? 1 : -1, t: 0, x: p.x, z: p.z };
  }
  const Y = ai.yd; Y.t += dt;
  if (Y.t > 0.6) { if (H(p.x - Y.x, p.z - Y.z) < 1.2) { inp.jump = true; if (Y.j) { Y.s = -Y.s; Y.j = 0; } else Y.j = 1; } Y.t = 0; Y.x = p.x; Y.z = p.z; }   // 卡在槽里：先跳，再不行换一边
  inp.mx = px * Y.s; inp.mz = pz * Y.s; p.th = 1; ai.stuck = 0; aimAt(p, inp, q.x, q.z, dt);
  return true;
}
// 再往前走两步就会冲进正在开车的真人的车道
function crossing(w, p, ux, uz) {
  for (const q of w.players.values()) { if (q.bot || q.away || q.heldBy) continue; const L = lane(q, p); if (!L.mv || L.fw < -1 || L.fw > L.len) continue; const n = lane(q, { x: p.x + ux * 2.5, z: p.z + uz * 2.5 }); if (Math.abs(L.rt) >= LANE_W && Math.abs(n.rt) < LANE_W + 0.4 && n.fw > -1) return true; }
  return false;
}
function farRadar(w, hum) { const r = w.radar(hum); return r && H(r[0] - hum.x, r[1] - hum.z) > 13; }
// 给自己找件埋着的货：离真人和他的目标都远一点
function ownFind(w, p, hum) {
  const tier = w.tier(), r = w.radar(hum); let b = null, bd = 48;
  for (const v of w.buried) { if (v.def.tier > tier || H(v.x - hum.x, v.z - hum.z) < 12 || H(v.x - hum.x, v.z - hum.z) > 48 || (r && H(v.x - r[0], v.z - r[1]) < 9)) continue; const d = H(v.x - p.x, v.z - p.z); if (d < bd) { bd = d; b = v; } }
  return b;
}
function nearestHuman(w, p) { let b = null, bd = 1e9; for (const q of w.players.values()) if (!q.bot && !q.away) { const d = H(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = q; } } return b; }
function aimAt(p, inp, x, z, dt) { const a = Math.atan2(x - p.x, z - p.z); inp.aim = p.aim + clamp(angDiff(p.aim, a), -5 * dt, 5 * dt); }
const facing = (p, x, z) => Math.abs(angDiff(p.aim, Math.atan2(x - p.x, z - p.z))) < 0.12;
const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
function solve(x, y, z, T, vmax) {
  const dx = T.x - x, dz = T.z - z, d = H(dx, dz), dy = T.y - y, a = 0.9;
  const den = 2 * Math.cos(a) ** 2 * (d * Math.tan(a) - dy); if (den <= 0) return null;
  const v = Math.sqrt((G_ITEM * d * d) / den), c = (v / vmax - 0.3) / 0.7;
  return { c: clamp(c, 0.17, 9), d: [(dx / d) * Math.cos(a), Math.sin(a), (dz / d) * Math.cos(a)] };
}
function land(it, t) { let { x, y, z, vx, vy, vz } = it; const g = G_ITEM * (it.def.grav || 1); for (let i = 0; i < 40; i++) { vy -= g * 0.08; x += vx * 0.08; y += vy * 0.08; z += vz * 0.08; if (y < support(t, x, z) + 1.6 && vy < 0) break; } return { x, y, z }; }

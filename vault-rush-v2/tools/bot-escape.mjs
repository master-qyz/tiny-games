// 撤离自动试玩：无渲染快进，统计时长 / 逃脱率 / 掉货 / 车况，用来校验难度曲线。
// 用法：node tools/bot-escape.mjs [banks=0,1,2,3,4,5] [tiers=low,high] [stars=lo,hi] [skill=normal|good|casual|lazy|slow|newbie|none] [seeds=3] [first]
// skill：casual 手生的普通玩家：反应慢半拍，偶尔喷氮气、撒钱，终局提示要冲才会冲；lazy 会躲但不用技能；slow / newbie 同 lazy，但看得更近、反应更慢、打方向更不准；none 完全不操作
// first：按“从没成功撤离过”的新存档跑（第 1 关有新手保护）
import { fileURLToPath } from 'node:url';
import { launch } from './drive.mjs';
const [banks = '0,1,2,3,4,5', tiers = 'low,high', stars = 'lo,hi', skill = 'normal', seeds = '3', first = ''] = process.argv.slice(2);

/** 在页面里跑一局，返回统计 */
export async function play({ bank, tier, star, skill, seed, first = false, stopAt = null, stopS = null, stopO = null, resume = false }) {
  const G = globalThis.__vr;
  if (resume) return void (await globalThis.__resume(stopAt, stopS, stopO));
  G.finishEscape = (run) => { G._res = run; };
  const st = G.state; st.reset(); st.d.seen.escape = !first; st.d.stat.success = first ? 0 : 1;
  if (tier === 'high') st.d.up = { engine: 10, armor: 10, tires: 6, nitro: 8, oil: 5, cargo: 10 };
  if (tier === 'mid') st.d.up = { engine: 4, armor: 4, tires: 3, nitro: 3, oil: 2, cargo: 5 };
  st.touch();
  const run = G.fakeRun(bank); run.seed = seed * 7919 + bank * 131; if (star === 'hi') run.stars = 5; else run.stars = run.bank.stars;
  G._res = null; await G.go('escape', { run });
  const c = G.cur, bot = (G.input.bot = { move: { x: 0, y: 0 } });
  let think = 0, seen = 0, goal = 0, throwT = 0, why = '', fin = null, minV = 1e9, cops = 0, copN = 0, copM = 0;
  const noise = () => Math.random() - 0.5, S = { good: { look: 2.3, dt: 0.08, err: 0.15 }, normal: { look: 1.45, dt: 0.24, err: 0.9 }, casual: { look: 1.25, dt: 0.3, err: 1.2 }, lazy: { look: 1.45, dt: 0.24, err: 0.9 }, slow: { look: 1.2, dt: 0.32, err: 1.3 }, newbie: { look: 0.9, dt: 0.4, err: 1.8 } }[skill], passive = skill === 'lazy' || skill === 'slow' || skill === 'newbie';
  const cost = (x) => { // 估计走 x 这条线的代价
    const v = c.van; let k = Math.abs(x - v.x) * 0.16 + Math.abs(x) * 0.05; const w = c.track.half(v.s + v.v);
    if (Math.abs(x) > w - 1.3) k += 6;
    const T = S.look;
    for (const o of c.obs.list) {
      const ds = o.s - v.s; if (ds < -2 || ds > v.v * T + 6) continue;
      const ov = o.hw + 1.25 - Math.abs(o.x - x), near = 1 + 1.6 * (1 - ds / (v.v * T + 7));
      if (o.def.pick) { if (ov > 0) k -= 2.2; } else if (o.kind === 'ramp') { if (Math.abs(o.x - x) < 1.4) k -= 2; else if (ov > 0) k += 3; } else if (ov > 0) k += near * (o.kind === 'cone' ? 0.3 : o.kind === 'spikes' ? 6 : 5);
    }
    for (const w of [...c.traffic.list, ...c.police.list]) if (w.mode === 'wreck' && w.hull) { const ds = w.hull.s - v.s, t = ds / Math.max(3, v.v - w.vs); if (ds > -2 && t < T && w.hull.y0 < 2) { const ov = w.hull.ex + 1.3 - Math.abs(w.hull.x + w.vx * Math.min(t, 0.5) - x); if (ov > 0) k += 4 + 3 * (1 - t / T); } } // 残骸也得躲
    for (const p of c.police.list) if (p.mode === 'parked') { const ds = p.s - v.s; if (ds > -2 && ds < v.v * T + 8 && 2.3 + 1.2 > Math.abs(p.x - x)) k += 9; }
    for (const a of c.traffic.list) {
      if (a.mode === 'wreck' || (a.tail && !a.go)) continue; const rel = v.v - a.v * a.dir, ds = a.s - v.s, t = ds / Math.max(3, rel); if (ds < -a.t.hl || t > T) continue;
      const ax = a.x + a.vx * t * (a.cross ? 1 : 0.4), hw = a.cross ? a.t.hl : a.t.hw; const ov = hw + 1.3 - Math.abs(ax - x); if (ov > 0) k += 6 + 4 * (1 - t / T);
    }
    if (c.heli.on && c.heli.lock > 0.3 && Math.abs(c.heli.sx - x) < 3) k += 2.5;
    return k;
  };
  const tick = (i, t) => {
    if (G._res) return true;
    if ((stopAt && c.t >= stopAt) || (stopS && c.van.s >= stopS) || (stopO && c.over && c.outT >= stopO)) return true;
    const v = c.van; if (!c.over && c.t > 4) { minV = Math.min(minV, v.v); let n = 0; for (const p of c.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && Math.abs(p.s - v.s) < 26) n++; cops += n; copN++; copM = Math.max(copM, n); }
    if (skill === 'none') { bot.move.x = 0; return; }
    if (c.over) return;
    think -= 1 / 30;
    if (think <= 0) {
      think = S.dt * (0.7 + Math.random() * 0.6);
      const w = c.track.half(v.s + 10); let best = 1e9; goal = v.x;
      for (let x = -w + 1; x <= w - 1; x += 0.7) { const k = cost(x) + noise() * S.err; if (k < best) { best = k; goal = x; } }
      const f = c.fin.hud?.(); if (f?.kind === 'train' && f.late && !passive && c.fin.sc - v.s > 12) goal = c.fin.rx;
      if (f?.kind === 'bridge') goal = Math.max(-3, Math.min(3, goal));
      goal += noise() * S.err;
    }
    const o = c.track.at(v.s), cent = (o.k * v.v * v.v * 0.2) / 11;
    bot.move.x = Math.max(-1, Math.min(1, (goal - v.x) * 0.55 - v.vx * 0.05 - cent)); bot.move.y = skill === 'casual' ? 0 : 0.6;
    if (passive) { bot.move.y = 0; return; } // 会躲但不用氮气、不撒钱
    const f = c.fin.hud?.(), near = c.police.near, need = f && (f.kind === 'train' ? f.me > f.other - 0.5 : f.kind === 'bridge' ? f.dist < 90 : f.h < 0.75);
    const clear = cost(v.x) < 2.5;
    if (skill === 'casual') { // 看到终局面板要愣 0.8 秒；平时直道上才想起来喷一下，被围住才撒钱
      seen = f ? seen + 1 / 30 : 0; bot.throw = f ? need && seen > 0.8 : v.nitro > v.nitroMax * 0.9 && clear || (bot.throw && v.nitro > 0.55 * v.nitroMax && clear);
      bot.action = false; throwT -= 1 / 30; if (throwT <= 0 && (near >= 2 || (f?.kind === 'bridge' && !f.ok && f.dist < 200 && v.nitro < 0.4))) { bot.action = true; throwT = f ? 1.4 : 14; }
      return;
    }
    bot.throw = f ? need : (v.nitro > v.nitroMax * 0.6 && clear && c.plan.traffic(v.s) < 0.7) || (bot.throw && v.nitro > 0.25 * v.nitroMax && clear);
    bot.action = false; throwT -= 1 / 30;
    if (throwT <= 0 && (near >= 2 || (f?.kind === 'bridge' && !f.ok && f.dist < 260 && v.nitro < 0.5))) { bot.action = true; throwT = f ? 1.1 : skill === 'good' ? 7 : 9; }
    bot.tool = c.oilLeft > 0 && near >= 2 && Math.random() < 0.02;
  };
  globalThis.__resume = (a, b, o) => { stopAt = a; stopS = b; stopO = o; G.fast(140, tick); };
  G.fast(140, tick);
  const r = G._res || run; why = c.loseKind || '';
  fin = r.jumped ? '飞桥' : r.beatTrain ? '抢道' : c.fin?.over ? '飞火车' : c.fin?.torn ? '撞门' : c.fin?.res || '';
  return { ok: r.escaped, done: !!G._res, T: +c.t.toFixed(1), lost: r.lost / c.gross, near: r.nearCash / c.gross, nm: r.nearMiss, hp: r.escaped ? r.armorLeft : 0, why, fin, kills: c.count.kills ?? 0, hits: c.count.hits, throws: c.count.throws, rams: c.rams || 0, minV: +minV.toFixed(0), cops: cops / Math.max(1, copN), copM, s: +(c.endS || 0) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
const t0 = Date.now(), g = await launch({ params: 'debug&fresh&q=low&noloop&norender&mode=hub', w: 320, h: 200 });
const rows = [];
try {
  for (const b of banks.split(',')) for (const tier of tiers.split(',')) for (const star of stars.split(',')) {
    const R = [];
    for (let s = 1; s <= +seeds; s++) { if (Date.now() - t0 > (+process.env.LIMIT || 52) * 1000) break; R.push(await g.page.evaluate(play, { bank: +b, tier, star, skill, seed: s, first: first === 'first' })); }
    if (!R.length) continue;
    const avg = (k) => R.reduce((a, r) => a + r[k], 0) / R.length, okR = R.filter((r) => r.ok);
    rows.push({ 关卡: +b + 1, 车: tier, 星: star, 局: R.length, 逃脱: okR.length, 时长: R.map((r) => r.T.toFixed(0)).join('/'), 掉货: R.map((r) => (r.lost * 100).toFixed(0)).join('/') + '%', 车况: R.map((r) => (r.hp * 100).toFixed(0)).join('/'), 擦车: avg('nm').toFixed(1), 奖金: (avg('near') * 100).toFixed(0) + '%', 翻车: avg('kills').toFixed(1), 受撞: avg('hits').toFixed(1), 侧撞预警: avg('rams').toFixed(1), 近身警车: avg('cops').toFixed(1) + '~' + avg('copM').toFixed(0), 撒钱: avg('throws').toFixed(1), 终局: R.map((r) => r.why || r.fin).join('/'), 未完: R.filter((r) => !r.done).length });
  }
} catch (e) { console.log('异常', e.message.slice(0, 900)); }
for (const r of rows) console.log(Object.entries(r).map(([k, v]) => `${k} ${v}`).join('  '));
if (g.errors.length) console.log('报错', g.errors);
await g.close();
}

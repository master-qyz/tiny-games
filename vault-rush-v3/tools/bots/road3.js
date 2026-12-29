// 第三幕和两单小活的司机。拖着东西跑的：第三幕（拖金猫）和借平板拖车。选线、躲车还是 bots/road.js 那一套，这里只加拖东西才有的几样。
//   road 里另给开法：good normal casual slow … 同 road.js；left 手慢、看得近，总想往自己这半边的左边靠，右边让出一条道，会摇铃铛，不喷氮气不放礼花（F 8.3 的那一位）；mute 会开车，不摇铃铛也不放礼花；none 双手离开方向盘
// 页面里还挂着 __road3：enter(o) 直接进这一段，drive(o) 开完一趟报数，many(哪一段, 几趟, 几级车, 失手几次, 开法)。剧本和调数都走它。
import { register } from './core.js';
import './road.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v)), mod = (S, id) => S.mods?.list.find((m) => m.id === id);
register('road3', {
  order: -1, when: (S) => !!(S.van && S.track && (S.run?.plan.act === 3 || S.run?.plan.mini === 'mini1')),
  react(S, m, dt, body) {
    const way = body.o.road || body.o.skill, v = S.van, P = mod(S, 'big/catpaw'); m.bell = (m.bell ?? 3) - dt; m.pop = (m.pop ?? 8) - dt; let b;
    { const w = way === 'mute' ? 'normal' : way === 'left' ? 'slow' : way, o = body.o; body.o = { ...o, road: w }; m.sub ||= {}; b = globalThis.__bots.drivers.get('road').react(S, m.sub, dt, body); body.o = o; b.action = b.tool = false; if (way === 'left' && !S.over) b.move.x = lim(b.move.x + (1.2 - v.x) * .1, -1, 1); } // 撒钱键换成了铃铛
    if (!P || S.over || way === 'none' || way === 'mute') return b;
    if (P.cd <= 0 && m.bell <= 0 && S.police.list.some((p) => p.mode !== 'wreck' && p.mode !== 'parked' && Math.abs(p.s - P.Z.s) < 34)) { b.action = true; m.bell = way === 'good' ? .4 : way === 'left' ? 1 : 2.2; }
    if (way !== 'left' && P.pops > 0 && m.pop <= 0 && S.police.near >= 2) { b.tool = true; m.pop = 5; } return b;
  },
});

// 小活二 踩点：去下一个金圈，有巡逻靠近就站住擦地，走远了再动；四张齐了回车上。o.casing = { need:2 } 只拍两张就走；{ deaf:true } 从不停下（一定会露馅）
const B = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }), hyp = Math.hypot;
/** 穿着滑轮鞋松手还要溜好几米，溜着不算擦地：反着推一把站住 */
const stop = (S, b) => { const P = S.player, v = P.glide ? hyp(P.vx, P.vz) : 0; if (v > .05) { const m = Math.min(1, v * .4) / v; b.move.x = -P.vx * m; b.move.y = P.vz * m; } return b; };
register('casing', {
  order: 45, home: true, when: (S) => S.run?.plan?.mini === 'mini2' && !!mod(S, 'finale/scout'),
  tasks(S, mem) {
    const A = mod(S, 'finale/scout'); return [{ id: 'casing', score: 1, play: (S2, dt, body) => {
      const b = B(), p = S2.player.pos, o = body.o.casing || {}, out = S2.alarm || !A.left.length || (o.need && A.fresh.length >= o.need), s = out ? null : A.spots.find((q) => q.id === A.left[0]);
      const risk = !o.deaf && !S2.alarm && (S2.guards.list.some((g) => { if (g.state !== 'patrol') return false; const dx = p.x - g.x, dz = p.z - g.z, d = hyp(dx, dz), a = Math.atan2(dx, dz) - g.yaw; return d < 8.5 && (d < 2 || Math.cos(a) > .45) && S2.grid.los(g.x, g.z, p.x, p.z, .02, { h: 1.2 }); }) || S2.haz.cams.some((c) => c.sees)); mem.hush = risk ? .5 : Math.max(0, (mem.hush || 0) - dt); if (mem.hush > 0) return stop(S2, b);
      if (s) { if (hyp(s.x - p.x, s.z - p.z) > .8) body.go(b, s.x, s.z, { near: .3 }); else b.action = true; return b; }
      const d = S2.grid.van.door; if (hyp(d.x - p.x, d.z - p.z) > .7) body.go(b, d.x, d.z, { near: .3 }); else b.action = true; return b;
    } }];
  },
});

/** 换上第七章的存档，进这一段。o：{ what:'act3'|'mini1', seed, up 几级车（0 = 一级没买，不给 = 到第七章该有的）, fails, minis } */
async function enter({ what = 'act3', seed = 1, up = null, fails = 0, minis = 0, set = {} }) {
  const G = globalThis.__vr, { GEAR } = await import('/src/data/gear.js'), { late } = await import('/tools/pages/zero.js'), { fairGear } = await import('/src/game/eco.js'); G.finishEscape = (r) => { G._res = r; }; G._res = null; G.state.reset(); const d = late(G.state.d); d.seen.escape = 1;
  Object.assign(d.story.finale, { act: what === 'act3' ? 3 : 0, fails: [0, 0, fails], minis: ['mini1', 'mini2', 'mini3'].slice(0, minis) }); const gear = up === null ? fairGear(7) : Object.fromEntries(Object.keys(GEAR).map((k) => [k, Math.min(up, GEAR[k].max)])); G.state.touch();
  const run = G.fakeRun('zero', { seed: seed * 7919 + 13, gear, load: 0, plan: what === 'act3' ? { act: 3 } : { mini: 'mini1' } }); Object.assign(run, set); await G.go('escape', { run }); if (G.name !== 'escape' || !G.cur.van) throw new Error('没进撤离关：' + G.name); return run;
}
/** 开完一趟 */
async function drive({ skill = 'normal', max = 200, each = null, ...o }) {
  await enter(o); const G = globalThis.__vr, E = G.cur, P = mod(E, 'big/catpaw') || mod(E, 'big/borrow'), top = E.van.maxHp, W = {}; let far = 0, swing = 0, gate = 0, inz = 0; E.mods.on?.wreck?.push?.({ wreck: (p, why) => { W[why || '炸了'] = (W[why || '炸了'] || 0) + 1; } });
  const r = globalThis.__bots.run({ skill: 'normal', road: skill, seed: (o.seed || 1) * 13 + 7, max, only: ['road3'], each: (S, t) => { const T = P.tow; swing = Math.max(swing, Math.abs(T.swing)); if (S.t > 2 && !S.over && Math.abs(T.x) > S.track.half(T.s) + 1.6) far++; if (S.fin.on && !gate) gate = S.t; if (P.call && P._in?.(P.call)) inz++; each?.(S, t); return !!G._res; } });
  return { ok: !!E.run.escaped, T: +E.t.toFixed(1), len: E.plan.total, s: Math.round(E.van.s), hp: +(Math.max(0, E.van.hp) / top).toFixed(2), why: E.loseKind || '', paw: P.n || 0, calls: P.calls || 0, whips: P.whips || 0, rubs: P.tow.rubs, kills: E.police.kills, W, swing: Math.round(swing * 573) / 10, far, heat: +E.heat.toFixed(2), hits: E.count.hits, err: r.errors.slice(0, 2).map((e) => String(e?.stack || e).slice(0, 300)) };
}
async function many(what, n = 3, up = null, fails = 0, skill = 'normal') { const R = []; for (let s = 1; s <= n; s++) R.push(await drive({ what, seed: s, up: up < 0 ? null : up, fails, skill })); return R; }
/** 踩点一趟。shots 上回拍到过的；其余同 enter */
async function casing({ seed = 1, up = 0, shots = [], skill = 'normal', kit = [], max = 260, each = null, ...o } = {}) {
  const G = globalThis.__vr, { GEAR } = await import('/src/data/gear.js'), { late } = await import('/tools/pages/zero.js'); G.finishHeist = (r) => { G._res = r; }; G._res = null; G.state.reset(); const d = late(G.state.d); d.seen.heist = 1; d.story.finale.shots = [...shots]; G.state.touch();
  const run = G.fakeRun('zero', { seed: seed * 7919 + 13, gear: up < 0 ? null : Object.fromEntries(Object.keys(GEAR).map((k) => [k, Math.min(up, GEAR[k].max)])), load: 0, kit, plan: { mini: 'mini2' } }); await G.go('heist', { run }); const S = G.cur; let ring = 0;
  const r = globalThis.__bots.run({ skill, seed: seed * 13 + 7, max, only: ['casing'], casing: o, each: (S2, t) => { if (S2.alarm && !ring) ring = +S2.t.toFixed(1); each?.(S2, t); return !!G._res; } }), A = mod(S, 'finale/scout');
  return { ok: run.miniOk, how: run.how, busted: !!run.busted, T: +S.t.toFixed(1), left: Math.round(S.time), shots: run.tally?.shots, todo: run.tally?.todo, ring, by: run.alarmBy || '', n: A?.n, grabs: run.grabs, err: r.errors.slice(0, 2).map((e) => String(e?.stack || e).slice(0, 300)) };
}
globalThis.__road3 = { casing, enter, drive, many, mod: (id) => mod(globalThis.__vr.cur, id) };

// 拖着东西跑的司机：第三幕（拖金猫）和借平板拖车。选线、躲车还是 bots/road.js 那一套，这里只加拖东西才有的几样。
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

/** 换上第七章的存档，进这一段。o：{ what:'act3'|'mini1', seed, up 几级车（0 = 一级没买，不给 = 到第七章该有的）, fails, minis } */
async function enter({ what = 'act3', seed = 1, up = null, fails = 0, minis = 0, set = {} }) {
  const G = globalThis.__vr, { GEAR } = await import('/src/data/gear.js'), { late } = await import('/tools/pages/zero.js'), { fairGear } = await import('/src/game/eco.js'); G.finishEscape = (r) => { G._res = r; }; G._res = null; G.state.reset(); const d = late(G.state.d); d.seen.escape = 1;
  Object.assign(d.story.finale, { act: what === 'act3' ? 3 : 0, fails: [0, 0, fails], minis: ['mini1', 'mini2', 'mini3'].slice(0, minis) }); const gear = up === null ? fairGear(7) : Object.fromEntries(Object.keys(GEAR).map((k) => [k, Math.min(up, GEAR[k].max)])); G.state.touch();
  const run = G.fakeRun('zero', { seed: seed * 7919 + 13, gear, load: 0, plan: what === 'act3' ? { act: 3 } : { mini: 'mini1' } }); Object.assign(run, set); await G.go('escape', { run }); if (G.name !== 'escape' || !G.cur.van) throw new Error('没进撤离关：' + G.name); return run;
}
/** 开完一趟 */
async function drive({ skill = 'normal', max = 200, each = null, ...o }) {
  await enter(o); const G = globalThis.__vr, E = G.cur, P = mod(E, 'big/catpaw') || mod(E, 'big/borrow'), top = E.van.maxHp, W = {}, spy = {}; let far = 0, swing = 0, gate = 0, inz = 0; E.mods.on?.wreck?.push?.({ wreck: (p, why) => { W[why || '炸了'] = (W[why || '炸了'] || 0) + 1; } });
  const r = globalThis.__bots.run({ skill: 'normal', road: skill, seed: (o.seed || 1) * 13 + 7, max, only: ['road3'], each: (S, t) => { const T = P.tow; swing = Math.max(swing, Math.abs(T.swing)); if (!S.over && Math.abs(T.x) > S.track.half(T.s) + 1.6) far++; if (S.fin.on && !gate) gate = S.t; if (P.call && P._in?.(P.call)) inz++; each?.(S, t); return !!G._res; } });
  void spy; return { ok: !!E.run.escaped, T: +E.t.toFixed(1), len: E.plan.total, s: Math.round(E.van.s), hp: +(Math.max(0, E.van.hp) / top).toFixed(2), why: E.loseKind || '', paw: P.n || 0, calls: P.calls || 0, whips: P.whips || 0, rubs: P.tow.rubs, kills: E.police.kills, W, swing: Math.round(swing * 573) / 10, far, heat: +E.heat.toFixed(2), hits: E.count.hits, err: r.errors.slice(0, 2).map((e) => String(e?.stack || e).slice(0, 300)) };
}
async function many(what, n = 3, up = null, fails = 0, skill = 'normal') { const R = []; for (let s = 1; s <= n; s++) R.push(await drive({ what, seed: s, up: up < 0 ? null : up, fails, skill })); return R; }
globalThis.__road3 = { enter, drive, many, mod: (id) => mod(globalThis.__vr.cur, id) };

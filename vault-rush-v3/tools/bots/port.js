// 港口司机：看舱单上的线索，敲听着最有用的箱子，推出值钱的那几只，去操作台吊。只用人看得见的东西：线索、货名、敲出来的几道杠、闪电的光；不偷看箱子里是什么。
// 玩法从 run({ port:{ … } }) 里拿：
//   knocks 最多敲几只（默认 6）　lifts 吊几次（默认 3）　clues 假 = 不看线索　pick [号码…] 不推，照着这几个号码吊　rush 真 = 看见闪电也不停手
import { CARGO } from '/src/data/special.js';
import { CRANE } from '/src/data/tune.js';
import { solve } from '/src/game/portPuzzle.js';
const cfg = (body) => ({ knocks: 6, lifts: 3, clues: true, pick: null, rush: false, ...body.o.port });
const plug = (S) => S.mods.list.find((m) => m.id === 'place/port'), worth = (id) => CARGO[id].v, sum = (l, f) => l.reduce((n, q) => n + f(q), 0);

/** 眼下还说得通的摆法，和每只箱子平均值多少、有几成把握是最值钱的三只之一 */
export function think(S, o) {
  const A = S.api.port, known = {}; for (const b of A.boxes) if (b.known) known[b.no] = b.known; const all = solve(A.list, o.clues ? A.clues : [], known), top = [...A.list].sort((a, b) => worth(b) - worth(a)).slice(0, 3), shut = A.boxes.filter((b) => b.st === 'yard');
  return { all, top, boxes: shut.map((b) => ({ no: b.no, x: b.x, z: b.z, known: b.known, v: sum(all, (at) => worth(at[b.no - 1])) / Math.max(1, all.length), sure: sum(all, (at) => +top.includes(at[b.no - 1])) / Math.max(1, all.length), kinds: new Set(all.map((at) => CARGO[at[b.no - 1]].w)).size })) };
}
/** 敲 no 号能分出多少种情况：敲完平均还剩几种摆法 */
const after = (all, no) => { const n = {}; for (const at of all) { const w = CARGO[at[no - 1]].w; n[w] = (n[w] || 0) + 1; } return sum(Object.values(n), (k) => k * k) / Math.max(1, all.length); };

globalThis.__bots.register('port', {
  order: 5, when: (S) => !!S.api?.port,
  /** 刚按下就看见闪电：松手等雷过去 */
  react(S, mem, dt, body) { const o = cfg(body), M = plug(S); if (o.rush || S.run.kit.has.steth || !S.api.port.thunder || S.interact.active?.kind !== 'cbox') return null; mem.ducked = (mem.ducked || 0) + 1; return M ? { move: { x: 0, y: 0 } } : null; },
  tasks(S, mem, body) {
    const o = cfg(body), A = S.api.port, M = plug(S), K = M.crane, P = S.player, out = []; if (P.held) return out; const used = CRANE.lifts - K.left; mem.log ??= [];
    const desk = (no, score) => out.push({ id: 'lift' + no, score, play: (s, dt, b2) => lift(s, dt, b2, mem, no) }); if (K.on) { const no = mem.no || A.boxes.find((b) => b.st === 'yard')?.no; if (no) desk(no, 1e7); return out; }
    if (o.pick) { const no = o.pick[used]; if (no && used < o.lifts && !K.busy) desk(no, 1e5); return out; }
    const T = think(S, o), can = used < o.lifts && !K.busy, sure = T.boxes.filter((b) => b.sure > 0.999).sort((a, b) => b.v - a.v)[0], more = M.knocks < o.knocks, soft = T.boxes.filter((b) => !b.known && b.kinds > 1).sort((a, b) => after(T.all, a.no) - after(T.all, b.no) || body.dist(a.x, a.z + 1.8) - body.dist(b.x, b.z + 1.8))[0]; mem.T = T;
    if (can && sure) desk(sure.no, 2e5); if (more && soft && used < o.lifts) out.push({ id: 'knock' + soft.no, score: 1e5, play: (s, dt, b2) => knock(s, dt, b2, mem, soft) }); if (can && !(more && soft)) { const b = [...T.boxes].sort((x, y) => y.v - x.v)[0]; if (b) desk(b.no, 5e4); } return out;
  },
});
const idle = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false });

/** 走到箱子边上按住，听出来为止；天上一闪就松手 */
function knock(S, dt, body, mem, q) {
  const b = idle(), M = plug(S), c = M.list[q.no - 1], P = S.player.pos, at = (mem.at && mem.for === q.no ? mem.at : null) || [[0, 1.75], [0, -1.75], [-3.0, 0], [3.0, 0], [1.4, 1.75], [-1.4, 1.75]].map(([x, z]) => ({ x: c.x + x, z: c.z + z })).filter((p) => isFinite(body.dist(p.x, p.z))).sort((a, d) => body.dist(a.x, a.z) - body.dist(d.x, d.z))[0]; if (!at) { body.drop('knock' + q.no); return b; }
  if (mem.for !== q.no) { mem.for = q.no; mem.at = at; mem.rest = 0; } if (S.interact.active?.crate !== c && S.interact.target?.crate !== c && M.gap(c, P.x, P.z) > 0.9) { body.go(b, at.x, at.z, { near: 0.2 }); return b; } body.mark.t = body.t;
  mem.rest += dt; if (mem.rest < body.k.react) return b; if (M.storm.lit && !cfg(body).rush && !S.run.kit.has.steth) return b; b.action = true; return b;
}
/** 去操作台，把光标拨到要的号码上，按下去 */
function lift(S, dt, body, mem, no) {
  const b = idle(), M = plug(S), K = M.crane, P = S.player.pos; mem.no = no; if (K.busy) return b; mem.tick = (mem.tick || 0) + dt; if (!K.on) { const at = { x: M.desk.x, z: M.desk.z + 1.35 }; if (Math.hypot(P.x - at.x, P.z - at.z) > 0.6) { body.go(b, at.x, at.z, { near: 0.2 }); return b; } body.mark.t = body.t; body.beat(b, 'action'); mem.tick = 0; return b; }
  body.mark.t = body.t; if (mem.tick < 0.5) return b; const to = no - 1, d = [(to % 3) - (K.sel % 3), ((to / 3) | 0) - ((K.sel / 3) | 0)]; if (K.sel === to) { b.action = mem.tick % 0.4 < 0.2; return b; } const beat = mem.tick % 0.5 < 0.18; if (beat) b.move = d[1] && (!d[0] || (mem.tick | 0) % 2) ? { x: 0, y: -Math.sign(d[1]) } : { x: Math.sign(d[0] || 1), y: 0 }; return b;
}

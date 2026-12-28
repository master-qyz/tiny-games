// 少而精（放大镜、小跑车，再带听诊器少撬一道、软垫走路不出声）：只拿单格最贵的：三处真货、画、展柜、保管箱、金条；钞票钱袋不碰；副驾驶坐车神，一个搬货的伙计都不带，免得往车上堆便宜货。名画卷起来背着，一趟多带两幅。
import { combo } from './lib.mjs';

combo('few', {
  kit: { items: ['loupe', 'roadster', 'steth', 'paws'], crew: [], seat: 'driver' },
  pilot: (S, b, m, dt) => {
    const P = S.player, bot = globalThis.__bot, F = S.mods.list.find((q) => q.id === 'sign/few'), U = S.mods.list.find((q) => q.id === 'kit/loupe'); if (bot && !m.on) { m.on = 1; bot.o.take = 14; } if (P.grab) return;
    if (bot) bot.o.skip = ['cash', 'coin', 'pallet', 'statue', ...(S.van.pieces + P.bag.length + 9 <= 24 ? [] : ['gold'])]; // 金条一垛就占九件：件数还有富余才去垛
    if (bot) { const j = bot.job, at = j?.kind === 'lock' && Math.hypot(j.x - P.pos.x, j.z - P.pos.z) < 0.5 && S.interact.cur?.kind !== 'door'; m.hold = at || bot.holding ? (m.hold || 0) + dt : 0; if (at && m.hold > 0.3) { b.move.x = j.o.nx * 0.25; b.move.y = -j.o.nz * 0.25; } if (m.hold > 3 && j) { bot.avoid.set(j.o, S.t + 25); bot.job = null; m.hold = 0; } } // 站在门口提示却给了旁边的货：转身对着门；三秒还不行、或者被激光堵住，换一样拿
    const R = S.api.rooms, shut = U && S.run.drills > 0 && !S.alarm && U.spots.map((q) => !q.got && S.areas.rooms.find((r) => r.id === q.room)).find((r) => r?.locked && !R.drilling.includes(r.id)); // 真货关在锁着的房里：先去架钻头
    if (bot && shut && !P.held && !P.bag.length && bot.job?.kind !== 'lock' && !(bot.avoid.get(shut.doors[0]) > S.t)) { const f = S.grid.distField(P.pos.x, P.pos.z), d = shut.doors.slice().sort((x, y) => S.grid.dist(f, x.x - x.nx * 0.85, x.z - x.nz * 0.85) - S.grid.dist(f, y.x - y.nx * 0.85, y.z - y.nz * 0.85))[0]; bot.job = { kind: 'lock', o: d, x: d.x - d.nx * 0.85, z: d.z - d.nz * 0.85 }; bot.jt = 0; return; }
    if (bot && U && bot.job?.kind !== 'lock' && !P.held && !P.bag.length && !S.alarm && (m.look = (m.look || 0) - dt) <= 0) { m.look = 1; const s = U.spots.find((q) => !q.got && q.live() && ['art', 'case', 'box', 'safe', 'gold'].includes(q.kind) && !S.areas.rooms.find((r) => r.id === q.room)?.locked); if (s) { const o = s.own, k = { art: 'painting', case: 'jewel', box: 'box', safe: 'box', gold: 'gold' }[s.kind]; if (bot.job?.o !== o && !(bot.avoid.get(o) > S.t)) { const f = S.grid.distField(P.pos.x, P.pos.z), d = { art: 0.2, box: 0.6, safe: 0.6, gold: 0.75, case: 0.98 }[s.kind], l = s.kind === 'case' ? [[0, -d], [0, d], [d, 0], [-d, 0]].map(([x, z]) => [o.x + x, o.z + z]) : [[o.x + Math.sin(o.yaw) * d, o.z + Math.cos(o.yaw) * d]], q = l.sort((x, y) => S.grid.dist(f, ...x) - S.grid.dist(f, ...y))[0]; if (isFinite(S.grid.dist(f, ...q))) { bot.job = { kind: k, o, x: q[0], z: q[1] }; bot.jt = 0; } } } }
    if (F?.can && P.held?.kind === 'art' && P.held.item.type === 'painting' && !P.held.lift && F._fits() && S.interact.alt === F.t0.alt) { b.throw = true; b.action = false; b.move.x *= 0.3; b.move.y *= 0.3; }
  },
  tally: (S) => ({ 真货: S.run.cargo.filter((c) => c.item.m?.real).length, 件: Math.round(S.van.pieces), 整车加成: S.van.pieces <= 24 ? 1 : 0, 卷画: S.run.rolled || 0, 镇店: S.run.cargo.some((c) => c.trophy) ? 1 : 0, 算上整车: +(S.run.cargo.reduce((a, c) => a + c.value, 0) * (S.van.pieces <= 24 ? 1.1 : 1) / S.run.par).toFixed(2) }),
});

// 第二三次大活、两种突发、打板金圈的画面（写法见 base.js；第一次大活在 big.js）。直接拨插件，不靠机器人，构建出来的包也能量。
/**
 * 大活现场。which：bell 金铃铛（储蓄）· eye 左眼（珠宝行）。upto 走到哪一步：out 东西在舌头上 · set 放在地上，等着塞／挑 · dark 拉了电闸，九只眼睛一闪一闪 · run 抱着跑，后面追着 guards 个保安（最费的一刻）· home 绑上车顶
 */
const big = async ({ which, upto, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const seen = V.state.d.seen, was = seen.heist; seen.heist = 1; await V.debug.start({ place: which === 'bell' ? 'savings' : 'jewel', ch: which === 'bell' ? 3 : 4, gear: 'fair', seed: 11, plan: { big: which, jackOff: true, cuts: false } }); seen.heist = was; V.fast(3); const S = V.cur, B = S.mods.list.find((m) => m.which); if (!B?.spot) return;
  const P = S.player, q = B.spot, safe = () => { P.inv = 9; P.hearts = 99; }, step = (secs, fn = safe) => V.fast(secs, fn), to = (d) => { P.pos.set(q.fx + q.dx * d, 0, q.fz + q.dz * d); P.yaw = Math.atan2(-q.dx, -q.dz); }; to(1.5); step(1); B._open(); to(2.6); if (upto === 'out') { step(1.05); P.ch.root.visible = true; return; }
  for (let i = 0; i < 120 && B.st === 'tongue'; i++) step(1 / 30); step(3); /* 等大字收走 */ if (which === 'eye') to(3); step(0.6); if (upto === 'set') { if (which === 'bell') { const n = B._need(); for (let i = 0; i < Math.ceil(n / 2); i++) P.stow(S.take.make('cash', { kind: 'rack', how: 'shelf' })); B._tap(); step(0.7); } P.ch.root.visible = true; return; }
  if (upto === 'dark') { B._pull(); step(1.1); P.ch.root.visible = true; return; }
  if (which === 'bell') { B.fill = 1; B._lift(); } else { B._pull(); step(0.4); B._take(B.real); } step(0.6); const V0 = S.van.at, g = S.grid, tx = V0.x, tz = V0.rear + 0.6, f = g.distField(tx, tz, 0.5), at = {}, drive = () => { safe(); const o = g.steer(f, P.pos.x, P.pos.z, 0.45, at, { x: tx, z: tz }) ? at : { x: tx, z: tz }, dx = o.x - P.pos.x, dz = o.z - P.pos.z, l = Math.hypot(dx, dz) || 1; V.input.bot = { move: { x: dx / l, y: -dz / l }, run: true, action: false, throw: false, tool: false }; };
  if (upto === 'home') { for (let i = 0; i < 900 && B.phase !== 'home'; i++) { V.fast(1 / 30, drive); if (B.tail() < 2) B.home(); } V.input.bot = null; step(1.2); P.ch.root.visible = true; return; }
  if (which === 'bell') B.bell('loud'); for (let i = 0; i < 40; i++) V.fast(1 / 30, drive); for (let i = 0; i < guards; i++) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw); S.guards.spawn('guard', P.pos.x - s * (1.8 + i * 0.7), P.pos.z - c * (1.8 + i * 0.7)); } V.fast(0.4, drive); V.input.bot = null; P.ch.root.visible = true; // 无敌时间会一闪一闪，别正好停在看不见的那半拍
};
/** 停电：正黑着，场子里还有 guards 个摸黑的巡逻 */
const dark = async ({ place, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, ch: 6, gear: 'fair', night: 'blackout', seed: 5, plan: { cuts: false } }); V.fast(4); const S = V.cur, P = S.player, m = S.mods.list.find((x) => x.id === 'night/blackout'); if (!m) return;
  for (let i = 0; i < guards; i++) S.guards.spawn('guard', P.pos.x + (i - 1.5) * 1.6, P.pos.z - 4 - (i % 2), { state: 'patrol' }); V.fast(200, () => { P.inv = 1; P.hearts = 99; return m.st === 'dark' && m.dark.left < 7; }); V.fast(0.2); P.ch.root.visible = true;
};
/** 夜市：进了占道那一段 deep 米，两边摊子灯笼全在，后头跟着警车 */
const market = async ({ place, deep }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const run = V.fakeRun(place, { ch: 5, gear: 'fair', seed: 7, tier: 2, night: 'market' }); await V.go('escape', { run }); const E = V.cur, m = E.mods.list.find((x) => x.id === 'night/market'); if (!m?.zone) return;
  V.fast(60, () => { const v = E.van, o = E.track.at(v.s); v.hp = v.maxHp; v.inv = 1; V.input.bot = { move: { x: Math.max(-1, Math.min(1, -v.x * 0.3 - (o.k * v.v * v.v * 0.2) / 11)), y: 0 } }; return v.s > m.zone.s0 + deep; }); V.input.bot = null;
};
/** 打板：扛着钱袋按住抛，墙上金圈亮着、弹回车厢那条虚线画出来 */
const bank = async ({ place }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const has = V.state.d.skill.has; V.state.d.skill.has = ['bank']; await V.debug.start({ place, ch: 4, gear: 'fair', seed: 5, plan: { cuts: false } }); V.state.d.skill.has = has; V.fast(4); const S = V.cur, P = S.player, m = S.mods.list.find((x) => x.id === 'skill/bank'), va = S.van.at, F = S.grid.distField(va.x, va.rear + 0.6, 0.42); if (!m) return;
  const seen = (x, z) => [0.6, 1.2, 1.8, 2.4].every((d) => !S.grid.near(x, z + d).some((q) => q.on && q.h > 1.2 && x > q.x0 - 0.3 && x < q.x1 + 0.3 && z + d > q.z0 && z + d < q.z1)); // 镜头在南边往下看：身后没有高墙挡着才看得见
  for (const strict of [true, false]) for (let z = va.rear + 2; z < va.rear + 9; z += 1) for (let x = va.x - 7; x <= va.x + 7; x += 1.5) {
    if (S.grid.floorAt(x, z) === ' ' || S.areas?.at(x, z) || !(S.grid.dist(F, x, z) < 14) || S.grid.resolve({ x, y: 0, z }, 0.45)) continue; let s = null; for (let k = 0; k < 16 && !s; k++) s = m.solve(x, z, (k / 16) * 6.283, S.run.stats.throwRange); if (!s || (strict && !(seen(x, z) && seen(s.from.x, s.from.z)))) continue; const yaw = Math.atan2(s.x - x, s.z - z);
    const l = S.items.drop(S.take.make('coin', { kind: 'sack', how: 'floor' }), x, 0, z, 0, 0, 0, { rest: true }); S.carry._liftSack(l); P.pos.set(x, 0, z); P.vx = P.vz = 0; V.fast(0.4); P.yaw = P.aimYaw = yaw; V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: true, tool: false }; V.fast(3, () => { P.inv = 1; P.aimYaw = yaw; return !!m.got; }); if (m.got) { for (let i = 0; i < 40; i++) S.cam.update(1 / 30); V.step(1 / 60); V.step(1 / 60); V.input.bot = null; P.ch.root.visible = true; return; } V.input.bot = null; P.held = null;
  }
};
export default [
  ...['bell', 'eye'].flatMap((which) => [['out', 'bank'], ['set', 'bank'], ...(which === 'eye' ? [['dark', 'peak']] : []), ['run', 'peak', 4], ['home', 'bank']].map(([upto, kind, guards]) => ({ id: `bigs.${which}.${upto}`, kind, ref: upto === 'run', run: big, arg: { which, upto, guards } }))),
  { id: 'bigs.dark.savings', kind: 'bank', run: dark, arg: { place: 'savings' } }, { id: 'bigs.dark.central', kind: 'peak', ref: true, run: dark, arg: { place: 'central', guards: 4 } },
  { id: 'bigs.market.savings', kind: 'escape', ref: true, run: market, arg: { place: 'savings', deep: 60 } }, { id: 'bigs.market.central', kind: 'escape', run: market, arg: { place: 'central', deep: 60 } },
  { id: 'bigs.board', kind: 'bank', run: bank, arg: { place: 'savings' } },
];

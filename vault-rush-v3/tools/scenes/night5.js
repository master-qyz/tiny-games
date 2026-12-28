// 第五批：运钞车、喷淋、修路、站上推车、连开的画面（写法见 base.js）。直接拨插件，不靠机器人，构建出来的包也能量。
/** 运钞车。upto：come 正倒进来 · here 后门开着、趁他们扭头扫钱 · seen 被看见，两个一起追（最费的一刻） */
const truck = async ({ place, upto, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, ch: 6, gear: 'fair', night: 'armored', seed: 11, plan: { cuts: false } }); V.fast(3); const S = V.cur, P = S.player, m = S.mods.list.find((x) => x.id === 'night/armored'), safe = () => { P.inv = 9; P.hearts = 99; }; if (!m?.bay) return; S._said = 1;
  const put = (dz) => { P.pos.set(m.bay.x, 0, m.tail + dz); P.vx = P.vz = 0; P.yaw = Math.PI; }; put(2.6); S.time = S.run.time * 0.6 - 0.05; if (upto === 'come') { V.fast(8, () => { safe(); return m.st === 'come' && m.t > 1; }); P.ch.root.visible = true; return; }
  V.fast(9, () => { safe(); return m.st === 'here'; }); V.fast(4, safe); put(0.8); V.fast(12, () => { safe(); put(0.8); return m.men.every((g) => g.eye); }); V.fast(4, () => { safe(); put(0.8); return m.men.every((g) => !g.eye); }); V.fast(0.5, () => { safe(); put(0.8); });
  V.input.bot = { move: { x: 0, y: 0 }, run: false, action: true, throw: false, tool: false }; P.inv = 0; if (upto === 'here') { V.fast(0.7); V.input.bot = null; P.ch.root.visible = true; return; }
  V.fast(6, () => { P.inv = 0; return m.n.seen > 0; }); V.input.bot = { move: { x: -0.3, y: -1 }, run: true, action: false, throw: false, tool: false }; for (let i = 0; i < guards; i++) S.guards.spawn('guard', P.pos.x + (i - 1) * 1.4, P.pos.z - 3); V.fast(0.7, safe); V.input.bot = null; P.ch.root.visible = true;
};
/** 喷淋：正喷着，身边 guards 个保安 */
const rain = async ({ place, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, ch: 6, gear: 'fair', night: 'sprinkler', seed: 5, plan: { cuts: false } }); V.fast(4); const S = V.cur, P = S.player, m = S.mods.list.find((x) => x.id === 'night/sprinkler'); if (!m) return; S._said = 1;
  const L = S.level.shelves.find((q) => q.type === 'cash'); if (L) P.pos.set(L.x + Math.sin(L.yaw || 0) * 1.6, 0, L.z + Math.cos(L.yaw || 0) * 1.6); S.time = S.run.time * 0.45 - 0.05; for (let i = 0; i < guards; i++) S.guards.spawn('guard', P.pos.x + (i - 1.5) * 1.5, P.pos.z + 3 + (i % 2), { state: 'patrol' }); V.fast(12, () => { P.inv = 9; P.hearts = 99; return m.st === 'on' && m.left < 17; }); P.ch.root.visible = true;
};
/** 修路：快到第一个土坡 · near 走在没挖的那边，坑就在旁边 · fly 正飞在坑上头 */
const pit = async ({ place, fly = false, near = false }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const run = V.fakeRun(place, { ch: 6, gear: 'fair', seed: 7, tier: 2, night: 'roadwork' }); await V.go('escape', { run }); const E = V.cur, m = E.mods.list.find((x) => x.id === 'night/roadwork'), v = E.van; if (!m?.zone) return; const p = m.pits[0];
  V.fast(60, () => { const o = E.track.at(v.s), x = near ? -p.sd * E.track.half(v.s) * 0.35 : v.s > p.ramp - 80 ? p.x * (fly ? 1 : 0.3) : 0; v.hp = v.maxHp; v.inv = 1; V.input.bot = { move: { x: Math.max(-1, Math.min(1, (x - v.x) * 0.5 - v.vx * 0.05 - (o.k * v.v * v.v * 0.2) / 11)), y: 0.4 } }; return fly ? v.air && v.airT > 0.2 : near ? v.s > p.s0 - 7 : v.s > p.ramp - 34; }); V.input.bot = null;
};
export default [
  { id: 'night5.truck.come', kind: 'bank', run: truck, arg: { place: 'savings', upto: 'come' } }, { id: 'night5.truck.here', kind: 'bank', ref: true, run: truck, arg: { place: 'savings', upto: 'here' } }, { id: 'night5.truck.seen', kind: 'peak', run: truck, arg: { place: 'reserve', upto: 'seen', guards: 3 } },
  { id: 'night5.rain.central', kind: 'bank', ref: true, run: rain, arg: { place: 'central' } }, { id: 'night5.rain.reserve', kind: 'peak', run: rain, arg: { place: 'reserve', guards: 4 } },
  { id: 'night5.pit.savings', kind: 'escape', ref: true, run: pit, arg: { place: 'savings' } }, { id: 'night5.pit.near', kind: 'escape', run: pit, arg: { place: 'savings', near: true } }, { id: 'night5.pit.fly', kind: 'escape', run: pit, arg: { place: 'reserve', fly: true } },
];

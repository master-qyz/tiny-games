// 探图最糟的几个画面：盖板全盖着、门口两种提示一起亮（hints）；盖板翻到一半、家具和货正往上长（pop）；铃响后门板踢上、保安在外面撞（kick）。
// 和 scenes/heist.js 的 bank.*.peak 比，多出来的就是探图花的（那边翻完了盖板、撤了提示，只剩门板和落地的挂锁）
const peak = async ({ place, act, must, sec }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 7, gear: 'max', seed: 5, plan: { locks: 2, badOk: 'EWM', must } }); V.fast(4);
  const S = V.cur, P = S.player, put = (x, z) => { P.pos.x = x; P.pos.z = z; P.inv = 9; for (let i = 0; i < 40; i++) S.cam.update(1 / 30); }, rooms = S.areas.rooms.filter((r) => r.lid), out = (d, k) => [d.x - d.nx * k, d.z - d.nz * k], door = (r) => r.doors.find((d) => d.kind !== 'arch') || r.doors[0], safe = () => { P.inv = 9; P.hearts = 99; };
  if (act === 'hints') { const r = rooms.slice().sort((a, b) => b.hints.length - a.hints.length)[0]; put(...out(door(r), 2.6)); V.fast(1, safe); return; } // 提示最多的那扇门外
  if (act === 'pop') { const r = rooms.filter((q) => !q.locked).sort((a, b) => b.h.length - a.h.length)[0]; put(...out(door(r), 2.4)); V.fast(0.5, safe); S.api.rooms.reveal(r.id, 'walk'); V.fast(sec, safe); return; } // 货最多的那间，停在第 sec 秒
  S.time = .05; V.fast(12, safe); for (const r of rooms) S.api.rooms.reveal(r.id, 'bell'); V.fast(3, safe); const d = door(rooms.find((q) => door(q).kind !== 'arch')), M = S.mods.list.find((m) => m.kick?.slam); put(d.x + d.nx * 1.2, d.z + d.nz * 1.2); V.fast(.3, safe);
  S.guards.list.forEach((g, i) => { if (i < 3) { [g.x, g.z] = out(d, 1.6 + i * .7); g.state = 'chase'; g.stun = 0; } }); M.kick.slam(M.doors.of(d)); V.fast(1.4, safe);
};
export default [
  { id: 'rooms.savings.hints', kind: 'peak', run: peak, arg: { place: 'savings', act: 'hints', must: 'W' } }, { id: 'rooms.museum.hints', kind: 'peak', run: peak, arg: { place: 'museum', act: 'hints', must: 'M' } },
  { id: 'rooms.central.pop', kind: 'peak', run: peak, arg: { place: 'central', act: 'pop', sec: .5 } }, { id: 'rooms.reserve.pop', kind: 'peak', run: peak, arg: { place: 'reserve', act: 'pop', sec: .5 } }, { id: 'rooms.central.kick', kind: 'peak', run: peak, arg: { place: 'central', act: 'kick' } },
];

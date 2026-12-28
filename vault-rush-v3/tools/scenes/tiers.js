// 六家二、三档规矩最糟的一刻，各配一张同一处、同一拍、没有这条规矩的（.off）：两张一减就是这条规矩花的绘制次数和三角形。
//   clerk 他抱着箱子站在柜台前　shutter 红灯亮着、帘子落到一半　dummy 整面墙的记号加弹出来的拳头　dog 咬着裤腿　fakeart 两幅画都在画面里（带放大镜，灰章也算上）　tiles 踩亮一块
//   duo 两个人两片光都在面前　belt 两条带子加扳手，上面还躺着货　dark 站在手电跟前　domes 镇店货的罩子正落下来、柜子的罩子也在画面里　turns 一道关着、站在它跟前　scale 压在地秤上、指针打进红格
const peak = async ({ place, id, off }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 3, ch: 7, gear: 'max', seed: 5, ...(id === 'fakeart' && { kit: 'loupe' }), plan: { on: off ? [] : [id], locks: 0, beat: null, say: null } }); V.fast(4);
  const S = V.cur, P = S.player, { TIERS } = await import('/src/data/spots.js'), { TIER } = await import('/src/data/tune.js'), G = S.grid, spot = TIERS[place], m = S.mods.list.find((q) => q.id === 'tier/' + id), safe = () => { P.inv = 9; S.time = Math.max(S.time, 60); };
  const put = (x, z, yaw = Math.PI) => { P.pos.set(x, 0, z); P.yaw = yaw; P.vx = P.vz = 0; for (let i = 0; i < 40; i++) S.cam.update(1 / 30); }, open = () => { for (const r of S.areas.rooms) S.api.rooms?.reveal(r.id, 'walk'); };
  if (id === 'clerk') { const [a, b] = spot.clerk.ways[0]; put(G.X((a[0] + b[0]) / 2), G.Z(a[1]) - 2.6, 0); if (m) { m.g.x = P.pos.x; m.g.z = G.Z(a[1]); m.g.see = 0; m.g.blind = 9; } V.fast(0.1, safe); return; }
  if (id === 'shutter') { const k = S.level.shelves.find((s) => s.kind === 'till'); put(k.x, G.Z(6.5) - 1.8, 0); if (m) { S.time = S.run.quiet0 - TIER.shutter.at + 0.06; V.fast(0.38); } return; }
  const face = (o, k) => { const w = m ? (globalThis.__tierSpot = { x: o.x, z: o.z, yaw: o.yaw }) : globalThis.__tierSpot || o; put(w.x + Math.sin(w.yaw) * k, w.z + Math.cos(w.yaw) * k, w.yaw + Math.PI); }; // 没有规矩的那张站到上一张站过的地方：两张挨着跑，才减得出数
  if (id === 'dummy') { open(); V.fast(3, safe); const b = S.level.boxes.find((q) => (m ? q.fake : !q.safe)) || S.level.boxes[0]; face(b, 1.4); if (m) S.crack.force(b, {}); V.fast(0.3, safe); return; }
  if (id === 'dog') { const [x, z] = spot.dog.at[0]; put(G.X(x) + 1.2, G.Z(z), -Math.PI / 2); if (m) { m._wake(); m._bite(m.g); V.fast(0.4); } return; }
  if (id === 'fakeart') { open(); V.fast(3, safe); const a = S.level.arts.find((q) => q.fake) || S.level.arts[0]; face(a, 1.6); V.fast(0.2, safe); return; }
  if (id === 'duo') { for (const g of S.guards.list) if (m && (g === m.lead || g === m.mate)) g.blind = 9; put(G.X(12), G.Z(9) - 1.6, 0); if (m) { const { lead: a, mate: b } = m; a.x = G.X(12) + 0.75; b.x = a.x - 1.5; a.z = b.z = G.Z(9); m.trail = [{ x: b.x, z: b.z }, { x: a.x, z: a.z }]; } V.fast(0.2, safe); return; }
  if (id === 'belt') { put(G.X(10.6), G.Z(10.5), 0); if (m) { m.flip(); for (const x of [12.4, 13.4]) S.items.drop(S.take.lock(S.take.make('coin', { kind: 'case', x: 0, z: 0, how: 'hand' }, 'me')), G.X(x), 0.3, m.list[1].z, 0, 0, 0, {}); } V.fast(0.4, safe); return; }
  if (id === 'dark') { const [x, z] = spot.dark.ways[0][0], g = m?.g; put(G.X(x) + 2, G.Z(z) + 2.2, Math.PI); if (g) { g.x = G.X(x); g.z = G.Z(z); g.blind = 9; g.yaw = 0.6; g.wait = 5; } V.fast(0.2, safe); return; }
  if (id === 'domes') { open(); V.fast(3, safe); const o = S.level.trophy; put(o.x + 0.3, o.z + 1.3, Math.PI); if (m) { const q = m.list.find((k) => k.trophy); for (let i = 0; i < 400 && !(q.up === false && q.left > 2.2); i++) V.fast(1 / 30, safe); } V.fast(0.03, safe); return; }
  if (id === 'turns') { put(G.X(spot.turns.turn[0][0].at[0] + 1), G.Z(9) - 2.2, 0); if (m) for (let i = 0; i < 500 && !m.list[0].shut; i++) V.fast(1 / 30, safe); V.fast(0.1, safe); return; }
  if (id === 'scale') { const [a, b, c, d] = spot.scale.rects[0]; put(G.X((a + c) / 2) + 1, G.Z((b + d) / 2), Math.PI); if (m) { m.w0 = 120; const f = m._mine; m._mine = () => 120; V.fast(0.5, safe); m._mine = f; } else V.fast(0.5, safe); return; }
  const r = m?.list[0], q = spot.tiles.rects[0], x = r?.x ?? G.X((q[0] + q[2]) / 2) - 1, z = r?.z ?? G.Z((q[1] + q[3]) / 2) - 1; put(x, z); V.fast(0.2, safe);
};
const AT = { clerk: 'corner', shutter: 'corner', dummy: 'savings', dog: 'savings', fakeart: 'jewel', tiles: 'jewel', duo: 'central', belt: 'central', dark: 'museum', domes: 'museum', turns: 'reserve', scale: 'reserve' };
export default Object.entries(AT).flatMap(([id, place]) => [{ id: `tiers.${id}`, kind: 'peak', run: peak, arg: { place, id } }, { id: `tiers.${id}.off`, kind: 'peak', run: peak, arg: { place, id, off: true } }]);

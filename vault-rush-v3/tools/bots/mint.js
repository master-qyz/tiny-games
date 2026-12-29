// 印钞厂司机：按红钮开印，看着红钮上头那块圆牌决定什么时候停，再到门口搬砖上车；带子倒着转就去扳回来。只看人看得见的：圆牌的颜色、门口码着几块、道杆歪在哪边。
// 玩法从 run({ mint:{ … } }) 里拿：
//   stop    'shrill' 变尖了再停（默认）　'smoke' 冒烟就停　'never' 从不停　数字 = 开印几秒停　late 看见了再多等几秒（默认 0）
//   rolls   印几卷收手（默认 3）　haul 真 = 印完搬砖上车（默认真）　lever 真 = 带子倒了就去扳（默认真）
const cfg = (body) => ({ stop: 'shrill', late: 0, rolls: 3, haul: true, lever: true, ...body.o.mint });
const plug = (S) => S.mods.list.find((m) => m.id === 'place/mint');

globalThis.__bots.register('mint', {
  order: 5, when: (S) => !!S.api?.belt?.press,
  tasks(S, mem, body) {
    const o = cfg(body), M = plug(S), P = M.press, B = M.belt, H = S.player, V = S.grid.van, out = []; mem.rolls ??= 0; const busy = P.running || P.st === 'spin' || P.st === 'jam' || P.st === 'change', left = P.st !== 'empty' && (P.roll < o.rolls || busy);
    if (H.held) return [{ id: 'cart', score: 1e6, at: { x: V.x, z: V.rear + 0.9 }, r: 0.8, do: 'stand', sec: 4, limit: 60, until: () => !H.held }];
    if (o.lever && B.dir < 0 && !left) out.push({ id: 'lever', score: 5e5, at: { x: B.lever.x - 0.95, z: B.lever.z }, r: 0.5, do: 'hold', sec: 4, until: () => B.dir > 0 });
    if (left) out.push({ id: 'press', score: 1e5, play: (s, dt, b2) => mind(s, dt, b2, mem, o, M) });
    if (o.haul && !left) {
      const n = H.bag.length, q = B.piles.door, room = H.canStow?.({ type: 'brick' }) ?? n < 2, more = q.list.length > 0; if (n && (!room || !more || n >= 2)) out.push({ id: 'home', score: 3e4, at: { x: V.x, z: V.rear + 0.9 }, r: 0.5, do: 'stand', sec: 5, limit: 60, until: () => !H.bag.length });
      if (more && room) out.push({ id: 'pile', score: 2e4, at: { x: q.x, z: q.z }, r: 0.4, do: 'stand', sec: 1.2, run: true, until: () => !q.list.length || !(H.canStow?.({ type: 'brick' }) ?? true) }); else if (!n && B.ride.length) out.push({ id: 'wait', score: 1e4, at: { x: q.x, z: q.z + 0.6 }, r: 0.6, do: 'stand', sec: 1, until: () => q.list.length > 0 });
    }
    return out;
  },
});

/** 站在红钮前面：该开就开，圆牌变到说好的颜色就按 */
function mind(S, dt, body, mem, o, M) {
  const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }, P = M.press, at = { x: M.btn.x + 0.1, z: M.btn.z + 1.05 }, me = S.player.pos; if (Math.hypot(me.x - at.x, me.z - at.z) > 0.7) { body.go(b, at.x, at.z, { near: 0.15 }); return b; } body.mark.t = body.t;
  if ((mem.rest = (mem.rest || 0) - dt) > 0) return b; const tap = () => { b.action = true; mem.rest = 0.35; mem.see = 0; };
  if (P.st === 'off') { tap(); return b; } if (!P.running) return b; const want = P.st === 'limp' ? false : typeof o.stop === 'number' ? P.t >= o.stop : o.stop === 'smoke' ? P.warn >= 2 : o.stop === 'shrill' ? P.warn >= 3 : false;
  if (!want) { mem.see = 0; return b; } mem.see = (mem.see || 0) + dt; if (mem.see >= (typeof o.stop === 'number' ? 0 : body.k.react + o.late)) tap(); return b;
}

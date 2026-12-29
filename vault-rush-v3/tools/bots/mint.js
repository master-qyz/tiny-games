// 印钞厂司机：按红钮开印，看着红钮上头那块圆牌决定什么时候停，再到门口搬砖上车；带子倒着转就去扳回来。只看人看得见的：圆牌的颜色、门口码着几块、道杆歪在哪边。
// 玩法从 run({ mint:{ … } }) 里拿：
//   stop    'shrill' 变尖了再停（默认）　'smoke' 冒烟就停　'never' 从不停　数字 = 开印几秒停　late 看见了再多等几秒（默认 0）
//   rolls   印几卷收手（默认 3，0 = 完全不理机器）　haul 真 = 印完搬砖上车（默认真）　lever 真 = 带子倒了就去扳（默认真）
//   mix 真 = 边印边搬：开了机就去搬别的（要和 bank 一起上场），听见抖了才回来守着，门口码够 pile 块顺手拿走。这时 stop 可以一卷一个：['shrill', 'never', 'shrill']；还多一种 'shake' 一抖就停
//   once    真 = 卡过一次就不再开机
const cfg = (body) => ({ stop: 'shrill', late: 0, rolls: 3, haul: true, lever: true, mix: false, pile: 4, once: false, ...body.o.mint });
const plug = (S) => S.mods.list.find((m) => m.id === 'place/mint');

globalThis.__bots.register('mint', {
  order: 5, when: (S) => !!S.api?.belt?.press,
  tasks(S, mem, body) {
    const o = cfg(body), M = plug(S), P = M.press, B = M.belt, H = S.player, V = S.grid.van, out = []; mem.rolls ??= 0; if (o.mix) return mix(S, mem, body, o, M); const busy = P.running || P.st === 'spin' || P.st === 'jam' || P.st === 'change', left = P.st !== 'empty' && (P.roll < o.rolls || busy);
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
  if (P.st === 'off') { tap(); return b; } if (!P.running) return b; const stop = when(o, P), num = typeof stop === 'number', want = P.st === 'limp' ? false : num ? P.t >= stop : P.warn >= (SEE[stop] || 9);
  if (!want) { mem.see = 0; return b; } mem.see = (mem.see || 0) + dt; if (mem.see >= (num ? 0 : body.k.react + o.late)) tap(); return b;
}
/** 看见第几步才按；这一卷打算什么时候停 */
const SEE = { shake: 1, smoke: 2, shrill: 3 }, when = (o, P) => (Array.isArray(o.stop) ? o.stop[P.roll] : o.stop);

/** 边印边搬：开了机就去干别的（都是 bank 在搬），看见抖了、冒烟了往回走。手里抱着东西也按得到红钮；推着大件按不了，所以机器转着的时候不去碰大件。快响铃了就不再开新的一卷 */
function mix(S, mem, body, o, M) {
  const P = M.press, B = M.belt, H = S.player, q = B.piles.door, out = [], more = P.roll < o.rolls && !(o.once && P.junk), stop = when(o, P), see = SEE[stop], num = typeof stop === 'number', bank = globalThis.__bot;
  if (bank) bank.o.skip = P.st === 'run' && see ? ['pallet', 'statue'] : null; if (H.grab || H.held?.kind === 'push') return out;
  const full = !!H.held, near = Math.hypot(H.pos.x - M.btn.x, H.pos.z - M.btn.z), stow = () => H.canStow?.({ type: 'brick' }) ?? true;
  const back = near > 11 || full ? 1 : Math.max(1, see - 1); // 离得远、抱着东西，一抖就得往回走；就在旁边的，早一步过去就行
  const mine = P.st === 'run' ? (num ? P.t > stop - 6 : see && P.warn >= back)
    : more && S.time > 8 && (P.st === 'spin' || (P.st === 'change' && see && near < 3 && !P.junk) // 刚按停就站着等换纸，四秒比走开再回来快
      || (P.st === 'off' && (near < 9 || !(full || H.bag.length)))); // 别的时候开机，挑两手空着、或者路过
  if (mine) out.push({ id: 'press', score: 1e6, limit: 90, play: (s, dt, b2) => mind(s, dt, b2, mem, o, M) });
  if (full) return out;
  if (o.lever && B.dir < 0 && q.list.length + B.ride.length > 0) out.push({ id: 'lever', score: 5e5, at: { x: B.lever.x - 0.95, z: B.lever.z }, r: 0.5, do: 'hold', sec: 4, until: () => B.dir > 0 });
  if (q.list.length && stow() && (q.list.length >= o.pile || !more)) out.push({ id: 'pile', score: 4e4, at: { x: q.x, z: q.z }, r: 0.4, do: 'stand', sec: 1, run: true, until: () => !q.list.length || !stow() });
  return out;
}

// 剧本只在开头摆位置和道具，接下来走真输入。整单比较和连拍见 tools/tray-run.mjs
const opt = (lv = 1) => ({ place: 'corner', seed: 1, ch: 1, kit: { items: ['tray'], lv: { tray: lv } } });
// 压塔和卸货用实战能买到的最大背包，低级盘另看装满那一刻。
const tall = { ...opt(3), gear:{backpack:12} };
function stock(T, S, types, d = 4.6) {
  T.begin(); const v = S.van.at; T.at(v.x, v.rear + d, Math.PI);
  const M = T.plug('kit/tray'), p = S.player.pos;
  const list = types.map((type, i) => { const it = S.take.lay(type, { kind: 'sack', x: p.x, z: p.z }); S.items.drop(it, p.x + i % 3 * .1, 0, p.z, 0, 0, 0, { rest: true, hold: 0 }); return it; });
  T.sec(types.length, {}, () => M.list.length >= list.length || M.packed); T.sec(.32); return { M, list, p, v };
}
export const trayScripts = {
  'tray-full': { opt:{ ...opt(), gear:{backpack:0} }, go(T,S) {
    const { M,list,v } = stock(T,S,Array(12).fill('cash')), slots = M.counter.slots, note = S.ui.toasts.textContent;
    T.sec(1); const n = M.list.length, left = T.loose().filter(l => list.includes(l.it)).length;
    T.at(v.x,v.rear+1.5); T.sec(1);
    return { n,left,slots,note,ok:[['零级背包装八格',n===8 && slots===8 && M.counter.cap===8],['地上还剩四捆',left===4],['提醒送货和升包',/盘满了.*先送.*升背包|Tray full.*van.*Backpack/.test(note)],['卸完腾出格子',!M.packed && !M.counter.slots && T.mine().length===8]] };
  } },
  'tray-mixed': { opt: tall, go(T, S) {
    const { M, list, v } = stock(T, S, ['gold', 'cash', 'coin', 'watch', 'diamond', ...Array(37).fill('cash')]), n = M.list.length, shown = M.visible.length, first = M.list[0]?.it;
    T.tap('tool'); T.sec(.3); const parked = !S.player.held && M.list.length === n; T.tap('tool'); const lifted = M.held && M.list.length === n;
    T.at(v.x, v.rear + 1.5); T.sec(1); const rate = T.mine().length; T.sec(1.2); const set = new Set(T.mine().map((c) => c.item));
    return { n, shown, rate, ok: [['卸完才报数', S.run.kitUse.tray?.n === n && S.run.kitUse.tray.value === T.mine().reduce((v,c) => v+c.value,0)], ['格内混货都上盘', n === list.length && shown === 36], ['能搁能端', parked && lifted], ['底下先走', first === T.mine()[0]?.item], ['一秒二十五', Math.abs(rate - 25) <= 1], ['原件一次上账', T.mine().length === list.length && list.every((it) => set.has(it))]] };
  } },
  'tray-strike': { opt: tall, go(T, S) {
    const { M, p, v, list } = stock(T, S, [...Array(12).fill('gold'), ...Array(14).fill('cash')], 6), g = T.guard(p.x, p.z - 2.4), off = T.guard(p.x + 2.3, p.z - 2);
    T.tap('throw'); T.sec(.36); const stun = g.stun, miss = off.stun, loose = T.loose().filter((l) => list.includes(l.it)), van = T.mine().length; off.state = 'gone'; off.x = 90;
    const wait = T.sec(2.2,{},()=>M.n.picked>list.length); T.sec(1, { move: { x: 0, y: 1 } }, () => M.rider === g); const ride = M.rider === g;
    T.at(v.x, v.rear + 1.4); T.sec(2); const released = !M.rider && !g.pin && !g.stun;
    return { stun, miss, wait, loose: loose.length, van, rides: M.n.rides, ok: [['只砸线上保安', stun > 3.7 && !miss], ['进圈的进车', van > 0 && van < list.length], ['其余没丢', loose.length + van === list.length], ['落稳才又捡起来了', wait>1 && wait<2.2 && M.n.picked > list.length], ['铲到一个', ride], ['到车下客', released], ['不算保安', T.mine().every((c) => list.includes(c.item))]] };
  } },
  'tray-park': { opt: opt(2), go(T, S) {
    const { M, p } = stock(T, S, Array(12).fill('gold')); const glide = S.player.glide?.m; T.tap('tool'); const free = !S.player.held && !S.player.glide;
    T.guard(p.x, p.z - .8); T.sec(.55); return { glide, ...M.n, ok: [['二级轮子', glide === 5 && free], ['保安推倒', M.n.fell === 1 && !M.list.length]] };
  } },
  'tray-hands': { opt: { ...opt(), place: 'savings', ch: 2 }, go(T, S) {
    T.begin(); const M = T.plug('kit/tray'), P = S.player, v = S.van.at, sh = S.level.shelves.find((q) => q.type === 'cash' && q.n >= 10 && !S.areas.under(q.x, q.z));
    T.at(v.x, v.rear + 1.2); T.sec(.6); const start = P.bag.length, n = sh.n;
    T.at(sh.x + Math.sin(sh.yaw) * .72, sh.z + Math.cos(sh.yaw) * .72, sh.yaw + Math.PI); T.sec(.44, { action: true });
    const hand = P.bag.slice(start).filter((q) => q.from === sh.src).length; T.sec(1.6); const tower = M.list.filter((q) => q.it.from === sh.src).length;
    const b = S.level.boxes.find((o) => !o.done && !o.claim && !o.fake); if (!b) return { n, hand, tower, ok: [['有保管箱', false]] }; const r = S.areas.at(b.x, b.z); if (r) S.api.rooms.open(r.id);
    T.at(b.x + Math.sin(b.yaw) * .7, b.z + Math.cos(b.yaw) * .7, b.yaw + Math.PI); T.tap('action'); const blocked = !S.crack.lock && M.held;
    T.tap('tool'); T.tap('action'); const lock = S.crack.lock?.b === b;
    return { n, hand, tower, blocked, lock, ok: [['按住能装包', hand > 0], ['松开继续上盘', tower > 0 && hand + tower === n - sh.n], ['端着撬不了，放下能撬', blocked && lock]] };
  } },
  'tray-special': { opt: { place: 'casino', kit: 'tray', first: false }, go(T, S) {
    const M = T.plug('kit/tray'); T.sec(30, {}, () => S.phase === 'play'); T.step(); const notes = [S.ui.toasts.textContent];
    return { notes, ok: [['不占手', M.idle && !S.player.held], ['进场有说明', notes.some((s) => /大茶盘|tea tray/i.test(s))]] };
  } },
  'tray-call': { opt: tall, go(T, S) {
    const { M, p, list } = stock(T, S, ['diamond', 'watch', 'coin', 'gold', 'cash', 'painting'], 5.4);
    T.at(p.x, p.z, 0); T.sec(.5, { throw: true }); const wait = !M.used && !T.mine().length; T.sec(.2, { throw: true }); const now = T.mine().length; T.sec(.8);
    const it = T.make('gold'); S.items.drop(it.it, p.x, 0, p.z, 0, 0, 0, { h: it.h, rest: true, hold: 0 }); T.sec(2,{},()=>M.list.some(q=>q.it===it.it)); T.sec(.9, { throw: true });
    return { now, tips: M.n.tips, voice: T.sfx.parrotdao, ok: [['长按才喊', wait && T.sfx.parrotdao === 1], ['飞着已经入账', now === list.length], ['第二次照面前倒', M.n.tips === 2 && T.mine().length === now]] };
  } },
};

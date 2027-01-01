// 赌场司机：捞钞票、扛钱袋、喂老虎、走开或者再嚼、捡金虎币、送上车。只看人看得见的：没走近的虎不知道几盏灯。
// 玩法从 run({ casino:{ … } }) 里拿：
//   again   0 从不再嚼（默认）｜1 每次都再嚼｜2 亮着五盏以上才再嚼
//   bites   一顿喂几口（默认 2）　meals 一共喂几顿就收手（默认 99）　least 低于几盏不喂（默认 4）　only 只喂这几只
//   take    喂之前先捞什么：'cash'（默认）｜'coin'｜'both'　home 真 = 捡到币就送上车（默认真）
import { TIGER } from '/src/data/tune.js';
const hyp = Math.hypot;
const cfg = (body) => ({ again: 0, bites: 2, meals: 99, least: 4, only: null, take: 'cash', home: true, ...body.o.casino });
const cash = (P) => P.bag.reduce((n, it) => n + (it.type === 'cash' ? it.n : 0), 0), coins = (P) => P.bag.reduce((n, it) => n + (it.type === 'token' ? it.n : 0), 0);

globalThis.__bots.register('casino', {
  order: 5, when: (S) => !!S.api?.tiger,
  // 喂虎、捡币时根本轮不到银行司机动手。看见保安追近了先闪，挨抓就连点，脱身后重新选活。
  react(S, mem, dt, body) {
    if (body.o.leave === 'never') return null; const P = S.player, p = P.pos;
    if (P.grab) { const b = {}; body.beat(b, 'action'); body.acting = body.job = null; body.askT = 0; return b; }
    if (P.inv > 0 || body.job?.id === 'leave' && body.acting) return null;
    for (const g of S.guards.list) {
      if (!['chase', 'windup', 'lunge'].includes(g.state)) continue;
      const x = p.x - g.x, z = p.z - g.z, d = hyp(x, z) || 1; if (d > 4 || !S.grid.los(p.x, p.z, g.x, g.z, .15, { h: 1.15 })) continue;
      if (S.haz.flashes > 0) return { flash: !S.input.btn('flash').down };
      for (const side of [1, -1]) { const dx = (x - side * z) / d, dz = (z + side * x) / d; if (S.grid.los(p.x, p.z, p.x + dx, p.z + dz, .4)) return { run: true, move: { x: dx, y: -dz } }; }
    }
    return null;
  },
  tasks(S, mem, body) {
    // 点老虎灯要挨个喂，别盯着一只反复喂。每只喂一口，沿路捡币。
    const lamp = S.run.plan.lamp === 'casino', o = lamp ? { ...cfg(body), bites: 1, least: 1, home: false } : cfg(body), P = S.player, T = S.api.tiger, out = [], I = S.interact.list, held = P.held, near = (x, z) => body.dist(x, z), sack = held?.kind === 'sack' ? held.h.length : 0; mem.meals ??= 0;
    // 到点撤：和银行司机一起上场时，走不走归它管，可它分数最低，永远轮不到，结果夜夜被抓；所以这里自己走。正嚼着也不等
    // 头回有货就能领老虎，回访是来挣钱的，争取带回半单货款，或者到点就撤。
    if (body.o.leave !== 'never') { const d = S.grid.van.door, far = near(d.x - 0.2, d.z), need = +body.o.leave || (isFinite(far) ? far / 3.6 : 8) + 5; if (body.left() <= need || (P.hearts === 0 && S.run.cargo.length && (T.first || S.van.value * S.run.mult >= S.run.par / 2))) mem.out = true; if (mem.out) {
      // 上车读条被打断就松手重按，别把车门也当成拿不到的货，绕开十五秒。
      body.skip.delete('leave'); return [{ id: 'leave', score: 1e9, at: { x: d.x - 0.2, z: d.z }, r: 0.8, do: 'hold', sec: 4, limit: 90, until: () => S.phase !== 'play' }]; } }
    const at = (q) => { const g = I.find((t) => t.tiger?.i === q.i), d = hyp(g.x - q.x, g.z - q.z) || 1; return { x: g.x + ((g.x - q.x) / d) * 0.75, z: g.z + ((g.z - q.z) / d) * 0.75, g }; };
    // 鼓着腮帮的：按策略走开，或者再按一次
    const hold = T.list.find((q) => q.st === 'hold' && hyp(q.x - P.pos.x, q.z - P.pos.z) < 4); if (hold) {
      const a = at(hold), n = hold.lamps.filter(Boolean).length; if (o.again === 1 || (o.again === 2 && n >= 5)) return [{ id: 'again', score: 1e6, at: a, r: 0.5, aim: hold, do: 'tap', sec: 1.6, until: () => hold.st !== 'hold' }];
      const s = [[0, 3.4], [2.4, 2.6], [-2.4, 2.6], [3.2, 0], [-3.2, 0]].map(([x, z]) => ({ x: hold.x + x, z: hold.z + z })).filter((p) => isFinite(near(p.x, p.z))).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0]; return s ? [{ id: 'away', score: 1e6, at: s, r: 0.5, do: 'walk', gone: () => hold.st !== 'hold' }] : []; // 走出 2.6 米，它就吐
    }
    if (T.list.some((q) => (q.st === 'chew' || q.st === 'spit' || q.st === 'bite') && hyp(q.x - P.pos.x, q.z - P.pos.z) < 3.2)) return [{ id: 'watch', score: 9e5, do: 'stand', sec: 0.4 }]; // 等结果
    // 捡币
    const c = T.coins.find(P.pos.x, P.pos.z); if (c && P.room('token')) out.push({ id: 'coin', score: 5e4 / (near(c.x, c.z) + 1), at: c, r: 0.3, do: 'walk', gone: () => !T.coins.near(c.x, c.z, 0.1) });
    // 送上车
    const V = S.grid.van, full = !P.room('token'), load = coins(P); if ((o.home && load && (!c || full)) || (full && !cash(P))) out.push({ id: 'home', score: 3e4, at: { x: V.x, z: V.rear + 0.9 }, r: 0.5, do: 'stand', sec: 6, limit: 60, until: () => !coins(P) && P.bag.length === 0 });
    // 喂
    const food = sack || Math.floor(cash(P) / TIGER.mouth.cash); mem.meals = T.list.reduce((n, q) => n + q.fed, 0);
    if (mem.meals < o.meals && food >= Math.min(o.bites, sack ? 1 : 9)) for (const q of T.list) {
      if ((lamp && q.fed) || (q.st !== 'far' && q.st !== 'open') || (o.only && !o.only.includes(q.i))) continue; const n = q.lamps ? q.lamps.filter(Boolean).length : 6; if (!n || n < o.least) continue; // 没走近的当它六盏
      const a = at(q), d = near(a.x, a.z), f0 = q.fed; if (!isFinite(d)) continue; let b = 0;
      out.push({ id: `feed#${q.i}`, score: (n * n * 60) / (d + 4), at: a, r: 0.45, aim: q, do: 'hold', sec: TIGER.bite * (Math.min(o.bites, food) - 1) + 0.2, limit: 30, gone: () => { b++; return q.fed > f0 || q.st === 'chew'; } });
    }
    // 捞
    if (!held && mem.meals < o.meals && food < o.bites) {
      if (o.take !== 'coin' && P.room('cash')) for (const t of I) if (t.sh?.type === 'cash' && t.sh.n && !t.gone) { const y = t.sh.yaw || 0, at = [0.8, -0.8].map((k) => ({ x: t.x + Math.sin(y) * k, z: t.z + Math.cos(y) * k })).find((q) => isFinite(near(q.x, q.z))), d = at ? near(at.x, at.z) : Infinity; if (isFinite(d)) out.push({ id: `scoop#${I.indexOf(t)}`, score: 900 / (d + 3), at, near: () => t.near(P.pos.x, P.pos.z) < 1.2, aim: { x: t.x, z: t.z }, do: 'hold', sec: 4, limit: 20, until: () => !t.sh.n || !P.room('cash') || cash(P) >= TIGER.mouth.cash * o.bites }); }
      if (o.take !== 'cash') for (const l of S.items.loose) if (l.type === 'coin') { const d = near(l.x, l.z); if (isFinite(d)) out.push({ id: `sack#${l.id ?? S.items.loose.indexOf(l)}`, score: 800 / (d + 3), at: l, r: 0.9, do: 'tap', sec: 1.5, limit: 20, gone: () => l.gone || !!P.held }); }
    }
    return out;
  },
});

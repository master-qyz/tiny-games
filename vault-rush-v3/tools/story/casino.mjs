// 赌场剧本。跑法：node tools/bot-special.mjs casino（或单写 casino-feed …）。摆场面可以直接放人、塞货；动作一律走 input.bot。
//   --seeds=40 casino-again 跑几个种子；--from=5 从哪个种子起（一次命令别超过两分钟，分段跑）
import { playChase } from '../bot-chase.mjs';

/** 页面里用的几样：找老虎插件、把人放到第 i 只虎面前、塞钞票。塞进场那一刻，之后全靠机器人按键 */
const HELP = (S) => {
  const C = S.mods.list.find((m) => m.id === 'place/casino'), P = S.player; globalThis.__cas = {
    C, coins: () => C.coins.left(), put(i, d = 0.85) { const q = C.list[i], s = Math.sin(q.a), c = Math.cos(q.a); P.pos.x = q.mx + s * d; P.pos.z = q.mz + c * d; P.yaw = q.a + Math.PI; },
    cash(n) { for (let k = 0; k < n; k++) P.stow(S.take.make('cash', { kind: 'cash', room: null, x: 0, z: 0 })); }, bag: () => P.bag.map((it) => [it.type, it.n, it.v]),
  }; return C.list.map((q) => ({ i: q.i, n: q.o.n, known: q.known, lamps: q.o.lamps.join(''), gold: q.o.gold }));
};
/** 跑机器人直到某个条件（写成字符串塞进页面） */
const run = (c, o, fn = null) => c.page.evaluate(({ o, fn }) => globalThis.__bots.run({ skill: 'good', leave: 'never', max: 12, ...o, ...(fn && { until: (0, eval)(`(${fn})`) }) }), { o, fn });
/** 喂一顿，从喂到吐完或打完嗝。again 要不要再嚼；stay 真 = 鼓腮的时候站着不动 */
async function meal(c, i, { bites = 2, again = 0, stay = false } = {}) {
  await c.look((S, { i, n }) => { S.input.bot = null; __cas.put(i); __cas.cash(n); S.level.total0 = S.level.total; __cas.in = S.player.bag.reduce((a, it) => a + S.take.worth(it), 0); __cas.log = []; S.bus.on('tiger:out', (e) => { __cas.log.push({ ...e, at: S.t }); __cas.away = S.api.tiger.list[e.i] && Math.hypot(S.api.tiger.list[e.i].x - S.player.pos.x, S.api.tiger.list[e.i].z - S.player.pos.z); }); }, { i, n: bites * 8 });
  const before = await c.look((S, i) => ({ coins: __cas.coins(), total: S.level.total, fed: S.api.tiger.list[i].fed, time: S.time, alarm: S.alarm }), i);
  await run(c, { max: 6, casino: { bites, meals: 99, only: [i], least: 1, home: false, take: 'none' } }, `(S) => S.api.tiger.list[${i}].st === 'chew'`);
  const chewed = await c.look((S, i) => { const q = __cas.C.list[i]; return { st: q.st, bites: q.meal?.n, v: q.meal?.v, in: __cas.in, r: q.r && { hit: q.r.hit, mult: q.r.mult, gold: q.r.gold, stop: q.r.stop } }; }, i);
  if (stay || (!again && !stay)) await c.look((S, { i, stay }) => { const q = __cas.C.list[i]; for (let k = 0; k < 360 && q.st !== 'hold' && q.st !== 'spit' && q.st !== 'burp'; k++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); } __cas.t0 = S.t; }, { i, stay });
  // 鼓腮：站着等它自己吐；或者走开；或者再嚼
  if (stay) await c.look((S, i) => { const q = __cas.C.list[i]; for (let k = 0; k < 400 && q.st === 'hold'; k++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); } __cas.wait = S.t - __cas.t0; }, i);
  else await run(c, { max: 9, casino: { again: again ? 1 : 0, bites, only: [i], home: false, take: 'none', meals: 0 } }, `(S) => { const q = __cas.C.list[${i}]; return q.st === 'spit' || q.st === 'burp'; }`);
  // 等吐完、币落地（先不捡）
  const mid = await c.look((S, i) => { const q = __cas.C.list[i], P = S.player; const keep = P.inv; for (let k = 0; k < 200 && (q.st === 'spit' || q.st === 'burp' || q.st === 'hold' || q.st === 'chew'); k++) { P.inv = 9; __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); } P.inv = keep; __vr.input.bot = null; const l = __cas.C.coins.list.filter((o) => o.st === 1), solid = l.filter((o) => !S.grid.floorAt(o.x, o.z) || S.grid.floorAt(o.x, o.z) === '#').length; return { coins: __cas.coins(), out: __cas.log.at(-1), n: __cas.log.length, wait: __cas.wait, held: (__cas.log.at(-1)?.at ?? 0) - __cas.t0, away: __cas.away, st: q.st, inWall: solid, spread: Math.max(0, ...l.map((o) => Math.hypot(o.x - q.mx, o.z - q.mz))), n2: q.o.n }; }, i);
  return { before, chewed, mid };
}

export default [
  {
    id: 'casino-feed', async run(c) {
      let hit = 0, miss = 0, stay = 0;
      for (let seed = 1; seed <= 14 && !(hit && miss && stay); seed++) {
        await c.start({ seed: seed * 101, first: false, night: 'gen' }); const l = await c.look(HELP), q = l.filter((t) => t.n === Math.max(...l.map((k) => k.n)))[0]; if (seed === 1) c.ok(q.n === 8, `大方夜有八盏的虎（${l.map((t) => t.n).join(' ')}）`);
        const still = hit > 0 && !stay, r = await meal(c, q.i, { bites: 2, stay: still }), b = r.before, k = r.chewed, m = r.mid;
        if (k.st !== 'chew') { c.ok(false, `种子 ${seed}：没喂进去 ${JSON.stringify(k)}`); return; }
        if (seed === 1) { c.ok(k.bites === 2 && k.v === k.in && k.v > 0, `喂了两口，值 ${k.v}`); c.ok(b.total - (await c.look((S) => S.level.total)) > 0, '吃进去的从“一共多少”里扣掉了'); c.ok((await c.look((S) => S.player.bag.length)) === 0, '背包里那 16 捆没了'); }
        if (k.r.hit) { const gold = k.r.gold ? 3 : 1, n = 16 * gold, v = k.v * 2 * gold; c.ok(m.coins.n - b.coins.n === n && m.coins.v - b.coins.v === v, `种子 ${seed} 中了${still ? '（站着不动 ' + m.wait?.toFixed(1) + ' 秒）' : ''}：地上 ${m.coins.n - b.coins.n} 枚，值 ${m.coins.v - b.coins.v}，应当 ${n} 枚 ${v}`); c.ok(m.inWall === 0 && m.spread > 1.2 && m.spread < 3.4, `币撒开了，最远 ${m.spread.toFixed(1)} 米，没落进墙里`); if (still && !k.r.gold && r.n2 !== 0) { stay++; c.ok(m.wait > 2.7 && m.wait < 3.3, '不理它，3 秒自己吐两倍'); } if (!still && gold === 1) c.ok(m.held < 2.7 && m.away > 2.6, `走开 ${m.away.toFixed(2)} 米、${m.held.toFixed(1)} 秒就吐`); if (gold === 1) hit++; }
        else { miss++; c.ok(m.coins.n === b.coins.n && m.out.mult === 0, `种子 ${seed} 没中：0 枚`); }
      }
      c.ok(hit > 0 && miss > 0 && stay > 0, `中 ${hit} 次、没中 ${miss} 次、站着等 ${stay} 次`);
      // 第一次来的第一顿必中，只这一次
      let first = 0, second = 0; for (let seed = 1; seed <= 6; seed++) { await c.start({ seed: seed * 33, first: true }); const l = await c.look(HELP), q = l.find((t) => t.n === Math.min(...l.map((k) => k.n))); const a = await meal(c, q.i, { bites: 1 }); if (a.chewed.r?.hit) first++; if (a.chewed.r && !(await c.look((S) => __cas.C.list.some((q) => q.o.gift.left > 0)))) second++; }
      c.ok(first === 6 && second === 6, `第一次来的头一顿 ${first}/6 中，福利用完 ${second}/6`);
      // 不吃的：画、镇店货、老物件、金虎币
      const no = await c.look((S) => { const C = __cas.C, r = {}; for (const t of ['painting', 'jewel', 'trophy', 'relic', 'token', 'artifact']) try { r[t] = C.feed(S.take.make(t, { kind: 'test', room: null, x: 0, z: 0 }), 0); } catch (e) { r[t] = '造不出：' + e.message.slice(0, 40); } return r; });
      c.ok(Object.values(no).every((v) => v !== true), `喂不进：${JSON.stringify(no)}`);
    },
  },
  {
    id: 'casino-again', async run(c) {
      const N = +(c.args.seeds || 40), from = +(c.args.from || 1), tally = { six: 0, none: 0, first: 0, out: 0 };
      for (let k = 0; k < N; k++) {
        const seed = from + k; await c.start({ seed: seed * 7 + 3, first: false, night: ['gen', 'nor', 'tight'][k % 3] }); const l = await c.look(HELP), q = l.slice().sort((a, b) => b.n - a.n)[k % 2]; const r = await meal(c, q.i, { bites: 1, again: 1 }), m = r.mid, dn = m.coins.n - r.before.coins.n, dv = m.coins.v - r.before.coins.v, v = r.chewed.v;
        if (!r.chewed.r) { c.ok(false, `种子 ${seed}：没喂进去`); continue; } if (!r.chewed.r.hit) { tally.first++; if (dn) c.ok(false, `种子 ${seed}：没中却吐了 ${dn}`); continue; }
        if (m.out.mult === 6) { tally.six++; if (dn !== 24 || dv !== v * 6) c.ok(false, `种子 ${seed}：六倍应 24 枚 ${v * 6}，实际 ${dn} 枚 ${dv}`); } else if (m.out.mult === 0) { tally.none++; if (dn) c.ok(false, `种子 ${seed}：再嚼没中却吐了 ${dn}`); } else { tally.out++; if (dn !== 8 || dv !== v * 2) c.ok(false, `种子 ${seed}：两倍应 8 枚，实际 ${dn}`); } // 灯灭光了直接吐两倍
        if (!['open', 'far', 'sleep'].includes(m.st)) c.ok(false, `种子 ${seed}：停在 ${m.st}`);
      }
      c.ok(tally.six > 0 && tally.none > 0, `${N} 个种子：第一口没中 ${tally.first}，再嚼中 ${tally.six}，再嚼没中 ${tally.none}，灯灭光直接吐 ${tally.out}`);
    },
  },
  {
    id: 'casino-throw', async run(c) {
      const res = []; for (const mode of ['stand', 'run']) for (let k = 0; k < 4; k++) {
        await c.start({ seed: 11 + k, first: false, night: 'gen', gear: { gloves: 7 } }); await c.look(HELP);
        res.push(await c.look((S, { mode, k }) => { // 站在虎正前方七米（或者从侧面横着跑），蓄力抛一袋金币
          const C = __cas.C, P = S.player, I = __vr.input, q = C.list[[1, 5, 3, 7][k]], D = k < 2 ? 7 : 5; let sx = 0, sz = 0, best = -1; for (let a = -1.3; a <= 1.3; a += 0.05) { const y = q.a + a, x = q.mx + Math.sin(y) * D, z = q.mz + Math.cos(y) * D, ok = S.grid.los(q.fx, q.fz, x, z, 0.2, { h: 1.2 }) && S.grid.los(x, z, x + 0.01, z, 0.45) && S.grid.floorAt(x, z) && S.grid.floorAt(x, z) !== '#'; if (ok && 2 - Math.abs(a) > best) { best = 2 - Math.abs(a); sx = x; sz = z; } }
          if (best < 0) return { mode, i: q.i, skip: true }; P.pos.x = sx; P.pos.z = sz; const L = S.items.drop(S.take.make('coin', { kind: 'sack', room: null, x: sx, z: sz }), sx, 0.3, sz, 0, 0, 0, {}); for (let n = 0; n < 120 && !P.held; n++) { I.bot = { move: { x: 0, y: 0 }, action: n % 8 < 4 }; __vr.step(1 / 60); } if (!P.held) return { mode, i: q.i, skip: 'nosack' }; I.bot = null; for (let n = 0; n < 40; n++) __vr.step(1 / 60); // 等扛稳
         
          const f0 = q.meal?.part || 0, hold = 0.9; let t = 0, from = null, ate = false, aim = null; const X = (q.mx - P.pos.x), Z = (q.mz - P.pos.z), side = Math.hypot(X, Z), free = (k) => [0.8, 1.6, 2.2].every((d) => S.grid.los(P.pos.x + (Z / side) * k * d, P.pos.z - (X / side) * k * d, q.fx, q.fz, 0.25, { h: 1.2 })) && S.grid.los(P.pos.x, P.pos.z, P.pos.x + (Z / side) * k * 2.2, P.pos.z - (X / side) * k * 2.2, 0.42), sg = free(1) ? 1 : free(-1) ? -1 : 0, ux = (Z / side) * sg, uz = (-X / side) * sg; if (mode === 'run' && !sg) return { mode, i: q.i, skip: 'noside' }; // 边跑边扔：先横着跑，蓄着力转过来还在跑，松手
          for (; t < 3 && !ate; t += 1 / 60) { const dx = q.mx - P.pos.x, dz = q.mz - P.pos.z, l = Math.hypot(dx, dz), go = mode === 'run' ? 1 : 0.3, w = mode === 'run' && t < 0.45 ? 1 : 0, x = w ? ux : dx / l, z = w ? uz : dz / l; I.bot = { move: { x: t < hold ? x * go : 0, y: t < hold ? -z * go : 0 }, run: mode === 'run', throw: t < hold }; if (t < hold) from = l; __vr.step(1 / 60); if (C.aim) aim = C.aim.q.i; ate = (q.meal?.part || 0) > f0; }
          I.bot = null; return { mode, i: q.i, aim, yaw: +(P.yaw - Math.atan2(X, Z)).toFixed(2), ate, held: !!P.held, from: from && +from.toFixed(1), st: q.st, v: Math.round(C.fedV) };
        }, { mode, k }));
      }
      const real = res.filter((r) => !r.skip); c.ok(real.length >= 5, `站得下的位置 ${real.length}/8`); for (const r of real) c.ok(r.ate, `${r.mode === 'run' ? '边跑边扔' : '站着扔'} → 第 ${r.i} 只：${r.ate ? '进嘴' : '没进'}（${r.from} 米，${JSON.stringify(r)}）`);
    },
  },
  {
    id: 'casino-all', async run(c) {
      await c.start({ seed: 77, first: false, night: 'gen' }); await c.look(HELP); const draws = () => c.look((S) => { const R = __vr.engine.renderer; R.info.autoReset = false; R.info.reset(); __vr.engine.render(S.scene, S.camera, 0.016); R.info.autoReset = true; return { calls: R.info.render.calls, tris: R.info.render.triangles, prog: R.info.programs.length }; }), a = c.args.shots ? await draws() : null; if (a) await c.shot('all-0');
      for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) { const st = await c.look((S, i) => __cas.C.list[i].st, i); if (st === 'sleep') break; await c.look((S) => { S.player.bag.length = 0; S.player.bagSlots = 0; S.time = 200; }); await meal(c, i, { bites: 1 + (k % 3), again: k % 2 }); }
      const heap = await c.look((S) => { const t = __cas.C.coins, a = t.left(); S.player.pos.x = S.grid.van.x; S.player.pos.z = S.grid.van.rear + 3; for (let k = 0; k < 9; k++) t.spit(0, 1.2, 4, 0, 48, 24864, 0.2); for (let k = 0; k < 150; k++) __vr.step(1 / 60); const b = t.left(), got = t.take(9999, 0, 5, 30); return { n: b.n - a.n, v: b.v - a.v, list: t.list.length, drawn: t.mesh.count, got: got.reduce((s, it) => s + it.v, 0), left: t.left() }; });
      c.ok(heap.n === 432 && heap.v === 9 * 24864 && heap.got >= heap.v && heap.left.n === 0, `一口气吐 432 枚：并摞以后还是 ${heap.n} 枚、值 ${heap.v}，一枚不少`);
      const r = await c.look((S) => ({ st: S.api.tiger.list.map((q) => q.st), asleep: S.api.tiger.asleep(), fed: S.api.tiger.list.map((q) => q.fed), coins: __cas.coins(), paid: __cas.C.paid, piles: __cas.C.coins.piles.length, on: S.phase, guards: __cas.C.extra, list: __cas.C.coins.list.length })); c.ok(r.asleep === 8, `八只都睡了：${r.fed.join(' ')} 顿，地上 ${r.coins.n} 枚 ${r.piles} 摞`); c.ok(r.on === 'play', '没人出错'); c.ok(r.guards <= 5, `响铃后加的保安 ${r.guards} 个`);
      if (a) { const b = await draws(); await c.shot('all-8'); c.ok(b.calls <= a.calls + 12 && b.calls < 260 && b.prog === a.prog, `绘制 ${a.calls} → ${b.calls}，三角形 ${a.tris} → ${b.tris}，着色器 ${a.prog} → ${b.prog}`); }
      c.sum = r;
    }, sum: (c) => JSON.stringify(c.sum),
  },
  {
    id: 'casino-trophy', async run(c) {
      for (const cut of ['front', 'vault']) { const r = await playChase(c.page, { bank: 'casino', map: false, cut, spot: '-', skill: 'good', input: 'key', seed: 5, take: 45, tweak: {}, tune: null, wait: null }); c.ok(r.how === 'leap' && r.trophy !== false, `断${cut === 'front' ? '正门' : '圆门'}：${r.how}，${r.secs} 秒，计划 ${r.plan}`); }
    },
  },
  {
    id: 'casino-rules', async run(c) { // 边边角角：不吃的、币上车不算搬空、掉了再捡、响铃后的代价、第一次的两句教学
      await c.start({ seed: 21, first: false, night: 'gen' }); await c.look(HELP); const idle = 'for (let k = 0; k < N; k++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); }'; await c.look((S, src) => { __cas.idle = new Function('N', src); }, idle);
      const no = await c.look((S) => { const P = S.player, C = __cas.C, q = C.list[1], see = () => { __cas.put(1); __cas.idle(4); const t = S.interact.cur; return t && { kind: t.kind, rd: t.rd, verb: t.verb, sub: t.sub }; }, r = {}; r.empty = see(); __cas.cash(5); r.few = see(); P.bag.length = 0; P._weigh(); P.stow(S.take.make('token', { kind: 'tiger', room: null, x: 0, z: 0, v: 35714 })); r.token = see(); P.bag.length = 0; P._weigh(); const it = S.take.make('painting', { kind: 'art', room: null, x: 0, z: 0 }), h = S.items.make('painting', it); S.carry.hug(it, h.mesh || h); r.art = see(); __vr.input.bot = { move: { x: 0, y: 0 }, action: true }; __vr.step(1 / 60); __vr.input.bot = null; __cas.idle(30); r.fed = C.fedV; S.carry.release?.(); __cas.idle(20); return r; });
      c.ok(no.empty?.rd === 2 && no.few?.rd === 2 && no.token?.rd === 2 && no.art?.rd !== 1 && no.fed === 0, `空手、不够一口、只有金虎币、抱着画都喂不了：${JSON.stringify(no)}`);
      await c.start({ seed: 21, first: false, night: 'gen' }); await c.look(HELP); await c.look((S, src) => { __cas.idle = new Function('N', src); }, idle);
      const van = await c.look((S) => { const P = S.player, t = __cas.C.coins; P.pos.x = 0; P.pos.z = 3; t.spit(0, 1, 1.8, 0, 16, 8000, 0.2); __cas.idle(100); for (let k = 0; k < 400 && P.bag.length < 16; k++) { const c0 = t.find(P.pos.x, P.pos.z); if (!c0) break; const dx = c0.x - P.pos.x, dz = c0.z - P.pos.z, l = Math.hypot(dx, dz) || 1; __vr.input.bot = { move: { x: dx / l, y: -dz / l } }; __vr.step(1 / 60); } const got = P.bag.filter((it) => it.type === 'token').length; S.carry._dump(); P.pos.x = -8; P.pos.z = 7; const inBag = P.bag.length; __cas.idle(240); const back = t.left(), loose = S.items.loose.filter((l) => l.type === 'token').length; for (const it of t.take(99, 0, 3, 30)) P.stow(it); const G = S.grid.van; P.pos.x = G.x; P.pos.z = G.rear + 0.9; __cas.idle(360); const cargo = S.run.cargo.filter((q) => q.type === 'token'); return { got, inBag, back, loose, cargo: cargo.length, value: cargo.reduce((n, q) => n + q.value, 0), base: cargo.reduce((n, q) => n + q.base, 0), left: P.bag.length }; });
      c.ok(van.got === 16 && van.inBag === 0 && van.back.n === 16 && van.back.v === 8000 && van.loose === 0, `捡 16 枚、倒空背包、落地收回来还是 16 枚 8000：${JSON.stringify(van)}`); c.ok(van.cargo === 16 && van.value === 8000 && van.base === 0, `上车 16 枚值 8000，不吃加价；不算进“搬空几成”`);
      const bell = await c.look((S) => { S.ring?.('clock', { force: true }); const n0 = S.guards.list.length, C = __cas.C; for (let k = 0; k < 8; k++) C.bell(C.list[0], 1); __cas.idle(30); return { alarm: S.alarm, extra: C.extra, more: S.guards.list.length - n0 }; }); c.ok(bell.alarm && bell.extra === 5, `响铃以后中 8 次只多来 5 个保安：${JSON.stringify(bell)}`);
      await c.start({ seed: 9, first: true }); await c.look(HELP);
      await c.look((S) => { globalThis.__tuts = []; const f = S.hud.tut.bind(S.hud); S.hud.tut = (o, d) => { if (o && !d) __tuts.push(o.title); return f(o, d); }; globalThis.__rad = []; const g = S.hud.radio.bind(S.hud); S.hud.radio = (x) => { __rad.push(x); return g(x); }; });
      await meal(c, 1, { bites: 1, stay: true }); const t = await c.look((S) => { S.input.bot = null; for (let k = 0; k < 120; k++) __vr.step(1 / 60); return { tuts: __tuts, rad: __rad, night: S.run.sp.night }; }); c.ok(t.tuts.length === 2 && t.night === 'nor', `第一次只教两句：${JSON.stringify(t.tuts)}，对讲机：${JSON.stringify(t.rad)}`);
    },
  },
  {
    id: 'casino-night', async run(c) { // 三种夜晚加头一回，机器人从头玩到开走
      for (const [night, first, again] of [['gen', false, 0], ['nor', false, 2], ['tight', false, 1], [undefined, true, 0]]) {
        const prog = await c.start({ seed: 31, first, night }, { skill: 'normal', leave: 'auto', max: 260, casino: { again, bites: 2, take: 'cash' } }), r = await c.look((S) => { const q = globalThis.__vr.cur.run || S.run; return { sp: q.sp?.night, clear: q.clear, tiger: q.tiger, tokens: q.cargo.filter((x) => x.type === 'token').length }; });
        c.ok(prog.ended && !prog.errors.length && r.clear <= 1, `${first ? '头一回' : night}（${r.sp}）：${prog.busted ? '失手' : '开走'}，${prog.secs} 秒，车上 ${prog.cargo} 件 $${prog.value}（金虎币 ${r.tokens} 枚），卡住 ${prog.stuck}，喂了 ${r.tiger?.fed} 只，吃进 ${r.tiger?.value}、吐出 ${r.tiger?.paid}，干了 ${JSON.stringify(prog.tasks)} 没干成 ${JSON.stringify(prog.failed)}${prog.errors.length ? ' ' + prog.errors[0].slice(0, 300) : ''}`);
      }
    },
  },
];

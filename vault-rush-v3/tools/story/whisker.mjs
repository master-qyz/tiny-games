// 大活五 · 金胡须（皇家博物馆）。跑法：node tools/bot-story.mjs whisker --v（或单写 big-whisker / -door / -vase / -sweep / -hit / -road / -draw）
import { EV, READY, at, draw, main, plan, road } from './plaque.mjs';
const PLACE = { place: 'museum', plan: plan('whisker'), seed: 11 };
/** 扛上肩，搬到大厅空地；别的保安都请走 */
const HOLD = (S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, G = __hall; B._lift(); P.pos.set(G.x, 0, G.z); B.shut = false; if (!B.__t) { B.__t = B.tail; B.tail = () => 50; B._dockT = () => {}; } for (const g of S.guards.list) __gone(g); S.guards.waveT = 999; S.guards.queue.length = 0; for (let i = 0; i < 12; i++) V.step(1 / 30); return B.st; };

export default [
  main('whisker', 'museum', { more: (c, l, q, who) => c.say(`${who} 叮 ${q.n.ting} 抡 ${q.n.sweep}/${q.n.down} 瓶 ${q.n.vase} 柜 ${q.n.case}`) }),
  {
    id: 'big-whisker-door', async run(c) { // 过两米的单门：对正了过得去，歪着叮一声弹回来，三声拉铃
      await c.start(PLACE); await c.look(READY, 'lie'); await c.look(HOLD); await c.log(EV); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }, clear = (x, z, r = 0.45) => !S.grid.resolve({ x, y: 0, z }, r), g = B.gaps.find((q) => [-1.7, -1, 1, 1.7].every((d) => clear(q.x + q.ux * d, q.z + q.uz * d)) && clear(q.x, q.z, 0.3)), o = { gaps: B.gaps.length, gap: g && [g.x, g.z, g.ux, g.uz], ting: [] }; if (!g) return o;
        const go = (off, n, lat = 0) => { P.vx = P.vz = 0; P.pos.set(g.x + g.ux * 1.7 + g.uz * lat, 0, g.z + g.uz * 1.7 - g.ux * lat); const x = -g.ux, z = -g.uz, s = Math.sin(off), k = Math.cos(off); P.yaw = Math.atan2(x * k + z * s, z * k - x * s); b.move.x = x * k + z * s; b.move.y = -(z * k - x * s); step(n); b.move.x = b.move.y = 0; return (P.pos.x - g.x) * g.ux + (P.pos.z - g.z) * g.uz; };
        o.straight = +go(0.1, 40).toFixed(2); o.off = +(B._off(g, P.yaw) * 57.3).toFixed(0); o.t0 = B.n.ting; for (let k = 0; k < 3; k++) { const e = go(0.62, 22); o.ting.push([+e.toFixed(2), B.n.ting, S.alarm]); step(20); } o.chip = [...B.chip.children].filter((q) => q.classList.contains('x')).length; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.gaps > 1 && r.gap, `认出 ${r.gaps} 个单格门洞`); c.ok(r.straight < -0.8 && r.t0 === 0, `对正了一趟过去（${r.straight}），一声没响`); c.ok(r.ting?.every((t) => t[0] > 0.3), '歪着过不去，弹回来'); c.ok(r.ting?.[0][1] === 1 && r.ting[2][1] >= 3 && !r.ting[1][2] && r.ting[2][2] && r.chip === 3, '第三声拉铃，小章三格都红了'); const l = await c.look(() => __log); c.ok(at(l, 'big:ring')?.[2]?.why === 'ting', '铃是磕响的'); await c.shot('big-whisker-door');
    },
  },
  {
    id: 'big-whisker-vase', async run(c) { // 转弯不看两头：瓶子倒了、柜子碎了
      await c.start(PLACE); await c.look(READY, 'lie'); await c.look(HOLD); await c.log(EV); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = { vases: B.vases.length }, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; const v = B.vases.find((q) => [0, 1.57, 3.14, 4.71].some((a) => !S.grid.resolve({ x: q.x + Math.sin(a) * 0.75, y: 0, z: q.z + Math.cos(a) * 0.75 }, 0.42))), a = [0, 1.57, 3.14, 4.71].find((k) => !S.grid.resolve({ x: v.x + Math.sin(k) * 0.75, y: 0, z: v.z + Math.cos(k) * 0.75 }, 0.42)); P.pos.set(v.x + Math.sin(a) * 0.75, 0, v.z + Math.cos(a) * 0.75); P.vx = P.vz = 0; P.yaw = a; b.move.x = Math.sin(a + 2.8); b.move.y = -Math.cos(a + 2.8); step(24, () => { P.pos.set(v.x + Math.sin(a) * 0.75, 0, v.z + Math.cos(a) * 0.75); }); b.move.x = b.move.y = 0; step(20); o.broke = [B.n.vase, v.t >= 0, v.c.on]; o.noise = __log.filter((x) => x[0] === 'noise').length; o.quiet = !S.alarm;
        const c = S.level.cases.find((q) => !q.done && [0, 1.57, 3.14, 4.71].some((k) => !S.grid.resolve({ x: q.x + Math.sin(k) * 1.15, y: 0, z: q.z + Math.cos(k) * 1.15 }, 0.42))); o.cases = S.level.cases.length; if (c) { const k = [0, 1.57, 3.14, 4.71].find((e) => !S.grid.resolve({ x: c.x + Math.sin(e) * 1.15, y: 0, z: c.z + Math.cos(e) * 1.15 }, 0.42)); for (let i = 0; i < 40 && !c.done; i++) { P.pos.set(c.x + Math.sin(k) * 1.05, 0, c.z + Math.cos(k) * 1.05); P.vx = P.vz = 0; P.yaw = k + i * 0.16; V.step(1 / 30); } o.done = c.done; } o.alarm = S.alarm; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.vases >= 3, `路边摆了 ${r.vases} 只瓶子`); c.ok(r.broke[0] >= 1 && r.broke[1] && !r.broke[2] && r.noise > 0, '转弯扫倒瓶子，有响声，不再挡路'); c.ok(r.quiet, '倒一只瓶子还不拉铃'); c.ok(r.done && r.alarm, '扫碎玻璃柜：货掉出来，拉铃'); const l = await c.look(() => __log); c.ok(at(l, 'big:ring')?.[2]?.why === 'case', '铃是柜子碰响的'); await c.shot('big-whisker-vase');
    },
  },
  {
    id: 'big-whisker-sweep', async run(c) { // 抡一圈：身边的倒了，没人看见就不响；按住放下
      await c.start(PLACE); await c.look(READY, 'lie'); await c.look(HOLD); await c.log(EV); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = {}, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; const g = S.guards.spawn('guard', P.pos.x, P.pos.z + 1.2, { state: 'patrol', way: [{ x: P.pos.x, z: P.pos.z + 1.2 }, { x: P.pos.x, z: P.pos.z + 4 }], yaw: 0 }); b.throw = true; step(2); b.throw = false; step(1); o.on = B.sweep > 0; step(12); o.stun = +g.stun.toFixed(1); o.alarm = S.alarm; o.held = P.held?.kind; o.cd = +B.cd.toFixed(1); b.throw = true; step(1); b.throw = false; step(3); o.again = B.n.sweep;
        step(90); const a = S.guards.spawn('guard', P.pos.x, P.pos.z + 1.2, { state: 'patrol', way: [{ x: P.pos.x, z: P.pos.z + 1.2 }], yaw: 0 }); S.guards.spawn('guard', P.pos.x, P.pos.z + 4, { state: 'patrol', way: [{ x: P.pos.x, z: P.pos.z + 4 }], yaw: 0 }); __gone(g); b.throw = true; step(2); b.throw = false; step(12); o.two = [+a.stun.toFixed(1), S.alarm]; for (const q of S.guards.list) __gone(q); b.throw = true; step(20); o.down = [B.phase, B.st, !!P.held]; b.throw = false; step(4); return o;
      }); c.say(JSON.stringify(r)); c.ok(r.on && r.stun > 1.5 && r.held === 'big', '点一下抛键抡一圈，保安倒了，胡须还在手上'); c.ok(!r.alarm, '没人看见，不拉铃'); c.ok(r.again === 1 && r.cd > 1.5, `缓一口气才能再抡（还差 ${r.cd} 秒）`); c.ok(r.two[0] > 1 && r.two[1], '旁边有人看着：拉铃'); const l = await c.look(() => __log); c.ok(at(l, 'big:ring')?.[2]?.why === 'seen', '铃是看见的人拉的'); c.ok(r.down[0] === 'rest' && r.down[1] === 'set' && !r.down[2], '按住抛键放在地上');
    },
  },
  {
    id: 'big-whisker-hit', async run(c) { // 头一个扑上来的弹出去四米
      await c.start(PLACE); await c.look(READY, 'lie'); await c.look(HOLD); await c.log(EV); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, o = { hearts: P.hearts }, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; B.bell('gate'); S.guards.waveT = 999; S.guards.queue.length = 0; P.inv = 0; const x0 = P.pos.x, z0 = P.pos.z, g = S.guards.spawn('guard', x0, z0 + 3.4, { state: 'chase' }); let bow = 0, far = 0; step(100, () => { bow = Math.max(bow, B.bowK); if (g.stun > 0) far = Math.max(far, Math.hypot(g.x - x0, g.z - z0)); }); o.bow = +bow.toFixed(2); o.far = +far.toFixed(1); o.grabs = S.run.grabs; o.held = P.held?.kind; o.left = P.hearts; o.shield = B.shield; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.bow > 0.8 && r.shield === 0, '弯成一张弓'); c.ok(r.far > 3.4, `保安被弹出去 ${r.far} 米`); c.ok(r.grabs === 0 && r.held === 'big' && r.left === r.hearts, '人没被抓，胡须还在手上'); await c.shot('big-whisker-hit');
    },
  },
  road('whisker', 'museum', 5, ['coin', 'bell', 'eye', 'plaque']), draw('whisker', 'museum'),
];

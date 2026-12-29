// 大活三 · 会亮的左眼（珠宝交易行）。跑法：node tools/bot-story.mjs eye --v（或单写 big-eye / big-eye-guess / big-eye-dark / big-eye-hit / big-eye-road / big-eye-draw）
const BIG = { place: 'jewel', plan: { big: 'eye', jackOff: true, cuts: false } }, EV = ['big:open', 'big:out', 'big:ring', 'big:home', 'big:lost', 'alarm', 'grabbed', 'night:event', 'dropped'];
const count = (l, k) => l.filter((x) => x[0] === k).length, at = (l, k) => l.find((x) => x[0] === k);
const HOME = () => { const B = __big.job(); return B.phase === 'home' && (B.__h = (B.__h || 0) + 1) > 45; };
const CARGO = (S) => ({ list: S.run.cargo.map((x) => [x.type, x.value, x.slots]), home: S.run.bigHome, roof: __big.roofAt(), grabs: S.run.grabs });
/** 开门、等盘子放稳，人站在盘子外头 */
const READY = (S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, q = B.spot, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; P.pos.set(q.fx + q.dx * 0.9, 0, q.fz + q.dz * 0.9); for (let i = 0; i < 120 && B.phase === 'wait'; i++) { b.action = true; V.step(1 / 30); } b.action = false; P.pos.set(q.fx + q.dx * 4, 0, q.fz + q.dz * 4); for (let i = 0; i < 90 && B.st !== 'tray'; i++) V.step(1 / 30); return { phase: B.phase, st: B.st, alarm: S.alarm }; };

export default [
  {
    id: 'big-eye', async run(c) { // 开门 → 拉闸 → 黑里挑出真的 → 送上车
      const n = []; for (const skill of ['good', 'normal', 'slow']) for (const seed of c.seeds) {
        await c.start({ ...BIG, seed: seed * 37 }); await c.log(EV); const r = await c.go({ skill, seed, only: ['big'], max: 110 }, HOME), l = await c.look(() => __log), q = await c.look(CARGO), who = `${skill}#${seed}`, w = await c.look(() => [__big.job().wrong, __big.job().real]);
        if (!c.ok(q.home && q.list.some((x) => x[0] === 'part' && x[1] === 0 && x[2] === 0), `${who} 左眼上了车，0 元、不占格`)) c.say(JSON.stringify({ r, l, w })); c.ok(l.some((x) => x[0] === 'night:event' && x[2].id === 'knife'), `${who} 拉过电闸`); c.ok(w[0] === 0 && count(l, 'alarm') === 1 && at(l, 'big:ring')?.[2]?.why === 'took', `${who} 一次就拿对（第 ${w[1] + 1} 只），拿对才响铃`); c.ok(q.roof && Math.abs(q.roof[0]) < 0.4 && q.roof[1] > 1.6 && q.roof[2] < 0 && q.roof[2] > -5, `${who} 绑在车顶上 ${JSON.stringify(q.roof)}`); if (r.errors.length) c.ok(false, who + ' ' + r.errors.join());
        n.push(`${(at(l, 'big:home')?.[1] - at(l, 'big:open')?.[1]).toFixed(1)}/${q.grabs}`);
      } c.say(`开门到上车几秒/被抓几次：${n.join(' ')}`); await c.shot('big-eye');
    },
  },
  {
    id: 'big-eye-guess', async run(c) { // 亮着灯硬猜：错三次就响铃
      await c.start({ ...BIG, seed: 11 }); await c.log(EV); const t0 = await c.look((S) => S.time); await c.go({ skill: 'good', only: ['big'], big: { guess: 2 }, max: 60 }, () => __big.job().wrong >= 2);
      const a = await c.look((S) => { const V = globalThis.__vr, n = S.time, candy = (it) => it.name === '玻璃糖' || it.name === 'Glass Candy'; for (let i = 0; i < 60; i++) V.step(1 / 30); const l = [...S.items.loose.map((q) => q.item), ...S.player.bag].filter(candy); return { time: n, t: S.t, alarm: S.alarm, wrong: __big.job().wrong, candy: l.length, price: l.map((q) => [Math.round(S.take.worth(q)), Math.round(S.take.price('cash'))]) }; });
      c.say(JSON.stringify(a)); c.ok(a.wrong === 2 && !a.alarm, '错两次还没响铃'); c.ok(t0 - a.time > a.t - 2 + 19, `一次扣 10 秒（开场 ${t0.toFixed(0)} 秒，过了 ${(a.t - 2).toFixed(0)} 秒，剩 ${a.time.toFixed(0)} 秒）`); c.ok(a.candy === 2 && a.price.every(([p, q]) => Math.abs(p - q) <= 1), `碎出两把玻璃糖，一把值一捆钞票（${JSON.stringify(a.price)}）`);
      const p = await c.look((S) => { // 第三次：人站远一点，看糖掉在地上、走过去捡
        const V = globalThis.__vr, B = __big.job(), P = S.player, T = B.tray.position, q = B.spot, o = { bag: P.bag.length }; V.input.bot = null; P.pos.set(T.x + q.dx * 4, 0, T.z + q.dz * 4); B._smash(B.eyes.find((e) => !e.real && !e.gone)); for (let i = 0; i < 45; i++) V.step(1 / 30); const l = S.items.loose.find((x) => x.h.mesh && x.type === 'cash'); o.ground = !!l?.rest; if (l) { P.pos.set(l.x, 0, l.z); for (let i = 0; i < 30; i++) V.step(1 / 30); o.more = P.bag.length - o.bag; o.left = !!l.h.mesh.parent; } return o;
      }); c.ok(p.ground && p.more === 1 && !p.left, `糖掉在地上，走过去就捡进背包 ${JSON.stringify(p)}`);
      const l = await c.look(() => __log); c.ok(at(l, 'big:ring')?.[2]?.why === 'wrong' && count(l, 'alarm') === 1, '第三次拿错，铃直接响'); await c.go({ skill: 'good', only: ['big'], big: { guess: 3 }, max: 60 }, () => __big.job().phase === 'home'); c.ok(await c.look(() => __big.job().phase === 'home'), '响了铃照样能拿到真的送上车');
    },
  },
  {
    id: 'big-eye-dark', async run(c) { // 黑里：真假两种光、机关全停、放大镜、逃跑时再拉一次
      await c.start({ ...BIG, seed: 11 }); await c.look(READY);
      const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }, o = {}; step(10); o.lit = B.eyes.map((e) => +e.k.toFixed(2)); o.look0 = [+B.gx.toFixed(2)]; B._pull(); step(30); o.dim = +S.light.dimK.toFixed(2); o.power = S.haz.on; const lo = B.eyes.map(() => 9), hi = B.eyes.map(() => 0); let blinks = 0, was = false, las = 0; const P = S.player, c0 = B.tray.position; P.pos.set(c0.x - 1.3, 0, c0.z - 1); step(20); const g0 = B.gx; P.pos.set(c0.x + 0.2, 0, c0.z - 1.5); step(20); o.gaze = +(B.gx - g0).toFixed(2);
        step(150, () => { B.eyes.forEach((e, i) => { lo[i] = Math.min(lo[i], e.k); hi[i] = Math.max(hi[i], e.k); }); if (B.shut && !was) blinks++; was = !!B.shut; if (S.haz.lasers.some((l) => l.on)) las++; }); o.swing = B.eyes.map((e, i) => +(hi[i] - lo[i]).toFixed(2)); o.real = B.real; o.blinks = blinks; o.las = las; o.half = B.kn.pop; let n = 0; while (B.dark.on && n++ < 300) V.step(1 / 30); step(45); o.back = +S.light.dimK.toFixed(2); o.on = S.haz.on; o.alarm = S.alarm; return o;
      }); c.say(JSON.stringify(r)); c.ok(new Set(r.lit).size === 1, '亮着灯九只光一样'); c.ok(r.dim < 0.2 && !r.power && r.las === 0, `场景光压到 ${r.dim}，激光摄像头全停`); c.ok(r.swing[r.real] < 0.05 && r.swing.every((v, i) => i === r.real || v > 0.3), '真的光稳，其余八只都在闪'); c.ok(r.blinks >= 2 && Math.abs(r.gaze) > 0.2, `真的 5 秒眨 ${r.blinks} 次，眼神跟着人走`); c.ok(r.half && r.on && r.back > 0.9, '中途弹回一半，到点亮回来');
      const h = await c.look((S) => { // 逃跑时再拉一次：四米外看丢
        const V = globalThis.__vr, B = __big.job(), P = S.player, o = {}; B._take(B.real); for (let i = 0; i < 20; i++) V.step(1 / 30); P.pos.set(B.kn.x, 0, B.kn.z); const g = S.guards.spawn('guard', P.pos.x + 7, P.pos.z, { state: 'chase' }); for (let i = 0; i < 4; i++) V.step(1 / 30); o.can = B.pull.ready(B.pull); B._pull(); const x = P.pos.x, z = P.pos.z; P.pos.set(x - 6.5, 0, z + 0.6); let bad = 0; for (let i = 0; i < 150; i++) { V.step(1 / 30); if (Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 3.5) bad++; } o.bad = bad; o.near = +Math.hypot(g.x - x, g.z - z).toFixed(1); o.held = B.phase; o.left = B.kn.n; o.beam = B.fan.mesh.visible; B.dark.rise(); for (let i = 0; i < 90; i++) V.step(1 / 30); o.after = +Math.hypot(g.x - P.pos.x, g.z - P.pos.z).toFixed(1); o.again = B.pull.ready(B.pull); return o;
      }); c.say(JSON.stringify(h)); c.ok(h.can === 1 && h.left === 0 && h.again === 2, '响铃以后还能再拉一次，只有一次'); c.ok(h.bad === 0 && h.near < 2.2, `黑着的 5 秒他找错地方（离最后看见的地方 ${h.near} 米）`); c.ok(h.after < 5 || h.held !== 'move', `灯一亮又追上来（${h.after} 米）`); c.ok(h.beam, '抱着的时候照亮前面');
      await c.start({ ...BIG, seed: 11, kit: 'loupe' }); await c.look(READY); const k = await c.look((S) => { const V = globalThis.__vr; for (let i = 0; i < 10; i++) V.step(1 / 30); const B = __big.job(); return { halo: !!B.halo && B.halo.visible, has: !!S.run.kit.has.loupe, goal: B.goal()?.ic }; }); c.ok(k.has && k.halo && k.goal !== 'ev_blackout', `带放大镜：真的那只有光圈，不用拉闸 ${JSON.stringify(k)}`);
    },
  },
  {
    id: 'big-eye-hit', async run(c) { // 被扑第一下：闪白光；第二下照常掉
      await c.start({ ...BIG, seed: 11 }); await c.look(READY);
      const r = await c.look((S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, o = { hearts: P.hearts }; B._take(B.real); for (let i = 0; i < 15; i++) V.step(1 / 30); const g = S.guards.spawn('guard', P.pos.x - 1.3, P.pos.z, { state: 'chase' }), g2 = S.guards.spawn('guard', P.pos.x - 1.2, P.pos.z - 0.9, { state: 'chase' }); for (let i = 0; i < 90 && B.shield; i++) V.step(1 / 30); o.stun = [g.stun, g2.stun].map((v) => +v.toFixed(1)); o.held = B.phase; o.wide = +B.wide.toFixed(1); o.grabs = S.run.grabs; o.left = P.hearts; return o; });
      c.say(JSON.stringify(r)); c.ok(r.held === 'move' && r.grabs === 0 && r.left === r.hearts, '眼睛没掉，人没被抓'); c.ok(r.stun.every((v) => v > 1.8), `身边的保安都捂眼（${r.stun.join('、')} 秒）`); await c.shot('big-eye-hit');
      const d = await c.look((S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot; for (const g of S.guards.list) g.stun = 9; b.throw = true; V.step(1 / 30); b.throw = false; for (let i = 0; i < 20; i++) V.step(1 / 30); const o = { st: B.st, held: !!P.held }; P.pos.set(B.pos.x - 0.7, 0, B.pos.z); P.yaw = Math.PI / 2; for (let i = 0; i < 20; i++) { b.action = true; V.step(1 / 30); } b.action = false; o.again = B.phase; return o; }); c.ok(d.st === 'set' && !d.held && d.again === 'move', `放下、再抱起来 ${JSON.stringify(d)}`);
    },
  },
  {
    id: 'big-eye-road', async run(c) { // 真存档的那一晚：装上车、开走、撤离、结算、进下一章
      let home = 0; for (let seed = 4242; seed < 4245 && !home; seed++) { // 路上难，机器人不是每晚都逃得掉：最多三晚；没逃掉的那晚也看一眼账对不对。装备按打到这一章该有的给，和 bot-escape 一样
        const a = await c.page.evaluate(async (seed) => {
          const V = globalThis.__vr, { fresh: F } = await import('/src/game/fresh.js'), d = F(9); d.stat.runs = 28; d.stat.wins = 25; d.look.gift = 2; d.story.ch = 3; d.story.got = { coin: 1, bell: 1 }; d.story.staff = ['aman', 'accountant']; d.street.shops.noodle = 1; const { fairGear } = await import('/src/game/eco.js'); d.gear = fairGear(3); V.state.load(d); V.state._swap(V.state.d); const { blank } = await import('/src/game/night.js');
          await V.startRun(blank({ place: 'jewel', kind: 'big', seed })); const S = V.cur, B = S.mods.list.find((m) => m.which); return { phase: B?.phase, which: B?.which, mods: S.run.mods.heist };
        }, seed); c.say(JSON.stringify(a)); c.ok(a.which === 'eye' && a.phase === 'wait', '真存档进大活那晚，左眼在猫头里'); await c.go({ skill: 'normal', only: ['big'], max: 110 }, () => __big.job().phase === 'home');
        const h = await c.page.evaluate(async () => {
          const V = globalThis.__vr, S = V.cur, run = S.run; for (let i = 0; i < 40; i++) V.step(1 / 30); S.leave('door'); for (let i = 0; i < 3000 && !(V.name === 'escape' && !V.switching); i++) { V.step(1 / 30); if (V.switching || i % 60 === 0) await new Promise((r) => setTimeout(r, V.switching ? 25 : 0)); }
          const E = V.cur, roof = !!E.scene.getObjectByName('onroof'), fin = V.finishEscape.bind(V); V.finishEscape = async () => {}; const o = globalThis.__bots.run({ skill: 'normal', max: 200 }); V.finishEscape = fin; const st = V.state, old = st.settle; let show = []; st.settle = (r) => { const q = old.call(st, r); show = st.d.street.show.map((x) => x.k + (x.id ? ':' + x.id : '')); return q; }; V.ask = async () => false; await fin(run); delete V.ask; delete st.settle; const d = st.d; return { roof, escaped: run.escaped, errors: o.errors, got: Object.keys(d.story.got), ch: d.story.ch, show, name: V.name };
        }); c.say(JSON.stringify(h)); c.ok(h.roof, '撤离时左眼在车顶'); c.ok(!h.errors.length, `种子 ${seed} ${h.escaped ? '逃掉了' : '没逃掉'}，没报错`); if (!h.escaped) { c.ok(!h.got.includes('eye') && h.ch === 3, '没逃掉：不算到手，还在这一章'); continue; } home = 1; c.ok(h.got.includes('eye') && h.ch === 4 && h.show.includes('part:eye'), '结算：到手、进第四章、排上装真货那段'); c.ok(h.name === 'street', '回到老街');
      } c.ok(home, '三晚里带回家过一次');
    },
  },
  {
    id: 'big-eye-draw', draw: true, async run(c) { // 带画面：绘制次数、有没有中途编译着色器
      await c.start({ ...BIG, seed: 11 }); const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, R = V.engine.renderer, B = __big.job(), q = B.spot, P = S.player, step = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, out = { calls: 0, tris: 0, p0: R.info.programs.length, seen: [] }; P.pos.set(q.fx + q.dx, 0, q.fz + q.dz);
        const look = (tag) => { R.info.autoReset = false; R.info.reset(); V.engine.render(S.scene, S.camera, 0.016); out.calls = Math.max(out.calls, R.info.render.calls); out.tris = Math.max(out.tris, R.info.render.triangles); out.seen.push(`${tag} ${R.info.render.calls}/${(R.info.render.triangles / 1e4).toFixed(1)}万/${R.info.programs.length}`); R.info.autoReset = true; };
        const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; step(30); look('门前'); b.action = true; for (let i = 0; i < 90 && B.phase === 'wait'; i++) step(1); b.action = false; step(40); look('舌头上'); B._pull(); step(20); look('黑了'); B._smash(B.eyes.find((e) => !e.real)); step(4); look('碎一只'); V.input.bot = null; let k = 0; globalThis.__bots.run({ skill: 'normal', only: ['big'], leave: 'never', max: 90, each: () => { if (k++ % 40 === 0) look(B.st + (B.dark.on ? '黑' : '')); return B.phase === 'home' && k > 60 && B.t > 1.2; } }); step(20); look('上车'); return out;
      }); c.say(r.seen.join(' · ')); c.ok(r.seen.at(-1).endsWith('/' + r.p0), `没有中途编译新着色器（一直 ${r.p0} 个）`); c.ok(r.calls < 260, `一帧最多 ${r.calls} 次绘制 < 260`); c.ok(r.tris < 6e5, `最多 ${(r.tris / 1e4).toFixed(1)} 万三角 < 60 万`);
    },
  },
];

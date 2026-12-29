// 大活二 · 金铃铛（储蓄银行）。跑法：node tools/bot-story.mjs bell --v（或单写 big-bell / big-bell-loud / big-bell-leak / big-bell-hit / big-bell-road / big-bell-draw）
const BIG = { place: 'savings', plan: { big: 'bell', jackOff: true, cuts: false } }, EV = ['big:open', 'big:out', 'big:ring', 'big:home', 'big:lost', 'alarm', 'grabbed', 'noise', 'dropped'];
const count = (l, k) => l.filter((x) => x[0] === k).length, at = (l, k) => l.find((x) => x[0] === k);
const HOME = (S) => { const B = __big.job(); return B.phase === 'home' && (B.__h = (B.__h || 0) + 1) > 45; };
const CARGO = (S) => ({ list: S.run.cargo.map((x) => [x.type, x.value, x.slots]), home: S.run.bigHome, roof: __big.roofAt(), used: S.van.used, value: S.van.value, grabs: S.run.grabs });
/** 站到铃铛跟前：开门、等它放稳 */
const READY = (S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, q = B.spot, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; P.pos.set(q.fx + q.dx * 0.9, 0, q.fz + q.dz * 0.9); for (let i = 0; i < 120 && B.phase === 'wait'; i++) { b.action = true; V.step(1 / 30); } b.action = false; P.pos.set(q.fx + q.dx * 3, 0, q.fz + q.dz * 3); for (let i = 0; i < 90 && B.st !== 'set'; i++) V.step(1 / 30); return { phase: B.phase, st: B.st, alarm: S.alarm }; };

export default [
  {
    id: 'big-bell', async run(c) { // 塞严了再抱：一路安静到大厅，过正门感应器才响
      const secs = []; for (const skill of ['good', 'normal', 'slow']) for (const seed of c.seeds) {
        await c.start({ ...BIG, seed: seed * 37 }); await c.log(EV); await c.look((S) => S.bus.on('big:ring', () => { const V = S.van.at, P = S.player.pos; globalThis.__far = Math.hypot(P.x - V.x, P.z - V.rear); }));
        const r = await c.go({ skill, seed, only: ['big'], max: 100 }, HOME), l = await c.look(() => __log), q = await c.look(CARGO), who = `${skill}#${seed}`, far = await c.look(() => +globalThis.__far?.toFixed(1)); if (!c.ok(q.home && q.list.some((x) => x[0] === 'part' && x[1] === 0 && x[2] === 0), `${who} 铃铛上了车，0 元、不占格`)) c.say(JSON.stringify({ r, l: l.filter((x) => x[0] !== 'noise'), q }));
        c.ok(q.list.some((x) => x[0] !== 'part' && x[1] > 0 && x[2] === 0), `${who} 塞的那袋照付、不占格（${JSON.stringify(q.list)}）`); c.ok(count(l, 'alarm') === 1 && at(l, 'big:ring')?.[2]?.why === 'gate', `${who} 铃只响一次，过正门才响（离车 ${far} 米）`); c.ok(q.roof && Math.abs(q.roof[0]) < 0.4 && q.roof[1] > 1.8 && q.roof[2] < 0 && q.roof[2] > -5, `${who} 绑在车顶上 ${JSON.stringify(q.roof)}`); if (r.errors.length) c.ok(false, who + ' ' + r.errors.join());
        secs.push([+(at(l, 'big:home')[1] - at(l, 'big:open')[1]).toFixed(1), q.grabs]);
      }
      c.say(`开门到上车几秒、被抓几次：${secs.map((x) => x.join('/')).join(' ')}`); await c.shot('big-bell');
    },
  },
  {
    id: 'big-bell-loud', async run(c) { // 不塞直接抱：当场响，纯追逐
      const n = []; for (const skill of ['good', 'normal']) for (const seed of c.seeds) {
        await c.start({ ...BIG, seed: seed * 37 }); await c.log(EV); await c.go({ skill, seed, only: ['big'], big: { loud: true }, max: 110 }, HOME); const l = await c.look(() => __log), q = await c.look(CARGO), who = `${skill}#${seed}`;
        c.ok(count(l, 'alarm') === 1 && at(l, 'big:ring')?.[2]?.why === 'loud', `${who} 一抱起来就响，只响一次`); if (!c.ok(q.home, `${who} 照样能送上车`)) c.say(JSON.stringify(l.filter((x) => x[0] !== 'noise'))); n.push(`${(at(l, 'big:home')?.[1] - at(l, 'alarm')[1]).toFixed(1)}秒/抓${q.grabs}`);
      } c.say('铃响到上车：' + n.join(' ')); await c.shot('big-bell-loud');
    },
  },
  {
    id: 'big-bell-leak', async run(c) { // 塞半满、一路快走：漏、叮当、放下再塞
      await c.start({ ...BIG, seed: 11 }); const a = await c.look(READY); c.ok(a.st === 'set' && !a.alarm, '铃铛出来放稳了，还没响'); await c.log(EV);
      const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, o = {}, b = V.input.bot, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(); V.step(1 / 30); } }, face = () => { P.pos.set(B.pos.x, 0, B.pos.z + 0.95); P.yaw = Math.PI; }, tap = () => { b.action = true; step(1); b.action = false; step(20); };
        P.bag.length = 0; P._weigh(); for (let i = 0; i < 12; i++) P.stow(S.take.make('cash', { kind: 'rack', how: 'shelf' })); face(); step(2); o.tip = [S.interact.cur?.verb, S.interact.cur?.tap]; tap(); o.fill = +B.fill.toFixed(2); o.bag = P.bag.length; step(10); tap(); o.fill2 = +B.fill.toFixed(2); o.bag2 = P.bag.length;
        b.action = true; step(24); b.action = false; o.phase = B.phase; o.rung = B.rung; let n = 0; const V0 = S.grid.start; P.pos.set(V0.x, 0, V0.z); B.rung = true; /* 大厅里地方宽，先别让感应器、装卸区管 */ const tail = B.tail; B.tail = () => 99; while (B.phase === 'move' && B.fill > 0.3 && n++ < 600) { b.move.x = Math.sin(n / 9); b.move.y = Math.cos(n / 9); b.run = true; B.dT = 0; V.step(1 / 30); } B.rung = false; o.low = +B.fill.toFixed(2); o.secs = +(n / 30).toFixed(1); b.move.x = b.move.y = 0; b.run = false; o.dropped = S.items.loose.filter((l) => l.type === 'cash').length; o.jingle = __log.filter((x) => x[0] === 'noise').length; o.alarm = S.alarm; o.speed = +P.speed.toFixed(1);
        b.throw = true; step(2); b.throw = false; step(30); o.set = [B.phase, B.st, !!P.held]; const f = B.fill; step(60); o.still = f === B.fill; face(); step(3); if (B._paper()) tap(); o.again = +B.fill.toFixed(2); return o;
      }); c.say(JSON.stringify(r)); c.ok(r.fill === 0.5 && r.bag === 2 && r.fill2 === 0.6 && r.bag2 === 0, '点一下塞十捆，再点把剩下两捆也塞进去'); c.ok(r.phase === 'move' && !r.rung, '按住抱起来，没响'); c.ok(r.dropped >= 2 || r.again > r.low, `漏下来的钞票掉在地上（${r.dropped} 捆还在地上）`); c.ok(r.jingle >= 1 && !r.alarm, `半满以下叮当响 ${r.jingle} 声，还没拉铃`); c.ok(r.set[0] === 'rest' && r.set[1] === 'set' && !r.set[2] && r.still, '点抛键轻轻放下，放着不漏'); c.ok(r.again >= r.low, `放下还能接着塞（${r.low} → ${r.again}）`);
    },
  },
  {
    id: 'big-bell-hit', async run(c) { // 被扑第一下：扣在保安头上
      await c.start({ ...BIG, seed: 11 }); await c.look(READY); await c.log(EV);
      const r = await c.look((S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = { hearts: P.hearts }; P.pos.set(B.pos.x, 0, B.pos.z + 0.95); B._lift(); for (let i = 0; i < 20; i++) V.step(1 / 30); const g = S.guards.spawn('guard', P.pos.x, P.pos.z + 1.3, { state: 'chase' }); g.state = 'chase'; for (let i = 0; i < 90 && B.st === 'held'; i++) V.step(1 / 30); o.st = B.st; o.stun = +g.stun.toFixed(1); let far = 9; for (let i = 0; i < 14; i++) { V.step(1 / 30); far = Math.min(far, Math.hypot(B.at.x - g.x, B.at.z - g.z) + Math.abs(B.at.y - 1.12)); } o.onHead = +far.toFixed(2); for (let i = 0; i < 75; i++) { P.inv = Math.max(P.inv, 0.2); V.step(1 / 30); } o.after = B.st; o.near = +Math.hypot(B.pos.x - P.pos.x, B.pos.z - P.pos.z).toFixed(2); o.grabs = S.run.grabs; o.left = P.hearts; o.held = !!P.held; return o; });
      c.say(JSON.stringify(r)); c.ok(r.st === 'helm' && r.onHead < 0.12 && r.stun > 2.5, '铃铛扣在保安头上，他晕着'); c.ok(r.grabs === 0 && r.left === r.hearts && !r.held, '人没被抓'); c.ok(r.after === 'set' && r.near < 1.3, `铃铛滚回脚边（${r.near} 米）`); await c.shot('big-bell-hit');
      await c.look((S) => { for (const g of S.guards.list) if (g.stun > 0) g.stun = 12; }); /* 上面干等了两秒半，补给他 */ await c.go({ skill: 'normal', only: ['big'], big: { loud: true }, max: 80 }, () => __big.job().phase === 'home'); c.ok(await c.look(() => __big.job().phase === 'home'), '再抱起来，还是上了车');
    },
  },
  {
    id: 'big-bell-road', async run(c) { // 真存档的那一晚：装上车、开走、撤离、结算、进下一章
      let home = 0; for (let seed = 4242; seed < 4245 && !home; seed++) { // 路上难，机器人不是每晚都逃得掉：最多三晚；没逃掉的那晚也看一眼账对不对。装备按打到这一章该有的给，和 bot-escape 一样
        const a = await c.page.evaluate(async (seed) => {
          const V = globalThis.__vr, { fresh: F } = await import('/src/game/fresh.js'), d = F(9); d.stat.runs = 18; d.stat.wins = 16; d.look.gift = 2; d.story.ch = 2; d.story.got = { coin: 1 }; d.story.staff = ['aman']; d.street.shops.noodle = 1; const { fairGear } = await import('/src/game/eco.js'); d.gear = fairGear(2); V.state.load(d); V.state._swap(V.state.d); const { blank } = await import('/src/game/night.js');
          await V.startRun(blank({ place: 'savings', kind: 'big', seed })); const S = V.cur, B = S.mods.list.find((m) => m.which); return { phase: B?.phase, which: B?.which, cuts: S.run.hand?.cutOrder, mods: S.run.mods.heist };
        }, seed); c.say(JSON.stringify(a)); c.ok(a.which === 'bell' && a.phase === 'wait', '真存档进大活那晚，铃铛在猫头里'); await c.go({ skill: 'normal', only: ['big'], max: 110 }, () => __big.job().phase === 'home');
        const h = await c.page.evaluate(async () => {
          const V = globalThis.__vr, S = V.cur, run = S.run; for (let i = 0; i < 40; i++) V.step(1 / 30); S.leave('door'); for (let i = 0; i < 3000 && !(V.name === 'escape' && !V.switching); i++) { V.step(1 / 30); if (V.switching || i % 60 === 0) await new Promise((r) => setTimeout(r, V.switching ? 25 : 0)); }
          const E = V.cur, roof = !!E.scene.getObjectByName('onroof'), fin = V.finishEscape.bind(V); V.finishEscape = async () => {}; const o = globalThis.__bots.run({ skill: 'normal', max: 200 }); V.finishEscape = fin; const st = V.state, old = st.settle; let show = []; st.settle = (r) => { const q = old.call(st, r); show = st.d.street.show.map((x) => x.k + (x.id ? ':' + x.id : '')); return q; }; V.ask = async () => false; await fin(run); delete V.ask; delete st.settle; const d = st.d; return { roof, escaped: run.escaped, errors: o.errors, got: Object.keys(d.story.got), ch: d.story.ch, show, name: V.name };
        }); c.say(JSON.stringify(h)); c.ok(h.roof, '撤离时铃铛在车顶'); c.ok(!h.errors.length, `种子 ${seed} ${h.escaped ? '逃掉了' : '没逃掉'}，没报错`); if (!h.escaped) { c.ok(!h.got.includes('bell') && h.ch === 2, '没逃掉：不算到手，还在这一章'); continue; } home = 1; c.ok(h.got.includes('bell') && h.ch === 3 && h.show.includes('part:bell'), '结算：到手、进第三章、排上装真货那段'); c.ok(h.name === 'street', '回到老街');
      } c.ok(home, '三晚里带回家过一次');
    },
  },
  {
    id: 'big-bell-draw', draw: true, async run(c) { // 带画面：绘制次数、有没有中途编译着色器
      await c.start({ ...BIG, seed: 11 }); const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, R = V.engine.renderer, B = __big.job(), q = B.spot, P = S.player, step = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, out = { calls: 0, tris: 0, p0: R.info.programs.length, seen: [] }; P.pos.set(q.fx + q.dx, 0, q.fz + q.dz);
        const look = (tag) => { R.info.autoReset = false; R.info.reset(); V.engine.render(S.scene, S.camera, 0.016); out.calls = Math.max(out.calls, R.info.render.calls); out.tris = Math.max(out.tris, R.info.render.triangles); out.seen.push(`${tag} ${R.info.render.calls}/${(R.info.render.triangles / 1e4).toFixed(1)}万/${R.info.programs.length}`); R.info.autoReset = true; };
        const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; step(30); look('门前'); b.action = true; for (let i = 0; i < 90 && B.phase === 'wait'; i++) step(1); b.action = false; step(40); look('舌头上'); V.input.bot = null; let k = 0; globalThis.__bots.run({ skill: 'normal', only: ['big'], leave: 'never', max: 90, each: () => { if (k++ % 40 === 0) look(B.st); return B.phase === 'home' && k > 60 && B.t > 1.2; } }); step(20); look('上车'); return out;
      }); c.say(r.seen.join(' · ')); c.ok(r.seen.at(-1).endsWith('/' + r.p0), `没有中途编译新着色器（一直 ${r.p0} 个）`); c.ok(r.calls < 260, `一帧最多 ${r.calls} 次绘制 < 260`); c.ok(r.tris < 6e5, `最多 ${(r.tris / 1e4).toFixed(1)} 万三角 < 60 万`);
    },
  },
];

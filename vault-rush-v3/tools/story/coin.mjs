// 大活一 · 开市金币。跑法：node tools/bot-story.mjs coin --v（或单写 big-coin / big-coin-hit / big-fail / big-coin-draw）
const BIG = { plan: { big: 'coin', jackOff: true, cuts: false } }, EV = ['big:open', 'big:out', 'big:ring', 'big:home', 'big:lost', 'alarm', 'grabbed'];
const count = (l, k) => l.filter((x) => x[0] === k).length, at = (l, k) => l.find((x) => x[0] === k)?.[1];
/** 用一份“第一章该教的都教完了”的真存档进大活那晚，和玩家在地图上点那张卡一样 */
const NIGHT = async (fresh) => {
  const V = globalThis.__vr; if (fresh) { const { fresh: F } = await import('/src/game/fresh.js'), d = F(9); d.stat.runs = 9; d.stat.wins = 8; d.look.gift = 2; const { fairGear } = await import('/src/game/eco.js'); d.gear = fairGear(1); V.state.load(d); V.state._swap(V.state.d); /* 盘上也换掉：前一个剧本存过的那份更新，会被当成别的标签页写的抢回来 */ } const { blank } = await import('/src/game/night.js');
  await V.startRun(blank({ place: 'corner', kind: 'big', seed: 4242 })); const S = V.cur, B = S.mods.list.find((m) => m.which); return { ease: S.run.plan.ease, first: S.guards.plan.first, time: S.time, phase: B?.phase, say: document.querySelector('.toast')?.textContent || '', mods: S.run.mods.heist };
};

export default [
  {
    id: 'big-coin', async run(c) {
      const secs = []; for (const skill of ['good', 'normal', 'slow']) for (const seed of c.seeds) {
        await c.start({ ...BIG, seed: seed * 37 }); await c.log(EV); const r = await c.go({ skill, seed, only: ['big'], max: 90 }, (S) => { const B = __big.job(); return B.phase === 'home' && (B.__h = (B.__h || 0) + 1) > 45; }), l = await c.look(() => __log), q = await c.look((S) => ({ cargo: S.run.cargo.filter((x) => x.type === 'part').map((x) => [x.value, x.slots]), home: S.run.bigHome, roof: __big.roofAt(), alarm: S.alarm }));
        const who = `${skill}#${seed}`; if (!c.ok(q.home && q.cargo.length === 1 && q.cargo[0][0] === 0 && q.cargo[0][1] === 0, `${who} 金币上了车，0 元、不占格`)) c.say(JSON.stringify({ r, l })); c.ok(count(l, 'alarm') === 1 && count(l, 'big:ring') === 1, `${who} 铃只响一次`); c.ok(q.roof && Math.abs(q.roof[0]) < 0.4 && q.roof[1] > 1.8 && q.roof[2] < 0 && q.roof[2] > -5, `${who} 绑在车顶上（离车中线、最低点高、离车尾 ${JSON.stringify(q.roof)}）`); if (r.errors.length) c.ok(false, who + ' ' + r.errors.join());
        secs.push(+(at(l, 'big:home') - at(l, 'big:open')).toFixed(1));
      }
      c.say(`开门到上车 ${secs.join(' ')} 秒`); await c.shot('big-coin');
    },
  },
  {
    id: 'big-coin-road', async run(c) { // 装上车、开走、撤离、结算：那一件真的到手，进下一章，员工来上班
      const a = await c.page.evaluate(NIGHT, true); c.say(JSON.stringify(a)); c.ok(a.mods.includes('big/coin') && a.phase === 'wait' && a.ease === 0, '真存档进大活那晚，金币在猫头里'); await c.go({ skill: 'normal', only: ['big'], max: 90 }, () => __big.job().phase === 'home');
      const h = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, run = S.run; for (let i = 0; i < 40; i++) V.step(1 / 30); S.leave('door'); for (let i = 0; i < 3000 && !(V.name === 'escape' && !V.switching); i++) { V.step(1 / 30); if (V.switching || i % 60 === 0) await new Promise((r) => setTimeout(r, V.switching ? 25 : 0)); }
        const E = V.cur, roof = !!E.scene.getObjectByName('onroof'), mods = E.mods.list.map((m) => m.id), fin = V.finishEscape.bind(V); V.finishEscape = async () => {}; const o = globalThis.__bots.run({ skill: 'normal', max: 200 }); V.finishEscape = fin; const st = V.state, old = st.settle; let show = []; st.settle = (r) => { const q = old.call(st, r); show = st.d.street.show.map((x) => x.k + (x.id ? ':' + x.id : '')); return q; }; V.ask = async () => false; /* 没逃掉会问要不要从路上再来，没人点就一直挂着 */ await fin(run); delete V.ask; delete st.settle;
        const d = st.d; return { roof, mods, escaped: run.escaped, errors: o.errors, secs: +run.roadSecs.toFixed(0), got: Object.keys(d.story.got), staff: d.story.staff, ch: d.story.ch, show, name: V.name };
      }); c.say(JSON.stringify(h)); c.ok(h.mods.includes('big/onroof') && h.roof, '撤离时金币立在车顶'); c.ok(h.escaped && !h.errors.length, '逃掉了'); c.ok(h.got.includes('coin') && h.ch === 2 && h.show.includes('part:coin') && h.staff.length === 1, '结算：到手、进第二章、排上装真货那段、来了一位员工'); c.ok(h.name === 'street', '回到老街');
    },
  },
  {
    id: 'big-coin-hit', async run(c) { // 推着的时候从背后来一个保安
      await c.start({ ...BIG, seed: 11 }); await c.log(EV); await c.go({ skill: 'normal', only: ['big'], max: 30 }, () => __big.job().phase === 'move' && __big.job().v > 2);
      const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, o = { hearts: P.hearts }; V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; const g = S.guards.spawn('guard', P.pos.x - Math.sin(P.yaw) * 1.4, P.pos.z - Math.cos(P.yaw) * 1.4, { state: 'chase' }); g.state = 'chase';
        for (let i = 0; i < 90 && B.phase === 'move'; i++) V.step(1 / 30); o.phase = B.phase; o.st = B.st; o.stun = +g.stun.toFixed(1); for (let i = 0; i < 40; i++) V.step(1 / 30); o.flat = B.st; o.solid = B.c.on; o.grabs = S.run.grabs; o.left = P.hearts; o.held = !!P.held; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.phase === 'rest' && r.flat === 'flat', '金币替人挡了一下，倒在地上'); c.ok(r.grabs === 0 && r.left === r.hearts, '人没被抓、没掉命'); c.ok(r.solid, '躺着的金币是盾，保安得绕路');
      const s = await c.go({ skill: 'normal', only: ['big'], max: 60 }, () => __big.job().phase === 'home'); c.ok(await c.look(() => __big.job().phase === 'home'), `扶起来接着推，还是上了车（又花 ${s.secs} 秒）`); const l = await c.look(() => __log); c.ok(count(l, 'alarm') === 1, '铃还是只响过一次');
    },
  },
  {
    id: 'big-coin-press', async run(c) { // 朝着保安滚过去
      await c.start({ ...BIG, seed: 11 }); await c.go({ skill: 'normal', only: ['big'], max: 30 }, () => __big.job().phase === 'move' && __big.job().v > 2.5);
      const r = await c.look((S) => { const V = globalThis.__vr, B = __big.job(), P = S.player, s = Math.sin(B.yaw), k = Math.cos(B.yaw); const g = S.guards.spawn('guard', B.pos.x + s * 1.6, B.pos.z + k * 1.6, { state: 'chase' }); V.input.bot = { move: { x: s, y: -k }, run: false, action: false, throw: false, tool: false }; let low = 1; for (let i = 0; i < 30; i++) { V.step(1 / 30); low = Math.min(low, g.ch.root.scale.y); } const stun = g.stun; V.input.bot = null; for (let i = 0; i < 150; i++) { P.inv = 9; V.step(1 / 30); } return { low, stun: +stun.toFixed(1), back: +g.ch.root.scale.y.toFixed(2), grabs: S.run.grabs }; });
      c.say(JSON.stringify(r)); c.ok(r.low < 0.1 && r.stun > 1.5, '压成一张纸，趴着起不来'); c.ok(r.back === 1, '过几秒弹回原样'); c.ok(r.grabs === 0, '人没事');
    },
  },
  {
    id: 'big-fail', async run(c) { // 站着让保安抓到失手，下一晚再来
      const a = await c.page.evaluate(NIGHT, true); c.ok(a.ease === 0, '头一回：没放宽'); await c.go({ skill: 'normal', only: ['big'], max: 40 }, () => __big.job().phase === 'move'); await c.log(EV);
      const r = await c.look((S) => { const V = globalThis.__vr; V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; for (let i = 0; i < 30 * 90 && S.phase === 'play'; i++) V.step(1 / 30); V.input.bot = null; return { phase: S.phase, grabs: S.run.grabs, home: S.run.bigHome, cargo: S.run.cargo.some((q) => q.type === 'part'), busted: S.run.busted }; }); c.say(JSON.stringify(r)); c.ok(r.busted && r.grabs === 4 && !r.home && !r.cargo, '被抓四次失手，金币没到手'); const l = await c.look(() => __log); c.ok(count(l, 'big:lost') === 1, '发了 big:lost');
      const d = await c.page.evaluate(async () => { const V = globalThis.__vr; for (let i = 0; i < 3000 && !(V.name === 'street' && !V.switching); i++) { V.step(1 / 30); if (V.switching || i % 60 === 0) await new Promise((r) => setTimeout(r, V.switching ? 25 : 0)); } const s = V.state.d.story; return { name: V.name, ease: s.ease, got: Object.keys(s.got), ch: s.ch }; }); c.say(JSON.stringify(d)); c.ok(d.name === 'street' && d.ease.coin === 1 && !d.got.length && d.ch === 1, '回街：记一次放宽，不进下一章');
      const b = await c.page.evaluate(NIGHT, false); c.say(JSON.stringify(b)); c.ok(b.phase === 'wait', '再来一次：金币还在猫头里'); c.ok(b.ease === 1 && b.first === a.first - 1 && b.time > a.time + 5, `放宽了：第一波 ${a.first}→${b.first} 人，安静 ${a.time.toFixed(0)}→${b.time.toFixed(0)} 秒`); c.ok(/它们累了|tired/.test(b.say), `开场说：${b.say}`);
    },
  },
  {
    id: 'big-coin-draw', draw: true, async run(c) { // 带画面：绘制次数、有没有中途编译着色器
      await c.start({ ...BIG, seed: 11 }); const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, R = V.engine.renderer, B = __big.job(), q = B.spot, P = S.player, step = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, out = { calls: 0, tris: 0, p0: R.info.programs.length, seen: [] }; P.pos.set(q.fx + q.dx * 1, 0, q.fz + q.dz * 1);
        const look = (tag) => { R.info.autoReset = false; R.info.reset(); V.engine.render(S.scene, S.camera, 0.016); out.calls = Math.max(out.calls, R.info.render.calls); out.tris = Math.max(out.tris, R.info.render.triangles); out.seen.push(`${tag} ${R.info.render.calls}/${(R.info.render.triangles / 1e4).toFixed(1)}万/${R.info.programs.length}`); R.info.autoReset = true; };
        const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; step(30); look('门前'); b.action = true; for (let i = 0; i < 90 && B.phase === 'wait'; i++) step(1); b.action = false; step(12); look('张嘴'); step(20); look('伸舌'); step(20); look('滚走'); V.input.bot = null; let k = 0; globalThis.__bots.run({ skill: 'normal', only: ['big'], leave: 'never', max: 60, each: () => { if (k++ % 20 === 0) look('推' + B.phase); return B.phase === 'home' && k > 40 && B.t > 1.2; } }); step(20); look('上车'); return out;
      }); c.say(r.seen.join(' · ')); c.ok(r.seen.at(-1).endsWith('/' + r.p0), `没有中途编译新着色器（一直 ${r.p0} 个）`); c.ok(r.calls < 260, `一帧最多 ${r.calls} 次绘制 < 260`); c.ok(r.tris < 6e5, `最多 ${(r.tris / 1e4).toFixed(1)} 万三角 < 60 万`);
    },
  },
];

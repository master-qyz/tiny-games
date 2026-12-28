// 大活四 · 铜铭牌（中央银行）。跑法：node tools/bot-story.mjs plaque --v（或单写 big-plaque / -bold / -read / -hit / -road / -draw）
// 后三次大活的主线、开回家、带画面那三段写法一样，做成 main road draw 放在这里，whisker.mjs、paw.mjs 也用
export const EV = ['big:open', 'big:out', 'big:ring', 'big:home', 'big:lost', 'alarm', 'grabbed', 'noise', 'dropped', 'guard:down', 'smash'];
export const count = (l, k) => l.filter((x) => x[0] === k).length, at = (l, k) => l.find((x) => x[0] === k), plan = (big) => ({ big, jackOff: true, cuts: false });
export const HOME = (S) => { const B = __big.job(); return B.phase === 'home' && (B.__h = (B.__h || 0) + 1) > 45; };
export const CARGO = (S) => ({ list: S.run.cargo.map((x) => [x.type, x.value, x.slots]), home: S.run.bigHome, roof: __big.roofAt(), used: S.van.used, value: S.van.value, grabs: S.run.grabs, n: __big.job()?.n, alarm: S.alarm });
/** 站到猫头门前：开门、等东西出来放稳。st 等到它走到哪一步。顺手备两样：__hall 屋里一块四面空的地方（出生点在门外，不能用），__gone(g) 把保安请走 */
export const READY = (S, st) => {
  const B = __big.job(); globalThis.__gone = (g) => { g.state = 'gone'; g.x = g.z = 99; }; const G = S.grid, A = S.van.at, list = []; for (let z = A.rear + 5; z < A.rear + 26; z += 0.5) for (let x = A.x - 16; x <= A.x + 16; x += 0.5) if (!S.areas.at(x, z) && S.van.zone(x, z) === null && B.tail(x, z) > 9 && !G.resolve({ x, y: 0, z }, 1.9) && !G.resolve({ x, y: 0, z: z + 2.5 }, 1.6)) list.push({ x, z, d: Math.hypot(x - A.x, z - A.rear) + (G.los(x, z, x, z + 6.5, 0.5) && G.los(x, z, x, z + 3, 1) ? 0 : 50) }); globalThis.__hall = list.filter((q) => q.d > 7).sort((a, b) => a.d - b.d)[0] || G.start;
  const V = globalThis.__vr, P = S.player, q = B.spot, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; P.pos.set(q.fx + q.dx * 0.9, 0, q.fz + q.dz * 0.9); for (let i = 0; i < 150 && B.phase === 'wait'; i++) { b.action = true; V.step(1 / 30); } b.action = false; P.pos.set(q.fx + q.dx * 4.2, 0, q.fz + q.dz * 4.2); for (let i = 0; i < 120 && B.st !== st; i++) V.step(1 / 30); for (let i = 0; i < 10; i++) V.step(1 / 30); return { phase: B.phase, st: B.st, alarm: S.alarm };
};

/** 主线：三种手法、几个种子都要送得上车。max 秒数；more(c, l, q, who) 这一件自己再查几句 */
export const main = (which, place, { max = 110, big, more } = {}) => ({
  id: 'big-' + which, async run(c) {
    const secs = []; for (const skill of ['good', 'normal', 'slow']) for (const seed of c.seeds) {
      await c.start({ place, plan: plan(which), seed: seed * 37 }); await c.log(EV); await c.look((S) => S.bus.on('big:ring', () => { const V = S.van.at, P = S.player.pos; globalThis.__far = Math.hypot(P.x - V.x, P.z - V.rear); }));
      const r = await c.go({ skill, seed, only: ['big'], max, ...(big && { big }) }, HOME), l = await c.look(() => __log), q = await c.look(CARGO), who = `${skill}#${seed}`, far = await c.look(() => +globalThis.__far?.toFixed(1)); if (!c.ok(q.home && q.list.some((x) => x[0] === 'part' && x[1] === 0 && x[2] === 0), `${who} 上了车，0 元、不占格`)) c.say(JSON.stringify({ r, l: l.filter((x) => x[0] !== 'noise'), q, st: await c.look((S) => { const B = __big.job(), P = S.player.pos; return [B.phase, B.st, +P.x.toFixed(1), +P.z.toFixed(1)]; }) }).slice(0, 1400));
      c.ok(count(l, 'alarm') === 1, `${who} 铃只响一次（${at(l, 'big:ring')?.[2]?.why}，离车 ${far} 米）`); c.ok(q.roof && Math.abs(q.roof[0]) < 0.5 && q.roof[1] > 1.7 && q.roof[2] < 0.5 && q.roof[2] > -5, `${who} 绑在车顶上 ${JSON.stringify(q.roof)}`); if (r.errors.length) c.ok(false, who + ' ' + r.errors.join()); more?.(c, l, q, who); secs.push(`${(at(l, 'big:home')?.[1] - at(l, 'big:open')?.[1]).toFixed(1)}/${q.grabs}`);
    }
    c.say(`开门到上车几秒、被抓几次：${secs.join(' ')}`); await c.shot('big-' + which);
  },
});

/** 真存档的那一晚：装上车、开走、撤离、结算、进下一章。路上难，机器人不是每晚都逃得掉：最多三晚 */
export const road = (which, place, ch, got, max = 120) => ({
  id: `big-${which}-road`, async run(c) {
    let home = 0; for (let seed = 4242; seed < 4245 && !home; seed++) {
      const a = await c.page.evaluate(async ({ seed, which, place, ch, got }) => {
        const V = globalThis.__vr, { fresh: F } = await import('/src/game/fresh.js'), d = F(9); d.stat.runs = 10 * ch; d.stat.wins = 9 * ch; d.look.gift = 2; d.story.ch = ch; d.story.got = Object.fromEntries(got.map((k, i) => [k, i + 1])); d.street.shops.noodle = 1; const { fairGear } = await import('/src/game/eco.js'); d.gear = fairGear(ch); V.state.load(d); V.state._swap(V.state.d); const { blank } = await import('/src/game/night.js');
        await V.startRun(blank({ place, kind: 'big', seed })); const S = V.cur, B = S.mods.list.find((m) => m.which); return { phase: B?.phase, which: B?.which, mods: S.run.mods.heist };
      }, { seed, which, place, ch, got }); c.say(JSON.stringify(a)); c.ok(a.which === which && a.phase === 'wait', '真存档进大活那晚，它在猫头里'); await c.go({ skill: 'normal', only: ['big'], max }, () => __big.job().phase === 'home');
      const h = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, run = S.run; for (let i = 0; i < 40; i++) V.step(1 / 30); S.leave('door'); const t0 = performance.now(); for (let i = 0; i < 3000 && performance.now() - t0 < 60000 && !(V.name === 'escape' && !V.switching);) { if (V.switching) { await new Promise((r) => setTimeout(r, 30)); continue; } V.step(1 / 30); i++; if (i % 60 === 0) await new Promise((r) => setTimeout(r, 0)); }
        const E = V.cur, roof = !!E.scene.getObjectByName('onroof'), fin = V.finishEscape.bind(V); V.finishEscape = async () => {}; const o = globalThis.__bots.run({ skill: 'normal', max: 200 }); V.finishEscape = fin; const st = V.state, old = st.settle; let show = []; st.settle = (r) => { const q = old.call(st, r); show = st.d.street.show.map((x) => x.k + (x.id ? ':' + x.id : '')); return q; }; V.ask = async () => false; await fin(run); delete V.ask; delete st.settle; const d = st.d; return { roof, escaped: run.escaped, errors: o.errors, got: Object.keys(d.story.got), ch: d.story.ch, show, name: V.name };
      }); c.say(JSON.stringify(h)); c.ok(h.roof, '撤离时它在车顶'); c.ok(!h.errors.length, `种子 ${seed} ${h.escaped ? '逃掉了' : '没逃掉'}，没报错`); if (!h.escaped) { c.ok(!h.got.includes(which) && h.ch === ch, '没逃掉：不算到手，还在这一章'); continue; } home = 1; c.ok(h.got.includes(which) && h.ch === ch + 1 && h.show.includes('part:' + which), '结算：到手、进下一章、排上装真货那段'); c.ok(h.name === 'street', '回到老街');
    } c.ok(home, '三晚里带回家过一次');
  },
});

/** 带画面：绘制次数、有没有中途编译着色器 */
export const draw = (which, place) => ({
  id: `big-${which}-draw`, draw: true, async run(c) {
    await c.start({ place, plan: plan(which), seed: 11 }); const r = await c.page.evaluate(async () => {
      const V = globalThis.__vr, S = V.cur, R = V.engine.renderer, B = __big.job(), q = B.spot, P = S.player, step = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }, out = { calls: 0, tris: 0, p0: R.info.programs.length, seen: [] }; P.pos.set(q.fx + q.dx, 0, q.fz + q.dz);
      const look = (tag) => { R.info.autoReset = false; R.info.reset(); V.engine.render(S.scene, S.camera, 0.016); out.calls = Math.max(out.calls, R.info.render.calls); out.tris = Math.max(out.tris, R.info.render.triangles); out.seen.push(`${tag} ${R.info.render.calls}/${(R.info.render.triangles / 1e4).toFixed(1)}万/${R.info.programs.length}`); R.info.autoReset = true; };
      const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; V.input.bot = b; step(30); look('门前'); b.action = true; for (let i = 0; i < 90 && B.phase === 'wait'; i++) step(1); b.action = false; step(40); look('舌头上'); V.input.bot = null; let k = 0; globalThis.__bots.run({ skill: 'normal', only: ['big'], leave: 'never', max: 90, each: () => { if (k++ % 40 === 0) look(B.st); return B.phase === 'home' && k > 60 && B.t > 1.2; } }); step(20); look('上车'); return out;
    }); c.say(r.seen.join(' · ')); c.ok(r.seen.at(-1).endsWith('/' + r.p0), `没有中途编译新着色器（一直 ${r.p0} 个）`); c.ok(r.calls < 260, `一帧最多 ${r.calls} 次绘制 < 260`); c.ok(r.tris < 6e5, `最多 ${(r.tris / 1e4).toFixed(1)} 万三角 < 60 万`);
  },
});

const PLACE = { place: 'central', plan: plan('plaque'), seed: 11 };
export default [
  main('plaque', 'central', { more: (c, l, q, who) => c.ok(q.n.spot === 0, `${who} 一路没露馅（被念了 ${q.n.read} 回）`) }),
  {
    id: 'big-plaque-screw', async run(c) { // 拧螺丝：吱吱响，巡逻过来看；停手不动他就走；拧了一半的留着；最后一颗下来，牌子倒了，背面的字看得见
      await c.start(PLACE); const a = await c.look(READY, 'rack'); c.ok(a.st === 'rack' && !a.alarm, '牌子连底板推到跟前，四颗螺丝'); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = {}, q = B.spot, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }, face = () => { const v = B._screw(B.left - 1, B.at.clone()); P.pos.set(v.x + q.dx * 0.6, 0, v.z + q.dz * 0.6); P.yaw = Math.atan2(-q.dx, -q.dz); }; S.guards.list.filter((g) => g.way).slice(1).forEach(__gone);
        const g = S.guards.list.find((k) => k.way && k.state === 'patrol'); face(); g.x = P.pos.x + q.dx * 3; g.z = P.pos.z + q.dz * 3; g.yaw = Math.atan2(q.dx, q.dz); g.lure = null; g.see = 0; step(2); o.verb = S.interact.cur?.verb; b.action = true; step(16); o.turn = +B.turn.toFixed(2); o.lure = !!g.lure; b.action = false; step(24); o.frozen = B.frozen; let see = 0, near = 9; step(75, () => { see = Math.max(see, g.see); near = Math.min(near, Math.hypot(g.x - P.pos.x, g.z - P.pos.z)); }); o.see = +see.toFixed(2); o.near = +near.toFixed(1); o.kept = +B.turn.toFixed(2); o.state = g.state; o.alarm = S.alarm; o.tip = B.told.come;
        __gone(g); const seen = []; for (let k = 0; k < 4; k++) { face(); step(1); b.action = true; step(60, () => { if (B.left !== 4 - k) b.action = false; }); b.action = false; seen.push(B.left); step(4); } o.left = seen; step(26); o.st = B.st; o.card = !B.card.hidden && B.card.textContent; o.cam = S.mult.get('cam'); step(60); o.cam2 = S.mult.get('cam'); o.up = +new B.plate.root.position.constructor(0, 0, 1).applyQuaternion(B.q).y.toFixed(2); return o;
      }); c.say(JSON.stringify(r)); c.ok(r.lure && r.tip && r.near < 2.6, `拧出声，巡逻过来看（走到 ${r.near} 米）`); c.ok(r.frozen && r.see < 0.05 && r.state === 'patrol' && !r.alarm, '停手站着不动：凑到跟前也没认出来'); c.ok(r.turn > 0.2 && r.kept === r.turn, `拧了 ${r.turn} 圈，停手也留着`); c.ok(r.left.join() === '3,2,1,0' && r.st === 'flat', '四颗下来，牌子倒在地上'); c.ok(r.up > 0.95, '刻字那面朝上'); c.ok(r.card && /零号金库|Vault Zero/.test(r.card) && /老街公有|OLD STREET/i.test(r.card), `刻的字念出来了：${r.card}`); c.ok(r.cam < 0.7 && r.cam2 === 1, '镜头推近，一秒半收回去'); await c.shot('big-plaque-deed');
    },
  },
  {
    id: 'big-plaque-read', async run(c) { // 装成牌子：正面来的看不见、走近念、走开；在他跟前动一下就露馅
      await c.start(PLACE); await c.look(READY, 'rack'); await c.log(EV); const set = (S, move) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = {}, G = __hall, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; if (B.phase === 'out') { while (B.left) B._undone({}); step(30); B._lift(); } if (B.hide) B._stand(); B.eyes.clear(); P.pos.set(G.x, 0, G.z); B.pos.set(G.x, 0, G.z); B.tail = () => 50; S.guards.list.filter((g) => g !== S.guards.list[0]).forEach(__gone); const g = S.guards.list[0]; B.seen.clear(); g.stun = 0; g.lure = null; g.see = 0; g.state = 'patrol'; g.way = [{ x: P.pos.x, z: P.pos.z + 7 }, { x: P.pos.x, z: P.pos.z + 3 }]; g.wi = 1; g.x = P.pos.x; g.z = P.pos.z + 6.5; g.yaw = Math.PI; b.throw = true; step(12); o.hide = B.hide; o.low = +B.low.toFixed(2); o.scale = +P.ch.root.scale.y.toFixed(2);
        let read = 0; const n0 = B.n.read; step(150, () => { if (B.eyes.get(g)?.st === 'read') { read++; if (move && read > 10) { b.throw = false; b.move.x = 1; } } }); o.read = B.n.read - n0; o.secs = +(read / 30).toFixed(1); o.alarm = S.alarm; o.spot = B.n.spot; o.state = g.state; o.far = +Math.hypot(g.x - P.pos.x, g.z - P.pos.z).toFixed(1); b.throw = false; b.move.x = 0; return o;
      };
      const r = await c.look(set, false); c.say(JSON.stringify(r)); c.ok(r.hide && r.low > 0.9 && r.scale < 0.75, '按住抛键：牌子立地上，人缩在后头'); c.ok(r.read === 1 && r.secs > 1.8 && r.secs < 2.6, `保安走近念了一遍（${r.secs} 秒）`); c.ok(!r.alarm && r.spot === 0 && r.state === 'patrol', '念完接着巡逻，没认出来'); await c.shot('big-plaque-read');
      const m = await c.look(set, true); c.say(JSON.stringify(m)); const l = await c.look(() => __log); c.ok(m.spot === 1 && m.alarm && at(l, 'big:ring')?.[2]?.why === 'spotted', '正念着你动了：露馅，拉铃');
    },
  },
  {
    id: 'big-plaque-hit', async run(c) { // 铃响以后当盾使：正面挡三次，背后挡不住
      await c.start(PLACE); await c.look(READY, 'rack'); await c.log(EV); const r = await c.look((S) => {
        const V = globalThis.__vr, B = __big.job(), P = S.player, b = V.input.bot, o = { hearts: P.hearts, stun: [], grabs: [] }, G = __hall, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; while (B.left) B._undone({}); step(30); B._lift(); P.pos.set(G.x, 0, G.z); B.tail = () => 50; B.bell('spotted'); S.guards.waveT = 999; S.guards.queue.length = 0; for (const g of S.guards.list) __gone(g); step(20);
        for (let k = 0; k < 4; k++) { P.pos.set(G.x, 0, G.z); P.yaw = 0; P.inv = 0; const g = S.guards.spawn('guard', P.pos.x, P.pos.z + 1.35, { state: 'chase' }); step(45, () => { if (g.stun <= 0 && !P.grab) { P.pos.set(G.x, 0, G.z); P.yaw = Math.atan2(g.x - G.x, g.z - G.z); b.move.x = Math.sin(P.yaw) * 0.3; b.move.y = -Math.cos(P.yaw) * 0.3; } else b.move.x = b.move.y = 0; }); o.stun.push(+g.stun.toFixed(1)); o.grabs.push(S.run.grabs); __gone(g); } o.dents = B.dents; o.block = B.n.block; o.x = [...B.chip.children].filter((q) => q.classList.contains('x')).length; o.left = P.hearts; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.block === 3 && r.dents === 3 && r.x === 3 && r.stun.slice(0, 3).every((s) => s > 0.8), '正面挡下三个，三个都躺了，牌子瘪三处'); c.ok(r.grabs[2] === 0 && r.grabs[3] === 1, '第四下挡不住了'); await c.shot('big-plaque-hit');
    },
  },
  road('plaque', 'central', 4, ['coin', 'bell', 'eye']), draw('plaque', 'central'),
];

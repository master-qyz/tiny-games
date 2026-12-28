// 第五章的假金猫（皇家博物馆）。跑法：node tools/bot-story.mjs fakecat --v（或单写 fakecat / fakecat-kick / fakecat-street / fakecat-draw）
import { plan } from './plaque.mjs';
const PLACE = { place: 'museum', plan: plan('fakecat'), seed: 11 }, EV = ['big:home', 'alarm', 'grabbed'], DONE = (S) => { const B = S.mods.list.find((m) => m.fake); return B.s.state === 'loaded' && (B.__h = (B.__h || 0) + 1) > 45; };
/** 看一眼现在什么样 */
const NOW = (S) => { const B = S.mods.list.find((m) => m.fake), s = B?.s; return { mods: S.run.mods.heist, state: s?.state, at: s && [+s.x.toFixed(1), +s.z.toFixed(1)], room: s && S.areas.at(s.x, s.z)?.id, n: B?.n, winch: S.heavy.has, jams: S.heavy.drag.find((d) => d.s === s)?.jams, patrol: S.guards.list.filter((g) => g.way && g.state !== 'gone').length, roof: __big.roofAt(), cargo: S.run.cargo.map((x) => [x.type, x.value, x.slots]), value: S.van.value, home: S.run.bigHome, grabs: S.run.grabs, alarm: S.alarm }; };

export default [
  {
    id: 'fakecat', async run(c) { // 取钩、挂上、卡两次踹两次、上车顶
      const secs = []; for (const skill of ['good', 'normal', 'slow']) for (const seed of c.seeds) {
        await c.start({ ...PLACE, seed: seed * 37 }); await c.log(EV); const a = await c.look(NOW), who = `${skill}#${seed}`; c.ok(a.state === 'idle' && a.room === 'B' && a.winch && a.patrol > 0, `${who} 站在巨像厅（${a.at}），绞盘有，巡逻 ${a.patrol} 个`); const r = await c.go({ skill, seed, only: ['fakecat'], max: 140 }, DONE), q = await c.look(NOW), l = await c.look(() => __log);
        if (!c.ok(q.state === 'loaded' && q.home && q.cargo.some((x) => x[0] === 'part' && x[1] === 0 && x[2] === 0), `${who} 上了车，一分钱不值、不占格`)) c.say(JSON.stringify({ r, q, l })); c.ok(q.n.jam === 2 && q.n.kick === 2, `${who} 卡 ${q.n.jam} 次，踹 ${q.n.kick} 脚`); c.ok(q.roof && q.roof[1] > 1.7, `${who} 绑在车顶上 ${JSON.stringify(q.roof)}`); if (r.errors.length) c.ok(false, r.errors.join()); secs.push(`${l.find((x) => x[0] === 'big:home')?.[1]}/${q.grabs}`);
      } c.say(`进门到上车几秒、被抓几次：${secs.join(' ')}`); await c.shot('fakecat');
    },
  },
  {
    id: 'fakecat-kick', async run(c) { // 没有绞盘的车也照样给一个；没碰过的时候提示怎么走；卡住会把巡逻招来
      await c.start({ ...PLACE, gear: 'none' }); const r = await c.look((S) => {
        const V = globalThis.__vr, B = S.mods.list.find((m) => m.fake), s = B.s, P = S.player, H = S.heavy, o = { has: H.has, drum: H.drum.visible, stat: S.run.stats.hasWinch }, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }, step = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); V.step(1 / 30); } }; V.input.bot = b; const g0 = S.guards.list.find((g) => g.way && g.state === 'patrol'); for (const g of S.guards.list) if (g !== g0) { g.state = 'gone'; g.x = g.z = 99; } const calm = () => { P.inv = 9; g0.see = 0; };
        S.api.rooms.open('B'); const side = [0, 1.57, 3.14, 4.71].map((a) => ({ x: s.x + Math.sin(a) * 2.2, z: s.z + Math.cos(a) * 2.2 })).find((q) => !S.grid.resolve({ ...q, y: 0 }, 0.4)); P.pos.set(side.x, 0, side.z); step(4, calm); o.tip = [S.interact.cur?.verb, B.goal()?.ic]; P.pos.set(H.anchor.x + 0.6, 0, H.anchor.z + 0.8); step(4, calm); o.hook = S.interact.cur?.kind; b.action = true; step(2, calm); b.action = false; step(3, calm); o.held = P.held?.kind; o.goal = B.goal()?.ic; P.pos.set(side.x, 0, side.z); step(3, calm); b.action = true; step(60, () => { calm(); if (s.state !== 'idle') b.action = false; }); b.action = false; o.state = s.state; o.jams = H.drag[0]?.jams?.length; g0.x = s.x + 4; g0.z = s.z; let n = 0; while (s.state === 'drag' && n++ < 1200) { calm(); g0.lure = null; if (!g0.lure && s.state === 'drag') { g0.x = s.x + 5; g0.z = s.z; } V.step(1 / 30); } step(2, calm); o.jam = s.state; o.lure = !!g0.lure; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.has && r.drum, '车尾有绞盘（这辆车自己没装）'); c.ok(/取钩|hook/i.test(r.tip[0] || ''), `空着手走到跟前会说去取钩：${r.tip[0]}`); c.ok(r.hook === 'hook' && r.held === 'hook' && r.goal === 'cat', '取了钩，箭头指回金猫'); c.ok(r.state === 'drag' && r.jams === 2, '挂上就走，路上卡两次'); c.ok(r.jam === 'jam' && r.lure, '卡住那一声把巡逻招过来'); await c.shot('fakecat-jam');
    },
  },
  {
    id: 'fakecat-street', async run(c) { // 结算排上那一段；演完那只假的留在广场角上
      const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, { fresh: F } = await import('/src/game/fresh.js'), d = F(9); d.stat.runs = 50; d.look.gift = 2; d.story.ch = 5; d.story.got = { coin: 1, bell: 2, eye: 3, plaque: 4 }; d.street.shops.noodle = 1; d.street.show = [{ k: 'fake' }]; const { homecoming } = await import('/src/game/street.js'), { default: install } = await import('/src/street/show/install.js'), h = homecoming(d, null), s = install(h); return { fake: h.fake, id: s?.id, secs: s?.secs, items: s?.items, pri: s?.pri };
      }); c.say(JSON.stringify(r)); c.ok(r.fake && r.id === 'fake' && r.items?.[0].k === 'fake' && r.pri === 60, `回街那一段排上了，${r.secs} 秒`);
    },
  },
  {
    id: 'fakecat-draw', draw: true, async run(c) {
      await c.start(PLACE); const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, S = V.cur, R = V.engine.renderer, B = S.mods.list.find((m) => m.fake), s = B.s, out = { calls: 0, tris: 0, p0: 0, seen: [] }, step = (n) => { for (let i = 0; i < n; i++) V.step(1 / 30); }; const look = (tag) => { R.info.autoReset = false; R.info.reset(); V.engine.render(S.scene, S.camera, 0.016); out.calls = Math.max(out.calls, R.info.render.calls); out.tris = Math.max(out.tris, R.info.render.triangles); out.seen.push(`${tag} ${R.info.render.calls}/${(R.info.render.triangles / 1e4).toFixed(1)}万/${R.info.programs.length}`); R.info.autoReset = true; };
        step(20); look('进门'); out.p0 = R.info.programs.length; let k = 0; globalThis.__bots.run({ skill: 'normal', only: ['fakecat'], leave: 'never', max: 120, each: () => { if (k++ % 60 === 0) look(s.state); return s.state === 'loaded' && (B.__e = (B.__e || 0) + 1) > 45; } }); step(20); look('上车'); return out;
      }); c.say(r.seen.join(' · ')); c.ok(r.seen.at(-1).endsWith('/' + r.p0), `没有中途编译新着色器（一直 ${r.p0} 个）`); c.ok(r.calls < 260, `一帧最多 ${r.calls} 次绘制 < 260`); c.ok(r.tris < 6e5, `最多 ${(r.tris / 1e4).toFixed(1)} 万三角 < 60 万`);
    },
  },
];

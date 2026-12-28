// 后三家银行（中央商业银行、皇家博物馆、储备库）的剧本：盖板、断路、铃响以前的巡逻、整单失手。跑法：
//   node tools/bot-story.mjs late --v                    全部
//   node tools/bot-story.mjs late-cuts --seeds=6 --v     一段：late-lids / late-cuts / late-museum / late-patrol / late-door / late-knock / late-job
// late-job 是整单失手的数：--seeds=20 就是每家每种手法二十单
import { playChase } from '../bot-chase.mjs';
import { playHeist } from '../bot-heist.mjs';
import { MAPS } from '../../src/data/maps/index.js';
import { CHASE } from '../../src/data/tune/chase.js';

const LATE = ['central', 'museum', 'reserve'], jacks = (id) => MAPS[id].rooms.filter((r) => r.jack).map((r) => r.id), mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
/** 开一单，等开场演完；巡逻留着，钟拨长，伙计请走 */
const calm = async (c, place, seed, plan = {}) => { await c.start({ place, seed, plan: { badOk: '', ...plan } }); return c.look((S) => { const V = globalThis.__vr; V.input.bot = { move: { x: 0, y: 0 } }; for (let i = 0; i < 400 && S.phase !== 'play'; i++) V.step(1 / 30); S.time = S.run.time = 900; for (const w of S.crew.list) w.ch.root.visible = false; S.crew.list.length = 0; return S.guards.list.filter((g) => g.way).length; }); };

export default [
  {
    id: 'late-lids', async run(c) { // 盖板：每间走一遍看提示、翻开、货归位；锁门钻得开；叫醒值班的；铃响弹锁
      await c.page.evaluate(() => import('/tools/bots/scout.js').then(() => true)); let rooms = 0, items = 0;
      for (const place of LATE) for (const id of ['tour', 'nap', 'bell']) for (const seed of id === 'tour' ? c.seeds : [1]) { const r = await c.page.evaluate(([i, o]) => globalThis.__scout.play(i, o), [id, { place, seed }]); rooms += r.rooms || 0; items += r.items || 0; c.ok(r.pass, `${place} ${id} #${seed}${r.pass ? '' : '：' + (r.fail || []).join('、')}`); }
      c.say(`翻开 ${rooms} 间，核对 ${items} 件货`);
    },
  },
  {
    id: 'late-cuts', async run(c) { // 断路：每间镇店货房轮着断，新手和像真人的各跑一半
      for (const bank of LATE) {
        const all = [], cuts = MAPS[bank].cuts.map((q) => q.id); let k = 0; for (const spot of jacks(bank)) for (const s of c.seeds) {
          const skill = k % 2 ? 'human' : 'novice', r = await playChase(c.page, { bank, spot, cut: 'mix', last: cuts[k % cuts.length], skill, input: k % 4 > 1 ? 'key' : 'touch', seed: 200 + s * 37, take: 45 }), len = await c.look((S) => S.mods.list.find((m) => m.id === 'chase').plan?.len ?? null), who = `${bank} ${spot} #${s} ${skill}`; k++; all.push(r);
          c.ok(r.cut && r.took, `${who} 断成了（${r.cut}，新路 ${len?.toFixed(0)} 米）`); c.ok(r.how !== 'busted', `${who} 没失手`); c.ok(!r.dead, `${who} 脚印一直走得通`); c.ok(len === null || len <= CHASE.most + 0.5, `${who} 新路不超过 ${CHASE.most} 米`);
        }
        const t = all.map((r) => r.secs).filter((x) => x !== null), n = all.filter((r) => r.secs >= 8 && r.secs <= 18).length; c.ok(n / all.length >= 0.85, `${bank} 响铃到车尾 8–18 秒 ${n}/${all.length}：${Math.min(...t)}–${Math.max(...t)}，中位 ${mid(t)}`); c.say(`${bank} 每单被扑中 ${(all.reduce((a, r) => a + r.grabs + (r.shield || 0), 0) / all.length).toFixed(2)}；断在 ${[...new Set(all.map((r) => r.plan))].join(' ')}`);
      }
    },
  },
  {
    id: 'late-museum', async run(c) { // 博物馆断北门、断大厅要跑多少米：超过 most 的不断
      for (const spot of jacks('museum')) {
        const sum = {}; for (const s of c.seeds) {
          await calm(c, 'museum', 300 + s * 17, { cuts: true, jackAt: spot, locks: 0 }); const r = await c.look((S) => { const C = S.mods.list.find((m) => m.id === 'chase'), t = S.level.trophy, W = C.ways, T = W.T, at = [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]].map(([a, b]) => ({ x: t.x + a, z: t.z + b })).filter((p) => S.grid.los(p.x, p.z, p.x, p.z + 0.001, 0.55)), one = (id, p) => { const j = W.judge(id, p.x, p.z); W.T = { ...T, most: 999 }; const k = W.judge(id, p.x, p.z); W.T = T; return { id, ok: j.ok, len: j.len, was: k.ok ? k.len : 0 }; }; return at.map((p) => ({ cuts: ['front', 'hall', 'north', 'round'].map((id) => one(id, p)), pick: W.choose(W.pick(S.run.hand.cutOrder, p.x, p.z), p.x, p.z).cut })); }); // 从展台哪一面抱起来，路都不一样长，四面都量
          c.ok(r.length > 1 && r.every((q) => q.pick && q.pick !== 'north'), `${spot} #${s} ${r.length} 面抱起来都断得成：${[...new Set(r.map((q) => q.pick))]}`); for (const { cuts } of r) for (const q of cuts) { const m = (sum[q.id] ||= { n: 0, ok: 0, now: [], was: [] }); m.n++; if (q.ok) { m.ok++; m.now.push(q.len); } if (q.was) m.was.push(q.was); }
        }
        const span = (l) => (l.length ? `${Math.min(...l).toFixed(0)}–${Math.max(...l).toFixed(0)} 米` : '没有'); for (const id in sum) { const q = sum[id]; c.say(`${spot} 断 ${id}：不设上限 ${span(q.was)}（${q.was.length}/${q.n}），现在 ${span(q.now)}（${q.ok}/${q.n}）`); c.ok(q.now.every((l) => l <= CHASE.most), `${spot} 断 ${id} 不超过 ${CHASE.most} 米`); }
      }
    },
  },
  {
    id: 'late-patrol', async run(c) { // 铃响以前被巡逻看见：追得慢、躲开几秒就算了；铃一响恢复脚程
      for (const place of LATE) for (const s of c.seeds) {
        const n = await calm(c, place, s * 31, { cuts: true }), K = CHASE.place[place].prowl; const r = await c.look((S, K) => {
          const V = globalThis.__vr, P = S.player, G = S.grid, g = S.guards.list.find((q) => q.way && q.kind === 'guard'), o = {}, step = (n, f) => { for (let i = 0; i < n; i++) { if (f?.() === true) return i / 30; V.step(1 / 30); } return n / 30; }; for (const q of S.guards.list) if (q !== g) { q.state = 'gone'; q.x = q.z = 99; if (q.fan) q.fan.mesh.visible = false; }
          let at = null; for (let k = 0; k < 6.28 && !at; k += 0.3) { const x = g.x + Math.sin(k) * 5, z = g.z + Math.cos(k) * 5; if (G.los(g.x, g.z, x, z, 0.4) && !G.isYard(x, z)) at = { x, z, k }; } if (!at) return { skip: true }; P.pos.x = at.x; P.pos.z = at.z; g.yaw = at.k; const t0 = S.time; g.see = 1; V.input.bot = { move: { x: 0, y: 0 } }; step(60, () => g.state === 'chase'); o.chase = g.state; o.speed = g.speed; o.cost = +(t0 - S.time).toFixed(1); o.left = +g.left.toFixed(1);
          let far = null; const f = G.distField(g.x, g.z, 0.42); for (const l of S.areas.rooms.flatMap((r) => r.doors)) for (const e of [2.5, -2.5]) { const x = l.x - l.nx * e, z = l.z - l.nz * e, d = G.dist(f, x, z); if (d > 18 && d < 1e4 && G.los(x, z, x, z + 0.01, 0.5) && !G.isYard(x, z) && !G.los(g.x, g.z, x, z, 0.1) && (!far || d > far.d)) far = { x, z, d }; } if (!far) return { ...o, skip: true }; P.inv = 99; o.lost = +step(400, () => { P.pos.x = far.x; P.pos.z = far.z; return g.state === 'patrol'; }).toFixed(1); o.after = g.state;
          g.state = 'chase'; g.speed = K.speed; g.left = 9; S.ring('bot'); step(20); o.rung = g.speed; V.input.bot = null; return o;
        }, K); if (r.skip) { c.say(`${place} #${s} 这一副牌里他身边没有合适的空地，跳过`); continue; }
        const who = `${place} #${s}`; c.ok(n > 0, `${who} 有 ${n} 个巡逻`); c.ok(r.chase === 'chase' && r.speed === K.speed, `${who} 看见就追，脚程 ${r.speed} 倍，扣了 ${r.cost} 秒`); c.ok(r.after === 'patrol' && r.lost <= K.lost + 0.5, `${who} 躲开 ${r.lost} 秒就算了`); c.ok(r.rung === 1, `${who} 铃一响恢复脚程`);
      }
    },
  },
  {
    id: 'late-door', async run(c) { // 巡逻一路追到大门口：人出了门他就回去，站在车尾没人来抓；铃响以后照追不误
      for (const place of LATE) for (const s of c.seeds) {
        await calm(c, place, s * 41, { cuts: true }); await c.log(['grabbed']); const r = await c.look((S) => {
          const V = globalThis.__vr, P = S.player, G = S.grid, F = G.front, g = S.guards.list.find((q) => q.way && q.kind === 'guard'), said = [], f = S.ui.floatAt, o = {}; S.ui.floatAt = (p, a, t, ...q) => { said.push(String(t)); return f.call(S.ui, p, a, t, ...q); }; for (const q of S.guards.list) if (q !== g) { q.state = 'gone'; q.x = q.z = 99; if (q.fan) q.fan.mesh.visible = false; }
          const X = G.van, to = { x: X.x, z: X.rear + 1.2 }, field = G.distField(to.x, to.z, 0.42), near = (lo, hi, by) => { let b = null; for (let z = F.z; z < F.z + 16; z += 0.5) for (let x = F.x - 9; x <= F.x + 9; x += 0.5) { const d = G.dist(field, x, z); if (d < lo || d > hi || G.isYard(x, z) || !G.los(x, z, x, z + 0.01, 0.5) || (by && !G.los(x, z, by.x, by.z, 0.3))) continue; const k = by ? Math.hypot(x - by.x, z - by.z) : Math.abs(x - F.x); if (!b || k < b.k) b = { x, z, k }; } return b; };
          const me = near(8, 9), he = near(11, 13, me); if (!he) return { skip: true }; g.x = he.x; g.z = he.z; g.state = 'chase'; S.guards._chase(g); P.pos.x = me.x; P.pos.z = me.z; P.inv = 0; const run = { move: { x: 0, y: 0 }, run: true }, still = { move: { x: 0, y: 0 } }, q = {}; V.input.bot = run; let i = 0; o.far = +G.dist(field, me.x, me.z).toFixed(1); for (; i < 300 && Math.hypot(P.pos.x - to.x, P.pos.z - to.z) > 0.5; i++) { if (!G.steer(field, P.pos.x, P.pos.z, 0.42, q, to)) { q.x = to.x; q.z = to.z; } const dx = q.x - P.pos.x, dz = q.z - P.pos.z, l = Math.hypot(dx, dz) || 1; run.move.x = dx / l; run.move.y = -dz / l; V.step(1 / 30); } o.out = +(i / 30).toFixed(1); V.input.bot = still; let worst = 99; for (i = 0; i < 300; i++) { V.step(1 / 30); worst = Math.min(worst, Math.hypot(g.x - P.pos.x, g.z - P.pos.z)); } o.state = g.state; o.near = +worst.toFixed(1); o.yard = G.isYard(g.x, g.z); o.said = said.filter((t) => /外头|Outside/.test(t)).length; o.grabs = S.run.grabs;
          S.ui.floatAt = f; g.x = F.x; g.z = F.z + 3; S.ring('bot'); for (i = 0; i < 90; i++) V.step(1 / 30); o.bell = g.state; V.input.bot = null; return o;
        }), who = `${place} #${s}`; if (r.skip) { c.say(`${who} 门厅里没有合适的空地，跳过`); continue; } c.ok(r.state === 'patrol' && !r.yard, `${who} 人出了门，他回去接着巡（${r.far} 米外 ${r.out} 秒跑到车尾，停下以后他最近 ${r.near} 米）`); c.ok(r.said === 1, `${who} 说一句外头不归他管`); c.ok(!r.grabs, `${who} 在车尾站十秒没人抓`); c.ok(r.bell !== 'patrol', `${who} 铃响以后他追出来（${r.bell}）`);
      } await c.shot('late-door');
    },
  },
  {
    id: 'late-knock', async run(c) { // 博物馆东宝库断圆门：砸门的那个等人从背后溜过去才回头，不再在走廊里迎面堵死
      let hit = 0, n = 0; for (const skill of ['good', 'novice', 'human']) for (const s of c.seeds) { const r = await playChase(c.page, { bank: 'museum', spot: 'C', cut: 'round', skill, input: s % 2 ? 'touch' : 'key', seed: 1000 + s * 17, take: 45, trace: true }), who = `${skill} #${s}`; n++; if (r.hits.length) hit++; const turn = r.trace.find((t) => /knock→/.test(t)); c.ok(r.cut === 'round', `${who} 断的是圆门`); c.ok(r.how !== 'busted', `${who} ${r.secs} 秒到车尾${turn ? '；' + turn.trim() : ''}${r.hits.length ? '；被扑 ' + r.hits.join(' ') : ''}`); }
      c.ok(hit / n < 0.7, `被扑中的有 ${hit}/${n} 单（改之前每单都中）`);
    },
  },
  {
    id: 'late-job', async run(c) { // 整单：搬货、躲巡逻、抱镇店货、扑上车
      for (const place of LATE) for (const [skill, most] of [['novice', 0.2], ['good', 0.05]]) {
        const all = []; for (const s of c.seeds) all.push(await playHeist(c.page, place, { skill, seed: 60 + s * 17, take: 18, plan: { cuts: true } })); const bad = all.filter((r) => r.busted).length; c.ok(bad / all.length <= most + 1e-9 || (bad === 1 && all.length < 20), `${place} ${skill} 失手 ${bad}/${all.length}（到 ${most * 100}% 为止）`); c.ok(all.every((r) => r.ended), `${place} ${skill} 每单都收得了工`); c.say(`${place} ${skill} 搬到车边的货中位是车位的 ${mid(all.map((r) => r.haul))} 倍，镇店货带走 ${all.filter((r) => r.trophy).length}/${all.length}`);
      }
    },
  },
];

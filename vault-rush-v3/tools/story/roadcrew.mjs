// 人派的路上本事和车神。跑法：node tools/bot-story.mjs roadcrew --v（或单写 road-united / road-driver）
import { enter } from '../bot-escape.mjs';

const go = (c, o) => c.page.evaluate(async ({ src, o }) => { await (0, eval)(`(${src})`)({ place: 'savings', seed: 7, gear: 'fair', stars: 4, ch: 6, ...o }); const E = globalThis.__vr.cur; return { mods: E.mods.list.map((m) => m.id), hurt: E.run.stats.hitMult, near: E.run.stats.nearBonus, crew: E.run.kit.crew.map((q) => q.id) }; }, { src: String(enter), o });
const drive = (c, seed = 3) => c.page.evaluate((seed) => { const V = globalThis.__vr, r = globalThis.__bots.run({ skill: 'normal', road: 'good', seed, max: 140, only: ['road'], each: () => !!V._res }), run = V.cur.run, E = V.cur, m = E.mods.list.find((x) => x.id === 'road/united'); V.input.bot = null; return { ok: !!run.escaped, why: E.loseKind || '', errors: r.errors, t: +E.t.toFixed(0), thrown: m?.n.thrown, hit: m?.n.hit }; }, seed);

export default [
  {
    id: 'road-united', async run(c) { // 警车摆在车尾后面十来米：每隔几秒挨一样，打滑两秒半
      const R = {}; for (const [kit, n] of [['whistle,bear', 2], ['bear,raccoon,hacker', 4]]) {
        const a = await go(c, { kit, plan: { cells: 5 } }); if (!a.mods.includes('road/united')) { c.ok(false, `${kit} 没装上 road/united（${a.mods.join(' ')}）`); return; }
        R[kit] = await c.page.evaluate(() => {
          const V = globalThis.__vr, E = V.cur, van = E.van, m = E.mods.list.find((x) => x.id === 'road/united'); V.input.bot = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false }; const live = () => { van.hp = van.maxHp; van.inv = 1; };
          V.fast(60, () => { live(); return E.police.list.some((p) => p.mode !== 'wreck' && p.mode !== 'parked') && E.t > 14; }); const at = [], slips = []; let k0 = m.n.thrown, h0 = m.n.hit;
          for (let i = 0; i < 900; i++) { live(); const cop = E.police.list.find((p) => p.mode !== 'wreck' && p.mode !== 'parked'); for (const p of E.police.list) if (p !== cop && p.mode !== 'wreck') p.s = Math.min(p.s, van.s - 60); if (cop && !(cop.slip > 0)) { cop.s = van.s - 13; cop.x = van.x; cop.v = van.v; cop.mode = 'tail'; } V.step(1 / 30); if (m.n.thrown > k0) { k0 = m.n.thrown; at.push(E.t); } if (m.n.hit > h0) { h0 = m.n.hit; slips.push(+(cop?.slip || 0).toFixed(2)); } }
          const gap = at.slice(1).map((t, i) => t - at[i]); return { crew: m.crew.length, seats: m.seats.length, every: m.every, gap: gap.map((g) => +g.toFixed(1)), slips, thrown: at.length, hit: slips.length };
        }); c.say(kit + ' ' + JSON.stringify(R[kit])); const r = R[kit]; c.ok(r.thrown >= 3 && r.hit >= r.thrown - 1, `扔 ${r.thrown} 样中 ${r.hit} 样`); c.ok(r.slips.every((s) => s > 2.3), '中了的都打滑两秒半'); c.ok(Math.abs(r.every - Math.max(3, 6 - 0.8 * (n - 1))) < 0.01 && Math.min(...r.gap) >= r.every - 0.1, `${n} 个伙计隔 ${+r.every.toFixed(1)} 秒一样`); c.ok(r.seats >= 1 && r.seats <= 2, `探出来 ${r.seats} 个`);
      }
      let n = 0; const Q = []; for (const seed of c.seeds) { await go(c, { kit: 'bear,raccoon,hacker', plan: { cells: 5 }, seed: seed * 91 }); const d = await drive(c, seed); Q.push(`${d.ok ? '逃掉' : d.why} ${d.t} 秒 扔 ${d.thrown} 中 ${d.hit}`); if (d.ok) n++; c.ok(!d.errors.length, '没报错' + d.errors.slice(0, 2).join('|')); } c.say(Q.join('；'));
    },
  },
  {
    id: 'road-driver', async run(c) {
      const z = await go(c, { kit: '' }), a = await go(c, { kit: 'driver', plan: { cells: 5 } }); c.ok(a.mods.includes('road/driver'), '装上了 road/driver'); c.ok(Math.abs(a.hurt / z.hurt - 0.8) < 0.06 && Math.abs(a.near / z.near - 1.1) < 0.06, `挨撞 ×${(a.hurt / z.hurt).toFixed(2)}、擦车 ×${(a.near / z.near).toFixed(2)}，只算一次`);
      const r = await c.page.evaluate(() => { const V = globalThis.__vr, E = V.cur; V.fast(5, () => { E.van.hp = E.van.maxHp; }); const m = E.mods.list.find((x) => x.id === 'road/driver'); m.near(1); const up = m.up; V.fast(0.4); return { up, n: m.n, x: +m.o.position.x.toFixed(2), mult: E.mult.get('near'), hurt: E.mult.get('hurt') }; }); c.say(JSON.stringify(r)); c.ok(r.up === 1 && r.x > 0.9, '擦车探头比划'); c.ok(r.mult === 1 && r.hurt === 1, '插件没有再乘一遍');
      const s = await go(c, { kit: 'roadster,driver', plan: { cells: 5 } }); c.ok(s.mods.includes('road/driver'), '小跑车也坐得下'); const d = await drive(c); c.ok(!d.errors.length, `整趟没报错（${d.ok ? '逃掉' : d.why}）${d.errors.slice(0, 2).join('|')}`);
    },
  },
];

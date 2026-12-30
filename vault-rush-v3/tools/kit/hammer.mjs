// 同种子、同章中装备，只换一级锤和用锤的判断。沿用 bot-heist 的走路、选货、抱镇店货、上车。
// node tools/kit/hammer.mjs [5,7]  逐晚列出带走的货、车格、价、秒、脚程和锤数。
import { openGame, install } from '../bot-heist.mjs';

function play(mode) {
  const S = __vr.cur, P = S.player, m = S.mods.list.find((q) => q.id === 'kit/hammer');
  let metres = 0, x = P.pos.x, z = P.pos.z, hooked = false, wait = 0, sweep = 0, next = 0;
  function use(bot) {
    const step = bot.step.bind(bot);
    bot.step = (dt) => {
      const p = P.pos, b = { move: { x: 0, y: 0 }, action: false, tool: false };
      if (S.phase !== 'play' || P.grab || P.busy || S.run.chase.took) return step(dt);
      if (m.raising) { b.tool = m.up < .5; return b; }
      if (m.fall || S.t < wait) return b;
      if (S.t < sweep) {
        let best, bd = 4;
        for (const l of S.items.loose) {
          if (!l.hammer || l.claim || (!P.room(l.it) && !(l.type === 'gold' && (!P.held || P.held.bars?.length < P.st.stackMax)))) continue;
          const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd && S.grid.los(p.x, p.z, l.x, l.z, .15)) { bd = d; best = l; }
        }
        if (best) { bot.goto(b, best.x, best.z, { near: .55 }); return b; }
      }
      if (!P.held && !m.back && S.t > next && !S.alarm && !S.out && !S.van.inZone(p.x, p.z)) {
        // 会挑的只在一面可拿的箱墙、成排的金架或成组展柜前停。乱砸的走到哪砸到哪。
        const near = (q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.2 && S.grid.los(p.x, p.z, q.x, q.z, 0, { skip: 'prop' });
        const full = P.bagSlots + 2 > P.bagCap, good = !full && (S.level.boxes.some((q) => !q.done && !q.claim && !q.safe && near(q)) || S.level.cases.some((q) => !q.done && near(q))) || S.level.shelves.some((q) => q.kind === 'gold' && q.n >= 5 && near(q));
        if (mode === 'wild' || (S.time > 25 && good && m.n.swings < 3)) { b.tool = true; wait = S.t + 1.34; sweep = wait + 1.8; next = S.t + 3.2; bot.job = null; return b; }
      }
      return step(dt);
    };
  }
  const r = __botRun({ skill: 'good', until: (s, bot) => {
    if (!hooked && m) { use(bot); hooked = true; }
    if (s.phase === 'play') metres += Math.hypot(P.pos.x - x, P.pos.z - z); x = P.pos.x; z = P.pos.z;
  } });
  return { place: r.bank, seed: S.run.seed, mode, cargo: r.n, slots: S.run.cargo.reduce((a, c) => a + c.slots, 0), money: r.value, secs: r.secs, metres: +metres.toFixed(1), swings: m?.n.swings || 0, hits: m?.n, boxes: r.boxes, trophy: r.trophy, end: r.ended, busted: r.busted };
}

const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' });
try {
  await g.page.evaluate(install);
  for (const seed of (process.argv[2] || '5').split(',').map(Number)) for (const [place, ch] of [['corner', 1], ['savings', 2], ['central', 4]]) {
    let hand;
    for (const mode of ['bare', 'pick', 'wild']) {
      const same = await g.page.evaluate(async (opt) => { await __vr.debug.start(opt); return JSON.stringify(__vr.cur.run.hand); }, { place, ch, gear: 'fair', seed, tier: 1, kit: { items: mode === 'bare' ? [] : ['hammer'], lv: { hammer: 1 } } });
      if (hand && hand !== same) throw Error('牌不同'); hand = same;
      console.log(JSON.stringify(await g.page.evaluate(play, mode)));
    }
  }
  if (g.errors.length) throw Error(g.errors.join('\n'));
} finally { await g.close(); }

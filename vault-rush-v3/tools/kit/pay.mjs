// 同手牌、普通撤离司机。改前按空手关超载，改后按当章可得的两件。结算 total 含失手。
import { BANKS,openGame } from '../bot-heist.mjs';
import { drive } from '../bot-escape.mjs';
import { loadBots } from '../drive.mjs';
import assert from 'node:assert/strict';

const g = await openGame({ params:'debug&fresh&noloop&norender&q=low',w:480,h:320 }), page = g.page;
try {
  await loadBots(page,['bank','road']);
  for (const place of (process.argv[2]?.split(',') || BANKS)) for (const seed of [5,22,39]) for (const on of [false,true]) {
    const ch = BANKS.indexOf(place)+1, kit = { items:on ? ['wok',ch === 1 ? 'tray' : 'hammer'] : [],lv:{ wok:ch >= 2 ? 2 : 1,hammer:ch >= 3 ? 2 : 1,tray:1 } };
    const bank = await page.evaluate(async o => {
      const V = __vr, { Delivery } = await import('/tools/kit/delivery.js'), { fresh } = await import('/src/game/fresh.js'), save = fresh(0);
      save.seed = o.seed; save.stat.runs = save.stat.wins = 1; save.seen.escape = 1; save.story.ch = o.ch;
      await V.debug.start({ ...o,save,gear:'fair',tier:1,relic:null });
      const S = V.cur, r = S.run, bot = new Delivery(S), hand = JSON.stringify(r.hand), finish = V.finishHeist;
      if (r.kit.items.length && window.prevHand !== hand) throw Error('发牌不同'); window.prevHand = hand;
      let end = false, i = 0; V.finishHeist = () => { end = true; };
      try { for (;i<7800 && !end && S.phase!=='done';i++) { V.input.bot = bot.step(1/30); V.step(1/30); } }
      finally { V.finishHeist = finish; V.input.bot = null; }
      if (!end && S.phase!=='done') throw Error('银行没收尾');
      globalThis.__enter = async () => { V._res = null; await V.go('escape',{run:r}); return r; };
      return { over:r.over, bust:r.busted, money:r.cargo.reduce((s,c)=>s+c.value,0), n:r.cargo.length, slots:S.van.full, secs:+(i/30).toFixed(1), keys:bot.keys, pots:bot.wok?.n.mine, swings:bot.hammer?.n.swings, kit:r.kitUse };
    },{ place,ch,seed,kit,over:on ? undefined : false });
    assert.equal(bank.over,on);
    const road = bank.bust ? null : await page.evaluate(drive,{ skill:'normal',seed });
    if (road) { assert.ok(road.done); assert.deepEqual(road.errors,[]); }
    const result = await page.evaluate(async () => {
      const V=__vr, r=V.cur.run, { settle }=await import('/src/game/settle.js'), s=settle(structuredClone(V.state.d),r);
      return { total:s.total, ok:s.ok, lost:s.lost, roof:s.roof };
    });
    console.log(JSON.stringify({ place,ch,seed,...bank,...result }));
    assert.deepEqual(g.errors,[]);
  }
} finally { await g.close(); }

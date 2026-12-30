// 第五章起用三级锅，早期一级锅，第二至四章二级锅。铁锤第三章升二级。
// 同手牌、普通撤离司机，结算 total 含失手。none 是旧车，bare 是按当章规则空手（第二章起也能堆车顶）。
// SIM=1 node tools/kit/pay.mjs [corner,savings] [8] [none,bare,wok,tray,hammer,tea,pair]，种子从 5 开始每次加 17。
// 去掉 SIM=1 用浏览器。后两章加 LOW=1 可照旧用二级锅对照。
import { BANKS,openGame } from '../bot-heist.mjs';
import { drive } from '../bot-escape.mjs';
import { loadBots } from '../drive.mjs';
import assert from 'node:assert/strict';

const open = process.env.SIM ? (await import('../sim/page.mjs')).launch : openGame;
const g = await open({ params:'debug&fresh&noloop&norender&q=low',w:480,h:320 }), page = g.page;
try {
  await loadBots(page,['bank','road']); await page.evaluate(() => { __vr.ui.instant = true; });
  const [, , places, count = 8, only] = process.argv;
  for (const place of (places && places !== 'all' ? places.split(',') : BANKS)) for (let i=0;i<count;i++) {
    const seed = 5+i*17, ch = BANKS.indexOf(place)+1, items = { none:[], bare:[], wok:['wok'], tray:['tray'], hammer:['hammer'], tea:['wok','tray'], pair:['wok',ch === 1 ? 'tray' : 'hammer'] };
    await page.evaluate(() => { window.prevHand = null; });
    for (const group of only?.split(',') || Object.keys(items).filter(k => (k !== 'bare' || ch > 1) && (k !== 'tea' || ch === 2))) {
      const kit = { items:items[group],lv:{ wok:ch >= 5 && !process.env.LOW ? 3 : ch >= 2 ? 2 : 1,hammer:ch >= 3 ? 2 : 1,tray:1 } };
      const bank = await page.evaluate(async o => {
        const V = __vr, { Delivery } = await import('/tools/kit/delivery.js'), { fresh } = await import('/src/game/fresh.js'), save = fresh(0);
        save.seed = o.seed; save.stat.runs = save.stat.wins = 1; save.seen.escape = 1; save.story.ch = o.ch;
        await V.debug.start({ ...o,save,gear:'fair',tier:1,relic:null });
        const S = V.cur, r = S.run, bot = new Delivery(S), hand = JSON.stringify(r.hand), finish = V.finishHeist;
        if (window.prevHand && window.prevHand !== hand) throw Error('发牌不同'); window.prevHand = hand;
        const { guess } = await import('/src/game/guess.js'), { fairGear } = await import('/src/game/eco.js');
        const { lo,hi } = guess({ ...save,gear:fairGear(o.ch),relics:{ ...save.relics,home:{ pot:1 } } },r.night,r.kit);
        let end = false, i = 0; V.finishHeist = () => { end = true; };
        try { for (;i<7800 && !end && S.phase!=='done';i++) { V.input.bot = bot.step(1/30); V.step(1/30); } }
        finally { V.finishHeist = finish; V.input.bot = null; }
        if (!end && S.phase!=='done') throw Error('银行没收尾');
        globalThis.__enter = async () => { V._res = null; await V.go('escape',{run:r}); return r; };
        return { lo,hi, mult:r.mult, items:r.kit.items, lv:r.kit.lv, over:r.over, bust:r.busted, money:r.cargo.reduce((s,c)=>s+c.value,0), n:r.cargo.length, slots:S.van.full, secs:+(i/30).toFixed(1), keys:bot.keys, feast:bot.wok?.n.feast,pots:bot.wok?.n.mine, swings:bot.hammer?.n.swings, kit:r.kitUse };
      },{ place,ch,seed,kit,over:group === 'none' ? false : undefined });
      assert.equal(bank.over,group !== 'none' && (ch > 1 || kit.items.length > 0)); assert.deepEqual(bank.items,kit.items);
      const road = bank.bust ? null : await page.evaluate(drive,{ skill:'normal',seed });
      if (road) { assert.ok(road.done); assert.deepEqual(road.errors,[]); }
      const result = await page.evaluate(async () => {
        const V=__vr, r=V.cur.run, { settle }=await import('/src/game/settle.js'), s=settle(structuredClone(V.state.d),r);
        return { total:s.total, ok:s.ok, lost:s.lost, roof:s.roof };
      });
      console.log(JSON.stringify({ place,ch,seed,group,...bank,...result }));
      assert.deepEqual(g.errors,[]);
    }
  }
} finally { await g.close(); }

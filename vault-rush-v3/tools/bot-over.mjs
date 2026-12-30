// 同一份底子、同种子，只换车顶开关。撤离拿银行刚装的这一车，留一份出门账给第二位司机。
import { openGame, install, BANKS } from './bot-heist.mjs';
import { drive } from './bot-escape.mjs';
import { cli, loadBots } from './drive.mjs';
process.env.VR_OFFLINE = '1';
const a = cli(), g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', w: 480, h: 320 }), page = g.page;
try {
  await page.evaluate(`(${install})()`); await loadBots(page,['road']);
  // 乱开：油门和氮气按住，每半秒左右从一头猛打到另一头，不躲车。
  await page.evaluate(() => {
    const d=__bots.drivers.get('road'), act=d.react;
    d.react = function(S,m,dt,body) { return body.o.road === 'wild' ? { move:{ x:Math.floor(S.t/.55)%2 ? 1 : -1, y:1 }, throw:true, action:false, tool:false } : act.call(this,S,m,dt,body); };
  });
  for (const place of (a.place || 'savings,central,corner').split(',')) for (const seed of (a.seeds || '5,22,39').split(',').map(Number)) for (const over of [false,true]) {
    const bank = await page.evaluate(async start => {
      const V = __vr; V.state.reset(); V.state.d.stat.wins = V.state.d.stat.runs = 1; V.state.d.seen.escape = 1;
      await V.debug.start(start); const S = V.cur, p = S.player.pos, r = S.run;
      let x = p.x, z = p.z, dist = 0;
      const b = __botRun({ skill: 'good', leave: 6, over: 0, until() { if (S.phase === 'play') dist += Math.hypot(p.x-x,p.z-z); x=p.x; z=p.z; } });
      globalThis.__enter = async () => {
        V._res = null; const run = { ...r, count: {...r.count}, cargo: r.cargo.slice(), spilled: [] }; await V.go('escape',{run});
        const E = V.cur, v = E.van, spill = v.spill; E.falls = {};
        v.spill = function(...args) { const n=run.cargo.length; spill.apply(v,args); if (run.cargo.length<n) { const k = new Error().stack.split('\n')[2].trim().split(' ')[1]; E.falls[k]=(E.falls[k]||0)+n-run.cargo.length; } };
        return run;
      };
      return { place:start.place, seed:start.seed, over:r.over, ended:b.ended, bust:b.busted, bank:b.n, slots:S.van.full, cap:S.van.cap, roof:r.cargo.filter(c=>c.roof).length, value:b.value, secs:b.secs, m:Math.round(dist) };
    }, { place, seed, tier:1, ch:BANKS.indexOf(place)+1, gear:'fair', relic:null, over });
    if (!bank.ended && !bank.bust) throw Error(JSON.stringify(bank));
    for (const skill of (a.road || 'good,newbie,wild').split(',')) {
      const r = bank.bust ? null : await page.evaluate(drive,{skill,seed});
      if (r && (!r.done || r.errors.length)) throw Error(JSON.stringify(r));
      const result = await page.evaluate(async () => {
        const V=__vr, S=V.cur, run=S.run, { settle }=await import('/src/game/settle.js'), sum=settle(structuredClone(V.state.d),run);
        return { back:run.cargo.length, drop:run.spilled?.length || 0, loss:sum.lost, net:sum.total, fail:!sum.ok, falls:S.falls };
      });
      console.log(JSON.stringify({ ...bank,skill,...result,hits:r?.hits,road:r?.T }));
      if (bank.bust) break;
    }
  }
  if (g.errors.length) throw Error(g.errors.join('\n'));
} finally { await g.close(); }

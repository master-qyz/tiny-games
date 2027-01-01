// 触屏布局回归。扛上钱袋，连抛键一起查。键鼠和触屏各看一遍宽屏。
import assert from 'node:assert/strict';
import { host } from './drive.mjs';
const views = [[390,844],[844,390],[834,1194],[1194,834],[1280,800]], kits = ['', 'wok', 'wok,hammer'];
const H = await host(), bad = [], langs = process.argv.slice(2).filter(x => x !== '--guide');
try {
  for (const lang of langs.length ? langs : ['zh','en']) {
    const g = await H.open({ params:'debug&fresh&noloop&norender&q=low', w:390, h:844, lang, touch:true }), p = g.page;
    const snap = async name => {
      await p.waitForTimeout(350); await g.step(6);
      await p.evaluate(() => { const i = __vr.engine.renderer.info; i.autoReset = false; i.reset(); });
      await g.shot('../shots/'+name+'.jpg');
      const got = await p.evaluate(() => {
        const {triangles,calls} = __vr.engine.renderer.info.render, I = __vr.input, S = __vr.cur, rect = el => el.getBoundingClientRect(), f = rect(I.tb.flash), hit = [];
        if (I.touch && S.haz) {
          const buttons = Object.entries(I.tb).filter(([,b]) => getComputedStyle(b).visibility === 'visible');
          if (S.api.coach?.active) {
            if (S.api.coach.cue.node !== I.tb.flash) hit.push('没指到闪光弹');
            const h = rect(S.api.coach.cue.hand), n = rect(I.tb.flash.querySelector('em'));
            if (h.bottom > n.top && h.top < n.bottom && h.left < n.right && h.right > n.left) hit.push('手指挡住余量');
          } else if (buttons.length !== 3 + [S.run.kit.tool,S.run.kit.tool2].filter(Boolean).length) hit.push('按钮数');
          if (!f.width || f.left < 0 || f.right > innerWidth || f.top < 0 || f.bottom > innerHeight) hit.push('出界');
          for (const [k,b] of buttons) {
            const r = rect(b);
            for (const [k2,b2] of buttons) if (k < k2) { const q = rect(b2); if (Math.hypot(q.x+q.width/2-r.x-r.width/2,q.y+q.height/2-r.y-r.height/2) < (q.width+r.width)/2) hit.push(k+'+'+k2); }
          }
          for (const el of document.querySelectorAll('.hh-clock,.hh-tip,.hh-card,.hh-stat,.hh-load,.hh-tut,.hh-left,.hh-right,.hh-pause,.hh-job,.t-base,.toast,.coach-say')) {
            const r = rect(el);
            if (r.width && r.height && r.left < f.right && f.left < r.right && f.top < r.bottom && r.top < f.bottom) hit.push(el.className);
          }
        }
        return {triangles,calls,hit,at:[f.left,f.top],left:I.tb.flash.querySelector('em').textContent};
      });
      console.log(name, JSON.stringify(got)); if (got.hit.length) bad.push(name,got.hit);
    };
    try {
      for (const n of process.argv.includes('--guide') ? [] : [2,1,0]) {
        await p.evaluate(async kit => {
          const V = __vr, { Hand } = await import('/tools/bots/kit.js');
          Object.assign(V.state.d.seen,{ heist:1,'kit.wok':1,'kit.hammer':1, m_sack:1 });
          await V.debug.start({ place:'corner',gear:{},seed:5,ch:1,kit,first:false,relic:null });
          const T = new Hand(), S = V.cur; T.at(S.van.at.x,S.van.at.rear+6,Math.PI); T.sack(); T.sec(1); V.input.bot = null;
        },kits[n]);
        for (const [width,height] of views) {
          await p.setViewportSize({width,height}); await p.waitForTimeout(150);
          await p.evaluate(() => { __vr.input.use('touch'); __vr.engine.resize(true); }); await g.step(24);
          const name = lang+'-'+width+'x'+height+'-'+n;
          if (width === 1280) { await snap(name+'-touch'); await p.evaluate(() => __vr.input.use('kbm')); await g.step(8); }
          await snap(name);
        }
        if (n === 2) {
          await p.setViewportSize({width:390,height:844}); await p.evaluate(() => __vr.input.use('touch')); await g.step(15);
          await p.locator('.t-flash').tap(); await g.step(80); await snap(lang+'-spent');
          assert.deepEqual(await p.evaluate(() => [__vr.cur.haz.flashes,__vr.input.tb.flash.dataset.m,__vr.input.tb.flash.querySelector('em').textContent]),[0,'idle','0']);
        }
      }
      await p.setViewportSize({width:390,height:844});
      await p.evaluate(async () => {
        const V = __vr; delete V.state.d.seen['kit.flash']; V.input.use('touch');
        await V.debug.start({place:'corner',first:true,gear:{},kit:'',seed:5}); V.cur.api.coach.tap({});
      });
      await g.step(8); await p.evaluate(() => {
        const S = __vr.cur, p = S.player.pos; S.guards.spawn('guard',p.x+3,p.z,{state:'chase'});
      }); await g.step(4); await snap(lang+'-coach');
      if (!process.argv.includes('--guide')) {
        await p.setViewportSize({width:1280,height:800}); await p.evaluate(async () => { __vr.input.use('kbm'); await (await import('/tools/pages/street.js')).show('kit'); });
        await snap(lang+'-kit');
      }
      assert.deepEqual(g.errors,[]);
    } finally { await g.close(); }
  }
} finally { await H.close(); }
assert.deepEqual(bad,[]);

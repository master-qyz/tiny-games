// 离线走老街的放映员和行动页，量同一帧，输出在工程旁的 shots。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { playHeist } from './bot-heist.mjs';
import { host, cli } from './drive.mjs';
process.env.VR_OFFLINE = '1';
const issues = [], opts = cli(), H = await host(), dir = '../shots/', names = ['casino','mansion','mint','port'];
const views = [[390,844],[834,1194],[1280,800]];
// 机器忙时偶尔首屏超时，关掉这一个页面再开，断言照常跑。
async function openView(o) {
  try { return await H.open(o); } catch (e) {
    if (e.name !== 'TimeoutError') throw e;
    for (const ctx of H.browser.contexts()) await ctx.close();
    return H.open(o);
  }
}
async function dress(g, spec) {
  return g.page.evaluate(async ({ id, open, tonight, mode, n, old, held, kept }) => {
    const V = __vr, { fresh } = await import('/src/game/fresh.js'), { SETS } = await import('/src/data/street.js'), { onSet } = await import('/src/game/special.js'), d = fresh(37);
    V.ui.instant = true; V.ui.closeAll(); d.stat.runs = 58; d.stat.wins = 39; d.story.ch = 8; d.story.ended = d.story.home = 47; d.street.tier = 5; d.cash = 234500;
    for (const k in d.street.shops) d.street.shops[k] = 2;
    for (const set of Object.values(SETS)) if (open.includes(set.opens)) {
      for (const r of set.items) d.relics.home[r] = 33;
      d.special.open.push(set.opens); d.special.done[set.opens] = 2; d.places[set.opens] = { runs:3,wins:2,best:124300,jack:+(set.opens !== 'mint') };
    }
    if (!old) for (const id of open) d.seen['invite:' + id] = 2;
    if (!held && !old) d.relics.home.chair = 1;
    const { ITEMS, CREW } = await import('/src/data/kit.js'); for (const k of Object.keys({ ...ITEMS,...CREW })) d.seen['got:' + k] = 2;
    d.night.at = 'reserve'; d.special.card = tonight || null; d.special.kept = kept || null; d.special.seed = 100; d.special.n = n || 0;
    if (held) { delete d.special.done.casino; delete d.places.casino; }
    if (mode === 'home') {
      const set = Object.values(SETS).find((s) => s.opens === id); for (const r of set.items) d.relics.home[r] = 58;
      onSet(d,set.id); d.street.show.push({ k:'special',id });
    }
    V.state._swap(d); await V.go('street',{ mode:mode || 'free' }); if (!mode) V.cur.open('job',{ quiet:true,id });
    V.input.use(navigator.maxTouchPoints ? 'touch' : 'kbm');
  },spec);
}
const advance = (g,secs) => g.page.evaluate(async (s) => {
  for (let i=0;i<s*30;i++) { __vr.step(1/30); await Promise.resolve(); }
  await document.fonts.ready; for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) a.finish();
},secs);
async function snap(g,file) {
  await advance(g,0);
  await g.page.evaluate(() => { const info = __vr.engine.renderer.info; info.autoReset = false; info.reset(); });
  await g.shot(dir + file + '.jpg');
  const report = await g.page.evaluate(() => {
    const i = __vr.engine.renderer.info, strip = document.querySelector('.strip'); i.autoReset = true;
    const sel = document.querySelector('.stamp.sel'), rect = sel?.getBoundingClientRect(), track = strip?.getBoundingClientRect(), modal = document.querySelector('.modal.invite'), bad = [];
    if (rect && (rect.left < track.left-1 || rect.right > track.right+1)) bad.push('选中不在画内');
    for (const el of document.querySelectorAll('.stamp-name,.stamp-now,.inv-why,.inv-art b')) if (el.scrollWidth > el.clientWidth+1) bad.push(el.textContent);
    if (modal && (modal.scrollHeight > modal.clientHeight+1 || modal.scrollWidth > modal.clientWidth+1)) bad.push('弹窗溢出');
    return { tris:i.render.triangles,calls:i.render.calls,count:strip?.children.length,w:strip?.clientWidth,total:strip?.scrollWidth,x:strip?.scrollLeft,sel:sel?.dataset.focus,show:__vr.cur.runner?.id,bad };
  });
  console.log(file,JSON.stringify(report)); if (report.bad.length) issues.push(file + ' ' + report.bad.join(',')); return report;
}
try {
  for (const lang of ['zh','en']) for (const [w,h] of views) {
    if (opts.w && w !== +opts.w || opts.lang && lang !== opts.lang) continue;
    if (opts.resume && existsSync(dir+lang+'-'+w+'-busy.jpg') && existsSync(dir+lang+'-'+w+'-full.jpg')) continue;
    const g = await openView({ w,h,touch:w<1000,lang,params:'debug&fresh&q=low&noloop&norender' }), prefix = lang+'-'+w+'-';
    g.page.on('console',(m) => { if (/演出.*出错|演出收尾/.test(m.text())) g.errors.push(m.text()); });
    try {
      if (opts.base || opts.compare && w===390 && lang==='zh') {
        await dress(g,{open:names,n:1,old:opts.base === 'before'}); await advance(g,1.7); await snap(g,(opts.base || 'after')+'-street');
        await g.page.evaluate(() => __vr.debug.start({ place:'corner',ch:1,seed:5,gear:'fair' })); await advance(g,4); await snap(g,(opts.base || 'after')+'-bank');
        if (opts.compare) { const r = await playHeist(g.page,'corner',{ seed:5 }); console.log('bot-heist',JSON.stringify({ ended:r.ended,busted:r.busted,stuck:r.stuck,errors:r.errors })); }
      }
      if (!opts.base) {
        const pick = async (id) => { await g.page.evaluate((k) => document.querySelector('[data-focus=bank-'+k+']').click(),id); await advance(g,1.5); };
        const click = async (selector) => { await g.page.evaluate((q) => document.querySelector(q).click(),selector); await advance(g,1.6); };
        const shot = (kind) => snap(g,prefix+kind), reuse = opts.redo && existsSync(dir+prefix+'full.jpg');
        if (!opts.strip) for (const id of names) {
          if (opts.id && opts.id !== id) continue;
          await dress(g,{ mode:'home',open:[],id }); await advance(g,3.35);
          const stage = await shot(id+'-scene'); assert.equal(stage.show,'invite:'+id);
          if (id === 'casino') await advance(g,10); else { await g.page.evaluate(() => __vr.cur.runner.skip()); await advance(g,2); }
          if (!reuse) await shot(id+'-card'); assert.equal(await g.page.locator('.inv-art b').count(),3);
          await click('.invite .modal-btns button'); assert.equal(await g.page.locator('.stamp.sel').getAttribute('data-focus'),'bank-'+id);
          if (id === 'casino') { assert.equal(await g.page.locator('.modal').count(),0); await shot('tonight'); }
        }
        if (!opts.id && !reuse) {
          await dress(g,{ open:[],id:'casino' }); await advance(g,1.5); await shot('secret');
          await dress(g,{ open:['casino'],id:'casino',n:1 }); await advance(g,1.5); await shot('rest');
          await dress(g,{ open:['casino'],id:'casino',held:true,tonight:'casino' }); await advance(g,1.5); await shot('held');
          await dress(g,{ open:names,old:true,n:1 }); await advance(g,1.5); await shot('old'); await click('.invite.old .modal-btns button');
          for (const id of names) { await pick(id); const row = await shot(id+'-closed'); assert.equal(row.count,10); }
        }
        if (!opts.id) {
          await dress(g,{ open:names,id:'mansion',tonight:'port',kept:'mansion' }); await advance(g,1.5); await shot('kept'); await pick('mint'); await shot('busy');
        }
        if (!opts.id && !reuse) {
          await dress(g,{ open:names,id:'port',tonight:'port' }); await advance(g,1.5); const row = await shot('full'); assert.equal(row.count,10);
          if (w === 390) {
            const r = await g.page.locator('.strip').boundingBox(), y = Math.round(r.y + r.height / 2), cd = await g.ctx.newCDPSession(g.page);
            const swipe = (type,x) => cd.send('Input.dispatchTouchEvent',{ type,touchPoints:x ? [{x,y}] : [] });
            await swipe('touchStart',55); for(let x=70;x<=335;x+=15) await swipe('touchMove',x); await swipe('touchEnd'); await g.page.waitForTimeout(450);
            const pos = await g.page.locator('.strip').evaluate((n) => n.scrollLeft); console.log('手指横滑',row.x,pos); if (!(pos < row.x)) issues.push(prefix+'横滑不动');
          }
        }
      }
      if (g.errors.length) throw Error(g.errors.join('\n'));
    } catch (e) { console.error(prefix,e.message,g.errors); issues.push(prefix+e.message); } finally { await g.close(); }
  }
} finally { await H.close(); }
assert.deepEqual(issues,[]);

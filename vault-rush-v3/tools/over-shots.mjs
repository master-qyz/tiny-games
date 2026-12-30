// 车尾同机位、同一车厢的对照。用 gl-hook 把读回像素的等待也算进一帧。
import { readFileSync } from 'node:fs';
import { launch } from './drive.mjs';
const receipt = process.argv.includes('--receipt'), road = receipt || process.argv.includes('--road'), live = process.argv.includes('--live'), perf = process.argv.includes('--perf'), over = !process.argv.includes('--off');
process.env.VR_OFFLINE = '1';
const g = await launch({ params: 'debug&fresh&noloop&q=' + (perf ? 'high' : 'low&norender'), w: perf ? 640 : live ? 760 : 960, h: perf ? 360 : live ? 490 : 640, init: readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8') });
const page = g.page, shot = name => g.shot('../shots/' + name + '.png');
try {
  if (live) {
    for (const [place,ch] of [['corner',1],['savings',2],['central',4]]) {
      if (process.argv.some(x=>x.startsWith('--place=')) && !process.argv.includes('--place='+place)) continue;
      await page.evaluate(async ({place,ch}) => {
        const V = __vr, { Bot } = await import('/tools/bots/bank.js'); V.state.reset(); V.state.d.stat.wins = V.state.d.stat.runs = 1;
        await V.debug.start({ place, ch, seed:5, tier:1, gear:'fair', over:true, relic:null });
        globalThis.__haul = new Bot(V.cur,{skill:'good',leave:6}); V.finishHeist = () => {};
      },{place,ch});
      for (const i of [0,1,2]) {
        console.log(await page.evaluate(i => {
          const V = __vr, S = V.cur;
          for (let n=0; n<5000; n++) { V.input.bot=__haul.step(1/30); V.step(1/30);
            // 快进不渲染，照 Engine.render 推进闪光衰减，别让几十秒前的闪光留在画面上。
            const e=V.engine; e.trauma=Math.max(0,e.trauma-1.7/30);
            for (const k in e.kick) e.kick[k]=Math.max(e.hold[k],e.kick[k]*Math.exp(-5.5/30));
            if (S.phase==='done' || i===0 && (S.van.used>=S.van.cap || S.van.roof.used) && S.engine.kick.flash < .1 || i===1 && S.van.roof.stack?.vis.size>=10 && S.engine.kick.flash < .1 || i===2 && S.phase==='leaving' && S.leaveT>.65) break;
          }
          V.input.bot=null; return [S.run.place.id,S.phase,S.van.full,S.van.roof.used,S.t];
        },i)); await shot(place+'-'+i);
      }
    }
  } else {
  console.log(await page.evaluate(async ({over,perf}) => {
    const V = __vr; await V.debug.start({ place: 'central', ch: 4, tier: 1, gear: 'fair', seed: 5, over, relic: null }); V.fast(4);
    const S = V.cur, van = S.van, put = t => { if (!van.load(S.take.make(t, { kind: 'show' }))) throw Error(t); };
    for (let i = 0; i < van.cap * 2; i++) put('gold');
    V.fast(1.5); const cam = S.camera.clone();
    const before = perf && over ? (__frame(3), [__frame(7),V.engine.renderer.info.render.triangles]) : null;
    if (over) {
      for (const t of ['pallet','piano','safe','painting','coin','coin','gold','gold','coin','coin','gold','gold','coin','coin','coin','coin']) { put(t); V.fast(.13); }
      V.fast(1.5);
    } else V.fast(3.58);
    if (perf) S.camera.copy(cam);
    return { before, scene: V.name, cap: van.cap, slots: van.full, roof: S.run.cargo.filter(c => c.roof).length, phase: S.phase };
  }, {over,perf}));
  if (perf) console.log(await page.evaluate(() => { __frame(3); const r = __frame(7); return [r, __vr.engine.renderer.info.render.triangles]; }));
  if (!road) await shot(perf ? over ? 'perf-full' : 'perf-control' : 'bank');
  if (!perf) {
    if (!road) {
    await page.evaluate(() => {
      const S = __vr.cur,v=S.van.root.position, c=S.camera, p=c.position.clone().set(v.x+7,6.6,v.z+10);
      S.cam.shot(p,p.clone().set(v.x,2.35,v.z),35); S.hud.root.hidden=true;
    });
    await shot('detail');
    }
    console.log(await page.evaluate(async () => {
      const V=__vr, S=V.cur, r=S.run; S._finalize(true,'door'); V.state.d.seen.escape=1;
      await V.go('escape',{run:r}); const E=V.cur,v=E.van;
      V.input.bot={move:{x:0,y:1}}; V.fast(4);
      V.input.bot.move.x=1; V.fast(.32); return [v.s,v.tilt,v.roof.height,r.spilled?.length,E.track.at(v.s).k];
    }));
    if (!receipt) await shot('turn');
    console.log(await page.evaluate(() => {
      const V=__vr,E=V.cur,v=E.van; V.input.bot.move.x=0;
      E.traffic.add({ t:E.traffic.types[0], x:v.x+1.5, s:v.s+9, v:0, v0:0, stay:true });
      V.fast(1,()=>E.count.hits>0); V.fast(.17);
      return [v.s, v.roof.height, E.count.hits, E.run.spilled?.map(c=>c.type)];
    }));
    if (!receipt) await shot('hit-1');
    for (const i of [2,3]) { await page.evaluate(()=>__vr.fast(.23)); if (!receipt) await shot('hit-'+i); }
    console.log(await page.evaluate(async () => {
      const V=__vr,E=V.cur,r=E.run; V.input.bot=null; E.win('',''); r.roadSecs=E.t;
      const sum=V.state.settle(r); await V.go('street',{mode:'free'}); const S=V.cur;
      const { mountResult }=await import('/src/street/ui/result.js');
      S.close(true); S.ticket=mountResult(S,{snap:sum.snap,live:true,done:()=>{}}); S.mode=S.el.dataset.mode='home'; S.cam.to('van',0); S._size(true);
      S.ticket.skip(); V.fast(.5);
      const el=document.querySelector('.r-lines .r-note'); if (el) { const body=document.querySelector('.r-body'); body.scrollTop+=el.getBoundingClientRect().top-body.getBoundingClientRect().top-body.clientHeight*.38; }
      return [sum.total,sum.snap.roof,el?.textContent,__frame(2)];
    }));
    await shot('receipt');
  }
  }
} finally { console.log(g.errors); await g.close(); }

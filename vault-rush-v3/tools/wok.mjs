// 同副牌，原银行司机来回各一晚。只改送货那一段的按键。--shots 连拍第一次出锅，--deep 专跑二号库，--extra-only 补拍弹猫和送锅。
import { openGame } from './bot-heist.mjs';
import assert from 'node:assert/strict';

const onlyDeep = process.argv.includes('--deep'), extra = process.argv.includes('--extra-only'), gift = process.argv.includes('--gift-only'), shots = gift || extra || process.argv.includes('--shots'), seed = +(process.argv.find(x=>x.startsWith('--seed='))?.slice(7) || 1);
const g = await openGame({ params:'debug&fresh&noloop&'+(shots ? 'q=high' : 'q=low&norender'),w:960,h:600 });
async function begin({place,ch,wok,seed,deep}) {
  const V = __vr, { Bot } = await import('/tools/bots/bank.js'), { space } = await import('/src/heist/mods/kit/wok.js'), { fresh } = await import('/src/game/fresh.js');
  const save = fresh(0); save.seen.heist = 1; save.stat.runs = 1; save.seed = seed;
  await V.debug.start({ save, place,ch,seed,tier:1,gear:'fair',kit:{ items:wok?['wok']:[],lv:{wok:1} },relic:null });
  const S = V.cur, P = S.player, run = S.run, W = S.mods.list.find(m=>m.id==='kit/wok'), dt = 1/30, bot = new Bot(S,{}), logs = [];
  const empty = () => ({ move:{ x:0,y:0 } });
  let end = false, t = 0, dist = 0, first, aiming = 0, frames = 0, flash = 0;
  V.finishHeist = () => { end = true; };
  // 专项跑法，直奔后排二号、三号库。只按键走路开门，货架拿几件就打一次。
  const back = (p) => ['D','E'].includes(S.areas.at(p.x,p.z)?.id);
  const dive = () => {
    const p = P.pos, b = empty(), f = S.grid.distField(p.x,p.z);
    let best = null, d = Infinity;
    for (const s of S.level.shelves) if (s.n && back(s) && !S.areas.under(s.x,s.z)) {
      const x = s.x + Math.sin(s.yaw)*.8, z = s.z + Math.cos(s.yaw)*.8, l = S.grid.dist(f,x,z);
      if (l < d) { best = {kind:s.type,o:s,x,z}; d=l; }
    }
    if (best) {
      const near = S.interact.cur;
      if (near?.sh===best.o && !near.dim) b.action = true;
      else bot.goto(b,best.x,best.z,{run:true,near:.25});
      return b;
    }
    for (const r of S.areas.rooms) if (r.id==='D' || r.id==='E') {
      const o = r.doors[0], x = o.x-o.nx*.8, z = o.z-o.nz*.8, l = S.grid.dist(f,x,z);
      if (l<d && (r.hid)) { d=l; best={o,x,z}; }
    }
    if (!best) return bot.step(dt);
    if (best.o.state==='open' || !best.o.room.locked) bot.goto(b,best.x,best.z+2,{run:true,near:.1});
    else if (S.interact.cur?.kind==='door') b.action=!S.input.btn('action').down;
    else bot.goto(b,best.x,best.z,{run:true,near:.1});
    return b;
  };
  const send = () => {
    if (!W || S.phase!=='play' || P.grab || P.busy || S.run.chase.took) return bot.step(dt);
    const p = P.pos, h = P.held, b = empty(), job = bot.job;
    if (W.st!=='pack') {
      if (W.st==='place' || W.st==='fix' || W.cook) return b;
      if (W.near) {
        if (W.st==='tip' || W.ready && (P.bag.length || h)) { b.action = !S.input.btn('action').down; return b; }
        b.tool = true; return b;
      }
      bot.goto(b,W.x,W.z,{near:.6}); return b;
    }
    const focus = deep && logs.length<7 && S.time>20;
    if (focus && (!back(p) || (h?.kind==='stack' ? h.bars.length+h.pend<4 && S.interact.cur?.sh?.n : !h && P.bag.length<8 && (!P.bag.length || S.interact.cur?.sh?.n)))) return dive();
    const take = focus || (h ? h.kind==='stack' ? h.bars.length+h.pend >= Math.min(9,P.st.stackMax) || !job || bot.done(job) : h.kind==='sack' || h.item?.type==='painting'
      : P.bag.length && (!job || bot.done(job) || P.bagSlots>=P.bagCap*.92));
    if (!take || S.van.inZone(p.x,p.z,1) || S.time<8) { aiming = 0; return bot.step(dt); }
    if (W.cool>0) return b;
    if (++aiming > 50) { aiming = 0; return bot.step(dt); }
    const room = a => space(S,p.x+Math.sin(a),p.z+Math.cos(a)) && (!focus || back({x:p.x+Math.sin(a),z:p.z+Math.cos(a)}));
    if (room(P.yaw) && P.speed < 1) { b.tool = true; aiming = 0; bot.job = null; return b; }
    if (room(P.yaw)) return b;
    for (let i=1; i<=16; i++) {
      const a = P.yaw+Math.PI/8*Math.ceil(i/2)*(i%2?1:-1);
      if (room(a)) { b.move.x = Math.sin(a)*.42; b.move.y = -Math.cos(a)*.42; return b; }
    }
    bot.dock(b); return b;
  };
  window.wokStep = (stop) => {
    while (!end && frames++ < 30*220) {
      const play = S.phase==='play', x = P.pos.x,z = P.pos.z;
      V.input.bot = send(); V.step(dt);
      if (play) { t+=dt; dist+=Math.hypot(P.pos.x-x,P.pos.z-z); }
      if (W?.n.pots>logs.length) { first ??= t; logs.push([+t.toFixed(2),+W.x.toFixed(1),+W.z.toFixed(1),S.areas.at(W.x,W.z)?.id || '-',W.n.items]); }
      if (S.phase==='done') break;
      if (stop && (flash===0 && t>.3 || flash===1 && W?.st==='down' || flash===2 && W?.cook?.t>.26 || flash>=3 && first && t-first>=[0,0,0,.19,.38,.68,1.06][flash])) {
        if (flash===1) window.wokSpot = [P.pos.x,P.pos.z,P.yaw];
        flash++; return { at:+t.toFixed(2), n:flash, loc:[x,z], items:W?.n.items };
      }
    }
    V.input.bot = null;
    return { done:true,place,wok,deep,seed,n:run.cargo.length,slots:S.van.full,cash:run.cargo.reduce((s,c)=>s+c.value,0),secs:+t.toFixed(2),m:+dist.toFixed(1),first:first && +first.toFixed(2),logs,pots:W?.n.pots,how:run.how,busted:run.busted,phase:S.phase };
  };
  return JSON.stringify(run.hand);
}
async function frame(name,t) {
  const file = '../shots/'+name+'.png';
  await g.page.evaluate(()=>{const i=__vr.engine.renderer.info;i.autoReset=false;i.reset();});
  await g.shot(file);
  const count=await g.page.evaluate(()=>{const i=__vr.engine.renderer.info;i.autoReset=true;return [i.render.triangles,i.render.calls];});
  console.log(file,t,...count);
}
// 另拍演出。老街同一帧只切锅的显隐。猫用上一场的锅，等凉透再按住动作。
async function extras() {
  const ready = await g.page.evaluate(async()=>{
    const S = __vr.cur, W = S.mods.list.find(m=>m.id==='kit/wok'), { Hand } = await import('/tools/bots/kit.js'), t = window.hand = new Hand();
    t.calm(); t.at(...wokSpot); t.sec(3.3); if (W.st==='pack') { t.tap('tool'); t.sec(.45); }
    if (S.player.held || S.player.bag.length) { t.tap('action'); t.sec(3.8); }
    S.ring('clock');
    return [W.st, S.interact.cur?.kind, S.player.held?.kind,S.player.bag.length];
  });
  console.log('弹猫前',ready); assert.deepEqual(ready,['down','wok',undefined,0]);
  for (const [n,d] of [.6,.6,.55,.35].entries()) {
    const at = await g.page.evaluate(([n,d])=>{hand.sec(d,{action:!n});const S=__vr.cur,P=S.player; return [P.ch.root.position.toArray(),S.van.inZone(P.pos.x,P.pos.z)];},[n,d]);
    if (n===1) assert.ok(at[0][1]>6.2); if (n===3) assert.equal(at[1],true); await frame('cat-'+n,at);
  }
  await g.page.evaluate(()=>hand.undo());
}
async function present() {
  await g.page.evaluate(async()=>{
    const V = __vr, {fresh}=await import('/src/game/fresh.js'), d=fresh(7);
    d.stat.runs=1; d.street.shops.noodle=1; d.street.show.push({k:'box'}); V.input.bot=null; V.state._swap(d); await V.go('street',{mode:'home'}); const S=V.cur;
    for (let i=0;i<450 && S.runner.id!=='gift';i++) { V.step(1/30); await Promise.resolve(); }
    for (let i=0;i<42;i++) { V.step(1/30); await Promise.resolve(); }
    if (S.runner.id!=='gift' || S.door) throw Error('没到王婶送锅');
  });
  for (const on of [false,true]) {
    await g.page.evaluate(on=>{const S=__vr.cur; S.folk.find('wang').item.obj.visible=on; S.light.sun.light.shadow.needsUpdate=true;},on);
    await frame('gift-'+Number(on),on);
  }
}
try {
  for (const deep of gift ? [] : onlyDeep ? [true] : shots ? [false] : [true,false]) for (const [place,ch] of [['corner',1],['savings',2],['central',4]]) {
    if ((deep || extra) && place!=='central') continue;
    if (process.argv.some(x=>x.startsWith('--place=')) && !process.argv.includes('--place='+place)) continue;
    let hand;
    for (const wok of deep || extra ? [true] : [false,true]) {
      const h = await g.page.evaluate(begin,{place,ch,wok,seed,deep}); if (hand) assert.equal(h,hand); hand = h;
      for (;;) {
        const r = await g.page.evaluate(stop=>wokStep(stop),shots);
        if (r.done) { console.log(JSON.stringify(r)); break; }
        if (!extra) await frame((deep?'deep':place)+'-'+(wok?r.n:0),r.at);
        if (!wok || r.n===7) break;
      }
    }
  }
  if (extra || shots && process.argv.includes('--extras')) { await extras(); await present(); } else if (gift) await present();
  assert.deepEqual(g.errors,[]);
} finally { await g.close(); }

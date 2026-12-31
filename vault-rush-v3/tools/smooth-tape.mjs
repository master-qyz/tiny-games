// 在模拟页面录按键。打包版只回放输入，免得把机器人的寻路算成游戏的。
import { launch } from './sim/page.mjs';
import { cli } from './drive.mjs';
import { writeFileSync } from 'node:fs';

const a = cli(), g = await launch({params:'debug&fresh&mode=free&intro=1&q=mid&noloop&norender',w:1180,h:820});
try {
  const V=__vr, {Body}=await __imp('/tools/bots/core.js'), {Delivery}=await __imp('/tools/kit/delivery.js');
  await __imp('/tools/bots/big.js'); await __imp('/tools/bots/road.js');
  V.finishHeist=V.finishEscape=()=>{}; V.input.use('touch');
  for(const place of (a.places||'corner,savings,central').split(',')) for(const seed of (a.seed||'5').split(',').map(Number)){
    V.state.reset(); V.state.d.seed=13;
    const opt=place==='corner'?null:{place,seed,gear:'fair',ch:place==='savings'?2:4,first:false,tier:1,relic:null,kit:place==='savings'?'wok':'hammer',over:true};
    if(opt)await V.start(opt);else await V.startRun(null);
    const S=V.cur,R=S.run, dt=1/(+a.hz||20), data={opt,dt,keys:[],road:[]}, bot=new Delivery(S), body=new Body(S,{skill:'good',seed:5}), drivers=[{...__bots.drivers.get('coach'),mem:{}}];
    S.update(.0001,.0001);
    const ev={}; let t=0;
    for(const k of ['room:open','loaded','alarm','wave','leave']) S.bus.on(k,()=>ev[k]??=t);
    for(let i=0;i<140/dt&&S.phase!=='done';i++){
      t=+(i*dt).toFixed(2); let b={move:{x:0,y:0}};
      if(S.phase==='play'){
        if(!opt&&S.api.coach.step!==6&&t<52)b=body.step(dt,drivers);
        else if(!opt&&t>=56){const d=S.grid.van.door; if(body.go(b,d.x-.2,d.z,{near:.5}))b.action=true;}
        else {
          if(t>+(a.take||40)&&opt)bot.o.take=999;
          if(!opt) bot.o.skip=['trophy'];
          if(t>+(a.leave||69))bot.o.leave=999;
          b=bot.step(dt);
          if(bot.hammer&&!bot.hammer.n.swings&&S.t-S._t0>5&&S.t-S._t0<5.6)b.tool=true;
        }
      }
      V.input.bot=b; data.keys.push(b); V.step(dt);
      if(S.player.bag.length)ev.bag??=t;
      if(bot.wok?.n.pots)ev.wok??=t;
      if(bot.hammer?.n.swings)ev.hammer??=t;
    }
    console.log(place,seed,R.seed,R.kit.items,R.alarmBy,R.how,R.cargo.length,t,ev);
    if(a.out){
      if(!R.busted&&R.cargo.length){
        await V.go('escape',{run:R});const E=V.cur, B=new Body(E,{skill:'good',road:'good',seed:5}), drivers=[{...__bots.drivers.get('road'),mem:{}}];
        E.update(.0001,.0001);
        for(let i=0;i<65/dt;i++){const b=B.step(dt,drivers);data.road.push(b);V.input.bot=b;V.step(dt);if(E.over)break;}
      }
      writeFileSync(a.out+'/'+place+'-keys.json',JSON.stringify(data));
    }
  }
  if(g.errors.length)throw Error(g.errors[0]);
}finally{await g.close();}

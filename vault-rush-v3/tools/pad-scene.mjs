// 同一份种子、装备、机位用于计时和画面复核。
export async function setup({id,l,shot,pc=l<0,raw=false,still=false,fill=false}){
  const V=__vr,E=V.engine,d=V.state.d,I=E.renderer.info;
  V.ui.instant=true;V.ui.closeAll();V.finishHeist=V.finishEscape=()=>{};V.input.use(pc?'kbm':'touch');E.frozen=true;
  if(l>=0){E.stood={};E.start=l;E._level(l);E.saved={street:l,heist:l,escape:l};}
  d.seed=5;d.stat.wins=d.stat.runs=9;d.story.ch=6;d.seen.escape=1;
  let bot;
  if(id==='street'){
    const s=d.street;s.tier=5;s.visit=80;d.story.ch=8;d.story.home=90;d.story.ended=true;
    for(const k of ['garage','noodle','tea','grocer','barber','laundry','gallery','club'])s.shops[k]=3;
    for(const k of ['lamp','chess','grill','line','lantern','candy','toycar','tree'])s.plaza[k]={at:0,on:1};
    for(const k of ['pot','parrot','cannon','chair','fish','wax','jukebox','engine','piano','tumbler','dragon','goose'])d.relics.home[k]=1;
    for(const k of ['coin','bell','eye','plaque','whisker','paw'])d.story.got[k]=1;
    V.state.touch();await V.go('street',{mode:'free'});V.cur.close(true);V.cur.cam.home();V.fast(3);
  }else if(id==='road'){
    // 独立进场时高低档在碰车后会走到不同位置。另拍一组，锁住车流和货物再换到自动档。
    if(still&&shot&&l>=0)E.setQuality('ultra');
    await V.go('escape',{run:V.fakeRun('central',{ch:7,gear:'fair',seed:5,over:true,load:2,stars:4})});
  }else{
    if(id==='door')history.replaceState(null,'',location.href+'&intro=1');
    await V.debug.start({place:id==='door'?'corner':id==='alarm'?'central':id,seed:5,gear:'fair',tier:1,ch:6,first:false,relic:null});
    if(id!=='door')bot=new PadBot(V.cur,{skill:'good'});
  }
  const S=V.cur;V.ui.closeAll();I.autoReset=false;
  const control=dt=>{
    if(bot){
      if(id==='alarm'){S.player.inv=1;S.guards.waveT=99;}
      V.input.bot=bot.step(dt);
    }
    if(id==='road'){
      const v=S.van;v.hp=v.maxHp;const k=S.track.at(v.s).k;V.input.bot={move:{x:Math.max(-1,Math.min(1,-v.x*.3-k*v.v*v.v*.2/11)),y:0}};
    }
  };
  if(id==='door'){if(!S.show.full)throw Error('破门演出没开');while(!S.show.done.bang&&S.phase==='intro')updateGame();}
  else if(id!=='street')V.fast(id==='road'?12:7,()=>control(1/30));
  if(id==='alarm'){
    S.time=.01;S.ring('clock');const p=S.player.pos,G=S.guards;
    while(G.list.length<8){const a=G.list.length*Math.PI/4;G.spawn('guard',p.x+Math.cos(a)*6,p.z+Math.sin(a)*6);}
    for(const g of G.list)g.state='chase';
    V.fast(1,()=>control(1/30));
  }
  if(!still&&l>=0&&E.level!==l)throw Error('档位不对 '+E.level);
  if(shot)glMode('real');
  // 统一后视镜钟，快进时也按每三个 60Hz 帧刷新一次。
  let clock=0;
  if(S.mirror)Object.defineProperty(S.mirror,'at',{get(){return ++clock%3===1?-1e9:Infinity;},set(){}});
  function updateGame(){V.step(1/60);}
  function renderGame(){I.reset();E.render(S.scene,S.camera,1/60);}
  window.framesForTest=(n,mode)=>new Promise((resolve,reject)=>{
    let i=0;const result={times:[],count:[]},watch=mode==='count'?beginCount():null;
    function part(){
      try{
        const begin=performance.now();
        do{
          control(1/60);watch?.start();
          const t=performance.now();updateGame();const u=performance.now();renderGame();const b=performance.now();
          if(watch)result.count.push({...watch.stop(),tri:I.render.triangles,calls:I.render.calls});
          else result.times.push([u-t,b-u,b-t]);
          i++;
        }while(i<n&&performance.now()-begin<65);
        if(i<n)setTimeout(part,0);else resolve({...result,...watch?.done()});
      }catch(e){reject(e);}
    }
    setTimeout(part,0);
  });
  if(fill){for(let i=0;i<48;i++){control(1/60);updateGame();}return;}
  if(!shot)await framesForTest(48,'warm');
  else{for(let i=0;i<48;i++){control(1/60);updateGame();}// 快进中没有渲染，破门时的一帧闪白会一直积到现在。对照图只保留场景持续效果。
    // 竖屏原图：银行分别对准信用社门面、中央行两排柜台之间。计时仍跟着角色走。
    if(raw&&!pc&&(id==='corner'||id==='central')){
      const G=S.grid,t=S.cam.t.clone(),p=t.clone(),front=id==='corner';
      if(front)t.set(G.front.x,1.35,G.front.z);else t.set(G.X(9),.7,G.Z(8));
      p.copy(t);p.y+=front?7:13;p.z+=front?14:10;S.cam.shot(p,t,36);S.light.update(0);
    }
    if(still&&id==='road'&&l>=0){
      E.scene=S.scene;E.setQuality('auto');E._level(l);S.mirror.update(0);
      if(E.level!==l)throw Error('自动档不对');
    }
    Object.assign(E.kick,E.hold);E.trauma=0;E.shadowAge=Infinity;if(S.light?.sun?.light)S.light.sun.light.shadow.needsUpdate=true;renderGame();}
  if(l>=0&&E.fastPath===false&&E.safety.force!=='0')throw Error('意外回退 '+E.safety.reason);
  return {fast:E.fastPath,raw:shot&&(raw||l<0)?E.canvas.toDataURL():null,id,l,device:[innerWidth,innerHeight,devicePixelRatio,matchMedia('(pointer: coarse)').matches],size:[E.pw,E.ph],phase:S.phase,alarm:S.alarm,guards:S.guards?.list.length,roof:S.run?.cargo.filter(x=>x.roof).length,tier:S.town?.plan?.tier,cargo:S.run?.cargo.length,bag:S.player?.bag.length,held:S.player?.held?.kind,level:E.level};
}

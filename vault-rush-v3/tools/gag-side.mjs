// 老街走原来的演出队列和买入按钮。搬货固定脚下和速度、推近镜头，方便看围巾、手和货。
export async function side(g,ev,want,snap,K) {
  const town=['moth','snip','bag','smog'].filter(want);
  if(town.length) await ev(async ()=>{
    const V=__vr,{fresh}=await import('/src/game/fresh.js'), {SOON}=await import('/src/data/ready.js'),d=fresh(5);
    for(const k of [...SOON]) if(/^(shop|plaza|kit|relic):/.test(k)) SOON.delete(k);
    d.stat.runs=9; d.stat.wins=8; d.story.ch=7; d.cash=45e7; d.street.shops.noodle=1; d.street.tier=1; d.street.shops.tea=1;
    V.state._swap(d); await V.go('street',{mode:'free'}); V.fast(.6);
  });
  for(const id of town) {
    const fit=id==='bag'||id==='smog', ok=await ev(async ({id,fit})=>{
      const V=__vr,S=V.cur; S.runner.skipAll(); S._unlock(); S._mode('free');
      if(fit) {
        const k=id==='bag'?'backpack':'engine'; S.open('gear',{id:k});
        for(let j=0; j<400&&!S.indoor;j++) { V.step(.033); await new Promise(ok=>setTimeout(ok,20)); }
        if(!S.indoor) return '没进车库';
        S.hud.look(k); S.hud.reveal(k); V.fast(1.4); const r=S.hud.buy('gear:'+k); if(!r.ok) return r;
      } else {
        S.close(true); S._mode('home'); S._lock(); S._size(true);
        if(id==='moth') S.runner.play((await import('/src/street/show/reacts.js')).default({reacts:['empty']}));
        else { S.live.street.shops.tea=0; S.runner.play((await import('/src/street/show/unveil.js')).default({k:'shop',id:'tea',from:0,to:1})); }
      }
      for(let j=0;j<260;j++) {
        V.step(1/60); await Promise.resolve();
        if(fit?S.indoor.fit?.id===id:S.runner.now?.x.bit && (id==='moth'||S.runner.now.jobs.some(q=>q.secs===1.8))) return true;
        if(j%6===0) await new Promise(ok=>setTimeout(ok,12));
      }
      return [S.mode,S.indoor?.tab,S.runner.id,S.runner.now?.x.bit,S.state.d.seen];
    },{id,fit});
    if(ok!==true) { console.log(id,'没演',ok); continue; }
    let i=0,prev=1/60;
    for(const u of (id==='snip'?[.2,.34,.51,.72,.87]:id==='moth'?[.19,.33,.5,.65,.86]:[.13,.3,.47,.64,.81])) {
      const t=K.secs[id]*u;
      await ev(async n=>{for(let j=0;j<n;j++){__vr.step(1/60);await Promise.resolve();}},Math.round(t*60)-Math.round(prev*60));
      await snap(id,t,i++); prev=t;
    }
    await ev(()=>__vr.fast(.57));
  }
  for(const id of ['peek','chin','wet','zero'].filter(want)) {
    await ev(async id=>{
      const V=__vr; await V.debug.start({place:id==='wet'?'port':'corner',first:false,gear:'fair',ch:6,seed:5}); const S=V.cur,P=S.player;
      S.bit?.dispose(); S.show.finish(true); V.fast(1.8);
      P.pos.set(S.grid.front.x,0,S.grid.front.z+.65); P.ch.root.position.copy(P.pos); P.yaw=0; P.speed=id==='wet'?5:2.4;
      S.hud.root.hidden=true; S.ui.bannerEl.hidden=true;
      if(id==='peek') S.carry.hug(S.take.make('painting',{kind:'painting'}),S.items.make('painting').mesh).lift=0;
      if(id==='chin') P.held={kind:'stack',bars:Array.from({length:5},()=>({it:S.take.make('gold',{}),h:S.items.make('gold'),j:0,pop:0})),air:[],pend:0,tx:0,tz:0,vx:0,vz:0,creak:0,danger:0,live:true};
      if(id==='wet') P.glide={}; if(id==='zero') P.bump.flinch.start(8); P._anim(0);
      if(!P.bump.flinch.kind) throw Error('没演 '+id);
    },id);
    let i=0;
    for(const u of [.1,.3,.5,.7,.9]) {
      const t=u*K.carry.time;
      await ev(t=>{
        const S=__vr.cur,P=S.player,p=P.pos; for(let i=0;i<90&&S.t<P.bump.flinch.t+t-.0001;i++){
          const dt=Math.min(1/60,P.bump.flinch.t+t-S.t); S.t+=dt; P._anim(dt);
          if(P.held?.kind==='art') S.carry._artFollow(dt,P.held); else if(P.held) S.carry._tower(dt,P.held);
        }
        S.cam.shot(p.clone().set(p.x+(P.held?.kind==='stack'?3.14:1.3),1.81,p.z+(P.held?.kind==='stack'?2.1:3.92)),p.clone().setY(1),33); S.light.update(.016);
      },t); await snap(id,t,i++);
    }
  }
}

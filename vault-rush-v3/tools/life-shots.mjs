// 真追车镜头。像横穿车连拍那样排掉不相干的险情，按同一段路开，每张之间走实际逻辑。
import { launch } from './drive.mjs';
import assert from 'node:assert/strict';
process.env.VR_OFFLINE='1';
const ids=['walk','shop','wait','pram','phone','selfie','zebra','dogs','bike','club','delivery','moto','gang','kick','board','chair','granny','patrol','bots','bed','birds','hotdog','juggle','cat','cafe','hop','chess','queue'];
const probe=process.argv.includes('cost'), pad=process.argv.includes('pad'),base=process.argv.includes('base');
const g=await launch({params:'debug&fresh&noloop&norender&q='+(pad?'ultra':'high'),w:probe?768:1280,h:probe?480:800,touch:pad}),page=g.page;
async function enter(place='corner') {
  const V=__vr,d=V.state.d; V.ui.instant=true; V.ui.closeAll(); d.seen.escape=1; d.stat.runs=d.stat.wins=7;V.engine.frozen=true;
  const run=V.fakeRun(place,{seed:71,ch:1,gear:{}});run.mods.escape=[];
  await V.go('escape',{run});
  const E=V.cur,r=E.engine.renderer;
  if(!globalThis.onStreet) { E.plan.cross.add(8); E.plan.items=[]; E.plan.pits=[]; E.tipQ=[]; E.big=null; E.heat=1;
  E.beats.update=E.police.update=E.traffic._spawn=()=>{}; E.traffic.zones.length=0; E.api.parcel.boxes=[]; }
  E.camera.updateProjectionMatrix(); r.info.autoReset=false;
  const old=new Set(E.crowd.pools?.flatMap(q=>q.meshes));
  globalThis.shotState={E,v:E.van,F:E.api.life,C:E.crowd,r,old};
  if(!globalThis.buffer) {
    globalThis.buffer=r.renderBufferDirect;
    r.renderBufferDirect=function(...args) {
      const o=args[4],I=this.info.render,c=I.calls,t=I.triangles;
      buffer.apply(this,args);
      if(o.name==='lifeBlock'||o.name==='lifeRound'||o.name.startsWith('l_')||shotState.old.has(o)) {
        shotState.dt+=I.triangles-t; shotState.dc+=I.calls-c;
      }
    };
  }
}
function prepare(id) {
  const S=shotState,{E,v,F,C}=S,sd=1, at=['walk','pram','shop','phone','selfie','wait','chess','hop','queue','cafe'].includes(id)?304:329.5;
  E.t=7; E.over=null; E.cam.set('chase',{},0); E.noSpawn=false; E.told=true;
  Object.assign(v,{s:at-54,v:E.vRef,x:id==='normal'?2.15:0,vx:0,h:0,vy:0,air:false,steer:0,yaw:0,boosting:false,nitro:.15});v.fit();
  E.input.move.y=.6; E.input.look.x=0; E.input.look.y=0; E.cam.x=v.x; E.cam.y=3.6; E.cam.h=0; E.cam.kick=0; E.cam.yaw=0; E.cam.back=0;
  for(const c of E.traffic.list) c.gone=true;
  E.traffic.list.length=0;
  for(const c of E.police.list) E.police._free(c);
  E.police.list.length=0; E.solid.sort();
  if(id==='normal') { if(F)F.acts=[]; for(let j=0;j<120;j++)E.update(1/60,1/60);return; }
  for(const p of C.list)p.s=p.atS=-99;
  E.game.timeScale=1;E.slowT=0;E.cam.t=2;E.cam.lift=0;
  C.next=v.s;C.wheel=v.s+23;C.cross=Math.floor(v.s/40);
  F.wait=F.current=null; F.wide=F.reserved=F.shield=0;
  const kind=['board','kick'].includes(id)?'skate':id;
  const a={kind,s:v.s+E.vRef*(['chair','granny','patrol'].includes(kind)?2.3:4.65),side:sd,happy:true,board:id==='board'};
  F.acts=[]; S.a=a;
  if(['walk','shop','wait','pram','phone','selfie','zebra','bike','moto','cafe','hop','chess','queue'].includes(id)) {
    const group=['wait','hop','chess','queue','cafe'].includes(id);
    // 给定点连拍的这组人留一块路沿，别把人叠放在自然生成的队尾。
    C.fill();
    for(const p of C.list)if(p.side===sd&&p.s>at-15&&p.s<at+(group?13:9))p.s=p.atS=-99;
    for(let i=0;i<(group?4:1);i++){
      const p=C.add(id,at+i*1.8,sd,i); p.dir=-1; p.step=1.06; p.lane=.7+i%2*.54; if(id==='chess')p.face='elder'; if(!i)S.p=p;
    }
  } else { F.acts=[a]; F.startAct(a); S.p=a.team[0]; }
  E.road.update(v.s); E.cam.update(1/60,1/60);
}
function advance({id,stage}) {
  const S=shotState,{E,v,C,p,a}=S;
  if(id!=='normal') {
    const timed={chair:[.63,1.74,4.21],patrol:[.6,6.25,7.89],kick:[1.14,6.3,7.6],board:[1.25,6.51,7.55],granny:[null,null,null],moto:[1.28,2.68,3.26],
      club:[.38,4.65,5.42],gang:[.37,3.24,5.58],delivery:[.49,3.48,5.52],bots:[.46,3.22,5.34],bed:[.4,3.22,5.87],birds:[.52,4.18,5.32],hotdog:[.4,3.57,5.47],cat:[.43,3.26,5.37],dogs:[.51,2.38,5.45],juggle:[.52,3.56,5.41]};
    const at=timed[id]?.[stage], right=['walk','shop','wait','pram','phone','selfie','zebra','bike','cafe','chess','hop','queue'].includes(id);
    for(let j=0;j<500;j++) {
      const d=p.s-v.s;
      if(p.t>0 && (at!=null?(a.time??p.t)>=at:d<(id==='granny'?[45,19,-.15]:id==='phone'?[29,5,.32]:[29,9,.32])[stage])) break;
      const goal=id==='patrol'||id==='gang'?0:id==='granny'?-1.15:id==='delivery'?2.21:id==='chair'?1.04:id==='moto'?-2.8:id==='birds'?-2.83:id==='club'?-2.37:id==='bots'?-2.23:right?2.48:id==='dogs'||id==='juggle'?1.86:-.84;
      E.input.move.x=Math.max(-1,Math.min(1,(goal-v.x)*.76-v.vx*.085-E.track.at(v.s).k*v.v*v.v*.018));
      E.input.look.x=0;
      if(id==='granny' && a.raised && !a.cop) a.cop=E.police.add('car',{s:a.s-3.25,x:2.1,v:0});
      E.update(E.game.timeScale/60,1/60);
    }
  }
  E.mirror.at=-1e9; E.engine.shadowAge=Infinity; S.r.shadowMap.needsUpdate=true; S.r.info.reset(); S.dt=S.dc=0;
  return [id,stage,p && +(p.s-v.s).toFixed(1),p && +p.atX.toFixed(2),p && +p.atY.toFixed(2),a?.paid,a?.stamp,a?.win,p?.hook,p?.roof,p?.kind,p?.t];
}
function result(){
  const {E,r,p}=shotState,I=r.info;
  E.camera.updateMatrixWorld(true);
  function project(a) {
    const v=E.track.pos(a.atS,a.atX,a.atY+(a.high||1.8)*.75,E.camera.position.clone()).project(E.camera);
    return [a.kind,Math.round(a.atS-E.van.s),Math.round(640*(1+v.x)),Math.round(400*(1-v.y))].join('/');
  }
  return [E.engine.quality,E.engine.fastPath,I.render.triangles,I.render.calls,I.programs.length,I.memory.geometries,I.memory.textures,shotState.dt,shotState.dc,p?project(p):E.crowd.list.filter(a=>a.drawn&&a.atS-E.van.s<16).map(project).join(' ')];
}
function everyday(place) {
  const {E,v,F}=shotState;
  F.acts=[];E.told=true;
  for(let i=0;i<({corner:365,savings:355,jewel:423,museum:372,central:434,reserve:419})[place];i++){
    E.input.move.y=.62;E.input.move.x=Math.max(-1,Math.min(1,-v.x*.69-v.vx*.091-E.track.at(v.s).k*v.v*v.v*.018));
    E.update(E.game.timeScale/60,1/60);
  }
  return [v.s,E.crowd.list.filter(p=>p.drawn&&p.atS-v.s<35).length,E.traffic.list.length];
}
try{
  for(let run=0;run<(probe&&!base?5:1);run++){
    if(probe)await page.evaluate(enter,'corner');
    const list=probe?(run<4||base?['normal']:['normal','dogs','club','gang','patrol','delivery','bed','granny']):process.argv.length>2?process.argv.slice(2).filter(id=>id!=='normal'):ids;
    for(const id of list) {
      if(!probe)await page.evaluate(enter,'corner');
      await page.evaluate(prepare,id);
      for(const stage of probe?[1]:[0,1,2]) {
        const scene=await page.evaluate(advance,{id,stage});
        if(probe) await page.evaluate(()=>{const {E}=shotState; E.engine.render(E.scene,E.camera,1/60,false,true);});
        else await g.shot('../shots/v2-'+id+'-'+stage+'.jpg');
        console.log(JSON.stringify([run,...scene,...await page.evaluate(result)]));
        assert.deepEqual(g.errors,[]);
      }
    }
  }
  if(!probe&&(process.argv.length===2||process.argv.includes('normal')))for(const place of ['corner','savings','jewel','central','museum','reserve']) {
    await page.evaluate(()=>{globalThis.onStreet=true;});await page.evaluate(enter,place);console.log(place,await page.evaluate(everyday,place));
    await page.evaluate(advance,{id:'normal',stage:1});await g.shot('../shots/street-'+place+'.jpg');
    console.log(place,await page.evaluate(result));assert.deepEqual(g.errors,[]);
  }
}finally{await g.close();}

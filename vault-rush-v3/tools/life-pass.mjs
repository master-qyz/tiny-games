// 六家街景照常开。连拍给警车和横穿车定好轨迹，排掉其他车，街坊照原逻辑走。每三帧拍一张。
import {host} from './drive.mjs';
import {mkdirSync} from 'node:fs';
process.env.VR_OFFLINE='1';
const name=process.argv[2],H=await host(),dir='../shots/'+name;
mkdirSync(dir,{recursive:true});
async function enter({place,pad,stage}){
  const V=__vr,d=V.state.d;V.ui.instant=true;V.ui.closeAll();V.finishEscape=()=>{};d.seen.escape=d.seen.parcel=1;d.stat.wins=d.stat.runs=3;
  const run=V.fakeRun(place,{seed:71,ch:4,gear:'fair',load:.8});run.mods.escape=[];
  await V.go('escape',{run});V.input.use(pad?'touch':'kbm');V.ui.wipeEl.style.display='none';
  const E=V.cur,v=E.van,C=E.crowd,T=E.traffic,P=E.police,e=E.engine,r=e.renderer,I=r.info;
  I.autoReset=false;E.told=true;V.input.bot={move:{x:0,y:.62}};
  let frame=0,targets=[];
  globalThis.photo=(n)=>{
    while(frame<n){
      V.input.bot.move.x=Math.max(-1,Math.min(1,-v.x*.69-v.vx*.091-E.track.at(v.s).k*v.v*v.v*.018));
      V.step(1/30);frame++;
    }
    E.mirror.at=-1e9;e.shadowAge=Infinity;r.shadowMap.needsUpdate=true;I.reset();e.render(E.scene,E.camera,1/30);
    const close=C.list.filter(p=>p.drawn&&p.atS-v.s<60&&p.atS>=v.s);
    return {n,s:v.s,tri:I.render.triangles,calls:I.render.calls,cost:C.art.cost,near:close.length,bikes:close.filter(p=>['bike','moto','pmoto'].includes(p.ride)).map(p=>[p.kind,p.paint,p.atS-v.s]),actors:targets.map(p=>[p.kind,p.atS-v.s,p.atX,p.atY,p.drawn])};
  };
  if(!stage)return;
  E.t=7;E.cam.set('chase',{},0);E.big=null;E.tipQ=[];E.plan.items=[];E.beats.update=()=>{};E.api.life.acts=[];
  const at=338,w=E.track.half(at);
  Object.assign(v,{s:at-21,v:9,x:2.6,vx:0,h:0,air:false,yaw:0});v.fit();v.update=dt=>{v.s+=dt*v.v;v.fit();};
  E.cam.x=v.x;E.cam.y=3.7;E.cam.d=9;E.cam.t=2;E.cam.back=0;E.cam.lift=0;
  for(const c of T.list)c.gone=true;T.list.length=T.zones.length=0;
  for(const c of P.list)P._free(c);P.list.length=0;E.solid.sort();
  const cop=P.add('car',{s:at-16,x:w-.7,v:16,yaw:.25}),c=T.add({s:at+4,x:-9,t:T.types[1],cross:1,vx:11,yaw:Math.PI/2});
  P.update=dt=>{cop.s+=cop.v*dt;cop.fit();};T.update=dt=>{c.x+=c.vx*dt;c.fit();};
  for(const p of C.list)p.s=p.atS=-99;
  C.next=at+11;C.wheel=at+90;C.cross=20;
  const p=C.add('walk',at,1),m=C.add('moto',at+4-E.vRef*.53,1);
  p.step=0;p.dir=-1;p.lane=.61;m.phase=5.6;targets=[p,m];
  for(const a of targets)a.grade=2;
  E.road.update(v.s);E.cam.update(1/30,1/30);
}
try {
  for(const pad of [false,true]){
    if(process.argv[3]&&process.argv[3]!== (pad?'pad':'desk'))continue;
    const G=await H.open({params:'debug&fresh&noloop&norender&q='+(pad?'ultra':'high'),touch:pad,w:pad?834:1280,h:pad?1194:800});
    try{
      const shot=async(id,n)=>{
        const data=await G.page.evaluate(n=>photo(n),n),file=(pad?'pad-':'desk-')+id;
        await G.page.screenshot({path:dir+'/'+file+'.jpg',type:'jpeg',quality:88,timeout:230000});
        console.log(JSON.stringify({file,...data}));
      };
      const from=process.argv[4],places=['corner','savings','jewel','central','museum','reserve'];
      if(!from) {
        await G.page.evaluate(enter,{place:'corner',pad,stage:true});
        for(let j=0;j<=7;j++)await shot('pass-'+j,18+j*3);
      }
      for(const place of places.slice(from?places.indexOf(from):0)){
        await G.page.evaluate(enter,{place,pad});
        await shot(place+'-1',178);await shot(place+'-2',283);
      }
    } finally {console.log('报错',G.errors);await G.close();}
  }
} finally {await H.close();}

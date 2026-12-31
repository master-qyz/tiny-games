// 离线软件 WebGL。按体检走位，固定状态后等画完再计时。默认先找贵的角度，--pick=上轮文件名 固定机位，--shot 存原画布。
// --dist=dist --out=scan --n=5，之后 --pick=scan --out=times，再分别加 --geo --fill 或 --shot。--entry 留着黑幕预热，量进场和首帧。
import {writeFileSync,readFileSync} from 'node:fs';
import {launch,cli} from './drive.mjs';
import {fresh} from '../src/game/fresh.js';
import {BENCH} from '../src/data/tune/bench.js';
import {courier} from '../src/ui/benchPlay.js';
import {setup} from './pad-scene.mjs';
process.env.VR_OFFLINE='1';
const a=cli(),shot=a.shot,prefix='../shots/'+(a.out||'cost'),w=+(a.w||(shot?1194:400)),h=+(a.h||(shot?834:270)),rows=[];
const all='central,corner,savings,jewel,museum,reserve,casino,mansion,road,street';
const hook=a.fill||a.geo?await import('./pad-probe.mjs'):{};
const g=await launch({dist:a.dist,params:'debug&fresh&noloop&lang=zh&q=ultra&mode=free'+(a.entry?'':'&norender'),w,h,touch:true,scale:2,init:(a.fill&&hook.init)||function(){let s=17;Math.random=()=>((s=s*16807%2147483647)/2147483647);}}),p=g.page;
const pick=a.pick?JSON.parse(readFileSync('../shots/'+a.pick+'.json')):[];
async function start({id,entry}){
  const V=__vr,E=V.engine,B=BENCH;
  V.ui.instant=true;V.ui.closeAll();V.finishHeist=V.finishEscape=()=>{};V.input.use('touch');E.renderer.info.autoReset=false;E.frozen=true;
  V.state.load(fresh(B.job.seed));
  if(id==='street')return;
  if(id==='road'){
    const d=V.state.d;d.seed=5;d.stat.wins=d.stat.runs=9;d.story.ch=6;d.seen.escape=1;
    await V.go('escape',{run:V.fakeRun('central',{ch:7,gear:'fair',seed:5,over:true,load:2,stars:4})});
    globalThis.next=t=>V.fast(t,()=>{const S=V.cur,v=S.van;v.hp=v.maxHp;const k=S.track.at(v.s).k;V.input.bot={move:{x:Math.max(-1,Math.min(1,-v.x*.3-k*v.v*v.v*.2/11)),y:0}};});return;
  }
  const at=performance.now();await V.start({...B.job,place:id});const S=V.cur;
  let wait;
  if(entry){
    const gl=E.renderer.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    wait=+(performance.now()-at).toFixed(1);
  }
  while(S.phase==='intro')V.step(1/30);
  if(id==='central'){
    const c=courier(S);
    globalThis.next=i=>{
      if(i===0)return;
      if(i===1){for(let j=0;j<750;j++){c.walk();V.step(1/60);}if(S.engine.h>=480){S.camera.position.z-=2.08;S.cam.t.z-=2.08;S.light.update(0);}return;}
      if(i===2){V.input.bot=null;S.api.rooms.open('D','test');V.fast(2);const t=S.cam.t.clone().set(S.grid.X(11),.7,S.grid.Z(14)),p=t.clone();p.y+=10;p.z+=8;S.cam.shot(p,t,36);}
      if(i===3){const t=S.player.ch.root.position.clone();t.y+=1.1;const p=t.clone();p.x-=1.9;p.y+=.9;p.z+=3.2;S.cam.shot(p,t,36);S.player.ch.closeUp?.();}
      if(i===4){
        const a=S.people.list[0],ch=a.ch,t=ch.root.position.clone().set(0,1,S.grid.Z(8));
        ch.root.position.set(t.x,0,t.z);ch.root.rotation.y=.3;ch.root.visible=true;ch.closeUp();
        const p=t.clone();p.x+=1.4;p.y+=.55;p.z+=2.8;S.cam.shot(p,t,36);
      }
      S.light.update(0);
    };
  }else{
    V.fast(3);
    globalThis.next=i=>{const G=S.grid,t=S.cam.t;t.set(G.X((G.W-1)*[.5,.32,.68,.5][i]),0,G.Z(G.H*[.39,.46,.46,.61][i]));S.cam._put(t.x,.6,t.z,S.cam.d=21);S.light.update(0);};
  }
  return wait;
}
function cost({n,shot}){
  const E=__vr.engine,S=__vr.cur,I=E.renderer.info,G=E.renderer.getContext(),px=new Uint8Array(4);
  if(!E.fastPath||E.tier!==3||E.post.rt.samples!==4)throw Error('画质不对 '+E.quality+' '+E.safety.reason);
  E.trauma=0;Object.assign(E.kick,E.hold);
  const draw=()=>{I.reset();E.post.t=0;const start=performance.now();E.render(S.scene,S.camera,1/60);G.readPixels(0,0,1,1,G.RGBA,G.UNSIGNED_BYTE,px);return +(performance.now()-start).toFixed(1);};
  const warm=[draw()];if(n||globalThis.coverage)warm.push(draw(),draw());
  const times=Array.from({length:n},draw).sort((a,b)=>a-b);
  if(!E.fastPath||G.getError())throw Error('绘制失败 '+E.safety.reason);
  const U=E.post.pOut.material.uniforms;
  return {cam:S.camera.position.toArray().map(x=>+x.toFixed(2)),size:[E.pw,E.ph],warm,times,ms:times[n>>1],tri:I.render.triangles,calls:I.render.calls,speed:U.speed.value,chroma:U.chroma.value,raw:shot?E.canvas.toDataURL():null};
}
try{
  await p.evaluate('window.BENCH='+JSON.stringify(BENCH)+';window.courier='+courier+'; window.fresh=()=>('+JSON.stringify(fresh(BENCH.job.seed))+')');
  for(const id of (a.list||(shot?'central,road,street':all)).split(',')){
    const wait=await p.evaluate(start,{id,entry:a.entry});
    if(id==='street')await p.evaluate(setup,{id,l:'ultra',shot:false,fill:true});
    if(id==='street'&&a.fixed)await p.evaluate(([w,h])=>__vr.cur.cam.frame(w,h,null,true),[w,h]);
    const views=id==='central'?['door','left','vault',...(shot?['close','clerk']:[])]:id==='street'?['street']:[id+'0',id+'1',id+'2',id+'3'];
    const best=pick.filter(q=>q.id===id).sort((x,y)=>y.ms-x.ms)[0];
    for(const [i,key] of views.entries()){
      if(id!=='street')await p.evaluate(t=>next(t),id==='road'?6:i);
      if(best&&id!=='central'&&key!==best.key||a.only&&!a.only.split(',').includes(key))continue;
      const r=await p.evaluate(cost,{n:a.geo||a.fill||shot?0:+(a.n||7),shot});
      if(wait)r.entry=wait;
      if(shot)writeFileSync(prefix+'-'+key+'.png',Buffer.from(r.raw.split(',')[1],'base64'));delete r.raw;
      console.log(id,key,r.cam,r.size,r.tri,r.calls,r.ms,r.times,g.errors.slice(-1));
      if(a.geo&&id!=='street')r.geo=await p.evaluate(hook.geometry);
      if(a.fill)r.fill=await p.evaluate(()=>coverage());
      rows.push({id,key,...r});writeFileSync(prefix+'.json',JSON.stringify(rows));
    }
  }
  if(g.errors.length)throw Error(g.errors.join('\n'));
}finally{await g.close();}

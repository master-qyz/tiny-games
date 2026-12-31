// 固定天气和种子，清掉不相干的车流，从预告牌前开始用方向盘开。镜头、警灯、碰撞照常。
import {launch} from './drive.mjs';
process.env.VR_OFFLINE='1';
const G=await launch({params:'debug&fresh&noloop&norender&q=high&lang=zh',w:1280,h:800});
try {
  const groups=[['corner',2,true,'forkL','lane','park'],['corner',1,true,'dirt'],['museum',3,true,'site'],['museum',2,false,'forkR','river'],['jewel',3,true,'mall']];
  for(const [place,n,short,...names] of groups) {
    const selected=names.filter(k=>process.argv.length<3 || process.argv.slice(2).includes(k));
    if(!selected.length) continue;
    const pts=await G.page.evaluate(async({place,n,short,selected})=>{
      const V=__vr,d=V.state.d; V.ui.instant=true; V.ui.closeAll(); V.finishEscape=()=>{};
      d.seen.escape=d.seen.parcel=1; d.stat.wins=d.stat.runs=n;
      const run=V.fakeRun(place,{seed:71,ch:6,gear:'fair'}); run.mods.escape=[];
      await V.go('escape',{run}); V.ui.wipeEl.style.display='none';
      const E=V.cur,w=E.ways,v=E.van,T=E.traffic,P=E.plan,drive=v.update.bind(v),l=short?w.short:w.wide;
      if(!l) throw Error('没有岔口 '+place);
      E.tipQ=[]; E.wind.lv=0; E.big=null; E.beats.update=T._spawn=E.heli.start=()=>{};
      P.items=P.items.filter(o=>w.has(o.s)); P.i=0; P.wait=[]; T.list.forEach(o=>o.gone=true); T.list.length=T.zones.length=0; E.solid.sort();
      if(!selected.some(k=>k.startsWith('fork'))) E.police.update=w.dispatch=()=>{};
      Object.assign(v,{s:w.sign-185,x:0,v:v.top0,vx:0,yaw:0});
      v.update=(dt,o)=>{
        v.hp=v.maxHp; E.police.bust=0; o.nitro=false; o.y=.62;
        const goal=v.s>w.sign && v.s<w.b?l.x+(l.kind==='river' && v.s>w.b-49?5.55*l.side:0):0;
        o.x=Math.max(-1,Math.min(1,(goal-v.x)*.69-v.vx*.087-E.track.at(v.s).k*v.v*v.v*.018)); drive(dt,o);
      };
      const {a,b,mid,bridge}=l,m=w.main;
      const times={forkL:[a-70,a-36,a-12,b+9],forkR:[a-66,a-36,a-15,b-9],lane:[a-6,a+42,mid-17,b-23],
        dirt:[m.a+38,m.mid-51,m.mid-18,m.b-31], park:[m.bridge-22,m.mid-44,m.mid+29,m.b-24],
        site:[a+33,mid-22,b-58,b-23],river:[a+3,l.events[1].s-30,b-133,b-34],mall:[m.a+18,m.mid-46,m.mid-21,m.b-42]};
      V.engine.renderer.info.autoReset=false;
      return selected.flatMap(k=>times[k].map((at,i)=>({at,k,i:i+1}))).sort((a,b)=>a.at-b.at);
    },{place,n,short,selected});
    for(const {at,k,i} of pts) {
      const row=await G.page.evaluate(at=>{
        const V=__vr,E=V.cur,v=E.van;
        for(let j=0;j<2800 && !E.over && v.s<at;j++) V.step(1/60);
        E.engine.renderer.info.reset(); E.mirror.at=-1e9;
        return [Math.round(v.s),v.x.toFixed(1),E.ways.own(v.s)?.kind,E.ways.chosen,E.ways.warned];
      },at);

      await G.shot('../shots/art/'+k+'-'+i+'.jpg');
      console.log(k,i,...row,await G.page.evaluate(()=>{const I=__vr.engine.renderer.info;return [I.render.triangles,I.render.calls,I.programs.length]}));
    }
  }
  if(G.errors.length) { console.log(G.errors); process.exitCode=1; }
} finally {await G.close();}

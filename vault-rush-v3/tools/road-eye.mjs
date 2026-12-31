// 先 scan 在实际页面上每半秒取深度小样、碰撞盒、文字矩形，再用 pick 在同一刻拍带界面的完整帧。
// node tools/road-eye.mjs scan pad 0 24 或 pick desktop 0 24。portrait 是竖屏加测。
// scan 可在深度图目录后再加名单和实拍目录；pick 从 ../shots/名单.json 读 { "pad-0":[半秒序号,...] }；目录写在名单名之前。prime 同样取名单，真预热后数链接次数。用 flock 排队。
import {makeRng} from '../src/core/util.js';
import {launch} from './drive.mjs';
import {writeFileSync,mkdirSync,readFileSync,existsSync} from 'node:fs';
process.env.VR_OFFLINE='1';
const [mode,device,from=0,to=24,folder=mode,plan,shots]=process.argv.slice(2),touch=device!=='desktop',vertical=device==='portrait',scan=mode==='scan',prime=mode==='prime';
const dest='../shots/'+folder, list=plan&&JSON.parse(readFileSync('../shots/'+plan+'.json'));
// 不指定名单时，从 scan 的疑点里挑，另抽四帧。随机流不与游戏共用。
function sample(id,i) {
  const {frames}=JSON.parse(readFileSync('../shots/scan/'+id+'.json')),r=makeRng(71+i);
  const picks=frames.filter(a=>a.hidden>a.total*.45 || a.close>30 || a.flat>80 || a.flags.some(k=>/^(pipe|portal|bridge|sign|edge:|wall:eye|person:)/.test(k))).map(a=>a.frame);
  for(let n=0;n<4;n++)picks.push(r.int(0,frames.length-1));
  return [...new Set(picks)];
}
mkdirSync(dest,{recursive:true});
const G=await launch({params:'debug&fresh&noloop&'+(prime?'scene=escape&place=corner':'norender')+'&q='+(touch?'ultra':'high'),touch,scale:touch?2:1,w:vertical?390:touch?640:1280,h:vertical?664:touch?430:800,lang:device==='desktop'?'zh':'en'});
async function enter({i,touch,prime}) {
  const V=__vr,d=V.state.d; V.ui.instant=true; V.ui.closeAll(); V.finishEscape=()=>{};
  const place=['corner','savings','jewel','central','museum','reserve'][i>>2],side=i%2?1:-1,heavy=!!(i&2),no=heavy?4:3,seed=71;
  d.stat.wins=d.stat.runs=no-1; d.seen.escape=d.seen.parcel=1; d.gear.cargo=heavy?14:0;
  const run=V.fakeRun(place,{seed,ch:6,gear:'fair',kit:'wok',over:heavy,load:heavy?1.65:.7});
  await V.go('escape',{run}); V.input.use(touch?'touch':'kbm'); V.ui.wipeEl.style.display='none';
  const E=V.cur,w=E.ways,v=E.van,e=E.engine,r=e.renderer;
  if(!w?.active||!w.short)throw Error('没有岔路 '+i);
  const lane=side>0?w.right:w.left,drive=v.update.bind(v),check=(await import('/tools/road-eye.js')).eye(E);
  const ctl=V.input.bot={move:{x:0,y:.65}};
  v.update=(dt,o)=>{
    // 只在量具里补车况，开完后半程。保留街坊、警车、障碍、所有碰撞和慢镜。
    v.hp=v.maxHp;E.police.bust=0;
    const s=v.s,x=s>w.sign&&s<w.b?lane.x:0;
    o.x=Math.max(-1,Math.min(1,(x-v.x)*.71-v.vx*.09-E.track.at(s).k*v.v*v.v*.018));
    o.y=heavy&&s>w.a+15&&s<w.a+52?-.54:.65;
    o.nitro=E.fin.on||s>w.end-112&&s<w.end-80;
    if(!touch)E.input.look.y=s>w.a+100&&s<w.a+138?-1:0;
    drive(dt,o);
  };
  const gl=r.getContext(),link=gl.linkProgram; let links=0;
  if(prime) {
    gl.linkProgram=function(...args){links++;return link.apply(gl,args);};
    globalThis.finishRoad=()=>{gl.linkProgram=link;return links;};
  }
  let step=0,paid=false,again=false;
  globalThis.readRoad=(frame,scan)=>{
    while(step<frame*15&&!E.over) {
      ctl.tool=step===306;ctl.action=step===440||!paid&&v.s>w.a+22||!again&&v.s>w.b+35;
      if(v.s>w.a+22)paid=true;if(v.s>w.b+35)again=true;
      V.step(1/30); step++;
      e.trauma=Math.max(0,e.trauma-1.7/30);for(const k in e.kick)e.kick[k]=Math.max(e.hold[k],e.kick[k]*Math.exp(-5.5/30));
    }
    const m={frame,t:+E.t.toFixed(2),s:+v.s.toFixed(1),x:+v.x.toFixed(1),speed:+v.v.toFixed(1),h:+v.h.toFixed(2),air:v.air,roof:v.roof?.height,
      hits:E.count.hits,cash:E.count.throws,tool:E.api.roadkit?.uses,kind:w.own(v.s)?.kind,chosen:w.chosen,warn:w.warned,msg:E.say.screen.cur?.text,
      sign:!E.hud.split.hidden,flank:!E.hud.flank.hidden,back:E.cam.back>.5,over:E.over||v.s>=E.plan.total};
    if(prime) { E.mirror.at=-1e9;r.shadowMap.needsUpdate=true;e.render(E.scene,E.camera,1/30);m.links=links; }
    else if(scan)Object.assign(m,check());
    else {
      E.mirror.at=-1e9; r.shadowMap.needsUpdate=true;
      m.people=E.crowd.list.filter(p=>p.drawn&&Math.abs(p.atS-v.s)<36).map(p=>[p.kind,...[p.atS-v.s,p.atX,p.atY].map(q=>+q.toFixed(2))]);
      m.police=E.police.list.filter(p=>Math.abs(p.s-v.s)<32).map(p=>[p.mode,...[p.s-v.s,p.x,p.y,p.hull.ex].map(q=>+q.toFixed(2)),p.branch,p.away]);
    }
    return m;
  };
  return {place,no:run.no,seed,side,length:v.model.length,gear:d.gear.cargo,roof:v.roof?.height,lane:lane.kind,main:w.main.kind,a:w.a,b:w.b,end:w.end,sign:w.sign,read:w.read,
    quality:e.quality,pad:e.fastPath,dpr:devicePixelRatio,size:[innerWidth,innerHeight],mirror:E.mirror.on};
}
try {
  for(let i=+from;i<+to;i++) {
    const id=device+'-'+i,base=dest+'/'+id,path=base+'.json';
    if(existsSync(path) || vertical&&(scan||!list)&&![3,7,14,17].includes(i))continue;
    const plan=scan?Array.from({length:241},(_,k)=>k):list?list[id]:sample(id,i);
    if(!plan?.length)continue;
    const info=await G.page.evaluate(enter,{i,touch,prime});
    console.log(id,JSON.stringify(info));
    const frames=[]; let started=false;
    for(const f of plan.sort((a,b)=>a-b)) {
      const {jpg,...row}=await G.page.evaluate(([i,scan])=>readRoad(i,scan),[f,scan]);
      frames.push(row);
      const file=base+'-'+f+'.jpg';
      if(prime)console.log(id,f,row.s,row.links);
      else if(scan)writeFileSync(file,Buffer.from(jpg,'base64'));
      if(!prime&&(!scan||shots&&list?.[id]?.includes(f))) {
        // 开场横幅用真实时间退场，快进不能让它一直停到十几秒后的分流牌上。
        if(f>=4&&!started) {await G.page.waitForFunction(()=>__vr.ui.bannerEl.hidden);started=true;}
        if(scan)await G.page.evaluate(()=>{__vr.cur.mirror.at=-1e9;__vr.engine.renderer.shadowMap.needsUpdate=true;});
        await G.shot(scan?'../shots/'+shots+'/'+id+'-'+f+'.jpg':file);console.log(id,f,row.s,row.kind);
      }
      if(row.over)break;
    }
    if(prime)console.log('进场后链接次数',await G.page.evaluate(()=>finishRoad()));
    if(G.errors.length)throw Error(G.errors.join('\n'));
    writeFileSync(path,JSON.stringify({id,...info,frames}));
    console.log(id,frames.length,frames.at(-1).chosen,frames.at(-1).s,frames.at(-1).over);
  }
}finally {await G.close();}

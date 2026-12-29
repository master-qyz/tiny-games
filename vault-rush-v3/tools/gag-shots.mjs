// 调试进场后，只指定轮到哪一段。每张都从上一张往前走，保留游戏真实画面和界面。
import { launch } from './drive.mjs';
import { GAG } from '../src/data/tune/gags.js';
import { side } from './gag-side.mjs';
const ids=process.argv.slice(2), want=k=>!ids.length||ids.includes(k);
const g=await launch({params:'debug&fresh&q=high&noloop&intro=short',w:640,h:400,pad:'xbox',keep:true});
const ev=(f,a)=>g.page.evaluate(f,a);
const marks={run:[.18,.34,.44,.54,.82],sit:[.44,.54,.64,.74,.84],pop:[.44,.55,.66,.77,.88],box:[.16,.32,.48,.64,.8],stamp:[.18,.35,.52,.69,.86]};
async function snap(id,t,i) {
  await ev(()=>{const r=__vr.engine.renderer;r.info.autoReset=false;r.info.reset();});
  await g.shot((process.env.OUT||'../shots/')+id+'-'+i+'.jpg');
  const f=await ev(()=>{const r=__vr.engine.renderer; r.info.autoReset=true; return [r.info.render.triangles,r.info.render.calls,r.info.memory.geometries,r.info.memory.textures];});
  console.log(id,i,t.toFixed(2),...f);
}
async function bit(id,start) {
  if(!want(id)) return;
  await ev(async ({id,start})=>{
    const V=__vr, {Bit}=await import('/src/heist/breakin/gags.js');
    if(start) await V.debug.start(start); const S=V.cur; S.bit?.dispose();
    if(id==='run'||id==='still'||id==='sit'||id==='pop') {
      if(S.phase==='intro') { S.show.finish(true); V.fast(1.8); }
      if(id==='run'||id==='still') { if(S.phase==='play') S.busted(S.guards.list[0]); }
      else {
        const D=S.grid.van.door,P=S.player; P.pos.set(D.x,0,D.z); P.ch.root.position.copy(P.pos);
        if(id==='sit') S.van.load(S.take.make('safe',{kind:'safe'}));
        for(let i=0;i<125&&S.van.ratio<.92;i++) S.van.load(S.take.make('cash',{kind:'cash',n:8}));
        V.fast(.6); S.leave();
      }
      S.bit?.dispose();
    }
    S.bit=new Bit(S,id);
  },{id,start});
  let n=0; for(const u of marks[id]||[.12,.31,.5,.69,.88]) {
    const t=u*GAG.secs[id]; await ev(t=>{const V=__vr,S=V.cur;for(let i=0;i<150&&S.bit.t<t-.0001;i++) V.step(Math.min(t-S.bit.t,1/30));},t);
    await snap(id,t,n++);
  }
}
try {
 await side(g,ev,want,snap,GAG);
 for(const key of ['casino','mansion','mint','port','big','caught','packed']) {
   let start={place:['big','caught','packed'].includes(key)?'corner':key,gear:'fair',ch:6,seed:5,first:false,...(key==='big'?{plan:{big:'coin'},ch:1}:{})};
   for(const id of GAG[key]) if(want(id)) { await bit(id,start); if(key!=='packed') start=null; }
 }
} finally { console.log('页面报错',g.errors.slice(0,4)); await g.close(); }

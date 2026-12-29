// 旧版和新版同一批声音。没有游戏帧，关掉音乐，等尾音彻底放完再看谁还抓着音频节点。
// node tools/soak-audio.mjs --before=.shots/base
import { readFileSync } from 'node:fs';
import { host, cli } from './drive.mjs';
import { BLOCKS, SFX_NAMES } from '../src/audio/sfx.js';
const init=['tools/gl-hook.js','src/core/gpuBytes.js','tools/soak-hook.js'].map(f=>readFileSync(f,'utf8').replace('export function','function')).join('\n');
const {before}=cli(), all=['casino','mansion','mint','port'], prefs=['tg_','ms_','mt_','pt_'];
for(const dist of [before,'dist'].filter(Boolean)){
  const H=await host({dist});
  try{
    const g=await H.open({w:1180,h:820,scale:2,touch:true,params:'debug&fresh&mode=free&q=auto&noloop&norender',init}),p=g.page,c=await g.ctx.newCDPSession(p);
    await p.evaluate(async()=>{const a=__vr.audio;a.unlock();await a.ctx.resume();a.music(null);a.stopLoops();});
    const ready=()=>p.waitForFunction(()=>!__vr.audio._warming,null,{timeout:150000});
    const measure=async(name)=>{
      await p.waitForFunction(()=>{const a=__vr.audio;return Object.values(a._lim).every(l=>l.live.every(o=>o.end<a.ctx.currentTime));},null,{timeout:30000});
      await p.waitForTimeout(1000);for(let i=0;i<2;i++)await c.send('HeapProfiler.collectGarbage');
      console.log(dist,name,await p.evaluate(()=>{const a=__vr.audio,{audio,AudioBuffer,audioMB}=__counts();return [a.ctx.state,audio,a.nodes,AudioBuffer,audioMB,Object.values(a._lim).reduce((n,o)=>n+o.live.length,0)];}));
    };
    await ready();await measure('预热');
    for(const [i,s] of ['普通',...all,'casino'].entries()){
      const sounds=i?BLOCKS.special.filter(n=>n.startsWith(prefs[all.indexOf(s)])):SFX_NAMES.slice(0,25);
      await p.evaluate(id=>__vr.audio.warmPlace(id),s);await ready();
      await p.evaluate(l=>{for(const name of l)__vr.audio.play(name,{vol:.1});},sounds);await measure(s);
    }
    if(dist==='dist'){
      // 交叉淡化、猛收垃圾。等所有尾音结束，核对游戏内的计数和弱引用。
      for(let i=0;i<12;i++){
        await p.evaluate(i=>{const a=__vr.audio;a.music(i%2?'escape':'heist');a.loop('siren',.1);},i);
        await p.waitForTimeout(750);await p.evaluate(()=>__vr.audio.stopLoops());await c.send('HeapProfiler.collectGarbage');
      }
      await p.evaluate(()=>__vr.audio.music(null));await p.waitForTimeout(6500);await measure('切曲后');
    }
    if(g.errors.length)throw Error(g.errors[0]);
  }finally{await H.close();}
}

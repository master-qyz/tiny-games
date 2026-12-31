// 不开浏览器。同一单分别空手、带四件走到结局，都捡快递。救回按整趟算，不把同一趟救几次相加。
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const lab=await roadlab(fileURLToPath(new URL('..',import.meta.url))), N=+process.argv[2]||8, skill=process.argv[3]||'normal';
const rows={}, items=['',...new Set((process.argv[5]||'wok,tray,hammer,tramp').split(',').filter(Boolean))], cells=(process.argv[6]||'1-1,1-4,1-8,2-4,3-2,4-2,5-2,6-2').split(','), f=x=>+x.toFixed(3);
for(const cell of cells) {
  for(let i=1;i<=N;i++) {
    let bare;
    for(const kit of items) {
      const id=kit||'空手',a=rows[id]||={n:0,fail:0,used:0,uses:0,hits:0,flips:0,save:0,reverse:0,catch:0,pass:0,stomps:0,secs:0};
      const lv=+process.argv[4] || (kit==='tramp'?2:1), seed=i*7919+11;
      const r=await lab.trip({...CELLS[cell],skill,seed,extra:kit?{kit:{items:[kit],lv:{[kit]:lv}}}:{}});
      const E=__vr.cur,A=E.api.roadkit;
      assert.ok(r.done && !r.errors.length && Number.isFinite(E.van.h+E.van.hp+E.run.nearCash)); assert.equal(A?.kind||'',kit);
      if(!kit) bare=r.ok;
      a.n++; if(!r.ok) a.fail++; else a.secs+=r.T;
      if(A?.uses) a.used++;
      if(A) for(const k of ['uses','hits','flips','catch','pass','stomps']) a[k]+=A[k];
      if(!bare && r.ok) a.save++; if(bare && !r.ok) a.reverse++;
      console.log('单',cell,i,id,r.ok?1:0,A?.uses||0,A?.flips||0,r.T);
      E.exit();
    }
  }
  console.log(cell,JSON.stringify(rows));
}
console.table(Object.fromEntries(Object.entries(rows).map(([k,a])=>[k,{趟:a.n,失手:a.fail,失手率:f(a.fail/a.n),用过:a.used,出手趟占比:f(a.used/a.n),次均掀翻:f(a.flips/(a.uses||1)),趟均掀翻:f(a.flips/a.n),趟均用:f(a.uses/a.n),救回:a.save,反向:a.reverse,到家秒:f(a.secs/(a.n-a.fail))}])));

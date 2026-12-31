// 每场每档三轮。先比 120 帧的中位数，持平再比 P95，计数、长帧和采样全部保留同一轮。
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
// node tools/pad-best.mjs ultra [前缀] 选手动档的整轮。
const dir='../shots/'+(process.argv[3]||''),read=k=>JSON.parse(readFileSync(dir+k+'.json','utf8'));
for(const [key,out] of [['pre','base'],['post','final']]){
  const runs=[1,2,3].map(i=>read(key+i)),all=[];
  for(const id of ['street','corner','central','alarm','road'])for(const l of process.argv[2]?[process.argv[2]]:[0,3,5]){
    const rows=runs.map((list,i)=>{
      const r=list.find(q=>q.id===id&&q.l===l);assert.equal(r?.times.length,120);assert.equal(r.count.length,48);
      const times=r.times.map(q=>q[2]).sort((a,b)=>a-b);
      return {r,i:i+1,ms:+times[59].toFixed(3),slow:+times[113].toFixed(3)};
    });
    const best=rows.slice().sort((a,b)=>a.ms-b.ms||a.slow-b.slow)[0];all.push(best.r);
    console.log(key,id,l,rows.map(q=>q.ms).join(' / '),'第'+best.i+'轮',best.ms,best.slow);
  }
  writeFileSync(dir+out+'.json',JSON.stringify(all));
}

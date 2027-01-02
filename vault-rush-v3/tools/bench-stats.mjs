// node tools/bench-stats.mjs before after play-before play-final
// 读 bench-trace 的两份记录。只量主线程在更新、提交之后，到下一帧开始之前，确实在干活的区间。
// 不把等屏幕的时间算成开销。定时器里若又发生回收，合计时只算一次。
import { BENCH } from '../src/data/tune/bench.js';
import { readFileSync, writeFileSync } from 'node:fs';
const groups={UpdateLayoutTree:'ui',Layout:'ui',Paint:'ui',PrePaint:'ui',Layerize:'ui',CompositeLayers:'ui',Commit:'ui',MinorGC:'gc',MajorGC:'gc',TimerFire:'timer',FireIdleCallback:'idle'};
function outside(rows,events) {
  const marks=events.filter(e=>e[2]==='TimeStamp'), main=marks[0]?.[1];
  if (!marks.length || rows.length!==marks.length) throw Error('帧和时间标记没对上');
  let i=-1, ends;
  for (const [t,thread,name,d,arg] of events) {
    if (name==='TimeStamp') { i++; ends={}; continue; }
    if (thread!==main || i<0 || !marks[i+1]) continue;
    let kind=groups[name];
    if (name==='FunctionCall' && arg?.endsWith('.onended')) kind='audioEnd';
    if (name==='EventDispatch' && arg==='animationend' || name==='FunctionCall' && arg?.startsWith('Hud.')) kind='callback';
    if (!kind) continue;
    const r=rows[i], start=Math.max(marks[i][0]+r.cpu*1000,t), end=Math.min(t+d,marks[i+1][0]);
    if (end<=start) continue;
    for (const k of [kind,'all']) {
      const end0=ends[k]||0;
      r[k]=(r[k]||0)+Math.max(0,end-Math.max(start,end0))/1000; ends[k]=Math.max(end0,end);
    }
  }
}
const fix=x=>Math.round(x*1000)/1000;
function stats(rows) {
  return Object.fromEntries('gap cpu out ui callback gc timer audioEnd idle all pump sound tris calls index bytes tex'.split(' ').map(k=>{
    const v=rows.map(x=>x[k]||0).sort((a,b)=>a-b);
    return [k,[fix(v.reduce((a,b)=>a+b,0)/rows.length),fix(v[Math.floor((v.length-1)*.95)]),fix(v.at(-1)),v.filter(x=>x>8).length]];
  }));
}
// 同一轮体检的两段实玩。末帧后面是转场或对照，按段长截住。每类内重叠的时间只算一次。
function live(frames,events,mode){
  const marks=events.filter(e=>e[2]==='TimeStamp'), first=frames.findIndex(r=>r.mode===mode),last=frames.findLastIndex(r=>r.mode===mode);
  const from=marks[first][0],to=from+1000*(mode==='N'?BENCH.play:BENCH.road),main=marks[first][1];
  const sum={},end={},list=frames.slice(first,last);
  let i=first;
  for(const [t,id,k,d] of events){
    if(t<from || t>=to || !d)continue;
    const key=/Decode/.test(k)?'Decode':/GC/.test(k)?'GC':k;
    if(key!=='Decode' && id!==main || !['Layout','Paint','CompositeLayers','Layerize','Commit','GC','Decode'].includes(key))continue;
    while(i<last && marks[i+1][0]<=t)i++;
    const stop=Math.min(t+d,to),out=marks[i][0]+frames[i].cpu*1000;
    for(const [name,start] of [[key,t],['outside'+key,Math.max(t,out)]]){
      sum[name]=(sum[name]||0)+Math.max(0,stop-Math.max(start,end[name]||0))/1000;
      end[name]=Math.max(stop,end[name]||0);
    }
  }
  const stats={mode,n:last-first+1};
  for(const k of ['Layout','Paint','CompositeLayers','Layerize','Commit','GC','Decode'])stats[k]=[fix(sum[k]||0),fix(sum['outside'+k]||0)];
  for(const k of ['bytes','tex','index','render','tris','calls','links'])stats[k]=[fix(list.reduce((a,b)=>a+b[k],0)/list.length),fix(Math.max(...list.map(x=>x[k])))];
  stats.dom=list.reduce((s,r)=>s+Object.values(r.dom).reduce((a,b)=>a+b,0),0);
  return stats;
}
for (const tag of process.argv.slice(2)) {
  const path='../shots/'+tag, read=s=>JSON.parse(readFileSync(path+s+'.json','utf8'));
  const frames=read(''),events=read('-events');outside(frames,events);
  if(frames.some(f=>f.mode==='Q')){
    const data=['N','Q'].map(k=>live(frames,events,k));console.log(tag,data);writeFileSync(path+'-stats.json',JSON.stringify(data,null,2));continue;
  }
  // 旧版在进度文字换行时切项。固定对照去掉首秒和跨项的间隔，实玩从交还操作权起全算。
  let start;
  const rows=frames.filter((f,i)=>{
    if (!f.gap || f.mode==='entry') return false;
    if (f.mode==='play') return f.phase==='play';
    if (!i || frames[i-1].mode!==f.mode || frames[i-1].dom?.B) start=f.t;
    return f.t-start>=1000 && f.mode===frames[i+1]?.mode && !f.dom?.B;
  });
  const modes=Object.fromEntries([...new Set(rows.map(f=>f.mode))].map(k=>[k,stats(rows.filter(f=>f.mode===k))]));
  const data={tag,n:rows.length,DOM:rows.reduce((s,f)=>s+Object.values(f.dom).reduce((a,b)=>a+b,0),0),links:rows.reduce((s,f)=>s+f.links,0),
    fields:['mean','p95','max','>8'],metrics:stats(rows),modes,top:rows.sort((a,b)=>(b.all||0)-(a.all||0)).slice(0,5)};
  writeFileSync(path+'-stats.json',JSON.stringify(data,null,2));
  console.log(tag,data.n,data.DOM,data.links,data.metrics);
}

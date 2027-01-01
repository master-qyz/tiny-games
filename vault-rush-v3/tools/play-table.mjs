// 帧边界用同一主线程的时间戳。Paint 是裁剪框和（含根节点），栅格面积按图层尺寸估算每个任务的一块瓦片，不等于实际写过的像素。
import {readFileSync,writeFileSync} from 'node:fs';
for(const name of process.argv.slice(2)){
  const path='../shots/'+name,read=k=>JSON.parse(readFileSync(path+k+'.json')),r=read('');
  if(r[0].shadow!=null){walk(r);continue;}
  if(r[0].cost){
    for(const f of r){
      const mid=old=>{const a=f.cost.filter(t=>t.old===old).map(t=>t.cpu).sort((a,b)=>a-b);return a[a.length>>1];};
      const before=mid(true),after=mid(false);
      console.log(f.k,before,after,(100*(1-after/before)).toFixed(1)+'%');
    }
    continue;
  }
  const {ev,layers,ids}=read('-events');
  let i=-1;const nodes={};
  for(const t of r)Object.assign(t,{layout:0,paint:0,area:0,local:0,tiles:0,raster:0,ms:0,layers:0});
  for(const e of ev.sort((a,b)=>a.ts-b.ts)){
    if(e.name==='TimeStamp'){i++;continue;}
    const t=r[i];if(!t)continue;
    if(e.name==='Layout')t.layout++;
    if(e.name==='Paint'){
      const {clip:q,nodeName:k}=e.args.data;
      const area=Math.min(834*1194,Math.abs((q[4]-q[0])*(q[5]-q[1])));
      t.paint++;t.area+=area;if(k!=='#document')t.local+=area;
      nodes[k]=(nodes[k]||0)+1;
    }
    if(e.name==='RasterTask'){
      t.raster++;t.ms+=e.dur/1000;
      const [w,h]=ids[e.args.tileData?.layerId]||[834,1194];
      t.tiles+=Math.min(w*2,256)*Math.min(h*2,256);
    }
  }
  if(ids){
    for(const [i,l] of layers)if(r[Math.max(0,i)])r[Math.max(0,i)].layers=l;
    for(let i=1;i<r.length;i++)r[i].layers ||= r[i-1].layers;
  }
  writeFileSync(path+'-frames.json',JSON.stringify(r));
  console.log(name,r.length,'末帧装车',r.at(-1).cash);
  for(const k of ['layout','paint','area','local','tiles','raster','ms','layers']){
    const a=r.map(o=>o[k]),sum=a.reduce((x,y)=>x+y);console.log(k,Math.round(sum),+(sum/r.length).toFixed(3),Math.max(...a),a.filter(Boolean).length);
  }
  console.log(Object.entries(nodes).sort((x,y)=>y[1]-x[1]).slice(0,12));
}

// 每组列样本数、投影次数、耗时中位和 P95。报警、进场和镜头位置会重合，各组不能直接相加。
function walk(rows){
  for(const old of new Set(rows.map(t=>t.old))){
    const a=rows.filter(t=>old===t.old),max=k=>Math.max(...a.map(t=>t[k]));
    console.log(old==null?'原版':old?'关优化':'开优化','三角、绘制、贴图和缓冲峰值',...['tri','calls','tex','buf'].map(max));
    for(const [name,filter] of Object.entries({
      全部:()=>true,普通:t=>!t.alarm,报警:t=>t.alarm,四名保安:t=>t.guards>=4,骨骼:t=>t.pose,影图:t=>t.shadow,借图:t=>!t.shadow,
      换裁切:t=>t.changed,镜子:t=>t.mirror,粒子:t=>t.particles>8,背包:t=>t.bag,飘字:t=>t.floats,界面:t=>t.dom.length,区间:t=>t.range>=14,
    })){
      const b=a.filter(filter).sort((t,u)=>t.ms-u.ms),n=b.length;
      if(n)console.log(name,n,b.reduce((s,t)=>s+t.shadow,0),b[n>>1].ms,b[Math.floor(.95*n)].ms);
    }
  }
}

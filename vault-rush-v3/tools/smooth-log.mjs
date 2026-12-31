// 每次绘制在 json 的 draws 里是 [组合号, 三角数, 物件]，同一组合的着色器源码号、目标和状态另列。
import { writeFileSync,readFileSync } from 'node:fs';
import { cli,isMain } from './drive.mjs';
const limits=JSON.parse(readFileSync(new URL('./budget.json',import.meta.url))).smooth;
const sum=(l,k)=>l.reduce((n,f)=>n+(f[k]||0),0), max=(l,k)=>Math.max(0,...l.map(f=>f[k]||0)), round=x=>+x.toFixed(2);
const columns=['newTex','newBuf','newTexB','newBufB','bytes','program','ms','task','update','render','compileShader','linkProgram','compileShaderMs','linkProgramMs','status','statusMs','getUniformLocation','getUniformLocationMs','texImage2D','texImage2DB','texSubImage2D','texSubImage2DB','texMax','bufferData','bufferDataB','bufferSubData','bufferSubDataB','bufMax','createVertexArray','createVertexArrayMs','geo','mat','tex','rt','text','textMs','pcm','pcmMs','synth','synthMs','workerAudio','workerAudioB','cpu','reads','readMs','readMax','readNode','worker','shadow','scissor','nav','navMs','field','fieldMs','tri'];
const csv=(file,rows)=>writeFileSync(file,rows.map(row=>row.map(x=>typeof x==='number'?round(x):'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
// 每一轮先加上车和黑幕，再取三轮中间值。四倍降速单列，不拿空壳的时间判黑幕。
export function readWait(prefix,place,build){
  const records=[0,1,2,3].map(i=>JSON.parse(readFileSync(prefix+'-'+place+'-'+i+'.json')));
  if(build&&records.some(r=>r.build!==build))throw Error('真画与空壳版本不一致');
  const median={},slow={};
  for(const k of ['enter',...(place!=='central'?['highway']:[]),...(place==='corner'?['home']:[])]){
    const times=records.map(({result:r,rate,errors,place:id},i)=>{
      if(errors.length||id!==place||rate!==(i===3?4:1)||!r[k]?.fast||!r.depart.fast||!r[k].total||!r.depart.total)throw Error('真画记录不完整 '+k);
      return r[k].total+(k==='enter'?r.depart.total:0);
    });
    slow[k]=times.pop();median[k]=times.sort((a,b)=>a-b)[1];
  }
  return {median,slow};
}
export function report(file,r,place,base){
  const {frames,pipes,summary,marks}=r,bad=[...r.errors], rows=[['序号','场景','秒','前60秒','阶段','档','事件','新管线','绘制','下步间隔ms','长任务API毫秒','主线程超25',...columns,'线索']], combinations=[['序号','场景','秒','组合','物件','源码号','程序','附件格式×采样','混合','深度','剔除','图元','布局']];
  // 同机旧版若超时，仍把新记录的表格写全，明确判红。拿到旧记录后可以直接重算。
  if(typeof base==='string'){
    try{base=JSON.parse(readFileSync(base));}catch{bad.push('读不到对照 '+base);base=null;}
    if(base&&(!base.frames?.length||base.level!==r.level||base.dt!==r.dt||base.frames.length!==r.frames.length||base.summary?.cargo!==r.summary?.cargo))bad.push('对照档位、步长或回放不一致');
    if(base&&(JSON.stringify(base.tape)!==JSON.stringify(r.tape)||JSON.stringify(base.summary)!==JSON.stringify(r.summary)))bad.push('按键或结局不一致');
    if(base&&!base.marks?.enter)bad.push('对照缺进场数据');
  }
  const prior=base||limits.before[place];
  if(r.wait){
    try{
      const current=readWait(r.wait,place,r.build),old=base?.wait?readWait(base.wait,place):prior?.real;
      if(!old)throw Error('缺旧版数据');
      for(const k of ['median','slow']){
        for(const scene of Object.keys(current[k])){
          if(!old[k][scene])throw Error('缺旧版 '+scene);
          if(current[k][scene]>limits.wait*old[k][scene])bad.push(k+' '+scene+' 等待过长');
        }
      }
      if(file)console.log('真画毫秒',current);
    }catch(e){bad.push('真画对照不全 '+e.message);}
  }
  let j=0;
  for(const [i,f] of frames.entries()){
    if(f.step<0)continue;
    const next=frames[i+1],end=next?.at||r.end,interval=next?.scene===f.scene?end-f.at:0;
    // 长任务计时从回调前开始，若覆盖了下一步的起点，就归给下一步。
    let long=0;
    while(j<r.long.length&&r.long[j][0]<end){
      const [t,u]=r.long[j];if(next&&t+u>end)break;
      if(t+u>f.at)long=Math.max(long,u);j++;
    }
    for(const id of f.fresh){const p=pipes[id], a=p.key.split('|');combinations.push([i,f.scene,f.t,id,p.tag,JSON.stringify(r.shaders[a[0]]),...a]);}
    const why=[];if(!next&&!r.afterTrace)why.push('末帧包含数据回传');if(f.task===undefined)why.push('缺任务计时');
    if(f.fresh.length)why.push('首绘');if(f.compileShader||f.linkProgram)why.push('编译链接');if(f.getUniformLocation||f.status)why.push('查程序');
    if(f.bytes>limits.upload)why.push('大上传');if(f.geo)why.push('建模');
    for(const [k,n] of Object.entries({readMs:'读取布局',fieldMs:'寻路',textMs:'画字',synthMs:'合成',pcmMs:'音频缓冲'}))if(f[k]>0)why.push(n);
    if(f.update>10)why.push('更新');if(f.render>10)why.push('绘制提交');if(f.createVertexArray)why.push('顶点布局');
    // 主线程任务可包含合成、驱动等待和探针开销。时间对不上时把差额标出来，不能把整段都归给碰巧同帧的那次 GC。
    if(!why.length||(f.task||0)>2*((f.ms||0)+(f.gc||0)+(f.layout||0)+(f.style||0)))why.push('有未定位耗时');
    const busy=Math.max(f.task||0,f.ms)>25;
    if(!busy&&interval>25)why.push('步间等待');
    if(busy||interval>25||long>25)rows.push([i,f.scene,f.t,+(f.t<60),f.phase,f.level,f.events.join(' '),f.fresh.join(' '),f.draws.length,interval,long,+busy,...columns.map(k=>f[k]??(k==='task'?'':0)),why.join(' ')]);
  }
  if(file){csv(file+'-slow.csv',rows);csv(file+'-pipes.csv',combinations);}
  const result={};
  for(const scene of new Set(frames.map(f=>f.scene))){
    const all=frames.filter(f=>f.scene===scene&&f.step>=0);if(!all.length)continue;
    const l=all.filter(f=>f.t<60),draw=l.filter(f=>f.draws.length),ten=l.filter(f=>f.t<10),intro=all.filter(f=>f.t<15);
    const slow=l=>l.filter(f=>Math.max(f.ms,f.task)>25).length;
    const prev=prior?.frames?slow(prior.frames.filter(f=>f.scene===scene&&f.t<60)):prior?.slow?.[scene];
    const stats=result[scene]={n:l.length,draw:draw.length,slow:slow(l),before:prev,task:round(max(l,'task')),task10:round(max(ten,'task')),update:round(max(l,'update')),render:round(max(l,'render')),compile:sum(all,'compileShader'),link:sum(all,'linkProgram'),new:sum(all,'program'),pipes:all.flatMap(f=>f.fresh).length,vao:sum(intro,'createVertexArray'),buf:sum(intro,'newBuf'),tex:sum(intro,'newTex'),uniform:sum(intro,'getUniformLocation'),upload:max(all.filter(f=>f.t>=15),'bytes'),calls:Math.max(...all.map(f=>Math.max(f.draws.length,f.calls||0))),tri:max(all,'tri')};
    if(!stats.task||!stats.calls||!stats.tri||all.some((f,i)=>!Number.isFinite(f.task)||!Number.isFinite(f.ms)||!f.draws.length||f.step!==i||Math.abs(f.t-i*r.dt)>.001))bad.push(scene+' 缺计时或绘制');
    if(max(l,'task')>limits.task||max(ten,'task')>limits.first||max(l,'ms')>limits.task||max(ten,'ms')>limits.first)bad.push(scene+' 长任务');
    if(all.some(f=>f.scissor))bad.push(scene+' 裁剪框没复原');
    if(stats.new||stats.link||stats.compile||intro.some(f=>f.fresh.length))bad.push(scene+' 首绘或编译');
    if(stats.vao||stats.buf||stats.tex||stats.uniform)bad.push(scene+' 前15秒有首次使用');
    if(stats.upload>limits.upload)bad.push(scene+' 上传超限');
    if(r.wait&&prev==null)bad.push(scene+' 缺慢帧对照');
    if(stats.slow>prev)bad.push(scene+' 超25毫秒的帧增加');
    const cap=limits[scene];if(cap&&(stats.tri>cap.tri||stats.calls>cap.calls))bad.push(scene+' 整帧超限');
  }
  if(r.stride===1&&(!marks.depart||!marks.enter||!summary.events.includes('破门')))bad.push('缺出发或破门演出');
  if(!r.wait&&prior?.marks?.depart&&marks.depart+marks.enter>limits.wait*(prior.marks.depart+prior.marks.enter))bad.push('从出发到开幕等待过长');
  if(!r.device||r.device[0]!==1180||r.device[1]!==820||r.device[2]!==2||!r.device[3]||r.device[4]!=='running')bad.push('设备或音频状态不符');
  if(r.stride===1&&Object.values(result).some(x=>x.n>x.draw))bad.push('有游戏帧没有绘制');
  const need=place==='corner'?['扫钞','room:open']:place==='savings'?['开锅','增援','alarm']:['落锤'];
  if(!summary.done||!summary.cargo||summary.busted||!['loaded','开搬','leave',...need].every(k=>summary.events.includes(k))||place==='savings'&&(summary.how!=='leap'||summary.alarm!=='trophy'))bad.push('机器人未走完指定动作');
  if((place==='corner'&&(!marks.home||!marks.highway||!result.road||result.road.n*r.dt<60||!result.street||result.street.n*r.dt<60))||!result.bank||(result.bank.n+(result.road?.n||0))*(r.dt||0)<60||r.stride!==1)bad.push('缺场景或抽画');
  if(file){writeFileSync(file+'-stats.json',JSON.stringify({result,bad},null,2));console.table(result);console.log(file,bad.join('，'));}return bad;
}
// 汇总多次测量，原始逐帧数据仍留在各自的 json 里。前缀用来辨认轮次和银行。
export function merge(prefix,files){
  for(const kind of ['slow','pipes']){
    const out=[];
    for(const file of files){
      const [head,...lines]=readFileSync(file+'-'+kind+'.csv','utf8').trimEnd().split('\n');
      if(!out.length)out.push('"记录",'+head);
      const name=file.split('/').pop().replaceAll('"','""');for(const row of lines)out.push('"'+name+'",'+row);
    }
    writeFileSync(prefix+'-'+kind+'.csv',out.join('\n')+'\n');
  }
}
if(isMain(import.meta.url)){
  const a=cli(), files=[];
  for(const path of a._){
    const file=path.replace(/\.json$/,''),place=file.split('-').pop();files.push(file);
    if(report(file,JSON.parse(readFileSync(path)),place,a.base&&a.base+'-'+place+'.json').length&&a.check)process.exitCode=1;
  }
  if(a.merge)merge(a.merge,files);
}

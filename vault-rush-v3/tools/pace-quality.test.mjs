// 假时钟走真实自动档，间隔和脚本用时各喂一列。每分钟输出实际交出去多少帧。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {track,sweep,VOICES} from '../src/audio/synth.js';
globalThis.document ??= {hidden:false}; globalThis.matchMedia ??= ()=>({matches:true});
const {Engine}=await import('../src/core/engine.js'),{PACE}=await import('../src/data/tune/quality.js');
function walk(title, schedule, learned=null) {
  const clock=performance.now; let t=0, saved, count=0, minute=1, low=false; performance.now=()=>t;
  const e=Object.create(Engine.prototype);Object.assign(e,{learned,_fps:{},_apply(){this.fastPath=true;},resize(){},shadows(){},post:{},onlearn(v){saved=v;}});
  try {
    e.setQuality('auto'); e.rest('heist'); const start=e.level;
    while(t<240000) {
      const [gap,work,name,probe]=schedule(t/1000,e);
      if(name&&name!==e.kind)e.rest(name);
      if(!e.level&&!low&&probe){e.rest(e.kind);e._judge(probe,0);low=true;}
      const dt=Math.max(1000/e.limit,gap);t+=dt;e._adapt(dt/1000,work);count++;
      if(t>=minute*60000){console.log(title,minute++,'分',e.kind,'级',e.level,'帧',(count/60).toFixed(1),e.cause);count=0;}
    }
    return {e,start,saved};
  }finally{performance.now=clock;}
}
test('慢慢变热，凉下来和黑幕试画都不回升，下一次从记住的级别起步',()=>{
  const {e,start,saved}=walk('变热',(t,e)=>[(t*7.3)%1<Math.min(t,70)/70*.35*(e.level-4)/3?33.34:16.67,7], 'high');
  assert.equal(start,7);const l=e.level;assert.ok(l<7&&l>=3,'停在 '+l);e._judge(2,l);assert.equal(e.level,l);assert.ok(walk('再来',()=>[16.67,6],saved).start<=l);
});
// 60 赫兹屏幕上，显卡多用一点就要等到下一拍
const beat=(ms)=>Math.max(1,Math.ceil(ms/16.7))*16.67, WORK=PACE.work;
test('顿的原因不在清晰度就不降：主线程忙、系统锁 30、隔一会儿顿一下，最多试降一窗就升回来',()=>{
  for(const [title,f,cause] of [['主线程',()=>[1000/30,22],'cpu'],['省电',()=>[1000/30,3],'lock'],['密集顿',(t)=>[t*1000%130<17?58:16.67,3],'other']]){
    let low=0;const {e}=walk(title,(t,e)=>{if(e.level<7)low+=1/45;const [g,w]=f(t);return [g,w,'heist'];});
    assert.equal(e.level,7,title);assert.equal(e.cause,cause,title);assert.equal(e.limit,60,title);assert.equal(e.locked,cause==='lock',title);assert.ok(low<8,title+' 糊了 '+low+' 秒');
  }
  const a=walk('平板上量到的那种',t=>[t%.4<.017?55:16.67,2]);assert.ok(a.e.level>=7);assert.equal(a.e.cause,'');
  const {e}=walk('偶发',t=>[t%7<.02?190:16.68,6]);assert.ok(e.level>=7);
});
test('显卡真画不动才降，降到刚好画得动；两次没撑住的那级以后不再试',()=>{
  const mid=walk('中等显卡',(t,e)=>[beat(11.5*WORK[e.level]),3,'heist']);assert.equal(mid.e.level,6);
  assert.equal(walk('中等再来',(t,e)=>[beat(11.5*WORK[e.level]),3,'heist'],mid.saved).e.level,6);
  const old=walk('旧平板',(t,e)=>[beat(24*WORK[e.level]),3,'heist']);assert.ok(old.e.level>=2&&old.e.level<=3,'停在 '+old.e.level);assert.equal(old.e.capped,false);
  let cap=0;const dead=walk('太慢',(t,e)=>{if(e.capped)cap+=1/30;return [beat(60*WORK[e.level]),3,'heist',29];});assert.equal(dead.e.level,0);assert.ok(cap>120,'最低级也跑不动，多半时间该锁 30');
  const r=walk('换场',(t,e)=>t%60<30?[beat(24*WORK[e.level]),5,'heist']:[16.67,4,'street']);assert.equal(r.e.kind,'street');assert.ok(r.e.level>=7);assert.ok(r.e.stood.heist.l<=4);
});
test('帧数还够时也认得升温，换场景后沿用这次开机的上限',()=>{
  const {e}=walk('升温预警',t=>[1000/60,9+Math.min(60,t)*.035]); assert.equal(e.ceiling,6);e.rest('street');assert.equal(e.level,6);
});
test('高刷限帧、最低档稳帧和记录环绕',async()=>{
  const {FrameLog,nextFrame}=await import('../src/core/performance.js');
  for(const hz of [30,60])for(const screen of [60,120]){
    let n=0,due=0;for(let i=0;i<screen*60;i++){const d=nextFrame(i*1000/screen+.3*Math.sin(i),due,hz);if(d){n++;due=d;}}assert.equal(n,hz*60);
  }
  let count=0,due=0;for(let i=0;i<2400;i++){const d=nextFrame(i*25,due,30);if(d){count++;due=d;}}assert.equal(count,1800);
  const l=new FrameLog(),e={level:5,limit:60,memory:{tex:2**20,vertex:2**19,index:2**19,rb:0},renderer:{info:{render:{calls:42,triangles:320000}}}};
  l.enter('heist');const push=(dt)=>l.frame(dt,8,e,{nodes:13});for(let k=0;k<300;k++)push(1/60); e.level--;push(1/30);
  const [a,b]=l.read();assert.equal(a.fps,60); assert.equal(a.buf,1);assert.equal(a.tris,320000);assert.equal(b.down,1);assert.equal(b.low,30);
  for(let i=0;i<2000;i++)push(5);assert.ok(l.data.byteLength<=30000);assert.equal(l.read().length,l.data.length/14);
});
test('显存按申请的字节数，重建不叠加，丢上下文后从零重新记',async()=>{
  const {gpuBytes}=await import('../src/core/gpuBytes.js');
  let reset;const gl=new Proxy({canvas:{addEventListener:(k,f)=>{reset=f;}},ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,TEXTURE_2D:3,TEXTURE0:4},{get:(o,k)=>o[k]||(()=>{})});
  const m=gpuBytes(gl),a={},b={},tex={},depth={};
  gl.bindBuffer(1,a);gl.bufferData(1,new Float32Array(9));gl.bufferData(1,new Float32Array(12));
  gl.bindBuffer(2,b);gl.bufferData(2,new Uint16Array(6));assert.equal(m.vertex,48);assert.equal(m.index,12);
  gl.activeTexture(4);gl.bindTexture(3,tex);gl.texStorage2D(3,2,0x881a,8,4);gl.framebufferTexture2D(0,0,3,tex);
  assert.equal(m.tex,320);assert.equal(m.rt,320);gl.bindRenderbuffer(0,depth);gl.renderbufferStorageMultisample(0,4,0x81a5,8,4);assert.equal(m.rb,256);
  gl.deleteBuffer(b);gl.deleteTexture(tex);gl.deleteRenderbuffer(depth);assert.equal(m.tex+m.rt+m.index+m.rb,0);
  gl.createVertexArray();assert.equal(m.vaos,1);reset();assert.ok(Object.values(m).every(v=>!v));
});
test('音频时钟停住不清声源，漏送结束事件也能收回，迟到的回调不重复扣账',async()=>{
  const context={currentTime:1},src={context,disconnect(){this.closed=true;}},base={...VOICES};
  track(src,2);const ended=src.onended;sweep(context);assert.equal(VOICES.live,base.live+1);
  context.currentTime=3;sweep(context);assert.ok(src.closed);ended();assert.deepEqual(VOICES,base);
});

test('低档要分清主线程，真慢限帧后平稳二十秒重试，稳档下次沿用',()=>{
  let at=0,retry=0;
  const {e,saved}=walk('降温', (t,e)=>{
    if(e.capped && !at)at=t;
    if(at && !e.capped && !retry)retry=t;
    return [retry?1000/60:beat(60*WORK[e.level]),4,'heist',29];
  });
  assert.ok(at>0&&retry-at>=19.95&&retry-at<20.1);assert.equal(e.limit,60);assert.equal(e.capped,false);
  assert.equal(walk('记住',()=>[16.67,4],saved).start,saved.levels.heist);
  const r=walk('忙闲交替',t=>[1000/34,t*34%4<1?22:3,'heist',28]);assert.equal(r.e.limit,60);
});
test('黑幕试画有余量，高刷丢一拍不追帧，长短帧插值后不漂移',async()=>{
  const {frameTime,nextFrame}=await import('../src/core/performance.js');
  const e=Object.create(Engine.prototype);Object.assign(e,{_fps:{},_apply(){},resize(){}});e.setQuality('auto');e.rest('heist');e._level(5);e._judge(24,5);assert.equal(e.level,5,'来回等显卡的试画不能太当真');e._judge(40,5);assert.ok(e.level<=1);
  let due=0,last=-10;
  for(let i=0;i<1200;i++){if(i===40)continue;const d=nextFrame(i*1000/120+Math.sin(i)*1.4,due,60);if(d){assert.ok(i-last>=2);due=d;last=i;}}
  const clock={};let sum=0;
  for(let i=0;i<600;i++){const dt=frameTime(clock,i%2?1/60:1/40);if(i)assert.ok(Math.abs(dt-1/48)<1e-6);sum+=dt;}
  assert.ok(Math.abs(sum-12.5)<1e-6);
});

test('后视镜单独保留实例表，切回主镜头时不重绑也不漏车',async()=>{
  const T=await import('three'),{InstCull}=await import('../src/core/cull.js');
  const scene=new T.Scene(), m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),0);
  m.layers.enable(1);scene.add(m);const c=new InstCull([m],2),planes=new T.Frustum().planes;
  new T.Matrix4().toArray(c.all);new T.Matrix4().makeTranslation(1,0,0).toArray(c.all,16);
  c.select('main',1,planes,null);const a=m.instanceMatrix,ver=a.version;
  c.select('mirror',2,planes,null,true);const b=c.mirror[0];
  assert.equal(m.count,1);assert.equal(b.count,2);assert.equal(m.layers.mask,1);assert.equal(b.layers.mask,2);
  assert.equal(b.geometry,m.geometry);assert.notEqual(a,b.instanceMatrix);
  c.select('main',1,planes,null);assert.equal(a,m.instanceMatrix);assert.equal(a.version,ver);
  c.select('mirror',0,planes,null,true);assert.ok(!b.visible&&m.visible);
});

test('公路街区前后移动只改绘制范围，跳过断桥，路面和路边的顶点、索引都不换',async()=>{
  const T=await import('three'),{Road}=await import('../src/escape/road.js'),{CHUNK}=await import('../src/escape/routes.js');
  const r=Object.assign(Object.create(Road.prototype),{
    o:{edge:()=>'street',zone:()=>'street',cross:()=>false,hideRoad:i=>i===1,dress(){}},
    track:{end:1000,o:{h:0,y:0,x:0,w:3,z:0},at(s){this.o.z=s;}},parent:new T.Scene(),col:{ground:new T.Color()},layer:{},
    chunks:new Map(),groups:new Map(),props:{rebuild(){}},roadMat:new T.MeshBasicMaterial(),sideMat:new T.MeshBasicMaterial(),meshes:[],
  });
  r.update(2*CHUNK,2*CHUNK,2*CHUNK);
  const parts=r.groups.get(0),geo=parts.map(({mesh})=>mesh.geometry),arrays=geo.flatMap(g=>[g.index,...Object.values(g.attributes)]),before=arrays.map(a=>[a.array,a.version]);
  const step=parts[0].offsets[1];assert.ok(step>0);assert.equal(geo[0].drawRange.count,4*step);
  r.update(3*CHUNK,CHUNK,CHUNK);
  assert.equal(r.groups.get(0),parts);assert.deepEqual(geo[0].drawRange,{start:step,count:3*step});
  parts.forEach(({mesh},i)=>assert.equal(mesh.geometry,geo[i]));
  geo.flatMap(g=>[g.index,...Object.values(g.attributes)]).forEach((a,i)=>{assert.equal(a.array,before[i][0]);assert.equal(a.version,before[i][1]);});
});

test('稳住十秒往更清晰升，投影和辉光跟着变细；没撑住退一级，等一分钟再试，再不行就记住',()=>{
  const clock=performance.now;let t=0,saved;performance.now=()=>t;
  const device=(learned)=>{const e=Object.assign(Object.create(Engine.prototype),{learned,_fps:{},post:{},shadows(){},_apply(){this.fastPath=true;this.cfg=this._config();},resize(){},onlearn(q){saved=q;}});e.setQuality('auto');e.rest('heist');return e;};
  const run=(e,secs,gap)=>{for(const end=t+secs*1000;t<end;){const g=gap?gap(e):16.67;t+=g;e._adapt(g/1000,4);}};
  try {
    const e=device();assert.equal(e.level,7);assert.equal(e.quality,'mid');run(e,20);assert.equal(e.level,8);assert.equal(e.cfg.map,1024);assert.equal(e.post.cfg.down,1);
    const heavy=(e)=>e.level===8?33.34:16.67;run(e,15,heavy);assert.equal(e.level,7);run(e,40,heavy);assert.equal(e.level,7,'一分钟内不再试');run(e,60,heavy);assert.equal(e.level,7);assert.equal(saved.levels['top:heist'],7);
    const next=device(saved);run(next,100,heavy);assert.equal(next.level,7);next.headroom(true);assert.equal(next.saved['top:heist'],undefined);run(next,20);assert.equal(next.level,8);
  } finally {performance.now=clock;}
});

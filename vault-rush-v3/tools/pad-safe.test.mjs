import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PadSafety,compareLight,sample} from '../src/core/padSafety.js';
import {FrameLog} from '../src/core/performance.js';


test('故障只记这版，强开也不能在同一次开机里反复试',()=>{
  const box={prefs:{},setPref(k,v){this.prefs[k]=v;}},open=(q='',v='a')=>new PadSafety(q,v,box);
  assert.equal(open('?pad=0').off,true);assert.equal(open().off,false);
  const a=open();a.stop('black');a.stop('link');assert.equal(a.reason,'black');assert.equal(a.off,true);
  assert.ok(open().off);assert.equal(open('','b').off,false);assert.equal(open('?pad=1').off,false);
  const q=new PadSafety('','a',{prefs:{},setPref(){}});q.stop('white');assert.ok(q.off);
});
test('试画读小块，同帧逐处比较，纯黑、纯白、明暗颠倒都能发现',()=>{
  const pixels=n=>sample({drawingBufferWidth:20,drawingBufferHeight:20,readPixels(x,y,w,h,f,t,a){assert.ok(x>=0&&y>=0&&x+w<=20&&y+h<=20);a.fill(n);}});
  const ref=pixels(105);assert.equal(compareLight(pixels(114),ref),undefined);
  assert.equal(compareLight(pixels(0),ref),'black');assert.equal(compareLight(pixels(255),ref),'white');
  assert.equal(compareLight([20,160],[160,20]),'light');
});
test('隐藏材质链接失败也退，前几帧才同步查错',()=>{
  let n=0;const s=new PadSafety(),gl={getProgramParameter:p=>p,NO_ERROR:0,getError:()=>++n===2?1282:0};
  const programs=[{cacheKey:'普通',program:false},{cacheKey:'abc/padAdd',program:true}],r={getContext:()=>gl,info:{programs}};
  assert.equal(s.check(r),undefined);programs.push({cacheKey:'x/padPost',program:false});assert.equal(s.check(r),'link');
  s.frames=2;assert.equal(s.error(gl),undefined);assert.equal(s.error(gl),undefined,'零星一次不退');s.error(gl);assert.equal(n,3);assert.equal(s.notes.length,1);assert.match(s.notes[0],/gl · first frames · 0x502/);
  // 每帧都报：连着四帧才退
  let k=0;const bad={NO_ERROR:0,getError:()=>k++%2?0:1282},q=new PadSafety();q.frames=6;assert.deepEqual([1,2,3,4].map(()=>q.error(bad)),[undefined,undefined,undefined,'gl']);
});
test('抛一次错只丢一帧，十秒内连着四次才退；报告里留原文，“抛错”不记进本机',()=>{
  const box={prefs:{},setPref(k,v){this.prefs[k]=v;}},s=new PadSafety('','a',box),err=Object.assign(Error('坏了'),{stack:'Error: 坏了\n at f (https://x.io/a/b/index-1.js:12:345)'});
  assert.deepEqual([0,3000,20000,21000,22000].map(t=>s.trip(err,'heist',t)),[false,false,false,false,false]);assert.equal(s.trip(err,'heist',23000),true);
  assert.equal(s.count,6);assert.match(s.notes[0],/^throw · heist · 坏了 · .*index-1\.js:12:345/);s.stop('draw');assert.ok(s.off);assert.equal(box.prefs.padOff,undefined);
});
test('一局内回退前后分两条记录',()=>{
  const e={fastPath:true,renderer:{info:{render:{calls:4,triangles:16}}},memory:{tex:0,rb:0,index:0,vertex:0},level:3,limit:60},l=new FrameLog();
  l.enter('heist');l.frame(.1,1,e);e.fastPath=false;l.frame(.1,1,e);assert.deepEqual(l.read().map(q=>[q.pad,q.down]),[[true,0],[false,0]]);
});
test('离镜整间跳过，盖板打开时沿高缩放，画完恢复原来的显隐',async()=>{
  const {Scene,Group,Mesh,BoxGeometry,PerspectiveCamera,Vector3}=await import('three'),{trimShadows}=await import('../src/heist/pool.js');
  const s=new Scene(),grp=new Group(),c=new PerspectiveCamera(),m=new Mesh(new BoxGeometry()),r={shadowMap:{enabled:false}};
  s.add(grp);grp.add(m);m.position.set(40,1,-5);
  trimShadows(s,c,{L3:new Vector3(0,1,0)},[{grp}]);s.updateMatrixWorld(true);
  s.onBeforeRender(r,s,c);assert.ok(!grp.visible);s.onAfterRender();assert.ok(grp.visible);
  grp.scale.y=.5;s.updateMatrixWorld(true);s.onBeforeRender(r,s,c);assert.ok(grp.visible);assert.equal(m.matrixWorld.elements[13],.5);s.onAfterRender();
  grp.scale.y=1;grp.visible=false;s.onBeforeRender(r,s,c);s.onAfterRender();assert.ok(!grp.visible);
});
test('混用普通、实例和镜中网格，切回标准画法恢复原钩子并强制重选程序',async()=>{
  const {MeshStandardMaterial,Mesh,InstancedMesh}=await import('three'),{PadFrame}=await import('../src/core/padFrame.js');
  const p=new PadFrame({renderer:{getContext:()=>({getParameter:()=>32}),state:{}},post:{cfg:{direct:true}}});
  const m=new MeshStandardMaterial(),a=new Mesh(),b=new InstancedMesh(undefined,undefined,1);
  const orig=m.onBeforeCompile,key=m.customProgramCacheKey;
  for(let i=0;i<2;i++){
    assert.equal(p.material(m,a,false),m);
    for(const v of [m,p.material(m,b,false),p.material(m,a,true)])assert.equal(v.customProgramCacheKey(),orig.toString()+'/padSOLID');
    const version=m.version;p.release();assert.equal(m.onBeforeCompile,orig);assert.equal(m.customProgramCacheKey,key);assert.ok(m.version>version);
  }
  m.dispose();
});

test('幕内查出具体材质、程序和实例绘制，沿用按帧回退，试画和退出不留钩子',async()=>{
  const {inspectPad}=await import('../src/core/padSafety.js');
  let code=0;
  const program={},gl={getError(){const v=code;code=0;return v;},getParameter:()=>program,drawElementsInstanced(){code=0x502;}};
  const direct=()=>gl.drawElementsInstanced(),raw=gl.drawElementsInstanced,r={renderBufferDirect:direct,info:{programs:[{id:12,program}]}};
  const e={renderer:r,safety:new PadSafety(),pad:{gl},fastPath:true,checking:true,kind:'heist'},draw=()=>r.renderBufferDirect(null,null,null,{name:'Gate',id:7,isMeshDepthMaterial:true},{type:'InstancedMesh'});
  e.safety.arm();inspectPad(e,'warm',draw);assert.equal(e.safety.failed,false);
  inspectPad(e,'shadow',draw);assert.equal(e.safety.failed,true);assert.match(e.safety.notes[1],/shadow.*0x502.*drawElementsInstanced.*Gate#7.*P12/);
  assert.throws(()=>inspectPad(e,'warm',()=>{throw Error();}));assert.equal(gl.drawElementsInstanced,raw);assert.equal(r.renderBufferDirect,direct);
});

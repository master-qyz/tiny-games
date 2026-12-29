const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
import { registerHooks } from 'node:module';
registerHooks({ load(url,ctx,next) { return url.endsWith('.css') ? {format:'module',shortCircuit:true,source:''} : next(url,ctx); } });
// 用场景的摆车函数重放，逐点变到世界坐标后量轮底。坡道按接触面法线量，台阶按轮心所在一侧量。
import * as T from 'three';
import { VAN_FIT as F } from '../src/data/tune/van.js';
const get = f => import('../src/'+f+'.js');
const { createVan } = await get('art/van'), { toyTier } = await get('art/toyShader'), { VanDock } = await get('heist/van'), { Van } = await get('escape/van'), { Track } = await get('escape/track'), { VanShow } = await get('hub/vanShow');
const point = new T.Vector3(), stats = {};
function read(v, name, ground, grade = 0) {
  v.root.updateMatrixWorld(true);
  const ramp = typeof grade==='function', tilt = ramp?0:grade;
  const row = stats[name] ||= {n:0,lo:Infinity,hi:-Infinity};
  for (const w of v.wheels) if (w.visible) {
    const p=w.geometry.attributes.position; let d=Infinity;
    const floor = typeof ground === 'number' ? ground : ground(w.getWorldPosition(point).z);
    for(let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(w.matrixWorld);
      d=Math.min(d, (point.y - floor - (ramp?grade(point.z):point.z*tilt)) / Math.hypot(1,tilt));
    }
    if (!Number.isFinite(d)) throw Error(name);
    row.lo=Math.min(row.lo,d*1000); row.hi=Math.max(row.hi,d*1000); row.n++;
  }
}
const max={cargo:14,engine:10,nitro:8,armor:10,tires:6}, dt=1/60;
for (const lod of [0,1,2]) for(const levels of [{cargo:0},max]) {
  toyTier.hi=lod===2;toyTier.lod=lod?.74:.55;
  const v=createVan(), root=v.root, rig=v.body.parent; v.setLevel(0,levels);
  rig.position.y=F.apron;
  for(const [name,y,s,roll,load] of [['车位',.008,0,0,0],['满载甩尾',.004,13,0,1],['出发',.004,24,0,0],['片头推车',.008,1.4,.022,0],['拖斗回家',.004,-8,0,1],['头版照片',.004,14,.07,1],['结算街景',.008,0,0,1]]){
    v.setLoad(load,{pile:false});
    for(let i=0;i<70;i++){root.rotation.set(0,i*.08,0);v.roll=roll; v.hop=i>32?-.1:0;v.animate(dt,{speed:s,steer:name==='头版照片'?-.4:Math.cos(i*.07)});read(v,name,y);}
  }
  rig.position.y=0; root.rotation.set(0,Math.PI,0); v.roll=0;
  const dock={S:{player:{pos:{}},grid:{oz:F.bankWalk}},van:v,root,away:true,stack:{tidy(){}},dip:0,dipV:0,pitch:0,ratio:1,speed:0,_shade(){}};
  for(const [name,z] of [['银行卸货区',-1],['大厅',6],['驶离银行',4]])for(let i=0;i<90;i++) {
    root.position.z=name==='驶离银行'?z-i*.13:z;dock.speed=name==='驶离银行'?7.8:0; if(i===12)dock.dipV=2.5;
    VanDock.prototype.update.call(dock,dt);read(v,name,z=>z<0?F.bankRoad:0);
  }
  root.position.set(0,0,0); root.rotation.set(0,0,0); v.hop=v.pitch=0; v.setShift((v.length-5)/2);
  const show={van:v,at:root.position.clone(),disc:new T.Group()};
  for(let i=0;i<90;i++){
    show.theta=i*.08; VanShow.prototype.pose.call(show);v.hop=.34*Math.sin(i*.2); v.animate(dt,{}); read(v,'车库转盘升降',F.disc);
    for(const w of v.wheels) if(w.visible){w.getWorldPosition(point); if (Math.hypot(point.x-show.disc.position.x,point.z-show.disc.position.z)>2.72)throw Error('轮心超出台面');}
  }
  for(const [name,grade,extra,wob] of [['追逐',0,0,0],['上坡',.14,0,0],['下坡',-.16,0,0],['跳台斜面',0,.24,0],['减速带颠簸',0,0,1]]) {
    const track={at:s=>({x:0,y:s*grade,z:s,h:0,slope:grade}),place:Track.prototype.place},g={track,ground:s=>s*extra,groundPitch:()=>Math.atan(extra),fx:{blob(){},skid(){}},solid:{beside:()=>false}};
    const a={g,root,model:v,_look(){},thin:toyTier.hi,s:0,x:0,v:20,vx:0,wob,sus:0,susV:0,h:0,yaw:.32,roll:0,pitch:0,jr:0,jy:0,jp:0,drift:0,acc:0,latA:18,steer:.9,hp:1,maxHp:1};
    for(let i=0;i<90;i++){a.s=i/5;a.h=extra*a.s;a.wob=wob;Van.prototype.pose.call(a,dt);read(v,name,0,grade+extra);}
    if (extra) {
      const ramp = z=>Math.max(0,z*extra);
      g.ground=ramp;g.groundPitch=z=>z>0?Math.atan(extra):0;
      for(let i=0;i<90;i++){a.s=i/15-3;a.h=ramp(a.s);Van.prototype.pose.call(a,dt);read(v,'跳台坡脚',0,ramp);}
      // 前轮先驶出断桥，车心还没腾空。不能把前轮单独送到桥底。
      g.ground=s=>s>4?-40:ramp(s);a.s=3.95;a.h=ramp(a.s);Van.prototype.pose.call(a,dt);
      for(const w of v.wheels)if(w.visible && w.position.y<0)throw Error('轮子掉下断桥 '+w.position.y);
    }
  }
}
for(const [name,{lo,hi,n}] of Object.entries(stats)){
  console.log(name,n,lo.toFixed(2),hi.toFixed(2));
  if(Math.max(-lo,hi)>10)process.exitCode=1;
}

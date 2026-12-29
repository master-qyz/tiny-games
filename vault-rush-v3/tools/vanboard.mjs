const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
// 离线逐帧蒙皮，量真正经过门缝和窗沿的点，不把人简化成脚底的一个点。
import * as T from 'three';
const { dataOf,specOf }=await import('../src/street/people/looks.js'), { solve,NB }=await import('../src/street/people/bones.js'), { N }=await import('../src/street/people/acts.js'), {default:depart}=await import('../src/street/show/depart.js');
const {jumpOut,throughWindow}=await import('../src/street/show/boarding.js');
const {createVan}=await import('../src/art/van.js'), v=createVan(), crew=['rabbit','bear','raccoon'], poses=new Float32Array(N), matrices=new Float32Array(16*NB);
const folk={find:id=>people[id],crowd(){},place(p){p.hush=0;},duck(id){people[id].hush=1;}};
const all=[...crew,'player','driver','hacker'], people=Object.fromEntries(all.map(id=>[id,{id,act(){},spec:specOf(id),data:dataOf(id,1)}]));
console.log('顶点',Object.values(people).map(p=>p.data.pos.length/3));
for(const gear of [{cargo:0},{cargo:14,tires:6,engine:10,armor:10,nitro:8}]){
  v.setLevel(0,gear);v.setLoad(0);v.animate(0);
  for(const mode of ['出发','车神','开场','下车','回家']){
  const ids=mode==='回家'?all:mode==='出发'?[...crew,'player']:mode==='车神'?['driver','hacker','player']:mode==='开场'?['rabbit','player']:['player'];
  const seen={},cnt=mode==='出发'?240:90;
  const sideOf=id=>id==='raccoon'||mode==='回家';
  for(const p of Object.values(people)){p.hush=0;p.ride=null;}
  function tween(sec,frame){
    for(let f=0;f<=cnt;f++){
      frame(f/cnt);v.animate(sec/cnt);v.root.updateMatrixWorld(true);
      const inv=v.body.matrixWorld.clone().invert();
      for(const [id,p] of Object.entries(people)){
        if(!p.ride||p.hush)continue;
        const g=p.data,at={x:p.x,y:p.y,z:p.z,yaw:p.yaw,s:1};p.ride(poses,at);
        solve(poses,{ph:0,sp:0,t:sec*f/cnt,blink:1,talk:0},at,p.spec,matrices,0);
        const q=seen[id]||={min:Infinity,max:-Infinity,width:0,n:0,first:f,last:f}, side=sideOf(id), pt=new T.Vector3();
        for(let i=0;i<g.pos.length/3;i++){
          const x=g.pos[i*3],y=g.pos[i*3+1],z=g.pos[i*3+2]; pt.set(0,0,0);
          for(let j=i*4;j<i*4+4;j++){
            const m=matrices,k=g.sw[j],o=16*g.si[j]; if(!k)continue;
            pt.x+=k*(m[o]*x+m[o+4]*y+m[o+8]*z+m[o+12]);pt.y+=k*(m[o+1]*x+m[o+5]*y+m[o+9]*z+m[o+13]);pt.z+=k*(m[o+2]*x+m[o+6]*y+m[o+10]*z+m[o+14]);
          }
          pt.applyMatrix4(inv);
          if(Math.abs(side?Math.abs(pt.x)-.967:pt.z-v.rear)>.04)continue;
          if(!side&&v.doors.value<.86)throw Error(id+' 开门前碰门');
          if(!q.n)q.first=f; q.last=f;q.n++;q.min=Math.min(q.min,pt.y);q.max=Math.max(q.max,pt.y);q.width=Math.max(q.width,Math.abs(side?pt.z-1.39:pt.x));
        }
      }
    }
  }
  if(mode==='出发'||mode==='车神')await depart({crew:ids.filter(i=>i!=='player')}).run({van:v,folk,tween});
  else {
    v.doors.open(1); v.window(mode==='回家');
    tween(.5,k=>ids.forEach((id,i)=>{
      if(mode==='回家') throughWindow(people[id],v,1-k,i&1?-1:1,true);
      else jumpOut(folk,people[id],v,k,mode==='开场'?(i?.39:-.39):0);
    }));
  }
  for(const id of ids){
    const q=seen[id],side=sideOf(id);
    console.log(mode,gear.cargo,id,q.n,q.first,q.last,'高/半宽',...[q.min,q.max,q.width].map(x=>x.toFixed(3)));
    if(!q.n||q.min<(side?1.405:.72)||q.max>(side?1.865:2.045)||q.width>(side?.275:.8))process.exitCode=1;
  }
}
}

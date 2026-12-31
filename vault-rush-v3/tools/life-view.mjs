// 逐帧拿游戏追车镜头投影，1280×800。对车身和临街建筑的有向包围盒打两条射线。
// 不是读像素：不把细杆、玻璃、其他人和 HUD 当墙。只数头或胸露在画面内的人，路程按 s 算。
import * as T from 'three';
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
import { OBS } from '../src/escape/hull.js';
import { CHUNK } from '../src/escape/routes.js';
const lab=await roadlab(new URL('..',import.meta.url).pathname);
const M=new T.Matrix4(), foot=new T.Vector3(), eye=new T.Vector3(), tip=new T.Vector3(), q=new T.Vector3(), ray=new T.Ray(), tmp=new T.Vector3();
const blocks=[], cache=new WeakMap(), props=new WeakMap(), propsBox=new WeakMap();
let used;
function obstacle(inv,b,traffic=false) {
  const o=blocks[used]??={inv:new T.Matrix4(),eye:new T.Vector3()};
  o.inv.copy(inv);o.hits=0;o.traffic=traffic;o.box=b;o.eye.copy(eye).applyMatrix4(inv);used++;
}
function street(E) {
  used=0;eye.copy(E.camera.position);
  for(const c of E.solid.A) if(!c.gone && c.type!==OBS && Math.abs(c.s-E.van.s)<85) {
    const h=c.hull,b=cache.get(c)||new T.Box3(); cache.set(c,b);
    b.min.set(-h.hw,h.y0,-h.hl-(c.tail||0));b.max.set(h.hw,h.y1,h.hl);
    if(c.wreck) {
      b.min.set(-c.hw,0,-c.hl);b.max.set(c.hw,c.hh*2,c.hl);
      obstacle(E.track.matrixQ(M,c.s,c.x,c.y,c.q).invert(),b,true);
    }else obstacle(E.track.matrix(M,h.s,h.x,0,Math.atan2(h.n,h.c)).invert(),b,c!==E.van);
  }
  for(const [ci,chunk] of E.road.chunks) if(ci*CHUNK<E.van.s+90 && (ci+1)*CHUNK>E.van.s-24) {
    const A=chunk.list;
    for(let j=0;j<A.length;j+=2) {
      const p=A[j];if(!/^b\d+$/.test(p.meshes[0].name))continue;
      if(!propsBox.has(p)) {
        const b=new T.Box3();for(const m of p.meshes) {const g=m.geometry;g.boundingBox||g.computeBoundingBox();b.union(g.boundingBox);}
        propsBox.set(p,b);
      }
      const mat=A[j+1];if(!props.has(mat))props.set(mat,new T.Matrix4().fromArray(mat).invert());
      obstacle(props.get(mat),propsBox.get(p));
    }
  }
}
function open(x,y,z,C,only) {
  q.set(x,y,z).project(C);if(Math.abs(q.x)>=1||Math.abs(q.y)>=1||Math.abs(q.z)>=1)return false;
  for(let j=0;j<used;j++) {
    const b=blocks[j];if(only&&b.traffic)continue;ray.origin.copy(b.eye);ray.direction.set(x,y,z).applyMatrix4(b.inv).sub(b.eye);
    if(ray.intersectBox(b.box,tmp)&&tmp.distanceToSquared(b.eye)<ray.direction.lengthSq()){b.hits++;return false;}
  }
  return true;
}
const critters={birds:.51,cat:1.34,bot:1,bots:1,hotdog:2.39,dog:.6}, ride=new Set(['bike','moto','gang','club','patrol','delivery']);
function visible(E,p,only=false) {
  const C=E.camera,k=p.kind,d=p.atS-E.van.s;
  if(p.atS<0||d< -22||d>70||p.drawn===false)return 0;
  const h=p.high??(critters[k]|| (ride.has(k)?2:k==='bed'?1.48:k==='chair'?1.65:1.81));
  E.track.pos(p.atS,p.atX,p.atY,foot);tip.copy(foot);tip.y+=h;
  if(!open(tip.x,tip.y-h*.13,tip.z,C,only)&&!open(tip.x,tip.y-h*.41,tip.z,C,only))return 0;
  return Math.max(0,Math.min(1,tip.project(C).y)-Math.max(-1,foot.project(C).y))*400;
}
const cells=['1-8','2-4','3-2','4-2','5-2','6-2'],acts={};
function stat(){return {n:0,total:0,min:Infinity,bad:0};}
function add(s,v,lo=0){s.n++;s.total+=v;s.min=Math.min(s.min,v);if(v<lo)s.bad++;}
function report(s){return s.n?[+(s.total/s.n).toFixed(2),+s.min.toFixed(2),s.bad,s.n]:[];}
for(const cell of cells) {
  if(process.argv[3]&&!process.argv[3].split(',').includes(cell))continue;
  let name,own=[stat(),stat(),stat()],avg=[stat(),stat(),stat()],urban=[stat(),stat(),stat()],seconds=stat(),px=stat(),worst=[],peak=[0,0];
  const start=+process.argv[4]||1;
  for(let i=start;i<start+ +(process.argv[2]||3);i++) {
    const seed=7919*i+11,seen=new Map();
    const r=await lab.trip({...CELLS[cell],skill:'good',seed,wrap({cur:E}){E.input.look={x:0,y:0};E.engine.portrait=1;},each(E){
      if(E.cam.mode!=='chase'||E.over)return;
      E.camera.updateMatrixWorld(true);if(!Number.isFinite(E.camera.position.x))throw Error('机位无效');street(E);
      const s=E.van.s,zone=E.zoneAt(s);name=E.route.key;
      const market=name==='market',city=zone==='street'||zone==='alley',port=zone==='quay'||zone==='containers',lo=port?[7,3]:market?[21,9]:[14,6];
      let n=0,m=0,h=0,a70=0,a35=0,ph=0,show=false;
      for(const list of [E.crowd.list,E.storm.people.list])for(const p of list) {
        if(p.atS<0)continue;
        const y=visible(E,p);
        if(p.act) {
          show=true;
          let a=seen.get(p.act);if(!a)seen.set(p.act,a={frames:0,h:0,kind:p.act.kind});
          if(y>0&&a.last!==E.t) { a.frames++;a.last=E.t; }
          if(y>0&&p.kind!=='dog')a.h=Math.max(y,a.h);
        }
        if(critters[p.kind])continue;
        const ownY=y||visible(E,p,true);
        if(ownY){a70++;if(p.atS-s<=35)a35++;ph=Math.max(ph,ownY);}
        if(!y)continue;
        n++;if(p.atS-s<=35)m++;h=Math.max(h,y);
      }
      const A=E.crowd.art, cost=A.cost+A.block.n*12+A.round.n*28; peak[+show]=Math.max(peak[+show],cost);
      add(avg[0],n);add(avg[1],m);add(avg[2],h);
      if(process.argv.includes('detail') && n<lo[0] && (city||port))console.log('稀',E.t,s,n,m,E.cam.y,E.camera.position.y,E.van.h, E.van.x, E.storm.wow, E.crowd.list.filter(p=>p.atS>0&&p.drawn).length,blocks.slice(0,used).map((o,i)=>[i,o.hits,o.eye.toArray().map(v=>+v.toFixed(2)),o.box.max.toArray()]).filter(a=>a[1]>10));
      if(city||port||name==='downtown'&&zone==='tunnel') {
        add(own[0],a70,lo[0]);add(own[1],a35,lo[1]);add(own[2],ph);
        if(n<urban[0].min||m<urban[1].min)worst.push([i,Math.round(s),zone,n,m,E.zoneAt(s+70),E.fin.on]);
        add(urban[0],n,lo[0]);add(urban[1],m,lo[1]);add(urban[2],h);
      }
    }});
    for(const [event,a] of seen) {
      const t=a.frames/30;
      if(t<4||a.h<110)console.log('未足',name,i,a.kind,'时长',t,'高',a.h,'演出进度',event.time,'结束',event.done,'本趟结果',r.ok,r.why);
      add(seconds,t,4);add(px,a.h,110);
      (acts[a.kind]??=[]).push([name,i,+t.toFixed(2),Math.round(a.h)]);
    }
    console.log('单趟',name,i,r.ok,r.T,Array.from(seen.values(),a=>a.kind+' '+(a.frames/30).toFixed(2)+'s/'+Math.round(a.h)));
    __vr.cur.exit();
  }
  console.log('汇总',JSON.stringify({name,all:avg.map(report),own:own.map(report),street:urban.map(report),seconds:report(seconds),px:report(px),peak,worst:worst.slice(-4)}));
}
console.log('逐出',JSON.stringify(acts));

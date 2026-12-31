// 60 趟真逻辑，逐帧独立拿有向车盒查一次。再查撒钱时画出来的车（警车会晚一点才刹住）。
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
import assert from 'node:assert/strict';
const root=new URL('..',import.meta.url).pathname,lab=await roadlab(root);
const {Hull,OBS,overlap}=await import('../src/escape/hull.js');
const box=new Hull(),show=new Hull();
let shortLOD=0,hidden=0,batches=0,daily=0,frames=0,poses=0,hits=0,grabs=0,load=0,normal=0,patrol=0,hooks=0,rides=0,gifts=0,wins=0,stamp=0,short=0,played=0;
const counts={},kinds={},seen=new Set();
function check(p,h) {
  if(p.atY<h.y1 && overlap(box,h)) {
    if(++hits<=4) console.log(p.kind,p.atS,p.atX,p.atY,h.s,h.x,h.y1);
  }
}
function inspect(E,p) {
  if(!(p.atS>=0))return;
  poses++; const r=p.radius;
  assert.ok(Number.isFinite(p.atX+p.atS+p.atY+r));
  box.set(p.atS,p.atX,0,r,r,p.atY,p.atY+2);
  for(const c of E.solid.A) if(!c.gone&&c.type!==OBS) {
    check(p,c.hull);
    if(c===E.van && c.tail)check(p,show.set(c.s-c.hl-c.tail*.5,c.x,0,c.hw,c.tail*.5,0,c.hull.y1));
  }
  for(const c of E.storm.shows) if(c.show.on) {
    const q=c.show;
    check(p,show.set(Math.max(c.s,q.s),c.x+q.ox,c.yaw+q.yaw,c.hw,c.hl,c.y,c.hull.y1+q.y));
  }
}
function each(E) {
  frames++; const life=E.api.life;
  let show=false;
  for(const p of E.crowd.list) if(p.atS>=0) {
    if(p.act)show=true;
    if(p.atS>=E.van.s&&p.atS-E.van.s<30){if(!p.drawn)hidden++;else if(p.lowRes)shortLOD++;}
    inspect(E,p); kinds[p.kind]=(kinds[p.kind]||0)+1;
    if(p.hook && !seen.has(p.act)) { seen.add(p.act);hooks++; }
    if(p.roof) rides++;
  }
  for(const p of E.storm.people.list) if(p.on && p.atS>=0) { grabs++; inspect(E,p); }
  const art=E.crowd.art, n=art.cost+art.block.n*12+art.round.n*28;
  // 街坊、车同一批，手持物两池。保守地给小件再留一份镜中绘制。
  assert.ok(n<=(show?16000:10000));
  assert.ok(art.batch.n<=art.batch.mesh.maxInstanceCount);
  const cost=art.draws+2*(+(art.block.n>0)+ +(art.round.n>0));
  if(show){load=Math.max(n,load);batches=Math.max(batches,cost);}else{normal=Math.max(n,normal);daily=Math.max(daily,cost);}
  assert.ok(art.block.n<art.block.cap && art.round.n<art.round.cap);
}
for(let j=0;j<+(process.argv[2]||60);j++) {
  const cell=Object.keys(CELLS)[j%10],seed=13091*(j+1)+79;
  const r=await lab.trip({...CELLS[cell],seed,skill:j%3?'normal':'good',each});
  const E=__vr.cur,list=E.api.life.acts;
  if(!E.rookie) {
    if(list.length<3) { short++;console.log('排不下',cell,seed,E.route.key,list.map(a=>a.kind)); }
    assert.ok(list.length<=5); assert.equal(list.length,new Set(list.map(a=>a.kind)).size);
  } else assert.equal(list.length,0);
  for(const a of list) {
    counts[a.kind]=(counts[a.kind]||0)+1; if(a.on)played++;
    if(a.kind==='patrol'&&a.on)patrol++;
    if(a.paid)gifts++; if(a.win)wins++; if(a.stamp)stamp++;
  }
  assert.ok(r.done); E.exit();
  if(j%10===9) console.log({trips:j+1,shortLOD,hidden,frames,poses,grabs,hits,load,normal,batches,daily,patrol,hooks,rides,gifts,wins,stamp,short,played});
}
console.log(counts,kinds);assert.equal(hits,0);assert.equal(short,0);assert.ok(batches<=9 && daily<=6);

// 两侧岔路逐帧回放。补车况防止提前结束，另用原版机器人验难度。前六个种子取左路，每半秒看一次车头前六十米。
import {roadlab} from './bots/roadlab.mjs';
import {CELLS} from './bot-wind.mjs';
import {Hull,OBS,overlap} from '../src/escape/hull.js';
import {ROADSHOW,CROSS,LIFE} from '../src/data/tune.js';
const lab=await roadlab(new URL('..',import.meta.url).pathname),abs=Math.abs,box=new Hull(),cars=[],extra=[];
const keys=['moto','bike','pmoto','gang','club','delivery','people'],bikes=['moto','bike','pmoto'];
const round=x=>+x.toFixed(3);
function bodies(g) {
  let i=0;cars.length=0;
  const add=(...args)=>cars.push((extra[i++]??=new Hull()).set(...args));
  for(const c of g.solid.A)if(!c.gone&&c.type!==OBS) {
    cars.push(c.hull);
    if(c===g.van) {
      if(c.tail)add(c.s-c.hl-c.tail*.5,c.x,0,c.hw,c.tail*.5,0,c.hull.y1);
      if(c.roof?.height)add(c.s,c.x,c.yaw+c.jy,c.hull.hw,c.hull.hl,c.hull.y1,c.hull.y1+c.roof.height);
    }
  }
  for(const m of g.mods.list)if(m.tow?.on)cars.push(m.tow.hull);
  for(const c of g.storm.shows)if(c.show.on) {
    const q=c.show;add(g.storm.at_(c),c.x+q.ox,c.yaw+q.yaw,c.hw,c.hl,c.y+q.y,c.hull.y1+q.y);
  }
  for(const c of [...g.storm.wrecks,...g.solid.A])if(c.wreck&&c.show?.wk>.01) {
    const h=c.hull,q=c.show;add(h.s+q.ws*q.wk,h.x+q.wx*q.wk,Math.atan2(h.n,h.c),h.hw,h.hl,h.y0,h.y1);
  }
  const b=g.big,K=ROADSHOW;
  if(b?.on&&b.id==='pileup') {
    const id=b.sweep,t=b.t-K.strike,sd=b.sd,w=g.track.half(b.at),a=g.traffic.types[6], [l,r,h]=id==='bus'?[a.hl,a.hw,a.h]:CROSS.size[id];
    if(t<0||id!=='carts'&&t<K.strike*2)for(let j=0;j<(id==='carts'?CROSS.carts:1);j++){
      const d=l+(t<0?-t*K.roll:t*K.kick)+j*CROSS.pitch,y=Math.max(0,t*(K.kick-t*7));
      add(b.at+(b.street?1:12+d),sd*(b.street?w-2+d:w*.58),b.street?-sd*Math.PI/2:Math.PI,r,l,y,y+h);
    }
  }
}
for(let bank=+(process.argv[3]||0);bank<+(process.argv[4]||6);bank++) {
  const sum=keys.map(()=>0),max=sum.slice(),same=bikes.map(()=>0),all=bikes.map(()=>0),hist={},high={},bad={};
  let leaps=0,samples=0,frames=0,poses=0,hits=0,wall=0,fast=0,gs=0,grabs=0,fly=0,worst='',long=0,wrong=0,clear=0,spread=0;
  for(let j=0;j<+(process.argv[2]||10);j++)for(const side of [-1,1]) {
    const seed=71+7919*j,old=new Map();let n=0;
    const opts=CELLS[['1-4','2-4','3-2','4-2','5-2','6-2'][bank]];
    const wrap=({cur:g})=>{

      const v=g.van,w=g.ways,l=side>0?w.right:w.left,drive=v.update.bind(v);
      if(!l)throw Error('无岔路 '+[bank,seed,g.big.id]);
      v.update=(dt,o)=>{
        v.hp=v.maxHp;g.police.bust=0;
        if(v.s>w.sign&&v.s<w.b)o.x=Math.min(1,Math.max(-1,(l.x-v.x)*.71-v.vx*.09-g.track.at(v.s).k*v.v*v.v*.018));
        drive(dt,o);
      };
    };
    function each(g) {
      const w=g.ways,v=g.van,life=g.api.life,A=g.crowd.list;
      frames++; bodies(g);
      const inspect=(p,grab)=>{
        if(p.atS<0)return;
        const s=p.atS,x=p.atX,y=p.atY,r=p.radius,k=grab?'grab':p.kind;
        poses++;if(grab)grabs++;
        box.set(s,x,0,r,p.extent??r,y,y+2);
        for(const h of cars)if(abs(h.s-s)<h.es+box.hl&&abs(h.x-x)<h.ex+r&&y<h.y1&&h.y0<y+2&&overlap(box,h)){
          if(hits++<2)console.log('撞',bank,j,side,n,k,s,x,y,r,h.s,h.x,h.ex,h.es);
          bad[k]=(bad[k]||0)+1; break;
        }
        if(w.has(s)){
          const b=w.bounds(s,Math.sign(x));
          if(x-.2<b.lo||x+.2>b.hi)wall++;
        }
        const lift=y-(w.has(s)?w.ground(s,x):0)-(p.box&&k==='fans'?LIFE.welcome.step:0);
        const tool=grab||k==='birds'||(['spring','tramp','banana'].includes(life.tool)&&abs(p.s-v.s)<LIFE.shout+2);
        if(lift>.500001&&!tool){fly++;high[k]=(high[k]||0)+1;}
        const last=old.get(p);
        if(last&&last.n===n-1&&last.id===p.start&&last.k===k&&(!grab||last.t<p.t)){
          const dx=abs(x-last.x)*30,ds=abs(s-last.s)*30;
          if(grab)gs=Math.max(gs,dx);
          else {
            if(dx>fast){fast=dx;worst=[seed,side,n,k,last.s,last.x,s,x].map(a=>typeof a==='number'?round(a):a);}
            if(ds>90&&p.drawn)leaps++;if(ds>90&&process.env.TRACE)console.log("纵移",bank,j,side,n,k,...[ds,last.s,s,last.x,x,p.s,v.s].map(round),p.drawn,p.branch);long=Math.max(long,ds);
          }
        }
        old.set(p,{s,x,n,k,id:p.start,t:p.t});
      };
      for(const p of A)inspect(p,false);
      for(const p of g.storm.people.list)if(p.on)inspect(p,true);
      const seen={},cnt=keys.map(()=>0),total=bikes.map(()=>0);
      for(const p of A)if(p.drawn&&p.atS>=v.s&&p.atS<v.s+60) {
        const b=bikes.indexOf(p.ride),k=keys.indexOf(p.kind==='patrol'?'pmoto':p.kind);
        if(k>=0)cnt[k]++;
        if(!['birds','dog','cat','hotdog','bots'].includes(p.kind))cnt[6]++;
        if(b>=0){total[b]++; const id=p.ride+'-'+(p.paint??p.face);seen[id]=(seen[id]||0)+1; if(seen[id]>1)spread++;}
      }
      if(cnt[0]&&cnt[3]&&++clear===1)console.log('同场',bank,j,side,n,v.s,A.filter(p=>p.drawn&&(p.kind==='moto'||p.kind==='gang')).map(p=>[p.start,p.s,p.atS,p.x,p.atX]));
      if(side<0&&j<6&&n%15===0) {
        samples++;hist[cnt[0]+','+cnt[1]]=(hist[cnt[0]+','+cnt[1]]||0)+1;
        cnt.forEach((x,i)=>{sum[i]+=x;max[i]=Math.max(max[i],x);});
        for(const id in seen){const i=bikes.indexOf(id.split('-')[0]);same[i]=Math.max(same[i],seen[id]);}
        total.forEach((x,i)=>all[i]=Math.max(all[i],x));
      }
      n++;
    }
    await lab.trip({...opts,wins:2+j%2,seed,skill:'good',wrap,each,set:{no:3+j%2},big:['pileup','speed','leap','city','tidy'][j%5]});
    const E=__vr.cur;
    if(E.ways.chosen!==side){wrong++;console.log('走错',bank,seed,side,E.ways.chosen);}
    E.exit();
    if(process.env.DETAIL)console.log('进度',bank,j,side,frames,hits,wall,fast,fly,worst);
  }
  console.log(JSON.stringify({bank,frames,poses,grabs,hits,bad,wall,fast:round(fast),worst,gs:round(gs),long:round(long),fly,high,wrong,leaps,samples,mean:sum.map(n=>round(n/samples)),max,same,all,hist,spread,clear}));
}

// 车身和人共用路面坐标。s、x 是原来的走法（也管演出节拍和奖励），atS、atX 才是脚下的位置。
// 一帧只收一次车盒。撒钱的抢钱人比警车残骸先画，等残骸翻完给普通街坊再收一次。
import { LIFE as K, ROADSHOW as B, CROSS } from '../data/tune.js';
import { clamp, damp } from '../core/util.js';
import { OBS } from './hull.js';
const D=K.yield,abs=Math.abs,min=Math.min,max=Math.max,sign=Math.sign;
const cars=[],lane={},future={},nearby=[];
let count=0;
function add(s,x,l,w,v,vx,h=null) {
  const a=cars[count++]??={};
  a.s=s;a.x=x;a.l=l;a.w=w;a.v=v;a.vx=vx;a.h=h;
}
function skid(g,c) {
  const q=c.show,h=c.hull;
  if(q.on) {
    const e=g.storm._ext(c,q);
    add(g.storm.at_(c),c.x+q.ox,e.L,e.W,q.v||c.VS,c.vx);
  } else if(c.wreck) {
    const k=q.wk>.01?q.wk:0;
    add(h.s+(q.ws*k||0),h.x+(q.wx*k||0),h.es,h.ex,c.VS,c.vx);
  }
}
export function traffic(g) {
  count=0;
  for(const c of g.solid.A) {
    if(c.gone||c.type===OBS)continue;
    const h=c.hull;
    // 车顶堆货、车底离地也不钻过去。后门向后打开，连同车尾转过的那段一起算。
    add(h.s,h.x,h.es,h.ex,c.VS,c.vx,h);
    if(c===g.van) {
      const back=max(c.tail||0,D.door),reach=max(h.es,c.hl);
      add(h.s-(reach+h.es+back)*.5,h.x,(reach-h.es+back)*.5,max(h.ex,c.hw)+abs(h.n)*D.door,c.VS,c.vx);
    }
    if(c.show?.on||c.show?.wk>.01)skid(g,c);
  }
  if(g.van.tail)for(const m of g.mods.list||[])if(m.tow?.on) {
    const c=m.tow,h=c.hull;add(h.s,h.x,h.es,h.ex,c.v,c.vx,h);
  }
  for(const c of g.storm.shows)if(c.ghost&&c.show.on)skid(g,c);
  for(const c of g.storm.wrecks)if(c.ghost)skid(g,c);
  // 连环车祸里从横街冲出来的车只画在场景里，没有进碰撞名单。
  const b=g.big;
  if(b?.on&&b.id==='pileup') {
    const t=b.t-B.strike,id=b.sweep,sd=b.sd,bus=g.traffic.types[6],street=b.street;
    const l=id==='bus'?bus.hl:CROSS.size[id][0],w=id==='bus'?bus.hw:CROSS.size[id][1],v=t<0?-B.roll:B.kick;
    if(t<0||id!=='carts'&&t<B.strike*2)for(let i=0;i<(id==='carts'?CROSS.carts:1);i++) {
      const d=l+t*v+i*CROSS.pitch,x=g.track.half(b.at);
      if(street)add(b.at+1,sd*(x-2+d),w,l,0,sd*v);
      else add(b.at+12+d,sd*x*.58,l,w,v,0);
    }
  }
}
function edges(g,p,s,x,r,q) {
  if(g.ways?.has(s))return g.ways.walk(p,x,r,s,q);
  const z=g.zoneAt(s),city=z==='street'||z==='quay',w=g.track.half(s);
  const lim=p.kind==='fans'?max(w,p.lane):w+(city?K.dodge.bank:K.dodge.curb);
  q.lo=-lim;q.hi=lim;
  return clamp(x,-lim,lim);
}
// 把同一时刻占用的区间向左右并起来，不能只躲最后碰到的那辆车。
function gap(x,lo,hi,sd,n) {
  let left=clamp(x,lo,hi),right=left;
  for(let j=0;j<n;j++) {
    let moved=false;
    for(let i=0;i<n;i++) {
      const a=nearby[i];
      if(left>=lo&&left>a.lo&&left<a.hi){left=a.lo;moved=true;}
      if(right<=hi&&right>a.lo&&right<a.hi){right=a.hi;moved=true;}
    }
    if(!moved||left<lo&&right>hi)break;
  }
  if(left<lo)return right<=hi?right:NaN;
  if(right>hi)return left;
  return right-x<x-left||right-x===x-left&&sd>0?right:left;
}
function preview(p,s,x,old,speed,r,l) {
  let n=0,first=Infinity;
  for(let i=0;i<count;i++) {
    const a=cars[i],d=a.s-s,z=abs(d)-a.l-l,v=(speed-a.v)*sign(d);
    if(z>0&&(v<=0||z>v*K.ahead))continue;
    const t=z<=0?D.look:z/v,drift=a.vx*min(t,D.look),edge=a.w+r+K.rider.safe;
    const tail=clamp(a.vx*D.look,-D.swing,D.swing);
    a.lo=a.x+min(0,drift+tail)-edge;a.hi=a.x+max(0,drift+tail)+edge;
    a.when=z<=0?0:t;first=min(first,a.when);
    nearby[n++]=a;
  }
  if(!n)return x;
  // 前后两辆车先后抵达，不能因为第二辆还远的车堵住去路，就在第一辆跟前停死。
  if(n>1&&!Number.isFinite(gap(x,lane.lo,lane.hi,p.side,n))) {
    let m=0;
    for(let i=0;i<n;i++)if(nearby[i].when<=first+D.wait)nearby[m++]=nearby[i];
    n=m;
  }
  const now=gap(old,lane.lo,lane.hi,p.side,n),next=gap(x,lane.lo,lane.hi,p.side,n);
  if(!Number.isFinite(next))return NaN;
  // 两边都有空时沿着已经选中的车道走，避免刚让开又反打。
  for(let j=0;j<n;j++) {
    const a=nearby[j];
    if(now<=a.lo&&next>=a.hi||now>=a.hi&&next<=a.lo)return now;
  }
  return next;
}
// 复核本帧能走到的横向范围。先在同一里程找缝；全堵时再沿车尾或车头找最近的空地。
function place(g,p,s,x,old,step,r,l) {
  const branch=p.branch;edges(g,p,s,old,r,lane);p.branch=branch;
  const lo=max(lane.lo,old-step),hi=min(lane.hi,old+step);
  if(hi<lo)return NaN;
  let n=0;
  for(let i=0;i<count;i++) {
    const a=cars[i];
    if(abs(a.s-s)>=a.l+l||a.x+a.w+r<=lo||a.x-a.w-r>=hi)continue;
    a.lo=a.x-a.w-r;a.hi=a.x+a.w+r;
    // 预判用扫过的整块。贴着转弯车的四角时按车身两条轴再裁一次，留下真实能走的缝。
    const h=a.h;
    if(h&&h.n&&h.c){
      const ds=s-a.s,c=h.c,b=h.n;
      const front=a.x-ds*c/b,side=a.x+ds*b/c,L=(h.hl+abs(c)*l)/abs(b)+r,W=(h.hw+abs(b)*l)/abs(c)+r;
      a.lo=max(a.lo,front-L,side-W);a.hi=min(a.hi,front+L,side+W);
    }
    nearby[n++]=a;
  }
  return n?gap(x,lo,hi,p.side,n):clamp(x,lo,hi);
}
function stop(g,p,s,x,old,step,r,l,dir) {
  let t=s;
  for(let j=0;j<=count;j++) {
    let end=t;
    for(let i=0;i<count;i++) {
      const a=cars[i],len=a.l+l;
      if(abs(a.s-t)>=len||abs(a.x-old)>a.w+r+step)continue;
      const at=a.s+dir*(len+D.room);
      if(end===t||(at-end)*dir<0)end=at;
    }
    if(t===end)return;
    t=end;
    const side=place(g,p,t,x,old,step,r,l);
    if(Number.isFinite(side))return t;
  }
}
export function clearCars(g,p,s,x,y,r,dt) {
  const first=!(p.atS>=0),wheel=p.paint!=null,grab=!p.kind,rate=grab?D.grab:wheel||p.act?D.wheel:D.foot;
  const step=first?Infinity:rate*dt,old=first?x:p.atX,prev=first?s:p.atS,raw=s;
  const width=r+D.room,len=max(r,wheel?D.length:p.kind==='pram'||p.kind==='bed'?K.dodge.cart:0)+D.room;
  p.extent=len-D.room;
  const speed=p.speed||0;
  if(!first) {
    const ds=clamp(s-p.lastS,-D.back*dt,(g.vRef+D.chase)*dt),gain=(p.act?D.chase:D.recover)*dt;
    s=prev+ds+clamp(s-prev-ds,-gain,gain);
  }
  p.lastS=raw;
  // 横穿车从侧面堵住整条街，先在它的来路外停步。给车头腾位置，别跟着它横跑。
  if(!first)for(let i=0;i<count;i++) {
    const a=cars[i];if(abs(a.s-s)>a.l+len+K.rider.safe)continue;
    const d=old-a.x,z=a.l+len+K.rider.safe;
    if(abs(a.vx)<D.crossing||abs(a.v)>D.crossing||d*a.vx<0||abs(d)>a.w+width+abs(a.vx)*K.ahead)continue;
    const safe=a.s+(sign(prev-a.s)||-1)*z;
    s=prev+clamp(safe-prev,-rate*dt,rate*dt);
  }
  const route=p.branch;edges(g,p,s,old,r,lane);
  const home=clamp(x,lane.lo,lane.hi);
  let target=home;
  // 人行道上的哪怕是迎面车，也只往路沿外让，不能被预判挤回车流。
  if(!grab&&!p.act&&!wheel&&p.kind!=='zebra'&&!g.ways?.has(s)) {
    const edge=g.track.half(s);
    if(home>=edge)lane.lo=edge;
    if(home<=-edge)lane.hi=-edge;
  }
  // 预看收窄的墙，试探下一段不能替还没到岔口的人选路。
  const look=max(speed,(s-prev)/(dt||1))*D.turnIn;
  if(look>0&&g.ways?.has(s,look)) {
    const branch=p.branch;
    target=clamp(edges(g,p,s+look,home,r,future),lane.lo,lane.hi);
    p.branch=branch;
    lane.lo=min(target,max(lane.lo,future.lo));lane.hi=max(target,min(lane.hi,future.hi));
  }
  const to=preview(p,s,target,old,first||!dt?speed:(s-prev)/dt,width,len);
  p.branch=route;
  if(Number.isFinite(to)){p.rest=0;target=to;}
  else {
    p.rest=(p.rest||0)+dt;
    if(!first&&speed>0)s=prev+max(0,s-prev)*(1-clamp(p.rest/D.brake,0,1));
    target=p.rest<D.wait?clamp(old,lane.lo,lane.hi):(sign(old)||p.side)>0?lane.hi:lane.lo;
  }
  // 并排的车突然往这边打轮，预估它挤到墙边的时刻。够不着侧面的缝就提前收油，落在车尾后面。
  if(!first&&dt>0&&!grab) {
    let when=K.ahead,move=s-prev;
    for(let i=0;i<count;i++) {
      const a=cars[i],side=sign(old-a.x),close=a.vx*side;
      if(close<=0||abs(a.v)<=D.crossing||abs(a.s-s)>a.l+len+abs(move/dt-a.v)*when)continue;
      const room=side>0?lane.hi-old:old-lane.lo,margin=abs(old-a.x)-a.w-width;
      if(margin<0||margin>when*close||margin+room>close*D.look&&close<rate)continue;
      const t=max(dt,margin/close),ds=s-a.s+(move/dt-a.v)*t,z=a.l+len+K.rider.safe;
      if(abs(ds)>z)continue;
      when=t;const need=ds>0&&move/dt>a.v?z-ds:-z-ds;
      move=clamp(s-prev+need*dt/t,-rate*dt,max(rate*dt,s-prev+rate*dt));
    }
    s=prev+move;
  }
  const wish=first?target:damp(old,target,K.rider.turn,dt);
  let out=place(g,p,s,wish,old,step,width,len);
  if(!Number.isFinite(out)&&!first) {
    // 前面没缝就先刹住；紧贴墙转弯时可以多迈半步。
    out=place(g,p,prev,wish,old,step,width,len);
    if(Number.isFinite(out))s=prev;
    else out=place(g,p,s,wish,old,max(step,dt*D.rush),width,len);
  }
  if(!Number.isFinite(out)) {
    const reach=max(step,dt*D.rush);
    // 刚被擦过就保持在车尾，特别是转弯时短暂横过来的车身。
    const back=stop(g,p,prev,wish,old,reach,width,len,-1),front=stop(g,p,prev,wish,old,reach,width,len,1);
    if(back!=null||front!=null) {
      s=back==null?front:front==null?back:abs(back-prev)<=abs(front-prev)?back:front;
      out=place(g,p,s,wish,old,reach,width,len);
    }
    if(dt>0&&!first&&(!Number.isFinite(out)||abs(s-prev)>(g.vRef+D.chase)*dt)) {
      // 外接盒封死的斜角，沿车身试一步。能从后视镜旁边蹭过去就不必绕到整辆车后面。
      const limit=(g.vRef+D.chase)*dt,span=min(Number.isFinite(out)?abs(s-prev):limit,limit);
      for(let d=D.probe*dt;d<=span;d+=D.probe*dt) {
        const f=place(g,p,prev+d,wish,old,reach,width,len);
        if(Number.isFinite(f)){s=prev+d;out=f;break;}
        const b=place(g,p,prev-d,wish,old,reach,width,len);
        if(Number.isFinite(b)){s=prev-d;out=b;break;}
      }
    }
    if(!Number.isFinite(out)) {
      // 车头刚好挤到收窄的墙。沿原路找空地，优先身后；不能越过隔离带。
      for(let j=1;j<=count+1&&!Number.isFinite(out);j++) {
        s=prev-j*len;out=place(g,p,s,wish,old,reach,width,len);
        if(!Number.isFinite(out)){s=prev+j*len;out=place(g,p,s,wish,old,reach,width,len);}
      }
      if(!Number.isFinite(out)) {
        s=prev;out=place(g,p,s,wish,old,Infinity,width,len);
        if(!Number.isFinite(out)) {
          s=stop(g,p,s,wish,old,Infinity,width,len,-1);
          out=place(g,p,s,wish,old,Infinity,width,len);
        }
      }
    }
    if(!first&&abs(s-prev)>D.pinch&&!p.skip)p.skip=D.time;
  }
  if(p.skip>0) {p.skip=max(0,p.skip-dt);y+=D.jump*Math.sin(Math.PI*p.skip/D.time);}
  p.bank=first?0:damp(p.bank||0,dt?clamp((out-old)/(rate*dt),-1,1):0,K.rider.turn,dt);
  if(!p.branch&&g.ways?.has(s))g.ways.walk(p,out,r,s);
  p.atX=out;p.atS=s;p.atY=y;p.radius=r;
}

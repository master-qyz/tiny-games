// 路边、斑马线、骑手共用一份名单。撒钱时普通看客带着衣服颜色交给 Grabbers，不再在原地画第二个人。
import * as THREE from 'three';
import { clamp, makeRng, smooth, lerp } from '../core/util.js';
import { CHUNK } from './routes.js';
import { LIFE as K } from '../data/tune.js';
import { clearCars, traffic } from './lifeSafe.js';
import { town } from './lifePlan.js';
import Life from './life.js';
import { paints } from './lifeBatch.js';
import { LifeArt } from './lifeArt.js';

const COL = ['#ee5f3c','#ffc648','#2f9f98','#fff0d0','#e8896a','#5a86a8','#c8566a','#813ea5'].map(c=>new THREE.Color(c));
const DAILY = ['walk','pram','phone','selfie','shop'];
const GROUPS=['wait','walk','cafe','hop','walk','chess','queue','walk','shop'];
const FACES=['clerk','lady','mint','kid','coral','cream','lilac'];
const FACE={granny:'granny',chair:'elder',gang:'elder',club:'rider',bike:'rider',moto:'courier',delivery:'courier',skate:'kid',patrol:'cop',dogs:'cream',juggle:'coral',hop:'kid',chess:'elder',shop:'lady'};
const VOICE = {fans:'clap',hop:'boing',chess:'clap',queue:'bellstuff',cafe:'ahem',wait:'ahem', shop:'bellstuff', pram:'catbell', phone:'clank', selfie:'camera', zebra:'gasp', bike:'belljing', moto:'horn',walk:'clap'};
const rides={club:'bike',delivery:'bike',gang:'moto',bike:'bike',moto:'moto',patrol:'pmoto'};
const sidewalk=(z,key)=>town(z)||z==='tunnel'&&key==='downtown'||z==='containers'&&key==='harbor';
const abs=Math.abs, unit=x=>clamp(x,0,1);
export class Crowd {
  constructor(g) {
    this.g=g; this.rng=makeRng(g.run.seed^0xc20d);
    this.list=Array.from({length:K.cast},()=>({s:-99,atS:-99,mode:''}));
    this.colors=makeRng(g.run.seed^0xf281); this.last={}; this.party=0;
    this.group=this.rng.int(0,GROUPS.length-1); this.next=K.walkers; this.wheel=K.wheels; this.cross=0; this.serial=0; this.hush=0;
  }
  build() { this.art=new LifeArt(this.g); this.life=new Life(this.g); this.life.build(); }
  add(kind,s,side,i=0,act=null) {
    let p; for(let j=0;j<this.list.length-(act?0:K.keep);j++) if(this.list[j].s<0) { p=this.list[j]; break; }
    if(!p) return;
    const g=this.g,ride=rides[kind], idle=kind==='walk'||kind==='shop'||kind==='wait';
    Object.assign(p,{kind,s,side,i,act,x:side*(g.track.half(s)+(act||ride?-1:1.6)),y:0,yaw:0,roll:0,pitch:0,
      face:FACE[kind]||FACES[this.serial%FACES.length],seated:false,drawn:false,mode:idle&&!i?'idle':'busy', col:COL[this.serial++%COL.length], phase:this.rng()*6, t:0, speed:0, off:0, wave:0,
      owner:null, branch:0, ride:ride||kind, paint:null, away:0, roof:0, tap:null, grip:false, hub:0, look:false, said:false, raise:false, hook:false, start:s, hop:0, scare:0, rest:0, skip:0, bank:0, atS:-99, grade:0, price:null});
    if(ride) {
      const n=ride==='pmoto'?2:paints.length, prev=this.last[ride];
      let j=this.colors.int(0,n-1);
      for(let k=0;k<n;k++,j=(j+1)%n) {
        if(this.list.some(q=>q.s>=0&&q.ride===ride&&q.paint===j))continue;
        p.paint=j; if(j!==prev)break;
      }
      this.last[ride]=p.paint;
    }
    return p;
  }
  wheels(s,moto) {
    const g=this.g,kind=moto?'moto':'bike',show=moto?'gang':'club';
    // 预留整队出场、跟车和散开的路段。骑警没抢到名额时还有候补节目。
    for(const a of g.api.life.acts)if(a.kind===show||!a.on&&a.fallback===show) {
      const d=(s-a.s)/g.vRef;
      if(!a.on&&a.relief||d> -K.parade.lead-K.escort[0]&&d<K.escort[1])return false;
      if(a.on&&a.team?.some(q=>q.act===a&&q.s>=0&&Math.max(q.atS,q.s)>=g.van.s-K.mirror))return false;
      // 两车贴在窄巷里无法超车。会和车队一起进岔路的散骑，在上个路口就分流。
      if(!a.on&&s<a.s&&g.ways?.has(s,K.far)&&g.ways.has(a.s-g.vRef*K.parade.lead,K.far))return false;
    }
    let n=0;
    for(const p of this.list)if(p.kind===kind&&p.s>=0&&++n>=K.wheelCap)return false;
    return true;
  }
  fill() {
    const g=this.g,v=g.van,r=this.rng,end=v.s+K.far, road=g.route.key;
    const B=K.group,F=K.welcome,door=g.fin.sd??Infinity;
    // 车库门两边各站两排，后排踩箱子。人都在门前，不能隔着墙凑数。
    if(door&&door<end&&!this.welcome) {
      this.welcome=true;
      for(let j=0;j<F.row*2;j++) for(let sd=-1;sd<=1;sd+=2) {
        const up=j>=F.row,p=this.add('fans',door-(up?F.back:F.front),sd,j);
        if(p){p.lane=g.fin.dw+F.aisle+(j%F.row+(up?.4:0))*F.between;p.box=up;}
      }
    }

    while(this.next<end) {
      const s=this.next,z=g.zoneAt(s),ci=Math.floor(s/CHUNK),side=this.group++%2?1:-1;
      this.next+=(K.step[z==='street'||z==='alley'?road:z]||K.step.suburb)*r.range(...K.range);
      const pier=road==='harbor'&&z==='sea'&&g.zoneAt(s-F.dock)==='quay';
      if(s<v.s-K.mirror||s>door-F.clear||road==='highway'||!pier&&!sidewalk(z,road)||g.track.half(s)<K.minWalk||g.isGap?.(ci))continue;
      // 每组挪半步错开另一侧。横街口不放桌椅，留出横穿车的车道。
      const corner=g.plan.cross.has(ci)&&s-ci*CHUNK<30, narrow=z!=='street', dir=r()<.5?-1:1;
      const group=g.rookie?'walk':corner||narrow?'walk':GROUPS[this.group%GROUPS.length];
      const pace=r.range(...K.gait), first=++this.party;
      for(let i=0;i<B.size;i++) {
        const at=s+i*B.gap+r.range(-B.jitter,B.jitter);
        if(!pier&&!sidewalk(g.zoneAt(at),road))continue;
        const kind=group==='walk'&&i===0&&!g.rookie&&!corner?r.pick(DAILY):group;
        const p=this.add(kind,at,side,i); if(!p)break;
        p.dir=dir;p.step=pace;p.lane=z==='tunnel'?B.tunnel:z==='containers'?B.dock:narrow?K.verge:corner?B.edge:group==='walk'?r.range(...K.sidewalk):B.edge+B.depth*(i%2);
        // 迎面走的两队各占一边。拍照的起跑时从同伴身边超过去。
        if(group==='walk' && z==='street') {
          const pass=kind==='selfie'||kind==='shop'||kind==='phone';
          p.lane=B.edge+((dir>0)!==pass?B.depth:0);
        }
        if(kind!=='hop'&&kind!=='chess')p.face=FACES[(first*3+i*2)%FACES.length]; // 同一伙人各穿各的，别站成一排双胞胎
        if(kind==='hop'&&i%2)p.face='lilac';
        if(kind==='chess'&&i>1)p.face=i===2?'cream':'mint';
      }
    }
    while(this.wheel<end) {
      const s=this.wheel,z=g.zoneAt(s),city=town(z)&&road!=='highway';
      this.wheel+=(city?K.bikeGap:K.motoGap)*r.range(...K.wheelRange);
      if(s<v.s-K.mirror||s>door-F.clear||!city&&g.rookie||s>g.fin.h1-K.river[0]&&s<g.fin.h2) continue;
      const moto=!g.rookie&&(!city||r.chance(K.motoChance)); if(!this.wheels(s,moto))continue;
      const sd=r()<.5?1:-1,w=g.ways;
      this.add(moto?'moto':'bike',s,w?.has(s)&&w.fork(s)?w.wide.side:sd);
    }
    if (road==='highway'||g.rookie) return;
    while(this.cross*CHUNK<end) {
      const ci=this.cross++, s=ci*CHUNK+9.5;
      if(!ci||s<v.s-K.mirror||!g.plan.cross.has(ci)||g.zoneAt(s)!=='street'||g.api.life.busy(s)||g.plan.items.some(q=>q.kind==='crosser' && abs(q.s-s)<20)) continue;
      this.add('zebra',s,r()<.5?1:-1);
    }
  }
  fly(p) {
    if(p.away) return;
    const v=this.g.van;
    p.away=this.g.t; p.from=p.x; p.fromS=p.s; p.carry=v.v*K.land*K.rider.pull; p.side=Math.sign(p.x-v.x)||p.side;
    p.mode='busy'; p.roll=p.pitch=0;
  }
  daily(p,d,w,dt) {
    const g=this.g,v=g.van,sd=p.side,k=p.kind,phase=p.phase, near=d<K.shout, dir=p.dir;
    if(k==='fans') {
      p.x=sd*p.lane; p.y=p.box?K.welcome.step:0; p.yaw=Math.PI;
      if(d<K.welcome.cheer){p.scare=K.panic;p.y+=Math.max(0,Math.sin(p.t*K.group.hop+phase))*K.group.kid;}
    } else if(k==='bike' || k==='moto') {
      const moto=k==='moto', a=p.t*2+phase;
      p.speed=moto?K.motor*g.vRef:K.cycle;
      if(moto)for(const a of g.api.life.acts)if((a.kind==='gang'||a.fallback==='gang')&&a.s>v.s&&a.s-v.s<(K.parade.lead+K.escort[0])*g.vRef+K.far)
        p.speed=Math.min(p.speed,v.v*K.coast); // 散骑先收油，留够玩家超车的距离
      const pace=p.speed, left=g.fin.h1-K.river[0]-p.s; if(left<pace&&p.s<g.fin.h1) p.speed=clamp(left*K.river[1],0,pace); // 前面的桥断了：靠边刹住，别骑到河面上去
      const sway=p.speed/pace;
      p.x=sd*w*(moto?K.line.moto+K.line.weave*Math.sin(a)*sway:K.line.bike); p.yaw=moto?sd*.23*Math.cos(a)*sway:0; p.roll=moto?-.18*Math.sin(a)*sway:0;
      if(!town(g.zoneAt(p.s))&&!moto) p.speed=0;
    } else if(k==='zebra') {
      const u=unit(1-d/Math.max(K.shout,v.v*.83)), back=smooth(unit((u-.24)*1.62));
      p.x=sd*(w+1.2-w*.64*(1-back)*unit((K.far-d)/55)); p.yaw=-sd*1.57;
      p.y=K.lift*4*back*(1-back); p.speed=0;
    } else if(k==='hop'||k==='chess'||k==='cafe'||k==='queue') {
      const B=K.group,watch=d<B.turn+p.phase, hop=k==='hop';
      p.seated=(k==='chess'||k==='cafe')&&!watch&&p.i<2;
      p.x=sd*(w+p.lane);p.yaw=watch?Math.atan2(v.x-p.x,-d):k==='queue'?Math.PI:!p.i?0:Math.PI;
      p.y=hop?Math.max(0,Math.sin(p.t*B.hop+phase))*B.kid:0;
      p.speed=0;
    } else {
      const run=k==='selfie'&&near, shop=k==='shop', phone=k==='phone',wait=k==='wait';
      p.speed=run?K.rush:wait||shop&&Math.cos(p.t*2)<0?0:K.walk*p.step*dir;
      if(phone && d>K.near+v.v) p.speed=0;
      if(phone && abs(p.s-p.start)>K.phone) { p.speed=0; if(!p.said) { p.bump=g.t; g.audio.play('clank',{vol:K.ambient}); p.said=true; } p.pitch=.44*Math.sin((g.t-p.bump)*11)*Math.exp(-(g.t-p.bump)*2); }
      p.x=sd*(w+p.lane+(shop?.43*Math.sin(p.t*2):0));
      p.yaw=wait?-sd*1.57:shop&&!p.speed?sd*1.57:run?Math.atan2(v.x-p.x,-d):dir<0?Math.PI:0;
      if (d<K.shout && d>0 && abs(v.x-p.x)<K.dodge.alert && !p.hop) p.hop=g.t;
      if(p.hop) { const u=unit((g.t-p.hop)/K.leap); p.x+=sd*smooth(u)*K.dodge.step; p.y=K.lift*4*u*(1-u); }
      if (d<8 && (k==='walk'||wait)) p.yaw=Math.atan2(v.x-p.x,-d);
    }
    p.s+=dt*p.speed;
    if (near&&!p.said&&k!=='phone'&&g.t>this.hush) {
      this.hush=g.t+K.quiet; p.said=true; g.audio.play(VOICE[k],{vol:K.ambient,pan:sd*.62,rate:.94+.14*Math.sin(phase)});
    }
  }
  pose(p,dt) {
    const g=this.g,v=g.van,life=g.api.life,k=p.kind,d=p.s-v.s,w=g.track.half(p.s),sd=p.side,road=g.zoneAt(p.s);
    p.t+=dt;
    if(!p.act && !p.away) this.daily(p,d,w,dt);
    if(k==='dog') {
      const o=p.owner; if(!o || o.act!==p.act || o.s<0) { p.atS=p.s=-99; return; }
      const a=p.t*(life.tool==='goose'?K.show.goose:K.show.dog)+p.i;
      p.s=o.s+1.2+(p.i>>1)*.81+Math.sin(a)*.32; p.x=o.x+(p.i%2?.68:-.68)*Math.cos(a*.38+p.i); p.y=abs(Math.sin(a*3))*.14; p.yaw=Math.sin(a)*.38;
    }
    p.basePitch=p.pitch; p.baseYaw=p.yaw;p.baseRoll=p.roll;
    if(k==='skate') p.roll=0;
    if(life.tool && abs(d)<K.shout) {
      if(life.tool==='banana'&&k==='skate') { const u=unit(life.toolTime/K.board.slip); p.roll=Math.sin(u*Math.PI)*1.23; p.y+=abs(Math.sin(u*Math.PI*2))*.45; }
      else if(life.tool==='pepper') p.pitch=Math.sin(g.t*K.sneeze)*.29;
      else if(life.tool==='hammer') p.yaw+=g.t*K.spin;
      else if(life.tool==='tray') p.pitch+=Math.sin(g.t*K.spin)*.63;
      else if(life.tool==='wok') p.scare=K.panic;
      else if(life.tool==='spring'||life.tool==='tramp') p.y+=abs(Math.sin(g.t*9))*K.jump;
    }
    if(p.away) {
      const u=unit((g.t-p.away)/K.land);
      p.s=p.fromS+p.carry*u; p.x=lerp(p.from,sd*(g.track.half(p.s)+(town(road)?K.dodge.step:-K.side)),smooth(u));
      p.speed=u<1?p.carry/K.land:0;p.y=0;
    }
    const r=k==='dog'?K.dodge.dog:k==='birds'?K.dodge.bird:K.side;
    const show=k==='birds'||(life.tool==='spring'||life.tool==='tramp'||life.tool==='banana'&&k==='skate')&&abs(d)<K.shout;
    const height=k==='fans'&&p.box?K.welcome.step:0;
    clearCars(g,p,p.s,p.x,p.y,r,dt);
    const D=K.yield, z=g.zoneAt(p.atS), at=p.atX;
    const curb=k!=='fans'&&(z==='street'||z==='alley')&&abs(at)>g.track.half(p.atS)+D.lip?D.curb:0;
    if(abs(at-p.x)>K.rider.mood)p.scare=K.panic;
    p.scare=Math.max(0,p.scare-dt);
    if(rides[k]) {
      p.roll-=p.bank*D.lean; p.yaw+=p.bank*D.turn;
    } else if(!show&&!p.seated&&k!=='fans')p.atY+=abs(p.bank*Math.sin(p.t*D.pace))*D.step;
    p.atY=(g.ways?.has(p.atS)?g.ways.ground(p.atS,at):0)+(show?curb+p.atY:Math.min(height+D.cap,p.atY+curb));
    p.cheer=p.scare>0 || d<5 && !p.act || life.cash>0 && abs(d)<K.shout;
    p.y=p.baseY; // 下一帧重新按走法取高度，弹跳不累加
  }
  update(dt) {
    const g=this.g,v=g.van;
    if(!g.over) this.fill();
    traffic(g);this.art.begin();
    for (const p of this.list) {
      p.drawn=false;
      if(p.s<0) { p.atS=-99;continue; }
      if(g.fin.sd&&p.s>g.fin.sd-K.welcome.back || (p.s<v.s-K.mirror && (p.atS<0||p.atS<v.s-K.group.back)) || p.s>g.plan.total+K.far || (!p.act && p.s>v.s+K.far*1.45)) { p.atS=p.s=-99; continue; }
      p.baseY=p.act?p.y:0; this.pose(p,dt);
    }
    this.art.plan(this.list);
    // 先摆演出和近处的人，最后放远处的轮廓。
    for(let i=0;i<3;i++) for(const p of this.list) {
      const d=p.atS-v.s;
      if(p.atS<0 || d>K.far || (p.act?0:d<K.near&&d>=-K.group.back?1:2)!==i)continue;
      this.art.draw(p);
    }
    for(const p of this.list)if(p.atS>=0){p.pitch=p.basePitch;p.yaw=p.baseYaw;if(rides[p.kind])p.roll=p.baseRoll;}
    this.art.batch?.end();
  }
}

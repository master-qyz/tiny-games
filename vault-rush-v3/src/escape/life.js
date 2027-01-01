// 演出跟路面走；走路、姿势、抢钱交接与最后的避车都交给原来的 Crowd。
import { LIFE as K, ESCAPE, CHASER } from '../data/tune.js';
import { clamp, damp, lerp } from '../core/util.js';
import { L } from '../i18n.js';
import { streetPlan } from './lifePlan.js';
import { chasing } from './parcelPlan.js';

const { patrol:B, granny:G, board:T, chair:C, show:S, blockCops:H, extra:X, line:D, parade:P } = K, abs = Math.abs, unit = x => clamp(x,0,1);
const CAST = {club:K.club, gang:K.gang, bots:K.bots, birds:K.birds, patrol:2};
const VOICE = {granny:'ahem', delivery:'belljing', gang:'airhorn', club:'whistle2', chair:'nitro', patrol:'siren', dogs:'dogbark', skate:'whistle1', bed:'bellroll', bots:'radio', birds:'capeflap', hotdog:'clank', juggle:'coindrop', cat:'wokmeow'};
const TIP = {
  granny:L('拐杖指挥交通，请绕行','Cane on duty! Go around'),
  chair:L('追上大爷，并排开有奖金','Catch Grandpa! Match him for cash'),
  delivery:L('贴着餐盒过，赚配送费','Skim the stack for a tip'),
  patrol:L('骑警甩钩，急转脱身','Hook patrol! Swerve to break free'),
  skate:L('搭个便车，拿氮气抵车费','Hitchhiker pays in nitro'),
  gang:L('退休车队，撒钱请他们断后','Tip the retirees to block the cops'),
  club:L('骑行队，注意侧风','Cyclists! Mind the crosswind'),
  dogs:L('一人遛狗，六狗遛人','Six dogs taking their human out'),
  bed:L('急诊科抢跑了','The ward got a head start'),
  bots:L('机器人排队打卡','Bots lining up to clock in'),
  birds:L('鸽子集体放假','Pigeons taking the day off'),
  hotdog:L('热狗摊下班，刹车先走了','Hot dogs! Brakes sold separately'),
  juggle:L('独轮车，三份兼职','One wheel, three jobs'),
  cat:L('保洁主管巡街','The cleaning supervisor is out'),
};
export default class Life {
  constructor(g) { this.g=g; g.mods.provide('life',this); this.acts=[]; this.reserved=this.shield=this.cash=this.toolTime=this.wide=0; }
  build() { this.acts=streetPlan(this.g); }
  threw() { this.cash=K.panic; if (this.current?.kind==='gang') this.current.happy=true; }
  busy(s) { for (const a of this.acts) if (abs(s-a.s)<K.cross*this.g.vRef) return true; return false; }
  // 民用车和警车都在同一帧踩刹车。松手时放还刹车前的车速，避免把慢动作当成被围死。
  stop(a,dt) {
    const g=this.g,v=g.van;
    a.brake+=dt; const k=unit(1-a.brake/G.brake), release=a.brake>=G.stop;
    for (const c of g.solid.A) if (!c.gone && c.type<3 && !c.wreck && !c.stay && c.mode!=='parked') {
      if (c.stopBy!==a) { c.stopBy=a; c.beforeV=c.v; }
      c.v=release ? c.beforeV : k*c.beforeV; if(!release) { c.vx*=k; if(c.cross)c.vs*=k; }
      if (release) c.stopBy=null;
    }
    v.braking=true;
    if (release) { a.go=true; g.audio.play('whistle2'); }
  }
  granny(a,p,d,dt) {
    const g=this.g,v=g.van, w=g.track.half(a.s), sd=a.side;
    if (!a.raised && d<Math.max(v.v,g.vRef)*G.raise) { a.raised=true; a.brake=0; g.audio.play('screech'); g.engine.shake(.12); }
    p.x=sd*w*unit((d/g.vRef-G.raise)/(K.call-G.raise)); p.raise=a.raised||d<G.signal; p.yaw=-sd*(p.raise?G.face:1.57); p.speed=a.raised?0:K.walk;
    if(a.raised&&!a.dramatic&&a.go) { a.dramatic=true; g.slow?.(G.drama,G.pause); }
    if (!a.raised) return;
    if (!a.go) this.stop(a,dt);
    if (a.go && d>0 && d<Math.max(v.v*G.stamp,G.min) && !a.stamp && abs(v.x)<G.room) {
      a.stamp=true; const dir=Math.sign(v.x+v.vx*G.steer)||-sd; v.vx=dir*G.kick;
      if (!v.air) { v.air=true; v.airT=0; v.h+=.06; v.vy=v.lift=G.jump; }
      g.engine.shake(.26); g.audio.play('boing'); g.fx.emit('dust',p.s,p.x,.15,9,K.fx);
    }
    // 只往有空位的半边弹。最后几米也许有人反打方向，婆婆仍站在原地。
    if (a.go && abs(d)<v.hl+G.room && abs(v.x)<G.room) {
      const dir=Math.sign(v.x)||-sd, x=dir*G.room;
      if (g.solid.free(v,v.s,x,v.hw,v.hl,v.hl)) v.shift(0,x-v.x);
      else if (d>v.hl && !v.air) { v.air=true; v.airT=0; v.vy=G.jump; }
    }
    if (d<0 && !a.tapped) for (const c of g.police.list) if (chasing(c) && abs(c.s+c.hl-a.s)<G.tap) {
      a.tapped=true; p.tap=c; p.hitAt=g.t; c.v*=G.slow; c.slip=Math.max(c.slip,G.slip); g.audio.play('potgong'); g.fx.emit('star',c.s+c.hl,c.x,1,7,K.fx); break;
    }
    if(d<0 && !p.tap) p.yaw=Math.PI;
  }
  // 替换追兵，先占两个名额，只有真空出两个位置才出发。已有的角力不中断。
  dispatch(want,near) {
    const a=this.wait;
    if(!a || want<2) return;
    this.reserved=2;
    if(near>Math.min(want,CHASER.cap)-2 || this.g.police.squad.kind) return;
    this.wait=null; this.startAct(a);
  }
  startAct(a) {
    const g=this.g, v=g.van, k=a.kind,n=CAST[k]||1, sd=a.side;
    a.on=true; a.time=0; a.team=[]; this.current=a;
    // 在前头几秒就能看见队伍。刚转过弯才遇见的，按剩下的距离接上最后一步。
    a.runIn=a.s-v.s>g.vRef*P.cut||a.relief||a.called;
    if(a.runIn&&k!=='granny'&&k!=='patrol'&&v.x*sd>0)a.side=-sd;
    const behind=k==='chair'||k==='patrol', motor=k==='gang'||k==='bed', off=k==='club'?S.line:k==='gang'?S.gap:k==='bots'?S.cart:k==='birds'?S.flock:0;
    for(let i=0;i<n;i++) {
      const s=behind ? v.s-(k==='patrol'?B.behind:C.behind) : a.s - (motor?S.motor:k==='club'||k==='delivery'||k==='skate'||k==='hotdog'?S.pace:0)*(a.s-v.s)+i*off;
      const side=k==='patrol'?i?1:-1:a.side, p=g.crowd.add(k,a.runIn&&!behind&&k!=='granny'?v.s+P.start+i*off:s,side,i,a);
      if(!p) continue;
      a.team.push(p);
      if(k==='skate')p.ride=a.board?'board':'kick';
      if(behind) p.x=side*(g.track.half(v.s)-1);
    }
    if(k==='dogs') for(let i=0;i<6;i++) { const dog=g.crowd.add('dog',a.team[0].s,a.side,i,a); if(dog) dog.owner=a.team[0]; }
    if(k==='patrol') this.reserved=2;
    g.audio.play(VOICE[k],{pan:sd*.48,vol:K.voice}); g.floatVan(TIP[k],'info');
  }
  update(dt) {
    const g=this.g,v=g.van;
    const show=this.current;
    this.wide=damp(this.wide,show?.kind==='skate' && show.tow && !show.paid ? K.camera.tow : show?.kind==='patrol' && this.reserved ? K.camera.pair : 0,K.camera.follow,dt);
    this.cash-=dt; this.shield-=dt; this.toolTime-=dt;
    const parcel=g.api.parcel,R=g.api.roadkit?.all?.find(q=>q.phase) || g.api.roadkit;
    if (parcel?.next!==this.next && parcel?.next) this.tool='banana';
    else if(parcel?.flock>0) this.tool='goose';
    else if(parcel?.pepper>0) this.tool='pepper';
    else if(parcel?.magnet>0) this.tool='magnet';
    else if(parcel?.flying) this.tool='spring';
    else if(R?.phase) this.tool=R.kind;
    else if(this.toolTime<=0) this.tool='';
    if(parcel?.next!==this.next) { this.next=parcel?.next; this.toolTime=T.slip; }
    if (g.over || g.fin.on) { this.reserved=0; return; }
    for (const a of this.acts) {
      const d=a.s-v.s;
      if (g.t<g.introT || a.done || !a.on && d>g.vRef*(a.kind==='patrol'?B.reserve:a.kind==='chair'||a.kind==='granny'?K.call:P.lead)) continue;
      if (!a.on) {
        if (a.kind==='patrol') {
          if (d>g.vRef*S.save) { this.wait=a; a.called=true; continue; }
          this.wait=null; this.reserved=0;
          // 忙着夹击，名额没空出来，换本趟还没有的另一出。
          a.kind=a.fallback; a.relief=true; if(!a.kind) { a.done=true; continue; }
        }
        // 慢车把散骑带得比预计更远时，等人真正开过去再让车队出场。
        if(a.kind==='gang'&&g.crowd.list.some(p=>p.kind==='moto'&&p.s>=0&&p.atS>=v.s-K.group.back)) {
          a.relief=true;continue;
        }
        this.startAct(a);
      }
      a.time+=dt;
      let active=0;
      for(const p of a.team) if(p.act===a && p.s>0) {
        if(p.kind==='granny') this.granny(a,p,d,dt);
        else this.move(a,p,dt);
        if (!p.away && !p.roof) active++;
      }
      if(a.kind==='patrol') this.reserved=active;
      if(d < -g.vRef*S.fade || !active && a.team.every(p=>p.act!==a || p.s<0)) { a.done=true; if(this.current===a) this.current=null; }
    }
    if(this.shield>0) for(const c of g.police.list) if(chasing(c) && c.s<v.s) { c.v=Math.min(c.v,v.v*H.slow); c.vx*=H.turn; }
  }
  // 入画到擦肩：开始在相邻车道，车队前后错位。狗拉着主人溜冰，鸽子乘风，机器人斜着横穿。
  parade(a,p,dt) {
    const g=this.g,v=g.van,t=a.time,i=p.i,k=p.kind,sd=p.side,w=g.track.half(p.s);
    const u=unit(t/P.hold), close=k==='bots'||k==='bed'||k==='cat'||k==='birds', gang=k==='gang',club=k==='club';
    const gap=club?i*S.line:gang?!i?S.gap:0:k==='bots'?i*S.cart:k==='birds'?i*S.flock:0;
    const d=lerp(P.start,P.front,unit(t/P.trot)) +gap-(close?P.front-P.close:0)*unit((t-P.trot)/(P.hold-P.trot));
    const target=Math.min(w*P.lane,P.side), wiggle=Math.sin(t*P.bend+i);
    let x=sd*target;
    if(gang)x=sd*(i===1?-target:i===2?target:0);
    if(club)x=sd*(Math.min(w*D.club,target+P.wag)-P.wag*i);
    if(k==='dogs'||k==='juggle')x=sd*(w-P.rail);
    if(k==='dogs'&&this.tool==='goose')x+=wiggle;
    if(k==='hotdog'||k==='bed')x+=wiggle*P.wag;
    if(k==='bots') { x=sd*clamp((u-.49)*w*2+i*X.queue-w*.37,-w,w);p.yaw=sd*.94; }
    if(k==='birds') { x+=Math.sin(i*8)*P.fan;p.y=X.hop+Math.abs(wiggle);p.yaw=wiggle*.3; }
    if(k==='cat'){p.yaw=t*4;x+=wiggle;p.y=Math.abs(Math.sin(t*7))*.36;}
    if(k==='juggle')p.yaw=Math.PI;
    if(k==='hotdog') { p.roll=wiggle*.12;p.yaw=t*.42; }
    if(k==='club'&&t>P.hold-K.wind-i*P.stagger) {
      p.wave+=dt;p.roll=sd*Math.sin(Math.PI*unit(p.wave/K.wind))*S.lean;
    }
    if(k==='delivery'&&d<K.shout) { p.wave+=dt;if(!a.ring){g.audio.play('bellroll');a.ring=true;} }
    if(k!=='bots'&&k!=='birds'&&!gang&&sd*(x-v.x)<P.shift)x=sd*Math.min(w-P.rail,sd*v.x+P.shift);
    p.x=p.t?damp(p.x,x,T.follow,dt):x;p.speed=dt?(v.s+d-p.s)/dt:0;p.s=v.s+d;
  }
  move(a,p,dt) {
    const g=this.g, v=g.van, k=p.kind, t=a.time, d=p.s-v.s, sd=p.side, i=p.i, w=g.track.half(p.s), dx=abs(p.x-v.x);
    if(p.away) return;
    if (k==='patrol') return this.patrol(p,dt);
    if(a.runIn&&k!=='chair'&&t<=P.hold)return this.parade(a,p,dt);
    if (k==='chair') {
      p.speed=v.v+C.gain;
      if(d>=C.lead && !a.turn) { a.turn=true; g.audio.play('whistle1'); g.floatVan(L('就这？驾照借来的吧','Is that a rental license?'),'info'); }
      if(a.turn) {
        p.look=true; p.speed=v.top*C.pace;
        if(!a.win && abs(d)<C.beside && dx<C.width && dx>v.hw && !v.air) {
          a.together=(a.together||0)+dt;
          if(a.together>=C.hold) { a.win=true; g.stunt(L('大爷发的超车奖','Grandpa’s racing purse'),C.prize,v.x); g.audio.play('clap'); }
        } else a.together=0;
        if(t>C.life) p.speed=v.v+C.gain;
        else if(a.runIn) p.speed=v.v+clamp(((t<C.cruise?C.lead:C.match)-d)*C.gainBack,-C.gain,C.gain);
      }
      p.x=damp(p.x,sd*(w*D.chair),C.turn,dt);
      if(this.tool==='magnet' && !p.hub) { p.hub=g.t; g.audio.play('clank'); }
    } else if (k==='skate') {
      if(!a.tow && d<0) { a.tow=t; g.audio.play('hitch'); }
      if(a.tow) {
        const u=t-a.tow, back=v.hl+v.tail+T.reach;
        if(u<T.tow) { p.grip=true; p.s=v.s-back; p.x=damp(p.x,v.x+sd*T.grip,T.follow,dt); p.y=v.h; return; }
        if(!a.gift) { a.gift=g.t; p.grip=false; g.audio.play('whoosh'); }
        if(!a.paid && g.t-a.gift>=T.toss) { a.paid=true; v.nitro=Math.min(v.nitroMax,v.nitro+ESCAPE.nitro); g.floatVan(L('车费到账，氮气一瓶','Fare paid! One nitro'),'good'); g.audio.play('nitro'); }
        p.y=damp(p.y,0,K.rider.turn,dt); p.speed=v.v*(a.paid?T.leave:T.pay);
      } else p.speed=g.vRef*S.pace;
      p.x=damp(p.x,sd*w*D.skate,T.turn,dt);
    } else if(k==='bots') {
      p.speed=0;p.x=damp(p.x,sd*clamp((a.s-v.s)/g.vRef*w*X.robot+i*X.queue-w*.46,-w,w),T.follow,dt);
      p.yaw=-sd*1.57; if(d<g.vRef*X.hop) { p.y=K.lift*Math.max(0,Math.sin((X.hop-d/g.vRef)*4+i*.28)); p.yaw+=p.y*3; }
    } else if(k==='birds') {
      const fly=Math.max(0,1-d/K.shout); p.x=sd*(w*.25+Math.sin(i*8)+fly*(i%2?1:-1)*X.scatter); p.y=fly*fly*(2+i%3); p.speed=fly*X.flutter; p.yaw=i;
      if(fly>0 && !a.flap) { a.flap=true; g.audio.play('capeflap'); }
    } else if(k==='cat') {
      p.yaw=t*4; p.x=sd*(w-1+Math.sin(t*4)); p.speed=S.cat; p.y=d<K.shout?abs(Math.sin(t*7))*.6:0;
    } else if(k==='dogs' || k==='juggle') {
      p.x=damp(p.x,sd*(w+(k==='dogs'?D.dogs:D.juggler)),T.follow,dt); p.speed=this.tool==='goose'?K.rush:K.walk; p.yaw=k==='juggle'?Math.PI:0;
    } else {
      const club=k==='club', gang=k==='gang', meal=k==='delivery', bed=k==='bed';
      p.speed=g.vRef*(gang||bed?S.motor:S.pace);
      if(a.runIn&&gang) { p.speed=v.v*P.brake; }
      else p.x=sd*(w*(club?D.club:meal?D.meal:bed?D.bed:D.gang)+Math.sin(t*3+i)*(club?.12:bed?1.1:.3));
      if (k==='hotdog') { p.speed+=Math.min(t,P.trot)*X.roll; p.roll=Math.sin(t*9)*.13; p.yaw=t*(d<X.turn?5:.3); }
      if (bed && d<S.race) { p.speed=v.v+Math.sin(t*4)*X.sprint; if (t>S.bed) p.speed=v.v*X.boost; }
      if (club && d<S.start) { p.wave+=dt; p.roll=sd*Math.sin(Math.PI*unit(p.wave/K.wind))*S.lean; }
      if (meal && d<K.shout) { p.wave+=dt; if(!a.ring) { a.ring=true; g.audio.play('bellroll'); } }
      if(meal && !a.win && abs(d)<v.hl && dx>=v.hw+K.minSkim && dx<v.hw+K.skim) { a.win=true; g.stunt(L('餐没洒，配送费归你','No spills! Delivery bonus'),K.boxPrize,v.x); }
      if(gang && d<H.start && a.happy) {
        if(!a.help) { this.shield=K.shield; a.help=true; g.floatVan(L('退休，不退让','Retired. Still on duty.'),'good'); g.audio.play('horn'); }
        p.speed=v.v*H.speed; p.x=sd*(w*H.lane-i*w*H.gap);
      }
    }
    p.s+=p.speed*dt;
    if(p.s>v.s+K.far && (a.turn||k==='bed')) p.s=-99;
  }
  patrol(p,dt) {
    const g=this.g,v=g.van,sd=p.side, t=p.act.time-(p.act.runIn?P.patrol:0), w=g.track.half(v.s), side=sd*(p.x-v.x), d=p.s-v.s;
    if (p.roof) {
      const u=g.t-p.roof;
      // 仍按原来的时机松钩、归还追兵名额。贴在车侧喊话，车和人一起撤。
      p.s=v.s-v.hl*.38; p.x=v.x+sd*(v.hw+K.side+K.rider.safe); p.y=0;p.speed=v.v;
      if(u>B.shout && !p.said) { p.said=true; g.floatVan(L('停车！我帽子呢？','Stop! Where’s my hat?'),'info'); }
      if(u>B.cling || (u>B.rise && abs(v.vx)>B.shake)) { p.roof=0; g.crowd.fly(p); g.audio.play('whoosh'); }
      return;
    }
    if(p.act.runIn && t<0) {
      p.s=v.s+lerp(P.front,-B.aim,unit(p.act.time/P.patrol));
      p.x=sd*Math.min(w-P.rail,P.side);p.speed=v.v;return;
    }
    p.speed=v.v+clamp((-B.aim-d)*B.catch,-B.speed,B.speed); p.s+=dt*p.speed;
    const tx=clamp(v.x+sd*(v.hw+Math.max(B.gap,B.spread-t*B.close)),.5-w,w-.5);
    p.x=damp(p.x,tx,B.turn,dt); p.yaw=(tx-p.x)*.19;
    if (abs(d)<v.hl+B.front && abs(side)<v.hw+B.side && v.h<B.height) {
      p.roof=g.t; p.hook=false;
      g.audio.play('boing'); if(!p.act.yell) { p.act.yell=true; g.floatVan(L('靠边检查！急转甩开','Pull over! Swerve to break free!'),'info'); }
      return;
    }
    if(t>B.peak || this.cash>0 || this.tool && (this.tool!=='magnet'||p.hook) || t>B.hook && abs(v.vx)>B.break) { p.hook=false; g.crowd.fly(p); return; }
    if(t>B.hook && abs(d)<B.reach && abs(side)<B.reach) {
      if(!p.hook) { p.hook=true; g.audio.play('bungee'); }
      v.v=Math.max(0,v.v-dt*B.drag);
    } else p.hook=false;
  }
}

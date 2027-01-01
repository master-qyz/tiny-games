// 两条路共用里程。x 仍然是相对整条路的坐标，墙内可以开的范围、坡度和路面都在这儿问。
import { clamp, lerp, smooth } from '../core/util.js';
import { L } from '../i18n.js';
import { BYWAY as K } from '../data/tune.js';
import { CHUNK } from './routes.js';
const C=K.sight, snap = n => Math.round(n / CHUNK) * CHUNK, unit = k => smooth(clamp(k,0,1));
export const wayName = {
  lane:L('小巷','Alley'), park:L('公园','Park'), dirt:L('土路','Dirt'), mall:L('商场','Mall'), river:L('河道','Canal'), site:L('工地','Site'),
};
const title = (k,near) => near ? L(`${wayName[k]}·近道`,`${wayName[k]} · Short`) : L(`${wayName[k]}·宽路`,`${wayName[k]} · Wide`);

// 房子前后的尖角留给车头，分隔带逐渐加宽。朝车头看的左负右正。
function lane(kind,side,a,b,fast=false) {
  const [width,grip,speed,sound,rate,color] = K.lanes[kind], w = !side ? width : fast ? Math.min(width,K.narrow) : Math.max(width,K.wide);
  const len = b-a, mid = Math.round((a+b)/8)*4, ramp = mid, bridge = a+snap(len*.25);
  return { kind,side,a,b,w,fast,grip,speed,sound,rate,color,x:side*(w+K.island),len,mid,ramp,bridge,events:[],label:title(kind,fast) };
}
export class Ways {
  constructor(g,P) {
    this.g = g; this.lanes = []; this.chosen = 0; this.active = false;
    const run = g.run, route = K.routes[g.route.key];
    if(!route || run.plan.act || run.plan.mini || run.chainN || g.bare) return;
    const easy = this.easy = g.rookie, n = run.no, order = route[n%route.length], end = P.sections.find(x=>x.type==='rush')?.s0;
    if(!end) return;
    const start = easy ? end-K.easy : end-snap(P.total*K.share);
    if(P.sections.some(x=>x.make && x.s1>start && x.s0<end)) return;
    const big = g.big;
    // 大场面先占路。插件有时把车流换光了，大场面就借冲刺段。
    if(big && big.s0<end && big.s1>start && big.s1>0) return;
    this.active = true; this.start = start; this.end = end;
    this.a = start+K.apron; this.b = easy ? start : start+snap((end-start)*K.split);
    if(!easy) {
      this.sign = this.a-g.vRef*K.sign; this.read = this.sign-g.vRef*K.read; this.fast = n%2 ? -1 : 1;
      this.short = lane(order[0],this.fast,this.a,this.b,true); this.wide = lane(order[1],-this.fast,this.a,this.b);
      this.lanes.push(this.short,this.wide); this.left = this.fast<0 ? this.short : this.wide; this.right = this.fast>0 ? this.short : this.wide;
    }
    const main = this.main = lane(easy ? 'dirt' : order[2],0,this.b,end);
    this.lanes.push(main);
    this.max = easy ? g.R.half : this.wide.w*2+K.island;
    g.track.byways(this);
    for(const ci of P.cross) if(this.has(ci*CHUNK+CHUNK/2)) P.cross.delete(ci);
    P.items = P.items.filter(o=>!this.has(o.to ?? o.s) && !(o.kind==='crosser' && this.has(o.s,K.clear)));
    P.pits.push(start,end);
    if(!easy) {
      for(const l of this.lanes) this._place(l,P);
      // 高速原本在封锁线后有修车包，挪到分流前。市场奖励钻小巷，码头在绕行的河道尽头留一包，补合流时的损耗。
      if(g.route.key==='highway') P.pick('repair',this.sign-K.clear,0);
      if(this.short.kind==='lane' || g.route.key==='harbor') P.pick('repair',this.b-K.apron-K.clear,g.route.key==='market'?this.short.x:this.wide.x);
      else P.pick('repair',end-K.clear-(main.kind==='mall'?K.taper:0),main.kind==='mall' ? this.fast*(main.w-K.island):0);
    }
  }
  has(s,extra=0) { return this.active && s>=this.start-extra && s<this.end+extra; }
  fork(s) { return !this.easy && s>=this.a && s<this.b; }
  at(s,x) { return !this.has(s) ? null : s>=this.b ? this.main : s<this.a ? null : x*this.fast>0 ? this.short : this.wide; }
  // 从两边尚未分开的地方望过去，已经有一条路选定时沿着它看。
  own(s) { return this.at(s,this.chosen || this.g.van.x); }
  apart(o) { return this.fork(o.s) && this.chosen && o.x*this.chosen<0; }
  island(s) { return K.island*unit(Math.min(s-this.a,this.b-s)/K.taper); }
  outer(s,sd) {
    const w = this.g.R.half;
    if(this.easy) return w;
    const l = sd===this.fast ? this.short : this.wide, edge = l.w*2+K.island;
    if(s<this.a) return lerp(w,edge,unit((s-this.start)/K.apron));
    if(s<this.b) return edge;
    return lerp(lerp(edge,this.main.w,unit((s-this.b)/K.apron)),w,unit((s-this.end+K.apron)/K.apron));
  }
  bounds(s,sd,out=this.range) {
    const mid = this.fork(s) ? this.island(s) : 0;
    out.lo = this.fork(s) && sd>0 ? mid : -this.outer(s,-1);
    out.hi = this.fork(s) && sd<0 ? -mid : this.outer(s,1);
    return out;
  }
  range = {};
  clip(s,x,r,sd=this.chosen || Math.sign(x) || 1) {
    if(!this.has(s)) return x;
    const q = this.bounds(s,sd); return clamp(x,q.lo+r,q.hi-r);
  }
  ground(s,x) {
    const l = this.at(s,x); if(!l || l.kind!=='river') return 0;
    return Math.max(0,Math.abs(x-l.x)-l.w*K.bank)*K.slope*unit(Math.min(s-l.a,l.b-s)/K.apron);
  }
  // 按车头车尾和转过的外接盒限位，碰撞分离以后也过一遍。墙往里收时只导向，不按横撞扣血。
  fence(o,dt=0) {
    const g = this.g, s = o.s, v = o===g.van;
    if(!this.has(s)) return false;
    if(v && this.at(s,o.x)?.kind==='lane' && o.hull.ex>K.lanes.lane[0]-K.pad) { o.yaw=clamp(o.yaw,-K.skid,K.skid); o.jy=0; o.fit(); }
    if(!this.easy && s>=this.a-K.approach && s<this.b+o.hl && !o.branch) {
      o.branch = Math.sign(o.x) || Math.sign(o.vx) || 1;
      if(v) this.chosen = o.branch;
    }
    const sd = o.branch || Math.sign(o.x) || 1, h = o.hull, span = Math.max(o.hl,h.es), r = Math.max(o.hw,h.ex)+K.pad;
    const f = clamp(s+span,this.start,this.end), b = clamp(s-span,this.start,this.end);
    let lo = -Math.min(this.outer(b,-1),this.outer(f,-1)), hi = Math.min(this.outer(b,1),this.outer(f,1));
    const l=this.at(s,sd);
    if(l?.kind==='mall' && s>=l.a+K.apron-span && s<l.b-K.taper+span) {
      const inset=K.display*unit(Math.min(s-l.a-K.apron+K.taper,l.b-s)/K.taper);
      lo+=inset; hi-=inset;
    }
    if(o.branch && b<this.b && s>=this.a-K.approach) {
      const inner = Math.max(this.island(f),this.island(b))-r*(1-unit((s-this.a+K.approach)/(K.approach-span)));
      if(sd>0) lo=inner; else hi=-inner;
    }
    if(l?.kind==='site') {
      const gap=Math.abs(s-l.a-K.apron-K.pipe);
      if(gap<span+K.taper) {
        const w=lerp(K.bore,l.w,unit((gap-span-K.pipeHalf)/(K.taper-K.pipeHalf)));
        lo=Math.max(lo,l.x-w); hi=Math.min(hi,l.x+w);
      }
    }
    if(l?.kind==='river') for(const e of l.events) if(e.type==='pier' && Math.abs(s-e.s)<span+K.pierHalf) {
      const d=Math.sign(o.x-l.x) || 1, edge=l.x+d*l.w*K.bank, offset=(o.x-edge)*d;
      const outside=offset>0 && l.w*(1-K.bank)>K.pier+2*r;
      const limit=edge+(outside?d:-d)*K.pier;
      if(outside===(d>0)) lo=Math.max(lo,limit); else hi=Math.min(hi,limit);
      if(v && dt && !e.done && Math.abs(offset)<r+K.pier) {
        e.done=true; o.v*=K.mud;
        g.crash({dmg:K.hit,loss:0,shake:K.skid,side:outside?-d:d,what:'prop',o:e});
      }
    }
    const x = hi-lo<2*r ? (hi+lo)/2 : clamp(o.x,lo+r,hi-r), hit = Math.sign(o.x-x);
    if(hit) {
      const into = hit*o.vx;
      o.shift(0,x-o.x); o.pin=hit;
      if(into>0) o.vx*=-K.scrape;
      if(v && dt && into>0 && !o.air) {
        if(into>K.cut) g.wallHit(hit,into);
        o.scrape=1; o.v*=1-K.scrape*dt; g.scraping(hit,dt);
      }
    }
    return true;
  }
  tilt(s,x) {
    if(!this.has(s)) return 0;
    return -Math.atan((this.ground(s,x+1)-this.ground(s,x-1))*.5);
  }
  // 两边的墙不对称。街坊只在进岔口时选一次边，躲车、起跳和落地都在这一边。
  walk(p,x,r,s=p.s,out=null) {
    if(!this.easy && !p.branch && s>=this.a-K.approach && s<this.b) p.branch=Math.sign(x)||p.side||this.chosen||1;
    const sd=p.branch||Math.sign(x)||1,l=this.at(s,sd),q=this.bounds(s,sd);
    let lo=q.lo, hi=q.hi;
    if(p.branch && s<this.a) {
      const edge=lerp(-this.g.R.half,0,unit((s-this.a+K.approach)/K.approach));
      if(sd>0) lo=edge; else hi=-edge;
    }
    if(p.branch && s>=this.b && s<this.b+K.approach) {
      const k=unit((s-this.b)/K.approach);
      if(sd>0) lo*=k; else hi*=k;
    }
    if(l) {
      const k=unit(Math.min(s-l.a,l.b-s)/K.taper);
      let span=l.w;
      if(l.kind==='river') span=l.w*K.bank-K.pier;
      if(l.kind==='mall') span-=K.display;
      if(l.kind==='site') {
        // 管道前后也给车头留位置。走出管道就可以沿工地两边走了。
        const gap=Math.abs(s-l.a-K.apron-K.pipe)-K.pipeHalf;
        span=lerp(K.bore,l.w,unit((gap-K.pad-r)/(K.taper-K.pipeHalf)));
      }
      lo=lerp(lo,l.x-span,k); hi=lerp(hi,l.x+span,k);
    }
    r=Math.min(r+(out?0:C.verge),(hi-lo)/2); // 让车时可以踩到路肩上，身体仍要整个留在墙内
    if(out){out.lo=lo+r;out.hi=hi-r;}
    return clamp(x,lo+r,hi-r);
  }
  eye(s,x) {
    const l=this.own(s); if(!l) return x;
    const k=unit(Math.min(s-l.a,l.b-s)/K.approach);
    x=this.clip(s,lerp(x,l.x,K.focus*k),Math.min(l.w,K.island));
    if(l.kind==='site' || l.kind==='river') {
      const r=l.kind==='site'?C.rim:l.w*K.bank-K.pier-C.rim;
      x=lerp(x,clamp(x,l.x-r,l.x+r),k);
    }
    return x;
  }
  height(s,y) {
    const l=this.own(s);
    if(!l) {
      if(this.g.route.key==='market') return Math.min(y,C.city);
      // 竖屏超载时镜头比牌底还高。镜头过牌时车早已越过起点，从牌前就要开始让。
      if(!this.active || this.easy) return y;
      return lerp(y,Math.min(y,C.city),unit((C.bend+K.door[1]-Math.abs(s-this.start))/C.bend));
    }
    // 提前进管和下桥，回头看也沿同一条弧线。
    if(l.kind==='site') return lerp(y,Math.min(y,C.bore),unit((K.pipeHalf+C.bend-Math.abs(s-l.a-K.apron-K.pipe))/C.bend));
    if(l.kind==='river' || l.kind==='lane') return lerp(y,Math.min(y,l.kind==='river'?C.span:C.alley),unit(Math.min(s-l.a,l.b-s)/K.approach));
    if(l.kind!=='mall') return y;
    // 门头的横梁正好在镜头的高度：离门还有几米就低头，从底下钻过去，不然整屏都是横梁
    const [low,flat,ease]=K.door; let k=0;
    for(const e of l.events) if(e.type==='glass') k=Math.max(k,unit((flat+ease-Math.abs(s-e.s))/ease));
    y=lerp(y,Math.min(y,K.ceiling),unit(Math.min(s-l.a,l.b-s)/K.approach)); return lerp(y,Math.min(y,low),k);
  }
  split(s) { return this.active && !this.easy && s>=this.start && s<this.b+K.merge; }
  impact(s) {
    if(!this.active || this.easy || this.g.fin.on) return 1;
    const hits=K.hits[this.g.route.key] || K.hits.usual;
    return K.impact[this.g.run.rank]*(this.fork(s) ? hits[this.chosen===this.fast?0:1] : 1);
  }
  speed(l,v) {
    if(this.easy) return 1;
    const water = l.kind==='river' && Math.abs(v.x-l.x)<K.stream;
    return l.speed*(l.fast?K.shortcut:l.side?(l.kind==='river'?K.canal:K.detour):1)*(water ? K.wet : 1);
  }
  // 先从车尾的警车里派一辆包抄。已经过了分隔带尖端的车只能照原来的方向走。
  dispatch() {
    const g=this.g, v=g.van, P=g.police;
    let escorts=0, other=0;
    for(const p of P.list) if(!p.gone && !p.wreck && p.mode!=='parked' && !p.slip && !p.freeRoll) {
      if(p.branch) { if(p.branch===this.chosen) escorts++; else other++; }
    }
    for(const p of P.list) if(!p.gone && !p.wreck && p.mode!=='parked' && !p.slip && !p.freeRoll && !p.branch && p.s<this.a) {
      if(!other && (escorts || P.active>1)) { p.branch=-this.chosen; other++; } else { p.branch=this.chosen; escorts++; }
    }
    if(!g.noSpawn && !g.over && !g.api?.parcel?.flock && v.s<this.b-g.vRef*K.alert) {
      if(!other) P.spawn().branch=-this.chosen;
      if(!escorts) P.spawn().branch=this.chosen;
    }
  }
  route(p) {
    if(!this.active || this.easy || this.g.over) return false;
    const g=this.g, v=g.van, s=p.s, l=this.at(s,p.x);
    if(p.branch && this.chosen && p.branch!==this.chosen && s<this.b && v.s<this.b+K.merge) {
      p.away=true; p.stop=null; p.duty=null; p.mode='tail'; p.t=0;
      let i=0; for(const q of g.police.list) if(q!==p && q.away && q.s>p.s && !q.wreck && !q.gone) i++;
      p.ts=v.s+K.cut-K.stagger*i; p.tx=p.branch*(K.island+K.narrow); return true;
    }
    if(p.away) { p.away=false; p.side=-this.chosen; p.flash=1; g.police._set(p,'flank'); }
    if(!this.split(s) && !this.split(v.s)) return false;
    if(s<this.a && p.branch) { p.tx=p.branch*K.narrow; p.ts=v.s-K.tail; return true; }
    if(l?.kind==='lane' || p.sheet>g.t) {
      if(p.mode!=='tail') g.police._set(p,'tail');
      p.t=0; p.tx=l?.x ?? v.x; p.ts=g.police._queue(p,v.s-K.queue); return true;
    }
    return false;
  }
  steer(p,x) {
    const l=this.at(p.s,p.x);
    if(!l) return x;
    if(l.kind==='lane') return l.x;
    if(l.kind==='dirt' && p.s<this.g.van.s && !p.away) x+=K.drift*Math.sin(this.g.t*K.drift+p.phase);
    return this.clip(p.s,x,p.hw,p.branch);
  }
  update(dt) {
    const g=this.g, v=g.van, s=v.s, l=this.own(s);
    if(this.chosen && !this.sent) { this.sent=true; this.dispatch(); }
    if(this.chosen && !this.warned && s<this.b && this.b-s<Math.max(g.vRef,v.v)*K.alert && g.police.list.some(p=>p.away && !p.wreck && !p.gone)) {
      this.warned=true; g.audio.play('siren',{pan:-this.chosen,rate:K.siren});
      g.say.sign(this.chosen>0 ? L('警车从左并入！','Cops merging from the left!') : L('警车从右并入！','Cops merging from the right!'),this.chosen>0?'right':'left',K.alert,K.alert,true);
    }
    if(!this.easy && !this.paid && s>=this.b && this.chosen===this.fast) { this.paid=true; g.stunt(L('少走弯路','Shortcut bonus'),K.prize,v.x); }
    if(!l) return;
    if(this.last!==l) { this.last=l; this.note=this.puff=0; g.beats.mark(l.kind); }
    if(!v.air && v.v>K.cut) {
      const water=l.kind==='river' && Math.abs(v.x-l.x)<K.stream;
      if((this.note-=dt)<=0) { this.note=K.note; g.audio.play(water?'rl_splash':l.sound,{vol:K.sound,rate:l.rate}); }
      if((this.puff-=dt)<=0) {
        this.puff=water?K.splash:K.dust; const dust=l.kind==='dirt'||l.kind==='site', f=K.trail;
        g.fx.emit(dust?'dust':water?'water':l.kind==='park'?'confetti':'glass',s-v.hl,v.x,v.h+.2,dust?f.smoke:water?f.spray:1,{color:l.color,drag:f.drag,size:dust?f.size:f.chip,speed:water?f.wet:f.speed,up:water?f.splash:f.lift,life:dust?f.life:f.dry});
      }
      if(l.kind==='dirt') v.wob=Math.max(v.wob,this.easy?K.skid:K.stun);
    }
    for(const e of l.events) {
      if(e.type==='sheet') for(const p of g.police.list) if(!p.away && !p.wreck && p.linen!==e && Math.abs(p.s-e.s)<=p.hl) {
        p.sheet=g.t+K.blind; p.linen=e; p.v*=K.stun;
      }
      if(e.done || s+v.hl<e.s || s-e.s>v.hl || e.type==='pier' || e.type==='cat' || e.type==='duck' || e.type==='chicken' || e.type==='picnic') continue;
      e.done=true; g.beats.mark(e.type);
      const hit=Math.abs(v.x-e.x);
      if(e.type==='step' || e.type==='hole') {
        if(v.air || e.type==='hole' && hit>v.hw) continue;
        v.susV+=K.bump; v.wob=1; g.engine.shake(K.sound); g.audio.play('bump');
      } else if(e.type==='mud' && hit<K.stream+v.hw && !v.air) {
        g.audio.play('zsplash'); v.v*=K.mud; g.fx.emit('dust',e.s,v.x,1,K.mudN,{color:'#986243',up:6,speed:6,life:.65,drag:.86});
        g.hud.splashWay?.(false);
      } else if(e.type==='sheet' && hit<v.hw+1) {
        g.hud.splashWay?.(true); g.audio.play('clothpull'); this.linen=g.t+K.sheet;
      } else if(e.type==='glass' || e.type==='gate') {
        const glass=e.type==='glass'; v.v*=K.gate; g.engine.shake(K.sound); g.audio.play(glass?'glass':'doorbang');
        g.fx.emit(glass?'glass':'dust',e.s,v.x,1.6,K.shards,{speed:7,drag:.68,up:5,color:glass?'#bcf8ff':'#dfb05c'});
        e.at=g.t;
      } else if(e.type==='load' || e.type==='bin' || e.type==='pit') {
        const load=e.type==='load', pit=e.type==='pit', x=load ? e.x+this.swing(e) : e.x;
        if(pit ? hit>v.hw+2 || v.air || v.h>.5 : load ? Math.abs(v.x-x)>v.hw+1 : hit>v.hw+.38 || v.air) continue;
        e.at=g.t;
        v.v*=pit ? K.pit : K.mud; g.crash({dmg:e.type==='bin'?K.binHit:K.hit,loss:0,shake:K.skid,side:Math.sign(x-v.x)||1,what:'prop',o:e});
      }
    }
  }
  swing(e) { return Math.sin(this.g.t*K.swing+e.s)*K.drift; }
  _place(l,P) {
    const {a,b,x,w,kind,mid,len,side} = l, pos=K.pos, event = (type,s,dx=0)=>l.events.push({type,s,x:x+dx,done:false});
    if(l.fast) P.pick('nitro',a+K.apron,x);
    const begin = a+(side?K.taper:K.apron), last=b-K.apron;
    if(kind==='lane') {
      event('sheet',mid); event('cat',begin+len*pos.cat); event('bin',mid-len*pos.bin,w-.44); event('bin',mid+len*pos.bin,-w+.44);
      for(let i=0;i<3;i++) event('step',last+i*K.step);
    } else if(kind==='dirt') {
      event('chicken',begin+len*pos.chicken); event('gate',mid); event('mud',mid+len*pos.mud); event('hole',mid-len*pos.hole); event('hole',last);
      for(let i=0;i<2;i++) P.add('crate',begin+len*pos.hay[i],x+(i?1:-1)*(w-1),{tag:'hay'});
    } else if(kind==='park') {
      event('picnic',begin+len*pos.picnic); event('duck',mid); event('picnic',last,-w*.46);
      for(let i=0;i<2;i++) P.add('crate',mid+(i?1:-1)*len*pos.bench,x+(i?1:-1)*(w-1.4),{tag:'bench'});
    } else if(kind==='site' || kind==='mall') {
      P.add('ramp',l.ramp,x,{tag:kind});
      if(kind==='mall') { event('glass',begin); event('glass',b-K.taper); }
      else { event('pit',l.ramp+K.gorge); event('load',last); }
      for(const e of [-1,1]) P.add(kind==='site'?'barrel':'crate',mid+len*pos.exit,x+e*(w-.85));
    } else {
      for(let s=begin+K.apron;s<last;s+=K.apron*2) event('pier',s);
    }
  }
}

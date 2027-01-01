// 手选档只改下一帧的视口。dt 是这次提交到下次回调的秒数，cpu 是这次提交连同更新的毫秒数。
import { FLEX as F } from '../data/tune/quality.js';
import { prefs, setPref } from './prefs.js';

const floor=F.steps.indexOf(F.floor);
function fit(s) {
  let i=0;while(i<floor && F.steps[i]>s+1e-8)i++;
  return i;
}
// 手选按本机、版本、档位和像素数分开。只留当前设备这一套，切回别的档也重新量。
export function flexKey(e) {
  const d=globalThis.navigator;
  return [e.safety?.build,d?.platform,d?.hardwareConcurrency,d?.maxTouchPoints,globalThis.devicePixelRatio,e.quality,e.limit,e.pw*e.ph].join('/');
}

export class Flex {
  constructor() {
    this.wait=new Float64Array(F.steps.length);
    this.times=new Float64Array(F.misses);this.index=new Float64Array(F.misses);
    this.reset();
  }
  enter(key,kind,save=true) {
    this.reset();
    const entry=key===prefs.flex?.key ? prefs.flex.levels?.[kind] : null;
    this.key=key;this.kind=kind;this.save=save;this.known=F.steps.includes(entry?.s);
    this.ready=this.known && entry.clear && entry.s<1;
    this.clear=!!this.ready;
    this.move(this.known?F.steps.indexOf(entry.s):0);
  }
  // 只在黑幕内试高一格。上局先要连续顺畅，试画也必须两次都留出余量。
  async start(draw,hz) {
    if(!this.key || this.known && !this.ready)return;
    const level=this.level,up=this.ready;this.ready=false;
    if(up)this.move(level-1);
    let best=Infinity,worst=0;
    for(let i=0;i<F.samples;i++){
      const ms=await draw();
      if(!(ms>0)){this.move(level);return;}
      best=Math.min(best,ms);worst=Math.max(worst,ms);
    }
    if(up){
      if(worst*hz>1000*F.lift)this.move(level);
      else this.probing=true;
    }else this.move(fit(Math.sqrt(1000*F.budget/(best*hz))));
  }
  remember(clear) {
    if(!this.save || this.saved===clear)return;
    this.saved=this.clear=clear;
    const key=this.key,levels=key===prefs.flex?.key ? prefs.flex.levels : null,prev=levels?.[this.kind];
    if(prev?.s===this.s && prev.clear===clear)return;
    setPref('flex',{key,levels:{...levels,[this.kind]:{s:this.s,clear}}});
  }
  resume() {
    if(!this.key)return this.reset();
    this.move(this.level,this.probing);
  }
  reset() {
    this.key=null;this.save=false;this.ready=false;
    this.wait.fill(F.climb);this.cause='';this.cool=0;this.bottomSlow=false;
    this.move(0);
  }
  move(level,up=false) {
    this.saved=null;this.first=this.last=-Infinity;this.series=0;this.level=level;this.s=F.steps[level];this.probing=up;
    this.age=this.observed=this.stable=this.n=this.missed=this.head=0;
    if(up || !level)this.drops=0;
  }
  // 回调间隔包含等垂直同步。整整漏一拍时只知道负载超过一拍，先看是不是紧接着又漏。
  play(dt,cpu,hz) {
    this.age+=dt;
    if(dt>F.stall || cpu>=F.busy){this.stable=0;return;}
    const beats=dt*hz;
    this.observed+=dt;this.n++;
    if(beats<=F.late){
      this.stable+=dt;
      // 偶尔漏一帧也可以记住当前比例，但绝不能把这当成有升档余量。
      if(this.stable>=F.learn || this.observed>=F.learn && this.missed<=this.n*F.occasional){
        this.bottomSlow=false;this.probing=false;
        this.remember(this.level>0 && this.stable>=F.clear);
      }
      return;
    }
    this.stable=0;
    if(this.probing){this.move(this.level+1);this.remember(false);return;}
    if(this.clear)this.remember(false);
    const gap=this.age-this.last;this.last=this.age;
    this.missed++;
    if(this.level>=floor){
      this.bottomSlow=true;
      if(gap>F.gap){this.first=this.age;this.series=0;}
      if(++this.series>=F.repeated && this.age-this.first>=F.persistent && this.level===floor)this.move(floor+1);
      return;
    }
    // 相邻两次漏拍或进门第一拍就大幅超时，按面积比直接落到能撑住的那格。
    // 分散的偶发慢帧仍然要攒满一窗才只退一格。
    this.times[this.head]=this.age;this.head=(this.head+1)%F.misses;
    if(gap<=F.pair || this.age<=F.window && beats>=F.double){
      this.move(Math.max(this.level+1,fit(this.s*Math.sqrt(F.budget/beats))));
    }else if(this.missed>=F.misses && this.age-this.times[this.head]<=F.window)this.move(this.level+1);
  }
  step(dt,cpu,hz) {
    if(this.key && dt>0)return this.play(dt,cpu,hz);
    // 没有场景和画布的独立对照沿用逐格策略。
    if(!(dt>0))return;
    this.age+=dt;
    if(dt>F.stall)return;
    if(this.cool>0){
      this.cool-=dt;if(this.cool<=1e-8)this.reset();
      return;
    }
    if(cpu>=F.busy)return;
    this.observed+=dt;
    const late=dt*hz>F.late,l=this.level,last=floor;
    if(this.probing){
      if(this.age>F.probe+1e-8)this.probing=false;
      else if(late){
        // 刚试过的这一格单独延后，其他格照常。
        this.wait[l]=Math.min(F.maxWait,this.wait[l]*F.backoff);
        this.move(l+1);return;
      }
    }
    this.n++;
    if(late){
      this.stable=0;this.missed++;
      if(l===last)this.bottomSlow=true;
      const i=this.head;
      this.times[i]=this.age;this.index[i]=this.n;this.head=(i+1)%F.misses;
      // 只存最近几次漏拍，半秒跨过任意计时边界也不会漏掉。
      if(l<last && this.missed>=F.misses && this.age-this.times[this.head]<=F.window+1e-8){
        // 从第一次漏拍到第三次量比例，前面可能有很长一段顺畅路程。
        if(!this.drops)this.base=(F.misses-1)/(this.n-this.index[this.head]);
        this.drops++;this.move(l+1);return;
      }
    }else{
      this.stable+=dt;
      if(this.stable+1e-8>=F.climb){this.drops=0;this.bottomSlow=false;}
      if(l && this.stable+1e-8>=this.wait[l-1]){this.move(l-1,true);return;}
    }
    // 同一串连续降幅才值得比较。每次降完重新取样，不能把上一级的慢帧算进来。
    // 比例也算到一次漏拍为止，免得同样是隔帧漏，窗口正好多出一帧快的就误判为有改善。
    if(late && this.drops>=F.drops && this.observed+1e-8>=F.compare){
      if(this.missed/this.n>=this.base){
        this.move(0);this.cause='other';this.cool=F.rest;
      }else this.drops=0;
    }
  }
}

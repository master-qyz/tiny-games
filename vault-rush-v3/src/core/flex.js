// 手选档在转场内改视口。dt 是这次提交到下次回调的秒数，cpu 是这次提交连同更新的毫秒数。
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
    // 旧记录只有比例，没有降档收益。哪怕安装包没换版本也从满幅重新量。
    this.key=key;this.kind=kind;this.save=save;this.known=entry?.revision===F.revision && F.steps.includes(entry.s);
    const level=this.known?F.steps.indexOf(entry.s):0;
    this.block=this.known && entry.block || 0;
    if(this.block)this.cause='other';
    const next=entry?.next;
    if(this.known && Number.isInteger(next?.to) && next.to>level && next.to<F.steps.length && next.rate>0 && next.span>0)this.check={...next,from:level};
    this.ready=!!(this.known && !this.check && entry.clear && level);
    this.clear=this.ready;
    this.move(this.check?this.check.to:level);
  }
  // 冷启动只相信同一镜头的成对计时。切小后还赶不上一拍、或回到原尺寸也一样快，都不采信。
  async start(draw,hz) {
    if(!this.key || this.known && !this.ready)return;
    const level=this.level,up=this.ready;this.ready=false;
    const sample=async worst=>{
      let t=worst?0:Infinity;
      for(let i=0;i<F.samples;i++){
        const ms=await draw();if(!(ms>0))return NaN;
        t=worst?Math.max(t,ms):Math.min(t,ms);
      }
      return t*hz/1000;
    };
    if(up){
      this.move(level-1,true);
      if(!(await sample(true)<=F.lift))this.move(level);
      return;
    }
    const before=await sample(false);if(!(before>=F.cold))return;
    const to=fit(Math.sqrt(F.budget/before)),s=F.steps[to];
    this.move(to);
    const after=await sample(true);
    this.move(level);
    const ref=Math.min(before,await sample(false));
    if(ref>=F.cold && after<=1 && after<=ref*(1-F.saving*(1-s*s)))this.move(to);
  }
  remember(clear,next=null,level=this.level) {
    this.clear=clear;
    if(!this.save || this.saved===clear && !next && this.stored===level && this.stopped===this.block)return;
    this.saved=clear;this.stored=level;this.stopped=this.block;
    const key=this.key,levels=key===prefs.flex?.key ? prefs.flex.levels : null,prev=levels?.[this.kind],s=F.steps[level];
    if(prev?.revision===F.revision && prev.s===s && prev.clear===clear && prev.block===this.block && !prev.next && !next)return;
    setPref('flex',{key,levels:{...levels,[this.kind]:{revision:F.revision,s,clear,block:this.block,next}}});
  }
  resume() {
    if(!this.key)return this.reset();
    this.move(this.level,this.probing);
  }
  reset() {
    this.key=this.check=this.pending=null;this.save=this.ready=this.clear=false;this.block=0;
    this.wait.fill(F.climb);this.cause='';this.cool=0;this.bottomSlow=false;
    this.move(0);
  }
  move(level,up=false) {
    this.saved=null;this.level=level;this.s=F.steps[level];this.probing=up;
    this.age=this.observed=this.stable=this.n=this.missed=this.head=this.run=this.runN=this.runLost=0;
    if(up || !level)this.drops=0;
  }
  // 演算器可立即切镜；主循环只记下一次入场要试哪格，画到一半绝不改视口。
  plan(to,rate,span,cut) {
    const from=this.level,next={to,rate,span};
    if(cut){this.check={from,...next};this.move(to);}
    else {this.pending=to;this.remember(false,next);}
  }
  play(dt,cpu,hz,cut) {
    if(dt>F.stall || cpu>=F.busy){this.bottomSlow=false;this.stable=this.run=this.runLost=this.runN=0;return;}
    const beats=dt*hz,late=beats>F.late,lost=late?Math.max(1,Math.round(beats)-1):0;
    if(late){this.runN++;this.runLost+=lost;}else this.runLost=this.runN=0;
    this.stable=late?0:this.stable+dt;this.run=late?this.run+dt:0;
    this.bottomSlow=this.run>=F.burst;
    if(this.pending!=null)return;
    if(this.probing && cut && late){this.move(this.level+1);this.remember(false);return;}
    this.observed+=dt;this.n++;
    this.missed+=lost;
    const rate=this.missed/this.n,check=this.check;
    if(check){
      if(this.observed+1e-8<check.span)return;
      this.check=null;
      if(rate>check.rate*F.gain){
        this.block=check.rate;this.cause='other';
        if(cut)this.move(check.from);else this.pending=check.from;
        this.remember(false,null,check.from);return;
      }
      this.block=0;this.cause='';this.remember(false);
      this.observed=this.missed=this.n=0;return;
    }
    if(this.probing && this.observed+1e-8>=F.learn){
      this.probing=false;
      if(rate>=F.share){this.pending=this.level+1;this.remember(false,null,this.pending);return;}
    }
    if(this.stable>=F.learn || this.observed+1e-8>=F.learn && rate<=F.occasional){
      this.probing=false;this.remember(this.level>0 && this.stable>=F.clear);
    }else if(late && this.clear)this.remember(false);
    // 急剧过载时可在一次转场试到八成。七成五另需在八成持续漏拍，不能靠推算直接落底。
    if(this.level===floor && this.run>F.persistent+1e-8 && !this.block){
      this.plan(floor+1,this.runLost/this.runN,this.run,cut);return;
    }
    if(this.level<floor && !this.block && this.run>=F.burst && (cut || this.run>=F.learn)){
      this.plan(floor,this.runLost/this.runN,this.run,cut);return;
    }
    if(this.observed+1e-8<F.learn)return;
    const threshold=this.block?Math.max(F.heat,this.block*F.worse):F.share;
    if(this.level<floor && rate>=threshold)this.plan(rate>=F.severe?floor:this.level+1,rate,F.learn,cut);
    this.observed=this.n=this.missed=0;
  }
  step(dt,cpu,hz,cut=true) {
    if(this.key && dt>0)return this.play(dt,cpu,hz,cut);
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

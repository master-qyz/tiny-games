// 手选档只改下一帧的视口。dt 是这次提交到下次回调的秒数，cpu 是这次提交连同更新的毫秒数。
import { FLEX as F } from '../data/tune/quality.js';

export class Flex {
  constructor() {
    this.wait=new Float64Array(F.steps.length);
    this.times=new Float64Array(F.misses);this.index=new Float64Array(F.misses);
    this.reset();
  }
  reset() {
    this.wait.fill(F.climb);this.cause='';this.cool=0;this.bottomSlow=false;
    this.move(0);
  }
  move(level,up=false) {
    this.level=level;this.s=F.steps[level];this.probing=up;
    this.age=this.observed=this.stable=this.n=this.missed=this.head=0;
    if(up || !level)this.drops=0;
  }
  step(dt,cpu,hz) {
    if(!(dt>0))return;
    this.age+=dt;
    if(dt>F.stall)return;
    if(this.cool>0){
      this.cool-=dt;if(this.cool<=1e-8)this.reset();
      return;
    }
    if(cpu>=F.busy)return;
    this.observed+=dt;
    const late=dt*hz>F.late,l=this.level,last=F.steps.length-1;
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

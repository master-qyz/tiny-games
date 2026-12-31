// 假屏幕只管像素大小和提交时钟，档位、缩放、回退都走引擎。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/core/engine.js';
import { QUALITY, PACE } from '../src/data/tune/quality.js';
import { prefs } from '../src/core/prefs.js';

globalThis.document ??= {hidden:false};
function screen(touch=true,w=834,h=1194,dpr=2) {
  globalThis.matchMedia = ()=>({matches:touch}); globalThis.devicePixelRatio=dpr;
  const e=Object.create(Engine.prototype), canvas={parentElement:{clientWidth:w,clientHeight:h}};
  const renderer={shadowMap:{},setOpaqueSort(){},setRenderTarget(){},resetState(){},setPixelRatio(n){this.pr=n;},setSize(x,y){canvas.width=Math.floor(x*this.pr);canvas.height=Math.floor(y*this.pr);}};
  Object.assign(e,{canvas,renderer,_fps:{},pad:{release(){},keys:[]},safety:{off:false,stop(){this.off=true;}},post:{setup(c){this.cfg=c;},size(){}},onQuality:new Set(),onResize:new Set(),w:1});
  return e;
}
test('触屏手动三档固定，360 帧低速不降档，原生上限与小屏不超采样',()=>{
  const e=screen(); prefs.sharp=.75;
  try {
    for(const [q,mp,map,aa] of [['mid',1.6,512,0],['high',2.8,1024,4],['ultra',3.983184,2048,4]]){
      e.setQuality(q,true);e.rest('heist');const size=e.pw*e.ph;
      assert.ok(e.fastPath && e.mobile && !e.touchAuto && !e.auto);
      assert.equal(e.shadowMapSize,map);assert.equal(e.cfg.msaa,aa);assert.ok(Math.abs(size/1e6-mp)<.004);
      for(let i=0;i<360;i++)e._adapt(.04,10);
      assert.deepEqual([e.quality,e.scale,e.pw*e.ph,e.limit],[q,1,size,60]);
    }
    e.setQuality('low');assert.equal(e.fastPath,false);assert.equal(e.cfg,QUALITY.low);
    const big=screen(true,1366,1024,3);big.setQuality('ultra');assert.ok(big.pw*big.ph<=4.5e6 && big.pw*big.ph>4.49e6);
    const small=screen(true,380,720,2);small.setQuality('high');assert.deepEqual([small.pw,small.ph],[760,1440]);
  } finally {prefs.sharp=1;}
});
test('四个电脑档还按原表，自动档仍使用整张触屏表',()=>{
  for(const q in QUALITY){
    const e=screen(false);e.setQuality(q);assert.equal(e.fastPath,false);assert.equal(e.cfg,QUALITY[q]);
    const pr=Math.min(2,QUALITY[q].pr,Math.sqrt(QUALITY[q].mp[1]*1e6/(834*1194)));
    assert.deepEqual([e.pw,e.ph],[Math.floor(pr*834),Math.floor(pr*1194)]);
  }
  const e=screen();e.setQuality('auto');
  for(let i=0;i<PACE.touch.length;i++){e._level(i);assert.equal(e.level,i);assert.equal(e.scale,PACE.touch[i]);assert.ok(e.fastPath);}
});
test('本次回退立即恢复手选档全部参数，换档也继续用标准画法',()=>{
  for(const q of ['mid','high','ultra']){
    const e=screen();e.setQuality(q);e._fallback('gl');
    assert.equal(e.quality,q);assert.equal(e.fastPath,false);assert.equal(e.cfg,QUALITY[q]);
    assert.equal(e.post.cfg,QUALITY[q]);assert.equal(e.shadowMapSize,QUALITY[q].map);
    e.setQuality('high');assert.equal(e.fastPath,false);assert.equal(e.post.cfg,QUALITY.high);
  }
});
test('满五秒才问，45 帧、暂停、换档和自动档不计，一次开机只问一次',()=>{
  const e=screen();let n=0;
  const feed=(fps,k,play=true)=>{for(let i=0;i<k;i++)if(e.watchFrames(1/fps,play))n++;};
  e.setQuality('auto');feed(30,300);
  e.setQuality('mid');feed(45,450);feed(30,120);feed(60,60);
  feed(30,120);feed(30,210,false);assert.equal(e.fps,30);
  feed(30,120);e.setQuality('ultra');feed(44,219);assert.equal(n,0);
  feed(44,1);assert.equal(n,1);assert.equal(e.quality,'ultra');assert.equal(e.auto,false);
  e.rest('escape');e.setQuality('high');feed(25,300);assert.equal(n,1);
});

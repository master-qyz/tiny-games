import test from 'node:test';
import assert from 'node:assert/strict';
import {launch} from './sim/page.mjs';
const g=await launch({params:'debug&fresh&noloop&norender&nobatch&q=low'}), V=__vr, I=V.input;
const {prepare,poses}=await __imp('/tools/kit/hands.js'), {BTN}=await __imp('/src/data/kit.js');
test.after(async()=>{ await g.close(); assert.deepEqual(g.errors,[]); });
const show=n=>!I.tb[n].classList.contains('off');
for(const id of poses) test('床边动作 · '+id,async()=>{
  const {S,T,P,B,A,key,stock}=await prepare(id);
  try {
    assert.equal(B.st,'down'); assert.equal(I.tb[key]._t,BTN.trampOff);
    if(['pallet','piano','cart'].includes(id)) { // 弹不动的不抢动作键，推上床那一下说清为什么
      assert.equal(S.interact.cur?.kind,'letgo'); assert.ok(T.said.some(s=>(id==='cart'?/镇店货/:/太重/).test(s)),T.said.join());
      T.tap(key); assert.equal(B.st,'pack'); return;
    }
    assert.equal(S.interact.cur?.kind,'tramp'); assert.equal(I.tb.action._t,id==='jump'?BTN.trampJump:id==='far'?'动作':BTN.trampSend);
    if(id==='bag') assert.ok(!P.room('cash') && P.bag.length);
    if(id==='stack') assert.equal(stock.length,6);
    const was=P.held, n=T.said.length;
    T.tap('action');
    if(id==='far') {
      assert.equal(P.held,was); assert.equal(S.run.cargo.length,0); assert.ok(T.said.length>n);
      assert.match(T.said.at(-1),/离车太远，再近 \d+ 米/);
      assert.ok(S.hud.e.tip.textContent.includes(S.interact.cur.sub) && S.interact.cur.sub);
      assert.ok(B.mark.root.visible && B.mark.root.children[1].visible);
      T.tap(key); assert.equal(B.st,'pack'); assert.equal(P.held,was); return;
    }
    if(id==='jump') {
      T.sec(.25); assert.ok(P.pos.y>1); T.sec(.7); assert.ok(!P.busy && S.van.inZone(P.pos.x,P.pos.z)); return;
    }
    assert.ok(stock.length); assert.equal(P.bag.length,0);
    if(id==='tray') { assert.ok(A.held && A.list.length===0); assert.ok(S.api.kit.next.trayBed && S.api.kit.slowClock); }
    else assert.equal(P.held,null);
    if(id==='atm' || id==='safe') assert.ok(S.api.kit.next.jackBed && S.api.kit.slowClock);
    if(id==='sack') assert.ok(!S.api.kit.slowClock);
    if(id==='stack') T.tap(key);
    T.sec(7);
    assert.equal(B.n.on,stock.length); assert.equal(B.n.in,stock.length);
    for(const item of stock) { assert.equal(S.run.cargo.filter(c=>c.item===item).length,1); assert.ok(!S.items.loose.some(q=>q.it===item)); }
  } finally { T.undo(); I.bot=null; }
});
test('键鼠、手柄和触屏逐键验证，换顺序后提示与按键一致',async()=>{
  const {S,T,B,A}=await prepare('three'), W=T.plug('kit/wok'), log=[];
  S.bus.on('tool',id=>log.push(id)); const orig=I.pad.poll;
  const key=code=>{for(const type of ['keydown','keyup']) {document.body.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));g.step(3);}};
  try {
    I.bot=null; g.step(3);
    assert.deepEqual(['tool','tool2','tool3','throw','action','flash'].map(show),Array(6).fill(true));
    key('KeyC'); assert.equal(B.st,'pack'); key('KeyQ'); assert.ok(!A.held); key('KeyR'); assert.equal(W.st,'place'); g.step(40);
    assert.deepEqual(log,['tramp','tray','wok']);
    const pad={on:true,now:new Uint8Array(16),hit:()=>false}; I.pad.poll=()=>pad; g.step(2);
    for(const i of [3,5,8]) { pad.now[i]=1; g.step(3); assert.equal(I.run,false); pad.now[i]=0; g.step(3); }
    assert.deepEqual(log.slice(3),['tray','wok','tramp']); I.pad.poll=orig; g.step(40); I.use('touch');
    for(const k of ['tool3','tool','tool2']) for(const type of ['pointerdown','pointerup']) { I.tb[k].dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:1})); g.step(2); }
    assert.deepEqual(log.slice(6),['tramp','tray','wok']);
  } finally { T.undo(); I.pad.poll=orig; I.bot=null; }
  delete V.state.d.seen['kit.tramp'];
  const r=await prepare('guide',{kit:'tramp'}); assert.ok(!show('tool2') && !show('tool3')); assert.ok(r.B.teach.told); r.T.undo(); I.bot=null;
});
test('面板满格先问，同类一键换。借来的锁定，不拿小格抵',async()=>{
  const {show}=await __imp('/tools/pages/kit.js'), close=await show('kit',{items:['wok','tray','tramp','skates']});
  try {
    const {it,save}=__kitPage, pick=id=>it.el.querySelector('[data-item="'+id+'"]').click(), items=()=>save.kit.sets[0].items;
    assert.match(it.el.querySelector('.load-slots').textContent,/大家伙 2\/2.*小零件 2\/2/);
    pick('hammer'); assert.deepEqual(items(),['wok','tray','tramp','skates']);
    it.el.querySelector('.kp-swap button').click(); assert.deepEqual(items(),['hammer','tray','tramp','skates']);
    save.street.loan='wok'; it.refresh(); pick('vacuum'); it.el.querySelector('.kp-swap button').click();
    assert.deepEqual(items(),['hammer','tray','vacuum','skates']); pick('cape');
    assert.equal(it.el.querySelectorAll('.kp-swap button:not(.cancel)').length,1);
    it.el.querySelector('.kp-swap button').click(); assert.deepEqual(items(),['cape','tray','vacuum','skates']);
  } finally { close(); }
});
test('朝车尾推方向，越过矮柜，遇高墙在墙前落地',async()=>{
  const {T,S,P}=await prepare('jump');
  try {
    const {x,z}=P.pos, wall=S.grid.solidBox(x-1,z-2.8,x+1,z-1.7,{h:1.2});
    for(const high of [false,true]) {
      wall.h=high?4:1.2; T.at(x,z); T.sec(.2);
      assert.equal(S.interact.cur?.kind,'tramp');
      T.step({action:true,move:{x:0,y:1}}); T.sec(.3); assert.ok(P.pos.y>1.5);
      T.sec(.7); assert.ok(!P.busy && S.grid.free(P.pos.x,P.pos.z,P.r));
      assert.ok(high ? P.pos.z>wall.z1 : P.pos.z<wall.z0);
    }
  } finally { T.undo(); I.bot=null; }
});
test('背着货再抱钱袋，先弹钱袋，再弹背包，车满拒收不丢货',async()=>{
  const {T,S,P,stock,B}=await prepare('sack');
  try {
    T.bag('cash',2); const bag=[...P.bag]; T.tap('action'); assert.deepEqual(P.bag,bag); T.sec(1.6);
    assert.equal(S.run.cargo[0].item,stock[0]); S.van.maxPieces=1;
    T.tap('action'); T.sec(2);
    assert.equal(B.n.in,1);
    for(const it of bag) assert.equal(+P.bag.includes(it)+S.items.loose.filter(q=>q.it===it).length,1);
  } finally { T.undo(); I.bot=null; }
});
test('第三格换成大铁锤也能蓄力，放开原键才砸',async()=>{
  const {T,S}=await prepare('guide',{kit:'tramp,whistle,hammer'});
  try {
    const H=T.plug('kit/hammer'); assert.equal(S.run.kit.tool3,'hammer');
    T.sec(.5,{tool3:true}); assert.ok(H.raising && H.up>0); assert.equal(H.key,'tool3');
    T.sec(.6); assert.equal(H.n.swings,1);
  } finally { T.undo(); I.bot=null; }
});
test('吞金港按左肩加视图看舱单，先松左肩也不误放第三件',async()=>{
  const {T,B}=await prepare('guide',{place:'port',ch:8,kit:'hammer,whistle,tramp'}), poll=I.pad.poll, hit=I.pad.hit;
  try {
    const M=T.plug('place/port'), pad={on:true,now:I.pad.now,hit:i=>i===8 && !!pad.press}; I.pad.hit=pad.hit;
    I.bot=null; I.pad.poll=()=>pad; I.use('pad'); g.step(4);
    assert.ok(I.sheetChord); const open=M.sheet.open;
    pad.now[4]=1; g.step(); pad.now[8]=1; pad.press=true; g.step(); pad.press=false;
    pad.now[4]=0; g.step(2); pad.now[8]=0; g.step(2);
    assert.equal(M.sheet.open,!open); assert.equal(B.st,'pack');
    pad.now[8]=1; pad.press=true; g.step(); assert.equal(B.st,'place'); assert.equal(M.sheet.open,!open);
  } finally { T.undo(); I.pad.poll=poll; I.pad.hit=hit; I.pad.now.fill(0); I.bot=null; }
});

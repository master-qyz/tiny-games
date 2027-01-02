// 乱按时撞到的问题，单独固定站位和按法。真局回放见 fumble.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import {launch} from '../sim/page.mjs';
const g=await launch({params:'debug&fresh&noloop&norender&nobatch&q=low'}), {Hand}=await __imp('/tools/bots/kit.js'), {KIT}=await __imp('/src/data/tune.js');
test.after(async()=>{ await g.close(); assert.deepEqual(g.errors,[]); });
function run(id,name,fn,place='savings') {
  test(id+' · '+name,async()=>{
    const V=__vr; V.ui.instant=true;
    await V.debug.start({ch:6,seed:5,place,gear:{backpack:1},kit:{items:[id],lv:{[id]:2}}});
    const S=V.cur, T=new Hand(), v=S.van.at;
    try { T.begin(); T.at(v.x,v.rear+5.4); fn(S,T,T.plug('kit/'+id),v,S.interact); }
    finally { T.undo(); V.input.bot=null; }
  });
}
run('horn','放下后走远，动作键不喊喇叭',(S,T,M,v)=>{
  M.plant(); T.at(v.x,v.rear+3.7); T.sack(1); assert.equal(S.interact.cur,null); const n=T.said.length; T.tap('action');
  assert.doesNotMatch(T.said.slice(n).join(),/喇叭/);
},'central');
run('horn','边走边按住去扫货，不在路上落喇叭',(S,T,M,v)=>{
  T.at(v.x,v.rear+3.7); assert.ok(M.free()); T.sec(.7,{move:{x:.1,y:0},action:true}); assert.equal(M.uses,0);
},'central');
run('tray','端盘点门能架钻头',(S,T,M,v,X)=>{
  const t=X.list.find(t=>t.kind==='door' && !t.gone); assert.ok(t && M.held);
  const d=t.door; T.at(d.x-d.nx,d.z-d.nz); const n=S.run.drills; assert.equal(X._ask(t),1); T.tap('action'); assert.equal(S.run.drills,n-1);
});
run('tray','卸完不报负格数，接不下说清格数',(S,T,M)=>{
  assert.equal(M._no(KIT.tray.full),''); M._park(); M.counter.slots=M.counter.cap-1; T.sack(2); M.tool(); assert.match(T.said.at(-1),/剩 1 格/); assert.equal(S.player.held.kind,'sack');
});
for(const id of ['tray','wok','tramp']) run(id,'远处按收回有方向，收好就撤',(S,T,M,v)=>{
  T.tap('tool'); T.sec(.8); const q=id==='tray'?M.at:M, {x,z}=q;
  T.at(v.x+9,v.rear+11); T.tap('tool'); T.sec(.1); assert.equal(S.hud.guide?.ic,id); assert.ok(S.hud.e.goal.classList.contains('find'),'距离要有深色衬底');
  T.at(x,z-1); T.tap('tool'); T.sec(.2); assert.ok(!S.hud.guide); assert.ok(!S.hud.e.goal.classList.contains('find')); assert.ok(M.held || M.st==='pack');
});
run('hammer','抱袋拒绝、空地贴空不算用过',(S,T,M)=>{
  T.sack(1); assert.equal(M.tool('tool'),false); S.player.held=null; M.last=S.t; assert.equal(M.tool('tool'),false);
});
run('cape','引不到的保安不花抱货那一次',(S,T,M)=>{
  const p=S.player.pos; T.sack(1); T.guard(p.x+KIT.cape.r+1,p.z); S.grid.los=()=>true;
  assert.equal(M.tool(),false); assert.equal(M.used,0);
});
run('steth','离门后停止听，动作键不挂住',(S,T,M,v,X)=>{
  const d=S.areas.rooms.filter(r=>r.lid && !S.api.rooms.isOpen(r.id)).flatMap(r=>r.doors).find(d=>d.state==='locked');
  S.player.pos.set(d.x-d.nx,0,d.z-d.nz); const q=M.hold(null); assert.ok(q);
  X.spec={t:null,q,held:.4,prog:.1}; S.player.pos.set(v.x,0,v.rear+5);
  assert.equal(X._plug(.1,{down:true}),false); assert.equal(X.spec,null);
},'central');
run('roadster','装不下金像不许取钩，提示换车',(S,T,M,v,X)=>{
  const a=X.list.find(t=>t.kind==='statue'), h=X.list.find(t=>t.kind==='hook'); assert.ok(a && h && S.run.stats.noBig); assert.equal(X._ask(a),2);
  assert.match(a.sub,/换|面包车/); assert.equal(X._ask(h),0);
},'museum');
run('tramp','同一句隔三秒再说，同一帧不叠字',(S,T)=>{
  const n=T.said.length; S.floatP('甲','info'); S.floatP('乙','info'); S.t+=.4; S.floatP('甲','info'); S.t+=3; S.floatP('甲','info');
  assert.deepEqual(T.said.slice(n),['甲','甲']);
});
run('steth','门没动作目标也要显示听诊键',(S,T,M,v,X)=>{
  const d=S.areas.rooms.filter(r=>r.lid && !S.api.rooms.isOpen(r.id)).flatMap(r=>r.doors).find(d=>d.state==='locked');
  S.player.pos.set(d.x-d.nx,0,d.z-d.nz); X.cur=null; X.offer=M.hold(null); assert.ok(X.offer); S.hud._tip(.2);
  assert.equal(S.input.tb.action._t,X.offer.touch);
},'central');
run('tray','提示放盘后同一只柜能开，按对键才松手',(S,T,M,v,X)=>{
  const a=X.list.find(t=>t.kind==='box' && !t.gone); assert.ok(a && M.held);
  assert.equal(X._ask(a),2); assert.match(a.verb,/放下茶盘/); T.tap('tool'); assert.equal(X._ask(a),1);
  a.down(a); assert.equal(S.crack.lock?.b===a.b,true); S.cancelBusy();
});
run('horn','离开老远，喇叭下班指一次路',(S,T,M,v)=>{
  M.plant(); T.at(v.x+10,v.rear+13); M.end=S.t; M.update(.1);
  assert.equal(S.hud.guide?.ic,'horn'); M.stop(); T.sec(.2); assert.ok(!S.hud.guide);
});
run('whistle','锁门和伙计忙都告诉人怎么做',(S,T,M)=>{
  for(const [k,re] of [['shut',/先开锁|先开门/],['away',/等/]]) {
    M.what=()=>k; S.t+=4; M.tool(); assert.match(T.said.at(-1),re);
  }
});
run('wok','手里占着的灰字不挡下锅',(S,T,M,v,X)=>{
  T.sack(1); T.tap('tool'); T.sec(.6); assert.equal(M.st,'down');
  const q=X.add({kind:'nook',x:S.player.pos.x,z:S.player.pos.z,ready:t=>S.player.held?X.busy(t,0):0});
  X.cur=q; T.tap('action'); T.sec(.6); assert.equal(M.n.pots,1);
});
run('horn','按下掏洞的这一帧刚好走出范围，不改放喇叭',(S,T,M,v,X)=>{
  T.at(v.x,v.rear+3.7); const q=X.add({kind:'nook',mode:'tap',x:v.x,z:v.rear+3.7,ready:t=>1,touch:'掏洞',verb:'掏老鼠洞'});
  T.step(); assert.equal(X.cur===q,true); q.gone=true;
  T.sec(.7,{action:true}); assert.equal(M.uses,0);
},'central');
for (const id of ['wok','tramp']) run(id,'扫满背包，灰货架让出送货键',(S,T,M,v,X)=>{
  while(S.player.room('cash')) T.bag('cash',1);
  T.tap('tool'); T.sec(.7); assert.equal(M.st,'down');
  const a=X.list.find(t=>t.sh?.type==='cash' && !t.gone && t.sh.n); assert.ok(a); assert.equal(X._ask(a),2);
  const q=X.add({...a,x:S.player.pos.x,z:S.player.pos.z,near:()=>0}); X.cur=q;
  T.tap('action'); T.sec(.7); assert.equal(S.player.bag.length,0);
});
run('cape','举布时保安走远了，次数和冷却都退回',(S,T,M)=>{
  T.sack(1); const p=S.player.pos, g=T.guard(p.x+2,p.z); S.grid.los=()=>true; assert.equal(M.tool(),true);
  g.x=p.x+KIT.cape.r+2; M.update(KIT.cape.wind); assert.equal(M.used,0); assert.equal(M.cd,0); assert.ok(!S.player.busy); assert.match(T.said.at(-1),/靠近|走近/);
});

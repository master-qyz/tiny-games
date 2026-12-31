// 八派逐个带上拖斗，一边撒钱开氮气，一边用五件快递。走真的路上插件和输入分发。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { roadlab } from './bots/roadlab.mjs';
const lab=await roadlab(fileURLToPath(new URL('..',import.meta.url))), base={bank:1,wins:2,up:{},skill:'normal',seed:322,items:false};
for (const k of ['net','breath','through','ole','chaos','ghost','united','few']) test('快递、拖斗和 '+k, async()=>{
  const set={mods:{escape:['road/trailer','road/'+k]}}, items=['banana','pepper','goose','magnet','spring'];
  await lab.trip({...base,set,wrap({cur:E}){
    assert.ok(E.van.tail>0 && E.mods.list.some(m=>m.id==='road/'+k)); const A=E.api.parcel;
    for (let i=0;i<450;i++) {
      if (i===95) E.police.add('suv',{ s:E.van.s-12, x:E.van.x, v:25 });
      const at=i-100, tool=at>=0 && at%60===0 && at/60<items.length;
      if(tool) A.take(items[at/60]); E.input.btn('tool').pressed=tool; E.input.btn('action').pressed=i===177; E.input.btn('throw').down=i>222 && i<244;
      E.update(1/30,1/30);
    }
    assert.equal(A.bag.length,0); assert.ok(A.charge && A.shake && A.next && A.gooseS && E.van.airT>0 && E.count.throws && E.used);
    assert.ok(Number.isFinite(E.van.s+E.van.x+E.run.lost)); E.game.res = E.run;
  }});
  globalThis.__vr.cur.exit();
});
test('特殊路线、空车和连环劫不装箱子', async()=>{
  const {install}=await import('../src/escape/modlist.js');
  for(const plan of [{act:1},{act:2},{act:3},{mini:'mini1'},{mini:'mini2'},{mini:'mini3'},{chainN:2},{bare:true}]) {
    const E={bare:plan.bare,run:{plan,chainN:plan.chainN,mods:{escape:[]}}}; install(E,true);
    assert.equal(E.api.parcel,undefined); assert.equal(E.mods.has('tool'),false); E.mods.dispose();
  }
});

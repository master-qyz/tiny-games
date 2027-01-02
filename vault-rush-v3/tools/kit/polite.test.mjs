import test from 'node:test';
import assert from 'node:assert/strict';
import {launch} from '../sim/page.mjs';
const g=await launch({params:'debug&fresh&noloop&norender&nobatch&q=low'}), {polite}=await __imp('/tools/kit/polite.js'), {prepare}=await __imp('/tools/kit/hands.js');
test.after(async()=>{ await g.close(); assert.deepEqual(g.errors,[]); });
for(const id of ['tramp','wok','horn','tray','jack','trailer','twin']) for(const place of id==='twin'?['reserve']:['savings','jewel']) test(`${id} 摆在脚边，动作键还归货架、柜子和门 · ${place}`,async()=>{
  const r=await polite(place,id); console.log(JSON.stringify(r)); assert.deepEqual(r.shy,[]); if(id==="wok" || id==="tramp") assert.ok(r.face>=5); if(place==='savings') assert.ok(r.doors>0); assert.ok(r.n>=20 && r.live>0,JSON.stringify(r)); assert.ok(r.kinds.length>=5,r.kinds.join()); assert.ok(r.kinds.includes('rack') || r.kinds.includes('till') || r.kinds.includes('gold'),r.kinds.join()); assert.deepEqual(r.bad,[]);
});
test('铺了床走远再按动作键，不再说床的事；身边什么都没有就不出声',async()=>{
  const {S,T,B,P}=await prepare('guide',{kit:'tramp'}); T.tap('tool'); T.sec(.7); assert.equal(B.st,'down');
  let at=null; for(let z=S.van.at.rear+2;z<30 && !at;z+=.5) for(let x=-14;x<14 && !at;x+=.5) if(S.grid.free(x,z,1) && Math.hypot(x-B.x,z-B.z)>4 && !S.interact.list.some(t=>!t.gone && !t.near && Math.hypot(t.x-x,t.z-z)<t.r+1.5)) at={x,z};
  T.at(at.x,at.z); T.sec(.2); const n=T.said.length; T.tap('action'); assert.deepEqual(T.said.slice(n),[]);
  T.sack(1); const m=T.said.length; T.tap('action'); assert.ok(!T.said.slice(m).some(s=>/床/.test(s)),T.said.slice(m).join()); T.undo(); __vr.input.bot=null;
});

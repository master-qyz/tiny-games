// 真机位连拍。每回开到同一段直路，摆好追兵、试用品和路障，按键后照常逐帧开。
import { launch } from './drive.mjs';
import { enter } from './bot-escape.mjs';
import assert from 'node:assert/strict';
const g = await launch({ params:'debug&fresh&q=high&noloop', w:1280, h:800, pad:'xbox', touch:true }), p = g.page;
const cases = { box:[0,.42,.66], banana:[0,.13,.31,.68], pepper:[0,.16,.42,.86], goose:[0,.14,.32,.59], spring:[0,.17,.83,1.79], magnet:[0,.29,.62,1.1] };
try {
  for (const [id, times] of Object.entries(cases)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    await p.evaluate(enter, { place:'corner', seed:38, gear:'bare' });
    const dev = id === 'banana' || id === 'box' ? 'touch' : id === 'magnet' ? 'pad' : 'kbm';
    await p.evaluate(({id,dev}) => {
      const V = __vr, E = V.cur, v = E.van, A = E.api.parcel; V.input.bot = null; V.input.use(dev); if(id!=='box') A.take(id); V.fast(3.2); V.input.use(dev);
      const spring = id === 'spring'; v.x = 0; v.vx = 0; V.fast(.35); v.v = 25;
      const cop = (s,x) => E.police.add('car', {s:v.s+s,x,v:v.v,side:Math.sign(x)||1,t:0});
      if (id === 'box') { A.boxes[0].s = v.s + 17; A.boxes[0].x = 3.1; }
      else {
        if (spring) {
          E.obs.spawn({kind:'spikes',s:v.s+11,x:-2.2}); E.obs.spawn({kind:'barricade',s:v.s+20,x:-1.8}); E.obs.spawn({kind:'barrel',s:v.s+43,x:-2.8}); cop(2,4.2).mode='flank'; cop(-4,-3.1);
        } else { cop(-10,id === 'banana' ? 0 : -2.2); cop(-13,3.1); }
        if (id === 'magnet') { E.loseCargo(.24); E.obs.spawn({kind:'repair',s:v.s+32,x:5}); }
      }
      V.step(1/60); V.step(1/60);
      globalThis.__startT = E.t;
      // 只记新道具的实例，不把原有整条街算在这几件头上。
      for (const [key,pool] of E.dyn.map) if (/^r_/.test(key)) for (const m of [...pool.meshes,...(pool.cull.mirror||[])]) {
        const before = m.onBeforeRender; m.onBeforeRender = function(...a) { before.apply(this,a); if (this.count) { __cost.calls++; __cost.tris += this.count * (this.geometry.index || this.geometry.attributes.position).count / 3; } };
      }
      globalThis.__cost = {calls:0,tris:0};
    },{id,dev});
    await p.waitForTimeout(850); // 等转场幕拉开
    for (let i = 0; i < times.length; i++) {
      if (i === 1 && id === 'box') await p.evaluate(()=>{ __vr.input.bot = { move:{x:1,y:0} }; });
      if (i === 1 && id !== 'box') {
        if (dev === 'pad') await g.tapPad('Y',1);
        else if (dev === 'touch') { const btn = p.locator('.t-tool'); await btn.tap(); await g.step(2); }
        else { await p.keyboard.down('q'); await g.step(1); await p.keyboard.up('q'); await g.step(1); }
        assert.equal(await p.evaluate(()=>__vr.cur.api.parcel.bag.length),0,dev);
      }
      const info = await p.evaluate(t => {
        const V=__vr, E=V.cur;
        for(let j=0; E.t < __startT+t && j<180; j++) V.step(1/60);
        globalThis.__cost = {calls:0,tris:0};
        return [V.engine.quality,V.input.device,+E.van.h.toFixed(2),E.police.list.map(c=>[+(c.s-E.van.s).toFixed(1),+c.yaw.toFixed(2),+c.v.toFixed(1),c.mode,+c.y.toFixed(2)]), E.api.parcel.bag];
      },times[i]);
      if (id==='box' && i===times.length-1) { await p.evaluate(()=>{ __vr.input.bot = null; }); assert.equal(info.at(-1).length,1); }
      await g.shot(`../shots/${id}-${i}.png`); console.log(id,i,JSON.stringify(info),await p.evaluate(()=>__cost));
    }
  }
  assert.deepEqual(g.errors,[]);
} finally { await g.close(); }

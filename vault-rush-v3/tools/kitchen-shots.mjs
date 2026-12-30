// 同一副牌和起始机位，手动推进到每个动作。照 bot-kit 的办法摆货、摆保安，按键走真交互。
// 例：node tools/kitchen-shots.mjs before corner central take save fall dock
import { openGame } from './bot-heist.mjs';
import assert from 'node:assert/strict';
const [tag, ...rows] = process.argv.slice(2), quality = tag.includes('low') ? 'low' : 'high';
const g = await openGame({ params:'debug&fresh&noloop&norender&q='+quality,w:960,h:600 });
async function setup(id) {
  const { Hand } = await import('/tools/bots/kit.js'), { fresh } = await import('/src/game/fresh.js'), { space } = await import('/src/heist/mods/kit/wok.js');
  const V = __vr, deep = id==='central', pot = ['corner','central','near','cat','kick'].includes(id), item = pot ? 'wok' : 'tray', save = fresh(0);
  save.seen.heist = save.seen['kit.'+item] = 1; save.stat.runs = 1; save.seed = 1;
  await V.debug.start({save, place:deep?'central':id==='near'||id==='take'?'savings':'corner',ch:deep?4:id==='near'||id==='take'?2:1,seed:1,tier:1,gear:'fair',first:false,kit:{items:[item],lv:{[item]:1}}});
  // 关卡已切完，等遮幕收起再截第一张。
  for (const a of V.ui.wipeEl.getAnimations()) a.finish();
  const T = new Hand().begin({time:90}), S = T.S, p = S.player.pos, m = T.plug('kit/'+item), v = S.van.at, yaw = Math.PI/2;
  const log = () => [m.st||m.list.length, m.n.items??m.n.loaded, m.warn||0, m.saved||0, m.n.hit||0, m.fall?.t||0, m.line?.t||0,m.cat?.t||0, m.n.kicks||0, S.hud.e.arrow.hidden, S.hud.e.arrow.textContent, S.cam.d, p.x,p.z].map(a=>typeof a==='number'?+a.toFixed(3):a);
  let tick = 0, marks, key = () => ({});
  if (pot) {
    const room = id==='near'||id==='kick' ? null : S.areas.rooms.find(r=>r.id===(deep?'D':'A'));
    if (room) { S.api.rooms.open(room.id); T.sec(1.5); }
    const x = room ? (room.x0+room.x1)/2 : v.x, z = room ? (room.z0+room.z1)/2 : v.rear+5.5;
    let ok = false;
    for(let i=0;i<90&&!ok;i++) {
      const a = i*2.4, d = Math.sqrt(i)*.35, xx = x+d*Math.sin(a), zz = z+d*Math.cos(a);
      if (!S.grid.free(xx-.55,zz,.5)) continue;
      T.at(xx-.55,zz,yaw); ok = space(S,p.x+1,p.z) && (!room || S.areas.at(p.x+1,p.z)===room);
    }
    if(!ok) throw Error('架锅失败');
    S.cam.home(); T.sec(.65);
    if(id!=='cat') T.tower(14);
    T.tap('tool'); T.sec(.55);
    if(m.st!=='down') throw Error('还没放好锅 '+m.st);
    if(id==='cat') {
      const a = T.guard(m.x, m.z-1.8); a.state = 'recover'; a.stun = 0; S.player.inv = .68;
      key = i=>({action:i<=18}); marks = [17,20,24,30,37,45,55,64];
    } else if(id==='kick') {
      const a = T.guard(m.x,m.z+.7); S.player.inv = 4; a.lure = {who:m,end:S.t+3};
      key = i=>({action:i===19||i===44}); marks = [10,18,22,26,30,39,50,57];
    } else {
      key = i=>({action:i===1}); const dur = .6+.03*Math.hypot(m.x-v.x,m.z-v.rear), land = Math.round(30*dur)+15;
      marks = [4,11,17,23,29,land+2,land+10,land+21];
    }
  } else {
    T.at(v.x,v.rear+1.45); T.sec(.6);
    if(id==='take') {
      const s = S.level.shelves.find(q=>q.type==='cash' && q.n>=25 && !S.areas.under(q.x,q.z));
      if(!s) throw Error('没找到钞架');
      T.at(s.x+Math.sin(s.yaw)*.72,s.z+Math.cos(s.yaw)*.72,s.yaw+Math.PI); S.cam.home();
      marks = [1,5,10,14,19,23,27,34];
    } else {
      T.at(v.x,v.rear+5.6,.5); S.cam.home(); T.sec(.5);
      const goods = ['cash','gold','cash','coin','cash','ledger','gold','cash','painting','gold','cash','diamond'];
      for(let i=0;i<32;i++) S.items.drop(S.take.lay(goods[i%goods.length],{kind:'sack'}),p.x+i*.01,0,p.z,0,0,0,{rest:true,hold:0});
      T.sec(1.8);
      if(id==='dock') {
        T.at(v.x-.85,v.rear+2.5,.6); key = ()=>({move:{x:.25,y:.18}}); marks = [1,5,11,16,21,27,34,41];
      } else {
        m.vx = 9; m.starting = false; m.brace = 0;
        if(id==='save') { key = i=>i>9?{move:{x:1,y:0}}:{}; marks = [1,5,9,11,13,15,19,24]; }
        else {
          const a = T.guard(p.x+2,p.z); a.state='recover'; a.t=0; S.player.inv=4;
          marks = [2,12,20,23,26,29,33,38];
        }
      }
    }
  }
  const R=S.engine.renderer, gl=R.getContext(), px=new Uint8Array(4);
  globalThis.photo = i=>{
    while(tick<marks[i]-1) T.step(key(++tick));
    const start=performance.now(); if(i>=0) T.step(key(++tick)); const sim = performance.now()-start;
    R.info.autoReset=false; R.info.reset(); S.engine.shadowAge=Infinity;
    const b=performance.now(); S.engine.render(S.scene,S.camera,1/30); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    const r={tick,sim:+sim.toFixed(2),ms:+(performance.now()-b).toFixed(2),tri:R.info.render.triangles,calls:R.info.render.calls,state:log()};
    R.info.autoReset=true; return r;
  };
  globalThis.finishRow = ()=>{T.undo(); V.input.bot=null;};
  photo(-1); return log();
}
try {
  for(const id of rows.length ? rows : ['corner','central','take','save','fall','dock','near','cat']) {
    console.log(id,await g.page.evaluate(setup,id));
    for(let i=0;i<8;i++) {
      const out=await g.page.evaluate(i=>photo(i),i);
      console.log(JSON.stringify({id,i,...out}));
      await g.page.screenshot({path:'../shots/'+tag+'-'+id+'-'+i+'.jpg',type:'jpeg',quality:92});
    }
    await g.page.evaluate(()=>finishRow());
  }
  assert.deepEqual(g.errors,[]);
} finally { if(g.errors.length) console.log(g.errors.slice(0,3)); await g.close(); }

// 新手只认兔子刚教的一件事，沿脚印拐弯。再跑一遍不听课的，观察两级救场。
// node tools/bot-first.mjs [种子数] [--v]。逻辑走 sim/page，不开浏览器。
import { launch } from './sim/page.mjs';
import assert from 'node:assert/strict';

export function pupil(seed,wander=false) {
  const V = globalThis.__vr, S = V.cur, C = S.api.coach, dt = 1/30, p = S.player.pos, stages = {}, order = [], errors = [];
  let state = seed, last, reaction, wrong, age = 0, step = 0, path, next, t = 0, spin = 0, half = false, strong = false, max = 0, helpAt = 0, bigAt = 0;
  function rand() { state = (Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; }
  const press = { move:{x:0,y:0}, run:false, action:false, throw:false, flash:false };
  function tick() {
    if (S.phase !== 'play') return false;
    const a = C.flashHint > 0 ? 'flash' : C.stage, b = press, m = b.move; b.action = b.flash = b.throw = b.run = false; m.x = m.y = 0;
    if (a !== last) { order.push([a,+t.toFixed(2)]); age = 0; reaction = 1+rand(); wrong = rand() < .35 ? rand()*.65+.2 : 0; last = a; step = 0; }
    stages[a] = (stages[a] || 0)+dt; t += dt; age += dt;
    if (wander) {
      if (step-- <= 0) { spin = rand()*Math.PI*2; step = 10+rand()*38; }
      m.x = Math.cos(spin); m.y = Math.sin(spin);
      if (C.help > 0 && !half) { half = true; helpAt = t; } if (C.help === 2 && !strong) { strong = true; bigAt = t; } max = Math.max(max,C.idle);
    } else if (age >= reaction) {
      if (['walk','door','gold','return','sack','line','leave','run','unload'].includes(a)) {
        if (C.trail.path !== path) { path = C.trail.path; next = 1; }
        let q = path?.[next];
        while (q && next+1 < path.length && Math.hypot(q.x-p.x,q.z-p.z) < .35) q = path[++next];
        if (q) {
          const x = q.x-p.x, z = q.z-p.z, d = Math.hypot(x,z), speed = Math.min(.58,d*1.3);
          if (age < reaction+wrong) { m.x = -.57; m.y = -.35; }
          else if (d > .1) { m.x = speed*x/d; m.y = -speed*z/d; if (a === 'run' || a === 'unload') b.run = true; }
        }
      } else if (a === 'dodge') m.x = -.65;
      else if (['scoop','stack','drive'].includes(a)) b.action = true;
      else if (a === 'lift') b.action = step++%30 < 4;
      else if (a === 'toss') b.throw = step++%30 < 4;
      else if (a === 'flash') b.flash = step++%30 < 4;
    }
    V.input.bot = b; V.step(dt);
    if (!C.armed && S.time !== S.run.time && !errors.length) errors.push('未装车已走钟');
    if (age > 20 && !wander) { errors.push([a,p.x,p.z,path?.at(-1),S.interact.cur?.kind,S.player.bag.length,S.player.held?.kind,C.goal,S.time]); return false; }
    return t < (wander ? 35 : 205);
  }
  return {tick, get age(){return C.age;}, get stage(){return C.stage;}, result() {
    V.input.bot = null;
    return {seed,stages,order,errors,sec:+t.toFixed(2),time:S.time,phase:S.phase,tall:C.tall,score:!!C.scored,flash:!!C.flashed,armed:C.armed,grabs:S.run.grabs,value:S.van.value,half,strong,max,helpAt,bigAt};
  }};
}
if (process.argv[1]?.endsWith('bot-first.mjs')) {
  const g = await launch({params:'debug&fresh&noloop&norender&intro=1&q=low'}), V = __vr, {fresh} = await __imp('/src/game/fresh.js'), {firstCard} = await __imp('/src/game/story.js'), n = +process.argv[2] || 10, means = {}; V.ui.instant = true;
  await __imp('/tools/bots/road.js');
  let total = 0, wins = 0, bank = 0, drive = 0;
  try {
    for (let i=1;i<=n+1;i++) {
      V.state.load(fresh(i)); await V.startRun(firstCard(V.state.d)); let intro = 0; while (V.cur.phase === 'intro' && intro++ < 900) V.step(1/30);
      const r = pupil(i,i>n);
      while (r.tick()) {}
      const o = r.result(); console.log(i,o.phase,o.sec,o.value,o.tall,o.score,o.flash,o.grabs,o.errors,process.argv.includes('--v') ? o.order : '');
      if (i>n) { console.log('乱走',o.helpAt,o.bigAt,o.max); assert.ok(o.half && o.strong && o.helpAt <= 15); break; }
      assert.deepEqual(o.errors,[]); assert.ok(o.tall >= 3 && o.score && o.flash && o.armed && o.phase === 'leaving' && !o.grabs);
      const run = V.cur.run; let out = 0; while (!V.switching && V.name === 'heist' && out++ < 600) V.step(1/30);
      for (let k=0;V.switching && k<2000;k++) await new Promise(r=>setTimeout(r,5));
      assert.equal(V.name,'escape');
      // 撤离单独接现成的手生司机。按驱动的步数计时，慢放也算在总时长里。
      const road = __bots.run({skill:'slow',seed:i,max:180}); assert.deepEqual(road.errors,[]); assert.ok(road.ended);
      const sec = (intro+out)/30+o.sec+road.secs; bank += o.sec/n; drive += road.secs/n; total += sec/n; if (run.escaped) wins++;
      console.log('破门、开走、路上、整单、到家',intro/30,out/30,road.secs,sec,run.escaped);
      for (const k in o.stages) means[k] = (means[k]||0)+o.stages[k]/n;
    }
    console.log('银行、撤离、整单、到家数',bank,drive,total,wins);
    console.log('均值',Object.fromEntries(Object.entries(means).map(([k,v])=>[k,+v.toFixed(2)])),Object.values(means).reduce((a,b)=>a+b));
    assert.deepEqual(g.errors,[]);
  } finally { await g.close(); }
}

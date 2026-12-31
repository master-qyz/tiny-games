// 用真实的场景、输入和设置页，省掉显卡。暂停、重试和练习档不能互相串。
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './sim/page.mjs';

test('第一单，设备、停钟、再来、空车、暂停和内存练习档', async () => {
  const g = await launch({params:'debug&fresh&q=low&noloop&norender'}), V = __vr, {fresh} = await __imp('/src/game/fresh.js'), {firstCard} = await __imp('/src/game/story.js');
  V.ui.instant = true;
  const click = text => { const b = [...document.querySelectorAll('button')].find(b=>b.textContent.trim() === text); assert.ok(b,text); b.click(); };
  async function scene(name) {
    for (let i=0;i<2500 && (V.name !== name || V.switching);i++) { if (!V.switching) V.step(1/30); await new Promise(r=>setTimeout(r,4)); }
    assert.equal(V.name,name); assert.equal(V.switching,false); return V.cur;
  }
  async function start() { await V.startRun(firstCard(V.state.d)); return V.cur; }
  try {
    V.state.load(fresh(3)); let S = await start(), C = S.api.coach;
    assert.equal(C.stage,'money'); C.tap({}); g.step(2); assert.equal(C.stage,'walk');
    for (const [dev,key] of [['touch','拖摇杆'],['pad','左摇杆'],['kbm','WASD']]) {
      S.input.use(dev); g.step(2);
      assert.equal(C.device,dev);
      assert.ok(dev === 'touch' ? C.cue.line.textContent.includes(key) : C.cue.line.querySelector('.kc')?.getAttribute('aria-label') === key);
    }
    g.step(365); assert.equal(C.help,1); assert.ok(C.trail.mesh.count > 0); assert.equal(C.helper.state,'post');
    g.step(367); assert.equal(C.help,2); assert.ok(C.cue.node.classList.contains('coach-big'));
    assert.equal(S.time,S.run.time); assert.equal(S.run.cargo.length,0);
    S.quit(); await scene('street'); assert.equal(V.state.d.stat.runs,0); assert.ok(!V.state.d.seen.heist);
    S = await start(); C = S.api.coach; assert.equal(C.stage,'money'); C.tap({}); g.step(2);
    const d = S.grid.van.door, run = S.run; S.player.pos.set(d.x-.2,0,d.z); g.step(5); assert.match(C.cue.line.textContent,/空车/);
    V.input.bot = {move:{x:0,y:0},action:true}; g.step(80); V.input.bot = null; await scene('street');
    assert.ok(run.empty); assert.ok(!V.state.d.seen.heist);
    V.state.load(fresh(7)); V.state._swap(V.state.d); S = await start(); await V.pause(true); click('跳过教学'); g.step(60);
    assert.ok(!V.paused && !S.api.coach.active && !S.tut.on && !S.ui.root.classList.contains('teaching')); assert.ok(S.time < S.run.time); assert.ok(V.state.d.seen.skipCoach);
    S.quit(); await scene('street'); S = await start(); assert.ok(V.state.d.seen.skipCoach); assert.ok(!S.api.coach?.active && !S.tut.on); S.quit(); await scene('street');
    const save = V.state.d; save.cash = 98765; save.stat.runs = 35; V.state._swap(save); const old = JSON.stringify(V.state.d), disk = JSON.stringify(localStorage);
    V.cur.settings(); click('重玩第一单教学'); S = await scene('heist');
    assert.notEqual(S.state,V.state); assert.equal(S.api.coach.stage,'money'); S.state.d.cash = 25; g.step(555);
    S.quit(); await scene('street'); assert.ok(!V.practice); assert.equal(JSON.stringify(V.state.d),old); assert.equal(JSON.stringify(localStorage),disk);
    assert.deepEqual(g.errors,[]);
  } finally { await g.close(); }
});

// 真输入、真场景，不开浏览器。触屏各尺寸的命中范围另跑 flash-shots.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './sim/page.mjs';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { KIT } from '../src/data/tune.js';

test('选道具和装备说明不再把闪光弹挂在空槽上', () => {
  const read = name => readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
  for (const file of ['data/kit','data/gear','game/kit','heist/mods/coach/first','ui/kit/panel']) {
    assert.doesNotMatch(read(file),/带了占道具键|道具键上没|按 \{tool:flash\}|Any gadget that needs the button replaces it|gadget key unless|packed nothing for them/i,file);
  }
  assert.match(read('ui/kit/panel'),/随身自带/); assert.match(read('data/kit'),/按 \{flash\} 扔出去','Press \{flash\} to throw it/);
  assert.match(read('main'),/KeyF.*toggleFull/); assert.doesNotMatch(read('core/input'),/KeyF\b/);
});

test('随身闪光弹：按键、数量、引导、空槽和各类地点', async t => {
  const g = await launch({params:'debug&fresh&q=low&noloop&norender'}), V = __vr, I = V.input, F = I.tb.flash;
  const start = async o => { await V.debug.start({ place:'corner',first:false,gear:{},seed:5,...o }); g.step(8); return V.cur; };
  const tap = k => { I.bot = { [k]:true }; g.step(2); I.bot = null; I.releaseAll(); g.step(2); };
  const key = code => { for (const type of ['keydown','keyup']) { document.body.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true})); g.step(2); } };
  const show = b => !b.classList.contains('off'), count = () => F.querySelector('em').textContent;
  try {
    await t.test('空手从第一单就能按 G，Q 和 R 空着，不动背包。用完变灰，按了不重复记账', async () => {
      const S = await start({first:true}), C = S.api.coach; C.tap({}); g.step(6);
      const p = S.player.pos, bag = S.player.bagCap, log = []; S.bus.on('tool',id => log.push(id));
      assert.deepEqual([S.run.kit.tool,S.run.kit.tool2,show(I.tb.tool),show(I.tb.tool2),show(F),count()],[null,null,false,false,true,'1']);
      assert.equal(S.hud.e.keys.querySelector('[data-k=flash]').textContent,'G');
      key('KeyQ'); key('KeyR'); assert.deepEqual(log,[]); assert.equal(S.haz.flashes,1);
      key('KeyG'); g.step(30); assert.equal(S.haz.flashes,0); assert.equal(C.flashed,true); assert.equal(S.player.bagCap,bag);
      assert.deepEqual([show(F),count(),F.dataset.m],[true,'0','idle']); key('KeyG'); assert.deepEqual(log,['flash']);
      S.guards.spawn('guard',p.x+3,p.z); g.step(3); assert.ok(!C.flashHint);
    });
    await t.test('保安真追近了才指一下，忽略也能走，哨子不抢话，升级后提前用过也不再教', async () => {
      delete V.state.d.seen['kit.flash'];
      const S = await start({first:true,kit:'whistle',gear:{flash:1}}), C = S.api.coach;
      C.tap({}); I.use('touch'); g.step(5); const p = S.player.pos, w = S.guards.spawn('guard',p.x+3,p.z,{ state:'patrol' });
      g.step(2); assert.ok(!C.flashHint); w.state = 'chase'; g.step(2);
      assert.equal(C.cue.node,F); assert.match(C.cue.line.textContent,/按这里闪他/); assert.equal(C.stage,'walk');
      S.alarm = true; S.guards.waveT = 99; S.player.inv = 10; g.step(200);
      assert.ok(!C.flashHint); assert.notEqual(C.cue.node,F); assert.equal(S.haz.flashes,2); assert.ok(!V.state.d.seen['kit.hug']);
      w.x = p.x+3; w.state = 'chase'; g.step(4); assert.ok(!C.flashHint);
      delete V.state.d.seen['kit.flash'];
      const A = await start({first:true,gear:{flash:1}}); A.api.coach.tap({}); g.step(4); tap('flash'); g.step(40);
      A.guards.spawn('guard',A.player.pos.x+3,A.player.pos.z); g.step(5); assert.equal(A.haz.flashes,1); assert.ok(!A.api.coach.flashHint);
    });
    for (const kit of ['tramp','tramp,whistle']) await t.test(kit+'：触屏和手柄能单独扔，保安晕倒，道具仍能用', async () => {
      const S = await start({kit,gear:{flash:1}}), log = [], p = S.player.pos, guard = S.guards.spawn('guard',p.x+3,p.z); S.bus.on('tool',id => log.push(id));
      const ids = kit.split(','); assert.deepEqual(S.run.kit.items,ids); assert.equal(S.run.kit.tool,'tramp'); assert.equal(S.run.kit.tool2,ids[1] || null);
      assert.deepEqual([show(I.tb.tool),show(I.tb.tool2),show(F),count()],[true,ids.length===2,true,'2']);
      for (const type of ['pointerdown','pointerup']) { F.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:1})); g.step(1); }
      g.step(25); assert.ok(guard.stun > KIT.flash.stun-1); assert.equal(count(),'1');
      const pad = { on:true,now:new Uint8Array(16),hit:()=>false }, orig = I.pad.poll; I.pad.poll = () => pad;
      try {
        g.step(2); pad.now[11] = 1; g.step(3);
        assert.ok(I.btn('flash').down); for (const k of ['tool','tool2','throw','run','action']) assert.ok(!I.btn(k).down,k);
        pad.now[11] = 0; g.step(3); assert.ok(!I.btn('flash').down);
      } finally { I.pad.poll = orig; }
      assert.deepEqual(log,['flash','flash']); assert.deepEqual([show(F),count(),F.dataset.m],[true,'0','idle']);
      g.step(30); key('KeyQ'); assert.equal(log[2],'tramp'); if (ids[1]) { g.step(30); key('KeyR'); assert.equal(log[3],'whistle'); }
    });
    await t.test('四处特殊地点、六件大活、踩点和零号前两幕都有。全街演习收起，路上不占键', async () => {
      const big = Object.entries(BIGJOBS).map(([id,b]) => ({ place:b.place,ch:b.ch,plan:{big:id,jackOff:true,cuts:false} }));
      const places = ['casino','mansion','mint','port'].map(place=>({place,ch:6}));
      const zero = [{act:1},{act:2},{mini:'mini2'}].map(plan=>({place:'zero',ch:7,plan}));
      for (const o of [...places,...big,...zero]) {
        const S = await start(o); assert.ok(show(F),JSON.stringify(o)); assert.equal(S.haz.flashes,1); tap('flash'); assert.equal(S.run.usedKit.flash,1,JSON.stringify(o)); g.step(26); assert.equal(count(),'0');
      }
      const S = await start({place:'zero',ch:7,plan:{mini:'mini3'}}); tap('flash');
      assert.ok(!show(F) && !S.run.usedKit.flash && !S.hud.e.keys.querySelector('[data-k=flash]'));
      I.setLayout('escape',{throw:['氮气','nitro']}); assert.ok(!show(F)); key('KeyG'); assert.ok(!I.btn('flash').pressed);
    });
    assert.deepEqual(g.errors,[]);
  } finally { await g.close(); }
});

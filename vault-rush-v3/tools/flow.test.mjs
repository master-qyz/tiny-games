// 走真实的发牌、出发、结算和购买，不给进度打补丁。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { Mods } from '../src/core/mods.js';
import { fresh, SCHEMA } from '../src/game/fresh.js';
import { parse } from '../src/game/save.js';
import { fix, schools, toolOf, canAdd, bigOf, borrow } from '../src/game/kit.js';
import { SHOPS } from '../src/data/street.js';
import { KIT } from '../src/data/tune.js';
import { tabs, again } from '../src/game/progress.js';
import { createRun } from '../src/game/run.js';
import { ensure } from '../src/game/night.js';
import { settle } from '../src/game/settle.js';
import { buy, canBuy } from '../src/game/eco.js';
import { playCard } from '../src/game/storyScript.js';
import { bigReady, planNight } from '../src/game/story.js';
import './rhythm.mjs';

for (const f of readdirSync(new URL('./fixtures/',import.meta.url)).filter((s) => s.endsWith('.json'))) test('读旧档 ' + f,() => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/' + f,import.meta.url))), d = parse(raw);
  assert.equal(d.v,SCHEMA); assert.equal(d.story.ch,raw.story?.ch || 1);
  for (const [k,lv] of Object.entries(raw.street?.shops || {})) assert.equal(d.street.shops[k],lv,k);
  for (const s of d.kit.sets) if (s) assert.ok(!s.items.some((x) => ['mitts','score','strap','dyna'].includes(x)));
  assert.deepEqual(parse(d).kit,d.kit); assert.ok(ensure(d).length);
});
test('三套连名字一起迁移，两个旧东西换同一口锅只留一口',() => {
  const d = fresh(); d.v = 2; const old = [['mitts','score','strap'],['dyna','strap'],['score','dyna']];
  d.kit.sets = old.map((items,i) => ({ name:'小队' + i,items,crew:[],seat:'rabbit' }));
  assert.deepEqual(parse(d).kit.sets.map((x) => [x.name,...x.items]),[['小队0','wok','tray'],['小队1','hammer','tray'],['小队2','wok','hammer']]);
});
const go = (d,o) => playCard(d,ensure(d)[0],o);
test('第一章不失手，教到哪一步才开哪一页，十单进第二章',() => {
  const d = fresh(), lessons = [], open = ['job','gear'];
  for (let n = 1; n <= 10; n++) {
    const r = go(d), p = r.plan, tab = ({ 2:'van',3:'skill',4:'street',5:'kit',10:'trophy' })[n];
    lessons.push(p.big || p.practice || p.find || p.beat); if (tab) open.push(tab); assert.deepEqual(tabs(d),open); assert.equal(p.treat,null);
    if (n === 5 || n === 9) { assert.deepEqual(r.kit.items,n === 5 ? ['wok'] : ['wok','tray']); assert.equal(p.beat,'free'); assert.equal(bigReady(d),null); assert.equal(buy(d,n === 5 ? 'shop:noodle' : 'shop:tea').ok,true); }
  }
  assert.deepEqual(lessons,['cover','alarm','relic','pot','wok','corner.tier2','corner.call','parrot','tray','coin']); assert.equal(d.story.ch,2);
});
test('失手顺延，没用出来继续借，用过后被抓也问价，隔几晚可再借',() => {
  const d = fresh(); for (let i = 0; i < 3; i++) go(d);
  assert.equal(go(d,{ relic:false }).plan.find,'pot'); assert.equal(d.street.loan,null);
  assert.equal(go(d).plan.find,'pot'); assert.equal(d.street.loan,'wok'); assert.equal(canBuy(d,'shop:noodle').why,'loan');
  for (const used of [false,true]) { const r = createRun(d,ensure(d)[0]); r.busted = true; r.cargo.push({ type:'cash',n:1,value:500 }); if (used) r.kitUse.wok = { n:1,value:500 }; settle(d,r); assert.equal(d.street.loan,used ? null : 'wok'); }
  assert.equal(again(d,'noodle'),false); d.stat.runs += KIT.lendAgain; assert.equal(again(d,'noodle'),true); assert.equal(borrow(d,'noodle'),true); assert.equal(borrow(d,'noodle'),false);
  assert.equal(createRun(d,ensure(d)[0]).kit.loan,'wok'); assert.equal(buy(d,'shop:noodle').ok,true); assert.equal(again(d,'noodle'),false);
});
test('两大两小、一名副驾、两个独立按键，路上只看大家伙',() => {
  const d = fresh(); for (const s of Object.keys(SHOPS)) { d.street.shops[s] = 3; assert.ok(bigOf(s)); }
  const k = fix(d,{ items:['wok','cape','tray','jack','twin','horn'],crew:['bear'],seat:'raccoon' });
  assert.deepEqual(k.items,['wok','cape','jack','twin']); assert.deepEqual(k.crew,[]); assert.equal(k.seat,'raccoon'); assert.deepEqual(schools(k),['fly','risk']); assert.equal(toolOf(k),'wok'); assert.equal(toolOf(k,1),'cape'); assert.ok(!canAdd(d,k,'whistle').ok);
});

test('旧档上章的东西漏拿了，重回老银行能补，先不出新规矩',() => {
  const d = fresh(); d.v = 2; d.stat.runs = 12; d.story.ch = 2; d.story.got.coin = 10; d.relics.home.pot = 4;
  const e = parse(d), card = { id:'bank:corner',kind:'bank',place:'corner',seed:5,manifest:'plain' }, r = createRun(e,{ ...card,tier:planNight(e,card.place,card.seed,{ card }).tier });
  assert.equal(r.relic.id,'parrot'); assert.equal(r.plan.treat,null); assert.equal(r.plan.tier,2); assert.equal(e.story.seen['corner.wok'],4);
});

test('两个道具键各自找自己的插件，没按的那个不触发，按钮文字也不串',() => {
  const fire = [];
  class Gadget { tool(key) { fire.push([this.id,key]); return true; } label() { return this.id; } }
  const mods = new Mods({}, { tool:'first',label:'first' }, ['wok','flash','cape'].map((id) => ({ id:'kit/' + id,Cls:Gadget })), { strict:true });
  const k = { items:['wok','cape'] }, a = toolOf(k), b = toolOf(k,1);
  assert.equal(mods.gadget(b,'label'),'kit/cape'); assert.equal(mods.gadget(a,'label'),'kit/wok');
  assert.ok(mods.gadget(b,'tool','tool2')); assert.deepEqual(fire,[['kit/cape','tool2']]); assert.ok(mods.gadget(a,'tool')); assert.deepEqual(fire,[['kit/cape','tool2'],['kit/wok','tool']]);
});

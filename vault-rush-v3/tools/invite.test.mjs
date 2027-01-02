// 特殊地点的演出、补票、照片和默认落点。连着用真存档读回，防止跳过或重开又送一遍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from '../src/game/fresh.js';
import { parse } from '../src/game/save.js';
import { homecoming, shown } from '../src/game/street.js';
import { ensure, blank, usual } from '../src/game/night.js';
import { onBankJob, onSet, onSpecialEnd } from '../src/game/special.js';
import { door, delivered, jobPick, letters, photos } from '../src/game/invite.js';
import { ORDER, SPECIALS } from '../src/data/special.js';
import { banks, placeNo } from '../src/data/places.js';
import { SPECIAL } from '../src/data/tune/special.js';
import { SETS } from '../src/data/street.js';
import { Runner } from '../src/street/show/runner.js';
// 只给共用材质提供空画布，和 folk.test 的办法一样。
const fake = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : fake(), set: () => true, apply: fake });
globalThis.document = { createElement: () => ({ getContext: fake }), getElementById: () => null, querySelector: () => null };
const { default: invite } = await import('../src/street/show/invite.js');

const save = () => { const d = fresh(82); d.story.ch = 8; d.story.ended = 23; d.stat.runs = 30; return d; };
const open = (d,id) => { const set = SPECIALS[id].set; for (const k of SETS[set].items) d.relics.home[k] = 1; onSet(d,set); };
const go = (d,id) => { onSpecialEnd(d,id,true,5); d.night.cards = null; d.stat.runs++; };
test('四封邀请各演一次，跳过后读档只补卡，弹过就不再补', () => {
  for (const id of ORDER) {
    let d = save(); open(d,id); open(d,id); d = parse(d);
    const q = homecoming(d).invites; assert.deepEqual(q,[{ k:'invite',id }]); const s = invite(q[0]); assert.ok(s.secs <= 15);
    const r = new Runner({ shown:(it) => shown(d,it) },{ still:true }); r.push(s); r.skipAll(); assert.equal(r.busy,false);
    d = parse(d); open(d,id); assert.deepEqual(homecoming(d).invites,[]); assert.deepEqual(letters(d),{ first:[id],old:[] });
    delivered(d,[id]); go(d,id); for (let i=0;i<SPECIAL.every;i++) onBankJob(d);
    d = parse(d); assert.deepEqual(letters(d),{ first:[],old:[] }); assert.deepEqual(homecoming(d).invites,[]);
  }
});
test('旧档不重演，多处合讲一次，原来的照片全在', () => {
  let d = save(); d.special.open = [...ORDER].reverse(); d = parse(d); assert.deepEqual(homecoming(d).invites,[]); assert.deepEqual(letters(d),{ old:ORDER,first:[] });
  delivered(d,letters(d).old); d = parse(d); assert.deepEqual(letters(d).old,[]); assert.deepEqual(photos(d,[]).map((x) => x.p.id),[...banks().map((b) => b.id),...ORDER]);
});
test('没开过只露一张剪影。首访失手保票、歇业倒数、开门和主线借道都不撤照片', () => {
  const d = save(); assert.deepEqual(photos(d,[]).slice(6).map((x) => x.ticket.state),['secret']);
  open(d,'casino'); assert.equal(door(d,'casino',ensure(d)).state,'held'); d.relics.home.chair = 1; d.night.cards = null; onSpecialEnd(d,'casino',false,0); assert.equal(door(d,'casino',ensure(d)).state,'tonight');
  go(d,'casino'); for (let n=SPECIAL.every;n>=0;n--) {
    d.night.cards = null; const x = photos(d,ensure(d))[6]; assert.equal(x.p.id,'casino'); assert.equal(x.ticket.left,n); assert.equal(x.ticket.state,n ? 'rest' : 'tonight'); assert.equal(x.at.length,n ? 0 : 1);
    onBankJob(d);
  }
});
test('连续凑四套，隔很多单再去，票和照片都不丢；轮换倒数的是下一张票', () => {
  let d = save(); for (const id of ORDER) open(d,id);
  for (const id of [...ORDER].reverse()) {
    for (let n=0;n<10;n++) onBankJob(d); d = parse(d); assert.equal(d.special.card,id);
    const row = photos(d,ensure(d)).slice(6); assert.deepEqual(row.map((x) => x.p.id),ORDER); assert.equal(row.filter((x) => x.at.length).length,1); go(d,id);
  }
  onBankJob(d); assert.deepEqual(door(d,'port'),{ state:'rotate',left:SPECIAL.every - 1 });
});
test('上回去的地方能去就不变，歇业才回最近的银行，普通银行仍用 usual', () => {
  const d = save(); open(d,'port'); d.night.at = 'port'; d.stat.pay = ['corner','museum','port'].map((k) => [6,placeNo(k),1,0,20,0]);
  const pick = (cards) => { const list = photos(d,cards); return list[jobPick(d,cards,list)].p.id; }; assert.equal(pick(ensure(d)),'port'); go(d,'port');
  for (let i=0;i<10;i++) { d.night.cards = null; d.night.no++; assert.equal(pick(ensure(d)),'museum'); }
  d.night.at = 'corner'; const cards = ['savings','corner','reserve'].map((place) => blank({ place })); assert.equal(pick(cards),cards[usual(d,cards)].place); assert.equal(pick(cards),'corner');
  d.night.at = 'port'; assert.equal(pick(cards),'museum'); assert.equal(cards.length,3); assert.equal(pick([blank({ kind:'mini',place:'zero' }),...cards]),'zero');
});
test('四场完整递票或半途跳过，递完不留道具和临时动作', async () => {
  for (const id of ORDER) for (const skip of [false,true]) {
    const d = save(); open(d,id);
    let given = 0; const actors = {}, lines = [], stage = new Set(), actor = (id) => actors[id] ||= { id, act(){}, walk(){ return Promise.resolve(); }, carry(item){ this.item = item; item?.position?.set(id === 'player' ? 1 : -1,0,0); } };
    const folk = { find:actor, near(){}, wield(){}, place(){}, settle(ids){ for (const who of ids) actor(who).carry(null); } };
    const r = new Runner({ shown:(it) => shown(d,it),folk,cam:{to(){}},fx:{emit(){}},audio:{play(){}},talk:{say:(who,line) => { lines.push([who,line]); if (lines.length === 3) { r.show?.frame?.(0); given = [...stage][0].position.x; } }},
      scene:{ add(o) { stage.add(o); o.geometry.addEventListener('dispose',() => stage.delete(o)); } } });
    const play = r.push(invite(homecoming(d).invites[0])); let i = 0, max = 0;
    while (r.busy && i < 450) { r.update(1/30); await Promise.resolve(); i++; max = Math.max(max,stage.size); if (skip && i === 60) r.skip(); }
    assert.equal(max,1); assert.equal(r.busy,false); await play;
    assert.equal(stage.size,0); assert.equal(lines.length,skip ? 1 : 3); if (!skip) assert.ok(given > .8,'最后一句说完了，票还在送票的人手里'); assert.equal(homecoming(d).invites.length,0);
    assert.ok(Object.values(actors).every((a) => !a.item));
  }
});
test('三单小活和零号金库保留各自的卡号和顺序，按照片不会串单', () => {
  const d = save(); d.story.ended = 0; d.story.ch = 7; d.street.shops.garage = 2; d.special.open = ORDER.slice();
  for (const cards of [ensure(d),[blank({ kind:'zero',place:'zero' }),blank({ place:'reserve' })]]) {
    const row = photos(d,cards), acts = row.filter((x) => x.finale);
    assert.deepEqual(row.slice(0,10).map((x) => x.p.id),[...banks().map((b) => b.id),...ORDER]);
    assert.deepEqual(acts.flatMap((x) => x.at),cards.length === 3 ? [0,1,2] : [0]);
  }
});

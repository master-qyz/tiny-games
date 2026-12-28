// 插件容器和倍率：node --test tools/mods.test.mjs
import t from 'node:test'; import a from 'node:assert/strict'; import {Mods,resolve,table} from '../src/core/mods.js'; import {Mult} from '../src/core/mult.js';
const H={took:'call',price:'call',noise:'call',ring:'first',caught:'first',hold:'first',prompt:'fold',lift:'call',update:'call'};
const PRICE={greed0:1.2,greedStep:.1,greedEvery:15,greedCap:1.6,tickPre:.88,tick0:1.4,tickStep:.2,tickEvery:10,tickCap:2.6,smash:.65,takeCap:3.2};
// 和 C 稿 4.1 同一条式子
const lock=(it,f)=>{if(it.k)return;if(it.type==='trophy'||it.type==='token'){it.k=1;return}const P=PRICE;let k=f.over==null?(f.ticker?P.tickPre:1):f.ticker?Math.min(P.tickCap,P.tick0+P.tickStep*Math.floor(f.over/P.tickEvery)):Math.min(P.greedCap,P.greed0+P.greedStep*Math.floor(f.over/P.greedEvery));if(it.m.smash)k*=P.smash;it.k=Math.min(P.takeCap,k)};
const S=()=>{const s={mult:new Mult(),time:100,out:false,overT:0,alarm:false,log:[]};s.take=(type,src={})=>{const it={type,k:0,m:{}};s.mods.call('took',it,'me',src);const f={over:s.out?s.overT:null,ticker:s.ticker};s.mods.call('price',f);lock(it,f);return it};s.noise=(sec,kind)=>{const n={raw:sec,sec,kind,lv:sec>=5?3:sec>=2?2:1,mute:false};s.mods.call('noise',n);if(!n.mute&&!s.alarm)s.time-=n.sec;return n};s.ring=(c,o={})=>{if(s.alarm)return;if(!o.force&&s.mods.first('ring',c))return;s.alarm=true;s.log.push('ring:'+c)};return s};
class Hammer{static order=420;constructor(S){this.S=S;this.H={sec:.45,verb:'砸',done:()=>{this.got=this.t.boxes.map(()=>S.take('watch',{how:'smash'}));S.noise(5,'hammer')}}}hold(t){if(t.kind!=='box')return;this.t=t;return this.H}took(it,by,src){if(src.how==='smash')it.m.smash=true}}
class Horn{static order=410;noise(n){n.sec=0}}
class Paws{static order=400;constructor(S){this.S=S}lift(t){if(t.kind==='trophy')t.sec=1.6}ring(c){if(c==='trophy')return true}noise(n){if(n.kind==='glass'){n.mute=true;n.lv=0}}}
const mk=(...C)=>{const s=S();s.mods=new Mods(s,H,C.map(c=>({id:c.name,Cls:c})),{strict:true});return s};
t('大锤：一面墙六格，货打 65 折，扣 5 秒；带喇叭不扣',()=>{const s=mk(Hammer),h=s.mods.first('hold',{kind:'box',boxes:[1,2,3,4,5,6]});h.done();a.equal(s.mods.list[0].got.length,6);a.equal(s.mods.list[0].got[0].k,.65);a.equal(s.time,95);const q=mk(Hammer,Horn);q.mods.first('hold',{kind:'box',boxes:[1]}).done();a.equal(q.time,100)});
t('怀表：钟前 .88；提前响铃仍 .88；钟后 60 秒 2.6；镇店货恒 1；锁过不再变',()=>{const s=mk();s.ticker=1;const x=s.take('cash');a.equal(x.k,.88);s.ring('trophy');a.equal(s.take('cash').k,.88);s.out=true;s.overT=60;a.equal(s.take('cash').k,2.6);a.equal(s.take('trophy').k,1);lock(x,{over:60,ticker:1});a.equal(x.k,.88)});
t('软垫：吞掉镇店货的铃，按住变 1.6 秒，之后自己补一次强制铃',()=>{const s=mk(Paws);const x={kind:'trophy',sec:.8},y={kind:'painting',sec:.6};s.mods.call('lift',x);s.mods.call('lift',y);a.equal(x.sec,1.6);a.equal(y.sec,.6);s.ring('trophy');a.equal(s.alarm,false);s.ring('trophy',{force:true,soft:true});a.equal(s.alarm,true);s.time=50;s.alarm=false;s.noise(6,'glass');a.equal(s.time,50)});
t('次序固定、出错只停自己',()=>{class A{static order=1;update(){throw 1}took(){}}class B{static order=2;update(){this.n=(this.n||0)+1}}const s={};const m=new Mods(s,H,[{id:'b',Cls:B},{id:'a',Cls:A}]);const e=console.error;console.error=()=>{};m.call('update',.1);m.call('update',.1);console.error=e;a.equal(m.on.took.length,0);a.equal(m.list[1].n,2)});
t('api 撞名报错',()=>{const m=new Mods({},H,[]);m.provide('x',{});a.throws(()=>m.provide('x',{}))});
t('倍率',()=>{const m=new Mult();m.set('move','a',2);m.set('move','b',.5);a.equal(m.get('move'),1);m.clear('move','b');a.equal(m.get('move'),2);a.equal(m.get('zz'),1)});
t('构造函数里就能登记接口', () => { const S = {}; class A { constructor(s) { s.mods.provide('x', { n: 1 }); } go() { return S.api.x.n; } } const m = new Mods(S, { go: 'first' }, [{ id: 'a', Cls: A }], { strict: true }); a.equal(m.first('go'), 1); });
t('倍率夹值', () => { const u = new Mult(); u.set('move', 'a', NaN); a.equal(u.get('move'), 1); u.set('move', 'b', 0); a.equal(u.get('move'), 0); u.clear('move', 'b'); u.set('move', 'c', 99); a.equal(u.get('move'), 20); });

// ---------- 两张钩子表、自动登记 ----------
import { HOOKS as BANK, EVENTS, MULTS, APIS, KINDS } from '../src/heist/mods.js'; import { HOOKS as ROAD, MULTS as ROADMULTS } from '../src/escape/mods.js'; import { MODS, fall, install } from '../src/heist/modlist.js'; import * as road from '../src/escape/modlist.js';
const by = (H, how) => Object.keys(H).filter((k) => H[k] === how).sort().join(' ');
t('银行钩子表：名字和叫法和施工总图 1.8 一致', () => {
  a.equal(by(BANK, 'call'), 'alarm build clockOut cut dispose dropped freed grabbed guard hud landed leave lift loaded noise price prompt start tally took update');
  a.equal(by(BANK, 'first'), 'aim caught clock dock drive flying hold label lock press ring tool untop'); a.equal(by(BANK, 'fold'), 'hurt prefer vision');
});
t('撤离钩子表：和施工总图 1.12 一致', () => {
  a.equal(by(ROAD, 'call'), 'build dispose drive end flung hud jump land near ram start threw update win wreck'); a.equal(by(ROAD, 'first'), 'act buttons dying police spikes tool'); a.equal(by(ROAD, 'fold'), 'hurt lose plan');
});
t('事件、倍率、接口、目标种类的名字不重', () => { for (const L of [EVENTS, MULTS, APIS, KINDS, ROADMULTS]) a.equal(new Set(L).size, L.length); });
t('自动登记：路径换成 id，没有默认导出的跳过', () => {
  class A {} const T = table({ './mods/kit/mitts.js': { default: A }, './mods/relic/base.js': { tow() {} }, './rooms/index.js': { default: A }, './big/coin.js': { default: A }, './finale/base.js': { default: A } });
  a.deepEqual(Object.keys(T), ['kit/mitts', 'rooms', 'big/coin', 'finale/base']);
});
t('缺文件：老物件退到通用的，别的跳过，调试时一个 id 只说一次', () => {
  class Any {} class A {} const T = { 'relic/any': Any, a: A }, w = console.warn; let n = 0; console.warn = () => n++;
  const r = resolve(['a', 'relic/pot', 'zz', 'a'], T, { fall, strict: true }); resolve(['zz'], T, { fall, strict: true }); console.warn = w; a.deepEqual(r.map((x) => x.id), ['a', 'relic/pot']); a.equal(r[1].Cls, Any); a.equal(n, 1);
});
t('node 里名单是空的，照样装得上', () => { a.equal(typeof MODS, 'object'); const S = { run: { mods: { heist: ['rooms'], escape: ['road/net'] } } }; a.ok(install(S)); a.equal(S.mods.first('ring', 'clock'), undefined); a.ok(road.install({ run: S.run })); });

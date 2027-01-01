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

t('公共文件里没有方法被同名的属性盖掉（盖掉了插件一叫就报错）', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), bad = []; for (const d of ['heist', 'escape', 'core']) for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url)).filter((n) => n.endsWith('.js'))) for (const c of readFileSync(new URL(`../src/${d}/${f}`, import.meta.url), 'utf8').split(/^(?=(?:export )?(?:default )?class )/m).slice(1)) {
    const own = new Set([...c.matchAll(/\bthis\.(\w+) = /g)].map((m) => m[1])); for (const m of c.matchAll(/^  (?:async )?(\w+)\([^\n]*\{/gm)) if (own.has(m[1])) bad.push(`${d}/${f} ${m[1]}`); }
  a.deepEqual(bad, []);
});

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
  class A {} const T = table({ './mods/kit/wok.js': { default: A }, './mods/relic/base.js': { tow() {} }, './rooms/index.js': { default: A }, './big/coin.js': { default: A }, './finale/base.js': { default: A } });
  a.deepEqual(Object.keys(T), ['kit/wok', 'rooms', 'big/coin', 'finale/base']);
});
t('缺文件：老物件退到通用的，别的跳过，调试时一个 id 只说一次', () => {
  class Any {} class A {} const T = { 'relic/any': Any, a: A }, w = console.warn; let n = 0; console.warn = () => n++;
  const r = resolve(['a', 'relic/pot', 'zz', 'a'], T, { fall, strict: true }); resolve(['zz'], T, { fall, strict: true }); console.warn = w; a.deepEqual(r.map((x) => x.id), ['a', 'relic/pot']); a.equal(r[1].Cls, Any); a.equal(n, 1);
});
t('node 里名单是空的，照样装得上', () => { a.equal(typeof MODS, 'object'); const S = { run: { mods: { heist: ['rooms'], escape: ['road/net'] } } }; a.ok(install(S)); a.equal(S.mods.first('ring', 'clock'), undefined); a.ok(road.install({ run: S.run })); });

// ---------- 真场景里的假插件：开一个浏览器，机器人打两单，表里每一行都要叫到（约半分钟；没有浏览器的机器设 NOBROWSER=1 跳过） ----------
import { install as robot, openGame } from './bot-heist.mjs';
const LATER = { hooks: [], events: ['exit:guard'] }; // 这几单里不一定碰得到的：把守门的引开要断路以后特地去引
/** 在页面里跑，必须自包含 */
async function scene() {
  const { HOOKS, EVENTS } = await import('/src/heist/mods.js'), { MODS } = await import('/src/heist/modlist.js'), V = globalThis.__vr, n = {}, ev = {}, seq = [], T = {}, out = {}, go = V.go, near = (x, y, e = .05) => Math.abs(x - y) < e;
  class Fake { static order = 1; constructor(S) { for (const e of EVENTS) S.bus.on(e, (...a) => { ev[e] = (ev[e] || 0) + 1; T.on?.[e]?.(...a); }); } }
  for (const k in HOOKS) Fake.prototype[k] = function (...a) { if (!n[k]) seq.push(k); n[k] = (n[k] || 0) + 1; return T.do?.[k]?.(...a); };
  MODS['test/fake'] = Fake; V.go = function (s, p) { if (s === 'heist') p.run.mods.heist.push('test/fake'); return go.call(this, s, p); }; V.finishHeist = V.finishEscape = () => {};
  const start = async (o) => { T.do = T.on = null; await V.debug.start({ tier: 1, seed: 5, ...o }); return V.cur; }, key = (o = {}) => { V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false, ...o }; }, run = (sec, o = {}, each) => { for (let i = 0; i < sec * 30; i++) { key(typeof o === 'function' ? o(i) : o); V.step(1 / 30); if (each?.() === true) break; } };
  // 两单整的：博物馆待到响铃以后，信用社早走
  out.bots = []; for (const [place, over] of [['museum', 30], ['corner', 10]]) { await start({ place, ch: 7 }); const r = globalThis.__botRun({ skill: 'good', leave: 6, over }); out.bots.push([place, r.ended, r.stuck < 8, r.value > 0]); }

  // 默认推荐配装会升级闪光弹。这段专测一颗随身弹按道具键不会耗掉，开场和用完道具各核一次。
  const { fairGear } = await import('/src/game/eco.js');
  let S = await start({ place: 'corner', ch: 1, kit: 'cape', gear:{...fairGear(1),flash:0} }); out.flashStart = S.haz.flashes; const P = S.player, at = { x: P.pos.x, z: P.pos.z }, stay = () => { P.pos.x = at.x; P.pos.z = at.z; P.inv = 1; };
  // 塔顶捆着的东西：放下时先问插件
  { const h = S.carry; for (let i = 0; i < 2; i++) S.items.drop(S.take.make('gold', { kind: 'gold', how: 'hand', x: at.x, z: at.z }), at.x, .6, at.z, 0, 0, 0); run(1.2, {}, stay); let L = S.items.loose.filter((q) => q.type === 'gold'); out.gold = L.length; P.held = { kind: 'stack', bars: L.map((q) => { S.items.remove(q, true); return { h: q.h, it: q.item, j: 0, pop: 0 }; }), pend: 0, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0, live: false, top: { item: S.take.make('cash', { kind: 'rack', how: 'hand' }), h: S.items.make('cash') } }; h.release('put'); out.untop = n.untop > 0 && !P.held; }

  // 1.21 第 1 条：藏着的目标（ready 返回 0）也问插件；插件改成 2 以后灰着也能按住，途中只认 t.rd
  let done = 0, saw = 0; const t = S.interact.add({ x: at.x, z: at.z, r: 1.2, pri: 9, kind: 'gate', mode: 'hold', ready: () => 0 });
  T.do = { prompt: (q) => { if (q === t) { saw++; q.rd = 2; q.verb = 'x'; } }, hold: (q) => (q === t ? { sec: .4, verb: '砸', done: () => done++ } : null) };
  run(.2, {}, stay); out.offer = [S.interact.offer?.verb, S.hud.e.tip.textContent.includes('砸'), S.hud.e.tip.classList.contains('dim'), done]; run(1.2, { action: true }, stay); out.one = [saw > 10, S.interact.cur?.dim ?? true, done]; T.do = { prompt: (q) => { if (q === t) q.rd = 2; } }; key(); V.step(1 / 30); run(.6, { action: true }, stay); out.oneNo = done; t.gone = true;

  // 点按还有用的目标：票签写两行，松手快就是原来那一下，按满才归插件；道具键被插件用掉，事件由底座发
  { let tap = 0, held = 0; const t2 = S.interact.add({ x: at.x, z: at.z, r: 1.2, pri: 9, kind: 'gate', mode: 'tap', ready: (q) => { q.verb = '架钻机'; return 1; }, down: () => tap++ }); T.do = { hold: (q) => (q === t2 ? { sec: .3, verb: '砸', done: () => held++ } : null), tool: () => true }; key(); run(.2, {}, stay); const rows = S.hud.e.tip.querySelectorAll('.rw').length; run(.2, (i) => ({ action: i < 3 }), stay); const a1 = [tap, held]; run(.8, { action: true }, stay); const e0 = ev.tool || 0; key(); V.step(1 / 30); run(.2, { tool: true }, stay); out.both = [rows, ...a1, tap, held, (ev.tool || 0) - e0, S.haz.flashes]; T.do = null; t2.gone = true; key(); V.step(1 / 30); }

  // 插件摆的巡逻保安没给路线：守在原地张望，不许崩
  { const g0 = S.guards.spawn('guard', at.x + 3, at.z, { state: 'patrol' }); run(.3, {}, stay); out.noWay = g0.way.length; S.guards.list.splice(S.guards.list.indexOf(g0), 1); g0.ch.root.removeFromParent(); g0.fan.mesh.removeFromParent(); }

  // 第 4 条：长条目标用 near 算距离，圆心在 6 米外也够得着；break 由插件叫
  let broke = 0; const bar = S.interact.add({ x: at.x + 6, z: at.z, r: 1.2, pri: 9, kind: 'bar', where: 'window', near: (x, z) => Math.abs(z - at.z), break: () => broke++, ready: () => 0 });
  T.do = { prompt: (q) => { if (q === bar) q.rd = 2; }, hold: (q) => (q?.kind === 'bar' ? { sec: .3, verb: '砸', done: () => q.break() } : null) }; key(); V.step(1 / 30); run(1, { action: true }, stay); out.four = broke; bar.gone = true;

  // 第 11 条：盖住的响声不扣钟、级别写 0、事件照发；减到 0 但没盖住的也不扣
  const heard = []; T.on = { noise: (q) => heard.push([q.kind, q.lv, q.sec, q.raw]) }; T.do = { noise: (q) => { q.mute = true; } }; const t0 = S.time, q0 = S.quiet; S.noise(5, '砸', at, 'glass'); T.do = { noise: (q) => { q.sec = 0; } }; S.noise(6, '砸', at, 'hammer'); T.do = null; const t1 = S.time; S.noise(5, '砸', at, 'glass'); out.eleven = [heard[0], t1 === t0, heard[1], near(S.time, t1 - 5 * S.run.stats.noise), heard.length, q0 > 0, S.quiet]; T.on = null;

  // 拉铃：插件压得住；自己补拉要带 force；提前响铃时钟照走，走完才算“钟走完”
  T.do = { ring: () => true }; const r1 = S.ring('trophy'), r2 = S.alarm; T.do = null; const r3 = S.ring('trophy', { force: true, soft: true }), r4 = S.ring('trophy', { force: true }), left = S.time; run(1, {}, stay); out.ring = [r1, r2, r3, S.alarm, r4, S.out, S.time < left, S.run.alarmBy, S.stars() === S.run.stars0]; S.time = .02; run(.2, {}, stay); out.clock = [S.out, n.clockOut > 0, S.run.alarmBy];

  // 第 2 条：正好在扑的最后一帧放倒，也要躺满；第 3 条：按住不算放倒、不问 drive，松开接着追
  S.guards.queue.length = 0; S.guards.plan.max = 0; S.guards.list.slice().forEach((g) => { g.state = 'gone'; }); run(.1, {}, stay); const g = S.guards.spawn('guard', at.x + 1.5, at.z, { state: 'chase' }); let hit = 0, late = 0, downs = 0, asked = 0;
  T.do = { caught: (q) => { hit = 1; late = q.t; S.guards.down(q, 3, 'cape'); return true; }, drive: (q) => { if (q === g) asked++; } }; T.on = { 'guard:down': () => downs++ }; const hp = P.hearts; run(8, {}, () => { const last = g.state === 'lunge', on = last && g.t > .19; P.pos.x = on ? g.x : at.x - (last ? 3 : 0); P.pos.z = on ? g.z : at.z; P.inv = 0; return !!hit; }); T.do.caught = null; let lie = 0; run(6, {}, () => { stay(); if (g.stun <= 0) return true; lie += 1 / 30; }); out.two = [late > .2, P.hearts === hp, +lie.toFixed(1), downs];
  S.guards.fool(g, 0); g.state = 'chase'; const d0 = S.run.downs; S.guards.pin(g, 1, 'crew'); asked = 0; const x0 = g.x; run(.6, {}, stay); out.three = [g.state, asked, near(g.x, x0), downs, S.run.downs === d0]; run(1, {}, stay); out.threeAfter = [g.state !== 'pin' && g.state !== 'stun', asked > 0]; T.do = T.on = null;

  // 机器人不一定碰得到的几件事：砸箱、砸柜、换货、塔塌、没投中
  S = await start({ place: 'jewel', ch: 3 }); { const P = S.player, x = S.grid.van.x, z = S.grid.van.rear + 5.5, stay = () => { P.pos.x = x; P.pos.z = z; P.yaw = 0; }, src = { kind: 'rack', how: 'hand', x, z }; for (const e of ['box', 'smash', 'evicted', 'tower:drop', 'miss']) ev[e] = 0;
    const b = S.level.boxes.find((q) => !q.done), c = S.level.cases.find((q) => !q.done); if (b) S.crack.force(b, { how: 'hammer' }); S.crack.smashNear(c.x, c.z, 1.5, { how: 'hammer' }); while (S.van.full < S.van.total - .01) S.van.load(S.take.make('cash', src)); const r = S.van.load(S.take.make('jewel', src)); out.swap = [r.evicted.length, r.net === r.value - r.evicted.reduce((a, q) => a + q.value, 0), S.van.used <= S.van.cap, S.run.cargo.length === S.van.total * 8 - 7];
    P.held = { kind: 'stack', bars: Array.from({ length: 6 }, () => ({ h: S.items.make('gold'), it: S.take.make('gold', src), j: 0, pop: 0 })), pend: 0, top: null, tx: 3, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0, live: true }; run(.5, {}, stay); P.held = null;
    S.items.drop(S.take.make('coin', src), x, .6, z + .4, 0, 0, 0); run(1.2, {}, stay); run(.4, (i) => ({ action: i < 3 }), stay); out.sack = P.held?.kind; run(.9, {}, stay); run(.7, { throw: true }, stay); S.items.drop(S.take.make('coin', src), x, 2, z + 1, 0, 0, 0).aimed = true; run(2.5, {}, stay);
    // 被扑住、连按挣脱：专门摆一个保安来抓。机器人那两单会不会失手看当天的数，别人一调保安的快慢就变，不能指望它
    S.ring('trophy', { force: true, soft: true }); S.guards.queue.length = 0; S.guards.plan.max = 0; S.guards.list.slice().forEach((g) => { g.state = 'gone'; }); ev.grabbed = ev.freed = 0; const n0 = [n.grabbed || 0, n.freed || 0], hp = P.hearts; S.guards.spawn('guard', x + 1.5, z, { state: 'chase' });
    run(12, (i) => ({ action: !!P.grab && i % 4 < 2 }), () => { if (!P.grab && !ev.grabbed) { stay(); P.inv = 0; } return ev.freed > 0; }); out.grab = [ev.grabbed, ev.freed, n.grabbed - n0[0], n.freed - n0[1], hp - P.hearts, P.grab, P.inv > 0]; }

  await go.call(V, 'street'); V.input.bot = null; V.go = go; out.none = [Object.keys(HOOKS).filter((k) => !n[k]), ['took', 'loaded', 'evicted', 'dropped', 'hoop', 'miss', 'box', 'smash', 'tower:start', 'tower:drop', 'trip', 'tool', 'leave', 'noise', 'clock', 'alarm', 'cut', 'wave', 'guard:down', 'grabbed', 'freed', 'exit:guard'].filter((k) => !ev[k])];
  out.seq = seq.filter((k) => ['build', 'hud', 'start', 'leave', 'tally', 'dispose'].includes(k)).join(' '); out.same = await (async () => { const look = async () => { await V.debug.start({ place: 'reserve', ch: 6, seed: 77 }); const S = V.cur, f = (v) => +v.toFixed(3); S.time = .05; V.fast(9, () => { S.player.inv = 1; }); return JSON.stringify([S.level.shelves.map((s) => [f(s.x), f(s.z), s.n]), S.items.loose.map((l) => [l.type, f(l.x), f(l.z)]), S.guards.list.map((g) => [g.kind, g.state, f(g.x), f(g.z)]), S.level.total]); }; const a = await look(); return [a === await look(), a.length > 200]; })(); return out;
}
t('真场景：假插件把钩子表每一行都叫到；1.21 第 1–4、11 条', { skip: process.env.NOBROWSER ? '没有浏览器' : false, timeout: 240000 }, async () => {
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' }); let r; try { await g.page.evaluate(`(${robot})()`); r = await g.page.evaluate(`(${scene})()`); } finally { await g.close(); }
  a.deepEqual(r.bots, [['museum', true, true, true], ['corner', true, true, true]], '两单都打得完、不卡住'); a.deepEqual(r.none[0], LATER.hooks, '没叫到的钩子'); a.equal(r.seq, 'build hud start leave tally dispose', '进出场的先后'); a.equal(r.untop, true, '塔顶捆着的东西');
  a.equal(r.noWay, 1, '没给路线的巡逻守在原地');
  a.equal(r.flashStart, 1, '开场带一颗随身闪光弹');
  a.deepEqual(r.one, [true, true, 1], '第 1 条：藏着的目标问得到、灰着按得住'); a.equal(r.oneNo, 1, '第 1 条：没插件接就按不动'); a.deepEqual(r.offer, ['砸', true, false, 0], '按下之前票签就写着插件要的那一下'); a.deepEqual(r.both, [2, 1, 0, 1, 1, 1, 1], '点按归原来那下、按住归插件；道具事件只发一次'); a.deepEqual(r.four, 1, '第 4 条：长条目标'); a.deepEqual(r.eleven, [['glass', 0, 0, 5], true, ['hammer', 3, 0, 6], true, 3, true, 0], '第 11 条：盖住的响声');
  a.deepEqual(r.ring, [false, false, true, true, false, false, true, 'trophy', true], '拉铃'); a.deepEqual(r.clock, [true, true, 'trophy'], '提前响铃以后钟照走到底');
  a.deepEqual([r.two[0], r.two[1], r.two[3]], [true, true, 1], '第 2 条：扑到最后一帧才放倒'); a.ok(Math.abs(r.two[2] - 3) < .3, `第 2 条：要躺 3 秒，躺了 ${r.two[2]}`); a.deepEqual(r.three, ['pin', 0, true, 1, true], '第 3 条：按住'); a.deepEqual(r.threeAfter, [true, true], '第 3 条：松开接着追');
  a.deepEqual(r.swap, [8, true, true, true], '车满了换货：一件珠宝换下八捆钞票'); a.equal(r.sack, 'sack', '扛得起钱袋'); a.deepEqual(r.grab, [1, 1, 1, 1, 1, null, true], '被扑住再挣脱：钩子和事件各一次、扣一条命、松开以后有一会儿抓不着');
  a.deepEqual(r.same, [true, true], '同一个种子两次进场一模一样'); a.deepEqual(g.errors, []); a.deepEqual(r.none[1].filter((k) => !LATER.events.includes(k)), [], '底座的事件都发得出来');
});

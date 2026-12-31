// 车厢换货：node --test tools/slots.test.mjs
import t from 'node:test'; import a from 'node:assert/strict'; import {plan} from '../src/game/slots.js';
const C=(type,slots,value,x={})=>({type,slots,value,...x}), cash=()=>C('cash',1/8,140), gold=()=>C('gold',.5,900);
t('空着直接装',()=>a.deepEqual(plan([],12,cash()),{pick:[],lose:0}));
t('96 捆正好 12 格',()=>{let r=12;for(let i=0;i<96;i++){a.ok(plan([],r,cash()));r-=1/8}a.equal(r,0);});
t('金条换 4 捆钞票',()=>{const c=Array.from({length:96},cash),p=plan(c,0,gold());a.equal(p.pick.length,4);a.equal(p.lose,560)});
t('钞票换不下金条',()=>a.equal(plan(Array.from({length:24},gold),0,cash()),null));
t('镇店货强装，踢最便宜的',()=>{const c=[...Array.from({length:22},gold),...Array.from({length:8},cash)],p=plan(c,0,C('trophy',4,12000,{trophy:true}),{force:true});a.equal(p.pick.filter(q=>q.type==='cash').length,8);a.equal(p.pick.filter(q=>q.type==='gold').length,6)});
t('镇店货不被踢',()=>a.equal(plan([C('trophy',4,100,{trophy:true})],0,gold()),null));
t('老物件不占格',()=>a.deepEqual(plan([gold()],0,C('relic',0,0,{free:true})),{pick:[],lose:0}));
t('最多 12 件：第 13 件换最便宜的',()=>{const c=[...Array.from({length:11},gold),cash()],p=plan(c,3,C('watch',.5,1600),{max:12});a.equal(p.pick.length,1);a.equal(p.pick[0].type,'cash')});
t('最多 12 件：更便宜的不收',()=>a.equal(plan(Array.from({length:12},gold),3,cash(),{max:12}),null));
t('整批算：一袋金币 1 格换 8 捆',()=>{const p=plan(Array.from({length:96},cash),0,C('coin',1,1400));a.equal(p.pick.length,8)});
t('rest：第一件亏、整趟赚',()=>{const c=[C('pallet',8,8000)];a.equal(plan(c,0,gold()),null);a.ok(plan(c,0,gold(),{rest:Array.from({length:15},gold)}))});
t('随机：腾出的总够，踢的总比进来的便宜',()=>{for(let i=0;i<4000;i++){const c=Array.from({length:3+i%20},()=>[cash,gold,()=>C('coin',1,1400*(1+Math.random())),()=>C('painting',4,9000*Math.random())][Math.random()*4|0]()),room=Math.random()*2,n=C('x',[.125,.5,1,4,8][i%5],Math.random()*14000),p=plan(c,room,n);if(!p)continue;const g=p.pick.reduce((s,q)=>s+q.slots,0);a.ok(room+g>=n.slots-1e-6);if(p.pick.length)a.ok(p.lose<n.value);a.equal(new Set(p.pick).size,p.pick.length)}});

/** 穷举：4 种货随便装 0–6 件 × 空几格 × 来什么货，每一种都和“把所有踢法试一遍”的最优解比 */
t('穷举换货：该换的都换，踢得合法，和最优解比不吃亏', () => {
  const T = [cash, gold, () => C('coin', 1, 1400), () => C('painting', 4, 9000)], news = [cash, gold, () => C('coin', 1, 1400), () => C('watch', .5, 1600), () => C('painting', 4, 9000), () => C('jewel', 1, 3200), () => C('pallet', 8, 14000)];
  let all = 0, worse = 0, regret = 0, sum = 0; const go = (c, i) => { if (c.length) try1(c); if (c.length < 6) for (let k = i; k < T.length; k++) go([...c, T[k]()], k); };
  const try1 = (c) => { for (const room of [0, .125, .5, 1, 3]) for (const N of news) {
    const it = N(), p = plan(c, room, it), need = it.slots - room; let best = Infinity; for (let m = 0; m < 1 << c.length; m++) { let s = 0, v = 0; for (let b = 0; b < c.length; b++) if (m >> b & 1) { s += c[b].slots; v += c[b].value; } if (s >= need - 1e-6 && v < best) best = v; }
    all++; if (!p) continue; a.ok(p.pick.reduce((s, q) => s + q.slots, 0) >= need - 1e-6); a.ok(new Set(p.pick).size === p.pick.length && p.pick.every((q) => c.includes(q))); a.ok(p.lose < it.value); a.equal(p.lose, p.pick.reduce((s, q) => s + q.value, 0));
    if (p.lose > best) worse++; regret += p.lose - best; sum += it.value; } };
  go([], 0); a.ok(all > 7000); a.ok(worse / all < .005, `${worse} 次比最优解多踢`); a.ok(regret / sum < .001);
});

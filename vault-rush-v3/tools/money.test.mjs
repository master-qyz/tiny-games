// 货值、钱包和价签都拿独立的旧数做对照，再跑一整单核实界面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ECO, CASH, FINALE, KIT } from '../src/data/tune.js';
import { LOOT } from '../src/data/loot.js';
import { SHOPS, PLAZA } from '../src/data/street.js';
import { GEAR, LADDER } from '../src/data/gear.js';
import { notesOf, price } from '../src/game/eco.js';
import { bountyPay } from '../src/game/night.js';
import { Take } from '../src/heist/take.js';
import { fresh, SCHEMA } from '../src/game/fresh.js';
import { KEY, BAK, parse, read, readBak, write, toCode, fromCode, toFile, fromFile } from '../src/game/save.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { cashOf, writeWar, readWar } from '../src/game/war.js';
import { money, fmtIn } from '../src/core/util.js';
import { launch } from './sim/page.mjs';
import { drive } from './bot-escape.mjs';

const entry = {backpack:[5500,10500,15500,23500,35000,45000,51000,63500],gloves:[10500,16000,24000,44000,52000,68500],shoes:[8500,21500,43000,53000,74500],flash:[14500,33000,72500]};
const shops = {"garage": [0, 1100000], "noodle": [40000, 200000], "tea": [200000, 530000], "grocer": [280000, 880000], "barber": [280000, 990000], "laundry": [455000, 1600000], "gallery": [610000, 1650000], "club": [800000, 3250000]};
const plaza = {"lamp": 100000, "chess": 100000, "grill": 190000, "line": 100000, "lantern": 240000, "candy": 320000, "toycar": 480000, "tree": 480000, "teatable": 800000, "dance": 1050000};
const old = { cash:140,gold:900,coin:1400,bond:800,watch:1600,ledger:2600,diamond:5200,jewel:3200,painting:9000,pallet:14000,statue:46000,trophy:12000,atm:9000,safe:4875,piano:11000,brick:1120,junk:336,nest1:1120,nest2:2240,nest3:3360,nest4:5600,nest5:10080 };
test('十处六章三档，同章同价，后面只换更大的面额',()=>{
  assert.equal(ECO.FACE,400/140);assert.equal(CASH,8);assert.equal(Object.keys(ECO.base).length,10);
  for (const [k,v] of Object.entries(old)) assert.ok(Math.abs(LOOT[k].value/v/ECO.FACE-1)<=.03,k);
  for(const id in ECO.base)for(let ch=1;ch<=6;ch++)for(let tier=1;tier<=3;tier++){
    const notes=notesOf(ch),take=new Take({run:{place:{id},notes,kit:{has:{}}},mods:{call(){}}});
    assert.ok(notes>=400&&notes<=500&&notes>=notesOf(ch-1));assert.equal(take.price('cash'),notes);assert.equal(take.price('gold'),Math.round(6.5*notes));
  }
  assert.equal(notesOf(1,true),200);assert.deepEqual(ECO.notes,[400,400,400,400,405,480]);
  for(const [i,stock] of ECO.opening.entries()){const d=fresh(5);d.stat.runs=i;const r=createRun(d);assert.equal(r.notes,200);assert.equal(r.mult,undefined);assert.equal(r.hand.total,r.hand.items.reduce((v,x)=>v+x.value,0));assert.ok(r.hand.total<=stock.cash*200+stock.gold*1300+stock.coins*2000);
    if(!i){assert.equal(r.hand.total,10300);assert.deepEqual(r.hand.items.map(x=>[x.type,x.n]),[['cash',16],['till',6],['sack',1],['gold',3]])}}
});
test('价签最多三位有效数字，逐级核对，章预算不变',()=>{
  const check=(v,was)=>{
    assert.equal(+v.toPrecision(3),v);if(!was)return assert.equal(v,0);
    const goal=was*8,step=5*10**(Math.floor(Math.log10(goal))-2);
    assert.equal(v%step,0);assert.ok(Math.abs(v-goal)<=step/2,was+' → '+v); // 同时得是最近的 0 或 5 档
    assert.ok(Math.abs(v/goal-1)<=.025,was+' → '+v);
  };
  const before={"backpack":[1800,2500,3250,4250,6000,8000,10000,14000,19000,25000,32500,45000],"gloves":[2500,3500,5000,7000,10000,15000,22500,30000,45000,65000],"exo":[2500,3250,4250,5500,7500,9500,13000,17000,22500,30000,37500,50000],"shoes":[3250,4750,7000,10000,15000,22500,32500,47500],"jammer":[3000,4000,5500,7000,9500,12000,17000,22500,30000,40000],"flash":[4000,7000,13000,22500,40000],"vest":[6000,12000,25000,50000],"cargo":[2500,3500,4500,5500,7500,9500,13000,16000,20000,27500,35000,47500,60000,80000],"engine":[3500,4750,6500,9500,13000,18000,25000,35000,50000,70000],"armor":[3000,4250,6000,8500,12000,17000,22500,32500,47500,65000],"tires":[4500,7000,11000,18000,30000,45000],"nitro":[5000,6500,9000,12000,16000,22500,30000,40000]};
  for (const [id,g] of Object.entries(GEAR)) {assert.equal(g.price.length,before[id].length);g.price.forEach((v,i)=>check(v,(i===0&&id==='backpack'?1000:i===0&&id==='shoes'?1500:(entry[id]?.[i] ?? before[id][i]*5)/5)))}
  for(const [id,s] of Object.entries(SHOPS))s.price.forEach((v,i)=>check(v,shops[id][i]/8));
  for(const [id,p] of Object.entries(PLAZA))if(p.price)check(p.price,plaza[id]/8);
  const d=fresh(0);d.street.shops.tea=2;for(let ch=1;ch<=8;ch++){
    d.story.ch=ch;check(price(d,'shop:tea'),[69562.5,90000,144000,216000,345000,540000,95400,540000][ch-1]);
    check(price(d,'fest'),[18000,30000,48000,72000,115000,180000,180000,180000][ch-1]);
  }
  d.story.ch=7;
  for(const [id,p] of Object.entries({garage:1150000,noodle:765000,tea:765000,grocer:925000,barber:1050000,laundry:1700000,gallery:1750000,club:3400000})){
    d.street.shops[id]=2;assert.equal(price(d,'shop:'+id),p,id);
  }
  d.story.ch=4;assert.equal(price(d,'shop:gallery'),1750000);
  d.story.ch=5;assert.equal(price(d,"shop:club"),3400000);
  for(const [i,was] of [77300,171000,234000,369000,475000,767500].entries()){
    const now=LADDER.filter(x=>x.ch===i+1).reduce((n,x)=>n+x.price,0);assert.ok(Math.abs(now/was/8-1)<=.01,'第 '+(i+1)+' 章');
  }
  assert.deepEqual([1,2,3,4,5,6].map(ch=>LADDER.filter(x=>x.ch===ch).reduce((s,x)=>s+x.price,0)),[618000,1368500,1876500,2950000,3800000,6140000]);
  assert.deepEqual(ECO.purse,[79000,175000,240000,360000,475000,750000].map(n=>n*8));
});
test('109 级装备逐级核价，开店、升级和广场按新价',()=>{
  const gear={"backpack":[8000,17000,25000,37500,56000,72000,81500,100000,150000,200000,260000,360000],"gloves":[17000,25500,38500,70500,83000,110000,180000,240000,360000,520000],"exo":[20000,26000,34000,44000,60000,76000,105000,135000,180000,240000,300000,400000],"shoes":[12000,34500,69000,85000,120000,180000,260000,380000],"jammer":[24000,32000,44000,56000,76000,96000,135000,180000,240000,320000],"flash":[23000,53000,115000,180000,320000],"vest":[48000,96000,200000,400000],"cargo":[20000,28000,36000,44000,60000,76000,105000,130000,160000,220000,280000,380000,480000,640000],"engine":[28000,38000,52000,76000,105000,145000,200000,280000,400000,560000],"armor":[24000,34000,48000,68000,96000,135000,180000,260000,380000,520000],"tires":[36000,56000,88000,145000,240000,360000],"nitro":[40000,52000,72000,96000,130000,180000,240000,320000]};
  const sum = a => a.reduce((s,v)=>s+v,0);
  for(const [k,v] of Object.entries(gear)){
    const g = GEAR[k].price; assert.equal(sum(g),sum(v),k);
    assert.deepEqual(g,v,k);
  }
  assert.equal(LADDER.length,109);
  for(const [id,p] of Object.entries(shops))assert.deepEqual(SHOPS[id].price,p,id);
  for(const [id,p] of Object.entries(plaza))assert.equal(PLAZA[id].price,p,id);
  assert.ok(Math.abs((sum(LADDER.map(x=>x.price))+sum(Object.values(shops).flat())+sum(Object.values(plaza)))/21213500/1.6-1)<=.015);
});
test('委托奖金不跟价签凑整',()=>{
  assert.equal(bountyPay({place:'central',tier:2,bounty:'twelve'}),160000);
});
test('所有现金价签中英文都能还原到元，差一元就得显示出区别',()=>{
  const d=fresh(0),tags=new Set(LADDER.map(x=>x.price));
  for(let ch=1;ch<=8;ch++){
    d.story.ch=ch;tags.add(price(d,'fest'));
    for(const id in SHOPS)for(let i=0;i<3;i++){d.street.shops[id]=i;tags.add(price(d,'shop:'+id))}
    for(const id in PLAZA)tags.add(price(d,'plaza:'+id));
  }
  for(const p of tags)if(p>0)for(const en of [false,true]){
    const s=fmtIn(en,p),[,v,u]=/^([0-9,.]+)([万亿KMB]?)$/.exec(s);
    assert.equal(Math.round(Number(v.replaceAll(',',''))*({'':1,万:1e4,亿:1e8,K:1e3,M:1e6,B:1e9}[u])),p,s);
    assert.notEqual(fmtIn(en,p-1),s,p+' 差一元');
  }
});
test('万、亿、千、百万、十亿的边界和负号',()=>{
  assert.deepEqual([50,1000,6500,9999].map(v=>money(v)),['$50','$1,000','$6,500','$9,999']);
  for(let v=1;v<50;v++)for(const n of [v,-v])assert.doesNotMatch(money(n),/[$0-9]/);
  assert.match(money(-10000),/^-\$(1万|10K)$/);
  assert.deepEqual([9999,10000,999000,1000000,3246000,49389999,99995000,100000000,120000000,-10000,-3246000].map(v=>fmtIn(false,v)),['9,999','1万','99.9万','100万','324万','4,938万','9,999万','1亿','1.2亿','-1万','-324万']);
  assert.deepEqual([999,1000,9999,999999,1000000,1200000000,-65000].map(v=>fmtIn(true,v)),['999','1,000','9,999','999K','1M','1.2B','-65K']);
});
const store=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
for(const v of [1,2,3])test('第 '+v+' 版的主档、备份、码和文件只换一次，升下一级还差一样多的单数',()=>{
  const d=fresh(4);d.v=v;d.cash=1100;d.earned=135000;d.stat.runs=43;d.stat.bestHaul=21000;d.stat.pay=Array.from({length:40},(_,i)=>[1,0,1,8200+i,95,1.4]);
  d.places.corner={best:11111};d.street.owe=1200;d.night.cards=[{id:'a',place:'corner',pay:3000,bounty:'forty',seed:33}];d.chain={n:2,total:10000};
  d.wars=[{best:12000,mine:{pts:830}}];d.street.snap={place:'corner',ch:1,tier:1,no:43,lines:[{type:'cash',value:4270}],gross:4270,lost:427,net:3843,total:3943,nearCash:100,job:{v:300}};
  d.street.show=[{k:'bill',snap:structuredClone(d.street.snap)}];
  const disk=store();disk.setItem(KEY,JSON.stringify(d));const next=read(disk).d;assert.equal(read(disk).d.cash,8800);
  assert.equal(write(disk,next),true);
  for(const a of [parse(d),next,readBak(disk),read(disk).d,parse(next),fromCode(toCode(d)),fromFile(toFile(d).text),fromFile(toFile(next).text)]){
    assert.equal(a.v,SCHEMA);assert.equal(a.cash,8800);assert.equal(a.earned,1080000);assert.equal(a.street.owe,9600);assert.equal(a.stat.bestHaul,168000);assert.equal(a.places.corner.best,88888);
    assert.deepEqual(a.stat.pay,d.stat.pay.map(([c,p,t,n,s,k])=>[c,p,t,n*8,s,k]));assert.equal(a.chain.total,80000);assert.equal(a.wars[0].mine.pts,830);assert.equal(a.wars[0].best,96000);
    assert.deepEqual(a.night.cards,[{...d.night.cards[0],pay:24000}]);
    for(const x of [a.street.snap,a.street.show[0].snap]){assert.equal(x.gross,Math.round(10000*ECO.FACE));assert.equal(x.lines[0].value,x.gross);assert.equal(x.net,30744);assert.equal(x.total,31544);assert.equal(x.mult,undefined)}
    assert.equal(Math.ceil((price(a,'gear:backpack')-a.cash)/2400),Math.ceil((8000-d.cash*8)/2400));
  }
  disk.setItem(KEY,'{');assert.equal(read(disk).d.cash,8800);assert.ok(disk.getItem(BAK));
});
test('大级退旧钱后换算，拆工地再退新钱，坏档不抛错',()=>{
  const d=fresh(1);d.v=1;d.gear.backpack=1;d.stat.runs=1;d.street.shops.tea=1;d.street.build=[{k:'shop',id:'tea',to:1}];
  const a=parse(d);assert.equal(a.seen['up:back'],(3500-1800)*8);assert.equal(a.cash,13600+SHOPS.tea.price[0]);assert.equal(parse(a).cash,a.cash);
  for(const junk of [null,'',-1,{},[null],{no:-1,place:'???',lines:[null],gross:8,net:3}]){const x=fresh(3);x.v=3;x.stat.pay=[junk];x.street.snap=junk;x.street.show=[junk];x.night.cards=[junk];x.cash=Infinity;assert.equal(parse(x).cash,0)}
});
test('旧战书的千分比分能读回，新版写出来分数一样',()=>{
  const code='40000-0FC00-G0000-0007T-0F0TR',d=fresh(0);d.stat.runs=10;d.relics.home.pot=1;assert.equal(readWar(code).war.score.pts,1000);
  const r=createRun(d,{place:'corner',kind:'bank',seed:123},{force:{tier:1,relic:null}});r.cargo=[{type:'gold',value:r.par}];r.used=60;
  assert.equal(readWar(writeWar(r)).war.score.pts,1000); // 短码的版本号会随战书改版升，只认分数
  assert.equal(cashOf(readWar(code).war),r.cargo[0].value);
});
test('整柜连壳多卖两成半，大堂提款机按货单八折',()=>{
  assert.equal(KIT.jack.boxK,1.25);assert.equal(KIT.jack.atmK,.8);
  assert.equal(LOOT.diamond.value*KIT.jack.boxK,18500);assert.equal(LOOT.atm.value*KIT.jack.atmK,20480);
});
test('扫描金额常数，不足一千要说明用途',()=>{
  // 白名单按文件和字段限定。地图、货单和伙伴表里的 cash 是捆数，教学、礼物是阶段或出场时间，车库先除过 CASH。
  const exempt={'street/show/lanterns.js':'gift','heist/stack.js':'cash','heist/items.js':'cash','heist/mods/coach/first.js':'money','game/state.js':'gift','game/settle.js':'gift','ui/pick.js':'gift','hub/garage.js':'cash','data/special.js':'cash','data/tune/story.js':'cash','data/tune/special.js':'cash','data/tune/kit.js':'cash cost','data/tune/eco.js':'bounty','game/eco.js':'price','data/tune/escape.js':'lost','data/tune/chase.js':'lost','escape/escape.js':'gross'};
  // 前两项是模型池容量。cost 是动作耗时，bounty 是经验，技能 price 是点数，lost 是距离或计时，gross < 1 判空。
  const files=readdirSync('src',{recursive:true}).filter(f=>f.endsWith('.js')),bad=[];
  for(const f of files)for(const line of readFileSync('src/'+f,'utf8').split('\n'))for(const m of line.split('//')[0].matchAll(/\b(cash|pay|money|gift|debt|price|pocket|bonus|lost|earned|bounty|owe|cost|paid|gross|net|nearCash|stuntCash|bestHaul|refund|repair|purse|mouth|reward|wallet)\b\s*(?:[:<>(]|[+*/<>=-]?=)\s*([1-9]\d{0,2})\b/g)){
    if(m[1]==='cash'&&(f.startsWith('data/maps/')||f==='data/tune/eco.js'&&/stock:|nooks:/.test(line)))continue; // 配货分
    if(!(exempt[f]||'').split(' ').includes(m[1]))bad.push(f+' '+m[0]);
  }
  // 另查招贴和手写文案；排除正则替换里的 $1、$2 捕获组。
  for(const f of files)for(const line of readFileSync('src/'+f,'utf8').split('\n')){
    if(/(?:买入|卖出|售价|罚款|赔偿|奖金|赏金|现金|\$)\s*[1-9]\d{1,2}(?![\d.,万亿KMB%])/.test(line.split('//')[0]))bad.push(f+' '+line.slice(0,40));
  }
  assert.deepEqual(bad,[]);
});
test('真实银行和公路跑完整单，逐次看界面写出的金额，再把小票逐行相加',async t=>{
  const g=await launch({params:'debug&fresh&q=low&noloop&norender'}),V=__vr;V.ui.instant=true;
  const amounts=[],watch=s=>{for(const m of String(s).matchAll(/\$([\d,]+(?:\.\d+)?)([万亿KMB]?)/g))amounts.push(Number(m[1].replaceAll(',',''))*({'':1,万:1e4,亿:1e8,K:1e3,M:1e6,B:1e9}[m[2]]))};
  // happy-dom 不排版，直接看节点写入，连中途消失的飘字也看。
  for(const proto of [window.Node.prototype,window.Element.prototype,window.HTMLElement.prototype,window.Text.prototype]){
    const d=Object.getOwnPropertyDescriptor(proto,'textContent');if(d?.set){Object.defineProperty(proto,'textContent',{...d,set(s){watch(s);d.set.call(this,s)}});t.after(()=>Object.defineProperty(proto,'textContent',d))}
  }
  const add=document.createTextNode;document.createTextNode=function(s){watch(s);return add.call(this,s)};t.after(()=>{document.createTextNode=add});
  try{
    // 运钞车进货按到手预算，车尾交互牌仍要报整捆票面。
    const {default:Armored}=await __imp('/src/heist/mods/night/armored.js');
    const S={level:{map:{},val:id=>LOOT[id].value},run:{notes:400},player:{room:()=>true},interact:{add(t){this.target=t},busy(t,v){t.val=v}}};
    const truck=Object.assign(Object.create(Armored.prototype),{S,sh:{n:12},st:'here',men:[]});truck._target();
    for(const held of [false,true]){S.player.held=held;const t={};S.interact.target.ready(t);assert.equal(t.val,400)}
    for(const name of ['core','bank','road'])await __imp('/tools/bots/'+name+'.js');
    const {lines,mountResult}=await __imp('/src/street/ui/result.js'),check=s=>{
      const rows=lines(s);assert.equal(s.mult,undefined);assert.equal(rows.find(x=>x.k==='gross').subtotal,s.gross);assert.equal(s.retained,Math.round((s.gross-s.lost)*s.kept));assert.equal(s.net,s.retained);assert.equal(rows.find(x=>x.paid).subtotal,s.net);
      assert.equal(rows.reduce((v,x)=>v+x.v,0),s.total);assert.equal(s.net+s.nearCash+s.stuntCash+s.bonus.filter(x=>x.over).reduce((v,x)=>v+x.v,0)+(s.job?.v||0),s.total);
    };
    await t.test('精派只登记加价行，不改车上原数',async()=>{
      const {default:Few}=await __imp('/src/heist/mods/sign/few.js'),whole={mul:1,bonus:0,lines:[]},run={kit:{signs:['fine']},cargo:[{type:'gold'}]};
      Few.prototype.tally.call({S:{run,van:{value:2600}}},whole);assert.equal(whole.mul,1);assert.deepEqual(whole.lines.map(b=>[b.id,b.v,b.over]),[['fine',260,true]]);
    });
    await t.test('小活一二三的得手和失手小票，逐行相加等于入账',()=>{
      for(const mini of ['mini1','mini2','mini3'])for(const ok of [true,false]){
        const d=fresh(0);d.story.ch=7;d.stat.runs=60;
        const r=createRun(d,{kind:'mini',place:'zero',script:{mini},seed:5});r.escaped=r.miniOk=ok;
        const s=settle(d,r).snap,rows=lines(s);assert.equal(s.mini,mini);assert.equal(s.ok,ok);
        assert.equal(s.total,ok?Math.round(FINALE.miniPay*r.par):0);assert.equal(d.cash,s.total);
        assert.ok(rows.every(x=>Number.isFinite(x.v)));assert.doesNotMatch(rows.map(x=>x.t).join(' '),/NaN/i);
        assert.equal(rows.reduce((n,x)=>n+x.v,0),s.total);
      }
    });
    for(const ok of [true,false]){
      const d=fresh(0),r=createRun(d);r.cargo=[{type:'gold',value:65000,n:10}];r.spilled=[{type:'cash',value:1000}];r.whole={mul:1.1,bonus:0,lines:[{v:6600}]};r.lost=5099;r.escaped=ok;r.busted=!ok;r.nearCash=440;r.stuntCash=120;r.stars=2;
      const snap=settle(d,r).snap;check(snap);check({...snap,bonus:snap.bonus.filter(b=>b.over)}); // 只有倍率没附文字，也能算平
    }
    const save=fresh(0),seed=5;save.stat.runs=save.stat.wins=1;save.seen.escape=1;
    await V.debug.start({place:'corner',ch:1,tier:1,gear:'fair',relic:null,save,seed});const run=V.cur.run,hud=V.cur.hud,bank=__botRun({skill:'good',seed});assert.ok(bank.ended&&!bank.busted);
    globalThis.__enter=async()=>{V._res=null;await V.go('escape',{run});globalThis.roadHud=V.cur.hud;return run};
    const road=await drive({skill:'normal',seed});assert.ok(road.done);assert.deepEqual(road.errors,[]);
    const wallet=structuredClone(V.state.d),before=wallet.cash,s=settle(wallet,run).snap;check(s);assert.equal(wallet.cash-before,s.total);assert.equal(hud.e.total.textContent,money(s.gross,true));assert.equal(roadHud.cash.textContent,money(s.gross-s.lost,true));assert.equal(s.net,s.gross-s.lost);
    const ticket=mountResult({el:document.body,state:{d:save},audio:V.audio,focusTo(){}},{snap:s,live:false,done(){}});
    const amount=node=>Number(node.textContent.replaceAll(',','').replace('−','-').replace('$',''));
    const rows=[...ticket.el.querySelectorAll('.r-lines .r-line:not(.gross) > b.num')].map(amount), paid=amount(ticket.el.querySelector('.r-total > b'));
    assert.equal(amount(ticket.el.querySelector('.r-lines .gross > b')),s.gross);assert.equal(amount([...ticket.el.querySelectorAll('.r-lines .gross > b')].at(-1)),s.net);
    assert.equal(rows.reduce((a,b)=>a+b,0),paid);assert.equal(paid,s.total);ticket.dispose();
    t.diagnostic('界面小票 '+rows.join(' + ')+' = '+paid);
    const small=fresh(0), r=createRun(small);r.cargo=[{type:'gold',value:6500}];r.escaped=true;r.lost=9;r.nearCash=29;r.stuntCash=8;
    const snap=settle(small,r).snap;check(snap);assert.equal(snap.nearCash,21);assert.equal(snap.stuntCash,8);
    assert.equal(small.cash,snap.total);
    const legacy=fromFile(readFileSync('tools/fixtures/file-4.json','utf8'));
    for(const [d,ticket] of [[small,snap],[legacy,legacy.street.snap]]) {
      const paper=mountResult({el:document.body,state:{d},audio:V.audio,focusTo(){}},{snap:ticket,live:false,done(){}});
      const visible=[...paper.el.querySelectorAll('.r-lines .r-line:not(.gross) > b.num')].map(amount);
      assert.ok(visible.every(x=>Number.isFinite(x)&&(!x||Math.abs(x)>=50)));assert.equal(visible.reduce((a,b)=>a+b,0),ticket.total);paper.dispose();
    }
    assert.ok(amounts.length>50);assert.deepEqual(amounts.filter(v=>v!==0&&v<50),[]);t.diagnostic('金额写入 '+amounts.length+' 次，最小非零 '+Math.min(...amounts.filter(Boolean))+'，货值 '+s.gross+'，到手 '+s.total);
  }finally{await g.close()}
});

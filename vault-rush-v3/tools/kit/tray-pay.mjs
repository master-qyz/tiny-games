// 模拟页真打。node tools/kit/tray-pay.mjs [局数] [组别] [银行] [起始序号]，一行一局。
// 同一银行里每十二副轮完一次背包 × 茶盘等级，各组用同一手牌和同一个撤离司机。
import { launch } from '../sim/page.mjs';
import { loadBots } from '../drive.mjs';
import { BANKS } from '../bot-escape.mjs';
import assert from 'node:assert/strict';
const [, , rounds=24, groups='solo,tray,bag,empty,wok,tramp,jack,hammer,pack,duo', banks=BANKS.join(','), start=0] = process.argv;
const g = await launch({params:'debug&fresh&noloop&norender&nobatch&q=low',w:480,h:320}), V=globalThis.__vr;
try {
  await loadBots(g.page,['bank','road']);
  const {relay}=await __imp("/tools/kit/relay.js");
  const {Delivery} = await __imp('/tools/kit/delivery.js'), {fairGear}=await __imp('/src/game/eco.js'), {fresh}=await __imp('/src/game/fresh.js'), {settle}=await __imp('/src/game/settle.js');
  const {BAG}=await __imp('/src/data/gear.js'), {LOOT}=await __imp('/src/data/loot.js'), {KIT:{tray:K}}=await __imp('/src/data/tune.js');
  const packJobs=['cash','nook','box','jewel','key','lock'];
  const nop=()=>{}, hz=20;
  // bag 是默认空道具司机，手搬和镇店货照常。pack 限背包货，duo 加盘也不手搬大件，solo 只端盘，empty 只手搬。
  class Runner extends Delivery {
    constructor(S,group) {
      super(S,['pack','duo'].includes(group) ? {only:packJobs} : group==='empty' ? {only:['gold','coin','painting','pallet','statue','trophy']} : {});
      this.meet=group.startsWith('crew+'); this.both=group.includes('+'); this.solo=group==='solo'; this.regular=group==='tray' || group.includes('+'); this.loads=[]; this.bed=S.mods.list.find(m=>m.id==='kit/tramp');
      // 原本会自动进包的地面零钱也别捡，背包容量仍是这局的真实等级。
      if (this.solo || group==='empty') S.player.canStow=S.player.room=()=>false;
      if (this.solo) this.o.only=[];
    }
    // 轮子会接着滑，到了架前轻推摇杆刹车，不在柜前来回打转。
    goto(b,x,z,o={}) {
      const ok=super.goto(b,x,z,o), P=this.S.player;
      if(ok && this.tray?.held && P.glide && P.speed>.15) { b.move.x=-P.vx*.12; b.move.y=P.vz*.12; }
      if(!ok && this.tray?.held && !this.solo && this.tray.list.length && P.vx*b.move.x-P.vz*b.move.y<0) {
        b.move.x*=.45; b.move.y*=.45; b.run=false;
      }
      return ok;
    }
    // 背包装满后，原司机会把钞票架判成没货。改按盘里剩的格数挑，顺路先端贵的。
    nextTray() {
      const S=this.S, P=S.player, t=this.tray, left=t.counter.cap-t.counter.slots, f=S.grid.distField(P.pos.x,P.pos.z);
      let best=null, score=0;
      const offer=(o,x,z,n,type)=>{
        const size=Math.ceil((o.src?.slots ?? o.item?.slots ?? LOOT[type].slots)*BAG);
        if(!n || size>left || o.locked || o.claim || S.areas.at(o.x,o.z)?.locked || this.avoid.get(o)>S.t || !S.van.accepts(S.take.sample(type))) return;
        const d=S.grid.dist(f,x,z), m=Math.min(n,Math.floor(left/size));
        // 扫完一架顺手接附近的钞票，免得端着满包再横穿大厅找金条。
        const s=!this.solo && type==='cash' && d<12 ? S.level.val(type)*m/(.25+d/6) : S.level.val(type)*m/(.6+d/3+m/K.rate+this.vd({x,z})/10);
        if(s>score) { score=s; best={o,x,z,kind:type,scoop:true,size}; }
      };
      for(const o of S.level.shelves) if(o.n>(o.res||0)) {
        const a=o.all ? Math.atan2(P.pos.x-o.x,P.pos.z-o.z) : o.yaw||0;
        offer(o,o.x+Math.sin(a)*.86,o.z+Math.cos(a)*.86,o.n-(o.res||0),o.type);
      }
      for(const l of S.items.loose) if(l.rest && !l.gone && !l.hop && !l.thrown && l.hold<=0 && K.size[l.type]) offer(l,l.x,l.z,1,l.type);
      return best;
    }
    pair(b,dt) {
      const S=this.S, P=S.player, p=P.pos, t=this.tray, home=S.van.inZone(p.x,p.z), n=t.list.length, have=n || P.bag.length;
      const end=S.alarm || S.time<(this.regular ? this.o.take+6 : this.o.leave+this.vd(p)/3+2);
      // 失手摔空还来得及补货，就别一路抱着空盘回车尾。
      if(t.fall) { if(!this.solo && !t.fall.manual && !end) this.back=false; return b; }
      if(t.warn) { b.move={x:t.tx,y:-t.tz}; b.run=true; return b; }
      if(t.blocked || S.carry.zoneFull || end && !have) {
        this.job=null; this.back=false; this.finished=true; return t.held ? this.key(b,'tray') : b;
      }
      if(this.back && !have) this.back=false;
      // 常规玩法也会搬大件。回车后重新比价，值得腾手就把盘留在车尾，送完再端。
      if(this.regular && home && !end && !have && !this.job && t.n.loaded) {
        this.o.only=['cash','nook','box','jewel','pallet','gold','painting','coin','statue'];
        const heavy=this.choose(); this.o.only=null;
        if(['pallet','gold','painting','coin','statue'].includes(heavy?.kind)) {
          this.big=this.job=heavy; this.jt=0; return t.held ? this.key(b,'tray') : b;
        }
      }
      if(this.b0!==P.bag.length || n!==this.n0) { this.b0=P.bag.length; this.n0=n; this.got=S.t; }
      const j=this.job;
      if(j) {
        const done=j.scoop ? t.packed || j.o.gone || j.o.n<=(j.o.res||0) || j.size>t.counter.cap-t.counter.slots : this.done(j);
        if(!done && (S.t-this.got>6 || Math.hypot(j.x-p.x,j.z-p.z)<1.2 && S.t-(j.near??=S.t)>2 && S.t-this.got>1.8 && !S.interact.active)) this.avoid.set(j.o,S.t+30);
        if(done || this.avoid.get(j.o)>S.t || end) this.job=null;
      }
      // 撬箱、切玻璃、开门得先腾手。取完再捡盘，离开时不丢在柜子旁边。
      if(!t.held && (!this.parked || !this.job)) {
        if(Math.hypot(p.x-t.at.x,p.z-t.at.z)>1) this.goto(b,t.at.x,t.at.z,{near:.6,run:true});
        else { this.parked=false; this.key(b,'tray'); }
        return b;
      }
      if(this.solo && S.crack.hovers.length && !end) return b;
      if(!this.back && !end && !this.job) {
        if(this.solo && t.counter.cap-t.counter.slots>=LOOT.bond.bag*BAG) {
          // 要自己撬的照样放盘按键，开箱后赶在货落地前重新端盘。
          this.o.only=['box','lock','key']; this.job=this.choose(); this.o.only=[];
        }
        if(this.both && !t.packed && (!this.wok || !this.wok.cool)) {
          this.job=this.nextTray();
          if(this.job?.kind==='cash' && P.room('cash')) this.job.scoop=false;
        }
        if(!this.job && !this.solo && P.room('cash')) {
          // 先找背包装得下的货，不为塞最后两格反复折回同一只抽屉。
          for(const u of S.level.nooks?.list||[]) if(u.items.length && !P.room(u.items[0].type)) this.avoid.set(u,S.t+5);
          // 有钻头就开门，手边有货先装，不为一把备用钥匙空跑两趟。
          const old=this.o.only; this.o.only=packJobs.filter(k=>k!=='key'); this.job=this.choose();
          if(!this.job && !have) { this.o.only=packJobs; this.job=this.choose(); }
          this.o.only=old;
        }
        if(!t.packed && (!this.job || this.solo)) {
          const near=this.nextTray();
          if(!this.job || near && (near.kind==='gold' || near.kind==='coin' || t.list.length)) this.job=near;
        }
        this.got=S.t; this.jt=0;
        if(!this.job && !have) { this.finished=true; return this.key(b,'tray'); }
      }
      if(this.back || end || !this.job) {
        if(!this.back) this.loads.push([Math.round(P.bagSlots*BAG),t.counter.slots,end?'time':t.packed && (this.solo || !P.room('cash'))?'full':'short']);
        this.back=true; this.job=null;
        if(!home) { this.dock(b,{run:!this.solo || !n || t.load<.9 || this.vd(p)>4}); if(t.lv===3 && !t.used && t._mouth() && n>3) b.throw=true; }
        return b;
      }
      const q=this.job, d=Math.hypot(p.x-q.x,p.z-q.z);
      if(q.scoop || q.kind==='cash') {
        const bank=!q.scoop && P.room('cash');
        b.action=bank && (d<1.5 || S.interact.cur?.sh?.type==='cash');
        // 远处直线能跑就跑，到货架前减速，转弯时由 goto 收脚。
        this.goto(b,q.x,q.z,{near:.25,mag:d<1?.42:1,run:!n || !this.solo && d>3});
      } else if(t.held && d<.8) {
        this.parked=true; this.key(b,'tray');
      } else {
        this.press=Math.max(0,this.press-dt); this._work(b,q,dt);
      }
      return b;
    }
    step(dt) {
      const S=this.S, P=S.player, p=P.pos, t=this.tray, b={move:{x:0,y:0}};
      if(S.phase!=='play' || P.grab || P.busy || S.crack.lock) return super.step(dt);
      // 原路回车，路过自己铺的床才按动作键。只送手里或满包，不为找床改变选货。
      const cur=S.interact.cur;
      if(this.bed && cur===this.bed.target && !cur.ride && !cur.block && !S.run.chase.took && (P.held && P.held.kind!=='tray' || !P.held && (this.home || !P.room('cash')))) {
        b.action=!S.input.btn('action').down; return b;
      }
      if(this.both) { const hand=relay(this,b,dt); if(hand) return hand; }
      if(!this.both && this.bed?.st==='pack' && !this.keys.tool && p.z>S.van.at.rear+4) return this.key(b,'tramp');
      if(this.both && t?.held && t.n.loaded && !t.list.length && !P.bag.length && !this.job && !this.parked && !t.fall) { this.finished=true; return this.key(b,'tray'); }
      if(this.big) {
        if(P.held || this.job===this.big && !this.done(this.big)) return super.step(dt);
        this.big=this.job=null;
      }
      if(t && !this.finished) return this.pair(b,dt);
      return super.step(dt);
    }
  }
  V.ui.instant=true; let index=0;
  for(let i=+start;i<+start + +rounds;i++) for(const place of banks.split(',')) {
    const ch=BANKS.indexOf(place)+1, seed=5+i*17, bag=[0,3,6,10][i%4], lv=i%3+1;
    let hand;
    for(const group of groups.split(',')) {
      if(process.env.LV && lv!==Number(process.env.LV)) continue;
      if(process.env.SKIP && +process.env.SKIP > index++) continue;
      const id=['solo','duo'].includes(group) ? 'tray' : ['empty','bag','pack'].includes(group) ? null : group, items=id?id.split('+').filter(k=>k!=='crew' && k!=='driver'):[], kit={items,seat:group.startsWith('driver+')?'driver':'rabbit',lv:Object.fromEntries(items.map(k=>[k,lv]))};
      const save=fresh(0); save.seed=seed; save.story.ch=ch; save.stat.runs=save.stat.wins=save.seen.escape=save.seen.heist=1;
      const t0=performance.now();
      await V.debug.start({save,place,ch,seed,tier:1,relic:null,gear:{...fairGear(ch),backpack:bag},kit});
      const S=V.cur,r=S.run, bot=new Runner(S,group.replace(/^driver\+/,'')), t1=performance.now();
      const deal=JSON.stringify(r.hand); assert.ok(!hand || deal===hand); hand=deal; assert.deepEqual(r.kit.items,kit.items); assert.equal(r.kit.crew[0].id,kit.seat);
      // 无画面跑表，跳过绘制、人物表情及 HUD 刷新，保留碰撞、付款和所有输入。
      S.fx.emit=S.van.van.animate=S.hud.update=S.light.update=S.people.update=S.fx.update=S._sound=nop;
      // 寻路频繁回同一货架。同一版导航网格、同一起点的距离完全相同，换网格就弃掉。
      const G=S.grid, field=G.distField.bind(G), cache=new WeakMap();
      G.distField=(x,z,r,out,bare)=>{
        const nav=G.nav(r,bare), node=G.node(nav,x,z);
        if(!cache.has(nav)) cache.set(nav,new Map());
        const m=cache.get(nav);
        if(!m.has(node)) { if(m.size>=32) m.delete(m.keys().next().value); m.set(node,field(x,z,r,null,bare)); }
        const f=m.get(node);
        if(!out || out.length!==f.length) return f;
        out.set(f); out.nav=nav; return out;
      };
      for(const a of [S.player,...S.guards.list,...S.crew.list]) if(a.ch) a.ch.animate=nop;
      let end=false, i=0; V.finishHeist=()=>{end=true};
      for(;i<hz*260 && !end;i++) {
        V.input.bot=bot.step(1/hz); V.step(1/hz);
        if(bot.solo || group==='empty') assert.equal(S.player.bag.length,0);
      }
      V.input.bot=null; assert.ok(end);
      const mine=r.cargo.filter(c=>c.by==='me').length, n=S.van.pieces, tray=r.cargo.filter(c=>c.kit==='tray').length, money=S.van.value, secs=+(i/hz).toFixed(2);
      let uses; const pairs=Object.keys(S.api.kit.next||{}), t2=performance.now(); let t3=t2;
      if(!r.busted && !process.env.BANK) { await V.go('escape',{run:r});
        const E=V.cur; E.fx.update=E.fx.emit=E.fx.blob=E.fx.glow=E.storm.aim=E.pops.update=E.pops.say=E.crowd.art.draw=E.van.model.animate=E.hud.update=E.road.update=E.backdrop.update=E.mirror.update=E._sound=E.traffic.draw=E.police.draw=E.obs.draw=nop;
        t3=performance.now(); const road=__bots.run({skill:'normal',road:'normal',seed:seed*13+7,max:140,hz,only:['road']});
        assert.deepEqual(road.errors,[]); assert.ok(road.ended); uses=E.api.roadkit?.all.map(a=>a.uses);
      }
      const s=process.env.BANK?{ok:!r.busted,total:null}:settle(structuredClone(V.state.d),r), t4=performance.now();
      const row={uses,pairs,place,seed,bag,lv,group,total:s.total,n,mine,tray,heavy:r.cargo.filter(c=>c.type==='pallet').length,trophy:!!r.chase.home,share:n?tray/n:0,trips:r.trips,secs,road:+r.roadSecs.toFixed(2),money,busted:!!r.busted,wok:bot.wok?.n,ok:s.ok,over:r.over,peak:bot.tray?.n.peak,fell:bot.tray?.n.fell,kit:r.kitUse,tool:bot.keys.tool,bed:bot.bed?.n,loads:bot.loads};
      console.log(JSON.stringify(row)); assert.deepEqual(g.errors,[]);
      if(process.env.TIMES) console.warn([t1-t0,t2-t1,t3-t2,t4-t3].map(Math.round));
    }
  }
} finally { await g.close(); }

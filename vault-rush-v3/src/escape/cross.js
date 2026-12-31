// 横街共用一张名单。侧街口先响一声，露头时还留着开氮气冲过来的时间。横向坐标以行进方向为正。
import { L } from '../i18n.js';
import { CROSS as K } from '../data/tune.js';
import { clamp, damp } from '../core/util.js';

const ORDER = ['bus','icecream','glass','fire','carts','wedding','donut','glass'];
const NAME = {
  bus:L('大巴横穿','Bus crossing'), icecream:L('冰淇淋车，躲奶油','Ice cream truck! Dodge the cream'), fire:L('给消防车让路','Yield to the fire engine'),
  wedding:L('婚车来了，钻空当','Slip between the wedding cars'), donut:L('瞄准甜甜圈，自动跳','Line up for a donut jump'), glass:L('当心玻璃','Glass ahead'), carts:L('购物车排队，抢先过','Beat the shopping carts across'),
};
const PRIZE = { bus:L('赶上末班车','Caught the last bus!'), icecream:L('免单！','On the house!'), fire:L('紧急借道','Hot pursuit!'), glass:L('玻璃保住了','Handle with care!'), carts:L('插个队','Express checkout!') };
// 码头不摆婚礼和甜点摊。换路线的相邻两趟也不能从同一样开始。
export function crossOrder(n, rookie, quay) {
  const i = n % ORDER.length, first = rookie ? (n % 2 ? 'wedding' : 'bus') : ORDER[i];
  if (rookie) return [first,first === 'bus' ? 'wedding' : 'bus'];
  const dock = ['bus','fire','glass','fire','carts','glass','bus','carts'], list = quay ? dock : ORDER, out = [];
  for (let j=0;j<list.length;j++) { const id = list[(i+j)%list.length]; if (!out.includes(id)) out.push(id); }
  return out;
}
export const lead = v => Math.max(v.v,Math.max(v.top,v.top0)*K.boost);
export function warnCross(g,z) {
  const pan = z.side*.6;
  z.told = true; z.note = 0; z.next = 0;
  if (z.kind === 'bus') g.audio.play('horn',{vol:.85,pan});
  if (z.kind === 'glass') { g.audio.play('lockhit',{pan,rate:1.45}); g.audio.play('gasp',{pan,delay:.25}); }
  if (z.kind === 'donut') { g.audio.play('goldwobble',{pan,rate:.75}); g.audio.play('whoosh',{pan,delay:.22}); }
  if (z.kind === 'wedding') g.audio.play('horn',{pan,rate:1.35});
  const sd = z.kind === 'carts' ? -z.side : z.side;
  z.title = NAME[z.kind]; if (!g.over && !g.fin.on) g.say.sign(z.title,z.kind === 'donut' ? 'up' : sd > 0 ? 'right' : 'left',K.show,(z.s-g.van.s)/Math.max(g.van.v,g.vRef),true);
}
// 车顶喇叭一边漏电一边卖冰淇淋。用已有的短铃音，故意把最后几个音走偏。
const JINGLE = [1,1.19,1.49,1.33,1.18,.94,1.02,.79];
export function sound(g,z,dt) {
  if ((z.next -= dt)>0 || z.s < g.van.s-g.van.hl || z.scattered) return;
  const n = z.note++, pan = clamp((z.bus?.x ?? z.side*g.R.half)/g.R.half,-1,1)*.6;
  if (z.kind === 'icecream') { g.audio.play('lockhit',{pan,rate:JINGLE[n%JINGLE.length],vol:.58}); z.next = n%4===3 ? K.pause : K.bell; }
  else if (z.kind === 'fire') { g.audio.play('siren',{pan,vol:n ? .9 : .62,rate:n%2 ? 1.28 : .92}); z.next = K.siren; }
  else if (z.kind === 'wedding' || z.kind === 'carts') { const cans = z.kind === 'wedding'; g.audio.play(cans ? 'clank' : 'scrape',{pan,rate:cans ? 1.45-n%3*.18 : 1.24,vol:.46}); z.next = cans ? K.cans : K.squeak; }
  else z.next = Infinity;
}
export function launchCross(T,z) {
  const g = T.g, d = -z.side, id = z.kind, size = K.size[id], bus = id==='bus', n = id==='carts' ? K.carts : id==='wedding' ? K.cars : 1;
  const t = size ? {kind:id,hl:size[0],hw:size[1],h:size[2],big:id!=='carts' && id!=='glass',dark:id!=='fire' && id!=='icecream',pools:T.art[id]} : T.types[bus ? 6+g.rng.int(0,1) : 0];
  const step = id==='carts' ? K.pitch : t.hl*2+K.gap, x = g.track.half(z.s)+t.hl-K.margin;
  z.parts = []; z.dive = 0; z.min = Infinity; z.step = step;
  for(let i=0;i<n;i++) {
    const c = T.add({ t, s:z.s, x:z.side*(x+i*step), yaw:d*Math.PI/2, cross:d, zone:z, toy:bus ? null : id, v:0, v0:K.speed[id], slot:i, vx:d*K.creep });
    if (t.big) c.mass = 6; z.parts.push(c);
  }
  z.bus = z.parts[0]; z.aim = K.aim[id]; z.speed = K.creep;
}
// 刹不住的民车先走。横穿者只看即将扫到的那条带子，车队一起刹，避免后车把前车顶回路中。
function safeSpeed(T,z,want,dt) {
  const g = T.g, v = g.van, d = -z.side, b = z.bus;
  for(const c of T.list) {
    if(c.gone || c.cross || c.wreck || Math.abs(c.s-z.s)>c.hull.es+b.hw+K.margin+c.v*K.look) continue;
    const ds = (z.s-c.s)*c.dir;
    if(ds > c.hull.es+b.hw+K.margin && c.run!==z && c.v*c.v < 2*K.brake*(ds-c.hull.es-b.hw)) continue;
    for(const a of z.parts) {
      if(a.zone!==z || a.wreck || a.gone) continue;
      const room = (c.x-a.x)*d-c.hull.ex-a.hl-K.margin;
      if(room < -K.margin-a.hl) continue;
      want = Math.min(want, Math.sqrt(2*K.brake*Math.max(0,room)), Math.max(0,room)/dt);
    }
  }
  if(v.v < K.stalled && Math.abs(v.s-z.s)<v.hl+b.hw+K.margin && (v.x-b.x)*d>b.hl) want = Math.min(want,Math.sqrt(2*K.brake*Math.max(0,(v.x-b.x)*d-b.hl-v.hw-K.margin)));
  return want;
}
export function advance(T,z,dt) {
  const g = T.g, v = g.van, b = z.bus, id = z.kind, d = -z.side, ds = z.s-v.s, eta = ds/Math.max(v.v,g.vRef*K.approach);
  if(z.cream || z.shards) slick(g,z,dt);
  if(z.flee) z.dive += dt/K.dive;
  if(id==='fire' && !z.wake && b.zone===z && b.x*d>b.hl) {
    z.wake = true;
    for(const p of g.police.list) if(!p.wreck && p.mode!=='parked' && p.s<z.s && p.s>z.s-K.wake) skid(g,p,d,K.draft);
  }
  if(z.hit || z.scattered || b.zone!==z || b.wreck || b.gone) return;
  const glass = id==='glass', stop = glass && (eta<K.freeze || z.frozen), target = z.aim-b.x*d, max = K.speed[id];
  // 到中心线前只小步挪，最后一段才加速。窄路上大巴也要在车头到达以前让开半边。
  const t = eta-(glass ? K.freeze : id==='bus' || id==='fire' ? (v.hl+b.hw)/Math.max(v.v,g.vRef*K.approach) : 0);
  let want = t<=0 || target<=0 ? max : target/t;
  if (id==='fire' || id==='bus') {
    want = target > max*t-max*max/(2*K.acc) ? max : K.creep;
    // 长车一旦过了街心就不停在中间。就算面包车临时减速，尾巴也接着让开。
    if (b.x*d+b.hl>0) want = max;
  }
  if (id==='donut' && Math.abs(ds)<v.hl+b.hw) want = Math.min(want,K.creep);
  if (stop) { z.frozen = true; want = 0; }
  z.speed = safeSpeed(T,z,clamp(want,Math.max(0,z.speed-K.acc*dt),Math.min(max,z.speed+K.acc*dt)),dt);
  if(glass || id==='carts') {
    if (!z.flee) z.crew = glass ? b.x : z.parts.at(-1).x;
    if (eta<K.dive && !z.flee) { z.flee = true; if(glass) g.audio.play('gasp'); }
  }
  if(id==='icecream' && !z.cream && eta<K.drop) {
    z.cream = true; z.toss = g.t; z.cx = b.x-d; z.y = b.t.h; z.vy = 0; z.vx = -d*K.slide; g.audio.play('slap');
  }
  if(id==='donut' && eta>0 && eta<K.hop && !v.air && !z.jump && Math.abs(v.x-b.x-b.vx*eta)<K.radius && !g.over) {
    // 孔的下沿离地一米七，提前起跳，过圈时正好到最高点。
    z.jump = true; g.mods.call('jump'); v.air = true; v.airT = 0; v.vy = v.lift = K.lift; g.audio.play('jump'); g.cam.punch(2);
  }
}
export function moveCross(g,c,dt) {
  const z = c.zone, d = c.cross, loose = z.scattered;
  if(loose) {
    const f = Math.exp(-K.roll*dt); c.vx *= f; c.vs *= f; c.spin *= f; c.yaw += c.spin*dt;
    if(Math.abs(c.x)>g.track.half(c.s) && c.x*c.vx>0) c.vx *= -K.ricochet;
  } else {
    if(!z.hit) c.vx = d*z.speed;
    else c.vx = damp(c.vx,d*c.v0,2,dt);
    c.vs *= Math.exp(-2.4*dt); c.spin *= Math.exp(-2.6*dt); c.yaw = damp(c.yaw+c.spin*dt,d*Math.PI/2,.7,dt);
  }
  c.x += c.vx*dt; c.s += c.vs*dt;
  if(c.toy==='donut') c.roll += c.vx*dt/c.hl;
  if(!c.t.dark) g.fx.glow('warm',c.s,c.x+d*(c.hl+4.5),4.6,c.yaw,1.9);
}
function skid(g,p,d,time) {
  if (p.wreck || p.mode==='parked') return;
  if(p.slip<=0) p.cash = false;
  p.slip = Math.max(p.slip,time); p.vx = d*K.gust; p.hold = 0;
  g.audio.play('policespin',{vol:.5}); g.fx.emit('smoke',p.s,p.x,.2,6,{size:.65,speed:3});
}
function slick(g,z,dt) {
  const glass = z.shards, v = g.van;
  if(!glass) {
    z.vy -= K.gravity*dt; z.y = Math.max(0,z.y+z.vy*dt); z.cx += z.vx*dt;
    if(z.y) return;
    z.vx *= Math.exp(-K.drag*dt);
    if(!z.splat && v.h<.5 && Math.abs(z.s-v.s)<v.hl+K.cream && Math.abs(z.cx-v.x)<K.cream+v.hw) {
      z.splat = true; g.hud.cream?.(); g.audio.play('slap'); g.fx.emit('smoke',v.s,v.x,1.2,11,{color:'#fff8e2',size:.5,speed:4,up:3});
    }
  }
  for(const p of g.police.list) {
    if(p.wreck || p.mode==='parked' || p.y>.5 || p.s>=v.s || p.slick===z || Math.abs(p.s-z.s)>p.hl+K.cream || Math.abs(p.x-z.cx)>p.hw+(glass ? K.size.glass[0] : K.cream)) continue;
    p.slick = z; skid(g,p,-z.side,glass ? K.flat : K.skid);
    if(glass) { g.audio.play('spike'); g.police._damage(p,1,-z.side,L('玻璃扎胎','Shredded tires')); }
  }
}
function shatter(T,c) {
  const g = T.g, z = c.zone; z.shards = z.flee = true; z.cx = c.x;
  g.fx.emit('glass',c.s,c.x,1.2,42,{speed:7,up:5,size:.21,life:1.6}); g.audio.play('glass',{vol:1.4}); g.engine.shake(.22); T._drop(c);
}
function scatter(T,z) {
  if(z.scattered) return;
  const g = T.g, r = g.rng; z.scattered = z.flee = true; g.audio.play('clank'); g.audio.play('scrape',{delay:.12});
  for(const c of z.parts) if(c.zone===z && !c.gone && !c.wreck) {
    c.vx = -z.side*r.range(.35,1.5)*K.scatter; c.vs = r.range(-1,1)*K.scatter; c.spin = r.range(-K.scatter,K.scatter);
  }
}
export function hitCop(T,p,c) {
  const g = T.g, z = c.zone;
  if(c.toy==='glass') { shatter(T,c); skid(g,p,c.cross,K.flat); p.slick = z; g.audio.play('spike'); g.police._damage(p,1,c.cross,L('玻璃扎胎','Shredded tires')); return true; }
  if(c.toy==='carts') { scatter(T,z); if(p.cart!==z) { p.cart = z; skid(g,p,c.cross,K.stun); } c.vs = p.v; c.vx = (Math.sign(c.x-p.x)||1)*K.scatter; return true; }
  return false;
}
export function hitVan(T,c,H) {
  const g = T.g, v = g.van, z = c.zone, id = c.toy, dx = v.x-c.x, sd = Math.sign(dx)||-c.cross;
  if(id==='donut' && Math.abs(dx)+v.hw<=K.radius && v.h>=c.hl-K.radius && v.h+2.1<=c.hl+K.radius && !z.hit) { z.inside = true; return true; }
  if(g.over) return false;
  z.hit = true;
  if(id==='glass') { shatter(T,c); g.loseCargo(K.glass,L('赔玻璃','Broken glass')); return true; }
  if(id==='carts' || id==='donut') {
    if(c.tapped) return true;
    c.tapped = true; const ring = id==='donut';
    if(ring) {
      v.vx = sd*K.bounce; v.push = K.push; v.v *= K.rebound; c.vx = -sd*K.bounce;
      g.fx.emit('confetti',c.s,H.x,1.7,42,{speed:8,up:6,size:.24}); g.audio.play('goldwobble');
    } else { scatter(T,z); c.vx = -sd*K.scatter; c.vs = v.v; v.v *= K.nudge; g.audio.play('clank'); }
    g.crash({dmg:ring ? K.sugar : K.cartHit,loss:0,shake:ring ? .48 : .12,at:[H.s,H.x,1],n:H,side:-sd,light:true,what:'cross',v:v.v,o:c}); return true;
  }
  return false;
}
// 车尾出线才结账，不能车头刚进空当就拿了钱。车队和购物车整串只算一次。
export function passCross(g,c,ax,as) {
  const z = c.zone, v = g.van;
  if(z.hit || z.paid || as>0 || z.scattered) return;
  if(ax>=0) z.min = Math.min(z.min,ax);
  if(Math.abs(c.s-v.s)<v.v/15 && c.toy==='wedding' && c.slot<K.cars-1 && (c.x-v.x)*c.cross>0 && (c.x-v.x)*c.cross<z.step) z.gap = true;
}
export function payCross(g,z) {
  if(z.hit || z.paid || g.over || !z.bus || g.van.s<z.s+g.van.hl+z.bus.hw) return;
  z.paid = true;
  if(z.inside) { g.stunt(L('甜甜圈穿心！','Hole in one!'),K.donut,g.van.x); g.slow(...K.slow); }
  else if(z.gap) g.stunt(L('半路插花','Wedding crasher'),K.wedding,g.van.x);
  else if(z.min<K.close && PRIZE[z.kind]) g.stunt(PRIZE[z.kind],K.prize,g.van.x);
}

// 锤头贴着车身扫过，车走原来的翻滚和连环追尾，抛出去的路障用刚体自己的位置算第二击。
import { clamp } from '../../../core/util.js';
import { ROADKIT as K } from '../../../data/tune.js';
import { L } from '../../../i18n.js';
import { CAR, COP } from '../../hull.js';
import { driver } from './kitArt.js';
const H = K.hammer, PI = Math.PI, unit = x => clamp(x,0,1);
const flat = L('一锤定音','Hammer time'), chain = L('隔车打车','Bank shot');
function toss(A,b,vs,vx,sd) {
  const E = A.E;
  if (b.wreck) { // 二级能把堵在眼前的残骸重新打出去
    b.still = false; b.w.set(0,0,sd*H.roll);
  } else if (b.type === COP) A.flip(b,flat);
  else if (b.type === CAR) {
    if (b.zone) {
      b.zone.hit = true; b.zone.flee = true;
      if (b.toy === 'glass') { E.audio.play('glass'); E.fx.emit('glass',b.s,b.x,1,H.shards,K.spark); }
      // 横穿物的模型原本由横街另外转正。翻车时 cross 会清零，先把这一次转向记在车身上。
      if (b.toy === 'glass' || b.toy === 'donut') { const hl = b.hl; b.hl = b.hw; b.hw = hl; b.yaw = 0; }
    }
    E.traffic.fling(b,vs,vx,H.up,sd);
  } else {
    b.dead = b.gone = true;
    E.bodies.add(b.pool,b.s,b.x,b.y+b.hh,{vs,vx,vy:H.up,spin:H.roll,lift:b.hh,scale:b.scale,yaw:b.yaw,onstep:A.chip});
    E.mods.call('flung',b); return;
  }
  b.vs = vs; b.vx = vx; b.vy = H.up; b.hit = H.hit; b.w.set(0,0,sd*H.roll);
}
// 击飞的路障只结算一次；三级在二次碰撞处炸出礼花，让左右追兵也打滑。
export function chipHit(A,b) {
  const E = A.E;
  if (E.over || b.t>H.flight) { b.onstep = null; return; }
  for (const c of E.solid.A) {
    const h = c.hull;
    if (c.gone || c.wreck || c.type!==CAR && c.type!==COP || b.y>h.y1+b.lift || Math.abs(b.s-h.s)>h.es+H.chip || Math.abs(b.x-h.x)>h.ex+H.chip) continue;
    b.onstep = null; A.spark(b.s,b.x,b.y);
    if (c.type===COP) A.flip(c,chain);
    else toss(A,c,b.vs,b.vx,Math.sign(b.vx)||1);
    if (A.lv>=3) {
      E.audio.play('partycannon'); E.fx.emit('confetti',b.s,b.x,b.y,H.ribbons,K.spark);
      for (const p of E.police.list) if (!p.away && !p.wreck && !p.gone && p.mode!=='parked' && Math.hypot(b.s-p.s,b.x-p.x)<H.splash) { p.slip = H.skid; E.police._set(p,'tail'); }
    }
    break;
  }
}
function sweep(A,b,yaw) {
  const E = A.E, v = E.van, h = b.hull, spike = b.kind==='spikes';
  if (b.gone || b.dead || b.def && b.wait || A.struck.has(b) || b.wreck && A.lv<2 || b.def && (b.def.pick || b.kind==='ramp')) return;
  if (spike) b.fit();
  if (h.y0>v.h+A.roof || h.y1<v.h) return;
  const s = h.s-v.s, x = h.x-v.x, ds = Math.max(0,Math.abs(h.c*s+h.n*x)-h.hl), dx = Math.max(0,Math.abs(h.c*x-h.n*s)-h.hw);
  if (Math.hypot(ds,dx)>H.radius) return;
  const a = Math.atan2(x,s), diff = a-yaw;
  // 贴着保险杠或车门的已经进了锤柄内圈，别等车头迎面撞上才算。
  if (Math.cos(diff)<Math.cos(H.arc) && (Math.abs(s)>h.es+v.hl || Math.abs(x)>h.ex+v.hw+H.chip)) return;
  A.struck.add(b);
  const sd = Math.sign(x)||1;
  toss(A,b,v.v+H.speed*Math.cos(a),H.speed*Math.sin(a),sd);
  E.audio.play('hammer'); E.engine.shake(K.shake); A.spark(v.s+H.radius*Math.cos(a),v.x+H.radius*Math.sin(a),v.h+1);
}
export function swing(A,dt) {
  const E = A.E, v = E.van, t = A.t-H.rise, u = unit(t/H.sweep), yaw = v.yaw+2*PI*u;
  driver(A,unit(Math.min(A.t/H.rise,1-(t-H.sweep)/H.down)),yaw);
  if (t>=H.sweep+H.down) { A.phase = ''; return; }
  if (t<0 || t>H.sweep) return;
  if (t<dt) E.audio.play('whoosh');
  for (const p of E.police.list) if(!p.away) sweep(A,p,yaw);
  for (const c of E.traffic.list) sweep(A,c,yaw);
  for (const o of E.obs.list) sweep(A,o,yaw);
  if (A.puff<=0) { A.puff = H.trail; E.fx.emit('spark',v.s+H.radius*Math.cos(yaw),v.x+H.radius*Math.sin(yaw),v.h+A.roof-1,H.glints,K.spark); }
}

// 每趟的快递。按键、排箱、追车都跟场景走，存档只记是否亲手用过。
import { h, makeRng, clamp, damp, lerp, fxRand } from '../../../core/util.js';
import { keyed } from '../../../core/keys.js';
import { L } from '../../../i18n.js';
import { GOOD, PARCEL as K } from '../../../data/tune.js';
import { parcels, choose, chasing } from '../../parcelPlan.js';
import { parcelArt } from '../../parcelArt.js';
import { VanTools } from '../../parcelVan.js';

const B = K.peel, P = K.pepper, G = K.goose, PI = Math.PI;
const names = { banana: L('香蕉皮','Banana peel'), pepper: L('胡椒粉','Pepper'), goose: L('大鹅','Geese'), spring: L('弹簧','Spring'), magnet: L('大磁铁','Magnet') };
const help = { banana:L('香蕉皮让追兵打转','Peels spin out the cops'), pepper:L('胡椒粉让追兵打喷嚏','Pepper makes cops sneeze'), goose:L('大鹅拦警车','Geese stop traffic'), spring:L('弹簧跳过路障','Spring over roadblocks'), magnet:L('磁铁吸回掉的钱','Magnet recovers lost loot') };
const one = x => clamp(x, 0, 1), ease = x => 1 - (1 - one(x)) ** 2;
const dust = { drag: 0, speed: 4, size: .78, up: 1.3, life: .65, color: '#fff6cd' };
const fog = { drag: .33, speed: 5, up: 1.6, size: 1.85, life: .9, alpha: K.art.fog, color: '#bf6534' };
const grain = { drag: .26, speed: 7, up: 3, size: K.art.grain, life: .7, gravity: 15, color: '#43231d' };
const foam = { drag: .83, speed: K.pop.speed, up: K.pop.lift, size: .18, life: K.pop.life, color: '#fffdf1' };

export default class Parcel extends VanTools {
  static order = 300;
  constructor(E) {
    super(E); E.mods.provide('parcel', this);
    this.rng = makeRng((E.run.seed ^ 0xb09c45) >>> 0); this.used = new Set(); this.bag = []; this.boxes = [];
    this.gap = 1; this.shake = this.wide = this.wow = this.pepper = this.flock = this.sneezeCd = this.chainCd = 0;
    this.peels = Array.from({ length: B.n * K.hold }, () => ({ life: 0 })); this.next = 0;
    this.geese = Array.from({ length: G.n }, () => ({})); this.cars = new Map();
  }
  build() {
    const E = this.E;
    this.art = parcelArt(E); this.lesson = !E.state.d.seen.escape; this.boxes = parcels(E, this.rng, this.lesson);
    this.roofBusy = !!(E.run.bigHome || E.run.relic?.state === 'van' || E.van.roof);
    this.roof = E.run.kit.shell === 'roadster' ? 1.35 : 2.58;
  }
  hud(root) {
    if (!root) return;
    this.label = h('div.eh-fl.eh-open', { hidden:true }); root.append(this.label);
  }
  buttons() {
    const k = this.bag[0]; if (k) return { tool: [names[k] + '\n×' + this.bag.length, 'r_' + k] };
  }
  take(which) {
    const E = this.E, v = E.van;
    if (this.bag.length >= K.hold) {
      v.nitro = Math.min(v.nitroMax, v.nitro + K.full); E.hud.gain('nitro'); E.floatVan(L('装满了，换氮气！','Bag full! Nitro instead'), 'good'); return;
    }
    const k = which || choose(E, this.used, this.rng, this.lesson);
    const first = !this.used.has(k); this.bag.push(k); this.used.add(k); E.relabel();
    if (this.label && E.state.d.seen.parcel && !E.tipNow && !E.say.busy) {
      const pt = E.vanAt(), el = this.label; el.textContent = first ? help[k] : L(`拆到${names[k]}！`, `Got ${names[k]}!`); el.hidden = false;
      el.style.left = clamp(pt.x, E.engine.w * .16, E.engine.w * .84) + 'px'; el.style.top = pt.y + 'px'; this.hideAt = E.t + (first ? K.art.tip : K.label);
      el.animate([{ scale:.4, opacity:0 },{ scale:1.2, offset:.6 },{ scale:1 }],180);
    }
    if (!E.state.d.seen.parcel && !this.taught) this.lessonTip();
  }
  lessonTip() {
    const E = this.E, k = this.bag[0]; if (!k || E.teach || E.tipNow && E.tipNow !== this.spot) return;
    this.taught = true;
    this.tip = keyed(L(`按 {tool} 用${names[k]}`,`Tap {tool} to use ${names[k]}`)); E._tip(this.tip,K.tip,'tool');
  }
  tool(key='tool') {
    if (key!=='tool') return false;
    const E = this.E, k = this.bag[0]; if (!k || E.over) return false;
    if (k === 'spring' && (E.van.air || E.fin.jumped)) { E.floatVan(L('落地再弹','Land first'), 'info'); return true; }
    if (k===this.lastKind && E.t-this.lastUse<K.double && (k==='pepper' || k==='goose' || k==='magnet')) { E.floatVan(L('刚用过，下一件留着','Just used one. Next one saved.'),'info'); return true; }
    this.lastKind=k; this.lastUse=E.t; this.bag.shift(); E.relabel(); this.use(k);
    if (!E.rookie) this.gap = K.gap; // 拆了封也用了，下一拨警车来得快一点
    if (this.tip && E.tipNow === this.tip) { E.tipNow = null; E.tipEnd = 0; E.hud.setTip(null); E._showKey(null); }
    if (!E.state.d.seen.parcel) { E.state.d.seen.parcel = E.run.no || 1; E.state.touch(); }
    return true;
  }
  use(k) {
    const E = this.E, v = E.van;
    if (k === 'spring') return this.launch();
    if (k === 'magnet') return this.attract();
    this.wow = K.mirror;
    if (k === 'banana') {
      const start = v.s - v.hl - v.tail, way=E.ways?.own(start-B.back), span = (way?.w ?? E.track.half(start)) * B.span; E.audio.play('rl_slip');
      for (let i = 0; i < B.n; i++) {
        const b = this.peels[this.next++ % this.peels.length]; b.s0 = start; b.x0 = v.x; b.x1 = (way?.x || 0)+(i - 1) * span; b.life = B.life; b.y = v.h + 1.1;
      }
    } else if (k === 'pepper') { this.shake++; this.pepper = P.life; this.puff = K.art.puffDelay; E.audio.play('pffft'); }
    else {
      this.flock = G.life; this.gooseS = v.s - v.hl - v.tail - G.row; this.honk = G.honk; this.peck = 0; E.audio.play('goose');
      E.police.cool = Math.max(E.police.cool, G.life); // 截住这拨，六秒里别在鹅前面凭空补车
      const way = E.ways?.own(this.gooseS), span = (way?.w ?? E.track.half(this.gooseS)) * G.spread; this.gooseX=way?.x || 0; this.gooseSpan=span;
      for (let i = 0; i < G.n; i++) { const b = this.geese[i]; b.x = lerp(v.x, this.gooseX+(2 * i / (G.n - 1) - 1) * span, G.fan); b.s = this.gooseS; b.hop = 0; }
      E.floatVan(L('请礼让大鹅','Yield to geese'), 'gold');
    }
  }
  _boxes(dt) {
    const E = this.E, v = E.van;
    if (!E.state.d.seen.parcel && !this.taught && this.bag.length) this.lessonTip();
    for (const b of this.boxes) {
      if (b.dead) continue;
      if (b.lesson && !isFinite(b.s)) {
        if (E.teach) break;
        if (!E.state.d.seen.parcel && !this.spotted && !E.tipNow) { this.spotted = true; this.spot = keyed(L('撞问号箱，拆快递！','Hit the ? box for a delivery!')); E._tip(this.spot,K.lesson,'box'); }
        b.s = v.s + Math.max(v.v, E.vRef) * K.lesson; b.x = v.x; b.at = E.t;
      }
      const d = b.s - v.s;
      if (d > K.see) continue;
      if (b.lesson) { b.x = v.x; b.y = Math.max(0, 1 - (E.t - b.at) / K.lesson) ** 2 * 6; }
      if(E.ways?.apart(b)) { if(d < -v.hl) b.dead=true; continue; }
      const pulled = !b.lesson && this.pull(b, dt);
      if (pulled || d <= v.hl + K.touch && (b.lesson || d >= -v.hl && Math.abs(v.x - b.x) <= v.hw + K.touch && v.h < K.high)) {
        b.dead = true; if (b.lesson) this.lesson = false;
        this._burst(b); this.take(b.lesson ? 'banana' : null); continue;
      }
      if (d < -v.hl && !b.pull) { b.dead = true; continue; }
      if(!this.spotted && !this.taught && d < E.vRef*K.tip && !E.state.d.seen.parcel && !b.lesson && !E.teach && !E.tipNow) {
        this.spotted = true; this.spot = keyed(L('撞问号箱，拆快递！','Hit the ? box for a delivery!')); E._tip(this.spot,K.tip,'box');
      }
      const y = (b.y || 0) + .14 + .1 * Math.sin(E.t * 4);
      E.dyn.put(d>K.art.near && this.art.box.far || this.art.box, b.s, b.x, y, .22 * Math.sin(E.t * 3), 0, 0, 1); E.fx.blob(b.s, b.x, y, 0, 1.7, 1.7);
      if (!b.pull) E.dyn.put(E.obs.goods.glow.box, b.s, b.x, GOOD.y, 0, Math.atan(E.track.at(b.s).slope), 0, 1); // 跟氮气、修车包一样的地光和小星
    }
  }
  _burst(b) {
    const E = this.E, v = E.van;
    E.audio.play('brick'); E.audio.play('pickup'); E.engine.shake(.09);
    for (let i = 0; i < K.pop.scraps; i++) {
      const side = i % 2 ? -1 : 1;
      E.bodies.add(this.art.scrap, b.s, b.x + side * .68, v.h + 1.4, { vs: v.v * (.6 + .5 * fxRand()), vx: side * (1 + fxRand()) * K.pop.spray, vy: fxRand() * K.pop.lift + 3, spin: 12, life: K.pop.life, lift: .1 });
    }
    E.fx.emit('glass', b.s, b.x, v.h + 1.5, K.pop.foam, foam); E.fx.emit('star', b.s, b.x, v.h + 1.65, 5, foam);
  }
  _peels(dt) {
    const E = this.E;
    for (const b of this.peels) if (b.life > 0 && (b.life -= dt) > 0) {
      const u = ease((B.life - b.life) / B.open), s = b.s0 - B.back * u, x = lerp(b.x0, b.x1, u);
      const y = E.ground(s,x)+.04+(1-u)*b.y, yaw = u*PI+b.x1;
      E.dyn.put(E.van.s-s>G.far && this.art.banana.far || this.art.banana,s,x,y,yaw,Math.atan(E.track.at(s).slope)*Math.cos(yaw),0,1.45);
      E.fx.blob(s,x,y,0,1,1);
      if (u < .5) continue;
      for (const c of E.traffic.list) if (!c.wreck && !c.gone && !c.stay && !this.cars.has(c) && this._touch(c, s, x)) {
        c.daze = B.slide; c.v *= .2; this.cars.set(c, E.t); E.audio.play('rl_slip'); b.life = 0; break;
      }
      if (b.life) for (const p of E.police.list) if (chasing(p) && !(p.peel > 0) && this._touch(p, s, x)) { this._spin(p); b.life = 0; break; }
    }
    for (const c of this.cars.keys()) {
      const t = E.t - this.cars.get(c);
      if (c.wreck || c.gone || t >= B.slide) { this.cars.delete(c); continue; }
      c.yaw = (c.cross ? c.cross * PI / 2 : c.dir < 0 ? PI : 0) + PI * 2 * B.turns * ease(t / B.slide);
      if (c.cross) c.vx *= Math.exp(-B.brake * dt); c.v *= Math.exp(-B.brake * dt);
    }
  }
  _touch(p, s, x) {
    const h = p.hull, ds = s - h.s, dx = x - h.x;
    return p.y < B.radius && Math.abs(ds * h.c + dx * h.n) <= h.hl + B.radius && Math.abs(dx * h.c - ds * h.n) <= h.hw + B.radius;
  }
  _spin(p) {
    const E = this.E; p.peel = B.slide; p.vx = 0; p.duty = null; p.cash = false; p.spinDir = p.phase > PI ? -1 : 1;
    E.audio.play('policespin'); E.fx.emit('star', p.s, p.x, 1.7, 8, foam); E.floatVan(L('香蕉漂移！','Spinout!'), 'good');
  }
  // 真撞上另一辆才连环，同一帧分离车身好几次也只算一下。
  clash(a, b, vn) {
    const E = this.E;
    if (E.over || !chasing(a) || !chasing(b)) return;
    const p = a.peel > 0 || a.sneeze > 0 ? a : b, q = p === a ? b : a;
    if (!(p.peel > 0 || p.sneeze > 0) || q.chainAt > E.t || p.chainAt > E.t) return;
    if (p.peel > 0 && !(q.peel > 0)) {
      this._spin(q); E.police._damage(q, B.damage, Math.sign(q.x - p.x) || 1, L('香蕉连环撞','Banana pileup'));
      E.floatVan(L('连环撞！','Pileup!'), 'gold');
    } else if (p.sneeze > 0 && vn > P.hit) {
      E.police._damage(p, P.bump, -1, L('喷嚏撞车','Sneeze crash')); E.police._damage(q, P.bump, 1, L('喷嚏撞车','Sneeze crash'));
    } else return;
    p.chainAt = q.chainAt = E.t + B.chain;
  }
  _cloud(dt) {
    const E = this.E, v = E.van, s = v.s - v.hl - v.tail, [height,scale,start,end,tilt,hz,swing] = K.art.jar, y = v.h+height;
    this.pepper = Math.max(0, this.pepper - dt);
    // 先亮出胡椒罐，再冲着追兵倒。烟和胡椒粒共用一池，跟着罐口走。
    const dx = Math.sin(v.yaw), ds = Math.cos(v.yaw), at = v.hl+v.tail, pitch = lerp(start,end,one((P.life-this.pepper)/tilt)), tip = at+Math.sin(pitch)*K.art.nozzle, h = y+Math.cos(pitch)*K.art.nozzle;
    E.dyn.put(this.art.pepper,v.s-at*ds,v.x-at*dx,y,v.yaw,pitch,Math.sin(E.t*hz)*swing,scale);
    if ((this.puff -= dt) <= 0) {
      this.puff = P.puff; E.fx.emit('dust', v.s-tip*ds,v.x-tip*dx,h,5,fog); E.fx.emit('dust', v.s-tip*ds,v.x-tip*dx,h,10,grain);
    }
    for (const p of E.police.list) if (chasing(p) && p.s <= s + p.hl && p.s > s - P.back && Math.abs(p.x - v.x) < P.width && !(p.sneeze > 0) && p.dusted !== this.shake && v.h < K.high) {
      p.dusted = this.shake; p.sneeze = P.sneeze; p.achoo = 0; p.duty = null;
    }
  }
  _sneeze(p, dt) {
    const E = this.E;
    if ((p.achoo -= dt) <= 0) {
      p.achoo = P.period;
      if (this.sneezeCd <= 0) { this.sneezeCd = P.period; E.audio.play('achoo'); E.floatVan(L('警车：阿嚏！','Achoo!'), 'info'); }
      E.fx.emit('dust', p.s + p.hl, p.x, 1.22, 4, dust);
    }
    const dir = Math.sin((P.sneeze - p.sneeze) * PI / P.period + p.phase);
    p.vx = P.jerk * dir; p.v = damp(p.v, E.van.v * P.speed, 3, dt); p.yaw = dir * .82;
    const sd = Math.sign(p.x);
    if (p.vx * sd > P.hit && Math.abs(p.x) + p.hw + p.hl * Math.abs(Math.sin(p.yaw)) > E.track.half(p.s) + E.margin(p.s, sd) && !(p.chainAt > E.t)) {
      p.chainAt = E.t + B.chain; p.vx *= -.5; E.audio.play('bump'); E.police._damage(p, P.wall, -sd, L('喷嚏撞墙','Sneezed into a wall'));
    }
  }
  // 忙着打转、打喷嚏、让鹅时，暂时没人执行夹击。碰撞、限宽、终局仍由 Police 处理。
  police(p, dt) {
    const E = this.E;
    if (p.peel > 0) p.peel = Math.max(0, p.peel - dt);
    if (p.sneeze > 0) p.sneeze = Math.max(0, p.sneeze - dt);
    const stop = this.flock > 0 && !p.away;
    p.freeRoll = !E.over && (stop || p.slip <= 0 && (p.peel > 0 || p.sneeze > 0)) && E.fin.leash(p) == null;
    if (!p.freeRoll) return false;
    E.police._set(p, 'tail'); p.stop = null;
    if (stop) {
      p.slip = Math.max(0, p.slip - dt); p.gooseStop = true; p.duty = null;
      p.v = Math.max(p.peckUntil > E.t ? -G.back : 0, p.v - dt * G.decel);
      p.vx = damp(p.vx, 0, 8, dt); p.yaw = damp(p.yaw, 0, 5, dt);
      if (p.v > G.back && this.honk >= G.honk) E.fx.emit('smoke', p.s, p.x, .18, 3, dust);
    } else if (p.peel > 0) {
      p.v = damp(p.v, 0, B.brake, dt); p.vx = damp(p.vx, 0, B.brake, dt);
      p.yaw = p.spinDir * PI * 2 * B.turns * (ease(1 - p.peel / B.slide) - 1);
    } else this._sneeze(p, dt);
    return true;
  }
  _birds(dt) {
    const E = this.E, s = this.gooseS, t = G.life - this.flock, u = ease(t / G.march), span = this.gooseSpan;
    let target, d = G.reach;
    for (const p of E.police.list) if (chasing(p)) {
      const gap = Math.abs(p.s + p.hl - s);
      if (p.s < s && gap < d) { d = gap; target = p; }
    }
    if ((this.honk += dt) >= G.honk && target) { this.honk = 0; E.audio.play('horn'); }
    this.peck -= dt;
    for (let i = 0; i < G.n; i++) {
      const b = this.geese[i], lead = i === 0 && target && u === 1, w = Math.sin(t * 14 + i);
      const x = this.gooseX+(2 * i / (G.n - 1) - 1) * span, step = G.run * dt;
      b.x += clamp((lead ? target.x : x) - b.x, -step, step); b.s += clamp((lead ? target.s + target.hl + .72 : s) - b.s, -step, step);
      if (lead && this.peck <= 0 && Math.abs(b.s - target.s - target.hl) < 1 && Math.abs(b.x - target.x) < 1) {
        this.peck = G.peck; target.peckUntil = E.t + G.peck; E.audio.play('goose'); E.fx.emit('star', b.s, b.x, 1, 3, dust);
      }
      for (const c of E.solid.A) if (!c.gone && !c.def && Math.abs(c.hull.s - b.s) < c.hull.es + (c.VS * (b.s - c.hull.s) > 0 ? Math.abs(c.VS) * G.warn : 0) + .36 && Math.abs(c.hull.x - b.x) < c.hull.ex + Math.abs(c.vx) * G.warn + .28) {
        if (c === target && lead && c.v <= G.back) continue;
        if (b.hop <= 0) b.hop = G.dodge;
        b.hop = Math.max(G.dodge * .5, b.hop); break;
      }
      const h = Math.sin(PI * b.hop / G.dodge), flap = h*G.hop > K.art.lift && Math.floor(t / G.flap) % 2;
      const y = h * G.hop + .09 * Math.abs(w) + (1 - u) * 1.5;
      // 领头鹅近看有眉毛和脚蹼。其余七只用同轮廓的省面版，镜子始终画全队。
      const A = this.art, yaw = lead ? PI : PI-1.02+w*.15, roll = K.art.lean*w;
      const bird = i ? flap ? A.wings : A.row : flap ? A.flap : lead && this.peck>G.peck/2 ? A.peck : A.goose;
      if(E.van.s-b.s <= G.far) E.dyn.put(bird,b.s,b.x,y,yaw,0,roll,1.28);
      E.dyn.put(A.flock,b.s,b.x,y,yaw,0,roll,1.28);
      E.fx.blob(b.s, b.x, y, 0, .66, .96); b.hop = Math.max(0, b.hop - dt);
    }
    this.flock = Math.max(0, this.flock - dt);
  }
  update(dt) {
    const E = this.E; if (this.hideAt && (E.over || E.t >= this.hideAt)) { this.label.hidden = true; this.hideAt = 0; }
    if (E.over) return;
    this.wow = Math.max(0, this.wow - dt); this.wide = damp(this.wide, one(this.wow), 7 * K.zoom, dt); this.sneezeCd -= dt;
    this._boxes(dt); this._peels(dt);
    if (this.pepper) this._cloud(dt);
    for (const p of E.police.list) if (p.sneeze > 0 && p.achoo && chasing(p)) {
      const k = Math.sin(PI * one((P.period - p.achoo) / P.jolt));
      p.y = E.ground(p.s, p.x) + k * P.bounce; p.roll += k * .15;
    }
    if (this.flock) this._birds(dt);
    this.spring(dt); this.drawMagnet(dt);
  }
  dispose() {
    delete this.E.api.parcel; this.boxes.length = this.bag.length = this.flat.length = this.peels.length = this.geese.length = this.metal.length = 0;
    this.cars.clear(); this.used.clear(); this.flock = this.pepper = this.magnet = this.wow = this.wide = 0; this.flying = false; this.label?.remove(); this.label = this.art = this.E = this.tip = null;
  }
}

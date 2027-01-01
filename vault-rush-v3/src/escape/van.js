import { plantRoad } from '../art/wheelFit.js';
// 面包车：操控手感、悬挂、氮气、爆胎、腾空，以及车厢里看得见的货
import * as THREE from 'three';
import { createVan } from '../art/vehicles.js';
import { vanLevels } from '../data/stages.js';
import { REFLECT_LAYER } from './reflect.js';
import { cashGeo, goldGeo, cashMat, goldMat, lootMesh } from '../art/loot.js';
import { clamp, damp, lerp, makeRng } from '../core/util.js';
import { Body, VAN } from './hull.js';
import { Roof } from '../heist/stack.js';
import { weight, dropTop } from '../game/slots.js';
import { bundle } from '../art/roof.js';
import { L } from '../i18n.js';
import { BYWAY, BITE, ESCAPE, OVER, PARCEL, ROADKIT } from '../data/tune.js';
import { thinVan, thick } from './lod.js';

const G = 24;              // 街机重力
export const VAN_HW = 1.05, VAN_HL = 2.45; const _b = new THREE.Box3();

export class Van extends Body {
  constructor(g) {
    super(VAN); this.mass = 2.2; const st = g.run.stats, up = vanLevels(g.state);
    this.g = g; this.spark = makeRng(725);
    this.model = createVan({ level: up.engine, shell: g.run.kit.shell });
    this.model.setLevel?.(up.engine, up); this.model.setShift?.((this.model.length - 5) / 2); // 加长的货厢前后各分一半，盒子还在正中
    this.root = this.model.root; g.scene.add(this.root);
    this.load = weight(g.run.loadRatio,g.run.over);
    this.boostK = 1 + (st.topSpeed - 1) * 0.62;             // 引擎加成（世界速度里略收敛，表盘按足额显示）
    this.dispK = (3.6 * 1.32 * st.topSpeed) / this.boostK;  // m/s → 表盘 km/h
    this.top0 = g.R.speed * this.boostK * (1 - st.loadPenalty * this.load);
    this.maxHp = st.armorHP; this.hp = Math.max(1, this.maxHp * (g.run.armor0 ?? 1)); // 连环劫带着上一站的伤上路
    this.nitroMax = st.nitroCap; this.nitro = this.nitroMax; this.dry = this.asked = false;
    this.s = 0; this.x = 0; this.v = 0; this.vx = 0; this.steer = 0;
    this.h = 0; this.vy = 0; this.air = false; this.airT = 0; // h 为高出道路中心线标高的高度
    this.hw = VAN_HW + Math.min(0.09, up.tires * 0.015); this.hl = VAN_HL; this._size(); // 盒子跟着改装后的车走：加长货厢、防撞杠都算数
    this.tail = 0; // 车尾后面还拖着几米（拖斗、拖板）：警车和镜头按它让开
    this.inv = 0; this.flat = 0; this.boosting = false; this.boostMin = 0; this.drift = 0; this.scrape = 0;
    this.yaw = 0; this.pitch = 0; this.roll = 0; this.sus = 0; this.susV = 0; this.wob = 0;
    this.tumble = null; this.push = 0; this.speedMul = 1; this.latA = 0; this.acc = 0; this.lift = 0;
    this.jy = this.jr = this.jp = this.jvy = this.jvr = this.jvp = 0; this.braking = false; // 挨撞时车身一歪：偏航、侧倾、点头三根小弹簧
    if (g.run.over && g.run.cargo.some(c => c.roof)) {
      this.roof = new Roof(this.model,st.vanSlots*OVER.slots); this.roof.rebuild(g.run.cargo);
      this.rolling = b => g.police.rollOver(b); this.tilt = 0; this.turning = false; this.pools = {};
      for (const c of g.run.cargo) if (c.roof && !this.pools[c.type]) this.pools[c.type] = g.dyn.def('spill_'+c.type,() => bundle(c.type),OVER.fly.cap,{ cast: false });
    }
    this._cargo();
    this.model.doors?.open?.(0.8);
  }
  /** 量一遍车身前后伸出多远、多宽（只算会投影子的实体，灯光、贴花不算；宽度去掉最外面 2% 的顶点，那是后视镜） */
  _size() {
    let a = 0, b = 0; const W = new Int32Array(40); let nw = 0; const M = this.model; M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0, 0); M.root.updateMatrixWorld(true);
    M.root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.castShadow || !o.geometry.attributes?.position) return; let q = o.parent; while (q && q !== M.body && q !== M.root) q = q.parent; if (q !== M.body || o.parent.rotation.y) return; o.geometry.boundingBox || o.geometry.computeBoundingBox(); _b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); a = Math.max(a, _b.max.z); b = Math.min(b, _b.min.z);
      const p = o.geometry.attributes.position, e = o.matrixWorld.elements; for (let i = 0; i < p.count; i++) { W[Math.min(39, (Math.abs(e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12]) / 0.04) | 0)]++; nw++; } });
    this.hl = clamp((a - b) / 2 - 0.12, VAN_HL, 3.35); let i = 39, n = 0; while (i > 0 && (n += W[i]) < nw * 0.02) i--; this.hw = clamp((i + 1) * 0.04, this.hw, 1.22);
  }
  /** 盒子比车身略小一圈，擦着边不算撞 */
  fit() { this.hull.set(this.s, this.x, this.yaw + this.jy, this.hw - 0.06, this.hl - 0.08, this.h, this.h + 2.1); return this; }
  /** 从 H 的方向挨了一下（法线指向对方），k 为轻重：车身往反方向倒、车头被带偏，前后撞则点头或翘头 */
  /** 撞上去有多疼：看撞之前开多快。踩了刹车再撞，伤害能少一半多；v 不给就按现在的车速 */
  bite(v = this.v) { return clamp(BITE[0] + (BITE[1] * v) / this.top0, BITE[2], BITE[3]); }
  jolt(H, k) {
    const lever = clamp((H.s - this.s) / this.hl, -1, 1); // 撞在车头还是车尾，决定甩哪边
    this.jvr += -H.nx * 3.4 * k; this.jvy += (-H.nx * lever * 2.6 + H.ns * clamp(H.x - this.x, -1, 1) * 1.1) * k; this.jvp += -H.ns * 2.3 * k; this.susV += 1.6 * k * Math.abs(H.ns);
  }
  /** 满载惩罚随掉货减轻 */
  get penal() { return this.g.run.stats.loadPenalty * this.load * this.g.bayRemain; }
  get top() { return this.g.R.speed * this.boostK * (1 - this.penal) * (this.flat > 0 ? 0.76 : 1) * this.speedMul * this.g.mult.get('speed'); }
  get handling() { return this.g.run.stats.handling * (1 - this.penal * 0.6) * (this.flat > 0 ? 0.6 : 1) * this.g.mult.get('turn'); }
  get kmh() { return this.v * this.dispK; }

  // ---------- 操控 ----------
  /** ctl: {x, y, nitro} */
  update(dt, ctl) {
    const g = this.g, st = g.run.stats, T = g.track, gain = g.mult.get('nitro');
    this.inv = Math.max(0, this.inv - dt); this.flat = Math.max(0, this.flat - dt); this.push = Math.max(0, this.push - dt);
    // 转向输入平滑：打得快，回正更快
    const sx = clamp(ctl.x, -1, 1);
    this.steer = damp(this.steer, sx, Math.abs(sx) > Math.abs(this.steer) ? 11 : 15, dt);
    const brake = ctl.y < -0.55, gas = ctl.y > 0.4;
    // 氮气：按下至少喷 0.3 秒，保证每次按键都有反馈
    // 喷空以后要攒满表上一格才能再喷，不然按着不放会一抽一抽地漏气
    if (this.nitro <= 0.02) this.dry = true; else if (this.nitro >= this.nitroMax * ESCAPE.nitroCell) this.dry = false;
    const wants = ctl.nitro && !this.dry; if (ctl.nitro && this.dry && !this.asked && !this.boosting) g.onDry?.(); this.asked = !!ctl.nitro;
    if (wants && !this.boosting) { this.boostMin = 0.3; g.onBoost?.(); }
    this.boostMin = this.nitro > 0 ? Math.max(0, this.boostMin - dt) : 0; // 喷空时结束这次点喷，免得刚回的气又被喷掉
    this.boosting = this.nitro > 0 && (wants || this.boostMin > 0);
    if (this.boosting) { this.nitro = Math.max(0, this.nitro - dt / 1.8); if (!this.nitro) this.boostMin = 0; }
    else this.nitro = Math.min(this.nitroMax, this.nitro + dt * 0.022 * gain);
    // 纵向
    const W = g.ways, lane = W?.own(this.s);
    const top = this.top*(lane ? W.speed(lane,this) : 1), tgt = this.boosting ? top * 1.42 : brake ? top * 0.45 : gas ? top * 1.03 : top * 0.95;
    const v0 = this.v;
    if (this.air) this.v += (this.boosting ? 6 : -0.6) * dt;
    else if (this.v < tgt) this.v = Math.min(tgt, this.v + (this.boosting ? 24 : (12 - 7.5 * (this.v / Math.max(1, tgt))) * (1 - this.penal)) * dt);
    else this.v = Math.max(tgt, this.v - (brake ? 21 : 5.5) * dt);
    this.v = Math.max(0, this.v);
    this.acc = damp(this.acc, clamp((this.v - v0) / Math.max(dt, 1e-3), -30, 30), 8, dt);
    // 漂移：刹车 + 打满方向
    const dirt = lane?.kind==='dirt' && !W.easy && Math.abs(T.at(this.s).k)>BYWAY.turn && !this.air;
    const wantDrift = brake && Math.abs(sx) > 0.45 && this.v > 14 && !this.air;
    this.drift = damp(this.drift, wantDrift ? Math.sign(sx) : dirt ? Math.sign(T.at(this.s).k)*BYWAY.skid : 0, wantDrift ? 9 : 5, dt);
    if (Math.abs(this.drift) > 0.5) this.nitro = Math.min(this.nitroMax, this.nitro + dt * 0.07 * st.nitroGain * gain);
    // 横向：目标横移速度 + 离心力，抓地力决定跟手程度
    const o = T.at(this.s), w = o.w, k = o.k;
    const H = this.handling, lat = (7.4 + 0.115 * this.v) * H * Math.min(1, this.v / 13) * (1 + Math.abs(this.drift) * 0.32);
    const cent = k * this.v * this.v * 0.2;
    const grip = this.air ? (g.api?.parcel?.flying ? PARCEL.spring.grip : g.api?.roadkit?.flying ? ROADKIT.tramp.grip : 0.7) : (g.wet ? 5.6 : 7.8) * Math.min(1.25, 0.55 + H * 0.45) * (this.push > 0 ? 0.35 : 1) * g.mult.get('grip')*(lane && !W.easy ? lane.grip : 1);
    const vx0 = this.vl ?? this.vx; // 上一步算完操控时的横移：被挡住推不动时两步一样，车身不会一直歪着
    this.vx += (this.steer * lat + cent - this.vx) * (1 - Math.exp(-grip * dt));
    if (this.flat > 0) this.vx += Math.sin(g.t * 13) * 9 * dt;
    this.latA = damp(this.latA, clamp((this.vx - vx0) / Math.max(dt, 1e-3), -40, 40), 7, dt); this.vl = this.vx;
    this.x += this.vx * dt;
    this.s += this.v * dt;
    // 路边：护栏 / 墙 / 路沿
    const lim = w + g.margin(this.s, Math.sign(this.x)) - this.hw;
    this.scrape = damp(this.scrape, 0, 9, dt);
    if(W?.has(this.s)) { this.fit(); W.fence(this,dt); }
    else if (Math.abs(this.x) > lim && !g.noWalls) {
      const sd = Math.sign(this.x), into = this.vx * sd;
      this.x = sd * lim;
      if (into > 0) {
        if (into > 3.4) g.wallHit(sd, into);
        this.vx = -sd * Math.min(3, into * 0.32);
      }
      this.scrape = 1;
      if (!this.air) { this.v -= this.v * 0.34 * dt; g.scraping(sd, dt); }
    } else if (Math.abs(this.x) > w - this.hw + 0.35 && !this.air) this.wob = Math.max(this.wob, 0.35);
    if (this.roof?.fill && !this.air && !g.guard && g.t > g.introT) {
      const turn = Math.abs(this.latA - k*this.v*this.v);
      if (!this.turning && turn > OVER.turn) { this.turning = true; this.spill(turn > OVER.turn*OVER.hard,Math.sign(this.latA-k*this.v*this.v)); }
      if (turn < OVER.turn*OVER.reset) this.turning = false;
    }
    this._vertical(dt);
    this.braking = brake; this._yaw(dt); this.fit(); // 碰撞结算完再摆模型，见 pose()
  }
  _yaw(dt) {
    const yawT = Math.atan2(this.vx, Math.max(9, this.v)) * 1.22 + this.steer * 0.05 + this.drift * 0.42;
    this.yaw = damp(this.yaw, yawT, 13, dt);
    const K = 150, C = Math.exp(-9.5 * dt); this.jvy = (this.jvy - this.jy * K * dt) * C; this.jvr = (this.jvr - this.jr * K * dt) * C; this.jvp = (this.jvp - this.jp * K * dt) * C; this.jy += this.jvy * dt; this.jr += this.jvr * dt; this.jp += this.jvp * dt; // 被撞歪的角度也算进盒子，看到哪就撞到哪
  }

  _vertical(dt) {
    const g = this.g, T = g.track, e0 = this._elev ?? T.elev(this.s), e = T.elev(this.s);
    this._elev = e;
    const ground = g.ground(this.s, this.x);          // 高出中心线的附加地面（坡道、桥面）
    const abs0 = e0 + this.h, gAbs = e + ground;
    if (!this.air) {
      const vyG = (gAbs - abs0) / Math.max(dt, 1e-3);
      if (this.vy - vyG > 5 && this.vy > 2.2) { // 地面突然落空：起飞
        this.air = true; this.airT = 0; this.vy *= g.launchK ?? 1.42; this.lift = this.vy;
        g.onJump?.();
      } else { this.h = ground; this.vy = damp(this.vy, clamp(vyG, -20, 26), 30, dt); }
    }
    if (this.air) {
      this.airT += dt;
      this.vy -= G * dt;
      let abs = abs0 + this.vy * dt;
      if (abs <= gAbs) {
        const imp = -this.vy; abs = gAbs; this.air = false; this.vy = 0; this.susV -= Math.min(9, imp * 0.75);
        g.onLand?.(imp, this.airT);
      }
      this.h = abs - e;
    }
  }

  /** 摆模型、喷尾气、画影子。每步在碰撞结算之后调用一次 */
  pose(dt) {
    const g = this.g, T = g.track, brake = this.braking;
    // 悬挂弹簧
    this.wob = Math.max(0, this.wob - dt * 2);
    const bump = this.air ? 0 : (Math.sin(this.s * 0.9) * 0.012 + Math.sin(this.s * 2.3) * 0.008) * (1 + this.wob * 9);
    this.susV += (-(this.sus - bump) * 190 - this.susV * 13) * dt; this.sus = clamp(this.sus + this.susV * dt, -0.24, 0.3);
    const slope = this.air ? clamp(this.vy / Math.max(10, this.v), -0.3, 0.42) * 0.75 : g.groundPitch?.(this.s, this.x) || 0;
    this.pitch = damp(this.pitch, slope + clamp(this.acc, -22, 16) * 0.0052, this.air ? 3.5 : 14, dt);
    this.roll = damp(this.roll, -clamp(this.latA, -30, 30) * 0.0052 + this.steer * 0.02 - this.drift * 0.05 + (this.flat > 0 ? Math.sin(g.t * 24) * 0.03 : 0), 10, dt);
    let lean = this.roll + this.jr; const tight = Math.abs(lean) > 0.02 && g.solid.beside(this, Math.sign(lean), 0.5); this.tight = damp(this.tight || 0, tight ? 1 : 0, 16, dt); lean *= 1 - 0.75 * this.tight; // 那一侧贴着别的车：两米八高的车厢再歪就歪进人家车窗里了
    const on = !this.air && !this.tumble;
    this.model.hop = on ? this.sus * .5 : 0; this.model.roll = on ? lean : 0; this.model.pitch = on ? slope - this.pitch - this.jp : 0;
    if (this.tumble) {
      const u = this.tumble; u.t += dt; u.vy -= 15 * dt; u.y = Math.max(0, u.y + u.vy * dt);
      if (u.y === 0 && u.vy < 0) { u.vy *= -0.38; u.wr *= 0.7; if (u.vy > 1) g.onTumble?.(); }
      u.r += u.wr * dt; if (u.y === 0 && Math.abs(u.vy) < 1.2) { u.vy = 0; const a = Math.round(u.r / (Math.PI / 2)) * (Math.PI / 2); u.r = damp(u.r, a, 6, dt); u.wr *= 1 - 5 * dt; }
      T.place(this.root, this.s, this.x, this.h + u.y + Math.abs(Math.sin(u.r)) * 0.9, this.yaw + u.r * 0.18, 0, u.r);
    } else if (this.air) T.place(this.root,this.s,this.x,this.h,this.yaw + this.jy,this.pitch + this.jp,lean);
    else { const yaw = this.yaw + this.jy, bank = g.ways?.tilt(this.s,this.x) || 0; T.place(this.root,this.s,this.x,this.h,yaw,slope * Math.cos(yaw),slope * Math.sin(yaw)+bank); }
    this.model.animate(dt, { speed: this.v, steer: -this.steer, boost: this.boosting ? 1 : 0, brake: brake ? 1 : 0, damage: clamp(1 - this.hp / this.maxHp, 0, 1) }); if (on) plantRoad(this.model,g,this.s); if (this.thin !== thick()) { this.thin = thick(); thinVan(this); }
    if (this.roof?.fill) {
      this.tilt = damp(this.tilt,clamp((this.latA-T.at(this.s).k*this.v*this.v)/OVER.turn,-1,1),OVER.spring,dt);
      this.roof.pose(this.tilt,clamp(this.sus*OVER.spring,-1,1));
    }
    this.doorT = (this.doorT || 0) + dt * (4 + this.v * 0.2);
    this.model.doors?.open?.(clamp(0.8 + Math.sin(this.doorT) * 0.07 + Math.abs(this.sus) * 0.8 + clamp(-this.acc, 0, 20) * 0.006, 0.4, 1) + (g.storm?.door || 0));
    // 车灯与影子
    g.fx.blob(this.s, this.x, this.h, this.yaw, 2.1, 5);
    this._look(dt, brake);
    const sk = !this.air && (Math.abs(this.drift) > 0.4 || (brake && this.v > 12) || this.flat > 0 || this.push > 0.1);
    for (const [i, d] of [[0, -0.85], [1, 0.85]]) g.fx.skid(i, this.s - 1.6, this.x + d, sk);
    if (sk && this.spark() < dt * 34) g.fx.emit('smoke', this.s - 2, this.x + (this.spark() - 0.5) * 1.8, 0.2, 1, { drag: 0.35, size: 0.75, life: 0.7, up: 0.6, color: '#e8dccb' }); // 粒子
  }

  /** 只管好看：车灯离地高度、镜头特效、尾气与轮下水雾 */
  _look(dt, brake) {
    if (!this.slim) { this.slim = true; this.root.traverse((m) => { if (!m.isMesh) return; const c = (m.geometry.index || m.geometry.attributes.position).count; if (m.material.transparent && m.name !== 'carlights' && m.name !== 'nitro' || (c < 30000 && c > 6000) || m.name === 'van' || m.userData.loot) m.layers.disable(REFLECT_LAYER); }); } // 湿路倒影里只留车身大件和灯
    const g = this.g, E = g.engine, live = !g.over && !this.tumble, r = clamp(this.v / this.top0, 0, 1.5);
    const L = (this._lamp ||= { ground: 0, beam: null, head: 1 }); L.ground = Math.max(0, this.h - (this.air ? g.ground(this.s, this.x) : this.h)) + (this.tumble ? this.tumble.y : 0); L.head = this.tumble ? 0.35 : 1; L.beam = this.tumble ? 0 : null; this.model.setLights?.(L);
    // 氮气：画面往外拉丝 + 轻微色散；高速时也留一点点
    this.fxK = damp(this.fxK || 0, live && this.boosting ? 1 : 0, this.boosting ? 9 : 4, dt); if (E.hold) { E.hold.speed = 0.55 * this.fxK + clamp((r - 0.95) * 0.5, 0, 0.1) * (live ? 1 : 0); E.hold.chroma = 0; }
    if (this.air0 && !this.air && this.lastVy < -5) { E.pulse?.('chroma', clamp(-this.lastVy * 0.02, 0.1, 0.28)); E.pulse?.('vignette', 0.3); for (const d of [-1, 1]) g.fx.emit('dust', this.s - 1, this.x + d, 0.12 + this.h, 5, { drag: 0.45, speed: 5, side: d * 4, up: 1, size: 0.5 }); }
    this.air0 = this.air; this.lastVy = this.vy; if (this.air || this.tumble) return;
    if (g.wet && !g.inTunnel && this.v > 9 && this.spark() < dt * 40) { const d = this.spark() < 0.5 ? -0.85 : 0.85; g.fx.emit('smoke', this.s - 2.1, this.x + d, 0.22 + this.h, 1, { drag: 0.55, speed: 0.8, up: 1.3, size: 0.42, life: 0.55, alpha: 0.4, color: '#dfeeea' }); if (this.spark() < 0.6) g.fx.emit('water', this.s - 2, this.x + d, 0.15 + this.h, 2, { drag: 0.6, speed: 1.4, up: 2.6, size: 0.07, life: 0.5 }); } // 粒子
    if (!brake && !this.boosting && this.acc > 1.5 && this.spark() < dt * 11) g.fx.emit('smoke', this.s - 2.75, this.x - 0.5, 0.42 + this.h, 1, { drag: 0.62, speed: 0.3, up: 0.5, size: 0.24, life: 0.6, alpha: 0.4, color: '#9a9290' }); // 粒子
  }

  // ---------- 车厢 ----------
  _cargo() {
    const run = this.g.run, C = this.model.cargo, S = this.model.cargoSize || { x: 1.6, y: 1, z: 2.6 };
    if (!C) return;
    const n = {}; for (const c of run.cargo) if (!c.roof) n[c.type] = (n[c.type] || 0) + (c.n || 1); // 一摞算几捆就画几捆
    const grp = new THREE.Group(); C.add(grp);
    // 大件靠前壁（+Z），小件从前往后码，尾门附近也铺一层，追车视角看得见
    let zf = S.z / 2; const zb = -S.z / 2;
    const big = (type, scale, len, y = 0) => { const m = lootMesh(type, { skin: run.skin, seed: 1 }); m.scale.setScalar(scale); m.position.set(0, y, zf - len / 2); grp.add(m); zf -= len; };
    for (const [type, scale, len] of [['statue', Math.min(1, (S.y * 1.15) / 2.2), 0.9], ['pallet', 0.8, 1], ['piano', 0.7, 1.1], ['atm', 0.7, 0.8], ['safe', 0.8, 0.8]]) for (let i = Math.min(3, n[type] || 0); i > 0 && zf - zb > len + 0.6; i--) big(type, scale, len); // 一直码到只剩尾门那一小截
    if (n.painting) { const m = lootMesh('painting', { seed: 2 }); m.scale.setScalar(0.8); m.position.set(S.x / 2 - 0.12, 0.02, -0.1); m.rotation.y = -Math.PI / 2; grp.add(m); }
    const im = (geo, mat, N) => { const m = new THREE.InstancedMesh(geo, mat, N); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; grp.add(m); return m; };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), O = new THREE.Vector3(1, 1, 1);
    const L = Math.max(0.8, zf - zb);
    const fill = (m, N, dx, dy, dz, x0, x1, y0) => {
      const cols = Math.max(1, Math.floor((x1 - x0) / dx)), rows = Math.max(1, Math.floor(L / dz)); let i = 0;
      for (let ly = 0; i < N; ly++) for (let r = 0; r < rows && i < N; r++) for (let c = 0; c < cols && i < N; c++) {
        const jx = Math.sin(i * 7.1) * 0.02, jz = Math.cos(i * 5.3) * 0.02;
        P.set(x0 + dx * (c + 0.5) + jx, y0 + ly * dy, zb + dz * (r + 0.5) + jz); E.set(0, Math.sin(i * 3.7) * 0.14, 0);
        m.setMatrixAt(i++, M.compose(P, Q.setFromEuler(E), O));
      }
    };
    const nc = Math.min(110, (n.cash || 0) + ((n.brick || 0) + (n.junk || 0)) * 4 + (n.bond || 0) + (n.ledger || 0)) + (n.pallet ? 20 : 0), ng = Math.min(48, (n.gold || 0) + Math.ceil((n.token || 0) / 4)); // 钞砖、债券这些没有自己的样子，按占的地方画成钞票
    const hasG = ng > 0, mid = hasG ? 0.1 : S.x / 2;
    this.items = [];
    if (nc) { const m = im(cashGeo, cashMat, nc); fill(m, nc, 0.37, 0.125, 0.21, -S.x / 2 + 0.05, mid, 0.02); this.items.push({ m, n: nc }); }
    if (hasG) { const m = im(goldGeo, goldMat, ng); fill(m, ng, 0.24, 0.14, 0.46, 0.14, S.x / 2 - 0.02, 0.02); this.items.push({ m, n: ng }); }
    const sacks = Math.min(6, n.coin || 0);
    for (let i = 0; i < sacks; i++) { const m = lootMesh('coin'); m.scale.setScalar(0.62); m.position.set(((i % 3) - 1) * 0.52, hasG || nc ? 0.36 : 0.02, zf - 0.35 - Math.floor(i / 3) * 0.42); m.rotation.y = i * 1.3; grp.add(m); }
    const nest = [1, 2, 3, 4, 5].reduce((a, i) => a + (n['nest' + i] || 0), 0), jw = Math.min(4, (n.jewel || 0) + (n.diamond || 0) + (n.watch || 0) + nest); for (let i = 0; i < jw; i++) { const m = lootMesh('jewel', { seed: i }); m.position.set(-0.5 + i * 0.34, 0.42, zb + 0.35); grp.add(m); }
    if (n.trophy) { const m = lootMesh('trophy', { skin: run.skin }); m.position.set(0, 0.42, zb + 0.75); grp.add(m); }
    grp.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.userData.loot = true; } }); // 车厢里的货：不单独投影，也不进倒影
    this.model.setLoad?.(this.load);
  }
  /** 从最上面飞出去，按货物原件扣一次。车厢的损失另算。 */
  spill(heavy, side) {
    const g = this.g, r = this.roof; if (!r?.fill || g.over || g.guard) return;
    const { out, lost } = dropTop(g.run,heavy ? OVER.heavy : OVER.light), k = OVER.fly;
    for (let i=0; i<out.length; i++) {
      const c = out[i], p = r.vis.get(c), dir = i ? (i%2 ? -1 : 1) : -side;
      g.bodies.add(this.pools[c.type],this.s + r.root.position.z + (p?.z || 0),this.x - (p?.x || 0),this.h+r.root.position.y+(p?.y ?? r.height),{
        vs: this.v*k.speed, vx: dir*k.spread, vy: k.lift+i, spin: k.spin, scale: p?.s || 1, lift: (p?.h || k.touch)/2, bounce: k.bounce, life: k.life, onstep: this.rolling });
      g.run.loadRatio -= c.slots / g.run.stats.vanSlots;
    }
    this.load = weight(g.run.loadRatio,true); r.rebuild(g.run.cargo); g.roofCash -= lost;
    this.susV += OVER.kick; g.hud.lose(); g._minus(lost,L('车顶','Roof'),1); g.audio.play('drop'); g.engine.shake(OVER.shake);
  }
  /** 按剩余价值比例减少可见的货 */
  setRemain(r) { for (const it of this.items || []) it.m.count = Math.max(r > 0.02 ? 2 : 0, Math.round(it.n * r)); }

  flip(dir) { this.tumble = { t: 0, r: 0, wr: dir * 7.5, y: 0, vy: 6.5 }; }
  hold(dt) { this.braking = false; this._yaw(dt); this.fit(); }
  /** 供镜头插值 */
  get worldY() { return lerp(this.h, 0, 0) + this.g.track.elev(this.s); }
}

// 装卸口：面包车、车厢载重与换货规则、货物在车厢里真实堆叠、驶离动画
import * as THREE from 'three';
import { LOOT } from '../data/config.js';
import { clamp, damp, easeInOut, money } from '../core/util.js';
import { createVan } from '../art/vehicles.js';
import { vanLevels } from '../data/stages.js';
import { lootMesh } from '../art/loot.js';
import { toyTier } from '../art/toyShader.js';
import { InstPool, pose } from './pool.js';
import { TRIAL } from '../trial/flag.js';

// 车厢内的占地（格数 = 0.17m）、高度、缩放
const FOOT = { cash: [2, 1, 0.12, 1], gold: [3, 1, 0.13, 1], coin: [3, 3, 0.42, 0.95], bond: [2, 2, 0.12, 1], watch: [2, 2, 0.14, 1], ledger: [2, 2, 0.12, 1], diamond: [2, 2, 0.16, 1], jewel: [2, 2, 0.2, 1], trophy: [3, 3, 0.5, 0.9], pallet: [7, 6, 0.95, 0.74], statue: [9, 5, 0.6, 0.52] };
const VCAP = { cash: 300, gold: 170, coin: 26, bond: 20, watch: 20, ledger: 20, diamond: 20, jewel: 20 };
const U = 0.17;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class VanDock {
  constructor(S) {
    this.S = S; const v = (this.at = S.grid.van), lv = (id) => S.state.lvl('up', id);
    this.van = createVan(); this.van.setLevel(0, vanLevels(S.state));
    this.root = this.van.root; this.root.position.set(v.x, 0, v.rear + this.van.rear); this.root.rotation.y = Math.PI; // 车尾面对齐装卸口，加长的货厢往街那头伸
    S.scene.add(this.root); this.root.updateMatrixWorld(true);
    this.van.doors.open(1); this.door = 1;
    this.size = this.van.cargoSize;
    this.nx = Math.floor(this.size.x / U); this.nz = Math.floor(this.size.z / U);
    this.hf = new Float32Array(this.nx * this.nz);
    this.pools = {}; this.vis = new Map();
    this.weight = 0; this.value = 0; this.base = 0; this.cap = S.run.stats.vanCap; this.dip = 0; this.dipV = 0; this.speed = 0; this.gone = false;
    this.pitch = 0; this._lastLand = 0; this.dirty = 0; this.arts = 0;
  }
  /** 高档也用那只简化外壳替车身投影：轮廓一样，省两万多个三角形。车模换档时会改投影开关，所以每帧看一眼 */
  _shade() { const hi = toyTier.hi; if (this._hi === hi) return; this._hi = hi; if (hi) this.root.traverse((o) => { if (o.name === 'caster') o.visible = true; else if (o.isMesh && o.castShadow && o.geometry.index?.count > 36000) o.castShadow = false; }); }
  get ratio() { return this.weight / this.cap; }
  inZone(x, z, m = 0) { return Math.abs(x - this.at.x) < 1.95 + m && z > this.at.rear - 0.1 && z < this.at.rear + 2.55 + m; }
  /** 车厢口中心（投篮目标） */
  hoop(out) { return out.set(this.at.x, 1.35, this.at.rear); }

  // ---------- 装车规则 ----------
  /**
   * 尝试装入。opt: {q 完好度, hoop, trophy, from:Vector3, h:已有句柄, by:'crew', seed, mult, rest:同一趟还没卸的货 [{type,q}]}
   * 返回 {value, net 扣掉换下货物后的净增值, evicted:[...]}；载重不够且不值得换时返回 null
   */
  load(type, opt = {}) {
    const S = this.S, run = S.run, def = LOOT[type], w = def.weight, q = opt.q ?? 1;
    const perfect = def.method === 'fragile' && q >= 0.99;
    let value = S.level.val(type, q) * (opt.mult ?? 1) * (TRIAL && type === 'trophy' ? 1 : S.greed());
    if (perfect) value *= 1.1;
    if (opt.hoop) value *= 1 + run.stats.hoopBonus;
    value = Math.round(value);
    const plan = TRIAL && type === 'trophy' ? S.chase.room(w) : this._plan(w, value, opt.rest);
    if (!plan) return null;
    if (plan.pick.length) this._evict(plan.pick);
    const c = { type, value, weight: w, name: type === 'trophy' ? run.bank.trophy.name : def.name, base: S.level.val(type, 1) * (opt.mult ?? 1) };
    if (opt.hoop) c.hoop = true; if (q < 1) c.quality = +q.toFixed(3); if (type === 'trophy') c.trophy = true;
    run.cargo.push(c); this.weight += w; this.value += value; this.base += c.base;
    run.count[type] = (run.count[type] || 0) + 1;
    if (opt.by !== 'crew') run.handled[def.method] = (run.handled[def.method] || 0) + 1;
    if (opt.hoop) run.hoops++;
    if (perfect) run.perfectArt++;
    run.loadRatio = this.ratio;
    this._show(c, opt);
    if (plan.pick.length) this._evictFx(plan.pick);
    S.onLoaded?.(c, plan);
    return { value, net: value - plan.lose, evicted: plan.pick, c };
  }
  /**
   * 换货方案：腾出 w 公斤要踢掉哪些旧货。只踢价值密度更低的，并且整批来算——
   * 同一趟剩下的货（rest）能补进多腾出来的载重，一起计入收益。空间够返回空方案，不划算返回 null
   */
  _plan(w, value, rest) {
    const need = this.weight + w - this.cap;
    if (need <= 1e-6) return { pick: [], lose: 0 };
    if (w > this.cap) return null;
    const dens = value / w / 1.04, low = this.S.run.cargo.filter((c) => !c.trophy && c.value / c.weight < dens).sort((a, b) => a.value / a.weight - b.value / b.weight || a.value - b.value);
    // 方案一：从密度最低的开始踢，踢够为止；再把多踢的贵货捡回来
    let pick = [], kg = 0; for (const c of low) { pick.push(c); if ((kg += c.weight) >= need - 1e-6) break; }
    if (kg < need - 1e-6) return null;
    pick = pick.sort((a, b) => b.value - a.value).filter((c) => { if (kg - c.weight < need - 1e-6) return true; kg -= c.weight; return false; });
    let lose = 0; for (const c of pick) lose += c.value;
    // 方案二：单独一件就够，而且总价更低
    for (const c of low) if (c.weight >= need - 1e-6 && c.value < lose) { pick = [c]; lose = c.value; kg = c.weight; }
    if (lose < value) return { pick, lose };
    if (!rest) return null;
    const S = this.S, g = S.greed(), worst = Math.max(...pick.map((c) => c.value / c.weight)); let spare = kg - need, gain = value;
    const more = rest().map((b) => ({ v: S.level.val(b.type, b.q ?? 1) * g, w: LOOT[b.type].weight })).sort((a, b) => b.v / b.w - a.v / a.w);
    for (const b of more) if (b.w <= spare + 1e-6 && b.v / b.w > worst) { spare -= b.w; gain += b.v; if (lose < gain) return { pick, lose }; }
    return null;
  }
  _evict(pick) {
    const run = this.S.run, out = new Set(pick); run.cargo = run.cargo.filter((c) => !out.has(c));
    for (const c of pick) { this.weight -= c.weight; this.value -= c.value; this.base -= c.base; run.count[c.type]--; }
  }
  /** 预览：这类货（一趟 n 件）现在还能不能装 */
  accepts(type, q = 1, n = 1) {
    return !!this._plan(LOOT[type].weight, this.S.level.val(type, q) * this.S.greed(), n > 1 ? () => Array.from({ length: n - 1 }, () => ({ type, q })) : null);
  }
  _evictFx(out) {
    const S = this.S; let shown = 0;
    for (const c of out) {
      const e = this.vis.get(c); if (e) { this._kill(e); this.vis.delete(c); this.dirty++; }
      if (shown++ < 5 && VCAP[c.type]) {
        const h = S.items.make(c.type); if (h.pool && h.i < 0) continue;
        _v.set(this.at.x, 1.4, this.at.rear); const s = Math.random() < 0.5 ? -1 : 1;
        S.items.launch(h, _v, _w.set(this.at.x + s * (1.8 + Math.random() * 1.6), 0, this.at.rear - 0.4 - Math.random() * 2).clone(), { dur: 0.6, arc: 1.1, s1: 0.2 });
      }
    }
  }

  // ---------- 车厢堆叠 ----------
  _pool(type) {
    if (this.pools[type]) return this.pools[type]; const p = (this.pools[type] = new InstPool(lootMesh(type, { bankId: this.S.run.bankId }), VCAP[type], this.van.cargo, { cast: false }));
    for (const { im } of p.parts) { im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.size.y / 2, 0), this.size.z / 2 + 1.2); im.frustumCulled = true; } return p; // 货都在车厢里：车不在画面里就整批不画
  }
  _spot(type) {
    const [fw, fd, fh] = FOOT[type] || [2, 2, 0.15, 1], { nx, nz, hf } = this; let best = null, bs = 1e9;
    const tries = fw > 4 ? 20 : 26;
    for (let t = 0; t < tries; t++) {
      const rot = fw > 4 ? 0 : Math.random() < 0.5, w = Math.min(nx, rot ? fd : fw), d = Math.min(nz, rot ? fw : fd);
      const x = Math.floor(Math.random() * (nx - w + 1)), z = Math.floor(Math.random() * (nz - d + 1));
      let h = 0; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) h = Math.max(h, hf[(z + j) * nx + x + i]);
      const s = h + (1 - z / nz) * 0.3 + Math.random() * 0.05; // 车头侧(+z)先堆高，向车尾倾斜
      if (h + fh <= this.size.y + 0.02 && s < bs) { bs = s; best = { x, z, w, d, h, rot }; }
    }
    if (!best) return null;
    for (let j = 0; j < best.d; j++) for (let i = 0; i < best.w; i++) hf[(best.z + j) * nx + best.x + i] = best.h + fh;
    return { x: (best.x + best.w / 2) * U - (nx * U) / 2, y: best.h, z: (best.z + best.d / 2) * U - (nz * U) / 2, yaw: (best.rot ? Math.PI / 2 : 0) + (Math.random() - 0.5) * 0.18 };
  }
  _artSpot() { // 名画靠两侧厢壁立着
    const i = this.arts++; if (i > 7) return null; const s = i & 1 ? 1 : -1;
    return { x: s * (this.size.x / 2 - 0.12 - (i >> 1) * 0.1), y: 0, z: this.size.z * 0.12 + ((i >> 1) % 2) * 0.1, yaw: -s * Math.PI / 2, tilt: -0.1, s: Math.min(0.92, (this.size.y - 0.02) / 1.02) };
  }
  _show(c, opt) {
    const S = this.S, type = c.type, sp = type === 'painting' ? this._artSpot() : this._spot(type);
    const from = opt.from ? _v.copy(opt.from) : _v.set(this.at.x, 1, this.at.rear + 1.5);
    const sc = sp?.s ?? FOOT[type]?.[3] ?? 1;
    this.root.updateMatrixWorld(true);
    const to = _w.set(sp?.x ?? 0, sp?.y ?? this.size.y * 0.6, sp?.z ?? 0).applyMatrix4(this.van.cargo.matrixWorld).clone();
    const land = () => {
      this.dipV += 0.25 + Math.min(2.4, c.weight * 0.02);
      const now = S.t; if (now - this._lastLand > 0.03) { this._lastLand = now; }
      if (sp && !this.vis.has(c) && S.run.cargo.includes(c)) this._put(c, sp, sc);
      opt.landed?.(c);
    };
    if (opt.h) S.items.launch(opt.h, from, to, { dur: opt.dur ?? 0.38, arc: opt.arc ?? 0.7, spin: opt.spin ?? 1, s1: sc, done: (h) => { S.items.kill(h); land(); } });
    else {
      const h = S.items.make(type, { seed: opt.seed }); if (h.pool && h.i < 0) { land(); return; }
      S.items.launch(h, from, to, { dur: opt.dur ?? 0.38, arc: opt.arc ?? 0.7, spin: opt.spin ?? 1, s1: sc, done: (q) => { S.items.kill(q); land(); } });
    }
  }
  _put(c, sp, sc) {
    if (VCAP[c.type]) { const p = this._pool(c.type), i = p.alloc(); if (i < 0) return; p.set(i, pose(sp.x, sp.y, sp.z, sp.yaw, 0, 0, sc)); this.vis.set(c, { p, i, sp, sc }); return; }
    const m = lootMesh(c.type, { bankId: this.S.run.bankId, seed: c.seed || 0 }); m.scale.setScalar(sc); m.position.set(sp.x, sp.y, sp.z); m.rotation.set(sp.tilt || 0, sp.yaw, 0, 'YXZ');
    if (c.type === 'statue') { m.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'YXZ'); m.position.set(sp.x + 0.5, sp.y + 0.3, sp.z); }
    this.van.cargo.add(m); this.vis.set(c, { mesh: m, sp, sc });
  }
  _kill(e) { if (e.p) e.p.release(e.i); else e.mesh.removeFromParent(); }
  _relayout() { // 换货后重新码一次，避免悬空
    const list = [...this.vis.keys()]; for (const c of list) this._kill(this.vis.get(c)); this.vis.clear(); this.hf.fill(0); this.arts = 0;
    for (const c of list) { const sp = c.type === 'painting' ? this._artSpot() : this._spot(c.type); if (sp) this._put(c, sp, sp.s ?? FOOT[c.type]?.[3] ?? 1); }
    this.dirty = 0;
  }

  // ---------- 每帧 ----------
  update(dt) {
    this.dipV += (-this.dip * 170 - this.dipV * 11) * dt; this.dip += this.dipV * dt; this.dip = clamp(this.dip, -0.05, 0.12);
    if (this.dirty > 12) this._relayout();
    this.van.setLoad?.(this.ratio);
    this.root.position.y = -this.dip * 0.5; this.root.rotation.x = -this.dip * 0.25 + this.pitch;
    this.van.animate(dt, { speed: this.speed, steer: 0, boost: this.boost || false, brake: this.speed < 0.1, damage: 0 }); this._shade();
  }
  /** 驶离。k: 0..1.6 秒进度 */
  depart(t, dt) {
    const shut = clamp(t / 0.32, 0, 1); this.door = 1 - easeInOut(shut); this.van.doors.open(this.door);
    if (t > 0.42) { this.speed = damp(this.speed, 26, 1.6, dt); this.pitch = damp(this.pitch, -0.05, 6, dt); }
    this.root.position.z -= this.speed * dt;
  }
  label() { return `${Math.round(this.weight)}/${this.cap}`; }
  valueText() { return money(this.value); }
}

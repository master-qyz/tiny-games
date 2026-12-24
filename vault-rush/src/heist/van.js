// 装卸口：面包车、车厢载重与换货规则、货物在车厢里真实堆叠、驶离动画
import * as THREE from 'three';
import { LOOT } from '../data/config.js';
import { clamp, damp, easeInOut, money } from '../core/util.js';
import { createVan } from '../art/vehicles.js';
import { lootMesh } from '../art/loot.js';
import { InstPool, pose } from './pool.js';

// 车厢内的占地（格数 = 0.17m）、高度、缩放
const FOOT = { cash: [2, 1, 0.12, 1], gold: [3, 1, 0.13, 1], coin: [3, 3, 0.42, 0.95], bond: [2, 2, 0.12, 1], watch: [2, 2, 0.14, 1], ledger: [2, 2, 0.12, 1], diamond: [2, 2, 0.16, 1], jewel: [2, 2, 0.2, 1], trophy: [3, 3, 0.5, 0.9], pallet: [7, 6, 0.95, 0.74], statue: [9, 5, 0.6, 0.52] };
const VCAP = { cash: 300, gold: 170, coin: 26, bond: 20, watch: 20, ledger: 20, diamond: 20, jewel: 20 };
const U = 0.17;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class VanDock {
  constructor(S) {
    this.S = S; const v = (this.at = S.grid.van), lv = (id) => S.state.lvl('up', id);
    this.van = createVan({ level: lv('cargo') });
    this.van.setLevel?.(lv('cargo'), { armor: lv('armor'), engine: lv('engine'), nitro: lv('nitro'), tires: lv('tires'), cargo: lv('cargo') });
    this.root = this.van.root; this.root.position.set(v.x, 0, v.z); this.root.rotation.y = Math.PI;
    S.scene.add(this.root); this.root.updateMatrixWorld(true);
    this.van.doors.open(1); this.door = 1;
    this.size = this.van.cargoSize;
    this.nx = Math.floor(this.size.x / U); this.nz = Math.floor(this.size.z / U);
    this.hf = new Float32Array(this.nx * this.nz);
    this.pools = {}; this.vis = new Map();
    this.weight = 0; this.value = 0; this.cap = S.run.stats.vanCap; this.dip = 0; this.dipV = 0; this.speed = 0; this.gone = false;
    this.pitch = 0; this._lastLand = 0; this.dirty = 0; this.arts = 0;
  }
  get ratio() { return this.weight / this.cap; }
  inZone(x, z, m = 0) { return Math.abs(x - this.at.x) < 1.95 + m && z > this.at.rear - 0.1 && z < this.at.rear + 2.55 + m; }
  /** 车厢口中心（投篮目标） */
  hoop(out) { return out.set(this.at.x, 1.35, this.at.rear); }

  // ---------- 装车规则 ----------
  /**
   * 尝试装入。opt: {q 完好度, hoop, trophy, from:Vector3, h:已有句柄, by:'crew', seed, mult}
   * 返回 {value, evicted:[...]}；载重不够且不值得换时返回 null
   */
  load(type, opt = {}) {
    const S = this.S, run = S.run, def = LOOT[type], w = def.weight, q = opt.q ?? 1;
    const perfect = def.method === 'fragile' && q >= 0.99;
    let value = S.level.val(type, q) * (opt.mult ?? 1) * S.greed();
    if (perfect) value *= 1.1;
    if (opt.hoop) value *= 1 + run.stats.hoopBonus;
    value = Math.round(value);
    const out = this._evict(w, value, type);
    if (!out) return null;
    const c = { type, value, weight: w, name: type === 'trophy' ? run.bank.trophy.name : def.name };
    if (opt.hoop) c.hoop = true; if (q < 1) c.quality = +q.toFixed(3); if (type === 'trophy') c.trophy = true;
    run.cargo.push(c); this.weight += w; this.value += value;
    run.count[type] = (run.count[type] || 0) + 1;
    if (opt.by !== 'crew') run.handled[def.method] = (run.handled[def.method] || 0) + 1;
    if (opt.hoop) run.hoops++;
    if (perfect) run.perfectArt++;
    run.loadRatio = this.ratio;
    this._show(c, opt);
    if (out.length) this._evictFx(out);
    S.onLoaded?.(c, opt);
    return { value, evicted: out, c };
  }
  /** 腾出 w 公斤：只踢价值密度更低、总价更低的货。返回踢掉的条目，不划算返回 null */
  _evict(w, value, type) {
    const run = this.S.run; let need = this.weight + w - this.cap;
    if (need <= 1e-6) return [];
    if (w > this.cap) return null;
    const dens = value / w, pick = new Set(); let lose = 0;
    while (need > 1e-6) {
      let b = null, bd = dens / 1.04;
      for (const c of run.cargo) { if (pick.has(c) || c.trophy) continue; const d = c.value / c.weight; if (d < bd) { bd = d; b = c; } }
      if (!b) return null;
      pick.add(b); need -= b.weight; lose += b.value;
    }
    if (lose >= value) return null;
    const out = [...pick];
    this.S.run.cargo = run.cargo.filter((c) => !pick.has(c));
    for (const c of out) { this.weight -= c.weight; this.value -= c.value; run.count[c.type]--; }
    return out;
  }
  /** 预览：这类货现在还能不能装（给提示用） */
  accepts(type, q = 1) {
    const run = this.S.run, w = LOOT[type].weight, value = this.S.level.val(type, q) * this.S.greed();
    let need = this.weight + w - this.cap; if (need <= 1e-6) return true; if (w > this.cap) return false;
    const dens = value / w / 1.04; let lose = 0;
    const low = run.cargo.filter((c) => !c.trophy && c.value / c.weight < dens).sort((a, b) => a.value / a.weight - b.value / b.weight);
    for (const c of low) { need -= c.weight; lose += c.value; if (need <= 0) return lose < value; }
    return false;
  }
  _evictFx(out) {
    const S = this.S, n = {}; let shown = 0;
    for (const c of out) {
      n[c.type] = (n[c.type] || 0) + 1;
      const e = this.vis.get(c); if (e) { this._kill(e); this.vis.delete(c); this.dirty++; }
      if (shown++ < 5 && VCAP[c.type]) {
        const h = S.items.make(c.type); if (h.pool && h.i < 0) continue;
        _v.set(this.at.x, 1.4, this.at.rear); const s = Math.random() < 0.5 ? -1 : 1;
        S.items.launch(h, _v, _w.set(this.at.x + s * (1.8 + Math.random() * 1.6), 0, this.at.rear - 0.4 - Math.random() * 2).clone(), { dur: 0.6, arc: 1.1, s1: 0.2 });
      }
    }
    const unit = { cash: '捆', gold: '根', coin: '袋' };
    const txt = Object.entries(n).map(([t, k]) => `${k}${unit[t] || '件'}${LOOT[t].name.replace(/捆$/, '')}`).join('、');
    S.swapNote?.(txt);
  }

  // ---------- 车厢堆叠 ----------
  _pool(type) { return (this.pools[type] ||= new InstPool(lootMesh(type, { bankId: this.S.run.bankId }), VCAP[type], this.van.cargo, { cast: false })); }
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
    this.van.animate(dt, { speed: this.speed, steer: 0, boost: this.boost || false, brake: this.speed < 0.1, damage: 0 });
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

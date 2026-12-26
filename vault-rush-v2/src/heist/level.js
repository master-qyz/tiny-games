// 建关：墙体、地面、陈设、可搬走的容器（货架/金条架/保管箱/展柜/画/钞票垛/巨像/镇馆之宝）
import * as THREE from 'three';
import { LOOT, BOX_DROPS } from '../data/config.js';
import { makeRng, clamp, easeOutBack } from '../core/util.js';
import { Kit, box, taper } from '../art/kit.js';
import * as P from '../art/props.js';
import { FURN } from './furn.js';
import { lootMesh } from '../art/loot.js';
import { mat } from '../art/materials.js';
import { Grid, CELL } from './grid.js';
import { buildFloor, mix } from './floor.js';
import { buildWalls, vaultJamb, gateJamb } from './walls.js';
import { buildDecor } from './decor.js';
import { buildStreet } from './street.js';
import { buildCeiling } from './ceiling.js';
import { MAPS } from './maps.js';
import { setLite } from './lite.js';
import { InstBatch, bakeStatic } from './pool.js';

const Q2 = new THREE.Vector3();
const LOOT_OF = { C: 'cash', c: 'cash', G: 'gold' };
export const TIER = ['bond', 'watch', 'ledger', 'diamond'];

export class Level {
  constructor(S, map) {
    this.S = S; this.map = map; this.grid = new Grid(map);
    this.pal = S.run.bank.pal;
    this.root = new THREE.Group(); S.scene.add(this.root);
    this.rng = makeRng(S.run.seed);
    this.shelves = []; this.boxes = []; this.cases = []; this.arts = []; this.pallets = []; this.statues = []; this.gates = []; this.entries = []; this.trophy = null;
    this.total = 0;
    const statics = []; setLite(S.engine.tier);
    const W = buildWalls(this.grid, this.pal, S.light.L, S.run.bankId, S.engine.tier); this.globes = W.globes; this.root.add(W.group);
    this._openings(statics); this._props(statics); this._yard(statics);
    this.floor = buildFloor(this.grid, S, S.rf);
    this.street = buildStreet(S, this.grid, S.rf, this.floor.voids); S.rf.hide.push(this.street.group);
    this.root.add(this.floor.group, bakeStatic(statics, { size: S.engine.tier > 1 ? 13 : 26, name: 'statics' }), buildDecor(this.grid, this.pal, S.light.L, S.run.bankId, S.engine.tier), this.street.group);
    this.ceiling = buildCeiling(this.grid, S.light.L, S.run.bankId); this.root.add(this.ceiling);
    this.doorBatch?.build();
  }
  dispose() { this.floor.dispose(); this.street.dispose(); }
  /** 单件价值。第一家银行的镇馆之宝只是枚纪念币，按地图 trophyMul 折价，免得新手第一单就跳级 */
  val(type, q = 1) { return this.S.state.lootValue(type, this.S.run, q) * (type === 'trophy' ? MAPS[this.S.run.bankId].trophyMul || 1 : 1); }

  // ---------- 门洞 ----------
  _openings(out) {
    const G = this.grid;
    const runs = (c) => { // 同类门格按横向连续分组
      const left = (G.marks[c] || []).slice(), res = [];
      while (left.length) { const a = left.shift(), g = [a]; let i; while ((i = left.findIndex((b) => b.cz === a.cz && b.cx === g[g.length - 1].cx + 1)) >= 0) g.push(left.splice(i, 1)[0]); res.push(g); }
      return res;
    };
    const jambs = new Kit();
    // 圆形金库门：开着靠在门洞左侧墙上（开场时甩开）
    for (const g of runs('O')) {
      const x0 = g[0].x - 1, x1 = g[g.length - 1].x + 1, z = g[0].z;
      vaultJamb(jambs, x0, z, -1); vaultJamb(jambs, x1, z, 1);
      // 只挂门扇：铰链在门洞左侧，开着时内侧的机构朝镜头。门洞更宽时门也更大
      const sc = x1 - x0 > 5 ? 1.16 : 1.02, hinge = new THREE.Group(), { group: d, wheel } = P.vaultLeaf(); hinge.position.set(x0 - 0.42, 0, z + 0.86);
      d.scale.setScalar(sc); d.position.set(-(P.VAULT_R + 0.24) * sc, (P.VAULT_R + 0.12) * sc, -0.06 * sc); hinge.add(d); this.root.add(hinge);
      this.vaultDoor = { hinge, x: x0, cx: (x0 + x1) / 2, w: x1 - x0, z, set: (t) => { const u = clamp((t - 0.12) / 0.88, 0, 1); hinge.rotation.y = 0.06 + (1 - u) * 2.75; wheel.rotation.z = -t * 9; } };
      this.vaultDoor.set(1);
    }
    // 闸门
    for (const g of runs('X')) {
      const x0 = g[0].x - 1, x1 = g[g.length - 1].x + 1, z = g[0].z;
      gateJamb(jambs, x0, z, -1); gateJamb(jambs, x1, z, 1);
      const leaves = g.map((c) => { const l = P.gate(); l.position.set(c.x, 0, z); this.root.add(l); return l; });
      const gate = { x: (x0 + x1) / 2, z, leaves, open: 0, state: 'shut', t: 0, solid: G.solidBox(x0, z - 0.3, x1, z + 0.3, { tag: 'gate', h: 2 }) };
      this.gates.push(gate);
    }
    if (jambs.pos.length) out.push(jambs.mesh());
    // 安保大门：平时锁着，警报后撞开
    for (const m of G.marks.E || []) {
      const west = m.cx === 0, s = west ? 1 : -1, g = new THREE.Group(); g.position.set(m.x, 0, m.z);
      const frame = new Kit(); frame.both((k, q) => { k.add(box(0.95, 1.9, 0.3, 0.05), '#22406e', 'paint', { y: 0.95, z: q * 1.1 }); k.add(box(1.05, 0.14, 0.4, 0.04), '#d9a441', 'brass', { y: 1.95, z: q * 1.1 }); });
      const fm = frame.mesh(); fm.position.set(m.x, 0, m.z); out.push(fm);
      const leaf = [1, -1].map((q) => {
        const piv = new THREE.Group(); piv.position.set(0, 0, q * 0.97);
        const k = new Kit(); k.add(box(0.12, 1.66, 0.94, 0.04), '#30568f', 'paint', { y: 0.86, z: -q * 0.48 }); k.add(box(0.14, 0.42, 0.6, 0.03), '#9fd0dc', 'glassy', { y: 1.2, z: -q * 0.48 }); k.add(box(0.2, 0.08, 0.66, 0.03), '#ffc23d', 'brass', { y: 0.8, z: -q * 0.48 }); k.add(box(0.135, 0.26, 0.86, 0.01), '#9fb0b8', 'brushed', { y: 0.19, z: -q * 0.48 }); for (const y of [0.98, 1.42]) k.add(box(0.15, 0.03, 0.66, 0.008), '#1b2f50', 'satin', { y, z: -q * 0.48 }); for (const y of [0.3, 0.86, 1.42]) k.add(box(0.17, 0.12, 0.07, 0.01), '#9fb0b8', 'metal', { y, z: -q * 0.04 });
        piv.add(k.mesh()); g.add(piv); return { piv, q };
      });
      const lampM = new THREE.MeshStandardMaterial({ color: '#8c1f12', emissive: '#ff2a12', emissiveIntensity: 0.15, roughness: 0.3 });
      const lampG = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, 6.3, 0, 1.6), lampM);
      const L2 = lampG.clone(); lampG.position.set(0, 2.02, 1.1); L2.position.set(0, 2.02, -1.1); g.add(lampG, L2);
      this.root.add(g);
      G.solidBox(west ? m.x - 1 : m.x - 0.25, m.z - 1, west ? m.x + 0.25 : m.x + 1, m.z + 1, { tag: 'door', h: 9 });
      this.entries.push({ x: m.x, z: m.z, s, in: { x: m.x + s * 2, z: m.z }, leaf, lamp: lampM, open: 0, want: 0 });
    }
  }
  setEntry(e, t) { for (const { piv, q } of e.leaf) piv.rotation.y = q * e.s * t * 1.75; }

  // ---------- 陈设与货物 ----------
  /** 靠墙摆放：返回 {x,z,yaw}，depth 为物体进深 */
  _mount(m, depth, order) {
    const n = this.grid.wallNear(m.cx, m.cz, order);
    if (!n) return { x: m.x, z: m.z, yaw: 0, n: null };
    const o = n.off - depth / 2 - 0.02;
    return { x: m.x + n.dx * o, z: m.z + n.dz * o, yaw: n.yaw, n };
  }
  _solid(x, z, yaw, w, d, h) { const s = Math.abs(Math.sin(yaw)) > 0.5; const a = (s ? d : w) / 2, b = (s ? w : d) / 2; this.grid.solidBox(x - a, z - b, x + a, z + b, { tag: 'prop', h }); }
  _props(out) {
    const M = this.grid.marks, S = this.S, fill = this.map.fill, rng = this.rng, bankId = S.run.bankId;
    const put = (o, p) => { o.position.set(p.x, 0, p.z); o.rotation.y = p.yaw; o.updateMatrixWorld(true); return o; };
    // 货架与金条架
    const rack = (m, type, n) => {
      const cash = type === 'cash', o = cash ? P.cashShelf() : P.goldRack(), p = this._mount(m, cash ? 0.6 : 0.62);
      put(o, p); out.push(o); this._solid(p.x, p.z, p.yaw, 1.8, cash ? 0.6 : 0.7, cash ? 1.9 : 1);
      const slots = o.userData.slots.slice(0, n).map((v) => v.clone().applyMatrix4(o.matrixWorld));
      const u = { type, x: p.x + Math.sin(p.yaw) * 0.35, z: p.z + Math.cos(p.yaw) * 0.35, yaw: p.yaw, slots, h: [], n: slots.length };
      slots.forEach((v, i) => { const h = S.items.make(type); u.h.push(h); S.items.place(h, v.x, v.y, v.z, p.yaw + (rng() - 0.5) * 0.14); });
      this.shelves.push(u); this.total += u.n * this.val(type);
    };
    for (const c of ['C', 'c', 'G']) for (const m of M[c] || []) rack(m, LOOT_OF[c], fill[c]);
    // 钱袋：直接就是地上的可搬物
    for (const m of [...(M.B || []), ...(M.b || [])]) {
      const n = m.c === 'B' ? fill.B : 1, nr = this.grid.wallNear(m.cx, m.cz), ox = (nr?.dx || 0) * 0.45, oz = (nr?.dz || 0) * 0.45, base = P.coinPile();
      if (m.c === 'B') { base.position.set(m.x + ox, 0, m.z + oz); out.push(base); }
      const sl = base.userData.slots;
      for (let i = 0; i < n; i++) { const v = m.c === 'B' ? sl[i % sl.length] : { x: 0, y: 0, z: 0 }; S.items.drop({ type: 'coin', q: 1 }, m.x + ox + v.x, m.c === 'B' ? Math.max(0.1, v.y) : 0, m.z + oz + v.z, 0, 0, 0, { rest: true, hold: 0 }); this.total += this.val('coin'); }
    }
    // 保管箱墙
    this.doorBatch = new InstBatch(this.root);
    const w8 = BOX_DROPS.map(([t, w]) => [t, w * (1 + S.run.stats.luck * [0, 0.6, 1.2, 1.8][TIER.indexOf(t)])]);
    const wallBox = (m) => {
      const o = P.depositWall(), p = this._mount(m, 0.5); put(o, p);
      this._solid(p.x, p.z, p.yaw, 1.86, 0.55, 2.1);
      const doors = o.userData.doors; doors.forEach((d) => { d.mesh.userData.par = d.mesh.parent; });
      // 门单独实例化，箱体并入静态批
      const shell = o; for (const d of doors) d.mesh.traverse((q) => { q.userData.nobake = true; });
      out.push(shell);
      doors.forEach((d) => {
        this.doorBatch.add(d.mesh);
        const front = d.pos.clone().applyMatrix4(o.matrixWorld), type = rng.weighted(w8);
        const b = { door: d, x: front.x, y: d.pos.y, z: front.z, yaw: p.yaw, type, open: 0, done: false };
        this.boxes.push(b); this.total += this.val(type);
      });
    };
    for (const m of M.D || []) wallBox(m);
    // 展柜
    for (const m of M.J || []) {
      const p = this._mount(m, 1), o = P.displayCase(); if (p.n) { p.x = m.x + p.n.dx * 0.5; p.z = m.z + p.n.dz * 0.5; }
      const free = !p.n; if (free) p.yaw = 0;
      put(o, p); this.root.add(o); this._solid(p.x, p.z, 0, 1.06, 1.06, 1.45);
      const top = o.userData.top.clone().applyMatrix4(o.matrixWorld), h = S.items.make('jewel'); S.items.place(h, top.x, top.y, top.z, p.yaw);
      this.cases.push({ obj: o, x: p.x, z: p.z, top, h, prog: 0, done: false }); this.total += this.val('jewel');
    }
    // 名画
    let seed = S.run.seed % 97;
    for (const m of M.A || []) this._painting(m, ++seed, out, put);
    // 钞票垛 / 巨像
    for (const m of M.P || []) this.addPallet(m.x, m.z, rng.pick([0, 0, Math.PI / 2]));
    for (const m of M.S || []) this.addStatue(m.x, m.z, 0);
    // 镇馆之宝
    for (const m of M.T || []) {
      const ped = P.pedestal(); put(ped, { x: m.x, z: m.z, yaw: 0 });
      const top = ped.userData.top.clone().applyMatrix4(ped.matrixWorld);
      if (!S.run.trophyTaken) {
        out.push(ped); this._solid(m.x, m.z, 0, 1, 1, 0.8);
        const mesh = lootMesh('trophy', { bankId }); mesh.position.copy(top); this.root.add(mesh);
        this.trophy = { x: m.x, z: m.z, top, mesh, base: ped, taken: false }; this.total += this.val('trophy');
      } else this._swap(m, out, put, rack, wallBox, ped);
    }
    // 家具：[名字, cx, cz, 朝向(四分之一圈数), 选项]
    for (const [id, cx, cz, r = 0, o = {}] of this.map.props || []) {
      const f = FURN[id], x = this.grid.X(cx), z = this.grid.Z(cz), yaw = (r * Math.PI) / 2, m = f.make(o); put(m, { x, z, yaw }); out.push(m);
      if (f.gate) for (const s of [-1, 1]) { const e = (f.w - f.gate) / 2, k = s * (f.w - e) / 2; this._solid(x + Math.cos(yaw) * k, z - Math.sin(yaw) * k, yaw, e, f.d, f.h); }
      else this._solid(x, z, yaw, f.w, f.d, f.h);
    }
    // 装饰
    const deco = { p: ['plant', 0.5, 0.5], d: ['desk', 1.7, 0.75], k: ['crate', 0.9, 0.9], l: ['lamp', 0.36, 0.36], r: ['barrier', 1.6, 0.3] };
    for (const c in deco) for (const m of M[c] || []) {
      const [fn, w, d] = deco[c], n = this.grid.wallNear(m.cx, m.cz), n2 = n && this.grid.wallNear(m.cx, m.cz, n.dx ? 'NS' : 'WE');
      const x = m.x + (c === 'r' ? 0 : ((n?.dx || 0) + (n2?.dx || 0)) * (1.6 - w / 2)), z = m.z + (c === 'r' ? 0 : ((n?.dz || 0) + (n2?.dz || 0)) * (1.6 - d / 2));
      const o = P[fn](); put(o, { x, z, yaw: c === 'k' ? 0.3 : 0 }); out.push(o); this._solid(x, z, 0, w, d, c === 'l' ? 0.4 : 1);
    }
  }
  _painting(m, seed, out, put) {
    const n = this.grid.wallNear(m.cx, m.cz), hang = n && n.h > 2, o = hang ? P.paintingMount() : P.easel(), S = this.S;
    const p = hang ? { x: m.x + n.dx * (n.off - 0.04), z: m.z + n.dz * (n.off - 0.04), yaw: n.yaw } : { x: m.x + (n?.dx || 0) * 0.6, z: m.z + (n?.dz || 0) * 0.6, yaw: n?.yaw || 0 };
    put(o, p); if (hang) o.position.y = o.userData.top.y < 1 ? 0.75 - o.userData.top.y : 0; o.updateMatrixWorld(true); out.push(o);
    if (!hang) this._solid(p.x, p.z, p.yaw, 1, 0.5, 1.2);
    const top = o.userData.top.clone().applyMatrix4(o.matrixWorld), mesh = lootMesh('painting', { bankId: S.run.bankId, seed });
    mesh.position.copy(top); mesh.rotation.set(o.userData.tilt || 0, p.yaw, 0, 'YXZ'); this.root.add(mesh);
    this.arts.push({ x: p.x + Math.sin(p.yaw) * 0.5, z: p.z + Math.cos(p.yaw) * 0.5, yaw: p.yaw, top, mesh, seed, taken: false });
    this.total += this.val('painting');
  }
  addPallet(x, z, yaw) {
    const mesh = lootMesh('pallet', { bankId: this.S.run.bankId, seed: this.pallets.length }); mesh.position.set(x, 0, z); mesh.rotation.y = yaw; this.root.add(mesh);
    const c = { x, z, r: 0.82, h: 1.3, on: true, tag: 'pallet' }; this.grid.circles.push(c);
    const p = { x, z, yaw, mesh, c, loss: 0, vx: 0, vz: 0, loaded: false }; c.owner = p; this.pallets.push(p); this.total += this.val('pallet'); return p;
  }
  addStatue(x, z, yaw) {
    const mesh = lootMesh('statue', { bankId: this.S.run.bankId, seed: this.statues.length }); mesh.position.set(x, 0, z); mesh.rotation.y = yaw; this.root.add(mesh);
    const c = { x, z, r: 0.78, h: 2.2, on: true, tag: 'statue' }; this.grid.circles.push(c);
    const s = { x, z, yaw, mesh, c, state: 'idle' }; c.owner = s; this.statues.push(s); this.total += this.val('statue'); return s;
  }
  /** 镇馆之宝拿走后，同一位置换成高价战利品 */
  _swap(m, out, put, rack, wallBox, ped) {
    const t = this.map.swap;
    if (t === 'J') { const o = P.displayCase(); put(o, { x: m.x, z: m.z, yaw: 0 }); this.root.add(o); this._solid(m.x, m.z, 0, 1.06, 1.06, 1.45); const top = o.userData.top.clone().applyMatrix4(o.matrixWorld), h = this.S.items.make('jewel'); this.S.items.place(h, top.x, top.y, top.z); this.cases.push({ obj: o, x: m.x, z: m.z, top, h, prog: 0, done: false }); this.total += this.val('jewel'); return; }
    if (t === 'A') { this._painting(m, this.S.run.seed % 89 + 7, out, put); return; }
    if (t === 'D') { wallBox(m); return; }
    // 金条塔：基座上码 9 根
    out.push(ped); this._solid(m.x, m.z, 0, 1, 1, 0.8);
    const y0 = ped.userData.top.y, u = { type: 'gold', x: m.x, z: m.z + 0.5, yaw: 0, slots: [], h: [], n: 0, all: true };
    for (let l = 0; l < 5; l++) for (let i = 0; i < 2; i++) u.slots.push(new THREE.Vector3(m.x + (l & 1 ? 0 : i ? 0.24 : -0.24), y0 + l * 0.135, m.z + (l & 1 ? (i ? 0.24 : -0.24) : 0)));
    u.slots.forEach((v, i) => { const h = this.S.items.make('gold'); u.h.push(h); this.S.items.place(h, v.x, v.y, v.z, (i >> 1) & 1 ? 0 : Math.PI / 2); });
    u.n = u.slots.length; this.shelves.push(u); this.total += u.n * this.val('gold');
  }

  // ---------- 装卸院 ----------
  _yard(out) {
    const G = this.grid, v = G.van, pal = this.pal, k = new Kit();
    let x0 = Infinity, x1 = -Infinity; const z0 = G.oz;
    for (let cx = 0; cx < G.W; cx++) if (G.at(cx, 0) === ',') { x0 = Math.min(x0, G.X(cx) - 1); x1 = Math.max(x1, G.X(cx) + 1); }
    this.yard = { x0, x1, z0 };
    const curb = mix(this.S.run.bankId === 5 ? '#e2d6c0' : pal.wall2, '#8a6f55', 0.35), cx = (x0 + x1) / 2;
    // 院墙矮沿
    const edge = (a, b, c, d) => k.add(box(Math.abs(b - a) + 0.36, 0.5, Math.abs(d - c) + 0.36, 0.06), curb, 'satin', { x: (a + b) / 2, y: 0.12, z: (c + d) / 2 });
    if (v.x - 5.4 > x0) edge(x0, v.x - 5.4, z0 + 0.1, z0 + 0.1);
    if (v.x + 5.4 < x1) edge(v.x + 5.4, x1, z0 + 0.1, z0 + 0.1);
    let zb = z0; for (let cz = 0; cz < G.H && G.at(G.CX(cx), cz) !== '#' && cz < 4; cz++) zb = z0 + (cz + 1) * CELL;
    edge(x0 + 0.1, x0 + 0.1, z0, zb + 0.4); edge(x1 - 0.1, x1 - 0.1, z0, zb + 0.4);
    // 车尾坡道
    k.at({ x: v.x, z: v.rear + 0.62, y: 0.3 }, (q) => { q.add(taper(1.7, 0.08, 1.35, 1.7, 1.35, 0.02), '#8a5a34', 'satin', { rx: 0.44 }); q.both((u, s) => u.add(box(0.07, 0.12, 1.36, 0.02), '#ffc23d', 'satin', { x: 0.85 * s, rx: 0.44, y: 0.02 })); });
    const m = k.mesh(); out.push(m);
    const add = (o, x, z, yaw = 0, s = 1, solid = 0.5) => { o = o.root || o; o.position.set(x, 0, z); o.rotation.y = yaw; o.scale.setScalar(s); o.updateMatrixWorld(true); out.push(o); if (solid) G.solidBox(x - solid, z - solid, x + solid, z + solid, { tag: 'prop', h: 1.2 }); };
    const rng = makeRng(this.S.run.bankId * 7 + 3);
    // 院角杂物：不挡道
    const cors = [[x0 + 0.9, zb - 0.9], [x1 - 0.9, zb - 0.9], [x0 + 0.9, z0 + 1], [x1 - 0.9, z0 + 1]].filter(([x]) => Math.abs(x - v.x) > 4);
    cors.forEach(([x, z], i) => { if (i < 2) { add(P.crate(), x, z, rng() * 0.6, 1); if (rng() < 0.6) add(P.crate(), x + (i ? -1.05 : 1.05), z, 0.2, 0.8, 0.4); } else add(P.plant(), x, z, 0, 1.15, 0.35); });
    // 招牌：立在朝向院子的后墙上
    try {
      const sg = P.sign(this.map.sign, { color: pal.trim === '#ffc23d' ? '#ef4a2a' : pal.trim }), hw = G.walls.find((w) => w.dir === 'h' && w.tall && w.z0 > v.rear);
      if (hw) { const b = new THREE.Box3().setFromObject(sg), sc = Math.min(2.2, 4.6 / Math.max(0.1, b.max.x - b.min.x)); sg.scale.setScalar(sc); sg.position.set(clamp((hw.x0 + hw.x1) / 2, v.x - 9, v.x + 9), hw.h + 0.02, hw.z1 + 0.1); out.push(sg); }
    } catch { /* 同上 */ }
  }

  // ---------- 状态推进 ----------
  openBox(b) { b.done = true; b.anim = 0; }
  update(dt) {
    for (const b of this.boxes) if (b.done && b.open < 1) { b.open = Math.min(1, b.open + dt * 3.2); b.door.open(easeOutBack(b.open)); this.doorBatch.refresh(b.door.mesh); }
    for (const e of this.entries) {
      if (Math.abs(e.want - e.open) > 0.001) { e.open += (e.want - e.open) * (1 - Math.exp(-(e.want ? 16 : 5) * dt)); this.setEntry(e, e.open); }
    }
    if (this.trophy && !this.trophy.taken) { const t = this.trophy; t.mesh.rotation.y += dt * 0.7; t.mesh.position.y = t.top.y + 0.06 + Math.sin(this.S.t * 2) * 0.04; }
  }
  /** 供提示箭头/机器人用：某类还剩多少 */
  left(type) { return type === 'coin' ? this.S.items.loose.filter((l) => l.type === 'coin').length : this.shelves.reduce((a, s) => a + (s.type === type ? s.n : 0), 0); }
}
export const weightOf = (t) => LOOT[t].weight;
export { Q2 };

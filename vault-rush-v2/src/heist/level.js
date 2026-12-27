// 建关：墙体、地面、陈设、可搬走的容器（货架/金条架/保管箱/展柜/画/钞票垛/巨像/镇馆之宝）
import * as THREE from 'three';
import { LOOT, BOX_DROPS } from '../data/config.js';
import { makeRng, clamp, easeOutBack } from '../core/util.js';
import { Kit, box, taper, withDetail } from '../art/kit.js';
import * as P from '../art/props.js';
import { FURN, hung } from './furn.js';
import { tillTray, smallSafe, cashCart } from '../art/furniture.js';
import { planLevel, runs, TILL_H } from './plan.js';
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
import { toyTier } from '../art/toyShader.js';
import { TRIAL } from '../trial/flag.js';

const DECO = { plant: P.plant, crate: P.crate, lamp: P.lamp, barrier: P.barrier };
// 投影替身：方方正正的家具，中档以上只用一个藏在里面的方块投影，影子一样，省一半三角形。[宽, 高, 深, 颜色, 前后偏移]
const SHADE = { counter: [1.9, 0.94, 0.42, '#3a2a22'], glass: [1.9, 0.94, 0.42, '#3a2a22'], planter: [1.8, 0.4, 0.4, '#2c4a30'], pillar: [0.5, 2, 0.5, '#e8dcc0'], kiosk: [1.2, 0.8, 0.4, '#3a2a22'], generator: [1.5, 1.15, 0.7, '#3a4a50'], cabinet: [0.76, 1.15, 0.36, '#3a4a50'], boss: [1.8, 0.6, 0.5, '#4a2a1c'], bookcase: [1.66, 1.76, 0.03, '#4a2a1c', -0.19], rack: [1.6, 0.64, 0.24, '#5a1f1a', -0.3], box: [1.76, 1.94, 0.04, '#3a4a50', -0.22], cash: [1.7, 1.48, 0.01, '#143f3d', -0.29] };
const shade = (o, id) => { const q = SHADE[id]; if (!q) return o; for (const m of o.children) if (m.isMesh) m.castShadow = false; const s = caster(new THREE.BoxGeometry(q[0], q[1], q[2]), q[3], 0); s.position.set(0, q[1] / 2 + 0.05, q[4] || 0); o.add(s); return o; };
/** 倒影替身（高、极致档）：地上的倒影是糊的，另备一份低档面数的陈设和墙，只在镜子那一层（MIRROR）画；正本从镜子里藏起来 */
const MIRROR = 1, rough = (fn, lv = 0.55) => { const { hi, lod } = toyTier; toyTier.hi = false; toyTier.lod = lv; setLite(lv < 0.6 ? 0 : 1); try { return fn(); } finally { toyTier.hi = hi; toyTier.lod = lod; setLite(hi ? 2 : 0); } };
const caster = (geo, color, y) => { const k = new Kit(); k.add(geo, color, 'satin', { y }); const m = k.mesh(); m.name = 'caster'; m.receiveShadow = true; return m; };
const SAFE_DROPS = [['ledger', 62], ['diamond', 38]]; // 行长的小保险柜：里面准是好东西
export const TIER = ['bond', 'watch', 'ledger', 'diamond'];

export class Level {
  constructor(S, map) {
    this.S = S; this.map = map; this.grid = new Grid(map);
    this.pal = S.run.bank.pal; this.plan = planLevel(this.grid, FURN, { taken: S.run.trophyTaken });
    this.root = new THREE.Group(); S.scene.add(this.root);
    this.rng = makeRng(S.run.seed);
    this.shelves = []; this.boxes = []; this.cases = []; this.arts = []; this.pallets = []; this.statues = []; this.gates = []; this.entries = []; this.trophy = null;
    this.total = 0; this.twins = S.engine.tier > 1 ? new Map() : null; // 正本 → 倒影替身
    const statics = []; setLite(S.engine.tier);
    const wall = () => buildWalls(this.grid, this.pal, S.light.L, S.run.bankId, S.engine.tier), W = S.engine.tier === 2 ? withDetail({ e: 0.005, k: 1, lite: 0 }, wall) : wall(); /* 高档：墙上一厘米以内的倒角在二十米外不到一个像素，省掉 */ this.globes = W.globes; this.root.add(W.group);
    this._openings(statics); this._props(statics); this._yard(statics);
    this.floor = buildFloor(this.grid, S, S.rf, this.plan);
    this.street = buildStreet(S, this.grid, S.rf, this.floor.voids); S.rf.hide.push(this.street.group);
    const still = bakeStatic(statics, { size: S.engine.tier > 1 ? 13 : 17, name: 'statics' });
    this.root.add(this.floor.group, still, buildDecor(this.grid, this.pal, S.light.L, S.run.bankId, S.engine.tier, this.plan), this.street.group);
    this.ceiling = buildCeiling(this.grid, S.light.L, S.run.bankId); this.root.add(this.ceiling);
    this.doorBatch?.build(); if (this.twins) this._mirror(statics, still, W.group);
  }
  /** 倒影里换上替身：一样的位置、低档面数、不投影 */
  _mirror(statics, still, walls) {
    const S = this.S, m = bakeStatic(statics.map((o) => this.twins.get(o) || o), { cast: false, size: 26, name: 'mirror' }), w = rough(() => buildWalls(this.grid, this.pal, S.light.L, S.run.bankId, 0).group); for (const o of w.children) o.castShadow = false;
    m.add(...w.children); m.traverse((o) => o.layers.set(MIRROR)); this.root.add(m); S.rf.cam.layers.enable(MIRROR); S.rf.hide.push(still, walls); for (const g of this.doorBatch.groups.values()) S.rf.hide.push(g.im); /* 替身的柜门是关着焊死的，糊成一片看不出来 */ this.twins = null;
  }
  /** 给一件陈设登记替身：同样的摆法，按低档重建一遍 */
  _twin(o, make) { if (!this.twins) return; const t = rough(make); t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); this.twins.set(o, t); }
  dispose() { this.floor.dispose(); this.street.dispose(); }
  /** 单件价值。第一家银行的镇馆之宝只是枚纪念币，按地图 trophyMul 折价，免得新手第一单就跳级 */
  val(type, q = 1) { return this.S.state.lootValue(type, this.S.run, q) * (type === 'trophy' ? MAPS[this.S.run.bankId].trophyMul || 1 : 1); }

  // ---------- 门洞 ----------
  _openings(out) {
    const G = this.grid, S = this.S;
    const jambs = new Kit();
    // 圆形金库门：开着靠在门洞左侧墙上（开场时甩开）
    for (const g of runs(G, 'O')) {
      const x0 = g[0].x - 1, x1 = g[g.length - 1].x + 1, z = g[0].z;
      vaultJamb(jambs, x0, z, -1); vaultJamb(jambs, x1, z, 1);
      // 只挂门扇：铰链在门洞左侧，开着时内侧的机构朝镜头。门洞更宽时门也更大
      const sc = x1 - x0 > 5 ? 1.16 : 1.02, hinge = new THREE.Group(), { group: d, wheel } = (S.engine.tier === 2 ? rough(P.vaultLeaf, 0.74) : P.vaultLeaf()); hinge.position.set(x0 - 0.42, 0, z + 0.86);
      d.scale.setScalar(sc); d.position.set(-(P.VAULT_R + 0.24) * sc, (P.VAULT_R + 0.12) * sc, -0.06 * sc); hinge.add(d); this.root.add(hinge);
      if (S.engine.tier > 0) { for (const m of d.children) if (m.isMesh) m.castShadow = false; const s = caster(new THREE.CylinderGeometry(P.VAULT_R - 0.25, P.VAULT_R - 0.25, 0.2, 28).rotateX(Math.PI / 2), '#5c7076', 0); s.position.z = -0.08; d.add(s); }
      const leaf = { hinge, x: x0, cx: (x0 + x1) / 2, w: x1 - x0, z, set: (t) => { const u = clamp((t - 0.12) / 0.88, 0, 1); hinge.rotation.y = 0.06 + (1 - u) * 2.75; wheel.rotation.z = -t * 9; } };
      leaf.set(1); if (this.twins) { const t = rough(P.vaultLeaf).group; t.scale.copy(d.scale); t.position.copy(d.position); t.traverse((o) => { o.layers.set(MIRROR); o.castShadow = false; }); hinge.add(t); S.rf.hide.push(d); }
      if (!this.vaultDoor) this.vaultDoor = leaf; else { const a = this.vaultDoor, f = a.set; a.set = (t) => { f(t); leaf.set(t); }; }
    }
    // 闸门
    for (const g of runs(G, 'X')) {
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
  /** 按 plan 建模并登记可拿的东西；碰撞盒在 planLevel 里已经加好 */
  _props(out) {
    const S = this.S, rng = this.rng, bankId = S.run.bankId, put = (o, p, y = 0) => { o.position.set(p.x, y, p.z); o.rotation.y = p.yaw; o.updateMatrixWorld(true); return o; };
    const w8 = BOX_DROPS.map(([t, w]) => [t, w * (1 + S.run.stats.luck * [0, 0.6, 1.2, 1.8][TIER.indexOf(t)])]);
    /** 码着一件件货的架子。dist：人站的那一侧离中心多远；item 码的是什么 */
    const rack = (make, it, item, y, dist) => {
      const o = make(); put(o, it, y); this._twin(o, make); if (S.engine.tier > 0) shade(o, it.kind === 'gold' ? 'rack' : it.kind); out.push(o); const slots = o.userData.slots.slice(0, it.n).map((v) => v.clone().applyMatrix4(o.matrixWorld)), sx = Math.sin(it.yaw), cz = Math.cos(it.yaw);
      const u = { type: item, kind: it.kind, x: it.x + sx * dist, z: it.z + cz * dist, yaw: it.yaw, slots, h: [], n: slots.length, half: it.kind === 'till' ? 0.35 : it.kind === 'cart' ? 0.5 : 0.8, all: it.kind === 'cart' }; // all：哪一面都能拿
      slots.forEach((v, i) => { const h = S.items.make(item); u.h.push(h); S.items.place(h, v.x, v.y, v.z, it.yaw + (rng() - 0.5) * 0.14); });
      this.shelves.push(u); this.total += u.n * this.val(item);
    };
    const doors = (make, it, drops) => { // 带门的柜子：门单独实例化，箱体并入静态批
      const o = make(); put(o, it); this._twin(o, make); if (S.engine.tier > 0) shade(o, it.kind); const list = o.userData.doors; for (const d of list) { d.mesh.userData.par = d.mesh.parent; d.mesh.traverse((q) => { q.userData.nobake = true; }); } out.push(o);
      for (const d of list) {
        this.doorBatch.add(d.mesh); const front = d.pos.clone().applyMatrix4(o.matrixWorld), type = rng.weighted(drops);
        this.boxes.push({ door: d, x: front.x, y: d.pos.y, z: front.z, yaw: it.yaw, type, open: 0, done: false, safe: it.kind === 'safe' }); this.total += this.val(type);
      }
    };
    const MAKE = {
      cash: (it) => rack(P.cashShelf, it, 'cash', 0, 0.35), gold: (it) => rack(P.goldRack, it, 'gold', 0, 0.45),
      till: (it) => rack(tillTray, it, 'cash', TILL_H, 0.35), cart: (it) => rack(cashCart, it, 'cash', 0, 0),
      box: (it) => doors(P.depositWall, it, w8), safe: (it) => doors(smallSafe, it, SAFE_DROPS),
      coins: (it) => { const base = put(P.coinPile(), it); this._twin(base, P.coinPile); out.push(base); const sl = base.userData.slots; for (let i = 0; i < it.n; i++) { const v = sl[i % sl.length]; sack(it.x + v.x, Math.max(0.1, v.y), it.z + v.z); } },
      sack: (it) => sack(it.x, 0, it.z), case: (it) => this._case(it, put, out), art: (it) => this._painting(it, out, put),
      pallet: (it) => this.addPallet(it.x, it.z, it.yaw), statue: (it) => this.addStatue(it.x, it.z, it.yaw), tower: (it) => this._tower(it, out, put),
      trophy: (it) => { const ped = put(P.pedestal(), it); this._twin(ped, P.pedestal); const top = ped.userData.top.clone().applyMatrix4(ped.matrixWorld), mesh = lootMesh('trophy', { bankId }); out.push(ped); mesh.position.copy(top); this.root.add(mesh); this.trophy = { x: it.x, z: it.z, top, mesh, base: ped, taken: false }; this.total += this.val('trophy'); },
    };
    const sack = (x, y, z) => { S.items.drop({ type: 'coin', q: 1 }, x, y, z, 0, 0, 0, { rest: true, hold: 0 }); this.total += this.val('coin'); }; // 钱袋：直接就是地上的可搬物
    this.doorBatch = new InstBatch(this.root, 14); this.artSeed = S.run.seed % 97;
    for (const it of this.plan.loot) MAKE[it.kind](it);
    for (const [seed, p] of this.plan.props.entries()) {
      const make = () => (DECO[p.id] || FURN[p.id].make)({ pal: this.pal, bankId, seed, dark: S.light.L.dark, arts: p.id === 'panel' && hung(p, this.plan.loot), ...p.o }), o = make(); if (p.o.k) o.scale.x = p.o.k;
      out.push(put(o, { x: p.x, z: p.z, yaw: p.yaw + (p.o.a || 0) })); this._twin(o, make); if (S.engine.tier > 0) shade(o, p.id); // o.a：看起来稍微歪一点（弧度），碰撞盒不变
    }
  }
  _case(it, put, out) {
    const o = put(P.displayCase(), it), top = o.userData.top.clone().applyMatrix4(o.matrixWorld), h = this.S.items.make('jewel'); this.root.add(o);
    const foot = () => { const f = new THREE.Group(); f.add(P.displayCase().children[0]); return f; }, base = put(foot(), it); o.remove(o.children[0]); this._twin(base, foot); out.push(base); // 木座不会动，并进静态批；玻璃和框留着给切割、砸碎用
    if (this.twins) o.traverse((q) => { if (q.isMesh && q.material.transparent) this.S.rf.hide.push(q); }); // 糊倒影里看不出玻璃
    this.S.items.place(h, top.x, top.y, top.z, it.yaw);
    this.cases.push({ obj: o, x: it.x, z: it.z, top, h, prog: 0, done: false }); this.total += this.val('jewel');
  }
  /** 名画：背后是高墙或展墙就挂上去，否则支个画架 */
  _painting(it, out, put) {
    const S = this.S, seed = ++this.artSeed, make = it.hang ? P.paintingMount : P.easel, o = make(), y = it.lift || 0;
    put(o, it, y); this._twin(o, make); out.push(o);
    const top = o.userData.top.clone().applyMatrix4(o.matrixWorld), mesh = lootMesh('painting', { bankId: S.run.bankId, seed });
    mesh.position.copy(top); mesh.rotation.set(o.userData.tilt || 0, it.yaw, 0, 'YXZ'); this.root.add(mesh);
    this.arts.push({ x: it.x + Math.sin(it.yaw) * 0.5, z: it.z + Math.cos(it.yaw) * 0.5, yaw: it.yaw, top, mesh, seed, taken: false }); this.total += this.val('painting');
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
  /** 金条塔：镇馆之宝拿走后，基座上码 10 根 */
  _tower(it, out, put) {
    const ped = put(P.pedestal(), it); this._twin(ped, P.pedestal); const y0 = ped.userData.top.y, u = { type: 'gold', kind: 'tower', x: it.x, z: it.z, yaw: 0, slots: [], h: [], n: 0, all: true, half: 0.3 }; out.push(ped);
    for (let l = 0; l < 5; l++) for (let i = 0; i < 2; i++) u.slots.push(new THREE.Vector3(it.x + (l & 1 ? 0 : i ? 0.24 : -0.24), y0 + l * 0.135, it.z + (l & 1 ? (i ? 0.24 : -0.24) : 0)));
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
    // 招牌：立在朝向院子的后墙上（追逐小试玩要在 x=-4 的墙上开侧窗，招牌往左让开）
    try {
      const sg = P.sign(this.map.sign, { color: pal.trim === '#ffc23d' ? '#ef4a2a' : pal.trim }), hw = G.walls.find((w) => w.dir === 'h' && w.tall && w.z0 > v.rear);
      if (hw) { const b = new THREE.Box3().setFromObject(sg), sc = Math.min(2.2, 4.6 / Math.max(0.1, b.max.x - b.min.x)); sg.scale.setScalar(sc); sg.position.set(TRIAL ? -8.6 : clamp((hw.x0 + hw.x1) / 2, v.x - 9, v.x + 9), hw.h + 0.02, hw.z1 + 0.1); out.push(sg); }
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

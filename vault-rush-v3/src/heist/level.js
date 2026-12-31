import { breathe, sliceWork } from '../core/engine.js';
// 建关：墙体、地面、陈设、可搬走的容器（货架/金条架/保管箱/展柜/画/钞票垛/巨像/镇店货）
import * as THREE from 'three';
import { toyMat } from '../art/materials.js';
import { PAD_RENDER } from '../data/tune/quality.js';
import { BOX_DROPS } from '../data/loot.js';
import { ITEMS } from '../data/kit.js';
import { SAFE_DROPS } from '../data/rooms.js';
import { makeRng, clamp, easeOutBack } from '../core/util.js';
import { Kit, box, taper, withDetail } from '../art/kit.js';
import * as P from '../art/props.js';
import { FURN, hung } from './furn.js';
import { tillTray, smallSafe, cashCart } from '../art/furniture.js';
import { planLevel, bayOf, runs, TILL_H } from './plan.js';
import { lootMesh } from '../art/loot.js';
import { Grid, CELL } from './grid.js';
import { buildFloor, mix } from './floor.js';
import { buildWalls, vaultJamb } from './walls.js';
import { buildDecor } from './decor.js';
import { buildStreet } from './street.js';
import { buildCeiling } from './ceiling.js';
import { setLite } from './lite.js';
import { fixedWorld } from '../core/cull.js';
import { InstBatch, bakeStatic } from './pool.js';
import { toyTier } from '../art/toyShader.js';
import { Areas, spanOf } from './rooms/areas.js';
import { crack } from './draft.js';
import { Nooks } from './nook.js';

const DECO = { plant: P.plant, crate: P.crate, lamp: P.lamp, barrier: P.barrier };
// 投影替身：方方正正的家具，中档以上只用一个藏在里面的方块投影，影子一样，省一半三角形。[宽, 高, 深, 颜色, 前后偏移]
const SHADE = { counter: [1.9, 0.94, 0.42, '#3a2a22'], glass: [1.9, 0.94, 0.42, '#3a2a22'], planter: [1.8, 0.4, 0.4, '#2c4a30'], pillar: [0.4, 2, 0.4, '#e8dcc0'], kiosk: [1.2, 0.8, 0.4, '#3a2a22'], generator: [1.5, 1.15, 0.7, '#3a4a50'], cabinet: [0.76, 1.1, 0.36, '#3a4a50'], boss: [1.8, 0.6, 0.5, '#4a2a1c'], bookcase: [1.66, 1.76, 0.03, '#4a2a1c', -0.19], rack: [1.6, 0.64, 0.24, '#5a1f1a', -0.3], box: [1.76, 1.94, 0.04, '#3a4a50', -0.22], cash: [1.7, 1.48, 0.01, '#143f3d', -0.29] };
const shade = (o, id) => { const q = SHADE[id]; if (!q) return o; for (const m of o.children) if (m.isMesh) m.castShadow = false; const s = caster(new THREE.BoxGeometry(q[0], q[1], q[2]), q[3], 0); s.position.set(0, q[1] / 2 + 0.05, q[4] || 0); o.add(s); return o; };
/** 倒影替身（高、极致档）：地上的倒影是糊的，另备一份低档面数的陈设和墙，只在镜子那一层（MIRROR）画；正本从镜子里藏起来 */
const MIRROR = 1, rough = (fn, lv = 0.55) => { const { hi, lod } = toyTier; toyTier.hi = false; toyTier.lod = lv; setLite(lv < 0.6 ? 0 : 1); try { return fn(); } finally { toyTier.hi = hi; toyTier.lod = lod; setLite(hi ? 2 : 0); } };
const caster = (geo, color, y) => { const k = new Kit(); k.add(geo, color, 'satin', { y }); const m = k.mesh(); m.name = 'caster'; m.receiveShadow = true; return m; };
export const TIER = ['bond', 'watch', 'ledger', 'diamond'];
/** 推得走的大件：模型和碰撞由 heavy.js 建，这里只记下摆在哪 */
const BULK = new Set(['pallet', 'atm', 'statue']);

export class Level {
  constructor(S, map) {
    this.S = S; this.map = map; this.grid = new Grid(map); S.areas = new Areas(this.grid, map, S.run.hand); // 房间的边界：货、陈设一摆就要知道自己在哪间
    this.pal = S.run.place.pal; this.plan = planLevel(this.grid, FURN, { taken: S.run.plan.jackOff });
    this.root = new THREE.Group(); S.scene.add(this.root);
    this.rng = makeRng(S.run.seed);
    this.shelves = []; this.boxes = []; this.cases = []; this.arts = []; this.pallets = []; this.statues = []; this.entries = []; this.trophy = null;
    /** bulk：等着 heavy.js 来建的大件；slots[家具 id]：只放了碰撞盒的家具在哪，模型由插件自己建；walls：保管箱一共几面墙 */
    this.bulk = []; this.slots = {}; this.walls = 0;
    /** 带的道具推得走的摆设（底表的 moves）：不焊进场景。家具进 slots；柜子进 safes = [{ o, x, z, yaw, solid, boxes }]，都由道具的插件摆 */
    this.mine = new Set(S.run.kit.items.flatMap((id) => !ITEMS[id]?.moveLv || (S.run.kit.lv?.[id] >= ITEMS[id].moveLv && !S.run.plan.big && !S.run.plan.act && !S.run.plan.mini && S.run.place.kind === 'bank') ? ITEMS[id]?.moves || [] : [])); this.safes = [];
    this.blocks = S.engine.fastPath && S.engine.tier === 3 ? PAD_RENDER.blocks : null; this.whole = []; /* 顶点直接写成世界坐标的整块：原点不代表它在哪间，不参加分房间 */ this.total = 0; this.twins = S.engine.tier > 1 ? new Map() : null; // 正本 → 倒影替身
  }
  // 转场里分开搭墙、摆货、搭街景和合批，别一口气占着主线程。
  async build() {
    const S = this.S, statics = []; setLite(S.engine.tier);
    const B = this.blocks, wall = () => buildWalls(this.grid, this.pal, S.light.L, S.run.skin, S.engine.tier, B?.wall), W = B ? withDetail({ e: B.inset / 2.5 }, wall) : S.engine.tier === 2 ? withDetail({ e: 0.005, k: 1, lite: 0 }, wall) : wall(); /* 高档：墙上一厘米以内的倒角在二十米外不到一个像素，省掉 */ this.globes = W.globes; this.root.add(W.group);
    await breathe();
    this._openings(statics); await this._props(statics); this._yard(statics); this._cracks(); this.nooks = new Nooks(this); // 零碎点位
    await breathe();
    this.floor = buildFloor(this.grid, S, S.rf, this.plan);
    await breathe();
    this.street = buildStreet(S, this.grid, S.rf, this.floor.voids); S.rf.hide.push(this.street.group);
    await breathe();
    const bake = (list) => bakeStatic(list, { size: S.engine.tier > 1 ? 13 : 17, name: 'statics', toyMat, toySize: B?.furniture }), still = bake([...S.areas.split(statics, bake, S.engine.fastPath), ...this.whole]), rooms = S.areas.rooms.map((r) => r.grp); // 盖着的房间里那份归各间自己，翻开才画
    if (S.engine.mobile) await breathe();
    const decor = buildDecor(this.grid, this.pal, S.light.L, S.run.skin, S.engine.tier, this.plan);
    this.root.add(this.floor.group, still, decor, this.street.group, ...rooms);
    if (S.engine.fastPath) for (const o of [W.group, this.floor.group, still, decor, this.street.group]) fixedWorld(o);
    this.ceiling = buildCeiling(this.grid, S.light.L, S.run.skin); this.root.add(this.ceiling);
    this.doorBatch?.build();
    if (S.engine.fastPath && this.doorBatch) for (const { im } of this.doorBatch.groups.values()) fixedWorld(im);
    if (this.twins) this._mirror([...statics, ...this.whole, ...(this.jostle || [])], [still, ...rooms], W.group);
  }
  /** 倒影里换上替身：一样的位置、低档面数、不投影 */
  _mirror(statics, still, walls) {
    const S = this.S, m = bakeStatic(statics.map((o) => this.twins.get(o) || o), { cast: false, size: 26, name: 'mirror' }), B = this.blocks;
    // 复用本来就要做的倒影替身。墙段、门柱、灯和铜条仍逐件对应，只放宽微小倒角和圆弧的误差。
    const w = B ? withDetail({ e: B.bevel / 2.5 }, () => buildWalls(this.grid, this.pal, S.light.L, S.run.skin, S.engine.tier, B.wall).group) : rough(() => buildWalls(this.grid, this.pal, S.light.L, S.run.skin, 0).group);
    for (let i = 0; i < w.children.length; i++) {
      const o = w.children[i]; o.castShadow = false;
      if (B && o.geometry.index.count < walls.children[i].geometry.index.count) walls.children[i].userData.farWall = o.geometry;
    }
    m.add(...w.children); m.traverse((o) => o.layers.set(MIRROR)); this.root.add(m); S.rf.cam.layers.enable(MIRROR); S.rf.hide.push(...still, walls); for (const g of this.doorBatch.groups.values()) S.rf.hide.push(g.im); /* 替身的柜门是关着焊死的，糊成一片看不出来 */ this.twins = null;
  }
  /** 给一件陈设登记替身：同样的摆法，按低档重建一遍 */
  _twin(o, make) { if (!this.twins) return; const t = rough(make); t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); this.twins.set(o, t); }
  dispose() { this.floor.dispose(); this.street.dispose(); }
  /** 还在原位的一件，这一刻拿下来值多少。q 成色 */
  val(type, q = 1) { return Math.round(this.S.take.price(type) * q); }
  /** 货在哪：同一架、同一面墙共用一个对象，进场建一次。写进 item.from */
  _src(kind, x, z, o) { return { kind, room: this.S.areas?.at(x, z)?.id ?? null, x, z, ...o }; }
  _add(type, n = 1) { this.total += n * this.S.take.unit(type); }

  // ---------- 门洞 ----------
  _openings(out) {
    const G = this.grid, S = this.S;
    const jambs = new Kit();
    // 圆形金库门：开着靠在门洞左侧墙上（开场时甩开）
    for (const g of runs(G, 'O')) {
      const x0 = g[0].x - 1, x1 = g[g.length - 1].x + 1, z = g[0].z;
      vaultJamb(jambs, x0, z, -1); vaultJamb(jambs, x1, z, 1);
      // 只挂门扇：铰链随图换边，开着时内侧的机构朝镜头。门洞更宽时门也更大
      const sc = x1 - x0 > 5 ? 1.16 : 1.02, hinge = new THREE.Group(), { group: d, wheel } = (S.engine.tier === 2 ? rough(P.vaultLeaf, 0.74) : P.vaultLeaf()); hinge.scale.x = G.map.rightHinge ? -1 : 1; hinge.position.set(G.map.rightHinge ? x1 + 0.42 : x0 - 0.42, 0, z + 0.86);
      d.scale.setScalar(sc); d.position.set(-(P.VAULT_R + 0.24) * sc, (P.VAULT_R + 0.12) * sc, -0.06 * sc); hinge.add(d); this.root.add(hinge);
      if (S.engine.tier > 0) { for (const m of d.children) if (m.isMesh) m.castShadow = false; const s = caster(new THREE.CylinderGeometry(P.VAULT_R - 0.25, P.VAULT_R - 0.25, 0.2, 28).rotateX(Math.PI / 2), '#5c7076', 0); s.position.z = -0.08; d.add(s); }
      const leaf = { hinge, x: x0, cx: (x0 + x1) / 2, w: x1 - x0, z, k: 1, hold: false, set: (t) => { if (leaf.hold) t = 0; leaf.k = t; const u = clamp((t - 0.12) / 0.88, 0, 1); hinge.rotation.y = hinge.scale.x * (0.06 + (1 - u) * 2.75); wheel.rotation.z = -t * 9; } };
      leaf.set(1); if (this.twins) { const t = rough(P.vaultLeaf).group; t.scale.copy(d.scale); t.position.copy(d.position); t.traverse((o) => { o.layers.set(MIRROR); o.castShadow = false; }); hinge.add(t); S.rf.hide.push(d); }
      if (!this.vaultDoor) this.vaultDoor = leaf; else { const a = this.vaultDoor, f = a.set; a.set = (t) => { f(t); leaf.set(t); }; }
    }
    if (jambs.pos.length) this.whole.push(jambs.mesh());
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

  // 要蹦起来的家具交给全场动态合批，仍由原房间管显隐，倒影保留原来的低面替身。碰撞不跟着动。
  _furniture(out, o, id) {
    const S = this.S;
    if (!S.run.kit.items.some((key) => ITEMS[key]?.jostle?.includes(id))) { out.push(o); return; }
    this.root.add(o); S.areas.own(o); (this.jostle ||= []).push(o); if (this.twins) S.rf.hide.push(o);
  }
  // ---------- 陈设与货物 ----------
  /** 按 plan 建模并登记可拿的东西；碰撞盒在 planLevel 里已经加好 */
  async _props(out) {
    const pause = sliceWork(this.S.engine);
    const S = this.S, rng = this.rng, skin = S.run.skin, put = (o, p, y = 0) => { o.position.set(p.x, y, p.z); o.rotation.y = p.yaw; o.updateMatrixWorld(true); return o; };
    /** 码着一件件货的架子。dist：人站的那一侧离中心多远；item 码的是什么 */
    const rack = (make, it, item, y, dist) => {
      const o = make(); put(o, it, y); this._twin(o, make); if (S.engine.tier > 0) shade(o, it.kind === 'gold' ? 'rack' : it.kind); out.push(o); const slots = o.userData.slots.slice(0, it.n).map((v) => v.clone().applyMatrix4(o.matrixWorld)), sx = Math.sin(it.yaw), cz = Math.cos(it.yaw);
      const u = { type: item, kind: it.kind, x: it.x + sx * dist, z: it.z + cz * dist, yaw: it.yaw, slots, h: [], n: slots.length, half: it.kind === 'till' ? 0.35 : it.kind === 'cart' ? 0.5 : 0.8, all: it.kind === 'cart', src: this._src(it.kind === 'cash' ? 'rack' : it.kind, it.x, it.z) }; // all：哪一面都能拿
      slots.forEach((v, i) => { const h = S.items.make(item); u.h.push(h); S.items.place(h, v.x, v.y, v.z, it.yaw + (rng() - 0.5) * 0.14); });
      this.shelves.push(u); this._add(item, u.n);
    };
    const doors = (make, it, drops) => { // 带门的柜子：门单独实例化，箱体并入静态批
      const o = make(); put(o, it); this._twin(o, make); if (S.engine.tier > 0) shade(o, it.kind); const list = o.userData.doors; for (const d of list) { d.mesh.userData.par = d.mesh.parent; d.mesh.traverse((q) => { q.userData.nobake = true; }); } const mine = this.mine.has(it.kind) ? { o, x: it.x, z: it.z, yaw: it.yaw, solid: it.solid, boxes: [] } : null; if (mine) this.safes.push(mine); else out.push(o); const wall = this.walls++, src = this._src(it.kind, it.x, it.z, { wall });
      for (const d of list) {
        this.doorBatch.add(d.mesh); const front = d.pos.clone().applyMatrix4(o.matrixWorld), type = rng.weighted(drops);
        this.boxes.push({ door: d, x: front.x, y: d.pos.y, z: front.z, yaw: it.yaw, type, wall, src, open: 0, done: false, safe: it.kind === 'safe' }); mine?.boxes.push(this.boxes.at(-1)); this._add(type);
      }
    };
    const MAKE = {
      cash: (it) => rack(P.cashShelf, it, 'cash', 0, 0.35), gold: (it) => rack(P.goldRack, it, 'gold', 0, 0.45),
      till: (it) => rack(tillTray, it, 'cash', TILL_H, 0.35), cart: (it) => rack(cashCart, it, 'cash', 0, 0),
      box: (it) => doors(P.depositWall, it, BOX_DROPS), safe: (it) => doors(smallSafe, it, SAFE_DROPS),
      coins: (it) => { const base = put(P.coinPile(), it); this._twin(base, P.coinPile); out.push(base); const sl = base.userData.slots; for (let i = 0; i < it.n; i++) { const v = sl[i % sl.length]; sack(it.x + v.x, Math.max(0.1, v.y), it.z + v.z); } },
      sack: (it) => sack(it.x, 0, it.z), case: (it) => this._case(it, put, out), art: (it) => this._painting(it, out, put),
      tower: (it) => this._tower(it, out, put), relic: () => {}, // 老物件由它自己的插件摆
      nap: (it) => { const make = () => FURN.armchair.make({ pal: this.pal, skin, seed: 0, dark: S.light.L.dark }), o = put(make(), it); this._twin(o, make); this._furniture(out, o, it.kind); }, // 值班椅；坐着打瞌睡的人由 rooms 插件派
      trophy: (it) => { const ped = put(P.pedestal(), it); this._twin(ped, P.pedestal); const top = ped.userData.top.clone().applyMatrix4(ped.matrixWorld), mesh = lootMesh('trophy', { skin }); out.push(ped); mesh.position.copy(top); this.root.add(mesh); S.areas?.own(mesh, it.x, it.z); this.trophy = { x: it.x, z: it.z, top, mesh, base: ped, taken: false, src: this._src('trophy', it.x, it.z) }; this._add('trophy'); },
    };
    const sack = (x, y, z) => { S.items.drop(S.take.lay('coin', this._src('sack', x, z)), x, y, z, 0, 0, 0, { rest: true, hold: 0 }); this._add('coin'); }; // 钱袋：直接就是地上的可搬物，头一次扛起来才锁价
    this.doorBatch = new InstBatch(this.root, 14); this.artSeed = S.run.seed % 97;
    for (const it of this.plan.loot) { const wait = pause(); if (wait) await wait; if (BULK.has(it.kind)) { this.bulk.push({ type: it.kind, x: it.x, z: it.z, yaw: it.yaw, src: this._src(it.kind, it.x, it.z) }); this._add(it.kind); } else MAKE[it.kind]?.(it); }
    for (const [seed, p] of this.plan.props.entries()) {
      const wait = pause(); if (wait) await wait;
      if (p.mod || this.mine.has(p.id)) { (this.slots[p.id] ||= []).push({ x: p.x, z: p.z, yaw: p.yaw, solid: p.solid, o: p.o }); continue; }
      const make = () => (DECO[p.id] || FURN[p.id].make)({ pal: this.pal, skin, seed, dark: S.light.L.dark, arts: p.id === 'panel' && hung(p, this.plan.loot), ...p.o }), o = make(); if (p.o.k) o.scale.x = p.o.k;
      this._furniture(out, put(o, { x: p.x, z: p.z, yaw: p.yaw + (p.o.a || 0) }), p.id); this._twin(o, make); if (S.engine.tier > 0) shade(o, p.id); // o.a：看起来稍微歪一点（弧度），碰撞盒不变
    }
  }
  _case(it, put, out) {
    const o = put(P.displayCase(), it), top = o.userData.top.clone().applyMatrix4(o.matrixWorld), h = this.S.items.make('jewel'); this.root.add(o); this.S.areas?.own(o, it.x, it.z);
    const foot = () => { const f = new THREE.Group(); f.add(P.displayCase().children[0]); return f; }, base = put(foot(), it); o.remove(o.children[0]); this._twin(base, foot); out.push(base); // 木座不会动，并进静态批；玻璃和框留着给切割、砸碎用
    if (this.twins) o.traverse((q) => { if (q.isMesh && q.material.transparent) this.S.rf.hide.push(q); }); // 糊倒影里看不出玻璃
    this.S.items.place(h, top.x, top.y, top.z, it.yaw);
    this.cases.push({ obj: o, x: it.x, z: it.z, top, h, prog: 0, done: false, src: this._src('case', it.x, it.z) }); this._add('jewel');
  }
  /** 名画：背后是高墙或展墙就挂上去，否则支个画架 */
  _painting(it, out, put) {
    const S = this.S, seed = ++this.artSeed, make = it.hang ? P.paintingMount : P.easel, o = make(), y = it.lift || 0;
    put(o, it, y); this._twin(o, make); out.push(o);
    const top = o.userData.top.clone().applyMatrix4(o.matrixWorld), mesh = lootMesh('painting', { skin: S.run.skin, seed });
    mesh.position.copy(top); mesh.rotation.set(o.userData.tilt || 0, it.yaw, 0, 'YXZ'); this.root.add(mesh); S.areas?.own(mesh, it.x, it.z);
    const fake = !!(it.o?.fake || it.fake);
    this.arts.push({ fake, src: this._src('art', it.x, it.z, fake ? { seed, fake } : { seed }), x: it.x + Math.sin(it.yaw) * 0.5, z: it.z + Math.cos(it.yaw) * 0.5, yaw: it.yaw, top, mesh, seed, taken: false }); if (!fake) this._add('painting');
  }
  /** 金条塔：今晚没有镇店货，基座上改码 10 根 */
  _tower(it, out, put) {
    const ped = put(P.pedestal(), it); this._twin(ped, P.pedestal); const y0 = ped.userData.top.y, u = { type: 'gold', kind: 'tower', x: it.x, z: it.z, yaw: 0, slots: [], h: [], n: 0, all: true, half: 0.3, src: this._src('tower', it.x, it.z) }; out.push(ped);
    for (let l = 0; l < 5; l++) for (let i = 0; i < 2; i++) u.slots.push(new THREE.Vector3(it.x + (l & 1 ? 0 : i ? 0.24 : -0.24), y0 + l * 0.135, it.z + (l & 1 ? (i ? 0.24 : -0.24) : 0)));
    u.slots.forEach((v, i) => { const h = this.S.items.make('gold'); u.h.push(h); this.S.items.place(h, v.x, v.y, v.z, (i >> 1) & 1 ? 0 : Math.PI / 2); });
    u.n = u.slots.length; this.shelves.push(u); this._add('gold', u.n);
  }

  // ---------- 装卸院 ----------
  _yard(out) {
    const G = this.grid, v = G.van, pal = this.pal, k = new Kit();
    let x0 = Infinity, x1 = -Infinity; const z0 = G.oz;
    for (let cx = 0; cx < G.W; cx++) if (G.at(cx, 0) === ',') { x0 = Math.min(x0, G.X(cx) - 1); x1 = Math.max(x1, G.X(cx) + 1); }
    this.yard = { x0, x1, z0 };
    const curb = mix(this.S.run.skin === 5 ? '#e2d6c0' : pal.wall2, '#8a6f55', 0.35), cx = (x0 + x1) / 2;
    // 院墙矮沿
    const edge = (a, b, c, d) => k.add(box(Math.abs(b - a) + 0.36, 0.5, Math.abs(d - c) + 0.36, 0.06), curb, 'satin', { x: (a + b) / 2, y: 0.12, z: (c + d) / 2 });
    if (v.x - 5.4 > x0) edge(x0, v.x - 5.4, z0 + 0.1, z0 + 0.1);
    if (v.x + 5.4 < x1) edge(v.x + 5.4, x1, z0 + 0.1, z0 + 0.1);
    let zb = z0; for (let cz = 0; cz < G.H && G.at(G.CX(cx), cz) !== '#' && cz < 4; cz++) zb = z0 + (cz + 1) * CELL;
    edge(x0 + 0.1, x0 + 0.1, z0, zb + 0.4); edge(x1 - 0.1, x1 - 0.1, z0, zb + 0.4);
    // 车尾坡道
    k.at({ x: v.x, z: v.rear + 0.62, y: 0.3 }, (q) => { q.add(taper(1.7, 0.08, 1.35, 1.7, 1.35, 0.02), '#8a5a34', 'satin', { rx: 0.44 }); q.both((u, s) => u.add(box(0.07, 0.12, 1.36, 0.02), '#ffc23d', 'satin', { x: 0.85 * s, rx: 0.44, y: 0.02 })); });
    this.whole.push(k.mesh());
    const add = (o, x, z, yaw = 0, s = 1, solid = 0.5) => { o = o.root || o; o.position.set(x, 0, z); o.rotation.y = yaw; o.scale.setScalar(s); o.updateMatrixWorld(true); out.push(o); if (solid) G.solidBox(x - solid, z - solid, x + solid, z + solid, { tag: 'prop', h: 1.2 }); };
    const rng = makeRng(this.S.run.skin * 7 + 3);
    // 院角杂物：不挡道，让开押运车的车位、侧窗翻出来往车尾跑的那条路
    const bay = bayOf(G, this.map), wins = this.map.windows?.map((w) => spanOf(G, w)) || [], clear = ([x, z], r = 0.6) => Math.abs(x - v.x) > 4 && !(bay && Math.abs(x - bay.x) < bay.w / 2 + r && Math.abs(z - bay.z) < bay.l / 2 + r) && !wins.some((w) => z > w.z - 4 && x > Math.min(w.x, v.x) - 1.9 && x < Math.max(w.x, v.x) + 1.9);
    const cors = [[x0 + 0.9, zb - 0.9], [x1 - 0.9, zb - 0.9], [x0 + 0.9, z0 + 1], [x1 - 0.9, z0 + 1]];
    cors.forEach(([x, z], i) => { if (!clear([x, z])) return; if (i < 2) { add(P.crate(), x, z, rng() * 0.6, 1); const q = [x + (i ? -1.05 : 1.05), z]; if (rng() < 0.6 && clear(q)) add(P.crate(), ...q, 0.2, 0.8, 0.4); } else add(P.plant(), x, z, 0, 1.15, 0.35); });
    // 招牌：立在朝向院子的后墙上。地图写了 signX 的照它摆（侧窗那一段墙让开），没写的居中
    try {
      const sg = P.sign(this.map.sign, { color: pal.trim === '#ffc23d' ? '#ef4a2a' : pal.trim }), front = (w) => w.dir === 'h' && w.tall && w.z0 > v.rear, first = G.walls.find(front), hw = this.map.mirrored && first ? G.walls.findLast((w) => front(w) && w.z0 === first.z0) : first;
      if (hw) { const b = new THREE.Box3().setFromObject(sg), sc = Math.min(2.2, 4.6 / Math.max(0.1, b.max.x - b.min.x)); sg.scale.setScalar(sc); sg.position.set(this.map.signX ?? clamp((hw.x0 + hw.x1) / 2, v.x - 9, v.x + 9), hw.h + 0.02, hw.z1 + 0.1); out.push(sg); }
    } catch { /* 同上 */ }
  }

  /** 裂缝墙：能炸开的那几段先看得见。炸开由道具和 rooms 插件管 */
  _cracks() {
    const G = this.grid; this.cracks = {};
    for (const [i, c] of (this.map.cracks || []).entries()) { const q = spanOf(G, c), w = G.walls.find((o) => o.dir === c.dir && q.x >= o.x0 && q.x <= o.x1 && q.z >= o.z0 && q.z <= o.z1), m = crack({ bright: this.S.run.kit.has.hammer, len: c.n * CELL, t: w?.type === '%' ? 1.1 : 0.7, h: w?.h ?? 1.25, seed: this.S.run.skin * 3 + i + 1 }); m.position.set(q.x, 0, q.z); if (c.dir === 'v') m.rotation.y = Math.PI / 2; this.root.add(m); this.cracks[c.id] = { ...c, ...q, mesh: m, wall: w }; }
  }

  // ---------- 状态推进 ----------
  // 货和人都摆好以后再补动作，不碰碰撞和记账。
  afterPose(f) { (this.finishes ||= []).push(f); }
  openBox(b) { b.done = true; b.anim = 0; }
  update(dt) {
    this.nooks.update(dt);
    if (this.finishes) for (const f of this.finishes) f(dt);
    for (const b of this.boxes) if (b.done && b.open < 1) { b.open = Math.min(1, b.open + dt * 3.2); b.door.open(easeOutBack(b.open)); this.doorBatch.refresh(b.door.mesh); }
    for (const e of this.entries) {
      if (Math.abs(e.want - e.open) > 0.001) { e.open += (e.want - e.open) * (1 - Math.exp(-(e.want ? 16 : 5) * dt)); this.setEntry(e, e.open); }
    }
    if (this.trophy && !this.trophy.taken && !this.trophy.still) { const t = this.trophy; t.mesh.rotation.y += dt * 0.7; t.mesh.position.y = t.top.y + 0.06 + Math.sin(this.S.t * 2) * 0.04; }
  }
  /** 供提示箭头/机器人用：某类还剩多少 */
  left(type) { return type === 'coin' ? this.S.items.loose.filter((l) => l.type === 'coin').length : this.shelves.reduce((a, s) => a + (s.type === type ? s.n : 0), 0); }
  /** 场上还剩几件值钱的（结算、委托用）：架子上的、柜里的、墙上的、地上的、停着的大件 */
  remain() { const n = (list, k) => list.reduce((a, o) => a + !o[k], 0); return this.shelves.reduce((a, s) => a + s.n, 0) + this.nooks.left() + n(this.boxes, 'done') + n(this.cases, 'done') + n(this.arts, 'taken') + (this.trophy && !this.trophy.taken ? 1 : 0) + this.S.items.loose.length + this.S.heavy.list.reduce((a, p) => a + !(p.loaded || p.free), 0) + this.statues.reduce((a, s) => a + (s.state !== 'loaded'), 0); }
}

// 安全屋的动态部分：现金堆、奖杯、沙盘小楼、面包车、队员走动、购买反馈、镇馆之宝展台。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { makeRng, clamp, damp, dampAngle, easeOutBack } from '../core/util.js';
import { BANKS, BIZ, CREW } from '../data/config.js';
import { Kit, cyl, torus } from '../art/kit.js';
import { initMaterials } from '../art/materials.js';
import { createCharacter } from '../art/characters.js';
import { createVan } from '../art/vehicles.js';
import { lootMesh, cashGeo, cashMat, goldGeo, goldMat } from '../art/loot.js';
import { Particles } from '../art/fx.js';
import { buildSet, shopModel, shadowMat, SPOT } from './garageSet.js';
import { Rig, flat, sunburst } from './rig.js';

const CASH_MAX = 460, GOLD_MAX = 150;
const VAN_YAW = -0.62;
/** 各标签页的镜头：看哪里、从哪个角度、要装下多大范围 */
const SHOTS = {
  job:    { look: [-1.3, 2.95, -6.8], yaw: -0.06, pitch: 0.12, w: 7.6, h: 4.0 },
  gear:   { look: [-8.4, 1.5, -1.9], yaw: 1.0, pitch: 0.16, w: 5.0, h: 3.0 },
  van:    { look: [2.4, 1.05, 1.7], yaw: -0.28, pitch: 0.24, w: 6.2, h: 3.2 },
  skill:  { look: [-6.9, 1.35, -6.1], yaw: 0.22, pitch: 0.06, w: 3.7, h: 3.0 },
  crew:   { look: [-6.7, 0.9, 3.3], yaw: 0.78, pitch: 0.3, w: 5.6, h: 3.2 },
  biz:    { look: [7.3, 1.15, -1.9], yaw: -0.32, pitch: 0.5, w: 4.2, h: 2.4 },
  trophy: { look: [7.4, 1.95, -6.5], yaw: -0.16, pitch: 0.36, w: 4.4, h: 3.7 },
  legend: { look: [0.8, 1.2, -1.4], yaw: 0.24, pitch: 0.42, w: 13.5, h: 7 },
  result: { look: [6.8, 0.8, 2.9], yaw: -0.36, pitch: 0.36, w: 4.9, h: 2.8 },
  prize:  { look: [0, 41.3, 0], yaw: 0, pitch: 0.1, w: 2.6, h: 2.3, fov: 30 },
};
// 走位图：节点 + 连线，保证不穿过车和家具
const NODE = { board: [-1.6, -4.9], bench: [-7.2, -1.1], mug: [-6.9, -6.05], lounge: [-4.2, 4.9], cab: [4.7, -5.3], table: [5.1, -2.8], pile: [4.4, 4.6], front: [0.6, 6.0], left: [-4.1, 0.4], right: [5.2, -0.6] };
const LINK = [['board', 'left'], ['board', 'mug'], ['board', 'bench'], ['mug', 'bench'], ['bench', 'left'], ['left', 'lounge'], ['lounge', 'front'], ['front', 'pile'], ['pile', 'right'], ['right', 'table'], ['table', 'cab'], ['board', 'cab'], ['board', 'table']];
const NEAR = {}; for (const [a, b] of LINK) { (NEAR[a] ||= []).push(b); (NEAR[b] ||= []).push(a); }
const PLAYER_AT = { job: 'board', gear: 'bench', van: 'left', skill: 'mug', crew: 'lounge', biz: 'table', trophy: 'cab', legend: 'front', result: 'pile' };
/** 队员待着的地方：[x, z, 朝向, 状态] */
const HOME = {
  runner: { at: [-7.95, 4.35], yaw: 1.57, st: { sit: true }, node: 'lounge' },
  hacker: { at: [-7.95, 2.7], yaw: 1.57, st: { sit: true }, node: 'lounge', kind: 'civ', color: '#5fae6b' },
  muscle: { at: [-3.6, 3.6], yaw: -1.2, st: {}, node: 'lounge' },
  smith:  { at: [-7.75, -3.7], yaw: -1.57, st: { action: 'pick' }, node: 'bench' },
  driver: { at: [-0.9, 2.6], yaw: 1.2, st: {}, node: 'left', kind: 'civ', color: '#c98b4a' },
};
const FACE = { board: Math.PI, bench: -1.57, mug: 0.25, lounge: -2.0, cab: 2.0, table: 1.5, pile: 2.0, front: -0.4, left: 1.9, right: 0 };

function route(a, b) {
  if (a === b) return [b];
  const prev = { [a]: null }, q = [a];
  while (q.length) { const n = q.shift(); if (n === b) break; for (const m of NEAR[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } }
  const out = []; for (let n = b; n; n = prev[n]) out.unshift(n);
  return out;
}

/** 会自己走路的人 */
class Walker {
  constructor(kind, color, node) { this.c = createCharacter({ kind, color, seed: kind.length * 3 + node.length }); this.root = this.c.root; this.node = node; const p = NODE[node]; this.root.position.set(p[0], 0, p[1]); this.path = []; this.yaw = FACE[node]; this.st = { speed: 0 }; this.act = 'none'; this.actT = 0; this.speed = 2.4; this.home = null; this.wait = 4 + Math.random() * 8; this.pop = 1; }
  goto(node, speed = 2.4) { if (this.goal === node) return; this.goal = node; this.speed = speed; this.path = route(this.node, node).map((n) => ({ n, x: NODE[n][0], z: NODE[n][1] })); this.sitting = false; }
  settle(h) { this.path.push({ n: h.node, x: h.at[0], z: h.at[1], home: h }); }
  do(action, secs) { this.act = action; this.actT = secs; }
  update(dt) {
    const p = this.root.position, s = this.st, t = this.path[0];
    let spd = 0;
    if (t) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), v = Math.min(this.speed, d / Math.max(dt, 1e-3));
      if (d < 0.06) { this.node = t.n; this.path.shift(); if (t.home) { p.set(t.x, 0, t.z); this.sitting = t.home; } }
      else { p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; spd = this.speed; this.yaw = Math.atan2(dx, dz); }
    } else this.yaw = this.sitting ? this.sitting.yaw : FACE[this.node];
    this.root.rotation.y = dampAngle(this.root.rotation.y, this.yaw, 9, dt);
    this.actT -= dt; if (this.actT <= 0) this.act = 'none';
    const h = !t && this.sitting ? this.sitting.st : null;
    s.speed = spd; s.sit = !!h?.sit && this.act === 'none'; s.action = this.act !== 'none' ? this.act : h?.action || 'none';
    p.y = damp(p.y, s.sit ? 0.3 : Math.hypot(p.x - SPOT.mug[0], p.z - SPOT.mug[2]) < 0.8 ? 0.12 : 0, 10, dt);
    this.pop = Math.min(1, this.pop + dt * 2.6); this.root.scale.setScalar(easeOutBack(this.pop));
    this.c.animate(dt, s);
  }
}

/** 堆叠位置：锥形堆，按“从中心往外、从下往上”排序，随数量自然长大 */
function heap(nx, nz, layers, sx, sy, sz, jitter, seed) {
  const r = makeRng(seed), out = [];
  for (let l = 0; l < layers; l++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = (i - (nx - 1) / 2) * sx, z = (j - (nz - 1) / 2) * sz, d = Math.hypot(x / (nx * sx * 0.5), z / (nz * sz * 0.5));
    if (d > 1.18 - l * (1.02 / layers)) continue;
    out.push({ x: x + r.range(-jitter, jitter), y: l * sy, z: z + r.range(-jitter, jitter), ry: r.range(-1, 1) * jitter * 3 + (r.chance(0.08) ? 0.5 : 0), key: d + l * (1.25 / layers) + r() * 0.12 });
  }
  return out.sort((a, b) => a.key - b.key);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** 会长大 / 缩小的实例化物堆 */
class Pile {
  constructor(geo, mat, slots, at, yaw = 0) { this.slots = slots; this.n = slots.length; this.mesh = new THREE.InstancedMesh(geo, mat, this.n); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.position.set(...at); this.mesh.rotation.y = yaw; this.cur = 0; this.to = 0; this.done = -1; this.mesh.count = 0; }
  update(dt) {
    if (this.cur === this.to && this.done === this.to) return;
    const d = this.to - this.cur, v = Math.max(30, Math.abs(d) * 2.6) * dt, old = this.cur;
    this.cur = Math.abs(d) <= v ? this.to : this.cur + Math.sign(d) * v; this.done = this.cur === this.to ? this.to : -1;
    const W = 9, a = Math.max(0, Math.floor(Math.min(old, this.cur)) - W - 1), b = Math.min(this.n, Math.ceil(Math.max(old, this.cur)) + W);
    for (let i = a; i < b; i++) this.put(i, clamp((this.cur - i + (this.cur === this.to ? W : 0)) / W, 0, 1));
    this.mesh.count = Math.min(this.n, Math.ceil(this.cur)); this.mesh.instanceMatrix.needsUpdate = true;
  }
  put(i, t) { const s = this.slots[i], k = i < this.cur ? t : 0; _m.compose(_p.set(s.x, s.y + (1 - k) * 0.9, s.z), _q.setFromAxisAngle(UP, s.ry), _s.setScalar(Math.max(0.001, k))); this.mesh.setMatrixAt(i, _m); }
}
const pileCount = (cash) => { const l = Math.log10(Math.max(1, cash)); return [cash < 100 ? 0 : Math.round(clamp(6 + (l - 2.3) * 46, 3, CASH_MAX)), cash < 1e5 ? 0 : Math.round(clamp(6 + (l - 5) * 26, 0, GOLD_MAX))]; };

export class Garage {
  constructor(ctx) {
    this.ctx = ctx; this.state = ctx.state; this.audio = ctx.audio;
    const s = (this.scene = new THREE.Scene()); this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120); this.rig = new Rig(this.camera);
    initMaterials(ctx.engine);
    s.background = new THREE.Color('#123f3d');
    setupLight(s, ctx.engine, { env: 0.3, hemi: 0.95, sky: '#ffeccb', ground: '#8a5a40', color: '#ffe6bd', intensity: 1.75, dir: [4.5, 11, 10], size: 12.5 });
    for (const [x, y, z, c, i] of [[-6.6, 3.1, 1.2, '#ffb35c', 16], [5.6, 3.6, -3.2, '#ffc27a', 18]]) { const l = new THREE.PointLight(c, i, 11, 1.7); l.position.set(x, y, z); s.add(l); }
    this.set = buildSet(); s.add(this.set.group);
    // 现金与金条堆
    const [px, , pz] = SPOT.pile;
    this.cash = new Pile(cashGeo, cashMat, heap(9, 12, 9, 0.37, 0.122, 0.21, 0.012, 3).slice(0, CASH_MAX), [px, 0.15, pz]);
    this.gold = new Pile(goldGeo, goldMat, heap(4, 7, 8, 0.44, 0.132, 0.215, 0.006, 9).slice(0, GOLD_MAX), [px - 0.75, 0.005, pz + 2.25], 0.12);
    s.add(this.cash.mesh, this.gold.mesh);
    // 面包车
    this.van = createVan({ level: 0 }); this.van.root.position.set(...SPOT.van); this.van.root.rotation.y = VAN_YAW; s.add(this.van.root); this.vanKick = 0; this.vanGo = 0;
    this.fx = new Particles(260); s.add(this.fx.object);
    this.player = new Walker('player', undefined, 'board'); s.add(this.player.root);
    this.crew = {}; this.trophies = {}; this.shops = [];
    this.buildPrize();
    this.tab = 'job'; this.key = {}; this.orbit = 0; this.t = 0;
    this.refresh(true);
  }

  /** 镇馆之宝大特写用的小展台，放在远离房间的高处 */
  buildPrize() {
    const g = (this.prize = new THREE.Group()); g.position.set(0, 40, 0); g.visible = false;
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), flat('#e9471f', { depthWrite: false })); bg.position.z = -8; bg.renderOrder = -9;
    this.prizeRays = sunburst(30, '#f58a2c', 14); this.prizeRays.position.set(0, 1.5, -7.9); this.prizeRays.renderOrder = -8;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48), flat('#ffc23d', { depthWrite: false })); disc.position.set(0, 1.6, -7.8); disc.renderOrder = -7;
    const k = new Kit(); k.add(cyl(0.62, 0.72, 0.82, 32), '#fff3d2', 'gloss', { y: 0.41 }); k.add(torus(0.66, 0.05, 8, 40), '#ffb52e', 'gold', { y: 0.8, rx: Math.PI / 2 }); k.add(cyl(1.6, 1.7, 0.1, 40), '#8e2f45', 'satin', { y: -0.05 });
    this.prizeSpin = new THREE.Group(); this.prizeSpin.position.y = 0.84;
    g.add(bg, this.prizeRays, disc, k.mesh({ cast: false }), this.prizeSpin); this.scene.add(g);
  }

  // ---------- 外部调用 ----------
  frame(W, H, rect, now) { this.rig.frame(W, H, rect, now); }
  focus(tab, now = false) {
    this.tab = tab; const s = SHOTS[tab]; this.prize.visible = tab === 'prize';
    this.rig.rate = tab === 'prize' || now ? 99 : 3.4; this.rig.aim({ ...s }, now || tab === 'prize'); this.orbit = 0;
    if (PLAYER_AT[tab]) this.player.goto(PLAYER_AT[tab], 4.4);
  }
  lookBank(id) { if (this.tab !== 'job') return; const p = this.set.board.pos(id), s = SHOTS.job; this.rig.aim({ ...s, look: [s.look[0] + (p.x - s.look[0]) * 0.3, s.look[1] + (p.y - s.look[1]) * 0.3, s.look[2]], w: s.w * 0.86, h: s.h * 0.86 }); }
  lookTrophy(id) { const p = this.set.trophySlots[id], s = SHOTS.trophy; this.rig.aim({ ...s, look: [s.look[0] + (p.x - s.look[0]) * 0.8, s.look[1] + (p.y + 0.5 - s.look[1]) * 0.8, s.look[2]], w: 2.1, h: 1.9 }); }
  showPrize(bankId) { this.prizeSpin.clear(); const m = lootMesh('trophy', { bankId }); m.scale.setScalar(1.75); this.prizeSpin.add(m); this.focus('prize', true); this.prizeT = 0; }

  /** 根据存档同步场景里的东西；只在变化时重建 */
  refresh(now = false) {
    const st = this.state, d = st.d, U = (id) => st.lvl('up', id);
    if (!this.freeze) [this.cash.to, this.gold.to] = pileCount(d.cash);
    if (now) { this.cash.cur = this.cash.to; this.gold.cur = this.gold.to; this.cash.done = this.gold.done = -1; for (const p of [this.cash, this.gold]) { for (let i = 0; i < p.n; i++) p.put(i, 1); p.mesh.count = p.cur; p.mesh.instanceMatrix.needsUpdate = true; } }
    const parts = { armor: U('armor'), engine: U('engine'), nitro: U('nitro'), tires: U('tires'), cargo: U('cargo') }, vk = JSON.stringify(parts);
    if (vk !== this.key.van) { this.key.van = vk; this.van.setLevel?.(Math.round(Object.values(parts).reduce((a, b) => a + b, 0) / 4), parts); }
    this.player.c.setBag(clamp(0.15 + U('backpack') * 0.09, 0, 1));
    const bk = BANKS.map((b) => (st.bank(b.id).unlocked ? (st.bank(b.id).wins ? 2 : 1) : 0)).join('');
    if (bk !== this.key.bank) { this.key.bank = bk; this.set.board.redraw(st); }
    const tk = d.trophies.join();
    if (tk !== this.key.tro) {
      this.key.tro = tk;
      BANKS.forEach((b, i) => {
        const own = d.trophies.includes(b.key), old = this.trophies[i]; if (old && old.own === own) return;
        if (old) this.scene.remove(old.m);
        const m = lootMesh('trophy', { bankId: i }); m.position.copy(this.set.trophySlots[i]); m.position.y += 0.09; m.scale.setScalar(1.25);
        if (!own) m.traverse((o) => { if (o.isMesh) { o.material = shadowMat(); o.castShadow = false; } if (o.isLight) o.visible = false; });
        this.scene.add(m); this.trophies[i] = { m, own };
      });
    }
    BIZ.forEach((b, i) => {
      const own = st.lvl('biz', b.id) > 0, old = this.shops[i]; if (old && old.own === own) return;
      if (old) this.scene.remove(old.m);
      const m = shopModel(i, own); m.position.copy(this.set.shopSlots[i]); this.scene.add(m); this.shops[i] = { m, own, pop: old ? 0 : 1 };
    });
    for (const c of CREW) {
      const has = st.lvl('crew', c.id) > 0, w = this.crew[c.id];
      if (has && !w) { const h = HOME[c.id], n = new Walker(h.kind || c.id, h.color, h.node); n.home = h; n.pop = now ? 1 : 0; n.settle(h); if (now) { n.root.position.set(h.at[0], h.st.sit ? 0.3 : 0, h.at[1]); n.root.rotation.y = h.yaw; } this.crew[c.id] = n; this.scene.add(n.root); }
      else if (!has && w) { this.scene.remove(w.root); w.c.mesh?.geometry.dispose(); delete this.crew[c.id]; }
    }
  }

  /** 购买反馈 */
  react(cat, id, first) {
    const P = (x, y, z) => _p.set(x, y, z), at = this.player.root.position;
    if (cat === 'up' && this.state.def('up', id).tab === 'van') { this.vanKick = 1; this.rig.kick(0.07); this.fx.emit('spark', P(SPOT.van[0], 1.2, SPOT.van[2] + 1), 26, { speed: 4, up: 3 }); this.fx.emit('smoke', P(SPOT.van[0], 0.3, SPOT.van[2]), 8, { speed: 2, up: 0.6 }); }
    else if (cat === 'up') { this.player.do('cheer', 1.1); this.rig.kick(0.05); this.fx.emit('star', P(at.x, 1.4, at.z), 12, { speed: 2.4, up: 3 }); }
    else if (cat === 'crew') { const h = HOME[id]; this.rig.kick(0.05); this.fx.emit(first ? 'confetti' : 'star', P(h.at[0], 1.6, h.at[1]), first ? 34 : 12, { speed: 2.6, up: 4 }); this.crew[id]?.do('cheer', 1.2); }
    else if (cat === 'biz') { const i = BIZ.findIndex((b) => b.id === id), m = this.shops[i]; if (m) { m.pop = 0; this.fx.emit('coin', P(m.m.position.x, 1.5, m.m.position.z), 10, { speed: 1.4, up: 2.6, size: 0.07 }); } }
    else if (cat === 'talent' || cat === 'perk') { this.player.do('cheer', 1.2); this.fx.emit('star', P(at.x, 1.5, at.z), 16, { speed: 2.6, up: 3.2 }); this.rig.kick(0.05); }
    else if (cat === 'bank') { this.rig.kick(0.1); const p = this.set.board.pos(id); this.fx.emit('confetti', P(p.x, p.y + 0.8, p.z + 0.5), 60, { speed: 3.4, up: 3.4 }); this.player.do('cheer', 1.6); this.lookBank(id); }
    else if (cat === 'depart') { this.vanGo = 0.001; this.rig.kick(0.08); }
    else if (cat === 'prestige') { this.rig.kick(0.14); this.fx.emit('confetti', P(0, 4, 0), 120, { speed: 7, up: 4 }); this.fx.emit('cash', P(SPOT.pile[0], 1, SPOT.pile[2]), 60, { speed: 6, up: 6 }); }
  }
  /** 结算时钞票从天上落到堆上 */
  rain(n = 4) { const [x, , z] = SPOT.pile; for (let i = 0; i < n; i++) this.fx.emit('cash', _p.set(x + (Math.random() - 0.5) * 2.2, 3.6 + Math.random(), z + (Math.random() - 0.5) * 1.8), 1, { speed: 0.7, up: -0.6, life: 1.1 }); }

  update(dt) {
    this.t += dt; const t = this.t;
    this.cash.update(dt); this.gold.update(dt); this.fx.update(dt);
    // 走动
    this.player.update(dt);
    for (const id in this.crew) {
      const w = this.crew[id]; w.wait -= dt;
      if (w.wait <= 0 && !w.path.length) {
        w.wait = 9 + Math.random() * 14;
        if (w.sitting && Math.random() < 0.55) { const n = ['lounge', 'left', 'board', 'front', 'pile', 'bench'][Math.floor(Math.random() * 6)]; w.goal = null; w.goto(n, 1.9); w.wait = 7 + Math.random() * 4; }
        else if (!w.sitting) { w.goal = null; w.goto(w.home.node, 1.9); w.settle(w.home); }
        else w.do('wave', 1.4);
      }
      w.update(dt);
    }
    // 车
    this.vanKick = damp(this.vanKick, 0, 4, dt); const r = this.van.root, k = this.vanKick;
    r.scale.set(1 + Math.sin(k * 14) * 0.03 * k, 1 - Math.sin(k * 14) * 0.05 * k, 1 + Math.sin(k * 14) * 0.03 * k);
    let sp = 0; if (this.vanGo) { this.vanGo += dt; sp = this.vanGo * this.vanGo * 26; r.position.x += Math.sin(VAN_YAW) * sp * dt; r.position.z += Math.cos(VAN_YAW) * sp * dt; if (Math.random() < dt * 40) this.fx.emit('smoke', _p.set(r.position.x - Math.sin(VAN_YAW) * 2.4, 0.3, r.position.z - Math.cos(VAN_YAW) * 2.4), 1, { speed: 1, up: 1 }); }
    this.van.animate(dt, { speed: sp, steer: 0, damage: 0 });
    if (this.tab === 'van') { this.orbit += dt; this.rig.to.yaw = SHOTS.van.yaw + Math.sin(this.orbit * 0.22) * 0.75; }
    // 沙盘与奖杯
    this.shops.forEach((s) => { if (s.pop < 1) { s.pop = Math.min(1, s.pop + dt * 2.8); s.m.scale.setScalar(Math.max(0.01, easeOutBack(s.pop))); } });
    for (const i in this.trophies) if (this.trophies[i].own) this.trophies[i].m.rotation.y = Math.sin(t * 0.6 + +i) * 0.5;
    if (this.prize.visible) { this.prizeT += dt; this.prizeRays.rotation.z = t * 0.14; this.prizeSpin.rotation.y = 0.3 + this.prizeT * 0.9; this.prizeSpin.scale.setScalar(easeOutBack(clamp(this.prizeT * 1.9, 0, 1))); }
    this.rig.update(dt);
    if (this.rig.rate > 50) this.rig.rate = 3.4;
    this.clearView();
  }
  /** 队员闲逛走到镜头跟前会挡住主体：贴近镜头时先隐去，让开后再弹出来 */
  clearView() {
    const c = this.rig.cur, cam = this.camera.position, dx = c.x - cam.x, dz = c.z - cam.z, l2 = dx * dx + dz * dz || 1, skip = this.tab === 'crew' || this.tab === 'legend';
    for (const id in this.crew) {
      const w = this.crew[id], p = w.root.position, k = ((p.x - cam.x) * dx + (p.z - cam.z) * dz) / l2, near = !skip && k < (w.root.visible ? 0.64 : 0.74);
      if (near) w.root.visible = false; else if (!w.root.visible) { w.root.visible = true; w.pop = 0; w.root.scale.setScalar(0.01); }
    }
  }
  /** 车开走之后回来时复位 */
  reset() { this.vanGo = 0; this.van.root.position.set(...SPOT.van); this.fx.clear?.(); this.freeze = false; this.prize.visible = false; }
}

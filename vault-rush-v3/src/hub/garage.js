// 车库内景：老街的第二个布景，“底子”那一页的左半边。车停转盘上，主角站展台上，买了哪样当场装上给你看；
// 靠墙是六家的镇店货，角上一堆现金跟着存款长。搭起来分很多小步（见 surfaces.js 的 run），在街上闲着的时候做掉。
//   const it = Garage.build({ engine, audio, ui });  一步一步 it.next()，最后那步的 value 是 Garage
//   enter(d, host) 进来：host 是铭牌挂在哪个框里　look(id, isVan) 看哪一样　react(id, 新等级, isVan) 买了　size(w, h, rect) 露出来的那块　leave() 出去
import * as THREE from 'three';
import { makeRng, clamp, damp, dampAngle, easeOutBack } from '../core/util.js';
import { disposeTree } from '../core/engine.js';
import { oldLv } from '../data/gear.js';
import { banks } from '../data/places.js';
import { gearLevels, vanLevels } from '../data/stages.js';
import { initMaterials } from '../art/materials.js';
import { createCharacter } from '../art/characters.js';
import { createVan } from '../art/vehicles.js';
import { lootMesh, cashGeo, cashMat, goldGeo, goldMat } from '../art/loot.js';
import { Particles } from '../art/fx.js';
import { buildSet, shadowMat, SPOT } from './garageSet.js';
import { Rig } from './rig.js';
import { Mood } from './garageLight.js';
import { VanShow } from './vanShow.js';
import { GearShow } from './gearShow.js';

const CASH_MAX = 460, GOLD_MAX = 150;
/** 镜头：看哪里、从哪个角度、要装下多大范围 */
const SHOTS = {
  gear:   { look: [-8.4, 1.5, -1.9], yaw: 1.0, pitch: 0.16, w: 5.0, h: 3.0, near: 10 },
  van:    { look: [2.5, 1.45, 1.7], yaw: -0.2, pitch: 0.12, w: 6.5, h: 3.8, near: 14 },
  trophy: { look: [7.4, 2.2, -6.5], yaw: -0.1, pitch: 0.13, w: 4.7, h: 4.2, fov: 46, near: 8.4 },
};
// 走位图：节点 + 连线，保证不穿过车和家具
const NODE = { bench: [-7.2, -1.1], left: [-3.5, 0.4], board: [-1.6, -4.9], cab: [4.7, -5.3] };
const NEAR = { bench: ['left', 'board'], left: ['bench', 'board'], board: ['left', 'bench', 'cab'], cab: ['board'] };
const PLAYER_AT = { gear: 'bench', van: 'left', trophy: 'cab' }, FACE = { bench: -1.57, left: 1.9, board: Math.PI, cab: 2.0 };

function route(a, b) {
  if (a === b) return [b];
  const prev = { [a]: null }, q = [a];
  while (q.length) { const n = q.shift(); if (n === b) break; for (const m of NEAR[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } }
  const out = []; for (let n = b; n; n = prev[n]) out.unshift(n);
  return out;
}

/** 主角：在车、展台、柜子之间自己走 */
class Walker {
  constructor(node) { this.c = createCharacter({ kind: 'player', seed: 9 }); this.root = this.c.root; this.node = node; const p = NODE[node]; this.root.position.set(p[0], 0, p[1]); this.path = []; this.yaw = FACE[node]; this.st = { speed: 0 }; this.act = 'none'; this.actT = 0; this.speed = 2.4; }
  goto(node, speed = 2.4) { if (this.goal === node) return; this.goal = node; this.speed = speed; this.path = route(this.node, node).map((n) => ({ n, x: NODE[n][0], z: NODE[n][1] })); this.sitting = false; }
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
    p.y = damp(p.y, s.sit ? this.sitting.y ?? 0.3 : 0, 10, dt);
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

/** 镜头会到的所有位置（凸包顶点，留了余量） */
function eyes() {
  const o = []; for (const k in SHOTS) { const s = SHOTS[k], w = k === 'van' ? 0.3 : 0.14; for (const y of [s.yaw - w, s.yaw, s.yaw + w]) for (const p of [s.pitch - 0.05, s.pitch + (k === 'van' ? 0.22 : 0.05)]) for (const d of [2.6, s.near * 1.04]) for (const x of [-1, 1]) o.push([s.look[0] + x + Math.sin(y) * Math.cos(p) * d, s.look[1] + Math.sin(p) * d + x * 0.4, s.look[2] + Math.cos(y) * Math.cos(p) * d]); }
  return o.concat(o.map(([x, y, z]) => [x, -y, z])); // 地面倒影是从地板下往上看
}

export class Garage {
  static *build(ctx) { initMaterials(ctx.engine); const set = yield* buildSet(ctx.engine, eyes()); yield; return new Garage(ctx, set); }
  constructor(ctx, set) {
    this.ctx = ctx; this.audio = ctx.audio; this.host = null; this.d = null; const E = ctx.engine, was = E.env; // 布光会把全局的环境反射换掉，人还在街上，换回去
    const s = (this.scene = new THREE.Scene()); this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120); this.rig = new Rig(this.camera); s.background = new THREE.Color('#120d0c');
    this.mood = new Mood(s, E); this.set = set; this.mood.room = set.room; s.add(set.group); s.userData.reflect = set.room.rf; E.env = was; E.onEnv?.(was);
    const [px, , pz] = SPOT.pile; this.cash = new Pile(cashGeo, cashMat, heap(9, 12, 9, 0.37, 0.122, 0.21, 0.012, 3).slice(0, CASH_MAX), [px, 0.15, pz]); this.gold = new Pile(goldGeo, goldMat, heap(4, 7, 8, 0.44, 0.132, 0.215, 0.006, 9).slice(0, GOLD_MAX), [px - 0.75, 0.005, pz + 2.25], 0.12); s.add(this.cash.mesh, this.gold.mesh);
    this.van = createVan({ split: true }); this.van.root.position.set(...SPOT.van); s.add(this.van.root); this.vanKick = 0; // 停车角度归 vanShow 的转盘管
    this.fx = new Particles(260); s.add(this.fx.object); set.room.rf.hide.push(this.fx.object); this.player = new Walker('left'); s.add(this.player.root);
    this.jacks = []; this.key = ''; this.tab = 'van'; this.t = 0; this.vanShow = new VanShow(this); this.gearShow = new GearShow(this);
  }

  // ---------- 外部调用 ----------
  enter(d, host, id = null, isVan = true) { this.host = host; this.sync(d, true); this.mood.attach(); this.focus(isVan ? 'van' : 'gear', true); if (id) this.peek(id, isVan); }
  leave() { this.vanShow.focus(''); this.gearShow.focus(''); this.vanShow.el.remove(); this.gearShow.el.remove(); this.fx.clear?.(); this.host = null; }
  size(w, h, rect, now = false) { this.rig.frame(w, h, rect || { x: 0, y: 0, w, h }, now); }
  focus(tab, now = false) {
    this.tab = tab; this.mood.set(tab, now); this.rig.rate = now ? 99 : 3.4; this.rig.aim({ ...SHOTS[tab] }, now); this.vanShow.focus(tab); this.gearShow.focus(tab); this.player.goto(PLAYER_AT[tab], 4.4);
  }
  /** 单子上走到哪一行就看哪儿：猫身上的看猫，车上的看车 */
  look(id, isVan) { const tab = isVan ? 'van' : 'gear'; if (tab !== this.tab) this.focus(tab); this.peek(id, isVan); }
  peek(id, isVan) { const g = this.d.gear[id] || 0; (isVan ? this.vanShow : this.gearShow).peek(id, oldLv(id, Math.max(1, g))); }
  /** 刚买了一样：lv 是玩家看到的第几级 */
  react(id, lv, isVan) {
    const tab = isVan ? 'van' : 'gear'; if (tab !== this.tab) this.focus(tab); (isVan ? this.vanShow : this.gearShow).react(id, oldLv(id, lv), lv); this.rig.kick(isVan ? 0.015 : 0.03); this.sync(this.d);
  }
  /** 照着存档摆：只动变了的 */
  sync(d, now = false) {
    this.d = d; const at = { d }; [this.cash.to, this.gold.to] = pileCount(d.cash);
    if (now) { this.cash.cur = this.cash.to; this.gold.cur = this.gold.to; this.cash.done = this.gold.done = -1; for (const p of [this.cash, this.gold]) { for (let i = 0; i < p.n; i++) p.put(i, 1); p.mesh.count = p.cur; p.mesh.instanceMatrix.needsUpdate = true; } }
    this.vanShow.sync(vanLevels(at), now); this.gearShow.sync(gearLevels(at), now); this.player.c.setBag(clamp(0.15 + d.gear.backpack * 0.24, 0, 1));
    const key = JSON.stringify([d.street.shops, !!d.street.cat?.home]); if (key !== this.key) { this.key = key; this.set.board.redraw(at); }
    banks().slice(0, this.set.trophySlots.length).forEach((b, i) => { // 六格柜子：拿到过的亮着，没拿到的是剪影
      const own = !!d.places[b.id]?.jack, old = this.jacks[i]; if (old && old.own === own) return; if (old) this.scene.remove(old.m);
      const m = lootMesh('trophy', { skin: b.skin }); m.position.copy(this.set.trophySlots[i]); m.position.y += 0.09; m.scale.setScalar(1.42); if (!own) m.traverse((o) => { if (o.isMesh) { o.material = shadowMat(); o.castShadow = false; } if (o.isLight) o.visible = false; }); this.scene.add(m); this.jacks[i] = { m, own };
    });
  }

  update(dt) {
    if (!this.host) return; this.t += dt; this.cash.update(dt); this.gold.update(dt); this.fx.update(dt); this.vanShow.update(dt); this.gearShow.update(dt); this.player.update(dt);
    this.vanKick = damp(this.vanKick, 0, 4, dt); const r = this.van.root, k = this.vanKick; r.scale.set(1 + Math.sin(k * 14) * 0.03 * k, 1 - Math.sin(k * 14) * 0.05 * k, 1 + Math.sin(k * 14) * 0.03 * k); this.van.animate(dt, { speed: 0, boost: this.vanShow.burn > 0 });
    for (const [i, j] of this.jacks.entries()) if (j.own) j.m.rotation.y = Math.sin(this.t * 0.6 + i) * 0.5;
    this.set.room.tick(this.t, this.ctx.engine.ph || 720); this.rig.update(dt); this.mood.update(dt, this.rig.cur.d); if (this.rig.rate > 50) this.rig.rate = 3.4;
  }
  dispose() { this.leave(); this.set.off(); this.set.room.rf.dispose(); disposeTree(this.scene); }
}

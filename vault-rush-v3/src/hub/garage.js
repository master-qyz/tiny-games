import { CASH } from '../data/tune/eco.js';
import { PACE } from '../data/tune/quality.js';
// 车库内景：老街的第二个布景，除“老街”以外六页右边看的都是它，每页一个自己的角落（和第二版一样）：
//   行动 = 线索墙　装备 = 展台上的猫　货车 = 转盘上的车　技能 = 身高墙前面　道具 = 休息角的工作台和伙计　收藏 = 亮着灯的镇店货柜子
// 买了哪样当场装上给你看；角上一堆现金跟着存款长。搭起来分很多小步（见 surfaces.js 的 run），在街上闲着的时候做掉。
//   const it = Garage.build({ engine, audio, ui });  一步一步 it.next()，最后那步的 value 是 Garage
//   enter(d, host, 哪一页, id) 进来：host 是铭牌挂在哪个框里　look(哪一页, id) 看哪一样　react(id, 新等级, isVan) 买了　size(w, h, rect) 露出来的那块　leave() 出去
import * as THREE from 'three';
import { clamp, damp, dampAngle, easeOutBack } from '../core/util.js';
import { disposeTree } from '../core/engine.js';
import { GEAR } from '../data/gear.js';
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
import { fitting, endFit } from './fitting.js';
import { GearShow } from './gearShow.js';
import { KitShow } from './kitShow.js';
import { heap, Pile } from './pile.js';

const CASH_MAX = 460, GOLD_MAX = 150;
/** 镜头：看哪里、从哪个角度、要装下多大范围 */
const SHOTS = {
  gear:   { look: [-8.4, 1.5, -1.9], yaw: 1.0, pitch: 0.16, w: 5.0, h: 3.0, near: 10 },
  van:    { look: [2.5, 1.45, 1.7], yaw: -0.2, pitch: 0.12, w: 6.5, h: 3.8, near: 14 },
  trophy: { look: [7.4, 2.2, -6.5], yaw: -0.1, pitch: 0.13, w: 4.7, h: 4.2, fov: 46, near: 8.4 },
  job:    { look: [-1.35, 2.3, -5.9], yaw: -0.2, pitch: 0.16, w: 7.2, h: 5.0, near: 13 },
  skill:  { look: [-6.9, 1.35, -6.1], yaw: 0.22, pitch: 0.06, w: 3.7, h: 3.0, near: 9 },
  kit:    { look: [-5.75, 0.95, 3.75], yaw: 0.76, pitch: 0.26, w: 4.6, h: 3.0, near: 9 },
};
/** 看哪一页去哪个角落：装备页里也有几样装在车上的，车上的看车 */
export const ROOMS = Object.keys(SHOTS);
// 走位图：节点 + 连线，保证不穿过车和家具
const NODE = { bench: [-7.2, -1.1], left: [-3.5, 0.4], board: [-1.6, -4.9], cab: [4.7, -5.3], mug: [-6.9, -6.05], lounge: [-6.15, 5.15], gate: [-3.2, 2.6] };
const LINK = [['bench', 'left'], ['bench', 'board'], ['left', 'board'], ['board', 'cab'], ['board', 'mug'], ['mug', 'bench'], ['left', 'gate'], ['gate', 'lounge']], NEAR = {}; for (const [a, b] of LINK) { (NEAR[a] ||= []).push(b); (NEAR[b] ||= []).push(a); }
const PLAYER_AT = { gear: 'bench', van: 'left', trophy: 'cab', job: 'board', skill: 'mug', kit: 'lounge' }, FACE = { bench: -1.57, left: 1.9, board: Math.PI, cab: 2.0, mug: 0.25, lounge: 0.9, gate: 0.9 };

function route(a, b) {
  if (a === b) return [b];
  const prev = { [a]: null }, q = [a];
  while (q.length) { const n = q.shift(); if (n === b) break; for (const m of NEAR[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } }
  const out = []; for (let n = b; n; n = prev[n]) out.unshift(n);
  return out;
}

const _v = new THREE.Vector3();
/** 主角：在车、展台、墙、柜子之间自己走 */
class Walker {
  constructor(node) { this.c = createCharacter({ kind: 'player', seed: 9 }); this.root = this.c.root; this.node = node; const p = NODE[node]; this.root.position.set(p[0], 0, p[1]); this.path = []; this.yaw = FACE[node]; this.st = { speed: 0 }; this.act = 'none'; this.actT = 0; this.speed = 2.4; }
  goto(node, speed = 2.4) { if (this.goal === node) return; this.goal = node; this.path = route(this.node, node).map((n) => ({ n, x: NODE[n][0], z: NODE[n][1] })); this.sitting = false; let len = 0, at = this.root.position; for (const q of this.path) { len += Math.hypot(q.x - at.x, q.z - at.z); at = q; } this.speed = Math.max(speed, Math.min(16, len / .9)); } // 路远就跑快些：换到哪页，一秒内人就站好了
  do(action, secs) { this.act = action; this.actT = secs; }
  /** 头一回进这一页：直接站在那儿，不从车库那头跑过来 */
  stand(node) { if (node === 'bench') return; /* 展台上那位归 gearShow 摆 */ this.path.length = 0; this.node = this.goal = node; this.sitting = false; this.root.position.set(NODE[node][0], 0, NODE[node][1]); this.root.rotation.y = this.yaw = FACE[node]; }
  update(dt) {
    const p = this.root.position, s = this.st, t = this.path[0];
    let spd = 0;
    if (t) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), v = Math.min(this.speed, d / Math.max(dt, 1e-3));
      if (d < 0.06) { this.node = t.n; this.path.shift(); if (t.home) { p.set(t.x, 0, t.z); this.sitting = t.home; } }
      else { p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; spd = Math.min(this.speed, 7); this.yaw = Math.atan2(dx, dz); }
    } else this.yaw = this.sitting ? this.sitting.yaw : FACE[this.node];
    this.root.rotation.y = dampAngle(this.root.rotation.y, this.yaw, 9, dt);
    this.actT -= dt; if (this.actT <= 0) this.act = 'none';
    const h = !t && this.sitting ? this.sitting.st : null;
    s.speed = spd; s.sit = !!h?.sit && this.act === 'none'; s.action = this.act !== 'none' ? this.act : h?.action || 'none';
    p.y = damp(p.y, s.sit ? this.sitting.y ?? 0.3 : 0, 10, dt);
    this.c.animate(dt, s);
  }
}

const pileCount = (wallet) => { const cash = wallet / CASH, l = Math.log10(Math.max(1, cash)); return [cash < 100 ? 0 : Math.round(clamp(6 + (l - 2.3) * 46, 3, CASH_MAX)), cash < 1e5 ? 0 : Math.round(clamp(6 + (l - 5) * 26, 0, GOLD_MAX))]; };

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
    this.van = createVan({ split: true, simpleShadow: true }); this.van.root.position.set(...SPOT.van); s.add(this.van.root); this.vanKick = 0; // 停车角度归 vanShow 的转盘管
    this.fx = new Particles(260); s.add(this.fx.object); set.room.rf.hide.push(this.fx.object); this.player = new Walker('left'); s.add(this.player.root);
    this.jacks = []; this.key = ''; this.tab = 'van'; this.t = 0; this.vanShow = new VanShow(this); this.gearShow = new GearShow(this); this.kitShow = new KitShow(this); this.pose = 0;
  }

  // ---------- 外部调用 ----------
  enter(d, host, tab = 'van', id = null) { this.host = host; this.sync(d, true); this.mood.attach(); this.focus(tab, true); this.peek(id); }
  leave() { endFit(this); this.vanShow.focus(''); this.gearShow.focus(''); this.kitShow.focus(''); this.vanShow.el.remove(); this.gearShow.el.remove(); this.fx.clear?.(); this.host = null; }
  size(w, h, rect, now = false) { this.rig.frame(w, h, rect || { x: 0, y: 0, w, h }, now); }
  focus(tab, now = false) {
    endFit(this); this.tab = tab; this.mood.set(tab, now); this.rig.rate = now ? 99 : 3.4; this.rig.aim({ ...SHOTS[tab] }, now); this.vanShow.focus(tab); this.gearShow.focus(tab); this.kitShow.focus(tab); this.player.goto(PLAYER_AT[tab], 4.4); if (now) this.player.stand(PLAYER_AT[tab]);
  }
  /** 换了一页、单子上走到了另一行 */
  look(tab, id = null) { if (tab !== this.tab) this.focus(tab); this.peek(id); }
  /** 下一级会装在哪儿，转过去给人看。只有装备、货车两页有部件可看 */
  peek(id) { if (!GEAR[id] || (this.tab !== 'gear' && this.tab !== 'van')) return; const isVan = this.tab === 'van', g = this.d.gear[id] || 0; (isVan ? this.vanShow : this.gearShow).peek(id, Math.min(g + 1, GEAR[id].max)); /* 看下一级会装在哪儿 */ }
  /** 刚买了一样：lv 是玩家看到的第几级 */
  react(id, lv, isVan) {
    const tab = isVan ? 'van' : 'gear'; if (tab !== this.tab) this.focus(tab); (isVan ? this.vanShow : this.gearShow).react(id, lv, lv); this.rig.kick(isVan ? 0.015 : 0.03); this.sync(this.d);
  }
  /** 学会一样技能：猫在身高墙前面比划一下，头上冒星星，铭牌上念名字 */
  cheer(name, note) {
    const W = this.player, p = W.root.position; W.path.length = 0; W.do(['flex', 'proud', 'fists'][(this.pose = (this.pose + 1) % 3)], 1.5); this.rig.kick(.03); this.fx.emit('star', _v.set(p.x, 1.9, p.z), 16, { speed: 2.4, up: 2.4, size: .13 }); this.gearShow.say(name, note, 2.2);
  }
  /** 照着存档摆：只动变了的 */
  sync(d, now = false) {
    this.d = d; const at = { d }; [this.cash.to, this.gold.to] = pileCount(d.cash);
    if (now) { this.cash.cur = this.cash.to; this.gold.cur = this.gold.to; this.cash.done = this.gold.done = -1; for (const p of [this.cash, this.gold]) { for (let i = 0; i < p.n; i++) p.put(i, 1); p.mesh.count = p.cur; p.mesh.instanceMatrix.needsUpdate = true; } }
    this.kitShow.sync(d, now); this.vanShow.sync(vanLevels(at), now); this.gearShow.sync(gearLevels(at), now); this.player.c.setBag(clamp(0.15 + d.gear.backpack / GEAR.backpack.max, 0, 1));
    const key = JSON.stringify([d.street.shops, !!d.street.cat?.home]); if (key !== this.key) { this.key = key; this.set.board.redraw(at); }
    banks().slice(0, this.set.trophySlots.length).forEach((b, i) => { // 六格柜子：拿到过的亮着，没拿到的是剪影
      const own = !!d.places[b.id]?.jack, old = this.jacks[i]; if (old && old.own === own) return; if (old) this.scene.remove(old.m);
      const m = lootMesh('trophy', { skin: b.skin }); m.position.copy(this.set.trophySlots[i]); m.position.y += 0.09; m.scale.setScalar(1.42); if (!own) m.traverse((o) => { if (o.isMesh) { o.material = shadowMat(); o.castShadow = false; } if (o.isLight) o.visible = false; }); this.scene.add(m); this.jacks[i] = { m, own };
    });
  }

  update(dt) {
    if (!this.host) return;
    if (this.ctx.engine.coarse && this.rig.rate <= 50) { this.lag = (this.lag || 0) + dt; if (this.lag < PACE.hud) return; dt = this.lag; this.lag = 0; }
    if (this.fit) endFit(this,false); this.t += dt; this.cash.update(dt); this.gold.update(dt); this.fx.update(dt); this.vanShow.update(dt); this.gearShow.update(dt); this.kitShow.update(dt); this.player.update(dt); if (this.fit) fitting(this,dt);
    this.vanKick = damp(this.vanKick, 0, 4, dt); const r = this.van.root, k = this.vanKick; r.scale.set(1 + Math.sin(k * 14) * 0.03 * k, 1 - Math.sin(k * 14) * 0.05 * k, 1 + Math.sin(k * 14) * 0.03 * k); this.van.animate(dt, { speed: 0, boost: this.vanShow.burn > 0 });
    for (const [i, j] of this.jacks.entries()) if (j.own) j.m.rotation.y = Math.sin(this.t * 0.6 + i) * 0.5;
    this.set.room.tick(this.t, this.ctx.engine.ph || 720); this.rig.update(dt); this.mood.update(dt, this.rig.cur.d); if (this.rig.rate > 50) this.rig.rate = 3.4;
  }
  dispose() { this.leave(); this.set.room.rf.dispose(); disposeTree(this.scene); }
}

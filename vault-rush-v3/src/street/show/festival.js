// 庙会：舞龙绕着金猫跑、花车和旱龙船从马路上开过去、猫招一下天上开一朵烟花、扇子舞。回家演到这儿用它，结局以后花钱还能再办（一轮 40 秒，放到玩家说散场）。
//   new Festival(S, { cap })；await cast(…) 按画质排人；start({ list, cam }) 照时间表走；update(dt)；boom(x, z) 放一朵；stop() 人回岗位、东西收走
//   默认导出 festival(S) → 一段演出，S.replay('festival') 用。S 老街场景（或者带同样几样东西的替身：street town light folk fx audio live engine cam）
import * as THREE from 'three';
import { STD } from '../../core/pad.js';
import { focus } from '../../core/focus.js';
import { clamp, damp, h, makeRng, wrapAngle } from '../../core/util.js';
import { L } from '../../i18n.js';
import { SETS } from '../../data/street.js';
import { FAIR } from '../../data/tune/street.js';
import { FIXED, NODES } from '../../data/town.js';
import { Particles } from '../../art/fx.js';
import { box, cachedGeo, cyl, torus } from '../../art/kit.js';
import { geoOf } from '../../art/gpt/index.js';
import { toyInst, toyMat } from '../../art/materials.js';
import { relicGeo } from '../../art/relics.js';
import { makeRig } from '../../art/rigs.js';
import { Track } from '../people/paths.js';
import { glide } from './home/cam.js';
import { key } from '../../core/keys.js';
import './home/home.css';

const PI = Math.PI, H = PI / 2, [CX, CZ] = FIXED.cat.at, hyp = Math.hypot, ROAD = 12.4;
/** 龙走的一圈，沿路网，绕着猫座，从东边迎着镜头过来；花车、龙船停在马路哪儿（中间留给牌坊，别挡猫） */
const RING = ['n9', 'n7', 'm8', 'm7', 'm5', 's2', 's1', 'c4', 'w5', 'w4', 'w2', 'n1', 'n3', 'n4', 'n5', 'n7', 'n9'], STOP = { float: 10.4, boat: -5.4, band: 10.4 }, IN = -21;
/** 烟花升到哪几处 [x, y, z]，颜色一对一对来 */
const SKY = [[-3, 13.5, -13], [7, 14.8, -14], [1.5, 16.4, -15], [12.5, 13, -13], [-8.5, 14.6, -12]], HUE = [['#ffd56a', '#ff7a3c'], ['#ff6a5a', '#ffe9b0'], ['#7fe8d0', '#fff3c8'], ['#ff9ec2', '#ffd56a'], ['#9fc4ff', '#fff0c0']];
/** 镜头：跟龙头的机位每帧改 look；其余是固定的 */
export const VIEW = {
  dragon: { yaw: .42, pitch: .25, fov: 42, look: [0, 1.5, 0], w: 12.5, h: 7.4, tall: { fov: 52, w: 7, h: 9 } },
  road: FAIR.road,
  dance:  { yaw: .16, pitch: .12, fov: 56, look: [0, 1.5, 3.5], w: 7.4, h: 4.7, tall: { fov: 66, w: 4.4, h: 7 } }, // 广角站近：再往后退就撞上路灯和停着的花车了
  sky:    { yaw: .36, pitch: .03, fov: 40, look: [CX, 6.9, CZ], w: 18, h: 15.5, tall: { yaw: .54, fov: 52, w: 12, h: 19 } },
  wide:   { yaw: .56, pitch: .27, fov: 32, look: [3.4, 3.2, 1.2], w: 31, h: 17, tall: { fov: 46, w: 15, h: 21 } },
  me:     { yaw: .5, pitch: .26, fov: 32, look: [0, 1.5, 0], w: 12.5, h: 7.6, tall: { fov: 42, w: 7.2, h: 9 } },
};
/** 时间表 [第几秒, 干什么]：回家那晚的一遍（28 秒）、花钱办的一轮（40 秒） */
export const PLAN = {
  home: [[0, 'dragon'], [6.5, 'float'], [8.5, 'boat'], [13, 'dance'], [17.5, 'sky'], [23, 'wide']],
  loop: [[0, 'dragon'], [9, 'float'], [11, 'boat'], [18, 'dance'], [25.5, 'sky'], [33, 'wide']],
};

/** 龙身一节（初稿，尺寸照 gpt/jobs 的 fest_dragon）：竹圈蒙布，杆子通到地。原点在脚底正中，前头朝 +Z */
export const sectionGeo = () => cachedGeo('fest_section', (k) => {
  k.add(cyl(.42, .45, 1.15, 14, .04), '#d8301c', 'cloth', { y: 1.6, rx: H }); for (const z of [-.5, 0, .5]) k.add(torus(.45, .035, 5, 16), '#f6b41c', 'satin', { y: 1.6, z }); for (let i = 0; i < 4; i++) k.add(box(.05, .24, .2, .02), '#f6b41c', 'cloth', { y: 2.12, z: -.42 + i * .28, rx: -.3 }); k.add(cyl(.03, .03, 1.3, 6, 0), '#a8703a', 'polished', { y: .65 });
});
// 庙会同屏时，花车、旱龙船和龙不必把每一粒装饰再投一次。只在搭台时合出大块轮廓，跟老街投影用同一层。
function fairShadow(root, id) {
  root.traverse((o) => { o.castShadow = false; });
  const geo = cachedGeo('fest_shade_' + id, (k) => {
    if (root.isInstancedMesh) { k.add(cyl(.42, .45, 1.15, 8, 0), '#d8301c', 'cloth', { y: 1.6, rx: H }); return; }
    for (const m of root.isMesh ? [root] : root.children) {
      if (!m.visible) continue; const b = new THREE.Box3().setFromObject(m); if (b.isEmpty()) continue;
      const d = b.getSize(new THREE.Vector3()), p = b.getCenter(new THREE.Vector3()); k.add(box(d.x, d.y, d.z, 0), '#ffffff', 'matte', { x: p.x, y: p.y, z: p.z });
    }
  });
  const o = root.isInstancedMesh ? new THREE.InstancedMesh(geo, toyInst, 0) : new THREE.Mesh(geo, toyMat);
  if (root.isInstancedMesh) { o.instanceMatrix = root.instanceMatrix; o.frustumCulled = false; } // 共享舞龙队已有的矩阵
  o.layers.set(1); o.matrixAutoUpdate = false; o.castShadow = true; root.add(o); return o;
}
/** 龙头底下那根杆子和红绸 */
export const poleGeo = () => cachedGeo('fest_pole', (k) => { k.add(cyl(.035, .035, 1.65, 7, 0), '#a8703a', 'polished', { y: .8 }); k.add(torus(.09, .04, 5, 10), '#d8301c', 'cloth', { y: 1.42, rx: H }); });
/** 切掉折线的角，走起来不打折；角上最多切 r 米 */
export function soften(pts, r = .9) {
  const out = []; const n = pts.length - 1; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = hyp(a[0] - p[0], a[1] - p[1]) || 1, lb = hyp(b[0] - p[0], b[1] - p[1]) || 1, ra = Math.min(r, la * .48), rb = Math.min(r, lb * .48), A = [p[0] + (a[0] - p[0]) / la * ra, p[1] + (a[1] - p[1]) / la * ra], B = [p[0] + (b[0] - p[0]) / lb * rb, p[1] + (b[1] - p[1]) / lb * rb]; for (let q = 0; q <= 4; q++) { const t = q / 4, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); } } out.push(out[0].slice()); return out;
}
/** 守着摊子、踩着梯子的，不拉去舞龙 */
const STALL = new Set(['grill', 'hawk', 'wind', 'ladder', 'flag', 'guard', 'serve']);
/** 街上几个人：按画质 */
export const headcount = (tier) => FAIR.folk[clamp(tier | 0, 0, 3)];

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P0 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), T = { x: 0, z: 0, i: 0 };

export class Festival {
  constructor(S) {
    this.S = S; this.tier = S.engine?.tier ?? 2; this.on = false; this.t = 0; this.round = 0; this.rnd = makeRng(61); this.root = new THREE.Group(); this.root.name = 'festival'; this.rigs = {}; this.men = []; this.fans = []; this.crowd = []; this.rockets = Array.from({ length: 6 }, () => ({ t: -1, x: 0, y: 0, z: 0, x0: 0, z0: 0, y0: 0, hue: 0, n: 0 })); this.vel = [0, 0, 0]; this.opt = { speed: .3, up: 0, size: .3, life: 1.5, color: null, gravity: 2.2, vel: this.vel, floor: -99 }; this.tail = { speed: .5, up: .2, size: .16, life: .5, color: '#ffd9a0' };
    this.fx = new Particles([220, 340, 560, 560][clamp(this.tier, 0, 3)]); this.fx.object.name = 'fireworks'; this.view = 'wide'; this.cat = 0; this.free = false; this.cheer = 3; this.shot = { ...VIEW.dragon, look: [0, 1.5, 0] }; this.me = { ...VIEW.me, look: [0, 1.5, 0] };
  }
  /** 有哪几辆能开：三样都搬回家了的那几套；花车没凑齐就让演出车顶上 */
  floats() { const own = (id) => SETS[id].items.every((r) => this.S.live.relics.home[r]); const list = ['float', 'boat'].filter(own); if (!list.includes('float') && own('band')) list.unshift('band'); return list; }
  /** 搭东西：龙、车。一步一样，外面一帧叫一次 */
  *build() {
    const { S } = this; S.street.add(this.root, this.fx.object); const n = FAIR.dragon[clamp(this.tier, 0, 3)] - 1, m = (this.body = new THREE.InstancedMesh(geoOf('fest_dragon', 'body') || sectionGeo(), toyInst, n)); m.name = 'dragon body'; m.castShadow = m.receiveShadow = true; m.frustumCulled = m.matrixAutoUpdate = false; const one = (geo, name) => { const o = new THREE.Mesh(geo, toyMat); o.name = name; o.castShadow = o.receiveShadow = true; this.root.add(o); return o; };
    this.root.add(m); this.end = one(geoOf('fest_dragon', 'tail') || new THREE.BufferGeometry(), 'dragon tail'); this.end.visible = !!geoOf('fest_dragon', 'tail'); this.head = one(relicGeo('dragon'), 'dragon head'); this.pole = one(poleGeo(), 'dragon pole');
    this.bodyShade = fairShadow(m, 'body'); fairShadow(this.head, 'head'); yield;
    for (const id of this.floats()) { const r = (this.rigs[id] = makeRig(id)); r.cover?.(0); fairShadow(r.root, id); r.root.visible = false; r.root.position.set(IN, 0, ROAD); this.root.add(r.root); yield; }
    const pts = []; for (let i = 1; i < RING.length; i++) { const way = S.folk.paths.route(NODES[RING[i - 1]], NODES[RING[i]]) || [NODES[RING[i - 1]], NODES[RING[i]]]; pts.push(...way.slice(0, -1)); } pts.push(pts[0]); this.track = new Track(soften(pts, 1.7), true); // 弯转得圆一点，龙身才接得上
  }
  /** 街上的人谁干什么：舞龙的、跳扇子舞的、马路牙子上看热闹的、猫边上的。别的人照旧守着自己的岗位 */
  roles() {
    const { folk } = this.S, keep = new Set(['player', 'bean', 'rabbit', 'bear', 'raccoon', 'hacker', 'driver', 'parrot', 'goose']), named = (p) => p.named || keep.has(p.id), free = (p) => (p.e.loop || /^(queue|tour|line|snack|club)/.test(p.id) ? 0 : 1), walkers = folk.people.filter((p) => !p.gone && !p.spec.ghost && !p.e.y && !p.e.seat && !keep.has(p.id) && !named(p) && !STALL.has(p.e.act)).sort((a, b) => free(a) - free(b)); const n = FAIR.dragon[clamp(this.tier, 0, 3)], pick = (f) => { const i = walkers.findIndex(f); return i < 0 ? null : walkers.splice(i, 1)[0]; };
    const grown = (p) => !p.e.look.includes(':kid'), long = folk.find('long'), { x, z } = this.floor(), at = (p) => p.e.act === 'fandance' && !p.e.y && hyp(p.e.x - x, p.e.z - z) < 2.4; this.stage = [x, z]; this.fans = folk.people.filter(at).slice(0, 5); for (const p of this.fans) { const i = walkers.indexOf(p); if (i >= 0) walkers.splice(i, 1); } const five = clamp(walkers.length - n + 1, 2, 5); while (this.fans.length < five) { const p = pick((q) => /auntie|mum/.test(q.e.look)); if (!p) break; this.fans.push(p); } // 先挑跳舞的，舞龙的再从剩下的里挑；人少的画质档，跳舞的让一让
    this.men = long && !(long.e.y > 1) ? [long] : []; while (this.men.length < n) { const p = pick((q) => q.e.look.includes('lion')) || pick((q) => q.e.look.includes('student') || q.e.look.includes('milk')) || pick(grown); if (!p) break; this.men.push(p); }
    this.bodyShade.count = Math.max(0, this.men.length - 1);
    this.crowd = walkers.filter((p) => p.e.loop || /^(queue|tour|line|snack)/.test(p.id)).slice(0, 12);
    this.fans.forEach((p, i) => { if (at(p) && p.home0) return; folk.place(p, x + [-0, -1.05, 1.05, -.55, .55][i], z + [1, .3, .3, -.6, -.6][i], .2); p.act('fandance', null); });
    this.crowd.forEach((p, i) => { const q = this.kerb(i); folk.place(p, q[0], q[1], q[2]); p.act(['cheer', 'clap', 'wave', 'photo'][i % 4], null); }); this.men.forEach((p) => { folk.warm(p.id, null); folk.wield(p.id, null); /* 自己那面鼓先搁下，不然挂在身前一起跑 */ p.done(); p.rest(); p.home0 = false; p.turn = null; p.act('dragonstep', null); });
    const by = [[CX - 3.1, CZ + 2.1], [CX + 3.3, CZ + 1.6], [CX - 3.5, CZ + .4], [CX + 3.2, CZ + 2.7]]; ['rabbit', 'bear', 'raccoon', 'driver'].forEach((id, i) => { const p = folk.find(id), q = by[i]; if (!p) return; folk.place(p, q[0], q[1], .4 - i * .1); p.act(i & 1 ? 'clap' : 'cheer', null); });
    this.aside(); const me = folk.find('player'); if (me && this.lead !== false) { folk.place(me, CX + 1.2, CZ + 3.55, .45); me.act('wave', 3); } folk.near([...this.fans.map((p) => p.id), 'player', 'long', 'bean', 'rabbit', 'wang']); for (const p of this.fans) { folk.warm(p.id, 'fans'); folk.wield(p.id, 'fans'); } /* 扇子只有近身的细模型看得见，名额先给跳舞的 */ this.skip = new Set([...this.men, ...this.fans, ...this.crowd].map((p) => p.id));
  }
  /** 站在龙要经过的道上的，往外让一步；让不开的先躲开 */
  aside() {
    const { folk } = this.S, tr = this.track, D = folk.paths.discs, busy = new Set(this.men), pts = []; for (let s = 0; s < tr.len; s += .25) { const q = tr.at(s, T); pts.push([q.x, q.z]); } const near = (x, z) => { let b = null, m = 9; for (const q of pts) { const d = hyp(q[0] - x, q[1] - z); if (d < m) { m = d; b = q; } } return [m, b]; }; this.moved = [];
    for (const p of folk.people) {
      if (busy.has(p) || p.gone || p.spec.ghost || p.e.seat || p.y > .6 || p.hush > 0) continue; const [d, q] = near(p.x, p.z); if (d > ROOM) continue; const a = Math.atan2(p.x - q[0], p.z - q[1]), act = p.temp?.name; let to = null;
      for (const r of [1, 1.3, 1.7]) for (const t of [0, .7, -.7, Math.PI]) { const x = q[0] + Math.sin(a + t) * r, z = q[1] + Math.cos(a + t) * r; if (!to && near(x, z)[0] >= ROOM && D.every((o) => hyp(o[0] - x, o[1] - z) > o[3] + .2)) to = [x, z]; }
      this.moved.push(p.id); if (to) { folk.place(p, ...to); p.act(act || 'clap', null); } else folk.duck(p.id);
    }
  }
  /** 跳扇子舞的那块空地：广场上有舞场就在舞场，没有就找一处空的 */
  floor() {
    const d = this.S.live.street.plaza.dance, own = d && [[8.9, 4.1], [-1.8, 3.5]][d.at]; if (own) return { x: own[0], z: own[1] + .1 }; const D = this.S.folk.paths.discs, list = [[-1.9, 3.6], [8.7, 4.2], [8.2, 1.6], [-2.6, -.6], [9.6, 7.2]], room = ([x, z]) => D.reduce((m, q) => Math.min(m, hyp(q[0] - x, q[1] - z) - q[3]), 9); const [x, z] = list.reduce((a, b) => (room(b) > room(a) + .2 ? b : a)); return { x, z };
  }
  /** 看热闹的第 i 个站哪：牌坊两边的马路牙子上，脸朝马路 */
  kerb(i) { const x = i & 1 ? 6.4 + (i >> 1) * .95 : -1.7 - (i >> 1) * .95; return [x, 10.95 + (i % 3) * .14, (i & 1 ? -.25 : .25) + (i % 5) * .06]; }
  /** 开场。list 时间表（PLAN 里的）；loop 一轮一轮放；cam 镜头跟着排 */
  start({ list = PLAN.loop, secs = FAIR.loop, loop = true, cam = true } = {}) { this.list = list; this.secs = secs; this.again = loop; this.auto = cam; this.on = true; this.t = 0; this.step = 0; this.s = this.track.len * .15; this.cat = .4; this.fresh = true; this.cars = {}; const { audio } = this.S; audio?.music?.('hub', 1); audio?.layers?.('hub', [1, 1]); audio?.loop?.('drums', .5); this.root.visible = true; this.roles(); this.pose(0); return this; }
  /** 镜头换到哪一样 */
  look(name, now = false) { this.view = name; this.held = 0; if (!this.auto || this.free) return; if (name === 'dragon') { this.aim(); glide(this.S.cam, this.shot, 0, now || this.S.cam.still ? 0 : 3); } else this.S.cam.to(VIEW[name], now ? 0 : name === 'wide' || name === 'sky' ? 1.5 : .9); }
  cue(name) {
    const { folk, audio } = this.S; if (name === 'float' || name === 'boat') { const id = name === 'float' && !this.rigs.float ? 'band' : name, r = this.rigs[id]; if (r && !this.cars[id]) { r.root.visible = true; r.root.position.x = IN - (name === 'boat' ? 4 : 0); this.cars[id] = { r, to: STOP[id] }; audio?.play(id === 'boat' ? 'crowd' : 'engineStart', { vol: .5 }); } if (this.floats().length && this.view !== 'road') this.look('road', this.fresh); this.fresh = false; return; }
    if (name === 'dance') { for (const p of this.fans) { p.act('fandance', null); folk.wield(p.id, 'fans'); } VIEW.dance.look[0] = this.stage[0]; VIEW.dance.look[2] = this.stage[1]; } if (name === 'sky') { folk.crowd('lookup', { secs: 3.4, but: [...this.skip, 'player'] }); for (let i = 0; i < 2; i++) this.boom(i); } if (name === 'wide') folk.crowd('cheer', { secs: 2.6, but: [...this.men, ...this.fans].map((p) => p.id) }); this.look(name, this.fresh); this.fresh = false;
  }
  /** 放一朵：第 i 处天上；给 at 就从那儿的地上窜起来 */
  boom(i = Math.floor(this.rnd() * SKY.length), at = null) {
    const r = this.rockets.find((q) => q.t < 0); if (!r) return; const s = SKY[i % SKY.length]; r.t = 0; r.x = at ? at.x + (this.rnd() - .5) * 3 : s[0] + (this.rnd() - .5) * 3; r.y = at ? 8.5 + this.rnd() * 2 : s[1] + (this.rnd() - .5) * 1.6; r.z = at ? at.z - 3 : s[2]; r.x0 = at ? at.x : r.x * .8; r.z0 = at ? at.z : r.z + 2; r.y0 = at ? 1.2 : 6; r.hue = Math.floor(this.rnd() * HUE.length); r.n++; this.S.audio?.play('zrocket', { vol: at ? .7 : .38, rate: .92 + this.rnd() * .2 });
  }
  burst(r) {
    const n = FAIR.sparks[clamp(this.tier, 0, 3)], [a, b] = HUE[r.hue], o = this.opt, V = this.vel, sp = 6.4; P0.set(r.x, r.y, r.z); for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + .5)) / n, q = Math.sqrt(1 - y * y), th = i * 2.39996, k = i % 5 === 0 ? .55 : 1; V[0] = Math.cos(th) * q * sp * k; V[1] = y * sp * k; V[2] = Math.sin(th) * q * sp * k; o.color = i % 3 ? a : b; this.fx.emit('star', P0, 1, o); }
  }
  /** 猫招一下，天上开一朵 */
  wave(dt) { const P = this.S.town.plinth; if (!P?.paw) return; this.cat += dt; const u = this.cat / 1.15; if (u < 1) P.paw(u); else if (!this.idle) { this.idle = true; P.paw(null); P.paw(0); } if (u > .55 && !this.fired) { this.fired = true; this.boom(this.shots = ((this.shots ?? -1) + 1) % SKY.length); } if (this.cat > FAIR.paw) { this.cat = 0; this.idle = this.fired = false; } }
  /** 跟龙头 */
  aim() { const p = this.track.at(this.s - 1.6, T), look = this.shot.look; look[0] = clamp(p.x, -4, 11); look[1] = 1.7; look[2] = clamp(p.z, -2, 6.4); }
  /** 龙身每节的位置和朝向，头尾共用。 */
  height(i) { return .12 + Math.max(0, Math.sin(this.t * 3.4 - i * .8)) * .3; }
  section(i) { const s = this.s - i * FAIR.gap, p = this.track.at(s, T); P0.set(p.x, this.height(i), p.z); E.set((this.height(i + 1) - this.height(i - 1)) * .5, this.track.yaw(s), Math.sin(this.t * 3.4 - i * .8) * .12); Q.setFromEuler(E); return M.compose(P0, Q, ONE); }
  /** 龙：头一个举龙头，后面一人一节 */
  pose(dt) {
    const n = this.men.length, g = FAIR.gap;
    for (let i = 0; i < n; i++) { const p = this.men[i], q = this.track.at(this.s - i * g - .3, T), yaw = this.track.yaw(this.s - i * g - .3); p.x = q.x; p.z = q.z; p.yaw = yaw; p.v = dt ? FAIR.v : 0; p.y = 0; }
    this.head.visible = this.pole.visible = n > 0; const m = this.body; m.count = Math.max(0, n - 1); for (let i = 1; i < n; i++) m.setMatrixAt(i - 1, this.section(i)); m.instanceMatrix.needsUpdate = true; if (!n) { this.end.visible = false; return; } this.end.matrixAutoUpdate = false; this.end.matrix.copy(n > 1 ? M : this.section(0)); this.pole.matrixAutoUpdate = false; this.pole.matrix.copy(this.section(0));
    const a = this.track.yaw(this.s), b = this.track.yaw(this.s - g), p = this.track.at(this.s - g, T), H0 = this.head; // 脖子套在第一节龙身的口上，头怎么晃怎么拐都绕着那一圈转，不脱开
    H0.rotation.set(Math.sin(this.t * 3.4) * .12 - NECK.up, a + Math.sin(this.t * 2.3) * .14, Math.sin(this.t * 4.1) * .12, 'YXZ'); H0.scale.setScalar(NECK.big); P0.set(0, NECK.y, NECK.z).multiplyScalar(NECK.big).applyQuaternion(H0.quaternion); H0.position.set(p.x + Math.sin(b) * NECK.out, 1.6 + NECK.lift + this.height(1), p.z + Math.cos(b) * NECK.out).sub(P0);
  }
  update(dt) {
    if (!this.on) { this.fx.update(dt); return; } this.t += dt; this.held = (this.held || 0) + dt; const L0 = this.list; while (this.step < L0.length && this.t >= L0[this.step][0]) this.cue(L0[this.step++][1]); if (this.again && this.t >= this.secs) { this.t -= this.secs; this.step = 0; this.round++; this.cars = {}; }
    this.s += FAIR.v * dt; this.pose(dt); this.wave(dt); for (const id in this.cars) { const c = this.cars[id], R = c.r, x0 = R.root.position.x, left = c.to - x0, v = clamp(left * FAIR.car, 0, 6.4); R.root.position.x = x0 + v * dt; R.roll?.((R.root.position.x)); R.anim(this.t, true); }
    for (const r of this.rockets) if (r.t >= 0) { r.t += dt / .62; if (r.t >= 1) { r.t = -1; this.burst(r); continue; } const e = 1 - (1 - r.t) ** 2; P0.set(r.x0 + (r.x - r.x0) * e, r.y0 + (r.y - r.y0) * e, r.z0 + (r.z - r.z0) * e); this.fx.emit('spark', P0, 1, this.tail); }
    if ((this.cheer -= dt) < 0) { this.cheer = 5.2; const { fx, audio } = this.S; P0.set(CX, 6.6, CZ + 3); fx?.emit('confetti', P0, 16, CONF); audio?.play('clap', { vol: .35 }); } this.fx.update(dt); if (this.free) this.follow(dt); else if (this.auto && this.view === 'dragon') { this.aim(); glide(this.S.cam, this.shot, dt, 2.4); }
  }
  /** 自己走：摇杆推着小人走，撞着东西就贴着滑；镜头跟人 */
  drive(mx, my, dt, tap) {
    const p = this.S.folk.find('player'); if (!p) return; const l = hyp(mx, my); if (l > .3 && !this.free) { this.free = true; p.done(); p.rest(); p.home0 = false; } if (!this.free) return; if (l > .2) { const a = VIEW.me.yaw, c = Math.cos(a), s = Math.sin(a), dx = (c * mx + s * my) / Math.max(1, l), dz = (-s * mx + c * my) / Math.max(1, l), v = 3 * dt; this.go(p, p.x + dx * v, p.z + dz * v); p.turn = null; p.yaw += wrapAngle(Math.atan2(dx, dz) - p.yaw) * (1 - Math.exp(-12 * dt)); p.v = 3 * Math.min(1, l); p.y = damp(p.y, 0, 12, dt); if (p.temp) p.rest(); }
    if (tap) { p.act('throw', .6); this.boom(0, p); P0.set(p.x, 1.6, p.z); this.S.fx?.emit('confetti', P0, 14, CONF); }
  }
  go(p, x, z) { const ok = (a, b) => a > -7.6 && a < 19 && b > -7 && b < 13.6 && this.S.folk.paths.discs.every((d) => hyp(d[0] - a, d[1] - b) > d[3] + .22); if (ok(x, z)) { p.x = x; p.z = z; } else if (ok(x, p.z)) p.x = x; else if (ok(p.x, z)) p.z = z; }
  follow(dt) { const p = this.S.folk.find('player'); if (!p) return; const k = this.me.look; k[0] = clamp(p.x, -6, 15); k[2] = clamp(p.z - .8, -5, 11); glide(this.S.cam, this.me, dt, 4); }
  /** 收：人回岗位，车、龙、烟花拿走。叫几次都行 */
  stop() {
    if (this.gone) return; this.gone = true; this.on = false; const { folk, town, audio } = this.S; town.plinth?.paw?.(null); audio?.loop?.('drums', 0); for (const p of [...this.men, ...this.fans, ...this.crowd]) if (!p.gone) { p.rest(); folk.wield(p.id); } if (this.moved) folk.settle(this.moved, true); folk.near(null); for (const id in this.rigs) this.rigs[id].dispose(); this.rigs = {}; this.bodyShade?.dispose(); this.body?.dispose(); this.root.removeFromParent(); this.fx.dispose();
  }
}
/** 龙头：放大几倍、昂起多少弧度；脖口在它自己坐标里的高和前后；套在第一节中心往前 out 米、高 lift 米的地方 */
const NECK = { big: 1.12, up: .3, y: .72, z: -.68, out: .5, lift: .18 };
const CONF = { speed: 3.4, up: 2.4, spread: 5 }, ROOM = .95; // ROOM 舞龙的道两边各让出几米

/** 花钱办的那一场：灯先暗一下再全亮，然后一轮一轮放到玩家说散场 */
export default function festival(S) {
  if (!S?.town) return null; let F = null, btn = null, end = false, tap = false, was = false; const leave = () => { end = true; };
  return {
    id: 'festival', pri: 60, secs: 1e9, live: true, items: [],
    async run(x) {
      focus.lock(true, () => {}); /* 钱已经付了：还在摆摊那一下，再按一次确定不算“跳过” */ await x.wait(0); const { folk, light, cam, audio } = x, { input } = S; S.el.dataset.home = '1'; S._size?.(); /* 从布告栏点进来的，左边那块面板刚收：镜头按整个屏幕重算，不然画面还给它让着地方 */ light.dim(.8); F = new Festival(S); for (const _ of folk.cast(S.live, { max: headcount(F.tier) })) { void _; await x.wait(0); } for (const _ of F.build()) { void _; await x.wait(0); }
      btn = h('button.btn.ghost.ff-end', { type: 'button', onclick: leave }, h('span.only-pad', key('back')), h('span.only-kbm', key('pause')), L('散场', 'Call it a Night')); S.el.append(btn); input?.setLayout?.('heist', { action: [L('礼花', 'Rocket'), 'flash'], throw: null, tool: null }); input?.el?.classList.add('stroll'); cam.to(VIEW.wide, 0); audio.play('lightson'); x.tween(1, (k) => light.dim(.8 * (1 - k))); F.start({ list: PLAN.loop, secs: FAIR.loop, loop: true }); while (!end) await x.wait(.1);
    },
    input(down) { tap = down; },
    frame(dt, x) {
      if (!F?.on) return; const I = S.input, b = I?.btn?.('action'), hit = !!b?.pressed || (tap && !was); was = tap; if (I?.device === 'pad' ? I.pad.hit(STD.B) : I?.btn?.('pause')?.pressed) end = true; if (x.t > FAIR.walk || (I && hyp(I.move.x, I.move.y) > .3)) F.drive(I?.move.x || 0, I?.move.y || 0, dt, hit && F.free); if (hit && !F.free) F.boom(); F.update(dt);
    },
    settle(x) { btn?.remove(); btn = null; delete S.el.dataset.home; S.input?.setLayout?.(null); S.input?.el?.classList.remove('stroll'); F?.stop(); F = null; x.light.dim(0); for (const _ of x.folk.cast(S.live)) void _; x.folk.settle(); x.audio?.music?.('hub', .6); S._band?.(); },
  };
}

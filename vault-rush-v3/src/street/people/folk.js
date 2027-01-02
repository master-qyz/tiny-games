// 街坊的总管：照 data/cast.js 排今晚谁在街上，给每个人找路、分近身名额、每帧推进，也给演出叫人用（走过来、一起鼓掌、说一句）。
// 用法：const folk = new Folk({ low }); scene.add(folk.group); for (const _ of folk.cast(save)) await 下一帧; 每帧 folk.update(dt)
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { CLOSET, STREET_PRINT } from '../../data/tune/neighbours.js';
import { STREET } from '../../data/tune/street.js';
import { EXITS, NODES, PHASES, SHOP_AT } from '../../data/town.js';
import { cast, onGround } from '../../data/cast.js';
import { FOLK } from '../../data/folk.js';
import { clamp, makeRng, wrapAngle } from '../../core/util.js';
import { B } from '../../art/characterKit.js';
import { seatBoots } from '../../art/neighbours.js';
import { outfit } from '../lampbook.js';
import { ACTS, I, N, pose } from './acts.js';
import { CROWN, NB, PALM, follow, solve } from './bones.js';
import { Crowd, Solo } from './doll.js';
import { dressPlayer, dressed, dressKeepers, dropNear, playerSuit, geoOf, specOf } from './looks.js';
import { Paths } from './paths.js';
import { Person } from './person.js';
import { stepY } from '../plinth.js';

const clip = new THREE.Frustum(), proj = new THREE.Matrix4(), sphere = new THREE.Sphere(), hyp = Math.hypot, V = new THREE.Vector3(), V2 = new THREE.Vector3(), A = new THREE.Vector3();
/** 总览时近身名额先给谁 */
const FIRST = ['player', 'wang', 'chen', 'mei', 'bean', 'rabbit', 'long', 'guard'], WIDE = 3;
/** 送报的路过哪些节点要停下来扔一份：离店门口最近的那几个 */
const DOORS = new Set(['w5', 'w3', 'w1', 'n2', 'n3', 'n5', 'n8']);

export class Folk {
  /** low 低画质：近身名额少几个。audio 可省（扔报纸、面馆喊号这些小声） */
  constructor({ low = false, audio = null } = {}) {
    this.near0 = low ? STREET.nearLow : STREET.near; this.low = low; this.audio = audio; this.doll = new Crowd({ near: STREET.near }); this.doll.far.castShadow = false; /* 只有近景街坊投影 */ this.group = this.doll.group; this.paths = new Paths(); this.people = []; this.by = new Map(); this.t = 0; this.odd = 0; this.want = null; this.at = { x: 4.2, z: 0 }; this.over = true; this.rota = []; this.wait = []; this.men = []; this.save = null; this.frozen = false;
  }

  // ---------------------------------------------------------------- 排班
  /**
   * 排今晚的岗。生成器：每一步最多建一个人的模型，外面一帧叫一次。live = 街上有人看着：新来的从街口走进来，换岗的走过去；不然直接站好
   * list 可以直接给名单（老照片、庙会）；both 街刚亮了一档，长椅上两个人都得在
   */
  *cast(save, { last = save.street.snap, max = null, live = false, list = null, both = false } = {}) {
    dressKeepers(save);
    this.save = save; if (dressPlayer(outfit(save))) for (const n of this.doll.near) if (n.key.startsWith('player')) n.key = ''; /* 装备换了：近身那几个名额里记着的旧样子作废，不然街上还穿着旧的 */ const tier = clamp(save.street.tier || 1, 1, 5), cap = max ?? (this.low ? PHASES[tier - 1].low : null), E = list || cast(save, last, cap, { both }), ground = onGround(save); this.paths.set(ground); this.men = E.filter((x) => !x.loop && !(x.y > 1) && Number.isFinite(x.x)).map((x) => [x.x, x.z]);
    const suits = new Map(), outfits = E.map((e) => this.keyOf(e, save, suits));
    // 先分批量各个身材，等旧班退下时就能一次排好，不会在画面上换一半。
    let start = performance.now();
    for (const key of outfits) { specOf(key); if (performance.now() - start >= STREET_PRINT.slice) { yield; start = performance.now(); } }
    const keep = new Map(this.people.filter((p) => !p.gone).map((p) => [p.id, p])), next = [], late = []; for (const [i, e] of E.entries()) {
      const key = outfits[i], old = keep.get(e.id); if (old) { keep.delete(e.id); const same = old.e.act === e.act && hyp((old.e.x ?? 0) - (e.x ?? 0), (old.e.z ?? 0) - (e.z ?? 0)) < .05; old.key = key; old.spec = specOf(key); old.assign(e); this.route(old); next.push(old); if (!live) old.put(); else if (!same) late.push([old, false]); continue; }
      const p = new Person(this, e, key, specOf(key)); this.route(p); p.put(); next.push(p); if (live) late.push([p, true]);
    }
    if (live) for (const p of keep.values()) { next.push(p); this.leave(p.id); } else for (const p of keep.values()) p.carry(null);
    const keys = next.map((p) => p.key), had = this.people; if (!had.length) this.people = next; yield* this.doll.build(keys.length > this.doll.max ? keys.slice(0, this.doll.max) : keys); for (const p of had) if (!next.includes(p)) p.slot = -1;
    this.people = next.slice(0, this.doll.max); this.by = new Map(this.people.map((p) => [p.id, p])); this.people.forEach((p, i) => { p.i = i; }); for (const n of this.doll.near) n.who = -1; for (const p of this.people) p.slot = -1; this.rotas(); for (const p of this.pickNear(this.want)) if (!geoOf(p.key, 1, true)) { yield; geoOf(p.key, 1); } this.near(this.want);
    for (const [p, fresh] of late) { if (fresh && !p.e.y) { const door = Object.values(SHOP_AT).find((s) => s.who === p.id && hyp(s.door[0] - p.x, s.door[1] - p.z) < 1.2), from = door ? [door.at[0] + (door.at[2] ? -.4 : 0), door.at[1] + (door.at[2] ? 0 : -.4)] : NODES[hyp(p.x - 16, p.z + 5) < hyp(p.x + 6, p.z - 4) ? EXITS.east : EXITS.west]; p.x = from[0]; p.z = from[1]; p.y = 0; p.home0 = false; } p.home(); }
    this.update(0); this.pose(1);
  }
  /** 外形键：店升到三级的店主换小东西，手里拿着今晚这个动作要用的 */
  keyOf(e, save, suits) {
    const music = e.act === 'tell' && e.look === 'bard' && dressed(e.look, save) && specOf(e.look).frame;
    const held = e.hold ?? ACTS[music ? 'erhu' : e.act]?.hold, [, kind, seed, extra] = e.look.split(':'), n = CLOSET[kind]?.length; let look = e.look;
    if (n && suits) {
      // 先按种子挑。有人穿过就让给先来的人，五套都用过时选离这人最远的一套。
      if (!suits.has(kind)) suits.set(kind, Array.from({ length: n }, () => []));
      const bins = suits.get(kind); let best = -1, pick = +seed % n;
      for (let j = 0; j < n; j++) {
        const i = (+seed + j) % n, gap = Math.min(...bins[i].map((p) => hyp((p.x || 0) - (e.x || 0), (p.z || 0) - (e.z || 0))));
        if (gap > best) { pick = i; best = gap; } if (!bins[i].length) break;
      }
      bins[pick].push(e); if (pick !== +seed % n) look += (extra ? ':' : '::') + pick;
    }
    return look + (dressed(e.look, save) ? '+3' : '') + (held ? '#' + held : ''); }
  /** 给走来走去的人找好一圈路：靠右走，绕开站着的人 */
  route(p) { const e = p.e; if (!e.loop) return; const loop = this.paths.loop(e.loop, this.men, e.back); loop.ids = e.back ? [...e.loop].reverse() : e.loop; p.follow(loop, e.at ?? .1); }

  // ---------------------------------------------------------------- 走路的规矩
  /** 脚下的地有多高 */
  floor(x, z) { return stepY(x, z); }
  /** 前面同方向有人挨得太近就慢一点 */
  pace(p) { let k = 1; const sx = Math.sin(p.yaw), cz = Math.cos(p.yaw); for (let i = 0; i < this.people.length; i++) { const q = this.people[i]; if (q === p || q.y > .5 || q.gone) continue; const dx = q.x - p.x, dz = q.z - p.z, d = dx * dx + dz * dz; if (d > .72 || dx * sx + dz * cz < .1) continue; if (Math.abs(wrapAngle(q.yaw - p.yaw)) < 1 && q.sp > .1) k = Math.min(k, .55); } return k; }
  /** 走到圈上第 n 个节点停不停、停下来干什么 */
  pause(p, n) {
    const e = p.e, ids = p.loop.ids, m = ids.length, id = ids[n < m ? n : 2 * m - 2 - n] ?? ids[0]; p.stopYaw = null; p.stopAct = e.stop || 'look'; if (e.act === 'sweep' || e.act === 'plank') return false;
    if (e.act === 'paperboy') { const shop = DOORS.has(id) && n < m && Object.values(SHOP_AT).reduce((a, s) => (hyp(s.door[0] - p.x, s.door[1] - p.z) < hyp(a.door[0] - p.x, a.door[1] - p.z) ? s : a)); if (!shop) return false; p.stopYaw = Math.atan2(shop.door[0] - p.x, shop.door[1] - p.z); this.audio?.play?.('paperflip', { vol: .3 }); return true; }
    const q = (n * 7 + p.seed * 3 + Math.floor(this.t / 20)) % 5; if (q > 1) return false; if (p.stopAct === 'wave') { const v = this.by.get('player'); if (v) p.stopYaw = Math.atan2(v.x - p.x, v.z - p.z); } return true;
  }
  /** 轮流换位子的两拨：骑老虎的三个小孩、面馆门口排队的四个 */
  rotas() {
    this.rota = []; const T = this.people.filter((p) => p.e.group === 'tiger'), Q = this.people.filter((p) => p.e.group === 'queue'); if (T.length > 1) this.rota.push({ every: 16, left: 12, list: T, posts: T.map((p) => p.e) }); if (Q.length > 1) this.rota.push({ every: 9, left: 7, list: Q, posts: Q.map((p) => p.e), door: SHOP_AT.noodle.door });
  }
  turnRota(r) {
    if (r.list.some((p) => p.go || p.temp || !p.home0)) return; const first = r.list.shift(); r.list.push(first); r.list.forEach((p, i) => { const e = p.e = { ...r.posts[i], id: p.id, who: p.e.who, look: p.e.look }; p.name = e.act; if (p !== first) setGo(p, i * .25); });
    function setGo(p, wait) { p.act('idle', wait + .01).then(() => p.home(1.1)); }
    if (r.door) { first.walk(r.door, { speed: 1.1 }).then((ok) => { if (!ok) return; first.hush = 3.2; }); } else first.home(1.3); // 头一个进店吃完再出来排到队尾
  }

  // ---------------------------------------------------------------- 近身名额
  /** 指定谁用细模型（演出点名）；null = 自动。只在镜头开始推近、演出开始时叫，平时不换 */
  near(ids = null) {
    this.want = ids; const list = this.pickNear(ids), left = new Set(list); this.wait = []; this.doll.near.forEach((n, s) => { const p = this.people[n.who]; if (p && left.has(p) && s < this.near0) return; if (p) p.slot = -1; this.doll.take(s, -1); });
    for (const p of list) if (p.slot < 0) { if (geoOf(p.key, 1, true)) this.promote(p); else this.wait.push(p); } this.doll.pack(this.people); return list.map((p) => p.id); // 没建过细模型的排队，一帧换一个，不卡
  }
  /** 照顺序排：正在说话的 → 演出点名的 → 近处有名字的 → 近处公用的 */
  pickNear(ids) { const score = (p) => (p.gone || p.spec.ghost ? 1e9 : p.talkT > 0 ? -1e4 : ids?.includes(p.id) ? -1e3 + ids.indexOf(p.id) : this.over && FIRST.includes(p.id) ? FIRST.indexOf(p.id) - 100 : hyp(p.x - this.at.x, p.z - this.at.z) + (p.named ? 0 : 4)); return this.people.map((p) => [score(p), p]).filter((q) => q[0] < 1e8).sort((a, b) => a[0] - b[0]).slice(0, this.over && !ids ? Math.min(WIDE, this.near0) : this.near0).map((q) => q[1]); } // 总览里人只有几十个像素高，细模型看不出来，少换几个省面数
  promote(p) { const s = this.doll.near.findIndex((n, i) => n.who < 0 && i < this.near0); if (s < 0 || p.gone || p.slot >= 0) return; p.slot = s; this.doll.take(s, p.i, p.held === undefined ? p.key : this.wieldKey(p, p.held)); this.doll.hide(p.i); this.doll.pack(this.people); }
  /** 镜头对着哪：overview = 总览那一档（名额先给认得的人） */
  focus(x, z, overview = false) { this.at.x = x; this.at.z = z; this.over = overview; this.near(null); }
  /** 演出要换手里的东西：提前把要用的模型建好，免得换的那一下卡 */
  warm(id, held) { const p = this.by.get(id); if (p) geoOf(this.wieldKey(p, held), 1); }
  wieldKey(p, held) { return p.key.split('#')[0] + (held ? '#' + held : ''); }
  /** 换手里的东西（只有近身的人看得见换）；不写 held 换回原样 */
  wield(id, held) { const p = this.by.get(id); if (p && id === 'player' && this.doll.suit !== playerSuit()) this.rebuild(); if (p) p.held = held; /* 近身名额换来换去，手里拿什么不能跟着变回去 */ if (p?.slot >= 0) this.doll.take(p.slot, p.i, held === undefined ? p.key : this.wieldKey(p, held)); return p; }

  // ---------------------------------------------------------------- 给演出和点人用
  find(id) { return this.by.get(id) || null; }
  /** 这个人叫什么 */
  nameOf(p) { const f = FOLK[p.e.who] || FOLK.any; return L(...f.name); }
  /** 说话的是谁的哪句，气泡由 talk.js 画：这里管嘴和眼神。secs 说多久 */
  speak(id, secs, eye = null) { const p = this.by.get(id); if (!p) return null; p.speak(secs); if (eye) { p.look(eye); p.eyeLeft = secs; } const w = p.e.with && this.by.get(p.e.with); if (w) { w.look({ x: p.x, z: p.z }); w.eyeLeft = secs * .8; if (this.close(p, w)) { p.look({ x: w.x, z: w.z }); p.eyeLeft = secs; for (const [a, b] of [[p, w], [w, p]]) a.shy = { x: a.x + (a.x - b.x) * 9, z: a.z + 2.5 }; } } return p; }
  /** 陈伯和梅姨坐近了以后（第三档起）：说完话两个人都把头转开 */
  close(p, w) { return (this.save?.street.tier || 1) >= 3 && [p.id, w.id].sort().join() === 'chen,mei' && Math.abs(p.x - w.x) < 1.4; }
  /** 老秦当了门卫以后见你就敬礼：走近一次敬一次，点他、回到街上也敬。还在面馆瞪你的时候不敬 */
  salute(secs = 1.5) { const p = this.by.get('guard'); if (!p || p.gone || p.e.act !== 'guard') return false; const v = this.by.get('player'); if (v) { p.look({ x: v.x, z: v.z }); p.eyeLeft = secs; } p.act('salute', secs); return true; }
  /** 叫一片人一起做个动作：act 动作名，where [x, z] 附近 radius 米（不写 = 全街），secs 几秒 */
  crowd(act, { where = null, radius = 7, secs = 2, but = [], face = true } = {}) { let n = 0; for (const p of this.people) { if (p.gone || p.spec.ghost || but.includes(p.id) || p.go || p.e.y > 5 || (where && hyp(p.x - where[0], p.z - where[1]) > radius)) continue; n++; const wait = (p.seed * 13 % 10) * .03; if (p.e.seat && act !== 'ears') { p.look(where ? { x: where[0], z: where[1] } : null); p.eyeLeft = secs; if (!['clap', 'cheer', 'ears'].includes(act)) continue; } p.act(act, secs + wait); p.at = -wait; if (where && face && !p.e.seat) { p.look({ x: where[0], z: where[1] }); p.eyeLeft = secs; } } return n; }
  /** 叫这几个人走到 to（节点名或 [x, z]），人多就围着站开；还没在街上的从东头街口走进来 → 到齐了才算完 */
  bring(ids, to, { speed = 1.9, face = null, ring = .7, act = null } = {}) {
    const c = typeof to === 'string' ? NODES[to] : to; return Promise.all(ids.map((id, i) => { const p = this.by.get(id) || this.enter(id); if (!p) return false; const a = (i / ids.length) * Math.PI * 2, r = ids.length > 1 ? ring : 0, q = [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r]; return p.walk(q, { speed, act, yaw: face ? Math.atan2(face[0] - q[0], face[1] - q[1]) : null }); }));
  }
  /** 街上本来没有的人走进来（默认从东头街口）。e 是他的岗位（data/cast.js 那一条），不给就站在 at。名额满了还 null */
  enter(id, { e = null, look = e?.look || id, at = NODES[EXITS.east], act = 'idle', hold = null, yaw = -Math.PI / 2 } = {}) {
    if (this.by.has(id)) return this.by.get(id); if (this.people.length >= this.doll.max) return null; e ||= { id, who: FOLK[id] ? id : 'any', look, act, x: at[0], z: at[1], yaw, free: true, hold }; const key = this.keyOf(e, this.save), p = new Person(this, e, key, specOf(key)); this.route(p); p.put(); p.i = this.people.length; this.people.push(p); this.by.set(id, p); this.rebuild(); return p;
  }
  /** 有人来了、换了样子：远处那张大网格重拼（一次做完，十几毫秒） */
  rebuild() { for (const _ of this.doll.build(this.people.map((q) => q.key))) void _; for (const p of this.people) if (p.gone) this.doll.hide(p.i); this.doll.pack(this.people); }
  /** 直接放到一处，朝哪边；演出里站位用。手头的事都放下 */
  place(p, x, z, yaw = p.yaw) { p.done(); p.rest(); p.home0 = false; p.turn = null; p.x = x; p.z = z; p.y = this.floor(x, z); p.yaw = yaw; p.v = p.sp = 0; p.s = 1; p.hush = 0; return p; }
  /** 躲起来（进了车、进了屋）secs 秒以后从现在这儿走回岗位；Infinity = 一直不见，直到 settle */
  duck(id, secs = Infinity) { const p = this.by.get(id); if (p) p.hush = secs; return p; }
  /** 走出去，到街口就没了 */
  leave(id, to = null) { const p = this.by.get(id); if (!p) return Promise.resolve(); p.rest(); const E = Object.values(EXITS).map((k) => NODES[k]), b = to || E.reduce((a, q) => (hyp(q[0] - p.x, q[1] - p.z) < hyp(a[0] - p.x, a[1] - p.z) ? q : a)); return p.walk(b, { speed: 1.8 }).then((ok) => { if (ok) this.vanish(p); }); }
  vanish(p) { p.gone = true; p.carry(null); if (p.slot >= 0) { this.doll.take(p.slot, -1); p.slot = -1; } this.doll.hide(p.i); this.doll.pack(this.people); this.by.delete(p.id); }
  /** 演出收尾：这几个人（不写 = 全街）手里的东西、临时动作全清掉，马上回到岗位上；soft = 自己走回去 */
  settle(ids = null, soft = false) { for (const p of ids ? ids.map((id) => this.by.get(id)).filter(Boolean) : this.people) { if (p.gone) continue; p.carry(null); p.look(null); this.wield(p.id); if (soft && p.s > .5 && !(p.hush > 0)) { if (!p.home0 || p.temp) p.home(); } else { p.talkT = 0; p.hush = 0; p.s = 1; p.put(); } } }

  // ---------------------------------------------------------------- 点人、气泡
  /** 这个人头顶在哪 */
  head(p, out = V) { return out.set(p.x, p.y + p.tall, p.z); }
  /** 射线点人，接到 town.extra 上：{ type: 'folk', id, d }，没点着 null。远的时候身子放粗一点，手指才点得中 */
  hit(ray) { let best = null; const o = ray.origin; for (const p of this.people) { if (p.gone || p.s < .5) continue; const far = hyp(p.x - o.x, p.y + .8 - o.y, p.z - o.z), r = Math.max(.34 * p.spec.scale, far * .0075); A.set(p.x, p.y + .1, p.z); V.set(p.x, p.y + p.tall, p.z); const q = Math.sqrt(ray.distanceSqToSegment(A, V, V2)); if (q > r) continue; const s = V2.distanceTo(o) + q * 2 - (p.named ? .3 : 0) - .4; if (!best || s < best.d) best = { type: 'folk', id: p.id, d: s }; } return best; }
  /** 给手柄的焦点：街上每个有名字的人 [{ id, name, x, y, z }]，y 是头顶 */
  nodes() { return this.people.filter((p) => !p.gone && p.named).map((p) => ({ id: p.id, name: this.nameOf(p), x: p.x, y: p.y + p.tall, z: p.z })); }

  // ---------------------------------------------------------------- 每帧
  update(dt, camera = null) {
    dt = Math.min(dt, .1); this.t += dt; if (this.wait?.length) this.promote(this.wait.shift()); if (this.frozen) return; const hero = this.by.get('player');
    for (const r of this.rota) { r.left -= dt; if (r.left <= 0) { r.left = r.every; this.turnRota(r); } }
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i]; if (p.gone) continue; if (p.hush > 0) { p.hush -= dt; p.s = Math.max(.01, p.s - dt * 5); if (p.hush <= 0) { p.hush = 0; p.home(1.2); } } else if (p.s < 1) p.s = Math.min(1, p.s + dt * 5);
      if (p.eyeLeft > 0 && (p.eyeLeft -= dt) <= 0) { p.look(p.shy); p.eyeLeft = p.shy ? 2.2 : 0; p.shy = null; } if (hero && p.id === 'guard' && !p.eyeLeft) { if (p.e.act === 'glare') p.eyeT = hero; else if (p.e.act === 'guard') { const d = hyp(hero.x - p.x, hero.z - p.z); p.eyeT = d < 12 ? hero : null; if (d < STREET.salute && !p.hi) this.salute(); p.hi = d < STREET.salute + (p.hi ? 1.5 : 0); } }
      p.step(dt);
    }
    this.pose(dt, camera);
  }
  /** 摆姿势、写骨头。近身的每帧，远处的隔一帧一半 */
  pose(dt, camera = null) {
    const C = this.doll; this.odd = (this.odd + 1) & 3; if (camera?.isCamera) clip.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i]; if (p.gone || p.i < 0) continue; const near = p.slot >= 0; if (p.spec.ghost) continue;
      let step = dt; if (!near && !p.item) {
        if (dt < .5 && ((p.i ^ this.odd) & 1)) continue; step *= 2;
        // 镜头外再隔一轮。走路、计时一直推进，手里托着东西的仍逐帧跟手。
        if (camera?.isCamera && dt < .5) { sphere.center.set(p.x, p.y + p.tall / 2, p.z); sphere.radius = p.tall + p.spec.scale; if (!clip.intersectsSphere(sphere)) { if ((p.i ^ this.odd) & 2) continue; step *= 2; } }
      }
      p.form(step); const rig = near ? C.near[p.slot].rig : C.rig, out = rig.boneMatrices, off = near ? 0 : p.i * NB * 16; rig.dirty = true; solve(p.cur, p.g, p.pos, p.spec, out, off); if (near) C.sphere(p.slot, p.x, p.y, p.z);
      if (p.id === 'smith' && p.e.act === 'weigh' && p.home0) seatBoots(out, off, p.cur[I.sit], p.e.seat ? 0 : p.y, p.spec.frame);
      if (p.item) { const q = p.item, l = q.l ||= PALM.L(p.spec), r = q.r ||= PALM.R(p.spec); follow(out, off, B.handL, l[0], l[1], l[2], V); follow(out, off, B.handR, r[0], r[1], r[2], V2); V.add(V2).multiplyScalar(.5); q.obj.position.set(V.x + Math.sin(p.yaw) * q.out, V.y + q.up, V.z + Math.cos(p.yaw) * q.out); q.obj.rotation.y = p.yaw; }
    }
    this.posed?.(); // 贴在人身上的东西（额头的章、头套）等骨头摆好再跟，不然人一转身它慢一帧飘在外面
  }
  /** 单独造一个人，街以外也能用（第三晚店主开门、银行门口接应的）：{ root, mesh, height, animate(dt, st), head(v), dispose() }
   * st = { speed 米/秒, act 动作名, look 往哪边扭头（弧度）, talk 嘴张多大, hold 不在这里换 }。root 随便摆、随便转 */
  static make(id, { hold = null, up = 0 } = {}) {
    const key = id + (up ? '+3' : '') + (hold ? '#' + hold : ''), spec = specOf(key), s = new Solo(key), cur = new Float32Array(N), T = new Float32Array(N), g = { ph: 0, sp: 0, t: makeRng(id.charCodeAt(0) + key.length)() * 9, blink: 2, talk: 0 }, at = { x: 0, y: 0, z: 0, yaw: 0, s: 1 }; let now = '', since = 0, eye = 0; pose('idle', 0, cur);
    const animate = (dt, st = {}) => { dt = Math.min(dt, .1); const act = st.act || (st.speed > .1 ? 'walk' : 'idle'); if (act !== now) { now = act; since = 0; } since += dt; g.t += dt; g.sp += ((st.speed || 0) / spec.scale - g.sp) * (1 - Math.exp(-12 * dt)); g.ph += dt * (g.sp < .05 ? 0 : Math.PI * 2 * g.sp / (.85 + g.sp * .2)); g.blink -= dt; if (g.blink < -.12) g.blink = 1.6 + (g.t * 7.3) % 3.4; g.talk = st.talk || 0; const a = pose(act, ACTS[act]?.once ? since : g.t, T, spec.frame); eye += ((st.look || 0) - eye) * (1 - Math.exp(-8 * dt)); T[10] += eye; const k = 1 - Math.exp(-(a.rate || 9) * dt); for (let i = 0; i < N; i++) cur[i] += (T[i] - cur[i]) * k; s.rig.dirty = true; solve(cur, g, at, spec, s.rig.boneMatrices, 0); };
    const top = spec.frame?.top, crown = top ? [0, top, 0] : CROWN;
    animate(.001); return { root: s.root, mesh: s.mesh, height: spec.scale * (top || 1.72), animate, head: (v) => s.root.localToWorld(follow(s.rig.boneMatrices, 0, B.head, ...crown, v)), dispose: () => s.dispose() };
  }
  dispose() { for (const p of this.people) p.carry(null); this.people = []; this.by.clear(); this.doll.dispose(); dropNear(); }
}
/** 哪家店的店主是谁（演出用） */
export const keeper = (shop) => SHOP_AT[shop]?.who || null;

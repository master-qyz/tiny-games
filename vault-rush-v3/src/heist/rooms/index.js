// 探图：没进过的房间盖着蓝图翻板，人走到门口就翻开，家具和货从地上长出来。没有房间的图上什么都不做。
// 分工：谁在哪间、哪扇门通哪间由 S.areas（areas.js）算；翻板 lids.js（图案 paint.js）；门口的提示 hints.js；门板、锁、钻机、钥匙 doors.js；踢门 kick.js；值班的 nap.js。这里管什么时候翻、翻开以后把东西一件件叫出来。
// 会翻开的四种情形：走近没锁的门 walk；人、伙计、扔出去的货进了屋 in；断路时侧窗通着的和脚印要穿过的 bell；别的插件叫的（how 随它写）。保安进出不翻，只在盖板上留脚印。
import * as THREE from 'three';
import { ROOM } from '../../data/tune/rooms.js';
import { roomIcons } from '../../game/deal.js';
import { clamp, easeOutBack } from '../../core/util.js';
import { MAPS } from '../../data/maps/index.js';
import { L } from '../../i18n.js';
import { Lids, heights, waits } from './lids.js';
import { wordsOf } from './paint.js';
import { Doors } from './doors.js';
import { Hints } from './hints.js';
import { Kick } from './kick.js';
import { Nap } from './nap.js';

const POP = ROOM.pop, OUTDOORS = new Set(['door', 'gate', 'bar', 'catdoor', 'leave', 'kick']); // OUTDOORS：站在屋外也该看得见的目标
const QUIET = new Set(['sleep', 'nap', 'gone', 'stretch']); // 不走动的保安，不留脚印
/** 柜门由好几个小网格组成，合批时逐个看可见性，所以逐个关 */
const show = (b, on) => b.door.mesh.traverse((o) => { o.visible = on; });

export default class Rooms {
  static order = 200;
  static words = ['?', ...new Set(Object.values(MAPS).flatMap((m) => wordsOf(m.rooms)))];
  constructor(S) {
    this.S = S; this.A = S.areas; this.list = this.A.rooms.filter((r) => r.lid); this.anim = []; this.lids = null; this.byId = Object.fromEntries(this.A.rooms.map((r) => [r.id, r]));
    this.names = Object.fromEntries(this.A.rooms.map((r) => [r.id, L(...r.name)])); this.doors = new Doors(S, this); this.kick = new Kick(S, this.doors); this.nap = new Nap(S); this.hints = null; const room = (d) => this.byId[d?.room?.id ?? d?.room ?? d], me = this;
    S.mods.provide('rooms', {
      names: this.names, get list() { return me.A.rooms; }, get opened() { return me.A.rooms.filter((r) => me._open(r)).map((r) => r.id); }, get hasKey() { return me.doors.hasKey; }, get key() { return me.doors.key; }, get drilling() { return me.doors.jobs.map((j) => j.r.id); }, get kick() { return me.kick.cand?.id ?? null; },
      at: (x, z) => this.A.at(x, z)?.id ?? null, isOpen: (id) => !this.byId[id] || this._open(this.byId[id]),
      door: (x, z, r) => this.door(x, z, r), reveal: (id, how) => this.reveal(room(id), how), open: (id, how) => { this.unlock(room(id), how); return this.reveal(room(id), how); }, unlock: (id, how) => this.unlock(room(id), how),
      peek: (d) => this.peek(room(d)), mark: (id, kind) => { const r = room(id); if (r && !this._open(r)) this.lids?.mark(r, [kind]); }, crack: (id) => this.crack(id),
    });
    S.bus.on('cut', (e) => this._bell(e)); S.bus.on('took', (it) => { if (it.type === 'trophy') this.doors.loosen(); });
  }
  _open(r) { return !r.hid || r.go; }

  // ---------------------------------------------------------------- 进场
  build() {
    const S = this.S; if (!this.A.on) return;
    for (const b of S.level.boxes) { const r = this.A.under(b.x, b.z); if (!r) continue; r.boxes.push(b); show(b, false); S.level.doorBatch.refresh(b.door.mesh); }
    for (const r of this.list) { // traps：机关房的激光柱是 hazards.js 摆的，跟着家具一起长
      r.traps = S.haz.lasers.filter((l) => l.room === r.id).map((l) => l.grp); r.tall = heights(r); for (const g of r.traps) g.scale.y = 0.01; if (!r.hid) continue;
      S.light.lift(r.id, 0); for (const o of [r.grp, ...r.objs]) { if (!o.isMesh) S.warm.push(o); o.traverse((m) => { if (m.isMesh) S.warm.push(m); }); } // 盖着的家具在黑幕里先画一遍：头一回画要把顶点传进显存，别等到翻开那一帧才传
    }
    this.lids = new Lids(S, this.list); this.doors.build(); this.kick.build(); this.nap.build(); this.hints = new Hints(S, this.doors, this.lids);
    if (new URLSearchParams(location.search).get('lids') === '0') for (const r of this.list) { Object.assign(r, { go: true, t: 99, from: r.doors[0], lo: 0 }); while (!this._pop(r)); } // ?lids=0：看图用，进门就全翻开了
  }
  /** 插件都搭好了，锁着的门这时候才变成实心。只有盖着的屋里才有的货，一样拿一件缩成看不见的小点，在黑幕里先画一遍，不然翻开那一秒半里头一回画到会顿一下 */
  hud() {
    if (!this.lids) return; this.doors.arm(); const S = this.S, P = S.player.pos, seen = new Set(), dot = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4), g = new THREE.Group(); g.name = 'rooms:dots'; g.position.set(P.x, 0.5, P.z);
    for (const r of this.list) if (r.hid) for (const h of r.h) for (const { im } of h.pool?.parts || []) if (!seen.has(im)) {
      seen.add(im); const m = new THREE.InstancedMesh(im.geometry, im.material, 1); m.setMatrixAt(0, dot); if (im.instanceColor) m.setColorAt(0, new THREE.Color('#ffffff')); m.castShadow = im.userData.cast ?? im.castShadow; m.receiveShadow = im.receiveShadow; m.visible = false; g.add(m); S.warm.push(m);
    }
    S.scene.add(g); S.rf.hide.push(g); for (const q of S.guards.list) { S.warm.push(q.ch.root); q.ch.root.traverse((m) => { if (m.isMesh) S.warm.push(m); }); } // 保安也一样：说不准翻开时谁正好在屋里
  }
  /** 盖着的屋里有什么，门外不许提示 */
  prompt(t) { if (t.rd && !OUTDOORS.has(t.kind) && this.A.under(t.x, t.z)) t.rd = 0; }
  prefer(best) { return this.lids ? this.kick.prefer(best) : best; }
  took(it, _by, src) { this.nap.took(it, src); }
  landed(l) { this._in(l.x, l.z); }
  flying(l) { if (this.lids) this.doors.brush(l.x, l.z, 0.9); }
  alarm() { if (!this.lids) return; this.doors.bell(); this.hints.bell(); this.nap.bell(); }
  drive(g, dt, d) { return this.lids ? this.nap.drive(g) || this.kick.drive(g, dt, d) : null; }
  /** 盖板底下的巡逻看不见外面，手电的光也不许从盖板下露出来 */
  vision(r, who) { return who?.ch && this.A.under(who.x, who.z) ? 0 : r; }

  // ---------------------------------------------------------------- 什么时候翻开
  /** r 米内最近的一扇还没翻开的门 | null */
  door(x, z, r = 2) {
    let b = null, bd = r; for (const q of this.list) if (!this._open(q)) for (const d of q.doors) { const l = Math.hypot(x - clamp(x, d.x0, d.x1), z - clamp(z, d.z0, d.z1)); if (l < bd) { bd = l; b = d; } } return b;
  }
  /** 开一间的锁：它的门一起开，盖板照旧，走近才翻。真 = 这一下开的 */
  unlock(r, how = 'key') { return this.lids ? this.doors.unlock(r, how) : false; }
  /** 听一听、翻一翻这间屋里有什么：画在盖板上，也还给叫的人 */
  peek(r) { const q = this.S.run.hand?.rooms.find((h) => h.id === r?.id); if (!q) return null; const v = roomIcons(q); if (r && !this._open(r)) this.lids?.mark(r, v.empty ? ['empty'] : [...v.icons, v.who].filter(Boolean)); return v; }
  /** 裂缝墙炸开了（墙、寻路是炸药自己收拾的）：通着的那间从墙洞往里翻。门上的锁照旧 */
  crack(id) { const c = this.S.level.cracks?.[id], r = this.byId[c?.room]; return r ? this.reveal(r, 'blast', c.x, c.z) : false; }
  /** 走近没锁的门：门开了，还盖着的翻开 */
  _near(x, z) { for (const D of this.doors.list) { const st = D.d.state; if (st === 'locked' || st === 'held' || (st !== 'closed' && D.rooms.every((r) => this._open(r))) || !this.doors.near(D, x, z)) continue; const { cx, cz } = this.doors; this.doors.open(D); for (const r of D.rooms) this.reveal(r, 'walk', cx, cz); } }
  _in(x, z, how = 'in') { const r = this.A.under(x, z); if (r) this.reveal(r, how, x, z); }
  /** 断路了：侧窗通着的、脚印要穿过的都翻开，人不用猜着跑 */
  _bell({ window: id }) {
    const w = this.S.level.map.windows.find((q) => q.id === id); if (w?.room) this.reveal(this.byId[w.room], 'bell'); const path = this.S.api.chase?.route || [];
    for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5); for (let k = 0; k <= n; k++) this._in(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 'bell'); }
  }
  /** 翻开一间。从 (x, z) 那一点往里翻，不写就从离人最近的门。返回真 = 这一下翻开的 */
  reveal(r, how = 'walk', x, z) {
    if (!r?.lid || this._open(r)) return false; const S = this.S, P = S.player.pos, R = S.run.rooms;
    if (x === undefined) { const d = r.doors.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; x = d?.x ?? (r.x0 + r.x1) / 2; z = d?.z ?? (r.z0 + r.z1) / 2; }
    r.go = true; r.t = 0; r.from = { x, z }; r.lo = 0; this.anim.push(r); R.opened++; R.by[how] = (R.by[how] || 0) + 1; S.audio.play('whoosh', { vol: 0.7 }); S.bus.emit('room:open', { id: r.id, how }); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S; if (!this.lids) return;
    if (S.phase === 'play') {
      const P = S.player.pos; this._near(P.x, P.z); this._in(P.x, P.z); for (const w of S.crew.list) if (!w.in) this._in(w.x, w.z); this.nap.update(dt); this.kick.update(dt);
    }
    this.doors.update(dt); this._guards(); this.hints.update(dt);
    for (let i = this.anim.length - 1; i >= 0; i--) { const r = this.anim[i]; r.t += dt; if (this._pop(r)) this.anim.splice(i, 1); }
    this.lids.update(S.light.al, 0.35 + 0.65 * S.light.dimK, !this.anim.length && this.list.every((r) => !r.hid));
  }
  /** 盖着的屋里的保安不画，只在盖板上印脚印 */
  _guards() {
    const S = this.S; for (const g of S.guards.list) {
      const q = this.A.at(g.x, g.z), r = q?.hid ? q : null, on = !r && !(q?.lid && q.t < POP.end && q.t < Math.hypot(g.x - q.from.x, g.z - q.from.z) / ROOM.lid.speed + ROOM.lid.flip * 0.6); // 盖板翻到他头上了才露面
      if (g.ch.root.visible !== on) g.ch.root.visible = on; if (!r || QUIET.has(g.state)) { g.px = g.x; g.pz = g.z; continue; }
      const d = Math.hypot(g.x - (g.px ?? g.x), g.z - (g.pz ?? g.z)); if (g.px === undefined || d >= ROOM.steps.every) { if (d < 3 && d > 0) this.lids.steps(g.x, g.z, Math.atan2(g.x - g.px, g.z - g.pz), (g.foot = !g.foot)); g.px = g.x; g.pz = g.z; }
    }
  }
  /** 盖板翻走、东西像立体书一样弹起来。真 = 全部归位 */
  _pop(r) {
    const S = this.S, t = r.t, lag = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / ROOM.lid.speed, end = t > POP.end + lag * 0.5, k = clamp((t - POP.grp - lag * 0.35) / POP.each, 0, 1);
    this.lids.flip(r, r.from.x, r.from.z, t);
    if (r.hid) { if (t < POP.grp) return false; this._show(r); }
    while (r.wait[0] && t >= r.wait[0][0]) r.wait.shift(); const e = (r.e = end ? 1 : clamp(k ? easeOutBack(k) : 0, 0.01, Math.min(r.wait[0]?.[1] ?? 1.2, r.e + (t - r.tp) * POP.rise))); r.tp = t; // 前头还压着盖板的高家具，先别高过盖板
    r.grp.scale.y = e; for (const o of r.pop) if (o.mesh.parent === o.par) o.mesh.scale.y = o.sy * e;
    for (const b of r.boxes) { const u = end ? 1 : clamp((t - POP.item - b.at) / POP.each, 0, 1); b.top.scale.y = Math.max(0.01, u && easeOutBack(u)); S.level.doorBatch.refresh(b.door.mesh); } // 保管箱墙一人多高，各等各的盖板翻走
    let n = 0; for (let i = r.lo; i < r.items.length && n < POP.perFrame; i++) { // 货按离门远近一件件长；一帧最多动这么多件，长好的从头划掉
      const q = r.items[i], u = end ? 1 : clamp((t - POP.item - q.at) / POP.each, 0, 1), ok = u >= 1 && (end || e >= 1); if (!end && u <= 0) break; if (i === r.lo && ok) r.lo++;
      if (q.done || q.h.dead || q.h.fa !== q.p) { q.done = true; continue; } if (u >= 1 && !ok && q.e === e) continue; q.e = e; // 已经被人拿走、挪开的不管。架子弹过头那一下货不跟着高，不然就停在半空了
      const p = q.p, s = u >= 1 ? 1 : Math.max(0.001, easeOutBack(u)); S.items.place(q.h, p[0], p[1] * Math.min(1, e), p[2], p[3], p[4], p[5], p[6] * s, p[7] * s); if (ok) q.done = true; else q.h.fa = p; n++;
    }
    S.light.lift(r.id, clamp((t - 0.3) / 0.9, 0, 1)); if (!end || r.lo < r.items.length) return false; r.items = r.pop = r.boxes = []; r.h.length = 0; return true;
  }
  /** 盖板离地了：屋里的东西从这一刻起算露面 */
  _show(r) {
    const S = this.S, F = r.from; r.hid = false; r.grp.visible = true; r.pop = r.objs.map((mesh) => { mesh.visible = true; return { mesh, par: mesh.parent, sy: mesh.scale.y }; }); for (const mesh of r.traps) r.pop.push({ mesh, par: mesh.parent, sy: 1 });
    const at = (x, z) => (Math.hypot(x - F.x, z - F.z) / ROOM.lid.speed) * 0.8; r.wait = waits(r); r.e = 0.01; r.tp = r.t; for (const b of r.boxes) { show(b, true); let o = b.door.mesh.userData.par; while (o.parent) o = o.parent; b.top = o; b.at = at(b.x, b.z); }
    r.items = r.h.filter((h) => !h.dead && h.fa).map((h) => { h.room = null; return { h, p: h.fa, at: at(h.fa[0], h.fa[2]), done: false }; }).sort((a, b) => a.at - b.at);
  }
  dispose() { this.lids?.dispose(); }
}

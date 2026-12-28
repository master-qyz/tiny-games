// 探图：没进过的房间盖着蓝图翻板，人走到门口就翻开，家具和货从地上长出来。没有房间的图上什么都不做。
// 谁在哪间、哪扇门通哪间由 S.areas（areas.js）算；翻板的样子在 lids.js；这里管什么时候翻、翻开以后把东西一件件叫出来。
// 会翻开的四种情形：走近门口 walk；人、保安、伙计、扔出去的货进了屋 in；断路时侧窗通着的和脚印要穿过的 bell；别的插件叫的（how 随它写）。
import { ROOM } from '../../data/tune/rooms.js';
import { roomIcons } from '../../game/deal.js';
import { clamp, easeOutBack } from '../../core/util.js';
import { MAPS } from '../../data/maps/index.js';
import { L } from '../../i18n.js';
import { Lids, wordsOf } from './lids.js';

const POP = ROOM.pop, OUTDOORS = new Set(['door', 'gate', 'bar', 'catdoor', 'leave']); // OUTDOORS：站在屋外也该看得见的目标
/** 柜门由好几个小网格组成，合批时逐个看可见性，所以逐个关 */
const show = (b, on) => b.door.mesh.traverse((o) => { o.visible = on; });

export default class Rooms {
  static order = 200;
  static words = ['?', ...new Set(Object.values(MAPS).flatMap((m) => wordsOf(m.rooms)))];
  constructor(S) {
    this.S = S; this.A = S.areas; this.list = this.A.rooms.filter((r) => r.lid); this.anim = []; this.lids = null; this.byId = Object.fromEntries(this.A.rooms.map((r) => [r.id, r]));
    const names = Object.fromEntries(this.A.rooms.map((r) => [r.id, L(...r.name)])), room = (d) => this.byId[d?.room?.id ?? d?.room ?? d], me = this;
    S.mods.provide('rooms', {
      names, get list() { return me.A.rooms; }, get opened() { return me.A.rooms.filter((r) => me._open(r)).map((r) => r.id); },
      at: (x, z) => this.A.at(x, z)?.id ?? null, isOpen: (id) => !this.byId[id] || this._open(this.byId[id]),
      door: (x, z, r) => this.door(x, z, r), reveal: (id, how) => this.reveal(room(id), how), open: (id, how) => { this.unlock(room(id)); return this.reveal(room(id), how); }, unlock: (id, how) => this.unlock(room(id), how),
      peek: (d) => { const q = S.run.hand?.rooms.find((h) => h.id === room(d)?.id); return q ? roomIcons(q) : null; },
    });
    S.bus.on('cut', (e) => this._bell(e));
  }
  _open(r) { return !r.hid || r.go; }

  // ---------------------------------------------------------------- 进场
  build() {
    const S = this.S; if (!this.A.on) return; for (const r of this.A.rooms) for (const d of r.doors) if (d.state === 'locked') d.state = 'closed'; // 锁和钻头还没装上之前，锁着的门当没锁
    for (const b of S.level.boxes) { const r = this.A.under(b.x, b.z); if (!r) continue; r.boxes.push(b); show(b, false); S.level.doorBatch.refresh(b.door.mesh); }
    for (const r of this.list) S.light.lift(r.id, 0);
    this.lids = new Lids(S, this.list); this.round = this.list.find((r) => r.doors.some((d) => d.kind === 'round')) || null; if (this.round && S.level.vaultDoor) { S.level.vaultDoor.hold = true; S.level.vaultDoor.set(0); } else this.round = null; // 圆门：那间没探过就一直关着，走近才甩开
  }
  /** 盖着的屋里有什么，门外不许提示 */
  prompt(t) { if (t.rd && !OUTDOORS.has(t.kind) && this.A.under(t.x, t.z)) t.rd = 0; }
  landed(l) { this._in(l.x, l.z); }

  // ---------------------------------------------------------------- 什么时候翻开
  /** r 米内最近的一扇还没翻开的门 | null */
  door(x, z, r = 2) {
    let b = null, bd = r; for (const q of this.list) if (!this._open(q)) for (const d of q.doors) { const l = Math.hypot(x - clamp(x, d.x0, d.x1), z - clamp(z, d.z0, d.z1)); if (l < bd) { bd = l; b = d; } } return b;
  }
  unlock(r, how = 'key') { const list = r?.doors.filter((d) => d.state === 'locked') || []; for (const d of list) d.state = 'closed'; if (list.length) this.S.bus.emit('door:open', { room: r.id, how }); return list.length > 0; }
  /** 走近了：离门洞够近，而且看得见门（隔着墙、隔着落下的卷闸不算） */
  _near(x, z) {
    const G = this.S.grid; for (const r of this.list) {
      if (this._open(r)) continue; for (const d of r.doors) { if (d.state === 'locked') continue; const px = clamp(x, d.x0 + 0.3, Math.max(d.x0 + 0.3, d.x1 - 0.3)), pz = clamp(z, d.z0 + 0.3, Math.max(d.z0 + 0.3, d.z1 - 0.3)), cx = d.nx ? d.x : px, cz = d.nz ? d.z : pz; if (Math.hypot(x - cx, z - cz) < (d.kind === 'round' ? ROOM.nearRound : ROOM.near) && G.los(x, z, cx, cz, 0.05)) { this.reveal(r, 'walk', cx, cz); break; } }
    }
  }
  _in(x, z, how = 'in') { const r = this.A.under(x, z); if (r) this.reveal(r, how, x, z); }
  /** 断路了：侧窗通着的、脚印要穿过的都翻开，人不用猜着跑 */
  _bell({ window: id }) {
    const w = this.S.level.map.windows.find((q) => q.id === id); if (w?.room) this.reveal(this.byId[w.room], 'bell'); const path = this.S.api.chase?.route || [];
    for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5); for (let k = 0; k <= n; k++) this._in(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 'bell'); }
  }
  /** 翻开一间。从 (x, z) 那一点往里翻，不写就从离人最近的门。返回真 = 这一下翻开的 */
  reveal(r, how = 'walk', x, z) {
    if (!r || this._open(r)) return false; const S = this.S, P = S.player.pos, R = S.run.rooms;
    if (x === undefined) { const d = r.doors.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; x = d?.x ?? (r.x0 + r.x1) / 2; z = d?.z ?? (r.z0 + r.z1) / 2; }
    r.go = true; r.t = 0; r.from = { x, z }; r.lo = 0; this.anim.push(r); R.opened++; R.by[how] = (R.by[how] || 0) + 1; S.audio.play('whoosh', { vol: 0.7 }); S.bus.emit('room:open', { id: r.id, how }); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S; if (!this.lids) return;
    if (S.phase === 'play') {
      const P = S.player.pos; this._near(P.x, P.z); this._in(P.x, P.z); for (const w of S.crew.list) if (!w.in) this._in(w.x, w.z); for (const g of S.guards.list) if (S.alarm && g.state !== 'gone') this._in(g.x, g.z);
    }
    for (let i = this.anim.length - 1; i >= 0; i--) { const r = this.anim[i]; r.t += dt; if (this._pop(r)) this.anim.splice(i, 1); }
    const M = this.lids.mesh; if (M.visible) { this.lids.shade(S.light.al, 0.35 + 0.65 * S.light.dimK); if (!this.anim.length && this.list.every((r) => !r.hid)) M.visible = false; }
  }
  /** 盖板翻走、东西像立体书一样弹起来。真 = 全部归位 */
  _pop(r) {
    const S = this.S, t = r.t, lag = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / ROOM.lid.speed, end = t > POP.end + lag * 0.5, k = clamp((t - POP.grp - lag * 0.35) / POP.each, 0, 1), e = end ? 1 : Math.max(0.01, k ? easeOutBack(k) : 0.01);
    this.lids.flip(r, r.from.x, r.from.z, t); if (r === this.round) { const V = S.level.vaultDoor; V.hold = false; V.set(clamp(t / 0.4, 0, 1)); if (t > 0.4) this.round = null; }
    if (r.hid) { if (t < POP.grp) return false; this._show(r); }
    r.grp.scale.y = e; for (const o of r.pop) if (o.mesh.parent === o.par) o.mesh.scale.y = o.sy * e; for (const b of r.boxes) { b.top.scale.y = e; S.level.doorBatch.refresh(b.door.mesh); }
    let n = 0; for (let i = r.lo; i < r.items.length && n < POP.perFrame; i++) { // 货按离门远近一件件长；一帧最多动这么多件，长好的从头划掉
      const q = r.items[i], u = end ? 1 : clamp((t - POP.item - q.at) / POP.each, 0, 1); if (!end && u <= 0) break; if (i === r.lo && u >= 1) r.lo++;
      if (q.done || q.h.dead || q.h.fa !== q.p) { q.done = true; continue; } // 已经被人拿走、挪开的不管
      const p = q.p, s = u >= 1 ? 1 : Math.max(0.001, easeOutBack(u)); S.items.place(q.h, p[0], p[1] * e, p[2], p[3], p[4], p[5], p[6] * s, p[7] * s); if (u >= 1) q.done = true; else q.h.fa = p; n++;
    }
    S.light.lift(r.id, clamp((t - 0.3) / 0.9, 0, 1)); if (!end || r.lo < r.items.length) return false; r.items = r.pop = r.boxes = []; r.h.length = 0; return true;
  }
  /** 盖板离地了：屋里的东西从这一刻起算露面 */
  _show(r) {
    const S = this.S, F = r.from; r.hid = false; r.grp.visible = true; r.pop = r.objs.map((mesh) => { mesh.visible = true; return { mesh, par: mesh.parent, sy: mesh.scale.y }; });
    for (const b of r.boxes) { show(b, true); let o = b.door.mesh.userData.par; while (o.parent) o = o.parent; b.top = o; }
    r.items = r.h.filter((h) => !h.dead && h.fa).map((h) => { h.room = null; return { h, p: h.fa, at: (Math.hypot(h.fa[0] - F.x, h.fa[2] - F.z) / ROOM.lid.speed) * 0.8, done: false }; }).sort((a, b) => a.at - b.at);
  }
  dispose() { this.lids?.dispose(); }
}

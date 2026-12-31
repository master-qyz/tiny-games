// 门：门板、挂锁、钻机、备用钥匙、铃响弹锁。踢门在 kick.js，盖板翻不翻开归 index.js。
// 一扇门 D（共用的内门两边只算一扇）：st 与 S.areas 里那份 state 同步：
//   closed ─人走近→ open ─踢→ held（3 秒，实心）→ broken      locked ─钻 / 锤 / 钥匙 / 铃→ closed（内门直接 open）
// 没锁的门板没有碰撞：人还没碰到它就已经开了；保安、伙计、扔出去的货经过，门板自己甩开又荡回去。
// 锁是一间房一把：钻开随便哪一扇，这间的门全开。两间锁着的房中间那道内门，要两间都开了才开。
import * as THREE from 'three';
import { DOOR, ROOM } from '../../data/tune/rooms.js';
import { BODY } from '../../data/tune/body.js';
import { clamp, easeOutBack, smooth, wrapAngle } from '../../core/util.js';
import { L } from '../../i18n.js';
import { drillRig } from '../../art/props.js';
import { dial, doorLeaf, grille, padlock, spareKey } from '../../art/roomArt.js';

const _v = new THREE.Vector3();
export const THICK = 0.3; // 锁着、顶着的门碰撞盒半厚

export class Doors {
  constructor(S, R) { this.S = S; this.R = R; this.list = []; this.jobs = []; this.fly = []; this.pops = []; this.key = null; this.hasKey = false; this.turn = null; this.shutT = false; this.hum = 0; }

  // ---------------------------------------------------------------- 进场
  build() {
    const S = this.S, A = S.areas; for (const r of A.rooms) for (const d of r.doors) {
      const twin = this.list.find((D) => Math.hypot(D.x - d.x, D.z - d.z) < 0.1); if (twin) { twin.rooms.push(r); twin.ds.push(d); continue; }
      const h = d.nx === 0; this.list.push({ id: d.id, d, ds: [d], rooms: [r], kind: d.kind, x: d.x, z: d.z, x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, h, nx: d.nx, nz: d.nz, w: h ? d.x1 - d.x0 : d.z1 - d.z0, k: 0, flap: 0, done: false, tight: false, t: 0, kicked: false, pass: -9, side: 0, solid: null, leaf: null, lock: null, tip: 0 });
    }
    for (const D of this.list) this._make(D); S.run.rooms.locks = A.rooms.filter((r) => r.locked).length; const n = S.run.rooms.locks ? Math.max(1, S.run.drills) : 0;
    this.rigs = Array.from({ length: n }, () => { const g = drillRig(), ring = dial(); g.visible = ring.visible = false; S.scene.add(g, ring); return { g, ring, on: false }; }); if (n) this._key();
  }
  /** 门板、碰撞盒、挂锁、目标。圆门用关卡里那扇大门扇 */
  _make(D) {
    const S = this.S, G = S.grid, o = D.d, tk = THICK, locked = this.locked(D), root = new THREE.Group(); root.position.set(D.x, 0, D.z); root.name = 'door:' + D.id; S.scene.add(root); D.root = root;
    if (D.kind !== 'arch' || locked) D.solid = o.solid = G.solidBox(D.h ? D.x0 : D.x - tk, D.h ? D.z - tk : D.z0, D.h ? D.x1 : D.x + tk, D.h ? D.z + tk : D.z1, { tag: 'lock', h: 1.25, on: false }); // 进场先关着：断路要按“锁全弹开”以后的样子挑地方，见 arm()
    if (D.kind === 'round' && S.level.vaultDoor) this._round(D, locked);
    else if (D.kind === 'door') this._swing(D);
    else if (D.kind !== 'arch' || locked) this._slide(D); else D.set = () => {};
    o.leaf = D; D.k = D.kind === 'arch' && !locked ? 1 : 0; if (D.kind === 'arch' && !locked) o.state = 'open'; D.set(D.k);
    if (locked) { const p = (D.lock = padlock()); p.rotation.y = D.h ? 0 : Math.PI / 2; p.position.copy(this._hasp(D)); p.scale.setScalar(D.kind === 'round' ? 1.4 : 1); S.scene.add(p); this._target(D); }
  }
  /** 挂锁挂在哪：门板正中偏上，骑在门板上，两面都看得见。圆门扇在门洞里侧，锁挂在朝镜头那面 */
  _hasp(D) { return D.kind === 'round' ? new THREE.Vector3(D.x, 1.3, D.z + 1.42) : new THREE.Vector3(D.x, 0.92, D.z); }
  /** 圆门用关卡里那扇大门扇。平时虚掩着；锁着、顶着的时候（D.tight）关严、挪到门洞正中。门洞太宽，两边空出来的各补一截铁闸 */
  _round(D, locked) {
    const V = this.S.level.vaultDoor, H = V.hinge, x = H.position.x, R = Math.abs(H.children[0].position.x), shift = D.x - (x + R * H.scale.x), side = D.w / 2 - R + 0.1, ps = side > 0.9 ? [-1, 1].map((s) => { const g = grille(+side.toFixed(2)); g.position.x = s * (D.w / 2 - side / 2); D.root.add(g); return [g, s]; }) : []; V.hold = true; V.set(0); D.tight = locked;
    D.set = (k) => { V.hold = false; V.set(k); V.hold = true; const t = D.tight ? 1 - k : 0; H.rotation.y += (Math.PI * H.scale.x - H.rotation.y) * t; H.position.x = x + shift * t; for (const [g, s] of ps) { g.position.x = s * (D.w / 2 - side / 2 + (side + 0.1) * k); g.visible = k < 0.99; } };
  }
  /** 单扇木门：合页挑开了以后不撞家具的那一头，都行就挑靠屋角的；朝屋里开九十度，贴着门洞边 */
  _swing(D) {
    const w = D.w - 0.1, g = doorLeaf(+w.toFixed(2)), r = D.rooms[0], ux = D.h ? 1 : 0, uz = D.h ? 0 : 1; D.root.add(g); let best = 1, bs = 1e9;
    for (const s of [-1, 1]) { // s：合页在门洞的哪一头（−1 左 / 北）
      const hx = D.x + (ux * s * w) / 2, hz = D.z + (uz * s * w) / 2, x0 = Math.min(hx, hx + D.nx * w) - 0.09, x1 = Math.max(hx, hx + D.nx * w) + 0.09, z0 = Math.min(hz, hz + D.nz * w) - 0.09, z1 = Math.max(hz, hz + D.nz * w) + 0.09; let hit = 0;
      for (const b of this.S.grid.solids) if (b.tag !== 'wall' && b.tag !== 'lock' && b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0) hit++; const edge = D.h ? (s < 0 ? hx - r.x0 : r.x1 - hx) : s < 0 ? 0 : 3; // 竖墙上的门合页放北头：打开后门板在走道后面，不挡镜头
      if (hit * 10 + edge < bs) { bs = hit * 10 + edge; best = s; }
    }
    const dir = (x, z) => Math.atan2(-z, x), a = dir(-ux * best, -uz * best), turn = wrapAngle(dir(D.nx, D.nz) - a); g.position.set((ux * best * w) / 2, 0, (uz * best * w) / 2); D.set = (k) => { g.rotation.y = a + turn * k; };
    D.drop = (k) => { g.rotation.order = 'YXZ'; const s = Math.sign(turn) || 1; g.rotation.y = a; g.rotation.x = (-s * Math.PI * k) / 2; g.position.y = 0.09 * k; };
  }
  /** 铁闸：左右各一扇缩进墙里。上锁的内门也用它，只有一扇，往一头缩 */
  _slide(D) {
    const one = D.kind === 'arch', n = one ? 1 : 2, w = D.w / n; D.root.rotation.y = D.h ? 0 : Math.PI / 2; const ps = Array.from({ length: n }, (_, i) => { const g = grille(+(w - 0.04).toFixed(2)); D.root.add(g); return [g, one ? 0 : (i ? 1 : -1) * (w / 2), one ? this._room(D) : i ? 1 : -1]; });
    D.set = (k) => { for (const [g, x, s] of ps) { g.position.x = x + s * (w + 0.06) * k; g.visible = k < 0.99; } }; const s = (D.h ? D.nz : D.nx) || 1;
    D.drop = (k) => { for (const [g, x] of ps) { g.visible = true; g.position.set(x, 0.07 * k, 0); g.rotation.x = (s * Math.PI * k) / 2; } };
  }
  /** 单扇闸往墙长的那头缩 */
  _room(D) { const G = this.S.grid, L0 = (s) => G.walls.some((w) => w.dir === (D.h ? 'h' : 'v') && (D.h ? Math.abs(w.z0 + w.z1 - 2 * D.z) < 0.2 && (s > 0 ? Math.abs(w.x0 - D.x1) < 0.6 && w.x1 - w.x0 > D.w - 0.3 : Math.abs(w.x1 - D.x0) < 0.6 && w.x1 - w.x0 > D.w - 0.3) : Math.abs(w.x0 + w.x1 - 2 * D.x) < 0.2 && (s > 0 ? Math.abs(w.z1 - D.z0) < 0.6 && w.z1 - w.z0 > D.w - 0.3 : Math.abs(w.z0 - D.z1) < 0.6 && w.z1 - w.z0 > D.w - 0.3))); return L0(1) ? 1 : -1; }
  /** 插件都搭好以后才把锁着的门变成实心。早了，追逐挑“断哪两处”会按锁着的路去量 */
  arm() { let n = 0; for (const D of this.list) if (this.locked(D)) { D.solid.on = true; n++; } if (n) this.S.refreshPaths(); }

  // ---------------------------------------------------------------- 查
  locked(D) { return D.rooms.some((r) => r.locked); }
  /** 点到门洞那一段有多远 */
  gap(D, x, z) { return Math.hypot(x - clamp(x, D.x0, D.x1), z - clamp(z, D.z0, D.z1)); }
  of(d) { return this.list.find((D) => D.ds.includes(d)) || null; }
  /** 站在 (x, z) 开这扇门，开的是哪一间：两边都锁着就开对面那间 */
  _which(D, x, z) { const L = D.rooms.filter((r) => r.locked); return L.length < 2 ? L[0] : L.find((r) => !(x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) || L[0]; }

  // ---------------------------------------------------------------- 开锁
  _secs() { const S = this.S; return (DOOR.drill * S.run.stats.drillTime) / BODY.drillTime / S.mult.get('act'); }
  _target(D) {
    const S = this.S, self = this, P = () => S.player; D.t0 = S.interact.add({
      x: D.x, z: D.z, y: 2.05, r: 1.5, pri: 0.3, kind: 'door', mode: 'tap', ic: 'drill', touch: L('钻开', 'Drill'), D, near: (x, z) => this.gap(D, x, z),
      get door() { const r = self._which(D, P().pos.x, P().pos.z) || D.rooms[0]; return D.ds[D.rooms.indexOf(r)]; }, // 铁锤认的就是它
      ready: (t) => {
        if (!this.locked(D)) { t.gone = true; return 0; } const r = this._which(D, P().pos.x, P().pos.z); if (P().held?.drive || this.busy(r)) return 0; t.val = 0;
        if (this.hasKey) { t.ic = 'rm_key'; t.touch = L('用钥匙', 'Use Key'); t.verb = L('用钥匙开', 'Use the key'); t.sub = L('一把钥匙开一间', 'One key, one room'); return 1; }
        t.ic = 'drill'; t.touch = L('钻开', 'Drill'); if (S.run.drills <= 0) { t.verb = L('钻头用完了', "Drill's used up"); t.sub = L('警报一响，锁会全弹开', 'Every lock pops when the alarm rings'); return 2; }
        const n = Math.round(this._secs() * 10) / 10; t.verb = L('架钻头', 'Set the drill'); t.sub = L(`约 ${n} 秒，不用守着`, `About ${n} seconds. No need to wait.`); return 1;
      },
      down: () => { const r = this._which(D, P().pos.x, P().pos.z); if (!r) return; if (this.hasKey) this._turn(D, r); else this._drill(D, r); },
    });
  }
  /** 这间房正在被钻，或者钥匙正插着 */
  busy(r) { return this.jobs.some((j) => j.r === r) || this.turn?.r === r; }
  _drill(D, r) {
    const S = this.S, P = S.player, rig = this.rigs.find((q) => !q.on) || null, s = Math.sign(D.h ? P.pos.z - D.z : P.pos.x - D.x) || -1, off = D.kind === 'round' && s > 0 ? 1.7 : 0.78; S.run.drills--; const j = { D, r, s, t: 0, sp: 0, rig }; this.jobs.push(j);
    if (rig) { rig.on = true; const g = rig.g; g.visible = rig.ring.visible = true; g.position.set(D.x + (D.h ? 0 : s * off), 0, D.z + (D.h ? s * off : 0)); g.rotation.y = D.h ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2; const h = this._hasp(D); rig.ring.position.set(h.x, h.y + (D.h ? 0.7 : 1), h.z); rig.ring.userData.set(0); }
    P.act('grab', 0.3); S.audio.play('drill'); S.floatP(L('钻着呢，去干点别的', "It's drilling. Go do something else"), 'good', 0.95);
  }
  _turn(D, r) { const S = this.S; this.hasKey = false; this.turn = { D, r, t: 0 }; S.player.act('pick', DOOR.key); S.audio.play('lockspin'); }
  /** 一间房的锁开了：它的门全开。返回真 = 这一下开的 */
  unlock(r, how = 'key', by = null) {
    if (!r?.locked) return false; const S = this.S, R = S.run.rooms; r.locked = false; const D0 = by || this.list.find((D) => D.rooms.includes(r) && D.kind !== 'arch') || this.list.find((D) => D.rooms.includes(r));
    for (let i = this.jobs.length - 1; i >= 0; i--) if (this.jobs[i].r === r) { if (how === 'bell') R.drilled++; this._pack(this.jobs[i]); this.jobs.splice(i, 1); } if (this.turn?.r === r && how !== 'key') { this.turn = null; this.hasKey = true; } // 钥匙刚插上，门就从别处开了：钥匙还在
    if (how === 'drill') R.drilled++; if (how === 'key') R.keyUsed++;
    for (const D of this.list) if (D.rooms.includes(r) && !this.locked(D)) this._pop(D, how); S.refreshPaths(); this.R.lids?.lockOff(r); S.bus.emit('door:open', { id: D0?.id ?? null, room: r.id, how }); return true;
  }
  _pack(j) { if (j.rig) { j.rig.on = false; j.rig.g.visible = j.rig.ring.visible = false; j.rig.g.userData.spin?.(0, false); } }
  /** 一扇门的锁弹开：挂锁蹦出去落在地上，门板抖一下。内门的铁闸直接收进墙里 */
  _pop(D, how) {
    const S = this.S, p = D.lock; D.solid.on = false; for (const d of D.ds) d.state = D.kind === 'arch' ? 'open' : 'closed'; D.tight = false; D.done = false; if (D.kind !== 'arch') D.flap = 0.5; if (D.t0) { D.t0.gone = true; S.interact.remove(D.t0); D.t0 = null; }
    if (p) { D.lock = null; p.userData.bow.position.y = 0.34; const s = Math.sign(D.h ? S.player.pos.z - D.z : S.player.pos.x - D.x) || -1, a = (S.rng() - 0.5) * 1.6, v = 2 + S.rng(); this.fly.push({ p, vx: D.h ? a : s * v, vz: D.h ? s * v : a, vy: 4.2, w: 7 + S.rng() * 5, n: 0, on: true }); }
    S.audio.play('lockopen', { vol: how === 'bell' ? 0.7 : 1 }); S.fx.emit('spark', _v.set(D.x, 1, D.z), 16, { speed: 4, up: 3 }); if (how !== 'bell') S.engine.shake(0.22);
  }
  /** 铃响：锁一扇接一扇弹开。路当场就通了（碰撞先撤），画面上隔一会儿弹一扇，离人近的先弹 */
  bell() {
    const P = this.S.player.pos, L1 = this.S.areas.rooms.filter((r) => r.locked), D = (r) => Math.min(...r.doors.map((d) => Math.hypot(d.x - P.x, d.z - P.z))); if (!L1.length) return;
    for (const q of this.list) if (q.solid && this.locked(q)) q.solid.on = false; this.S.refreshPaths(); this.shutT = false; L1.sort((a, b) => D(a) - D(b)).forEach((r, i) => this.pops.push({ r, t: DOOR.burst * i }));
  }
  /** 抱起镇店货那一刻追逐就要挑断哪处，铃还要等半秒：先把锁当开着的给它量，下一帧装回去 */
  loosen() { if (this.S.alarm) return; let n = 0; for (const D of this.list) if (D.solid?.on && this.locked(D)) { D.solid.on = false; n++; } if (n) { this.shutT = true; this.S.refreshPaths(); } }

  // ---------------------------------------------------------------- 备用钥匙
  _key() {
    const S = this.S, q = S.run.hand?.rooms.find((r) => r.key), r = q && this.R.byId[q.id], at = r?.map.key; if (!at) return; const [cx, cz, yaw] = at, a = (yaw * Math.PI) / 2, o = spareKey();
    o.position.set(S.grid.X(cx), 0.82, S.grid.Z(cz)); o.rotation.y = a; S.scene.add(o); this.key = { o, x: o.position.x + Math.sin(a) * 0.3, z: o.position.z + Math.cos(a) * 0.3, r }; S.areas.own(o, o.position.x, o.position.z);
  }
  _pick() {
    const S = this.S, K = this.key, P = S.player; if (!K || !K.o.visible) return; const k = K.o.userData.key; k.rotation.z = Math.sin(S.t * 2.4) * 0.18; if (P.grab || !this.R._open(K.r) || Math.hypot(P.pos.x - K.x, P.pos.z - K.z) > DOOR.keyR) return;
    k.visible = false; this.key = null; S.audio.play('pickup'); S.audio.play('achieve', { vol: 0.5 }); S.fx.emit('star', _v.set(K.x, 1.2, K.z), 10, { speed: 2, up: 2 });
    if (S.areas.rooms.some((r) => r.locked)) { this.hasKey = true; S.floatP(L('备用钥匙！能开另一扇锁', 'Spare key! It opens the other lock'), 'gold', 1.1); } else S.floatP(L('用不上了', 'Not needed now'), 'info', 0.9);
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S; if (this.shutT) { this.shutT = false; if (!S.alarm) this.arm(); }
    for (let i = this.pops.length - 1; i >= 0; i--) if ((this.pops[i].t -= dt) <= 0) this.unlock(this.pops.splice(i, 1)[0].r, 'bell');
    if (this.turn && (this.turn.t += dt) >= DOOR.key) { const { r, D } = this.turn; this.turn = null; this.unlock(r, 'key', D); this._good(r); }
    for (let i = this.jobs.length - 1; i >= 0; i--) this._bore(this.jobs[i], dt); this._whir(); this._pick(); this._locks(dt); this._leaves(dt);
  }
  _good(r) { this.S.hud?.toastGood(L(`${this.R.names[r.id]}的锁开了`, `${this.R.names[r.id]} unlocked`)); }
  _bore(j, dt) {
    const S = this.S, D = j.D; j.t += dt / this._secs(); const k = Math.min(1, j.t), h = this._hasp(D); if (j.rig) { j.rig.g.userData.spin?.(dt, true); j.rig.g.position.y = Math.abs(Math.sin(S.t * 44)) * 0.012; j.rig.ring.userData.set(k); }
    if ((j.sp -= dt) <= 0) { j.sp = 0.07; S.fx.emit('spark', _v.set(h.x + (D.h ? 0 : j.s * 0.2), 0.85, h.z + (D.h ? j.s * 0.2 : 0)), 3, { speed: 3, up: 2.4 }); }
    if (k < 1) return; S.audio.play('stepdone'); S.engine.shake(0.3); S.fx.emit('smoke', _v, 6, { size: 0.5 }); this.unlock(j.r, 'drill', D); this._good(j.r);
  }
  /** 钻机一路嗡嗡地转：离得远声音小，快钻穿时调门往上走。几台一起钻只听最近那台 */
  _whir() {
    const S = this.S, P = S.player.pos; let v = 0, rate = 1; if (S.phase === 'play') for (const { D, t } of this.jobs) { const q = clamp(1 - Math.hypot(P.x - D.x, P.z - D.z) / 24, 0.12, 0.8); if (q > v) { v = q; rate = 1 + Math.min(1, t) * 0.12; } }
    if (v || this.hum) S.audio.loop('drill', v, { rate }); this.hum = v;
  }
  /** 蹦出去的挂锁：落地弹两下就躺着 */
  _locks(dt) {
    const S = this.S; for (const f of this.fly) if (f.on) { const p = f.p.position; f.vy -= 15 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt; f.p.rotation.x += f.w * dt; f.p.rotation.z += f.w * 0.6 * dt; _v.set(p.x, 0, p.z); if (S.grid.resolve(_v, 0.3, { circles: false })) { p.x = _v.x; p.z = _v.z; f.vx *= -0.3; f.vz *= -0.3; } if (p.y > 0.2 || f.vy > 0) continue; p.y = 0.2; S.audio.play('clank', { vol: 0.6 / (1 + f.n), rate: 1.3 }); if (f.n++ > 1) { f.on = false; f.p.rotation.set(Math.PI / 2, 0, f.p.rotation.z); p.y = 0.17; } else { f.vy *= -0.38; f.vx *= 0.5; f.vz *= 0.5; f.w *= 0.5; } }
  }
  /** 有东西贴着门板经过：甩开一会儿 */
  brush(x, z, r = 1) { for (const D of this.list) if (D.d.state === 'closed' && this.gap(D, x, z) < r) D.flap = DOOR.flap; }
  _leaves(dt) {
    const S = this.S; for (const w of S.crew.list) if (!w.in) this.brush(w.x, w.z, 0.9); for (const g of S.guards.list) if (g.moved > 0.3 && g.stun <= 0) this.brush(g.x, g.z, 0.9);
    for (const D of this.list) {
      const st = D.d.state; if (st === 'held' || st === 'broken') continue; D.flap = Math.max(0, D.flap - dt); const to = D.d.state === 'open' || D.flap > 0 ? 1 : 0; if (D.k === to && D.done) continue;
      D.k = clamp(D.k + (Math.sign(to - D.k) * dt) / (D.kind === 'round' ? DOOR.round : DOOR.open), 0, 1); D.done = D.k === to; D.set(D.kind === 'round' ? D.k : to ? Math.min(1.06, easeOutBack(D.k)) : smooth(D.k));
    }
  }
  /** 走到门口了：够近，而且看得见门（隔着墙、隔着落下的卷闸不算） */
  near(D, x, z) {
    const px = clamp(x, D.x0 + 0.3, Math.max(D.x0 + 0.3, D.x1 - 0.3)), pz = clamp(z, D.z0 + 0.3, Math.max(D.z0 + 0.3, D.z1 - 0.3)), cx = D.h ? px : D.x, cz = D.h ? D.z : pz; this.cx = cx; this.cz = cz;
    return Math.hypot(x - cx, z - cz) < (D.kind === 'round' ? ROOM.nearRound : ROOM.near) && this.S.grid.los(x, z, cx, cz, 0.05);
  }
  /** 开着不再关：以后只有踢才会动它 */
  open(D) { if (D.d.state !== 'closed') return; for (const d of D.ds) d.state = 'open'; if (D.k < 0.5) this.S.audio.play(D.kind === 'door' ? 'bump' : 'clank', { vol: 0.35, rate: 0.85 }); }
}

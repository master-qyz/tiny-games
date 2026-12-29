// 第二关 六把锁：六把一尺长的大钥匙挂在墙上，斜对面的门有六个锁孔，六把都插上才开。钥匙柄和锁孔一个形状一个颜色，不会插错。
//   带长托盘或捆货绳：按住动作六把摞成一摞，一趟端过去。
//   说书先生：一手三只，像端茶碗，小跑过去挨个插上。
//   笨办法：一次抱一把，跑六趟。掉了的自己飞回墙上，不用找。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, smooth } from '../../core/util.js';
import { bigKey, keyBoard, keyTray } from '../../art/zeroSet.js';
import { Gate, gate } from './base.js';

const K = FINALE.keys, N = 6, _v = new THREE.Vector3(), _q = new THREE.Vector3();

export class Keys extends Gate {
  build() {
    const { S, A, cfg } = this, G = S.grid, b = (this.brd = { x: G.X(cfg.board[0]), z: G.Z(Math.round(cfg.board[1] - 0.5)) + 0.75 }), a = (this.art = keyBoard()); a.root.position.set(b.x, 0, b.z); S.level.root.add(a.root); this.door = A.door('keys'); this.lk = this.pt(cfg.lock); a.root.updateMatrixWorld(true); this.door.art.root.updateMatrixWorld(true);
    this.keys = a.pegs.map((peg, i) => { const m = bigKey(i), at = peg.getWorldPosition(new THREE.Vector3()), to = this.door.art.holes[i].getWorldPosition(new THREE.Vector3()); m.position.copy(at); m.rotation.z = -Math.PI / 2; S.scene.add(m); S.warm.push(m); return { i, m, at, to, on: 'peg', f: null }; });
    this.tray = keyTray(); this.tray.visible = false; S.scene.add(this.tray); S.warm.push(this.tray); this.prog = 0; this.inT = 0; this.by = 'slow'; if (A.still) return;
    this.tgt = S.interact.add({ x: b.x, z: b.z + 0.5, y: 2.5, r: 1.9, kind: 'zkeys', ic: 'lock', ready: (t) => this._board(t), down: () => { if (!this.kitOk()) this._one(); }, hold: (t, dt) => { if (this.kitOk()) this._stack(t, dt); }, up: (t) => { t.prog = 0; } });
    this.hole = S.interact.add({ x: this.door.x, z: this.lk.z, y: 2.7, r: 1.7, pri: 0.3, kind: 'zlock', ic: 'lock', near: (x, z) => Math.hypot(Math.max(0, Math.abs(x - this.door.x) - 1.8), z - this.lk.z), ready: (t) => this._lock(t), hold: (t, dt) => this._put(t, dt), up: (t) => { t.prog = 0; } });
  }
  rest() { this.done = true; for (const k of this.keys) { k.on = 'lock'; k.m.visible = false; } }
  count(on) { let n = 0; for (const k of this.keys) if (k.on === on) n++; return n; }
  hint() { const n = this.count('lock'); return !n && this.way === 'friend' ? L('走到说书先生跟前，他一手拿三把', 'Get to the Storyteller. Three keys a hand') : n && n < N ? L(`插上 ${n} 把了，还差 ${N - n} 把`, `${n} in. ${N - n} to go`) : null; }
  goal() { return this.count('hand') || (!this.count('peg') && !this.done) ? { x: this.lk.x, z: this.lk.z, y: 2.2, ic: 'lock' } : { x: this.brd.x, z: this.brd.z + 0.6, y: 2.4, ic: 'lock' }; }

  // ---------------------------------------------------------------- 从墙上拿
  _board(t) {
    const S = this.S, n = this.count('peg'), kit = this.kitOk(), h = this.mine; if (this.done || !n || this.help1) return 0; t.val = 0; t.mode = kit ? 'hold' : 'tap'; if (h && !(kit && this.count('hand') < N)) return 0;
    t.verb = kit ? L('六把全摞上', 'Stack all six') : L('抱一把大钥匙', 'Take one big key'); t.touch = kit ? L('摞钥匙', 'Stack') : L('拿钥匙', 'Take'); t.sub = kit ? '' : L('一次只抱得动一把', 'You can only carry one'); t.prog = kit ? this.count('hand') / N : 0; return S.player.held && !h ? 2 : 1;
  }
  _hand(pose) { this.carry({ kind: 'zkey', name: L('大钥匙', 'Big keys'), icon: 'lock', pose, heft: 8, onDrop: () => this._back() }); }
  _grab(k) { k.on = 'hand'; k.f = { a: k.m.position.clone(), t: 0, sec: 0.22 }; this.S.audio.play('keyclink', { rate: 0.9 + k.i * 0.06 }); }
  _one() { const k = this.keys.find((o) => o.on === 'peg'); if (!k) return; this.by = 'slow'; this._hand('two'); this._grab(k); this.S.player.act('grab', 0.25); }
  _stack(t, dt) { const S = this.S; if (!this.mine) { this._hand('stack'); this.by = 'kit'; this.tray.visible = true; } S.player.act('grab', 0.1); this.st = (this.st || 0) + (dt * S.mult.get('act') * N) / K.stack; while (this.st >= 1) { this.st--; const k = this.keys.find((o) => o.on === 'peg'); if (!k) break; this._grab(k); } }
  /** 掉了：自己飞回墙上 */
  _back() { this.tray.visible = false; for (const k of this.keys) if (k.on === 'hand') { k.on = 'peg'; k.f = { a: k.m.position.clone(), t: 0, sec: 0.6, arc: 1.4 }; } this.S.audio.play('keyclink', { rate: 0.7 }); }

  // ---------------------------------------------------------------- 往门上插
  _lock(t) { if (this.done || this.help1) return 0; t.val = 0; t.verb = L('插钥匙', 'Turn the keys'); t.touch = L('插上', 'Unlock'); if (this.count('hand')) { t.sub = ''; return 1; } t.sub = L('钥匙挂在那边墙上', 'The keys hang on that wall'); return this.S.player.held ? 0 : 2; }
  _put(t, dt) { const n = this.count('hand'), sec = n > 1 || this.tray.visible ? K.put : K.one; if (!n) return; this.S.player.act('grab', 0.1); this.inT += dt * this.S.mult.get('act'); t.prog = clamp(this.inT / sec, 0, 1); if (this.inT < sec) return; this.inT = 0; this._in(this.keys.find((k) => k.on === 'hand')); }
  _in(k) {
    const S = this.S; k.on = 'lock'; k.f = { a: k.m.position.clone(), t: 0, sec: 0.16 }; const n = this.count('lock'); S.audio.play('keyturn', { rate: 0.92 + n * 0.07 }); S.fx.emit('spark', k.to, 6, { speed: 2, up: 1.4 }); this.say(k.to.x, 2.9, k.to.z, `${n}/${N}`, 'gold', 1.3);
    if (!this.count('hand') && this.mine) { this.S.player.held = null; this.tray.visible = false; } if (n < N) { if (this.on && !this.count('hand')) this.A.card(); return; }
    this.A.open('keys', 1.1); S.audio.play('zdoor'); S.engine.shake(0.5); S.fx.emit('dust', _v.set(this.door.x, 0.4, this.door.z), 18, { speed: 3, up: 1.6 }); this.pass(this.by);
  }
  update(dt) {
    const S = this.S, P = S.player, h = this.mine; let j = 0; if (h) { P.hug(_q, 0.5); this.tray.position.copy(_q); this.tray.position.y -= 0.12; }
    for (const k of this.keys) {
      const m = k.m; let ry = 0, rz = 0, rx = 0; if (k.on === 'hand') { if (this.help1) { const H = this.help1, s = k.i % 2 ? 1 : -1, r = Math.floor(k.i / 2); _v.set(H.x + Math.cos(H.yaw) * s * 0.45 + Math.sin(H.yaw) * 0.25, 1.05 + r * 0.17, H.z - Math.sin(H.yaw) * s * 0.45 + Math.cos(H.yaw) * 0.25); ry = H.yaw; } else { _v.copy(_q); _v.y += this.tray.visible ? j * 0.13 : 0.05; j++; ry = P.yaw + (this.tray.visible ? (k.i % 2) * 0.24 - 0.12 : 0); } rx = Math.PI / 2; } else if (k.on === 'lock') { _v.copy(k.to); ry = Math.PI / 2; } else { _v.copy(k.at); rz = -Math.PI / 2; }
      const f = k.f; if (f) { f.t += dt / f.sec; if (f.t >= 1) k.f = null; else { const u = smooth(f.t); _v.lerpVectors(f.a, _v, u); _v.y += Math.sin(u * Math.PI) * (f.arc || 0.2); } } m.position.copy(_v); m.rotation.set(rx, ry, rz, 'YXZ');
    }
    if (this.done && this.door.u > 0.05) for (const k of this.keys) k.m.visible = false; // 门一转开，钥匙跟着门背过去看不见了
  }
  /** 说书先生：一手三只，小跑过去挨个插上 */
  help(u, dt, H) {
    if (!this.help1) { this.help1 = H; this.by = 'friend'; if (this.mine) this.S.carry.release('grab'); this.tray.visible = false; } const b = this.brd, D = this.door, p0 = [H.x0, H.z0], p1 = [b.x, b.z + 0.9], p2 = [D.x, this.lk.z - 0.4];
    if (u < 0.22) H.go([p0, p1], u / 0.22, dt); else if (u < 0.3) { H.act = 'serve'; H.face(b, dt); for (const k of this.keys) if (k.on === 'peg') this._grab(k); } else if (u < 0.74) H.go([p1, p2], (u - 0.3) / 0.44, dt); else { H.act = 'serveput'; H.face({ x: D.x, z: D.z }, dt); const n = Math.min(N, Math.floor(((u - 0.74) / 0.22) * N) + 1); while (this.count('lock') < n) { const k = this.keys.find((o) => o.on !== 'lock'); if (!k) break; this._in(k); } }
  }
}
gate('keys', Keys);

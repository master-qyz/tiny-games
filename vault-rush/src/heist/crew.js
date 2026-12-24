// 队员：跑腿(钞票)、大力士(金条/钱袋)、开锁匠(保管箱)。自动取货 → 回车尾卸货 → 循环
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { moveAgent } from './guards.js';
import { SMALL } from './items.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const LINES = { runner: ['来了来了！', '这趟满载！', '腿要断了……'], muscle: ['小意思。', '再来十根！', '哼哧……'], smith: ['听，咔哒。', '老型号了。', '手感不错。'] };

export class Crew {
  constructor(S) {
    this.S = S; this.list = []; const c = S.run.stats.crew;
    const add = (kind, n, lv) => { for (let i = 0; i < n; i++) this._add(kind, lv, i); };
    if (c.runner > 0) add('runner', 1 + (c.runner >= 4) + (c.runner >= 8), c.runner);
    if (c.muscle > 0) add('muscle', 1 + (c.muscle >= 6), c.muscle);
    if (c.smith > 0) add('smith', 1, c.smith);
  }
  _add(kind, lv, i) {
    const S = this.S, ch = createCharacter({ kind, seed: i + 3 }), k = this.list.length, x = S.grid.van.x + 2.6 + (k % 2) * 0.9, z = S.grid.van.rear + 0.6 + Math.floor(k / 2) * 0.9; S.scene.add(ch.root);
    this.list.push({ kind, lv, ch, x, z, vx: 0, vz: 0, yaw: 0, state: 'idle', t: 0.4 + k * 0.35, bag: [], hold: [], cap: kind === 'runner' ? 4 + lv * 2 : kind === 'muscle' ? 1 + Math.floor(lv / 2) : 4, speed: (kind === 'muscle' ? 3.3 : 3.9) * (1 + lv * 0.02), scare: 0, path: null, stuck: 0, home: { x, z } });
  }
  field() { const S = this.S; if (!S.vanField) S.vanField = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4, 0.42); return S.vanField; }
  // ---------------------------------------------------------------- 选活
  _pick(w) {
    const S = this.S, f = this.field(), cur = S.interact.active; let b = null, bd = 1e9;
    const consider = (x, z, o) => { const d = S.grid.dist(f, x, z) * 0.6 + Math.hypot(x - w.x, z - w.z) * 0.4 + (o.pen || 0); if (d < bd) { bd = d; b = o; } };
    if (w.kind === 'runner') for (const s of S.level.shelves) if (s.type === 'cash' && s.n - (s.res || 0) > 0 && cur?.sh !== s) consider(s.x, s.z, { type: 'shelf', s, x: s.x, z: s.z, yaw: s.all ? Math.PI : s.yaw });
    if (w.kind === 'muscle') {
      for (const s of S.level.shelves) if (s.type === 'gold' && s.n - (s.res || 0) > 0 && cur?.sh !== s) consider(s.x, s.z, { type: 'shelf', s, x: s.x, z: s.z, yaw: s.all ? Math.PI : s.yaw });
      for (const l of S.items.loose) if ((l.type === 'coin' || l.type === 'gold') && l.rest && !l.claim && Math.hypot(l.x - S.player.pos.x, l.z - S.player.pos.z) > 1.6) consider(l.x, l.z, { type: 'loose', l, x: l.x, z: l.z, pen: l.type === 'coin' ? 6 : 0 });
    }
    if (w.kind === 'smith') for (const x of S.level.boxes) if (!x.done && !x.claim && cur?.b !== x && S.crack.lock?.b !== x) consider(x.x, x.z, { type: 'box', x: x.x + Math.sin(x.yaw) * 0.45, z: x.z + Math.cos(x.yaw) * 0.45, box: x, yaw: x.yaw });
    return bd < 1e8 ? b : null;
  }
  _go(w, x, z, state) { w.path = this.S.grid.path(w.x, w.z, x, z); w.pi = 1; w.state = state; w.stuck = 0; w.ghost = false; if (!w.path) { w.state = 'idle'; w.t = 1.5; } }
  _walk(w, dt) { // 返回 true 表示到了
    const p = w.path?.[w.pi]; if (!p) return true; const last = w.pi === w.path.length - 1, load = w.bag.length + w.hold.length * 3, d = moveAgent(this.S, w, p.x, p.z, w.speed / (1 + load * 0.012), dt);
    if (d < (last ? 0.55 : 0.4)) w.pi++; if (w.moved < 0.5) { if ((w.stuck += dt) > 1.2) w.ghost = true; } else w.stuck = Math.max(0, w.stuck - dt); if (w.stuck > 4) { const q = w.path[w.path.length - 1]; w.x = p.x; w.z = p.z; w.stuck = 0; if (last) { w.x = q.x; w.z = q.z; } } return !w.path[w.pi];
  }
  _say(w) { if (Math.random() < 0.2) this.S.ui.floatAt(_a.set(w.x, 2.2, w.z), this.S.camera, LINES[w.kind][Math.floor(Math.random() * 3)], 'info', 0.62); }
  scare(w, t = 3.5) { if (w.scare > 0) return; w.scare = t; this.S.ui.floatAt(_a.set(w.x, 2.1, w.z), this.S.camera, '别打我！', 'info', 0.8); }

  update(dt) {
    const S = this.S, live = S.phase === 'play';
    for (const w of this.list) {
      if (w.in) continue; let action = 'none'; const g = S.guards.near(w.x, w.z, 1.7); if (g && live && w.scare <= 0 && (w.calm || 0) <= 0) { this.scare(w); w.calm = 9; } w.calm = Math.max(0, (w.calm || 0) - dt);
      if (w.scare > 0) { w.scare -= dt; w.vx = w.vz = 0; w.ch.animate(dt, { speed: 0, carry: 'none', action: 'none', scared: true }); this._carry(w); continue; }
      if (live || S.phase === 'leaving') switch (w.state) {
        case 'idle': w.vx = w.vz = 0; if ((w.t -= dt) > 0) break; {
          if (w.bag.length + w.hold.length >= w.cap) { this._home(w); break; }
          const j = this._pick(w); if (!j) { if (w.bag.length + w.hold.length) this._home(w); else { w.t = 1.2; if (Math.hypot(w.x - w.home.x, w.z - w.home.z) > 2) this._go(w, w.home.x, w.home.z, 'back'); } break; }
          w.job = j; const q = j.yaw !== undefined && j.type === 'shelf' ? { x: j.x + Math.sin(j.yaw) * (j.s.all ? 0.95 : 0.55) + Math.cos(j.yaw) * (Math.random() - 0.5), z: j.z + Math.cos(j.yaw) * (j.s.all ? 0.95 : 0.55) - Math.sin(j.yaw) * (Math.random() - 0.5) } : j;
          if (j.s) { w.want = Math.min(w.cap - w.bag.length - w.hold.length, j.s.n - (j.s.res || 0)); j.s.res = (j.s.res || 0) + w.want; } if (j.l) j.l.claim = w; if (j.box) j.box.claim = w; this._go(w, q.x, q.z, 'go'); if (w.state === 'idle') this._free(w); break; }
        case 'back': if (this._walk(w, dt)) { w.state = 'idle'; w.t = 1; } break;
        case 'go': if (this._walk(w, dt)) { w.state = 'work'; w.t = 0; } break;
        case 'work': action = this._work(w, dt); break;
        case 'home': if (this._walk(w, dt)) { w.state = 'unload'; w.t = 0; } break;
        case 'unload': action = 'throw'; w.vx = w.vz = 0; w.yaw += clamp(Math.PI - Math.abs(w.yaw), -1, 1) * 0; if ((w.t -= dt) <= 0) this._unload(w); break;
        default:
      }
      const carry = w.hold.length ? (w.hold[0].type === 'coin' ? 'shoulder' : 'stack') : 'none', r = w.ch.root; r.position.set(w.x, 0, w.z); r.rotation.y = w.yaw;
      w.ch.animate(dt, { speed: w.state === 'work' || w.state === 'unload' ? 0 : Math.hypot(w.vx, w.vz), carry, action, stun: false, scared: false, lean: 0 }); this._carry(w);
    }
  }
  _free(w) { const j = w.job; if (!j) return; if (j.s && w.want > 0) j.s.res = Math.max(0, j.s.res - w.want); w.want = 0; if (j.l) j.l.claim = null; if (j.box) j.box.claim = null; w.job = null; }
  _home(w) { this._go(w, this.S.grid.van.x + (Math.random() - 0.5) * 2, this.S.grid.van.rear + 1.2 + Math.random() * 0.8, 'home'); if (w.state === 'idle') w.t = 0.5; }
  _work(w, dt) {
    const S = this.S, j = w.job; w.vx = w.vz = 0; if (j.yaw !== undefined) w.yaw = j.yaw + Math.PI; w.t += dt;
    if (j.type === 'shelf') {
      const step = w.kind === 'runner' ? 0.13 : 0.4; if (w.t > step) { w.t = 0; if (w.want > 0 && j.s.n > 0) { const i = --j.s.n, h = j.s.h[i]; w.want--; j.s.res = Math.max(0, j.s.res - 1); if (w.kind === 'runner') { w.bag.push({ type: 'cash' }); S.items.launch(h, j.s.slots[i], (o) => w.ch.anchors.back.getWorldPosition(o), { dur: 0.3, arc: 0.4, s1: 0.6 }); w.ch.setBag(w.bag.length / w.cap); } else w.hold.push({ type: 'gold', h, f: 0, from: j.s.slots[i] }); } else { this._free(w); this._say(w); w.state = 'idle'; w.t = 0; } } return 'grab';
    }
    if (j.type === 'loose') { const l = j.l; if (!l.gone && w.t > 0.25) { S.items.remove(l, true); w.hold.push({ type: l.type, h: l.h, f: 0, from: new THREE.Vector3(l.x, l.y, l.z) }); } if (l.gone || w.t > 0.25) { w.job = null; w.state = 'idle'; w.t = 0; } return 'grab'; }
    if (j.type === 'box') {
      const need = 9 * 0.86 ** w.lv, b = j.box; if (w.t > need && !b.done) { b.claim = null; S.crack.reveal(b, (h, p) => { w.bag.push({ type: b.type }); w.ch.setBag(w.bag.length / w.cap); S.items.launch(h, p, (o) => w.ch.anchors.back.getWorldPosition(o), { dur: 0.3, arc: 0.3, s1: 0.7 }); }, false, true); w.job = null; w.state = 'idle'; w.t = 0.5; } return 'pick';
    }
    return 'none';
  }
  _unload(w) {
    const S = this.S, i = w.hold.length ? w.hold.pop() : null; let r = null;
    if (i) { S.items.tint(i.h, null); r = S.van.load(i.type, { by: 'crew', from: (i.p || _a), h: i.h, arc: 0.6 }); if (!r) S.items.drop({ type: i.type, q: 1 }, w.x + 1, 0.8, w.z, 1.5, 1, 0.5, { h: i.h }); }
    else if (w.bag.length) { const b = w.bag.pop(); w.ch.anchors.back.getWorldPosition(_b); r = S.van.load(b.type, { by: 'crew', from: _b, arc: 0.7 }); if (!r && !SMALL.has(b.type)) w.bag.push(b); w.ch.setBag(w.bag.length / w.cap); }
    if (r) S.audio.play('unload', { vol: 0.35 }); w.t = 0.07; if (!w.bag.length && !w.hold.length) { w.state = 'idle'; w.t = r ? 0.15 : 3; }
  }
  _carry(w) { // 怀里的金条 / 肩上的钱袋
    if (!w.hold.length) return; const S = this.S; w.ch.anchors.hands.getWorldPosition(_a); w.ch.anchors.shoulder.getWorldPosition(_b); let n = 0;
    for (const i of w.hold) { i.f = Math.min(1, i.f + 0.09); i.p ||= new THREE.Vector3(); if (i.type === 'coin') i.p.set(_b.x, _b.y + n * 0.1, _b.z); else i.p.set(_a.x, _a.y + n * 0.13, _a.z); n++; if (i.f < 1) i.p.lerpVectors(i.from, i.p.clone(), i.f); S.items.place(i.h, i.p.x, i.p.y, i.p.z, w.yaw + Math.PI / 2); }
  }
  /** 撤离：所有人跳上车 */
  board() { const S = this.S; for (const w of this.list) { if (w.in) continue; w.in = true; w.ch.root.visible = false; for (const i of w.hold) S.items.kill(i.h); S.fx.emit('dust', _a.set(w.x, 0.6, w.z), 8, { speed: 2 }); } }
}

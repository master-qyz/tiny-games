// 伙计：兔子(钞票)、棕熊(金条/钱袋)、浣熊(保管箱)。自动取货 → 回车尾卸货 → 循环。黑客、车神不进门。
// 手里、背上都是货本身（item），拿到手就锁价，和玩家一个规矩；by = 'crew:<谁>'
import * as THREE from 'three';
import { L } from '../i18n.js';
import { CREW } from '../data/kit.js';
import { MATE } from '../data/tune.js';
import { createCharacter } from '../art/characters.js';
import { moveAgent, lean } from './guards.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const BODYS = { rabbit: 'runner', bear: 'muscle', raccoon: 'smith' }; // 伙计 → 人物模型
const LINES = { rabbit: [L('来了来了！', 'Coming, coming!'), L('这趟满载！', 'Full load!'), L('腿要断了……', 'My poor legs...')], bear: [L('小意思。', 'Light work.'), L('再来十根！', 'Ten more!'), L('哼哧……', 'Hnnngh...')], raccoon: [L('听，咔哒。', 'Hear that? Click.'), L('老型号了。', 'An old model.'), L('手感不错。', 'Feels nice.')] };
const STEP = 0.55; // 站在货架前多远

export class Crew {
  constructor(S) { this.S = S; this.list = []; for (const c of S.run.kit.crew) if (CREW[c.id].walks) this._add(c.id, c.lv); }
  _add(id, lv) {
    const S = this.S, M = MATE[id], i = lv - 1, ch = lean(S, () => createCharacter({ kind: BODYS[id] || 'runner', seed: 3 })), k = this.list.length, x = S.grid.van.x + 2.6 + (k % 2) * 0.9, z = S.grid.van.rear + 0.6 + Math.floor(k / 2) * 0.9; S.scene.add(ch.root);
    this.list.push({ id, by: 'crew:' + id, lv, ch, x, z, vx: 0, vz: 0, yaw: 0, state: 'idle', t: 0.4 + k * 0.35, bag: [], hold: [], cap: (M.cap || M.gold)[i], sacks: M.sack?.[i] ?? 0, step: M.step ?? 0, sec: M.sec?.[i] ?? 0, speed: M.speed * (1 + MATE.lvSpeed * i), scare: 0, path: null, stuck: 0, home: { x, z } });
  }
  field() { const S = this.S; if (!S.vanField) S.vanField = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4, 0.42); return S.vanField; }
  // ---------------------------------------------------------------- 选活
  /** 那间房翻开了没有：没探开的不搬 */
  _open(x, z) { const R = this.S.api.rooms; if (!R) return true; const id = R.at(x, z); return id == null || R.isOpen(id); }
  /** 再拿一件这个，车上还收不收（算上手里已有的） */
  _room(w, type) { const S = this.S; return S.van.accepts(S.take.sample(type), this._rest(w)); }
  _pick(w) {
    const S = this.S, f = this.field(), cur = S.interact.active, V = S.level; let b = null, bd = 1e9; w.full = false;
    const consider = (x, z, o) => { if (!this._open(x, z)) return; const d = S.grid.dist(f, x, z) * 0.6 + Math.hypot(x - w.x, z - w.z) * 0.4 + (o.pen || 0); if (d < bd) { bd = d; b = o; } };
    const shelf = (type) => { for (const s of V.shelves) if (s.type === type && s.n - (s.res || 0) > 0 && cur?.sh !== s) consider(s.x, s.z, { type: 'shelf', s, x: s.x, z: s.z, yaw: s.all ? Math.PI : s.yaw }); };
    if (w.id === 'raccoon') { if (!this._room(w, 'bond')) { w.full = true; return null; } for (const x of V.boxes) if (!x.done && !x.claim && cur?.b !== x && S.crack.lock?.b !== x) consider(x.x, x.z, { type: 'box', x: x.x + Math.sin(x.yaw) * 0.45, z: x.z + Math.cos(x.yaw) * 0.45, box: x, yaw: x.yaw }); }
    else if (w.id === 'bear') {
      const sacks = w.hold.some((i) => i.it.type === 'coin'), au = !sacks && this._room(w, 'gold'), co = (sacks || !w.hold.length) && w.hold.length < w.sacks && this._room(w, 'coin'); if (!au && !co && !w.hold.length) { w.full = true; return null; } // 肩上扛袋就不再抱金条
      if (au) shelf('gold');
      for (const l of S.items.loose) if ((l.type === 'coin' ? co : l.type === 'gold' && au) && l.rest && !l.claim && Math.hypot(l.x - S.player.pos.x, l.z - S.player.pos.z) > 1.6) consider(l.x, l.z, { type: 'loose', l, x: l.x, z: l.z, pen: l.type === 'coin' ? 6 : 0 });
    } else { if (!this._room(w, 'cash')) { w.full = true; return null; } shelf('cash'); }
    return b;
  }
  _go(w, x, z, state) { w.path = this.S.grid.path(w.x, w.z, x, z); w.pi = 1; w.state = state; w.stuck = 0; w.ghost = false; if (!w.path) { w.state = 'idle'; w.t = MATE.wait; } }
  _walk(w, dt) { // 返回 true 表示到了
    const p = w.path?.[w.pi]; if (!p) return true; const S = this.S, last = w.pi === w.path.length - 1, load = w.bag.length + w.hold.length * 3, d = moveAgent(S, w, p.x, p.z, (w.speed * S.mult.get('crew')) / (1 + load * 0.012), dt);
    if (d < (last ? 0.55 : 0.4)) w.pi++; if (w.moved < 0.5) { if ((w.stuck += dt) > MATE.stuck) w.ghost = true; } else w.stuck = Math.max(0, w.stuck - dt); if (w.stuck > 4) { const q = w.path[w.path.length - 1]; w.x = p.x; w.z = p.z; w.stuck = 0; if (last) { w.x = q.x; w.z = q.z; } } return !w.path[w.pi];
  }
  _say(w) { const R = this.S.rng; if (R() < 0.2) this.S.ui.floatAt(_a.set(w.x, 2.2, w.z), this.S.camera, LINES[w.id][Math.floor(R() * 3)], 'info', 0.62); }
  scare(w, t = MATE.scareT) { if (w.scare > 0) return; w.scare = t; this.S.ui.floatAt(_a.set(w.x, 2.1, w.z), this.S.camera, L('别打我！', "Don't hit me!"), 'info', 0.8); }

  update(dt) {
    const S = this.S, live = S.phase === 'play', R = S.rng;
    for (const w of this.list) {
      if (w.in) continue; let action = 'none'; const g = S.guards.near(w.x, w.z, MATE.scareR); if (g && live && w.scare <= 0 && (w.calm || 0) <= 0) { this.scare(w); w.calm = MATE.calm; } w.calm = Math.max(0, (w.calm || 0) - dt);
      if (w.scare > 0) { w.scare -= dt; w.vx = w.vz = 0; w.ch.animate(dt, { speed: 0, carry: 'none', action: 'none', scared: true }); this._carry(w); continue; }
      if (live || S.phase === 'leaving') switch (w.state) {
        case 'idle': w.vx = w.vz = 0; if ((w.t -= dt) > 0) break; {
          if (w.stuffed && w.bag.length) { if (!S.van.accepts(w.bag[0], w.bag.slice(1))) { w.t = 2; break; } w.stuffed = false; this._home(w); break; } // 抱着卸不掉的货等在车旁
          if (w.bag.length + w.hold.length >= w.cap) { this._home(w); break; }
          const j = this._pick(w); if (!j) { if (w.bag.length + w.hold.length) this._home(w); else { w.t = 1.2; if (w.full) this._full(w); if (Math.hypot(w.x - w.home.x, w.z - w.home.z) > 2) this._go(w, w.home.x, w.home.z, 'back'); } break; }
          w.job = j; const k = j.s?.all ? 0.95 : STEP, q = j.type === 'shelf' ? { x: j.x + Math.sin(j.yaw) * k + Math.cos(j.yaw) * (R() - 0.5), z: j.z + Math.cos(j.yaw) * k - Math.sin(j.yaw) * (R() - 0.5) } : j;
          if (j.s) { w.want = Math.min(w.cap - w.bag.length - w.hold.length, j.s.n - (j.s.res || 0)); j.s.res = (j.s.res || 0) + w.want; } if (j.l) j.l.claim = w; if (j.box) j.box.claim = w; this._go(w, q.x, q.z, 'go'); if (w.state === 'idle') this._free(w); break; }
        case 'back': if (this._walk(w, dt)) { w.state = 'idle'; w.t = 1; } break;
        case 'go': if (this._walk(w, dt)) { w.state = 'work'; w.t = 0; } break;
        case 'work': action = this._work(w, dt); break;
        case 'home': if (this._walk(w, dt)) { w.state = 'unload'; w.t = 0; } break;
        case 'unload': action = 'throw'; w.vx = w.vz = 0; if ((w.t -= dt) <= 0) this._unload(w); break;
        default:
      }
      const carry = w.hold.length ? (w.hold[0].it.type === 'coin' ? 'shoulder' : 'stack') : 'none', r = w.ch.root; r.position.set(w.x, 0, w.z); r.rotation.y = w.yaw;
      w.ch.animate(dt, { speed: w.state === 'work' || w.state === 'unload' ? 0 : Math.hypot(w.vx, w.vz), carry, action, stun: false, scared: false, lean: 0 }); this._carry(w);
    }
  }
  _free(w) { const j = w.job; if (!j) return; if (j.s && w.want > 0) j.s.res = Math.max(0, j.s.res - w.want); w.want = 0; if (j.l) j.l.claim = null; if (j.box) j.box.claim = null; w.job = null; }
  _home(w) { const R = this.S.rng; this._go(w, this.S.grid.van.x + (R() - 0.5) * 2, this.S.grid.van.rear + 1.2 + R() * 0.8, 'home'); if (w.state === 'idle') w.t = 0.5; }
  _stow(w, it) { w.bag.push(it); w.ch.setBag(w.bag.length / w.cap); this.S.take.got(it, w.by); }
  _work(w, dt) {
    const S = this.S, j = w.job; w.vx = w.vz = 0; if (j.yaw !== undefined) w.yaw = j.yaw + Math.PI; w.t += dt * S.mult.get('crew'); const back = (o) => w.ch.anchors.back.getWorldPosition(o);
    if (j.type === 'shelf') {
      if (w.t > w.step) {
        w.t = 0; if (w.want > 0 && j.s.n > 0) {
          const i = --j.s.n, h = j.s.h[i], it = S.take.make(j.s.type, { ...j.s.src, how: 'crew' }, w.by); w.want--; j.s.res = Math.max(0, j.s.res - 1);
          if (it.type === 'cash') { this._stow(w, it); S.items.launch(h, j.s.slots[i], back, { dur: 0.3, arc: 0.4, s1: 0.6 }); } else { w.hold.push({ it, h, f: 0, from: j.s.slots[i] }); S.take.got(it, w.by); }
        } else { this._free(w); this._say(w); w.state = 'idle'; w.t = 0; }
      } return 'grab';
    }
    if (j.type === 'loose') { const l = j.l; if (!l.gone && w.t > 0.25) { S.items.remove(l, true); S.take.lock(l.item, w.by); w.hold.push({ it: l.item, h: l.h, f: 0, from: new THREE.Vector3(l.x, l.y, l.z) }); S.take.got(l.item, w.by); } if (l.gone || w.t > 0.25) { w.job = null; w.state = 'idle'; w.t = 0; } return 'grab'; }
    if (j.type === 'box') {
      const b = j.box, done = () => { b.claim = null; w.job = null; w.state = 'idle'; w.t = 0.5; }; if (b.done) { done(); return 'pick'; } // 被铁锤抢先砸开了
      if (w.t > w.sec) { done(); S.crack.reveal(b, (it, h, p) => { this._stow(w, it); S.items.launch(h, p, back, { dur: 0.3, arc: 0.3, s1: 0.7 }); }, { quiet: true, by: w.by, how: 'crew' }); } return 'pick';
    }
    return 'none';
  }
  /** 手里、背上的全部货（换货按整批算） */
  _rest(w) { const out = w.hold.map((i) => i.it); out.push(...w.bag); return out; }
  _unload(w) {
    const S = this.S, i = w.hold.pop(); let r = null;
    if (i) { S.items.tint(i.h, null); r = S.van.load(i.it, { by: w.by, from: i.p || _a.set(w.x, 1, w.z), h: i.h, arc: 0.6, rest: this._rest(w) }); if (!r) S.items.drop(i.it, w.x + 1, 0.8, w.z, 1.5, 1, 0.5, { h: i.h }); }
    else if (w.bag.length) {
      const b = w.bag.pop(); w.ch.anchors.back.getWorldPosition(_b); r = S.van.load(b, { by: w.by, from: _b, arc: 0.7, rest: this._rest(w) });
      if (!r) { w.bag.push(b); w.stuffed = true; this._full(w); w.state = 'idle'; w.t = 2; return; } // 装不下：货留在包里，不丢
      w.ch.setBag(w.bag.length / w.cap);
    }
    if (r) S.audio.play('unload', { vol: 0.35 }); else if (i) this._full(w); w.t = 0.07; if (!w.bag.length && !w.hold.length) { w.state = 'idle'; w.t = r ? 0.15 : 3; }
  }
  _full(w) { if (w.told) return; w.told = true; this.S.ui.floatAt(_a.set(w.x, 2.2, w.z), this.S.camera, L('车满了！', "Van's full!"), 'info', 0.75); }
  _carry(w) { // 怀里的金条 / 肩上的钱袋
    if (!w.hold.length) return; const S = this.S; w.ch.anchors.hands.getWorldPosition(_a); w.ch.anchors.shoulder.getWorldPosition(_b); let n = 0;
    for (const i of w.hold) { i.f = Math.min(1, i.f + 0.09); i.p ||= new THREE.Vector3(); if (i.it.type === 'coin') i.p.set(_b.x, _b.y + n * 0.1, _b.z); else i.p.set(_a.x, _a.y + n * 0.13, _a.z); n++; if (i.f < 1) i.p.lerpVectors(i.from, i.p.clone(), i.f); S.items.place(i.h, i.p.x, i.p.y, i.p.z, w.yaw + Math.PI / 2); }
  }
  /** 撤离：所有人抱着手里的货跳上车（照样受车位和换货规则限制）。返回多带上车的净值 */
  board() {
    const S = this.S, V = S.van, R = S.rng; let sum = 0;
    for (const w of this.list) {
      if (w.in) continue; w.in = true; w.ch.root.visible = false; const near = Math.hypot(w.x - V.at.x, w.z - V.at.rear) < 7;
      const from = () => (near ? _b.set(w.x, 1, w.z) : _b.set(V.at.x + (R() - 0.5), 1.1, V.at.rear + 1.4));
      while (w.hold.length || w.bag.length) { const i = w.hold.pop(), r = V.load(i ? i.it : w.bag.pop(), { by: w.by, from: from(), h: i?.h, dur: 0.26, arc: 0.4, rest: this._rest(w) }); if (r) sum += r.net; else if (i) S.items.kill(i.h); }
      S.fx.emit('dust', _a.set(w.x, 0.6, w.z), 8, { speed: 2 });
    }
    return sum;
  }
}

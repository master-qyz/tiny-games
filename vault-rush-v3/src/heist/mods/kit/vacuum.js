// 老式吸尘器：空着手从钞票架、钱箱、小车、地上的散钞旁边跑过去，不用停、不用按，自己吸。每两捆压成一块真空砖，只占一捆的地方。
//   砖就是一件 type 'cash'、n = 2 的货（m.vac 做记号），所以背包、车位、换货、老虎的胃口全照原来的算法，这里只多一层样子。
//   手里有东西（抱着、扛着、推着、开着锁）就不吸；动作键照样能手扫，扫的是普通钞票。
//   代价：每一处头一回开吸，安保早到 1 秒（小动静，不清“没来过”）；地上的散钞不算一处。
// 机器自己：一根绳子牵在身后，走远了才拽得动；软管接到右手，手里一占住吸嘴就挂回机头。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { TEXT } from '../../../data/kit.js';
import { KIT } from '../../../data/tune.js';
import { clamp, damp, dampAngle, money } from '../../../core/util.js';
import { InstPool } from '../../pool.js';
import { FRONT } from '../../items.js';
import { B } from '../../../art/characterKit.js';
import { onBody } from '../../../art/kitHero.js';
import { icon } from '../../../ui/icons.js';
import { vacuumProp, vacBrick, vacuumLines } from '../../../art/kitWorld.js';

const K = KIT.vacuum, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = { x: 0, y: 0, z: 0 };
const ROPE = 0.8, NEAR = 0.52, LOST = 2.4, FLY = 0.2, SAY = 5, LOW = 1.25, ODD = 1.05, WAIT = 3; // 绳子多长；离脚后跟最近几米；拽丢了几米就蹦过来；一捆飞几秒；每几块报一次数；多高的家具挡不住；落单的一捆多近才收、几米内还有别的就先等等
const flat = (l) => l.type === 'cash' && !l.gone && l.y <= 0.8 && !l.hop;

export default class Vacuum {
  static order = 430;
  constructor(S) {
    this.S = S; this.acc = 0; this.on = 0; this.heard = 0; this.puff = 0; this.lump = -1; this.full = false; this.quiet = 1; this.gain = 0; this.run = 0; this.pops = []; this.done = new Set(); this.x = this.z = 0; this.yaw = Math.PI; this.v = 0; this.hop = 0; this.dressT = 0; this.hand = 1; this.lesson = false;
    /** 给剧本对数用：砖、散的、几处、扣了几秒 */
    this.n = { bricks: 0, odd: 0, places: 0, sec: 0 }; S.bus.on('loaded', (c) => this._aboard(c));
  }
  build() {
    const S = this.S, P = S.player.pos, o = (this.o = vacuumProp()); this.at = o.at; S.scene.add(o.root, onBody(S.player.ch, o.nozzle)); this.lines = vacuumLines(); S.scene.add(this.lines);
    S.items.pools.vac = new InstPool(vacBrick(), 130, S.items.root, { order: FRONT, cull: true, cast: false }); // 地上、半空里的砖，薄薄一片不投影子；登记进 pools，跟别的小件一起剔除
    this.x = P.x; this.z = P.z - ROPE; this.yaw = S.player.yaw; this.src = S.level.shelves.filter((s) => s.type === 'cash').map((sh) => { const cx = Math.cos(sh.yaw), sx = Math.sin(sh.yaw), m = sh.kind === 'till' ? 0.35 : 0; return { sh, cx, sx, half: sh.half ?? 0.8, x: sh.x - sx * m, z: sh.z - cx * m }; });
    this.lesson = !S.state.d.seen['kit.vac']; this.bye = 0; // 头一回带：教一次
    this._stand(0);
  }

  // ---------------------------------------------------------------- 吸哪里
  /** 两只手都空着才吸得动 */
  get free() { const S = this.S, P = S.player; return S.phase === 'play' && !P.held && !P.grab && !P.busy && !P.hidden && P.inv <= 1.2; }
  /** 最近的那处还有钞票的架子。盖着的房、隔着墙的不算。r 米以内 */
  _shelf(r) {
    const S = this.S, p = S.player.pos; let b = null, bd = r;
    for (const s of this.src) {
      if (s.sh.n <= 0 || Math.abs(s.x - p.x) > r + 1 || Math.abs(s.z - p.z) > r + 1) continue; const dx = p.x - s.x, dz = p.z - s.z, u = clamp(dx * s.cx - dz * s.sx, -s.half, s.half), qx = s.x + u * s.cx, qz = s.z - u * s.sx, d = Math.hypot(p.x - qx, p.z - qz);
      if (d < bd && !S.areas?.under(s.sh.x, s.sh.z) && S.grid.los(p.x, p.z, qx + (s.sh.all ? 0 : s.sx * 0.12), qz + (s.sh.all ? 0 : s.cx * 0.12), 0.05, { h: LOW })) { bd = d; b = s.sh; }
    }
    return b;
  }
  /** 地上的散钞。够得着的先认下来（底座那一下自动捡就不来抢），返回 [最近的, 能和它压在一起的另一捆, 附近还有没有别的] */
  _loose() {
    const S = this.S, p = S.player.pos; let a = null, b = null, ad = 1e9, bd = 1e9, more = false;
    for (const l of S.items.loose) {
      if (!flat(l) || (l.hold > 0 && !(l.vac > S.t))) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d > WAIT) continue; if (l.it.n < 2) more ||= d > K.r; if (d > K.r || !S.grid.los(p.x, p.z, l.x, l.z, 0.05, { h: LOW })) continue;
      l.hold = 0.12; l.vac = S.t + 0.2; if (d < ad) { if (a && a.it.n < 2) { b = a; bd = ad; } a = l; ad = d; } else if (l.it.n < 2 && d < bd) { b = l; bd = d; }
    }
    return a && { a, b: a.it.n < 2 && b && S.take.base(a.it) === S.take.base(b.it) && a.it.q === b.it.q ? b : null, d: ad, more };
  }

  // ---------------------------------------------------------------- 吸
  update(dt) {
    const S = this.S, P = S.player; this.full &&= !P.room('cash'); let act = false;
    if (this.free) {
      const sh = this._shelf(K.r), g = sh ? null : this._loose(); if (sh || g) {
        if (!P.room('cash')) this._full(); else if (sh) { this._open(sh); this.acc = Math.min(4, this.acc + dt * K.rate); act = true; while (sh.n > 0 && this.acc >= Math.min(2, sh.n) && P.room('cash')) { this.acc -= Math.min(2, sh.n); this._suck(sh); } }
        else if (g.a.it.n > 1 || g.b || g.d < ODD || !g.more) { this.acc = Math.min(4, this.acc + dt * K.rate); act = true; if (this.acc >= (g.b ? 2 : 1)) { this.acc -= g.b || g.a.it.n > 1 ? 2 : 1; this._gather(g); } }
      } else this.acc = 0;
    } else this.acc = 0;
    if (act) { this.on = 0.32; this.quiet = 0; } else { this.on = Math.max(0, this.on - dt); if ((this.quiet += dt) > 0.6) this._flush(); }
    for (let i = this.pops.length - 1; i >= 0; i--) if ((this.pops[i].t -= dt) <= 0) this._pop(this.pops.splice(i, 1)[0].n);
    this._stand(dt); this._teach(dt); this._sound(dt); if ((this.dressT -= dt) <= 0) { this.dressT = 0.3; this._dressVan(); } this._dress();
  }
  /** 这一处头一回开吸：安保早到一秒 */
  _open(sh) { if (this.done.has(sh)) return; this.done.add(sh); this.n.places++; this.n.sec += this.S.noise(K.sec, L('吸尘器', 'Vacuum'), { x: sh.x, y: 0.2, z: sh.z }, 'vacuum').sec; }
  /** 从架子上抽两捆压成一块；只剩一捆就原样收 */
  _suck(sh) {
    const S = this.S, two = sh.n > 1, it = S.take.lay('cash', { ...sh.src, kind: 'vacuum', of: sh.src.kind, how: 'vacuum', n: two ? 2 : 1 }); if (two) it.m.vac = true; S.take.lock(it, 'me'); // kind 换掉：连扫的手艺只算手扫的
    for (let k = 0; k < (two ? 2 : 1); k++) { const i = --sh.n; this._fly(sh.h[i], _a.copy(sh.slots[i]), sh.yaw, k * 0.06); } this._keep(it, two);
  }
  /** 地上的：两捆压一块，价钱按各自捡起来时锁的那份加起来；本来就是砖的整块收 */
  _gather({ a, b }) {
    const S = this.S, it = S.take.lock(a.it, 'me'), was = it.n > 1; if (b) { const o = S.take.lock(b.it, 'me'); it.k = (it.k * it.n + o.k * o.n) / (it.n + o.n); it.n += o.n; it.m.vac = true; it.from = { ...it.from, kind: 'vacuum', of: it.from?.kind, how: 'vacuum' }; }
    for (const l of b ? [a, b] : [a]) { S.items.remove(l, true); this._fly(l.h, _a.set(l.x, l.y, l.z), l.yaw, l === b ? 0.06 : 0); } this._keep(it, !!b || was, was);
  }
  _keep(it, brick, old = false) {
    const S = this.S, P = S.player; P.stow(it); S.take.got(it, 'me'); this.gain += S.take.worth(it); S.hud.pop(); if (!brick) { this.n.odd++; return; } if (!old) this.n.bricks++; this.pops.push({ t: FLY + 0.16, n: ++this.run });
    if (!P.room('cash')) { this.acc = 0; this._full(); }
  }
  /** 一捆钞票排着队钻进吸嘴 */
  _fly(h, from, yaw, delay) { const S = this.S; S.items.launch(h, from, (o) => this._mouth(o), { dur: FLY, arc: 0.12, spin: 0.25, s1: 0.22, yaw, delay, ease: 1.7, done: (q) => { S.items.kill(q); this.lump = 0; S.audio.play('cash', { vol: 0.42, rate: 1.25 }); } }); }
  _mouth(out) { return out.set(0, 0, 0.2).applyQuaternion(this.o.nozzle.quaternion).add(this.o.nozzle.position); }
  /** 屁股后面吐出一块砖，蹦进背包 */
  _pop(n) {
    const S = this.S, P = S.player; this.puff = 1; S.audio.play('brick', { vol: 0.8, rate: 1 + Math.min(0.5, n * 0.012) }); this._local(this.at.brick, _a); S.fx.emit('dust', _a, 2, { speed: 0.8, up: 0.6, size: 0.12 });
    S.items.launch(this._handle(), _a, (o) => P.back(o), { dur: 0.32, arc: 0.9, spin: 0.7, s0: 0.7, s1: 0.75, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
    if (n % SAY === 0) { const g = this.gain; this.gain = 0; S.floatP(L(`真空砖 ×${n}  +${money(g)}`, `Bricks ×${n}  +${money(g)}`), 'gold', 0.9 + Math.min(0.4, n * 0.01)); }
  }
  /** 停手了：没报的零头报出来 */
  _flush() { if (this.pops.length) return; if (this.gain > 0 && this.S.phase === 'play') this.S.floatP(`+${money(this.gain)}`, 'good', 0.95); this.gain = 0; this.run = 0; }
  _full() { if (this.full) return; this.full = true; const S = this.S; S.audio.play('bagfull'); S.floatP(L('背包满了！', 'Bag full!'), 'info', 0.95); }
  prompt(t) {
    if (t.sh?.type !== 'cash' || !t.rd) return; if (t.busy) { t.sub = L('手空着，吸尘器才会吸', 'Free your paws and the vacuum takes over'); return; }
    if (t.rd === 1) t.sub = L(`吸尘器自己会吸 · 还剩 ${t.sh.n} 捆`, `The vacuum's got it · ${t.sh.n} left`);
  }
  grabbed() { this.acc = 0; }

  // ---------------------------------------------------------------- 砖的样子
  _handle() { const p = this.S.items.pools.vac; return { type: 'cash', pool: p, i: p.alloc(), vac: true }; }
  /** 掉到地上的砖：底座造出来的是普通钞票捆，换成砖 */
  _dress() { const I = this.S.items; for (const l of I.loose) { if (!l.it?.m?.vac || l.h.vac) continue; const o = l.h; l.h = this._handle(); I.kill(o); I.place(l.h, l.x, l.y, l.z, l.yaw, l.pitch, l.roll); } }
  /** 正往车里飞的那一捆也换掉（装车的那一下刚把它放上天） */
  _aboard(c) { if (!c.item.m.vac) return; const I = this.S.items, f = I.fly[I.fly.length - 1]; if (!f || f.h.type !== 'cash' || f.h.vac) return; const o = f.h; f.h = this._handle(); I.kill(o); this.load = true; }
  /** 车厢里码着的 */
  _dressVan() {
    if (!this.load) return; const m = (this._m ||= new THREE.Matrix4());
    for (const { stack: T } of this.S.van.mouths) for (const [c, e] of T.vis) {
      if (!c.item.m.vac || !e.p || e.p === T.pools.vac) continue; if (!T.pools.vac) { const p = (T.pools.vac = new InstPool(vacBrick(), 170, T.root, { cast: false })); for (const { im } of p.parts) { im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, T.size.y / 2, 0), T.size.z / 2 + 1.2); im.frustumCulled = true; } }
      const p = T.pools.vac, i = p.alloc(); if (i < 0) return; e.p.parts[0].im.getMatrixAt(e.i, m); e.p.release(e.i); p.set(i, m); e.p = p; e.i = i;
    }
  }

  // ---------------------------------------------------------------- 机器跟着人走
  _local([x, y, z], out) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(this.x + x * c + z * s, y + this.o.root.position.y, this.z - x * s + z * c); }
  _stand(dt) {
    const S = this.S, P = S.player, p = P.pos, R = this.o.root, show = !P.hidden; R.visible = this.lines.visible = this.o.nozzle.visible = show; if (!show) return;
    let dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz) || 1e-3; const x0 = this.x, z0 = this.z;
    if (d > LOST) { this.x = p.x - Math.sin(P.yaw) * ROPE; this.z = p.z - Math.cos(P.yaw) * ROPE; this.hop = 1; } // 卡在柜子后面拽丢了：蹦到脚后跟
    else { const w = d > ROPE ? d - ROPE : d < NEAR ? d - NEAR : 0, k = dt ? 1 - Math.exp(-(d > ROPE ? 16 : 9) * dt) : 0; this.x += (dx / d) * w * k; this.z += (dz / d) * w * k; }
    _p.x = this.x; _p.z = this.z; S.grid.resolve(_p, 0.24); this.x = _p.x; this.z = _p.z; dx = p.x - this.x; dz = p.z - this.z;
    if (dt) { this.v = damp(this.v, Math.hypot(this.x - x0, this.z - z0) / dt, 10, dt); this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt); this.hop = Math.max(0, this.hop - dt * 3.4); this.puff = Math.max(0, this.puff - dt * 6); if (this.lump >= 0 && (this.lump += dt * 5) > 1) this.lump = -1; }
    const run = Math.min(1, this.v / 4), buzz = this.on > 0 ? Math.sin(S.t * 61) * 0.012 : 0; R.position.set(this.x, Math.sin(this.hop * Math.PI) * 0.4 + Math.abs(Math.sin(S.t * 13)) * 0.022 * run, this.z); R.rotation.set(-0.05 * run, this.yaw, Math.sin(S.t * 9) * 0.03 * run + buzz, 'YXZ');
    const f = this.puff, a = this.on > 0 ? 0.035 + Math.sin(S.t * 23) * 0.02 : 0; this.o.can.scale.set(1 + a + f * 0.13, 1 + a + f * 0.13, 1 - f * 0.08);
    this._hose(dt); _b.set(p.x - Math.sin(P.yaw) * 0.16, 0.72, p.z - Math.cos(P.yaw) * 0.16); this.lines.userData.rope(this._local(this.at.rope, _a), _b, 0.16 * clamp((ROPE + 0.25 - d) / 0.5, 0, 1));
  }
  /** 吸嘴：手空着就攥在右手里，指着要吸的地方；手里有东西就挂在机头上 */
  _hose(dt) {
    const S = this.S, P = S.player, z = this.o.nozzle, held = !!(P.held || P.busy || P.grab); this.hand = dt ? damp(this.hand, held ? 0 : 1, 14, dt) : held ? 0 : 1; const k = this.hand;
    P.ch.mesh.skeleton.bones[B.handR].getWorldPosition(_c); this._local(this.at.nozzle, _d); _c.lerp(_d, 1 - k); const tilt = this.on > 0 ? -0.25 : 0.45;
    z.position.copy(_c); z.rotation.set(tilt * k - 0.9 * (1 - k), k > 0.5 ? P.yaw : this.yaw, 0, 'YXZ'); _b.set(0, 0, -0.12).applyQuaternion(z.quaternion).add(z.position); this.lines.userData.hose(this._local(this.at.hose, _a), _b, this.yaw, z.rotation.y, this.lump);
  }
  _sound(dt) {
    const S = this.S, near = this.free && S.player.room('cash') && !!this._shelf(3.4), want = S.phase !== 'play' ? 0 : this.on > 0 ? 0.62 : this.full && this.free && this._shelf(K.r) ? 0.3 : near ? 0.24 : 0; this.heard = damp(this.heard, want, want > this.heard ? 14 : 5, dt); S.audio.loop('vacuum', this.heard < 0.02 ? 0 : this.heard, { rate: this.on > 0 ? 1.15 : this.full ? 0.82 : 1 });
  }

  // ---------------------------------------------------------------- 头一回带
  /** 一张票签加一支箭头，指着最近那架钞票；压出头一块砖就算会了。票签、箭头、地上的圈都用 heist/tutorial.js 现成的（同 tier/first.js），别处正用着就等它用完 */
  _teach(dt) {
    if (this.bye > 0) { if ((this.bye -= dt) <= 0) this._shut(); return; } const S = this.S, T = S.tut; if (!this.lesson || S.phase !== 'play' || S.alarm) return;
    if (this.n.bricks > 0) { this.lesson = false; S.state.d.seen['kit.vac'] = S.run.no || 1; S.audio.play('stepdone'); S.ui.toast(L('两捆压成一块砖，背包和车厢都只占一半', 'Two bundles, one brick. Half the space in your bag and your van.'), 'good', 3200); if (this.told) { this.bye = 0.9; S.hud.tut({}, true); } return; }
    if (this.told || T.on) return; this.told = true; T.on = true; T.hot = false; T.i = -1;
    T.steps = [{ title: TEXT.vacuum.name, text: L('空着手从钞票架旁边跑过去，它自己吸', 'Run past a cash rack with empty paws. It does the rest'), at: () => this._goal(), ok: () => false }]; T._next();
    const el = S.hud.e.tut, pic = icon('vacuum'); pic.style.cssText = 'display:block;width:30px;height:30px'; el.querySelector('.no')?.replaceChildren(pic); el.querySelector('.dots')?.remove(); S.audio.play('open', { vol: 0.6 }); // 就这一步，不写“第几步”
  }
  /** 指哪儿：看得见的、最近的那架 */
  _goal() {
    const S = this.S, p = S.player.pos; if (!this.lesson || S.player.held) return null; let b = null, bd = 1e9; for (const s of this.src) if (s.sh.n > 1 && !S.areas?.under(s.sh.x, s.sh.z)) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; b = s; } } return b && { x: b.x, z: b.z, y: 2.6, ic: 'vacuum' };
  }
  /** 收走票签。铃响、离场前一定要收：不然教程会把这一步当成它自己的 */
  _shut() { this.bye = 0; if (!this.told) return; this.told = false; const T = this.S.tut; T.on = false; T.steps = []; this.S.hud.tut(null); }
  alarm() { this._shut(); }
  leave() { this._shut(); this._flush(); this.S.audio.loop('vacuum', 0); }
  dispose() { this.S.audio.loop('vacuum', 0); }
}

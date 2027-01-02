// 陈伯的大铁锤：按住道具键举锤，松手才砸。圈心吸在面前的柜子上，预告和落锤共用一份命中表。
// 爆竹是额外的圆心。先查完整面墙、所有柜子，再统一拆，免得第一处破洞让后面的冲击波穿墙。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN, TEXT } from '../../../data/kit.js';
import { keyedText } from '../../../core/keys.js';
import { h, clamp, wrapAngle } from '../../../core/util.js';
import { HammerScene } from './hammerScene.js';
import { HammerArt } from './hammerArt.js';
import { HammerWalls, clear, entry } from './hammerWalls.js';
import { pass } from './pairs.js';
import { Once, toolHint } from './teach.js';

const K = KIT.hammer, _a = new THREE.Vector3(), FIRST = L('先放下货', 'Put it down first'), HIT = { how: 'hammer', quiet: true, pop: true };
const READY = L('松手砸', 'Smash'), FIRE = L('松手轰', 'Fire'), WAIT = L('手麻了', 'Numb');
const free = (P) => (!P.held || P.held.kind==='tray') && !P.busy && !P.hidden && !P.grab;
export function inside(G, f, x, z, wall = false) {
  const a = x - f.x, b = z - f.z;
  if (f.gun) { const d = a * f.dx + b * f.dz; return d >= 0 && d <= f.len && Math.abs(a * f.dz - b * f.dx) <= K.width; }
  return a * a + b * b <= f.r * f.r && clear(G, f.x, f.z, x, z, wall);
}

export default class Hammer {
  static order = 420;
  constructor(S) {
    this.S = S; this.live = []; this.up = this.fall = this.back = this.tap = this.kick = this.seq = 0; this.last = -Infinity; this.raising = this.fired = false;
    this.f = { r: K.r, gun: false, yaw: 0 }; this.list = []; this.n = { swings: 0, boxes: 0, cases: 0, doors: 0, bars: 0, walls: 0, gold: 0, stunned: 0, crackers: 0, shots: 0 };
    this.btn = { text: BTN.hammer, ic: 'hammer', busy: false }; this.tip = { x: 0, z: 0, y: 2, ic: 'hammer' };
  }
  get lv() { return this.S.run.kit.lv?.hammer ?? 1; }
  build() {
    const S = this.S, plan = S.run.plan; this.walls = new HammerWalls(S);
    this.bank = S.run.place.kind === 'bank' && !plan.act && !plan.mini && !plan.big; this.walls.prepare(this.bank && this.lv >= 3);
    this.art = new HammerArt(S, this.lv, this.walls.cracks.length); this.show = new HammerScene(this, inside); S.level.afterPose((dt) => this.show.after(dt)); this.list = Array.from({ length: this.art.marks.count }, () => ({}));
    this.teach = new Once(S, { key: 'hammer', ic: 'hammer', title: TEXT.hammer.name, text: L(`空手按住 {tool} ${K.wind} 秒，松手砸。每锤扣 ${K.sec} 秒，跑过就收货。`, `With free paws hold {tool} for ${K.wind}s, then release. Each swing costs ${K.sec}s. Run over the loot.`), at: () => this._goal(), ok: () => this.success, say: L('陈伯说了，保修不保墙。', 'Uncle Chen guarantees the hammer. Walls sold separately.') });
  }
  start() {
    const S = this.S;
    if (!this.bank) S.ui.toast(L('能砸柜子和裂墙，机关和剧情墙别碰。', 'Cases and cracks are fair game. Story walls and mechanisms are protected.'), 'info');
    else if (this.lv >= 2) S.ui.toast(keyedText(toolHint(this.S,'hammer',this.lv >= 3 ? L(`双击 {tool} 贴爆竹，按住 ${K.wind3} 秒扛礼花筒`, `Double-tap {tool} to plant. Hold for ${K.wind3}s for the cannon.`) : L(`柜边墙边双击 {tool}，最多贴 ${K.charges} 颗，下一锤一起响`, `Double-tap {tool} by a wall or case. Up to ${K.charges} go off with your next swing.`))), 'info', 3600);
  }
  _goal() {
    const S = this.S, p = S.player.pos; let best = null, bd = Infinity;
    for (const a of this.goals ||= [...S.level.cases, ...S.level.boxes, ...this.walls.cracks.filter((c) => c.mesh), ...S.level.shelves.filter((q) => q.type === 'gold')]) {
      if (a.done || a.open || a.n === 0 || a.claim || S.areas.under(a.x, a.z)) continue;
      const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { best = a; bd = d; }
    }
    if (!best) return null; this.tip.x = best.x; this.tip.z = best.z; return this.tip;
  }
  hud(root) { this.show.goods.hud(root); this.loss = h('b.kt-hammer-loss.num', L(`−${K.sec} 秒`, `−${K.sec}s`)); this.loss.hidden = true; this.S.hud.e.clock.append(this.loss); }
  prefer(t) { return this.back || this.raising || this.fall ? null : t; }
  press() { if (!this.back && !this.raising && !this.fall) return false; this.S.floatP(this.raising ? L('松开道具键砸下去','Release to swing') : WAIT,'info'); return true; }
  _plan(t) { return t.kind === 'bar' ? (t.smashPlan ||= ['break', t.verb]) : null; }
  prompt(t) {
    const plan = this._plan(t); if (!plan) return;
    t.rd = 2; t.verb = !free(this.S.player) ? FIRST : plan[1]; t.sub = !free(this.S.player) ? '' : keyedText(toolHint(this.S,'hammer',L('按住 {tool} 再松手', 'Hold {tool}, then release'))); t.denied ||= () => this.S.floatP(!free(this.S.player) ? FIRST : t.sub, 'info', .9);
  }
  tool(key) {
    const S = this.S, P = S.player; if (!key && S.run.kit.tool !== 'hammer') return false;
    if (!free(P) || this.back || this.fall || S.api.chase?.carrying) { S.audio.play('deny'); S.floatP(this.back || this.fall ? WAIT : P.held ? FIRST : L('先忙完手上的事','Finish that first'),'info',.9); return false; }
    this.key = typeof key === 'string' ? key : 'tool'; this.tap = 0;
    if (this.lv >= 2 && S.t - this.last <= K.double) { this.last = -Infinity; return this._plant(); }
    S.interact.reset(); this.up = 0; this.raising = true; this.f.gun = false; S.audio.play('hammerup'); return true;
  }
  _plant() {
    const S = this.S, p = S.player.pos, o = this.art.charges[this.live.length]; let x, z, d = K.stick;
    if (!o) { S.floatP(L('爆竹贴满了', 'All charges set'), 'info'); return false; }
    for (const q of S.grid.solids) {
      if (!q.on || !(q.tag === 'wall' || q.tag === 'lock' || q.id === 'box' || q.id === 'case' || q.id === 'safe' || q.id === 'gold')) continue;
      const a = clamp(p.x, q.x0, q.x1), b = clamp(p.z, q.z0, q.z1), r = Math.hypot(a - p.x, b - p.z); if (!r || r > d || !clear(S.grid, p.x, p.z, a, b, true)) continue;
      d = r; x = a + (p.x - a) * .14 / r; z = b + (p.z - b) * .14 / r;
    }
    if (x == null) { S.audio.play('deny'); S.floatP(L('再靠近墙或柜子', 'Closer to a wall or case'), 'info'); return false; }
    o.visible = true; o.position.set(x, .7, z); o.rotation.y = Math.atan2(p.x - x, p.z - z);
    this.live.push({ x, z, r: K.fuseR, o }); S.player.act('grab'); S.audio.play('lockhit'); S.floatP(L(`贴好 ${this.live.length}/${K.charges}`, `Planted ${this.live.length}/${K.charges}`), 'gold'); return true;
  }
  // 抛物已有一套键鼠、触摸和摇杆的方向选择，只借方向。朝车尾偏一点点就扶正。
  _aim(dt) {
    const S = this.S, P = S.player, p = P.pos, f = this.f, A = S.carry.toss.aim, w = A.steer(dt, false);
    let a = w.yaw; if (f.gun) { const v = S.grid.van, rear = Math.atan2(v.x - p.x, v.rear - p.z); if (Math.abs(wrapAngle(rear - a)) < K.assist) a = rear; }
    f.yaw = a; f.dx = Math.sin(a); f.dz = Math.cos(a); f.px = p.x; f.pz = p.z; f.x = p.x; f.z = p.z;
    P.faceYaw = a; if (f.gun) { f.seq = ++this.seq; this.walls.trace(f); return; }
    let r = K.ahead;
    for (const s of S.grid.solids) if (s.on && s.tag === 'wall') r = Math.min(r, Math.max(0, entry(s, p.x, p.z, f.dx, f.dz) - .03));
    f.x += r * f.dx; f.z += r * f.dz; let best = K.snap, x = f.x, z = f.z;
    for (const c of S.level.cases) {
      const d = Math.hypot(c.x - x, c.z - z); if (!c.done && d < best && clear(S.grid, p.x, p.z, c.x, c.z)) { f.x = c.x; f.z = c.z; best = d; }
    }
  }
  _test(kind, o, x, z, y) {
    const f = this.f, G = this.S.grid, wall = kind === 'wall'; let source;
    if (wall && f.gun ? o.hit === f.seq && o.dist < f.len : inside(G, f, x, z, wall)) source = f;
    if (!source && (!wall || o.mesh)) for (const b of this.live) if (inside(G, b, x, z, wall)) { source = b; break; }
    if (!source) return;
    const i = this.count++, q = this.list[i]; q.kind = kind; q.o = o; q.src = source;
    if (!this.fall && this.up + 1e-8 >= K.wind) this.art.mark(x, y, z);
  }
  _scan() {
    const S = this.S, f = this.f; this.count = 0;
    for (const c of this.walls.cracks) if (!c.open && (c.mesh || f.gun)) this._test('wall', c, c.x, c.z, 1.75);
    for (const b of S.level.boxes) if (!b.done && !b.claim && b !== S.crack.lock?.b) this._test('box', b, b.x, b.z, b.y + .18);
    for (const c of S.level.cases) if (!c.done && !c.claim) this._test('case', c, c.x, c.z, c.top.y + .74);
    for (const s of S.level.shelves) if (s.type === 'gold' && s.n > (s.res || 0) && s.kind === 'gold') this._test('gold', s, s.x, s.z, 1.62);
    for (const r of S.areas.rooms) if (r.locked) for (const d of r.doors) if (d.state === 'locked' && !(d.kind === 'round' && f.gun)) this._test('door', d, clamp(f.x, d.x0, d.x1), clamp(f.z, d.z0, d.z1), 1.95);
    for (const t of S.interact.list) {
      if (t.gone || t.hard) continue;
      if (t.kind === 'bar') {
        if (t.near?.(f.x, f.z) >= 1e8) continue;
        // 斜着开炮，取射线实际穿过的闸片。爆竹也从各自的圆心找最近的一片。
        if (f.gun && t.near) {
          const d = t.z !== f.z && f.dz ? (t.z - f.z) / f.dz : f.dx ? (t.x - f.x) / f.dx : 0;
          if (d > 0) t.near(f.x + f.dx * d, f.z + f.dz * d);
        }
        const n = this.count; this._test('bar', t, t.x, t.z, 2.1);
        for (const b of this.live) { if (n !== this.count) break; t.near?.(b.x, b.z); this._test('bar', t, t.x, t.z, 2.1); }
      }
      if ((t.kind === 'zglass' && t.ready(t)) || (t.kind === 'trophy' && t.break && !t.trophy.taken)) this._test('glass', t, t.x, t.z, 2);
    }
    for (const g of S.guards.list) if (g.state !== 'gone' && g.state !== 'sleep' && !g.pin) this._test('guard', g, g.x, g.z, 2.5);
  }
  _hit() {
    const S = this.S, P = S.player, f = this.f, n = this.n; this._scan(); this.success ||= this.count > 0; if (this.count && S.run.usedKit) S.run.usedKit.hammer = 1; n.swings++; this.back = K.numb;
    if (f.gun) { this.fired = true; n.shots++; this.kick = K.kick; }
    this.show.hit(); n.crackers += this.live.length; this.live.length = 0;
    const before = n.walls, broken = n.cases;
    for (let i = 0; i < this.count; i++) {
      const { kind, o, src } = this.list[i];
      if (kind === 'wall') { this.walls.breach(o); n.walls++; }
      if (kind === 'door' && o.room.locked && S.api.rooms?.unlock(o.room.id, 'hammer')) n.doors++;
      if (kind === 'bar' && o.break('hammer')) n.bars++;
      if (kind === 'glass') o.break?.('hammer');
      if (kind === 'guard') {
        const dx = o.x - src.x, dz = o.z - src.z, r = Math.hypot(dx, dz);
        if (S.guards.down(o, K.stun, 'hammer', K.push * (r ? dx / r : f.dx), K.push * (r ? dz / r : f.dz), K.lift)) { n.stunned++; o.stun = Math.max(K.stun, o.stun); this.show.down(o); }
      }
    }
    if (n.walls > before) { S.refreshPaths(); S.api.route?.reroute(); }
    f.row = null;
    for (let i = 0; i < this.count; i++) {
      const { kind, o, src, delay } = this.list[i]; this.source = src; this.delay = delay;
      if (kind === 'case' && S.crack._shatter(o, 'hammer', this.pop)) { n.cases++; this.show.shatter(o, delay); }
      if (kind === 'box' && !o.done && !o.claim) { S.crack.reveal(o, this.pop, HIT); this.show.door(o, delay + (src.row?.i || 0) * K.pose.step); n.boxes++; }
      if (kind === 'gold') while (o.n > (o.res || 0)) { const j = --o.n; this.pop(S.take.make('gold', { ...o.src, how: 'hammer' }), o.h[j], o.slots[j]); n.gold++; }
    }
    if (n.cases > broken) S.bus.emit('smash', { kind: 'case', n: n.cases - broken, how: 'hammer' });
    S.audio.play('hammer'); S.audio.play('doorbang', { rate: .74, vol: .7 }); S.engine.shake(K.shake); S.hitStop(K.stop);
    if (f.gun) S.audio.play('partycannon');
    S.noise(K.sec, f.gun ? L('礼花开道！', 'Make way!') : L('轰！', 'Boom!'), _a.set(f.x, 0, f.z), 'hammer'); P.act('smash', .2);
  }
  // 先找整条空地。正前方摆不开就沿柜台一字排，隔着墙响的爆竹在当地排。
  _row(b) {
    const f = this.f, G = this.S.grid, p = _a.set(b === f ? f.px : b.x, 0, b === f ? f.pz : b.z); G.resolve(p, .4);
    const x = p.x, z = p.z, a = b === f ? f.yaw : Math.atan2(f.px - x, f.pz - z), row = { x, z, dx: 0, dz: 0, n: 0, i: 0 };
    for (let j = 0; j < 5; j++) {
      const angle = a + (j === 0 ? 0 : j % 2 ? 1 : -1) * Math.PI / 2, dx = Math.sin(angle), dz = Math.cos(angle);
      const ahead = j === 1 || j === 2 ? K.front : 0, ox = x + Math.sin(a) * ahead, oz = z + Math.cos(a) * ahead;
      let n = 0;
      for (; n < K.row; n++) { const d = K.line + n * K.gap, u = ox + dx * d, v = oz + dz * d; if (!G.free(u, v, .29) || !G.los(x, z, u, v, .16)) break; }
      if (n > row.n) { row.x = ox; row.z = oz; row.dx = dx; row.dz = dz; row.n = n; } if (row.n >= Math.min(K.row, this.count)) break;
    }
    return row;
  }
  // 原件在离架时锁价。飞、滚、捡用同一个句柄，没装下的留在地上。
  pop = (it, h, from) => {
    const S = this.S, b = this.source, row = b.row ||= this._row(b), { dx, dz } = row, i = row.i++;
    const d = K.line + (i % (row.n || 1)) * K.gap, tx = row.x + dx * d, tz = row.z + dz * d;
    const to = new THREE.Vector3(tx, .08, tz); it.m.hammer = true;
    if (i%KIT.pair.stride===0 && pass(S,from,it,h,'smash')) return;
    const flight = this.show?.goods.add(it,h,from,to,b,i,this.delay);
    S.items.launch(h, from, to, { dur: K.air + (i % 4) * K.loot.stagger, arc: K.arc + (i % 3) * .28, s0: 1.35, s1: 1.05, done: (q) => {
      const l = S.items.drop(it, tx, .08, tz, dx * K.roll, .65, dz * K.roll, { h: q, hold: 0 }); l.hammer = true; if (flight) flight.l = l;
    } });
  };
  noise(n) {
    if (n.kind !== 'hammer' || n.sec <= 0) return;
    n.sec = K.sec;
    if (!this.S.alarm && this.loss) { this.loss.hidden = false; this.until = this.S.t + K.loss; this.S.hud.kick(this.loss, 'drop'); }
  }
  update(dt, raw = dt) {
    this.raw = raw;
    const S = this.S, P = S.player, f = this.f; this.art.marks.count = 0; this.teach.update(dt);
    if (this.until && S.t >= this.until) { this.loss.hidden = true; this.until = 0; }
    this.back = Math.max(0, this.back - dt); this.tap = Math.max(0, this.tap - dt);
    if (this.kick) { const d = Math.min(dt, this.kick); this.kick -= d; P.pos.x -= f.dx * K.recoil * d / K.kick; P.pos.z -= f.dz * K.recoil * d / K.kick; S.grid.resolve(P.pos, P.r); }
    if (this.fall && (this.fall -= dt) <= 0) { if (free(P) && S.phase === 'play') this._hit(); this.fall = 0; }
    if (this.raising) {
      if (!free(P) || S.phase !== 'play') this.cancel();
      else if (S.input.btn(this.key).down) {
        if (this.up + 1e-8 < K.wind && this.up + dt + 1e-8 >= K.wind) S.audio.play('ms_grunt', { rate: 1.55, vol: .64 });
        this.up += dt; f.gun = this.lv >= 3 && !this.fired && this.up + 1e-8 >= K.wind3;
        this._aim(dt); if (this.up + 1e-8 >= K.wind) this._scan(); P.act('aim', .12);
        S.input.setRing(this.key, Math.min(1, this.up / K.wind));
      } else {
        if (this.up + 1e-8 >= K.wind) { this.fall = K.down; P.act('smash', K.down); S.audio.play('whoosh'); }
        else { this.tap = K.down; this.last = S.t; S.audio.play('whoosh', { rate: 1.35, vol: .5 }); P.act('grab', K.down); }
        this.cancel();
      }
    }
    this.art.preview(f, this.up, this.fall, this.back); this.art.draw(dt, this);
  }
  cancel() { this.raising = false; this.up = 0; this.S.player.faceYaw = undefined; this.S.input.setRing(this.key, null); }
  label(k) {
    if (k !== 'tool') return null;
    const b = this.btn; b.text = this.back ? WAIT : this.up + 1e-8 < K.wind ? BTN.hammer : this.f.gun ? FIRE : READY; b.busy = !!this.back || !free(this.S.player); return b;
  }
  alarm() { this.teach.shut(); }
  leave() { if (this.art.burning) this.S.audio.loop('fuse', 0); this.teach.shut(); if (this.raising) this.cancel(); }
}

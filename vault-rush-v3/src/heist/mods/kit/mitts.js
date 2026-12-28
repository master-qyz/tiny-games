// 隔热大手套：什么都能扔。最远 9 米（数在 game/kit.js 里改好了），按住抛键 0.25 秒开始蓄力，松手出去。
//   抱着金塔 = 塔顶几根扎一捆；空手 = 背包里便宜的先出，一样的扎一包；镇店货 = 往前抛 4 米，自己跑过去接，接住不掉成色、落地少值 8%；画和大件不扔。
// 一整包按一次投篮算：飞着的那件是真货 L，其余几件跟着它飞（packs）；进车厢、砸人、偏了散开都在这里。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { LOOT } from '../../../data/loot.js';
import { mitt, wear } from '../../../art/kitHero.js';
import { sink, bounceOff, follow } from './shot.js';

const K = KIT.mitts, _v = new THREE.Vector3(), TOP = 1.1; // 比这矮的柜台能从上面抛过去

export default class Mitts {
  static order = 430;
  constructor(S) { this.S = S; this.packs = new Map(); this.air = null; this.cd = 0; this.plan = false; this.land = { x: 0, y: 0.1, z: 0 }; this.n = { caught: 0, fell: 0, packs: 0 }; S.bus.on('grabbed', () => { this.plan = false; }); }
  build() {
    const S = this.S, ch = S.player.ch; wear(ch, 'handL', mitt(1)); wear(ch, 'handR', mitt(-1));
    const m = new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), r = (this.ring = new THREE.Mesh(new THREE.RingGeometry(K.catchR - 0.14, K.catchR, 40), m)); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; r.visible = false; r.renderOrder = 3; S.scene.add(r); S.warm.push(r);
  }

  // ---------------------------------------------------------------- 能扔什么
  aim(h) {
    this.plan = false; if (!h) return this.S.player.bag.length ? this._spec(() => this._fromBag(), this._soft() ? K.stunCash : K.stunBag) : null;
    if (h.kind === 'stack') { if (h.top) return LOOT[h.top.item.type].carry === 'art' ? null : this._spec(() => this._fromTop(h)); return h.bars.length ? this._spec(() => this._fromTower(h)) : null; } // 捆着东西的先扔顶上那件；捆的是画、镇店货就照旧整个放下
    if (h.kind === 'art' && h.item.type === 'trophy') { this.plan = true; return { range: K.toss, r: 0.5, stun: 0, n: 0, take: () => this._prize(h) }; }
    return null; // 扛着钱袋：底座那份投法就行，9 米已经算进去了
  }
  _spec(take, stun = K.stunBag) { return { range: this.S.run.stats.throwRange, take: () => { const e = take(); if (!e?.length) return null; const [a, ...rest] = e; if (rest.length) this.packs.set(a.it, rest); this.n.packs++; return { it: a.it, h: a.h, r: 0.8, stun, n: 1 }; } }; }
  _soft() { return this._cheap()?.type === 'cash'; }
  /** 背包里最便宜的那件（按一件的价钱） */
  _cheap() { const S = this.S; let b = null, bd = 1e30; for (const it of S.player.bag) { const v = S.take.worth(it) / (LOOT[it.type].bag || 1); if (v < bd) { bd = v; b = it; } } return b; }
  _fromBag() {
    const S = this.S, P = S.player, a = this._cheap(); if (!a) return null; const max = a.type === 'cash' ? K.cash : a.type === 'brick' ? K.cash / 2 : a.type === 'token' ? K.cash : K.jewels, list = [a];
    const num = (it) => (a.type === 'cash' ? it.n || 1 : 1); let n = num(a); // 真空砖一块算两捆
    for (const it of P.bag) if (it !== a && n + num(it) <= max && (it.type === a.type || (max === K.jewels && LOOT[it.type].method !== 'bag'))) { list.push(it); n += num(it); }
    for (const it of list) P.unstow(P.bag.indexOf(it)); return list.map((it) => ({ it, h: S.items.make(it.type, it) }));
  }
  _fromTower(h) { const S = this.S, out = []; while (out.length < K.bars && h.bars.length) { const b = h.bars.pop(); S.items.tint(b.h, null); out.push({ it: b.it, h: b.h }); } if (!h.bars.length && !h.pend) S.player.held = null; h.vx *= 0.5; h.vz *= 0.5; return out; }
  _fromTop(h) { const t = h.top; h.top = null; t.done?.(); return [{ it: t.item, h: t.h }]; }

  // ---------------------------------------------------------------- 镇店货往前抛
  /** 落点：正前方 4 米；隔着墙、落下的闸就缩到跟前半米；落在柜台上就往近处挪 */
  _spot(x, z, yaw) {
    const G = this.S.grid, sx = Math.sin(yaw), cz = Math.cos(yaw), o = this.land;
    for (let d = K.toss; d >= 0.8; d -= 0.2) { o.x = x + sx * d; o.z = z + cz * d; if (!G.los(x, z, o.x + sx * K.wall, o.z + cz * K.wall, 0.12, { h: TOP })) continue; _v.set(o.x, 0, o.z); if (!G.resolve(_v, 0.38, { skip: 'door' }) && G.floorAt(o.x, o.z) !== ' ') return o; }
    o.x = x + sx * 0.7; o.z = z + cz * 0.7; return o;
  }
  lock(x, z, yaw) { return this.plan ? this._spot(x, z, yaw) : null; }
  _prize(h) {
    const S = this.S, P = S.player, T = S.carry.toss, { v, o } = T; if (this.cd > 0 || P.held !== h) { S.audio.play('deny'); S.floatP(L('先拿稳', 'Get a grip first'), 'info', 0.8); return null; }
    if (!v.van) { const p = this._spot(P.pos.x, P.pos.z, P.yaw); v.T = K.tossT; v.x = (p.x - o.x) / v.T; v.z = (p.z - o.z) / v.T; v.y = (0.1 - o.y) / v.T + 8 * v.T; this.air = { it: h.item, t: 0, x: p.x, z: p.z }; this._ring(p); }
    else this.air = { it: h.item, t: 0, x: v.x, z: v.z, van: true };
    P.held = null; h.mesh.traverse((m) => { m.renderOrder = 0; }); S.api.chase?.holdItem(true); P.freeRun('chase'); S.audio.play('oleho', { vol: 0.5 }); return { it: h.item, h: { type: h.item.type, mesh: h.mesh }, r: 0.5, stun: 0, n: 0 }; // 半空里两只手空着，能冲刺；这时候被扑中是真抓
  }
  _ring(p) { const r = this.ring; r.visible = !!p; if (p) r.position.set(p.x, 0.05, p.z); }
  /** 接住：回到怀里，成色一点没掉 */
  _catch(l) {
    const S = this.S, P = S.player, C = S.api.chase, h = l.h; this._done(); S.items.remove(l, true); S.carry.hug(l.it, h.mesh); C?.holdItem(false); if (C?.item === l.it) P.lockRun('chase'); this.cd = K.again; this.n.caught++;
    S.audio.play('catchpaw'); S.fx.emit('star', _v.set(P.pos.x, 1.2, P.pos.z), 14, { speed: 3, up: 3 }); S.floatP(L('接住了！', 'Got it!'), 'gold', 1.15); S.hitStop(0.04); P.act('cheer', 0.25);
  }
  _fell(l) {
    const S = this.S, n = Math.round(K.dropCut * 100); this._done(); l.it.q = Math.max(0.3, l.it.q - K.dropCut); l.thrown = false; S.api.chase?.holdItem(false); this.n.fell++;
    S.floatP(L(`掉地上了 -${n}%`, `Dropped it −${n}%`), 'bad', 1.05); S.audio.play('land'); S.hud.flash(); S.fx.emit('dust', _v.set(l.x, 0.1, l.z), 10, { speed: 2 });
  }
  _done() { this.air = null; this._ring(null); }

  // ---------------------------------------------------------------- 飞着的每一步
  flying(l) {
    const S = this.S; this._door(l); const A = this.air;
    if (A && l.it === A.it) {
      const P = S.player, d = Math.hypot(l.x - P.pos.x, l.z - P.pos.z); if (A.van && S.van.enter(l)) { S.api.chase?.holdItem(false); this._done(); return false; } // 抛进车厢：照底座那份装
      if (l.t > 0.3 && d < K.catchR && l.y < 1.75 && !P.grab && !P.held && !P.busy?.lock && S.phase === 'play') { this._catch(l); return true; }
      if (l.y <= 0.06 && l.t > 0.2) this._fell(l); return false;
    }
    const rest = this.packs.get(l.it); if (!rest) return false; follow(S, l, rest); const q = S.van.enter(l);
    if (q) { if (sink(S, l, [{ it: l.it, h: l.h }, ...rest], q, { bounce: !!l.bounce })) { this.packs.delete(l.it); return true; } bounceOff(S, l); return true; }
    if (l.y <= 0.04 && l.t > 0.12) this._spread(l, rest); return false;
  }
  /** 没进：散在一米来宽的地方 */
  _spread(l, rest) {
    const S = this.S, R = S.rng; this.packs.delete(l.it); rest.forEach((e, i) => { const a = (i / rest.length) * 6.28 + R(), s = K.spread * (0.6 + R() * 0.6); S.items.drop(e.it, l.x, 0.15, l.z, l.vx * 0.3 + Math.cos(a) * s * 1.6, 1.6, l.vz * 0.3 + Math.sin(a) * s * 1.6, { h: e.h, hold: 0.5 }); }); S.audio.play('drop');
  }
  /** 扔进还没探开的门：那间翻开 */
  _door(l) { const R = this.S.api.rooms; if (!R?.door) return; const d = R.door(l.x, l.z, 0.7), id = d && (d.room?.id ?? d.room); if (id && d.state !== 'locked' && !R.isOpen(id)) R.reveal(id, 'throw'); }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, T = S.carry.toss, A = this.air; this.cd = Math.max(0, this.cd - dt);
    T.ring.visible = !this.plan || !T.on; if (!T.on) this.plan = false; else if (this.plan) this._ring(T.v.van ? null : this._spot(S.player.pos.x, S.player.pos.z, S.player.yaw)); if (!T.on && !A) this._ring(null); // 往前抛的落点画成地上的圈，半径就是接得住的半径
    if (A) { A.t += dt; this.ring.scale.setScalar(1 + Math.sin(A.t * 14) * 0.05); const l = S.items.loose.find((q) => q.it === A.it); if (l && !A.van) { const t = (l.vy + Math.sqrt(Math.max(0, l.vy * l.vy + 32 * (l.y - 0.1)))) / 16; this._ring({ x: l.x + l.vx * t, z: l.z + l.vz * t }); } /* 半路被墙挡、被蹦床弹了，圈跟着挪 */ if (!l) { S.api.chase?.holdItem(false); this._done(); } }
    if (this.packs.size) for (const [it, rest] of this.packs) { const l = S.items.loose.find((q) => q.it === it); if (!l) { const P = S.player.pos, T = S.api.tiger, i = T?.ate(it) ?? -1; for (const e of rest) if (i >= 0 && T.feed(e.it, i)) S.items.kill(e.h); else S.items.drop(e.it, P.x, 0.5, P.z, 0, 1, 0, { h: e.h }); this.packs.delete(it); } } // 领头那件被老虎吃了，其余的跟着进同一张嘴（八捆正好一口）；它吃不下的、被别的东西拿走的，掉在脚边，不能凭空没了
  }
  label(k) { if (k !== 'throw') return null; const S = this.S, P = S.player, h = P.held; if (h ? h.kind === 'stack' || (h.kind === 'art' && h.item.type === 'trophy') : P.bag.length) return { text: BTN.mitts, ic: 'mitts', busy: this.cd > 0 }; return null; }
}

// 捆货绳：抱着 4 根以上的金塔，走到钱袋、画、珠宝、镇店货旁按住半秒，捆到塔顶一起走（只捆一件，更晃一点）。
// 塔塌了跟着一起摔：画少值 15%，镇店货少值 20%，钱袋珠宝不掉价。放下再抱起还捆着。捆着镇店货被扑：金塔替你挡，那一下不算“货替你挡”。
// 卸车不用管：carry.js 的 _dock 见到 h.top 先卸它。追逐那边靠 S.api.chase.holdItem 知道货还在身上。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { LOOT } from '../../../data/loot.js';
import { lower } from '../../take.js';
import { bungeeCords } from '../../../art/kitWorld.js';
import { onBody, strapCoil, wear } from '../../../art/kitHero.js';

const K = KIT.strap, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _box = new THREE.Box3(), REACH = 1.45, BACK = 1.7;
const SIZE = { coin: [0.5, 0.42, 0.42], jewel: [0.34, 0.24, 0.3] }; // 池子里画的那几种，多大写在这；有模型的当场量

export default class Strap {
  static order = 210;
  constructor(S) { this.S = S; this.top = null; this.tied = null; this.n = { ties: 0, saved: 0 }; }
  build() { const S = this.S; this.coil = wear(S.player.ch, 'hips', strapCoil(), { x: -0.2, y: -0.02, z: -0.14, ry: 0.6 }); this.cords = onBody(S.player.ch, bungeeCords()); this.cords.visible = false; S.scene.add(this.cords); S.warm.push(this.cords); }

  // ---------------------------------------------------------------- 捆
  _ok(type) { const D = LOOT[type]; return !!D && !D.free && (type === 'coin' || D.carry === 'art' || (D.carry === 'bag' && type !== 'cash' && type !== 'brick' && type !== 'token')); }
  /** 够得着的能捆的东西：面前那件优先，没有就找脚边最近的。t.shut = 外头还扣着玻璃罩，拿不出来 */
  _find(t) {
    const S = this.S, p = S.player.pos; if (t?.art && !t.art.taken) return { type: 'painting', art: t.art }; if (t?.trophy && !t.trophy.taken && !t.shut) return { type: 'trophy', prize: t.trophy };
    const l = t?.loose && t.L && !t.L.gone && this._ok(t.L.type) ? t.L : S.items.nearest(p.x, p.z, REACH, (q) => this._ok(q.type)); return l ? { type: l.type, l } : null;
  }
  hold(t) {
    const S = this.S, h = S.player.held; if (h?.kind !== 'stack' || h.top || h.bars.length < K.min || (t && t.rd === 1)) return null; const c = this._find(t); if (!c) return null;
    return { sec: K.hold, verb: L(`把${LOOT[c.type].name}捆到塔顶`, `Strap the ${lower(LOOT[c.type].name)} on top`), sub: L('塔会更晃一点', 'The tower gets wobblier'), ic: 'strap', touch: BTN.strap, done: () => { const f = this._find(t); if (f && S.player.held === h && !h.top) this._tie(h, f); } };
  }
  /** 连塔带货放在地上以后，再按动作键先摞金条：货跟着塔一起回来，别变成只抱走那一件 */
  prompt(t) { const e = this.tied; if (e && t.loose && t.L === e.l && this.S.items.nearest(e.l.x, e.l.z, BACK, (q) => q.type === 'gold')) t.rd = 0; }
  _tie(h, c, again = false) {
    const S = this.S, V = S.level; let item, q; _a.set(0, 0, 0);
    if (c.l) { const l = c.l; S.items.remove(l, true); item = S.take.lock(l.item, 'me'); q = l.h; _a.set(l.x, l.y, l.z); }
    else { const o = c.art || c.prize; o.taken = true; o.mesh.updateWorldMatrix(true, false); _a.setFromMatrixPosition(o.mesh.matrixWorld); S.scene.attach(o.mesh); item = S.take.make(c.type, o.src); q = { type: c.type, mesh: o.mesh }; if (c.prize) S.fx.emit('star', o.top, 18, { speed: 3, up: 3 }); }
    h.top = { item, h: q }; const top = (this.top = { h: h.top, from: _a.clone(), t: 0, s: SIZE[c.type] || SIZE.jewel, c: [0, 0.18, 0], flat: c.type === 'painting' }); this.tied = null; if (q.mesh) this._measure(q.mesh, top);
    if (item.type === 'trophy') S.api.chase?.holdItem(true); S.mult.set('sway', 'strap', K.sway); this.cords.visible = true; this.coil.visible = false; h.vx += (S.rng() - 0.5) * 0.8; h.vz += (S.rng() - 0.5) * 0.8;
    S.player.act('grab', 0.3); S.audio.play('bungee'); if (again) return; S.take.got(item); this.n.ties++; S.floatP(L('捆牢了', 'Strapped down'), 'good', 1.05); if (item.type === 'trophy' && !S.alarm) S.interact.reset();
  }
  _measure(m, top) { const s = m.scale.x || 1; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1); m.updateMatrixWorld(true); _box.setFromObject(m); _box.getSize(_b); top.s = [_b.x, _b.y, _b.z]; _box.getCenter(_b); top.c = [_b.x, _b.y, _b.z]; m.scale.setScalar(s); }
  /** 解下来以后收拾：绳子、晃动、追逐那边 */
  _off() { const S = this.S; this.top = null; this.cords.visible = false; this.coil.visible = true; S.mult.clear('sway', 'strap'); S.api.chase?.holdItem(false); }

  // ---------------------------------------------------------------- 塔出事了
  /** how：topple 塌了 · put 放下 · grab 被抓 · dock 正要装车（引擎自己装，这里不拦） */
  untop(h, how) {
    if (how === 'dock' || !this.top || h.top !== this.top.h) return false; const S = this.S, P = S.player, R = S.rng, { item, h: q } = h.top, put = how === 'put' || how === 'dump'; h.top = null; this._off();
    if (how === 'topple' || how === 'grab') { const cut = item.type === 'trophy' ? K.cutT : LOOT[item.type].carry === 'art' ? K.cut : 0; if (cut) { item.q = Math.max(0.3, item.q - cut); S.floatP(L(`${LOOT[item.type].name}也摔了 -${Math.round(cut * 100)}%`, `The ${lower(LOOT[item.type].name)} fell too −${Math.round(cut * 100)}%`), 'bad', 1); } }
    const a = R() * 6.28, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), l = put ? S.carry._drop(item, how, P.pos.x + fx * 0.75, 0.5, P.pos.z + fz * 0.75, 0, 0, 0, { h: q, hold: 0.7, spin: 0, yaw: P.yaw }) : S.carry._drop(item, how, P.pos.x + Math.cos(a) * 0.3, 1, P.pos.z + Math.sin(a) * 0.3, Math.cos(a) * 1.2, 2, Math.sin(a) * 1.2, { h: q, hold: 0.8, spin: 0, yaw: P.yaw });
    if (put) this.tied = { l, n: Math.min(K.min, h.bars.length) }; return true;
  }
  /** 捆着镇店货被扑中：整座塔朝他倒下去，货好好地落在脚边 */
  caught(g) {
    const S = this.S, P = S.player, h = P.held; if (g.kind === 'dog' || h?.kind !== 'stack' || h.top?.item.type !== 'trophy' || !this.top) return false; const R = S.rng, { item, h: q } = h.top, dx = g.x - P.pos.x, dz = g.z - P.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, n = h.bars.length;
    h.top = null; this._off(); P.held = null; h.bars.forEach((b, i) => { S.items.tint(b.h, null); S.carry._drop(b.it, 'bump', P.pos.x + ux * 0.3, 0.8 + i * 0.12, P.pos.z + uz * 0.3, ux * (2.5 + R() * 2) + (R() - 0.5) * 2, 1 + R() * 1.6, uz * (2.5 + R() * 2) + (R() - 0.5) * 2, { h: b.h, spin: 9, hold: 1.2 }); });
    let a = Math.atan2(-ux, -uz), k = 0; while (k++ < 8 && !S.grid.los(P.pos.x, P.pos.z, P.pos.x + Math.sin(a) * 0.9, P.pos.z + Math.cos(a) * 0.9, 0.25)) a += 0.8; // 挑一个没有墙的方向
    S.carry._drop(item, 'bump', P.pos.x, 0.9, P.pos.z, Math.sin(a) * 0.9, 2.2, Math.cos(a) * 0.9, { h: q, hold: 0.25, spin: 0, yaw: P.yaw });
    S.guards.down(g, K.stun, 'tower', ux * 4.5, uz * 4.5, 2.6); P.inv = Math.max(P.inv, 1.1); S.run.stackFell += n; S.bus.emit('tower:drop', { n }); S.audio.play('goldfall'); S.audio.play('bungee', { rate: 0.8 }); S.engine.shake(0.45); S.hitStop(0.1); S.fx.emit('spark', _a.set(P.pos.x + ux * 0.6, 1.2, P.pos.z + uz * 0.6), 20, { speed: 4, up: 3 }); S.floatP(L('塔替你挡了！', 'The tower took it!'), 'gold', 1.25); this.n.saved++; return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, h = P.held, T = this.top; if (T && h?.top !== T.h) this._off(); // 卸了、扔了
    const e = this.tied; if (e) { if (e.l.gone) this.tied = null; else if (h?.kind === 'stack' && !h.top && h.bars.length >= e.n && Math.hypot(e.l.x - P.pos.x, e.l.z - P.pos.z) < BACK && !P.grab) this._tie(h, { type: e.l.type, l: e.l }, true); }
    if (!this.top) return; const t = this.top, q = t.h.h, n = h.bars.length; t.t = Math.min(1, t.t + dt * 4.5); S.carry._barPos(h, n, _a); const f = 0.5, yaw = P.yaw, lx = (h.tx * Math.cos(yaw) - h.tz * Math.sin(yaw)) * f, lz = (h.tx * Math.sin(yaw) + h.tz * Math.cos(yaw)) * f, [w, H, D] = t.s, [cx, cy, cz] = t.c, y0 = _a.y - 0.065;
    const mid = y0 + (t.flat ? D : H) / 2; let x = _a.x, y = y0, z = _a.z, pitch = lz; if (t.flat) { pitch = -Math.PI / 2 + lz; x -= cx * Math.cos(yaw) - cy * Math.sin(yaw); z -= -cx * Math.sin(yaw) - cy * Math.cos(yaw); y = mid - cz; } else if (q.mesh) y = y0 - (cy - H / 2);
    if (t.t < 1) { const k = t.t; _b.lerpVectors(t.from, _a.set(x, y, z), k); x = _b.x; y = _b.y + Math.sin(k * Math.PI) * 0.5; z = _b.z; } S.items.place(q, x, y, z, yaw, pitch, -lx, 1);
    const c = this.cords; c.visible = t.t >= 0.8; c.position.set(_a.x, mid, _a.z); c.rotation.set(lz, yaw, -lx, 'YXZ'); c.scale.set(w * 1.04, (t.flat ? D : H) * 1.06, (t.flat ? H : D) * 1.04);
  }
}

// 第五章的“金猫”：皇家博物馆的图纸上标着它，就摆在巨像厅，三米四高，金光闪闪。用绞盘照平时拖金像那套拖出来：挂钩、中间卡两次、去踹一脚，一路都有巡逻。
// 它是空的：踹上去“咚”一声，底下写着“旅游纪念品”（回街那段演出在 street/show/install.js）。一分钱不值，不占格，绑在车顶带回家。没有绞盘也照样给一个。
// 猫头门今晚还睡着，所以这份继承平日那扇门；拖和卡住全走 heavy.js，这里只管摆在哪、挂钩的提示、卡在哪两处、装上车
import { L } from '../../i18n.js';
import { FEEL } from '../../data/tune.js';
import { goldCat } from '../../art/goldcat.js';
import { caster } from '../../art/carkit.js';
import CatGate from './base.js';
import * as THREE from 'three';

const R = 1.35, ROUTE = [1.3, 1.05, 0.78], JAMS = [0.3, 0.64], ROOF = 0.5, NEAR = 7, _p = { x: 0, z: 0 }, _a = new THREE.Vector3(), _b = new THREE.Vector3(); // 站着占多粗；找路从宽到窄试几次；走到几成的地方卡住；绑上车顶缩到多小；几米内算看清楚了

export default class FakeCat extends CatGate {
  constructor(S) { super(S); this.fake = true; this.s = null; this.kT2 = 0; this.n = { jam: 0, kick: 0 }; }
  build() {
    super.build(); const S = this.S, H = S.heavy, at = this._where(); this.cat = goldCat({ k: 0.7 }); const mesh = this.cat.root, yaw = 0; mesh.traverse((o) => { o.castShadow = false; }); mesh.add(caster('fakecat', { w: 1.05, y0: 0.05, y1: 1.7, zf: 0.85, zb: -0.95 }, { w: 0.8, y0: 1.7, y1: 3.3, zf: 0.6, zb: -0.6 })); mesh.position.set(at.x, 0, at.z); mesh.rotation.y = yaw; S.level.root.add(mesh); S.areas?.own?.(mesh, at.x, at.z); S.warm.push(mesh); this.cat.light('eye', 0.9); // 影子用两块方盒子顶（caster）：会动的皮肤画影子要另编一个着色器
    const it = S.take.lay('part', { kind: 'big', how: 'cat' }); it.part = 'fake'; it.q = undefined; const c = { x: at.x, z: at.z, r: R, h: 3.4, on: true, tag: 'statue' }, s = (this.s = { x: at.x, z: at.z, yaw, mesh, c, src: null, it, state: 'idle', fake: true }); c.owner = s; S.grid.circles.push(c); S.level.statues.push(s); S.refreshPaths();
    if (!H.has) { H.has = true; H.hook.visible = H.drum.visible = true; } this._targets(H); const attach = H.attach.bind(H), load = H._loadStatue.bind(H), kick = H.kick.bind(H); // 挂上、踹开、装车这三下，轮到它的时候换成自己的
    H.attach = (o) => { attach(o); if (o === s) this._hooked(H.drag.find((d) => d.s === s)); }; H.kick = (o) => { const jam = o.state === 'jam'; kick(o); if (o === s && jam) this._kicked(); }; H._loadStatue = (d) => (d.s === s ? this._load(d) : load(d));
  }
  /** 摆在图纸标着金像的那间大厅：从正中往外找，要站得下，还要拖得出来 */
  _where() {
    const S = this.S, G = S.grid, V = G.van, hall = S.areas.rooms.find((r) => r.id === 'B') || S.areas.rooms[0], q0 = hall || { x0: G.X(1), x1: G.X(G.W - 2), z0: G.Z(1), z1: G.Z(G.H - 2) }, cx = (q0.x0 + q0.x1) / 2, cz = (q0.z0 + q0.z1) / 2, list = []; for (let z = Math.ceil(q0.z0); z < q0.z1; z += 0.5) for (let x = Math.ceil(q0.x0); x < q0.x1; x += 0.5) list.push({ x, z, d: Math.hypot(x - cx, z - cz) }); list.sort((a, b) => a.d - b.d);
    for (const r of ROUTE) { let tries = 0; for (const q of list) { _p.x = q.x; _p.z = q.z; if (G.resolve(_p, r + 0.35)) continue; if (hall && S.areas.at(q.x, q.z) !== hall) continue; if (G.path(q.x, q.z, V.x + 0.55, V.rear + 1.4, r)) return q; if (++tries > 12) break; } } return { x: cx, z: cz };
  }
  _targets(H) {
    const S = this.S, s = this.s, P = () => S.player; if (!S.interact.list.some((t) => t.kind === 'hook')) S.interact.add({ x: H.anchor.x + 0.5, z: H.anchor.z + 0.5, y: 1.7, r: 1.5, pri: 0.4, kind: 'hook', mode: 'tap', ic: 'winch', touch: L('取钩', 'Hook'), ready: (t) => { if (P().held || H.drag.length >= H.lines || s.state !== 'idle') return 0; t.verb = L('拉出钢索钩', 'Pull out the hook'); t.sub = L('挂到金猫上', 'Put it on the golden cat'); t.val = 0; return 1; }, down: () => H.takeHook() });
    S.interact.add({
      get x() { return s.x; }, get z() { return s.z; }, y: 3.6, r: R + 1.25, kind: 'statue', ic: 'winch', touch: L('挂上', 'Hook up'), s,
      ready: (t) => {
        const h = P().held; if (s.state === 'loaded') { t.gone = true; return 0; } t.val = 0; t.busy = false;
        if (s.state === 'jam') { if (h?.drive) return 0; t.mode = 'tap'; t.pri = 1; t.verb = L('踹一脚！', 'Kick it!'); t.sub = L('钢索卡住了', 'The cable is stuck'); t.touch = L('踹！', 'Kick!'); return 1; }
        t.pri = 0; if (s.state !== 'idle') return 0; t.mode = 'hold'; t.touch = L('挂上', 'Hook up'); if (h?.kind === 'hook') { t.verb = L('挂上钢索钩', 'Hook it up'); t.sub = L('比看着轻多了……', 'Lighter than it looks...'); return 1; }
        if (h) return S.alarm ? 0 : S.interact.busy(t, 0); t.verb = L('就是它！先去车尾取钩', "That's it! Get the hook first"); t.sub = L('钢索在面包车后面', "It's at the back of the van"); return 2;
      },
      down: (t) => { if (s.state === 'jam') H.kick(s); else t.prog = 0; }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { if (s.state !== 'idle' || P().held?.kind !== 'hook') return; t.sec = FEEL.hook; t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / t.sec; P().act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; H.attach(s); } },
    });
  }
  /** 挂上了：走宽的那条路，卡在说好的两处 */
  _hooked(d) {
    if (!d) return; const S = this.S, s = this.s, a = S.heavy.anchor; for (const r of ROUTE) { const p = S.grid.path(s.x, s.z, a.x, a.z + 1, r); if (p) { d.path = p.slice(1).concat({ x: a.x, z: a.z }); break; } }
    let len = 0, q = s; for (const o of d.path) { len += Math.hypot(o.x - q.x, o.z - q.z); q = o; } d.len = len; d.jams = this.left?.slice() || JAMS.slice(); if (this.left) d.done = 0; if (!this.told) { this.told = true; S.ui.toast(L('跟着它走，卡住了就踹一脚', 'Walk with it. Kick it when it sticks'), 'gold', 3000); }
  }
  /** 踹上去是空的：先埋一声 */
  _kicked() { const S = this.S; this.n.kick++; S.audio.play('hollowcat', { vol: 0.4, rate: 1.15 }); this.cat.kick(1.4); if (this.n.kick === 1) S.floatP(L('咚？', 'Bonk?'), 'info', 1.2); }
  _load(d) {
    const S = this.S, s = this.s, V = S.van.at, m = s.mesh; S.heavy.unhook(d); s.state = 'loaded'; s.c.on = false; S.refreshPaths(); _b.copy(m.position); S.scene.attach(m); this.fly = 1; S.van.load(s.it, { from: _b, h: { type: 'part', mesh: m }, dur: 1, spin: 0, landed: () => { this.fly = 0; m.scale.setScalar(ROOF); S.van.mount(m); } });
    S.run.bigHome = true; S.audio.play('bigload'); S.engine.shake(0.4); S.fx.emit('confetti', _a.set(V.x, 1.8, V.rear + 0.5), 40, { speed: 5, up: 5 }); S.floatV(L('金猫到手！', 'Got the golden cat!'), 'gold', 1.5); S.ui.toast(L('绑好了。回家！', "It's strapped down. Go home!"), 'gold', 2800); S.bus.emit('big:home', { id: 'fakecat' });
  }
  /** 开场一句话。箭头：先指猫，看见了就指钩子，挂上以后指它自己。这一单一直得有人巡逻，没有就补一个 */
  start() {
    const S = this.S, D = S.guards, s = this.s, me = this; let own = null; Object.defineProperty(S.tut, 'goal', { configurable: true, get: () => own || me.goal(), set: (v) => { own = v; } }); S.ui.toast(L('图纸上写着“金猫”，在巨像厅', 'The blueprint says "golden cat". Try the statue hall'), 'gold', 3200);
    if (D.list.some((g) => g.way && g.state === 'patrol')) return; const a = S.heavy.anchor, p = S.grid.path(s.x, s.z, a.x, a.z + 3, 0.42); if (p?.length > 1) { const q = p[Math.min(p.length - 1, 1 + (p.length >> 1))]; D.spawn('guard', q.x, q.z, { state: 'patrol', way: [{ x: q.x, z: q.z }, { x: p[1].x, z: p[1].z }] }); }
  }
  goal() { const s = this.s, P = this.S.player, a = this.S.heavy.anchor; if (!s || s.state === 'loaded') return null; if (s.state === 'jam') return { x: s.x, z: s.z, y: 3.7, ic: 'hammer' }; if (s.state === 'drag') return null; if (P.held?.kind === 'hook' || !this.seen) return { x: s.x, z: s.z, y: 3.7, ic: 'cat' }; return { x: a.x + 0.5, z: a.z + 0.5, y: 1.7, ic: 'winch' }; }
  /** 没装上就想走：说一声 */
  prompt(t) { if (t.kind === 'leave' && this.s?.state !== 'loaded' && t.rd === 1) t.sub = L('金猫还没上车', 'The golden cat is not loaded'); }
  update(dt) {
    super.update(dt); const S = this.S, s = this.s, P = S.player.pos; if (!s) return; this.cat.tick(dt); if (this.fly) { this.fly = Math.max(0.001, this.fly - dt); s.mesh.scale.setScalar(ROOF + (1 - ROOF) * this.fly); } if (s.state === 'loaded') return;
    const d = Math.hypot(P.x - s.x, P.z - s.z); if (!this.seen && d < NEAR && S.grid.los(P.x, P.z, s.x, s.z, 0.05)) this.seen = true; this.cat.light('gold', 1.15 + Math.sin(S.t * 2.2) * 0.25); if ((this.kT2 -= dt) <= 0 && d < 16) { this.kT2 = 0.5; const a = S.rng() * 6.28; S.fx.emit('star', _a.set(s.x + Math.cos(a) * 1.2, 1 + S.rng() * 2.2, s.z + Math.sin(a) * 1.2), 1, { speed: 0.4, up: 0.8 }); }
    if (s.state !== this.was) { // 卡住那一声，把最近巡逻的招过来
      if (s.state === 'jam') { this.n.jam++; let g = null, gd = 16; for (const q of S.guards.list) { const l = Math.hypot(q.x - s.x, q.z - s.z); if (q.state === 'patrol' && !(q.stun > 0) && l < gd) { gd = l; g = q; } } if (g) { S.guards.attract(g, s.x, s.z, 6); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, '?', 'info', 1.6); } } if (this.was === 'drag' && s.state === 'jam') this.left = S.heavy.drag.find((q) => q.s === s)?.jams.slice() || []; this.was = s.state;
    }
  }
  dispose() { super.dispose(); this.cat?.dispose(); }
}

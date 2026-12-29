// 零碎点位在场上的那一半：把 plan 算好的每一处建出来，里头摆上真货；人一伸手就打开，货一件一件飞进背包，拿空了留着拿空的样子。
// 打开很快（NOOK.sec.tap），打开以后不用再按：站在边上就会一直飞，走远了停，剩下的留着回头拿。几个大的（捐款箱、画后暗格……）要按住。
// 摆哪、装什么：game/nooks.js；模型：art/nooks.js；数：tune/rooms.js 的 NOOK。交互目标由 carry.js 的 _targets 挂上。
import * as THREE from 'three';
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { kindOf } from '../data/nooks.js';
import { NOOK } from '../data/tune.js';
import { money, easeOutBack } from '../core/util.js';
import { nookModel } from '../art/nooks.js';
import { toyTier } from '../art/toyShader.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** 打开那一下：[音效, 音量, 音高, 粒子, 几颗, 颜色] */
const POP = {
  drawer: ['open', .6, 1.3], tin: ['clank', .5, 1.5, 'dust', 3], tip: ['clank', .45, 1.8, 'coin', 4], heap: ['paperflip', .8, 1, 'cash', 3], pig: ['glass', .8, .85, 'glass', 12, '#f59aa8'], sofa: ['boing', .5, 1.1, 'dust', 5], vend: ['kick', .9, 1, 'coin', 6],
  jam: ['brick', .5, 1.4, 'confetti', 6, '#fffaf0'], copy: ['click', .7, .7, 'star', 4], cool: ['zsplash', .5, 1.3, 'water', 14], pot: ['slap', .5, .7, 'dust', 9, '#7a5a3a'], file: ['paperflip', .8, .9, 'confetti', 8, '#fffaf0'],
  jbox: ['stepdone', .6, 1.5, 'star', 6], wage: ['paperflip', .8, 1.1, 'confetti', 6, '#c99a5e'], sheet: ['paperflip', .8, .8, 'confetti', 8, '#d9f2c8'], ring: ['boing', .5, 1.3, 'dust', 4], crab: ['slap', .7, 1.3, 'star', 5, '#ff7a5a'],
  bin: ['kick', .5, 1.5, 'confetti', 9, '#fffaf0'], mouse: ['slap', .5, 1.6, 'dust', 6], lost: ['boxhum', .5, 1.4, 'dust', 6], bag: ['paperflip', .7, .7, 'dust', 4], donate: ['lockopen', .8, 1.1, 'coin', 5], brief: ['lockopen', .8, 1.3, 'star', 4], frame: ['open', .8, .8, 'dust', 6], fish: ['zsplash', .8, 1, 'water', 22],
};

const LIVE = new Set(['mouse', 'jbox', 'crab']);

export class Nooks {
  constructor(level) {
    this.V = level; const S = (this.S = level.S); this.list = []; this.t = 0; this.said = new Set();
    for (const n of level.plan.nooks || []) this._put(S, level, n);
    // 架子、展柜、墙上的画也跟着闪，慢一拍：从哪儿进门都是一地亮晶晶。拿空就不闪
    const big = (o, top, left) => ({ x: o.x, z: o.z, top, left, ph: (this.big.length * .618) % 1, tick: -1 }); this.big = []; if (!this.list.length) return; // 没有零碎的地方照旧
    for (const o of level.shelves) this.big.push(big(o, { till: 1.35, cart: 1.1 }[o.kind] || 1.5, () => o.n > 0)); for (const o of level.cases) this.big.push(big(o, 1.35, () => !o.done)); for (const o of level.arts) this.big.push(big(o, 1.7, () => !o.taken));
    for (const u of this.list) if (u.lie) this.big.push(big(u, .25, () => u.laid.some((l) => !l.gone && l.rest)));
  }
  _put(S, V, n) {
    if (n.on && V.mine.has(n.on)) return; // 带着能推走它的道具：那件家具整件归插件
    const m = nookModel(n.kind, { skin: S.run.skin, dark: S.light.L.dark }), src = V._src('nook', n.x, n.z, { nook: n.kind }), c = Math.cos(n.yaw), s = Math.sin(n.yaw); src.room = n.room ?? src.room;
    m.o.position.set(n.x, n.y, n.z); m.o.rotation.y = n.yaw; V.root.add(m.o); S.areas?.own(m.o, n.x, n.z);
    const at = m.slots.map((q) => ({ x: n.x + q.x * c + q.z * s, y: n.y + q.y, z: n.z - q.x * s + q.z * c, yaw: n.yaw + q.yaw, pitch: q.pitch, s: q.s }));
    for (const [type, k] of n.items) V._add(type, k);
    const u = { ...n, K: kindOf(n.kind, n.as), m, src, at, items: [], k: 0, open: false, run: false, acc: 0, got: 0, ph: (this.list.length * .618) % 1, tick: -1, top: n.y + at.reduce((a, q) => Math.max(a, q.y - n.y), .2) };
    if (u.K.lie) { let i = 0; u.laid = []; for (const [type, k] of n.items) for (let j = 0; j < k; j++) { const q = at[i++ % at.length]; u.laid.push(S.items.drop(S.take.lay(type, src), q.x, q.y, q.z, 0, 0, 0, { rest: true, hold: 0, yaw: q.yaw })); } u.lie = true; this.list.push(u); return; } // 本来就躺在地上的货：照平常的扛法拿
    // 看得见的先摆上；装不下的那几件等飞的时候再现身。贵的一处只露一件（一件一千多面，全摆出来一家要多四万面）
    let i = 0, rich = 0; for (const [type, k] of n.items) for (let j = 0; j < k; j++) { const q = at[i], h = q && (type === 'cash' || !rich++) ? (type === 'cash' ? S.items.make(type) : this._lite(type)) : null; if (h) S.items.place(h, q.x, q.y, q.z, q.yaw, q.pitch, 0, q.s); u.items.push({ type, h, q: q || at[i % at.length] }); i++; }
    this.list.push(u);
  }
  /** 露在盒子、抽屉里的那一件值钱货：另开一池，用中档的面数、不投影子。一件一千多面还要在影子里再画一遍，一屏五六件就是三万面，缩在盒子里又看不出差别 */
  _lite(type) {
    const I = this.S.items, key = 'nk_' + type; let p = I.pools[key];
    if (!p) { const was = I.pools[type], hi = toyTier.hi, lod = toyTier.lod; delete I.pools[type]; if (hi) Object.assign(toyTier, { hi: false, lod: .75 }); try { p = I.pools[key] = I.pool(type); } finally { Object.assign(toyTier, { hi, lod }); delete I.pools[type]; if (was) I.pools[type] = was; } for (const q of p.parts) q.im.castShadow = false; }
    return { type, pool: p, i: p.alloc() };
  }
  /** 场上零碎里还剩几件（地上躺着的那几种归散货算） */
  left() { let n = 0; for (const u of this.list) n += u.items.length; return n; }
  /** 挂交互目标。busy：手里占着东西时的灰色提示，和别的货一个口气 */
  targets(I, busy) {
    for (const u of this.list) if (!u.lie) {
      const K = u.K, more = u.reach - NOOK.reach.free, s = Math.sin(u.yaw), c = Math.cos(u.yaw), tap = K.act === 'tap';
      const hold = tap ? {} : { up: (t) => { t.prog = 0; }, hold: (t, dt) => { if (u.run) return; t.prog = u.open ? 0 : (t.prog || 0) + (dt * this.S.player.st.holdRate * this.S.mult.get('act')) / u.sec; this.S.player.act('grab', .1); if (u.open || t.prog >= 1) { t.prog = 0; this.open(u); } } };
      I.add({
        x: u.x, z: u.z, y: u.on ? NOOK.y.host : NOOK.y.free + (u.kind === 'frame' || u.kind === 'fish' ? .5 : 0), r: NOOK.r, kind: 'nook', nook: u, ic: 'bag', touch: K.touch, mode: tap ? 'tap' : 'hold', auto: true, ...hold,
        near: (px, pz) => { const dx = px - u.x, dz = pz - u.z; if (K.back && dx * s + dz * c < -.15) return 99; if ((this.S.areas?.at(px, pz)?.id ?? null) !== (u.room ?? null) && Math.hypot(dx, dz) > .75) return 99; return Math.max(0, Math.hypot(dx, dz) - more); },
        ready: (t) => this._ready(u, t, busy), down: (t) => { if (tap) this.open(u); else t.prog = 0; },
      });
    }
  }
  _ready(u, t, busy) {
    const S = this.S, P = S.player, V = this.V; if (!u.items.length) { t.gone = !u.run; return 0; }
    let v = 0; for (const q of u.items) v += V.val(q.type); if (P.held && !u.hand) return busy(t, v);
    t.busy = false; t.val = v; if (!u.hand && !u.run && !P.canStow(u.items[0].type)) { t.verb = L('背包满了', 'Bag full'); t.sub = L('送回车上', 'Take it to the van'); return 2; }
    t.verb = u.open ? L('拿剩下的', 'Grab the rest') : u.K.verb; t.sub = this._what(u); return 1;
  }
  /** 里头有什么：钞票捆 ×3 · 名表；一拿就响的先说在前头 */
  _what(u) { const n = new Map(); for (const q of u.items) n.set(q.type, (n.get(q.type) || 0) + 1); const w = [...n].map(([k, c]) => LOOT[k].name + (c > 1 ? ` ×${c}` : '')); if (u.K.loud && !u.open) w.unshift(L('会响', 'Loud')); return w.join(' · '); }
  /** 打开（或者回来接着拿） */
  open(u) {
    const S = this.S; if (u.run || !u.items.length) return; u.run = true; u.acc = 0; S.interact.got = true; S.player.act(u.kind === 'vend' || u.kind === 'bin' ? 'kick' : 'grab', .3); if (u.open) return;
    u.open = true; u.wait = u.K.act === 'tap' ? NOOK.sec.tap / Math.max(.2, S.mult.get('act')) : .1; const [snd, vol, rate, fx, n, color] = POP[u.kind] || POP.tin; _a.set(u.x, u.top + .1, u.z);
    S.audio.play(snd, { vol, rate: rate * (.95 + S.rng() * .1) }); if (fx) S.fx.emit(fx, _a, n, { speed: 1.6, up: 2.4, ...(color ? { color } : {}) });
    if (u.K.loud) S.noise(NOOK.loud[u.kind], u.K.loud, { x: u.x, y: u.y, z: u.z }, 'nook'); S.bus.emit('nook', u);
  }
  update(dt) {
    const S = this.S, P = S.player; this.t += dt; if (!P) return;
    for (const u of this.list) {
      if (u.open && u.k < 1) { u.k = Math.min(1, u.k + dt * 3.6); u.m.pose(u.kind === 'pig' || u.kind === 'vend' ? u.k : Math.max(0, easeOutBack(u.k)), this.t); }
      else if (u.kind === 'fish' || (u.open && LIVE.has(u.kind))) u.m.pose(u.k, this.t); // 鱼一直在游；老鼠出来看着你，八音盒里的猫转个不停，螃蟹举着钳子
      if (u.run) this._flow(u, dt, P); if (u.items.length && !u.lie) this._twinkle(u, P, NOOK.glint.beat);
    }
    for (const u of this.big) if (u.left()) this._twinkle(u, P, NOOK.glint.slow);
  }
  /** 一件一件飞出来 */
  _flow(u, dt, P) {
    const S = this.S; if (Math.hypot(P.pos.x - u.x, P.pos.z - u.z) > NOOK.stay + u.reach || S.phase !== 'play') { u.run = false; this._sum(u); return; } if (u.wait > 0) { u.wait -= dt; return; }
    u.acc += dt * S.mult.get('act');
    while (u.items.length) {
      const q = u.items[0], gap = q.type === 'cash' ? NOOK.each : NOOK.dear; if (u.acc < gap) return; u.acc -= gap; _a.set(q.q.x, q.q.y, q.q.z);
      if (u.hand) { u.items.shift(); const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw); if (q.h) S.items.kill(q.h); S.items.drop(S.take.lay(q.type, u.src), u.x + fx * .3, .55, u.z + fz * .3, fx * 1.8, 1.6, fz * 1.8, { hold: .3 }); S.audio.play('drop', { vol: .6 }); continue; }
      if (P.held || !(q.type === 'cash' ? P.room('cash') : P.canStow(q.type))) { u.run = false; if (!P.held) { S.audio.play('bagfull'); S.floatP(L('背包满了！', 'Bag full!'), 'info', .95); } this._sum(u); return; }
      u.items.shift(); const it = S.take.make(q.type, u.src), h = q.h || S.items.make(q.type), dear = q.type !== 'cash'; u.got += S.take.worth(it);
      S.items.launch(h, _a, (o) => P.back(o), { dur: dear ? .42 : .3, arc: (dear ? .9 : .55) + S.rng() * .3, s0: q.q.s, s1: .65, yaw: q.q.yaw, done: (g) => { S.items.kill(g); P.bagPop = 1; } });
      P.stow(it); S.take.got(it); S.hud.pop(); if (dear) { S.audio.play('pickup', { vol: .7, rate: 1.05 }); S.fx.emit('star', _a, 5, { speed: 1.4, up: 2 }); } else { S.carry.comboT = .75; S.carry.combo++; S.audio.play('cash', { rate: 1 + Math.min(1.1, S.carry.combo * .022), vol: .75 }); }
    }
    u.run = false; this._sum(u); if (!u.K.quip || this.said.has(u.kind)) return; this.said.add(u.kind); _b.set(u.x, u.top + 1, u.z); S.ui.floatAt(_b, S.camera, u.K.quip, 'info', .85); // 俏皮话一种一晚只说一回
  }
  _sum(u) { if (u.got) { this.S.floatP(`+${money(u.got)}`, 'good', .95); u.got = 0; } }
  /** 没拿的隔一会儿闪一颗星，老远就看得见；盖着的房间不闪，不替玩家探图 */
  _twinkle(u, P, beat) {
    const S = this.S, n = Math.floor(this.t / beat + u.ph); if (n === u.tick) return; u.tick = n; if (S.phase === 'intro' && S.camera.position.y < 6) return; /* 进场演出的低机位：星星贴着镜头飘会糊住半个画面 */ if (S.areas?.under(u.x, u.z) || Math.hypot(P.pos.x - u.x, P.pos.z - u.z) > NOOK.glint.far) return;
    _a.set(u.x + (S.rng() - .5) * .24, u.top + NOOK.glint.up * .4, u.z); S.fx.emit('star', _a, 1, { speed: 0, up: .35, gravity: 0, size: NOOK.glint.size, life: 1.05 });
  }
}

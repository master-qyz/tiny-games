// 会动的战利品：飞行动画、散落物、抛掷物。小件用实例池，大件用独立网格。
import * as THREE from 'three';
import { LOOT } from '../data/loot.js';
import { TOSS } from '../data/tune.js';
import { clamp, lerp } from '../core/util.js';
import { lootMesh } from '../art/loot.js';
import { ToyMaterial, toyMat, goldMat, cashMat } from '../art/materials.js';
import { InstPool, pose } from './pool.js';
import { rimOf } from './plan.js';
import { tumble } from './spill.js';
import { STEP } from './grid.js';

const CAP = { cash: 620, gold: 420, coin: 48, bond: 40, watch: 40, ledger: 40, diamond: 40, jewel: 30, brick: 64, junk: 64 };
export const POOLED = Object.keys(CAP);
/** 进背包的小件：掉在地上走近就自动捡 */
export const SMALL = new Set(Object.keys(LOOT).filter((t) => LOOT[t].carry === 'bag'));
const RAD = { coin: 0.3, gold: 0.18, cash: 0.14 };
const GRAV = 16, REACH = 1.05, HOP = 0.42, SLIM = TOSS.slim; // SLIM：套住了目标的那一抛，墙角、柱子擦边不算撞
/** 绘制次序：排在玩家剪影(1)之后、本体(2)之前，拿在身前的货才不会被剪影糊成一块 */
export const FRONT = 1.5;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
/** 小件货单独一份玩具材质：停电时只让货自己发亮，不带着家具一起亮 */
const lootMat = new ToyMaterial(); lootMat.userData.shared = true;
const GLOW = [[goldMat, goldMat.emissiveIntensity], [cashMat, 0], [lootMat, 0]]; for (const m of [cashMat, lootMat]) { m.emissive.set('#ffb84a'); m.emissiveIntensity = 0; }

export class Items {
  constructor(S) {
    this.S = S;
    this.root = new THREE.Group(); S.scene.add(this.root);
    this.pools = {};
    this.fly = []; this.loose = []; this._id = 1;
    this.pool('cash'); this.pool('gold'); // 不变色 / 会变色两种着色器都赶在转场黑幕里编好
  }
  // 盒里露着的小件单独用一池，最多用中档模型，不再投一次影子；同种散货照旧
  pool(type, lite = false) {
    const key = lite ? 'nk_' + type : type; if (this.pools[key]) return this.pools[key]; const t = lootMesh(type, { skin: this.S.run.skin, lite }); t.traverse((o) => { if (o.material === toyMat) o.material = lootMat; });
    const pool = this.pools[key] = new InstPool(t, CAP[type], this.root, { cast: !lite, order: FRONT, cull: true, tint: type === 'gold' });
    if (!lite && this.S.level?.blocks && t.geometry?.userData.sack) {
      const { im } = pool.parts[0], g = im.geometry, before = im.onBeforeShadow, after = im.onAfterShadow;
      im.onBeforeShadow = () => { before(); g.setDrawRange(0, g.userData.sack); };
      im.onAfterShadow = () => { after(); g.setDrawRange(0, Infinity); };
    }
    return pool;
  }
  /** 值钱的小件自己发亮：1 = 平常，1.8 = 停电时那么亮。离场恢复 */
  rim(k = 1) { for (const [m, base] of GLOW) m.emissiveIntensity = base + (k - 1) * 0.42; }

  // ---------- 句柄：统一实例 / 网格 ----------
  make(type, opt = {}) {
    if (CAP[type]) { const pool = this.pool(type, opt.lite); return { type, pool, i: pool.alloc() }; }
    const mesh = opt.look?.() || lootMesh(type, { skin: this.S.run.skin, seed: opt.seed ?? 0 }); // look：插件自己的样子
    this.root.add(mesh);
    return { type, mesh };
  }
  /** 摆一件。那间房还盖着时，位姿先交给 S.areas 记下，画成零；翻开时由 rooms 插件照记下的放回去 */
  place(h, x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1, sy = s) {
    const A = this.S.areas; if (!h.above && A?.under(x, z)) { if (!A.gate(h, [x, y, z, yaw, pitch, roll, s, sy])) s = sy = 0; } else if (h.fa) h.fa = null;
    if (h.pool) h.pool.set(h.i, pose(x, y, z, yaw, pitch, roll, s, sy));
    else { h.mesh.position.set(x, y, z); h.mesh.rotation.set(pitch, yaw, roll, 'YXZ'); h.mesh.scale.set(s, sy, s); }
  }
  tint(h, c) { h.pool?.tint(h.i, c); }
  kill(h) { if (!h || h.dead) return; h.dead = true; if (h.pool) h.pool.release(h.i); else h.mesh.removeFromParent(); }

  // ---------- 飞行 ----------
  /** from: Vector3；to: Vector3 | (out)=>void（目标可移动）；done(h) 决定去留 */
  launch(h, from, to, { dur = 0.4, arc = 1, spin = 1, spinSign = null, s0 = 1, s1 = 1, yaw = 0, delay = 0, done = null, ease = 1, mouth = null, out = false, path = null, draw = null } = {}) {
    this.fly.push({ h, a: from.clone(), to, dur, arc, spin: spin * (spinSign ?? (this.S.rng() < 0.5 ? -1 : 1)), s0, s1, yaw, t: -delay, done, ease, mouth, out, path, draw });
    if (delay <= 0) this.place(h, from.x, from.y, from.z, yaw, 0, 0, s0);
  }

  /** 从半空摘下来：不再往原来的地方飞，也不叫 done。东西归叫的人 */
  unfly(h) { const i = this.fly.findIndex((f) => f.h === h); if (i >= 0) { this.fly[i] = this.fly[this.fly.length - 1]; this.fly.pop(); } }

  // ---------- 散落 ----------
  /** 在地上放 / 抛出一件货。item 是 S.take 造的那个对象，捡起来还是它。L.wall：碰过墙或家具；L.it 就是 item */
  drop(item, x, y, z, vx = 0, vy = 0, vz = 0, o = {}) {
    const h = o.h || this.make(item.type, { seed: item.seed });
    const L = { id: this._id++, item, it: item, type: item.type, h, x, y, z, vx, vy, vz, r: RAD[item.type] || 0.25, yaw: o.yaw ?? this.S.rng() * 6.28, pitch: 0, roll: 0, sp: o.spin ?? 6, rest: false, hold: o.hold ?? 0.5, t: 0, thrown: !!o.thrown, ghost: o.ghost || 0, base: o.base || 0, wall: false };
    if (o.rest) { L.rest = true; L.y = y; L.sp = 0; }
    this.place(h, x, L.y, z, L.yaw);
    this.loose.push(L);
    return L;
  }
  remove(L, keep = false) { const i = this.loose.indexOf(L); if (i >= 0) this.loose.splice(i, 1); L.gone = true; if (!keep) this.kill(L.h); }

  update(dt) {
    const S = this.S;
    // 飞行
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i]; f.t += dt;
      if (f.t < 0) continue;
      const k = clamp(f.t / f.dur, 0, 1), e = f.ease === 1 ? k : k ** f.ease;
      if (typeof f.to === 'function') f.to(_w); else _w.copy(f.to);
      let x = lerp(f.a.x, _w.x, e), z = lerp(f.a.z, _w.z, e), y = lerp(f.a.y, _w.y, e) + Math.sin(k * Math.PI) * f.arc;
      let s = lerp(f.s0, f.s1, k) * (1 + Math.sin(k * Math.PI) * 0.12);
      if (f.path) { f.path(_w, f.a, k); x = _w.x; y = _w.y; z = _w.z; } // 越墙的弧线，终点仍然每帧取
      if (f.mouth) { // 无论飞进还是飞出，过门时沿中线，进厢后再落在货位
        const m = f.mouth, a = f.out ? _w : f.a, b = f.out ? f.a : _w, u = f.out ? 1 - e : e, j = Math.min(1,u / .5), l = clamp((u - .8) / .2,0,1);
        x = lerp(lerp(a.x,m.x,j),b.x,l); y = lerp(lerp(a.y,m.y,j) + Math.sin(j * Math.PI) * f.arc,b.y,l);
        z = lerp(lerp(a.z,m.rear + Math.min(1.55,Math.max(.35,a.z - m.rear)),j),m.rear - .48,clamp((u - .5) / .3,0,1)); z = lerp(z,b.z,l);
        s *= 1 - .58 * j * (1 - l);
      }
      if (f.draw) f.draw(this, f, k, x, y, z, s); // 只接管摆模型，时长、落点、到达回调照旧
      else this.place(f.h, x, y, z, f.yaw + f.spin * k * 3.1, f.spin * k * 5.2 * (1 - k * 0.3), f.spin * k * 2, s);
      if (k >= 1) { this.fly[i] = this.fly[this.fly.length - 1]; this.fly.pop(); if (f.done) f.done(f.h, _w); else this.kill(f.h); }
    }
    // 散落
    const g = S.grid;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const L = this.loose[i]; L.t += dt; if (L.hold > 0) L.hold -= dt;
      if (L.rest) continue;
      if (L.spill && !L.hop) { tumble(this, L); continue; }
      if (L.hop) { const q = L.hop, k = Math.min(1, (q.t += dt / HOP)); L.x = lerp(q.x, q.tx, k); L.z = lerp(q.z, q.tz, k); L.y = Math.sin(k * Math.PI) * 1.5; if (k >= 1) { L.hop = null; L.y = 0; L.rest = true; S.itemBounce?.(L, 3); this._landed(L); } this.place(L.h, L.x, L.y, L.z, L.yaw); continue; }
      const n = Math.ceil((Math.hypot(L.vx, L.vz) * dt) / 0.2) || 1, h = dt / n;
      for (let s = 0; s < n && !L.gone; s++) {
        L.vy -= GRAV * h; L.x += L.vx * h; L.y += (L.vy + (L.goal ? 0.5 * GRAV * h : 0)) * h; L.z += L.vz * h; // 套住了目标的：和画出来的那条弧线分毫不差
        if (L.thrown && S.carry.projectile(L, h)) break;
        _v.set(L.x, 0, L.z);
        if (L.ghost > 0) L.ghost -= h; else if (g.resolve(_v, L.goal ? SLIM : L.r, { y: Math.max(0, L.y), circles: L.y < 1 })) {
          const vn = L.vx * g.nx + L.vz * g.nz; if (vn < 0) { L.wall = true; if (L.goal?.g) L.goal = null; } // 半路撞了墙就别再往人身上拐：一直拐会从墙里挤过去
          if (vn < 0) { L.vx -= vn * g.nx * 1.45; L.vz -= vn * g.nz * 1.45; if (vn < -2.5) S.itemBounce?.(L, -vn); }
        }
        L.x = _v.x; L.z = _v.z; if (L.goal?.kind !== 'van') this._fence(L);
        if (L.y <= 0) {
          L.y = 0;
          if (L.vy < -2.2) { S.itemBounce?.(L, -L.vy); L.vy *= L.type === 'coin' ? -0.26 : -0.34; L.sp *= 0.5; } else L.vy = 0;
          const fr = Math.exp(-(L.type === 'coin' ? 3.4 : 6) * h); L.vx *= fr; L.vz *= fr;
        }
      }
      if (L.gone) continue;
      if (L.y <= 0 && L.vy === 0) { // 落地后把翻滚角收平
        const k = 1 - Math.exp(-14 * dt); L.pitch += (Math.round(L.pitch / Math.PI) * Math.PI * (L.type === 'coin' ? 2 : 1) - L.pitch) * k; L.roll *= 1 - k;
        if (Math.hypot(L.vx, L.vz) < 0.12 && L.t > 0.3) { L.pitch = L.roll = 0; this._settle(L); }
      } else { L.pitch += L.sp * dt; L.yaw += L.sp * 0.4 * dt; }
      if (L.type === 'coin') L.pitch *= L.y <= 0 ? 1 - Math.min(1, dt * 8) : 1;
      if (L.draw) L.draw(this, L); else this.place(L.h, L.x, L.y, L.z, L.yaw, L.pitch, L.roll);
    }
    S.carry.toss.juice.late(dt); // 保安这会儿都动完了：拖尾、帽子、坐地上抱钱袋
  }
  /** 停稳。停在人够不着的缝里（雕塑背后、花坛和墙之间）就再蹦一下，落到最近一处走得到的空地 */
  _settle(L) {
    L.rest = true; const S = this.S, f = S.crew?.field(), G = S.grid; if (!f) return this._landed(L);
    const { NW, NH } = f.nav, i0 = Math.round((L.x - G.ox) / STEP), j0 = Math.round((L.z - G.oz) / STEP); let b = null, bd = 1e9;
    for (let j = Math.max(0, j0 - 7); j <= Math.min(NH - 1, j0 + 7); j++) for (let i = Math.max(0, i0 - 7); i <= Math.min(NW - 1, i0 + 7); i++) {
      if (f[j * NW + i] >= 1e8) continue; const x = G.ox + i * STEP, z = G.oz + j * STEP, d = Math.hypot(x - L.x, z - L.z); if (d < bd) { bd = d; b = { x: L.x, z: L.z, tx: x, tz: z, t: 0 }; }
    }
    if (b && bd > REACH) { L.rest = false; L.hop = b; } else this._landed(L);
  }
  _landed(L) { const S = this.S; L.goal = null; S.mods.call('landed', L); if (L.aimed) { L.aimed = false; S.bus.emit('miss', { it: L.it }); } } // aimed：瞄着车厢扔的，没进
  /** 飞过外墙墙头的：弹回屋里 */
  _fence(L) {
    for (const f of (this.fence ||= rimOf(this.S.grid))) {
      const u = f.k ? L.x : L.z; if (u < f.a || u > f.b) continue; const pen = L.r - ((f.k ? L.z : L.x) - f.c) * f.s; if (pen <= 0 || pen > L.r + 0.3) continue; L.wall = true;
      if (f.k) { L.z += pen * f.s; if (L.vz * f.s < 0) L.vz *= -0.45; } else { L.x += pen * f.s; if (L.vx * f.s < 0) L.vx *= -0.45; }
    }
  }
  /** 最近的散落物（按类型过滤） */
  nearest(x, z, r, test) {
    let b = null, bd = r * r;
    for (const L of this.loose) { if (L.hold > 0 || L.y > 0.6 || (test && !test(L))) continue; const d = (L.x - x) ** 2 + (L.z - z) ** 2; if (d < bd) { bd = d; b = L; } }
    return b;
  }
}

// 保安：巡逻视野、警报增援、追击/扑抓（有前摇，可闪避）、眩晕与撞飞
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { buildCharacter } from '../art/characterParts.js';
import { Fan } from './hazards.js';
import { toyTier } from '../art/toyShader.js';
import { TRIAL } from '../trial/flag.js';

const _a = new THREE.Vector3(), _g = { x: 0, z: 0 };

/** 高档里成群的小人（保安、帮手）按中档建模：同屏最多十几个，镜头在二十米外，看不出差别，面数省一半。极致档照旧 */
export const lean = (S, fn) => { const { lod } = toyTier; if (S.engine.tier === 2) toyTier.lod = 0.74; try { return fn(); } finally { toyTier.lod = lod; } };
/** 通用小人移动：朝 (tx,tz) 走，滑墙，遇圆柱障碍侧滑 */
export function moveAgent(S, a, tx, tz, speed, dt, skip = 'door') {
  const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
  const k = d > 0.05 ? speed : 0; a.vx = damp(a.vx, d ? (dx / d) * k : 0, 9, dt); a.vz = damp(a.vz, d ? (dz / d) * k : 0, 9, dt);
  a.x += a.vx * dt; a.z += a.vz * dt;
  _a.set(a.x, 0, a.z);
  if (S.grid.resolve(_a, 0.36, { skip, circles: !a.ghost })) {
    const nx = S.grid.nx, nz = S.grid.nz, tag = S.grid.hitTag, vn = a.vx * nx + a.vz * nz; if (vn < 0) { a.vx -= vn * nx; a.vz -= vn * nz; }
    if (tag === 'pallet' || tag === 'statue') { const s = (a.side ||= Math.random() < 0.5 ? 1 : -1); a.vx += -nz * s * speed * 0.5; a.vz += nx * s * speed * 0.5; }
  }
  a.x = _a.x; a.z = _a.z; const sp = Math.hypot(a.vx, a.vz); if (sp > 0.3) a.yaw = dampAngle(a.yaw, Math.atan2(a.vx, a.vz), 12, dt);
  a.moved = sp; return d;
}

export class Guards {
  constructor(S) {
    this.S = S; this.list = []; this.field = null; this.ft = 0; this.fx = 1e9; this.fz = 1e9; this.wave = 0; this.waveT = 0; this.queue = []; this.pool = [];
    this.base = (4.72 + S.run.bankId * 0.16 + Math.min(1.1, S.run.sec * 0.035)) * S.run.stats.guardSpeed;
    if (S.run.bank.features.includes('patrol')) for (const pts of S.level.map.patrol) { const g = this.spawn('guard', S.grid.X(pts[0][0]), S.grid.Z(pts[0][1])); g.state = 'patrol'; g.way = pts.map(([x, z]) => ({ x: S.grid.X(x), z: S.grid.Z(z) })); g.wi = 1; g.fan = new Fan(S.scene, { range: 6.5, half: 0.46, rays: 14 }); g.see = 0; }
    this._warm();
  }
  /** 趁黑幕把特警和这一关用得到的几种保安长相先建好模（同款有缓存），破门那一刻就只剩复制顶点。不碰随机数，也不进场景 */
  _warm() { lean(this.S, () => { buildCharacter('swat').dispose(); const n = Math.min(10, 4 + this.S.run.bankId + Math.floor(this.S.run.sec / 4)); for (let i = 1; i <= n; i++) buildCharacter('guard', undefined, i).dispose(); }); }
  get alive() { return this.list.length; }
  spawn(kind, x, z) {
    const S = this.S, ch = lean(S, () => createCharacter({ kind, seed: this.list.length + 1 })); S.scene.add(ch.root); ch.root.position.set(x, 0, z);
    const g = { ch, kind, x, z, vx: 0, vz: 0, yaw: 0, state: 'chase', t: 0, stun: 0, y: 0, vy: 0, id: Math.random(), think: Math.random() * 0.3, tx: x, tz: z, speed: 1, cool: 0.4, bored: 0 };
    this.list.push(g); return g;
  }

  // ---------------------------------------------------------------- 增援
  startAlarm() { this.wave = 0; this.waveT = 0.7; for (const g of this.list) if (g.state === 'patrol' || g.state === 'return') this._chase(g); }
  _waveSpawn() {
    const S = this.S, n = this.wave++, b = S.run.bankId, cap = Math.min(10, 4 + b + Math.floor(S.run.sec / 4));
    let k = (n === 0 ? 2 : 1) + (b >= 2 && n > 0 ? 1 : 0) + (n >= 2 ? 1 : 0) + (n >= 5 ? 1 : 0); k = Math.min(k, cap - this.list.length - this.queue.length);
    const swat = clamp((n + b - 2 + S.stars() - 3) * 0.16, 0, 0.7);
    const es = S.level.entries.slice().sort((p, q) => Math.hypot(q.x - S.player.pos.x, q.z - S.player.pos.z) - Math.hypot(p.x - S.player.pos.x, p.z - S.player.pos.z));
    for (let i = 0; i < k; i++) this.queue.push({ t: i * 0.55, kind: Math.random() < swat ? 'swat' : 'guard', e: es[(i + (n === 0 ? 0 : n)) % es.length] });
    if (n > 0 && k > 0) { S.audio.play('guardshout'); S.hud?.alert('wave', n % 2 ? '增援到了！' : '更多保安冲进来了！'); }
    this.waveT = 12 * S.run.stats.waveGap;
  }
  _enter(q) {
    const S = this.S, e = q.e, g = this.spawn(q.kind, e.x - e.s * 0.4, e.z + (Math.random() - 0.5) * 0.7); g.state = 'enter'; g.e = e; g.yaw = Math.atan2(e.s, 0); g.t = 0;
    g.speed = (1 + 0.025 * (this.wave - 1)) * (q.kind === 'swat' ? 1.05 : 0.96 + Math.random() * 0.08);
    if (e.want < 1) { e.want = 1; S.audio.play('doorbang'); S.engine.shake(0.4); S.fx.emit('dust', _a.set(e.x + e.s * 0.6, 0.6, e.z), 16, { speed: 4, up: 2 }); }
    if (TRIAL) S.chase.squad.entered(g, q);
  }
  _chase(g) { g.state = 'alert'; g.t = 0; if (g.fan) g.fan.mesh.visible = false; this.S.audio.play('guardshout'); this.S.ui.floatAt(_a.set(g.x, 2.3, g.z), this.S.camera, '！', 'bad', 2); }

  // ---------------------------------------------------------------- 打击
  stunG(g, dur, vx = 0, vz = 0, vy = 0) { if (g.state === 'gone') return; if (g.kind === 'swat') dur *= 0.6; g.stun = Math.max(g.stun, dur); g.state = 'stun'; g.vx = vx; g.vz = vz; g.vy = Math.max(g.vy, vy); if (vy) g.y = 0.01; if (g.fan) g.fan.mesh.visible = false; }
  hitBy(L, r, dur, text) {
    for (const g of this.list) { if (g.stun > 0 || L.y > 2) continue; if (Math.hypot(g.x - L.x, g.z - L.z) > r) continue; this.stunG(g, dur, L.vx * 0.35, L.vz * 0.35, 3); const S = this.S; S.audio.play('land'); S.audio.play('kick'); S.engine.shake(0.25); S.hitStop(0.06); S.fx.emit('star', _a.set(g.x, 1.5, g.z), 12, { speed: 3, up: 3 }); S.ui.floatAt(_a.set(g.x, 2.4, g.z), S.camera, text, 'good', 1.2); return g; } return null;
  }
  ram(x, z, r, vx, vz, dur) { let n = 0; for (const g of this.list) { if (g.stun > 0.4 || Math.hypot(g.x - x, g.z - z) > r + 0.3) continue; const l = Math.hypot(g.x - x, g.z - z) || 1; this.stunG(g, dur, vx * 1.1 + ((g.x - x) / l) * 3, vz * 1.1 + ((g.z - z) / l) * 3, 5); n++; this.S.fx.emit('star', _a.set(g.x, 1.4, g.z), 10, { speed: 3, up: 3 }); this.S.ui.floatAt(_a.set(g.x, 2.4, g.z), this.S.camera, '撞飞！', 'good', 1.3); } return n; }
  stunArea(x, z, r, dur) { let n = 0; for (const g of this.list) if (Math.hypot(g.x - x, g.z - z) < r) { this.stunG(g, dur); n++; } return n; }
  shove(p, r, dur) { for (const g of this.list) { const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < r) { this.stunG(g, this.S.alarm ? dur : 3.4, (dx / d) * 5.5, (dz / d) * 5.5, 2.2); g.calm = !this.S.alarm; } } }
  near(x, z, r) { for (const g of this.list) if (g.stun <= 0 && g.state !== 'patrol' && Math.hypot(g.x - x, g.z - z) < r) return g; return null; }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, live = S.phase === 'play';
    if (S.alarm && live) {
      if ((this.waveT -= dt) <= 0) this._waveSpawn();
      for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this._enter(this.queue.splice(i, 1)[0]);
    }
    if ((this.ft -= dt) <= 0 && this.list.length) { this.ft = 0.2; if (Math.hypot(P.pos.x - this.fx, P.pos.z - this.fz) > 0.4 || !this.field) { this.fx = P.pos.x; this.fz = P.pos.z; this.field = S.grid.distField(this.fx, this.fz, 0.42, this.field); this.bare = false; } }
    let lunging = 0; for (const g of this.list) if (g.state === 'windup' || g.state === 'lunge') lunging++;
    for (let i = 0; i < this.list.length; i++) {
      const g = this.list[i]; g.t += dt; g.cool = Math.max(0, g.cool - dt); const dx = P.pos.x - g.x, dz = P.pos.z - g.z, d = Math.hypot(dx, dz); let action = 'none', lean = 0;
      if (g.y > 0 || g.vy > 0) { g.vy -= 16 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (g.y === 0) g.vy = 0; }
      const sp = this.base * g.speed;
      if (TRIAL) { const p = S.chase.squad.drive(g, dt, d); if (p) { action = p.action; lean = p.lean; } } // 守门的另有一套
      switch (g.state) {
        case 'enter': moveAgent(S, g, g.e.in.x, g.e.in.z, sp, dt); if (Math.abs(g.x - g.e.x) > 1.35 || g.t > 1.4) g.state = 'chase'; break;
        case 'patrol': this._patrol(g, dt, d); break;
        case 'alert': g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 12, dt); if (g.t > 0.55) { g.state = 'chase'; g.left = S.alarm ? 1e9 : 6; } break;
        case 'chase': {
          if (!live) { g.vx = g.vz = 0; break; }
          if (g.way && !S.alarm && (g.left -= dt) <= 0 && !(d < 5 && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.1))) { g.state = 'patrol'; g.see = 0; g.fan.mesh.visible = true; break; }
          if ((g.think -= dt) <= 0) { // 重新选路：半数保安预判拦截
            g.think = 0.16 + g.id * 0.1; const lead = g.id > 0.5 && d > 3 ? 0.55 : 0; _g.x = P.pos.x + P.vx * lead; _g.z = P.pos.z + P.vz * lead;
            const o = S.grid.los(g.x, g.z, _g.x, _g.z, 0.38) ? _g : S.grid.steer(this.field, g.x, g.z, 0.38, _o, P.pos) || S.grid.steer(this._bare(), g.x, g.z, 0.38, _o, P.pos) ? _o : P.pos; g.tx = o.x; g.tz = o.z;
          }
          moveAgent(S, g, g.tx, g.tz, sp * (P.grab ? 0.3 : 1), dt);
          if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
          if (g.moved < 0.7 && d > 1.7) { g.still = (g.still || 0) + dt; if (g.still > 0.5) { g.side = -(g.side || 1); g.ghost = g.still > 1.1; } } else if (g.moved > 1.6) { g.still = 0; g.ghost = false; } // 被推车堵死就翻过去
          if (d < 1.55 && g.cool <= 0 && P.inv <= 0 && !P.grab && lunging < 2 && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) { g.state = 'windup'; g.t = 0; lunging++; g.wt = 0.26 + (S.grid.isYard(P.pos.x, P.pos.z) ? 0.16 : 0); }
          break;
        }
        case 'windup': g.vx = damp(g.vx, 0, 12, dt); g.vz = damp(g.vz, 0, 12, dt); g.x += g.vx * dt; g.z += g.vz * dt; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 14, dt); lean = -0.35; action = 'grab';
          if (g.t > g.wt) { g.state = 'lunge'; g.t = 0; const l = d || 1, v = Math.max(8.2, P.speed + 3); g.lx = ((dx + P.vx * 0.1) / l) * v; g.lz = ((dz + P.vz * 0.1) / l) * v; S.audio.play('whoosh', { vol: 0.5 }); } break;
        case 'lunge': moveAgent(S, g, g.x + g.lx, g.z + g.lz, Math.hypot(g.lx, g.lz), dt); lean = 0.5; action = 'grab';
          if (d < 0.86 && live && P.caught(g)) { g.state = 'recover'; g.t = 0; } else if (g.t > 0.24) { g.state = 'recover'; g.t = 0; S.puff(_a.set(g.x, 0, g.z), 4); } break;
        case 'recover': g.vx = damp(g.vx, 0, 8, dt); g.vz = damp(g.vz, 0, 8, dt); g.x += g.vx * dt; g.z += g.vz * dt; lean = 0.7 * (1 - clamp(g.t / 0.75, 0, 1)); if (g.t > 0.75) { g.state = 'chase'; g.cool = 0.35; } break;
        case 'stun': g.stun -= dt; { const f = Math.exp(-(g.y > 0 ? 0.6 : 5) * dt); g.vx *= f; g.vz *= f; g.x += g.vx * dt; g.z += g.vz * dt; _a.set(g.x, 0, g.z); S.grid.resolve(_a, 0.36, { skip: 'door', circles: false }); g.x = _a.x; g.z = _a.z; } if (g.stun <= 0) { g.stun = 0; g.t = 0; g.cool = 0.3; if (g.way && !S.alarm && g.calm) { g.state = 'patrol'; g.see = -1.5; g.think = 0; } else g.state = g.way && !S.alarm ? 'alert' : 'chase'; g.calm = false; } break;
        default:
      }
      // 互相推开
      if (g.state !== 'stun') for (let j = i + 1; j < this.list.length; j++) { const o = this.list[j], ex = o.x - g.x, ez = o.z - g.z, e = ex * ex + ez * ez; if (e < 0.72 && e > 1e-6) { const l = Math.sqrt(e), p = (0.85 - l) * 0.5; g.x -= (ex / l) * p; g.z -= (ez / l) * p; if (o.state !== 'stun') { o.x += (ex / l) * p; o.z += (ez / l) * p; } } }
      const r = g.ch.root; r.position.set(g.x, g.y, g.z); r.rotation.y = g.yaw;
      g.ch.animate(dt, { speed: g.state === 'stun' ? 0 : Math.hypot(g.vx, g.vz), carry: 'none', action, stun: g.state === 'stun', scared: false, lean });
    }
  }
  /** 路被钞票垛堵死时用的场：当它不存在，走到跟前再翻过去 */
  _bare() { if (!this.bare) { this.bare = true; this.field2 = this.S.grid.distField(this.fx, this.fz, 0.42, this.field2, true); } return this.field2; }
  _patrol(g, dt, d) {
    const S = this.S, P = S.player, w = g.way[g.wi];
    if (g.wait > 0) { g.wait -= dt; g.vx = g.vz = 0; g.yaw += Math.sin(g.wait * 2.6) * 1.1 * dt; }
    else {
      if ((g.think -= dt) <= 0) { g.think = 0.5; if (!w.f || w.ver !== S.grid.ver) { w.ver = S.grid.ver; w.f = S.grid.distField(w.x, w.z, 0.42, w.f); } S.grid.steer(w.f, g.x, g.z, 0.38, _o, w); g.tx = _o.x; g.tz = _o.z; }
      moveAgent(S, g, g.tx, g.tz, 1.9, dt); if (Math.hypot(g.x - w.x, g.z - w.z) < 0.7) { g.wi = (g.wi + 1) % g.way.length; g.wait = 1 + g.id; g.think = 0; } else if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
    }
    g.fan.mesh.visible = true; g.fan.update(S.grid, g.x, g.z, g.yaw);
    const see = S.phase === 'play' && !P.grab && P.inv <= 0 && (g.fan.sees(S.grid, g.x, g.z, g.yaw, P.pos.x, P.pos.z) || (d < 1.3)); g.see = g.see < 0 ? Math.min(0, g.see + dt) : clamp(g.see + (see ? dt : -dt), 0, 1); g.fan.mat.color.setRGB(1, 0.84 - Math.max(0, g.see) * 1.6, 0.42 - Math.max(0, g.see)); if (g.see > 0.32 + Math.min(d, 7) * 0.05) { // 越远反应越慢，给人闪开的机会
      this._chase(g); S.noise(3, '被巡逻发现', P.pos); }
  }
}
const _o = { x: 0, z: 0 };

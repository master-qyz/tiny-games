// 机关：摄像头扇形光锥、激光、闸门钻机、警报灯光；没有道具插件时的那颗闪光弹
import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/util.js';
import { securityCam, laserPost, drillRig, flashbang } from '../art/props.js';
import { HAZARD, TIME } from '../data/tune/heist.js';
import { KIT } from '../data/tune/kit.js';
import { L, secs } from '../i18n.js';

const _a = new THREE.Vector3();
const DIR = { N: Math.PI, E: Math.PI / 2, S: 0, W: -Math.PI / 2 };

/** 贴地的扇形光锥，会被墙挡住 */
export class Fan {
  constructor(scene, { range = 8, half = 0.42, color = '#ffd76a', opacity = 0.3, rays = 18 } = {}) {
    Object.assign(this, { range, half, rays }); const n = rays + 1;
    this.pos = new Float32Array((n + 1) * 3); const col = new Float32Array((n + 1) * 4), idx = []; this.col = col;
    for (let i = 0; i <= n; i++) { col.set([1, 1, 1, i === 0 ? 1 : 0.25], i * 4); if (i > 0 && i < n) idx.push(0, i, i + 1); }
    const g = (this.geo = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  update(grid, x, z, yaw, y = 0.04) {
    const P = this.pos; P[0] = x; P[1] = y; P[2] = z;
    for (let i = 0; i <= this.rays; i++) { const a = yaw - this.half + (2 * this.half * i) / this.rays, d = cast(grid, x, z, Math.sin(a), Math.cos(a), this.range), k = (i + 1) * 3; P[k] = x + Math.sin(a) * d; P[k + 1] = y; P[k + 2] = z + Math.cos(a) * d; }
    this.geo.attributes.position.needsUpdate = true;
  }
  sees(grid, x, z, yaw, px, pz) { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); return d < this.range + 0.2 && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < this.half + 0.25 / Math.max(1, d) && grid.los(x, z, px, pz, 0.02, { h: 1.2 }); }
}
function cast(grid, x, z, dx, dz, max) {
  let t = max;
  for (const s of grid.solids) {
    if (!s.on || s.h < 1.2) continue; let t0 = 0, t1 = t, ok = true;
    for (let k = 0; k < 2 && ok; k++) { const o = k ? z : x, d = k ? dz : dx, lo = k ? s.z0 : s.x0, hi = k ? s.z1 : s.x1; if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) ok = false; } else { let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) ok = false; } }
    if (ok && t0 > 0.05) t = Math.min(t, t0);
  }
  return t;
}

export class Hazards {
  constructor(S) {
    this.S = S; this.cams = []; this.lasers = []; this.seen = 0; this.on = true; this.flashes = (S.run.kit?.tool ?? 'flash') === 'flash' ? S.run.stats.flashN ?? KIT.flash.n : 0; this.bangs = [];
    this._cams(); this._lasers(); this._gates();
  }
  /** 总闸：停电、关灯展厅时摄像头和激光全灭 */
  power(on) { this.on = !!on; }
  /** 这样东西所在的房间还盖着：不画，也不判 */
  _lid(o) { return !!o.room && this.S.api?.rooms?.isOpen(o.room) === false; }
  // ---------------------------------------------------------------- 摄像头
  _cams() {
    const S = this.S, g = S.grid, off = !S.run.place.features.includes('camera');
    for (const [cx, cz, d, half, period] of S.level.map.cams) {
      const yaw = DIR[d], w = g.wallNear(Math.round(cx), Math.round(cz), { N: 'S', S: 'N', E: 'W', W: 'E' }[d] + 'NWES') || { dx: 0, dz: -1, off: 1.65, h: 1.25 };
      const x = g.X(cx) + w.dx * (w.off + 0.1), z = g.Z(cz) + w.dz * (w.off + 0.1), o = securityCam(); o.position.set(x, w.h > 2 ? 1.9 : w.h - 0.02, z); if (w.h > 2) { o.position.x -= w.dx * 0.25; o.position.z -= w.dz * 0.25; } S.scene.add(o);
      const c = { o, x: g.X(cx) + w.dx * (w.off - 0.15), z: g.Z(cz) + w.dz * (w.off - 0.15), base: yaw, amp: (half * Math.PI) / 180, period, t: S.rng() * period, yaw, off, blind: 0, sees: false, kind: 'cam', range: 8.5, room: S.areas?.at(g.X(cx), g.Z(cz))?.id ?? null, fan: new Fan(S.scene, { range: 8.5, half: 0.36 }) };
      this.cams.push(c); c.o.userData.setLed?.(off ? 'off' : 'green');
    }
  }
  _updCams(dt) {
    const S = this.S, P = S.player, ratio = S.run.stats.camOff; let any = false;
    for (const c of this.cams) {
      c.blind = Math.max(0, c.blind - dt); c.t += dt * (c.sees ? 0.55 : 1); /* 看到人会放慢，但不会死盯：原地干活也有空档 */ const cyc = 9, far = (c.fan.range = S.vis(c)), dead = c.off || !this.on || S.alarm || c.blind > 0 || !(far > 0.3) || this._lid(c) || (ratio > 0 && (S.t + c.period * 3) % cyc < cyc * ratio);
      c.yaw = c.base + Math.sin((c.t / c.period) * 6.283) * c.amp;
      const hd = c.o.userData.head; if (hd) { hd.rotation.y = c.yaw; hd.rotation.x = dead ? 0.5 : 0.28; }
      if (dead !== c.dead) { c.dead = dead; c.o.userData.setLed?.(dead ? 'off' : 'green'); }
      c.fan.mesh.visible = !dead; let see = false;
      if (!dead) { c.fan.update(S.grid, c.x, c.z, c.yaw); see = S.phase === 'play' && !P.grab && c.fan.sees(S.grid, c.x, c.z, c.yaw, P.pos.x, P.pos.z); }
      if (see !== c.sees) { c.sees = see; c.o.userData.setLed?.(see ? 'red' : 'green'); if (see) { S.audio.play('camera'); } }
      c.hot = damp(c.hot || 0, see ? 1 : 0, 10, dt); c.fan.mat.color.setRGB(1, 0.8 - c.hot * 0.62, 0.36 - c.hot * 0.26); c.fan.mat.opacity = 0.3 + c.hot * 0.28; any ||= see;
    }
    if (any && !this.seen) { S.floatP(L(`被拍到！时间 ×${TIME.seen}`, `On camera! Clock runs ×${TIME.seen}`), 'bad', 1.1); }
    this.seen = any ? 1 : 0; S.hud?.seen(any);
  }
  // ---------------------------------------------------------------- 激光
  _lasers() {
    const S = this.S, g = S.grid, M = S.level.map, trap = (S.run.hand?.rooms || []).flatMap((r, i) => (r.trap && M.rooms[i]?.trap ? [{ ...M.rooms[i].trap, room: r.id }] : [])), list = S.run.place.features.includes('laser') ? [...M.lasers, ...trap] : trap; // 机关房那道：发到这张牌才有，哪一家都算
    if (!list.length) return;
    const beamM = (this.beamM = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 0.35, 0.22) })), geo = new THREE.CylinderGeometry(0.022, 0.022, 1, 6);
    const glowM = (this.glowM = new THREE.MeshBasicMaterial({ color: '#ff3a1e', transparent: true, opacity: 0.32, depthWrite: false }));
    for (const d of list) {
      const a = { x: g.X(d.a[0]), z: g.Z(d.a[1]) }, b = { x: g.X(d.b[0]), z: g.Z(d.b[1]) }, len = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const grp = new THREE.Group(); const pa = laserPost(), pb = laserPost(); pa.position.set(0, 0, -len / 2); pb.position.set(0, 0, len / 2); pb.rotation.y = Math.PI; grp.add(pa, pb);
      const beams = new THREE.Group(), hs = pa.userData.heights || [0.35, 0.75, 1.15];
      for (const h of hs) { const m = new THREE.Mesh(geo, beamM); m.rotation.x = Math.PI / 2; m.scale.y = len - 0.2; m.position.y = h; beams.add(m); }
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, len), glowM); gl.rotation.x = -Math.PI / 2; gl.position.y = 0.035; beams.add(gl);
      grp.add(beams); grp.rotation.y = yaw; const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2; grp.position.set(cx, 0, cz); S.scene.add(grp);
      if (d.mode === 'sweep') { // 地轨
        const w = Math.abs(d.dx) * 4 + 0.3, h = Math.abs(d.dz) * 4 + 0.3, rm = new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 0.7 });
        for (const e of [a, b]) { const r = new THREE.Mesh(new THREE.BoxGeometry(d.dx ? w : 0.12, 0.03, d.dz ? h : 0.12), rm); r.position.set(e.x, 0.02, e.z); r.receiveShadow = true; S.scene.add(r); }
      }
      this.lasers.push({ d, grp, beams, cx, cz, len, yaw, on: true, cd: 0, kind: 'laser', room: d.room ?? S.areas?.at(cx, cz)?.id ?? null, ux: Math.sin(yaw), uz: Math.cos(yaw) });
    }
  }
  _updLasers(dt) {
    const S = this.S, P = S.player, off = S.alarm || !this.on;
    for (const l of this.lasers) {
      const lid = this._lid(l), dead = off || lid; if (l.lid !== lid) { l.lid = lid; l.grp.visible = !lid; }
      const d = l.d; l.cd = Math.max(0, l.cd - dt); let on = !dead, warn = false;
      if (d.mode === 'blink') { const p = d.on + d.off, t = (S.t + (d.phase || 0)) % p; on = on && t < d.on; warn = !dead && t > p - 0.45; }
      else { const w = (S.t / d.period) * 6.283 + (d.phase || 0), k = Math.sin(w), c = Math.cos(w); on = on && c > -0.05; warn = !dead && !on && c > -0.32 && k < 0; l.grp.position.set(l.cx + d.dx * 2 * k, 0, l.cz + d.dz * 2 * k); } // 只有去程通电，回程可以穿过去
      l.on = on; l.beams.visible = on || (warn && Math.sin(S.t * 60) > 0.3); l.beams.scale.setScalar(1); l.beams.children.forEach((m, i) => { if (i < 3) m.scale.x = m.scale.z = on ? 1 + Math.sin(S.t * 30 + i) * 0.15 : 0.35; });
      if (!on || l.cd > 0 || S.phase !== 'play' || P.inv > 0 || P.grab) continue;
      const dx = P.pos.x - l.grp.position.x, dz = P.pos.z - l.grp.position.z, al = dx * l.ux + dz * l.uz, ac = Math.abs(dx * l.uz - dz * l.ux);
      if (Math.abs(al) < l.len / 2 && ac < 0.34) { l.cd = 1.4; S.audio.play('laser'); S.engine.shake(0.4); S.hud?.hurt(); S.fx.emit('spark', _a.set(P.pos.x, 0.8, P.pos.z), 14, { speed: 3.5, up: 3 }); S.noise(HAZARD.laser, L('触发激光', 'Tripped a laser'), P.pos, 'laser'); }
    }
  }
  // ---------------------------------------------------------------- 闸门
  _gates() {
    const S = this.S;
    for (const gt of S.level.gates) {
      gt.rig = drillRig(); gt.rig.visible = false; S.scene.add(gt.rig);
      S.interact.add({
        x: gt.x, z: gt.z, y: 2.7, r: 2.3, kind: 'gate', mode: 'tap', ic: 'drill', touch: L('架钻机', 'Drill'), near: (px, pz) => Math.hypot(Math.max(0, Math.abs(px - gt.x) - 1.4), pz - gt.z),
        ready: (t) => { if (gt.state !== 'shut') { t.gone = true; return 0; } if (S.player.held?.drive) return 0; t.verb = L('架设热熔钻机', 'Set up the thermal drill'); const n = secs(this._drill().toFixed(1)); t.sub = L(`${n}熔开，不用守着`, `Burns through in ${n}. No need to wait`); t.val = 0; return 1; },
        down: () => { gt.state = 'drill'; gt.t = 0; const s = Math.sign(S.player.pos.z - gt.z) || -1; gt.side = s; gt.rig.visible = true; gt.rig.position.set(gt.x, 0, gt.z + s * 0.75); gt.rig.rotation.y = s > 0 ? Math.PI : 0; S.player.act('grab', 0.3); S.audio.play('drill'); S.floatP(L('钻机启动，去干点别的', "Drill's running. Go do something else"), 'good', 0.95); },
      });
    }
  }
  /** 熔开一扇要几秒 */
  _drill() { return this.S.run.stats.drillTime / this.S.mult.get('act'); }
  _updGates(dt) {
    const S = this.S; let lvl = 0;
    for (const g of S.level.gates) {
      if (g.state === 'drill') {
        g.t += dt / this._drill(); const k = Math.min(1, g.t); for (const l of g.leaves) l.userData.burn?.(k); g.rig.userData.spin?.(dt, true); g.rig.position.y = Math.abs(Math.sin(S.t * 44)) * 0.012;
        lvl = Math.max(lvl, clamp(1 - Math.hypot(S.player.pos.x - g.x, S.player.pos.z - g.z) / 26, 0.12, 0.75));
        if ((g.sp = (g.sp || 0) - dt) <= 0) { g.sp = 0.07; S.fx.emit('spark', _a.set(g.x + (Math.random() - 0.5) * 0.2, 0.85, g.z + g.side * 0.2), 3, { speed: 3, up: 2.4 }); if (Math.random() < 0.3) S.fx.emit('smoke', _a, 1, { size: 0.3, up: 0.8 }); } // 粒子
        if (k >= 1) { g.state = 'open'; g.solid.on = false; S.refreshPaths(); g.rig.visible = false; S.audio.play('doorbang'); S.audio.play('stepdone'); S.engine.shake(0.4); S.fx.emit('spark', _a.set(g.x, 1, g.z), 40, { speed: 5, up: 4 }); S.fx.emit('smoke', _a, 8, { size: 0.6 }); S.light.burst(g.x, g.z, g.side, 3.4, 6, 0.75, '#ffb060'); S.hud?.toastGood(L('闸门熔开了！', "Gate's open!")); S.bus.emit('door:open', { id: 'gate', room: null, how: 'drill' }); }
      } else if (g.state === 'open' && g.open < 1) { g.open = Math.min(1, g.open + dt * 1.8); for (const l of g.leaves) l.userData.open(1 - (1 - g.open) ** 3); }
    }
    S.audio.loop('drill', lvl);
  }
  // ---------------------------------------------------------------- 闪光弹：道具键没有插件接的时候才用。mods/kit/flash.js 有了，这里自动让位
  tool() {
    const S = this.S, P = S.player; if (this.flashes <= 0 || this.bangs.length || S.mods.list.some((m) => m.id === 'kit/flash')) return; S.bus.emit('tool', 'flash'); this.flashes--; P.act('throw', 0.25); S.audio.play('throw', { rate: 1.3 });
    const o = flashbang(); for (const m of o.children) m.castShadow = false; /* 飞三分之一秒，不投影：别的东西都合了批，单它一个要投影就得当场编译一个着色器，第一颗会卡一下 */ o.position.set(P.pos.x, 1, P.pos.z); S.scene.add(o); this.bangs.push({ o, t: 0.32, x: P.pos.x + Math.sin(P.yaw) * 0.8, z: P.pos.z + Math.cos(P.yaw) * 0.8 });
  }
  _updBang(dt) {
    const S = this.S;
    for (let i = this.bangs.length - 1; i >= 0; i--) {
      const b = this.bangs[i]; b.t -= dt; const k = 1 - Math.max(0, b.t) / 0.32; b.o.position.set(b.x, 1 - k * 0.9 + Math.sin(k * 3.14) * 0.6, b.z); b.o.rotation.x += dt * 16;
      if (b.t > 0) continue; b.o.removeFromParent(); this.bangs.splice(i, 1);
      S.audio.play('flash'); S.hud?.white(); S.engine.shake(0.55); S.hitStop(0.08); S.fx.emit('spark', _a.set(b.x, 0.6, b.z), 40, { speed: 8, up: 4 }); S.fx.emit('smoke', _a, 10, { size: 0.7, speed: 3 });
      const F = KIT.flash, n = S.guards.stunArea(b.x, b.z, F.r, F.stun, 'flash'); for (const c of this.cams) if (Math.hypot(c.x - b.x, c.z - b.z) < F.r + 2) c.blind = F.cams; if (n) S.floatP(L(`震晕 ${n} 人`, `Stunned ${n}`), 'good', 1.1);
    }
  }
  // ---------------------------------------------------------------- 安保门顶的警灯（全场的旋转红光在 light.js）
  _updLights(dt) {
    const S = this.S, on = S.alarm && S.phase !== 'intro';
    const near = !S.alarm && S.time < 10 ? 0.5 + 0.5 * Math.sin(S.t * 9) : 0;
    for (const e of S.level.entries) e.lamp.emissiveIntensity = on ? 1.4 + 1.6 * (0.5 + 0.5 * Math.sin(S.t * 10 + e.x)) : 0.15 + near * 2;
  }
  update(dt) { this._updCams(dt); this._updLasers(dt); this._updGates(dt); this._updBang(dt); this._updLights(dt); }
}

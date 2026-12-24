// 撤离场景的画面特效：粒子封装、速度线/雨丝、轮胎印、假阴影、地面光斑
import * as THREE from 'three';
import { Particles } from '../art/fx.js';
import { clamp, damp } from '../core/util.js';
import { Pool } from './pool.js';
import { lightPool } from './setpieces.js';

const _p = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Effects {
  constructor(g) {
    this.g = g;
    const low = g.engine.quality === 'low', T = g.track;
    this.track = T;
    this.parts = new Particles(low ? 260 : 520);
    g.scene.add(this.parts.object);
    this._opt = { vel: [0, 0, 0] };
    this._lines(g, low);
    this._skids(g);
    // 车辆假阴影：低画质时是唯一的接地感，高画质时加深轮下
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: low ? 0.55 : 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.blobs = new Pool(g.scene, sh, 48, { cast: false, receive: false });
    // 警灯在地面上的红蓝光斑
    this.red = new Pool(g.scene, lightPool('#ff3a2a', 1, 0.42), 14, { cast: false, receive: false });
    this.blue = new Pool(g.scene, lightPool('#3a7dff', 1, 0.42), 14, { cast: false, receive: false });
    this.warm = new Pool(g.scene, lightPool('#ffcf8a', 1, 0.3), 30, { cast: false, receive: false });
  }
  beginFrame() { this.blobs.begin(); this.red.begin(); this.blue.begin(); this.warm.begin(); }
  endFrame() { this.blobs.end(); this.red.end(); this.blue.end(); this.warm.end(); }
  blob(s, x, y, yaw, w, l) { const k = clamp(1 - y * 0.12, 0.3, 1); this.track.matrix(_m, s, x, 0.035 + (this.g.groundExtra?.(s, x) || 0), yaw, 0, 0, w * 1.35 * k, 1, l * 1.2 * k); this.blobs.push(_m); }
  glow(which, s, x, size, yaw = 0, stretch = 1) { this.track.matrix(_m, s, x, 0.05, yaw, 0, 0, size, 1, size * stretch); this[which].push(_m); }

  /** 在逻辑坐标处喷粒子；drag 为随车速度比例（1 = 与面包车同速） */
  emit(kind, s, x, y, n, { drag = 0.5, side = 0, up, ...o } = {}) {
    const T = this.track, v = this.g.van?.v || 0;
    T.pos(s, x, y, _p);
    const h = T.o.h, f = v * drag, V = this._opt.vel;
    V[0] = Math.sin(h) * f - Math.cos(h) * side; V[1] = o.vy || 0; V[2] = Math.cos(h) * f + Math.sin(h) * side;
    this.parts.emit(kind, _p, n, { floor: T.o.y + 0.02, up, ...o, vel: V });
  }

  // ---------- 速度线与雨 ----------
  _lines(g, low) {
    const n = low ? 60 : 110, rain = g.route.time === 'rain';
    const mk = (count, color, opacity) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
      const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false }));
      m.frustumCulled = false; m.renderOrder = 5; g.camera.add(m);
      return m;
    };
    this.streak = mk(n, '#fff3d6', 0); this.sd = Array.from({ length: n }, () => ({ a: Math.random() * 6.283, r: 2.2 + Math.random() * 6, z: -Math.random() * 60 }));
    if (rain) { this.rain = mk(n * 4, '#d8f0e6', 0.34); this.rd = Array.from({ length: n * 4 }, () => ({ x: (Math.random() - 0.5) * 34, y: Math.random() * 16 - 7, z: -Math.random() * 44 })); }
    this.speedK = 0;
  }
  _updLines(dt) {
    const v = this.g.van.v, top = this.g.van.top0, boost = this.g.van.boosting;
    const k = clamp((v / top - 0.86) * 1.5, 0, 0.55) + (boost ? 0.5 : 0);
    this.speedK = damp(this.speedK, k, 7, dt);
    const m = this.streak; m.material.opacity = this.speedK * 0.62; m.visible = this.speedK > 0.03;
    if (m.visible) {
      const A = m.geometry.attributes.position, P = A.array, len = 1.6 + this.speedK * 7;
      this.sd.forEach((d, i) => {
        d.z += v * 1.5 * dt; if (d.z > -3) { d.z = -52 - Math.random() * 16; d.a = Math.random() * 6.283; d.r = 2.4 + Math.random() * 7; }
        const x = Math.cos(d.a) * d.r, y = Math.sin(d.a) * d.r * 0.8 + 0.6, o = i * 6;
        P[o] = x; P[o + 1] = y; P[o + 2] = d.z; P[o + 3] = x; P[o + 4] = y; P[o + 5] = d.z - len;
      });
      A.needsUpdate = true;
    }
    if (this.rain) {
      const hide = this.g.inTunnel; this.rain.visible = !hide;
      const A = this.rain.geometry.attributes.position, P = A.array;
      this.rd.forEach((d, i) => {
        d.z += v * dt; d.y -= 19 * dt;
        if (d.z > -1 || d.y < -7) { d.z = -4 - Math.random() * 42; d.y = 3 + Math.random() * 8; d.x = (Math.random() - 0.5) * 34; }
        const o = i * 6; P[o] = d.x; P[o + 1] = d.y; P[o + 2] = d.z; P[o + 3] = d.x; P[o + 4] = d.y + 0.62; P[o + 5] = d.z - v * 0.024;
      });
      A.needsUpdate = true;
    }
  }

  // ---------- 轮胎印 ----------
  _skids(g) {
    const N = (this.skN = 130), geo = new THREE.BufferGeometry(), idx = [];
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
    for (let i = 0; i < N; i++) { const b = i * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    geo.setIndex(idx);
    this.sk = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#1c1214', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.sk.frustumCulled = false; this.skI = 0; this.skPrev = [null, null];
    g.scene.add(this.sk);
  }
  /** 每帧调用：wheel 0/1 为左右后轮；on 为 false 时断开 */
  skid(wheel, s, x, on) {
    const pv = this.skPrev[wheel];
    if (!on) { this.skPrev[wheel] = null; return; }
    if (!pv) { this.skPrev[wheel] = { s, x }; return; }
    if (s - pv.s < 0.8) return;
    const A = this.sk.geometry.attributes.position, b = (this.skI++ % this.skN) * 4, w = 0.13;
    [[pv.s, pv.x - w], [pv.s, pv.x + w], [s, x - w], [s, x + w]].forEach(([a, c], i) => { this.track.pos(a, c, 0.03, _p); A.setXYZ(b + i, _p.x, _p.y, _p.z); });
    A.needsUpdate = true; pv.s = s; pv.x = x;
  }
  update(dt) { this._updLines(dt); this.parts.update(dt); }
}
function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 8, 32, 32, 32);
  r.addColorStop(0, 'rgba(20,8,12,1)'); r.addColorStop(0.55, 'rgba(20,8,12,.75)'); r.addColorStop(1, 'rgba(20,8,12,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

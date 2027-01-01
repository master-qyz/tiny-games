import { lean } from './lod.js';
// 直升机搜捕：探照灯追着面包车扫，照住太久就会引来增援并空投钉刺带。左右甩动可以脱锁。
import * as THREE from 'three';
import { createHeli } from '../art/vehicles.js';
import { clamp, damp, dampAngle } from '../core/util.js';
import { L } from '../i18n.js';
import { ESCAPE } from '../data/tune.js';

const R = 3.3; // 光圈半径
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();

export class Heli {
  constructor(g) {
    this.g = g; this.on = false; this.lock = 0; this.t = 0;
    this.model = g.engine.fastPath && g.engine.tier === 3 ? lean(() => createHeli()) : createHeli(); this.root = this.model.root || this.model; this.root.visible = false; g.scene.add(this.root);
    this.root.scale.setScalar(1.15);
    if (this.root.userData.spot) this.root.userData.spot.visible = false; // 光锥由这里自己画，保证落点精确
    const tex = discTex();
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.5, R * 2.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: '#fff2cc', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    // 光锥：开口圆锥，越靠近地面越淡
    const cone = new THREE.CylinderGeometry(0.25, R, 1, 24, 4, true).translate(0, -0.5, 0), n = cone.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.fill(0.05 + 0.5 * Math.pow(1 + cone.attributes.position.getY(i), 1.8), i * 3, i * 3 + 3);
    cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.cone = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: '#ffe9b0', vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    // 轮廓柔化：锥面侧对镜头的地方淡出，看着是一束光而不是一块硬板
    this.cone.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <project_vertex>', '#include <project_vertex>\nvec3 cn = normalize((modelViewMatrix * vec4(position.x, 0., position.z, 0.)).xyz), ca = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz), cv = normalize(-mvPosition.xyz); vEdge = abs(dot(cn, cv)) / max(.2, length(cv - ca * dot(cv, ca)));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vEdge * vEdge * min(vEdge, 1.);\n#include <opaque_fragment>');
    };
    this.disc.visible = this.cone.visible = false; this.cone.frustumCulled = false;
    g.scene.add(this.disc, this.cone);
    this.s = 0; this.x = 0; this.sx = 0; this.sv = 0; this.ss = 0; this.y = 30; this.yaw = 0;
  }
  start() {
    const g = this.g; if (this.on) return;
    this.on = true; this.t = 0; this.lock = 0; this.rest = 0; this.leaving = false; this.s = g.van.s - 30; this.x = 14; this.y = 26; this.sx = g.van.x + 6; this.ss = g.van.s + 6;
    this.root.visible = this.disc.visible = this.cone.visible = true;
    g.warn(L('直升机！躲开探照灯', 'Chopper! Dodge the light'), 'up', 2.4, 3.5);
  }
  stop() { if (this.on && !this.leaving) { this.leaving = true; this.t = 0; } }
  update(dt) {
    const g = this.g, van = g.van;
    if (!this.on) return;
    this.t += dt;
    const out = this.leaving || g.over;
    // 机身悬在前上方，左右游走
    const lane = g.ways?.own(van.s), tx = (lane?.x || 0)+Math.sin(this.t * 0.55) * Math.min(7,lane?.w ?? 7), ty = out ? 46 : 13 + Math.sin(this.t * 1.1) * 0.8;
    this.s += (van.v + clamp((van.s + 27 - this.s) * 1.3, -20, 26)) * dt; const x0 = this.x; this.x = damp(this.x, out ? 40 : tx, 1.1, dt); this.y = damp(this.y, ty, out ? 0.8 : 1.4, dt);
    this.yaw = dampAngle(this.yaw, clamp((this.x - x0) / dt * 0.06, -0.6, 0.6), 3, dt);
    g.track.place(this.root, this.s, this.x, this.y, this.yaw, -0.16, clamp((this.x - x0) / dt * -0.035, -0.4, 0.4), false);
    this.model.animate?.(dt, { speed: van.v }); this.root.userData.animate?.(dt, { speed: van.v });
    g.audio.loop('heli', out ? clamp(1 - this.t, 0, 1) * 0.6 : 0.75);
    if (out && this.t > 3.5) { this.on = false; this.root.visible = this.disc.visible = this.cone.visible = false; g.audio.loop('heli', 0); return; }
    // 光圈：带惯性地追，横移速度有上限，急打方向能甩开；偶尔扑空
    const wander = Math.sin(this.t * 1.35) * 1.9 + Math.sin(this.t * 2.9) * 0.6, target = van.x + van.vx * 0.18 + wander;
    const acc = 15 + g.heat * 8, maxV = 5.2 + g.heat * 2.4;
    this.sv += clamp((target - this.sx) * 7 - this.sv * 3.4, -acc, acc) * dt; this.sv = clamp(this.sv, -maxV, maxV); this.sx += this.sv * dt;
    this.ss = van.s + 1 + Math.sin(this.t * 0.8) * 1.4;
    if(lane) this.sx=g.ways.clip(this.ss,this.sx,1);
    g.track.place(this.disc, this.ss, this.sx, 0.07 + g.ground(this.ss, this.sx), 0);
    this.disc.scale.setScalar(1 + Math.sin(this.t * 7) * 0.02);
    const covered = g.inTunnel || lane?.kind==='lane' || lane?.kind==='mall', seen = !out && !covered && Math.abs(this.sx - van.x) < R * 0.72;
    this.disc.visible = this.cone.visible = !covered && !out;
    // 光锥从机腹指向光圈
    _a.copy(this.root.position); _a.y -= 0.9; _b.copy(this.disc.position); _d.subVectors(_a, _b); const len = _d.length();
    this.cone.position.copy(_a); this.cone.quaternion.setFromUnitVectors(Y, _d.divideScalar(len)); this.cone.scale.set(1, len, 1);
    void _q;
    this.seen = seen;
    this.rest -= dt; this.lock = clamp(this.lock + dt * (seen && this.rest <= 0 ? 0.42 + g.heat * 0.16 : -0.5), 0, 1);
    this.cone.material.opacity = seen ? 0.75 : 0.45; this.disc.material.color.set(seen ? '#ffb38a' : '#fff2cc');
    if (this.lock >= 1) {
      this.lock = 0; this.rest = ESCAPE.relock; g.extraCops = Math.min(2, g.extraCops + 1);
      g.audio.play('siren', { vol: 0.9 }); let dir = null; // 往哪边躲直接画在飘带上，不另外立牌子
      const s = van.s + Math.max(90, van.v * 3.2); if (!g.plan.blocked(s)) { const sd = g.rng.chance(0.5) ? 1 : -1; g.obs.spawn({ kind: 'spikes', s, x: sd * g.track.half(s) * 0.5 }); dir = sd > 0 ? 'left' : 'right'; }
      if (!g.fin.on) g.say.ribbon(L('被锁定！', 'Spotted!'), !dir ? L('增援上路了', 'Backup is coming') : dir === 'left' ? L('前面扔了钉刺带，走左边', 'Spikes ahead. Go left') : L('前面扔了钉刺带，走右边', 'Spikes ahead. Go right'), { dir, eta: 3.2 });
    }
  }
}
function discTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,255,255,.62)'); r.addColorStop(0.74, 'rgba(255,255,255,.5)'); r.addColorStop(0.82, 'rgba(255,255,255,.95)'); r.addColorStop(0.9, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

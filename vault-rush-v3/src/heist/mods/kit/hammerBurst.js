// 裂地和尘浪各一张贴花。碎砖、爆闪和彩带用一池小方块，宝石用同一颗切面钻。只动实例，离场随场景释放。
import * as THREE from 'three';
import { canvasTex, toyInst } from '../../../art/materials.js';
import { Kit } from '../../../art/kit.js';
import { brilliant } from '../../../art/loot.js';
import { KIT } from '../../../data/tune.js';
import { makeRng, clamp } from '../../../core/util.js';
import { pose } from '../../pool.js';

const K = KIT.hammer, A = K.burst, PI = Math.PI, TAU = PI * 2, _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const RUBBLE = [0xffe9bb, 0xc88655, 0xffc773, 0xad4337, 0xfce1c1], JEWELS = [0xff1d44, 0x27efae, 0x14c9ff, 0xff3360, 0xffb413], PARTY = [0xff3948, 0xffbf12, 0x00ffc7, 0x65baff, 0xff4ba1, 0xffef74];
const unit = (v) => clamp(v, 0, 1), rnd = (i) => (i * .61803398875) % 1;
// 画一圈错开半块砖的裂口，亮面和暗面错位，让光地板、深地毯上都能看见。
function fracture(c) {
  const r = makeRng(193), spokes = 15, edge = [], inner = [];
  c.translate(256, 256); c.lineJoin = 'round';
  const line = (x, y, u, v, w) => {
    c.beginPath(); c.moveTo(x, y); c.lineTo(u, v);
    c.lineWidth = w + 4; c.strokeStyle = '#ffdf9aaf'; c.stroke(); c.lineWidth = w; c.strokeStyle = '#411926'; c.stroke();
  };
  const grad = c.createRadialGradient(0, 0, 28, 0, 0, 191); grad.addColorStop(0, '#230c14ec'); grad.addColorStop(1, '#561d1000'); c.fillStyle = grad; c.fillRect(-256, -256, 512, 512);
  for (let i = 0; i < spokes; i++) {
    const a = TAU * (i + r() * .6) / spokes, len = 174 + r() * 72;
    let x = 0, y = 0;
    for (let j = 1; j <= 6; j++) {
      const d = j * len / 6, t = a + (r() - .5) * .23, u = Math.cos(t) * d, v = Math.sin(t) * d;
      line(x, y, u, v, (7 - j) * 1.55); if (j === 1) inner.push([u, v]); if (j === 3) edge.push([u, v]);
      if (j === 4 && i % 2) line(x, y, u + Math.sin(a) * 51, v - Math.cos(a) * 51, 3);
      x = u; y = v;
    }
  }
  for (let i = 0; i < spokes; i++) {
    const j = (i + 1) % spokes; line(...inner[i], ...inner[j], 8); if (i % 3) line(...edge[i], ...edge[j], 3);
    const [x, y] = edge[i]; c.save(); c.translate(x, y); c.rotate(i); c.fillStyle = '#361614ce'; c.fillRect(0, 0, 18, 13); c.fillStyle = '#ffd58d'; c.fillRect(1, -3, 16, 11); c.restore();
  }
}
function wave(c) {
  const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [t, col] of [[0,'#fff1a800'],[.54,'#ffb72e00'],[.78,'#ffb2194a'],[.82,'#ffeb9378'],[.83,'#ffb62320'],[.89,'#ffab2288'],[.92,'#ffdf1cee'],[.93,'#ffffea'],[.945,'#ffffc5'],[.96,'#ffae21a0'],[1,'#ff832100']]) g.addColorStop(t, col);
  c.fillStyle = g; c.fillRect(0, 0, 512, 512);
}
function decals(put, draw, cap, order) {
  const map = canvasTex(512, 512, draw), mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  const m = put(new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), mat, cap));
  m.frustumCulled = false; m.renderOrder = order; m.count = 0; return m;
}
function pieces(put, geo, cap, mat) {
  const m = put(new THREE.InstancedMesh(geo, mat, cap)); m.frustumCulled = false; m.count = 0;
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m;
}
function bit(m, x, y, z, a, b, c, w, h, d, col, bright = 1) {
  const i = m.count; if (i >= m.instanceMatrix.count || w <= 0) return;
  m.setMatrixAt(i, pose(x, y, z, a, b, c).scale(_s.set(w, h, d))); m.setColorAt(i, _c.setHex(col).multiplyScalar(bright)); m.count++;
}
function flush(m) {
  if (!(m.visible = m.count > 0)) return;
  // 砖块、宝石、裂纹都从第一格开始画。只传还在画面里的实例，不把剩下的空位也送一遍。
  const a = m.instanceMatrix, c = m.instanceColor;
  a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true;
  if (c) { c.clearUpdateRanges(); c.addUpdateRange(0, m.count * c.itemSize); c.needsUpdate = true; }
}

export class HammerBurst {
  constructor(S, put) {
    this.drift = { ...A.dust, vel: [0, 0, 0] }; this.bangs = [{ ...A.bang2, delay: A.beat }, { ...A.bang3, delay: A.beat * 2 }];
    this.S = S; this.low = S.engine?.tier === 0; this.next = 0; this.end = -1; this.age = 0;
    this.scar = decals(put, fracture, A.scars, 2); this.wave = decals(put, wave, K.charges + 1, 3);
    this.blocks = pieces(put, new THREE.BoxGeometry(), A.blocks, new THREE.MeshStandardMaterial({ roughness: .45, metalness: .12 }));
    const k = new Kit(); k.add(brilliant(1), '#ffffff', 'gem', { ao: 0 }); this.gems = pieces(put, k.mesh().geometry, A.gems, toyInst);
    this.stamps = Array.from({ length: A.scars }, () => ({ start: -Infinity }));
    this.bombs = Array.from({ length: K.charges }, () => ({})); this.n = 0; this.smoke = this.step = 0;
  }
  strike(m) {
    const S = this.S, f = m.f; this.age = this.real = 0; this.end = A.debris; this.smoke = this.step = this.n = 0;
    this.x = f.x; this.z = f.z; this.dx = f.dx; this.dz = f.dz; this.yaw = f.yaw; this.len = f.len; this.gun = f.gun;
    if (!f.gun) {
      const p = this.stamps[this.next++ % A.scars]; p.x = f.x; p.z = f.z; p.a = f.yaw + this.next; p.start = S.t;
      this.scar.count = Math.min(this.next, A.scars);
    }
    for (const b of m.live) {
      const q = this.bombs[this.n]; q.x = b.x; q.z = b.z; q.o = b.o; q.delay = this.n++ * A.beat; q.bang = false; b.delay = q.delay;
    }
    if (this.n) S.audio.play('explode', A.boom);
    // 引线和三响按真实秒走，尘浪和裂纹跟着顿帧走。
    for (let j = 1; j < this.n; j++) S.audio.play(j === 1 ? 'doorbang' : 'bellbump', this.bangs[j - 1]);
    S.light.burst(f.x, f.z, 1, A.light, K.r, 1, '#ffc441');
    S.fx.emit('spark', _v.set(f.x, A.flashY, f.z), this.low ? A.sparksLow : A.sparks, A.spark);
    if (!f.gun) this.dust(f.x, f.z);
  }
  dust(x, z) {
    const n = this.low ? A.dustLow : A.smoke, p = this.drift;
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, dx = Math.sin(a), dz = Math.cos(a);
      p.vel[0] = dx * A.speed; p.vel[2] = dz * A.speed;
      this.S.fx.emit('dust', _v.set(x + dx * A.start, A.ground, z + dz * A.start), 1, p);
    }
  }
  // 飞出首饰盒的几颗裸钻和金珠，跟着原盒一起落下。不造散货。
  glitter(j, x, y, z, t, size, room) {
    const n = Math.min(room - this.gems.count, this.low ? A.small : A.stones);
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + j * 2 + t * PI, r = size * (i % 2 ? A.near : A.far), s = size * (i % 2 ? A.pearl : A.gem);
      bit(this.gems, x + Math.cos(a) * r, y + s * Math.sin(a * 2), z + Math.sin(a) * r, a, t * TAU + i, a, s, s, s, i % 2 ? 0xffc42d : JEWELS[(i + j) % JEWELS.length], A.shine);
    }
  }
  rays(x, y, z, t, size) {
    const n = this.low ? A.raysLow : A.rays, r = size * (1 - unit(t / A.flare));
    if (!r) return;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n, d = (A.ray + rnd(i) * A.long) * r, w = A.thick * r;
      bit(this.blocks, x + d * Math.sin(a), y + d * rnd(i + 1), z + d * Math.cos(a), a, -rnd(i + 1), a, w, w, d, i % 3 ? 0xffb10e : 0xfff6be, A.glow);
    }
  }
  wall(c, t) {
    const S = this.S, n = this.low ? A.bricksLow : A.bricks;
    if (t < 0 || t > A.debris) return;
    if (c.waiting) {
      c.waiting = false; c.panel.release(c.slot); if (c.mesh) c.mesh.visible = false;
      S.fx.emit('dust', _v.set(c.x, c.w.h / 2, c.z), n, A.powder); S.audio.play('lockhit', A.split);
    }
    const sign = (c.H ? this.z < c.z : this.x < c.x) ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const chip = i >= n * A.chunk, side = (i & 1 ? 1 : -1), k = rnd(i + 2), u = (t - (chip ? k * A.crumble : 0)) / (chip ? A.drop : A.fly);
      if (u < 0 || u >= 1) continue;
      const d = (chip ? side * A.edge : (k - .5) * (1 + u * A.scatter)), e = sign * (i % 3 ? 1 : -1) * u * (chip ? A.fall : A.throw * (.6 + rnd(i + 1)));
      const y = c.w.h * (chip ? 1 - u * u : rnd(i + 1) * (1 - u)) + (chip ? 0 : A.height * 4 * u * (1 - u) * k);
      const s = (chip ? A.crumb : A.brick) * (.6 + k) * Math.min(1, (1 - u) * 4);
      bit(this.blocks, c.x + (c.H ? d : e), y + s / 2, c.z + (c.H ? e : d), i + u * TAU, u * TAU * side, i, s * 1.6, s, s, RUBBLE[i % RUBBLE.length]);
    }
  }
  ring(x, z, r, t) {
    if (t < 0 || t >= A.wave) return;
    const m = this.wave, u = unit(t / A.travel), w = r * (1 - (1 - u) ** 2) / .94;
    m.setMatrixAt(m.count++, pose(x, A.ground, z, 0, 0, 0, w));
  }
  cannon(t, dt) {
    const S = this.S, dist = Math.min(this.len, t * A.jet), n = this.low ? A.ribbonLow : A.ribbon;
    while (this.step <= dist) {
      const d = this.step; this.step += A.stride; _v.set(this.x + this.dx * d, A.muzzle, this.z + this.dz * d);
      S.fx.emit('confetti', _v, this.low ? A.paperLow : A.paper, A.stream); S.fx.emit('spark', _v, 2, A.burn);
    }
    for (let i = 0; i < n; i++) {
      const d = dist - i * A.tail / n, life = unit(1 - (t - d / A.jet) / A.linger); if (d < 0 || !life) continue;
      // 三道彩纸缠在一根直线上，长边沿螺旋的切线接起来。
      const a = d * A.twist - t * A.whirl + i % 3 * TAU / 3, r = Math.sin(a) * A.coil * life, w = A.tape * life, slope = Math.cos(a) * A.coil * A.twist * life;
      bit(this.blocks, this.x + this.dx * d + this.dz * r, A.muzzle + Math.cos(a) * A.coil, this.z + this.dz * d - this.dx * r, this.yaw + Math.atan(slope), Math.atan2(A.twist * r, Math.hypot(1, slope)), a, w, w / 3, A.strip * life, PARTY[i % PARTY.length], A.satin);
    }
    if ((this.smoke -= dt) <= 0 && t < A.fume) {
      this.smoke = A.puff; const p = S.player.pos; S.fx.emit('smoke', _v.set(p.x, A.hat, p.z), 1, A.soot);
      if (t < K.kick) S.fx.emit('dust', _v.set(p.x, A.ground, p.z), 3, A.powder);
    }
  }
  begin(dt, raw = dt) {
    this.blocks.count = this.gems.count = this.wave.count = 0;
    if (this.age > this.end) return;
    const S = this.S, t = this.age; this.age += dt;
    if (this.gun) this.cannon(t, dt);
    else {
      const i = (this.next - 1) % A.scars, p = this.stamps[i];
      if (S.t - p.start <= A.crack + dt) { this.scar.setMatrixAt(i, pose(p.x, A.ground, p.z, p.a, 0, 0, A.radius * unit(t / A.crack))); flush(this.scar); }
      this.ring(this.x, this.z, K.r, t); this.rays(this.x, A.flashY, this.z, t, 1);
    }
    for (let i = 0; i < this.n; i++) {
      const q = this.bombs[i], u = this.real - q.delay;
      if (u < 0) continue;
      if (!q.bang) {
        q.bang = true; q.o.visible = false; S.light.burst(q.x, q.z, 1, A.light, K.fuseR, 1, '#ffb060'); this.dust(q.x, q.z);
        S.fx.emit('spark', _v.set(q.x, A.flashY, q.z), this.low ? A.sparksLow : A.sparks, A.spark);
      }
      this.ring(q.x, q.z, K.fuseR, u); this.rays(q.x, A.flashY, q.z, u, A.scale);
    }
    this.real += raw;
  }
  finish() {
    this.wave.material.opacity = unit((A.wave + Math.max(0, this.n - 1) * A.beat - this.age) / (A.wave - A.travel));
    flush(this.wave); flush(this.blocks); flush(this.gems);
  }
}

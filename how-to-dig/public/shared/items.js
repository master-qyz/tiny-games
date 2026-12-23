// 宝贝的滚动/弹跳/漂浮物理。返回 it.hit = 本步最大冲击速度
import { ITEMS, G_ITEM } from './constants.js';
import { clamp } from './rng.js';

export function stepItem(it, dt, t) {
  const def = it.def, r = it.r;
  it.hit = 0;
  const sp = Math.hypot(it.vx, it.vy, it.vz);
  if (sp > 45) { const k = 45 / sp; it.vx *= k; it.vy *= k; it.vz *= k; }
  const n = clamp(Math.ceil((sp * dt) / 0.25), 1, 6), h = dt / n;
  let ground = false;
  const grav = G_ITEM * (def.grav || 1);
  for (let k = 0; k < n; k++) {
    it.vy -= grav * h;
    if (def.grav) { it.vy *= 1 - 0.5 * h; }
    const ox = it.x, oz = it.z;
    it.x += it.vx * h; it.y += it.vy * h; it.z += it.vz * h;
    let H = t.height(it.x, it.z);
    if (H - it.y > 0.35) {
      // 撞进陡壁：退回并水平反弹
      const [gx, gz] = t.grad(it.x, it.z, 0.8), gl = Math.hypot(gx, gz) || 1;
      const nx = -gx / gl, nz = -gz / gl, vn = it.vx * nx + it.vz * nz;
      it.x = ox; it.z = oz; H = t.height(ox, oz);
      if (vn < 0) {
        const e = 1.25 + def.bounce * 0.4;
        it.vx -= e * vn * nx; it.vz -= e * vn * nz;
        it.hit = Math.max(it.hit, -vn);
      } else { it.vx *= -0.3; it.vz *= -0.3; }
    }
    // 地面接触
    if (it.y - r < H + 0.02) {
      const [gx, gz] = t.grad(it.x, it.z, Math.max(0.8, r));
      let ny = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      let nx = -gx * ny, nz = -gz * ny;
      if (ny < 0.5) { const q = Math.sqrt((1 - 0.25) / (nx * nx + nz * nz)); nx *= q; nz *= q; ny = 0.5; }
      const pen = r - (it.y - H) * ny;
      if (pen > -0.02) {
        ground = true;
        if (pen > 0) { const c = Math.min(pen, 0.18); it.x += nx * c * 0.4; it.z += nz * c * 0.4; it.y += c; }
        const vn = it.vx * nx + it.vy * ny + it.vz * nz;
        if (vn < 0) {
          it.hit = Math.max(it.hit, -vn);
          const e = -vn > 1.8 ? 1 + def.bounce : 1;
          const j = Math.min(-vn * e, -vn + 12);
          it.vx += nx * j; it.vy += ny * j; it.vz += nz * j;
        }
        // 滚动阻力：生土大，滑道小
        const id = t.idx(it.x, it.z);
        const slick = def.roll <= 0.03;
        const mu = slick ? 0.012 : t.pk[id] === 1 || t.lock[id] ? 0.016 + 0.03 * def.roll : 0.085 + 0.09 * def.roll;
        const v = Math.hypot(it.vx, it.vy, it.vz);
        if (v > 0.0001) {
          const dec = Math.min(v, mu * G_ITEM * ny * h + v * 0.05 * h);
          const q = 1 - dec / v;
          it.vx *= q; it.vy *= q; it.vz *= q;
        }
      }
    }
  }
  // 水
  const w = t.waterDepth(it.x, it.z);
  if (w > 0.25) {
    const surf = t.height(it.x, it.z) + w, sub = clamp((surf - it.y + r) / (2 * r), 0, 1);
    if (sub > 0) {
      it.vy += grav * sub * (def.floats ? 1.9 : def.r < 0.7 ? 1.12 : 0.72) * dt;
      const d = Math.min(1, 2.2 * sub * dt);
      it.vx *= 1 - d; it.vz *= 1 - d; it.vy *= 1 - d * 1.6;
      it.wet = true;
    } else it.wet = false;
  } else it.wet = false;
  it.ground = ground;
  if (!(it.x > -1e4 && it.x < 1e4 && it.y > -1e4 && it.y < 1e4)) { it.x = 0; it.z = 0; it.y = 20; it.vx = it.vy = it.vz = 0; }
}

export function collideItems(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, min = a.r + b.r;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= min * min || d2 < 1e-6) return 0;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
  const ma = a.def.kg * a.s ** 3 + 2, mb = b.def.kg * b.s ** 3 + 2, wa = mb / (ma + mb), wb = 1 - wa;
  const pen = (min - d) * 0.5;
  a.x -= nx * pen * wa; a.y -= ny * pen * wa; a.z -= nz * pen * wa;
  b.x += nx * pen * wb; b.y += ny * pen * wb; b.z += nz * pen * wb;
  const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
  if (rv > 0) return 0;
  const j = -1.35 * rv;
  a.vx -= nx * j * wa; a.vy -= ny * j * wa; a.vz -= nz * j * wa;
  b.vx += nx * j * wb; b.vy += ny * j * wb; b.vz += nz * j * wb;
  return -rv;
}

export const TYPE_IDS = [...Object.keys(ITEMS), 'dynamite', 'clod'];
export const EXTRA = {
  dynamite: { name: '炸药', r: 0.35, bounce: 0.35, roll: 1.4, kg: 3, w: 'L', value: 0 },
  clod: { name: '土球', r: 0.7, bounce: 0, roll: 1, kg: 60, w: 'M', value: 0 },
};
export const defOf = (type) => ITEMS[type] || EXTRA[type];

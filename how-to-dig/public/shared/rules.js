// 客户端预览与服务器结算共用的小规则
import { ITEMS, WEIGHT, STATS, STYLE, G_ITEM } from './constants.js';
import { clamp } from './rng.js';

export const BLAST_PITCH = -0.98;
// 抛掷方向：镜头方向再抬高一点；低头看脚下 = 朝下喷（土火箭跳）
export function flingDir(yaw, pitch) {
  const p = pitch < BLAST_PITCH ? pitch : clamp(pitch * 0.9 + 0.95, 0.05, 1.25);
  return [Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p)];
}
export function flingSpeed(w, charge, armLv) {
  return WEIGHT[w].v * STATS.arm[armLv] * (0.3 + 0.7 * charge);
}
export const CLOD_V = 16, PLAYER_V = 17;
export const TAP = 0.16; // 蓄力低于此值算"轻点"
export const WEDGE = { len: 6, hw: 1.45, rise: 2.3, soil: 6 };

export function multOf(L) {
  if (!L) return 1;
  let m = 1 + rollBonus(L) + throwBonus(L);
  m += Math.min(L.ramp, STYLE.ramp.max) * STYLE.ramp.add;
  m += Math.min(L.relay, STYLE.relay.max) * STYLE.relay.add;
  m += Math.min(L.bonk, STYLE.bonk.max) * STYLE.bonk.add;
  if (L.sneeze) m += STYLE.sneeze.add;
  return Math.min(STYLE.cap, m);
}
export const rollBonus = (L) => Math.min(STYLE.roll.cap, Math.max(0, L.roll) * STYLE.roll.per);
export const throwBonus = (L) => clamp((L.thr - STYLE.throw.from) * STYLE.throw.per, 0, STYLE.throw.cap);
export function tagsOf(L, clean) {
  const t = [];
  if (!L) return t;
  const r = rollBonus(L), h = throwBonus(L);
  if (r >= 0.3) t.push({ name: `${STYLE.roll.name} ${Math.round(L.roll)}米`, val: r });
  if (h > 0.05) t.push({ name: `${STYLE.throw.name} ${Math.round(L.thr)}米`, val: h });
  if (L.ramp) t.push({ name: L.ramp > 1 ? `飞坡×${L.ramp}` : '飞坡', val: Math.min(L.ramp, 3) });
  if (L.relay) t.push({ name: L.relay > 1 ? `接力×${L.relay}` : '空中接力', val: Math.min(L.relay, 3) });
  if (L.bonk) t.push({ name: L.bonk > 1 ? `砸头×${L.bonk}` : '砸头', val: Math.min(L.bonk, 3) * 0.5 });
  if (L.sneeze) t.push({ name: STYLE.sneeze.name, val: STYLE.sneeze.add });
  if (clean) t.push({ name: STYLE.clean.name, val: STYLE.clean.add });
  return t;
}
export const itemValue = (type, scale) => Math.round(ITEMS[type].value * Math.pow(scale, 1.5));
export const itemKg = (type, scale) => Math.round(ITEMS[type].kg * scale * scale * scale * 10) / 10;

// 抛物线预览点
export function arcPoints(terrain, x, y, z, vx, vy, vz, grav = 1, out = []) {
  out.length = 0;
  const dt = 0.06;
  for (let i = 0; i < 160; i++) {
    out.push([x, y, z]);
    vy -= G_ITEM * grav * dt; if (grav !== 1) vy *= 1 - 0.5 * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (y < terrain.height(x, z) + 0.2) { out.push([x, terrain.height(x, z) + 0.2, z]); break; }
  }
  return out;
}

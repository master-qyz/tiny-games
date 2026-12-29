// 街坊和银行平民共用的三档曲面。只在造人时拼进 Kit，沿用原来的合批、近景缓存和投影区间。
import { Color } from 'three';
import { has, geoOf, into } from './gpt/index.js';
import { cast } from './characterCast.js';
import { B, REST, wArm, wLeg, wTorso } from './characterKit.js';
import { clamp, smooth } from '../core/util.js';
import { LIP_Y, HEM, NEW_DYES, UNIFORM } from '../data/tune/neighbours.js';

const idOf = (name) => 'folk_cast_' + name;
export const neighbour = (name) => cast.on && has(idOf(name));
export const lipOf = (name) => neighbour(name) && LIP_Y[name] ? [0, LIP_Y[name], 0] : null;
const pair = (fn) => { const l = fn(1), r = fn(-1); return (x, y) => (x > 0 ? l : r)(x, y); };
const side = (l, r) => (x) => [[x > 0 ? l : r, 1]], ease = (x) => smooth(clamp(x, 0, 1));
function skirt(x, y, z) {
  const h = HEM, t = ease((h.start - y) / h.fall) * (h.base + h.lift * ease((z - h.back) / (h.front - h.back)));
  if (!t) return wTorso(x, y); const l = ease((x / h.side + 1) / 2); return [[B.hips, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]];
}
// 眼线离眨眼骨越远，越多的位移交还给头。这样小豆合眼时，眼睛不会跑到刘海里。
function eyelids({ min, max }) {
  const pivot = REST[B.eyes][1], line = clamp(pivot, min.y, max.y);
  return (x, y) => { const w = y === pivot ? 1 : clamp((y - line) / (y - pivot), 0, 1); return [[B.eyes, w], [B.head, 1 - w]]; };
}
const bones = { head: B.head, eyes: B.eyes, talk: B.bagTop, shirt: wTorso, skirt, arms: pair(wArm), hands: side(B.handL, B.handR), legs: pair(wLeg), shoes: side(B.footL, B.footR), left: B.handL, right: B.handR, bag: B.bag, upgrade: wTorso, flower: B.head, straw: B.head };
// 和旧模型一样用底色的通道比例认布料，保留烘焙的明暗。只写本次 Kit 新增的一段。
function dye(colors, start, from, to) {
  if (!to) return;
  const a = new Color('#' + from), b = new Color(to);
  for (let i = start; i < colors.length; i += 3) {
    const d = colors[i] / a.r;
    if (Math.abs(colors[i + 1] - a.g * d) > 1e-6 || Math.abs(colors[i + 2] - a.b * d) > 1e-6) continue;
    colors[i] = b.r * d; colors[i + 1] = b.g * d; colors[i + 2] = b.b * d;
  }
}
export function wearNeighbour(k, name, lod, row, held, bank) {
  const start = k.col.length;
  const id = idOf(name), prefix = 'nfs'[lod];
  for (const [part, bone] of Object.entries(bones)) {
    if (part === 'straw' && row?.extra !== 'straw' || part === 'flower' && row?.extra !== 'dance') continue;
    if (part === 'talk' && !row || part === 'upgrade' && !row?.lv3 || (part === 'left' || part === 'right') && held) continue;
    const geo = geoOf(id, prefix + part); if (geo) into(k, null, { geo, bone: part === 'eyes' ? eyelids(geo.boundingBox) : bone });
  }
  if (lod === 2) return;
  const paint = (from, to) => dye(k.col, start, from, to);
  if (bank) { paint('ffbb86', bank.skin); paint(name === 'lady' ? 'ad550a' : '462229', bank.hair); paint(UNIFORM[name], bank.color); }
  if (row?.lv3) for (const [from, to] of Object.entries(NEW_DYES[name] || {})) paint(from, to);
  if (row?.kind) {
    paint('ffbb86', row.skin); paint('462229', row.hair.c);
    if (name === 'office') { paint('f9e2bf', row.top.c); paint('303347', row.legs.c); paint('c22321', row.wear?.[0]?.[1]?.c); }
    else { paint('527927', row.top.c); paint('512a31', row.legs.c); }
  }
}

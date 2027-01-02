// 街坊和银行平民共用的三档曲面。只在造人时拼进 Kit，沿用原来的合批、近景缓存和投影区间。
import { shadeCast } from './characterShade.js';
import { Kit, cachedGeo, SURF, capsule, sphere } from './kit.js';
import { Color } from 'three';
import { has, geoOf, into } from './gpt/index.js';
import { characterSurface, surfaces } from './characterSurface.js';
import { cast, skinned } from './characterCast.js';
import { skinParts, geometryOf } from './castSkin.js';
import { MeshoptSimplifier as reduce } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { B, REST, wArm, wLeg, wTorso } from './characterKit.js';
import { clamp, smooth } from '../core/util.js';
import { STREET_PRINT, HANDS, COSTUME, LIP_Y, HEM, NEW_DYES, UNIFORM, OLD_DYES, STILL, HAND_FIT, BOOT_CUFF } from '../data/tune/neighbours.js';

export const dressedSurface = (d) => characterSurface(d, null, SURF);
const oldQin = (name) => name === 'guard' || name === 'guard2';
const idOf = (name) => 'folk_cast_' + (oldQin(name) ? 'uncle' : name);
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
const bones = { head: B.head, hair: B.head, hairTop: B.head, hat: B.head, collar: wTorso, babyHair: wTorso, eyes: B.eyes, talk: B.bagTop, shirt: wTorso, skirt, arms: pair(wArm), hands: side(B.handL, B.handR), legs: pair(wLeg), shoes: side(B.footL, B.footR), left: B.handL, right: B.handR, bag: B.bag, upgrade: wTorso, flower: B.head, straw: B.head, lion: B.head, straps: wTorso, apron: wTorso, trousers: pair(wLeg), medal: wTorso, tip: B.ear };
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
// 大叔、三位摊主和老秦共用身体。制服和便服用同一张脸，投影始终只取身体自带的那套。
function portrait(name, extra) {
  if (oldQin(name)) return idOf('qin');
  if (name === 'uncle' && (extra === 'chef' || extra === 'cap' || extra === 'straw')) return idOf(extra);
  return idOf(name);
}
export function wearNeighbour(k, name, lod, row, held, bank) {
  const start = k.col.length, tri = k.idx.length;
  const id = idOf(name), extra = row?.extra, face = lod === 2 ? id : portrait(name, extra), prefix = 'nfs'[lod];
  for (const [part, bone] of Object.entries(bones)) {
    if (part === 'straw' && extra !== 'straw' || part === 'flower' && extra !== 'dance' || part === 'apron' && extra !== 'chef' && extra !== 'apron') continue;
    if (part === 'lion' && extra !== 'lion' || (part === 'bag' || part === 'straps' || part === 'hairTop') && extra === 'lion') continue;
    if (part === 'trousers' && !oldQin(name) || part === 'legs' && oldQin(name) && lod !== 2 || (part === 'medal' || part === 'hat' || part === 'collar') && name === 'guard') continue;
    const startPart = k.col.length;
    if (part === 'talk' && !row || part === 'upgrade' && !row?.lv3 || (part === 'left' || part === 'right') && held) continue;
    const useFace = bone === B.head || part === 'eyes' || part === 'medal' || name === 'guard2' && (part === 'arms' || part === 'collar');
    const geo = geoOf(useFace ? face : id, prefix + part, dressedSurface); if (geo) into(k, null, { geo, bone: part === 'eyes' ? eyelids(geo.boundingBox) : bone });
    // 只在装配时把袖子和手掌接到原握点，走路、举手仍由现成骨骼带动。
    if (held && HAND_FIT[name] && (part === 'arms' || part === 'hands')) {
      const [dx, dy, shoulder, wrist] = HAND_FIT[name];
      for (let i = startPart; i < k.pos.length; i += 3) {
        const t = part === 'hands' ? 1 : ease((shoulder - k.pos[i + 1]) / (shoulder - wrist));
        k.pos[i] += Math.sign(k.pos[i]) * t * dx; k.pos[i + 1] += t * dy;
      }
    }
    if (name === 'guard2' && part === 'arms') dye(k.col, startPart, 'ffbb86', row.top.c);
  }
  if (lod === 2) return;
  const paint = (from, to) => dye(k.col, start, from, to);
  if (bank) { paint('ffbb86', bank.skin); paint(name === 'lady' ? 'ad550a' : '462229', bank.hair); paint(UNIFORM[name], bank.color); }
  if (row?.lv3) for (const [from, to] of Object.entries(NEW_DYES[name] || {})) paint(from, to);
  if (row && (row.kind || oldQin(name))) {
    paint('ffbb86', row.skin); paint('462229', row.hair.c);
    const cloth = OLD_DYES[oldQin(name) ? 'uncle' : name];
    if (cloth) {
      paint(cloth.top, row.top.c); paint(cloth.legs, row.legs.c);
      if (cloth.shoe) paint(cloth.shoe, row.legs.shoe);
      if (cloth.trim) paint(cloth.trim, row.wear?.[0]?.[1]?.c);
      if (cloth.skirt) paint(cloth.skirt, row.skirt?.c);
    }
    if (row.extra === 'cap') for (const from of ['eaa34a', 'f3bb56']) paint(from, row.hat[0][1]);
  }
  shadeCast(k, start, tri);
}

// 豪宅和印钞厂沿用平民骨架，手上能掉下的东西仍是独立网格。影子跟在本体后面，沿用角色的绘制区间切换。
export function specialBody(name, lod) {
  const k = new Kit({ ao: .22 }); k.si = []; k.sw = []; wearNeighbour(k, name, lod ? 0 : 1);
  const n = k.idx.length; wearNeighbour(k, name, 2);
  const g = k.geometry(); g.setDrawRange(0, n); g.userData.shade = [n, k.idx.length - n]; return g;
}

// 会脱手的物件单独成网格。也走一次 into，让原稿按色号分好的料真正写进顶点。
export const carriedGeo = (name, node = 'nloose') => cachedGeo(idOf(name) + '.' + node, (k) => into(k, null, { geo: geoOf(idOf(name), node, dressedSurface) }));

// 路边木偶和转椅上的客人没有骨架。蜡像明确用原稿，避免碰巧复用换过料的街坊。
const wax = () => undefined, heads = new Map();
let ready = false;
if (reduce.supported) reduce.ready.then(() => { ready = true; }, () => {});
// 路边木偶合批用顶点色。取同一张脸上烘好的颜色，去掉闭眼才露出的眼皮。
function faceOf(name) {
  if (heads.has(name)) return heads.get(name);
  const [d] = skinParts(name, 'game', (id) => id === 'head', true), a = [];
  for (let i = 0; i < d.idx.length; i += 3) if (d.si[4 * d.idx[i]] !== B.eyes) a.push(d.idx[i], d.idx[i + 1], d.idx[i + 2]);
  const idx = reduce.simplifyWithAttributes(new Uint32Array(a), d.pos, 3, d.col, 3, [1, 1, 1], null, STREET_PRINT.head * 3, 1, ['Permissive'])[0], pbr = d.pbr.slice();
  for (let j = 0; j < d.n; j++) {
    const i = j * 3, r = d.col[i], g = d.col[i + 1];
    if (d.uv[j * 2 + 1] < STREET_PRINT.trim) continue;
    if (r < STREET_PRINT.dark) pbr.set(surfaces.hair, i); else if (r > g) pbr.set(surfaces.skin, i);
  }
  const geo = geometryOf({ ...d, idx, n: idx.length, pbr }); geo.computeBoundingBox(); heads.set(name, geo); return geo;
}
export function stillHead(k, name, at = 'road', hat, skin, hair, talk) {
  if (!neighbour(name)) return false;
  if (ready && at !== 'wax' && hat !== 'uniform' && ['office', 'uncle', 'milk', 'sales'].includes(name) && skinned(name)) {
    const geo = faceOf(name), { min, max } = geo.boundingBox, { h, y, z = 0 } = STILL[at], s = h / (max.y - min.y), start = k.col.length, tri = k.idx.length;
    k.at({ y: y - (max.y + min.y) * s / 2, z: z - (max.z + min.z) * s / 2, s }, () => {
      into(k, null, { geo });
      if (hat) for (const [who, part, , s, x, y, z] of COSTUME[hat] || []) if (part === 'hat') into(k, null, { geo: geoOf(idOf(who), 'fhat', dressedSurface), s, x, y, z });
    });
    shadeCast(k, start, tri); return true;
  }
  const id = portrait(hat === 'uniform' ? 'guard2' : name, hat), nodes = ['head', 'hair', 'hat', 'eyes'];
  const material = at === 'wax' ? wax : dressedSurface, parts = nodes.map((n) => geoOf(id, 'f' + n, material)).filter(Boolean);
  const box = parts[0].boundingBox.clone(); for (const g of parts) box.union(g.boundingBox);
  const { min, max } = box, { h, y, z = 0 } = STILL[at], s = h / (max.y - min.y), start = k.col.length, tri = k.idx.length;
  const mouth = talk && geoOf(idOf(name), 'ftalk', material); if (mouth) parts.push(mouth);
  for (const geo of parts) into(k, null, { geo, y: y - (max.y + min.y) * s / 2, z: z - (max.z + min.z) * s / 2, s });
  dye(k.col, start, 'ffbb86', skin); dye(k.col, start, '462229', hair);
  if (material !== wax) shadeCast(k, start, tri); return true;
}
export function waxSuit(k) {
  for (const n of ['shirt', 'collar', 'arms', 'hands', 'legs', 'shoes']) {
    const geo = geoOf(idOf('butler'), 'f' + n, wax); if (geo) into(k, null, { geo, ...STILL.suit });
  }
}
export function waxShadow(k) {
  for (const n of ['head', 'shirt', 'arms', 'hands', 'legs', 'shoes']) into(k, idOf('butler'), { node: 's' + n, ...STILL.suit });
}
// 逃跑路边的人也用同一个远景替身。车窗、阳台和终局原来就不投影。
export function stillShadow(k) {
  for (const n of ['head', 'shirt', 'arms', 'hands', 'legs', 'shoes']) into(k, idOf('milk'), { node: 's' + n });
}

// 称重时凳面比铁匠坐下后的小腿高。只校正这双靴子的蒙皮，裤管在膝盖处不动，裤脚随靴子落地。
const boots = [[B.shinL, B.footL], [B.shinR, B.footR]];
export function seatBoots(out, off, sit, floor, frame) {
  if (!sit || !neighbour('smith')) return;
  const knee = frame ? frame.abs[B.shinL * 3 + 1] : REST[B.shinL][1];
  for (const [shin, foot] of boots) {
    const f = off + foot * 16, leg = off + shin * 16;
    // 新靴子有鞋跟，旋转后最低的是鞋掌外沿。鞋底在建模时量好，只动骨头。
    let low = out[f + 13];
    if (frame?.sole) { const [x, y, z] = frame.sole[foot].p; low += out[f + 1] * x + out[f + 5] * y + out[f + 9] * z; }
    const drop = (frame ? low - floor : Math.max(0, low - floor)) * sit, stretch = drop / (knee - BOOT_CUFF);
    out[f + 13] -= drop; out[leg + 5] += stretch; out[leg + 13] -= knee * stretch;
  }
}

// 新衣服上仍用原稿的帽饰、书包和围裙。部件在减面前就计入道具预算。
export function accessories(k, row) {
  const id = row.extra === 'straw' && row.kind === 'auntie' ? 'florist' : row.extra || row.kind || (row.lv3 && row.id);
  if (id === 'mum') {
    const { at: [x, y, z], tilt, size, cloth, skin, hair, wrap, face, bun } = HANDS.baby, bone = B.chest;
    k.at({ x, y, z, s: size }, () => {
      k.add(capsule(...wrap, 2, 7), cloth, 'fabric', { rz: tilt, bone });
      k.add(sphere(face[0], 7, 5), skin, 'vinyl', { x: face[1], y: face[2], bone }); k.add(sphere(bun[0], 5, 3), hair, 'fur', { x: bun[1], y: bun[2], bone });
    });
  }
  for (const [who, part, joint, s, x, y, z] of COSTUME[id] || []) {
    const geo = geoOf(idOf(who), 'f' + part, dressedSurface);
    if (geo) into(k, null, { geo, bone: B[joint], s, x, y, z });
  }
}

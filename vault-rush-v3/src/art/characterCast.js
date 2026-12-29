// 图纸的部件沿用 gpt 解码和 Kit 合批。这里只在出生、换装时跑，表情用的面也一次装好。
import { into, decode } from './gpt/index.js';
import cat0 from './gpt/catCast0.js';
import cat1 from './gpt/catCast1.js';
import cat2 from './gpt/catCast2.js';
import cat3 from './gpt/catCast3.js';
import catS from './gpt/catCastShadow.js';
import guard0 from './gpt/guardCast0.js';
import guard1 from './gpt/guardCast1.js';
import guard2 from './gpt/guardCast2.js';
import guard3 from './gpt/guardCast3.js';
import guardS from './gpt/guardCastShadow.js';
import { B, GOLD, wArm, wLeg, wTorso } from './characterKit.js';
import { cyl, taper } from './kit.js';
import { clamp, smooth } from '../core/util.js';
import { FACE as F, CREST, CAT_FIT } from '../data/tune/face.js';

// 加 ?oldCast 重进就是旧版。比较台也能在造人之前临时切换。
export const cast = { on: !new URLSearchParams(globalThis.location?.search).has('oldCast') };
const cats = [cat0, cat1, cat2, catS], guards = [guard0, guard1, guard2, guardS], opened = new Map();
// 镜头凑到脸前用的头，只有头，身子还是平时那份。最低档的凑近也只升一级
const bust = (set, top, lod) => (lod ? top : set[1]), HEAD = new Set(guard3.parts.map((p) => p.n || 'face'));
const partOf = { shirt: 'vest', arms: 'vest', collar: 'vest', neck: 'head', legs: 'pants', hips: 'pants', hands: 'gloves', shoes: 'shoes', tail: 'tail', straps: 'straps', bag: 'backpack', money: 'backpack' };
const rigid = { collar: B.chest, hips: B.hips, money: B.bagTop, bag: B.bag, tail: B.tail, ears: B.ear, hat: B.ear, band: B.ear, visor: B.ear, star: B.ear, light: B.handR, upper: B.upper, lower: B.lower, eye: B.lower, eyes: B.eyes, spiral: B.eyes, tongue: () => blend(B.head, B.jaw, F.lick), tuft: B.head, shirt: wTorso, straps: wTorso };
const side = (a, b) => (x) => [[x > 0 ? a : b, 1]], blend = (a, b, k) => [[a, 1 - k], [b, k]], unit = (a) => smooth(clamp(a, 0, 1));
const limb = (fn) => { const l = fn(1), r = fn(-1); return (x, y) => (x > 0 ? l : r)(x, y); };
const lips = side(B.lipL, B.lipR);
Object.assign(rigid, { legs: limb(wLeg), arms: limb(wArm), shoes: side(B.footL, B.footR), hands: side(B.handL, B.handR), brow: side(B.browL, B.browR), blush: B.jaw, teeth: lips,
  neck: (x, y) => blend(B.chest, B.head, unit((y - 1) / F.chin)) });
// 口腔和脸颊在唇缘共用一组权重，张嘴时内壁跟着边走。眼窝边留在头上。
function cheek(p) {
  return (x, y, z) => {
    const a = Math.abs(x), front = unit((z - F.nose + F.fade) / F.fade), low = unit((p.lip + F.fade - y) / F.fade) * front;
    const corner = low * unit(a / F.corner) * unit((F.cheek + F.fade - a) / F.fade) * unit((y - p.hinge + F.chin) / F.chin);
    let drop = unit((p.lip - y) / (p.lip - p.hinge));
    if (p.seam) { const [mid, sag, wide, bend, from, over] = p.seam; if (y < mid - sag * (a / wide) ** bend) drop = Math.max(drop, unit((from - a) / over)); } // 唇缝以下整片跟着下颌走
    const jaw = drop * (1 - corner) * unit((z - p.back) / (F.nose - p.back));
    return [[B.head, 1 - corner - jaw], [B.jaw, jaw], [x > 0 ? B.lipL : B.lipR, corner]];
  };
}
const cheeks = [cheek(F.guard), cheek(F.cat)];
function read(d, dyes) {
  const key = d.id + JSON.stringify(dyes); let parts = opened.get(key);
  if (!parts) {
    const mats = d.mats.map((m) => { const [s, c] = m.split(' '); return dyes[c] ? s + ' ' + dyes[c].slice(1) : m; });
    parts = decode({ ...d, mats }).map((g, i) => [d.parts[i].n || 'face', g]); opened.set(key, parts);
    if (opened.size > 24) opened.delete(opened.keys().next().value);
  }
  return parts;
}
function add(k, name, geo, cat, sidePack, street) {
  let bone = rigid[name] ?? (name === 'face' || name === 'mouth' ? cheeks[+cat] : B.head);
  // 老街共用二十骨，闭眼仍用原来的眼骨，表情的备用色片和冒钞不进街坊批次
  if (street) {
    if (['teeth', 'blush', 'spiral', 'money'].includes(name)) return;
    if (bone === B.upper || bone === B.lower) bone = B.eyes;
    else if (name === 'brow' || name === 'tongue' || name === 'face' || name === 'mouth') bone = B.head;
  }
  const o = { geo, bone };
  if (sidePack && name === 'tail') o.sx = F.tail;
  if (name === 'teeth') o.z = -F.hide;
  into(k, null, o);
}
export function buildGuard(k, lod, C, rng, near) {
  const skin = rng.pick(['#f0bd94', '#dc9c6c', '#a96c48']), hair = rng.pick(['#4a2c1e', '#7a4a2a', '#8a807a']);
  const dyes = lod === 3 ? {} : { f59c62: skin, '877268': hair, '685047': hair, '4460a0': C };
  for (const [name, geo] of read(guards[lod], dyes)) if (!near || !HEAD.has(name)) add(k, name, geo, false);
  if (near) for (const [name, geo] of read(bust(guards, guard3, lod), dyes)) if (HEAD.has(name)) add(k, name, geo, false);
}
function badge(k, P) {
  if (!P.crest) return;
  CREST.forEach(([y, z, rx], i) => {
    const gold = P.crest === 3, h = gold ? F.raise * (1 + Math.sin(i * Math.PI / (CREST.length - 1))) : F.raise;
    const [w, d, r, b] = F.fin, m = P.crest === 1 ? cyl(...F.stud, 6, 0) : taper(w, h, d, r, b, 0);
    k.add(m, gold || P.crest === 1 ? GOLD : P.tip, gold ? 'gold' : 'brushed', { bone: B.head, y, z, rx });
  });
}
export function catPart(k, { part, P, side, street, lv, pk, boot, near }, lod) {
  const dyes = part === 'tail' ? { eb3c22: P.tail[0], '9e2218': P.tail[1], ffedc2: P.tail[2] } : part === 'head' || part === 'vest' ? { eb3c22: P.hood, d7301d: P.edge || P.dk, ffedc2: P.stripe, '57291b': P.tip, ffab64: P.inner } : {};
  const cloth = part === 'vest' && CAT_FIT.cloth[lv];
  if (cloth) dyes.eb3c22 = cloth[3];
  if (part === 'straps' && pk) dyes['68391e'] = CAT_FIT.straps[pk];
  for (const [name, geo] of read(near && part === 'head' ? bust(cats, cat3, lod) : cats[lod], dyes)) {
    if (part === 'shade' && (pk && name === 'bag' || boot && name === 'shoes')) continue;
    if (part !== 'shade' && (partOf[name] || 'head') !== part) continue;
    // 兜帽染色只落在兜、耳、领，运动服保留原色
    if (part === 'vest' && name !== 'collar') continue;
    add(k, name, geo, true, side, street);
  }
  if (part === 'vest') for (const [name, geo] of read(cats[lod], cloth ? { eb3c22: cloth[0], ce311a: cloth[1], '9e2218': cloth[1], ffedc2: cloth[2] } : {})) if (name === 'shirt' || name === 'arms') add(k, name, geo, true);
  if (part === 'head' && lod) badge(k, P);
}

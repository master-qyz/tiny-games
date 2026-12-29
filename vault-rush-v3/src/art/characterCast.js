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
import rabbit0 from './gpt/rabbitCast0.js';
import rabbit1 from './gpt/rabbitCast1.js';
import rabbit2 from './gpt/rabbitCast2.js';
import rabbitS from './gpt/rabbitCastShadow.js';
import bear0 from './gpt/bearCast0.js';
import bear1 from './gpt/bearCast1.js';
import bear2 from './gpt/bearCast2.js';
import bearS from './gpt/bearCastShadow.js';
import raccoon0 from './gpt/raccoonCast0.js';
import raccoon1 from './gpt/raccoonCast1.js';
import raccoon2 from './gpt/raccoonCast2.js';
import raccoonS from './gpt/raccoonCastShadow.js';
import hacker0 from './gpt/hackerCast0.js';
import hacker1 from './gpt/hackerCast1.js';
import hacker2 from './gpt/hackerCast2.js';
import hackerS from './gpt/hackerCastShadow.js';
import driver0 from './gpt/driverCast0.js';
import driver1 from './gpt/driverCast1.js';
import driver2 from './gpt/driverCast2.js';
import driverS from './gpt/driverCastShadow.js';
import swat0 from './gpt/swatCast0.js';
import swat1 from './gpt/swatCast1.js';
import swat2 from './gpt/swatCast2.js';
import swatS from './gpt/swatCastShadow.js';
import rabbitH0 from './gpt/rabbitHead0.js';
import rabbitH1 from './gpt/rabbitHead1.js';
import rabbitH2 from './gpt/rabbitHead2.js';
import rabbitH3 from './gpt/rabbitHead3.js';
import rabbitHShadow from './gpt/rabbitHeadShadow.js';
import bearH0 from './gpt/bearHead0.js';
import bearH1 from './gpt/bearHead1.js';
import bearH2 from './gpt/bearHead2.js';
import bearH3 from './gpt/bearHead3.js';
import bearHShadow from './gpt/bearHeadShadow.js';
import raccoonH0 from './gpt/raccoonHead0.js';
import raccoonH1 from './gpt/raccoonHead1.js';
import raccoonH2 from './gpt/raccoonHead2.js';
import raccoonH3 from './gpt/raccoonHead3.js';
import raccoonHShadow from './gpt/raccoonHeadShadow.js';
import { B, REST, KINDS, GOLD, wArm, wLeg, wTorso } from './characterKit.js';
import { cyl, taper } from './kit.js';
import { clamp, smooth } from '../core/util.js';
import { SLEEVE, SUIT_HEIGHT, TROUSERS } from '../data/tune/suit.js';
import { FACE as F, CREST, CAT_FIT } from '../data/tune/face.js';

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
  const nose = p.nose ?? F.nose, cornerAt = p.corner ?? F.corner, cheekAt = p.cheek ?? F.cheek;
  return (x, y, z) => {
    const a = Math.abs(x), front = unit((z - nose + F.fade) / F.fade), low = unit((p.lip + F.fade - y) / F.fade) * front;
    const corner = low * unit(a / cornerAt) * unit((cheekAt + F.fade - a) / F.fade) * unit((y - p.hinge + F.chin) / F.chin);
    let drop = unit((p.lip - y) / (p.lip - p.hinge));
    if (p.seam) { const [mid, sag, wide, bend, from, over] = x < 0 && p.leftSeam || p.seam; if (y < mid - sag * (Math.abs(x - (p.seamX || 0)) / wide) ** bend) drop = Math.max(drop, unit((from - a) / over)); } // 唇缝以下整片跟着下颌走
    const jaw = drop * (1 - corner) * unit((z - p.back) / (nose - p.back));
    return [[B.head, 1 - corner - jaw], [B.jaw, jaw], [x > 0 ? B.lipL : B.lipR, corner]];
  };
}
const cheeks = [cheek(F.guard), cheek(F.cat)];
function read(d, dyes, body = 'face') {
  const key = d.id + JSON.stringify(dyes); let parts = opened.get(key);
  if (!parts) {
    const mats = d.mats.map((m) => { const [s, c] = m.split(' '); return dyes[c] ? s + ' ' + dyes[c].slice(1) : m; });
    parts = decode({ ...d, mats }).map((g, i) => [d.parts[i].n || body, g]); opened.set(key, parts);
    if (opened.size > 24) opened.delete(opened.keys().next().value);
  }
  return parts;
}
function add(k, name, geo, cat, sidePack, street, head) {
  let bone = rigid[name] ?? (name === 'face' || name === 'mouth' ? head?.cheek ?? cheeks[+cat] : B.head);
  // 老街共用二十骨，闭眼仍用原来的眼骨，表情的备用色片和冒钞不进街坊批次
  if (street) {
    if (['teeth', 'blush', 'spiral', 'money'].includes(name)) return;
    if (bone === B.upper || bone === B.lower) bone = B.eyes;
    else if (name === 'brow' || name === 'tongue' || name === 'face' || name === 'mouth') bone = B.head;
  }
  const o = { geo, bone };
  if (sidePack && name === 'tail') o.sx = F.tail;
  if (head) { o.s = head.scale; o.y = head.y; if (head.fixed && name === 'band' || head.shadow && name !== 'ears' || head.still && bone === B.ear) o.bone = B.head; }
  if (name === 'teeth') o.z = -(head?.hide ?? F.hide);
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

// 新衣服的主体是上衣，圆头单列 N_head，替换头时不必动身体、投影或骨架。
const suits = {
  swat: ['394348', swat0, swat1, swat2, swatS],
  driver: ['923e24', driver0, driver1, driver2, driverS],
  hacker: ['85912d', hacker0, hacker1, hacker2, hackerS],
  smith: ['941e19', raccoon0, raccoon1, raccoon2, raccoonS],
  muscle: ['11645c', bear0, bear1, bear2, bearS],
  runner: ['ffb011', rabbit0, rabbit1, rabbit2, rabbitS],
};
// 五个伙计和特警共用这张表。每行依次是远、中、近、特写和投影，没装的保留衣服里的圆头。
const heads = {
  smith: [raccoonH0, raccoonH1, raccoonH2, raccoonH3, raccoonHShadow],
  muscle: [bearH0, bearH1, bearH2, bearH3, bearHShadow],
  runner: [rabbitH0, rabbitH1, rabbitH2, rabbitH3, rabbitHShadow],
};
// 六颗头配齐就默认切换。没配齐用 ?newCrew 预览，?oldCast 随时整套退回。
const Q = new URLSearchParams(globalThis.location?.search);
export const cast = { on: !Q.has('oldCast'), crew: Q.has('newCrew') || Object.keys(suits).every((kind) => heads[kind] && F[kind]) };
export const hasSuit = (kind) => cast.crew && !!suits[kind];
export const suitFace = (kind) => cast.on && hasSuit(kind) && heads[kind] ? F[kind] : null;
// 内侧缝线跟着胸骨转，外侧和肘部仍用原来的手臂权重。
function sleeve(x, y) {
  if (y <= SLEEVE.start) return rigid.arms(x, y);
  const a = unit((y - SLEEVE.start) / SLEEVE.span) * (1 - unit((Math.abs(x) - SLEEVE.inner) / SLEEVE.width));
  return blend(x > 0 ? B.armL : B.armR, B.chest, a);
}
function trousers(x, y) {
  if (y <= TROUSERS.start) return rigid.legs(x, y);
  return blend(x > 0 ? B.thighL : B.thighR, B.hips, unit((y - TROUSERS.start) / TROUSERS.span));
}
const suitBones = { ...rigid, head: B.head, arms: sleeve, legs: trousers, badge: wTorso, plume: B.tail, shield: B.handL };
export function buildSuit(k, kind, lod, color, near, street) {
  const p = suitFace(kind);
  const [dye, ...levels] = suits[kind], model = levels[lod], s = SUIT_HEIGHT[kind] / KINDS[kind].scale;
  for (const [name, geo] of read(model, color && lod !== 3 ? { [dye]: color } : {}, 'shirt')) {
    if (p && name === 'head') continue;
    // 原稿整幅等比换算，权重仍在原曲面的位置采样。
    const w = suitBones[name], bone = typeof w === 'function' ? (x, y, z) => w(x / s, y / s, z / s) : w;
    into(k, null, { geo, bone, s });
  }
  if (p) {
    const set = heads[kind], shadow = lod === 3, d = shadow ? set[4] : near ? bust(set, set[3], lod) : set[lod];
    // 单独打包的头可以用源头骨为原点，也能直接沿用整人图纸的脚底原点。
    const head = { scale: s, y: p.local ? REST[B.head][1] * s : 0, cheek: cheek(p), hide: p.hide, fixed: p.bandFixed, still: street && !p.ear, shadow };
    for (const [name, geo] of read(d, {})) add(k, name, geo, false, false, street, head);
  }
}

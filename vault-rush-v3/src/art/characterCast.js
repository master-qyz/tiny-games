// 图纸的部件沿用 gpt 解码和 Kit 合批。这里只在出生、换装时跑，表情用的面也一次装好。
import { shadeCast } from './characterShade.js';
import { Mesh, MeshBasicMaterial } from 'three';
import { ToyMaterial } from './materials.js';
import { into, decode } from './gpt/index.js';
import { SKIN } from '../data/tune/skin.js';
import { afterSheet, blankSheet, restOf, hasSkin, tuneOf, hug, skinParts, skinMat, assemble, geometryOf } from './castSkin.js';
import { characterSurface } from './characterSurface.js';
import cat0 from './gpt/catCast0.js';
import cat1 from './gpt/catCast1.js';
import cat2 from './gpt/catCast2.js';
import cat3 from './gpt/catCast3.js';
import catCollar from './gpt/catCollar.js';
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
import hackerH0 from './gpt/hackerHead0.js';
import hackerH1 from './gpt/hackerHead1.js';
import hackerH2 from './gpt/hackerHead2.js';
import hackerH3 from './gpt/hackerHead3.js';
import hackerHShadow from './gpt/hackerHeadShadow.js';
import driverH0 from './gpt/driverHead0.js';
import driverH1 from './gpt/driverHead1.js';
import driverH2 from './gpt/driverHead2.js';
import driverH3 from './gpt/driverHead3.js';
import driverHShadow from './gpt/driverHeadShadow.js';
import swatH0 from './gpt/swatHead0.js';
import swatH1 from './gpt/swatHead1.js';
import swatH2 from './gpt/swatHead2.js';
import swatH3 from './gpt/swatHead3.js';
import swatHShadow from './gpt/swatHeadShadow.js';
import { B, REST, KINDS, GOLD, wArm, wLeg, wTorso } from './characterKit.js';
import { Kit, box, tube, extrude, starPts, cyl, taper, SURF } from './kit.js';
import { clamp, smooth } from '../core/util.js';
import { SLEEVE, SUIT_HEIGHT, TROUSERS } from '../data/tune/suit.js';
import { FACE as F, CREST, CAT_FIT } from '../data/tune/face.js';

const cats = [cat0, cat1, cat2, catS], guards = [guard0, guard1, guard2, guardS], opened = new Map();
// 镜头凑到脸前用的头，只有头，身子还是平时那份。最低档的凑近也只升一级
const bust = (set, top, lod) => (lod ? top : set[1]), HEAD = new Set(guard3.parts.map((p) => p.n || 'face'));
const partOf = { shirt: 'vest', arms: 'vest', collar: 'vest', neck: 'vest', legs: 'pants', hips: 'pants', hands: 'gloves', shoes: 'shoes', tail: 'tail', straps: 'straps', bag: 'backpack', money: 'backpack' };
const rigid = { collar: B.chest, hips: B.hips, money: B.bagTop, bag: B.bag, tail: B.tail, ears: B.ear, hat: B.ear, band: B.ear, visor: B.ear, star: B.ear, light: B.handR, upper: B.upper, lower: B.lower, eye: B.lower, eyes: B.eyes, spiral: B.eyes, tongue: () => blend(B.head, B.jaw, F.lick), tuft: B.head, shirt: wTorso, straps: wTorso };
const side = (a, b) => (x) => [[x > 0 ? a : b, 1]], blend = (a, b, k) => [[a, 1 - k], [b, k]], unit = (a) => smooth(clamp(a, 0, 1));
const limb = (fn) => { const l = fn(1), r = fn(-1); return (x, y) => (x > 0 ? l : r)(x, y); };
const lips = side(B.lipL, B.lipR);
Object.assign(rigid, { legs: limb(wLeg), arms: limb(wArm), shoes: side(B.footL, B.footR), hands: side(B.handL, B.handR), brow: side(B.browL, B.browR), blush: B.jaw, teeth: lips,
  neck: (x, y) => blend(B.chest, B.head, unit((y - 1) / F.chin)) });
// 口腔和脸颊在唇缘共用一组权重，张嘴时内壁跟着边走。眼窝边留在头上。
function cheek(p) {
  const nose = p.nose ?? F.nose, cornerAt = p.corner ?? F.corner, cheekAt = p.cheek ?? F.cheek, center = p.chin ? p.seamX : 0;
  return (x, y, z) => {
    const a = Math.abs(x - center), front = unit((z - nose + F.fade) / F.fade), low = unit((p.lip + F.fade - y) / F.fade) * front;
    // 小嘴的嘴角离唇缝近，按唇缝的宽度收权重，别把长鼻子也拉着走。
    const corner = p.chin ? unit((a / cornerAt) ** 2) * unit((cheekAt - a) / p.seam[5]) * unit(1 - Math.abs(y - p.seam[0]) / p.chin) * unit((z - p.back) / (nose - p.back)) : low * unit(a / cornerAt) * unit((cheekAt + F.fade - a) / F.fade) * unit((y - p.hinge + F.chin) / F.chin);
    let drop = unit((p.lip - y) / (p.lip - p.hinge));
    if (p.seam) { const [mid, sag, wide, bend, from, over] = x < 0 && p.leftSeam || p.seam; if (y < mid - sag * (Math.abs(x - (p.seamX || 0)) / wide) ** bend) drop = Math.max(drop, unit((from - a) / over)); } // 唇缝以下整片跟着下颌走
    const jaw = drop * (1 - corner) * unit((z - p.back) / (nose - p.back));
    return [[B.head, 1 - corner - jaw], [B.jaw, jaw], [x > center ? B.lipL : B.lipR, corner]];
  };
}
const cheeks = [cheek(F.guard), cheek(F.cat)];
function read(d, dyes, body = 'face') {
  const key = d.id + JSON.stringify(dyes); let parts = opened.get(key);
  if (!parts) {
    const mats = d.mats.map((m) => { const [s, c] = m.split(' '); return dyes[c] ? s + ' ' + dyes[c].slice(1) : m; });
    parts = decode({ ...d, mats }, characterSurface(d, body, SURF)).map((g, i) => [d.parts[i].n || body, g]); opened.set(key, parts);
    if (opened.size > 24) opened.delete(opened.keys().next().value);
  }
  return parts;
}
function add(k, name, geo, cat, sidePack, street, head) {
  const p = head?.profile;
  let bone = rigid[name] ?? (name === 'face' || name === 'mouth' ? head?.cheek ?? cheeks[+cat] : B.head);
  if (p?.screen) bone = street ? B.head : screenBone(name, p);
  else if (p?.slide) {
    if (name === 'phones') bone = B.chest;
    if (name === 'hat' || name === 'visor') bone = B.head;
    if (name === 'frame' || name === 'lens') bone = B.ear;
    if (name === 'tongue') bone = () => blend(B.head, B.jaw, p.lick);
  }
  // 老街共用二十骨，闭眼仍用原来的眼骨，表情的备用色片和冒钞不进街坊批次
  if (street) {
    if (['teeth', 'blush', 'spiral', 'crush', 'money'].includes(name)) return;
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
  if (part === 'crest') return badge(k, P);
  const dyes = part === 'tail' ? { eb3c22: P.tail[0], '9e2218': P.tail[1], ffedc2: P.tail[2] } : part === 'head' || part === 'vest' ? { eb3c22: P.hood, d7301d: P.edge || P.dk, ffedc2: P.stripe, '57291b': P.tip, ffab64: P.inner } : {};
  const cloth = part === 'vest' && CAT_FIT.cloth[lv];
  if (cloth) dyes.eb3c22 = cloth[3];
  if (part === 'straps' && pk) dyes['68391e'] = CAT_FIT.straps[pk];
  for (const [name, geo] of read(near && part === 'head' ? bust(cats, cat3, lod) : cats[lod], dyes)) {
    if (part === 'shade' && (pk && name === 'bag' || boot && name === 'shoes')) continue;
    if (part !== 'shade' && (partOf[name] || 'head') !== part) continue;
    // 换特写头时仍从身体取脖子。兜帽染色只落在兜、耳、领，运动服保留原色
    if (part === 'vest' && name !== 'collar' && name !== 'neck') continue;
    if (near && name === 'collar') { into(k, null, { geo: read(catCollar, dyes, 'collar')[0][1], bone: B.chest, y: REST[B.head][1] }); continue; }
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
// 五个伙计和特警共用这张表。每行依次是远、中、近、特写和投影，镜片也跟着头换档。
const heads = {
  swat: [swatH0, swatH1, swatH2, swatH3, swatHShadow],
  driver: [driverH0, driverH1, driverH2, driverH3, driverHShadow],
  hacker: [hackerH0, hackerH1, hackerH2, hackerH3, hackerHShadow],
  smith: [raccoonH0, raccoonH1, raccoonH2, raccoonH3, raccoonHShadow],
  muscle: [bearH0, bearH1, bearH2, bearH3, bearHShadow],
  runner: [rabbitH0, rabbitH1, rabbitH2, rabbitH3, rabbitHShadow],
};
// 道具栏里的伙计名字和蒙皮模型名不同，坐车和探窗用同一张表。
export const CREW_KIND = { rabbit: 'runner', bear: 'muscle', raccoon: 'smith', hacker: 'hacker', driver: 'driver', swat: 'swat' };
// 比较旧造型时用 ?oldCast，老板、保安和六套衣服一起切换。
// ?oldSkin 只把猫老板和兔子换回上一版，别人不动。
const ask = new URLSearchParams(globalThis.location?.search);
export const cast = { on: !ask.has('oldCast'), skin: !ask.has('oldSkin') };
export const skinned = (kind) => cast.on && cast.skin && hasSkin(kind);
export const hasSuit = (kind) => !!suits[kind];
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
// 侧看时，绿玻璃的反光盖住内屏和外片之间的空隙。沿用镜片这一次绘制。
function visorGlass(p) {
  const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: p.opacity });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlass = { value: p.glass }; sh.uniforms.uTint = { value: p.tint };
    sh.vertexShader = 'uniform vec4 uGlass; uniform vec3 uTint; varying float vRim;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec3 view = normalize((isOrthographic ? vec3(0., 0., 1.) : -mvPosition.xyz) * normalMatrix);
      float edge = smoothstep(uGlass.x, uGlass.y, dot(normal, view));
      vRim = 1. - edge * smoothstep(uGlass.z, uGlass.w, view.z / max(length(view.xz), .001));
      vColor.rgb += uTint * vRim;`);
    sh.fragmentShader = 'varying float vRim;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a = mix(opacity, 1., vRim);');
  };
  return mat;
}
// 镜片和本体同一次解码。高、中档挂在镜架骨或头骨上，换档只切几何，不投影。
const glass = new Map(), lenses = new Map();
const headAt = (set, lod, near) => lod === 3 ? set[4] : near ? bust(set, set[3], lod) : set[lod];
export function suitLens(kind, bones, lod) {
  const p = suitFace(kind);
  if (!p?.opacity || !lod) return null;
  const s = SUIT_HEIGHT[kind] / KINDS[kind].scale, pivot = p.slide ? B.ear : B.head;
  if (!glass.has(kind)) {
    const mat = p.screen ? visorGlass(p) : new ToyMaterial({ transparent: true, depthWrite: false, opacity: p.opacity });
    mat.userData.shared = true; glass.set(kind, mat);
  }
  const geo = (near) => lenses.get(headAt(heads[kind], lod, near)), sheet = new Mesh(geo(false), glass.get(kind));
  sheet.scale.setScalar(s); sheet.position.y = REST[B.head][1] * s - REST[pivot][1]; bones?.[pivot].add(sheet);
  return { sheet, wear(near) { sheet.geometry = geo(near); } };
}
// 特警的眼皮从内眼角到外眼角按二次曲线分权重，中间借用下颌骨。瞳孔借左右嘴角骨独立缩放。
function screenBone(name, p) {
  if (name === 'eyes') return lips;
  if (name === 'crush') return B.ear;
  if (name !== 'eye' && name !== 'upper' && name !== 'lower') return rigid[name] ?? B.head;
  return (x) => {
    const t = clamp(((Math.abs(x - p.center) - p.width) / p.radius + 1) / 2, 0, 1);
    return [[B.upper, (1 - t) ** 2], [B.jaw, 2 * t * (1 - t)], [B.lower, t * t]];
  };
}
/** 背带那一块里还带着旧外套的拉链，新外套上已经画了，拿掉 */
function noZip(geo) {
  const g = geo.clone(), P = g.attributes.position, I = [...g.index.array], thin = (i) => Math.abs(P.getX(i)) < .016 && P.getZ(i) > 0;
  g.setIndex(I.filter((_, i) => { const t = i - i % 3; return !(thin(I[t]) && thin(I[t + 1]) && thin(I[t + 2])); })); return g;
}
/** 盾牌也要投影，借老模型那块粗的 */
function shieldShade(kind, at) {
  const k = new Kit({ ao: 0 }); k.si = []; k.sw = []; into(k, null, { geo: read(suits[kind][4], {}, 'shirt').find((p) => p[0] === 'shield')[1], bone: suitBones.shield, ...at }); const F = Float32Array;
  return [{ n: k.pos.length / 3, pos: new F(k.pos), nor: new F(k.nor), col: new F(k.col), pbr: new F(k.pbr), si: new Uint16Array(k.si), sw: new F(k.sw), idx: k.idx }];
}
// 同场撞衫的人另有几套衣服。按衣料的贴图三角画遮罩，比原色的方向，亮暗沿用原图。脸、手和挂件用的白块都留原样。
function redye(kind, im, rule, to) {
  const w = im.width, h = im.height, [r, g, b] = rule.from, norm = Math.hypot(r, g, b), c = document.createElement('canvas'); c.width = w; c.height = h;
  const p = c.getContext('2d', { willReadFrequently: true }); p.beginPath();
  for (const { uv, idx } of skinParts(kind, 'game', (id) => id === 'vest' || kind === 'clerk' && id === 'pants')) {
    for (let i = 0; i < idx.length; i += 3) { for (let j = 0; j < 3; j++) { const a = idx[i + j] * 2; p[j ? 'lineTo' : 'moveTo'](uv[a] * w, uv[a + 1] * h); } p.closePath(); }
  }
  p.fill(); p.stroke(); const mask = p.getImageData(0, 0, w, h).data;
  p.clearRect(0, 0, w, h); p.drawImage(im, 0, 0); const img = p.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!mask[i + 3]) continue;
    const k = Math.hypot(d[i], d[i + 1], d[i + 2]) / norm;
    if (Math.hypot(d[i] - k * r, d[i + 1] - k * g, d[i + 2] - k * b) < rule.range * k * norm) for (let j = 0; j < 3; j++) d[i + j] = to[j] * k;
  }
  p.putImageData(img, 0, 0); return c;
}
const uniforms = new Map();
/** 第 index 个同款的人穿哪身。0 是原来那身（返回空）。材质先给出去，原图解开了再染，和原图在同一道黑幕里备好 */
export function uniform(kind, index) {
  const rule = SKIN.clothes[kind], n = rule && skinned(kind) ? index % (rule.to.length + 1) : 0; if (!n) return null;
  const id = kind + n; let m = uniforms.get(id); if (m) return m;
  const base = skinMat(kind, 'game'), map = blankSheet(); m = new ToyMaterial({ map }); m.userData.shared = true; m.userData.skin = kind; uniforms.set(id, m);
  afterSheet(kind, () => { map.image = redye(kind, base.map.image, rule, rule.to[n - 1]); map.needsUpdate = true; }); return m;
}
/** 离开银行把显存让出来，染好的图留着，下次直接上传 */
export const releaseUniforms = () => { for (const m of uniforms.values()) m.map.dispose(); };

// 背箱、相机和印章合进同一张网。箱子跟着胸骨，挂绳的末端埋在箱扣和镜头座里。
function extraWear(k, W, rest) {
  const bone = B.chest, trim = '#ffedc6', ink = '#33282a';
  if (W.cooler) k.at(W.cooler, () => {
    k.add(box(.61, .4, .264, .032), '#13685c', 'satin', { bone });
    k.add(box(.626, .073, .28, .013), trim, 'satin', { bone, y: .142 });
    k.add(extrude(starPts(.097, .049), .012, 0), GOLD, 'satin', { bone, z: -.134, y: -.038, ry: Math.PI });
    k.both((q, s) => q.add(tube(W.straps.map(([x, y, z]) => [s*x, y - W.cooler.y, z - W.cooler.z]), .023, 13, 5), '#143e36', 'cloth', { bone }));
  });
  if (W.camera) {
    k.both((q, s) => q.add(tube(W.cord.map(([x, y, z]) => [s*x, y, z]), .014, 7, 5), ink, 'leather', { bone }));
    k.at(W.camera, () => {
      k.add(box(.258, .167, .091, .016), ink, 'satin', { bone }); k.add(box(.262, .041, .094, .008), '#d1d8d6', 'metal', { bone, y: .055 });
      k.add(cyl(.069, .071, .051, 12, .006), '#243344', 'metal', { bone, z: .06, rx: Math.PI/2 });
      k.add(cyl(.05, .05, .015, 12, 0), '#477fb5', 'glassy', { bone, z: .086, rx: Math.PI/2 });
    });
  }
  if (W.stamp) {
    const [x,y,z] = rest[B.handL], bone = B.bit;
    k.at({ x,y,z, ...W.stamp }, () => {
      k.add(cyl(.04, .049, .208, 10, .009), ink, 'wood', { bone, y: -.015 });
      k.add(cyl(.097, .101, .059, 12, .01), '#ac2920', 'paint', { bone, y: -.144 });
      k.add(cyl(.094, .094, .018, 12, 0), ink, 'rubber', { bone, y: -.178 });
    });
  }
}
/** 带贴图的伙计：新身体加上原来的挎包。保安的手电、特警的盾也走这里。挎包和背带是单色的，照新身材挪一挪 */
export function buildMate(kind, lod, near, street) {
  const plain = street && !lod, size = near ? 'near' : 'game', main = skinParts(kind, size, undefined, plain), body = main.length, k = new Kit({ ao: .22 }); k.si = []; k.sw = []; let cut = Infinity;
  const W = tuneOf(kind).wear; if (W?.cooler || W?.camera || W?.stamp) extraWear(k, W, restOf(kind));
  else if (W) for (const [name, geo] of read(suits[kind]?.[1 + lod] || guards[lod], {}, 'shirt').sort((a, b) => (a[0] === 'straps') - (b[0] === 'straps'))) { if (name === 'straps') cut = k.pos.length / 3; if (W[name]) into(k, null, { geo: name === 'straps' ? noZip(geo) : geo, bone: name === 'light' && !street ? B.bit : suitBones[name], ...W[name] }); }
  const F32 = Float32Array, n = k.pos.length / 3; if (n) main.push({ n, pos: new F32(k.pos), nor: new F32(k.nor), col: new F32(k.col), pbr: new F32(k.pbr), si: new Uint16Array(k.si), sw: new F32(k.sw), idx: k.idx });
  if (cut < n) { const c = main.at(-1), h = hug({ n: n - cut, pos: c.pos.subarray(cut * 3), nor: c.nor.subarray(cut * 3), si: c.si.subarray(cut * 4), sw: c.sw.subarray(cut * 4) }, kind, size); c.pos.set(h.pos, cut * 3); c.si.set(h.si, cut * 4); c.sw.set(h.sw, cut * 4); }
  const from = main.slice(0, body).reduce((s, c) => s + c.n, 0), D = assemble(main, lod ? [...skinParts(kind, 'shade'), ...(W?.shield ? shieldShade(kind, W.shield) : [])] : [], plain ? null : skinMat(kind, size)); if (n) shadeCast(D, from * 3, 0, D.n, (from + n) * 3);
  return geometryOf(D);
}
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
    const shadow = lod === 3, body = k.idx.length;
    // 单独打包的头可以用源头骨为原点，也能直接沿用整人图纸的脚底原点。
    const head = { profile: p, scale: s, y: p.local ? REST[B.head][1] * s : 0, cheek: p.screen ? null : cheek(p), hide: p.hide, fixed: p.bandFixed, still: street && !p.ear, shadow };
    const put = (d) => {
      for (const [name, geo] of read(d, {}, p.screen ? 'helmet' : 'face')) {
        // 老街和低档把墨镜并入本体，面罩直接露出实色内屏，以免盖住眼睛。
        if (name === 'lens') {
          if (!street && lod) { if (d !== heads[kind][0] && !lenses.has(d)) lenses.set(d, geo); continue; }
          if (p.screen) continue;
        }
        add(k, name, geo, false, false, street, head);
      }
    };
    put(headAt(heads[kind], lod, near));
    // 银行地板倒影仍用原身，只把近景和特写头换成远景。这里一次存好索引，渲染时只切范围。
    if (p.opacity && !street && !shadow && lod && (lod === 2 || near)) return () => {
      for (let i = 0; i < body; i++) k.idx.push(k.idx[i]);
      const start = k.pos.length, tri = k.idx.length;
      put(heads[kind][0]); shadeCast(k, start, tri); // 倒影的小头也要梳理发丝，身体用上面已经算好的顶点。
    };
  }
}

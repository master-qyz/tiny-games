// 换装时取 Blender 零件。手脚只存一边，左右镜像后分别绑骨。各个小级仍按铭牌加东西。
import { decode, into } from './gpt/index.js';
import { characterSurface } from './characterSurface.js';
import wear0 from './gpt/catWear0.js';
import wear1 from './gpt/catWear1.js';
import wear2 from './gpt/catWear2.js';
import bags0 from './gpt/catBags0.js';
import bags1 from './gpt/catBags1.js';
import bags2 from './gpt/catBags2.js';
import { stageOf } from '../data/stages.js';
import { B, wTorso } from './characterKit.js';
import { CAT_FIT as F } from '../data/tune/face.js';

const bags = [bags0, bags1, bags2], clothes = [wear0, wear1, wear2], ready = [];
function pieces(q) {
  if (ready[q]) return ready[q];
  const parts = {};
  for (const [d, name] of [[clothes[q], 'mitt'], [bags[q], 'canvas']]) decode(d, characterSurface(d, name)).forEach((g, i) => { parts[d.parts[i].n || name] = g; });
  return ready[q] = parts;
}
const at = ([x, y, z]) => ({ x, y, z });
export function wearPart(k, { part, lv, st, pk, street, skin }, lod) {
  const shoulder = skin ? (x) => [[x > 0 ? B.padL : B.padR, 1]] : B.armL; // 新身体的护肩有自己的骨头，跟着胳膊往外翻
  const shadow = lod === 3, q = shadow ? 0 : lod, parts = pieces(q);
  const add = (name, bone, o) => { if (parts[name]) into(k, null, { geo: parts[name], bone, ...o }); };
  const both = (name, left, o) => { for (const sx of [-1, 1]) add(name, sx === 1 || typeof left === 'function' ? left : left + (left >= B.thighL ? B.thighR - B.thighL : B.armR - B.armL), { sx, ...o }); };
  const mast = () => add('mast', B.rig, at(F.pole)), fork = () => {
    const [x, z, sx] = F.fork[pk === 1 ? 5 : pk === 4 || pk === 5 ? 6 : stageOf('backpack', pk)];
    add(shadow ? 'shadeJack' : 'jack', B.bag, { x, z }); if (!shadow) add('clamp', B.bag, { x, z, sx });
  };
  if (shadow) {
    if (part === 'backpack') { add(st < 3 ? 'shadeBag' : 'shadeVault', B.bag); if (lv >= 5 && st === 2) add('shadeRoll', B.bag); if (st === 3) add('shadeWheel', B.bag); if (st === 4) add('shadeStack', B.bag); }
    if (part === 'gloves') both('shadeHand', B.handL);
    if (part === 'shoes') both('shadeFoot', B.footL);
    if (part === 'exo' && st > 1) both('shadeArm', B.armL);
    if (part === 'jammer' && st >= 2) { mast(); if (st === 3) add('shadeRadar', B.dish, at(F.dish)); else add('shadeMast', B.rig); }
    if (part === 'jack') fork();
    return;
  }
  if (part === 'backpack') {
    const put = (name) => add(name, B.bag);
    put([null, 'canvas', lv < 6 ? 'hike' : 'camp', 'cart', 'vault'][st]);
    if (st === 1) { if (lv >= 2) put('patch'); if (lv >= 3) put('water'); }
    if (st === 2) { if (lv >= 5) { put('roll'); put('band'); } if (lv >= 6) put('pouch'); if (lv >= 7) put('rope'); }
    if (st === 3) { if (lv >= 9) put('box'); if (lv >= 10) put('bars'); if (lv >= 11) put('lamp'); }
    if (st === 4) put('vents');
    if (!street) add('cash', B.bagTop, at(F.cash[st]));
  } else if (part === 'gloves') {
    const hand = (n, o) => both(n, B.handL, o);
    hand([null, 'mitt', lv < 6 ? 'oven' : 'boxer', 'boxer', 'power'][st]);
    const sy = F.cuff[Math.min(lv, F.cuff.length) - 1]; hand([null, 'rib', lv < 6 ? 'wool' : 'ring', 'ring', 'gauntlet'][st], { sy, y: (1 - sy) * F.wrist });
    if (lv === 7 || lv === 8 || lv === 9) hand(lv === 7 ? 'silver' : 'brass'); if (lv === 3) hand('grip'); if (lv >= 5 && lv < 8) hand('studs'); if (lv >= 9) hand('twin');
  } else if (part === 'shoes') {
    const boot = (n) => both(n, B.footL);
    boot([null, 'shoe', lv < 6 ? 'air' : 'spring', 'jet'][st]);
    if (lv === 2 || lv === 3) boot('sole'); if (lv === 3) boot('reflect'); if (lv === 5) boot('column'); if (lv === 7) boot('ankle');
  } else if (part === 'exo') {
    both('brace', B.foreL); if (lv >= 2) both('hinge', B.armL); if (lv >= 3) both('rail', B.armL);
    if (st > 1) { const sy = F.cap[+(lv > 4)]; both(lv < 7 ? 'pad' : lv === 7 ? 'hazard' : st === 3 ? 'plate' : 'dome', shoulder, { sy, y: F.shoulder * (1 - sy) }); }
    if (lv >= 6) both('ram', B.armL); if (lv >= 8) both('leg', B.thighL); if (lv >= 9) both('knee', B.shinL);
    if (lv >= 10) both('hip', B.thighL); if (lv >= 11) both('fins', shoulder);
  } else if (part === 'jammer') {
    if (st === 1) { add('ear', B.head); if (lv === 3) add('mic', B.head); } else mast();
    if (st < 3) {
      if (st === 2) add('crossbar', B.rig, { ...at(F.dish), sx: (lv - 3) * F.bar });
      const phone = st === 1, n = phone ? (lv === 3 ? 2 : 1) : lv - 2, bone = phone ? B.head : B.rig;
      for (let j = 0; j < n; j++) {
        const i = j - (n - 1) / 2, [x, y, z] = phone ? F.phone : F.dish, [gap, tilt] = F.aerial, [h, rise, lean] = F.stalk;
        const sy = 1 + rise * (lv - 1 - Math.abs(i)), rz = -i * tilt - lean, px = x + gap * i;
        add('aerial', bone, { x: px, y, z, sy, rz }); add('knob', bone, { x: px - h * sy * Math.sin(rz), y: y + h * sy * Math.cos(rz), z });
      }
    } else add(lv === 10 ? 'wok' : 'dish', B.dish, { ...at(F.dish), s: F.pan[lv - 8] });
  } else if (part === 'flash') {
    if (lv >= 3) add('belt', B.chest);
    const [step, y, front, curve] = F.can;
    for (let j = 0; j < lv; j++) { const i = j - (lv - 1) / 2; add('can', B.chest, { x: i * step, y, z: front - i * i * curve }); }
  } else if (part === 'jack') fork();
  else if (part === 'drill') add('drill', B.thighR);
  else if (part === 'vest') both([null, null, 'pocket', 'coatPin', 'lock'][lv], wTorso);
}

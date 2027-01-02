// 只写本人的骨头。两只眼共用眼睑轴，旧眼骨管视线。转圈眼和红脸藏在眼睛、面颊后面。
import { B, BONES } from './characterKit.js';
import { clamp, damp } from '../core/util.js';
import { EXPRESSIONS as poses, FACE as F } from '../data/tune/face.js';
import { SKIN } from '../data/tune/skin.js';
import { jointsOf, tuneOf } from './castSkin.js';

function mood(st, hero, p) {
  if (st.face) return st.face;
  if (st.grabbed) return 'scream';
  const hit = st.bump;
  if (hit?.r && !hit.r.graze && hit.r.t < F.impact) return 'splat';
  if (p?.screen && st.duty === 'stun') return st.elapsed < F.impact ? 'splat' : 'dizzy';
  if (st.stun || hit?.dizzy > 0 || hit?.trip > 0) return 'dizzy';
  if (p?.screen) {
    if (st.scared || st.duty === 'pin' || st.duty === 'alert') return 'scream';
    if (st.scored || st.action === 'proud' || st.duty === 'enter') return 'grin';
    if (st.duty === 'patrol') return 'scan';
    if (st.duty === 'windup') return 'wide';
  }
  if (p?.slide && !st.scared && (p.sleepy ? st.duty === 'sleep' || st.duty === 'nap' || st.action === 'listen' : st.action === 'proud' || st.action === 'wave')) return p.special;
  if (!hero) {
    switch (st.duty) {
      case 'sleep': case 'nap': return 'sleep';
      case 'windup': case 'lunge': case 'alert': return 'roar';
      case 'recover': return 'pant';
      case 'chase': return st.elapsed < F.shout ? 'roar' : 'pant';
    }
    return st.scared ? 'roar' : 'idle';
  }
  if (st.scared) return 'scream';
  if (st.scored || st.action === 'cheer' || st.action === 'proud') return 'grin';
  if (hit?.holdK > F.alert || st.carry && st.carry !== 'none' && st.carry !== 'stack') return 'heave';
  return st.speed > F.run ? 'run' : 'idle';
}
// 屏幕上的眼白和发光边沿一起弯。只动骨头，撞扁和晕圈从屏后切到眼白的位置。
function screenFace(b, p) {
  const a = [...p.poses.idle], spiral = b[B.eyes], pinch = b[B.ear];
  let gaze = 0;
  return function face(dt, st, t, blink) {
    const name = mood(st, false, p), q = p.poses[p.alias[name] || name] || p.poses.idle;
    const crush = name === 'splat', dizzy = name === 'dizzy', shut = blink && !dizzy && !crush;
    for (let i = 0; i < a.length; i++) a[i] = damp(a[i], q[i], F.follow, dt);
    const open = dizzy ? q[3] : shut ? p.poses.sleep[3] : a[3], bend = dizzy ? 0 : a[5], tilt = dizzy ? 0 : a[6], hide = crush ? -p.turn : 0;
    for (let i = -1; i <= 1; i++) {
      const id = i < 0 ? B.upper : i > 0 ? B.lower : B.jaw, bone = b[id];
      bone.scale.y = open;
      bone.position.y = p.eye + (BONES[id][3] - p.eye) * open + i * tilt + (i ? -bend / 2 : bend * 1.5);
      bone.position.z = BONES[id][4] + hide;
    }
    gaze = damp(gaze, clamp(st.gaze ?? st.look ?? 0, -1, 1), F.follow, dt);
    // 缩瞳绕各自的中心，扫视时按屏幕斜率补深度。
    const show = q[4] && !shut, r = show ? Math.max(p.poses.scream[4], a[4]) : 1, shift = gaze * p.gaze;
    for (let s = -1; s <= 1; s += 2) {
      const id = s > 0 ? B.browL : B.browR, brow = b[id], x = p.center + s * p.width, dx = BONES[id][2] - x, dy = BONES[id][3] - p.brow;
      const sn = s * Math.sin(a[2]), cs = Math.cos(a[2]);
      brow.rotation.z = s * a[2];
      brow.position.set(x + cs * dx - sn * dy, p.brow + sn * dx + cs * dy + a[s > 0 ? 0 : 1], BONES[id][4]);
      const k = s > 0 ? B.lipL : B.lipR, dot = b[k], cx = p.center + s * p.pupil;
      dot.scale.set(r, Math.min(r, open), r);
      dot.position.set(cx + (BONES[k][2] - cx) * r + shift, p.eye + (BONES[k][3] - p.eye) * dot.scale.y + bend / 2, p.pupilZ + (BONES[k][4] - p.pupilZ) * r - s * shift * p.slope - (show ? 0 : p.turn));
    }
    spiral.scale.y = 1;
    spiral.position.set(dizzy ? Math.cos(t * F.daze) * F.wobble : 0, BONES[B.eyes][3] + (dizzy ? Math.sin(t * F.daze) * F.wobble : 0), BONES[B.eyes][4] + (dizzy ? p.turn : 0));
    pinch.position.z = BONES[B.ear][4] + (crush ? p.turn : 0);
  };
}
export function expression(b, hero, profile) {
  if (profile?.screen) return screenFace(b, profile);
  const p = profile || (hero ? F.cat : F.guard), a = [...poses.idle], eye = b[B.eyes], up = b[B.upper], low = b[B.lower], jaw = b[B.jaw];
  let gaze = 0, lift = 0, slide = 0;
  return function face(dt, st, t, blink) {
    const name = mood(st, hero || profile && !profile.duty, profile), q = p.poses?.[name] || poses[name] || poses.idle, dazed = name === 'dizzy', pant = name === 'pant', breath = pant ? Math.sin(t * F.breathe) : 0;
    for (let i = 0; i < a.length; i++) a[i] = damp(a[i], q[i], F.follow, dt);
    if (p.slide) {
      slide = damp(slide, name === p.special || name === 'sleep' && p.sleepy ? 1 : 0, F.follow, dt);
      b[B.ear].position.set(0, BONES[B.ear][3] + slide * p.slide[0], slide * p.slide[1]);
    }
    const open = blink && !dazed ? poses.sleep[3] : a[3], bite = a[9], push = a[8];
    for (let s = -1; s <= 1; s += 2) {
      const brow = b[s > 0 ? B.browL : B.browR], lip = b[s > 0 ? B.lipL : B.lipR];
      // 同一条骨骼，绕各自的眉心转。保安的眉心低，抬得太狠会碰到帽檐。
      const axis = BONES[B.browL], rise = a[s > 0 ? 0 : 1], turn = a[2] * p.arch;
      const dx = s * (p.width - axis[2]), dy = p.brow - axis[3], sn = s * Math.sin(turn), cs = Math.cos(turn);
      brow.position.set(s * p.width - cs * dx + sn * dy, p.brow - sn * dx - cs * dy + Math.min(rise, p.raise), axis[4]);
      brow.rotation.z = s * turn;
      lip.position.set(s * (F.corner + a[7] * (p.widen ?? 1)), BONES[B.lipL][3] + (a[s > 0 ? 5 : 6] + push * F.stretch) * (p.smile ?? 1), BONES[B.lipL][4] + bite * (p.tooth ?? F.tooth));
      lip.scale.z = 1 - bite * (p.squash ?? F.squash);
    }
    jaw.position.y = BONES[B.jaw][3] + p.close - a[4] * (a[4] > 0 ? p.gape : 1) - breath * F.puff;
    jaw.position.z = BONES[B.jaw][4] + push * (p.tongue ?? F.tongue) - (hero || profile ? 0 : Math.max(0, p.close - a[4]));
    jaw.scale.z = 1 - push * (p.pout ?? F.pout);
    low.scale.y = open; up.scale.y = Math.max(open, F.shut);
    up.position.y = low.position.y = p.eye + (BONES[B.upper][3] - p.eye) * open;
    up.position.z = BONES[B.upper][4] + (1 - open) * F.lid;
    const tuck = profile && !p.slide ? F.tuck * clamp(1 - open / F.shut, 0, 1) : 0;
    if (profile && !p.slide) { up.position.y = p.eye + (BONES[B.upper][3] - p.eye) * up.scale.y; low.position.z = BONES[B.lower][4] - tuck; }
    gaze = damp(gaze, clamp(st.gaze ?? st.look ?? 0, -1, 1), F.follow, dt);
    lift = damp(lift, st.reachY == null ? 0 : clamp(st.reachY - p.lip, -1, 1), F.follow, dt);
    const phase = t * F.daze;
    eye.position.x = dazed ? Math.cos(phase) * F.wobble : gaze * (p.gaze ?? F.gaze);
    eye.position.y = p.eye + (BONES[B.eyes][3] - p.eye) * open + (dazed ? Math.sin(phase) * F.wobble : lift * F.down * open);
    // 只翻转深度，屏幕上三角形绕序不变。眼白留在原处。
    eye.scale.set(1, open, dazed ? -1 : 1);
    eye.position.z = dazed ? p.turn - BONES[B.eyes][4] : BONES[B.eyes][4] - tuck;
  };
}

/**
 * 带贴图的新角色。眼皮是三根骨头撑起的一张弧面：闭多少就展开多少，全睁时缩到脸皮后面。
 * 下巴绕着耳根转，口腔是真的，张嘴就看得见牙和舌头。表情表和老角色共用，幅度在 SKIN 里。
 */
export function skinFace(b, kind, profile) {
  const K = tuneOf(kind), J = jointsOf(kind), hero = kind === 'player', a = [...poses.idle], lids = [B.upper, B.eyes, B.lower];
  let wide = 0;
  return function face(dt, st, t, blink, talk = 0) {
    const name = mood(st, hero || profile && !profile.duty, profile), q = profile?.poses?.[name] || poses[name] || poses.idle, dazed = name === 'dizzy', breath = name === 'pant' ? Math.sin(t * F.breathe) * F.puff : 0;
    // 特警原来的屏幕表只有眼眉七项，后半截不是嘴。保留巡逻、警觉的眼神，口型用通用表。
    for (let i = 0; i < a.length; i++) a[i] = damp(a[i], profile?.screen && i >= 4 ? (poses[name] || poses.idle)[i] : q[i], F.follow, dt);
    // 晕的时候眼皮一沉一沉地往下耷
    const shut = blink && !dazed ? 1 : dazed ? SKIN.droop + SKIN.sway * Math.sin(t * F.daze) : 1 - a[3] < K.squint ? 0 : clamp(1 - a[3], 0, 1);
    for (const i of lids) { b[i].scale.y = Math.max(shut, .001); b[i].position.z = J[i][2] + (shut > .02 ? (1 - shut) * SKIN.lid.out : -SKIN.lid.in); }
    // 说话时一张一合，快慢两拍叠在一起，不像打拍子
    const say = talk > 0 ? Math.abs(Math.sin(t * SKIN.talk.beat[0]) * .6 + Math.sin(t * SKIN.talk.beat[1]) * .4) : 0; wide = damp(wide, say * K.open, F.follow * 1.6, dt);
    const gape = clamp((a[4] + breath) * K.jaw, 0, K.open); b[B.jaw].rotation.x = talk > 0 ? Math.min(K.open, gape * .4 + wide) : Math.max(wide, gape);
    for (let s = -1; s <= 1; s += 2) {
      const brow = b[s > 0 ? B.browL : B.browR], lip = b[s > 0 ? B.lipL : B.lipR], i = s > 0 ? B.browL : B.browR, j = s > 0 ? B.lipL : B.lipR;
      brow.position.y = J[i][1] + clamp(a[s > 0 ? 0 : 1] * K.brow, K.down, K.up); brow.rotation.z = s * clamp(a[2] * K.arch, -K.turn, K.turn);
      lip.position.set(J[j][0] + s * clamp(a[7] * K.wide, -K.lift, K.lift), J[j][1] + clamp(a[s > 0 ? 5 : 6] * K.lip, -K.lift, K.lift), J[j][2]);
    }
  };
}

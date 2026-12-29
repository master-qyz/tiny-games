// 只写本人的骨头。两只眼共用眼睑轴，旧眼骨管视线。转圈眼和红脸藏在眼睛、面颊后面。
import { B, BONES } from './characterKit.js';
import { clamp, damp } from '../core/util.js';
import { EXPRESSIONS as poses, FACE as F } from '../data/tune/face.js';

function mood(st, hero) {
  if (st.face) return st.face;
  if (st.grabbed) return 'scream';
  const hit = st.bump;
  if (hit?.r && !hit.r.graze && hit.r.t < F.impact) return 'splat';
  if (st.stun || hit?.dizzy > 0 || hit?.trip > 0) return 'dizzy';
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
export function expression(b, hero, profile) {
  const p = profile || (hero ? F.cat : F.guard), a = [...poses.idle], eye = b[B.eyes], up = b[B.upper], low = b[B.lower], jaw = b[B.jaw];
  let gaze = 0, lift = 0;
  return function face(dt, st, t, blink) {
    const name = mood(st, hero || profile && !profile.duty), q = p.poses?.[name] || poses[name] || poses.idle, dazed = name === 'dizzy', pant = name === 'pant', breath = pant ? Math.sin(t * F.breathe) : 0;
    for (let i = 0; i < a.length; i++) a[i] = damp(a[i], q[i], F.follow, dt);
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
    const tuck = profile ? F.tuck * clamp(1 - open / F.shut, 0, 1) : 0;
    if (profile) { up.position.y = p.eye + (BONES[B.upper][3] - p.eye) * up.scale.y; low.position.z = BONES[B.lower][4] - tuck; }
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

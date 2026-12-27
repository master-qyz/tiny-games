// 搏鱼 → 特效：事件挑出该演的，状态与场上物件维持成持续特效。坐标系：鱼的 y 是相对海面的高度，这里换成世界坐标。
import * as THREE from 'three';
import type { FightEvent, FightState, StatusId } from '../../sim/fight/api';
import { U } from '../shared';
import type { FxLoop, FxSystem } from './index';
import { DROP_OF } from './drops';

/** tip 竿梢、fish 鱼嘴、body 鱼身中心（渲染层算的更准，给了就用）、boat 船头 */
export interface FightFxOpts { tip?: THREE.Vector3; fish?: THREE.Vector3; body?: THREE.Vector3; boat?: THREE.Vector3; /** 技能 id → 特效 id（ActiveSkill.fx），缺省按前缀推断 */ skillFx?: (id: string) => string | undefined }
/** 满层数，用来把层数折成 0..1 的浓度 */
const FULL: Record<StatusId, number> = { chill: 10, freeze: 1, charge: 10, bleed: 10, snare: 5, drunk: 5, fear: 5, mark: 1, burn: 10, weak: 5 };
export function createFightFx(fx: FxSystem) {
  const st = new Map<string, FxLoop>(), pr = new Map<number, FxLoop>(), at = new THREE.Vector3(), tip = new THREE.Vector3(), boat = new THREE.Vector3(), p = new THREE.Vector3(), dir = new THREE.Vector3(); let air: FxLoop | null = null, gl: FxLoop | null = null, uid = '';
  const h = (x: number, z: number) => fx.kit.h0(x, z), stop = (m: Map<unknown, FxLoop>) => { for (const l of m.values()) l.stop(); m.clear(); };
  return (s: FightState | null, ev: readonly FightEvent[], o: FightFxOpts = {}) => {
    if (!s) { stop(st); stop(pr); air?.stop(); air = null; gl?.stop(); gl = null; uid = ''; return; }
    const F = s.fish, len = F.inst.len; if (F.inst.uid !== uid) { uid = F.inst.uid; fx.setUnit(len); stop(st); } at.set(F.x, h(F.x, F.z) + F.y, F.z); if (o.body ?? o.fish) at.copy((o.body ?? o.fish)!); boat.copy(o.boat ?? p.set(s.boat.x, h(s.boat.x, s.boat.z) + 0.6, s.boat.z)); tip.copy(o.tip ?? p.set(s.boat.x, h(s.boat.x, s.boat.z) + 3, s.boat.z));
    // 模拟给的水花大小封顶在 4，够算数值不够看：身长八米以上的按身长来
    const big = (v: number, k: number) => Math.max(0.25, Math.min(v, len * 1.4 + 0.3), len * k);
    // 反馈要看得见：鱼在水下时，判定的音波环摆到它头顶的水面上；镜头也在水里才跟着鱼
    const see = p.copy(at); const sy = h(see.x, see.z), lift = sy + Math.min(1.2, 0.35 + len * 0.22); if (see.y < lift && U.uUnder.value < 0.5) see.y = lift; const fb = see.clone(), d = dir.copy(tip).sub(at); if (d.lengthSq() > 1e-4) d.normalize();
    for (const e of ev) switch (e.k) {
      case 'bite': if (e.state === 'nibble') fx.play('nibble', fb); else if (e.state === 'hooked' || e.state === 'take') fx.play('bite', fb, { v: Math.min(3, len) }); else if (e.state === 'perfect') { fx.play('bite', fb, { v: Math.min(3, len) }); fx.play('perfect', fb, { v: 0.7 }); } else if (e.state !== 'gone') fx.play('miss', fb, { v: 0.6 }); break;
      case 'tell': fx.play('tell', at); break; case 'early': fx.play('early', fb); break;
      case 'beat': fx.play(e.grade === 'miss' ? 'miss' : 'good', fb, { v: 0.55 }); break; case 'counter': fx.play(e.grade, fb, { v: e.grade === 'perfect' ? 1 + Math.min(0.5, e.combo * 0.04) : 1 }); break;
      case 'strike': if (e.hit) fx.play('strike', fb, { v: 0.6 + 0.4 * e.power }); break; case 'dmg': if (e.crit) fx.play('crit', fb); break;
      case 'break': fx.play('break', fb); fx.lens.hit(0.5); break; case 'stage': fx.play('stage', fb); break;
      case 'hurt': if (e.v >= 3 && e.src !== 'cost' && e.src !== 'debt') fx.play('hurt', tip, { v: 0.35 + Math.min(0.5, e.v * 0.02) }); break; case 'heal': if (e.v >= 3) fx.play('heal', tip, { v: 0.4 }); break;
      case 'song': fx.play('song', fb); break; case 'jump': fx.play('breach', at.y > sy ? at : fb, { v: big(e.size, 0.7) }); break;
      case 'splash': { const y = h(e.x, e.z), q = Math.hypot(e.x - boat.x, e.z - boat.z), v = Math.min(0.6 + q * 0.42, Math.hypot(e.x - F.x, e.z - F.z) < len + 3 ? big(e.size, 0.85) : Math.max(0.15, e.size)); fx.play('splash', new THREE.Vector3(e.x, y, e.z), { v }); if (v > 0.7) fx.play('entry', new THREE.Vector3(e.x, y, e.z), { v }); /* 贴着船的水花收着点，别漫过甲板 */ if (v > 1.5 && q < 6 + v * 3) fx.lens.hit(Math.min(1, v / 8) * (1 - q / (6 + v * 3))); break; }
      case 'skill': { const D = DROP_OF[e.id]; if (D) { fx.play('drop.' + D, fb); fx.lens.hit(0.35); break; } const id = o.skillFx?.(e.id) ?? e.id; fx.play(id, /shield/.test(id) ? boat : /beam|trail|chain/.test(id) ? tip : fb, /beam|trail|chain/.test(id) ? { to: at } : {}); break; }
      case 'fx': { const has = e.x !== undefined && e.z !== undefined, q = has ? new THREE.Vector3(e.x, h(e.x!, e.z!) + (e.y ?? 0), e.z) : /shield/.test(e.id) ? boat.clone() : /beam|trail|chain/.test(e.id) ? tip.clone() : at.clone(); fx.play(e.id, q, { v: e.v ?? 1, to: /beam|trail|chain/.test(e.id) ? at.clone() : undefined }); break; }
      case 'crash': fx.play('crash', e.who === 'boat' ? boat : at, { v: 0.6 + Math.min(1, e.v * 0.1) }); if (e.who === 'boat') fx.lens.hit(0.4); break;
      case 'chain': fx.play('chain', fb); break; case 'baitStolen': fx.play('steal', fb); break; case 'landed': fx.play('landed', fb, { v: e.perfect ? 1.2 : 1 }); break;
      case 'end': if (e.outcome === 'snapped') fx.play('snap', p.copy(at).lerp(tip, 0.86), { to: tip, v: 1.3 }); else if (e.outcome === 'unhooked' || e.outcome === 'spooked') { fx.play('miss', fb); fx.play('splash', fb, { v: len * 0.5 }); } break;
      case 'sing': fx.play('sound.mark', at, { v: 0.45 }); break; default: break;
    }
    for (const x of F.statuses) { let l = st.get(x.id); if (!l) { l = fx.loop('status.' + x.id); st.set(x.id, l); } l.at.copy(at); l.v = Math.max(0.15, Math.min(1.2, x.stacks / FULL[x.id])); }
    for (const [id, l] of st) if (!F.statuses.some((x) => x.id === id)) { l.stop(); st.delete(id); }
    for (const x of s.props) { let l = pr.get(x.id); if (!l) { l = fx.loop('prop.' + x.kind); pr.set(x.id, l); } l.at.set(x.x, h(x.x, x.z) + x.y, x.z); l.v = x.v ?? 1; if (x.dur > 0 && x.t > x.dur - 0.6) { l.stop(); } }
    for (const [id, l] of pr) if (!s.props.some((x) => x.id === id)) { l.stop(); pr.delete(id); }
    if (F.inst.gold && s.phase !== 'done') { gl ??= fx.loop('status.gold'); gl.at.copy(at); gl.v = 1; } else if (gl) { gl.stop(); gl = null; }
    // 出水：身上挂着水帘，落回去就收
    if (F.y > 0.1 && !air) { air = fx.loop('breach'); air.v = len; } if (air) { air.at.copy(at); if (F.y < -0.05) { air.stop(); air = null; } }
    if (s.phase === 'done') { stop(st); stop(pr); }
  };
}

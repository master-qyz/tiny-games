/**
 * 特效系统入口。
 * - createFx(ctx)：FxView（event/update/clear/burst）+ attachStatus(id, model, ent) + dispose；事件层按 op/special/magic 分派。
 * - attachStatus(root, height, view)：独立句柄形式，返回 { update(dt, view?), dispose() }；内部为立即模式绘制，不持有 GPU 资源。
 */
import * as THREE from 'three';
import type { Element, FxShape, SkillOpKind } from '../../../shared/types';
import type { EntView, FxEvent } from '../../../shared/protocol';
import type { Ctx, FxView, Model } from '../../contract';
import type { CEnt } from '../../state';
import { nova, zone } from './areas';
import { DUST, EL } from './elems';
import { EC } from './gl';
import { Kit, type Op, type OpEv } from './kit';
import { BASE, mkCx, within } from './clarity';
import { Numbers } from './numbers';
import { capture, cast, die, emote, hitNode, level, magic, mark, morph, reaction, resetMagic, tele, text } from './magic';
import { beam, blink, buff, chain, dash, launch, melee, orbit, platform, proj, summon, trap, wall } from './ops';
import { drawForm, follow } from './follow';
import { special } from './special';
import { raiseNine, playUltBurst, playUltWave, playUltPin, updatePins } from './ult-style';
import { drawStatus } from './status';
import { drawRide, drawSurge, resetSurge, ult } from './surge';
const OPS: Record<SkillOpKind, (k: Kit, o: Op) => void> = { melee, proj, beam, nova, zone, orbit, trap, dash, blink, launch, buff, chain, summon, wall, platform, special };
let cur: Kit | null = null;
/** 持续占地的 op：登记到拥挤度里，重叠时自动让位 */
const AREA: Partial<Record<SkillOpKind, number>> = { zone: 1, orbit: 1, wall: 1, platform: 1 };
function op(k: Kit, e: OpEv) {
  const f = OPS[e.op]; if (!f) return; const { foe, me } = k.side(e.src), cx = mkCx(foe, foe ? 0 : me ? 2 : 1);
  cx.local = e.src === k.ctx.store.you;
  // 预警单独绘制，只压低爆发和持续区域，领域重叠时仍按原规则合并。
  if (foe && k.ctx.store.vit.peek()?.attach && (AREA[e.op] || e.op === 'nova')) cx.fade = .45;
  within(cx, () => {
    const o = k.wrap(e); if (!foe) { const r = o.n('radius', e.op === 'orbit' ? 2 : 3), key = e.op + ':' + e.el + ':' + (e.shape ?? '') + (me ? '' : '~'); if (AREA[e.op]) { cx.rim = r > 2.2; if (!o.b('redir')) k.clarity.area(cx, key, e.x, e.y, e.z, r, o.n('dur', 4)); } else if (e.op === 'nova') { const w = k.clarity.nova(key, e.x, e.z, r); cx.a = 0.45 + 0.55 * w; o.q *= w; } } else if (e.op === 'zone' && !o.b('redir')) k.clarity.foeArea(cx, e.el + ':' + (e.shape ?? ''), e.x, e.y, e.z, o.n('radius', 3), o.n('dur', 4)); else if (e.op === 'nova') { const w = k.clarity.nova(e.el + ':' + (e.shape ?? ''), e.x, e.z, o.n('radius', 3), 1); cx.a = 0.6 + 0.4 * w; o.q *= 0.4 + 0.6 * w; } /* 敌方的震波已经打完，只是余波 */
    f(k, o);
  });
}
export interface FxSystem extends FxView { /** 实体层每帧对带状态/附着/护盾/变身/骑乘的单位调用一次。ride=坐骑半径 */ attachStatus(id: number, m: Model, e: CEnt, ride?: number): void; dispose(): void; kit: Kit }
export function createFx(c: Ctx): FxSystem {
  const k = new Kit(c), num = new Numbers(k); cur = k; let dtS = 1 / 60; const v = new THREE.Vector3();
  const one = (e: FxEvent) => {
    switch (e.f) {
      case 'ultwave': playUltWave(k, e); break;
      case 'ultburst': playUltBurst(k, e); break;
      case 'ultpin': playUltPin(k, e); break;
      case 'follow': within(mkCx(0, 2), () => follow(k, e)); break;
      case 'op': { const D = k.dist(e.x, e.y, e.z); if (D > 130 && !e.p.redir) return; op(k, e as OpEv); break; }
      case 'projEnd': { const q = k.ids.get(e.id) as { pr?: { x: number; y: number; z: number } } | undefined; if (q?.pr) { q.pr.x = e.x; q.pr.y = e.y; q.pr.z = e.z; } k.kill(e.id, e.hit); break; }
      case 'end': k.kill(e.id, false); break;
      case 'cast': if (e.key === 'attack' && e.anim === 'raise') raiseNine(k, e.src, e.dur); within(e.src === c.store.you ? { ...mkCx(0, 2), local: true } : k.side(e.src).foe ? mkCx(1) : BASE, () => cast(k, e)); break; case 'tele': within(!e.src || k.side(e.src).foe ? mkCx(1) : BASE, () => tele(k, e)); break; case 'dmg': num.hit(e); break; case 'reaction': reaction(k, num, e); break; case 'hitNode': hitNode(k, e); break; case 'capture': capture(k, e); break;
      case 'morph': morph(k, e); break; case 'ult': within(k.side(e.src).foe ? mkCx(1) : k.side(e.src).me ? mkCx(0, 2) : BASE, () => ult(k, e)); break; case 'die': die(k, e); break; case 'level': level(k, e); break; case 'text': text(k, num, e); break; case 'emote': emote(k, e); break; case 'mark': mark(k, e); break; case 'magic': magic(k, e); break;
      case 'sfx': break;
    }
  };
  return {
    kit: k, event(e) { k.cam.copy(c.engine.camera.position); try { one(e); } catch (x) { console.error('[fx]', e, x); } },
    update(dt) { dtS = Math.min(0.1, dt); num.update(); drawForm(k); updatePins(k); k.update(dtS); }, clear() { k.clear(); num.clear(); resetMagic(); resetSurge(); },
    burst(x: number, y: number, z: number, el: Element, shape?: FxShape, scale = 1) { const col = EC[el], E = EL[el]; if (shape) nova(k, k.wrap({ f: 'op', op: 'nova', src: 0, x, y, z, rot: 0, el, shape, p: { radius: 2.4 * scale } })); else { k.hit(x, y, z, col, E, scale); k.fire(E.burst, x, y, z, col, 0.7 * scale, 0.6); k.p.fire(DUST, x, y, z, col, 0.5 * scale, 0.5); } },
    attachStatus(_id, m, e, ride) { const q = e.v; if (q.ult) within(k.side(e.id).foe ? mkCx(1) : BASE, () => drawSurge(k, e, m.height, dtS)); if (q.ride && ride) drawRide(k, e, ride, dtS); if (!q.st && !q.au && !q.shield) return; m.root.getWorldPosition(v); drawStatus(k, v.x, v.y, v.z, m.height, m.radius, e.v, dtS); },
    dispose() { if (cur === k) cur = null; k.dispose(); resetMagic(); resetSurge(); },
  };
}
export interface StatusHandle { update(dt: number, v?: EntView, radius?: number): void; dispose(): void }
const tmp = new THREE.Vector3();
/** 将状态表现挂到任意模型根节点：每帧调用 update（先于 fx.update）。未创建特效系统时为空操作 */
export function attachStatus(root: THREE.Object3D, height: number, view: EntView, radius = Math.max(0.4, height * 0.28)): StatusHandle {
  let v = view, on = true; return { update(dt, nv, r) { if (nv) v = nv; if (!on || !cur || !(v.st?.length || v.au?.length || v.shield)) return; root.getWorldPosition(tmp); drawStatus(cur, tmp.x, tmp.y, tmp.z, height, r ?? radius, v, dt); }, dispose() { on = false; } };
}

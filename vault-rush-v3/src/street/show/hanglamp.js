// 点灯那晚回街以后的一小段：亮了，那家店主把灯挂上屋顶（5 秒）；没亮，布告栏前说一声下次要几个（3 秒）。钱照拿，这里只说灯的事。
// 默认导出 hanglamp(home) → 一段演出，不是点灯那晚就是 null；由 arrive.js 的 playlist 排进去。一晚只会点一盏，灯的 id 从小票摘要里拿
import * as THREE from 'three';
import { clamp, easeInOut, easeOutBack, lerp } from '../../core/util.js';
import { L } from '../../i18n.js';
import { LAMPS, lampText } from '../../data/lamps.js';
import { SHOP_AT, shopPoint } from '../../data/town.js';
import { toyMat } from '../../art/materials.js';
import { HOME, hangAt, hanger, lampMesh } from '../lampgeo.js';
import { LAMPART } from '../lampart.js';
import { clear } from './tricks.js';

/** 店主站哪儿往上递：店门口，灯的正下方；没有店的几盏归小豆，站到牌坊外头的斑马线上，柱子、路牌、花坛都挡不着 */
const under = (id) => { const p = hangAt(id), s = HOME[id]; if (!s) return [3.4, 12.3]; const a = SHOP_AT[s], side = a.at[2] ? p.z - a.at[1] : p.x - a.at[0]; return shopPoint(s, a.at[2] ? -side : side, 1.7); };
/** 两个镜头都贴到街心那几串灯笼前头，不让别人的光晕糊住：先看店主捧着灯，再跟着灯上屋顶 */
const turn = (id) => (HOME[id] && SHOP_AT[HOME[id]].at[2] ? 1.2 : .3);
export const near = (id) => { const [x, z] = under(id); return { yaw: HOME[id] ? turn(id) : .04, pitch: .1, fov: 42, look: [x, 1.3, z], w: 4.4, h: 3.1, tall: { fov: 50, w: 3.2, h: 4.2 } }; };
export const shot = (id) => { const p = hangAt(id); return { yaw: turn(id), pitch: .04, fov: 46, look: [p.x, p.y - .45, p.z], w: 5.4, h: 4.3, tall: { fov: 54, w: 4, h: 5.6 } }; };

export default function hanglamp(home, { pri = 35 } = {}) {
  const snap = home?.snap, done = home?.notes?.find?.((n) => n.k === 'lamp')?.id, id = done || (snap?.kind === 'lamp' ? snap.lamp : null), l = LAMPS[id]; if (!l) return null; let mesh = null, S = [];
  const lit = (x) => Object.keys(x.save().lamps), drop = () => { mesh?.removeFromParent(); mesh?.geometry.dispose(); mesh = null; }, hung = (x) => { if (x.live) x.live.lamps = { ...x.save().lamps }; x.town.corner({ lamps: true, lit: lit(x) }); };
  if (!done) return { // 没亮：看一眼布告栏，说一声下次要几个
    id: 'lampmiss', pri, secs: 4.2,
    async run(x) { x.cam?.to('board', .6); await x.wait(.5); x.audio?.play('paperflip', { vol: .7 }); const dim = x.save().story.lampDim[id] | 0; x.ui?.caption?.(L(`没亮，钱照拿。下次：${lampText(id, dim)}`, `Not lit, but the cash is yours. Next: ${lampText(id, dim)}`)); await x.at(4.2); },
    settle(x) { x.ui?.caption?.(null); }, calm(x) { x.ui?.caption?.(L(`${l.name}没亮，下次条件放宽`, `No ${l.name} this time. The rules get easier next time`)); },
  };
  const who = hanger(id);
  return {
    id: 'lamplit', pri, secs: 5.8, items: [{ k: 'lamp', id }],
    async run(x) {
      const { folk, audio, fx } = x, p = hangAt(id), [ux, uz] = under(id), yaw = near(id).yaw, kid = !HOME[id], big = kid ? .42 : .55, low = kid ? .5 : .8, /* 小豆个子小，灯捧低一点、小一点，别挡住脸 */ fx1 = Math.sin(yaw), fz1 = Math.cos(yaw), man = folk.find(who) || folk.enter?.(who, { at: [ux + 3, uz + 1] }); x.town.corner({ lamps: true, lit: lit(x).filter((i) => i !== id) }); mesh = new THREE.Mesh(lampMesh(id), toyMat); mesh.name = 'newlamp'; mesh.scale.setScalar(big); x.scene.add(mesh);
      const gL = {}, gR = {}, put = (y, out) => { mesh.position.set(ux + fx1 * out, y, uz + fz1 * out); for (const [g, s] of [[gL, 1], [gR, -1]]) Object.assign(g, { x: mesh.position.x + fz1 * .17 * s, y: y - .12, z: mesh.position.z - fx1 * .17 * s }); }; mesh.rotation.y = yaw; put(low, .42);
      x.cam?.to(near(id), .6); if (man) { folk.near([who, 'player']); folk.place(man, ux, uz, yaw); folk.wield(who, null); man.act('hold', null); man.hold(gL, gR); S = [who]; clear(x, { has: (k) => S.includes(k), use: (l) => S.push(...l.map((q) => q.id)) }, [ux, uz], yaw, 2.6); for (const q of folk.people) if (!S.includes(q.id) && !q.gone && Math.hypot(q.x - ux, q.z - uz) < 1.25) { S.push(q.id); folk.duck(q.id, 7); } } await x.wait(1.25); // 看清是谁、手里捧的是哪一盏
      audio?.play('ropetake', { vol: .7 }); await x.tween(.3, (k) => put(lerp(low, 1.5, easeInOut(k)), .42), null); man?.hold(); man?.act('hang', null); man?.look({ x: p.x, z: p.z }); x.cam?.to(shot(id), 1.15); const a = mesh.position.clone();
      await x.tween(1.25, (k) => { const e = easeInOut(k), w = clamp((k - .45) / .55, 0, 1); mesh.position.set(lerp(a.x, p.x, w), lerp(a.y, p.y, e), lerp(a.z, p.z, w)); mesh.rotation.set(0, lerp(yaw, p.ry, e), Math.sin(k * 14) * .16 * (1 - k)); mesh.scale.setScalar(lerp(big, 1, e)); }, null);
      drop(); hung(x); audio?.play('lampon'); audio?.play('achieve', { vol: .7 }); fx?.emit('star', p, 20, { speed: 2.4, up: 2, color: LAMPART[id].hue }); fx?.emit('confetti', { x: p.x, y: p.y + .3, z: p.z + .4 }, 22, { speed: 2.2, up: 2 }); man?.act('cheer', 1.6); const c = x.town.chunks?.get('corner')?.group; if (c && x.light) x.tween(.35, (k) => x.light.setLit('corner', 1.1 + easeOutBack(k) * .5), null).then(() => x.light.setLit('corner', null), () => {});
      folk.crowd('clap', { where: [ux, uz], radius: 8, secs: 1.6, but: [who] }); x.ui?.caption?.(l.extra ? L(`${l.name}亮了，额外灯不计入十盏`, `${l.name} is lit. Extra lamps are outside the ten.`) : L(`${l.name}亮了`, `The ${l.name} is lit`)); await x.at(5.8);
    },
    settle(x) { drop(); hung(x); x.light?.setLit?.('corner', null); x.ui?.caption?.(null); x.folk.find(who)?.hold(); x.folk.settle([...new Set([who, 'player', ...S])], !x.skipped); S = []; },
  };
}

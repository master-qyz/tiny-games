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

/** 店主站哪儿往上递：店门口，灯的正下方；没有店的几盏在牌坊底下 */
const under = (id) => { const p = hangAt(id), s = HOME[id]; if (!s) return [p.x, 9]; const a = SHOP_AT[s], side = a.at[2] ? p.z - a.at[1] : p.x - a.at[0]; return shopPoint(s, a.at[2] ? -side : side, 1.7); };
/** 镜头：人和灯都装得下 */
export const shot = (id) => { const p = hangAt(id), [x, z] = under(id), west = HOME[id] && SHOP_AT[HOME[id]].at[2]; return { yaw: west ? 1.2 : .3, pitch: .1, fov: 32, look: [(p.x + x) / 2, p.y / 2 + .55, (p.z + z) / 2], w: 7.4, h: p.y + 2.6, tall: { fov: 42, w: 5, look: [(p.x + x) / 2, (p.y + .9) * .57, (p.z + z) / 2], h: (p.y + .9) * 2.5 } }; };

export default function hanglamp(home, { pri = 35 } = {}) {
  const snap = home?.snap, done = home?.notes?.find?.((n) => n.k === 'lamp')?.id, id = done || (snap?.kind === 'lamp' ? snap.lamp : null), l = LAMPS[id]; if (!l) return null; let mesh = null;
  const lit = (x) => Object.keys(x.save().lamps), drop = () => { mesh?.removeFromParent(); mesh?.geometry.dispose(); mesh = null; }, hung = (x) => { if (x.live) x.live.lamps = { ...x.save().lamps }; x.town.corner({ lamps: true, lit: lit(x) }); };
  if (!done) return { // 没亮：看一眼布告栏，说一声下次要几个
    id: 'lampmiss', pri, secs: 4.2,
    async run(x) { x.cam?.to('board', .6); await x.wait(.5); x.audio?.play('paperflip', { vol: .7 }); const dim = x.save().story.lampDim[id] | 0; x.ui?.caption?.(L(`没亮，钱照拿。下次：${lampText(id, dim)}`, `Not lit, but the cash is yours. Next: ${lampText(id, dim)}`)); await x.at(4.2); },
    settle(x) { x.ui?.caption?.(null); }, calm(x) { x.ui?.caption?.(L(`${l.name}没亮，下次条件放宽`, `No ${l.name} this time. The rules get easier next time`)); },
  };
  const who = hanger(id);
  return {
    id: 'lamplit', pri, secs: 5.2, items: [{ k: 'lamp', id }],
    async run(x) {
      const { folk, audio, fx } = x, p = hangAt(id), [ux, uz] = under(id), man = folk.find(who) || folk.enter?.(who, { at: [ux + 3, uz + 1] }); x.town.corner({ lamps: true, lit: lit(x).filter((i) => i !== id) }); mesh = new THREE.Mesh(lampMesh(id), toyMat); mesh.name = 'newlamp'; mesh.position.set(ux, 1.2, uz + .3); mesh.scale.setScalar(.6); mesh.rotation.y = p.ry; x.scene.add(mesh);
      x.cam?.to(shot(id), .6); if (man) { folk.near([who, 'player']); folk.place(man, ux + .5, uz, Math.atan2(-.5, .3)); folk.wield(who, null); man.act('hang', null); man.look({ x: p.x, z: p.z }); } await x.wait(.7); audio?.play('ropetake', { vol: .7 });
      await x.tween(1.5, (k) => { const e = easeInOut(k); mesh.position.set(lerp(ux, p.x, e), lerp(1.2, p.y, e), lerp(uz + .3, p.z, clamp((k - .45) / .55, 0, 1))); mesh.rotation.z = Math.sin(k * 14) * .16 * (1 - k); mesh.scale.setScalar(lerp(.6, 1, e)); }, null);
      drop(); hung(x); audio?.play('lampon'); audio?.play('achieve', { vol: .7 }); fx?.emit('star', p, 20, { speed: 2.4, up: 2, color: LAMPART[id].hue }); fx?.emit('confetti', { x: p.x, y: p.y + .3, z: p.z + .4 }, 22, { speed: 2.2, up: 2 }); man?.act('cheer', 1.6); const c = x.town.chunks?.get('corner')?.group; if (c && x.light) x.tween(.35, (k) => x.light.setLit('corner', 1.1 + easeOutBack(k) * .5), null).then(() => x.light.setLit('corner', null), () => {});
      folk.crowd('clap', { where: [ux, uz], radius: 8, secs: 1.6, but: [who] }); x.ui?.caption?.(l.extra ? L(`${l.name}亮了，额外灯不计入十盏`, `${l.name} is lit. Extra lamps are outside the ten.`) : L(`${l.name}亮了`, `The ${l.name} is lit`)); await x.at(5.2);
    },
    settle(x) { drop(); hung(x); x.light?.setLit?.('corner', null); x.ui?.caption?.(null); x.folk.settle([who, 'player'], !x.skipped); },
  };
}

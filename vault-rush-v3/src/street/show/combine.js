// 四套拼装的公用骨架：三位店主各抱一件老物件走到马路边，互相看一眼，“拼上！”，中间那段归 combine/<套>.js，最后成品亮相、全街鼓掌、东西各回各家。
// 默认导出 combine(kind, { short }) → 一段演出；play(runner, kind, o) 直接放。short = 去特殊地点那晚出发前的 4 秒版，只有成品开幕那一段
// 每套默认导出 { id, build(中心, 让开的位置) → 台子 { root, goods:{id:模型}, tick(dt), fold(k) 收摊, dispose() }, mount(台子, id) 把那件装到位, async enter(x, 台子) 台子怎么进场, async act(x, 台子, 人, 东西), async open(x, 台子, 人) 开幕那段 }
import * as THREE from 'three';
import { clamp, lerp } from '../../core/util.js';
import { RELICS, SETS } from '../../data/street.js';
import { SHOP_AT } from '../../data/town.js';
import { STREET } from '../../data/tune/street.js';

let C = {}; try { C = import.meta.glob('./combine/*.js', { eager: true }); } catch { /* node 里没有 glob，测试自己传 */ }
const kindOf = (id) => Object.values(C).map((m) => m.default).find((k) => k?.id === id); // combine/*.js 不许反过来引这个文件：打包以后先后会乱
/** 成品中心、镜头 */
export const AT = [1.8, 12.1], SHOT = { yaw: .7, pitch: .2, fov: 30, look: [1.8, 1.6, 11.4], w: 9, h: 6, tall: { fov: 40, w: 6.2, h: 6 } };
/** 三个人站在车和镜头之间那一排；开幕时让到两边（ASIDE），舞台板要放下来 */
const STAND = [[-.5, 14], [1.7, 14.1], [3.9, 13.8]];
const ASIDE = [[-1.1, 13.6], [1.7, 14.9], [4.5, 13.8]];

export default function combine(kind, { short = false, pri = 70, items = [], art = kindOf(kind) } = {}) {
  if (!art) return null; const ids = SETS[kind].items; let S = {};
  /** 店里那件先藏起来，免得一样东西出现两份 */
  const shopPart = (x, id) => { const h = RELICS[id].home, ch = x.town.chunks.get(h === 'plaza' ? id : h); return (h === 'plaza' ? ch?.group : ch && x.town.movers.find(ch, id)) || null; };
  return {
    id: 'combine:' + kind, pri, secs: short ? 4 : STREET.combineSec, items,
    async run(x) {
      const { folk, audio } = x, stage = (S.stage = art.build(AT, ASIDE)), who = ids.map((id) => (RELICS[id].home === 'plaza' ? { dragon: 'long', piano: 'bard', tumbler: 'chen', goose: 'wang' }[id] : SHOP_AT[RELICS[id].home].who)), men = who.map((w, i) => folk.find(w) || folk.enter(w, { at: STAND[i], look: w })); x.scene.add(stage.root); x.cam?.to(SHOT, short ? .4 : .7);
      S.men = who; S.hid = ids.map((id) => shopPart(x, id)).filter(Boolean); for (const m of S.hid) m.visible = false; S.goods = ids.map((id) => stage.goods[id]); folk.near([...who, 'bear', 'parrot', 'player']);
      if (short) { ids.forEach((id) => art.mount(stage, id)); men.forEach((p, i) => p && folk.place(p, ...STAND[i], 0)); await x.wait(.5); await art.open(x, stage, men); await x.at(4); return; }
      // 0–1.2 从右边走到车和镜头之间，台子从左边推进来，两边不打架
      men.forEach((p, i) => { if (!p) return; const [tx, tz] = STAND[i]; folk.place(p, tx + 4.3, tz + .5, -Math.PI / 2); const hold = armful(S.goods[i]); p.carry(...hold); (S.long ||= [])[i] = hold[2]; /* 抱着长家伙就别扭头找人了 */ folk.warm(p.id, null); folk.wield(p.id, null); /* 自己那面鼓、那把扇子先搁下 */ p.walk(STAND[i], { speed: 4.2, act: 'hold', yaw: hold[2] ? -2.7 : .3 * (1 - i) }); /* 抱长家伙的朝着车转，别扫过旁边的人 */ }); art.enter?.(x, stage).catch(() => {}); await x.at(1.25);
      men.forEach((p, i) => { const q = men[(i + 1) % 3]; if (!S.long?.[i]) p?.look(q ? { x: q.x, z: q.z } : null); }); await x.wait(.25); men.forEach((p) => p?.look(null)); audio?.play('stampdown', { vol: .5 }); x.talk?.line('combine', who[1], 1.1); await x.at(1.8); await art.act(x, stage, men, S.goods);
      await x.at(8); folk.crowd('cheer', { where: AT, radius: 14, secs: 2 }); audio?.play('clap'); audio?.play('partycannon'); x.fx?.emit('confetti', { x: AT[0], y: 3.4, z: AT[1] }, 110, { speed: 4.4, up: 6 }); x.town.corner?.({ home: x.live.relics.home }); x.light?.setLit('corner', 1.3); await x.at(9.05);
      // 拼完当晚就送回：三件各自飞回家，空车架推走
      const home = ids.map((id, i) => { const g = S.goods[i], p = new THREE.Vector3(); g.getWorldPosition(p); stage.on = false; x.scene.attach(g); const h = RELICS[id].home, s = x.town.spot(h === 'plaza' ? id : h); return { g, p, s }; }); audio?.play('whoosh'); if (stage.fold) await x.tween(.25, (k) => stage.fold(k)); await x.tween(1.1, (k) => { for (const { g, p, s } of home) { g.position.set(lerp(p.x, s.x, k), lerp(p.y, 1.2, k) + Math.sin(k * Math.PI) * 3.6, lerp(p.z, s.z, k)); g.scale.setScalar(1 - clamp((k - .8) / .2, 0, 1) * .9); } stage.root.position.x = AT[0] + k * k * 9; }, null);
    },
    frame(dt) { S.stage?.tick?.(dt); },
    settle(x) { for (const w of S.men || []) x.folk.find(w)?.carry(null); for (const g of S.goods || []) g.removeFromParent(); for (const m of S.hid || []) m.visible = true; S.stage?.root.removeFromParent(); S.stage?.dispose?.(); const men = [...(S.men || []), 'bear', 'parrot', 'chen']; S = {}; x.light?.setLit('corner', null); x.town.corner?.({ home: x.live.relics.home }); x.folk.settle(men, !x.skipped); },
    calm(x) { x.talk?.line('combine', RELICS[ids[0]].home === 'plaza' ? 'long' : SHOP_AT[RELICS[ids[0]].home].who, 1.2); },
  };
}
/** 抱着走：长的顺着拿，别横着扫到旁边的人；东西多厚，就往身前让多远；底托在手心上 */
export function armful(m) {
  const g = new THREE.Group(), b = new THREE.Box3(), d = new THREE.Vector3(); g.add(m); m.position.set(0, 0, 0); m.rotation.y = 0; g.updateMatrixWorld(true); b.setFromObject(g).getSize(d); if (d.x > 1.6 && d.x > d.z) { m.rotation.y = -Math.PI / 2; g.updateMatrixWorld(true); b.setFromObject(g).getSize(d); } if (d.z > 1.5) { m.rotation.order = 'YXZ'; m.rotation.x = -LONG; g.updateMatrixWorld(true); b.setFromObject(g); } return [g, { up: Math.min(.1, -b.min.y - .16), out: clamp(-b.min.z - .04, .16, 1.3) }, d.z > 1.5];
}
const LONG = 1.28; // 太长的竖起来抱，朝天斜多少弧度：平着拿会捅到前面的人
export const play = (runner, kind, o = {}) => { const s = combine(kind, { ...o, pri: -1 }); return s ? runner.push(s) : Promise.resolve(); };

// 草台班子：大铜锅当鼓、礼花筒架车头、鹦鹉报幕，拼成一辆演出车。车用 art/rigs.js 的 makeRig('band')，这里只管怎么拼、怎么开演
import * as THREE from 'three';
import { easeOutBack, lerp } from '../../../core/util.js';
import { makeRig } from '../../../art/rigs.js';

export default {
  id: 'band',
  /** 台子：{ root, rig, goods 三件老物件（先从车上卸下来，让店主抱着）, tick, dispose } */
  build(at, aside) { // at 成品中心，aside 开幕时三个人让到哪：都由 combine.js 给（反过来引它，打包以后先后会乱）
    const rig = makeRig('band'), { root } = rig, o = { root, rig, at, aside, goods: rig.parts, t: 0, on: false, tick(dt) { o.t += dt; if (o.on) rig.anim(o.t, true); }, fold(k) { rig.open(1 - k); rig.draw(1 - k); }, dispose() { rig.dispose(); } }; root.name = 'bandtruck'; root.position.set(at[0], 0, at[1]); for (const id in rig.parts) rig.parts[id].removeFromParent(); rig.open(0); rig.draw(0); return o;
  },
  /** 第 id 件装到车上该在的地方 */
  mount(o, id) { const m = o.goods[id], [x, y, z, rx, ry] = o.rig.spec.parts[id]; o.root.add(m); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.scale.setScalar(1); return m; },
  /** 1.8–8 秒。men：王婶、说书先生、陈伯；goods：锅、鹦鹉、礼花筒 */
  async act(x, o, [wang, bard, chen], [pot]) {
    const { folk, audio } = x, AT = o.at, bear = folk.find('bear'), put = async (who, id, secs = .4) => { // 从人手里抛一道弧线落到车上
      who?.carry(null); const from = new THREE.Vector3(who?.x ?? AT[0], 1.25, (who?.z ?? AT[1] + 1.6) - .6).sub(o.root.position) /* 从身前出手，别从自己脑袋里穿过去 */, m = this.mount(o, id), to = m.position.clone(); await x.tween(secs, (k) => { m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * .9; }, null); audio?.play('land', { vol: .6 }); x.fx?.emit('dust', { x: AT[0] + to.x, y: to.y - .4, z: AT[1] + to.z }, 8, { speed: 1.6, up: .8, size: .4 });
    };
    chen?.act('heave', .8); await put(chen, 'cannon'); audio?.play('mallet'); await x.at(3); // 礼花筒咣当架上车头
    wang?.act('heave', .5); await put(wang, 'pot'); const [px, , pz] = o.rig.spec.parts.pot; if (wang) { folk.place(wang, AT[0] + px, AT[1] + pz + 1.3, Math.PI); wang.act('hammer', 1.2); } await x.wait(.35); audio?.play('potgong'); x.fx?.emit('star', { x: AT[0] + px, y: 2.2, z: AT[1] + pz }, 12, { speed: 3, up: 2 }); folk.crowd('ears', { where: AT, radius: 13, secs: 1.1, but: ['wang', 'bard', ...(bear ? [] : ['bear'])] /* 说书先生还抱着鹦鹉，腾不出手捂耳朵 */ });
    const y = pot.position.y; await x.tween(.7, (k) => { pot.position.y = y + Math.abs(Math.sin(k * 22)) * .07 * (1 - k); }, null); await x.at(5); // 铜锅翻过来当鼓，一敲全街捂耳朵
    bard?.act('heave', .5); await put(bard, 'parrot'); await this.open(x, o, [wang, bard, chen]);
  },
  /** 0–1.2 秒里棕熊把空车推进来（和店主走过来同时） */
  async enter(x, o) { const AT = o.at, bear = x.folk.find('bear'); if (bear) { x.folk.place(bear, AT[0] - 9, AT[1], Math.PI / 2); bear.act('shove', 1.3); } x.audio?.play('scrape', { vol: .5 }); await x.tween(1.1, (k) => { const q = 1 - (1 - k) ** 2; o.root.position.x = lerp(AT[0] - 6.5, AT[0], q); o.rig.roll(q * 6.5); if (bear) bear.x = o.root.position.x - 3.02; }, null); },
  /** 开幕：鹦鹉喊“开演”，侧板放下变舞台，幕布拉开，礼花冲天 */
  async open(x, o, [wang, bard, chen]) {
    const { audio, folk } = x, AT = o.at, ASIDE = o.aside, t0 = x.t, [bx, , bz] = o.rig.spec.parts.parrot; [wang, bard, chen].forEach((p, i) => p?.walk(ASIDE[i], { speed: 2.6, yaw: Math.atan2(AT[0] - ASIDE[i][0], AT[1] - ASIDE[i][1]) })); audio?.play('squawk'); const bird = folk.find('parrot'); if (bird) { folk.place(bird, AT[0] + bx, AT[1] + bz); bird.y = 1.2; } x.talk?.line('curtain', bird ? 'parrot' : bard?.id, 1.2); bard?.act('point', 1.4);
    await x.at(t0 + 1); audio?.play('drumroll'); await x.tween(.4, (k) => o.rig.open(easeOutBack(k)), null); audio?.play('mallet'); audio?.play('clothpull'); await x.tween(.5, (k) => o.rig.draw(k)); o.t = 0; o.on = true;
    wang?.act('hammer', 2); chen?.act('ears', 1.2); audio?.play('potgong', { vol: .6 }); audio?.play('partycannon', { delay: .3 }); const [cx, cy, cz] = o.rig.spec.parts.cannon; x.fx?.emit('confetti', { x: AT[0] + cx, y: cy + .7, z: AT[1] + cz + .6 }, 80, { speed: 2.4, up: 8 }); folk.crowd('clap', { where: AT, radius: 13, secs: 1.6, but: ['wang', 'chen'] }); await x.wait(.75);
  },
};

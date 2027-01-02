// 旱龙船：龙头卡上船头，不倒翁掌舵，大白鹅坐船尾——谁都不敢说话。船用 art/rigs.js 的 makeRig('boat')，这里只管怎么拼、怎么开幕
import * as THREE from 'three';
import { lerp } from '../../../core/util.js';
import { makeRig } from '../../../art/rigs.js';

/** 船有七米长，中心往后让一点，龙头正好在镜头中间偏右。拼好以后三个人站哪：陈伯、阿龙、王婶 */
const BACK = -.7, SIDE = [[-1.2, 2.0], [1.3, 2.3], [-3.5, 1.2]], SHOT = { yaw: .46, pitch: .17, fov: 30, look: [2.1, 1.35, 12.2], w: 10, h: 5.6, tall: { fov: 56, w: 7.6, h: 6, pitch: .26, look: [1.9, 3.3, 12.2] } };
const HUSH = ['它一瞪，没人敢吭声……', 'One look. Total silence...'], ROW = ['划！', 'Row!'], V = () => new THREE.Vector3();

export default {
  id: 'boat',
  /** 台子：{ root, rig, goods 三件老物件, tick, fold, dispose }。推进来的时候蒙着蓝布 */
  build(at, aside) {
    const rig = makeRig('boat'), { root } = rig, o = { root, rig, at: [at[0] + BACK, at[1]], aside, goods: rig.parts, t: 0, on: false, audio: null, tick(dt) { o.t += dt; if (o.on) rig.anim(o.t, true); }, /** 收摊：蓝布盖回去，布底下露出一截龙须 */ fold(k) { if (!o.shut) { o.shut = true; o.audio?.play('clothpull'); o.audio?.play('rl_rattle', { vol: .8 }); } root.rotation.x = 0; rig.cover(k); }, dispose() { rig.dispose(); } };
    root.name = 'boat'; root.position.set(o.at[0], 0, o.at[1]); for (const id in rig.parts) rig.parts[id].removeFromParent(); rig.row(0); rig.flap(0); rig.cover(1); return o;
  },
  /** 第 id 件装到船上该在的地方 */
  mount(o, id) { const m = o.goods[id], [x, y, z, rx, ry, s] = o.rig.spec.parts[id]; o.root.add(m); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.scale.setScalar(s); m.visible = true; return m; },
  /** 0–1.2 秒：棕熊从后头把蒙着蓝布的长船推进来，一把掀开 */
  async enter(x, o) {
    const [ax, az] = o.at, bear = x.folk.find('bear'); o.audio = x.audio; if (bear) { x.folk.place(bear, ax - 11, az, Math.PI / 2); bear.act('shove', 1.2); } x.audio?.play('scrape', { vol: .5 }); x.cam?.to(SHOT, 1);
    await x.tween(.95, (k) => { const q = 1 - (1 - k) ** 2; o.root.position.x = lerp(ax - 7, ax, q); o.rig.roll(q * 7); if (bear) bear.x = o.root.position.x - 4.3; }, null); x.audio?.play('clothpull'); await x.tween(.3, (k) => o.rig.cover(1 - k), null); o.rig.cover(0);
  },
  /** 1.8–8 秒。men：陈伯、阿龙、王婶；goods：不倒翁、龙头、大白鹅 */
  async act(x, o, men, [tumbler, dragon, goose]) {
    const { folk, audio, fx } = x, [chen, long, wang] = men, [ax, az] = o.at, { rig, root } = o, N = rig.nodes, P = rig.spec.parts, bear = folk.find('bear'), but = ['chen', 'long', 'wang', 'bear']; o.audio = audio; bear?.walk([ax - 4.4, az - 1.5], { speed: 2.6, yaw: 1.1 });
    const side = (p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.4, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) });
    /** 从世界坐标 from 抛一道弧线落到船上；turn 是路上多转的角度 */
    const toss = async (id, from, secs, high, turn = 0) => { const m = this.mount(o, id), to = m.position.clone(), a = from.sub(root.position), r = m.rotation.y; await x.tween(secs, (k) => { m.position.lerpVectors(a, to, k); m.position.y += Math.sin(k * Math.PI) * high; m.rotation.y = r - turn * (1 - k); }, null); m.position.copy(to); m.rotation.y = r; };
    // 阿龙举着龙头跑到船头，“咔”卡上去，龙自己合了合嘴
    long?.carry(null); long?.act('heave', .6); await toss('dragon', V().set(long?.x ?? ax + 2, 1.1, long?.z ?? az + 1.6), .45, 1.1, 1.4); audio?.play('mallet'); audio?.play('rl_rattle'); fx?.emit('dust', { x: ax + P.dragon[0], y: 1, z: az + .3 }, 12, { speed: 2, up: .8, size: .4 }); root.rotation.z = -.03; await x.tween(.3, (k) => { root.rotation.z = -.03 * (1 - k) * Math.cos(k * 12); N['dragon.jaw'].rotation.x = Math.abs(Math.sin(k * 9)) * .32; }, null); root.rotation.z = 0; N['dragon.jaw'].rotation.x = .1;
    audio?.play('rl_roar', { vol: .6 }); side(long, 1); await x.at(3.1);
    // 陈伯把不倒翁放进舵位，推一把：歪到底，弹回来，稳稳扶住舵
    chen?.carry(null); chen?.act('heave', .5); await toss('tumbler', V().set(chen?.x ?? ax - 1.5, .7, chen?.z ?? az + 1.6), .42, 1, 2); audio?.play('land', { vol: .6 }); if (chen) folk.place(chen, ax + P.tumbler[0] - .1, az + 1.35, Math.PI); await x.wait(.2); chen?.act('push', .4); audio?.play('rl_wobble');
    await x.tween(.3, (k) => rig.tip(-.85 * k)); audio?.play('rl_boing'); await x.tween(.85, (k) => rig.tip(-.85 * Math.cos(k * 15) * (1 - k) ** 2), null); rig.tip(0); fx?.emit('star', { x: ax + P.tumbler[0], y: 2.3, z: az + .3 }, 8, { speed: 1.6, up: 1.2 }); side(chen, 0); await x.at(5);
    // 王婶把大白鹅放在地上，它自己踱过来，跳上船尾坐下。一瞪眼，谁都不敢吭声
    wang?.carry(null); x.scene.add(goose); const gx = wang?.x ?? ax + 1, gz = (wang?.z ?? az + 1.6) + .15, tx = ax + P.goose[0], legs = [N['goose.legL'], N['goose.legR']]; side(wang, 2); goose.scale.setScalar(1); const face = Math.atan2(tx - gx, az + 1.15 - gz); audio?.play('rl_honk');
    await x.tween(.95, (k) => { goose.position.set(lerp(gx, tx, k), Math.abs(Math.sin(k * 19)) * .03, lerp(gz, az + 1.15, k)); goose.rotation.set(0, face, Math.sin(k * 19) * .1); legs.forEach((m, i) => { m.rotation.x = Math.sin(k * 19 + i * Math.PI) * .6; }); }, null); for (const m of legs) m.rotation.x = 0;
    audio?.play('capeflap', { vol: .7 }); rig.flap(1); await toss('goose', V().set(tx, 0, az + 1.15), .34, .8, .6); rig.flap(0); goose.rotation.z = 0; audio?.play('rl_gaa'); folk.crowd('salute', { where: o.at, radius: 10, secs: 1.1, but: ['bear'] }); for (const p of men) p?.act('salute', 1); x.talk?.say(but[1], ...HUSH, 1.1);
    await x.tween(.5, (k) => { N['goose.neck'].rotation.y = Math.sin(k * Math.PI * 2) * .9; }, null); await x.at(6.95); await this.open(x, o, men);
  },
  /** 开幕：鹅张翅划一下，船往前滑半米；鼓一响，桨跟着划 */
  async open(x, o, men) {
    const { audio, folk, fx } = x, [ax, az] = o.at, t0 = x.t, short = t0 < 2, { rig, root } = o; o.audio = audio; rig.cover(0); if (short) { x.cam?.to(SHOT, .5); men.forEach((p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.6, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) })); audio?.play('rl_rattle'); await x.wait(.4); }
    audio?.play('rl_gaa'); audio?.play('capeflap', { vol: .8 }); audio?.play('rl_drums', { delay: .1 }); x.talk?.say(men[1]?.id || 'long', ...ROW, .9); fx?.emit('dust', { x: ax - 3, y: .2, z: az }, 14, { speed: 2.4, up: .6, size: .45 });
    await x.tween(.55, (k) => { rig.flap(Math.sin(k * Math.PI)); rig.row(k * Math.PI * 2); root.position.x = ax + k * k * (3 - 2 * k) * .5; rig.roll(k * .5); }); o.t = 0; o.on = true;
    folk.crowd('cheer', { where: o.at, radius: 12, secs: 1.4, but: ['chen', 'long', 'wang'] }); fx?.emit('confetti', { x: ax + 1, y: 3, z: az }, 60, { speed: 3.4, up: 4 }); if (short) await x.wait(1.4);
  },
};

// 自己会跑的花车：老发动机当屁股、点唱机坐车头、钢琴在花伞底下自己弹。车用 art/rigs.js 的 makeRig('float')，这里只管怎么拼、怎么开幕
import * as THREE from 'three';
import { easeOutBack, lerp } from '../../../core/util.js';
import { makeRig } from '../../../art/rigs.js';

/** 拼好以后三个人站哪（从车中心量）：阿龙、兔子姑娘、说书先生 */
const SIDE = [[4.3, 2.2], [-3.3, .6], [-1.5, 2.1]], SHOT = { yaw: .5, pitch: .17, fov: 30, look: [1.8, 1.7, 12.1], w: 8.4, h: 5.4, tall: { fov: 52, w: 6.6, h: 6, pitch: .24, look: [1.8, 3, 12.1] } };
const RUNS = ['能跑，就是费油！', 'It runs. It just drinks!'], V = () => new THREE.Vector3();

export default {
  id: 'float',
  /** 台子：{ root, rig, goods 三件老物件, tick, fold, dispose }。推进来的时候蒙着蓝布 */
  build(at, aside) {
    const rig = makeRig('float'), { root } = rig, o = { root, rig, at, aside, goods: rig.parts, t: 0, on: false, audio: null, tick(dt) { o.t += dt; if (o.on) rig.anim(o.t, true); }, /** 收摊：喇叭一声，蓝布盖回去，只露出轮子 */ fold(k) { if (!o.shut) { o.shut = true; o.audio?.play('rl_toot', { vol: .8 }); o.audio?.play('clothpull'); } rig.cover(k); }, dispose() { rig.dispose(); } };
    root.name = 'float'; root.position.set(at[0], 0, at[1]); for (const id in rig.parts) rig.parts[id].removeFromParent(); rig.lit(0); rig.garland(0); rig.cover(1); return o;
  },
  /** 第 id 件装到车上该在的地方 */
  mount(o, id) { const m = o.goods[id], [x, y, z, rx, ry, s] = o.rig.spec.parts[id]; o.root.add(m); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.scale.setScalar(s); m.visible = true; return m; },
  /** 0–1.2 秒：棕熊把蒙着蓝布的空车架推进来，一把掀开 */
  async enter(x, o) {
    const [ax, az] = o.at, bear = x.folk.find('bear'); o.audio = x.audio; if (bear) { x.folk.place(bear, ax - 9.4, az, Math.PI / 2); bear.act('shove', 1.2); } x.audio?.play('scrape', { vol: .5 });
    await x.tween(.95, (k) => { const q = 1 - (1 - k) ** 2; o.root.position.x = lerp(ax - 6.5, ax, q); o.rig.roll(q * 6.5); if (bear) bear.x = o.root.position.x - 3.45; }, null); x.audio?.play('clothpull'); await x.tween(.3, (k) => o.rig.cover(1 - k), null); o.rig.cover(0);
  },
  /** 1.8–8 秒。men：阿龙、兔子姑娘、说书先生；goods：点唱机、老发动机、钢琴 */
  async act(x, o, men, [juke, engine, piano]) {
    const { folk, audio, fx } = x, [long, rabbit, bard] = men, [ax, az] = o.at, { rig, root } = o, bear = folk.find('bear'), P = rig.spec.parts, scene = x.scene; o.audio = audio; x.cam?.to(SHOT, .7); bear?.walk([ax - 3.6, az - 1.7], { speed: 2.6, yaw: 1 });
    const side = (p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.4, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) }), puff = (n = 5) => { const [sx, sy, sz] = rig.spec.smoke; fx?.emit('smoke', { x: root.position.x + sx, y: sy, z: root.position.z + sz }, n, { speed: .6, up: 1.4, size: .5 }); };
    /** 从世界坐标 from 抛一道弧线落到车上 */
    const toss = async (id, from, secs, high) => { const m = this.mount(o, id), to = m.position.clone(), a = from.sub(root.position), r = m.rotation.y; await x.tween(secs, (k) => { m.position.lerpVectors(a, to, k); m.position.y += Math.sin(k * Math.PI) * high; m.rotation.y = r * k; }, null); m.position.copy(to); m.rotation.y = r; };
    // 老发动机自己突突地跑过去，绕到车屁股后头，一蹦蹦上去
    long?.walk([ax - 1.9, az + 3.3], { speed: 4.6, act: 'hold', yaw: .3 }); /* 给发动机让道 */ rabbit?.carry(null); scene.add(engine); const ex = rabbit?.x ?? ax, ez = (rabbit?.z ?? az + 1.6) - .5, fly = rig.nodes['engine.flywheel']; rabbit?.act('point', 1.2); audio?.play('rl_putt'); for (let i = 0; i < 3; i++) audio?.play('rl_drip', { vol: .4, delay: .25 + i * .3 });
    await x.tween(.75, (k) => { engine.position.set(lerp(ex, ax - 3.1, k), Math.abs(Math.sin(k * 26)) * .07, ez - .05 + (az + 1.75 - ez) * Math.min(1, k * 2)); engine.rotation.set(0, Math.PI, Math.sin(k * 40) * .05); fly.rotation.x = k * 20; }, null); fx?.emit('smoke', { x: engine.position.x + .4, y: 1, z: engine.position.z }, 6, { speed: .6, up: 1.2, size: .4 });
    await toss('engine', engine.position.clone(), .38, .7); audio?.play('land', { vol: .8 }); audio?.play('mallet'); puff(8); root.position.y = -.05; await x.tween(.16, (k) => { root.position.y = -.05 * (1 - k); }); rabbit?.walk([ax + SIDE[1][0], az + SIDE[1][1]], { speed: 3.4, yaw: Math.atan2(-SIDE[1][0], -SIDE[1][1]), pts: [[rabbit.x, rabbit.z], [ax - 3.5, az + 1.9], [ax + SIDE[1][0], az + SIDE[1][1]]] }); /* 绕开车头那个角 */ await x.at(3.05);
    // 阿龙把点唱机抡上车头，一脚踢上去，三圈灯管一圈一圈亮
    bard?.walk([ax - .5, az + 2.9], { speed: 3.4, act: 'hold', yaw: .15 }); /* 阿龙一会儿要站到点唱机前面 */ long?.carry(null); long?.act('heave', .5); await toss('jukebox', V().set(long?.x ?? ax + 2, .9, long?.z ?? az + 1.5), .42, 1); audio?.play('land', { vol: .8 }); fx?.emit('dust', { x: ax + P.jukebox[0], y: 1.1, z: az + .4 }, 10, { speed: 1.8, up: .7, size: .4 }); if (long) folk.place(long, ax + P.jukebox[0] + .75, az + 1.6, Math.PI + .42);
    await x.wait(.2); long?.act('kick', .5); await x.wait(.2); audio?.play('rl_slap'); juke.rotation.z = .1; await x.tween(.2, (k) => { juke.rotation.z = .1 * (1 - k) * Math.cos(k * 14); }, null); juke.rotation.z = 0;
    for (let n = 1; n <= 3; n++) { rig.lit(n); audio?.play('popup', { vol: .6, rate: .9 + n * .16 }); await x.wait(.17); } audio?.play('rl_groove'); fx?.emit('star', { x: ax + P.jukebox[0] + .3, y: 2.3, z: az + .5 }, 12, { speed: 2.2, up: 1.8 }); folk.crowd('clap', { where: o.at, radius: 9, secs: 1, but: ['long', 'rabbit', 'bard', 'bear'] }); await x.at(5); side(long, 0);
    // 钢琴从边上推过来，顶到车边，颠上去，自己弹一串
    bard?.carry(null); scene.add(piano); const px = bard?.x ?? ax - 1, pz = (bard?.z ?? az + 1.5) - .4, s = P.piano[5]; if (bard) { folk.place(bard, px - .4, pz + 1.1, Math.PI - .5); bard.act('shove', .7); } audio?.play('scrape', { vol: .6 });
    await x.tween(.6, (k) => { piano.position.set(lerp(px, ax, k), 0, lerp(pz + .4, az + 1.7, k)); piano.rotation.y = lerp(.8, 0, k); piano.scale.setScalar(lerp(1, s, k)); if (bard) { bard.x = piano.position.x - .4; bard.z = piano.position.z + 1.08; } }, null);
    await toss('piano', V().set(ax, 0, az + 1.7), .36, .5); audio?.play('land', { vol: .7 }); audio?.play('rl_riff'); bard?.act('bow', 1.4); const keys = ['A', 'B', 'C'].map((n) => rig.nodes['piano.key' + n]); await x.tween(.85, (k) => keys.forEach((m, i) => { m.rotation.x = Math.max(0, Math.sin(k * 24 + i * 2.1)) * .1; }), null); side(bard, 2); await x.at(6.95); await this.open(x, o, men);
  },
  /** 开幕：彩纸花边从车头卷到车尾，花伞转起来，喇叭一声 */
  async open(x, o, men) {
    const { audio, folk, fx } = x, [ax, az] = o.at, t0 = x.t, short = t0 < 2, { rig } = o; o.audio = audio; rig.cover(0); if (short) { x.cam?.to(SHOT, .5); men.forEach((p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.6, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) })); audio?.play('rl_putt'); for (let n = 1; n <= 3; n++) { rig.lit(n); audio?.play('popup', { vol: .6, rate: .9 + n * .16 }); await x.wait(.12); } } rig.lit(3);
    audio?.play('hushpuff'); let spot = -1; await x.tween(.55, (k) => { rig.garland(k); if ((k * 9 | 0) !== spot && (spot = k * 9 | 0) >= 0) fx?.emit('confetti', { x: ax + 2.5 - k * 5, y: 1.2, z: az + 1.15 }, 3, { speed: 1.4, up: 2.4 }); }); rig.garland(1); o.t = 0; o.on = true; audio?.play('rl_riff', { vol: .8 }); await x.wait(.2); audio?.play('rl_toot'); const [sx, sy, sz] = rig.spec.smoke; fx?.emit('smoke', { x: ax + sx, y: sy, z: az + sz }, 10, { speed: .8, up: 1.8, size: .6 });
    x.talk?.say(men[1]?.id || 'rabbit', ...RUNS, 1.3); folk.crowd('cheer', { where: o.at, radius: 12, secs: 1.4, but: ['long', 'rabbit', 'bard'] }); fx?.emit('confetti', { x: ax, y: 3.2, z: az }, 60, { speed: 3, up: 4 }); if (short) await x.wait(1.2);
  },
};

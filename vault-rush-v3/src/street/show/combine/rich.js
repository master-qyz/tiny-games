// 赴宴蜡像（假富豪）：小滑轮底板上一把理发转椅，椅上坐着穿礼服的蜡像，怀里捧着金鱼缸，膝上盖格子毯。
// 车用 art/rigs.js 的 makeRig('rich')，这里只管怎么拼、怎么让陈伯信了他是位老板。站着的蜡像是店里那只，一挨着椅面就换成坐着的
import * as THREE from 'three';
import { easeOutBack, lerp } from '../../../core/util.js';
import { makeRig } from '../../../art/rigs.js';
import { relicGeo } from '../../../art/relics.js';
import { toyMat } from '../../../art/materials.js';

/** 这一件只有两米高，镜头比草台班子那辆车近一截；也从更正的一面看，牌坊的红柱子就不在他脑袋后头；车身朝镜头和陈伯中间 */
const SHOT = { yaw: .5, pitch: .19, fov: 30, look: [1.75, 1.12, 12.1], w: 6.4, h: 4.1, tall: { fov: 46, w: 5.3, h: 4.6, look: [1.75, 1.9, 12.1], pitch: .1 } }, YAW = .08, SINK = -.075;
/** 拼好以后站哪：阿强、孙婆婆、梅姨、陈伯（从成品中心量） */
const SIDE = [[-2.2, 1.0], [2.3, -.55], [1.05, -1.2]], CHEN = [-.95, 1.05];
/** 陈伯说的两句 */
const ASK = ['您是哪位老板？', 'And who might you be, sir?'], OH = ['哦哦，久仰久仰。', 'Ah. Of course. An honor.'];
const V = () => new THREE.Vector3();

export default {
  id: 'rich',
  /** 台子。goods.wax 是站着的那只；on 从真变假（要各回各家了）时坐着的换回站着的 */
  build(at, aside) {
    const rig = makeRig('rich'), { root, parts, nodes } = rig, wax = new THREE.Mesh(relicGeo('wax'), toyMat); wax.name = 'waxstand'; wax.castShadow = wax.receiveShadow = true; let live = false; root.position.set(at[0], 0, at[1]); root.rotation.y = YAW;
    for (const id of ['chair', 'fish']) parts[id].removeFromParent(); rig.seated({ wax: false, fish: true, blanket: false });
    const o = {
      root, rig, at, aside, goods: { chair: parts.chair, fish: parts.fish, wax }, t: 0,
      get on() { return live; }, set on(v) { if (live && !v) { parts.wax.visible = false; root.add(wax); wax.position.set(0, .2, 0); wax.rotation.set(0, 0, 0); wax.scale.setScalar(1); } live = v; },
      tick(dt) { o.t += dt; if (live) rig.anim(o.t, true); }, fold(k) { nodes.bubble.visible = false; if (nodes.blanket) { nodes.blanket.scale.setScalar(Math.max(.01, 1 - k)); nodes.blanket.position.y = -k * .3; } }, dispose() { wax.removeFromParent(); rig.dispose(); },
    }; return o;
  },
  /** 第 id 件装到该在的地方。鱼缸、蜡像都跟着椅面转；鱼缸和蜡像都到位了才盖毯子 */
  mount(o, id) {
    const { rig, root, goods } = o, { swivel, blanket } = rig.nodes, [x, y, z] = rig.spec.parts[id], m = goods[id];
    if (id === 'wax') { m.removeFromParent(); rig.parts.wax.visible = true; } else { (id === 'chair' ? root : swivel).add(m); m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.setScalar(id === 'fish' ? rig.spec.fishS : 1); }
    if (blanket) blanket.visible = rig.parts.wax.visible && goods.fish.parent === swivel; return id === 'wax' ? rig.parts.wax : m;
  },
  /** 0–1.2 秒：棕熊拖来一块光板，轮子还没装 */
  async enter(x, o) {
    const [ax, az] = o.at, bear = x.folk.find('bear'), { wheels } = o.rig.nodes; for (const w of wheels) w.visible = false; o.root.position.y = wheels.length ? SINK : 0; if (bear) { x.folk.place(bear, ax - 7.7, az - .2, Math.PI / 2); bear.act('shove', 1.3); } x.audio?.play('scrape', { vol: .6 });
    await x.tween(1.1, (k) => { const q = 1 - (1 - k) ** 2; o.root.position.x = lerp(ax - 6.5, ax, q); o.root.rotation.y = lerp(Math.PI / 2, YAW, q * q); if (bear) bear.x = o.root.position.x - 1.35; }, null);
  },
  /** 1.8–8 秒。men：阿强、孙婆婆、梅姨；goods：转椅、鱼缸、站着的蜡像 */
  async act(x, o, men, [chair, fish, wax]) {
    const { folk, audio, fx } = x, [qiang, sun, mei] = men, [ax, az] = o.at, bear = folk.find('bear'), { rig, root } = o, { nodes } = rig, side = (p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.6, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) }).catch?.(() => {}); x.cam?.to(SHOT, .7); mei?.walk([ax + 1.95, az + .45], { speed: 2.6, act: 'hold', yaw: -1.9 }); // 她抱着蜡像往边上让一步，别挡着车
    /** 抛一道弧线落到 up 里的 to。from 世界坐标 */
    const toss = async (m, up, from, to, secs, high, s = 1, turn = 0) => { up.add(m); up.updateWorldMatrix(true, false); const a = up.worldToLocal(from.clone()), s0 = m.scale.x, r = m.rotation.y; await x.tween(secs, (k) => { m.position.lerpVectors(a, to, k); m.position.y += Math.sin(k * Math.PI) * high; m.scale.setScalar(lerp(s0, s, k)); m.rotation.y = r * (1 - k) + turn * (1 - k); }, null); };
    const hand = (p, y = .75) => V().set(p?.x ?? ax, y, p?.z ?? az + 1.6), at3 = (id) => V().fromArray(rig.spec.parts[id]);
    // 转椅咣当砸上底板，四只轮子一只一只弹出来
    qiang?.carry(null); qiang?.act('heave', .7); await toss(chair, root, hand(qiang), at3('chair'), .42, .9, 1, 2.2); this.mount(o, 'chair'); audio?.play('land', { vol: .8 }); audio?.play('mallet'); fx?.emit('dust', { x: ax, y: .15, z: az }, 14, { speed: 2.2, up: .8, size: .45 }); side(qiang, 0);
    const y0 = root.position.y; for (const [i, w] of nodes.wheels.entries()) { w.visible = true; audio?.play('chairclick', { vol: .7, rate: 1 + i * .12 }); await x.tween(.11, (k) => { w.scale.setScalar(Math.max(.01, easeOutBack(k))); root.position.y = lerp(y0, 0, (i + k) / nodes.wheels.length); }, null); } root.position.y = 0;
    // 梅姨把蜡像放下来掸两下灰，棕熊抱起来往椅子上一搁，椅子转一整圈
    mei?.carry(null); x.scene.add(wax); wax.position.set((mei?.x ?? ax + 2) - .62, 0, (mei?.z ?? az + 1.4) - .3); wax.rotation.set(0, YAW, 0); mei?.face?.(wax.position.x, wax.position.z); mei?.act('dust', .6); audio?.play('hushpuff'); fx?.emit('dust', { x: wax.position.x, y: 1.3, z: wax.position.z }, 6, { speed: .8, up: .5, size: .3 }); await x.at(3.5);
    bear?.act('heave', .5); audio?.play('whoosh', { vol: .7 }); await toss(wax, nodes.swivel, wax.position.clone(), V().set(0, .02, 0), .42, .7, 1); this.mount(o, 'wax'); side(mei, 2); audio?.play('land', { vol: .6 }); audio?.play('chairclick'); await x.tween(.7, (k) => rig.spin(k * Math.PI * 2)); rig.spin(0);
    // 孙婆婆把鱼缸塞进它怀里，水溅出来；毯子从天上落下来盖住膝盖
    sun?.carry(null); sun?.act('heave', .5); await toss(fish, nodes.swivel, hand(sun, 1), at3('fish'), .4, .75, rig.spec.fishS); this.mount(o, 'fish'); if (nodes.blanket) nodes.blanket.visible = false; const w = fish.getWorldPosition(V()); audio?.play('boing', { vol: .5 }); fx?.emit('water', { x: w.x, y: w.y + .5, z: w.z }, 16, { speed: 1.6, up: 2.6, size: .1 }); side(sun, 1);
    if (nodes.blanket) { nodes.blanket.visible = true; audio?.play('clothpull'); await x.tween(.32, (k) => { nodes.blanket.position.y = (1 - k * k) * 1.5; }, null); nodes.blanket.position.y = 0; } await this.open(x, o, men);
  },
  /** 亮相：陈伯走过来问了一句，蜡像不吭声，金鱼吐了个泡，陈伯就信了 */
  async open(x, o, men) {
    const { folk, audio, fx } = x, [ax, az] = o.at, t0 = x.t, short = x.t < 2, to = [ax + CHEN[0], az + CHEN[1]]; for (const w of o.rig.nodes.wheels) { w.visible = true; w.scale.setScalar(1); } if (short) { x.cam?.to(SHOT, .5); men.forEach((p, i) => p?.walk([ax + SIDE[i][0], az + SIDE[i][1]], { speed: 3.6, yaw: Math.atan2(-SIDE[i][0], -SIDE[i][1]) })); }
    const chen = folk.find('chen') || folk.enter?.('chen', { at: [to[0] - 2.4, to[1] + .9], look: 'chen' }); if (chen) { folk.place(chen, to[0] - 2.3, to[1] + .8, 1.9); chen.walk(to, { speed: 3.4, yaw: Math.atan2(-CHEN[0], -CHEN[1]) }); } audio?.play('drumroll', { vol: .5 });
    await x.at(t0 + .75); chen?.act('peek', .9); x.talk?.say('chen', ...ASK, 1.15); await x.at(t0 + 1.25); o.t = 0; o.on = true; o.rig.onBubble = () => audio?.play('popup', { vol: .4, rate: 1.4 }); // 停住不动，吐泡
    await x.at(t0 + 2.0); chen?.act('bow', 1.4); x.talk?.say('chen', ...OH, 1.7); const q = o.root.position; fx?.emit('star', { x: q.x + .3, y: 1.0, z: q.z + .6 }, 8, { speed: 1.4, up: 1.2 }); await x.at(t0 + 2.6);
  },
};

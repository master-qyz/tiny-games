import { jumpOut } from './boarding.js';
// 开场（新存档点了“开始”才放，随便点一下、按个键就跳过），二十几秒，接信用社破门：
//   起  发黄的老照片：老街，和它的猫 → 咔嚓，同一个角度的今天，一条空街
//   承  吞金集团的人扛着大印章满街盖“已收购”：店门、路牌、来帮忙的同事，最后踮着脚盖在睡着的猫脑门上 → 大厦六个字亮起来，亮一个整条街往下矮一截
//   转  绝密会议，作战图摊开是一张外卖单，猫一拍桌子，桌子塌了 → 三个剪影逆着光走过来，一阵风把头套吹飞，第三位是根拖把
//   合  车打不着，全下来推（猫推车，兔子推猫）→ 轰的一声车自己走了，两人对看：谁在开车？→ 切到车窗，拖把迎着风按喇叭 → 两个人追出画面，黑屏
// opening(S) → 一段演出；warmPast(S) 标题闲着时把照片里的店和人、上面那些道具先备好，备不完就只留现有的店、金猫和基座
// 每一场几秒开始在 data/tune/street.js 的 OPEN；道具在 openprops.js。看完和跳过走同一个 settle，终点一模一样：黑屏、街和车照原样摆好、道具全拆掉。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { easeInOut, easeOutBack, easeOutCubic as easeOut, h, lerp } from '../../core/util.js';
import { key } from '../../core/keys.js';
import { SFX_NAMES } from '../../audio/sfx.js';
import { B, HY } from '../../art/characterKit.js';
import { OPEN, STREET } from '../../data/tune/street.js';
import { SHOP_IDS } from '../../data/street.js';
import { FIXED } from '../../data/town.js';
import { readyFolk } from '../people/load.js';
import { geoOf } from '../people/looks.js';
import { planOf } from '../town.js';
import { PARK, park } from './arrive.js';
import { openProps } from './openprops.js';
import { KITTEN, PAST_CAST, oldShot } from './photo.js';
import { PAST, stage } from './stage.js';

const NAP = (ms = 0) => new Promise((ok) => setTimeout(ok, ms)), PI = Math.PI, V = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), E3 = new THREE.Euler(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
/** 街上专用的声音没接进总表时用现成的顶上 */
const snd = (S, n, alt, o) => { const id = SFX_NAMES.includes(n) ? n : alt; if (id) S.audio.play(id, o); };

// ---------------------------------------------------------------- 谁在哪
const [CX, , CZ] = FIXED.cat.at, FACE = .42, STEP = 2.74; // 猫坐在石阶最下面一级，脸朝哪
const CATSEAT = [CX + Math.sin(FACE) * STEP, CZ + Math.cos(FACE) * STEP], man = (id, look, act, x, z, yaw = 0) => ({ id, who: look, look, act, x, z, yaw });
/** 今天街上只有这四个：你、小旋、吞金集团的两位。两位同一个模样，一个扛章，一个看手机 */
const SUIT = 'n:office:12', TODAY = [man('player', 'player', 'nap', ...CATSEAT, FACE), man('rabbit', 'rabbit', 'idle', -7.4, 4.2, 1.2), { ...man('gulpA', SUIT, 'idle', 3.4, -4.6, -2), who: 'any' }, { ...man('gulpB', SUIT, 'phone', 1.6, 6.4, -.3), who: 'any' }];
const DOOR = [-.64, -7.72], SIGN = FIXED.sign.at, MEET = [-2.6, 2.6], COOL = [-3.2, 1.6], CY = .95, MATE = [2.3, 5.5], REACH = 1.5; // 面馆的卷帘门、路牌、开会的桌子、三个人走过来停的地方（CY 朝哪边走来，正对着没有车和石阶挡着的那一侧）、同事挨章的地方、扛着章的人离多远章面正好碰上（再近就穿过去了）

// ---------------------------------------------------------------- 机位
const S1 = { yaw: -.16, pitch: .1, fov: 30, look: [-.7, 1.75, -7], w: 7, h: 4.6, tall: { w: 4.4, h: 5.6 } }, S2 = { yaw: .2, pitch: .08, fov: 30, look: [SIGN[0] - .1, 1.75, SIGN[1]], w: 5, h: 3.2, tall: { w: 3.2, h: 4 } }, S3 = { yaw: .06, pitch: .06, fov: 30, look: [MATE[0] + .7, 1.12, MATE[1]], w: 4.7, h: 2.7, tall: { w: 3, h: 3.6 } };
const S4 = { yaw: FACE - .85, pitch: .08, fov: 30, look: [CATSEAT[0] + .5, 1.12, CATSEAT[1] + .65], w: 4.6, h: 2.7, tall: { w: 2.9, h: 3.6 } }, S4B = { yaw: FACE - .1, pitch: .03, fov: 17, look: [CATSEAT[0], 1.56, CATSEAT[1]], w: 2.2, h: 1.36, tall: { w: 1.45, h: 1.9 } };
const TOWN = { yaw: .56, pitch: .25, fov: 19.9, look: [-1.4, 2.5, -8.2], w: 24, h: 16.8, tall: { fov: 40, w: 14, h: 34.9 } }; // 站得和总览一样高：再低一点，大厦那六个字就被屋顶挡住了。fov 不到 20 的机位不会自己往两边让，字才留在画面正中
const P1 = { yaw: .14, pitch: .2, fov: 30, look: [MEET[0], 1.15, MEET[1]], w: 5, h: 3, tall: { yaw: .4, fov: 58, w: 3.8, h: 4.4 } }, P2 = { yaw: 0, pitch: 1.2, fov: 18, look: [MEET[0], .78, MEET[1] + .08], w: 1.7, h: 1.02, tall: { w: 1.46, h: 1.7 } }, P3 = { ...P1, pitch: .12, w: 4.4, h: 2.7 }; // 竖屏要站得远，路牌正好杵在那条线上：换广角，站到路牌里面来
const SQ = { yaw: .14, pitch: .07, fov: 30, look: [MEET[0], .7, MEET[1]], w: 5, h: 2.95, tall: { yaw: .4, fov: 58, w: 3.4, h: 3.8 } }; // 和开会同一个地方，还没摆桌子：身后一排店，压矮的时候看得见
const C1 = { yaw: CY + .03, pitch: .02, fov: 24, look: [COOL[0], 1.25, COOL[1]], w: 6, h: 3.5, tall: { w: 4.1, h: 4.6 } }, C2 = { ...C1, w: 4.7, h: 2.75, tall: { w: 3.8, h: 4 } }, C3 = { ...C2, yaw: CY - .1, look: [COOL[0] + .15, 1.05, COOL[1] - .15] };
const OFF = 1.1, HEAD = { yaw: .52, pitch: .05, fov: 18, w: 3, h: 1.7, tall: { w: 2, h: 2.5 } }; // 推车那一镜车先往前挪一点，后面才排得下两个人；拖把开车的特写，跟着车走
const V1 = { yaw: -.3, pitch: .12, fov: 30, look: [PARK[0] - .5, 1.25, PARK[1] - .2], w: 8.4, h: 4.6, tall: { w: 6.9, h: 6 } }, V3 = { yaw: .3, pitch: .08, fov: 30, look: [-6.7, 1.05, 6.4], w: 4.6, h: 2.8, tall: { w: 3, h: 3.8 } }, V2 = { yaw: -.12, pitch: .1, fov: 30, look: [PARK[0] - .5, 1.05, PARK[1] + .1], w: 7.6, h: 3.9, tall: { w: 7.2, h: 5.4 } };
/** 车自己开走的那条线：车位 → 马路 → 往东 */
const OUT = [[PARK[0] + OFF * Math.sin(PARK[2]), PARK[1] + OFF * Math.cos(PARK[2])], [2, 11.6], [20, 12.8]], road = (k) => [0, 1].map((i) => (1 - k) ** 2 * OUT[0][i] + 2 * k * (1 - k) * OUT[1][i] + k * k * OUT[2][i]);

/** 标题页闲着时一样一样备：先店后人再道具，一次只干一小块，别让标题卡。S.past = { ready, props } */
export function warmPast(S) {
  if (S.past || !S.engine.tier) return S.past; const P = (S.past = { shops: new Map(), props: null, ready: false, gone: false }), off = () => P.gone || S.mode === 'gone'; P.done = (async () => {
    await NAP(300); await readyFolk(); for (const id of SHOP_IDS) { if (off()) return; const s = PAST.shops[id]; P.shops.set(id, S.town._shop(id, s)); await NAP(30); } S.town.atlas.flush(); for (const e of [...PAST_CAST, KITTEN]) { if (off()) return; geoOf(e.look, 1); await NAP(10); }
    for (const k of ['player', 'rabbit', SUIT, SUIT + '#phone']) { if (off()) return; geoOf(k, 1); await NAP(10); } if (off()) return; P.props = openProps(S.town, S.street); P.props.sync(); P.ready = true;
  })().catch((e) => console.warn('老照片没备好', e)); return P;
}
const drop = (S) => { const P = S.past; if (!P) return; P.gone = true; for (const c of P.shops.values()) c.dispose(); P.shops.clear(); P.props?.dispose(); P.props = null; S.past = null; };
/** 备好的店换上去，换下来的留着：待会儿一帧就能换回今天的荒街 */
function flip(S) {
  const { town } = S, P = S.past, old = []; for (const [id, ch] of P.shops) { const was = town.chunks.get(id); if (was) { town.movers.remove(was); town.chunks.delete(id); town.root.remove(was.group); old.push(was); } town._in(ch); } P.shops.clear(); return () => { for (const c of old.splice(0)) town._in(c); };
}
/** 贴在人身上的东西：跟着那块骨头走。at 静止姿势下的位置，rx 往后仰多少 */
class Stick {
  constructor(folk, obj, p, bone, at, rx = 0) { Object.assign(this, { folk, obj, p, bone, k: 1 }); this.local = new THREE.Matrix4().compose(V.set(...at), Q.setFromEuler(E3.set(rx, 0, 0)), new THREE.Vector3(1, 1, 1)); obj.matrixAutoUpdate = false; }
  put() { const { p, obj } = this, C = this.folk.doll, [out, off] = p.slot >= 0 ? C.nearAt(p.slot) : C.farAt(p.i); M.fromArray(out, off + this.bone * 16).multiply(this.local); obj.matrix.copy(M).scale(V.set(this.k, this.k, this.k)); obj.matrixWorldNeedsUpdate = true; }
  /** 松开：从现在的地方接着自己飞 */
  free() { const o = this.obj; o.updateWorldMatrix(true, false); M2.copy(o.parent.matrixWorld).invert().multiply(o.matrixWorld).decompose(o.position, o.quaternion, o.scale); o.matrixAutoUpdate = true; return o; }
}

export default function opening(S) {
  if (!S?.town) return null; const T = stage(S), { town, folk, engine, audio } = S; let ui = null, back = null, real = null, now = false, moved = 0, P = null, sticks = [], fly = [], keep = null, tap = null, sp = 0, seat = false, lean = 0; // lean 拖把脑袋探出车窗几成
  /** 人换成照片里那些 / 换回今天的 */
  const people = async (list) => { for (const _ of folk.cast(S.live, { list, max: list.length })) { void _; await NAP(); } };
  const today = () => { if (now) return; now = true; back?.(); back = null; T.past(false); S.light.enter(S.live.street.tier); keep = { ...engine.look }; }, cap = (t) => S._caption(t);
  /** 压暗、换调子；null 还原 */
  const mood = (o) => Object.assign(engine.look, keep, o), dark = (k) => mood({ exposure: keep.exposure * k, vignette: .62, vignetteColor: '#05040a', saturation: keep.saturation * .8 });
  /** 人和粒子慢几倍，1 还原 */
  const slow = (k) => { for (const o of [folk, S.fx]) if (k === 1) delete o.update; else o.update = (dt) => Object.getPrototypeOf(o).update.call(o, dt * k); };
  /** 整条街压到几成高；远处的大厦照样那么高 */
  const flat = (k) => { town.root.scale.y = folk.group.scale.y = k; if (P) P.root.scale.y = k; for (const o of [town.tower?.root, town.far?.mesh]) if (o) o.scale.y = 1 / k; };
  const show = (...l) => { for (const n of l) P[n].visible = true; }, hide = (...l) => { for (const n of l) P[n].visible = false; }, set = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.visible = true; return o; };
  const put = (p, x, z, yaw, act = null, y = null) => { if (!p) return; folk.place(p, x, z, yaw); if (y !== null) p.y = y; if (act) p.act(act, null); }, sit = (p) => p.act && Object.assign(p, { y: .54 - .445 * p.spec.scale });
  const puff = (kind, x, y, z, n, o) => S.fx.emit(kind, { x, y, z }, n, o), hit = (k = .5) => { engine.shake(k); snd(S, 'stampdown', 'slap', { vol: .95 }); };

  return {
    id: 'opening', pri: -5, secs: OPEN.secs, items: [],
    async run(x) {
      const { cam } = x; ui = h('div.op', h('div.op-desk'), h('div.op-photo', h('i.op-old')), h('div.op-flash'), h('div.op-bar.t'), h('div.op-bar.b'), h('div.op-skip', h('span.only-touch', L('点一下跳过', 'Tap to skip')), h('span.only-kbm', L('按任意键跳过', 'Press any key to skip')), h('span.only-pad', key('ok'), L('跳过', 'Skip')))); S.el.append(ui); real = planOf(S.live); audio.music(null);
      tap = (e) => { if (!S.game.paused && !S.ui.stack.length && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS|Shift)(Left|Right)?)$/.test(e.code || '')) S.runner.skip(); }; addEventListener('keydown', tap);
      // ---------- 老照片
      await readyFolk(); if (x.cut()) return;
      const W = S.past || warmPast(S); if (W && !W.ready) await x.on(W.done, STREET.past); const full = !!W?.ready; cam.to(oldShot(engine.w, engine.h), 0); if (full) { back = flip(S); town.plan = { ...real, shops: { ...real.shops, ...PAST.shops } }; }
      T.past(true); if (full) { await x.on(people([...PAST_CAST, KITTEN]), 2); const k = folk.find('kitten'); if (k) k.s = KITTEN.size; } folk.focus(2.6, 4, false); S.light.dim(0); engine.setLook({ contrast: 1.02, saturation: .35, warmth: .12, vignette: .34, vignetteColor: '#3a2410' }); moved = x.t;
      const at = (s) => x.at(moved + s), beat = (k, s = 0) => at(OPEN[k] + s); ui.classList.add('in'); snd(S, 'shutter', 'flash', { vol: .5 }); audio.music('title', .55); await at(.5); cap(L('老街，和它的猫。', 'Our street, and its cat.')); 
      // 一个大章盖在老照片上，咔嚓，变成今天
      const seal = h('b.op-seal', { hidden: true }, L('已收购', 'BOUGHT')); ui.append(seal); await beat('snap', -.75); cap(null); seal.hidden = false; await x.wait(.09); snd(S, 'stampdown', 'slap', { vol: 1 }); engine.shake(.5); ui.classList.add('hit'); audio.music(null); await beat('snap');
      ui.classList.add('flash'); snd(S, 'shutter', 'flash', { vol: .9 }); cap(null); audio.music(null); seal.remove(); await x.wait(.06); today(); P = S.past?.props || (() => { const q = openProps(town, S.street); q.sync(); S.past ||= { shops: new Map() }; S.past.props = q; return q; })(); town.tower.set(6, true); const cast = people(TODAY); cam.to(TOWN, 0); await x.wait(.14); ui.classList.remove('in', 'flash'); ui.classList.add('now'); cap(L('吞金集团，全买走了。', 'Gulp Group bought it all.')); audio.play('whoosh', { vol: .35, rate: .6 }); await x.on(cast, 1.2);
      const me = folk.find('player'), bun = folk.find('rabbit'), A = folk.find('gulpA'), C = folk.find('gulpB'); folk.near(['player', 'rabbit', 'gulpA', 'gulpB']); sit(me); me.act('nap', null); await beat('door');
      await this.stamps(x, { me, A, C, beat }); await this.press(x, { me, bun, A, C, beat }); await this.meet(x, { me, bun, beat }); await this.cool(x, { me, bun, beat }); await this.push(x, { me, bun, beat }); cap(null); ui.classList.add('black'); await x.wait(.35);
    },

    // ---------- 满街盖章
    async stamps(x, { me, A, C, beat }) {
      const { cam } = x, mark = (i, ...q) => { const m = set(P.mark(i), ...q); x.tween(.16, (k) => m.scale.setScalar(1.5 - .5 * k), easeOut).catch(() => {}); return m; }, step = (p, tx, tz, secs, up = 0) => { const a = p.x, b = p.z; return x.tween(secs, (k) => { p.x = lerp(a, tx, k); p.z = lerp(b, tz, k); p.y = up * k; /* 够不着就蹦起来盖 */ }, (t) => t * t * t); };
      // 店门：一溜小跑，往门上一怼，退开才看见盖了什么
      cap(L('这家店，买了。', 'This shop: bought.')); cam.to(S1, 0); P.stamp.visible = true; put(A, DOOR[0] + .1, DOOR[1] + 2.5, PI); A.carry(P.stamp, { up: .12, out: .2 }); snd(S, 'rl_drums', 'tick', { vol: .5 }); await beat('door', .12); await step(A, DOOR[0], DOOR[1] + 1.06, .26, .3); hit(.55); mark(0, DOOR[0], 1.55, DOOR[1] + .34); puff('dust', DOOR[0], 1.8, DOOR[1] + .6, 14, { speed: 3, up: 1.4, size: .4 }); await x.wait(.16); A.walk([DOOR[0] - 3.2, DOOR[1] + 2.6], { speed: 5, act: 'hold' });
      // 路牌：甩镜过去，从画面外头伸进来就是一下
      await beat('sign', -.12); cap(null); if (x.van) x.van.root.visible = false; /* 甩镜和后面压矮那段，镜头都从停车的地方过：开会前先不画 */ audio.play('whoosh', { vol: .5, rate: 1.4 }); await cam.to({ ...S2, yaw: S2.yaw - .5 }, .12); cam.to(S2, .12); const sx = Math.sin(SIGN[2]), cz = Math.cos(SIGN[2]); put(A, SIGN[0] + sx * 2.3 + 1.1, SIGN[1] + cz * 2.3, PI + SIGN[2] + .4); A.act('hold', null); cap(L('路牌，也买了。', 'The signpost: bought.')); await step(A, SIGN[0] + sx * 1.15 + .1, SIGN[1] + cz * 1.15, .2, .72); hit(.45); mark(1, SIGN[0] + sx * .42, 1.95, SIGN[1] + cz * .42, SIGN[2]); puff('dust', SIGN[0], 1.8, SIGN[1] + .5, 8, { speed: 2.4, up: 1, size: .3 }); await x.wait(.14); A.walk([4, 7.6], { speed: 5.5, act: 'hold' });
      // 同事：正低头看手机，肚皮上挨一下，敬个礼，直挺挺倒下去
      await beat('mate'); cap(null); cam.to(S3, 0); put(C, MATE[0], MATE[1], PI / 2 - .7, 'phone'); put(A, MATE[0] + 3.3, MATE[1] + .2, -PI / 2); A.act('hold', null); await beat('mate', .22); await step(A, MATE[0] + REACH + .12, MATE[1] + .1, .2); hit(.5); C.act('salute', null); const b = new Stick(folk, P.mark(2), C, B.chest, [0, 1.02, .31], .08); sticks.push(b); P.mark(2).visible = true; await x.wait(.12); cap(L('同事，也买了。', 'My colleague: bought.')); A.act('shrug', .1); A.act('hold', null); await beat('mate', .86); C.act('sleep', null); snd(S, 'rl_drop', 'whoosh', { vol: .5 }); await x.wait(.26); snd(S, 'land', 'drop', { vol: .9, rate: .8 }); engine.shake(.25); puff('dust', MATE[0], .2, MATE[1], 12, { speed: 2, up: .7, size: .4 });
      // 猫：突然安静下来，踮着脚，轻轻地
      await beat('cat'); cap(null); cam.to(S4, 0); snd(S, 'snore', null, { vol: .35 }); const fx = Math.sin(FACE), fz = Math.cos(FACE); put(A, CATSEAT[0] + fx * 2.9 + fz * .3, CATSEAT[1] + fz * 2.9 - fx * .3, FACE + PI + .1); A.act('hold', null); await beat('cat', .15);
      { const ax = A.x, az = A.z, tx = CATSEAT[0] + fx * (REACH + .1), tz = CATSEAT[1] + fz * (REACH + .1); for (const i of [0, 1, 2]) { snd(S, 'step', null, { vol: .16 }); await x.tween(.28, (k) => { const u = (i + easeInOut(k)) / 3; A.x = lerp(ax, tx, u); A.z = lerp(az, tz, u); A.y = Math.sin(k * PI) * .05; }, null); } } await x.wait(.1);
      snd(S, 'boing', 'popup', { vol: .4, rate: 1.7 }); const f = new Stick(folk, P.mark(3), me, B.head, me.spec.frame ? [0, HY + .28, .268] : [0, HY + .15, .352], me.spec.frame ? -.62 : -.24); sticks.push(f); P.mark(3).visible = true; f.k = .6; x.tween(.2, (k) => { f.k = lerp(.6, 1, k); }, easeOutBack).catch(() => {}); A.walk([CATSEAT[0] + 5, CATSEAT[1] + 3.2], { speed: 3.4, act: 'hold' }); cam.to(S4B, .3); await x.wait(.55);
      me.act('sit', null); snd(S, 'tick', 'click', { vol: .5 }); cap(L('……猫，也买了。', '...The cat: bought.')); snd(S, 'catbell', 'tick', { vol: .5, delay: .3 }); await x.wait(.6); me.look({ x: CATSEAT[0] + 3, z: CATSEAT[1] + 2 });
    },

    // ---------- 大厦六个字，亮一个矮一截
    async press(x, { me, bun, A, C, beat }) {
      const { cam } = x, [gap, low] = OPEN.low; await beat('tower'); cap(null); me.look(null); A.carry(null); hide('stamp'); folk.duck('gulpA'); folk.duck('gulpB'); hide('mark2'); const e = engine.w > engine.h ? 1.5 : 0; put(me, 7.4 + e, -1.1 - e * .62, FACE + PI); put(bun, 6.1 + e, -.5 - e * .62, FACE + PI); /* 横屏往边上站一点，别躲在字幕后面 */ me.act('lookup', null); bun.act('lookup', null); cam.to(TOWN, 0); snd(S, 'laserhum', null, { vol: .3 }); await beat('tower', .3); cap(L('大厦一亮，街矮一截。', 'One light up, the street goes down.'));
      dark(.7); let from = 1; for (let i = 1; i <= 6; i++) { if (i === 4) { /* 前三下看街，后三下切到这两位脸上：街矮，人也跟着矮 */ cap(L('猫，也矮一截。', 'So does the cat.')); put(me, MEET[0] + .52, MEET[1], .1); put(bun, MEET[0] - .62, MEET[1] + .1, .2); await x.wait(.03); /* 等近处的样子换好再切，不然头一帧没人 */ cam.to(SQ, 0); } town.tower.set(6 - i, true); town.tower.flicker(i - 1, .14); const a = from, to = lerp(1, low, i / 6); from = to; snd(S, 'doorbang', 'stampdown', { vol: .4 + i * .08, rate: 1.25 - i * .08 }); engine.shake(.16 + i * .03); x.tween(gap * .7, (k) => flat(lerp(a, to, k)), easeOutBack).catch(() => {}); x.tween(gap * .8, (k) => { engine.look.exposure = keep.exposure * lerp(1.15, .7, k); }, easeOut).catch(() => {}); /* 亮一个字，闪一下 */ if (i > 3) { me.act('hide', null); bun.act('hide', null); } await x.wait(gap); }
      town.tower.set(real.tower, true); me.act('idle', null); bun.act('idle', null); me.look(bun); bun.look(me); await x.wait(.62); mood({}); cap(null); me.look(null); bun.look(null); me.act('cheer', null); bun.act('jump', null); snd(S, 'boing', 'jump', { vol: .9 }); await x.tween(.55, (k) => flat(1 + (low - 1) * Math.exp(-k * 5) * Math.cos(k * 15) * (1 - k)), null); flat(1);
    },

    // ---------- 绝密会议
    async meet(x, { me, bun, beat }) {
      const { cam } = x, [mx, mz] = MEET; await beat('plan'); if (x.van) x.van.root.visible = true; cam.to(P1, 0); dark(.42); S.light.head({ x: mx, y: 2.25, z: mz + .1, k: 1.5 }); set(P.top, mx, .72, mz); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; set(P['leg' + i], mx + Math.sin(a) * .62, .72, mz + Math.cos(a) * .62); } set(P.lamp, mx, 2.5, mz); set(P.mop, mx + 1.32, 0, mz + .1, -PI / 2 + .75);
      put(me, mx, mz - 1.12, 0, 'think'); put(bun, mx - 1.28, mz + .05, PI / 2 - .55, 'think'); snd(S, 'lightson', 'click', { vol: .6 }); snd(S, 'rl_psst', null, { vol: .5, delay: .25 }); cam.to({ ...P1, w: P1.w * .92, h: P1.h * .92 }, 1.1); cap(L('绝密会议，三人出席。', 'Top secret. All three present.')); await beat('plan', .85); snd(S, 'paperflip', 'close', { vol: .8 }); const m = set(P.menu, mx, .81, mz + .06); me.act('point', null); x.tween(.24, (k) => { m.scale.set(Math.max(.05, k), 1, 1); m.position.y = .81 + (1 - k) * .3; }, easeOutBack).catch(() => {});
      await beat('plan', 1.2); hide('lamp'); me.act('idle', null); cam.to({ ...P2, w: P2.w * 1.3, h: P2.h * 1.3 }, 0); cam.to(P2, .5); snd(S, 'ahem', 'gasp', { vol: .7 }); cap(L('作战要点：不要葱。', 'Key objective: no onions.')); await beat('plan', 2.55); show('lamp'); cap(null); cam.to(P3, 0); me.act('hammer', null); await x.wait(.36);
      // 一拍桌子，桌子塌了：桌腿往四面撇开，桌面落地，单子飘起来盖在小旋头上
      engine.shake(.5); snd(S, 'slap', 'gavel', { vol: 1 }); await x.wait(.1); snd(S, 'crash', 'polesfall', { vol: .7 }); puff('dust', mx, .3, mz, 22, { speed: 3, up: .8, size: .45 }); const top = P.top, l0 = P.lamp; me.act('stun', null); bun.act('shrug', null);
      x.tween(.9, (k) => { l0.rotation.z = Math.sin(k * 12) * .16 * (1 - k); }, null).catch(() => {}); x.tween(.26, (k) => { top.position.y = lerp(.72, .1, k * k); top.rotation.set(.1 * k, 0, -.13 * k); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, g = P['leg' + i], r = .62 + .55 * k; g.position.set(mx + Math.sin(a) * r, lerp(.72, .06, k), mz + Math.cos(a) * r); g.rotation.set(-Math.cos(a) * 1.5 * k, 0, Math.sin(a) * 1.5 * k); } }, null).catch(() => {});
      x.tween(.75, (k) => { m.position.set(lerp(mx, bun.x + .12, k), .81 + Math.sin(k * PI) * 1.15 + k * (1.72 * bun.spec.scale - .84), lerp(mz, bun.z + .03, k)); m.rotation.set(Math.sin(k * 9) * .5 * (1 - k) + .12 * k, k * 1.4, Math.cos(k * 7) * .45 * (1 - k)); }, null).catch(() => {}); await x.wait(.62); cap(L('散会。', 'Meeting adjourned.')); await beat('cool');
    },

    // ---------- 三个剪影
    async cool(x, { me, bun, beat }) {
      const { cam } = x, co = Math.cos(CY), si = Math.sin(CY), at = (dx, dz) => [COOL[0] + dx * co + dz * si, COOL[1] - dx * si + dz * co], who = [[me, 0, .35], [bun, -1.25, 0]], [mx, mz] = at(1.25, 0); cap(null); hide('top', 'leg0', 'leg1', 'leg2', 'leg3', 'lamp', 'menu'); S.light.head(null); dark(.2); { const [dx, dz] = at(0, -3.1); set(P.disc, dx, 1.55, dz, CY); } cam.to(C1, 0); cam.to(C2, 2.6); slow(.45); audio.music('heist', .8); sticks = sticks.filter((s) => s.obj !== P.mark2);
      const mop = P.mop; for (const [p, dx, dz] of who) { const [px, pz] = at(dx, dz); put(p, px, pz, CY + dx * -.12, 'proud'); } set(mop, mx, 0, mz, CY - .15); mop.rotation.order = 'YXZ'; me.look(null); for (const [i, p] of [[0, me], [1, bun]]) { P['hood' + i].visible = true; P['hood' + i].scale.setScalar(1); sticks.push(new Stick(folk, P['hood' + i], p, B.head, [0, HY - .4, 0])); } set(P.hood2, mx, 1.02, mz, CY - .15); cap(L('三人小队，集结完毕。', 'The crew of three, assembled.'));
      for (let i = 0; i < 6; i++) { const [dx, dz] = at(-2 + i * .8, -.5); puff('dust', dx, .1, dz, 1, { speed: .3, up: .3, size: .5 }); } await beat('cool', 1.75); audio.play('whoosh', { vol: .9, rate: .7 }); snd(S, 'capeflap', 'whoosh', { vol: .8 }); await x.wait(.22); snd(S, 'rl_whip', 'scrape', { vol: .7 }); audio.music(null); cap(null);
      // 头套一只一只被风掀走，灯跟着亮，第三位露了底
      for (let i = 0; i < 3; i++) { const s = sticks.find((q) => q.obj === P['hood' + i]), o = s ? s.free() : P['hood' + i]; if (s) sticks.splice(sticks.indexOf(s), 1); fly.push({ o, v: [(4.6 + i * .7) * co, 2.7 + (i % 2) * .8, -(4.6 + i * .7) * si], w: [3 + i, 2, -7] }); } slow(1); mood({}); hide('disc'); snd(S, 'lightson', 'click', { vol: .7 }); for (const p of [me, bun]) p.act('idle', null); cam.to(C3, .3); await beat('cool', 2.45); cap(L('第三位，是拖把。', 'The third one is a mop.')); me.look({ x: mop.position.x, z: mop.position.z }); bun.look({ x: mop.position.x, z: mop.position.z }); snd(S, 'tick', 'click', { vol: .4 }); await beat('cool', 3.0);
      snd(S, 'rl_creak', null, { vol: .6 }); await x.tween(.42, (k) => { mop.rotation.z = -1.5 * k * k * k; }, null); engine.shake(.2); snd(S, 'potgong', 'clank', { vol: .55, rate: 1.5 }); { const [dx, dz] = at(2.1, 0); puff('dust', dx, .1, dz, 8, { speed: 1.6, up: .5, size: .3 }); } bun.act('shrug', null); await beat('van');
    },

    // ---------- 推车
    async push(x, { me, bun, beat }) {
      const { cam, van } = x, y = PARK[2], sx = Math.sin(y), cz = Math.cos(y), world = (a, c) => [PARK[0] + a * cz + c * sx, PARK[1] - a * sx + c * cz], cough = (n) => { snd(S, 'pffft', 'winchjam', { vol: .6, rate: 1 + n * .12 }); snd(S, 'rl_putt', 'engineStart', { vol: .7, rate: .9 + n * .08 }); x.tween(.34, (k) => { van.hop = Math.abs(Math.sin(k * PI * 3)) * (.13 + n * .03) * (1 - k); van.roll = Math.sin(k * PI * 4) * .022 * (1 - k); }, null).catch(() => {}); const [a, b] = world(-.7, -3.3); puff('smoke', a, .5, b, 6 + n * 2, { speed: 1.1, up: 1.3, size: .6, color: '#6f6a66' }); };
      cap(L('出发！', 'Move out!')); me.look(null); bun.look(null); folk.duck('player'); folk.duck('rabbit'); me.s = bun.s = .01; hide('hood0', 'hood1', 'hood2'); fly = []; park(x); van.doors.open(0); van.seat?.(null); seat = true; P.mop.visible = true; cam.to(V1, 0); cam.to({ ...V1, w: V1.w * .86, h: V1.h * .86 }, 1.6); snd(S, 'board', 'close', { vol: .7 }); await beat('van', .3); cough(0); await beat('van', .68); cough(1); await beat('van', 1.06); cough(2); snd(S, 'whistle3', 'rl_drip', { vol: .4, delay: .28 }); await beat('van', 1.42); x.tween(.2, (k) => { van.hop = -.1 * k; }, easeOutBack).catch(() => {}); /* 泄了气，整台车往下一塌 */ await beat('van', 1.72); van.hop = 0;
      const at = (s) => [world(-.45, OFF - 3.15 + s), world(-.5, OFF - 4 + s)], /* 猫推车，兔子推猫 */ stand = (s, act) => { const [a, b] = at(s); if (act) { put(me, ...a, y, act); put(bun, ...b, y, act); } else { me.x = a[0]; me.z = a[1]; bun.x = b[0]; bun.z = b[1]; } }; cam.to(V2, 0); const [vx,vz] = world(0,OFF); van.root.position.set(vx,0,vz);
      await x.tween(.2,k => van.doors.open(k)); await x.tween(.36,k => { jumpOut(folk,bun,van,k,-.39,1.83); jumpOut(folk,me,van,k,.39,1.53); });
      await x.tween(.22,k => { van.doors.open(1 - k); me.x = lerp(me.x,at(0)[0][0],k); me.z = lerp(me.z,at(0)[0][1],k); bun.x = lerp(bun.x,at(0)[1][0],k); bun.z = lerp(bun.z,at(0)[1][1],k); }); stand(0, 'shove'); me.s = bun.s = 1; me.hush = bun.hush = 0; cap(L('……先推一段。', '...Push it first.')); snd(S, 'heaveho', 'jump', { vol: .8 });
      await x.tween(1.15, (k) => { const u = k * .42 + Math.max(0, Math.sin(k * PI * 4)) * .05; sp = .5; const [a, b] = world(0, OFF + u); van.root.position.set(a, 0, b); stand(u); }, null);
      // 轰：车自己走了，推车的扑了个空
      cap(null); audio.play('land', { vol: .9, rate: .6 }); snd(S, 'partycannon', 'explode', { vol: .9 }); snd(S, 'engineStart', null, { vol: 1 }); engine.shake(.7); engine.pulse('flash', .35); { const [a, b] = world(-.3, OFF - 2.2); puff('smoke', a, .6, b, 16, { speed: 2.4, up: 1.4, size: .8, color: '#6a6460' }); puff('spark', a, .5, b, 16, { speed: 5, up: 2.4 }); }
      me.act('dive', null); bun.act('dive', null); { const bx = bun.x, bz = bun.z; x.tween(.3, (k) => { bun.x = bx - cz * .75 * k; bun.z = bz + sx * .75 * k; }).catch(() => {}); } /* 一左一右扑，不叠在一起 */ audio.play('screech', { vol: .8 }); const gone = x.tween(1.3, (k) => { const q = lerp(.015, 1, k * k), [a, b] = road(q), [c, d] = road(Math.min(1, q + .02)); van.root.position.set(a, 0, b); van.root.rotation.y = Math.atan2(c - a, d - b); sp = 5 + k * 14; }, null); gone.catch(() => {}); cam.to({ ...V2, yaw: .1, look: [PARK[0] + 2, 1, PARK[1] + 1.2], w: 11, h: 5.4, tall: { w: 6.6, h: 7 } }, .5);
      await x.wait(1.0); cam.to(V3, 0); me.act('idle', null); bun.act('idle', null); me.look({ x: 20, z: 12.8 }); bun.look({ x: 20, z: 12.8 }); cap(L('等等，谁在开车？', 'Wait. Who is driving?')); snd(S, 'tick', null, { vol: .5 }); await x.wait(.62); me.look(bun); bun.look(me); await x.wait(.3);
      // 切：车窗里探出来一颗拖把头，迎着风，按喇叭
      cap(L('拖把，有驾照。', 'The mop has a licence.')); snd(S, 'rl_toot', 'horn', { vol: .8, delay: .12 }); snd(S, 'rl_toot', 'horn', { vol: .8, delay: .42 }); van.window?.(true); sp = 12; lean = 1; van.root.visible = true; van.root.rotation.y = PI / 2; await x.tween(1.35, (k) => { const vx = lerp(-1, 9.5, k); van.root.position.set(vx, 0, 12.8); van.hop = Math.abs(Math.sin(k * 26)) * .035; cam.to({ ...HEAD, look: [vx + 1.75, 1.62, 13.5] }, 0); }, null); lean = 0;
      cap(null); van.root.position.set(20, 0, 12.8); cam.to(V3, 0); me.look(null); bun.look(null); snd(S, 'rl_gaa', 'gasp', { vol: .7 }); me.walk([12, 12.2], { speed: 7, act: 'cheer' }); bun.walk([12, 11.6], { speed: 7.4, act: 'cheer' }); await beat('van', 6.55);
    },

    frame(dt, x) {
      x.van?.animate?.(dt, { speed: sp, boost: sp > 5 }); if (!P) return; if (seat && x.van) { const r = x.van.root, a = r.rotation.y; const j = Math.sin(x.t * 13) * .05 * (sp > 1 ? 2 : 1); P.mop.position.set(r.position.x - .32 * Math.cos(a) + 1.58 * Math.sin(a), .5 + (x.van.hop || 0), r.position.z + .32 * Math.sin(a) + 1.58 * Math.cos(a)); P.mop.rotation.set(.25 + j + lean * .34, a - 1, .16 + lean * j); } // 桶搁在驾驶座上，脑袋从车窗探出来
      folk.posed = () => { for (const s of sticks) s.put(); }; for (const f of fly) { f.v[1] -= 3.2 * dt; f.o.position.x += f.v[0] * dt; f.o.position.y += f.v[1] * dt; f.o.position.z += f.v[2] * dt; f.o.quaternion.premultiply(Q2.setFromEuler(E3.set(f.w[0] * dt, f.w[1] * dt, f.w[2] * dt))); }
    },
    /** 看完、跳过、出错都到这儿：黑屏，街、灯、人、车照原样，道具和监听全拆 */
    settle(x) {
      ui?.classList.add('black', 'fast'); cap(null); if (tap) removeEventListener('keydown', tap); tap = null; slow(1); flat(1); today(); folk.posed = null; sticks = []; fly = []; seat = false; sp = lean = 0; S.light.head(null); if (keep) mood({}); engine.trauma = 0; for (const p of folk.people) { p.carry(null); p.look(null); } drop(S); P = null;
      folk.settle(); for (const id of ['gulpA', 'gulpB']) folk.duck(id); town.tower.set(real?.tower ?? planOf(S.live).tower, true); audio.music(null); const v = x.van; park(x); if (v) { v.root.visible = true; v.roll = v.hop = 0; v.window?.(false);  v.doors.open(0); v.seat?.(null); v.root.rotation.x = v.root.rotation.z = 0; } S.cam.home(0);
    },
    /** 减少动态效果：一张牌，一句话 */
    calm() { cap(L('街没了，搬回来。', 'They took our street. Take it back.')); },
  };
}

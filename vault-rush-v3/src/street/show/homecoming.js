import { throughWindow, phase } from './boarding.js';
// 回家：零号金库第三幕打完，天亮以前把猫送回老街。黑着的街 → 往家开，灯跟着车一家家亮 → 倒进牌坊、绞上猫座 → 全街没声 → 金猫招手，灯一圈圈推到街尾 → 庙会 → 合照 → 签收单 → 回到街上。
//   默认导出 homecoming(S) → 一串要玩家动手的演出，S 老街场景。不按快进也到不了三分钟；什么都不按，车自己慢慢开、街坊自己摇。
//   每段按住动作键 1 秒跳过（开车那段也行；绞盘就是要按住的，不算跳）；Esc、手柄菜单键、右上角的键暂停，里头能一口气跳到最后。
//   看完、跳过、中途出错，最后都走 finish()：记下“回到家了”、街摆成第五档。中途关了网页不记，下次进街从头演（scene.js 看 finale.act）。
// 车和吊臂 home/tow.js，街坊 home/crowd.js，盖在画面上的字 home/ui.js，庙会 festival.js，照片 photo.js。
import * as THREE from 'three';
import { focus } from '../../core/focus.js';
import { openStreetPause } from '../../ui/settings.js';
import { clamp, damp, lerp } from '../../core/util.js';
import { L } from '../../i18n.js';
import { cast } from '../../data/cast.js';
import { STAND as POST } from '../../data/tune/neighbours.js';
import { BACK, FAIR } from '../../data/tune/street.js';
import { HOME } from '../../data/tune/story.js';
import { FIXED, SHOTS, discs, shopPoint } from '../../data/town.js';
import { Kit, cyl, sphere } from '../../art/kit.js';
import { toyMat } from '../../art/materials.js';
import { ROUTE } from '../light.js';
import { TOP } from '../plinth.js';
import { tier } from '../../game/street.js';
import { planOf } from '../town.js';
import { Festival, PLAN, headcount } from './festival.js';
import { Crowd } from './home/crowd.js';
import { along, glide } from './home/cam.js';
import { PUSH, Tow } from './home/tow.js';
import { HomeUi, helpers, slip } from './home/ui.js';
import { KITTEN, PAST_CAST, cardShot, frame, seats } from './photo.js';

const [CX, CZ] = FIXED.cat.at, copy = (d) => JSON.parse(JSON.stringify(d)), hyp = Math.hypot, V = new THREE.Vector3(), CREW = ['rabbit', 'bear', 'raccoon', 'hacker', 'driver'];
/** 街坊说的话 */
const SAID = { back: ['倒，倒，倒……', 'Back... back... keep coming...'], here: ['真的回来了！', "You're really back!"], rest: ['你坐了这么久，该歇歇了。', "You've sat there long enough. Come on down."], wave: ['它招手了！', 'It waved!'], look: ['看这儿！一，二……', 'Look over here! One, two...'] };
/** 一路上镜头照走了几成插着走。竖屏窄，另外往后让一点：车和猫都要在画面里 */
const WAY = [
  [0, { yaw: .8, pitch: .13, fov: 34, h: 8, ...BACK.entry }],
  [.16, { yaw: .56, pitch: .19, fov: 32, look: [20, 2.5, 8.6], w: 27, h: 12.5, tall: { fov: 46, look: [23.4, 2.5, 9], w: 13.4, h: 17 } }],
  [.42, { yaw: .42, pitch: .21, fov: 32, look: [10.8, 2.6, 7.4], w: 28, h: 13.5, tall: { fov: 46, look: [14.4, 2.6, 8], w: 14, h: 18 } }],
  [.68, { yaw: .46, pitch: .22, fov: 32, look: [1.6, 2.5, 7], w: 28, h: 14, tall: { fov: 46, look: [4.8, 2.5, 7.4], w: 14.4, h: 18 } }],
  [.84, { yaw: .62, pitch: .24, fov: 32, look: [.8, 2.2, 6.6], w: 21, h: 11.5, tall: { fov: 46, look: [-.8, 2.2, 7.4], w: 12.6, h: 15 } }],
  [1, { yaw: .66, pitch: .2, fov: 32, look: [2.2, 2.6, 3.4], w: 15, h: 10, tall: { fov: 46, w: 9, h: 13 } }],
];
/** 绞盘、落座、第一招、大厦 */
const LIFT = { yaw: .62, pitch: .17, fov: 32, look: [1.9, 3.8, 2], w: 13.5, h: 10.6, tall: BACK.liftTall }, SEAT = { yaw: .46, pitch: .1, fov: 30, look: [CX, 3.4, CZ], w: 8.4, h: 7.6, tall: { fov: 42, w: 6, h: 9.5 } }, FACE = { yaw: .5, pitch: .05, fov: 28, look: [CX, 3.5, CZ], w: 6.2, h: 5.2, tall: { fov: 38, w: 4.8, h: 7 } }, WIDE = { yaw: .5, pitch: .25, fov: 32, look: [3.4, 3.2, .8], w: 33, h: 17, tall: { fov: 46, w: 16, h: 22 } }, TOWER = { ...SHOTS.tower, pitch: .165 }; // 大厦：镜头抬高一点，别让茶馆屋脊顶着招牌

/** 还没修的店门口挂的一盏纸灯笼（初稿）：原点在挂点 */
export const lampGeo = () => { const k = new Kit({ ao: .1 }); k.add(cyl(.012, .012, .3, 5, 0), '#4a3a30', 'matte', { y: -.14, ao: 0 }); k.add(sphere(.2, 12, 9), '#ff9a3c', 'lit', { y: -.48, sy: .9, ao: 0 }); for (const y of [-.29, -.67]) k.add(cyl(.1, .1, .04, 10, 0), '#8c2a18', 'satin', { y, ao: 0 }); return k.geometry(); };

class Home {
  constructor(S) {
    this.S = S; this.ui = new HomeUi(S, { pause: () => this.pause(), skip: () => S.runner.skip() }); this.down = false; this.hold = 0; this.armed = false; this.idle = 0; this.v = 0; this.cam = {}; this.lit = new Set(); this.extra = []; this.offs = []; this.seen = !document.hidden; const hide = () => document.hidden && this.pause(); document.addEventListener?.('visibilitychange', hide); this.offs.push(() => document.removeEventListener?.('visibilitychange', hide)); S.offs?.push(() => this.close());
  }
  /** 一段。skip 几秒以后能按住跳过（null 不能）；frame、settle、input 同放映员的；没搭起来就直接过 */
  seg(id, secs, run, { skip = 0, frame: f = null, settle = null, input = null } = {}) {
    const me = this; return {
      id: 'home:' + id, pri: 80, secs, live: true, items: [], async run(x) { me.now = id; me.lock(); me.armed = false; me.hold = 0; me.idle = 0; await x.wait(0); if (id !== 'prep' && !me.tow) return; await run.call(me, x); },
      input(d) { me.down = d; input?.call(me, d); }, frame(dt, x) { me.poll(dt, x, skip); if (me.tow) f?.call(me, dt, x); }, settle(x) { me.ui.skip(null); try { if (id === 'prep' || me.tow) settle?.call(me, x); } finally { if (id === 'receipt') me.finish(); } },
    };
  }
  // ---------------------------------------------------------------- 手
  /** 确定键（回车、空格、E、手柄 A）归自己管：黑幕里还没摆好，按了不算；签收单上是“快点打完”。街上那套“点一下跳一段、按住全跳”用在这儿，手快的人一下就把整段按没了 */
  lock() { this.S._lock?.(); focus.lock(true, () => { if (this.now === 'receipt') this.fast = true; }); }
  get act() { return this.S.input?.btn?.('action'); }
  get push() { const m = this.S.input?.move; return this.down || (m && hyp(m.x, m.y) > .35); }
  /** 每帧看手：暂停、按住跳过。开车、绞盘的时候按在画面上是干活，不算跳 */
  poll(dt, x, skip) {
    if (this.S.input?.btn?.('pause')?.pressed) { this.pause(); return; } const on = skip !== null && x.t >= skip, key = !!this.act?.down && !(this.now === 'drive' && this.down), held = key || (this.down && this.now !== 'drive'); if (!held) this.armed = true;
    if (!on) { this.ui.skip(null); return; } this.hold = held && this.armed ? this.hold + dt : 0; this.ui.skip(clamp(this.hold / BACK.hold, 0, 1)); if (this.hold >= BACK.hold) { this.hold = 0; this.armed = false; this.S.runner.skip(); }
  }
  /** 跳过用右上角的按钮。动作键留给绞盘和礼花，开车和逛庙会才用摇杆 */
  pads(action, move = false) { const I = this.S.input; I?.setLayout?.('heist', { action: action || null, throw: null, tool: null }); I?.el?.classList.toggle('still', !move); I?.el?.classList.add('stroll'); if (move) this.S.el.dataset.move = '1'; else delete this.S.el.dataset.move; }
  /** 暂停：整条街停住，声音压下去 */
  pause() {
    const { S } = this; if (this.held || this.over || !S.ui?.modal) return; this.held = true; S.update = () => {}; S.audio?.duck?.(true); S._unlock?.();
    openStreetPause(S, () => this.resume(), () => S.runner.skipAll());
  }
  resume() { if (!this.held) return; this.held = false; delete this.S.update; this.S.audio?.duck?.(false); if (this.S.mode === 'home' && !this.signed) this.lock(); }

  // ---------------------------------------------------------------- 黑幕底下先摆好
  async prep(x) {
    const { S } = this, { town, light, folk, cam, audio } = x, nap = () => x.wait(0), N = (this.night = copy(S.state.d)); N.story.ended = true; N.story.home = N.stat.runs || 1; N.story.ch = 8; N.street.tier = 5; N.street.build = []; this.ui.title(L('后半夜，街上一盏灯都没亮。', 'Long past midnight. Not one light on the street.')); audio.music(null); audio.play('doorbang', { vol: .22 }); await x.wait(.3);
    try { await this.past(x, nap); } catch (e) { if (S.runner?.now?.over !== false) throw e; if (typeof e === 'symbol') throw e; console.warn('老照片没拍成', e); }
    const plan = planOf(N); this.plan = plan; town.sync({ ...plan, cat: { kind: 'box', parts: 6, fake: false }, lamps: false, ch: 4 }); /* 空心的那只假猫今晚不摆，真的要来了；ch 4：路边盖蓝布的那堆先不摆，拖板要从那儿过，里头的花车今晚也开出来了 */ await nap(); town.clearWay(true); town.tower.set(5, true); town.far.lit(0); await nap();
    // 大家出来接车时空着手，尤其别把店门口的鼓一路拖进合影。远景也得摘掉，不能只换近景。
    const list = cast(N, N.street.snap, headcount(S.engine.tier)).map((e) => ['chen', 'mei', 'qiang', 'long', 'bard', 'sun'].includes(e.id) && !(e.y > 1.7) ? { ...e, act: 'idle', hold: '' } : e);
    for (const _ of folk.cast(N, { list })) { void _; await nap(); } this.tow = new Tow(S); this.crowd = new Crowd(S, this.tow).hide(); await nap(); this.lamps(); this.headlight(); this.fair = new Festival(S); this.fair.lead = true; S.live.relics = N.relics; for (const _ of this.fair.build()) { void _; await nap(); } this.fair.root.visible = false;
    light.enter(0); light.along(0); this.look(0); cam.skip?.(); town.van.setLights({ head: 1, beam: 1 }); this.fair.root.visible = true; await x.on(S.engine.warm?.(S.street, S.lens), 4); this.fair.root.visible = false; await x.at(BACK.dark);
  }
  /** 老照片：金猫先坐上去，人站成当年那样，还没开的店换成当年开着的，拍一张 */
  async past(x, nap) {
    const { S } = this, { town, light, folk, cam } = x, P = town.plinth; await nap(); const was = P.kind, n = P.n; P.setCat('gold', 6); P.box.root.visible = false; town.tower.set(6, true); light.enter(3); cam.to(cardShot(S.engine.w, S.engine.h), 0);
    for (const _ of folk.cast(S.live, { list: [...PAST_CAST, KITTEN], max: PAST_CAST.length + 1 })) { void _; await nap(); } const k = folk.find('kitten'); if (k) k.s = KITTEN.size; folk.near(['chen', 'mei', 'wang', 'sun', 'qiang', 'long', 'kitten']); town.corner({ lamps: false, ch: 4 }); this.open(true); folk.update(.05); folk.update(.05); S.engine.setLook({ contrast: 1.02, saturation: .5, warmth: .1 }); light.sun.light.shadow.needsUpdate = true; this.old = frame(S, { look: 'old', w: 800 }); this.open(false); P.setCat(was, n);
  }
  /** 拍照那一刻，镜头和人中间立着的摆设先藏起来（新旧两张一样）；false 放回去 */
  open(on) {
    const { town, light } = this.S, [px, , pz] = SHOTS.photo.pos; for (const [id, g] of this.gone?.splice(0) || []) { g.visible = true; light.setLit(id); } if (!on) return; this.gone = [];
    for (const [id, p] of Object.entries(town.plan.plaza)) { const g = town.chunks.get(id)?.group; if (g?.visible && discs(id, p.at).some(([x, z]) => z > 5.4 && z < pz && Math.abs(x - px) < (pz - z) * .6)) { g.visible = false; light.setLit(id, 0); this.gone.push([id, g]); } }
  }
  /** 荒着的店没有灯：门口挂一盏，街坊给挂的 */
  lamps() {
    const { S } = this, { town, light } = S, geo = (this.geo = lampGeo()); for (const id of Object.keys(ROUTE)) { if (this.plan.shops[id].lv) continue; const [x, z] = shopPoint(id, .2, .55), m = new THREE.Mesh(geo, toyMat); m.position.set(x, 3.05, z); m.visible = false; S.street.add(m); this.extra.push({ id: 'hang:' + id, shop: id, kind: 'hang', lv: 0, always: 0, group: m, world: (a, b, c) => new THREE.Vector3(a, b, c), mats: { lamp: (k) => { m.visible = k > .02; m.scale.setScalar(Math.min(1, .3 + k)); } }, glow: [{ x, y: 2.6, z: z + .1, color: '#ffb060', r: 1.5, k: .9, pool: 2.4 }] }); }
    light.setChunks([...light.chunks, ...this.extra]);
  }
  /** 车灯：两团光晕、车头前面几片光斑，跟着车走 */
  headlight() { const { S } = this, { light } = S, g = [[1.3, .9], [1.3, .9]].map(([r, k]) => ({ x: 0, y: .9, z: 0, color: '#ffe6b0', r, k })); for (let i = 0; i < 3; i++) g.push({ x: 0, y: -2, z: 0, color: '#ffd890', r: .01, k: .8 - i * .15, pool: 2.6 + i * .7 }); this.beam = { id: 'homecar', kind: 'car', lv: 0, group: S.street, world: (a, b, c) => new THREE.Vector3(a, b, c), mats: { lamp() {} }, glow: g }; light.over.set('homecar', 1); light.setChunks([this.beam, ...light.chunks]); this.lampAt = { x: 0, y: 1.3, z: 0, k: 1 }; }
  shine(k = 1) {
    const { S, tow } = this, H = S.light.halo, a = this.beam?.halo?.[0]; if (a === undefined || !H?.a) return; const P = H.a.iPos, v = tow.van.root, s = Math.sin(v.rotation.y), c = Math.cos(v.rotation.y); for (let i = 0; i < 2; i++) { const q = i ? -.72 : .72; P.setXYZW(a + i, v.position.x + s * 2.75 + c * q, .95, v.position.z + c * 2.75 - s * q, 1.25); }
    let j = a + 2; for (let i = 0; i < 3 && j < this.beam.halo[1]; i++, j++) { const lamp = H.a.iCol.getW(j) > .5; if (!lamp) { P.setXYZW(j, 0, -9, 0, .01); j++; } tow.ground(V, 4.6 + i * 2.3, 0); P.setXYZW(j, V.x, .06, V.z, 2.4 + i * .7); } P.needsUpdate = true; tow.ground(V, 5.2); this.lampAt.x = V.x; this.lampAt.z = V.z; this.lampAt.k = k * 1.3; S.light.over.set('homecar', k); S.light.head(this.lampAt);
  }
  look(dt) { const s = along(WAY, this.tow.u, this.cam); glide(this.S.cam, s, dt, dt ? 1.7 : 0); }
  /** 车往前走一点：灯、铃声、出门的人都跟着走了几成来 */
  ride(dt) {
    const { S, tow } = this, near = tow.LEN - tow.m; tow.roll(tow.m + this.v * dt, dt); const u = tow.u; S.light.along(u); this.shine(1); for (const id in ROUTE) if (u >= ROUTE[id] && !this.lit.has(id)) { this.lit.add(id); S.audio.play('homelamp' + this.lit.size, { vol: .9 }); S.audio.play('lampon', { vol: .4, delay: .05 }); this.crowd.door(id); const [px, pz] = shopPoint(id, 0, .6); V.set(px, 2.8, pz); S.fx?.emit('star', V, 8, STAR); }
    for (const [k, at] of [['tree', .86], ['cat', .955]]) if (u >= at && !this.lit.has(k)) { this.lit.add(k); S.audio.play('lampon', { vol: .7, rate: k === 'cat' ? .8 : 1.1 }); } this.crowd.update(dt); this.look(dt); S.audio.loop('engine', near < .02 ? 0 : .22 + Math.min(1, this.v / 2) * .2, { rate: .55 + this.v * .13 });
  }

  // ---------------------------------------------------------------- 一段一段
  async arrive(x) { this.pads(); x.audio.loop('streetwind', .5); this.ui.title(null); this.v = 0; await x.wait(.35); await x.tween(1.3, (k) => this.ui.dark(1 - k)); x.ui.caption(L('到家了。', 'Home.')); await x.at(BACK.arrive); }
  async drive(x) {
    x.ui.caption(null); this.pads(null, true); this.ui.say(L('用 {move} 慢慢往家开', 'Use {move} to drive home')); const { talk } = x; let back = false; while (this.tow.m < this.tow.LEN - .01) { await x.wait(.1); if (this.tow.m > 9) this.ui.say(null); if (!back && this.tow.m >= this.tow.fwd - .4) { back = true; const c = x.folk.find('chen'); if (c && !(c.hush > 0)) talk?.say('chen', ...SAID.back, 3); this.ui.say(L('用 {move} 倒进牌坊', 'Use {move} to back in through the gate')); } if (this.tow.m > this.tow.fwd + 4) this.ui.say(null); } this.v = 0; x.audio.play('engineoff'); await x.wait(.7);
  }
  driving(dt) {
    const T = this.tow, rear = T.m >= T.fwd - .05, top = rear ? HOME.back : HOME.v, turn = !rear && T.fwd - T.m < 1.2; this.idle = this.push ? 0 : this.idle + dt; let want = this.push ? top : this.idle > HOME.idle ? Math.min(HOME.crawl, top) : 0; if (turn) want = Math.min(want, .5 + (T.fwd - T.m)); want = Math.min(want, .3 + (T.LEN - T.m) * 1.3); if (T.m >= T.LEN) want = 0; this.v = damp(this.v, want, want > this.v ? 1.8 : 4, dt); this.ride(dt);
  }
  /** 车停进来了、灯全亮了、人都出来了 */
  parked(x) { const T = this.tow; this.ui.say(null); x.ui.caption(null); this.v = 0; T.roll(T.LEN); x.light.along(1); this.shine(0); x.audio.loop('engine', 0); x.town.van.animate(.05, {}); for (const id in ROUTE) this.lit.add(id); if (x.skipped) this.crowd.seat(); else this.crowd.rush(); this.ui.title(null); this.ui.dark(0); this.look(0); }
  async hoist(x) {
    const { folk, audio, town } = x, T = this.tow, P = town.plinth; town.van.setLights({ beam: 0, head: .3 }); this.crew = CREW.map((id) => folk.find(id)).filter(Boolean); const me = folk.find('player'), team = [me, ...this.crew].filter(Boolean); town.van.window?.(true);
    await x.tween(.9,k => team.forEach((p,i) => { const u = phase(k,(i >> 1) * .21,.52 + (i >> 1) * .21); if (!u || u === 1 && !p.ride) return;
      if (!p.ride) folk.place(p,0,0); throughWindow(p,town.van,1-u,i & 1 ? -1 : 1,true,-(i >> 1) * .96); if (u === 1) { p.ride = null; p.y = 0; }
    }),null); town.van.window?.(false); folk.near(['player', 'bean', 'rabbit', 'bear', 'wang', 'chen', 'mei', 'sun']); audio.play('hitch', { vol: .6 }); x.cam.to(LIFT, 2.2);
    team.slice(0, 3).forEach((p, i) => p.walk([PUSH[i][0], PUSH[i][1]], { speed: 3, yaw: i === 2 ? 1.6 : Math.PI, pts: way(p, i) })); team.slice(3).forEach((p, i) => p.walk([5.7 + i * .8, 7 - i * .7], { speed: 2.4, yaw: -2.6 })); const bean = folk.find('bean'); bean?.act('jump', 1.2); x.talk?.say('bean', ...SAID.here, 1.8); await x.at(1.5); this.pads([L('摇', 'Crank'), 'winch']); this.ui.say(L('按住 {action} 把它摇上去', 'Hold {action} to winch it up')); this.crank = true; this.u = 0; this.tickT = 0; this.n = 0;
    while (this.u < BACK.bed) await x.wait(.05); const box = P.box.root; bean?.done(); if (bean) { bean.home0 = false; bean.y = folk.floor(bean.x, bean.z); bean.act('heave', null); } x.talk?.say('bean', ...SAID.rest, 2.6); while (this.u < 1) { await x.wait(.02); if (bean && this.u < BACK.bedTo) { // 倒退下台阶，脚尖也过了边沿才往下落。只采台阶高度。
        folk.place(bean, box.position.x + .55, box.position.z + 1.15 + POST.box, -2.7);
        const k = POST.toe / hyp(bean.x - CX, bean.z - CZ); bean.y = folk.floor(lerp(bean.x, CX, k), lerp(bean.z, CZ, k)); bean.act('hold', null);
      } }
    this.crank = false; this.ui.say(null); this.seated(x); await x.wait(.5); await x.tween(1.1, (k) => this.tow.clear(k));
  }
  cranking(dt, x) {
    this.crowd.update(dt); if (!this.crank) return; const on = !!this.act?.down || this.down, T = this.tow; this.idle = on ? 0 : this.idle + dt; const rate = on ? 1 : this.idle > HOME.idle * .75 ? BACK.auto : 0; for (const [i, id] of ['player', 'rabbit', 'bear'].entries()) { const p = x.folk.find(id); if (!p || p.go) continue; const a = rate ? (i === 2 ? 'heave' : 'push') : 'idle'; if (p.temp?.name !== a) p.act(a, null); }
    if (!rate) return; this.u = Math.min(1, this.u + (dt * rate) / HOME.hoist); T.winch(this.u); if (this.u > BACK.bed) x.town.plinth.step((this.u - BACK.bed) / (BACK.bedTo - BACK.bed)); this.S.input?.setRing?.('action', this.u); if ((this.tickT += dt) >= BACK.tick) { this.tickT = 0; x.audio.play('ratchet', { vol: .8, rate: .92 + this.u * .2 }); if (this.n++ % 2 === 0) x.audio.play('heaveho', { vol: .55 }); }
  }
  /** 坐稳了：墩一下，灰一扬 */
  seated(x) { x.town.plinth.step(1); this.tow.winch(1); x.town.plinth.setCat('gold', 6); x.town.plinth.paw(0); this.S.input?.setRing?.('action', null); x.audio.play('catseat'); V.set(CX, TOP + .1, CZ + 1.4); x.fx?.emit('dust', V, 34, DUST); x.town.plinth.cat.kick(1.4); for (const id of ['player', 'rabbit', 'bear', 'bean']) x.folk.find(id)?.act('lookup', null); }
  async hush(x) { this.pads(); x.cam.to(SEAT, 1.6); x.audio.music(null); x.audio.loop('streetwind', .35); x.folk.crowd('lookup', { secs: 4, where: [CX, CZ], radius: 12 }); x.tween(.9, (k) => x.light.rings(0, lerp(1, .26, k))).catch(() => {}); x.audio.loop('pigeons', .22); await x.wait(HOME.hush); }
  async wave(x) {
    const { town, light, audio, folk, fx } = x, P = town.plinth; audio.loop('pigeons', 0); x.cam.to(FACE, .9); await x.wait(.35); let bell = false; await x.tween(1.15, (k) => { P.paw(k); if (k > .45 && !bell) { bell = true; audio.play('firstwave'); audio.play('catbell', { vol: .7 }); P.cat.kick(1); } }, null); x.cam.to(WIDE, 2.4); audio.play('lightson'); light.setTier(5, 1.6); x.tween(2.6, (k) => light.rings(k * 2.6 * BACK.ring, .26), null).catch(() => {});
    for (let i = 1; i <= 5; i++) { await x.wait(.32); town.far.lit(i / 5); if (i === 2) { folk.crowd('cheer', { secs: 3.4 }); audio.play('crowd'); audio.music('hub', 1); } V.set(CX + (i - 3) * 3.4, 6.5, CZ + 4); fx?.emit('confetti', V, 26, CONF); } audio.play('zpopper', { vol: .6 }); x.talk?.say('wang', ...SAID.wave, 2); x.tween(1.1, (k) => P.paw(k), null).catch(() => {}); await x.at(BACK.wave);
  }
  /** 全街亮透了：天色第五档，每盏灯归档位管，远处的楼也亮着 */
  bright(x) { x.light.rings(99); x.light.by(null); x.light.head(null); if (x.light.tier !== 5 || x.light.fade) x.light.enter(5); x.town.far.lit(1); x.town.plinth.setCat('gold', 6); x.town.plinth.paw(null); }
  /** 切一下黑：车开走、架子收了，人各回各位 */
  clearUp(x) { this.crowd.done(); this.tow.show(false); if (this.beam) { x.light.over.delete('homecar'); x.light.setChunks(x.light.chunks.filter((c) => c !== this.beam)); this.beam = null; } this.tow.dispose(); x.town.plinth.setCat('gold', 6); x.town.plinth.fake(false); x.town.clearWay(false); if (this.extra.length) x.light.setChunks([...x.light.chunks, ...this.extra]); x.folk.settle(); }
  async party(x) {
    const F = this.fair; this.pads(); await x.tween(.25, (k) => this.ui.dark(k)); this.clearUp(x); F.start({ list: PLAN.home, secs: HOME.fair, loop: false }); this.go = true; await x.wait(.1); x.audio.cut?.('crowd', .3); await x.tween(.35, (k) => this.ui.dark(1 - k)); await x.at(FAIR.walk); this.pads([L('礼花', 'Rocket'), 'flash'], true); this.ui.say(L('用 {move} 逛一逛，按 {action} 放礼花', 'Walk around with {move} and press {action} for a rocket')); await x.at(FAIR.walk + 6); this.ui.say(null);
    await x.at(20.2); if (!F.free) { F.auto = false; x.cam.to(TOWER, 0); } const T = x.town.tower; await x.wait(.5); for (let i = 0; i < 3; i++) { T.flicker(0, .28); x.audio.play('neonfizz', { vol: .6 }); await x.wait(.42); } T.set(6); x.audio.play('neondie'); x.tween(.5, (k) => T.droop?.(k)).then(() => x.audio.play('plaquecreak', { vol: .5 }), () => {}); await x.wait(.95); if (!F.free) { F.auto = true; F.look('wide', true); } await x.at(HOME.fair);
  }
  partying(dt, x) { const F = this.fair; if (!this.go || !F?.on) return; const m = this.S.input?.move || { x: 0, y: 0 }, hit = !!this.act?.pressed; if (x.t > FAIR.walk || hyp(m.x, m.y) > .3) F.drive(m.x, m.y, dt, hit && F.free); if (hit && !F.free && x.t > FAIR.walk) F.boom(); F.update(dt); }
  over1(x) { this.go = false; if (this.tow.root.parent) this.clearUp(x); this.bright(x); x.town.tower.set(6, true); x.town.tower.droop?.(1); this.fair.stop(); this.ui.say(null); this.ui.dark(0); }
  async group(x) {
    const { S } = this, { folk, cam, audio } = x; this.pads(); const front = helpers(S.state.d.story.finale.friends), Q = seats(folk, undefined, front); await x.tween(.2, (k) => this.ui.dark(k)); this.open(true); cam.to(cardShot(S.engine.w, S.engine.h), 0); folk.near(['player', 'bean', 'rabbit', 'bear', ...front, 'wang', 'chen', 'mei', 'long']); for (const [p, e] of Q) { p.done(); p.rest(); p.s = 1; p.hush = 0; const d = hyp(p.x - e.x, p.z - e.z); if (d > 6.5) folk.place(p, e.x + (p.x - e.x) * 5.5 / d, Math.max(3.4, e.z + (p.z - e.z) * 5.5 / d), 0); if (p.y > .1 && p.e.seat) folk.place(p, p.x, p.z); p.home0 = false; p.walk([e.x, e.z], { speed: Math.max(2, Math.min(d, 5.5) / 1.7), yaw: e.yaw, pts: [[p.x, p.z], [e.x, e.z]] }); }
    const sat = new Set(Q.map(([p]) => p.id)); for (const p of folk.people) if (!sat.has(p.id) && !p.gone && !(p.e.y > 1.7) && p.id !== 'bean') { p.hush = Infinity; p.s = .01; } const b = folk.find('bean'); if (b && !sat.has('bean')) folk.place(b, .95, 5.05, face(.95, 5.05)); await x.tween(.25, (k) => this.ui.dark(1 - k)); x.talk?.say('bean', ...SAID.look, 2); await x.at(2.7);
    for (const [p, e] of Q) { folk.place(p, e.x, e.z, e.yaw); p.act(e.act === 'serve' || e.act === 'fan' ? 'wave' : e.act, null); p.look({ x: SHOTS.photo.pos[0], z: SHOTS.photo.pos[2] }); } b?.act('jump', null); x.town.plinth.paw(.12); await x.wait(.45); this.shoot(x); this.card = this.ui.photo(this.old, this.fresh); await x.wait(1); await x.tween(1.3, (k) => this.card.lay(k)); await x.wait(.7); this.card.split(); audio.play('paperflip', { vol: .5 }); await x.at(BACK.photo - .5); this.card.off(); await x.wait(.5);
  }
  shoot(x) { const { S } = this; x.audio.play('shutter'); this.ui.snap(); this.fresh = frame(S, { look: 'new', w: 800 }); }
  async slip(x) {
    const { S } = this, { audio } = x; S.input?.setLayout?.(null); this.ui.clear(); const R = this.ui.receipt(slip(S.state.d.story.finale), () => { this.ok = true; audio.play('click'); }); x.cam.to(WIDE, 2); await x.wait(.7); for (let i = 0; i < R.n; i++) { R.line(i); audio.play('receiptline'); if (!this.fast) await x.wait(BACK.row); } await x.wait(.35); R.seal(); audio.play('stampseal'); audio.play('signoff', { delay: .25 }); await x.wait(.5); this.signed = true; R.ready(); const t = x.t; while (!this.ok && x.t < t + BACK.stay) await x.wait(.1);
  }

  // ---------------------------------------------------------------- 收尾
  /** 拿走自己加的东西。中途离开街、演完都走这儿 */
  close() {
    if (this.shut) return; this.shut = true; this.resume(); for (const f of this.offs.splice(0)) f(); this.ui.done(); const { S } = this, { light, town, audio } = S; S.input?.setLayout?.(null); S.input?.el?.classList.remove('still', 'stroll'); delete S.el.dataset.move; this.fair?.stop(); this.fair = null; this.crowd?.done(); if (this.tow) { if (this.tow.root.parent) this.tow.dispose(); this.tow = null; } for (const e of this.extra) e.group.removeFromParent?.(); if (this.extra.length || this.beam) light?.setChunks(light.chunks.filter((c) => !this.extra.includes(c) && c !== this.beam)); this.extra.length = 0; this.geo?.dispose(); light?.over.delete('homecar'); light?.by(null); light?.head(null); town?.plinth?.paw(null); audio?.loop('engine', 0);
  }
  /** 演完了，或者跳到最后：记下来，街摆成第五档，停在街上 */
  finish() {
    if (this.over) return; this.over = true; const { S } = this, { state, town, light, folk } = S; this.close(); const d = state.d, first = d === S.mine && !d.story.ended; if (d === S.mine) { state.cameHome(); d.street.tier = tier(d); state.touch(); } Object.assign(S.live, copy(d)); town.clearWay(false); const P = planOf(S.live); town.sync(P); town.tower.set(6, true); town.tower.droop?.(1); light.enter(P.tier); for (const _ of folk.cast(S.live)) void _; folk.settle(); folk.focus(0, 0, true); S.fx.n = 0; S.cam.to('over', 0); S._hum?.(); S.audio?.music('hub', .6); S._caption?.(null);
    const f = () => { if (S.mode !== 'free') return; S.holds.delete(f); S.close?.(true); S.cam.home(0); S._size?.(true); S.hud?.refresh(); if (first) S.note?.push([L('布告栏上多了一张：灯会，有十盏灯等你去点亮', 'New on the notice board: ten festival lamps for you to light'), 'gold']); }; S.holds?.add(f); // 街自己会翻开“行动”那页：这一晚先收起来，让人看看街。灯会从这晚才有，提一句在哪儿
  }
  list() {
    return [
      this.seg('prep', 6, this.prep, { skip: null }), this.seg('arrive', BACK.arrive, this.arrive, { frame: (dt) => { if (this.tow) { this.v = damp(this.v, 1.1, 1.2, dt); this.ride(dt); } }, settle(x) { x.ui.caption(null); this.ui.title(null); this.ui.dark(0); } }),
      this.seg('drive', 32, this.drive, { frame: this.driving, settle: this.parked }), this.seg('hoist', 9, this.hoist, { skip: null, frame: this.cranking, settle(x) { x.town.van.window?.(false); for (const p of [x.folk.find('player'), ...this.crew || []]) if (p) p.ride = null; this.crank = false; this.ui.say(null); this.u = 1; this.seated(x); this.tow.clear(1); if (x.skipped) this.crowd.seat(); } }),
      this.seg('hush', HOME.hush, this.hush, { settle(x) { x.light.rings(0, .26); x.audio.loop('pigeons', 0); } }), this.seg('wave', BACK.wave, this.wave, { settle: this.bright }), this.seg('fair', HOME.fair, this.party, { skip: HOME.skipAfter, frame: this.partying, settle: this.over1 }),
      this.seg('photo', BACK.photo, this.group, { settle(x) { this.open(false); this.ui.dark(0); this.ui.clear(); x.folk.settle(); x.town.plinth.paw(null); } }), this.seg('receipt', 30, this.slip, { skip: null, input() { this.fast = true; }, settle() {} }),
    ];
  }
}
const STAR = { speed: 1.6, up: 1.4 }, DUST = { speed: 3, up: 1.2, size: .8, spread: 2.4 }, CONF = { speed: 4, up: 3, spread: 3 }, face = (x, z) => Math.atan2(SHOTS.photo.pos[0] - x, SHOTS.photo.pos[2] - z);
/** 从车门走到绞盘：绕开拖板 */
const way = (p, i) => { const s = p.x > 2.9 ? 5.5 : .3; return [[p.x, p.z], [s, 8.9], ...(s > 1 ? [[1, 8.9]] : []), [.2, 6.4], [PUSH[i][0], PUSH[i][1]]]; }; // 从自己下车的那一侧走，别从车身里穿过去

export default function homecoming(S) { return S?.town ? new Home(S).list() : null; }

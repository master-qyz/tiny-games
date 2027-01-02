// 街坊把你上一单演一遍：开头有人点一句题（你干了什么），后面全靠比划。默认导出 reacts(home) → 一段（最多两件，一件三五秒，点一下全跳过）。
// 哪一单演哪件由 game/street.js 的 REACTS 定（home.reacts = 'fell' 'dive' …）。人都是街上现成的：离得近的几个跑过来，演完自己走回去；道具演完就收。
import { STAND as POST } from '../../data/tune/neighbours.js';
import { chosen, clear, emptyPockets } from './tricks.js';
import * as THREE from 'three';
import { clamp, easeOutCubic, lerp } from '../../core/util.js';
import { box, cachedMesh, cyl, deform, lathe, soft, sphere, torus } from '../../art/kit.js';
import { FONT } from '../../core/fonts.js';
import { L } from '../../i18n.js';
import { crate } from '../../art/props.js';
import { onGround } from '../../data/cast.js';
import { FIXED } from '../../data/town.js';

const PI = Math.PI, H = PI / 2, { sin, cos, hypot, abs } = Math, BUSY = new Set(['player', 'parrot', 'goose', 'raccoon', 'wang']);
// ---------------------------------------------------------------- 道具（初稿）
/** 袋子正面印的字：红框里“面粉” */
let tagMat = null, tagGeo = null; const flourTag = () => { tagMat ||= (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#efe4cc'; g.fillRect(0, 0, 128, 96); g.strokeStyle = '#c8452a'; g.lineWidth = 7; g.strokeRect(7, 7, 114, 82); g.fillStyle = '#c8452a'; g.font = `400 ${L(48, 36)}px ${FONT.display}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L('面粉', 'FLOUR'), 64, 51); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); })(); return new THREE.Mesh((tagGeo ||= new THREE.PlaneGeometry(.29, .22)), tagMat); };
/** 面粉袋：立着的布袋，上面扎口、中间有褶、正面印字。底下四只、上面一只，比人矮一截 */
const sackOne = (k) => {
  k.add(deform(soft(.5, .62, .36, .15, 3), (v) => { const y = v.y + .31, a = Math.atan2(v.z, v.x), pinch = 1 - .62 * clamp((y - .44) / .18, 0, 1), belly = 1 + .1 * sin(clamp(y / .5, 0, 1) * PI), fold = 1 + .05 * sin(a * 9) * clamp((y - .2) / .35, 0, 1); v.x *= pinch * belly * fold; v.z *= pinch * belly * fold; }), '#efe4cc', 'cloth', { y: .31 });
  k.add(cyl(.085, .055, .13, 9, .02), '#efe4cc', 'cloth', { y: .66 }); k.add(torus(.062, .02, 5, 12), '#c0563a', 'cloth', { y: .6, rx: H });
};
const sacks = () => { const g = new THREE.Group(); g.add(cachedMesh('rx_sacks2', (k) => { for (const [x, z, y, r] of [[-.36, .04, 0, .16], [.3, .1, 0, -.2], [-.05, -.34, 0, .5], [.56, -.3, 0, -.5]]) k.at({ x, y, z, ry: r }, () => sackOne(k)); k.at({ x: .06, y: .6, z: -.06, rz: H * .96, ry: .3 }, () => sackOne(k)); })); for (const [x, z, r] of [[-.36, .04, .16], [.3, .1, -.2]]) { const m = flourTag(); m.position.set(x + sin(r) * .212, .27, z + cos(r) * .212); m.rotation.y = r; g.add(m); } return g; };
const basket = () => cachedMesh('rx_basket', (k) => { k.add(lathe([[.3, 0], [.46, .5], [.42, .5], [.27, .04], [0, .04]], 18, .01), '#c8904a', 'knit'); k.add(torus(.45, .035, 6, 22), '#a8713e', 'wood', { y: .5, rx: H }); for (const y of [.16, .32]) k.add(torus(.33 + y * .3, .018, 5, 20), '#a8713e', 'wood', { y, rx: H }); });
const bowl = () => cachedMesh('rx_bowl', (k) => { k.add(lathe([[.06, 0], [.17, .11], [.155, .11], [.05, .015], [0, .015]], 16, .004), '#f4f0e4', 'gloss'); k.add(torus(.166, .009, 5, 20), '#d8361f', 'gloss', { y: .104, rx: H, ao: 0 }); });
const noodles = () => cachedMesh('rx_noodles', (k) => { k.add(lathe([[.1, 0], [.3, .2], [.27, .2], [.08, .03], [0, .03]], 20, .006), '#f4f0e4', 'gloss'); k.add(torus(.29, .014, 5, 24), '#d8361f', 'gloss', { y: .19, rx: H, ao: 0 }); k.add(cyl(.26, .26, .02, 20, 0), '#c8702a', 'gloss', { y: .165, ao: 0 }); for (let i = 0; i < 9; i++) k.add(torus(.08 + (i % 3) * .03, .014, 5, 14), i & 1 ? '#ffe2a0' : '#ffd27a', 'satin', { x: sin(i * 2.4) * .09, y: .18 + (i % 3) * .01, z: cos(i * 2.4) * .09, rx: H + sin(i) * .3, ao: 0 }); const e = sphere(.07, 10, 6); e.scale(1, .5, 1); k.add(e, '#fff8e8', 'gloss', { x: .09, y: .2, z: .06 }); k.add(sphere(.03, 8, 5), '#ffb02e', 'gloss', { x: .09, y: .225, z: .06 }); for (const s of [0, .05]) k.add(cyl(.009, .012, .6, 6, 0), '#a8523a', 'wood', { x: .1 + s, y: .24, z: -.05, rz: 1.25, ry: .3 }); });
const perch = () => cachedMesh('rx_perch', (k) => { k.add(cyl(.24, .22, .07, 18, .015), '#d8361f', 'gloss', { y: .42 }); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add(cyl(.026, .032, .4, 7, 0), '#8a5232', 'wood', { x: x * .13, y: .2, z: z * .13, rz: x * .12, rx: -z * .12 }); });
const fridge = () => cachedMesh('rx_fridge', (k) => { k.add(box(.95, 1.8, .8, .07), '#bfe0d8', 'gloss', { y: .96 }); k.add(box(.9, .56, .05, .03), '#d2ece4', 'gloss', { y: 1.52, z: .4 }); k.add(box(.9, 1.12, .05, .03), '#d2ece4', 'gloss', { y: .64, z: .4 }); for (const [y, l] of [[1.4, .24], [1.02, .3]]) k.add(cyl(.022, .022, l, 8, .008), '#d8dce0', 'metal', { x: -.36, y, z: .46 }); k.add(box(.2, .13, .02, 0), '#d8361f', 'satin', { x: .22, y: 1.6, z: .43, rz: .1 }); k.add(box(.16, .2, .02, 0), '#fff3d0', 'matte', { x: .1, y: .95, z: .43, rz: -.08 }); for (const x of [-.38, .38]) for (const z of [-.3, .3]) k.add(cyl(.05, .05, .07, 7, 0), '#3a3436', 'rubber', { x, y: .035, z }); });

// ---------------------------------------------------------------- 场地和人手
/** 从哪边拍：东南。主角、面包车、路牌都在西南，这样不挡 */
const YAW = .75, CY = cos(YAW), SY = sin(YAW);
/** 一小块台子：u 往画面右，v 往镜头这边 → 世界坐标 */
const W = (c, u, v) => [c[0] + u * CY + v * SY, c[1] - u * SY + v * CY], P = (c, u, y, v) => { const [x, z] = W(c, u, v); return { x, y, z }; };
const over = (all, x, z, r) => all.reduce((a, c) => a + Math.max(0, c[2] + r - hypot(c[0] - x, c[1] - z)), 0);
/** 猫座西边、广场东边、面包车前头，挑地上东西最少的那块空地。r 要多大一圈 */
export function ground(save, r = 1.6) {
  const all = onGround(save).map((o) => o.c); let best = null, low = 1e9;
  for (const [x, z] of [[-3.1, 1.2], [-3.1, 3.2], [-3.6, -.6], [-1.6, 2.6], [8.6, 2.2], [9.1, 6.9], [10, .6]]) { const n = over(all, x, z, r) + hypot(x + 3.1, z - 1.2) * .05; if (n < low) { low = n; best = [x, z]; } } return best;
}
const room = ([x, z], w = 7.2, y = 1) => ({ yaw: YAW, pitch: .26, fov: 32, look: [x, y, z], w, h: 4.4, tall: { fov: 42, w: w * .8, h: 5.4 } });
/** 叫 n 个站在地上的人，先挑 want 里点名的，再挑近的 */
function hands(x, n, [cx, cz], want = []) {
  const ok = (p) => p && !p.gone && !p.spec.ghost && p.y < 1 && !(p.hush > 0) && p.s > .5, first = want.map((id) => x.folk.find(id)).filter(ok), more = x.folk.people.filter((p) => ok(p) && !BUSY.has(p.id) && !first.includes(p)).sort((a, b) => hypot(a.x - cx, a.z - cz) - hypot(b.x - cx, b.z - cz)); return [...first, ...more].slice(0, n);
}
/** 从两边跑进来站好：at = [[u, v, 朝向]] */
function enter(x, list, c, at, speed = 3.4) { x.folk.near(list.map((p) => p.id)); return Promise.all(list.map((p, i) => { const [u, v, yaw] = at[i], s = u < 0 || (!u && i & 1) ? -1 : 1; x.folk.place(p, ...W(c, s * 4.3, v * .6), YAW - s * H); return p.walk(W(c, u, v), { speed, yaw: YAW + yaw }); })); }
/** 你站到后排看着：挑不踩到东西的那个位置 */
function watch(x, S, c) { const me = x.folk.find('player'); if (!me) return null; const all = onGround(x.save()).map((o) => o.c), [px, pz] = [[-1.6, -1.8], [1.9, -1.8], [-2.7, -.5], [.1, -2.4]].map(([u, v]) => W(c, u, v)).sort((a, b) => over(all, ...a, .35) - over(all, ...b, .35))[0]; S.use([me]); x.folk.place(me, px, pz, Math.atan2(c[0] - px, c[1] - pz)); return me; }
/** 挡在镜头和戏中间的、正要从中间走过去的人先躲一下，演完就回来 */
const puff = (x, p, n = 12, o = {}) => x.fx?.emit('dust', p, n, { speed: 2.2, up: 1, size: .55, ...o });

// ---------------------------------------------------------------- 九件事
/** 每件：run(x, S) 演；S.add(东西, 台子) 摆道具（收尾一起拆），S.use 用到的人（收尾放回去），S.has 用上没有 */
/** 开头那一句：说的是你上一单，不然看着像街上随便在耍。n 是小票上的数，没有就不报数 */
const TOLD = {
  fell: (n) => (n ? L(`听说你推倒了 ${n} 箱！`, `Heard you toppled ${n} boxes!`) : L('听说你推倒一大摞！', 'Heard you toppled a whole stack!')), dive: () => L('听说你是扑上车的！', 'Heard you dived into the van!'),
  swish: (n) => (n ? L(`听说你连投中 ${n} 袋！`, `Heard you sank ${n} in a row!`) : L('听说你投得特别准！', 'Heard you never miss!')), downs: (n) => (n ? L(`听说你放倒 ${n} 个保安！`, `Heard you floored ${n} guards!`) : L('听说你放倒了保安！', 'Heard you floored the guards!')),
  quiet: () => L('听说你一点声都没出！', 'Heard you never made a sound!'), smashed: () => L('你昨晚砸玻璃，真响！', 'You and that glass. So loud!'), heavy: (n) => (n ? L(`听说你推走 ${n} 件大货！`, `Heard you hauled ${n} big ones!`) : L('听说你推走了大货！', 'Heard you hauled the big stuff!')),
  rich: () => L('听说你大丰收！', 'Heard you cleaned up!'), empty: () => L('空手回来？先吃面。', 'Empty-handed? Eat first.'),
};
const ACT = {
  /** 垒高推倒了八块以上：小豆带人把木箱垒起来，一脚踹倒，自己给自己鼓掌 */
  async fell(x, S) {
    const c = ground(x.save()), who = S.use(hands(x, 3, c, ['bean'])), me = watch(x, S, c), N = 7, step = .62, all = []; S.tell(who[0]); clear(x, S, c); x.cam?.to(room(c, 6.4, 1.5), .5); await x.on(enter(x, who, c, [[-1.15, .35, H], [-1, -1.15, H], [.35, -1.75, 0]]), 1.5);
    for (let i = 0; i < N; i++) { const b = S.add(crate(i % 3), c); b.scale.setScalar(.6); all.push(b); const y = i * step, u = sin(i * 1.7) * .06 + i * .012; b.rotation.y = i * .5; who[i % who.length]?.act('stack', .5); x.audio?.play('land', { vol: .35, rate: .9 + i * .07 }); await x.tween(.2, (k) => { b.position.set(u, y + (1 - k) * .7, 0); b.scale.setScalar(.6 * (.5 + k * .5)); }, easeOutCubic); }
    who[0]?.act('kick'); await x.wait(.28); x.audio?.play('crash', { vol: .5 }); x.cam?.e && (x.cam.e.trauma = Math.max(x.cam.e.trauma || 0, .25)); for (const p of who.slice(1)) p.act('jump', .6);
    await x.tween(.75, (k) => all.forEach((b, i) => { const u = clamp(k * 1.25 - i * .02, 0, 1), roll = [0, H, -H][i % 3]; b.position.set((.8 + i * .34) * u, lerp(i * step, roll ? .28 : 0, u * u) + sin(u * PI) * .25, sin(i * 2.6) * .8 * u); b.rotation.set(0, i * .5 + u * i, roll * u); }), null);
    puff(x, P(c, 1.4, .15, 0), 22, { speed: 3.4 }); for (const p of who) p.act(p === who[0] ? 'cheer' : 'clap', 1.6); me?.act('laugh', 1.4); x.audio?.play('clap', { vol: .7 }); await x.wait(1.5);
  },
  /** 你飞扑上车：三个人一个接一个扑到面粉袋上 */
  async dive(x, S) {
    const q = ground(x.save(), 2), c = W(q, -.9, .35), who = S.use(hands(x, 3, c, ['bean', 'qiang'])), me = watch(x, S, c), pile = S.add(sacks(), c); pile.position.x = 1.3; S.tell(who[0]); clear(x, S, c); x.cam?.to(room(c, 6.8, .9), .5); x.folk.near(who.map((p) => p.id)); who.forEach((p, i) => x.folk.place(p, ...W(c, -2.05 - i * .52, (i - 1) * .42), YAW + H));
    for (const [i, p] of who.entries()) { await x.on(p.walk(W(c, -.8, (i - 1) * .18), { speed: 5, yaw: YAW + H }), .9); p.act('dive', 5); /* 一直趴到三个人都摞好，不然会从人堆里站起来 */ x.audio?.play('jump', { vol: .5, rate: 1 + i * .12 }); const a = [p.x, p.z], b = W(c, .55 + i * .12, (i - 1) * .24); await x.tween(.4, (k) => { p.x = lerp(a[0], b[0], k); p.z = lerp(a[1], b[1], k); p.y = sin(k * PI) * .35 + k * (.68 + i * .2 + (POST.sacks[p.spec.kind] || 0)); /* 落在袋子上面、前一位的背上，摞成一摞 */ }, null);
      x.audio?.play('sack', { vol: .8 }); puff(x, P(c, 1.4, .6, 0), 16, { speed: 2.8, up: 1.8, color: '#fff6e4' }); x.tween(.3, (k) => { const q = sin(k * PI) * .14; pile.scale.set(1 + q, 1 - q, 1 + q); }).catch(() => {}); await x.wait(.12); }
    for (const [i, p] of who.entries()) { [p.x, p.z] = W(c, -.55 + i * .85, 1.25); p.y = 0; p.yaw = YAW; p.act(i & 1 ? 'cheer' : 'laugh', 1.4); } me?.act('clap', 1.3); x.audio?.play('clap', { vol: .5 }); await x.wait(1.2);
  },
  /** 钱袋连着投进：吃面的把空碗一个个丢进筐里 */
  async swish(x, S) {
    const c = ground(x.save()), who = S.use(hands(x, 3, c, ['eater1', 'eater2', 'bean'])), me = watch(x, S, c), pot = S.add(basket(), c), T = 1.8; pot.position.x = T; S.tell(who.at(-1)); clear(x, S, c); x.cam?.to(room(c, 6.2), .5); await x.on(enter(x, who, c, [[-1.5, -.75, H], [-1.2, .1, H], [-1.55, .95, H]]), 1.3);
    for (let i = 0; i < 5; i++) { const n = i % who.length, p = who[n], b = S.add(bowl(), c), su = [-1.15, -.85, -1.2][n], sv = [-.75, .1, .95][n]; b.position.set(su, 1.25, sv); p.act('throw', .55); await x.wait(.16); x.audio?.play('whoosh', { vol: .35, rate: 1.2 + i * .06 }); await x.tween(.42, (k) => { b.position.set(lerp(su, T + sin(i * 2) * .1, k), lerp(1.25, .1 + i * .07, k) + sin(k * PI) * 1.5, lerp(sv, cos(i * 2) * .1, k)); b.rotation.set(k * 6.28, 0, k * 6.28 + i * .2); }, null); x.audio?.play('hoop', { vol: .6, rate: 1 + i * .08 }); x.fx?.emit('star', P(c, T, .8, 0), 4, { speed: 1.6, up: 2 }); }
    for (const p of who) p.act('cheer', 1.1); me?.act('clap', 1.1); x.audio?.play('clap', { vol: .6 }); await x.wait(1);
  },
  /** 放倒了两个以上：阿强抖开围布一挥，对面那位应声倒地，躺着摆手 */
  async downs(x, S) {
    const c = ground(x.save()), [a, b] = S.use(hands(x, 2, c, ['qiang'])); if (!a || !b) return; S.tell(a); const me = watch(x, S, c); clear(x, S, c); x.cam?.to(room(c, 5.2, .9), .5); x.folk.warm(a.id, 'sheet'); await x.on(enter(x, [a, b], c, [[-.95, 0, H], [.95, 0, -H]]), 1.4); x.folk.wield(a.id, 'sheet'); a.act('flap', 1.6); x.audio?.play('clothpull', { vol: .7 }); await x.wait(.55);
    x.audio?.play('flip', { vol: .6 }); const from = [b.x, b.z], to = W(c, 1.35, .25), y0 = b.yaw; b.act('stun', .5); await x.wait(.35); b.act('sleep', 3); await x.tween(.3, (k) => { b.x = lerp(from[0], to[0], k); b.z = lerp(from[1], to[1], k); b.yaw = lerp(y0, YAW, k); b.y = sin(k * PI) * .3; }, null); b.y = .14; x.audio?.play('land', { vol: .6 }); puff(x, { x: to[0], y: .1, z: to[1] }, 9); a.act('proud', 1.2); await x.wait(.95); b.y = 0; b.act('wave', 1.1); a.act('laugh', 1.1); me?.act('laugh', 1.1); x.audio?.play('clap', { vol: .5 }); await x.wait(.9);
  },
  /** 一晚没出声：几个人排成一溜踮着脚走过去，谁也不敢出声，然后一起笑出来 */
  async quiet(x, S) {
    const c = ground(x.save()), who = S.use(hands(x, 5, c, ['bean', 'rabbit'])), me = watch(x, S, c); clear(x, S, c); x.cam?.to(room(c, 6.6, .95), .5); x.folk.near(who.map((p) => p.id)); who.forEach((p, i) => x.folk.place(p, ...W(c, -2.2 + POST.queue - i * .95, .3), YAW + H)); x.audio?.play('rl_shh', { vol: .6 }); S.tell(who[0]);
    const go = Promise.all(who.map((p, i) => p.walk(W(c, 2 - i * .95, .3), { speed: 1.8, act: 'tiptoe', yaw: YAW }))); for (let i = 0; i < 5; i++) { await x.wait(.45); x.audio?.play('step', { vol: .1, rate: 1.5 }); } await x.on(go, .5);
    for (const p of who) p.act('laugh', 1.3); me?.act('laugh', 1.2); x.audio?.play('clap', { vol: .35 }); await x.wait(1.15);
  },
  /** 玻璃碎了一地：陈伯掏掏耳朵，抬头看看天，又低头看报 */
  async smashed(x, S) {
    const [p] = S.use(hands(x, 1, FIXED.bench.at, ['chen', 'sun', 'mei'])); if (!p) return; clear(x, S, [p.x, p.z], .15, 2.2); x.folk.near([p.id]); x.folk.warm(p.id, null); x.cam?.to({ yaw: .15, pitch: .1, fov: 30, look: [p.x, 1.05, p.z], w: 3.6, h: 2.5, tall: { fov: 38, w: 2.8, h: 3.2 } }, .5); await x.wait(.6); S.tell(p); x.audio?.play('glass', { vol: .3 }); x.folk.wield(p.id, null); /* 捂耳朵先把报纸搁下 */ p.act('ears', 1.1); await x.wait(1.1);
    p.act('lookup', 1.1); x.audio?.play('ahem', { vol: .5 }); await x.wait(1.1); x.folk.wield(p.id); p.act('readpaper', .9); await x.wait(.7);
  },
  /** 推过三件大货：大熊把面馆的冰箱推过来，停下自己点点头 */
  async heavy(x, S) {
    const c = ground(x.save(), 1.3), [p] = S.use(hands(x, 1, c, ['bear'])); if (!p) return; watch(x, S, c); clear(x, S, c); const f = S.add(fridge(), c), y = p.spec.bulk > 1.2 ? 1.18 : 1, gL = {}, gR = {}, from = -3.4, to = .9, walk = (u) => { f.position.x = u; [p.x, p.z] = W(c, u - y, 0); Object.assign(gL, P(c, u - .54, 1.18, -.24)); Object.assign(gR, P(c, u - .54, 1.18, .24)); }; f.rotation.y = .12; x.cam?.to(room(c, 6.2, 1.1), .45); x.folk.warm(p.id, null); x.folk.near([p.id]); x.folk.wield(p.id, null); x.folk.place(p, ...W(c, from - y, 0), YAW + H); p.act('shove', 3); walk(from); p.hold(gL, gR); S.tell(p); x.audio?.play('scrape', { vol: .5, rate: .8 }); let n = 0;
    await x.tween(2.1, (k) => { walk(lerp(from, to, k)); f.position.y = abs(sin(k * 34)) * .02; f.rotation.z = sin(k * 34) * .018; if (k * 10 > n) { n++; puff(x, P(c, f.position.x - .5, .08, .3), 2, { speed: .8, up: .4, size: .35 }); } }, (k) => k * (1.6 - .6 * k)); x.audio?.play('land', { vol: .6 }); p.hold(); p.act('proud', 1.4); await x.wait(.3); { const [lx, lz] = W(c, 0, 9); p.look({ x: lx, z: lz }); } x.folk.crowd('clap', { where: c, radius: 7, secs: 1.2, but: [p.id] }); x.audio?.play('clap', { vol: .6 }); await x.wait(1.1);
  },
  /** 大丰收：几个人围着你往天上撒纸片 */
  async rich(x, S) {
    const c = ground(x.save()), who = S.use(hands(x, 4, c, ['bean', 'wang'])), me = x.folk.find('player'); if (me) { S.use([me]); x.folk.place(me, ...W(c, 0, -.1), YAW); } clear(x, S, c); x.cam?.to(room(c, 6, 1.5), .5); S.tell(who[0]); await x.on(enter(x, who, c, [[-1.35, .2, .6], [1.35, .2, -.6], [-.75, -1.05, .2], [.8, -1.05, -.2]]), 1.3); x.audio?.play('partycannon', { vol: .6 }); me?.act('cheer', 2.2);
    for (let i = 0; i < 4; i++) { who[i % who.length]?.act('throw', .5); x.fx?.emit(i & 1 ? 'cash' : 'confetti', P(c, (i - 1.5) * .7, 1.8, 0), 22, { speed: 2.2, up: 5.4 }); await x.wait(.24); } for (const p of who) p.act('cheer', 1.3); x.audio?.play('clap', { vol: .7 }); await x.wait(1.3);
  },
  /** 空手回来：王婶端一碗面，搁在车边的小凳上，招招手 */
  async empty(x, S) {
    const me=x.folk.find('player'), pair=hands(x,2,FIXED.van.at,['wang','sun','chen']);
    if(me && pair.length && chosen(x,'moth')) {
      const c=ground(x.save()); S.use([me,...pair]); x.folk.near([me.id,...pair.map(p=>p.id)]); clear(x,S,c);
      S.tell(pair[0]); return emptyPockets(x,S,c,me,pair[0],pair[1],YAW);
    }
    const [p] = S.use(hands(x, 1, FIXED.van.at, ['wang', 'sun', 'chen'])), [vx, vz, vy] = FIXED.van.at; if (!p) return; const f = (d, s) => [vx + sin(vy) * d + cos(vy) * s, vz + cos(vy) * d - sin(vy) * s], seat = S.add(perch()), b = S.add(noodles()), [sx, sz] = f(2.8, -1.75), [hx, hz] = f(1.6, -1.75), yaw = .3; seat.position.set(hx, 0, hz); b.visible = false; clear(x, S, [hx, hz], yaw, 2.4);
    x.cam?.to({ yaw, pitch: .18, fov: 30, look: [hx + .3, .95, hz], w: 4.6, h: 3, tall: { fov: 40, w: 3.4, h: 4 } }, .5); x.folk.near([p.id]); x.folk.place(p, ...f(5.2, -3.1), vy + PI); p.carry(noodles(), { up: .02, out: .1 }); S.tell(p); await x.on(p.walk([sx, sz], { speed: 2.6, act: 'hold', yaw: Math.atan2(hx - sx, hz - sz) }), 1.4);
    p.carry(null); p.act('give', .7); b.visible = true; await x.tween(.35, (k) => b.position.set(lerp(sx, hx, .3 + k * .7), .46 + (1 - k) * .55 + sin(k * PI) * .15, lerp(sz, hz, .3 + k * .7)), easeOutCubic); x.audio?.play('drop', { vol: .35, rate: 1.4 }); x.fx?.emit('smoke', { x: hx, y: .75, z: hz }, 5, { speed: .2, up: .8, size: .3, alpha: .5 }); await x.wait(.25); p.face(p.x + sin(yaw) * 5, p.z + cos(yaw) * 5); p.act('wave', 1.2); await x.wait(1.3);
  },
};
export const SECS = { fell: 5.6, dive: 5.5, swish: 5.1, downs: 4.4, quiet: 4.2, smashed: 3.5, heavy: 3.6, rich: 3.8, empty: 3.6 };

export default function reacts(home) {
  const list = (home?.reacts || []).filter((k) => ACT[k]).slice(0, 2); if (!list.length) return null; let props = [], used = new Set();
  const clean = (x, soft) => { x.unhook?.(); for (const o of props.splice(0)) o.removeFromParent(); if (used.size) x.folk.settle([...used], soft); used.clear(); };
  return {
    id: 'reacts', pri: 30, secs: list.reduce((a, k) => a + SECS[k], 0), items: [],
    async run(x) { const S = { add: (o, c) => { o.traverse?.((q) => { q.castShadow = true; }); let g = o; if (c) { g = new THREE.Group(); g.position.set(c[0], 0, c[1]); g.rotation.y = YAW; g.add(o); } props.push(g); x.scene.add(g); return o; }, has: (id) => used.has(id), use: (who) => { for (const p of who) used.add(p.id); return who; } }; for (const k of list) { S.tell = (p) => { if (p) x.talk?.say?.(p.id, ...[TOLD[k](home.snap?.[k] | 0)].flatMap((t) => [t, t]), 2)?.catch?.(() => {}); }; await ACT[k](x, S); if (k !== list.at(-1)) clean(x, true); } },
    settle(x) { clean(x, !x.skipped); if (list.includes('rich')) x.fx?.clear?.(); },
    calm(x) { x.folk.crowd(list[0] === 'quiet' ? 'tiptoe' : 'clap', { secs: 1.1 }); },
  };
}

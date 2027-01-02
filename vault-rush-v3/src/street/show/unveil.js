// 揭幕：布往下掉、竹竿散开、新样子压着弹起来、灯一盏盏亮、店主说一句、这一级自己的那一下。也管“把队列里的一条记到街上”。
// 默认导出 unveil(item) → 一段演出；unveilAll(items) 几处一起落布；lightUp(item) 第一单回来点亮面馆；advance(live, item, save) 记账
import { STAND as POST } from '../../data/tune/neighbours.js';
import { GAG } from '../../data/tune/gags.js';
import { chosen, snip } from './tricks.js';
import * as THREE from 'three';
import { clamp, easeOutCubic, makeRng } from '../../core/util.js';
import { L } from '../../i18n.js';
import { bigOf } from '../../game/kit.js';
import { TEXT } from '../../data/kit.js';
import { PLAZA, SHOPS, COUNTER } from '../../data/street.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { SHOP_AT, SHOTS, shopPoint } from '../../data/town.js';
import { STREET } from '../../data/tune/street.js';
import { cast } from '../../data/cast.js';
import { planOf } from '../town.js';
import { Kit, box, cyl, soft, deform } from '../../art/kit.js';
import { toyInst, toyMat, toyMat2 } from '../../art/materials.js';

const clone = (d) => ({ ...d, street: structuredClone(d.street), relics: { ...d.relics, home: { ...d.relics.home } }, story: { ...d.story, got: { ...d.story.got }, staff: [...d.story.staff] }, stat: { ...d.stat } });
/** 街上现在摆着的样子（live）往前推一条：item 是 street.show 里的，save 是真存档。同一条推两次没事 */
export function advance(live, item, save) {
  const s = live.street, { k, id } = item; if (k === 'opening') live.relics.home[SHOPS[id].relic] = save.relics.home[SHOPS[id].relic]; else if (k === 'shop') { s.shops[id] = Math.max(s.shops[id] || 0, item.to); s.build = s.build.filter((b) => !(b.k === 'shop' && b.id === id && b.to <= item.to)); } else if (k === 'plaza') { s.plaza[id] = { ...(save?.street.plaza[id] || { at: item.at, on: 0 }) }; s.build = s.build.filter((b) => !(b.k === 'plaza' && b.id === id)); }
  else if (k === 'relic') live.relics.home[id] = save?.relics.home[id] || 1; else if (k === 'box') live.stat.runs = save?.stat.runs || 1; else if (k === 'part') { live.story.got[id] = save?.story.got[id] || 1; const w = BIGJOBS[id].staff; if (!live.story.staff.includes(w)) live.story.staff.push(w); } else if (k === 'fake') live.story.seen = { ...live.story.seen, fakecat: save?.story.seen.fakecat || 1 }; else if (k === 'chapter') live.story.ch = item.ch; return live;
}
export { clone };

const keyOf = (town, plan, id) => { const s = SHOPS[id] ? plan.shops[id] : plan.plaza[id]; return s && (SHOPS[id] ? town._key(id, s) : [s.at, +s.wreck].join()); }; // 店的钥匙问 town 要，两边各拼各的会对不上
/** 街上摆着的和这份计划一样吗（一样就不用重搭） */
export const fits = (town, plan) => [...Object.keys(SHOPS), ...Object.keys(PLAZA)].every((id) => town.chunks.get(id)?.key === keyOf(town, plan, id)) && town.plan.tier === plan.tier && town.plinth.kind === plan.cat.kind && String(town.plinth.n) === String(plan.cat.parts) && town.plan.tower === plan.tower;
/** 把一处换成 live 现在该有的样子：备好的直接换上，没备好就当场搭 */
export function put(x, id) { const { town, live } = x, plan = planOf(live), key = keyOf(town, plan, id); if (town.pending.get(id)?.key === key) town.commit(id); if (town.chunks.get(id)?.key !== key) town.sync(plan); }
/** 先在后面搭好，遮住那一刻再换 */
export function prepare(x, item) { const n = advance(clone(x.live), item, x.save()), p = planOf(n), s = SHOPS[item.id] ? p.shops[item.id] : p.plaza[item.id]; return x.town.swap(item.id, SHOPS[item.id] ? s.lv : s.at, SHOPS[item.id] ? { step: s.step } : {}); }

// ---------------------------------------------------------------- 布和竹竿
const COLS = 12, ROWS = 10, STRIPE = ['#fff4dc', '#4f9fc0'], POLE = '#cda04e';
/** 一幅 12×10 格的布，挂在店面前，松开就往下掉。t 0 挂着 → 1 堆在地上 */
class Cloth {
  constructor(w, h, blue = false) {
    this.w = w; this.h = h; const p = [], c = [], b = [], idx = [], C = STRIPE.map((q) => new THREE.Color(q)), B = [new THREE.Color('#3f74b4'), new THREE.Color('#5b8cc6')]; for (let i = 0; i < COLS; i++) for (let j = 0; j <= ROWS; j++) for (let s = 0; s < 2; s++) { p.push((i + s) / COLS - .5, j / ROWS, 0); const q = (blue ? B : C)[i & 1]; c.push(q.r, q.g, q.b); b.push(.9, 0, 0); }
    for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) { const a = (i * (ROWS + 1) + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = (this.geo = new THREE.BufferGeometry()); this.uv = new Float32Array(p); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3)); g.setAttribute('pbr', new THREE.BufferAttribute(new Float32Array(b), 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, toyMat2); this.mesh.name = 'cloth'; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.set(0);
  }
  /** t 掉了多少；puff 鼓起来多少；up 挂上去多少（三级那次是现拉上去的） */
  set(t, puff = 0, up = 1) {
    const P = this.geo.attributes.position.array, U = this.uv, { w, h } = this; for (let i = 0; i < P.length; i += 3) {
      const u = U[i], v = U[i + 1], late = .28 * v + .1 * Math.sin(u * 9 + 1), k = clamp((t * 1.38 - late) / .9, 0, 1), f = k * k, fold = Math.sin(u * 34 + v * 3) * .07 + Math.sin(u * 13 + 2) * .08, y0 = h * (1 - (1 - v) * up) , y1 = .06 + v * .24 + Math.abs(Math.sin(u * 21 + v * 5)) * .12;
      P[i] = u * w * (1 + .06 * f) ; P[i + 1] = y0 + (y1 - y0) * f; P[i + 2] = fold * (.5 + f) + puff * Math.sin((u + .5) * 3.14) * Math.sin(v * 3.14) * .7 + f * (.25 + v * .9) + Math.sin(t * 9 + u * 7) * .1 * t * (1 - f);
    } this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); }
}
let pole = null, bundle = null;
const poleGeo = () => (pole ||= (() => { const k = new Kit({ ao: 0 }); k.add(cyl(.045, .05, 2.6, 6, 0), POLE, 'satin', { y: 1.3 }); return k.geometry(); })());
/** 摆设上盖着的那块蓝布（初稿）：一把扯起来飞走 */
const bundleGeo = () => (bundle ||= (() => { const k = new Kit({ ao: .1 }); k.add(deform(soft(1.5, 1, 1.4, .34, 3), (v) => { const q = 1 + .09 * Math.max(0, .5 - v.y) * Math.sin(Math.atan2(v.z, v.x) * 7); v.x *= q; v.z *= q; }), '#3f74b4', 'cloth', { y: .5 }); return k.geometry(); })());
const _o = new THREE.Object3D();
class Poles {
  constructor(n, w, z) { this.n = n; this.w = w; this.z = z; const r = makeRng(n * 7 + 3), g = poleGeo(), m = (this.mesh = new THREE.InstancedMesh(g, toyInst, n)); m.name = 'poles'; m.castShadow = true; m.frustumCulled = false; this.p = Array.from({ length: n }, (_, i) => { const s = i / (n - 1) - .5; return { x: s * w, y: r() * 2.4, side: s < 0 ? -1 : 1, v: 1.6 + r() * 2.2, zv: .5 + r() * 1.3, spin: 2 + r() * 3, late: r() * .14 }; }); this.set(0); }
  set(t) { this.p.forEach((q, i) => { const k = Math.max(0, t - q.late), a = Math.min(H, k * q.spin * (.5 + k * 1.6)), y = Math.max(.05, q.y * (1 - k * 2.4)), gone = clamp((t - .95) / .35, 0, 1); _o.position.set(q.x + q.side * q.v * Math.min(k, .8), y, this.z + q.zv * Math.min(k, .8)); _o.rotation.set(a * .25, 0, -q.side * a); _o.scale.setScalar(t <= 0 ? .0001 : Math.max(.0001, 1 - gone)); _o.updateMatrix(); this.mesh.setMatrixAt(i, _o.matrix); }); this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
const H = Math.PI / 2;

// ---------------------------------------------------------------- 每家每级自己的那一下
/** act 店主做什么动作；sfx 出什么声；move 哪个会动的零件从 [dx,dy,dz] 外面落回原位、转几圈；puff 冒热气；conf 彩纸从哪一边喷；say 这一级谁来说（默认店主） */
const TRICK = {
  noodle:  { 1: { act: 'cook', sfx: 'potgong', puff: 1 }, 2: { act: 'cheer', sfx: 'clothpull' }, 3: { act: 'cheer', sfx: 'potgong', move: { key: 'pot', from: [0, 2.4, 0] }, puff: 2 } },
  tea:     { 1: { act: 'tell', sfx: 'gavel' }, 2: { act: 'tell', sfx: 'polesfall' }, 3: { act: 'proud', sfx: 'squawk', move: { key: 'parrot', from: [2.6, 2.2, 2.4], arc: .8 }, say: 'squawk' } },
  grocer:  { 1: { act: 'yank', sfx: 'mallet', help: 'raccoon' }, 2: { act: 'proud', sfx: 'popup' }, 3: { act: 'ears', sfx: 'partycannon', move: { key: 'cannon', from: [0, 1.6, 0] }, conf: 1 } },
  barber:  { 1: { act: 'proud', sfx: 'chairclick', move: { key: 'barberpole', from: [0, 0, 0], turns: 3 } }, 2: { act: 'cheer', sfx: 'scissors' }, 3: { act: 'proud', sfx: 'chairclick', move: { key: 'chair', from: [0, 0, 3.4], turns: 3 } } },
  laundry: { 1: { act: 'clap', sfx: 'mallet', move: { key: 'drums', from: [0, 0, .5] } }, 2: { act: 'flap', sfx: 'clothpull' }, 3: { act: 'cheer', sfx: 'popup', move: { key: 'tank', from: [0, -.9, 0] } } },
  gallery: { 1: { act: 'show', sfx: 'lampon' }, 2: { act: 'show', sfx: 'paperflip' }, 3: { act: 'bow', sfx: 'popup' } },
  club:    { 1: { act: 'cheer', sfx: 'polesfall' }, 2: { act: 'shout', sfx: 'signbuzz' }, 3: { act: 'cheer', sfx: 'starup', move: { key: 'star', from: [0, -1.6, 0], turns: 1 } } },
  garage:  { 2: { act: 'cheer', sfx: 'signbuzz' }, 3: { act: 'proud', sfx: 'engineStart', move: { key: 'flywheel', from: [0, 0, 0], turns: 4 } } },
};
/** 把一个会动的零件暂时套进一个空组里挪（零件自己每帧还在转，互不打架）；back() 放回去 */
class Nudge {
  constructor(x, id, { key, from = [0, 0, 0], turns = 0, arc = 0 }) { const ch = x.town.chunks.get(id), m = ch && x.town.movers.find(ch, key); if (!m) return; this.m = m; this.home = m.parent; this.g = new THREE.Group(); this.at = m.isInstancedMesh ? new THREE.Vector3() : m.position.clone(); this.g.position.copy(this.at); this.home.add(this.g); this.in = new THREE.Group(); this.in.position.copy(this.at).negate(); this.g.add(this.in); this.in.add(m); Object.assign(this, { from, turns, arc }); this.set(0); }
  set(k) { if (!this.m) return; const u = 1 - easeOutCubic(k), [a, b, c] = this.from; this.g.position.set(this.at.x + a * u, this.at.y + b * u + Math.sin(k * Math.PI) * this.arc, this.at.z + c * u); this.g.rotation.y = this.turns * Math.PI * 2 * u; }
  back() { if (!this.m) return; if (this.m.parent === this.in) this.home.add(this.m); this.g.removeFromParent(); this.m = null; }
}
const shotOf = (id, k = 1.15) => { const s = SHOTS[id]; return { ...s, w: s.w * k, h: s.h * k }; };
export const plazaShot = (x, id, w = 7.4, h = 5.6) => { const p = x.town.spot(id); return { yaw: .42, pitch: .24, fov: 30, look: [p.x, 1.4, p.z], w, h }; };

/** 店主站到门口来（街上还没有他就从门里出来），手里拉着绳子。记住他该回哪个岗位 */
function call(x, id, hold = null) { const who = SHOP_AT[id].who, n = x.live, e = cast(n).find((q) => q.id === who) || null, p = x.folk.find(who) || x.folk.enter(who, { e, look: who }); if (!p) return null; if (e) p.assign(e); const [a, b] = shopPoint(id, SHOP_AT[id].w * .26, 1.75 + (p.spec.frame && POST.curtain[id] || 0)), [c, d] = shopPoint(id, SHOP_AT[id].w * .1, 0); x.folk.place(p, a, b, Math.atan2(c - a, d - b)); if (hold) x.folk.wield(who, hold); return p; }
/** 灯一盏盏亮、招牌闪两下才稳住 */
async function lamps(x, id, n = 4, each = .13) { for (let i = 1; i <= n; i++) { x.light?.setLit(id, i / n); x.audio?.play('lampon', { rate: .94 + i * .04, vol: .8 }); await x.wait(each); } x.audio?.play('signbuzz', { vol: .6 }); for (const [k, s] of [[.35, .07], [1.05, .09], [.5, .06], [1, .05]]) { x.light?.setLit(id, k); await x.wait(s); } }

/** 一处揭幕。店 3.5 秒，广场上的 1.8 秒 */
export default function unveil(item, { pri = 10 } = {}) {
  if (item.k === 'opening') return opening(item,pri);
  return SHOPS[item.id] ? shop(item, pri) : plaza(item, pri);
}
// 归位以后，卷帘推到门楣，街坊拉灯，递家伙。只挪整扇门，不改几何体。
function opening(item,pri) {
  const { id } = item, at = SHOP_AT[id], who = at.who, q = TRICK[id]?.[1] || TRICK[id]?.[2], name = TEXT[bigOf(id)].name;
  let root;
  return { id:'opening:' + id, pri, secs:STREET.unveilSec, items:[item],
    async run(x) {
      const ready = prepare(x,item).then(() => true); x.cam?.to(shotOf(id),.4); x.light?.setLit(id,0);
      if (id !== 'garage') {
        const k = new Kit({ ao:0 }), w = at.w * .86;
        for (let i = 0; i < 12; i++) k.add(box(w,.218,.08,0),i ? '#839194' : '#465858','satin',{ y:-2.52+i*.23 });
        const [a,b] = shopPoint(id,0,.55); root = new THREE.Mesh(k.geometry(),toyMat); root.position.set(a,2.78,b); root.rotation.y = at.at[2]; x.scene.add(root);
      }
      await x.on(ready,1); advance(x.live,item,x.save()); put(x,id); x.audio?.play('polesfall');
      if (root) await x.tween(.52,(v) => { root.scale.y = 1 - easeOutCubic(v) * .98; });
      const p = call(x,id); x.folk.near([who]); p?.face(...shopPoint(id,0,5)); p?.act(q?.act || 'wave',1.5); x.audio?.play(q?.sfx || 'popup'); await lamps(x,id);
      x.ui?.caption?.(COUNTER[id].line + L(' '+name+'，先拿去用一晚！',' Take the '+name+' for a night!')); x.ui?.fly?.({ loan:id },new THREE.Vector3(at.door[0],1.6,at.door[1])); await x.wait(2);
    },
    settle(x) { if (root) { root.removeFromParent(); root.geometry.dispose(); root = null; } advance(x.live,item,x.save()); put(x,id); x.light?.setLit(id,null); x.ui?.caption?.(''); if (!x.folk.find(who)) call(x,id); x.folk.settle([who],!x.skipped); },
  };
}
function shop(item, pri) {
  const { id, to } = item, at = SHOP_AT[id], who = at.who; let S = {};
  return {
    id: 'unveil:' + id, pri, secs: STREET.unveilSec, items: [item],
    async run(x) {
      const ready = prepare(x, item).then(() => true), site = item.from < 2 || to < 3, w = at.w * (item.from ? .56 : 1.02), h = Math.min(at.h - .4, 6.8); x.cam?.to(shotOf(id), .5); // 三级没有脚手架：现拉一块布上去再掉
      const root = (S.root = new THREE.Group()), [rx, rz] = shopPoint(id, item.from && site ? at.w * .24 : 0, 0); root.position.set(rx, 0, rz); root.rotation.y = at.at[2]; const cloth = (S.cloth = new Cloth(w, h)); cloth.mesh.position.z = 1.28; if (!site) cloth.set(0, 0, .001); root.add(cloth.mesh); x.scene.add(root);
      const p = call(x, id, 'rope'), ribbon = p && chosen(x,'snip'); p?.act('rope'); x.folk.near([who]); if (!site) await x.tween(.4, (k) => cloth.set(0, 0, Math.max(.001, k))); await x.at(.5); x.audio?.play('drumroll', { vol: x.live.street.snap?.busted ? .4 : 1 }); await x.tween(.4, (k) => cloth.set(0, Math.sin(k * 3.14 * 1.5) * .8 + k * .3));
      if (!(await x.on(ready, .02))) { for (let i = 0; i < 6 && !x.town.pending.has(id); i++) await x.tween(.25, (k) => cloth.set(0, .4 + Math.sin(k * 6.28) * .5)); } // 新样子还没搭好：再抖几下布
      p?.act('yank', .5); x.audio?.play('clothpull'); x.audio?.play('polesfall', { delay: .12 }); advance(x.live, item, x.save()); x.light?.setLit(id, 0); put(x, id); const ch = x.town.chunks.get(id); x.town.pop(ch, .45); const poles = (S.poles = new Poles(site ? 11 : 4, w, 1.1)); root.add(poles.mesh); x.audio?.play('popup', { delay: .1 });
      for (const s of [-.35, 0, .35]) { const [a, b] = shopPoint(id, at.w * s, 1.5); x.fx?.emit('dust', { x: a, y: .3, z: b }, 7, { speed: 2.4, up: 1.2, size: .7 }); } const [cx, cz] = shopPoint(id, 0, 1.2); x.fx?.emit('confetti', { x: cx, y: at.h * .8, z: cz }, 60, { speed: 4, up: 3.4, spread: 2 }); x.folk.wield(who); S.t0 = x.t;
      const T = x.t; x.tween(1.35, (k) => poles.set(k * 1.35), null); x.tween(.45, (k) => cloth.set(k), null).then(() => x.tween(.6, (k) => { cloth.mesh.scale.set(1, 1 - k * .96, 1 - k * .4); cloth.mesh.visible = k < 1; })).catch(() => {}); if (ribbon) x.at(T + GAG.street.scissors).then(() => { if (!x.cut()) snip(x,root,id,p); }, () => {});
      await x.at(T + .3); await lamps(x, id);
      const q = ribbon ? {} : TRICK[id]?.[to] || {}; await x.at(T + .9); x.audio?.play(q.sfx || 'popup'); if (!ribbon) p?.act(q.act || 'cheer', 1.3); if (q.move) { S.nudge = new Nudge(x, id, q.move); x.tween(.8, (k) => S.nudge.set(k), null).then(() => S.nudge.back(), () => {}); } if (q.help) { const r = x.folk.find(q.help); if (r) { x.folk.place(r, ...shopPoint(id, -at.w * .1, 1.2), at.at[2] + Math.PI); r.act('kick', .7); } }
      if (q.puff) x.fx?.emit('smoke', { x: shopPoint(id, .5, .8)[0], y: 1.8, z: shopPoint(id, .5, .8)[1] }, 10 * q.puff, { speed: .8, up: 2.2, color: '#fff6ea', size: .8 }); if (q.conf) x.fx?.emit('confetti', { x: cx, y: at.h, z: cz }, 90, { speed: 3, up: 8, spread: .4 });
      if (!ribbon) { if (q.say && x.folk.find('parrot')) x.talk?.line(q.say, null, 1.4); else x.talk?.line('lv' + to, who, 1.6); } x.folk.crowd('clap', { where: [cx, cz], radius: 9, secs: 1.5, but: [who, 'raccoon'] }); x.audio?.play('clap', { vol: .7 });
      await x.at(T + (ribbon ? GAG.street.scissors + GAG.secs.snip : 1.9)); x.ui?.fly?.({ shop: id, lv: to }, new THREE.Vector3(cx, 1.6, cz)); await x.at(T + 2.55);
    },
    settle(x) { x.unhook?.(); S.nudge?.back(); S.cloth?.dispose(); S.poles?.dispose(); S.root?.removeFromParent(); S = {}; advance(x.live, item, x.save()); put(x, id); const c = x.town.chunks.get(id); c?.group.scale.setScalar(1); x.light?.setLit(id, null); if (!x.folk.find(who)) call(x, id); const e = cast(x.live).find((q) => q.id === who), p = x.folk.find(who); if (e && p) p.assign(e); x.folk.settle([who, 'raccoon'], !x.skipped); },
    calm(x) { x.talk?.line('lv' + to, who, 1.2); x.audio?.play('popup'); },
  };
}
/** 广场上的一样：布一掀、弹一下 */
function plaza(item, pri) {
  const { id } = item; let S = {};
  return {
    id: 'unveil:' + id, pri, secs: 1.8, items: [item],
    async run(x) {
      const ready = prepare(x, item).then(() => true); x.cam?.to(plazaShot(x, id), .45); await x.at(.45); x.audio?.play('drumroll', { vol: .5, rate: 1.2 }); for (let i = 0; i < 6 && !x.town.pending.has(id); i++) await x.on(ready, .25); await x.at(.7); const p = { ...x.town.spot(id) };
      const m = (S.m = new THREE.Mesh(bundleGeo(), toyMat)); m.castShadow = true; m.position.set(p.x, 0, p.z); x.scene.add(m); x.audio?.play('clothpull'); advance(x.live, item, x.save()); put(x, id); const ch = x.town.chunks.get(id); x.town.pop(ch, .4); x.audio?.play('popup', { delay: .08 }); x.fx?.emit('dust', { x: p.x, y: .2, z: p.z }, 12, { speed: 2.2, up: 1, size: .6 }); x.fx?.emit('confetti', { x: p.x, y: 1.8, z: p.z }, 30, { speed: 3, up: 3 });
      x.tween(.5, (k) => { m.position.set(p.x - k * 1.9, k * 2.6 - k * k * .6, p.z - k * .8); m.rotation.set(-k * 1.2, k * 2, k * .9); m.scale.setScalar(Math.max(.001, 1 - k)); }, null).catch(() => {}); x.folk.crowd('clap', { where: [p.x, p.z], radius: 7, secs: 1.2 }); x.light?.setLit(id, .2); await x.wait(.35); x.light?.setLit(id, 1); x.audio?.play('lampon', { vol: .7 }); await x.at(1.8);
    },
    settle(x) { S.m?.removeFromParent(); S = {}; advance(x.live, item, x.save()); put(x, id); const c = x.town.chunks.get(id); c?.group.scale.setScalar(1); x.light?.setLit(id, null); },
    calm(x) { x.audio?.play('popup'); },
  };
}
/** 剩下的几处合成一个大景：全街一起落布 */
export function unveilAll(items, { pri = 12 } = {}) {
  let S = [];
  return {
    id: 'unveil:all', pri, secs: STREET.unveilSec, items,
    async run(x) {
      x.cam?.to('over', .6); const built = (async () => { for (const it of items) if (!x.cut()) await prepare(x, it); return true; })(); await x.at(.7); x.audio?.play('drumroll'); await x.on(built, 2.4); x.audio?.play('clothpull'); x.audio?.play('polesfall', { delay: .1 });
      for (const [i, it] of items.entries()) {
        const p = x.town.spot(it.id), m = new THREE.Mesh(bundleGeo(), toyMat), s = SHOPS[it.id] ? 2.6 : 1; S.push(m); m.castShadow = true; m.position.set(p.x, 0, p.z); x.scene.add(m); advance(x.live, it, x.save()); put(x, it.id); x.town.pop(x.town.chunks.get(it.id), .5); x.light?.setLit(it.id, 1); x.fx?.emit('confetti', { x: p.x, y: 3.4, z: p.z }, 40, { speed: 4, up: 3.4, spread: 1.4 }); x.fx?.emit('dust', { x: p.x, y: .3, z: p.z }, 10, { speed: 2.4, up: 1.2, size: .8 }); x.audio?.play('popup', { rate: 1 + i * .06 });
        x.tween(.6, (k) => { m.position.set(p.x, k * 4.4, p.z + k); m.rotation.set(k * 1.4, k * 2, 0); m.scale.setScalar(Math.max(.001, s * (1 - k))); }, null).catch(() => {}); x.ui?.caption?.(L(`${(SHOPS[it.id] || PLAZA[it.id]).name}修好了！`, `${(SHOPS[it.id] || PLAZA[it.id]).name} is fixed!`)); await x.wait(Math.max(.45, .8 - items.length * .05)); // 一家一家来，报一声是谁
      }
      x.folk.crowd('cheer', { secs: 1.6 }); x.audio?.play('clap'); await x.wait(.7); x.ui?.caption?.(null); /* 新店先看清楚，好处那几块牌子再出来 */ for (const it of items) x.ui?.fly?.({ shop: it.id, lv: it.to }, new THREE.Vector3(x.town.spot(it.id).x, 1.6, x.town.spot(it.id).z)); await x.wait(1.5);
    },
    settle(x) { x.ui?.caption?.(null); for (const m of S) m.removeFromParent(); S = []; for (const it of items) { advance(x.live, it, x.save()); put(x, it.id); x.town.chunks.get(it.id)?.group.scale.setScalar(1); x.light?.setLit(it.id, null); } },
  };
}
/**
 * 第一单回来：黑着的面馆门缝里一点火光，玩家亲手把三盏灯点上，王婶掀帘子出来。
 * 界面给一个大按钮：env.ui.lamp(价钱够不够) → 点了才兑现的 Promise；不给就自己亮
 */
export function lightUp(item, { pri = 10 } = {}) {
  const id = item.id;
  return {
    id: 'lightup', pri, secs: 3.5, items: [item], live: true,
    async run(x) {
      const ready = prepare(x, item); x.cam?.to(shotOf(id, 1), .6); const [a, b] = shopPoint(id, .3, .9); x.fx?.emit('spark', { x: a, y: .4, z: b }, 6, { speed: .6, up: .8 }); await x.wait(.6); if (x.ui?.lamp) { let hit = false; const ask = Promise.resolve(x.ui.lamp({ owe: x.live.street.owe || x.save().street.owe || 0 })).then(() => { hit = true; }); while (!hit) { await x.on(ask, .9); if (!hit) x.fx?.emit('spark', { x: a, y: .4, z: b }, 2, { speed: .4, up: .7 }); } }
      await x.on(ready, 3); advance(x.live, item, x.save()); x.light?.setLit(id, .02); put(x, id); x.town.pop(x.town.chunks.get(id), .4); x.audio?.play('popup', { vol: .7 }); x.audio?.play('clothpull', { vol: .6 }); await x.wait(.3); const p = call(x, id); p?.act('cook'); x.folk.near(['wang', 'bean']);
      for (let i = 1; i <= 3; i++) { const [c, d] = shopPoint(id, (i - 2) * 1.5, .9); x.light?.setLit(id, i / 3); x.audio?.play('lampon', { rate: .9 + i * .08 }); x.fx?.emit('spark', { x: c, y: 3, z: d }, 8, { speed: 1.2, up: 1 }); await x.wait(.36); }
      x.audio?.play('potgong', { vol: .8 }); for (let i = 0; i < 2; i++) x.fx?.emit('smoke', { x: a, y: 1.7, z: b }, 9, { speed: .7, up: 2, color: '#fff6ea', size: .8 }); p?.act('cheer', 1.2); x.talk?.line('lv1', SHOP_AT[id].who, 1.6); x.ui?.fly?.({ shop: id, lv: 1 }, new THREE.Vector3(a, 1.6, b)); await x.wait(1); if (x.save().street.owe > 0) { x.talk?.line('owe', null, 1.4); await x.wait(1.2); }
    },
    settle(x) { x.ui?.lampDone?.(); advance(x.live, item, x.save()); put(x, id); x.town.chunks.get(id)?.group.scale.setScalar(1); x.light?.setLit(id, null); const w = SHOP_AT[id].who, e = cast(x.live).find((q) => q.id === w); if (!x.folk.find(w)) x.folk.enter(w, { e, look: w }); if (e) x.folk.find(w)?.assign(e); x.folk.settle([w], !x.skipped); },
  };
}

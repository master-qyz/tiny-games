// 老街总装：照着“计划”把地面、八家店、摆设、猫座、街口、远楼、大厦、车一块块搭起来；换哪一块就只换哪一块，着色器一个都不新编。
// 店和摆设的样子在 street/shops/<店 id>.js、street/decor/<摆设 id>.js，各默认导出一份，放进来就登记。
// 店：{ id, build(c, lv, { wreck, step, visit }), glow(lv), movers(lv, { visit }), look(lv, visit)? 同一级里跟着回街次数变的样子 }，局部坐标：店面在 z = 0 朝 +Z
// 摆设：{ id, build(c, at, { skip }), glow(at), movers(at), h 多高, ry [每个位置的朝向], world 用世界坐标, air 不占地, picks(at) → [[x, z, 半径, 底, 顶]], spot(at)? 挂在半空的，人该看着地上哪一点, follow(box)? 会走的摆设，自己挪点得到的那只盒子 }，原点在它第一个圆的圆心
import * as THREE from 'three';
import { cityMat } from '../art/buildings.js';
import { catMat } from '../art/goldcat.js';
import { VAN_FIT } from '../data/tune/van.js';
import { createVan } from '../art/van.js';
import { kitProp } from '../hub/kitShow.js';
import { bigOf } from '../game/kit.js';
import { toyTier } from '../art/toyShader.js';
import { toyInst, toyMat, toyMat2, toySkin } from '../art/materials.js';
import { disposeTree } from '../core/engine.js';
import { easeOutBack } from '../core/util.js';
import { PART_IDS, PLAZA, SHOPS, SHOP_IDS } from '../data/street.js';
import { FIXED, GATE, IN_WAY, HOME_PATH, SHOP_AT, SPOTS, TOWER, discs, shopPoint } from '../data/town.js';
import { vanLevels } from '../data/stages.js';
import { cat, litLevel, repairLevel } from '../game/progress.js';
import { Atlas } from './atlas.js';
import { backdrop } from './backdrop.js';
import { Chunk, Grp, Shade, recompile, streetLook, syncMats } from './chunk.js';
import { groundChunk } from './ground.js';
import { L, WOOD, box, crate, lines, shrouded } from './kit.js';
import { Movers } from './movers.js';
import { Row } from './row.js';
import { Plinth } from './plinth.js';
import { cornerChunk, cornerState } from './signpost.js';
import { tower } from './tower.js';

let S = {}, D = {}; try { S = import.meta.glob('./shops/*.js', { eager: true }); D = import.meta.glob('./decor/*.js', { eager: true }); } catch { /* node 里没有 glob */ }
const byId = (F) => { const t = {}; for (const p in F) if (F[p].default) t[p.match(/([^/]+)\.js$/)[1]] = F[p].default; return t; };
export const SHOP_ART = byId(S), DECOR_ART = byId(D);
/** 远楼亮几成窗：按档位，每回一次街再多亮一扇 */
const WINDOWS = [0, .04, .16, .32, .6, .85], NAP = () => new Promise((ok) => setTimeout(ok, 0));

/** 存档 → 街现在该是什么样。演出只要改这份计划的副本，不碰存档 */
export function planOf(d) {
  const { street: st, story, relics } = d, c = cat(d), home = relics.home, site = (k, id) => st.build.find((b) => b.k === k && b.id === id), shops = {}, plaza = {};
  for (const id of SHOP_IDS) { const lv = litLevel(d,id); shops[id] = { lv, wreck: !!site('shop', id), step: st.shops[id] < repairLevel(id) && !!st.returned?.[id] && !!home[SHOPS[id].relic] }; }
  for (const id in st.plaza) if (PLAZA[id] && !FIXED[id]?.later) plaza[id] = { at: st.plaza[id].at || 0, wreck: false }; for (const b of st.build) if (b.k === 'plaza' && !plaza[b.id]) plaza[b.id] = { at: b.at || 0, wreck: true };
  return { tier: st.tier, ch: story.ch, visit: st.visit, home, shops, plaza, cat: { kind: c.home ? 'gold' : c.box ? 'box' : 'none', parts: c.parts, fake: !!(story.seen.fakecat || story.got.whisker) && !c.home }, tower: Math.min(story.ended ? 6 : 5, PART_IDS.filter((id) => story.got[id]).length), /* 最后一个字留到回家那晚庙会上再灭 */ war: Object.keys(story.got).length > 0, lamps: !!story.ended, card: d.special.card, lit: Object.keys(d.lamps || {}), news: st.news?.at(-1) || null, van: { levels: vanLevels({ d }), name: d.kit.sets[d.kit.cur]?.name || '' } };
}
/** 世界坐标 → 某家店的局部坐标 */
const inShop = (id, x, z) => { const [a, b, r] = SHOP_AT[id].at, c = Math.cos(r), s = Math.sin(r), X = x - a, Z = z - b; return [X * c - Z * s, X * s + Z * c]; };
const seed = (id) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 997;
/** 摆设的工地：地上一圈绳桩、中间盖着蓝布、一块牌子 */
function plotGeo(c, r) {
  shrouded(c, 0, 0, .3, [Math.min(1.5, r * 1.1), .9, Math.min(1.2, r * .9)]); crate(c, r * .62, 0, -r * .2, .42, .4); for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) c.add(box(.07, .62, .07, 0), WOOD, 'satin', { x: x * r * .72, y: .31, z: z * r * .72, cast: false }); for (const [x, z, a] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) c.add(box(a ? .03 : r * 1.44, .05, a ? r * 1.44 : .03, 0), '#ffc83a', 'cloth', { x: x * r * .72, y: .52, z: z * r * .72, ao: 0, cast: false });
  c.add(box(.05, .9, .05, 0), WOOD, 'satin', { y: .45, z: r * .74, cast: false }); c.face('plot', .7, .4, (g, w, h) => { g.fillStyle = '#ffc83a'; g.fillRect(0, 0, w, h); lines(g, [L('明晚就好', 'READY SOON')], w / 2, h / 2 + .01, w - .08, .15, '#5a1f18'); }, { y: 1.0, z: r * .74 + .03 }, 0, 1.6);
}

export class Town {
  /** light 是 StreetLight；onBell 猫铃铛响一下时叫 */
  constructor({ engine, scene, light = null, onBell = null }) {
    Object.assign(this, { engine, scene, light }); this.root = new THREE.Group(); this.root.name = 'street'; scene.add(this.root); this.atlas = new Atlas(engine.renderer); syncMats(this.atlas.tex); streetLook(engine.tier); this.shade = new Shade(); this.movers = new Movers(); this.movers.cast = engine.tier > 0; this.root.add(this.shade.mesh);
    this.row = new Row(this); scene.userData.streetView = (camera) => { this.row.view(camera); if (light?.now && this.engine.tier && this.shade.tris) this.shade.sun(light.now.v, light.fade || this.root.scale.y !== 1); };
    // 投影替身只给太阳画，别在主镜头里再走一遍顶点。
    if (light?.sun) { light.sun.light.shadow.camera.layers.enable(1); this.shade.mesh.layers.set(1); }
    this.chunks = new Map(); this.pending = new Map(); this.plan = null; this.t = 0; this.pops = []; this.lite = !engine.tier; this.onBell = onBell; this.away = []; this.extra = null;
    // 每种着色器（连影子的）进场时就得有一个用着，免得第一次出现的那一帧编译：几粒看不见的零件——一批的、带骨头的、单个的，画两帧就藏起来。
    // 顺序有讲究：three 画影子只有一份材质，“带不带骨头”变了才会重挑着色器，所以有贴图的、没贴图的、双面的要拿带骨头的隔开，每一种才都编得到
    const geo = new THREE.BoxGeometry(.01, .01, .01), n = geo.attributes.position.count, fill = (k, v, m, T = Float32Array) => geo.setAttribute(k, new THREE.BufferAttribute(new T(n * m).fill(v), m)); fill('color', 1, 3); fill('pbr', .5, 3); fill('skinIndex', 0, 4, Uint16Array); fill('skinWeight', .25, 4); this.seeds = new THREE.Group(); this.seen = 0;
    const many = new THREE.InstancedMesh(geo, toyInst, 1), bony = [toySkin, catMat(), toySkin].map((m) => { const q = new THREE.SkinnedMesh(geo, m), b = new THREE.Bone(); q.add(b); q.bind(new THREE.Skeleton([b])); return q; }); many.setMatrixAt(0, new THREE.Matrix4()); for (const q of [many, bony[0], new THREE.Mesh(geo, cityMat()), bony[1], new THREE.Mesh(geo, toyMat2), bony[2], new THREE.Mesh(geo, toyMat)]) { q.castShadow = true; q.frustumCulled = false; this.seeds.add(q); } this.seeds.children.at(-1).onAfterRender = () => { if (++this.seen > 1) this.seeds.visible = false; }; this.seeds.position.set(3, -1, 0); this.root.add(this.seeds);
  }

  // ---------- 搭 ----------
  _grp(id, o) { return new Grp(this.atlas, { seed: seed(id), lite: this.lite, ...o }); }
  _shop(id, { lv = 0, wreck = false, step = false }) {
    const a = SHOP_AT[id], A = SHOP_ART[id], c = this._grp(id, { lv, wreck }), visit = this.plan?.visit || 0; A.build(c, lv, { wreck, step, visit });
    const ch = new Chunk(id, c, { at: a.at, glow: A.glow?.(lv), movers: A.movers?.(lv, { visit }), door: a.door, size: [a.w, a.h, a.deep], lv }); if (step) { const m = kitProp(bigOf(id)), [x,z] = inShop(id,a.step[0],a.step[1]); if (m) { m.position.set(x,0,z); m.rotation.y = a.step[2] - a.at[2]; ch.group.add(m); } } ch.key = this._key(id, { lv, wreck, step }); return ch;
  }
  /** 一家店现在该是什么样，写成一串：级、是不是工地、门口有没有搁着老物件、同一级里会变的 */
  _key(id, { lv, wreck, step }) { return [lv, +!!wreck, +!!step, SHOP_ART[id].look?.(lv, this.plan?.visit || 0) || ''].join(); }
  _plaza(id, { at = 0, wreck = false, skip = null }, tag = id) {
    const A = DECOR_ART[id], P = SPOTS[id], F = FIXED[id]; if (P && !P[at]) at = 0; const D0 = discs(id, at), own = A && !wreck, o = own && A.world ? [0, 0, 0] : F ? F.at : D0[0] ? [D0[0][0], D0[0][1], own ? A.ry?.[at] || 0 : 0] : [0, 0, 0], c = this._grp(id, { lv: 3, wreck });
    if (own) A.build(c, at, { skip }); else for (const [x, z, r] of D0) c.at({ x: x - o[0], z: z - o[1] }, () => (wreck ? plotGeo(c, r) : shrouded(c, 0, 0, .2, [r, r * .9, r]))); // 还没有模型的先盖着蓝布
    const ch = new Chunk(tag, c, { at: o, glow: own ? A.glow?.(at) : [], movers: own ? A.movers?.(at) : [], kind: 'plaza', lv: 1 }), h = A?.h || 1.6; ch.plaza = id; ch.at = at; ch.flat = !!(A?.world && own); ch.key = [at, +wreck].join();
    ch.picks = (own && A.picks ? A.picks(at) : D0.map(([x, z, r]) => [x, z, r, 0, h])).map(([x, z, r, a, b]) => ({ type: 'plaza', id, box: new THREE.Box3(new THREE.Vector3(x - r, a, z - r), new THREE.Vector3(x + r, b, z + r)) })); if (own && ch.picks[0]) A.follow?.(ch.picks[0].box); return ch; // follow：会走的摆设自己挪那只盒子
  }
  /** 一步搭一块，每步让出一帧：for (const k of town.build(plan)) … ；搭完街就能画了 */
  *build(plan) {
    this.plan = plan; this._in(groundChunk(this.atlas, plan.tier)); yield 'ground'; for (const id of SHOP_IDS) { this._in(this._shop(id, plan.shops[id])); yield id; } for (const id in plan.plaza) { this._in(this._plaza(id, plan.plaza[id])); yield id; }
    const P = (this.plinth = new Plinth({ atlas: this.atlas, root: this.root, onBell: this.onBell })); P.setCat(plan.cat.kind, plan.cat.parts); P.fake(plan.cat.fake); yield 'plinth'; this._in(cornerChunk(this.atlas, cornerState(plan))); yield 'corner';
    this.far = backdrop(plan.tier); this.root.add(this.far.mesh); this._windows(plan.tier); yield 'backdrop'; this.tower = tower(); this.tower.set(plan.tower, true); this.tower.droop(+plan.lamps); this.root.add(this.tower.root); yield 'tower'; this._van(plan.van); yield 'van'; this.atlas.flush(); this._relight(); this._shade(); yield 'finish';
  }
  /** 一口气搭完（工具用） */
  async load(plan) { for (const k of this.build(plan)) { void k; await NAP(); } return this; }
  _van({ levels, name }) { const { hi, lod } = toyTier; toyTier.hi = false; toyTier.lod = this.engine.tier > 0 ? .74 : .55; try { this.van ||= createVan({ simpleShadow: true }); this.van.setLevel(0, levels); this.van.setLabel?.(name); this.van.body.parent.position.y = VAN_FIT.apron; } finally { toyTier.hi = hi; toyTier.lod = lod; } const [x, z, r] = FIXED.van.at; this.van.root.position.set(x, 0, z); this.van.root.rotation.y = r; this.root.add(this.van.root); }
  _windows(tier) { this.far.lit(Math.min(this.far.windows, Math.round(this.far.windows * WINDOWS[tier]) + (this.plan?.visit || 0))); }

  // ---------- 换 ----------
  _in(ch) { this.row.dirty = true; const was = this.chunks.get(ch.id); if (was) this._out(was); this.chunks.set(ch.id, ch); this.root.add(ch.group); if (ch.movers.length) this.movers.add(ch); return ch; }
  _out(ch) { this.row.dirty = true; this.movers.remove(ch); ch.dispose(); if (this.chunks.get(ch.id) === ch) this.chunks.delete(ch.id); }
  get lit() { return [...this.chunks.values(), ...(this.plinth?.chunks || [])].filter((c) => c.group.visible); }
  _relight() { this.light?.setChunks([...this.lit, this.backLight ||= { id: 'backdrop', kind: 'back', always: .35, lv: 0, glow: [], mats: this.far.mats, group: this.root }]); }
  _shade() { this.shade.build(this.lit); if (this.row.dirty) this.row.build(); if (this.light?.sun) this.light.sun.light.shadow.needsUpdate = true; }
  /** 影子和光晕按现在看得见的重排一遍（自己藏了、挪了某一块以后叫） */
  refresh() { this.atlas.flush(); this._relight(); this._shade(); }
  /**
   * 换一块，先搭好藏着：店给第几级，摆设给第几个位置。o：{ wreck, step }。遮住那一刻叫 commit(id) 才换上；没叫 commit 之前街上一点不变
   */
  async swap(id, n = 0, o = {}) { await NAP(); this.drop(id); const ch = SHOPS[id] ? this._shop(id, { lv: n, wreck: false, step: false, ...o }) : this._plaza(id, { at: n, ...o }); this.atlas.flush(); this.pending.set(id, ch); return ch; }
  /** 换上。pop 几秒压弹起来（0 = 直接在那儿） */
  commit(id, { pop = 0 } = {}) { const ch = this.pending.get(id); if (!ch) return this.chunks.get(id) || null; this.pending.delete(id); this._in(ch); if (this.plan) SHOPS[id] ? (this.plan.shops[id] = { ...this.plan.shops[id], lv: ch.lv, wreck: ch.key.split(',')[1] === '1' }) : (this.plan.plaza[id] = { at: ch.at, wreck: ch.key.split(',')[1] === '1' }); this.refresh(); if (pop) this.pop(ch, pop); return ch; }
  /** 搭好又不要了 */
  drop(id) { this.pending.get(id)?.dispose(); this.pending.delete(id); }
  /** 从地面弹起来。演完兑现 */
  pop(ch, secs = .5) { return new Promise((ok) => { ch.flat ? ch.group.scale.set(1, .02, 1) : ch.pop(.02); this.pops.push({ ch, t: 0, secs, ok }); }); }
  /** 拿掉一样摆设 */
  remove(id) { const ch = this.chunks.get(id); if (ch) { this._out(ch); if (this.plan) delete this.plan.plaza[id]; this.refresh(); } }
  /** 选位置时先摆出来看：原来那件先藏着。换一个位置再叫一次就行 */
  preview(id, at) { this.unpreview(true); const ch = this._plaza(id, { at }, 'preview'); const was = this.chunks.get(id); if (was) was.group.visible = false; this._in(ch); this.refresh(); ch.flat ? 0 : this.pop(ch, .3); return ch; }
  unpreview(quiet = false) { const ch = this.chunks.get('preview'); if (!ch) return; this._out(ch); const was = this.chunks.get(ch.plaza); if (was) was.group.visible = true; if (!quiet) this.refresh(); }
  /** 照新的计划把不一样的块都换掉（读档、演出跳过以后收尾）。返回换了几块 */
  sync(plan) {
    let n = 0; const put = (ch) => { this._in(ch); n++; }, was = this.plan; this.plan = plan; this.unpreview(true); for (const id of [...this.pending.keys()]) this.drop(id);
    for (const id of SHOP_IDS) { const s = plan.shops[id]; if (this.chunks.get(id)?.key !== this._key(id, s)) put(this._shop(id, s)); }
    for (const id in PLAZA) { const p = plan.plaza[id], c = this.chunks.get(id); if (!p) { if (c) { this._out(c); n++; } } else if (c?.key !== [p.at, +p.wreck].join()) put(this._plaza(id, p)); }
    if (was && was.tier !== plan.tier) put(groundChunk(this.atlas, plan.tier)); n += this._corner(plan); const P = this.plinth; P.setCat(plan.cat.kind, plan.cat.parts); P.fake(plan.cat.fake); this.tower.set(plan.tower, true); this.tower.droop(+plan.lamps); this._windows(plan.tier); this._van(plan.van); this.refresh(); return n;
  }
  _corner(plan) { const st = cornerState(plan), k = JSON.stringify({ ...st, paper: 0 }); if (this.chunks.get('corner')?.key === k) return 0; this._in(cornerChunk(this.atlas, st)); return 1; }
  /** 街口那一块照计划重看一遍（老物件到家、多了小纸条） */
  corner(patch = {}) { Object.assign(this.plan, patch); if (this._corner(this.plan)) this.refresh(); }
  /** 布告栏头版换一张：draw(g, 宽, 高) 用米画，传图就把图画满 */
  paper(src) { const draw = typeof src === 'function' ? src : (g, w, h) => g.drawImage(src, 0, 0, w, h); if (this.plan) this.plan.paper = draw; this.atlas.redraw('front', draw); }
  /** 整条街换到第 n 档：灯光 secs 秒渐变，地面和街口先搭好，走到一半换上 */
  setTier(n, secs = 2.5) {
    if (n === this.plan.tier) return Promise.resolve(); const g = groundChunk(this.atlas, n); this.plan.tier = n; const st = cornerState(this.plan), key = JSON.stringify({ ...st, paper: 0 }), c = this.chunks.get('corner').key === key ? null : cornerChunk(this.atlas, st); this.atlas.flush();
    const half = () => { this._in(g); if (c) this._in(c); this._windows(n); this.refresh(); }; if (this.light) return this.light.setTier(n, secs, half); half(); return Promise.resolve();
  }

  // ---------- 找地方 ----------
  /** 开车回家前挪开挡路的，演完放回 */
  clearWay(on = true) {
    if (!on) { for (const [id, p] of this.away.splice(0)) this._in(this._plaza(id, p)); this.refresh(); return; } if (this.away.length) return;
    for (const [id, at, j] of IN_WAY) { const p = this.plan.plaza[id], c = this.chunks.get(id); if (!p || !c || (at !== undefined && p.at !== at)) continue; this.away.push([id, p]); if (j === undefined) this._out(c); else this._in(this._plaza(id, { ...p, skip: j })); } this.refresh();
  }
  /** 一处地方站哪、朝哪：{ x, z, yaw } */
  spot(id) { const air = DECOR_ART[id]?.spot, p = air && this.plan ? [...air(this.plan.plaza[id]?.at || 0), 0] : { cat: FIXED.cat.at, van: FIXED.van.at, gate: GATE, tower: TOWER.at, board: FIXED.board.at, sign: FIXED.sign.at }[id] || (SHOP_AT[id] ? [...SHOP_AT[id].door, SHOP_AT[id].at[2]] : FIXED[id]?.at || [...(discs(id, this.plan?.plaza[id]?.at)[0] || [2.6, 3.4]).slice(0, 2), 0]); return { x: p[0], z: p[1], yaw: p[2] || 0 }; }
  path() { return HOME_PATH; }
  /** 牌子、焦点框钉在哪（世界坐标）：店在招牌下沿正前方，摆设在头顶 */
  anchor(id, out = new THREE.Vector3()) {
    if (SHOP_AT[id]) { const [x, z] = shopPoint(id, 0, .9); return out.set(x, 3.1, z); } if (id === 'cat') return this.plinth.head(out); if (id === 'van') return out.set(FIXED.van.at[0], 2.7, FIXED.van.at[1]); if (id === 'board' || id === 'sign') return out.set(FIXED[id].at[0], 3.0, FIXED[id].at[1]); if (id === 'gate') return out.set(GATE[0], 5.2, GATE[1]); if (id === 'tower') return out.set(TOWER.at[0], TOWER.y, TOWER.at[1]);
    const b = this.chunks.get(id)?.picks?.[0]?.box; return b ? out.set((b.min.x + b.max.x) / 2, b.max.y + .2, (b.min.z + b.max.z) / 2) : out.set(...(({ x, z }) => [x, 2, z])(this.spot(id)));
  }
  /** 点到了什么。ray 是 THREE.Raycaster；extra(ray) 先问人（返回 { type:'folk', id, d }）。没点着是 null */
  pick({ ray }) {
    let best = this.extra?.(ray) || null; const hit = (type, id, b, near = 0) => { const p = ray.intersectBox(b, _p); if (!p) return; const d = p.distanceTo(ray.origin) - near; if (!best || d < best.d) best = { type, id, d }; };
    for (const c of this.chunks.values()) { if (!c.group.visible) continue; if (c.kind === 'shop') hit('shop', c.id, c.pick); for (const k of c.picks || []) hit(k.type, k.id, k.box, .5); } const [cx, cz] = FIXED.cat.at, top = Math.max(2.6, this.plinth.head(_w).y + .3); hit('plinth', 'cat', _b.setFromCenterAndSize(_v.set(cx, .8, cz), _w.set(5, 1.6, 5))); hit('plinth', 'cat', _b.setFromCenterAndSize(_v.set(cx, top / 2, cz), _w.set(2.4, top, 2.4))); const [x, z] = FIXED.van.at; hit('van', 'van', _b.setFromCenterAndSize(_v.set(x, 1.3, z), _w.set(4.4, 2.6, 3.4)), .5); return best;
  }
  /** 会挡镜头的高东西（给 cam.js）：高摆设，还有夜总会伸到街上的竖灯牌——竖屏看洗衣店，镜头退得远，它正好横在中间 */
  tall = () => [CLUB_SIGN, ...[...this.chunks.values()].filter((c) => c.kind === 'plaza' && c.group.visible && c.plaza !== 'lamp' && c.plaza !== 'line').flatMap((c) => c.picks.map((k) => k.box).filter((b) => b.max.y > 2.2))];

  // ---------- 每帧 ----------
  /** 画质换档以后叫：克隆出去的材质跟着重编，投影开关跟着变 */
  quality() { this.lite = !this.engine.tier; this.movers.cast = this.engine.tier > 0; streetLook(this.engine.tier); recompile(); this._van(this.plan.van); this.light?.setChunks(this.light.chunks); }
  update(dt, camera = null) {
    this.t += dt; this.movers.update(dt, camera); this.plinth?.update(dt); this.tower?.update(this.t, dt);
    for (let i = 0; i < this.pops.length; i++) { const p = this.pops[i]; p.t = Math.min(1, p.t + dt / p.secs); const k = Math.max(.02, easeOutBack(p.t)), dead = !p.ch.meshes.length; if (!dead) p.ch.flat ? p.ch.group.scale.set(1, k, 1) : p.ch.pop(k); if (p.t >= 1 || dead) { if (!dead) p.ch.group.scale.setScalar(1); this.pops.splice(i--, 1); p.ok(); } }
  }
  /** 一共多少三角（不含后期、不含人），给工具看 */
  get tris() { let n = 0; for (const c of this.lit) n += c.tris; return n + (this.far?.tris || 0) + (this.tower?.tris || 0); }
  /** 真的不要了（换语言重开、低画质离场）。材质留在池子里，下次进街接着用 */
  dispose() { delete this.scene.userData.streetView; this.row.dispose(); for (const id of [...this.pending.keys()]) this.drop(id); for (const c of [...this.chunks.values()]) this._out(c); this.plinth?.dispose(); this.far?.dispose(); this.tower?.dispose(); if (this.van) disposeTree(this.van.root); for (const q of this.seeds.children) { q.skeleton?.dispose(); if (q.isInstancedMesh) q.dispose(); q.geometry.dispose(); } this.shade.dispose(); this.atlas.dispose(); this.root.removeFromParent(); }
}
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _b = new THREE.Box3();
/** 夜总会竖灯牌占的地方（shops/club.js：左边角上，高 4.4 到 7.9，往街上伸 1.5 米） */
const CLUB_SIGN = (([x, z], w) => new THREE.Box3(new THREE.Vector3(x - w / 2 + .1, 4.35, z + .3), new THREE.Vector3(x - w / 2 + .6, 7.95, z + 1.6)))(SHOP_AT.club.at, SHOP_AT.club.w);

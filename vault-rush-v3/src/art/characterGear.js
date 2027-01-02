// 主角按装备等级拼装：每件装备各自建模、各自缓存，换一件只重建那一件，再把顶点拷成一张蒙皮网格（仍是一次绘制）。
// 新模型拆在 characterCast.js（身体）与 characterWear.js（装备），旧开关走 characterOutfit.js 和 characterTools.js。外形节点见 data/stages.js。
// 帽兜能单独换颜色（等级表里的 hood：'gold' 灯会全亮送的，'old' 玩过前两版送的，别的都是红的），换的只是帽兜、领子、尾巴的颜色，别的照旧。
import { shadeCast } from './characterShade.js';
import { wearPart } from './characterWear.js';
import { CAT_FIT as Fitting } from '../data/tune/face.js';
import { cast, catPart, skinned } from './characterCast.js';
import { skinParts, skinMat, blank, dyePart, hug } from './castSkin.js';
import * as THREE from 'three';
import { Kit, detail } from './kit.js';
import { toyTier } from './toyShader.js';
import { B, REST } from './characterKit.js';
import { LOD } from './characterParts.js';
import { stageOf, gearRank, GEAR_IDS } from '../data/stages.js';
import { PALS, head, tailPart, pants, coat, shoes, gloves } from './characterOutfit.js';
import { backpack, straps, harness, gyro, foam, jack, jammer, exo, pick, cutter, winch, drill, flash, MAST, PACK, FILL, CASH_AT } from './characterTools.js';

/** 记下每个零件的顶点范围：基地里的换装演出要让它们一件件飞上去 */
class PartKit extends Kit {
  constructor(min) { super({ ao: 0.22 }); this.si = []; this.sw = []; this.runs = []; this.min = min; }
  add(g, c, s, o = {}) {
    if (this.min) { g.computeBoundingBox(); const b = g.boundingBox; if ((b.max.x - b.min.x + 0.002) * (b.max.y - b.min.y + 0.002) * (b.max.z - b.min.z + 0.002) < this.min) { g.dispose(); return this; } } // 这一档看不见的小零件不要
    const a = this.pos.length / 3; super.add(g, c, s, o); const b = this.pos.length / 3; if (b > a) this.runs.push([a, b]); return this;
  }
}
/** 细分档：[细节, 小零件体积下限]。低 / 中 / 高各有“轻装、重装”两份——身上挂满时每件少分几段，总数压在预算里（脸和本来就小的件不省，见 FINE）；末尾是投影用的粗替身 */
const DET = [[LOD[0], 2e-5], [{ e: 0.026, k: 0.2, lite: 2 }, 9.5e-4], [LOD[1], 0], [{ e: 0.011, k: 0.42, lite: 1 }, 7e-5], [LOD[2], 0], [{ e: 0.0048, k: 0.7, lite: 1 }, 6e-6], [{ e: 0.02, k: 0.28, lite: 3 }, 1.6e-3]];
/** 会投下看得出来的影子的件；其余小件不进投影替身 */
const BULKY = new Set(['head', 'tail', 'pants', 'vest', 'shoes', 'gloves', 'backpack', 'exo', 'foam', 'jack', 'jammer', 'winch', 'drill']);
const FINE = new Set(['head', 'flash', 'cutter']);
const chunks = new Map(), KEEP = 140, F = Float32Array;
/** 一件零件的顶点数据。q 为 DET 里的细分档 */
function chunk(id, fn, arg, q) {
  const key = [q, id, ...Object.values(arg).map((v) => (typeof v === 'object' ? v.crest + v.pants + v.hood : v))].join('|'); let c = chunks.get(key); if (c) { chunks.delete(key); chunks.set(key, c); return c; }
  const sculpted = fn === catPart || fn === wearPart, k = new PartKit(sculpted ? 0 : DET[q][1]); if (!sculpted) Object.assign(detail, DET[q][0]); try { fn(k, arg, q >> 1); } finally { Object.assign(detail, { e: 0, k: 1, lite: 0 }); }
  c = { n: k.pos.length / 3, pos: new F(k.pos), nor: new F(k.nor), col: new F(k.col), pbr: new F(k.pbr), si: new Uint16Array(k.si), sw: new F(k.sw), idx: new Uint16Array(k.idx), runs: k.runs.map(([a, b]) => { let x = 0, y = 0, z = 0; for (let i = a * 3; i < b * 3; i += 3) { x += k.pos[i]; y += k.pos[i + 1]; z += k.pos[i + 2]; } const n = b - a; return [a, b, x / n, y / n, z / n]; }) }; chunks.set(key, c); if (chunks.size > KEEP) chunks.delete(chunks.keys().next().value); return c;
}

/** 换了颜色的帽兜（初稿，外观等定稿）：盖在当时那一档配色上面。金的配红条纹，旧的洗褪了色 */
export const HOODS = {
  gold: { hood: '#f6b41c', dk: '#a8620e', stripe: '#d8301c', edge: '#ffe9b0', tip: '#d8301c', inner: '#fff0c8', tail: ['#f6b41c', '#d8301c', '#ffe9b0'] },
  old: { hood: '#c07a5e', dk: '#7d4a39', stripe: '#e6d6b8', edge: null, tip: '#6b4a3e', inner: '#e8cdb0', tail: ['#c07a5e', '#7d4a39', '#e6d6b8'] },
};
/** 等级表 → 要拼哪些零件，以及动画要用的参数 */
export function gearPlan(levels) {
  const L = {}, st = {}; for (const id of GEAR_IDS) { L[id] = levels?.[id] | 0; st[id] = stageOf(id, L[id]); }
  const hue = HOODS[levels?.hood], dye = (p) => (hue ? { ...p, ...hue } : p); if (hue) L.hood = levels.hood; // 记进 L：换装就看它变没变
  const R = gearRank(L).rank, P = dye(PALS[R]), v = st.vest, pk = st.backpack, boot = st.shoes > 1, side = pk > 0 || L.foam > 0, M = PACK[pk], list = [];
  const put = (id, fn, arg, key = id) => list.push([id, fn, arg, key]);
  put('head', head, { P }); put('tail', tailPart, { P, side }); put('pants', pants, { P, boot }); put('vest', coat, { v, P: v ? dye(PALS[0]) : P, pads: v === 3 && st.exo < 2 });
  put('shoes', shoes, { lv: L.shoes }); put('gloves', gloves, { lv: L.gloves }); put('backpack', backpack, { lv: L.backpack, st: pk });
  if (L.harness) put('harness', harness, { lv: L.harness, v, flash: L.flash > 2 ? 3 : 0 }); else put('straps', straps, { v, st: pk });
  if (L.harness > 7) put('harness', gyro, {}, 'gyro');
  if (L.exo) put('exo', exo, { lv: L.exo, st: st.exo });
  if (L.foam) put('foam', foam, { lv: L.foam, st: st.foam, pk }); if (L.jack) put('jack', jack, { lv: L.jack, st: st.jack, pk }); if (L.jammer) put('jammer', jammer, { lv: L.jammer, st: st.jammer, pk });
  if (L.pick) put('pick', pick, { lv: L.pick, st: st.pick, v: st.pick < 2 ? v : 0 }); if (L.cutter) put('cutter', cutter, { lv: L.cutter, st: st.cutter }); if (L.winch) put('winch', winch, { lv: L.winch, st: st.winch });
  if (L.drill) put('drill', drill, { lv: L.drill, st: st.drill, v: st.drill < 2 ? v : 0 }); if (L.flash) put('flash', flash, { lv: L.flash, v, hs: L.harness > 0 });
  // 腰上手上东西多了，胳膊就得往外撇
  const wide = cast.on ? Math.max(Fitting.wide[st.gloves], L.drill ? Fitting.drill : 0) : Math.max(st.exo > 1 ? 0.12 : 0, st.gloves > 2 ? 0.14 : st.gloves > 1 ? 0.07 : 0, L.winch ? 0.16 : 0, L.drill && st.drill < 2 ? 0.1 : 0, v > 1 ? 0.07 : 0, L.harness > 3 ? 0.06 : 0);
  const heavy = st.exo + st.gloves + st.backpack + st.harness + (L.drill ? 1 : 0) + (L.winch ? 1 : 0) + (L.jammer ? 1 : 0) + (L.jack ? 1 : 0) + (v > 2 ? 1 : 0) > 6;
  return { L, st, rank: R, P, side, list, heavy, fill: cast.on && pk ? Fitting.fill[pk] : FILL[pk], cash: cast.on && pk ? Fitting.cash[pk] : CASH_AT[pk], wide, coat: v > 1, gyro: L.harness > 7, dish: st.jammer > 2 ? cast.on ? Fitting.dish : [MAST, 1.4, M.back - 0.005] : null, bit: st.drill > 1 ? [0.46, 1.2, 0.13] : null, sack: cast.on ? Fitting.lift : (L.jack ? 0.1 : 0) + (st.exo > 1 ? 0.05 : 0) };
}
/** 哪块骨骼的转轴要按装备挪位置：[骨骼, 模型空间位置] */
export const pivots = (p) => [[B.bagTop, p.cash], [B.dish, p.dish || REST[B.dish]], [B.bit, p.bit || REST[B.bit]]];

/** 兜帽、耳朵、尾巴、外套的颜色：和原画一样的不改 */
function tintOf(P, v) {
  const O = PALS[0], cloth = Fitting.cloth[v], pick = (a, b) => (a && a !== b ? a : null), out = {};
  const hat = { red: pick(P.hood, O.hood), cream: pick(P.stripe, O.stripe), brown: pick(P.tip, O.tip), inner: pick(P.inner, O.inner) }, tail = { red: pick(P.tail[0], O.tail[0]), cream: pick(P.tail[2], O.tail[2]) };
  if (Object.values(hat).some(Boolean)) out[1] = out[2] = hat; if (cloth) out[3] = { red: cloth[0], cream: cloth[2] }; if (tail.red || tail.cream) out[7] = tail;
  return Object.keys(out).length ? out : null;
}
const tier = () => (toyTier.lod === 1 ? 2 : toyTier.lod > 0.6 ? 1 : 0);
/** 拼成一张蒙皮几何体。userData.parts：id → [[起, 止, 中心 x, y, z]…]（每个零件的顶点范围），末尾带投影替身 */
export function buildHero(plan, near = false) {
  const lod = tier(), q = lod * 2 + (plan.heavy && !plan.fine ? 1 : 0), { P, side } = plan;
  const main = [], shade = [], ids = [], { st, L } = plan, pk = st.backpack, street = !!plan.street, shadows = lod || !street;
  // 一件衣服的布料和铆钉可以来自两个模型，顶点相邻，都记在同一件名下。
  const size = near ? 'near' : 'game';
  const push = (id, c) => { ids.push(id); main.push(id === 'straps' && skinned('player') ? ((c.hug ||= {})[size] ||= hug(c, 'player', size)) : c); };
  const skin = skinned('player'), plain = street && !lod, bare = (id) => !(L[id] && (id === 'shoes' || id === 'gloves')); let body = 0;
  if (skin) { if (lod && P.crest) { const c = chunk('cast_crest', catPart, { part: 'crest', P }, lod * 2); push('head', c); body += c.n; }
    for (const c of skinParts('player', size, bare, plain)) { push(c.id, plain ? dyePart(c, tintOf(P, st.vest)) : c); body += c.n; } if (shadows) shade.push(...skinParts('player', 'shade', bare)); }
  for (const [id, fn, arg, key] of plan.list) {
    if (!cast.on) {
      push(id, chunk(key, fn, arg, plan.heavy && !plan.fine && lod < 2 && FINE.has(id) ? 0 : q));
      if (lod && BULKY.has(id)) shade.push(chunk(key, fn, arg, DET.length - 1));
      continue;
    }
    const lv = L[id] || 0;
    if (skin ? !lv && (id === 'straps' || id === 'backpack') : !lv || id === 'vest') push(id, chunk('cast_' + key, catPart, { part: id, P, side: id === 'tail' && side, street, lv, pk: id === 'straps' ? pk : 0, near: near && (id === 'head' || id === 'vest' && lod === 2) }, (skin && id === 'straps' ? Math.max(lod, 1) : lod) * 2)); // 低档的肩带只有几节，贴不住圆肩
    if (!lv) continue;
    const spec = { part: id, lv, st: st[id], pk: id === 'jack' ? L.backpack : 0, street, skin };
    push(id, chunk('wear_' + key, wearPart, spec, lod * 2));
    if (shadows && BULKY.has(id)) shade.push(chunk('wear_' + key, wearPart, spec, DET.length - 1));
  }
  if (cast.on && shadows && !skin) shade.push(chunk('cast_shade', catPart, { part: 'shade', side, street, pk, boot: !!L.shoes }, DET.length - 1));
  const all = [...main, ...shade];
  let nv = 0, ni = 0; for (const c of all) { nv += c.n; ni += c.idx.length; }
  const pos = new F(nv * 3), nor = new F(nv * 3), col = new F(nv * 3), pbr = new F(nv * 3), si = new Uint16Array(nv * 4), sw = new F(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), parts = {}; let v = 0, i = 0, n = 0;
  all.forEach((c, j) => { pos.set(c.pos, v * 3); nor.set(c.nor, v * 3); col.set(c.col, v * 3); pbr.set(c.pbr, v * 3); si.set(c.si, v * 4); sw.set(c.sw, v * 4); for (let t = 0; t < c.idx.length; t++) idx[i + t] = c.idx[t] + v; if (j < main.length) { const P = (parts[ids[j]] ||= []); for (const [a, b, x, y, z] of c.runs) P.push([a + v, b + v, x, y, z]); } v += c.n; i += c.idx.length; if (j === main.length - 1) n = i; });
  if (cast.on) shadeCast({ pos, nor, idx, col, pbr }, body * 3, 0, n, main.reduce((s, c) => s + c.n * 3, 0));
  const g = new THREE.BufferGeometry(), A = (name, arr, s) => g.setAttribute(name, new THREE.BufferAttribute(arr, s));
  A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('pbr', pbr, 3); A('skinIndex', si, 4); A('skinWeight', sw, 4); g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (skin && !plain) { const uv = new F(nv * 2); let o = 0; for (const c of all) { uv.set(c.uv || (c.uv = blank(c.n)), o * 2); o += c.n; } A('uv', uv, 2); g.userData.mat = skinMat('player', size, tintOf(P, st.vest)); }
  if (shade.length) { g.setDrawRange(0, n); g.userData.shade = [n, ni - n]; } g.userData.parts = parts; return g;
}

// 街坊长什么样：外形参数全在这两张表里，拼装在 model.js（初稿，等 GPT 定稿）。改胖瘦、颜色、换一样小东西只动这里。
// 外形键：'wang' 有名有姓的 · 'n:auntie:31:straw' 公用街坊（体型:种子:打扮）· 后面可以跟 '+3'（店升到三级换的小东西）和 '#broom'（手里的东西，props.js）
import { buildCharacter, LOD, SHADE } from '../../art/characterParts.js';
import { buildHero, gearPlan } from '../../art/characterGear.js';
import { skinned } from '../../art/characterCast.js';
import { printOf, dressGeo } from '../../art/castAtlas.js';
import { distant } from './distance.js';
import { frameOf, blank, restOf, tuneOf, skinParts } from '../../art/castSkin.js';
import { Kit, withDetail } from '../../art/kit.js';
import { toyTier } from '../../art/toyShader.js';
import { B, KINDS } from '../../art/characterKit.js';
import * as THREE from 'three';
import { makeRng } from '../../core/util.js';
import { CLOSET, HEIGHT, STREET_DYES } from '../../data/tune/neighbours.js';
import { STREET } from '../../data/tune/street.js';
import { SHOP_AT } from '../../data/town.js';
import { GEAR_IDS } from '../../data/stages.js';
import { neighbour, lipOf, wearNeighbour, accessories } from '../../art/neighbours.js';
import { NB, solve } from './bones.js';
import { pose, N } from './acts.js';
import { hold } from './props.js';
import { person } from './model.js';
import { carry, lipsOf } from './sewn.js';

const SKIN = ['#f6caa4', '#e3a676', '#c98a5c', '#f0bd94', '#b87a50'], W = '#fff6e2', K = '#2a1d1a', GREY = '#c8c4cc';
/**
 * 有名有姓的 16 个人（五个伙计、主角、鹦鹉用现成的模型）。scale 身高倍率（1 = 1.68 米）、bulk 胖瘦、head 头再大几倍；rig 不是人的用哪种现成角色
 * top 上衣 { c 颜色 s 面料 sleeve 袖子颜色（null = 光膀子）short 短袖 collar cuff hem } · legs { c shoe shorts boots } · skirt 裙子 / 长衫 { y0 下摆离地 r 多宽 }
 * hair { k 样式 c 颜色 } · face { on: [[眼镜胡子…, 颜色]], brow lid } · hat [[样式, 颜色, 参数]] · wear [[围裙背心…, 参数]] · hands 手多大 · up 三级时换掉的那几样
 */
export const LOOKS = {
  wang:   { scale: .98, bulk: 1.18, belly: .09, skin: SKIN[0], top: { c: '#fbe4b8', short: true }, legs: { c: '#5a3a44' }, hair: { k: 'bun', c: '#4a3a34' }, hat: [['scarf', '#fffaf0', { dots: '#ef4a2a' }]], wear: [['apron', { c: '#dc2f22' }]], face: { rosy: '#f0705a' }, up: { wear: [['apron', { c: '#e8402a', mark: 'cat' }]] } },
  bard:   { scale: 1, bulk: .92, belly: .02, skin: SKIN[3], top: { c: '#23405e', s: 'cloth', cuff: W, collar: W }, legs: { c: '#23405e', shoe: K }, skirt: { c: '#23405e', y0: .13, r: .22, folds: .02 }, hair: { k: 'ring', c: '#6a6468' }, face: { on: [['shadesup', K], ['goatee', '#8a8488']], bc: '#6a6468' } },
  chen:   { scale: .94, bulk: 1, belly: .05, skin: SKIN[0], top: { c: '#e9dfcf', sleeve: '#8fb0b8' }, legs: { c: '#6a5a48' }, hair: { k: 'ring', c: GREY }, wear: [['vest', { c: '#d8b888', s: 'knit' }]], face: { on: [['specs', '#8a5a2a'], ['pencil', '#f2b13c']], bc: GREY, brow: .034 }, up: { face: { on: [['specs', '#ef4a2a'], ['pencil', '#f2b13c']], bc: GREY, brow: .034 } } },
  qiang:  { scale: 1.03, bulk: .88, belly: .01, skin: SKIN[3], top: { c: '#fafaf4', s: 'cloth', collar: '#ef4a2a' }, legs: { c: '#2f3a4a', flare: .3, shoe: '#c8322a' }, hair: { k: 'quiff', c: '#1f1a22' }, wear: [['combs']], up: { hair: { k: 'quiff', c: '#1f1a22', up: 1 } } },
  sun:    { scale: .84, bulk: 1.05, belly: .06, skin: SKIN[0], top: { c: '#7f6aa8', cuff: W }, legs: { c: '#4a3f52' }, skirt: { c: '#7f6aa8', y0: .24, r: .25, hem: '#f7d8e0' }, hair: { k: 'bun', c: '#dcd6e0' }, wear: [['tape', { c: '#fff1a8' }]], face: { on: [['needles']], bc: '#c8c0cc' }, up: { wear: [['tape', { c: '#ffb400' }]] } },
  mei:    { scale: 1, bulk: .9, belly: .01, skin: SKIN[0], top: { c: '#125a48', s: 'velvet', w: .41, short: true, collar: '#0d4034' }, legs: { c: '#e8c0a0', r: .068, shoe: '#0d4034' }, skirt: { c: '#125a48', s: 'velvet', y0: .2, r: .185, waist: .18, folds: 0, hem: '#e0b040' }, hair: { k: 'waves', c: '#2a1a1c' }, wear: [['shawl', { c: '#e8dcc0' }], ['pearls']], face: { on: [['lorgnette', '#ffc23d'], ['lips', '#d8263a']], lid: K, brow: .016 }, up: { wear: [['shawl', { c: '#8a1f2a', hem: '#e0b040' }], ['pearls']] } },
  long:   { scale: 1.08, bulk: 1.12, belly: .02, skin: SKIN[2], top: { c: '#ffc21f', s: 'satin', collar: K }, legs: { c: '#ffc21f', shoe: K, flare: .3 }, hair: { k: 'bald', c: K }, wear: [['stripes', { c: K }], ['belt', { c: '#d8261c' }]], face: { brow: .05, tilt: -.12, bc: '#1a1214' }, up: { wear: [['stripes', { c: K }], ['belt', { c: '#d8261c' }], ['star', { c: '#fff3d8', back: true }]] } },
  teller: { scale: .97, bulk: .95, skin: SKIN[3], top: { c: W, cuff: '#e8dcc0' }, legs: { c: '#3a3340' }, hair: { k: 'part', c: '#5a3220' }, hat: [['visor', '#2f7a4d']], wear: [['vest', { c: '#1f6f6b' }], ['bow', { c: '#ef4a2a' }], ['apron', { c: '#f4e6c8' }]], face: { on: [['specs', '#c7672a']] } },
  guard:  { scale: 1.02, bulk: 1.15, belly: .08, skin: SKIN[2], top: { c: '#fbfbf5', sleeve: null, collar: null }, legs: { c: '#3a4d7c', shoe: K }, hair: { k: 'short', c: '#4a4448' }, face: { on: [['stache', '#4a4448']], brow: .038, tilt: -.1 } },
  guard2: { scale: 1.02, bulk: 1.15, belly: .06, skin: SKIN[2], top: { c: '#4a63a0', s: 'cloth', collar: '#3a4d7c' }, legs: { c: '#3a4d7c', shoe: K }, hair: { k: 'short', c: '#4a4448' }, hat: [['peaked', '#3a4d7c']], wear: [['belt', { c: '#2a2230' }], ['badge'], ['armband', { c: '#ef4a2a' }], ['chops']], face: { on: [['stache', '#4a4448']], brow: .038, tilt: -.1 } },
  sales:  { scale: .98, bulk: .9, belly: .01, skin: SKIN[0], glove: '#fffaf0', top: { c: '#b03a5a', s: 'cloth', w: .42, collar: W }, legs: { c: '#4a2a34', r: .07, shoe: '#7a1f2a' }, skirt: { c: '#8a2a46', y0: .32, r: .2, waist: .185, folds: 0 }, hair: { k: 'bun', c: '#3a2018' }, wear: [['pearls'], ['badge']], face: { on: [['loupe', '#8fe0f0'], ['lips', '#d8263a']], lid: K } },
  clerk:  { scale: .99, bulk: 1.08, belly: .07, skin: SKIN[3], top: { c: W, sleeve: W, collar: W }, legs: { c: '#4a5568' }, hair: { k: 'ring', c: '#8a7a68' }, wear: [['tie', { c: '#ef4a2a', loose: true }], ['abacus'], ['fingers']], face: { on: [['specs', K]] } },
  guide:  { scale: .98, bulk: .92, skin: SKIN[1], top: { c: '#fff1c8', short: true, collar: '#2a8a80' }, legs: { c: '#c8b088', shoe: '#8a5a34' }, hair: { k: 'tail', c: '#3a241c' }, wear: [['vest', { c: '#2a8a80' }], ['mega'], ['badge', { c: '#fff6e2' }]] },
  smith:  { scale: 1.04, bulk: 1.2, belly: .06, hands: 1.35, skin: SKIN[2], top: { c: '#7e8a90', s: 'cloth' }, legs: { c: '#66727a', shoe: '#3a2a24' }, hair: { k: 'short', c: '#5a5458' }, wear: [['belt', { c: '#5a3a24' }], ['weights']], face: { on: [['stache', '#5a5458']], brow: .036 } },
  bean:   { scale: .62, bulk: .95, head: 1.16, belly: .05, skin: SKIN[0], top: { c: '#4aa0c8', short: true, collar: W }, legs: { c: '#c8854a', shorts: 'bare', boots: true, shoe: '#ffc81f' }, hair: { k: 'mop', c: '#4a2c1c' }, hat: [['boxears', '#d0a068']], wear: [['tapes']], face: { eye: .052, rosy: '#ff8a70' }, up: { hat: [['boxears', '#ffc83a', { gold: true }]] } },
};
/** 现成角色：[art/characterParts.js 里的种类, 颜色]。街上不背装备 */
const STOCK = { swat: ['swat'], rabbit: ['runner'], bear: ['muscle'], raccoon: ['smith'], hacker: ['hacker', '#5fae6b'], driver: ['driver', '#c98b4a'], player: ['player'] };
/** 公用街坊：八种体型。每个颜色都给几样，按种子挑，肤色轮着来 */
export const PUBLIC = {
  uncle:   { scale: .98, bulk: 1.06, belly: .08, top: { c: ['#f6f2e4', '#d8e4e0', '#e8d8b0'], sleeve: null, collar: null }, legs: { c: ['#5a5a68', '#6a5240', '#3f5a68'], shorts: 'bare', shoe: '#6a4a34' }, hair: { k: ['ring', 'short', 'bald'], c: [GREY, '#6a6064', '#3a2c28'] } },
  auntie:  { scale: .93, bulk: 1.06, belly: .06, top: { c: ['#d8508a', '#3a9a8a', '#e88a3a', '#7a5ab8', '#c83a3a'], cuff: W }, legs: { c: ['#4a3f58', '#3a4a5a', '#5a3a34'] }, hair: { k: 'curl', c: ['#3a241c', '#6a3a24', '#8a8088'] }, face: { on: [['lips', '#d8503a']] } },
  office:  { scale: 1.02, bulk: .96, belly: .03, top: { c: ['#fff8ea', '#cfe0ec', '#f4dcc8'], collar: W }, legs: { c: ['#34425c', '#4a4048', '#2f4a48'] }, hair: { k: ['part', 'short', 'bun'], c: [K, '#5a3220', '#3a2a24'] }, wear: [['tie', { c: ['#ef4a2a', '#2a8a80', '#e0a030'], loose: true }]] },
  milk:    { scale: 1, bulk: 1.02, top: { c: ['#f8fbfb', '#e4f0f4'], collar: '#3a78a8', cuff: '#3a78a8' }, legs: { c: ['#3a78a8', '#4a6a80'] }, hair: { k: 'short', c: [K, '#5a3220'] }, hat: [['cap', '#3a78a8', { visor: W }]], wear: [['belt', { c: '#3a78a8' }]] },
  student: { scale: .9, bulk: .9, head: 1.04, belly: .01, top: { c: ['#ef6a3a', '#3a8ac8', '#5aae5a', '#ffc23d'], hem: W }, legs: { c: ['#33506a', '#4a4a58'], shoe: '#f6f2e4', dress: false }, hair: { k: ['mop', 'tail', 'short'], c: [K, '#4a2c1c', '#7a4a24'] }, wear: [['bag', { c: ['#2a8a80', '#c8503a', '#5a4a8a'] }]] },
  mum:     { scale: .97, bulk: .96, belly: .03, top: { c: ['#f0a8a0', '#a8d0c0', '#f4d088'], cuff: W }, legs: { c: ['#5a4a6a', '#3f5a58'] }, skirt: { c: ['#c8607a', '#4a8a78', '#c88a3a'], y0: .3, r: .24 }, hair: { k: 'tail', c: ['#3a241c', '#6a3a24'] }, wear: [['baby']] },
  kid:     { scale: .62, bulk: .95, head: 1.16, belly: .05, top: { c: ['#ffd23d', '#ef5a3a', '#5ab8d8', '#8ac85a', '#f088a8'], short: true, hem: W }, legs: { c: ['#3a5a88', '#a85a34', '#4a7a58'], shorts: 'bare', shoe: ['#ef4a2a', '#f6f2e4', '#2a8a80'], dress: false }, hair: { k: ['mop', 'tail', 'short'], c: [K, '#5a3220', '#8a5a2a'] }, face: { eye: .052, rosy: '#ff8a70' } },
};
// 游客用现成的衣色、发色试染，排班没有点名就不占图集。
PUBLIC.tourist = PUBLIC.auntie;
/** 打扮：在体型上再加、再换 */
const DRESS = {
  chef: { hat: [['chef', W]], wear: [['apron', { c: '#fff1d8' }]], top: { c: '#f4f0e6', short: true, collar: '#ef4a2a' } },
  straw: { hat: [['straw']] }, cap: { hat: [['fedora', '#7a5a40']] }, apron: { wear: [['apron', { c: '#3f7a9a' }]], top: { c: '#e8c890', short: true, collar: W } },
  dance: { top: { c: '#e8386a', s: 'satin', cuff: '#ffc23d', collar: '#ffc23d' }, legs: { c: '#e8386a', shoe: W }, hat: [['flower', '#ffc23d']] },
  lion: { top: { c: '#ffc21f', s: 'satin', collar: '#ef4a2a', hem: '#ef4a2a' }, legs: { c: '#ef4a2a', shoe: K, flare: .3 }, hat: [['lion']], wear: [['belt', { c: '#d8261c' }]], hair: { k: 'short', c: K } },
};
const pickAll = (o, r) => (Array.isArray(o) ? (o.length && typeof o[0] === 'string' && o.every((x) => typeof x === 'string') && !/^[a-z]+$/.test(o[0]) ? r.pick(o) : o.map((x) => pickAll(x, r))) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'k' && Array.isArray(v) ? r.pick(v) : pickAll(v, r)])) : o);

export const parse = (key) => { const [a, held = null] = key.split('#'), [look, up] = a.split('+'); return { look, held, up: +up || 0 }; };
const rows = new Map();
/** 一个外形键对应的那一行参数 */
export function rowOf(key) {
  const { look, up } = parse(key), id = look + (up ? '+3' : ''); let r = rows.get(id); if (r) return r;
  if (STOCK[look] || look === 'parrot') { const kind = STOCK[look]?.[0] || 'civ', q = KINDS[kind]; r = { stock: STOCK[look], scale: look === 'parrot' ? .42 : q.scale, bulk: q.bulk, tail: true, ghost: look === 'parrot' }; }
  else if (LOOKS[look]) { r = { ...LOOKS[look], id: look, lv3: up > 0 }; if (up && r.up) r = { ...r, ...r.up }; }
  else { const [, kind, seed = '1', extra, suit] = look.split(':'), rng = makeRng(+seed * 7919 + 13), base = PUBLIC[kind]; if (!base) throw new Error('没有这种人：' + look); r = { ...pickAll(base, rng), kind, extra, skin: SKIN[+seed % SKIN.length] }; const x = DRESS[extra]; if (x) { r = { ...r, ...x, legs: { ...r.legs, ...x.legs } }; if (extra === 'dance' || extra === 'lion') r.skirt = null; } const s = 1 + (rng() - .5) * .07; r.scale *= s;
    if (CLOSET[kind]) {
      const i = +(suit ?? seed) % CLOSET[kind].length;
      r.suit = i; r.skin = CLOSET.skin[i]; r.top = { ...r.top, c: CLOSET[kind][i] }; r.hair = { ...r.hair, c: STREET_DYES[kind].shades?.[i] || base.hair.c[i % base.hair.c.length] };
    }
  }
  rows.set(id, r); return r;
}
// 老秦有两套街装，铁匠和银行浣熊重名。两套秦叔仍走原稿。
// 摊主、舞狮和舞扇也用街坊自己的身材，帽子、花和围裙单独缝上。
function skinOf(r) {
  const id = r.stock?.[0] || (r.id === 'smith' ? 'blacksmith' : r.id === 'guard' ? 'qin' : r.id === 'guard2' ? 'qin2' : r.id || r.kind);
  return id && skinned(id) ? id : null;
}
const frames = new Map();
function streetFrame(kind) {
  let f = frames.get(kind); if (f) return f;
  const R = restOf(kind), t = tuneOf(kind), a = frameOf(kind);
  // 低面这批手骨就在拳心。猫、兔子沿用原来的腕骨到掌心的距离。
  f = { ...a, kind, spread: t.spread, brow: t.up };
  if (kind !== 'player' && kind !== 'runner') { f.palm = R[5].slice(); f.right = R[8].slice(); }
  f.low = R[4][1] - f.palm[1];
  // 手套横向半宽，鼓掌、托东西都要用。
  let width = 0;
  for (const d of skinParts(kind, 'game', (id) => id === 'gloves')) for (let i = 0; i < d.n; i++) width = Math.max(width, Math.abs(d.pos[i * 3]));
  f.hand = width > f.palm[0] ? width - f.palm[0] : f.low / 3;
  // 敬礼时手要贴在太阳穴旁边。肩比头宽的角色（熊、特警）不用把整条胳膊往外摆。
  let half = 0, top = 0;
  for (const d of skinParts(kind, 'game', (id) => id === 'head')) for (let i = 0; i < d.n; i++) {
    top = Math.max(top, d.pos[i * 3 + 1]); if (d.pos[i * 3 + 2] > 0) half = Math.max(half, d.pos[i * 3]);
  }
  f.top = top;
  f.temple = Math.max(0, half + f.hand - f.arm);
  frames.set(kind, f); return f;
}
// 量座高用静止坐姿的裤子和盖过裤子的衣摆，避开身后的挎包、尾巴和膝盖。两种远近共用，换档时不弹起来。
function seatOf(f) {
  const T = new Float32Array(N), M = new F(NB * 16); pose('sit', 0, T);
  solve(T, { ph: 0, t: 0, sp: 0, blink: 1 }, { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, { frame: f, scale: 1 }, M, 0);
  let seat = f.hip;
  for (const d of skinParts(f.kind, 'game', (id) => id === 'pants' || id === 'vest' && (f.kind === 'bean' || f.kind === 'kid' || f.kind === 'auntie' || f.kind === 'mei'))) for (let i = 0; i < d.n; i++) {
    const x = d.pos[i * 3], y = d.pos[i * 3 + 1], z = d.pos[i * 3 + 2]; let h = 0, front = 0;
    for (let j = 4 * i; j < 4 * i + 4; j++) { const m = 16 * d.si[j], w = d.sw[j]; if (!w) continue;
      h += w * (M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13]); front += w * (M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14]); }
    if (front <= 0) seat = Math.min(seat, h);
  }
  if (f.kind === 'blacksmith') {
    pose('weigh', 0, T, f); solve(T, { ph: 0, t: 0, sp: 0, blink: 1 }, { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, { frame: f, scale: 1 }, M, 0);
    f.sole = {};
    for (const g of skinParts(f.kind, 'game', (id) => id === 'shoes')) for (let i = 0; i < g.n; i++) {
      const foot = g.si[4 * i], m = foot * 16, p = g.pos.subarray(3 * i, 3 * i + 3), h = M[m + 1] * p[0] + M[m + 5] * p[1] + M[m + 9] * p[2];
      if (!f.sole[foot] || h < f.sole[foot].h) f.sole[foot] = { p, h };
    }
  }
  return seat;
}
export function specOf(key) {
  const r = rowOf(key), kind = skinOf(r);
  if (r.spec?.kind === kind) return r.spec;
  const frame = kind ? streetFrame(kind) : null;
  // 同名街坊按原来从地面到头顶的高度等比换算，再乘 LOOKS 的身高。王婶的头巾也算在内。
  const height = frame?.top && r.id === kind && HEIGHT[kind], scale = height ? r.scale * height / frame.top : r.scale;
  r.spec = { kind, scale, bulk: r.bulk || 1, head: kind ? 1 : r.head || 1, tail: !!r.tail, frame, ghost: !!r.ghost, lips: lipOf(r.id || r.kind) || lipsOf(r.id) };
  if (frame) r.spec.seat = frame.seat ??= seatOf(frame);
  return r.spec;
}

// ---------------------------------------------------------------- 建模与缓存
/** 远处用的细分：约 1.2k 面一个人 */
const FAR = { e: .02, k: .3, lite: 2 }, BLOB = { e: .05, k: .14, lite: 3 }, /* 远处的影子，再粗一档 */ PARENT = { 20: 1, 21: 1, 22: 0, 23: 1, 24: 0, 15: 1 }, /* 新模型多出来的：眉借背包、嘴角归头，下巴借用嘴那块骨，肩膀过渡是后四块，眼皮归眼 */ EXTRA = { 25: 15, 26: 15, 27: 18, 28: 18, 29: 16, 30: 2, 31: 2, 32: 20, 33: 21, 34: 22, 35: 23 }, /* 新猫的护肩、雷达杆 */ WORN = { 20: 26, 21: 26, 22: 24, 24: 25 }, F = Float32Array;
let gear = null; const raw = new Map(), geos = new Map(), users = new WeakMap();
// 失效后马上让出名字。街上和头版可能还在用同一份，等最后一个网格换下它再放显存。
function forget(id, g) { geos.delete(id); if (!users.has(g)) g.dispose(); }
const shops = new Map(Object.entries(SHOP_AT).map(([id, s]) => [s.who, id]));
export function dressed(look, save) { const shop = shops.get(look); return shop ? save.street.shops[shop] === 3 : look === 'bean' && !!save.story.ended; }
/** 换了存档或店升级后，旧装束用不上了。照片里还在用的，依旧等最后一位用完才释放。 */
export function dressKeepers(save) {
  const stale = (id) => { const { look, up } = parse(id.slice(1)); return (shops.has(look) || look === 'bean') && !!up !== dressed(look, save); };
  for (const [id, g] of geos) if (stale(id)) forget(id, g);
  for (const id of raw.keys()) if (stale(id)) raw.delete(id);
}
function trim(fresh) {
  if (geos.size <= STREET.keepNear) return;
  for (const [id, g] of geos) if (g !== fresh && !users.has(g)) { forget(id, g); if (geos.size <= STREET.keepNear) break; }
}
export function takeGeo(key) { const g = geoOf(key), u = users.get(g); if (u) u.n++; else users.set(g, { id: 1 + key, n: 1 }); return g; }
export function freeGeo(g) { const u = users.get(g); if (!u || --u.n) return; users.delete(g); if (geos.get(u.id) !== g) g.dispose(); else trim(); }
/** 主角穿成什么样：跟着底子等级走。换了装要叫一次 */
export const playerSuit = () => gear?.k || '';
export function dressPlayer(levels) {
  const k = JSON.stringify([levels?.hood, ...GEAR_IDS.map((id) => levels?.[id] | 0)]); if (gear?.k === k) return false; gear = { k, levels };
  for (const id of raw.keys()) if (id.startsWith('player', 1)) raw.delete(id);
  for (const [id, g] of geos) if (id.startsWith('player', 1)) forget(id, g);
  return true;
}
function kitOf(key, q) {
  const { held, look } = parse(key), row = rowOf(key), k = new Kit({ ao: .22 }); k.si = []; k.sw = []; const d = q ? LOD[q === 1 ? 1 : 2] : FAR;
  if (row.ghost) return k;
  const name = row.id || row.kind;
  if (skinOf(row) || neighbour(name)) { const prop = held || !skinOf(row) && ({ guide: 'flag', sales: 'loupe', smith: 'scale' })[name];
    if (skinOf(row)) accessories(k, row); else wearNeighbour(k, name, q ? 0 : 1, row, prop); if (prop) withDetail(FAR, () => hold(k, prop, specOf(key), look, q > 0)); return k; }
  if (!row.stock) withDetail(d, () => person(k, row)); if (held) withDetail(d, () => hold(k, held, specOf(key), look)); else if (row.id) withDetail(d, () => carry(k, row)); return k;
}
const pack = (k) => ({ pos: new F(k.pos), nor: new F(k.nor), col: new F(k.col), pbr: new F(k.pbr), si: new Uint16Array(k.si), sw: new F(k.sw), idx: new Uint32Array(k.idx) });
/** 现成角色的顶点：主角按装备拼，伙计按种类拿。主角专用的那几块骨头并到胸口、胯上，嘴和地也不借给它们 */
function stock(row, q, kind, prop) {
  const color = row.stock?.[1], lod = toyTier.lod, skin = skinned(kind); let g; toyTier.lod = q || skin ? .74 : .5; try { g = kind === 'player' ? buildHero({ ...gearPlan(gear?.levels || null), street: true }) : buildCharacter(kind, color, 0, false, true); } finally { toyTier.lod = lod; }
  const A = g.attributes, sh = g.userData.shade, n = sh ? sh[0] : g.index.count, si = new Uint16Array(A.skinIndex.array); for (let i = 0; i < si.length; i++) si[i] = (A.uv ? WORN[si[i]] : undefined) ?? PARENT[si[i]] ?? EXTRA[si[i]] ?? (si[i] === 16 ? 1 : si[i]);
  let out = { pos: A.position.array, nor: A.normal.array, col: A.color.array, pbr: A.pbr.array, si, sw: A.skinWeight.array, idx: new Uint32Array(g.index.array.slice(0, n)), shade: sh ? g.index.array.slice(sh[0], sh[0] + sh[1]) : null }; if (A.uv) { out.uv = A.uv.array; out.mat = g.userData.mat;
    const suit = kind === 'player' ? playerSuit() : '';
    if (!q) out = distant(out, kind + suit, prop);
    out = { ...out, print: printOf(kind, row, out.mat, suit) };
  }
  g.dispose(); return out;
}
const join = (a, b) => { if (!b.idx.length) return a; const cat = (x, y, T = F) => { const o = new T(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, n = a.pos.length / 3, idx = new Uint32Array(a.idx.length + b.idx.length); idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + n; return { pos: cat(a.pos, b.pos), nor: cat(a.nor, b.nor), col: cat(a.col, b.col), pbr: cat(a.pbr, b.pbr), si: cat(a.si, b.si, Uint16Array), sw: cat(a.sw, b.sw), idx, shade: a.shade, ...(a.uv ? { uv: cat(a.uv, blank(b.pos.length / 3)), mat: a.mat, print: a.print } : null) }; };
/** 一个人的顶点数据。q 0 远处 / 1 近处；peek 只看缓存里有没有 */
export function dataOf(key, q = 0, peek = false) {
  const id = q + key, had = raw.get(id); if (had) { raw.delete(id); raw.set(id, had); return had; } if (peek) return null;
  const row = rowOf(key), kind = skinOf(row) || row.stock?.[0]; let d; if (kind && !row.ghost) { const prop = pack(kitOf(key, q)); d = join(stock(row, q, kind, prop.idx.length), prop); } else { d = pack(kitOf(key, q)); if (!row.ghost) { const s = new Kit({ ao: 0 }); s.si = []; s.sw = []; if (neighbour(row.id || row.kind)) wearNeighbour(s, row.id || row.kind, 2, row); else withDetail(q ? SHADE : BLOB, () => person(s, row)); const n = d.pos.length / 3, w = pack(s); d.cast = w; d.shade = w.idx.map((i) => i + n); } }
  raw.set(id, d); if (raw.size > STREET.keepRaw) raw.delete(raw.keys().next().value); return d;
}
/** 近处用的几何（带投影替身），缓存共享，别 dispose。peek 只看建过没有 */
export function geoOf(key, q = 1, peek = false) {
  const id = q + key; let g = geos.get(id); if (g) { geos.delete(id); geos.set(id, g); return g; } if (peek) return null; const d = dataOf(key, q); raw.delete(id); const v = d.cast ? [d, d.cast] : [d], cat = (n, T = F) => { const o = new T(v.reduce((s, x) => s + x[n].length, 0)); let k = 0; for (const x of v) { o.set(x[n], k); k += x[n].length; } return o; };
  g = new THREE.BufferGeometry(); for (const [n, a, s, T] of [['pos', 'position', 3], ['nor', 'normal', 3], ['col', 'color', 3], ['pbr', 'pbr', 3], ['si', 'skinIndex', 4, Uint16Array], ['sw', 'skinWeight', 4]]) g.setAttribute(a, new THREE.BufferAttribute(cat(n, T), s));
  if (d.uv) { g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2)); dressGeo(g, d.print); }
  const sh = d.shade || [], idx = new Uint32Array(d.idx.length + sh.length); idx.set(d.idx); idx.set(sh, d.idx.length); g.setIndex(new THREE.BufferAttribute(idx, 1)); if (sh.length) { g.setDrawRange(0, d.idx.length); g.userData.shade = [d.idx.length, sh.length]; } g.userData.shared = true;
  geos.set(id, g); trim(g); return g;
}
/** 离开老街以后显存紧张时放掉近处的细模型 */
export function dropNear() { for (const [id, g] of geos) forget(id, g); }

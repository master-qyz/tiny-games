// 伙计干的活：挑哪一处、怎么拿、怎么卸。走路、害怕、被哨子叫、断路后等着，都在 crew.js。
// 这里的函数都拿 C（Crew）和 w（一个伙计）；手里 w.hold（金条、钱袋），背上 w.bag（小件），货一到手就锁价，和玩家一个规矩。
import * as THREE from 'three';
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { MATE, SKIN } from '../data/tune.js';
import { STEP as NODE } from './grid.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const STEP = 0.55, CART = 0.95; // 站在货架前多远；小推车哪一面都能拿，站远一点

/** 手上还能再拿几件这种货。平时各搬各的；被哨子叫来搬一片时（w.focus）别人的活也搭把手 */
export function spare(w, type) {
  const n = w.hold.length, sack = n > 0 && w.hold[0].it.type === 'coin', c = LOOT[type]?.carry, F = !!w.focus, M = MATE.focus, bear = w.id === 'bear';
  if (c === 'stack') return sack ? 0 : Math.max(0, (bear ? w.cap : F ? M.gold : 0) - n);                                            // 肩上扛袋就不再抱金条
  if (c === 'sack') return n && !sack ? 0 : Math.max(0, (bear ? w.sacks : F && w.id === 'raccoon' ? M.sack : 0) - n);
  if (c !== 'bag') return 0;                                                                                                          // 画、大件、镇店货不归他们
  const cap = bear ? (type === 'cash' ? M.cash : MATE.small) : w.id === 'raccoon' ? w.cap : type === 'cash' || type === 'brick' ? w.cap : 0; return Math.max(0, cap - w.bag.length);
}
/** 手里、背上的全部货（换货按整批算） */
export function rest(w) { const out = w.hold.map((i) => i.it); out.push(...w.bag); return out; }
/** 再拿一件这个，车上还收不收（算上手里已有的） */
const room = (C, w, type) => C.S.van.accepts(C.S.take.sample(type), rest(w));

/** 挑最近的一处活。w.full = 不是没活，是车装不下了 */
export function pick(C, w) {
  const S = C.S, V = S.level, f = C.field(), cur = S.interact.active, me = S.player.pos, F = w.focus, seen = new Map(); let b = null, bd = 1e9; w.full = false;
  const can = (type) => { let n = seen.get(type); if (n === undefined) { n = spare(w, type); if (n > 0 && !room(C, w, type)) { n = 0; w.full = true; } seen.set(type, n); } return n; };
  const consider = (x, z, pen, o) => { if ((F && Math.hypot(x - F.x, z - F.z) > MATE.focus.r) || !C.open(x, z) || (w.no && S.t < w.no.t && Math.hypot(x - w.no.x, z - w.no.z) < 0.8)) return; if (C.late?.(x, z)) pen += MATE.late; const d = S.grid.dist(f, x, z) * 0.6 + Math.hypot(x - w.x, z - w.z) * 0.4 + pen; if (d < bd) { bd = d; b = o; } }; // 走不通的地方距离是无穷大，自然轮不到
  const shelf = (type) => { for (const s of V.shelves) if (s.type === type && s.n - (s.res || 0) > 0 && cur?.sh !== s && can(type) > 0) consider(s.x, s.z, 0, { type: 'shelf', s, x: s.x, z: s.z, yaw: s.all ? Math.PI : s.yaw }); };
  if (w.id === 'rabbit' || F) shelf('cash'); if (w.id === 'bear' || F) shelf('gold');
  // x.big：带了地牛，这只小保险柜能整只推走，留到没别的箱子了再撬
  if (w.id === 'raccoon') for (const x of V.boxes) if (!x.done && !x.fake && !x.claim && cur?.b !== x && S.crack.lock?.b !== x && can('bond') > 0) consider(x.x, x.z, x.big ? 99 : 0, { type: 'box', x: x.x + Math.sin(x.yaw) * 0.45, z: x.z + Math.cos(x.yaw) * 0.45, box: x, yaw: x.yaw });
  for (const l of S.items.loose) { // 地上的：兔子只捡钞票，棕熊什么都捡，浣熊只在搬一片时捡
    if (!l.rest || l.claim || l.gone || l.item?.type !== l.type || Math.hypot(l.x - me.x, l.z - me.z) < (F ? 0.9 : 1.6)) continue; if (w.id === 'raccoon' && !F) continue;
    if (can(l.type) > 0) consider(l.x, l.z, l.type === 'coin' ? 6 : LOOT[l.type].carry === 'bag' ? 3 : 0, { type: 'loose', l, x: l.x, z: l.z });
  }
  if (b) w.full = false; return b;
}
/** 圈里有没有他们搬得动的货（哨子先问一声，免得把人叫来干站着）。车满没满不管 */
export function around(C, x, z, r, crew) {
  const V = C.S.level, bear = crew.some((w) => w.id !== 'rabbit'), pick = crew.some((w) => w.id === 'raccoon'), near = (o) => Math.abs(o.x - x) < r && Math.hypot(o.x - x, o.z - z) < r && C.open(o.x, o.z);
  for (const s of V.shelves) if ((s.type === 'cash' || s.type === 'gold') && s.n > 0 && near(s)) return true;
  if (pick) for (const b of V.boxes) if (!b.done && !b.fake && !b.claim && near(b)) return true;
  for (const l of C.S.items.loose) { if (!l.rest || l.gone || !near(l)) continue; const c = LOOT[l.type]?.carry; if (c === 'stack' || (c === 'sack' && bear) || (c === 'bag' && (bear || l.type === 'cash' || l.type === 'brick'))) return true; }
  return false;
}
/** 地上那件该站哪儿去捡。货常常贴着家具、滚进柜子底下，人走不到它跟前：站到最近的一处空地上，够得着就行 */
function beside(C, l) {
  const G = C.S.grid, f = C.field(), { NW, NH } = f.nav, i0 = Math.round((l.x - G.ox) / NODE), j0 = Math.round((l.z - G.oz) / NODE); let b = l, bd = 1e9; if (!G.resolve(_a.set(l.x, 0, l.z), 0.36, { skip: 'door' })) return l;
  for (let j = Math.max(0, j0 - 3); j <= Math.min(NH - 1, j0 + 3); j++) for (let i = Math.max(0, i0 - 3); i <= Math.min(NW - 1, i0 + 3); i++) { if (f[j * NW + i] >= 1e8) continue; const x = G.ox + i * NODE, z = G.oz + j * NODE, d = Math.hypot(x - l.x, z - l.z); if (d < bd) { bd = d; b = { x, z }; } } return b;
}
/** 接下这处活：占住货架上的几件、地上那件、那一格箱子，返回该站在哪 */
export function claim(C, w, j) {
  const R = C.S.rng; w.job = j;
  if (j.s) { const k = j.s.all ? CART : STEP; w.want = Math.min(spare(w, j.s.type), j.s.n - (j.s.res || 0)); j.s.res = (j.s.res || 0) + w.want; const at = (o) => ({ x: j.x + Math.sin(j.yaw) * k + Math.cos(j.yaw) * o, z: j.z + Math.cos(j.yaw) * k - Math.sin(j.yaw) * o }), p = at(R() - 0.5); C.S.grid.resolve(_a.set(p.x, 0, p.z), 0.36, { skip: 'door', circles: false }); return Math.hypot(_a.x - p.x, _a.z - p.z) > 0.3 ? at(0) : p; } // 左右错开半步站；错进旁边的柜台里了就站正中
  if (j.l) { j.l.claim = w; return beside(C, j.l); } if (j.box) j.box.claim = w; return j;
}
/** 放手，别人可以来拿了 */
export function free(w) { const j = w.job; if (!j) return; if (j.s && w.want > 0) j.s.res = Math.max(0, (j.s.res || 0) - w.want); w.want = 0; if (j.l) j.l.claim = null; if (j.box) j.box.claim = null; w.job = null; }

const back = (w) => (o) => w.ch.anchors.back.getWorldPosition(o);
const load = (w) => w.ch.setBag(Math.min(1, w.bag.length / Math.max(1, w.id === 'bear' ? MATE.small : w.cap)));
/** 到手一件：小件进背包，金条、钱袋拿在手里。h 模型，from 从哪飞过来 */
function get(C, w, it, h, from) {
  const S = C.S; if (LOOT[it.type].carry === 'bag') { w.bag.push(it); load(w); S.items.launch(h, from, back(w), { dur: 0.3, arc: 0.4, s1: 0.6 }); } else w.hold.push({ it, h, f: 0, from: from.clone() }); S.take.got(it, w.by);
}
/** 站在货前面干活的每一帧，返回动作名。干完自己回 idle */
export function work(C, w, dt) {
  const S = C.S, j = w.job; w.vx = w.vz = 0; if (!j) { w.state = 'idle'; w.t = 0; return 'none'; } if (j.yaw !== undefined) w.yaw = j.yaw + Math.PI; w.t += dt * S.mult.get('crew') * (w.focus ? MATE.focus.speed : 1);
  const over = (t = 0) => { free(w); w.state = 'idle'; w.t = t; };
  if (j.type === 'shelf') {
    if (w.t > (w.step || (j.s.type === 'gold' ? MATE.bear.step : MATE.rabbit.step))) {
      w.t = 0; if (w.want > 0 && j.s.n > 0) { const i = --j.s.n, h = j.s.h[i], it = S.take.make(j.s.type, { ...j.s.src, how: 'crew' }, w.by); w.want--; j.s.res = Math.max(0, (j.s.res || 0) - 1); get(C, w, it, h, j.s.slots[i]); } else { over(); C.say(w); }
    } return 'grab';
  }
  if (j.type === 'loose') { const l = j.l; if (l.gone) over(); else if (w.t > 0.25) { S.items.remove(l, true); S.take.lock(l.item, w.by); get(C, w, l.item, l.h, _a.set(l.x, l.y, l.z)); over(); } return 'grab'; }
  const b = j.box; if (b.done) { over(0.5); return 'pick'; } // 被铁锤抢先砸开了
  if (w.t > (w.sec || MATE.raccoon.sec[0])) { over(0.5); S.crack.reveal(b, (it, h, p) => get(C, w, it, h, p), { quiet: true, by: w.by, how: 'crew' }); } return 'pick';
}
/** 站在车尾一件件往里送。装不下的：手里的放在旁边地上，背包里的留着，一件都不扔 */
export function unload(C, w) {
  const S = C.S, i = w.hold.pop(); let r = null;
  if (i) { S.items.tint(i.h, null); r = S.van.load(i.it, { by: w.by, from: i.p || _a.set(w.x, 1, w.z), h: i.h, arc: 0.6, rest: rest(w) }); if (!r) S.items.drop(i.it, w.x + 1, 0.8, w.z, 1.5, 1, 0.5, { h: i.h }); }
  else if (w.bag.length) { const b = w.bag.pop(); w.ch.anchors.back.getWorldPosition(_b); r = S.van.load(b, { by: w.by, from: _b, arc: 0.7, rest: rest(w) }); if (!r) { w.bag.push(b); w.stuffed = true; C.fullUp(w); w.state = 'idle'; w.t = 2; return; } load(w); }
  if (r) S.audio.play('unload', { vol: 0.35 }); else if (i) C.fullUp(w); w.t = 0.07; if (!w.bag.length && !w.hold.length) { w.state = 'idle'; w.t = r ? 0.15 : 3; }
}
/** 怀里的金条、肩上的钱袋：每帧摆到身上 */
export function carry(C, w) {
  if (!w.hold.length) return; const S = C.S, pile = w.ch.skin && SKIN.who[w.ch.kind]?.pile || .1; w.ch.anchors.hands.getWorldPosition(_a); w.ch.anchors.shoulder.getWorldPosition(_b); let n = 0;
  for (const i of w.hold) { i.f = Math.min(1, i.f + 0.09); i.p ||= new THREE.Vector3(); if (i.it.type === 'coin') i.p.set(_b.x, _b.y + n * pile, _b.z); else i.p.set(_a.x, _a.y + n * 0.13, _a.z); n++; if (i.f < 1) i.p.lerpVectors(i.from, i.p, i.f); S.items.place(i.h, i.p.x, i.p.y, i.p.z, w.yaw + (w.ch.skin && w.ch.kind !== 'runner' ? 0 : Math.PI / 2)); }
}
/** 撒手：手里的、背上的全掉在脚边，谁都能再捡 */
export function spill(C, w) {
  const S = C.S, R = S.rng, out = () => { const a = R() * 6.28; return [Math.cos(a) * 1.6, 2 + R(), Math.sin(a) * 1.6]; };
  for (const i of w.hold.splice(0)) { S.items.tint(i.h, null); S.items.drop(i.it, w.x, 0.9, w.z, ...out(), { h: i.h, hold: 0.5 }); } for (const b of w.bag.splice(0)) S.items.drop(b, w.x, 0.9, w.z, ...out(), { hold: 0.5 }); load(w);
}
/** 开走：抱着手里、背上的全上车（照样受车位、件数、换货规则限制）。返回多带上车的净值 */
export function board(C, w) {
  const S = C.S, V = S.van, R = S.rng, near = Math.hypot(w.x - V.at.x, w.z - V.at.rear) < 7; let sum = 0; free(w);
  const from = () => (near ? _b.set(w.x, 1, w.z) : _b.set(V.at.x + (R() - 0.5), 1.1, V.at.rear + 1.4));
  while (w.hold.length || w.bag.length) { const i = w.hold.pop(), r = V.load(i ? i.it : w.bag.pop(), { by: w.by, from: from(), h: i?.h, dur: 0.26, arc: 0.4, rest: rest(w) }); if (r) sum += r.net; else if (i) S.items.kill(i.h); }
  S.fx.emit('dust', _a.set(w.x, 0.6, w.z), 8, { speed: 2 }); return sum;
}
/** 各人随口说的 */
export const LINES = {
  rabbit: [L('来了来了！', 'Coming, coming!'), L('这趟满载！', 'Full load!'), L('腿要断了……', 'My poor legs...')], bear: [L('小意思。', 'Light work.'), L('再来十根！', 'Ten more!'), L('哼哧……', 'Hnnngh...')], raccoon: [L('听，咔哒。', 'Hear that? Click.'), L('老型号了。', 'An old model.'), L('手感不错。', 'Feels nice.')],
};

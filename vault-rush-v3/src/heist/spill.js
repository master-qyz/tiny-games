// 冲撞散货：先找好能从脚下直接走过去的空地，再从手里取出原物件。这里不抽发牌和巡逻用的随机数。
import { L } from '../i18n.js';
import { BODY, SPILL as K } from '../data/tune.js';
import { clamp, lerp } from '../core/util.js';
import { bagOf } from './take.js';

/** 负重、手套和捆货绳一起算。包里只有几件也掉一件，走过去就能捡回来。金塔和肩上的钱袋另算。 */
export function amount(P, force, first, strap) {
  const h = P.held, bars = h?.kind === 'stack' ? h.bars.length : 0, full = Math.max(P.bagSlots / P.bagCap, bars / P.st.stackMax), grip = Math.min(1, BODY.grabRate / P.st.grabRate) * (strap ? K.strap : 1);
  return first ? 1 : clamp(Math.round(K.max * full * force * grip), 1, K.max);
}
export function impact(P, vn, v, first) {
  if (!P.running || vn < v * K.front) return 0;
  const top = P.st.moveSpeed * P.st.sprint * P.speedMult() * P.S.mult.get('move'), k = vn / top;
  return k >= (first ? K.first : K.hard) ? Math.min(1, k) : 0;
}

// 零号的两幕都没有普通货。钥匙、配重和拖猫绳由关口自己接管，不能当作散货。
export const canSpill = (place) => place.kind === 'bank' || place.kind === 'special';
function wire(a, b, x, z, r) {
  const u = b.x - a.x, v = b.z - a.z, t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v || 1), 0, 1);
  return (x - a.x - u * t) ** 2 + (z - a.z - v * t) ** 2 < r * r;
}
// 传送带、水沟、绞盘绳能踩过去。吊车落箱、横移的两块地即使还空着也要留出来。
function reserved(G, S, x, z, r) {
  const m = G.map, b = m.belt;
  if (b && Math.abs(x - G.X(b.path[0][0])) < b.w / 2 + r && z > G.Z(b.end[1]) - r - K.pile && z < G.Z(b.path[0][1]) + r) return true;
  if (b && Math.abs(x - G.X(b.end[0])) < K.bin + r && (Math.abs(z - G.Z(b.end[1])) < K.pile + r || b.back && Math.abs(z - G.Z(b.back[1])) < K.pile + r)) return true;
  if (G.floorAt(x, z) === ' ') return true;
  if (m.crane) { // 水沟边留出整件货的宽度
    for (let i=G.CX(x-r); i<=G.CX(x+r); i++) for (let j=G.CZ(z-r); j<=G.CZ(z+r); j++) if (G.at(i,j)==='w') return true;
  } else if (G.at(G.CX(x), G.CZ(z)) === 'w') return true;
  if (!S) return false;
  for (const d of S.heavy?.drag || []) { let a = d.s; for (const q of d.path) { if (wire(a, q, x, z, r)) return true; a = q; } }
  const h = S.player.held;
  if (h?.kind === 'hook') { let a = S.player.pos; for (let i = h.path.length - 1; i >= 0; i--) { if (wire(a, h.path[i], x, z, r)) return true; a = h.path[i]; } }
  return false;
}
function clear(G, S, x, z, r) {
  if (G.front && z < G.front.z + r || G.isYard(x, z) || !G.free(x, z, r) || reserved(G, S, x, z, r)) return false;
  for (const s of G.solids) if ((s.tag === 'door' || s.tag === 'gate' || s.tag === 'turn' || s.tag === 'lock' || s.tag === 'cbox') && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return false;
  return true;
}

/** 沿法线扇形散开。绕开门线、外院、柜台和地牛。退到脚边也没有地方放就不松手。 */
export function landing(G, p, angle, dist, big, used = [], S = null) {
  const r = big ? K.big : K.step;
  for (const d of [dist, K.near, K.near / 2, 0]) for (let j = 0; j < K.turns; j++) {
    const a = angle + Math.ceil(j / 2) * (j % 2 ? 1 : -1) * Math.PI * 2 / K.turns, x = p.x + d * Math.sin(a), z = p.z + d * Math.cos(a);
    if (!clear(G, S, x, z, r) || !G.los(p.x, p.z, x, z, K.margin)) continue;
    if (used.some((q) => Math.hypot(x - q.x, z - q.z) < K.spread)) continue;
    return { x, z, a };
  }
  return null;
}

/** 只有真的松了手才进冷却。大件保留现有的成色、模型和插件记号，金塔的塔顶留给捆货绳自己管。 */
export function spill(C, nx, nz, force) {
  const S = C.S, P = S.player, h = P.held, p = P.pos, first = !!S.api.coach, big = h?.kind === 'art' || h?.kind === 'relic', bar = h?.kind === 'stack' && !h.top, sack = h?.kind === 'sack';
  // 这一下已经按撞击算过了，别再把同一帧的急停当作金塔失衡。
  if (force && bar && canSpill(S.run.place)) h.brace = S.t + K.catch;
  if (!force || S.phase !== 'play' || C.nextSpill > S.t || !canSpill(S.run.place) || P.grab || h?.drive || big && force < K.heavy) return 0;
  const n = big ? 1 : amount(P, force, first, S.run.kit.has.strap), used = [], a = Math.atan2(nx, nz);
  const few = P.bag.length >= K.few ? 1 : 0; let room = Math.max(few, P.bagSlots * K.share), left = Math.max(few, Math.floor(P.bag.length * K.share)), gold = bar ? Math.min(h.bars.length, Math.ceil(h.bars.length * K.share)) : 0;
  // 特殊地点常要在机器、箱门旁停手。单件优先落在一步内，免得为捡一件又误踩开关。成把撒时照原来的扇形。
  const close = big || n === 1 && S.run.place.kind === 'special';
  for (let i = 0; i < n; i++) {
    const end = landing(S.grid, p, a + (i - (n - 1) / 2) * K.fan, close ? K.near : lerp(K.near, K.far, (i + 1) / n), big, used, S); if (!end) break;
    let it, obj;
    if (big) { it = h.item; obj = { type: it.type, mesh: h.mesh }; P.held = null; }
    else if (sack && !i) { const q = C._offShoulder(); it = q.it; obj = q.h; }
    else if (gold > 0) {
      const q = h.bars.pop(); it = q.it; obj = q.h; S.items.tint(obj, null); gold--;
      h.tx = h.tz = h.vx = h.vz = 0; if (!h.bars.length && !h.pend) P.held = null;
    } else {
      if (!left) break; const j = P.bag.findLastIndex((b) => !b.rolled && bagOf(b) <= room); if (j < 0) break;
      it = P.unstow(j); room -= bagOf(it); left--;
    }
    const coin = it.type === 'coin', fly = K.fly + i * K.stagger, hold = fly + (coin ? K.roll : K.hop);
    const l = C._drop(it, 'bump', p.x, K.lift, p.z, 0, 0, 0, { h: obj, yaw: big ? P.yaw : end.a, hold, spin: 0 });
    l.spill = { ...end, x0: p.x, z0: p.z, fly, big, coin, yaw: l.yaw }; used.push(end); S.take.returning.add(it);
  }
  if (!used.length) return 0;
  C.hush(); C.spilled = (C.spilled || 0) + used.length; C.nextSpill = S.t + (first ? K.easyGap : K.gap); P.bump.reach = K.catch;
  S.floatP(L(`掉了 ${used.length} 件！`, `Dropped ${used.length}!`), 'bad', K.word); return used.length;
}

// 落地前最后一点空位也被绳或货占了，找离原落点最近、从人这边还能走到的空地。只在这一次兜底时寻路。
function nearby(S,l) {
  const G=S.grid, P=S.player.pos, r=l.spill.big?K.big:K.step, f=G.distField(P.x,P.z,K.step);
  let best=null, d=Infinity;
  for(let i=0;i<G.W;i++) for(let j=0;j<G.H;j++) {
    const x=G.X(i), z=G.Z(j), s=(x-l.x)**2+(z-l.z)**2;
    if(s>=d || !clear(G,S,x,z,r) || !Number.isFinite(G.dist(f,x,z))) continue;
    d=s; best={x,z};
  }
  return best;
}

/** 翻两圈，落地弹一次。钱袋接着滚，大件只歪一下。落地前再查一遍，防止门刚好关上。 */
export function tumble(I, l) {
  const S = I.S, q = l.spill, u = Math.min(1, l.t / q.fly), b = clamp((l.t - q.fly) / K.hop, 0, 1), t = q.coin ? clamp((l.t - q.fly) / K.roll, 0, 1) : b;
  const f = q.coin ? (u + t) / 2 : (u * q.fly + b * K.hop) / (q.fly + K.hop);
  l.x = lerp(q.x0, q.x, f); l.z = lerp(q.z0, q.z, f); l.y = K.lift * (1 - u) + 4 * (q.big ? K.bounce : K.arc) * u * (1 - u) + 4 * K.bounce * b * (1 - b);
  l.pitch = q.big ? -K.margin * Math.sin(u * Math.PI) : Math.PI * 4 * (q.coin ? t : u); l.yaw = q.yaw + (q.big || q.coin ? 0 : u * Math.PI);
  if (u === 1 && !q.hit) {
    q.hit = true; const name = q.coin ? 'land' : l.type === 'gold' ? 'goldfall' : q.big ? 'drop' : 'paperflip'; S.audio.play(name);
    if (q.coin) { S.audio.play('sack', { delay: K.hop }); S.fx.emit('coin', l, K.coins); }
  }
  if (t === 1) {
    if (!clear(S.grid, S, l.x, l.z, q.big ? K.big : K.step) || !S.grid.los(q.x0, q.z0, l.x, l.z, K.margin)) {
      const end = landing(S.grid, { x: q.x0, z: q.z0 }, q.a, K.far, q.big, [], S) || landing(S.grid, S.player.pos, q.a, K.far, q.big, [], S) || nearby(S,l);
      if (end) { l.x = end.x; l.z = end.z; } else { I._settle(l); return; }
    }
    l.rest = true; l.pitch = 0; l.hold = 0; I._landed(l);
  }
  I.place(l.h, l.x, l.y, l.z, l.yaw, l.pitch);
}

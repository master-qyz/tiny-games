// 快递箱有自己的随机数。排箱子不动导演的名单，开箱也不影响下一辆车从哪儿来。
import { clamp } from '../core/util.js';
import { PARCEL as K } from '../data/tune.js';

const IDS = ['banana', 'pepper', 'goose', 'spring', 'magnet'];
const block = (k) => k === 'spikes' || k === 'copcar' || k === 'barricade' || k === 'barrier' || k === 'cont';
export const chasing = p => !p.away && !p.gone && p.mode !== 'wreck' && p.mode !== 'parked' && p.mode !== 'halt';

export function choose(E, used, rng, reserve = false) {
  const v = E.van, end = v.s + K.ahead * E.vRef;
  let behind = false, jump = false;
  for (const p of E.police.list) if (chasing(p) && p.s < v.s && p.s >= v.s - K.behind && p.slip <= 0) { behind = true; break; }
  for (const o of E.plan.items) { if (o.s > end) break; if (o.s > v.s && block(o.kind)) { jump = true; break; } }
  for (const o of E.obs.list) if (o.s > v.s && o.s < end && !o.dead && block(o.kind)) jump = true;
  // 先从还没拆到过的里抽，没得挑才重样。身后没人时把三件往后扔的都留着。
  let pick, total = 0;
  for (let i = 0; i < 2 && !pick; i++) for (const k of IDS) {
    if ((!i && used.has(k)) || (!behind && k !== 'spring' && k !== 'magnet') || (reserve && k === 'banana')) continue;
    const weight = (k === 'magnet' && E.run.lost >= K.lost * E.gross || k === 'spring' && jump) ? K.boost : 1;
    total += weight; if (rng() * total < weight) pick = k;
  }
  return pick;
}

function clear(E, s, x) {
  for (const it of E.plan.items) {
    const d = it.s - s; if (d > K.goods) break;
    if (it.kind === 'warn' || d < -K.goods) continue;
    if (it.kind === 'repair' || it.kind === 'nitro') return false;
    if (d < -K.approach || d > K.exit) continue;
    if (it.kind === 'stay' || it.kind === 'crosser' || it.kind === 'copcar' || it.kind === 'spikes' || it.kind === 'ramp' || !E.obs.pools[it.kind]) return false;
    if (Math.abs(it.x - x) < K.clear + E.obs.hw(it.kind) * (it.scale || 1)) return false;
  }
  return true;
}

export function parcels(E, r, teach) {
  const v = E.vRef, first = r.range(...K.first) * v, end = Math.min(E.plan.body, E.fin.trig) - v * K.last, n = r.int(...K.boxes), gap = (end - first) / (n - 1), out = [];
  let last = first;
  for (let i = 0; i < n; i++) {
    // 先占位，等提示真的播完才把这只箱子空投到车头前。开得快慢都能撞到。
    if (teach && i === 1) { out.push({ lesson: true, s: Infinity, x: 0 }); continue; }
    const at = first + i * gap + (i ? gap * r.range(-K.jitter, i === n - 1 ? 0 : K.jitter) : 0);
    const side = r.chance(.5) ? -1 : 1, off = r.range(...K.side), lo = i ? last + v * K.spacing : v * K.first[0], hi = i ? end - (n - 1 - i) * v * K.spacing : K.latest * v;
    let found = false;
    for (let j = 0; j <= Math.ceil((hi - lo) / K.step) * 2 + 2 && !found; j++) {
      const s = clamp(at, lo, hi) + (j & 1 ? -1 : 1) * Math.ceil(j / 2) * K.step; if (s < lo || s > hi) continue;
      const w = E.track.half(s), x = side * clamp(w * off, K.offset, w - K.edge);
      for (const pos of [x, -x]) { const W=E.ways, l=W?.at(s,pos), dx=l?.side ? W.short.x : pos; if(W?.has(s) && (Math.abs(dx-W.clip(s,dx,K.edge,Math.sign(dx)))>.01 || l && l.events.some(e=>Math.abs(e.s-s)<K.step))) continue; if (clear(E, s, dx)) { out.push({ s, x: dx }); last = s; found = true; break; } }
    }
  }
  return out;
}

// 这里只读编排，不消耗警车和横街的随机数。位置是预计相遇点，不是开始表演的地方。
import { makeRng } from '../core/util.js';
import { LIFE as K, ROADSHOW } from '../data/tune.js';

const city = ['granny','delivery','dogs','chair','club','skate','gang','bots','bed','hotdog','birds','juggle','cat'];
const fast = ['gang','bed','chair','hotdog','bots'];
const heavy = new Set(['copcar','stay','spikes','ramp','cont','barrier','barricade','fallrock']);
export const town = z => z==='street'||!!K.step[z];
export function streetPlan(g) {
  if (g.rookie || g.run.plan.act || g.run.plan.mini || g.bare) return [];
  const r = makeRng(g.run.seed ^ 0x61fe), n = g.state.d.stat.runs, v = g.vRef, P = g.plan, b = g.big, hot = g.heat >= K.patrol.heat, route = g.route.key;
  const deck = route === 'highway' || route === 'canyon' ? fast : city, want = r.int(...K.acts), list = [], sites = [];
  const a = b?.id === 'city' ? b.at : b?.s0, end = b?.id === 'city' ? a + ROADSHOW.city[1]*v : b?.s1;
  for (let s = K.start*v; s < Math.min(g.fin.trig,P.body)-K.last*v; s += K.sample) {
    const zone = g.zoneAt(s), w = g.track.half(s);
    if (zone === 'tunnel' || zone === 'containers' || w < K.minAct || P.at(s).make || (b?.id && s > a-K.big*v && s < end+K.big*v)) continue;
    if (g.api.parcel?.boxes.some(x => Math.abs(x.s-s) < K.box*v)) continue;
    if (P.items.some(o => Math.abs(o.s-s) < v*(o.kind === 'crosser' ? K.cross : heavy.has(o.kind) ? K.block : 0))) continue;
    sites.push({s, zone, w, score: r()});
  }
  // 相邻两趟轮换头一出，余下再抽。高速只有带轮子的节目。
  const rest = deck.slice(), first = rest.splice(n%deck.length,1)[0], kinds = r.shuffle(rest); kinds.unshift(first);
  if (hot) kinds.splice(1,0,'patrol');
  for (const kind of kinds) {
    let best = null, score = -Infinity;
    for (const q of sites) {
      if (!town(q.zone) && !fast.includes(kind) && kind !== 'patrol') continue;
      if (kind === 'patrol' && (q.w < K.minPatrol || g.plan.police(q.s)<.5)) continue;
      if (kind === 'granny' && (q.w<K.minStop || P.blocked(q.s))) continue;
      let d = Infinity; for (const x of list) d = Math.min(d,Math.abs(x.s-q.s)/v);
      if (d < K.spacing) continue;
      const val = (!list.length ? -q.s : q.score) + Math.min(2,(d-K.spacing)*.3) - (P.blocked(q.s) ? .8 : 0);
      if (val>score) { score=val; best=q; }
    }
    if (best) list.push({s:best.s,kind,side:r()<.5 ? 1 : -1,happy:r()<K.goodMood,board:r()<.5});
    if (list.length===want) break;
  }
  const patrol=list.find(a=>a.kind==='patrol');
  if(patrol) patrol.fallback=deck.find(k=>!list.some(a=>a.kind===k) && k!=='granny') || 'bed';
  return list.sort((a,b)=>a.s-b.s);
}

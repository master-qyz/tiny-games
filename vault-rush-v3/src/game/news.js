// 《今日头版》：上一单登哪条标题、填什么字、怎么记账。纯函数。字在 data/headlines.js，画在 street/ui/paper.js，照片在 street/show/press.js
// 一期报纸（存进 street.news，只留最近 8 期）：{ id 哪条标题, no 第几单, v 填标题用的料, ad 第几条小广告, also 同一晚的另一件大事 }
// v 里存的是编号和数，不是写好的句子：换了语言，旧报纸跟着换
import { ADS, HEAD, HEADLINES, MAST } from '../data/headlines.js';
import { LAMP_TEN } from '../data/lamps.js';
import { LAMP } from '../data/tune/story.js';
import { TEXT } from '../data/kit.js';
import { isPlace, placeOf } from '../data/places.js';
import { PLAZA, SHOPS } from '../data/street.js';
import { STREET } from '../data/tune/street.js';
import { makeRng, money } from '../core/util.js';
import { L } from '../i18n.js';

const BIG = 8, WIDE = L(26, 36); // 多重算大事；标题最多几个字宽（中文一字算一，英文字母算半个），再长就换同组短一点的

/** 把上一单摘要翻成标题条件里用的那些事实：摘要里的原样都在，另外多出下面这几项 */
export function facts(save, snap) {
  const q = save.street.show, s = snap || {}, shop = q.find((x) => x.k === 'shop' && SHOPS[x.id] && !(x.id === 'noodle' && !x.from)), put = q.find((x) => x.k === 'plaza' && PLAZA[x.id]?.price);
  return {
    ...s, signs: s.signs || [], bust: !!(s.busted || s.roadBust), road: !!s.roadBust, special: !!s.place && isPlace(s.place) && placeOf(s.place).kind === 'special',
    first: s.no === 1 && !s.quit && !s.empty, wins: save.places[s.place]?.wins || 0, set: q.find((x) => x.k === 'set')?.id || null, home: !!save.story.home, lamp: q.some((x) => x.k === 'lamp'),
    mini: s.kind === 'mini' && s.ok ? save.story.finale.minis.at(-1) || null : null, decoy: !!s.jack?.decoy, top: s.crewTop || s.seat || null,
    opened: !!shop && !shop.from, raised: !!shop && shop.from > 0, placed: !!put, shop: shop?.id || null, put: put?.id || null,
  };
}
/** 标题里的空填什么 */
const stuff = (e, f) => ({ b: f.kitName || '', p: f.place || 'corner', n: e.n ? Math.round(f[e.n] || 0) : 0, m: Math.round(f.gross || 0), ...(f.notes && { notes:f.notes }), c: (e.c && f[e.c]) || f.top || 'rabbit', s: e.on === HEAD.plaza.on ? f.put : f.shop, out: f.ok ? f.pieces || 0 : 0, left: f.left || 0, ...((f.total > 0 || f.part || f.fake) && { some: 1 }) }); // some：没数件数，可也不是两手空空（失手留了六成、小活、车顶绑着大件回来的）
const fill = (pair, v) => L(...pair).replace(/\{(\w)\}/g, (_, k) => v[k] ?? '');
/** 编号换成名字。店和地点改过名、删掉了也不出错 */
function names(v = {}) {
  const at = placeOf(isPlace(v.p) ? v.p : 'corner'); return { b: v.b || L('快搬公司的人', 'The Movers'), p: at.name, t: at.trophy?.name || '', n: v.n, m: money(v.m || 0), c: TEXT[v.c]?.name || '', s: (SHOPS[v.s] || PLAZA[v.s])?.name || '' };
}
const wide = (s) => [...s].reduce((a, c) => a + (c > '\u2e80' ? 1 : .5), 0);

/** 一期报纸 → 要印的字：{ title, sub, cap, ad, also, no, shot }。认不出是哪条的（以后删了标题）返回 null */
export function words(ed) {
  const e = HEAD[ed?.id]; if (!e) return null; const v = ed.v || {}, n = names(v), k = HEAD[ed.also], out = v.out || 0;
  // 灯会号外复用挂灯照片，存数字，切换语言后往期头版也能重排。
  const lamps = e.id === 'lamp' && v.n;
  return { title: lamps ? L(`老街亮了 ${v.n} 盏，路灯申请休假`, `${v.n} Lamps Lit. Streetlights Request Leave`) : fill(e.t, n), sub: lamps ? L('猫老板批了，白天休。', 'The boss approved it. Daylight hours only.') : fill(e.sub, n), also: k ? fill(k.t, n) : '', no: L(...MAST.no).replace('{n}', Math.max(1, ed.no || 1)), shot: e.shot, ad: L(...(ADS[ed.ad] || ADS[0]).t), cap: fill(out ? MAST.cap : e.shot === 'street' || v.some ? MAST.plain : MAST.none, { ...n, n: out, k: v.left || 0 }) };
}

/**
 * 挑一条。大事（w 8 以上）没登过的必登，两件大事撞在一晚，小的那件登在边栏；别的从最重的一组抽，最近 8 期登过的不抽，全登过就降一级，实在没有就登隔得最久的那条
 * 只看不记；登了没有由 publish 记。→ 一期报纸 { id, v, shot, … } | null
 */
export function pickHeadline(d, snap, rng = makeRng(((snap?.seed | 0) ^ Math.imul((snap?.no | 0) + 1, 0x9e3779b1)) >>> 0)) {
  if (!snap) return null; const f = facts(d, snap), once = new Set(d.street.once), old = d.street.news.slice(-STREET.newsKeep).map((x) => x.id), big = (e) => e.w >= BIG && !e.rep;
  const ok = HEADLINES.filter((e) => (big(e) ? !once.has(e.id) : true) && e.on(f)), must = ok.filter(big), rest = ok.filter((e) => !big(e)), short = (e) => wide(fill(e.t, names(stuff(e, f)))) <= WIDE;
  let e = null, also = null; if (must.length) { const top = must.filter((x) => x.w === must.reduce((a, y) => Math.max(a, y.w), 0)); e = rng.pick(top); also = must.filter((x) => x !== e).sort((a, b) => b.w - a.w)[0] || null; } // 大事
  for (const w of e ? [] : [...new Set(rest.map((x) => x.w))].sort((a, b) => b - a)) { const all = rest.filter((x) => x.w === w && !old.includes(x.id)), fit = all.filter(short); if (all.length) { e = rng.pick(fit.length ? fit : all); break; } }
  e ||= rest.sort((a, b) => old.lastIndexOf(a.id) - old.lastIndexOf(b.id))[0]; if (!e) return null;
  const n = f.lamp && LAMP_TEN.includes(snap.lamp) && d.lamps[snap.lamp] === snap.no && LAMP_TEN.filter((id) => d.lamps[id]).length;
  const issue = n && !(n % LAMP.issue); if (issue) { if (big(e)) also = e; e = HEAD.lamp; }
  const no = snap.no || d.stat.runs || 1, ads = ADS.map((_, i) => i).filter((i) => (ADS[i].tier || 1) <= d.street.tier); return { id: e.id, no, v: issue ? { ...stuff(e, f), n } : stuff(e, f), shot: e.shot, ad: ads[no % ads.length], ...(also && { also: also.id }) };
}

const printed = new WeakSet(); // 哪几张已经印过了：演到一半跳过、重进街，都只记一次
/** 印出来：记进最近几期，大事划掉。同一张叫几次都只算一次 */
export function publish(state, ed) {
  if (!ed || printed.has(ed)) return ed; printed.add(ed); const s = (state.d ?? state).street, { shot, ...x } = ed; void shot;
  s.news = [...s.news, x].slice(-STREET.newsKeep); for (const id of [x.id, x.also]) if (HEAD[id]?.w >= BIG && !s.once.includes(id)) s.once.push(id); return ed;
}

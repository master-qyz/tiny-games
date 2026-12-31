// 战书：把刚打的那一单抄成 25 个字发给朋友，他打同一家、同一副牌、同一套条件，看谁搬得多。不联网。
// 短码里只有牌面、带的道具和成绩，没有名字，没有任何个人信息；不给钱、不算单数、不推进度，所以抄一百封也刷不出东西。
// 一个字 5 位，25 个字 125 位，按 FORM 的次序一格一格排，最后 10 位是校验：错一个字、相邻两个字换位一定认得出。
// 写之前先照短码重发一副，和真打的那副逐件比，一样才许写（canWrite），所以朋友拿到的牌不会错。
// 改了发牌规则（game/deal.js）、价钱、地图、下面几张次序表里已有的次序：data/tune/story.js 的 WAR.ver 加一。旧的照样能打，只是提醒一句牌可能不一样。
import { MAPS } from '../data/maps/index.js';
import { TIER_RULES, TREATS } from '../data/chapters.js';
import { ready } from '../data/ready.js';
import { SHOPS, SHOP_IDS } from '../data/street.js';
import { WAR } from '../data/tune.js';
import { clamp, money } from '../core/util.js';
import { listPlans } from './layout.js';
import { build } from './deal.js';
import { fairGear, mult, par } from './eco.js';
import { fresh } from './fresh.js';
import { fix } from './kit.js';
import { grossOf } from './settle.js';

// ---------- 次序表：位置就是短码里的号，只许往后加 ----------
const words = (s) => s.split(' ');
export const BANKS = words('corner savings jewel central museum reserve');
export const LISTS = words('plain payday gold coin box art big');
export const EVS = words('blackout sprinkler armored');                  // 只比银行这一段，路上的突发不用抄
export const JOBS = words('forty encore silent twotrips twelve');
// 老战书的位号不挪。读到退役道具时合并到店里现有的大家伙。
const BITS = words('jack trailer twin vacuum wok score tramp tray strap skates hammer horn dyna cape ticker hoodie paws steth uniform roadster loupe whistle');
const OLD = { score:'wok',strap:'tray',dyna:'hammer' };
export const BAG = BITS.filter((id) => !OLD[id]);
export const MATES = words('rabbit bear raccoon hacker driver');
/** [地点, 第几章, 第几档] 一共 63 种：老银行跟着你涨价，抄上第几章，两边看到的钱才是同一个数 */
const SPOTS = BANKS.flatMap((p, i) => [1, 2, 3, 4, 5, 6].filter((ch) => ch > i).flatMap((ch) => [1, 2, 3].map((t) => [p, ch, t])));
/** [能出哪几种坏牌, 一定发到的那张] 一共 20 种：头一回教坏牌的那晚一定发到它，不抄下来就不是同一副 */
const BADS = ['', 'W', 'E', 'M', 'WE', 'WM', 'EM', 'WEM'].flatMap((b) => [null, ...b].map((m) => [b, m]));
/** 每一格占几位 */
const FORM = Object.entries({ ver: 4, spot: 6, seed: 28, card: 8, bad: 5, locks: 1, cut: 3, last: 2, items: 22, crew: 5, seat: 3, std: 1, pts: 14, secs: 10, grabs: 2, job: 1 });
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', MAX = Object.fromEntries(FORM.map(([k, n]) => [k, 2 ** n - 1]));
export const CODE = { len: 25, abc: ABC, grabs: MAX.grabs /* 被抓次数最多写到几，再多也是它：给人看时要说“以上” */ };

// ---------- 25 个字 ↔ 一格一格的数 ----------
/** 10 位校验（x¹⁰+x⁹+x⁵+x⁴+x+1）：连着错 10 位以内都认得出，正好是相邻两个字 */
function crc(bits) { let r = 0x2a5; for (const b of bits) { const x = (r >> 9) ^ +b; r = (r << 1) & 0x3ff; if (x & 1) r ^= 0x233; } return r; }
const bin = (v, n) => v.toString(2).padStart(n, '0'), five = (s) => s.match(/.{5}/g);
const pack = (o) => { const b = FORM.map(([k, n]) => bin(o[k], n)).join(''); return five(five(b + bin(crc(b), 10)).map((x) => ABC[parseInt(x, 2)]).join('')).join('-'); };
/** 校验对得上才返回那一格格的数，不然 null */
function unpack(s) { const b = [...s].map((c) => bin(ABC.indexOf(c), 5)).join(''), body = b.slice(0, -10); if (crc(body) !== parseInt(b.slice(-10), 2)) return null; let i = 0; return Object.fromEntries(FORM.map(([k, n]) => [k, parseInt(body.slice(i, (i += n)), 2)])); }
const mask = (list, all) => all.reduce((a, id, i) => a + (list.includes(id) ? 2 ** i : 0), 0), unmask = (n, all) => all.filter((_, i) => Math.floor(n / 2 ** i) % 2);

// 第三版借用退役道具的三位记图号。司机不会同时下车，所以伙计栏里他自己的那一位可以记翻面。
// 旧版按旧道具表读。战书传来传去只要原短码，不给战书和存档加字段。
const retired = Object.keys(OLD);
const floorBits = (k) => mask(unmask(k >> 1, retired), BITS);
function floorOf(o, place) {
  if (o.ver < 3) return null;
  const index = mask(unmask(o.items, BITS), retired) * 2 + ((o.crew >> o.seat) & 1);
  return listPlans(place)[index];
}

// ---------- 牌面 ----------
const jacks = (map) => map.rooms.filter((r) => r.jack).map((r) => r.id), cutsOf = (p) => MAPS[p].cuts.map((c) => c.id);
/** 今晚怎么打：盖在 planNight 的结果上。规矩全当教过，锁门、断路、坏牌照写战书那晚的 */
const planFor = (w) => ({ beat: null, treat: null, on: ['cover', 'alarm', 'relic', ...(w.ch > 1 ? ['kick'] : []), ...(w.cut ? ['cut'] : []), ...(w.locks ? ['locks'] : []), ...TIER_RULES[w.place].slice(0, w.tier - 1)], locks: w.locks ? 2 : 0, cuts: !!w.cut, cutAt: null, badOk: w.bad, must: w.must, jackAt: null, jackOff: false, fixed: null });
/** 上一晚的两样记忆：镇店货在哪间；断的是哪处（w.cut = 从第几处起轮，所以是它前面那处） */
const memory = (w) => { const c = cutsOf(w.place); return { last: w.last, lastCut: w.cut ? c.at(w.cut - 2) : null }; };
const deal = (w) => build(w.place, { layout: w.layout, plan: planFor(w), seed: w.seed, night: w.manifest, ...memory(w), relic: null, tier: w.tier });
const face = (h) => JSON.stringify([h.items.map((i) => [i.type, i.cx, i.cz, i.yaw, i.n, i.value, i.fake]), h.rooms.map((r) => [r.id, r.card, r.key, r.nap, r.trap]), h.locks, h.trophyRoom, h.cutOrder]);
const KNOWN = ['cover', 'alarm'];
/**
 * 从打完的一单里把牌面抄出来；这一单抄不成（特殊地点、大活、小活、灯会、有老物件、连环劫、头几单的固定牌）返回 null。
 * 上一晚镇店货在哪间，run 里没有，拿能放镇店货的几间挨个试，发出来逐件一样的就是它
 */
function copy(run) {
  const { place, plan: p, hand, night, tier } = run, ch = Math.min(run.ch, 6), map = MAPS[place.id]; if (!BANKS.includes(place.id) || !hand?.rooms?.length || !['bank', 'war'].includes(night.kind) || run.relic || run.chainN || p.big || p.mini || p.lamp || p.act || p.fixed || p.jackAt || !KNOWN.every((k) => p.on.includes(k)) || ch > 1 && !p.on.includes('kick')) return null;
  const w = { layout: hand.layout, place: place.id, ch, tier, seed: run.seed, manifest: night.manifest, ev: night.hits && EVS.includes(night.hint) ? night.hint : null, job: night.take ? night.bounty : null, bad: BADS.find(([b]) => b.length === p.badOk.length && [...b].every((c) => p.badOk.includes(c)))?.[0], must: p.must, locks: p.locks > 0, cut: cutsOf(place.id).indexOf(hand.cutOrder[0]) + 1, last: null };
  if (w.bad === undefined || !SPOTS.some(([a, b, t]) => a === w.place && b === ch && t === tier)) return null; const want = face(hand);
  for (const last of [null, ...jacks(map)]) if (face(deal({ ...w, last })) === want) return { ...w, last }; return null;
}
/** 这一单的成绩，只看银行那一段：总价是这家“一般人一单”的千分之几、几秒开走、被抓几次、委托做成没有。被抓走、空车都是 0 */
// 战书只能在银行比，出题的人也只算车厢里的货。
export function scoreOf(run) { const out = run.busted || run.quit || !(run.par > 0) ? 0 : Math.round((grossOf(run.over ? { ...run, cargo:run.cargo.filter(c => !c.roof), spilled:null } : run) * run.mult / run.par) * 1000); return { pts: clamp(out, 0, MAX.pts), secs: clamp(Math.round(run.used), 0, MAX.secs), grabs: clamp(run.grabs | 0, 0, MAX.grabs), job: !!(run.night.take && run.jobOk) }; }

/** 这一单写成短码：'268PX-TRWM7-…'；写不成返回 ''。只读 run，不碰存档 */
export function writeWar(run) {
  const w = copy(run); if (!w) return ''; const s = scoreOf(run), K = run.kit, crew = K.crew.filter((c) => !c.seat).map((c) => c.id), seat = K.crew.find((c) => c.seat)?.id || 'rabbit', k = Math.max(0, listPlans(w.place).indexOf(w.layout));
  return pack({
    ver: w.layout ? WAR.ver : 2, spot: SPOTS.findIndex(([a, b, t]) => a === w.place && b === w.ch && t === w.tier), seed: w.seed, card: LISTS.indexOf(w.manifest) * 24 + (EVS.indexOf(w.ev) + 1) * 6 + JOBS.indexOf(w.job) + 1,
    bad: BADS.findIndex(([b, m]) => b === w.bad && m === w.must), locks: +w.locks, cut: w.cut, last: jacks(MAPS[w.place]).indexOf(w.last) + 1, items: mask(K.items, BITS) | floorBits(k), crew: mask(crew, MATES) | ((k & 1) << MATES.indexOf(seat)), seat: MATES.indexOf(seat), std: +!!run.warOf, pts: s.pts, secs: s.secs, grabs: s.grabs, job: +s.job,
  });
}
/** 这一单能不能写成战书：得手的普通银行夜，照短码重发一遍逐件相同。结算时为真才把短码推进 save.recent */
export const canWrite = (run) => !!run.ok && !run.warOf && run.night.kind === 'bank' && !!copy(run);

/**
 * 认短码。整句话贴进来也行；空格、横线、大小写、全角都不管，O 认成 0，I、L 认成 1。
 * → { ok, err: 'len' 字数不对 | 'char' 有个字不该有（bad 是哪个）| 'sum' 抄错了 | 'new' 新版写的 | 'soon' 那家还没开, old 旧版写的, got 认出来的那些字, n 几个, bad, war }
 * war = { code, place, ch, tier, seed, manifest, ev, job, bad, must, locks, cut, last, kit:{ items, crew, seat }, std 用的是标准装备, score:{ pts, secs, grabs, job } }
 */
export function readWar(text) {
  const all = String(text ?? '').normalize('NFKC').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1'), bits = all.split(/[^0-9A-Z]+/).filter(Boolean), no = (err, o) => ({ ok: false, err, old: false, n: CODE.len, bad: '', got: '', war: null, ...o }); let miss = null, whole = '';
  for (let i = 0; i < bits.length; i++) { let s = ''; for (let j = i; j < bits.length && s.length < CODE.len; j++) s += bits[j]; if (s.length !== CODE.len) continue; whole = s; const o = s.includes('U') ? null : unpack(s), r = o && open(o, s, no); if (r?.ok) return r; if (r && r.err !== 'sum') miss ||= r; /* 前面那半句话碰巧对上校验：不算，接着往后找 */ }
  const run = likely(all, whole), bad = [...run].find((c) => !ABC.includes(c)); if (miss?.got === run) return miss;
  return bad ? no('char', { bad, n: run.length, got: run }) : run.length !== CODE.len ? no('len', { n: run.length, got: run }) : no('sum', { got: run });
}
/** 没有一段对得上时，挑最像码的那段填给人看：先看横线连着的一长串，再看末尾正好凑够 25 个的几段（那句话里码在最后），都没有才拿最长的一段 */
function likely(all, whole) {
  const most = (re) => (all.match(re) || []).map((s) => s.replace(/[^0-9A-Z]/g, '')).sort((a, b) => b.length - a.length)[0] || '', dash = most(/[0-9A-Z]+(?:[-\u2010-\u2015][0-9A-Z]+)+/g);
  return dash.length > CODE.len / 2 ? dash : whole || most(/[0-9A-Z][0-9A-Z\s\-\u2010-\u2015]*/g);
}
/** 校验过了的 → 一封战书 */
function open(o, got, no0) {
  const no = (err) => no0(err, { got }), code = five(got).join('-'); if (o.ver > WAR.ver) return no('new'); const [place, ch, tier] = SPOTS[o.spot] || [], [bad, must] = BADS[o.bad] || [], list = Math.floor(o.card / 24), ev = Math.floor((o.card % 24) / 6), job = o.card % 6, J = place ? jacks(MAPS[place]) : [];
  if (!place || floorOf(o, place) === undefined || bad === undefined || !LISTS[list] || !MATES[o.seat] || !o.seed || o.last > J.length || o.cut > cutsOf(place).length) return no('sum'); /* 不是我们写的 */ if (!ready('place', place)) return no('soon');
  const seat = MATES[o.seat]; return { ok: true, err: null, old: o.ver < WAR.ver, n: CODE.len, bad: '', got, war: { code, place, ch, tier, seed: o.seed, manifest: LISTS[list], ev: EVS[ev - 1] || null, job: JOBS[job - 1] || null, bad, must, locks: !!o.locks, cut: o.cut, last: J[o.last - 1] || null, kit: { items: [...new Set(unmask(o.items,BITS).filter((id) => o.ver < 3 || !OLD[id]).map((id) => OLD[id] || id))], crew: unmask(o.crew, MATES).filter((id) => id !== seat), seat }, std: !!o.std, score: { pts: o.pts, secs: o.secs, grabs: o.grabs, job: !!o.job } } };
}

// ---------- 接战书那一晚 ----------
/** 战书只比银行里搬了多少。把千分比按出题那一章还原成票面，红纸和开场提示都能跟车上货值直接比 */
export const cashOf = (war, score = war.score) => Math.round((score.pts / 1000) * par(war.place, war.tier, war.ch) / mult(war.place, war.tier, war.ch));
/** 照他那一单开局：{ card, opt } 直接交给 game.startRun / createRun。own = 用我自己口袋里的，不然用他的 */
export function warRun(war, save, own = false) {
  const map = war.code && floorOf(unpack(war.code.replaceAll('-', '')), war.place), m = money(cashOf(war)), k = own ? fix(save, save.kit.sets[save.kit.cur]) : war.kit, use = { name: own ? k.name || '' : '', items: k.items, crew: k.crew, seat: k.seat };
  return {
    card: { id: 'war:' + war.place, place: war.place, kind: 'war', tier: war.tier, manifest: war.manifest, seed: war.seed, hint: war.ev, hits: !!war.ev, bounty: war.job, pay: 0, script: null },
    opt: { take: !!war.job, force: { map, ch: war.ch, tier: war.tier, kit: true, relic: null, plan: { ...planFor(war), say: [`他搬了 ${m}，看你的`, `They got away with ${m}. Beat that`] }, war: { ...war, own: !!own, use, had: Object.keys(save.seen) } } },
  };
}
/** 接战书那晚的底子（run.js 用）：一份干净的存档，装备、店、技能都按写战书那一章的普通人配，不看各自升了多少；上一晚的两样记忆照抄，发出来才是同一副牌 */
export function warBase(war) {
  const d = fresh(0), m = memory(war); d.stat.runs = 1; d.story.ch = war.ch; d.gear = fairGear(war.ch); for (const k in d.tal) d.tal[k] = WAR.tal[war.ch - 1];
  for (const id of SHOP_IDS) if (ready('shop', id)) d.street.shops[id] = Math.max(d.street.shops[id], SHOPS[id].two < war.ch ? 2 : SHOPS[id].open < war.ch ? 1 : 0);
  d.skill.has = TREATS.filter((t) => t.id.startsWith('skill.') && t.ch <= war.ch && ready('treat', t.id)).map((t) => t.id.slice(6)); d.kit.sets[0] = { ...war.use }; if (m.last) d.hand.last[war.place] = m.last; if (m.lastCut) d.hand.cut[war.place] = m.lastCut; return d;
}
/** 比成绩：总价高的赢，差不到 WAR.close 看谁快。rows 三行，better 1 = 我好、-1 = 他好、0 = 一样 */
export function judge(mine, his) {
  const by = (k, up) => Math.sign(up ? mine[k] - his[k] : his[k] - mine[k]) || 0, near = Math.abs(mine.pts - his.pts) <= Math.max(mine.pts, his.pts) * WAR.close;
  return { win: near && mine.pts > 0 ? by('secs') : by('pts', 1), rows: [['cash', 'pts', 1], ['secs', 'secs'], ['grabs', 'grabs']].map(([id, k, up]) => ({ id, mine: mine[k], his: his[k], better: id === 'secs' && !mine.pts !== !his.pts ? (mine.pts ? 1 : -1) /* 什么都没带出来的，跑得快不算好 */ : by(k, up) })) };
}

// ---------- 存档：save.wars = [{ code, mine:{ pts, secs, grabs, job, own 用自己口袋打的, code 回信 } | null, at }]，新的在最后 ----------
/** 这一封我最好的成绩。存档可能是导进来的，数不全就当没打过 */
export const mineOf = (W) => (['pts', 'secs', 'grabs'].every((k) => Number.isFinite(W?.mine?.[k])) ? W.mine : null);
/** 街上那张红纸贴出来没有：做成过一次大活 */
export const warOpen = (save) => ready('page', 'war') && Object.keys(save.story.got).length > 0;
/** 接下一封，记在最后面；再接同一封只挪位置，成绩留着 */
export function takeWar(save, war, now = Date.now()) { const old = save.wars.find((w) => w.code === war.code), W = { code: war.code, mine: mineOf(old), at: now }; save.wars = [...save.wars.filter((w) => w !== old), W].slice(-WAR.keep); return W; }
/** 头一回才说的那些：破门、搬法、道具、老物件。战书里看过的不算，留到自己真碰上那天再说一遍 */
const TOLD = /^(bk\.|kit\.|rl\.|m_)/;
/** 把战书里头一回看的那些从存档里抹掉。had 是出发前就看过的。打完在 endWar 里叫，打到一半关了网页在 settle.resumeOut 里叫 */
export function forget(save, had) { if (Array.isArray(had)) for (const k in save.seen) if (TOLD.test(k) && !had.includes(k)) delete save.seen[k]; }
/** 打完了（main.warDone 叫）：留最好的一次。中途退出什么都不记，返回 null → { war, mine 这一次, best 是不是最好的一次, win, rows } */
export function endWar(save, run, now = Date.now()) {
  const war = run.warOf; forget(save, war.had); if (run.quit) return null; const s = scoreOf(run), mine = { ...s, own: !!war.own, code: s.pts > 0 ? writeWar(run) : '' }, W = takeWar(save, war, now), best = !W.mine || judge(mine, W.mine).win > 0; if (best) W.mine = mine; return { war, mine, best, ...judge(mine, war.score) };
}

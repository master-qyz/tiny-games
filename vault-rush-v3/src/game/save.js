// 存档：读、写、校验、迁移、备份、存档码、导出文件。纯函数，storage 只要有 getItem / setItem / removeItem 三个同步方法。
// 盘上存的是 slim 过的：和空档一样的字段不写，读的时候补回来。前两版的键只读，绝不写。
import { L } from '../i18n.js';
import { GEAR } from '../data/gear.js';
import { TALENTS } from '../data/talents.js';
import { SHOPS, PLAZA, RELICS, PARTS } from '../data/street.js';
import { SPECIALS } from '../data/special.js';
import { fix } from './kit.js';
import { ITEMS, CREW } from '../data/kit.js';
import { isPlace, placeNo } from '../data/places.js';
import { CASH, ECO, XP } from '../data/tune.js';
import { SCHEMA, fresh } from './fresh.js';
import { levelOf, spent } from './level.js';

export const KEY = 'vault-rush-save-v3', BAK = KEY + '-bak';
const OLD = ['vault-rush-save-v2', 'vault-rush-save-v1'], APP = 'vault-rush-3', ALWAYS = ['app', 'v', 'rev', 'seed', 'born', 'last'];
/** 第一版存档只有 37 大级：每样 [相当于现在第几级, 当年一级多少钱]。这张表冻住，以后调价别动它 */
const WAS = {
  backpack: [[1, 4, 8, 12], [3500, 25000, 40000, 95000]], gloves: [[1, 4, 7, 10], [5500, 25000, 60000, 150000]], exo: [[1, 4, 8, 12], [9000, 25000, 60000, 150000]], shoes: [[1, 4, 8], [11000, 40000, 95000]], jammer: [[1, 4, 8], [13000, 40000, 95000]],
  cargo: [[1, 4, 7, 10, 14], [8000, 25000, 60000, 95000, 150000]], engine: [[1, 3, 5, 8, 10], [14000, 25000, 40000, 60000, 150000]], armor: [[1, 3, 5, 8, 10], [15000, 25000, 40000, 60000, 150000]], nitro: [[1, 3, 5, 8], [25000, 40000, 60000, 95000]],
};
// 第二版小级价格和第三版货价倍率（千分数，按章、档）。只供旧档使用，不随平衡表改动。
const SMALL = {
  backpack: [1800,2500,3250,4250,6000,8000,10000,14000,19000,25000,32500,45000],
  gloves: [2500,3500,5000,7000,10000,15000,22500,30000,45000,65000],
  exo: [2500,3250,4250,5500,7500,9500,13000,17000,22500,30000,37500,50000],
  shoes: [3250,4750,7000,10000,15000,22500,32500,47500],
  jammer: [3000,4000,5500,7000,9500,12000,17000,22500,30000,40000],
  flash: [4000,7000,13000,22500,40000],
  vest: [6000,12000,25000,50000],
  cargo: [2500,3500,4500,5500,7500,9500,13000,16000,20000,27500,35000,47500,60000,80000],
  engine: [3500,4750,6500,9500,13000,18000,25000,35000,50000,70000],
  armor: [3000,4250,6000,8500,12000,17000,22500,32500,47500,65000],
  tires: [4500,7000,11000,18000,30000,45000],
  nitro: [5000,6500,9000,12000,16000,22500,30000,40000],
}, RATES = {
  corner: [[427,449,470],[385,404,423],[473,497,520],[599,629,659],[943,990,1037],[1311,1377,1442]],
  savings: [[311,326,342],[316,332,347],[303,318,334],[360,378,396],[560,588,616],[769,807,846]],
  jewel: [[273,287,301],[296,311,325],[360,377,395],[357,375,393],[553,580,608],[758,796,834]],
  central: [[347,365,382],[328,344,361],[368,386,405],[396,416,436],[470,493,517],[619,650,681]],
  museum: [[206,217,227],[150,157,165],[183,192,201],[217,228,239],[347,365,382],[388,407,426]],
  reserve: [[166,174,182],[164,172,180],[192,201,211],[221,232,243],[345,362,379],[458,481,503]],
  casino: [[382,401,420],[417,438,459],[474,498,521],[480,503,527],[707,743,778],[975,1023,1072]],
  mansion: [[289,304,318],[288,303,317],[400,420,440],[376,395,414],[567,595,624],[747,784,821]],
  mint: [[296,311,326],[310,326,341],[359,377,395],[385,404,423],[592,622,652],[767,805,843]],
  port: [[278,292,306],[302,317,332],[344,361,378],[357,375,393],[545,572,599],[716,752,788]],
}, FIRST = [0.168, 0.175, 0.182, 0.189];
// 盘上的版本在整轮迁移结束时才改。前三版直接按旧钱包换算，第四版已经有独立的货值和到手率。
function dollars(d) {
  const old = d.v < 4, wallet = old ? CASH : 1 / 10;
  const list = a => Array.isArray(a) ? a : [], st = d.street, s = d.stat, pay = list(s?.pay), rows = o => plain(o) ? Object.values(o) : [];
  const scale = (o, keys, k = wallet) => { if (plain(o)) for (const key of keys.split(' ')) if (Number.isFinite(o[key])) { const v = Math.round(o[key] * k); o[key] = Number.isSafeInteger(v) ? v : 0; } };
  // 报纸只有地点和单号，尽量用最近四十单补齐章、档。没有旧记录时按当前章一档估。
  const rate = x => {
    const no = int(x.no), id = typeof x.place === 'string' ? x.place : '', pot = int(d.relics?.home?.pot);
    if (id === 'corner' && no && FIRST[no - 1] && (!pot || no <= pot)) return FIRST[no - 1];
    const row = pay[pay.length - 1 - (int(s?.runs) - no)], match = Array.isArray(row) && row[1] === placeNo(id);
    return RATES[id]?.[int(x.ch || (match && row[0]) || d.story?.ch, 1, 6) - 1]?.[int(x.tier || (match && row[2]), 1, 3) - 1] / 1000 || 1;
  };
  function ticket(x) {
    if (!plain(x)) return;
    const k = old ? Math.max(CASH, ECO.FACE / rate(x)) : wallet;
    scale(x,'cash earned total net owe pay nearCash stuntCash best cost price'); scale(x,'gross lost retained',k);
    scale(x.cash,'before after'); scale(x.job,'v'); scale(x.prev,'total'); scale(x.prev,'lost',k);
    for (const b of list(x.bill)) scale(b,'v');
    for (const b of list(x.bonus)) scale(b,'v',b?.over ? wallet : k);
    for (const c of [...list(x.lines),...list(x.spilled),...rows(x.kitUse)]) scale(c,'value',k);
    if (old && x.gross > 0 && Number.isFinite(x.net)) {
      // 旧票逐项取整可能差几元，把尾差放回第一项，已经入账的总额不改。
      const lines = list(x.lines).filter(plain), sum = lines.reduce((v,c) => v + num(c.value),0) + list(x.bonus).reduce((v,b) => v + (!b?.over && Number.isFinite(b?.v) ? b.v : 0),0);
      if (lines.length) lines[0].value = num(lines[0].value) + x.gross - sum;
      x.retained = Math.round(Math.max(0,x.gross - num(x.lost)) * (Number.isFinite(x.kept) ? x.kept : 1));
      x.mult = Math.min(1, Math.round(CASH / k * 100) / 100);
    }
  }
  scale(d,'cash earned'); scale(d.seen,'up:back'); scale(st,'owe'); scale(s,'bestHaul');
  for (const p of rows(d.places)) scale(p,'best');
  for (const r of pay) if (Array.isArray(r) && Number.isFinite(r[3])) r[3] = num(Math.round(r[3] * wallet));
  for (const x of list(st?.show)) { ticket(x); ticket(x?.snap); scale(x,'v'); }
  ticket(st?.snap);
  for (const x of list(st?.news)) if (plain(x)) { scale(x,'v'); scale(x.v,'m',old ? ECO.FACE / rate({ no:x.no, place:x.v?.p }) : wallet); }
  for (const c of [...list(d.night?.cards),...list(d.chain?.cards),d.out?.card]) scale(c,'pay');
  scale(d.chain,'total pay cash'); // 现在的连环劫直接读 stat.pay
  // 工地在开工时已经付过钱。按旧二级价退一次，不动累计收入，也不重写上一单的余额。
  const lv = int(st?.shops?.noodle,0,3), work = list(st?.build).find(b => b?.k === 'shop' && b.id === 'noodle' && b.to === lv + 1);
  const paid = lv >= 2 ? 2 : work?.to;
  if (paid === 1 || paid === 2) {
    const i = paid - 1, price = SHOPS.noodle.price[i];
    d.cash = num(d.cash) + [32500,325000][i] - price;
    if (work && work.to === paid) for (const key of ['cost','price','paid']) if (Number.isFinite(work[key])) work[key] = price;
  }
  for (const w of list(d.wars)) scale(w,'best'); // 旧档的 best 是钱，新战书和短码的 pts 是比值
}
/** 从第 n 版升到 n+1 版：MIGRATE[n](d) 直接改 d（盘上那份，和空档一样的字段没写）。一级一级升，不跳级 */
const MIGRATE = {
  4: dollars, // 第三版的金额也留到这一步直接换，避免取整两次
  2: (d) => {
    const replace = { mitts:'wok', score:'wok', strap:'tray', dyna:'hammer' };
    for (const k of Array.isArray(d.kit?.sets) ? d.kit.sets : []) if (Array.isArray(k?.items)) k.items = [...new Set(k.items.map((id) => Object.hasOwn(replace, id) ? replace[id] : id))];
    if (plain(d.street)) for (const id in SHOPS) if (d.relics?.home?.[SHOPS[id].relic]) {
      if (!plain(d.street.returned)) d.street.returned = {};
      const when = d.street.returned[id] = int(d.relics.home[SHOPS[id].relic]); if (!when) continue;
      // 旧档里已经送到店的失物，以前没有借用回合，不能再卡在等借用上。
      if (id === 'noodle' || id === 'tea') {
        if (!plain(d.story)) d.story = {}; if (!plain(d.story.seen)) d.story.seen = {};
        const seen = d.story.seen, item = id === 'noodle' ? 'wok' : 'tray';
        seen['corner.' + item] ||= when; seen['new.' + item] ||= when; seen[id === 'noodle' ? 'relic' : 'corner.call'] ||= when;
      }
    }
  },
  // 装备从大级换成小级：外形、属性对到一样的那一级；按新价钱算亏了的退钱。轮胎当年跟着引擎走、钉刺带归钢板管，照着补上。打过的单补发经验
  1: (d) => {
    const g = plain(d.gear) ? d.gear : {}, n = (id) => int(g[id], 0, WAS[id][0].length), out = {}; let back = 0;
    for (const id of Object.keys(WAS)) { const k = n(id); if (!k) continue; const lv = WAS[id][0][k - 1], sum = (a, to) => a.slice(0, to).reduce((x, y) => x + y, 0); out[id] = lv; back += Math.max(0, sum(WAS[id][1], k) - sum(SMALL[id], lv)); }
    const tires = Math.max([0, 1, 2, 4, 5, 6][n('engine')], n('armor') > 1 ? 3 : 0); if (tires) out.tires = tires; d.gear = out; if (back) d.cash = num(d.cash) + back; if (int(plain(d.stat) ? d.stat.runs : 0)) d.seen = { ...(plain(d.seen) ? d.seen : {}), 'up:new': 1, ...(back && { 'up:back': back }) }; // 回街时弹一张小卡说清楚钱为什么多了（street/ui/unlock.js 的 upCard），再补上买装备、学技能两步指引
    const s = plain(d.stat) ? d.stat : {}, runs = int(s.runs), wins = int(s.wins, 0, runs); if (runs) d.xp = wins * 150 + (runs - wins) * 50;
  },
};

// ---------- 小工具 ----------
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), bad = (k) => k === '__proto__' || k === 'constructor' || k === 'prototype';
const num = (v, lo = 0, hi = Infinity) => (Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : lo), int = (v, lo, hi) => Math.floor(num(v, lo, hi));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), get = (s, k) => { try { return s?.getItem(k) ?? null; } catch { return null; } };
const put = (s, k, v) => { try { if (!s) return false; s.setItem(k, v); return true; } catch { return false; } }; // 沙箱里可能禁用存储，也可能配额满了
const json = (t) => { try { return JSON.parse(t); } catch { return null; } };
/** 去掉和空档一样的字段。表里没有的键（买过的摆设、去过的地点）原样留着 */
function slim(d, base = fresh(0), top = true) {
  const o = {}; for (const k of Object.keys(d)) {
    const v = d[k], b = base[k]; if (v === undefined) continue;
    if (top && ALWAYS.includes(k) || !(k in base)) o[k] = v;
    else if (plain(v) && plain(b)) { const s = slim(v, b, false); if (Object.keys(s).length) o[k] = s; }
    else if (!same(v, b)) o[k] = v;
  } return o;
}
/** 补缺：以空档为底，存的盖上去。类型对不上的用默认；默认是 null 的什么都收；数组整个换；没见过的键留着（新版本写的字段别弄丢） */
function merge(base, src) {
  for (const k of Object.keys(src)) {
    if (bad(k)) continue; const v = src[k], b = base[k];
    if (!(k in base) || b === null) base[k] = v;
    else if (plain(b)) { if (plain(v)) merge(b, v); }
    else if (Array.isArray(b) ? Array.isArray(v) : typeof v === typeof b && (typeof v !== 'number' || Number.isFinite(v))) base[k] = v;
  } return base;
}

// ---------- 校验 ----------
/** { id: 正数 } 的表：值不是数的、ok 说不认识的都删 */
const nums = (o, ok = () => true) => { for (const k of Object.keys(o)) if (!(Number.isFinite(o[k]) && o[k] > 0 && ok(k))) delete o[k]; };
const strs = (a, ok = () => true) => [...new Set(a.filter((x) => typeof x === 'string' && ok(x)))], objs = (a, ok = () => true) => a.filter((x) => plain(x) && ok(x)), has = (t) => (k) => Object.hasOwn(t, k);
const setOf = (s) => (plain(s) ? { ...s, name: typeof s.name === 'string' ? s.name.slice(0, 32) : '', items: strs(Array.isArray(s.items) ? s.items : [], has(ITEMS)), crew: strs(Array.isArray(s.crew) ? s.crew : [], has(CREW)), seat: typeof s.seat === 'string' && has(CREW)(s.seat) ? s.seat : 'rabbit' } : null);
/** 把数夹进合法范围，删掉不认识的东西。改坏的存档走到这里也不许抛错、不许留下 NaN */
function clamp(d) {
  d.cash = num(d.cash); d.earned = num(d.earned); d.rev = int(d.rev);
  for (const id of Object.keys(d.gear)) if (Object.hasOwn(GEAR, id)) d.gear[id] = int(d.gear[id], 0, GEAR[id].max); else delete d.gear[id];
  d.xp = int(d.xp); for (const id of Object.keys(d.tal)) if (Object.hasOwn(TALENTS, id)) d.tal[id] = int(d.tal[id], 0, TALENTS[id].max); else delete d.tal[id]; if (spent(d) > (levelOf(d.xp) - 1) * XP.points) for (const id in d.tal) d.tal[id] = 0; // 点数对不上的（改坏了、改了经验表）全退回来重点
  const st = d.street; nums(st.returned, has(SHOPS)); if (ITEMS[st.loan]?.size !== 2) st.loan = null; for (const id of Object.keys(st.shops)) if (Object.hasOwn(SHOPS, id)) st.shops[id] = int(st.shops[id], id === 'garage' ? 1 : 0, 3); else delete st.shops[id];
  for (const id of Object.keys(st.plaza)) { const p = st.plaza[id]; if (!Object.hasOwn(PLAZA, id) || !plain(p)) delete st.plaza[id]; else { p.at = int(p.at, 0, PLAZA[id].spots - 1); p.on = int(p.on); } }
  const seen = new Set(); st.build = objs(st.build, (b) => { // 工地对不上的（店不是“现在 +1”、摆设已经有了、重复的）拆掉退钱
    const shop = b.k === 'shop' && Object.hasOwn(SHOPS, b.id), T = shop ? SHOPS : b.k === 'plaza' && Object.hasOwn(PLAZA, b.id) ? PLAZA : null; if (!T) return false;
    const key = b.k + b.id, ok = !seen.has(key) && (shop ? b.to === st.shops[b.id] + 1 && b.to <= 3 : !st.plaza[b.id] && !!PLAZA[b.id].price); seen.add(key);
    if (ok) { b.at = shop ? 0 : int(b.at, 0, PLAZA[b.id].spots - 1); b.on = int(b.on); if (!shop) b.to = 1; } else d.cash += (shop ? T[b.id].price[b.to - 1] : T[b.id].price) || 0; return ok;
  });
  st.show = objs(st.show, (x) => typeof x.k === 'string').slice(0, 40); if (!plain(st.snap)) st.snap = null; st.owe = num(st.owe); st.idle = int(st.idle); st.tier = int(st.tier, 1, 5); st.visit = int(st.visit); st.fest = int(st.fest); st.once = strs(st.once); st.news = st.news.filter((x) => x !== null).slice(-8);
  for (const k of Object.keys(st.bought)) if (!Number.isFinite(st.bought[k])) delete st.bought[k];
  nums(d.relics.heard, has(RELICS)); nums(d.relics.home, has(RELICS)); nums(d.lamps); nums(d.seen);
  for (const id of Object.keys(d.places)) { const p = d.places[id]; if (!isPlace(id) || !plain(p)) delete d.places[id]; else for (const k of ['runs', 'wins', 'best', 'jack']) p[k] = num(p[k]); }
  const s = d.story; s.ch = int(s.ch, 1, 8); nums(s.seen); nums(s.got, has(PARTS)); nums(s.ease); nums(s.lampDim); s.staff = strs(s.staff); s.home = int(s.home);
  const f = s.finale; f.act = int(f.act, 0, 4); if ('flew' in f) f.flew = int(f.flew); f.minis = strs(f.minis); f.fails = [0, 1, 2].map((i) => int(f.fails[i]));
  d.wars = objs(d.wars).slice(-20); d.recent = strs(d.recent).slice(-5);
  const sp = d.special; sp.open = strs(sp.open, has(SPECIALS)); nums(sp.done, has(SPECIALS)); for (const k of ['card', 'kept']) if (typeof sp[k] !== 'string' || !Object.hasOwn(SPECIALS, sp[k])) sp[k] = null; sp.n = num(sp.n); if (typeof sp.last !== 'string') sp.last = null;
  const k = d.kit; k.sets = [0, 1, 2].map((i) => setOf(k.sets[i])); k.sets[0] ||= setOf({}); k.cur = int(k.cur, 0, 2); if (!k.sets[k.cur]) k.cur = 0;
  for (const set of k.sets) if (set) { const a = fix(d,set,{ force:true }); set.items = a.items; set.crew = []; }
  for (const m of Object.keys(d.skill.n)) d.skill.n[m] = num(d.skill.n[m]); d.skill.has = strs(d.skill.has);
  d.night.no = int(d.night.no); d.night.quits = int(d.night.quits); if (!Array.isArray(d.night.cards)) d.night.cards = null; else { d.night.cards = objs(d.night.cards, (c) => isPlace(c.place)); if (!d.night.cards.length) d.night.cards = null; }
  if (!plain(d.chain) || !Number.isFinite(d.chain.n)) d.chain = null; else for (const k2 of ['temp', 'used']) if (!Array.isArray(d.chain[k2])) d.chain[k2] = [];
  for (const m of [d.hand.last, d.hand.cut]) for (const id of Object.keys(m)) if (typeof m[id] !== 'string') delete m[id];
  if (!plain(d.out) || !plain(d.out.card)) d.out = null;
  for (const n of Object.keys(d.stat)) if (typeof d.stat[n] === 'number') d.stat[n] = num(d.stat[n]); nums(d.stat.loot);
  d.stat.pay = d.stat.pay.filter((r) => Array.isArray(r) && (r.length === 5 || r.length === 6) && r.every(Number.isFinite)).slice(-40);
  if (!['red', 'old', 'gold'].includes(d.look.hood)) d.look.hood = 'red'; d.look.gift = int(d.look.gift, 0, 2); return d;
}
/** 任何来路的对象 → 一份好存档；不是第三版的存档返回 null。v 比这一页新的也照样返回（能看），write 会拒绝写它 */
export function parse(obj) {
  if (!plain(obj) || obj.app !== APP) return null;
  const o = json(JSON.stringify(obj)); let v = Number.isInteger(o.v) && o.v >= 1 ? o.v : SCHEMA; for (; v < SCHEMA; v++) MIGRATE[v]?.(o); o.v = v;
  return clamp(merge(fresh(), o));
}

// ---------- 盘 ----------
/** → { d, from:'main'|'bak'|'none', newer }。from==='bak' 要提示玩家用了备份；newer 时这一页只看不写；none 时 d 是空档 */
export function read(storage) {
  for (const [key, from] of [[KEY, 'main'], [BAK, 'bak']]) {
    const txt = get(storage, key), o = txt && json(txt), d = o && parse(o); if (!d) continue;
    if (from === 'main' && o.v < SCHEMA) put(storage, BAK, txt);           // 要迁移：先把原文留一份
    return { d, from, newer: d.v > SCHEMA };
  } return { d: fresh(), from: 'none', newer: false };
}
/** 盘上现在是第几次存的、哪一版写的 */
const disk = (storage) => { const o = json(get(storage, KEY) || ''); return o?.app === APP ? { rev: int(o.rev), v: o.v || 0 } : { rev: 0, v: 0 }; };
/** 存盘。别的标签页存得更新、或者盘上是更新的版本写的，都不写，返回 false（State 去把盘上那份读回来） */
export function write(storage, d) {
  const now = disk(storage); if (now.rev > d.rev || now.v > SCHEMA || d.v > SCHEMA) return false;
  const rev = d.rev, last = d.last; d.rev = rev + 1; d.last = Date.now(); if (put(storage, KEY, JSON.stringify(slim(d)))) return true; d.rev = rev; d.last = last; return false;
}
/** 整份换掉（导入、清空、读回备份）：不管盘上是第几次，一定写 */
export function replace(storage, d) { d.rev = disk(storage).rev; if (disk(storage).v > SCHEMA) return false; return write(storage, d); }
/** 留一份备份：每十单、大活出门前、导入和清空之前 */
export const backup = (storage, d) => put(storage, BAK, JSON.stringify(slim(d)));
/** 备份里那一份（撤销清空用），没有返回 null */
export const readBak = (storage) => { const o = json(get(storage, BAK) || ''); return o && parse(o); };
/** 玩过前两版没有（送纪念帽兜用）。只读 */
export const oldTimer = (storage) => OLD.some((k) => (get(storage, k) || '').length > 2);

// ---------- 存档码 ----------
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
const crc = (s) => { let c = 0xffffffff; for (let i = 0; i < s.length; i++) c = TABLE[(c ^ s.charCodeAt(i)) & 255] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); };
const enc = (t) => { let s = ''; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const dec = (s) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))); } catch { return ''; } };
/** VR3.<存档>.<校验>。网址搬家（#save=）也用这一串 */
export const toCode = (d) => { const b = enc(JSON.stringify(slim(d))); return `VR3.${b}.${crc(b)}`; };
/** → 存档 | { err }。v2 上一版的码 | bad 少了一截或不是存档码 | newer 更新的版本导出的 */
export function fromCode(txt) {
  const s = String(txt ?? '').replace(/[\s\u200b\ufeff]+/g, ''), m = /^VR3\.([\w-]+)\.([0-9a-f]{8})$/i.exec(s);
  if (!m) return { err: !/^VR3\./i.test(s) && plain(json(dec(s))?.banks) ? 'v2' : 'bad' };
  const o = crc(m[1]) === m[2].toLowerCase() ? json(dec(m[1])) : null; if (!o) return { err: 'bad' };
  return o.v > SCHEMA ? { err: 'newer' } : parse(o) || { err: 'bad' };
}
export function toFile(d, now = new Date()) {
  const p = (n) => String(n).padStart(2, '0'), stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
  return { name: `flat-broke-${stamp}.json`, text: JSON.stringify({ app: APP, v: SCHEMA, at: now.toISOString(), code: toCode(d), note: L('《撒币大盗》的存档。在设置里选“从文件读取”就能接着玩。', 'A Flat Broke Bandits save. Pick "Load from file" in Settings to keep playing.') }, null, 1) };
}
export function fromFile(text) { const o = json(text); return fromCode(plain(o) ? o.code : text); }

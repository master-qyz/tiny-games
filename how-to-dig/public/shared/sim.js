// 权威模拟：在 Node 服务器里跑就是联机，在浏览器里跑就是单机。
// 约定：每位玩家的车由他自己的客户端驱动（上报姿态），地形/物品/钱/剧情由这里说了算。
import {
  TICK, SNAP_EVERY, DISH_R, MOUTH_R, TONGUE_R, SPIT_R, REACH, G_ITEM, WEIGHT, ITEMS, VEIN_TABLE, TIER_DEPTH, SHINY_P, SHINY_MULT,
  STYLE, FEVER_MULT, UPGRADES, UPGRADE_IDS, STATS, DYNAMITE, GACHA_COST, HATS, COLORS, CHAPTERS, crewScale, SHIFT, CARRY_MAX,
  CARRY_IMMUNE, CONTRACTS, CONTRACT_PAY, CONTRACT_T, UPHILL_NO, CHAIN, CRAVE, QUICK, F, MAX_PLAYERS,
} from './constants.js';
import { Terrain, makeHub, CELL, HALF, VN, MAT } from './terrain.js';
import { mulberry32, clamp, lerp } from './rng.js';
import { newVehicle, stepVehicle, support, VEH_R, VEH_H } from './vehicle.js';
import { stepItem, collideItems, defOf } from './items.js';
import { flingSpeed, CLOD_V, PLAYER_V, TAP, WEDGE, multOf, tagsOf, itemValue, itemKg } from './rules.js';
import { thinkBot } from './bot.js';

const ZERO = { mx: 0, mz: 0, aim: 0, jump: false, slow: 0 };
const num = (v, d = 0) => (typeof v === 'number' && v > -1e6 && v < 1e6 ? v : d);
const big = (v) => (Number.isFinite(v) && v > 0 ? v : 0);   // 存档里的钱：无尽模式能过百万，不能用 num 的上限
const look = (i) => ({ name: String(i.name || '挖掘机').slice(0, 12), hat: Object.hasOwn(HATS, i.hat) ? i.hat : 'none' });
const cm = (v) => Math.round(v * 100);
const h2 = Math.hypot;
export const BOT_ID = 100;

export class World {
  /** opts: {seed, save, onSend(pid|null, msg)}  pid=null 表示广播 */
  constructor(opts = {}) {
    this.seed = (opts.seed ?? (Math.random() * 1e9)) | 0;
    this.rnd = mulberry32(this.seed ^ 0xabcdef);
    this.send = opts.onSend || (() => {});
    this.t = new Terrain(this.seed);
    this.tick = 0; this.time = 0;
    this.players = new Map();
    this.items = new Map();
    this.buried = [];
    this.moles = [];
    this.veins = [];
    this.ev = [];
    this.nid = 1;
    this.waterOut = new Set();
    const s = opts.save || {};
    this.team = {
      money: big(s.money), earned: big(s.earned), ch: clamp(num(s.ch, 1) | 0, 1, 5), skin: !!s.skin, shift: 0,
      up: Object.fromEntries(UPGRADE_IDS.map((k) => [k, clamp(num(s.up?.[k]) | 0, 0, 3)])),
      best: big(s.best), bestName: String(s.bestName || '').slice(0, 24),
    };
    this.fresh = !big(opts.save?.earned);
    this.sky = this.team.ch >= 5;
    this.phase = 'dig'; this.phaseT = 0; this.shiftT = 0; this.itchX = 0;
    this.contract = null; this.contractCd = 6; this.lastContracts = [];
    this.gold = null; this.goldDone = false;
    this.crave = null; this.craveCd = 70; this.chain = 0; this.chainT = -99;
    this.king = null; this.kingHp = 0; this.moleCd = 40;
    this.hook = { reveal: 0, tug: 0, pulls: 0, warn: 0, shake: 0, cd: 5, on: false };
    this.flags = {};
    this.startShift(true);
    if (this.team.ch === 4) this.enterHook();
  }

  save() {
    const t = this.team;
    return { v: 1, money: Math.round(t.money), earned: Math.round(t.earned), ch: t.ch, skin: t.skin, up: { ...t.up }, best: t.best, bestName: t.bestName };
  }

  // ---------------- 工具 ----------------
  emit(name, d) { this.ev.push([name, d]); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return Math.max(1, n); }
  humansN() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  gate() { return Math.round(CHAPTERS[this.team.ch].gate * crewScale(this.humans())); }
  price(id) {
    const lv = this.team.up[id], c = UPGRADES[id].cost[lv];
    if (c === undefined) return Infinity;
    return id === 'bucket' && lv === 0 ? c : Math.round(c * crewScale(this.humans()) / 10) * 10;
  }
  dynPrice() { return Math.round(DYNAMITE.cost * crewScale(this.humans())); }
  stat(k) { const lv = this.team.up[{ digR: 'bucket', slots: 'bucket', soil: 'bucket', drill: 'drill', arm: 'arm', speed: 'engine', jump: 'spring' }[k]]; return STATS[k][lv]; }
  tier() { return Math.min(3, 1 + this.team.up.drill); }
  near(x, z, r, not) { let b = null, bd = r; for (const p of this.players.values()) { if (p === not || p.away) continue; const d = h2(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b; }
  hubDist(x, z) { return h2(x - this.t.hub.x, z - this.t.hub.z); }

  // ---------------- 班次 ----------------
  startShift(first = false) {
    const T = this.team;
    T.shift++;
    this.phase = 'dig'; this.phaseT = 0; this.shiftT = 0; this.itchX = 0;
    this.goldDone = false;
    this.shiftLen = T.shift === 1 ? SHIFT.first : SHIFT.next;
    this.buried = []; this.veins = [];
    for (const p of this.players.values()) p.sh = newStats();
    const tiers = T.ch <= 1 ? [1, 1, 1, 1] : T.ch === 2 ? [1, 2, 2, 1, 2] : [1, 2, 3, 3, 2];
    for (const tr of tiers) this.addVein(tr);
    for (let i = 0; i < 12; i++) {                    // 散落的小玩意
      const s = this.spot(16, 52, 0);
      if (s) this.bury(['potato', 'duck', 'potato', 'melon', 'radish', 'potato'][(this.rnd() * 6) | 0], s.x, s.z, 0.7 + this.rnd() * 1.1, null);
    }
    if (first && this.fresh && T.ch === 1) this.opening();
    this.emit('shift', { n: T.shift, veins: this.veinList() });
  }

  spot(r0, r1, sep) {
    const t = this.t, hub = t.hub;
    for (let k = 0; k < 80; k++) {
      const a = this.rnd() * Math.PI * 2, r = r0 + this.rnd() * (r1 - r0);
      const x = hub.x + Math.cos(a) * r, z = hub.z + Math.sin(a) * r;
      if (h2(x, z) > 54 || t.height(x, z, t.h0) < 1.8) continue;
      if (h2(x - t.hook.x, z - t.hook.z) < 9 || h2(x - t.blow.x, z - t.blow.z) < 8) continue;
      if (hub.pads.some((q) => h2(x - q.x, z - q.z) < q.r + 3)) continue;
      if (sep && this.veins.some((v) => h2(v.x - x, v.z - z) < sep)) continue;
      return { x, z };
    }
    return null;
  }

  addVein(tier, at) {
    const s = at || this.spot(27, 46, 15) || this.spot(24, 60, 8);
    if (!s) return null;
    const v = { id: this.nid++, x: s.x, z: s.z, tier, left: 0 };
    this.veins.push(v);
    VEIN_TABLE[tier].forEach((type, i) => {
      const a = i * 2.4 + this.rnd(), r = 0.6 + Math.sqrt(i / 8) * 4;
      const [d0, d1] = TIER_DEPTH[tier];
      this.bury(type, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, d0 + (d1 - d0) * (i === 0 ? 0 : this.rnd()), v);
    });
    return v;
  }
  veinList() { return this.veins.filter((v) => v.left > 0).map((v) => [v.id, Math.round(v.x * 10) / 10, Math.round(v.z * 10) / 10, v.tier, v.left]); }

  bury(type, x, z, depth, vein) {
    const it = this.makeItem(type, x, 0, z, null);
    const id = this.t.idx(x, z);
    it.y = Math.max(this.t.skin[id] + it.r + 0.15, this.t.height(x, z, this.t.h0) - depth);
    it.st = 'buried'; it.vein = vein;
    if (vein) vein.left++;
    this.buried.push(it);
    return it;
  }

  // 开场：一条被土埂堵住的现成滑道，里面卡着马桶和西瓜
  opening() {
    const t = this.t, hub = t.hub;
    let best = 0, bs = -1e9;
    for (let k = 0; k < 24; k++) {                    // 找一条顺坡的方向
      const a = (k / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      if (hub.pads.some((q) => { const l = (q.x - hub.x) * c + (q.z - hub.z) * s; return l > 0 && Math.abs((q.x - hub.x) * s - (q.z - hub.z) * c) < q.r + 3.5; })) continue;
      if (h2(hub.x + c * 36 - t.hook.x, hub.z + s * 36 - t.hook.z) < 14 || h2(hub.x + c * 27 - t.blow.x, hub.z + s * 27 - t.blow.z) < 11) continue;
      let min = 1e9; for (let r = 25; r < 40; r += 3) min = Math.min(min, t.height(hub.x + c * r, hub.z + s * r, t.h0) - (hub.y + 1.6 + (r - 9) * 0.11));
      const sc = -Math.abs(min - 0.8);
      if (sc > bs) { bs = sc; best = a; }
    }
    const c = Math.cos(best), s = Math.sin(best);
    const lane = (r, pass) => { for (let i = 0; i < pass; i++) t.trench(hub.x + c * r, hub.z + s * r, -c, -s, 1.5, hub.y + 1.1 + (r - 9) * 0.105, [1, 1, 1, 0], 0); };
    for (let r = 37; r > 23.4; r -= 0.35) lane(r, 4);
    for (let r = 17.2; r > 9.4; r -= 0.35) lane(r, 4);
    for (let i = 0; i < 30; i++) t.slump(1e9);
    t.takeDirty();
    this.start = { a: best, x: hub.x + c * 31 - s * 5, z: hub.z + s * 31 + c * 5 };
    const put = (type, r, side = 0, scale = 1) => { const it = this.makeItem(type, hub.x + c * r - s * side, 0, hub.z + s * r + c * side, scale); it.y = t.height(it.x, it.z) + it.r + 0.05; it.sh = 0; this.addItem(it); return it; };
    put('toilet', 25.5).starter = put('melon', 28).starter = put('duck', 26.5, 8.5, 1.15).starter = true;   // 小铲先别碰（见 scoop）
    this.bury('radish', hub.x + c * 33 - s * 9, hub.z + s * 33 + c * 9, 0.6, null).sh = 0;
    this.bury('potato', hub.x + c * 29 - s * 8, hub.z + s * 29 + c * 8, 0.7, null);
    this.addVein(1, { x: hub.x + c * 39.5, z: hub.z + s * 39.5 });
  }

  // ---------------- 物品 ----------------
  makeItem(type, x, y, z, scale) {
    const def = defOf(type);
    const s = scale ?? (this.rnd() < 0.07 ? 1.5 : 0.82 + this.rnd() * 0.45);
    return { id: this.nid++, type, def, s, r: def.r * s, sh: ITEMS[type] && type !== 'gold' && this.rnd() < SHINY_P ? 1 : 0,
      x, y, z, vx: 0, vy: 0, vz: 0, st: 'loose', by: 0, live: null, looseT: 0, still: 0, sleep: false, ground: false, wet: false, seaT: 0, dish: false, cd: 0, lastBy: 0 };
  }
  addItem(it) { this.items.set(it.id, it); this.emit('item+', this.packItem(it)); return it; }
  packItem(it) { return [it.id, it.type, Math.round(it.s * 100) / 100, it.sh, cm(it.x), cm(it.y), cm(it.z), it.st, it.by]; }
  removeItem(it, why) { if (this.items.delete(it.id)) this.emit('item-', { id: it.id, why: why || '' }); }
  wake(it) { it.sleep = false; it.still = 0; }

  newLive(it, by, thrown) {
    it.live = { by, x0: it.x, z0: it.z, thrOn: thrown, thr: 0, roll: 0, ramp: 0, relay: 0, bonk: 0, sneeze: 0, airT: 0, run: 0, cand: false, slow: 0, eng: null, cells: 0 };
    return it.live;
  }

  popItem(it, by) {
    const k = this.buried.indexOf(it); if (k < 0) return;
    this.buried.splice(k, 1);
    const t = this.t;
    if (it.vein) { it.vein.left--; if (it.vein.left <= 0) this.emit('veins', this.veinList()); it.vein = null; }
    it.st = 'loose'; it.looseT = 0; it.lastBy = by ? by.id : 0;
    it.y = Math.max(it.y, t.height(it.x, it.z) + it.r * 0.7);
    const H = it.def.w === 'H';
    it.vy = H ? 5.5 : 7.5; 
    const a = this.rnd() * 6.28, k2 = H ? 0.8 : 1.6;
    it.vx = Math.cos(a) * k2; it.vz = Math.sin(a) * k2;
    this.addItem(it);
    this.emit('pop', { id: it.id, by: by ? by.id : 0 });
    if (by) { by.sh.found++; by.lastFind = this.time; }
  }

  exposeNear(x, z, R, by) {
    for (let i = this.buried.length - 1; i >= 0; i--) {
      const it = this.buried[i];
      if (Math.abs(it.x - x) < R && Math.abs(it.z - z) < R && this.t.height(it.x, it.z) < it.y + it.r * 0.55) this.popItem(it, by);
    }
  }

  // ---------------- 玩家 ----------------
  addPlayer(id, info = {}) {
    let slot = 0; const used = new Set([...this.players.values()].map((p) => p.slot));
    while (used.has(slot)) slot++;
    const v = newVehicle(), taken = (c) => [...this.players.values()].some((q) => q.color === c);
    const p = Object.assign(v, {
      id, slot, bot: !!info.bot,
      ...look(info),
      color: COLORS.includes(info.color) && !(info.bot && taken(info.color)) ? info.color : (info.bot && COLORS.find((c) => !taken(c))) || COLORS[slot % COLORS.length],   // 小铲避开玩家选的颜色
      epoch: 1, wait: 0, away: false, seen: this.time,
      aim: 0, pitch: 0, b: { x: 0, y: 0, z: 0 }, f: 0, th: 0, tg: null, charge: 0,
      carry: [], soil: 0, dyn: info.bot ? 0 : 1, tips: num(info.tips) | 0,
      heldBy: 0, holds: 0, heldT: 0, immune: 0, wriggle: 0, buriedT: 0, flatT: 0, spitCd: 0, thrownBy: 0, thrownT: -99, thrX: 0, thrZ: 0,
      tr: null, cl: 0, hardT: 0, tickleT: 0, sh: newStats(), tot: newStats(), rope: false, lastSale: this.time, lastFind: this.time, ping: 0,
      inp: { ...ZERO }, ai: null,
    });
    this.place(p, true);
    this.players.set(id, p);
    this.emit('join', this.packPlayer(p));
    return p;
  }
  place(p, first) {
    const hub = this.t.hub;
    let x, z;
    if (first && this.start && this.time < 90) { x = this.start.x + (p.slot % 3) * 2.6; z = this.start.z + ((p.slot / 3) | 0) * 2.6 + (p.slot % 2); if (p.bot) { const l = Math.hypot(hub.x - this.start.x, hub.z - this.start.z) || 1, fx = (hub.x - this.start.x) / l, fz = (hub.z - this.start.z) / l; x = this.start.x + fx * 5 + fz * 7; z = this.start.z + fz * 5 - fx * 7; } }   // 小铲站在新手的视线里，别挡镜头
    else {
      const a = Math.atan2(hub.shop.z - hub.z, hub.shop.x - hub.x) + (p.slot - 3) * 0.35;
      x = hub.x + Math.cos(a) * 18.5; z = hub.z + Math.sin(a) * 18.5;
    }
    p.x = x; p.z = z; p.y = support(this.t, x, z) + 9; p.vx = p.vz = 0; p.vy = 0; p.ground = false;
    p.yaw = p.aim = Math.atan2(hub.x - x, hub.z - z);
    p.b.x = x; p.b.y = p.y + 1; p.b.z = z;
  }
  setLook(id, info) { // 刷新页面换了名字、颜色、帽子
    const p = this.players.get(id); if (!p) return;
    Object.assign(p, look(info)); if (COLORS.includes(info.color)) p.color = info.color;
    this.emit('look', { id, name: p.name, color: p.color, hat: p.hat });
  }
  packPlayer(p) { return { id: p.id, slot: p.slot, name: p.name, color: p.color, hat: p.hat, bot: p.bot ? 1 : 0, x: cm(p.x), y: cm(p.y), z: cm(p.z), yaw: p.yaw, carry: p.carry.map((i) => i.id), held: p.heldBy }; }

  removePlayer(id) {
    const p = this.players.get(id); if (!p) return;
    this.dropAll(p);
    if (p.holds) this.release(this.players.get(p.holds), 0, 4, 0, false);
    if (p.heldBy) { const h = this.players.get(p.heldBy); if (h) h.holds = 0; this.emit('ungrab', { id, thrown: 0 }); }
    this.players.delete(id);
    this.emit('leave', { id });
  }

  initMsg(id) {
    const T = this.t, me = this.players.get(id);
    return {
      t: 'init', you: id, seed: this.seed, seed2: T.seed2, hub: T.hub, tick: this.tick, e: me ? me.epoch : 1,
      me: me ? [me.x, me.y, me.z, me.yaw] : [0, 20, 0, 0],
      players: [...this.players.values()].map((p) => this.packPlayer(p)),
      items: [...this.items.values()].filter((it) => it.st !== 'eaten').map((it) => this.packItem(it)),
      stick: [...this.items.values()].filter((i) => i.st === 'stuck').map((i) => [i.id, i.by, i.dir]),
      veins: this.veinList(), team: this.teamMsg(), sky: this.sky ? 1 : 0, start: this.start ? [this.start.x, this.start.z] : null,
    };
  }
  fullTerrain() { const d = this.t.diffCells(); return this.packTerrain(d.c, d.w, true); }
  packTerrain(c, w, reset) {
    const t = this.t, m = { t: 'terr', reset: reset ? 1 : 0, c: Uint16Array.from(c), h: new Int16Array(c.length), pk: new Uint8Array(c.length), wi: Uint16Array.from(w), w: new Uint8Array(w.length) };
    for (let i = 0; i < c.length; i++) { m.h[i] = cm(t.h[c[i]]); m.pk[i] = t.pk[c[i]]; }
    for (let i = 0; i < w.length; i++) m.w[i] = clamp(Math.round(t.w[w[i]] / 0.05), 0, 255);
    return m;
  }

  impulse(p, vx, vy, vz, opt = {}) {
    p.vx = vx; p.vy = vy; p.vz = vz; p.ground = false; p.claw = 0;
    if (opt.x !== undefined) { p.x = opt.x; p.y = opt.y; p.z = opt.z; }
    if (opt.stun) p.stun = opt.stun;
    if (!p.bot) { p.epoch++; p.wait = 0.5; this.send(p.id, { t: 'imp', e: p.epoch, x: p.x, y: p.y, z: p.z, vx, vy, vz, stun: opt.stun || 0, why: opt.why || '' }); }
  }

  // ---------------- 客户端消息 ----------------
  onMessage(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== 'object') return;
    p.seen = this.time;
    switch (m.t) {
      case 'p': {
        p.aim = num(m.a, p.aim); p.pitch = clamp(num(m.i), -1.6, 1.6);
        p.f = (m.f | 0) & (F.DIG | F.CHARGE | F.GROUND | F.FLOAT | F.CLAW);
        p.th = clamp(num(m.th), 0, 1); p.charge = clamp(num(m.c), 0, 1);
        p.tg = Array.isArray(m.g) ? [String(m.g[0]), m.g[1] | 0] : null;
        if (p.away) { p.away = false; }
        if ((m.e | 0) !== p.epoch || p.heldBy) return;
        p.wait = 0;
        const v = m.v, x = num(v?.[0], p.x), y = num(v?.[1], p.y), z = num(v?.[2], p.z);
        const lim = 6 + Math.hypot(p.vx, p.vz) * 0.4;
        const d = h2(x - p.x, z - p.z), k = d > lim ? lim / d : 1;
        p.x = clamp(p.x + (x - p.x) * k, -HALF + 2, HALF - 2); p.z = clamp(p.z + (z - p.z) * k, -HALF + 2, HALF - 2);
        p.y = Math.max(y, this.t.height(p.x, p.z) - 1.5);
        if (k < 1) this.impulse(p, 0, 0, 0, { x: p.x, y: p.y, z: p.z });
        p.vx = clamp(num(v?.[3]), -40, 40); p.vy = clamp(num(v?.[4]), -50, 50); p.vz = clamp(num(v?.[5]), -40, 40); p.yaw = num(v?.[6]);
        p.ground = !!(p.f & F.GROUND); p.float = !!(p.f & F.FLOAT);
        const b = m.b;
        if (Array.isArray(b)) this.setBucket(p, num(b[0]), num(b[1]), num(b[2]));
        break;
      }
      case 'fling': if (Array.isArray(m.d)) this.doFling(p, clamp(num(m.c), 0, 1), m.d.map((v) => clamp(num(v), -1, 1))); break;
      case 'honk': this.honk(p); break;
      case 'dyn': if (Array.isArray(m.d)) this.throwDynamite(p, m.d.map((v) => clamp(num(v), -1, 1))); break;
      case 'buy': this.buy(p, String(m.id)); break;
      case 'rescue': this.rescue(p); break;
      case 'mash': if (p.buriedT > 0) p.buriedT = Math.max(0.01, p.buriedT - 0.6); break;   // 留一点给 stepPlayer 收尾
      case 'hat': if (Object.hasOwn(HATS, m.id)) { p.hat = m.id; this.emit('hat', { id: p.id, hat: p.hat }); } break;
      case 'chat': { const s = String(m.s || '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e]/g, '').trim().slice(0, 60); if (s && this.time - (p.chatT || -9) > 0.4) { p.chatT = this.time; this.emit('chat', { id: p.id, s }); } break; }
      case 'quick': if (QUICK[m.i | 0] && this.time - (p.chatT || -9) > 0.6) { p.chatT = this.time; this.emit('chat', { id: p.id, s: QUICK[m.i | 0], q: 1 }); } break;
      case 'away': p.away = true; p.f = 0; break;
      case 'ping': p.ping = clamp(num(m.p) | 0, 0, 9999); this.send(id, { t: 'pong', n: m.n }); break;
    }
  }
  setBucket(p, x, y, z) {
    let dx = x - p.x, dz = z - p.z; const d = h2(dx, dz), k = d > REACH + 1 ? (REACH + 1) / d : 1;
    p.b.x = p.x + dx * k; p.b.z = p.z + dz * k; p.b.y = clamp(y, p.y - 7, p.y + 8);
  }

  slotsUsed(p) { let n = 0; for (const it of p.carry) n += WEIGHT[it.def.w].size; return n; }
  dropAll(p) { for (const it of p.carry.splice(0)) { this.toLoose(it, p.b.x, p.b.y + 0.3, p.b.z, 0, 1, 0); } }
  toLoose(it, x, y, z, vx, vy, vz) {
    it.st = 'loose'; it.by = 0; it.x = x; it.z = z; it.y = Math.max(y, this.t.height(x, z) + it.r); it.vx = vx; it.vy = vy; it.vz = vz;
    it.looseT = 0; it.dish = false; this.wake(it);
    this.emit('loose', { id: it.id });
  }

  scoop(p, it) {
    const size = WEIGHT[it.def.w].size;
    if (p.bot && (this.phase === 'boss' || (it.starter && this.time < 90))) return false;   // 打王时别抢队友砸过来的弹药
    if (p.holds || it.type === 'gold' || it.def === undefined || this.slotsUsed(p) + size > Math.max(this.stat('slots'), p.carry.length ? 0 : size)) return false;
    const L = it.live, air = !it.ground && !it.sleep && L;
    if (air && L.thrOn && L.by !== p.id && L.by) { L.relay++; L.thrOn = false; this.emit('relay', { id: it.id, by: p.id, from: L.by }); this.contractHit('relay', p); p.sh.relay++; it.keep = this.time + 6; }
    else if (!air) { it.live = null; it.keep = 0; } else it.keep = this.time + 6;
    it.st = 'carried'; it.by = p.id; it.sleep = false; it.lastBy = p.id; it.dish = false;
    p.carry.push(it);
    this.emit('carry', { id: it.id, by: p.id });
    return true;
  }

  doFling(p, c, d) {
    if (p.heldBy || p.buriedT > 0 || p.flatT > 0 || this.time - (p.flT || -9) < 0.18) return;
    p.flT = this.time;
    const l = Math.hypot(d[0], d[1], d[2]) || 1; const dx = d[0] / l, dy = d[1] / l, dz = d[2] / l;
    const arm = this.team.up.arm, tap = c < TAP, bx = p.b.x, bz = p.b.z, by = Math.max(p.b.y + 0.5, this.t.height(bx, bz) + 0.9);
    const hx = Math.sin(p.aim), hz = Math.cos(p.aim);
    this.emit('fling', { id: p.id, c: Math.round(c * 100) / 100 });
    if (p.holds) {
      const q = this.players.get(p.holds); if (!q) { p.holds = 0; return; }
      const v = tap ? 3 : PLAYER_V * (0.4 + 0.6 * c) * STATS.arm[arm];
      this.release(q, dx * v, Math.max(3, dy * v), dz * v, true);
      p.sh.threw++; q.sh.thrown++;
      return;
    }
    if (p.carry.length) {
      const list = p.carry.splice(0); let i = 0;
      for (const it of list) {
        const v = tap ? 2.4 : flingSpeed(it.def.w, c, arm), sp = list.length > 1 ? 0.12 : 0;
        const ox = (this.rnd() - 0.5) * sp * v, oz = (this.rnd() - 0.5) * sp * v;
        const keep = it.keep && it.keep > this.time && it.live;
        if (tap) this.toLoose(it, bx + hx * 0.4 * i, by - 0.6, bz + hz * 0.4 * i, hx * v, 0.5, hz * v);
        else this.toLoose(it, bx - hz * (i - (list.length - 1) / 2) * 0.7, by, bz + hx * (i - (list.length - 1) / 2) * 0.7, dx * v + ox, dy * v, dz * v + oz);
        i++;
        const L = keep ? it.live : this.newLive(it, p.id, !tap);
        if (keep) { L.by = p.id; L.thrOn = !tap; L.x0 = it.x; L.z0 = it.z; L.airT = 0; L.run = 0; L.slow = 0; }
        it.lastBy = p.id; it.flT = this.time; it.flBy = p.id;
      }
      return;
    }
    if (p.soil <= 0.5) return;
    if (c < 0.3 && p.soil >= WEDGE.soil && p.ground) {                       // 铺坡
      const sx = p.x + hx * 2.6, sz = p.z + hz * 2.6, y0 = Math.max(this.t.height(sx, sz), Math.min(p.y, this.t.height(sx, sz) + 0.4));
      const vol = this.t.wedge(sx, sz, hx, hz, WEDGE.len, WEDGE.hw, WEDGE.rise, y0, p.slot + 1);
      p.soil = Math.max(0, p.soil - WEDGE.soil); p.sh.built += vol;
      this.emit('wedge', { id: p.id, x: sx + hx * 3, z: sz + hz * 3 });
      this.checkHill(sx + hx * 6, sz + hz * 6);
      return;
    }
    const vol = Math.min(p.soil, 12); p.soil -= vol;
    if (c < 0.3) { this.t.deposit(p.x + hx * 3.6, p.z + hz * 3.6, vol * 0.8); this.checkHill(p.x + hx * 3.6, p.z + hz * 3.6); return; }
    const v = CLOD_V * STATS.arm[arm] * (0.3 + 0.7 * c);
    const it = this.makeItem('clod', bx, by, bz, Math.cbrt(vol) * 0.62);
    it.vx = dx * v; it.vy = dy * v; it.vz = dz * v; it.vol = vol; it.lastBy = it.flBy = p.id; it.flT = this.time;
    this.addItem(it);
  }

  checkHill(x, z) { const id = this.t.idx(x, z); if (this.t.h[id] - this.t.h0[id] >= 4) this.contractHit('hill4'); }

  grab(p, q) {
    if (!q || q === p || q.heldBy || q.away || this.time < q.immune || p.carry.length || p.holds || q.flatT > 0) return false;
    if (h2(q.x - p.b.x, q.z - p.b.z) > 3.4 || Math.abs(q.y + 1 - p.b.y) > 3.5) return false;
    this.dropAll(q);
    if (q.holds) this.release(this.players.get(q.holds), 0, 4, 0, false);
    q.heldBy = p.id; q.heldT = 0; q.wriggle = 0; q.buriedT = 0; p.holds = q.id;
    if (!q.bot) q.epoch++;
    this.emit('grab', { by: p.id, id: q.id, e: q.epoch });   // 带上编号：冲量可能比这个事件先到
    return true;
  }
  release(q, vx, vy, vz, thrown) {
    if (!q) return;
    const p = this.players.get(q.heldBy);
    q.heldBy = 0; q.immune = this.time + CARRY_IMMUNE; if (p) p.holds = 0;
    const b = p ? p.b : q;
    if (thrown && p) { q.thrownBy = p.id; q.thrownT = this.time; q.thrX = b.x; q.thrZ = b.z; }
    this.emit('ungrab', { id: q.id, thrown: thrown ? 1 : 0 });
    this.impulse(q, vx, vy, vz, { x: b.x, y: Math.max(b.y, this.t.height(b.x, b.z) + 0.5), z: b.z, why: thrown ? 'thrown' : 'free' });
  }

  honk(p) {
    if (this.time - (p.honkT || -9) < 0.12) return;
    p.honkT = this.time;
    this.emit('honk', { id: p.id });
    if (p.heldBy) {
      if (++p.wriggle >= 3) { const h = this.players.get(p.heldBy); this.release(p, (this.rnd() - 0.5) * 6, 8, (this.rnd() - 0.5) * 6, false); if (h) { h.stun = 0.8; this.emit('stun', { id: h.id, t: 0.8 }); } }
      return;
    }
    for (const q of this.players.values()) if (q.bot && q.ai) q.ai.honk = { id: p.id, t: this.time, x: p.b.x, z: p.b.z };
    for (const m of this.moles) if (!m.king && m.st === 'up' && h2(m.x - p.x, m.z - p.z) < 7) m.scare = true;
  }

  throwDynamite(p, d) {
    if (p.dyn <= 0 || p.heldBy || p.buriedT > 0) return;
    p.dyn--;
    const it = this.makeItem('dynamite', p.b.x, Math.max(p.b.y + 0.6, this.t.height(p.b.x, p.b.z) + 0.8), p.b.z, 1);
    it.vx = d[0] * 11 + p.vx * 0.3; it.vy = d[1] * 11 + 1; it.vz = d[2] * 11 + p.vz * 0.3; it.fuse = DYNAMITE.fuse; it.lastBy = p.id;
    this.addItem(it); this.emit('fuse', { id: it.id });
  }

  buy(p, id) {
    const T = this.team; if (!Object.hasOwn(UPGRADES, id) && id !== 'dynamite' && id !== 'gacha') return;
    if (this.hubDist(p.x, p.z) > 30 || h2(p.x - this.t.hub.shop.x, p.z - this.t.hub.shop.z) > 7) return;
    if (UPGRADES[id]) {
      const c = this.price(id);
      if (T.money < c) return this.emitTo(p, 'deny', { why: '钱不够' });
      T.money -= c; T.up[id]++;
      this.emit('buy', { by: p.id, id, lv: T.up[id], cost: c });
    } else if (id === 'dynamite') {
      const c = this.dynPrice();
      if (p.dyn >= DYNAMITE.max) return this.emitTo(p, 'deny', { why: '带不下更多炸药了' });
      if (T.money < c) return this.emitTo(p, 'deny', { why: '钱不够' });
      T.money -= c; p.dyn++;
      this.emit('buy', { by: p.id, id, cost: c });
    } else if (id === 'gacha') {
      if (p.tips < GACHA_COST) return this.emitTo(p, 'deny', { why: '小费不够（卖货能攒小费）' });
      p.tips -= GACHA_COST;
      const ks = Object.keys(HATS).filter((k) => k !== 'none' && k !== p.hat);
      const hat = ks[(this.rnd() * ks.length) | 0]; p.hat = hat;
      this.emit('gacha', { id: p.id, hat });
    }
    this.teamDirty = true;
  }
  emitTo(p, name, d) { if (!p.bot) this.send(p.id, { t: 'ev', E: [[name, d]] }); }

  rescue(p) {
    if (this.time - (p.resT || -99) < 8 || p.heldBy) return;
    p.resT = this.time;
    const s = this.t.hub.shop, y = support(this.t, s.x, s.z);
    this.emit('rescue', { id: p.id });
    p.buriedT = 0; p.flatT = 0;
    for (const it of p.carry.filter((i) => i.def.w === 'H')) { p.carry.splice(p.carry.indexOf(it), 1); this.toLoose(it, p.b.x, p.b.y + 0.3, p.b.z, 0, 1, 0); }   // 重货不能搭便车
    this.impulse(p, 0, 0, 0, { x: s.x + (this.rnd() - 0.5) * 3, y: y + 7, z: s.z + (this.rnd() - 0.5) * 3, why: 'rescue' });
  }

  bury_(q, by) {
    if (q.buriedT > 0 || q.heldBy) return;
    q.buriedT = 2.6; q.sh.buried++;
    if (by && by !== q) { by.sh.bury++; this.contractHit('bury', by); }
    this.emit('bury', { id: q.id, by: by ? by.id : 0 });
  }

  // ---------------- 钱 ----------------
  earn(v) { this.team.money += v; this.team.earned += v; this.teamDirty = true; }
  sell(it, clean, k = 1) {
    const L = it.live, road = !!(L && L.eng && Object.keys(L.eng).length), self = !((L && L.by) || it.lastBy) && !road && it.type !== 'gold';   // self：没人碰过、也没走人修的路
    const fever = this.phase === 'fever' && !self;
    const app = k === 1 && it.type !== 'gold' && !L?.relay && this.players.get((L && L.by) || it.lastBy)?.bot && !road; if (app) k = fever ? 0.45 : 0.3;   // 小铲单干：学徒价
    let m = it.type === 'gold' ? Math.min(2, multOf(L)) : Math.min(STYLE.cap, multOf(L) + (clean && L ? STYLE.clean.add : 0));
    let base = it.type === 'gold' ? Math.round([0, 150, 700, 2200, 3000, 3600][this.team.ch] * it.s) : itemValue(it.type, it.s);
    if (it.sh) base *= SHINY_MULT;
    if (self) { m = Math.min(m, 1.5); k *= 0.6; }
    let chain = 0;
    if (!self && !app && k === 1) {   // 连锁：4 秒内接连进嘴
      this.chain = this.time - this.chainT < CHAIN.gap ? this.chain + 1 : 0; this.chainT = this.time;
      chain = Math.min(CHAIN.max, this.chain * CHAIN.add); m += chain;
    }
    const want = this.crave && this.crave.type === it.type && !app;
    if (want) base *= CRAVE.mult;
    let stuck = 0;
    if (it.type === 'gold') {
      for (const o of this.items.values()) if (o.st === 'stuck' && o.by === it.id) { base += itemValue(o.type, o.s) * (o.sh ? SHINY_MULT : 1); stuck++; this.items.delete(o.id); this.emit('item-', { id: o.id, why: 'ate' }); }
      if (stuck >= 3) this.contractHit('goldstick');
      this.dropGoldContract();
    }
    const total = Math.max(1, Math.round(base * m * (fever ? FEVER_MULT : 1) * k));
    this.earn(total);
    const pid = (L && L.by) || it.lastBy, p = this.players.get(pid);
    const eng = [];
    if (L && L.eng) for (const s of Object.keys(L.eng)) {
      const e = [...this.players.values()].find((q) => q.slot === +s - 1);
      if (e && L.eng[s] >= 5) { const amt = Math.round(total * Math.min(1, L.eng[s] / Math.max(1, L.cells))); eng.push({ id: e.id, name: e.name, amt }); e.sh.road += amt; e.tips += Math.ceil(amt * 0.05); }
    }
    if (p) { p.sh.earned += total; p.tot.earned += total; p.tips += Math.ceil(total * 0.1); p.lastSale = this.time; if (m > p.sh.best) p.sh.best = m; }
    if (total > this.team.best) { this.team.best = total; this.team.bestName = p ? p.name : ''; }
    const tags = self ? [{ name: '自己滚进来的 六折', val: 0 }] : app ? [{ name: fever ? '学徒价 四五折' : '学徒价 三折', val: 0 }] : k < 1 ? [{ name: '连车带货 五折', val: 0 }] : tagsOf(L, clean && L);
    if (stuck) tags.push({ name: `粘了 ${stuck} 件`, val: 0 });
    if (chain) tags.push({ name: `连锁 ${this.chain + 1} 件`, val: chain });
    if (want) { tags.push({ name: '正想吃这个', val: 0 }); this.crave = null; this.craveCd = CRAVE.every; }
    this.emit('sale', { type: it.type, base: Math.round(base * k), want: want ? 1 : 0, chain: chain ? this.chain + 1 : 0, app: app ? 1 : 0, mult: Math.round(m * 100) / 100, total, tags, by: pid, eng, sh: it.sh, fever: fever ? 1 : 0, kg: itemKg(it.type, it.s), s: it.s, stuck });
    if (L) {
      if (L.roll >= 20) this.contractHit('roll20', p);
      if (L.ramp) this.contractHit('ramp', p);
    }
    if (m >= 5) this.contractHit('x5', p);
    if (it.type === 'radish') this.contractHit('radish', p);
    if (it.type === 'vase') this.contractHit('vase', p);
    this.removeItem(it, 'sold');
  }

  contractHit(id, p) {
    const c = this.contract;
    if (!c || c.id !== id || c.done) return;
    c.done = true;
    const pay = Math.round(CONTRACT_PAY[this.team.ch] * crewScale(this.humans()));
    this.earn(pay);
    for (const q of this.players.values()) q.tips += 10;
    this.emit('contract', { id, pay, by: p ? p.id : 0 });
    this.contract = null; this.contractCd = 5;
  }
  nextContract() {
    const ids = Object.keys(CONTRACTS).filter((k) => CONTRACTS[k].ch <= this.team.ch && !this.lastContracts.includes(k) && !(this.t.hub.lift > 0 && UPHILL_NO.has(k)) && !(k === 'goldstick' && !this.gold) && !(k === 'relay' && this.players.size < 2));
    const first = this.team.ch === 1 && !this.lastContracts.length && !(this.t.hub.lift > 0) ? 'roll20' : null;
    const id = first || ids[(this.rnd() * ids.length) | 0];
    this.lastContracts.push(id); if (this.lastContracts.length > 7) this.lastContracts.shift();
    this.contract = { id, t: 0 }; this.teamDirty = true;
  }

  // ---------------- 主循环 ----------------
  step() {
    const dt = TICK;
    this.tick++; this.time += dt;
    this.stepPhase(dt);
    const veh = [...this.players.values()];
    for (const p of veh) this.stepPlayer(p, dt, veh);
    this.stepItems(dt);
    this.stepMoles(dt);
    if (this.phase === 'hook') this.stepHook(dt);
    this.t.slump(3000);
    if (this.tick % 2 === 0) this.t.stepWater(dt * 2, this.waterOut);
    if (this.tick % 9 === 0) this.exposeNear(0, 0, 1e3, null);
    if (this.tick % SNAP_EVERY === 0) this.flush();
  }

  stepPhase(dt) {
    const T = this.team;
    this.phaseT += dt;
    if (this.phase === 'dig') {
      this.shiftT += dt;
      if (this.itch() >= 1) {
        this.phase = 'inhale'; this.phaseT = 0; this.teamDirty = true;
        this.emit('inhale', { t: SHIFT.inhale });
      } else if (!this.goldDone && this.shiftT > this.shiftLen * SHIFT.goldAt && T.ch >= 2 && !(this.t.hub.lift > 0)) this.spawnGold();   // 蛤总在山顶时金球滚不上去
      if (this.contract && (this.contract.t += dt) > CONTRACT_T) { this.contract = null; this.contractCd = 4; this.teamDirty = true; }
      this.stepCrave(dt);
      if (!this.contract && (this.contractCd -= dt) < 0) this.nextContract();
      if (T.ch >= 2 && this.moles.length < 1 + (this.humans() > 3 ? 1 : 0) && (this.moleCd -= dt) < 0) { this.spawnMole(false); this.moleCd = 45 + this.rnd() * 40; }
      this.checkChapter();
    } else if (this.phase === 'inhale') {
      if (this.crave) this.stepCrave(dt);
      if (this.phaseT >= SHIFT.inhale) this.sneeze();
    } else if (this.phase === 'fever') {
      if (this.crave) this.stepCrave(dt);
      if (this.phaseT >= SHIFT.fever && !this.shakeT) {
        this.shakeT = 0.4;
        this.emit('jolt', {});
        for (const p of this.players.values()) { if (p.heldBy) this.release(p, 0, 13, 0, false); else { p.buriedT = 0; this.impulse(p, p.vx * 0.3, 13, p.vz * 0.3, { why: 'jolt' }); } }
      } else if (this.shakeT && (this.shakeT -= dt) <= 0) { this.shakeT = 0; this.doQuake(); }
    } else if (this.phase === 'finale' && this.phaseT > 15) {
      this.phase = 'dig'; this.phaseT = 0; T.ch = 5; this.sky = true; this.teamDirty = true;
      this.emit('chapter', { ch: 5 });
      this.shiftT = 0; this.itchX = 0;
    }
  }
  // 蛤总嘴馋：点名要一样东西，限时双倍
  stepCrave(dt) {
    const c = this.crave;
    if (c) { if ((c.t -= dt) <= 0) { this.crave = null; this.craveCd = CRAVE.every; this.teamDirty = true; } return; }
    if ((this.craveCd -= dt) > 0) return;
    const n = {}; for (const it of [...this.items.values(), ...this.buried]) if (ITEMS[it.type] && (it.st === 'loose' || it.st === 'buried') && it.type !== 'mole' && it.type !== 'gold' && it.def.tier <= this.tier() && it.def.tier >= Math.min(2, this.tier())) n[it.type] = 1;
    const ks = Object.keys(n).filter((k) => k !== this.lastCrave); if (!ks.length) { this.craveCd = 15; return; }
    const type = this.lastCrave = ks[(this.rnd() * ks.length) | 0];
    this.crave = { type, t: CRAVE.t }; this.teamDirty = true; this.emit('crave', { type });
  }
  itch() { return clamp(this.shiftT / this.shiftLen + this.itchX, 0, 1); }
  addItch(v) { if (this.phase === 'dig' && this.shiftT > 60) this.itchX = Math.min(this.itchX + v, 0.45); }

  checkChapter() {
    const T = this.team, g = this.gate();
    if (T.ch === 1 && T.earned >= g) { T.ch = 2; this.moleCd = 8; this.teamDirty = true; this.emit('chapter', { ch: 2 }); this.lastContracts = []; for (let i = 0; i < 2; i++) this.addVein(2); this.emit('veins', this.veinList()); }
    else if (T.ch === 2 && T.earned >= g && T.up.drill >= 1) { this.phase = 'boss'; this.phaseT = 0; this.teamDirty = true; this.spawnMole(true); }
    else if (T.ch === 3 && T.earned >= g && T.skin) { T.ch = 4; this.teamDirty = true; this.emit('chapter', { ch: 4 }); this.enterHook(); }
  }

  sneeze() {
    const t = this.t, b = t.blow, hub = t.hub, n = this.humans();
    this.phase = 'fever'; this.phaseT = 0; this.shakeT = 0; this.teamDirty = true;
    const by = t.height(b.x, b.z);
    this.emit('sneeze', { x: b.x, z: b.z });
    const launch = (it) => {
      let tx, tz, n = 0;
      do { const a = this.rnd() * 6.28, r = 20 + this.rnd() * 17; tx = hub.x + Math.cos(a) * r; tz = hub.z + Math.sin(a) * r; } while (h2(tx, tz) > 36 && ++n < 24);   // 别全下到海里
      const vy = 25 + this.rnd() * 6, g = G_ITEM * (it.def.grav || 1), T = (2 * vy) / g * (it.def.grav ? 0.62 : 1);
      this.toLoose(it, b.x + (this.rnd() - 0.5) * 2, by + 2.5, b.z + (this.rnd() - 0.5) * 2, (tx - b.x) / T, vy, (tz - b.z) / T);
      this.newLive(it, 0, false).sneeze = 1; it.safe = this.time + 6; it.rain = 1;
    };
    for (const it of [...this.items.values()]) if (it.st === 'loose' && it.type !== 'gold' && ITEMS[it.type] && h2(it.x - b.x, it.z - b.z) < 13) launch(it);
    const tier = this.team.ch >= 3 ? 3 : this.team.ch >= 2 ? 2 : 1;
    for (let i = 0; i < 9 + n * 2; i++) {
      const tr = this.rnd() < 0.55 ? tier : 1 + ((this.rnd() * tier) | 0), tb = VEIN_TABLE[tr];
      const it = this.addItem(this.makeItem(tb[(this.rnd() * tb.length) | 0], b.x, by + 2, b.z, null)); launch(it);
    }
    for (const p of this.players.values()) {
      if (p.heldBy) this.release(p, 0, 0, 0, false);
      const a = this.rnd() * 6.28;
      p.buriedT = 0;
      this.impulse(p, p.vx * 0.4 + Math.cos(a) * 3, 21 + this.rnd() * 3, p.vz * 0.4 + Math.sin(a) * 3, { why: 'sneeze' });
    }
  }

  doQuake() {
    const T = this.team, t = this.t;
    const report = this.report();
    this.start = null;
    const hub = makeHub(t, T.shift), seed2 = (this.seed ^ (T.shift * 7919)) | 0 || 1;
    const hk = t.hook, keepHook = T.ch === 4;
    t.quake(seed2, hub, 0.3, keepHook ? (x, z) => h2(x - hk.x, z - hk.z) < 12 : null);
    this.waterOut.clear();
    this.send(null, { t: 'quake', seed2, hub });
    this.send(null, this.fullTerrain());
    for (const it of this.items.values()) if (it.st === 'loose') { const y = t.height(it.x, it.z) + it.r; if (it.y < y) it.y = y; it.dish = false; this.wake(it); }
    for (const p of this.players.values()) { const y = support(t, p.x, p.z); if (p.y < y + 0.2) p.y = y + 0.2; }
    for (const m of this.moles) if (!m.king) m.gone = true;
    this.dropGoldContract();
    if (this.gold) { this.removeItem(this.gold, 'gone'); this.gold = null; for (const o of [...this.items.values()]) if (o.st === 'stuck') this.toLoose(o, o.x, o.y, o.z, 0, 2, 0); }
    this.startShift();
    this.emit('report', report);
    if (T.ch === 4) { this.phase = 'hook'; this.phaseT = 0; }
    this.teamDirty = true;
  }

  report() {
    const rows = [], ps = [...this.players.values()];
    const top = (k, min) => { let b = null; for (const p of ps) if (p.sh[k] >= min && (!b || p.sh[k] > b.sh[k])) b = p; return b; };
    const A = [['road', 60, '最佳修路工'], ['dug', 60, '人形钻井平台'], ['earned', 80, '摇钱树'], ['threw', 2, '投石车'], ['thrown', 2, '人肉炮弹'], ['bury', 1, '埋人王'], ['bonk', 2, '爆头专家'], ['relay', 1, '空中接球手'], ['spit', 2, '蛤总最讨厌的人'], ['broke', 2, '拆迁办主任'], ['buried', 2, '常驻地下'], ['mole', 1, '捕鼠能手']];
    const got = new Map(ps.map((p) => [p.id, []]));
    for (const [k, min, n] of A) { const p = top(k, min); if (p && got.get(p.id).length < 3) got.get(p.id).push(n); }
    for (const p of ps) { if (!got.get(p.id).length) got.get(p.id).push('重在参与'); rows.push({ id: p.id, name: p.name, color: p.color, awards: got.get(p.id), earned: p.sh.earned, dug: Math.round(p.sh.dug), best: Math.round(p.sh.best * 10) / 10 }); }
    rows.sort((a, b) => b.earned - a.earned);
    return { shift: this.team.shift, rows };
  }

  spawnGold() {
    this.goldDone = true;
    const s = this.spot(33, 42, 0); if (!s) return;
    const it = this.makeItem('gold', s.x, this.t.height(s.x, s.z) + 1.5, s.z, 1);
    it.vy = 5; this.gold = this.addItem(it);
    this.emit('gold', { id: it.id });
  }

  // ---------------- 玩家行为 ----------------
  stepPlayer(p, dt, all) {
    const t = this.t;
    if (!p.bot && this.time - p.seen > 3 && !p.away) { p.away = true; p.f = 0; }
    p.stun = Math.max(0, p.stun - (p.bot ? 0 : dt));
    p.spitCd -= dt; p.hardT -= dt; p.tickleT -= dt; p.cl -= dt;
    if (p.flatT > 0) { p.flatT -= dt; if (p.flatT <= 0) this.emit('unflat', { id: p.id }); }
    if (p.buriedT > 0) { p.buriedT -= dt; if (p.buriedT <= 0) { this.emit('unbury', { id: p.id }); this.impulse(p, 0, 8.5, 0, { why: 'unbury' }); } }
    p.speed = this.stat('speed'); p.jump = this.stat('jump');

    if (p.heldBy) {
      const h = this.players.get(p.heldBy);
      if (!h) { p.heldBy = 0; return; }
      p.x = h.b.x; p.y = h.b.y - 0.2; p.z = h.b.z; p.vx = h.vx; p.vy = 0; p.vz = h.vz;
      if ((p.heldT += dt) > CARRY_MAX) this.release(p, h.vx, 5, h.vz, false);
      if (p.bot) thinkBot(this, p, dt);
      return;
    }
    if (p.bot) {
      thinkBot(this, p, dt);
      const lock = p.buriedT > 0 || p.flatT > 0;
      const e = stepVehicle(p, lock ? { ...ZERO, aim: p.aim } : p.inp, dt, t, all.filter((o) => o !== p && !o.heldBy));
      if (e.landed > 9) this.emit('thud', { id: p.id });
      p.f = (p.f & (F.DIG | F.CHARGE)) | (p.ground ? F.GROUND : 0) | (p.float ? F.FLOAT : 0) | (p.claw > 0.8 ? F.CLAW : 0);
    } else if (p.wait > 0 || (p.away && !p.ground)) {
      p.wait -= dt;
      stepVehicle(p, { ...ZERO, aim: p.aim }, dt, t, null);
    }

    // 被扔出去：落地结算
    if (p.thrownBy && this.time - p.thrownT > 0.35 && (p.ground || p.float)) {
      const d = h2(p.x - p.thrX, p.z - p.thrZ);
      if (d > 12) { p.tips += 5; this.emit('flew', { id: p.id, by: p.thrownBy, d: Math.round(d) }); }
      p.thrownBy = 0;
    }
    // 开进蛤总嘴里：吐出来
    const hub = t.hub, hd = this.hubDist(p.x, p.z);
    if (hd < SPIT_R && p.y < hub.y + 3.5 && p.spitCd <= 0) {
      p.spitCd = 3;
      for (const it of p.carry.splice(0)) this.sell(it, false, 0.5);
      if (p.thrownBy || this.time - p.thrownT < 4) { this.contractHit('feed', this.players.get(p.thrownBy)); const q = this.players.get(p.thrownBy); if (q) q.tips += 10; p.tips += 10; }
      p.sh.spit++; p.thrownBy = 0;
      if (p.holds) this.release(this.players.get(p.holds), 0, 10, 0, false);
      const a = hd > 0.5 ? Math.atan2(p.x - hub.x, p.z - hub.z) + (this.rnd() - 0.5) * 0.6 : this.rnd() * 6.28;
      this.earn(1);
      this.emit('spit', { id: p.id });
      this.impulse(p, Math.sin(a) * 13, 14, Math.cos(a) * 13, { x: hub.x, y: hub.y + 2.6, z: hub.z, why: 'spit' });
      return;
    }
    p.rope = false;
    const dig = (p.f & F.DIG) && p.buriedT <= 0 && p.flatT <= 0 && !p.holds;
    if (!dig) { p.tr = null; return; }
    if (p.tg && p.tg[0] === 'p' && !p.carry.length) { if (this.grab(p, this.players.get(p.tg[1]))) return; }
    if (p.tg && p.tg[0] === 'h') { this.tryRope(p); return; }

    // 接住 / 铲起
    const vh = h2(p.vx, p.vz), trench = p.th > 0.3 && p.ground && vh > 0.8 && !(p.tg && p.tg[0] === 'i');
    for (const it of this.items.values()) {
      if (it.st !== 'loose' || !ITEMS[it.type] || it.type === 'gold') continue;
      const d = Math.hypot(it.x - p.b.x, it.y - p.b.y - 0.4, it.z - p.b.z);
      if (d > 4) continue;
      const air = it.live && !it.ground && !it.sleep && h2(it.vx, it.vz) > 2;
      const mine = it.flBy === p.id && this.time - it.flT < 0.6;
      if (air && !mine && d < 2.9 && (!trench || it.y - t.height(it.x, it.z) > it.r + 1.2)) { this.scoop(p, it); continue; }   // 挖滑道时别把颠起来的货吸进斗里
      if (trench || mine) continue;
      const want = p.tg && p.tg[0] === 'i';
      if (d < 1.5 + it.r && (want ? p.tg[1] === it.id || d < 1 + it.r : it.looseT > 0.7)) this.scoop(p, it);
    }
    if (p.tg && p.tg[0] === 'i') return;

    // 挖
    const sp = this.stat('drill'), R = this.stat('digR'), own = p.slot + 1;
    let res, x, z;
    if (trench) {
      const dx = p.vx / vh, dz = p.vz / vh, look = 2.7;
      x = p.x + dx * look; z = p.z + dz * look;
      const ahead = t.height(x + dx * 1.6, z + dz * 1.6), deep = 0.68 + clamp(-p.pitch - 0.45, 0, 1) * 1.6;
      const tr = p.tr || (p.tr = { y: Math.min(p.y, t.height(x, z) - deep * 0.6) });
      const cut = ahead - tr.y;                                      // 前方地面比刀口高多少
      let g = 0;
      if (cut > deep) g = clamp((cut - deep - 1.1) * 0.24, 0, 0.45);   // 尽量推平小土包；太高才往上爬
      else g = Math.max((cut - deep) * 0.5, -0.5);                     // 前方变低就跟着往下
      if (cut > 2.2) tr.y = Math.max(tr.y, Math.min(p.y + look * 0.45, tr.y + g * vh * dt)); else tr.y += g * vh * dt;
      tr.y = clamp(tr.y, p.y - 1.8, p.y + look * 0.5);
      // 坡度辅助：离蛤总越近，槽底越不会低于凹盘边沿，保证货能滚进去（低头猛挖时关闭）
      const hd = this.hubDist(x, z), rim = t.hub.y + 1.3 + (hd - DISH_R - 0.5) * 0.07;
      let fy = tr.y;
      if (hd < 34 && p.pitch > -1.05 && fy < rim && t.height(x, z) > rim - 0.35) fy = rim;
      res = t.trench(x, z, dx, dz, R * 0.98, fy, sp, own);
      p.sh.built += res.vol * 0.5; p.trT = this.time;
      this.exposeNear(x, z, R + 2.5, p);
    } else {
      p.tr = null;
      x = p.b.x; z = p.b.z;
      if (p.b.y - t.height(x, z) < 2.2) {
        res = t.dig(x, z, R, 0.085, sp);
        p.soil = Math.min(this.stat('soil'), p.soil + res.vol * 0.6);
        this.exposeNear(x, z, R + 2.2, p);
      }
    }
    if (!res) return;
    p.sh.dug += res.vol; p.tot.dug += res.vol;
    p.digMat = res.mat;
    if (res.vol > 0 && this.tick % 15 === 0) { const id = t.idx(x, z); if (t.h0[id] - t.h[id] >= 5) this.contractHit('deep5', p); }
    if (sp[res.mat] < 0.25 && res.mat !== MAT.SKIN && p.hardT <= 0) { p.hardT = 0.45; this.emit('hard', { id: p.id, x: cm(x), z: cm(z), m: res.mat }); }
    if (res.skin > 0.12 && p.tickleT <= 0) {
      p.tickleT = 1.6;
      this.emit('tickle', { id: p.id, x: cm(x), z: cm(z) });
      this.addItch(0.03); this.contractHit('skin', p);
      if (!this.team.skin) { this.team.skin = true; this.teamDirty = true; this.emit('reveal', { id: p.id, x: cm(x), z: cm(z) }); }
    }
  }

  // ---------------- 物品更新 ----------------
  stepItems(dt) {
    const loose = [], t = this.t;
    let n = 0;
    for (const it of this.items.values()) {
      if (it.st === 'eaten') { if ((it.eatT -= dt) <= 0) this.sell(it, it.clean); continue; }
      if (it.st === 'carried') { const p = this.players.get(it.by); if (p) { it.x = p.b.x; it.y = p.b.y + 0.3; it.z = p.b.z; } else this.toLoose(it, it.x, it.y, it.z, 0, 0, 0); continue; }
      if (it.st === 'stuck') { const g = this.items.get(it.by); if (g) { it.x = g.x; it.y = g.y; it.z = g.z; } else this.toLoose(it, it.x, it.y + 0.5, it.z, 0, 3, 0); continue; }
      if (it.st !== 'loose') continue;
      loose.push(it); n++;
    }
    for (const it of loose) {
      it.looseT += dt; it.cd -= dt;
      if (it.sleep) {
        if (Math.abs(t.height(it.x, it.z) - it.gh) > 0.03 || t.waterDepth(it.x, it.z) > 0.3 !== it.wet) this.wake(it);
      }
      if (!it.sleep) this.stepLoose(it, dt);
      if (it.st === 'loose' && this.items.has(it.id)) this.itemVsPlayers(it, dt);
    }
    // 互相碰撞
    for (let i = 0; i < loose.length; i++) {
      const a = loose[i]; if (a.st !== 'loose') continue;
      for (let j = i + 1; j < loose.length; j++) {
        const b = loose[j];
        if (a.sleep && b.sleep) continue;
        const m = a.r + b.r;
        if (b.x - a.x > m || a.x - b.x > m || b.z - a.z > m || a.z - b.z > m || b.st !== 'loose') continue;
        const hit = collideItems(a, b);
        if (hit > 0.3) { this.wake(a); this.wake(b); if (a.type === 'gold') this.stick(a, b); else if (b.type === 'gold') this.stick(b, a); }
      }
    }
    if (n > 150) { // 上限：清掉最便宜、最久没人理的
      let w = null; for (const it of loose) if (ITEMS[it.type] && it.type !== 'gold' && it.sleep && it.looseT > 60 && (!w || itemValue(it.type, it.s) < itemValue(w.type, w.s))) w = it;
      if (w) this.removeItem(w, 'poof');
    }
  }
  stick(g, it) {
    if (it.st !== 'loose' || !ITEMS[it.type] || it.looseT < 0.6 || h2(g.vx, g.vz) < 1.4 || (g.stuck || 0) >= 12) return;
    g.stuck = (g.stuck || 0) + 1;
    const dx = it.x - g.x, dy = it.y - g.y, dz = it.z - g.z, l = Math.hypot(dx, dy, dz) || 1;
    it.st = 'stuck'; it.by = g.id; it.dir = [Math.round(dx / l * 100) / 100, Math.round(dy / l * 100) / 100, Math.round(dz / l * 100) / 100];
    this.emit('stick', { id: it.id, g: g.id, d: it.dir });
  }

  stepLoose(it, dt) {
    const t = this.t, type = it.type;
    if (it.fuse !== undefined && (it.fuse -= dt) <= 0) { this.explode(it.x, it.y, it.z, type === 'bomb' ? 4 : DYNAMITE.r, type === 'bomb' ? 2.8 : DYNAMITE.depth, it.lastBy); this.removeItem(it, 'boom'); return; }
    // 活物
    if (it.def.critter && it.fuse === undefined) this.critter(it, dt);
    stepItem(it, dt, t);
    if (it.rain && it.ground) { it.rain = 0; it.vx *= 0.35; it.vz *= 0.35; }   // 宝贝雨落地先刹一脚，免得全滚下海
    if (type === 'clod') {
      if (it.ground || it.wet) this.splat(it);
      else { const q = this.near(it.x, it.z, 1.9, this.players.get(it.flBy)); if (q && Math.abs(q.y + 1 - it.y) < 2) this.splat(it); }
      return;
    }
    const sp = Math.hypot(it.vx, it.vy, it.vz);
    if (it.hit > 2.5 && it.cd <= 0) { it.cd = 0.12; this.emit('hit', { id: it.id, v: Math.round(it.hit) }); }
    if (it.def.fragile && it.hit > it.def.fragile && this.time > (it.safe || 0)) {
      this.emit('break', { id: it.id, type, x: cm(it.x), y: cm(it.y), z: cm(it.z), by: it.lastBy }); const p = this.players.get(it.lastBy); if (p) p.sh.broke++;
      this.removeItem(it, 'break'); return;
    }
    if (it.def.explosive && it.hit > it.def.explosive && it.fuse === undefined && this.time > (it.safe || 0)) { it.fuse = 0.9; this.emit('fuse', { id: it.id }); }
    // 花式追踪
    let L = it.live;
    const vh = h2(it.vx, it.vz);
    if (!L && it.ground && vh > 2.4 && ITEMS[type]) L = this.newLive(it, it.lastBy, false);
    if (L) {
      if (L.thrOn) { if (it.ground || it.wet) L.thrOn = false; else L.thr = Math.max(L.thr, h2(it.x - L.x0, it.z - L.z0)); }
      if (it.ground) {
        // 滚地只有在修过的滑道/坡道上才算全价，野地滚动只算两成
        const id = t.idx(it.x, it.z), o = t.own[id], pk = t.pk[id] === 1;
        L.roll += vh * dt * (pk ? 1 : 0.2);
        L.run += pk ? vh * dt : 0; L.airT = 0; L.cand = pk && L.run > 2.5 && sp > 4;
        if (id !== it.cell) { it.cell = id; L.cells++; if (o && pk) { (L.eng || (L.eng = {}))[o] = (L.eng[o] || 0) + 1; } }
      } else {
        L.airT += dt;
        if (L.cand && L.airT > 0.42) { L.cand = false; L.run = 0; L.ramp++; this.emit('ramp', { id: it.id }); }
        if (type === 'toilet' && L.airT > 1.5) this.contractHit('toilet', this.players.get(L.by));
      }
      if (sp < 1) { if ((L.slow += dt) > 1) { it.live = null; } } else L.slow = 0;
    }
    // 大金球：压扁、卡住了自己抖一抖
    if (type === 'gold') {
      if (vh < 0.3) { if ((it.idle = (it.idle || 0) + dt) > 9) { it.idle = 0; const [gx, gz] = t.grad(it.x, it.z, 2.5), g = h2(gx, gz) || 1; it.vx -= (gx / g) * 3; it.vz -= (gz / g) * 3; it.vy += 4; this.emit('goldshake', { id: it.id }); } } else it.idle = 0;
    }
    // 掉海里会被浪推回来
    if (h2(it.x, it.z) > 63 && (it.wet || it.y < 0)) {
      if ((it.seaT += dt) > 2.2) {
        it.seaT = 0; const r = h2(it.x, it.z), g = G_ITEM * (it.def.grav || 1), n = it.seaN = (it.seaN || 0) + 1, up = n < 2 ? 15 : 22, k = -((r - (n < 2 ? 37 : 32)) * g) / (2 * up * r * (it.def.grav ? 0.62 : 1)); // 一浪拍回岛上，不行就再大一浪
        it.vx = it.x * k; it.vz = it.z * k; it.vy = up; it.y = Math.max(it.y, 0.6); it.live = null; this.emit('wave', { id: it.id, x: cm(it.x), z: cm(it.z) });
      }
    } else it.seaT = 0;
    if (this.swallow(it, sp)) return;
    if (this.team.ch >= 2 && ITEMS[type] && type !== 'gold' && it.looseT > 0.3 && it.flT > (it.born || 0)) { const w = t.hub.well, d = h2(it.x - w.x, it.z - w.z); if (d < 1.9 && it.y < t.hub.y + 5) { this.gamble(it); return; } }
    // 睡眠
    if (sp < 0.16 && it.ground && it.type !== 'gold') { if ((it.still += dt) > 0.5) { it.sleep = true; it.vx = it.vy = it.vz = 0; it.gh = t.height(it.x, it.z); it.live = null; it.justSlept = true; } } else it.still = 0;
  }

  swallow(it, sp) {
    const hub = this.t.hub, d = this.hubDist(it.x, it.z);
    if (d > DISH_R + 1.5) { it.dish = false; return false; }
    if (it.ground && d < DISH_R) it.dish = true;
    if (it.y > hub.y + 7 || (it.vy > 3 && !it.dish)) return false;
    if (d < (it.type === 'gold' ? MOUTH_R + 1.6 : TONGUE_R) || (it.dish && sp < 1.2 && d < DISH_R)) {
      if (it.type === 'dynamite' || it.type === 'clod') { this.emit('yuck', { type: it.type }); if (it.type === 'dynamite') this.explode(hub.x, hub.y + 2, hub.z, 5, 0, it.lastBy); this.removeItem(it, 'ate'); return true; }
      it.st = 'eaten'; it.eatT = 0.3; it.clean = !it.dish && d < TONGUE_R && !!it.live && it.live.thr >= 5; if (it === this.gold) this.gold = null;
      this.emit('gulp', { id: it.id });
      return true;
    }
    return false;
  }

  critter(it, dt) {
    if (!it.ground) return;
    it.act = (it.act ?? 0) - dt;
    if (it.def.critter === 'hop') { if (it.act < 0) { it.act = 0.9 + this.rnd() * 1.2; const a = this.rnd() * 6.28; it.vx += Math.cos(a) * 2.6; it.vz += Math.sin(a) * 2.6; it.vy = 5.5; this.wake(it); this.emit('boing', { id: it.id }); } }
    else { // 逃跑：跑一阵歇一阵，累了就认命
      it.run = it.run ?? (it.def.critter === 'mole' ? 0 : 9);
      if (it.def.critter === 'mole') { if (it.looseT > 9 && !it.live) { this.emit('poof', { x: cm(it.x), y: cm(it.y), z: cm(it.z) }); this.removeItem(it, 'poof'); } return; }
      if (it.run <= 0) return;
      const p = this.near(it.x, it.z, 11, null);
      if (!p) return;
      it.run -= dt; this.wake(it);
      if (it.act < 0) {
        it.act = 0.28;
        let a = Math.atan2(it.x - p.x, it.z - p.z) + (this.rnd() - 0.5) * 1.3;
        if (h2(it.x, it.z) > 50) a = Math.atan2(-it.x, -it.z);
        it.vx = Math.sin(a) * 6.4; it.vz = Math.cos(a) * 6.4; it.vy = 3; 
        if (this.rnd() < 0.3) this.emit('scream', { id: it.id });
      }
    }
  }

  itemVsPlayers(it, dt) {
    if (it.type === 'clod') return;
    for (const p of this.players.values()) {
      if (p.heldBy || p.away) continue;
      const dx = it.x - p.x, dz = it.z - p.z, d = h2(dx, dz), R = VEH_R * 0.92 + it.r;
      if (d > R || it.y - it.r > p.y + VEH_H || it.y + it.r < p.y) continue;
      const W = WEIGHT[it.def.w], ux = d > 0.05 ? dx / d : 1, uz = d > 0.05 ? dz / d : 0;
      const rv = (it.vx - p.vx) * -ux + (it.vz - p.vz) * -uz;
      if (it.type === 'gold') {
        const s = h2(it.vx, it.vz);
        if (s > 3.2 && rv > 2 && p.flatT <= 0) { p.flatT = 1.6; this.emit('flat', { id: p.id }); if (it.live) it.live.bonk++; this.impulse(p, it.vx * 0.5 + ux * -6, 7, it.vz * 0.5 + uz * -6, { stun: 1.4, why: 'flat' }); continue; }
        it.vx += ux * dt * (p.th > 0.2 ? 5 : 0); it.vz += uz * dt * (p.th > 0.2 ? 5 : 0); this.wake(it);
        const k = (R - d) * 0.5; it.x += ux * k * 0.05; it.z += uz * k * 0.05; continue;
      }
      if (it.flBy === p.id && this.time - it.flT < 0.45) continue;
      if (it.live && rv + Math.max(0, -it.vy) * 0.5 > 7 && it.live.by !== p.id && it.looseT > 0.1) {
        it.live.bonk++; p.bonkT = this.time; 
        this.emit('bonk', { id: it.id, on: p.id, by: it.live.by }); const q = this.players.get(it.live.by); if (q) q.sh.bonk++;
        this.contractHit('bonk', q);
        const s = Math.max(5, rv * 0.45); it.vx = ux * s * 0.7; it.vz = uz * s * 0.7; it.vy = 6.5;
        this.wake(it); continue;
      }
      // 普通推挤
      const push = Math.min(W.kick, Math.max(1.2, p.vx * ux + p.vz * uz + 1)), cur = it.vx * ux + it.vz * uz;
      if (cur < push) { it.vx += ux * (push - cur); it.vz += uz * (push - cur); }
      it.x += ux * (R - d) * 0.35; it.z += uz * (R - d) * 0.35;
      if (!it.live) it.lastBy = p.id;
      this.wake(it);
    }
  }

  splat(it) {
    const t = this.t, by = this.players.get(it.flBy);
    this.removeItem(it, 'splat');
    t.deposit(it.x, it.z, it.vol * 0.75);
    this.checkHill(it.x, it.z);
    this.emit('splat', { x: cm(it.x), y: cm(it.y), z: cm(it.z), s: it.s });
    for (const q of this.players.values()) if (q !== by && !q.heldBy && h2(q.x - it.x, q.z - it.z) < 1.6 + it.r && Math.abs(q.y + 1 - it.y) < 3) this.bury_(q, by);
    this.hitMoles(it.x, it.z, 2.2, 1, by);
  }

  explode(x, y, z, r, depth, byId) {
    const t = this.t, by = this.players.get(byId);
    if (depth > 0) { t.crater(x, z, r, depth * clamp(1 - (y - t.height(x, z)) / r, 0, 1)); this.exposeNear(x, z, r + 1.5, by); }
    this.emit('boom', { x: cm(x), y: cm(y), z: cm(z), r });
    this.addItch(0.03);
    const R = r * 2.1;
    for (const it of this.items.values()) {
      if (it.st !== 'loose') continue;
      const dx = it.x - x, dy = it.y - y + 0.8, dz = it.z - z, d = Math.hypot(dx, dy, dz);
      if (d > R) continue;
      const k = (1 - d / R) * (it.def.w === 'H' ? 13 : it.type === 'gold' ? 9 : 18) + 3;
      it.vx += (dx / (d + 0.3)) * k; it.vz += (dz / (d + 0.3)) * k; it.vy += Math.abs(dy / (d + 0.3)) * k * 0.6 + k * 0.45; this.wake(it);
      if (it.def.fragile && d < R * 0.5) it.safe = 0; else if (it.def.fragile) it.safe = this.time + 0.3;
      if (it.def.explosive && it.fuse === undefined) { it.fuse = 0.35 + this.rnd() * 0.3; this.emit('fuse', { id: it.id }); }
      if (by && ITEMS[it.type]) { it.lastBy = by.id; if (!it.live) this.newLive(it, by.id, true); }
    }
    for (const p of this.players.values()) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, p.y - y, dz);
      if (d > R || p.heldBy || p.away) continue;
      const k = (1 - d / R) * 15 + 5; p.buriedT = 0;
      this.impulse(p, (dx / (d + 0.4)) * k, 7 + k * 0.5, (dz / (d + 0.4)) * k, { stun: 0.7, why: 'boom' });
    }
    this.hitMoles(x, z, r + 1.5, 4, by);
  }

  gamble(it) {
    const w = this.t.hub.well, v = itemValue(it.type, it.s) * (it.sh ? 3 : 1), p = this.players.get((it.live && it.live.by) || it.lastBy);
    this.removeItem(it, 'well');
    this.contractHit('well', p);
    const r = this.rnd(), y = this.t.hub.y + 4.5;
    let res, type = 'potato', s = null, sh = 0;
    if (r < 0.5 || (r >= 0.85 && v >= 200)) {
      res = 'win'; const goal = v * (1.4 + this.rnd() * 1.6);
      type = Object.keys(ITEMS).filter((k) => ITEMS[k].tier < 9 && k !== 'mole').sort((a, b) => Math.abs(ITEMS[a].value - goal) - Math.abs(ITEMS[b].value - goal))[(this.rnd() * 2) | 0];
      s = clamp(Math.pow(goal / ITEMS[type].value, 1 / 1.5), 0.7, 1.8); if (this.rnd() < 0.08) { sh = 1; res = 'jackpot'; }
    } else if (r < 0.85) { res = 'lose'; type = ['potato', 'duck', 'potato', 'radish'][(this.rnd() * 4) | 0]; }
    else { res = 'bomb'; type = 'bomb'; }
    this.emit('well', { res, by: p ? p.id : 0, type });
    const n = this.makeItem(type, w.x, y, w.z, s); n.sh = sh;
    const out = Math.atan2(w.x - this.t.hub.x, w.z - this.t.hub.z) + (this.rnd() - 0.5);
    n.vx = Math.sin(out) * 4.5; n.vz = Math.cos(out) * 4.5; n.vy = 9; n.lastBy = p ? p.id : 0; n.safe = this.time + 2.5; n.born = this.time;
    if (res === 'bomb') n.fuse = 2.2;
    this.addItem(n); if (n.fuse) this.emit('fuse', { id: n.id });
  }

  // ---------------- 地鼠 ----------------
  spawnMole(king) {
    const s = king ? this.spot(24, 32, 0) : this.spot(26, 50, 0); if (!s) return;
    const m = { id: this.nid++, king, x: s.x, z: s.z, yaw: 0, st: 'under', up: 0, t: 0, hp: king ? 20 + 10 * this.humans() : 1, loot: 0, hit: 0, tx: s.x, tz: s.z, life: 0, cd: 0 };
    m.max = m.hp; this.moles.push(m);
    if (king) { this.king = m; this.emit('king', { id: m.id }); } else this.emit('mole', { id: m.id });
  }
  hitMoles(x, z, r, dmg, by) { for (const m of this.moles) if (m.up > 0.3 && h2(m.x - x, m.z - z) < r + (m.king ? 1.4 : 0.6)) this.hurtMole(m, dmg, by); }
  dropGoldContract() { if (this.contract?.id === 'goldstick') { this.contract = null; this.contractCd = 4; this.teamDirty = true; } }   // 球没了，合同也作废
  hurtMole(m, dmg, by) {
    if (m.cd > 0 && dmg <= m.cdD) return;   // 刚被轻拍过也挡不住更重的一击
    m.cd = 0.35; m.cdD = dmg; m.hp -= dmg; m.hit = 1; if (by) by.sh.mole++;
    this.emit('molehit', { id: m.id, hp: Math.max(0, Math.ceil(m.hp)), by: by ? by.id : 0 });
    if (m.king) { if (m.hp <= 0) this.kingDown(m); return; }
    this.contractHit('mole', by);
    const it = this.addItem(this.makeItem('mole', m.x, this.t.height(m.x, m.z) + 1, m.z, 1)); it.vy = 7; it.sh = 0; it.lastBy = by ? by.id : 0;
    this.dropLoot(m); m.gone = true;
  }
  dropLoot(m) { const it = m.loot && this.items.get(m.loot); if (it) this.toLoose(it, m.x, this.t.height(m.x, m.z) + 1.4, m.z, (this.rnd() - 0.5) * 5, 7, (this.rnd() - 0.5) * 5); m.loot = 0; }
  kingDown(m) {
    m.gone = true; this.king = null;
    const bounty = Math.round(1500 * crewScale(this.humans())); this.earn(bounty);
    this.emit('kingdown', { bounty, x: cm(m.x), z: cm(m.z) });
    for (let i = 0; i < 9; i++) { const tb = VEIN_TABLE[2]; const it = this.makeItem(tb[(this.rnd() * tb.length) | 0], m.x, this.t.height(m.x, m.z) + 2, m.z, null); const a = i * 0.7; it.vx = Math.cos(a) * 6; it.vz = Math.sin(a) * 6; it.vy = 11; it.safe = this.time + 3; this.addItem(it); }
    this.team.ch = 3; this.phase = 'dig'; this.phaseT = 0; this.teamDirty = true;
    this.shiftT = Math.min(this.shiftT, this.shiftLen * 0.8);
    this.emit('chapter', { ch: 3 });
    for (let i = 0; i < 2; i++) this.addVein(3); this.emit('veins', this.veinList());
  }

  stepMoles(dt) {
    const t = this.t;
    for (const m of this.moles) {
      m.t += dt; m.life += dt; m.cd -= dt; m.hit = Math.max(0, m.hit - dt * 3);
      const go = (x, z, sp) => { const dx = x - m.x, dz = z - m.z, d = h2(dx, dz); if (d > 0.05) { const k = Math.min(d, sp * dt) / d; m.x += dx * k; m.z += dz * k; m.yaw = Math.atan2(dx, dz); } return d; };
      if (m.king) {
        const target = this.near(m.x, m.z, 200, null);
        if (m.st === 'under') {
          m.up = Math.max(0, m.up - dt * 4);
          const sp = 5.4 + 2.4 * (1 - m.hp / m.max);
          if (target && m.up <= 0) {
            const d = go(target.x, target.z, sp);
            if (m.t > 1.2 && (d < 1.4 || m.t > 6)) { m.st = 'warn'; m.t = 0; this.emit('kingwarn', { x: cm(m.x), z: cm(m.z) }); }
          }
          const r = this.hubDist(m.x, m.z); if (r < DISH_R + 3) { const h = t.hub; m.x = h.x + (m.x - h.x) / r * (DISH_R + 3); m.z = h.z + (m.z - h.z) / r * (DISH_R + 3); }
        } else if (m.st === 'warn') { if (m.t > 0.75) { m.st = 'up'; m.t = 0; this.emit('kingup', { x: cm(m.x), z: cm(m.z) });
          t.crater(m.x, m.z, 2.4, 0.7, 0.5);
          for (const p of this.players.values()) { const d = h2(p.x - m.x, p.z - m.z); if (d < 3.6 && p.y < t.height(m.x, m.z) + 3 && !p.heldBy) this.impulse(p, (p.x - m.x) / (d + 0.3) * 9, 15, (p.z - m.z) / (d + 0.3) * 9, { stun: 0.5, why: 'king' }); } } }
        else if (m.st === 'up') { m.up = Math.min(1, m.up + dt * 6); if (target) m.yaw = Math.atan2(target.x - m.x, target.z - m.z); if (m.t > 3.4) { m.st = 'under'; m.t = 0; this.emit('kingdive', { x: cm(m.x), z: cm(m.z) }); } }
      } else {
        if (m.life > 75) m.gone = true;
        const loot = m.loot && this.items.get(m.loot);
        if (m.st === 'under') {
          m.up = Math.max(0, m.up - dt * 4);
          if (m.loot) { if (go(m.tx, m.tz, 4.6) < 0.6 && m.t > 2) { if (loot) { this.removeItem(loot, 'stolen'); this.emit('stolen', { type: loot.type }); } m.loot = 0; m.gone = true; } }
          else {
            if (!m.tg || !this.items.has(m.tg) || this.items.get(m.tg).st !== 'loose' || m.t > 8) {
              let b = null, bd = 60; m.t = 0;
              for (const it of this.items.values()) { if (it.st !== 'loose' || !ITEMS[it.type] || it.type === 'gold' || it.type === 'mole' || !it.sleep || it.looseT < 3 || this.hubDist(it.x, it.z) < DISH_R + 2) continue; const d = h2(it.x - m.x, it.z - m.z) - itemValue(it.type, it.s) * 0.03; if (d < bd) { bd = d; b = it; } }
              m.tg = b ? b.id : 0; if (!b && this.rnd() < 0.3) { const s = this.spot(24, 48, 0); if (s) { m.wx = s.x; m.wz = s.z; } }
            }
            const g = this.items.get(m.tg);
            if (g) { if (go(g.x, g.z, 5) < 0.9) { m.st = 'up'; m.t = 0; this.emit('moleup', { id: m.id }); } }
            else if (m.wx !== undefined) go(m.wx, m.wz, 3);
          }
        } else { // up：抱住宝贝，得意 2.6 秒后逃走
          m.up = Math.min(1, m.up + dt * 5);
          const g = this.items.get(m.tg);
          if (!m.loot && m.t > 0.5) { if (g && g.st === 'loose' && h2(g.x - m.x, g.z - m.z) < 2.4) { g.st = 'stolen'; g.by = m.id; m.loot = g.id; this.emit('steal', { id: g.id, m: m.id }); } else if (m.t > 1) { m.st = 'under'; m.t = 0; m.tg = 0; } }
          if (m.t > 3 || m.scare) { m.st = 'under'; m.t = 0; if (m.scare) { this.dropLoot(m); m.gone = true; } else { const a = this.rnd() * 6.28; m.tx = clamp(m.x + Math.cos(a) * 22, -44, 44); m.tz = clamp(m.z + Math.sin(a) * 22, -44, 44); } }
          for (const p of this.players.values()) if (h2(p.x - m.x, p.z - m.z) < 1.9) { this.hurtMole(m, 1, p); break; }
        }
        if (loot && loot.st === 'stolen') { loot.x = m.x; loot.z = m.z; loot.y = t.height(m.x, m.z) + 1.2; }
      }
      if (m.up > 0.4 && !m.gone) { // 被东西砸 / 被铲斗拍
        const top = t.height(m.x, m.z) + (m.king ? 3.6 : 1.5), R = m.king ? 1.6 : 0.7;
        for (const it of this.items.values()) if (it.st === 'loose' && it.type !== 'clod' && it.id !== m.tg && it.y < top + 1 && h2(it.x - m.x, it.z - m.z) < R + it.r && Math.hypot(it.vx, it.vy, it.vz) > 4.5) {
          this.hurtMole(m, it.type === 'gold' ? 8 : it.def.w === 'H' ? 4 : it.def.w === 'M' ? 2.5 : 1.5, this.players.get(it.lastBy)); it.vx *= -0.5; it.vz *= -0.5; it.vy = 6; if (m.gone) break; }
        for (const p of this.players.values()) { if (m.gone) break; if (!p.heldBy && (p.f & F.DIG) && h2(p.b.x - m.x, p.b.z - m.z) < R + 1.3 && Math.abs(p.b.y - top + 1.5) < 4) this.hurtMole(m, m.king && p.bot ? 0.35 : 1, p); else if (p.thrownBy && h2(p.x - m.x, p.z - m.z) < R + 1.6 && p.y < top) this.hurtMole(m, 3, this.players.get(p.thrownBy)); }
      }
    }
    if (this.moles.some((m) => m.gone)) { for (const m of this.moles) if (m.gone) { if (m.loot) this.dropLoot(m); this.emit('mole-', { id: m.id }); } this.moles = this.moles.filter((m) => !m.gone); }
  }

  // ---------------- 拔钩子 ----------------
  enterHook() { this.phase = 'hook'; this.phaseT = 0; this.hook = { reveal: 0, tug: 0, pulls: 0, warn: 0, shake: 0, cd: 6, on: false }; this.crave = null; if (this.contract && /^(goldstick|mole)$/.test(this.contract.id)) { this.contract = null; this.contractCd = 4; } this.teamDirty = true; }
  tryRope(p) {
    const h = this.t.hook;
    if (this.phase === 'hook' && this.hook.on && h2(p.x - h.x, p.z - h.z) < 17) p.rope = true;
  }
  stepHook(dt) {
    const H = this.hook, t = this.t, hk = t.hook;
    this.shiftT = Math.min(this.shiftT, this.shiftLen * 0.5);
    if (!H.on) {
      if (this.tick % 10 === 0) {
        let n = 0, ok = 0;
        t.forDisc(hk.x, hk.z, 6, (id) => { n++; ok += clamp((t.h0[id] - t.h[id]) / 4.6, 0, 1); });
        const r = clamp(ok / n / 0.8, 0, 1); if (r >= 1 || Math.abs(r - H.reveal) > 0.004) { H.reveal = r; this.teamDirty = true; }
        if (H.reveal >= 1) { H.on = true; this.teamDirty = true; this.emit('tug', {}); }
      }
      return;
    }
    // 三次成功的拉扯；鲸鱼一瞪眼就要松手
    const rop = [...this.players.values()].filter((p) => p.rope);
    if (H.shake > 0) {
      H.shake -= dt;
      if (H.shake <= 0) { H.cd = 5 + this.rnd() * 3; H.warn = 0; this.teamDirty = true; }
      return;
    }
    if (H.warn > 0) {
      H.warn -= dt;
      if (H.warn <= 0) {
        H.shake = 1.1; this.emit('hookshake', {});
        for (const p of rop) { const dx = p.x - hk.x, dz = p.z - hk.z, d = h2(dx, dz) || 1; p.f &= ~F.DIG; this.impulse(p, dx / d * 10, 17, dz / d * 10, { stun: 0.6, why: 'hook' }); }
        if (rop.length) { H.tug = Math.max(0, H.tug - 0.12); this.teamDirty = true; }
        return;
      }
    } else if ((H.cd -= dt) <= 0) { H.warn = 1.5; this.emit('hookwarn', { t: 1.5 }); this.teamDirty = true; }
    let pull = 0;
    for (const p of rop) { const dx = p.x - hk.x, dz = p.z - hk.z, d = h2(dx, dz) || 1; if (d > 6.5) pull += clamp((p.bot ? 0.6 : p.th) , 0, 1) * clamp((d - 6) / 5, 0.3, 1); }
    const need = 0.55 + 0.6 * this.humans();
    H.strain = clamp(pull / need, 0, 1.2);
    if (pull > 0) {
      H.tug += (H.strain * dt) / 11;
      if (H.tug >= 1) {
        H.tug = 0; H.pulls++; this.teamDirty = true;
        if (H.pulls >= 3) { this.phase = 'finale'; this.phaseT = 0; this.emit('finale', { x: hk.x, z: hk.z, stats: this.finalStats() }); for (const p of this.players.values()) if (!p.heldBy) this.impulse(p, (this.rnd() - 0.5) * 8, 19, (this.rnd() - 0.5) * 8, { why: 'finale' }); }
        else { this.emit('hookpull', { n: H.pulls }); H.cd = 3; }
      }
    } else H.tug = Math.max(0, H.tug - dt * 0.02);
    if (this.tick % 6 === 0) this.teamDirty = true;
  }
  finalStats() { return { rows: [...this.players.values()].map((p) => ({ name: p.name, color: p.color, earned: p.tot.earned, dug: Math.round(p.tot.dug) })), time: Math.round(this.time), earned: Math.round(this.team.earned), shift: this.team.shift, best: this.team.best, bestName: this.team.bestName }; }

  // ---------------- 同步 ----------------
  teamMsg() {
    const T = this.team, H = this.hook;
    let pt = 0;
    if (this.phase === 'inhale') pt = SHIFT.inhale - this.phaseT; else if (this.phase === 'fever') pt = SHIFT.fever - this.phaseT;
    return {
      money: Math.round(T.money), earned: Math.round(T.earned), gate: this.gate(), ch: T.ch, up: T.up, skin: T.skin ? 1 : 0, shift: T.shift, phase: this.phase, pt: Math.round(pt * 10) / 10,
      itch: Math.round(this.itch() * 1000) / 1000, contract: this.contract ? this.contract.id : null, ct: this.contract ? Math.ceil(CONTRACT_T - this.contract.t) : 0, crave: this.crave ? [this.crave.type, Math.ceil(this.crave.t)] : null, cp: Math.round(CONTRACT_PAY[T.ch] * crewScale(this.humans())), best: T.best, bestName: T.bestName,
      price: Object.fromEntries(UPGRADE_IDS.map((k) => [k, this.price(k) === Infinity ? -1 : this.price(k)])), dynPrice: this.dynPrice(),
      hook: this.phase === 'hook' || this.phase === 'finale' ? [Math.round(H.reveal * 100) / 100, H.on ? 1 : 0, Math.round(H.tug * 100) / 100, H.pulls, H.warn > 0 ? 1 : 0, Math.round((H.strain || 0) * 100) / 100] : null,
      king: this.king ? [Math.max(0, Math.ceil(this.king.hp)), this.king.max] : null,
    };
  }
  radar(p) {
    let b = null, bd = 1e9; const tier = this.tier();
    for (const v of this.veins) { if (v.left <= 0) continue; const d = h2(v.x - p.x, v.z - p.z) + (v.tier > tier ? 1000 : v.tier < tier ? 12 : 0); if (d < bd) { bd = d; b = v; } }
    let tx, tz, lab = 0, near = null, nd = 7;
    for (const it of this.buried) { if (it.def.tier > tier) continue; const d = h2(it.x - p.x, it.z - p.z); if (d < nd) { nd = d; near = it; } }
    if (near) { tx = near.x; tz = near.z; lab = near.def.tier; } else if (b) { tx = b.x; tz = b.z; lab = b.tier; } else return null;
    return [Math.round(tx * 10) / 10, Math.round(tz * 10) / 10, lab, near ? 1 : 0];
  }

  flush() {
    const t = this.t;
    // 地形
    if (t.dirty.length || (this.waterOut.size && this.tick % 6 === 0)) {
      const c = t.takeDirty(); let w = [];
      if (this.waterOut.size && this.tick % 6 === 0) { w = [...this.waterOut]; this.waterOut.clear(); }
      this.send(null, this.packTerrain(c, w, false));
    }
    const P = [], I = [], M = [];
    for (const p of this.players.values()) {
      const f = p.f | (p.heldBy ? F.HELD : 0) | (p.buriedT > 0 ? F.BURIED : 0) | (p.flatT > 0 ? F.FLAT : 0) | (p.rope ? F.ROPE : 0) | (p.away ? F.AWAY : 0) | (p.trT && this.time - p.trT < 0.2 ? F.TRENCH : 0) | (p.tg && (p.tg[0] === 'i' || p.tg[0] === 'p') ? F.GRAB : 0);
      P.push([p.id, cm(p.x), cm(p.y), cm(p.z), Math.round(p.yaw * 100), Math.round(p.aim * 100), cm(p.b.x), cm(p.b.y), cm(p.b.z), f, Math.round(p.charge * 100), Math.round((p.soil / this.stat('soil')) * 100), cm(p.vx), cm(p.vy), cm(p.vz)]);
    }
    for (const it of this.items.values()) {
      if (it.st !== 'loose' || (it.sleep && !it.justSlept)) continue;
      it.justSlept = false;
      I.push(it.id, cm(it.x), cm(it.y), cm(it.z), it.live ? Math.round(multOf(it.live) * 10) : 0);
    }
    for (const m of this.moles) M.push(m.id, m.king ? 1 : 0, cm(m.x), cm(m.z), Math.round(m.yaw * 100), Math.round(m.up * 100), Math.round(m.hit * 100), m.loot ? 1 : 0);
    const msg = { t: 's', k: this.tick, P, I };
    if (M.length || this.hadM) msg.M = M; this.hadM = M.length > 0;
    if (this.ev.length) { msg.E = this.ev; this.ev = []; }
    if (this.teamDirty || this.tick % 12 === 0) { msg.T = this.teamMsg(); this.teamDirty = false; }
    this.send(null, msg);
    if (this.tick % 8 === 0) for (const p of this.players.values()) if (!p.bot) {
      this.send(p.id, { t: 'me', tips: p.tips, dyn: p.dyn, soil: Math.round((p.soil / this.stat('soil')) * 100) / 100, sm: p.soil >= WEDGE.soil ? 1 : 0, slots: this.slotsUsed(p), max: this.stat('slots'), radar: this.radar(p), mat: p.digMat || 0, wr: p.wriggle, sold: Math.round(p.tot.earned) });
    }
  }
}

function newStats() { return { dug: 0, earned: 0, best: 1, road: 0, built: 0, threw: 0, thrown: 0, bury: 0, buried: 0, bonk: 0, relay: 0, spit: 0, broke: 0, mole: 0, found: 0 }; }

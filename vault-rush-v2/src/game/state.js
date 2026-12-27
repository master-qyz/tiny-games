// 存档、经济、派生属性。所有对存档的修改都从这里走，并触发 bus 'change'。
import { Bus, clamp } from '../core/util.js';
import {
  BANKS, SEC, INTEL, JOBS, LOOT, BOX_DROPS, UPGRADES, CREW, TALENTS, BIZ, IDLE, PERKS, PRESTIGE, ACHIEVEMENTS,
  METHOD_ORDER, MASTERY, masteryNeed, xpNeed, seedCash, prestigeGain,
} from '../data/config.js';
import { TRIAL } from '../trial/flag.js';
import { KEY as TRIAL_KEY, dress, loadTrial, sync, trialRun } from '../trial/log.js'; // 追逐小试玩用自己的存档和固定条件；开关关着时整段不进成品

const KEY = TRIAL ? TRIAL_KEY : 'vault-rush-save-v2', OLD = 'vault-rush-save-v1'; // V2 用自己的存档；第一次打开时把 V1 的进度抄过来，V1 那份不动
const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
const CAT = { up: byId(UPGRADES), crew: byId(CREW), talent: byId(TALENTS), biz: byId(BIZ), perk: byId(PERKS) };

const fresh = () => ({
  v: 1,
  cash: 0,
  earned: 0,        // 本轮累计收入（决定转生点数）
  lifetime: 0,      // 生涯累计收入
  xp: 0, level: 1, points: 0,
  up: {}, crew: {}, talent: {}, biz: {}, perk: {},
  banks: { 0: { unlocked: true, wins: 0, sec: 0, maxSec: 0, best: 0 } },
  intel: {},        // bankId -> {intel, job, jobN}
  mastery: {},      // method -> 累计件数
  trophies: [],     // 已收集的 bank.key
  legend: 0, prestiges: 0,
  ach: [],
  stat: { runs: 0, success: 0, bust: 0, loot: {}, bestHaul: 0, bestStack: 0, hoops: 0, boxes: 0, perfectArt: 0, bestClear: 0, bestOver: 0, bestStars: 0, nearMiss: 0, jumps: 0, trains: 0 },
  settings: { music: 0.6, sfx: 0.9, quality: 'auto', tier: null, shake: 1 },
  seen: {},         // 教程/提示标记
  last: Date.now(),
});

const deepMerge = (base, src) => {
  for (const k in src) {
    if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) deepMerge(base[k], src[k]);
    else if (src[k] !== undefined) base[k] = src[k];
  }
  return base;
};

const inBox = new Set(BOX_DROPS.map(([t]) => t));
/** 情报对这家银行有没有实际作用：加价的货得真有，停电得真有摄像头或激光可停 */
export const intelFits = (x, bank) => (x.minBank ?? 0) <= bank.id
  && (!x.typeMult || Object.keys(x.typeMult).some((t) => bank.loot.includes(inBox.has(t) ? 'box' : t)))
  && (!x.noCams || bank.features.includes('camera') || bank.features.includes('laser'));

export class State {
  constructor(storage) {
    this.bus = new Bus();
    this.storage = storage === undefined ? safeStorage() : storage;
    /** 浏览器存档是否真的可用。沙箱 iframe、隐私模式下为 false，界面据此提示玩家用存档码 */
    this.canPersist = canWrite(this.storage);
    this.hot = false; // 宿主有热更新接口：页面换新版本时进度能带过去（main 注入）
    this.d = fresh();
    if (TRIAL) dress(this.d);
    this._stats = null;
    this._dirty = 0;
  }

  // ---------- 存档 ----------
  load(raw) {
    if (TRIAL) return loadTrial(this, raw);
    try {
      let txt = raw ?? this.storage?.getItem(KEY); if (!txt && raw === undefined && (txt = this.storage?.getItem(OLD))) this.inherited = true;
      if (!txt) return false;
      const obj = typeof txt === 'string' ? JSON.parse(txt) : txt;
      if (!obj || obj.v !== 1) return false;
      this.d = deepMerge(fresh(), obj);
      this.touch();
      return true;
    } catch { return false; }
  }
  save() {
    if (TRIAL) sync(this); // 别的标签页打得更新，就先换成那一本
    this.d.last = Date.now();
    try { this.storage?.setItem(KEY, JSON.stringify(this.d)); } catch { this.canPersist = false; /* 沙箱环境可能禁用存储，或配额已满 */ }
  }
  exportCode() { this.d.last = Date.now(); return btoa(unescape(encodeURIComponent(JSON.stringify(this.d)))); }
  importCode(code) {
    try { return this.load(decodeURIComponent(escape(atob(code.trim()))), true) && (this.save(), true); } catch { return false; }
  }
  reset() { const s = this.d.settings; this.d = fresh(); this.d.settings = s; this.touch(); this.save(); }
  touch() { this._stats = null; this.bus.emit('change'); }

  // ---------- 购买 ----------
  lvl(cat, id) { return this.d[cat][id] || 0; }
  def(cat, id) { return CAT[cat][id]; }
  cost(cat, id) {
    const def = CAT[cat][id], l = this.lvl(cat, id);
    if (cat === 'talent') return 1;
    if (cat === 'perk') return def.cost(l);
    return Math.round(def.base * def.growth ** l);
  }
  isMax(cat, id) { return this.lvl(cat, id) >= (CAT[cat][id].max ?? Infinity); }
  isListed(cat, id) { return (CAT[cat][id].bank ?? 0) <= this.topBank(); }
  wallet(cat) { return cat === 'talent' ? 'points' : cat === 'perk' ? 'legend' : 'cash'; }
  canBuy(cat, id) { return !this.isMax(cat, id) && this.isListed(cat, id) && this.d[this.wallet(cat)] >= this.cost(cat, id); }
  buy(cat, id) {
    if (!this.canBuy(cat, id)) return false;
    this.d[this.wallet(cat)] -= this.cost(cat, id);
    this.d[cat][id] = this.lvl(cat, id) + 1;
    this.touch(); this.save();
    this.bus.emit('buy', cat, id);
    return true;
  }
  /** 当前界面里是否有买得起的东西（用于红点） */
  affordable(cat, filter = () => true) {
    return Object.values(CAT[cat]).filter((x) => filter(x) && this.canBuy(cat, x.id)).length;
  }

  // ---------- 银行 ----------
  bank(id) { return this.d.banks[id] || { unlocked: false, wins: 0, sec: 0, maxSec: 0, best: 0 }; }
  topBank() { let t = 0; for (const b of BANKS) if (this.bank(b.id).unlocked) t = b.id; return t; }
  canUnlock(id) { return id > 0 && !this.bank(id).unlocked && this.bank(id - 1).unlocked && this.bank(id - 1).wins > 0 && this.d.cash >= BANKS[id].unlock; }
  unlockBank(id) {
    if (!this.canUnlock(id)) return false;
    this.d.cash -= BANKS[id].unlock;
    this.d.banks[id] = { unlocked: true, wins: 0, sec: 0, maxSec: 0, best: 0 };
    this.touch(); this.save();
    return true;
  }
  setSec(id, sec) { const b = this.bank(id); if (b.unlocked) { b.sec = clamp(sec, 0, b.maxSec); this.touch(); } }

  /** 该银行当前的情报与悬赏（没有就抽一份并存下来） */
  intel(id) {
    if (!this.d.intel[id]) this.rollIntel(id);
    const it = this.d.intel[id];
    let job = JOBS.find((j) => j.id === it.job) || JOBS[0], n = this.jobN(job, id);
    if (!n) { job = this.rollJob(id); it.job = job.id; n = this.jobN(job, id); } // 车厢加长后「装满」不再现实：换一条
    return { intel: INTEL.find((x) => x.id === it.intel) || INTEL[0], job, jobN: n, jobText: job.text(n), jobReward: this.jobReward(id) };
  }
  /** 悬赏在这家银行的目标数；0 = 不适合出这一条 */
  jobN(job, id) {
    if (!job.kg) return job.n[id];
    const p = Math.min(80, Math.floor((job.kg[id] / this.stats().vanCap) * 20) * 5);
    return p >= 40 ? p : 0; // 车厢大到这家银行填不出样子就不出
  }
  rollJob(id) {
    const has = (t) => BANKS[id].loot.includes(t);
    const jobs = JOBS.filter((j) => this.jobN(j, id) > 0 && (j.id !== 'gold' || has('gold')) && (j.id !== 'cash' || has('cash')));
    return jobs[Math.floor(Math.random() * jobs.length)];
  }
  rollIntel(id) {
    const wins = this.bank(id).wins;
    const pool = INTEL.filter((x) => intelFits(x, BANKS[id]) && (wins > 0 || x.id === 'none'));
    let sum = pool.reduce((a, x) => a + x.w, 0), r = Math.random() * sum, pick = pool[0];
    for (const x of pool) if ((r -= x.w) <= 0) { pick = x; break; }
    // 第一次行动给一个新手一定碰得到的目标
    const job = wins === 0 && id === 0 ? JOBS.find((j) => j.id === 'cash') : this.rollJob(id);
    this.d.intel[id] = { intel: pick.id, job: job.id };
  }
  jobReward(id) { return Math.round(BANKS[id].bounty * BANKS[id].mult * SEC.valuePer ** this.bank(id).sec * (this.stats().valueMult)); }

  // ---------- 派生属性（玩法模块只读这里） ----------
  stats() {
    if (this._stats) return this._stats;
    const U = (id) => this.lvl('up', id), C = (id) => this.lvl('crew', id), T = (id) => this.lvl('talent', id), P = (id) => this.lvl('perk', id);
    const tb = { value: 0, time: 0, xp: 0 };
    for (const b of BANKS) if (this.d.trophies.includes(b.key)) for (const k in b.trophy.bonus) tb[k] += b.trophy.bonus[k];
    const methodMult = {}, mastery = {};
    for (const m of METHOD_ORDER) { mastery[m] = this.masteryLevel(m); methodMult[m] = 1 + mastery[m] * MASTERY.valuePer; }
    const s = {
      // —— 搬运
      moveSpeed: 4.3 * (1 + U('shoes') * 0.05),
      sprintMult: 1.55,
      stamina: 100 * (1 + T('escape') * 0.15),
      staminaDrain: 17 * 0.94 ** U('shoes'),      // 每秒，跑步时；负重越大消耗越快
      staminaRegen: 22,
      loadSlow: (1 - T('power') * 0.1) * 0.93 ** U('exo'), // 负重减速系数 (1 = 原始)
      bagCap: 10 + U('backpack') * 6 + T('power') * 2,
      grabRate: 5.5 * (1 + U('gloves') * 0.15),   // 每秒捆数（起始）
      comboRate: 1 + T('combo') * 0.12,           // 连扫加速幅度
      stackMax: 3 + U('exo'),
      stackRate: 2.4 * (1 + U('gloves') * 0.15),  // 每秒根数
      sway: 0.88 ** U('harness'),                 // 晃动倍率（越小越稳）
      throwRange: 7 * (1 + T('arm') * 0.1),       // 满蓄力米数
      hoopBonus: 0.25 + T('arm') * 0.1,           // 投篮奖励（额外价值比例）
      sackMax: T('arm') >= 3 ? 2 : 1,
      lockZone: 1 + U('pick') * 0.12,             // 亮区倍率
      lockPins: 3 - (U('pick') >= 4 ? 1 : 0),     // 需要撬几道
      luck: T('luck') * 0.15,
      cutTime: 3.6 * 0.84 ** U('cutter'),
      fragile: 0.82 ** U('foam'),                 // 易碎损耗倍率
      hasJack: U('jack') > 0, jackSpeed: 1 + Math.max(0, U('jack') - 1) * 0.18,
      hasWinch: U('winch') > 0, winchSpeed: 1 + Math.max(0, U('winch') - 1) * 0.25,
      drillTime: 9 * 0.8 ** U('drill'),
      // —— 对抗安保
      timeBonus: U('jammer') * 4 + C('hacker') * 2 + P('clock') * 4 + tb.time,
      noise: 1 - T('calm') * 0.12,                // 噪音掉时倍率
      guardSpeed: 1 - T('stall') * 0.04,
      waveGap: 1 + T('stall') * 0.1,
      hearts: 2 + U('vest'),                      // 可被抓次数，用完即被捕
      stun: 1 - T('escape') * 0.12,               // 被抓硬直倍率
      flash: U('flash'),
      camOff: Math.min(0.9, C('hacker') * 0.11),  // 摄像头失灵时间占比
      crew: Object.fromEntries(CREW.map((c) => [c.id, C(c.id)])),
      // —— 车辆 / 撤离
      vanCap: Math.round(140 * 1.28 ** U('cargo')),
      topSpeed: 1 + U('engine') * 0.04,
      loadPenalty: 0.24 * 0.93 ** U('engine'),    // 满载时极速/加速损失比例
      armorHP: 100 + U('armor') * 22,
      handling: 1 + U('tires') * 0.07 + T('drift') * 0.06,
      spikeProof: U('tires') >= 3,
      nitroCap: 1 + U('nitro') * 0.2,             // 罐容量（1 = 约 1.8 秒喷射）
      nitroGain: 1 + C('driver') * 0.1 + T('near') * 0.2,
      nearBonus: 1 + T('near') * 0.2,
      oil: U('oil'),
      hitMult: 1 - C('driver') * 0.06,            // 受撞伤害/掉货倍率
      starBonus: 0.08 + T('outlaw') * 0.02,       // 每颗星收益加成
      insure: 0.2 + T('insure') * 0.08,           // 失败时保住的比例
      // —— 收益
      valueMult: (1 + T('apprais') * 0.06) * (1 + tb.value) * (1 + this.d.ach.length * 0.01) * (1 + P('legend') * 0.25),
      xpMult: (1 + tb.xp) * (1 + P('veteran') * 0.3),
      methodMult, mastery,
      bizMult: 1 + P('tycoon') * 0.5,
    };
    return (this._stats = s);
  }

  // ---------- 熟练度 ----------
  masteryLevel(m) {
    const n = this.d.mastery[m] || 0;
    let l = 0;
    while (l < MASTERY.max && n >= masteryNeed(m, l + 1)) l++;
    return l;
  }
  masteryInfo(m) {
    const n = this.d.mastery[m] || 0, l = this.masteryLevel(m);
    const a = l ? masteryNeed(m, l) : 0, b = masteryNeed(m, l + 1);
    return { level: l, count: n, max: l >= MASTERY.max, progress: l >= MASTERY.max ? 1 : (n - a) / (b - a), need: b, bonus: l * MASTERY.valuePer };
  }

  // ---------- 行动 ----------
  /** 生成一次行动的参数包，heist / escape / settle 共用同一个对象 */
  createRun(bankId, opt = {}) {
    if (TRIAL && !opt.bare) return trialRun(this, opt);
    const bank = BANKS[bankId], b = this.bank(bankId), st = this.stats();
    const { intel, job, jobN, jobText, jobReward } = this.intel(bankId);
    const sec = opt.sec ?? b.sec;
    return {
      bankId, bank, sec, stats: st, intel, job, jobN, jobText, jobReward,
      seed: opt.seed ?? Math.floor(Math.random() * 1e9),
      time: Math.max(SEC.minTime, bank.time + sec * SEC.timePer + st.timeBonus + (intel.time || 0)),
      baseStars: clamp(bank.stars + Math.floor(sec / SEC.starEvery) + (intel.stars || 0), 1, 5),
      trophyTaken: this.d.trophies.includes(bank.key),
      // —— 行动中累积（heist 填写）
      cargo: [],          // [{type, value, weight, name, hoop?, quality?, trophy?}] 已装车
      stars: 0,           // 结算用最终星级（heist 退出时写入）
      overstay: 0,        // 警报后停留秒数
      grabs: 0,           // 被保安抓到次数
      handled: {},        // method -> 件数（熟练度）
      count: {},          // type -> 件数（装车）
      boxes: 0, hoops: 0, bestStack: 0, perfectArt: 0,
      clear: 0,           // 搬空比例 0..1（按价值）
      busted: false,      // 在金库里被捕
      empty: false,       // 空车离开（main.finishHeist 写入），结算时不算成功也不算失败
      // —— 撤离中累积（escape 填写）
      lost: 0,            // 撤离中掉落的赃款价值
      nearMiss: 0, nearCash: 0,
      armorLeft: 1,
      loadRatio: 0,       // 出发时载重比例
      jumped: false, beatTrain: false,
      escaped: false,
    };
  }
  /** 单件战利品的最终价值（含银行/安保等级/情报/熟练度/全局加成） */
  lootValue(type, run, quality = 1) {
    const def = LOOT[type];
    return Math.round(def.value * run.bank.mult * SEC.valuePer ** run.sec * (run.intel.value || 1) * (run.intel.typeMult?.[type] || 1)
      * (run.stats.methodMult[def.method] || 1) * run.stats.valueMult * quality);
  }
  cargoValue(run) { return run.cargo.reduce((a, c) => a + c.value, 0); }

  /** 空手而归：只记一次出动，情报与悬赏原样留着，没有胜场 / 安保 / 经验 / 熟练度 / 成就 */
  _settleEmpty(run) {
    const d = this.d, before = { level: d.level, xp: d.xp, cash: d.cash };
    d.stat.runs++;
    if (!this.bank(0).wins) d.seen.heist = false; // 新手误触空车开走：下次重新引导
    this.touch(); this.save();
    return { ok: false, empty: true, busted: false, lines: [], gross: 0, lost: 0, kept: 1, net: 0, starMult: 1, starCash: 0, stars: 0, near: 0, nearMiss: 0, job: { ok: false, text: run.jobText, reward: 0 }, total: 0, trophy: null, xp: 0, before, level: d.level, ups: 0, pts: 0, mast: [], ach: [], secUp: false, sec: run.sec, clear: 0, bank: run.bank };
  }
  /** 结算。返回逐行明细供结果界面展示 */
  settle(run) {
    if (run.empty || (run.escaped && !run.busted && !run.cargo.length)) return this._settleEmpty(run);
    const d = this.d, st = run.stats, before = { level: d.level, xp: d.xp, cash: d.cash };
    const gross = this.cargoValue(run);
    const ok = run.escaped && !run.busted;
    const lost = Math.min(gross, Math.round(run.lost));
    let net = gross - lost;
    const lines = [];
    const groups = {};
    for (const c of run.cargo) { const g = (groups[c.type] ||= { type: c.type, name: LOOT[c.type].name, n: 0, value: 0 }); g.n++; g.value += c.value; }
    lines.push(...Object.values(groups).sort((a, b) => b.value - a.value));
    const starMult = ok ? 1 + run.stars * st.starBonus : 1;
    const starCash = Math.round(net * (starMult - 1));
    const near = ok ? Math.round(run.nearCash) : 0;
    const jobOk = ok && !!run.job.test(run, run.jobN);
    let kept = 1;
    if (!ok) { kept = st.insure; net = Math.round(net * kept); }
    const job = jobOk ? run.jobReward : 0;
    const total = net + starCash + near + job;
    // 首次搬空/镇馆之宝
    let trophy = null;
    if (ok && run.cargo.some((c) => c.type === 'trophy') && !d.trophies.includes(run.bank.key)) { d.trophies.push(run.bank.key); trophy = run.bank.trophy; }
    // 经验
    const xp = Math.round((ok ? 1 : 0.4) * (45 + run.bankId * 22 + run.sec * 8 + run.clear * 80 + run.stars * 10 + (jobOk ? 30 : 0)) * st.xpMult);
    d.xp += xp;
    let ups = 0;
    while (d.xp >= xpNeed(d.level)) { d.xp -= xpNeed(d.level); d.level++; ups++; }
    const pts = ups * 2; d.points += pts;
    // 熟练度
    const mast = [];
    for (const m in run.handled) {
      const a = this.masteryLevel(m);
      d.mastery[m] = (d.mastery[m] || 0) + run.handled[m];
      const b = this.masteryLevel(m);
      if (b > a) mast.push({ method: m, from: a, to: b });
    }
    // 统计
    const S = d.stat;
    S.runs++; ok ? S.success++ : S.bust++;
    if (ok) for (const t in run.count) S.loot[t] = (S.loot[t] || 0) + run.count[t];
    S.bestHaul = Math.max(S.bestHaul, total); S.bestStack = Math.max(S.bestStack, run.bestStack);
    S.hoops += run.hoops; S.boxes += run.boxes; S.nearMiss += run.nearMiss;
    if (ok) {
      S.perfectArt += run.perfectArt; S.bestClear = Math.max(S.bestClear, run.clear); S.bestOver = Math.max(S.bestOver, run.overstay);
      S.bestStars = Math.max(S.bestStars, run.stars); S.jumps += run.jumped ? 1 : 0; S.trains += run.beatTrain ? 1 : 0;
    }
    const b = d.banks[run.bankId] ||= { unlocked: true, wins: 0, sec: 0, maxSec: 0, best: 0 };
    let secUp = false;
    if (ok) {
      b.wins++; b.best = Math.max(b.best, total);
      if (run.sec === b.maxSec) { b.maxSec++; secUp = true; }
    }
    this.gain(total);
    this.rollIntel(run.bankId);
    const ach = this.checkAch();
    this.touch(); this.save();
    return { ok, empty: false, busted: run.busted, lines, gross, lost, kept, net, starMult, starCash, stars: run.stars, near, nearMiss: run.nearMiss, job: { ok: jobOk, text: run.jobText, reward: job }, total, trophy, xp, before, level: d.level, ups, pts, mast, ach, secUp, sec: run.sec, clear: run.clear, bank: run.bank };
  }
  gain(n) { this.d.cash += n; this.d.earned += n; this.d.lifetime += n; }
  checkAch() {
    const got = [];
    for (const a of ACHIEVEMENTS) if (!this.d.ach.includes(a.id) && a.test(this.d)) { this.d.ach.push(a.id); got.push(a); }
    if (got.length) this._stats = null;
    return got;
  }

  // ---------- 被动收入 ----------
  bizIncome(id) { const x = CAT.biz[id]; return x.inc * this.lvl('biz', id) * (1 + Math.floor(this.lvl('biz', id) / 25) * 0.5) * this.stats().bizMult; }
  idleRate() { return BIZ.reduce((a, b) => a + this.bizIncome(b.id), 0); }
  tick(dt) { const r = this.idleRate(); if (r > 0) this.gain(r * dt); }
  /**
   * 离开期间的收入：关页面与切后台同一口径（前台速率 × offlineRate，封顶 offlineCap）。
   * 入账并返回 {secs, cash}；不足 min 秒或没有收入返回 null
   */
  claimOffline(secs = (Date.now() - this.d.last) / 1000, min = 60) {
    secs = clamp(secs, 0, IDLE.offlineCap);
    const cash = Math.floor(this.idleRate() * secs * IDLE.offlineRate);
    if (secs < min || cash <= 0) return null;
    this.gain(cash); this.save(); this.bus.emit('change');
    return { secs, cash };
  }

  // ---------- 转生 ----------
  prestigeInfo() {
    const open = (this.bank(PRESTIGE.unlockBank).wins || 0) > 0 || this.d.prestiges > 0;
    return { open, gain: prestigeGain(this.d.earned), earned: this.d.earned };
  }
  prestige() {
    const { open, gain } = this.prestigeInfo();
    if (!open || gain < 1) return false;
    const d = this.d, f = fresh(), keep = [0, 0.3, 0.6, 1][d.perk.keep || 0];
    const crew = Object.fromEntries(Object.entries(d.crew).map(([k, v]) => [k, Math.floor(v * keep)]));
    // 保留：天赋/等级/熟练度/收藏/成就/统计/设置；重置：现金/装备/车辆/生意/银行
    Object.assign(d, { cash: seedCash(d.perk.seed || 0), earned: 0, up: f.up, biz: f.biz, crew, banks: f.banks, intel: {}, legend: d.legend + gain, prestiges: d.prestiges + 1 });
    this.checkAch(); this.touch(); this.save();
    return gain;
  }
}

function safeStorage() { try { const s = globalThis.localStorage; s.getItem('x'); return s; } catch { return null; } }
function canWrite(s) { try { s.setItem(KEY + '-probe', '1'); s.removeItem?.(KEY + '-probe'); return true; } catch { return false; } }

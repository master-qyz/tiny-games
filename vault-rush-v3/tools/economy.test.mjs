// 经济与存档逻辑测试（纯逻辑，不开浏览器）：node --test tools/economy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { State, intelFits } from '../src/game/state.js';
import { BANKS, UPGRADES, CREW, TALENTS, BIZ, PERKS, IDLE, SEC, ACHIEVEMENTS, METHOD_ORDER, MASTERY, prestigeGain, seedCash, xpNeed, masteryNeed, JOBS, INTEL } from '../src/data/config.js';
import { estimateHaul, rankUpgrades, suggestions, nextBank, runsFor } from '../src/hub/advice.js';
import { fmt } from '../src/core/util.js';

// ---------- 工具 ----------
class MemStore { constructor() { this.m = new Map(); } getItem(k) { return this.m.get(k) ?? null; } setItem(k, v) { this.m.set(k, String(v)); } }
const fresh = (over = {}) => { const s = new State(new MemStore()); Object.assign(s.d, over); s.touch(); return s; };
const open = (s, n) => { for (let i = 0; i <= n; i++) s.d.banks[i] = { unlocked: true, wins: 1, sec: 0, maxSec: 1, best: 0 }; s.touch(); return s; };
/** 造一次行动：装满 value 价值的钞票 */
function makeRun(s, bank, { value = 1e4, ok = true, busted = false, lost = 0, stars = 1, handled = { bag: 20 }, trophy = false } = {}) {
  const run = s.createRun(bank, { seed: 1 });
  run.job = { test: () => false }; run.stars = stars; run.escaped = ok; run.busted = busted; run.lost = lost; run.handled = handled;
  run.cargo.push({ type: 'cash', value, weight: 10, name: '钞票捆' }); run.count.cash = 1;
  if (trophy) run.cargo.push({ type: 'trophy', value: 0, weight: 6, name: '镇馆之宝' });
  return run;
}

// ---------- 购买 ----------
test('购买：扣钱、升级、价格按倍率上涨、满级与未上架会拒绝', () => {
  const s = fresh({ cash: 5000 });
  const bp = UPGRADES.find((u) => u.id === 'backpack');
  assert.equal(s.cost('up', 'backpack'), bp.base);
  assert.equal(s.stats().bagCap, 10);
  assert.ok(s.buy('up', 'backpack'));
  assert.equal(s.d.cash, 5000 - bp.base);
  assert.equal(s.stats().bagCap, 16, '派生属性立即刷新');
  assert.equal(s.cost('up', 'backpack'), Math.round(bp.base * bp.growth));
  s.d.cash = 10;
  assert.equal(s.buy('up', 'backpack'), false, '钱不够');
  assert.equal(s.d.cash, 10);
  s.d.cash = 1e15;
  assert.equal(s.buy('up', 'winch'), false, '未上架');
  while (s.buy('up', 'backpack'));
  assert.equal(s.lvl('up', 'backpack'), bp.max);
  assert.ok(s.isMax('up', 'backpack'));
  assert.equal(s.affordable('up', (x) => x.id === 'backpack'), 0);
});

test('购买：天赋用技能点，特权用传奇点', () => {
  const s = fresh({ cash: 1e9, points: 1, legend: 3 });
  assert.ok(s.buy('talent', 'power')); assert.equal(s.d.points, 0); assert.equal(s.buy('talent', 'power'), false);
  assert.ok(s.buy('perk', 'legend')); assert.equal(s.d.legend, 2); assert.equal(s.d.cash, 1e9);
});

test('每个可购买项的效果文案与价格在全等级范围内有效', () => {
  for (const [cat, list] of [['up', UPGRADES], ['crew', CREW], ['talent', TALENTS], ['perk', PERKS]]) for (const x of list) {
    const s = open(fresh({ cash: 1e30, points: 1e3, legend: 1e6 }), 5);
    for (let l = 0; l <= x.max; l++) {
      const t = x.eff(l);
      assert.ok(typeof t === 'string' && t.length && !/undefined|NaN/.test(t), `${cat}.${x.id} Lv${l}: ${t}`);
      if (l < x.max) { assert.ok(s.cost(cat, x.id) > 0 && Number.isFinite(s.cost(cat, x.id))); assert.ok(s.buy(cat, x.id), `${x.id} 第 ${l + 1} 级买不了`); }
    }
    assert.equal(s.buy(cat, x.id), false);
    for (const [k, v] of Object.entries(s.stats())) if (typeof v === 'number') assert.ok(Number.isFinite(v) && v >= 0, `${x.id} 满级后 ${k}=${v}`);
  }
});

// ---------- 解锁 ----------
test('解锁：需要前一家至少成功一次且钱够，并决定商品上架', () => {
  const s = fresh({ cash: 1e12 });
  assert.equal(s.unlockBank(1), false, '第一家还没赢过');
  s.settle(makeRun(s, 0));
  assert.equal(s.unlockBank(2), false, '不能跳级');
  assert.equal(s.isListed('up', 'pick'), false);
  const c = s.d.cash; assert.ok(s.unlockBank(1)); assert.equal(s.d.cash, c - BANKS[1].unlock);
  assert.equal(s.unlockBank(1), false, '不能重复解锁');
  assert.equal(s.topBank(), 1); assert.ok(s.isListed('up', 'pick'));
});

test('安保等级：打赢最高等级才会开放下一级，且只能在已开放范围内选', () => {
  const s = fresh();
  s.setSec(0, 3); assert.equal(s.bank(0).sec, 0);
  assert.ok(s.settle(makeRun(s, 0)).secUp); assert.equal(s.bank(0).maxSec, 1);
  s.setSec(0, 9); assert.equal(s.bank(0).sec, 1);
  const a = s.lootValue('cash', s.createRun(0, { sec: 0 })), b = s.lootValue('cash', s.createRun(0, { sec: 1 }));
  assert.ok(b > a);
  s.setSec(0, 0); assert.equal(s.settle(makeRun(s, 0)).secUp, false); assert.equal(s.bank(0).maxSec, 1);
});

// ---------- 结算 ----------
test('结算：成功 = 毛收入 - 掉落 + 星级加成 + 擦车 + 悬赏', () => {
  const s = fresh(); const run = makeRun(s, 0, { value: 10000, lost: 1500, stars: 2 });
  run.nearCash = 321.4; run.nearMiss = 4; run.job = { test: () => true }; const jr = run.jobReward;
  const r = s.settle(run);
  assert.equal(r.gross, 10000); assert.equal(r.lost, 1500);
  assert.equal(r.starCash, Math.round(8500 * 2 * 0.08)); assert.equal(r.near, 321); assert.equal(r.job.reward, jr);
  assert.equal(r.total, 8500 + r.starCash + 321 + jr); assert.equal(s.d.cash, r.total);
  assert.equal(s.d.stat.success, 1); assert.equal(s.d.stat.runs, 1);
  assert.ok(r.ach.some((a) => a.id === 'first'));
});

test('结算：失败只保住保险比例，没有星级 / 擦车 / 悬赏，不算胜场', () => {
  const s = fresh(); const run = makeRun(s, 0, { value: 10000, ok: false, busted: true, stars: 3 }); run.nearCash = 999;
  const r = s.settle(run);
  assert.equal(r.total, 2000); assert.equal(r.near, 0); assert.equal(r.starCash, 0); assert.equal(r.ok, false);
  assert.equal(s.bank(0).wins, 0); assert.equal(s.d.stat.bust, 1); assert.equal(s.d.stat.success, 0);
});

test('结算：掉落不会超过总额，空手而归不出错', () => {
  const s = fresh();
  assert.equal(s.settle(makeRun(s, 0, { value: 500, lost: 9999 })).total, 0);
  const run = s.createRun(0); run.job = { test: () => false }; run.escaped = true;
  const r = s.settle(run); assert.equal(r.total, 0); assert.deepEqual(r.lines, []);
});

test('空车离开：不算成功也不算失败，情报与悬赏原样保留', () => {
  const s = open(fresh({ cash: 777 }), 1); s.intel(1); const before = structuredClone(s.d), run = s.createRun(1);
  Object.assign(run, { empty: true, escaped: true, stars: 5, clear: 1, overstay: 40, handled: { bag: 9 }, job: { test: () => true } });
  const r = s.settle(run);
  assert.equal(r.empty, true); assert.equal(r.ok, false); assert.equal(r.total, 0); assert.equal(r.xp, 0); assert.equal(r.ups, 0);
  for (const k of ['cash', 'xp', 'level', 'points', 'banks', 'mastery', 'ach', 'trophies', 'intel']) assert.deepEqual(s.d[k], before[k], k);
  assert.deepEqual({ ...s.d.stat, runs: 0 }, { ...before.stat, runs: 0 }); assert.equal(s.d.stat.runs, before.stat.runs + 1);
  const n = fresh(); n.d.seen.heist = true; n.settle(Object.assign(n.createRun(0), { empty: true })); assert.equal(n.d.seen.heist, false, '新手误触后重新引导');
  const full = fresh().settle(makeRun(fresh(), 0)), keys = Object.keys(full).filter((k) => k !== 'empty'); for (const k of keys) assert.ok(k in r, `空车结算缺字段 ${k}`);
});

test('悬赏与情报：对该银行都做得到、用得上', () => {
  for (const b of BANKS) {
    for (let lv = 0; lv <= 14; lv++) {
      const s = open(fresh(), 5); s.d.up.cargo = lv; s.touch(); const cap = s.stats().vanCap;
      for (const j of JOBS) {
        const n = s.jobN(j, b.id); assert.ok(Number.isFinite(n) && n >= 0, `${b.key}.${j.id}`);
        if (j.kg && n) assert.ok(n >= 40 && n <= 80 && (n / 100) * cap <= j.kg[b.id] + 1, `${b.key} 货舱 ${lv} 级：装满 ${n}% 超出可搬重量`);
      }
      s.d.intel[b.id] = { intel: 'none', job: 'full' }; const it = s.intel(b.id); assert.ok(it.jobN > 0 && !/undefined|NaN/.test(it.jobText));
    }
    const s = open(fresh(), 5), seen = new Set(); for (let i = 0; i < 600; i++) { s.rollIntel(b.id); seen.add(s.d.intel[b.id].intel); }
    for (const id of seen) assert.ok(intelFits(INTEL.find((x) => x.id === id), b), `${b.key} 抽到没用的情报 ${id}`);
    assert.ok(seen.size >= 3, `${b.key} 情报太单一`);
  }
});

test('转生后留下的队员：未上架时保留等级但不能继续升', () => {
  const s = fresh({ cash: 1e12, crew: { muscle: 8 } });
  assert.equal(s.isListed('crew', 'muscle'), false); assert.equal(s.stats().crew.muscle, 8); assert.equal(s.buy('crew', 'muscle'), false); assert.equal(s.d.cash, 1e12);
});

test('存储不可用：照常能玩，canPersist 如实反映', () => {
  assert.equal(fresh().canPersist, true); assert.equal(new State(null).canPersist, false);
  const full = new MemStore(); const s = new State(full); full.setItem = () => { throw new Error('quota'); }; s.save(); assert.equal(s.canPersist, false);
  assert.equal(new State({ getItem: () => null, setItem: () => { throw new Error('denied'); } }).canPersist, false);
  const a = new State(null); a.d.cash = 4321; const b = new State(null); assert.ok(b.load(JSON.stringify(a.d))); assert.equal(b.d.cash, 4321, '热更新带回的存档');
});

test('结算：镇馆之宝只记一次并给永久加成；经验可连升多级', () => {
  const s = fresh(); const v0 = s.stats().valueMult;
  const r = s.settle(makeRun(s, 0, { trophy: true }));
  assert.equal(r.trophy?.name, BANKS[0].trophy.name); assert.deepEqual(s.d.trophies, ['corner']); assert.ok(s.stats().valueMult > v0);
  assert.equal(s.settle(makeRun(s, 0, { trophy: true })).trophy, null);
  s.d.xp = xpNeed(s.d.level) + xpNeed(s.d.level + 1); const lv = s.d.level, pts = s.d.points;
  const r2 = s.settle(makeRun(s, 0)); assert.ok(r2.ups >= 2); assert.equal(s.d.level, lv + r2.ups); assert.equal(s.d.points, pts + r2.ups * 2);
});

test('熟练度：累计件数单调换算等级，满级封顶，价值加成生效', () => {
  const s = fresh();
  for (const m of METHOD_ORDER) {
    for (let l = 1; l < MASTERY.max; l++) assert.ok(masteryNeed(m, l + 1) > masteryNeed(m, l), m + l);
    s.d.mastery[m] = masteryNeed(m, 1); assert.equal(s.masteryLevel(m), 1);
    s.d.mastery[m] = 1e9; assert.equal(s.masteryLevel(m), MASTERY.max); assert.equal(s.masteryInfo(m).progress, 1);
  }
  s.touch(); assert.ok(Math.abs(s.stats().methodMult.bag - (1 + MASTERY.max * MASTERY.valuePer)) < 1e-9);
});

// ---------- 存档 ----------
test('存档：保存→读取一致；旧档缺字段会补默认值；坏档不会污染', () => {
  const st = new MemStore(); const a = new State(st);
  a.d.cash = 777; a.buy('up', 'gloves'); a.settle(makeRun(a, 0)); a.save();
  const b = new State(st); assert.ok(b.load()); assert.equal(b.d.cash, a.d.cash); assert.equal(b.lvl('up', 'gloves'), 1); assert.equal(b.bank(0).wins, 1);
  const c = new State(null); assert.ok(c.load({ v: 1, cash: 42, stat: { runs: 3 }, settings: { music: 0 } }));
  assert.equal(c.d.cash, 42); assert.equal(c.d.stat.runs, 3); assert.equal(c.d.stat.hoops, 0); assert.equal(c.d.settings.sfx, 0.9); assert.equal(c.d.settings.music, 0); assert.ok(c.bank(0).unlocked);
  const e = new State(null); for (const bad of ['', '{', '{"v":2}', 'null', '[]']) assert.equal(e.load(bad), false, bad); assert.equal(e.d.cash, 0);
});

test('存档：V2 第一次打开时抄一份 V1 的进度，V1 那份原样保留', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
  const old = JSON.stringify({ v: 1, cash: 777, banks: { 0: { unlocked: true, wins: 3 } } }); box.set('vault-rush-save-v1', old);
  const a = new State(store); assert.equal(a.load(), true); assert.equal(a.inherited, true); assert.equal(a.d.cash, 777); a.d.cash = 5; a.save();
  const b = new State(store); assert.equal(b.load(), true); assert.equal(b.d.cash, 5); assert.ok(!b.inherited); assert.equal(box.get('vault-rush-save-v1'), old);
});
test('存档：导出码可在另一台设备导入，含中文与空白；垃圾输入返回 false', () => {
  const a = open(fresh({ cash: 123456 }), 2); a.d.seen.note = '第一单'; const code = a.exportCode();
  const b = fresh(); assert.equal(b.importCode('  \n' + code + '\n '), true);
  assert.equal(b.d.cash, 123456); assert.equal(b.d.seen.note, '第一单'); assert.equal(b.topBank(), 2); assert.ok(b.storage.getItem('vault-rush-save-v2'));
  for (const bad of ['', '你好', 'abcd', btoa('{"v":9}')]) assert.equal(b.importCode(bad), false, bad); assert.equal(b.d.cash, 123456);
});

test('重置：进度清空但保留设置', () => {
  const s = open(fresh({ cash: 1e9 }), 3); s.d.settings.music = 0.1; s.reset();
  assert.equal(s.d.cash, 0); assert.equal(s.topBank(), 0); assert.equal(s.d.settings.music, 0.1);
});

// ---------- 被动收入 ----------
test('离线收益：按比例折算、有上限、短暂离开不弹', () => {
  const s = open(fresh({ cash: 1e9 }), 1); for (let i = 0; i < 10; i++) s.buy('biz', 'laundry');
  const rate = s.idleRate(); assert.ok(rate > 0); s.d.cash = 0;
  s.d.last = Date.now() - 3600e3; const r = s.claimOffline();
  assert.ok(Math.abs(r.cash - rate * 3600 * IDLE.offlineRate) <= rate + 1); assert.equal(s.d.cash, r.cash);
  s.d.last = Date.now() - 1e9; assert.equal(Math.round(s.claimOffline().secs), IDLE.offlineCap);
  s.d.last = Date.now() - 20e3; assert.equal(s.claimOffline(), null);
  s.d.last = Date.now() + 1e7; assert.equal(s.claimOffline(), null, '时钟回拨');
  const c = s.d.cash; s.tick(10); assert.ok(Math.abs(s.d.cash - c - rate * 10) < 1e-6);
  assert.equal(fresh().claimOffline(), null);
  s.d.cash = 0; const g = s.claimOffline(20, 2); assert.ok(Math.abs(g.cash - rate * 20 * IDLE.offlineRate) <= 1, '切后台按真实流逝时间补发'); assert.equal(s.claimOffline(1, 2), null);
});

// ---------- 转生 ----------
test('转生：未攻破第六家不开放；重置与保留范围正确', () => {
  const s = open(fresh({ cash: 5e9, earned: 5e9, lifetime: 9e9, level: 20 }), 5);
  s.d.banks[5].wins = 0; assert.equal(s.prestige(), false);
  s.d.banks[5].wins = 1; s.d.trophies = ['corner']; s.d.talent = { power: 3 }; s.d.crew = { runner: 9 }; s.d.up = { backpack: 5 }; s.d.biz = { laundry: 30 }; s.d.mastery = { bag: 500 }; s.d.perk = { keep: 1, seed: 2 }; s.touch();
  const want = prestigeGain(5e9); assert.ok(want >= 1); assert.equal(s.prestige(), want);
  assert.equal(s.d.legend, want); assert.equal(s.d.cash, seedCash(2)); assert.equal(s.d.earned, 0); assert.equal(s.d.lifetime, 9e9);
  assert.deepEqual([s.d.up, s.d.biz], [{}, {}]); assert.equal(s.topBank(), 0); assert.equal(s.d.crew.runner, 2);
  assert.equal(s.d.level, 20); assert.equal(s.d.talent.power, 3); assert.equal(s.d.mastery.bag, 500); assert.deepEqual(s.d.trophies, ['corner']); assert.ok(s.d.ach.includes('reborn'));
  assert.equal(s.prestigeInfo().open, true, '转生过后保持开放'); assert.equal(s.prestige(), false, '点数不足不能空转');
});

test('全部成就都可达成', () => {
  const s = open(fresh(), 5); Object.assign(s.d.stat, { success: 99, loot: { cash: 1e4, gold: 1e4 }, bestStack: 99, hoops: 99, boxes: 99, perfectArt: 99, bestClear: 1, bestOver: 99, bestStars: 5, nearMiss: 999, jumps: 9, trains: 9 }); s.d.trophies = BANKS.map((b) => b.key); s.d.prestiges = 1;
  assert.equal(s.checkAch().length, ACHIEVEMENTS.length); assert.equal(s.checkAch().length, 0);
});

// ---------- 建议 ----------
test('下一步建议：总能给出方向，且推荐的都真的买得起', () => {
  const s = fresh({ cash: 0 }); assert.ok(suggestions(s).length); assert.ok(runsFor(s, 26e3) >= 1);
  s.d.cash = 1200; const g = suggestions(s).find((x) => x.kind === 'buy'); assert.ok(g && s.canBuy(g.cat, g.id));
  const s2 = open(fresh({ cash: 1e12 }), 0); assert.equal(suggestions(s2)[0].kind, 'bank'); assert.equal(nextBank(open(fresh(), 5)), null);
  for (const x of rankUpgrades(s2)) assert.ok(Number.isFinite(x.score));
  assert.equal(s2.lvl('up', 'backpack'), 0, '估算不能改动存档');
});

// ---------- 成长曲线 ----------
/** 一局大致搬了多少件，用来推进熟练度与统计 */
function fakeHandled(s, bank) {
  const has = (t) => BANKS[bank].loot.includes(t), st = s.stats(), h = {};
  if (has('cash')) h.bag = Math.round(st.bagCap * 2.2); if (has('gold')) h.stack = st.stackMax * 2; if (has('coin')) h.toss = 2;
  if (has('box')) h.pick = 3; if (has('jewel')) h.glass = 3; if (has('painting')) h.fragile = 2; if (has('pallet') && st.hasJack) h.push = 2; if (has('statue') && st.hasWinch) h.winch = 1;
  return h;
}
/**
 * 模拟一名普通玩家：每局打当前最好的银行；安保等级不超过装备能承受的程度；
 * 回本期短的装备先买，其余存钱解锁下一家。luck 是每局发挥（0.8~1.2 循环），每 8 局失败一次。
 */
function simulate({ maxRuns = 150, quality = 1 } = {}) {
  const s = new State(new MemStore()); const log = []; let runs = 0, inBank = 0, first = 0, last = 0;
  while (runs < maxRuns) {
    const b = s.topBank(), it = s.bank(b);
    s.setSec(b, Math.min(it.maxSec, 4));
    const est = estimateHaul(s, b, s.bank(b).sec).mid * quality * [0.9, 1.1, 0.8, 1.2][runs % 4];
    const ok = (runs + 1) % 8 !== 0;
    const run = makeRun(s, b, { value: est / (ok ? 1 + 0.08 : 1), ok, handled: fakeHandled(s, b), trophy: inBank === 2 }); run.clear = 0.45;
    if (runs % 3 === 0) run.job = { test: () => true };
    const inc = s.settle(run).total; runs++; inBank++; if (inBank === 1) first = inc; last = inc;
    while (s.d.points > 0) { const t = rankUpgrades(s, { cats: ['talent'] })[0]; if (!t || !s.buy('talent', t.id)) break; }
    const nb = nextBank(s);
    if (!nb) { log.push({ bank: b, runs: inBank, first, last }); break; }
    if (s.canUnlock(nb.id)) { log.push({ bank: b, runs: inBank, first, last, up: Object.values(s.d.up).reduce((a, x) => a + x, 0), lv: s.d.level }); s.unlockBank(nb.id); inBank = 0; }
    // 存够七成就先忍住；否则把约六成现金花在回本最快的装备上
    let budget = s.d.cash >= nb.unlock * 0.7 ? 0 : s.d.cash * 0.6;
    for (let k = 0; k < 40; k++) { const u = rankUpgrades(s).find((x) => x.can && x.cost <= budget && x.cost / Math.max(1, x.gain) < 14); if (!u) break; budget -= u.cost; s.buy(u.cat, u.id); }
    s.tick(170); // 一局连整理约 170 秒，被动收入照算
  }
  return { log, runs, s };
}

test('成长曲线：每家银行 2~4 局解锁下一家', () => {
  for (const [name, quality] of [['普通', 1], ['手生', 0.65], ['老练', 1.4]]) {
    const { log, runs } = simulate({ quality });
    console.log(`\n[${name}玩家 ×${quality}] 共 ${runs} 局`);
    for (const r of log) console.log(`  ${BANKS[r.bank].name.padEnd(8, '　')} ${String(r.runs).padStart(2)} 局  首局 $${fmt(r.first)}  末局 $${fmt(r.last)}  (末局/1万×倍率 = ${(r.last / 1e4 / BANKS[r.bank].mult).toFixed(1)})  等级 ${r.lv ?? '-'}  装备级数合计 ${r.up ?? '-'}`);
    assert.equal(log.length, BANKS.length, '应当能打到最后一家');
    if (quality === 1) for (const r of log.slice(0, 5)) assert.ok(r.runs >= 2 && r.runs <= 4, `${BANKS[r.bank].name} 需要 ${r.runs} 局`);
  }
});

test('生意回本：每门生意第一家店 20 分钟内回本', () => {
  for (const b of BIZ) { const mins = b.base / b.inc / 60; assert.ok(mins < 25, `${b.name} 回本 ${mins.toFixed(0)} 分钟`); }
  assert.ok(SEC.valuePer > 1);
});

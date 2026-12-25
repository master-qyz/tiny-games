// 基地八个标签页的内容。每个函数返回 { title, sub, body, foot?, sync() }，由 base.js 装进面板。
import { h, money, fmt, pct, clamp } from '../core/util.js';
import {
  BANKS, SEC, LOOT, UPGRADES, CREW, TALENTS, BRANCHES, BIZ, IDLE, PERKS, PRESTIGE, ACHIEVEMENTS, METHODS, METHOD_ORDER, MASTERY,
} from '../data/config.js';
import { icon } from '../ui/icons.js';
import { bankImage } from '../ui/bankart.js';
import { bar, stars, kick, bonusText, duration } from '../ui/widgets.js';
import { upgradeRow, pointRow, priceButton } from './rows.js';
import { estimateHaul, round2 } from './advice.js';
import { confirmBox } from './settings.js';

const group = (title, note, ...kids) => h('section.group', h('h3', title, note && h('small', note)), ...kids);
const KIND_ICON = { cash: 'cash', coin: 'toss', gold: 'gold', box: 'box', jewel: 'diamond', painting: 'fragile', pallet: 'push', statue: 'statue' };
const KIND_NAME = { box: '保管箱' };
const SHORT = ['信用社', '储蓄行', '珠宝行', '商业行', '博物馆', '储备库'];
const FEATURE = { camera: '摄像头', laser: '激光', patrol: '巡逻保安', gate: '深库闸门' };

// ============================================================ 行动
export function jobPanel(hub) {
  const { state } = hub;
  const nb = BANKS.find((b) => !state.bank(b.id).unlocked);
  const stamps = BANKS.map((b) => {
    const open = state.bank(b.id).unlocked, wins = state.bank(b.id).wins, near = nb && b.id === nb.id;
    const el = h('button.stamp' + (open ? '.open' : '') + (near ? '.near' : ''), { type: 'button', 'aria-label': b.name, onclick: () => { hub.selectBank(b.id); } },
      h('span.stamp-img', { style: { backgroundImage: `url(${bankImage(b.id, !open, 180, 150)})` } }),
      h('span.pin'),
      open ? (wins ? h('span.stamp-ok', icon('check')) : null) : h('span.stamp-lock', icon('lock')),
      h('span.stamp-name', open || near ? SHORT[b.id] : '？？？'));
    return el;
  });
  const strip = h('div.strip', stamps), detail = h('div.bank'), foot = h('div.go');
  let sync = () => {}, shown = -1;
  const show = (id) => {
    shown = id;
    stamps.forEach((s, i) => { s.classList.toggle('sel', i === id); s.setAttribute('aria-pressed', i === id); });
    sync = state.bank(id).unlocked ? openBank(hub, id, detail, foot, () => show(id)) : lockedBank(hub, id, detail, foot);
    kick(detail, 'swap'); sync();
  };
  show(hub.bankId);
  return { title: '行动', sub: '挑一家，进去，搬空，跑路', body: [strip, detail], foot, sync: () => { if (hub.bankId !== shown) show(hub.bankId); else sync(); } };
}

const fact = (ic, label, value, cls = '') => h('div.fact' + cls, icon(ic), h('span', label), value);

function openBank(hub, id, detail, foot, again) {
  const { state } = hub, b = BANKS[id], rec = state.bank(id);
  const { intel, jobText, jobReward } = state.intel(id);
  const est = estimateHaul(state, id), st = state.stats();
  const time = Math.max(SEC.minTime, b.time + rec.sec * SEC.timePer + st.timeBonus + (intel.time || 0));
  const setSec = (d) => { const s = clamp(rec.sec + d, 0, rec.maxSec); if (s === rec.sec) { hub.sfx('deny'); return; } state.setSec(id, s); hub.sfx(d > 0 ? 'levelup' : 'click', 0.7); again(); };
  const minus = h('button.step', { type: 'button', 'aria-label': '降低安保等级', onclick: () => setSec(-1) }, icon('minus'));
  const plus = h('button.step' + (rec.sec < rec.maxSec ? '.hot' : ''), { type: 'button', 'aria-label': '提高安保等级', onclick: () => setSec(1) }, icon('plus'));
  if (rec.sec <= 0) minus.classList.add('off'); if (rec.sec >= rec.maxSec) plus.classList.add('off');
  const missing = b.loot.filter((t) => (t === 'pallet' && !st.hasJack) || (t === 'statue' && !st.hasWinch));
  detail.replaceChildren(
    h('div.hero', { style: { backgroundImage: `url(${bankImage(id, false, 640, 250)})` } },
      h('div.hero-t', h('h2', b.name), h('p', rec.wins ? `最佳战绩 ${money(rec.best)}` : b.sub)),
      h('div.hero-best', h('span', '预计收益'), h('b.num', `${money(round2(est.lo))} – ${money(round2(est.hi)).slice(1)}`)), rec.wins ? null : h('b.hero-new', '首次行动')),
    h('div.facts',
      fact('clock', '安保到达', h('b.num', `${Math.round(time)} 秒`)),
      fact('siren', '通缉', stars(est.stars)),
      fact('route', '撤离', h('b', b.route.name))),
    h('div.sec', h('div.sec-l', h('b', '安保等级'), h('span', rec.maxSec ? `每级赃款 ×${SEC.valuePer}，时间 ${SEC.timePer} 秒` : '成功一次后可以挑战更高等级')),
      rec.maxSec ? h('div.stepper', minus, h('span.sec-n.num', h('b', String(rec.sec)), `/${rec.maxSec}`), plus) : h('div.stepper.none', icon('lock'))),
    h('div.memo' + (intel.id === 'none' ? '.quiet' : ''), icon('intel'), h('div', h('b', `情报：${intel.name}`), h('span', intel.desc))),
    h('div.memo.bounty', icon('target'), h('div', h('b', `悬赏：${jobText}`), h('span', '顺手完成，额外进账')), h('b.num.plus', '+' + money(jobReward))),
    h('div.inside', h('span.in-l', '里面有'), h('div.chips', b.loot.map((t) => h('span.chip' + (missing.includes(t) ? '.miss' : ''), icon(KIND_ICON[t]), KIND_NAME[t] || LOOT[t].name)),
      b.features.map((f) => h('span.chip.warn', icon('siren'), FEATURE[f])))),
    missing.length ? h('button.hint', { type: 'button', onclick: () => hub.setTab('gear', missing.includes('statue') ? 'winch' : 'jack') }, `${missing.map((t) => LOOT[t].name).join('、')}要有${missing.map((t) => (t === 'pallet' ? '液压地牛' : '车载绞盘')).join('、')}才搬得动`, icon('arrow')) : null,
    !state.d.trophies.includes(b.key) ? h('div.memo.tro', icon('tab_trophy'), h('div', h('b', `镇馆之宝：${b.trophy.name}`), h('span', bonusText(b.trophy.bonus)))) : null);
  const go = h('button.btn.go-btn', { type: 'button', 'data-coach': 'go', onclick: () => hub.depart(id) }, h('span', '出发'), h('small', b.name + (rec.sec ? ` · 安保 ${rec.sec} 级` : '')), icon('arrow'));
  foot.replaceChildren(go);
  return () => {};
}

function lockedBank(hub, id, detail, foot) {
  const { state } = hub, b = BANKS[id], prev = BANKS[id - 1], reach = state.bank(id - 1).unlocked;
  const pb = bar('.fat'), need = h('span.need');
  const news = b.loot.filter((t) => !BANKS.slice(0, id).some((x) => x.loot.includes(t)));
  detail.replaceChildren(
    h('div.hero.locked', { style: { backgroundImage: `url(${bankImage(id, true, 640, 250)})` } }, h('div.hero-t', h('h2', reach ? b.name : '？？？'), h('p', reach ? b.sub : `先攻下「${prev.name}」再说`)), h('div.hero-lock', icon('lock'))),
    h('div.price', h('div.price-t', h('span', '买通内线，拿到图纸'), h('b.num', money(b.unlock))), pb, need),
    reach ? [
      h('div.facts',
        fact('chart', '价值倍率', h('b.num.big', `×${fmt(b.mult)}`), '.wide'), fact('clock', '安保到达', h('b.num', `${b.time} 秒`)), fact('siren', '通缉', stars(b.stars)), fact('route', '撤离', h('b', b.route.name))),
      h('div.inside', h('span.in-l', '里面有'), h('div.chips', b.loot.map((t) => h('span.chip' + (news.includes(t) ? '.new' : ''), icon(KIND_ICON[t]), KIND_NAME[t] || LOOT[t].name, news.includes(t) ? h('i', '新') : null)), b.features.map((f) => h('span.chip.warn', icon('siren'), FEATURE[f])))),
      h('div.memo.tro', icon('tab_trophy'), h('div', h('b', `镇馆之宝：${b.trophy.name}`), h('span', bonusText(b.trophy.bonus)))),
    ] : null);
  const btn = h('button.btn.gold.go-btn', { type: 'button', onclick: () => hub.unlock(id, btn) });
  foot.replaceChildren(btn);
  let key = '';
  return () => {
    const cash = state.d.cash, can = state.canUnlock(id), wins = state.bank(id - 1).wins;
    pb.set(cash / b.unlock);
    const k = can + '|' + money(cash) + '|' + reach;
    if (k === key) return; key = k;
    const lack = b.unlock - cash;
    need.textContent = lack <= 0 ? (reach && !wins ? `还需要先在「${prev.name}」成功撤离一次` : '钱够了') : reach ? `还差 ${money(lack)}，大约再干 ${hub.runsFor(lack)} 单` : `还差 ${money(lack)}`;
    btn.classList.toggle('no', !can); btn.setAttribute('aria-disabled', !can);
    btn.replaceChildren(h('span', can ? '解锁' : reach ? (lack > 0 ? '钱不够' : '还没到时候') : '尚未开放'), h('small', can ? `${b.name} · ${money(b.unlock)}` : reach ? (lack > 0 ? `需要 ${money(b.unlock)}` : `先成功撤离一次`) : `先攻下「${prev.name}」`), icon(can ? 'arrow' : 'lock'));
  };
}

// ============================================================ 装备 / 车库
const NOTE = { 搬运: '拿得多、拿得快', 工具: '新玩意儿，新搬法', 对抗安保: '多争取几秒' };
export function gearPanel(hub) {
  const items = UPGRADES.filter((u) => u.tab === 'gear'), rows = items.map((u) => upgradeRow(hub, 'up', u, { firstVerb: '购买', verb: '升级' }));
  const groups = [...new Set(items.map((u) => u.group))];
  return { title: '装备', sub: '好工具就是好收成', body: groups.map((g) => group(g, NOTE[g], h('div.rows', rows.filter((_, i) => items[i].group === g)))), sync: () => rows.forEach((r) => r.sync()) };
}

export function vanPanel(hub) {
  const { state } = hub, items = UPGRADES.filter((u) => u.tab === 'van');
  const rows = items.map((u) => upgradeRow(hub, 'up', u, { firstVerb: '加装', verb: '改装' }));
  const spec = [
    ['载重', (s) => s.vanCap, (v) => fmt(v) + ' kg', 0, (v) => Math.log(v / 100) / Math.log(4500 / 100)],
    ['极速', (s) => s.topSpeed, (v) => pct(v), 1, (v) => (v - 0.6) / 0.8],
    ['耐久', (s) => s.armorHP, (v) => fmt(v), 2, (v) => v / 320],
    ['操控', (s) => s.handling, (v) => pct(v), 3, (v) => (v - 0.5) / 1.3],
    ['氮气', (s) => s.nitroCap, (v) => pct(v), 4, (v) => (v - 0.4) / 2.2],
  ].map(([n, get, f, , k]) => { const b = bar(''), v = h('b.num'); const el = h('div.spec', h('span', n), b, v); el.sync = (s) => { v.textContent = f(get(s)); b.set(k(get(s))); }; return el; });
  return {
    title: '车库', sub: '它看起来像送牛奶的，这就对了',
    body: [h('div.specs', spec), h('div.rows', rows)],
    sync: () => { const s = state.stats(); spec.forEach((x) => x.sync(s)); rows.forEach((r) => r.sync()); },
  };
}

// ============================================================ 技能
export function skillPanel(hub) {
  const { state } = hub, rows = [];
  const pts = h('b.num'), hint = h('span');
  const cols = BRANCHES.map((b) => h('section.branch', h('h3', b.key, h('small', b.desc)), h('div.rows', TALENTS.filter((t) => t.branch === b.key).map((t) => { const r = pointRow(hub, 'talent', t, '点'); rows.push(r); return r; }))));
  const mast = METHOD_ORDER.map((m) => {
    const b = bar(''), lv = h('b.num'), n = h('span.m-n.num'), eff = h('span.m-e');
    const el = h('div.mast', h('div.row-ic', icon(m)), h('div.m-main', h('div.m-top', h('span.m-name', METHODS[m].name), eff, lv), b, n));
    el.sync = () => { const i = state.masteryInfo(m); lv.textContent = 'Lv.' + i.level; b.set(i.progress); n.textContent = i.max ? '炉火纯青' : `${fmt(i.count)} / ${fmt(i.need)} 件`; eff.textContent = i.level ? `价值 +${Math.round(i.bonus * 100)}%` : ''; el.classList.toggle('zero', !i.count); };
    return el;
  });
  return {
    title: '技能', sub: '每升一级得 2 点',
    body: [h('div.points', icon('tab_skill'), h('span', '可用技能点'), pts, hint), h('div.branches', cols), group('手艺', `搬得越多越值钱，每级 +${MASTERY.valuePer * 100}%`, h('div.masts', mast))],
    sync: () => { pts.textContent = state.d.points; hint.textContent = state.d.points ? '' : '下次升级再来'; rows.forEach((r) => r.sync()); mast.forEach((r) => r.sync()); },
  };
}

// ============================================================ 团队
export function crewPanel(hub) {
  const rows = CREW.map((c) => upgradeRow(hub, 'crew', c, { firstVerb: '雇佣', verb: '培训' }));
  return { title: '团队', sub: '他们会跟你一起进金库，警报响了也不停手', body: [h('div.rows', rows)], sync: () => rows.forEach((r) => r.sync()) };
}

// ============================================================ 生意
export function bizPanel(hub) {
  const { state } = hub;
  const total = h('b.num'), modes = [[1, '×1'], [10, '×10'], [Infinity, '最大']];
  const seg = modes.map(([n, t]) => h('button.seg', { type: 'button', onclick: () => { hub.bizMode = n; hub.sfx('click'); sync(); } }, t));
  /** 当前模式下要买几份、多少钱 */
  const plan = (b) => {
    const l = state.lvl('biz', b.id), want = hub.bizMode === Infinity ? 1e4 : hub.bizMode;
    let n = 0, c = 0;
    while (n < want) { const p = Math.round(b.base * b.growth ** (l + n)); if (hub.bizMode === Infinity && n > 0 && c + p > state.d.cash) break; c += p; n++; if (n > 600) break; }
    return { n, cost: c };
  };
  const rows = BIZ.map((b) => {
    if (!state.isListed('biz', b.id)) return Object.assign(h('div.row.soon', h('div.row-ic', icon(b.id)), h('div.row-main', h('div.row-name', b.name), h('div.row-soon', icon('lock'), `攻下「${BANKS[b.bank].name}」后开张`))), { sync() {} });
    const lv = h('span.row-lv.num'), inc = h('b.num.biz-inc'), next = h('span.biz-next'), mile = bar('');
    const btn = priceButton((el) => { const p = plan(b); if (state.d.cash < p.cost) return hub.tryBuy('biz', b.id, el, p.cost); let k = 0; while (k < p.n && state.buy('biz', b.id)) k++; if (k) hub.bought('biz', b.id, el, k); });
    const el = h('div.row.biz', { 'data-item': b.id }, h('div.row-ic', icon(b.id)), h('div.row-main', h('div.row-name', b.name, lv), h('div.row-desc', b.desc), h('div.biz-line', inc, next), mile), btn);
    let last = -1;
    el.sync = () => {
      const l = state.lvl('biz', b.id), p = plan(b), mult = state.stats().bizMult;
      if (l !== last) { if (last >= 0) kick(el, 'bump'); last = l; lv.textContent = l ? `${l} 家` : ''; el.classList.toggle('owned', l > 0); mile.set((l % 25) / 25); }
      inc.textContent = l ? `${money(state.bizIncome(b.id))}/秒` : `每家 ${money(b.inc * mult)}/秒`;
      next.textContent = l ? `再开 ${25 - (l % 25)} 家，收入 +50%` : '';
      btn.sync({ cost: p.cost, have: state.d.cash, label: p.n > 1 ? `开 ${p.n} 家` : l ? '再开一家' : '盘下来', runs: state.d.cash < p.cost ? hub.runsFor(p.cost - state.d.cash) : 0 });
    };
    return el;
  });
  const sync = () => { total.textContent = money(state.idleRate()) + '/秒'; seg.forEach((s, i) => s.classList.toggle('on', modes[i][0] === hub.bizMode)); rows.forEach((r) => r.sync()); };
  return {
    title: '生意', sub: '正当买卖，经得起查',
    body: [h('div.biz-top', h('div', h('span', '日进斗金'), total), h('div.segs', seg)), h('p.fine', `关掉游戏或切到后台时仍有 ${IDLE.offlineRate * 100}% 收入，最多攒 ${duration(IDLE.offlineCap)}。`), h('div.rows', rows)], sync,
  };
}

// ============================================================ 收藏
export function trophyPanel(hub) {
  const { state } = hub, d = state.d, S = d.stat;
  const tro = BANKS.map((b) => {
    const own = d.trophies.includes(b.key), seen = state.bank(b.id).unlocked;
    return h('button.tro-card' + (own ? '.own' : ''), { type: 'button', onclick: () => { hub.sfx('click'); hub.scene3d.lookTrophy?.(b.id); hub.ui.toast(own ? `${b.trophy.name}：${b.trophy.desc}` : seen ? `藏在「${b.name}」最深处` : '还没打听到它的下落'); } },
      h('div.tro-img', { style: { backgroundImage: `url(${bankImage(b.id, !own, 180, 150)})` } }, icon(own ? 'tab_trophy' : 'lock')), h('b', own || seen ? b.trophy.name : '？？？'), h('span', own ? bonusText(b.trophy.bonus) : seen ? b.name : '未知'));
  });
  const got = new Set(d.ach);
  const ach = ACHIEVEMENTS.map((a) => h('div.ach' + (got.has(a.id) ? '.own' : ''), icon(got.has(a.id) ? 'medal' : 'lock'), h('div', h('b', a.name), h('span', a.desc))));
  const stat = [
    ['总收入', money(d.lifetime)], ['出动', `${fmt(S.runs)} 次`], ['成功撤离', `${fmt(S.success)} 次`], ['被捕', `${fmt(S.bust)} 次`], ['单次最高', money(S.bestHaul)], ['最高金塔', `${S.bestStack} 根`],
    ['搬走钞票', `${fmt(S.loot.cash || 0)} 捆`], ['搬走金条', `${fmt(S.loot.gold || 0)} 根`], ['投篮命中', `${fmt(S.hoops)} 袋`], ['撬开箱子', `${fmt(S.boxes)} 个`], ['擦车', `${fmt(S.nearMiss)} 次`], ['最高搬空', pct(S.bestClear)],
  ];
  return {
    title: '收藏', sub: '每一件都有故事',
    body: [group('镇馆之宝', `${d.trophies.length}/${BANKS.length}`, h('div.tros', tro)), group('成就', `${got.size}/${ACHIEVEMENTS.length}，每个全部收益 +1%`, h('div.achs', ach)), group('作案记录', '', h('dl.stats', stat.map(([k, v]) => h('div', h('dt', k), h('dd.num', v)))))],
    sync() {},
  };
}

// ============================================================ 传奇
export function legendPanel(hub) {
  const { state } = hub, info = state.prestigeInfo();
  if (!info.open) {
    const done = BANKS.filter((b) => state.bank(b.id).wins > 0).length;
    return {
      title: '传奇', sub: '等你成了故事里的人',
      body: [h('div.lg-lock', icon('tab_legend'), h('h2', '还不到退休的时候'), h('p', `攻破「${BANKS[PRESTIGE.unlockBank].name}」之后，你可以选择金盆洗手，带着名声从头再来，换取永久的传奇特权。`), h('div.lg-steps', BANKS.map((b) => h('i' + (state.bank(b.id).wins ? '.on' : '')))), h('b', `已攻破 ${done} / ${BANKS.length} 家`))], sync() {},
    };
  }
  const have = h('b.num'), gain = h('b.num'), rows = PERKS.map((p) => pointRow(hub, 'perk', p, '传奇点')), next = h('span'), nb = bar('.fat');
  const btn = h('button.btn.go-btn', {
    type: 'button', onclick: async () => {
      const g = state.prestigeInfo().gain;
      if (g < 1) { hub.sfx('deny'); kick(btn, 'shake'); return; }
      hub.sfx('open');
      const ok = await confirmBox(hub.ctx, {
        title: '金盆洗手？', yes: `退休，领 ${fmt(g)} 点`, no: '再干几票', kind: 'main',
        body: h('div.lg-cmp', h('div', h('h3', '带走'), h('p', '等级与技能、八种手艺、镇馆之宝、成就、传奇特权')), h('div', h('h3', '留下'), h('p', '现金、装备、车辆改装、生意、已解锁的银行' + (state.lvl('perk', 'keep') ? '、部分团队等级' : '、团队')))),
      });
      if (ok) hub.prestige();
    },
  });
  return {
    title: '传奇', sub: '名声是唯一带得走的东西',
    body: [h('div.lg-top', h('div', h('span', '手里的传奇点'), have), h('div.plus', h('span', '现在退休可得'), gain)), h('div.lg-next', nb, next), group('传奇特权', '永久有效', h('div.rows', rows))],
    foot: h('div.go', btn),
    sync: () => {
      const i = state.prestigeInfo(), needFor = (n) => PRESTIGE.div * n ** (1 / PRESTIGE.pow);
      have.textContent = fmt(state.d.legend); gain.textContent = '+' + fmt(i.gain);
      const a = needFor(i.gain), b = needFor(i.gain + 1);
      nb.set((i.earned - a) / (b - a)); next.textContent = `本轮再赚 ${money(Math.max(0, b - i.earned))} 多得 1 点`;
      btn.classList.toggle('no', i.gain < 1);
      btn.replaceChildren(h('span', '金盆洗手'), h('small', i.gain ? `获得 ${fmt(i.gain)} 传奇点，从头再来` : '收入还不够换一个传奇点'), icon('tab_legend'));
      rows.forEach((r) => r.sync());
    },
  };
}
export const PANELS = { job: jobPanel, gear: gearPanel, van: vanPanel, skill: skillPanel, crew: crewPanel, biz: bizPanel, trophy: trophyPanel, legend: legendPanel };

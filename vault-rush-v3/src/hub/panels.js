// 基地标签页的内容（行动页在 job.js）。每个函数返回 { title, sub, body, foot?, note?(), sync() }，由 base.js 装进面板。
import { h, money, fmt, pct } from '../core/util.js';
import {
  BANKS, UPGRADES, CREW, TALENTS, BRANCHES, BIZ, IDLE, PERKS, PRESTIGE, ACHIEVEMENTS, METHODS, METHOD_ORDER, MASTERY,
} from '../data/config.js';
import { vanRank, gearRank, vanLevels, gearLevels, VAN_RANKS, GEAR_RANKS } from '../data/stages.js';
import { icon } from '../ui/icons.js';
import { bankImage } from '../ui/bankart.js';
import { crewPic, shopPic, trophyPic } from '../ui/portraits.js';
import { bar, kick, bonusText, duration } from '../ui/widgets.js';
import { upgradeRow, pointRow, priceButton, soonRow, stampRow } from './rows.js';
import { confirmBox } from './settings.js';
import { jobPanel } from './job.js';

const group = (title, note, ...kids) => h('section.group', h('h3', title, note && h('small', note)), ...kids);
const bankUrl = (id, dark) => ({ style: { backgroundImage: `url(${bankImage(id, dark, 220, 168)})` } }); // 尺寸与行动页的照片一致，共用同一张图
/** 面板右上角的小结：现在买得起几件 */
const afford = (hub, cat, test) => () => { const n = hub.state.affordable(cat, test); return n ? `${n} 件买得起` : ''; };

// ============================================================ 装备 / 车库
const NOTE = { 搬运: '拿得多、拿得快', 工具: '新玩意儿，新搬法', 对抗安保: '多争取几秒' };
/** 称号进度：五档称号一条线，圆牌就是那一档的配色。底下一行写还差几次换样 */
function rankLine(label, table, cols, rank, levels) {
  const name = h('b'), next = h('span'), dots = table.map((t, i) => h('i', { style: { '--a': cols[i][0], '--b': cols[i][1] }, title: t[1] })), el = h('div.rank', h('small', label), name, next, h('div.rk', dots)); let last = -1;
  el.sync = (state) => {
    const r = rank(levels(state)); if (r.points === last) return; if (last >= 0 && r.name !== name.textContent) kick(el, 'up'); last = r.points;
    name.textContent = r.name; next.textContent = r.next ? `再换 ${r.next.need} 次新样，升为${r.next.name}` : '全部换齐，顶级配色'; el.style.setProperty('--p', (r.rank + r.k * (r.next ? 1 : 0)) / (table.length - 1)); dots.forEach((d, i) => { d.classList.toggle('on', i <= r.rank); d.classList.toggle('now', i === r.rank); });
  };
  return el;
}
const VAN_COL = [['#fbecc9', '#e8401f'], ['#fff3d6', '#12847a'], ['#e2291a', '#241a1b'], ['#74837f', '#ffc21f'], ['#1b1412', '#ffc647']], GEAR_COL = [['#e8401f', '#c19a66'], ['#e8401f', '#1f8f87'], ['#ea432a', '#43343c'], ['#dc3a24', '#1d5552'], ['#a5161a', '#ffc23a']];

export function gearPanel(hub) {
  const items = UPGRADES.filter((u) => u.tab === 'gear'), rows = items.map((u) => upgradeRow(hub, 'up', u, { firstVerb: '购买', verb: '升级' }));
  const groups = [...new Set(items.map((u) => u.group))], rank = rankLine('行头', GEAR_RANKS, GEAR_COL, gearRank, gearLevels);
  return { title: '装备', sub: '好工具就是好收成', body: [rank, ...groups.map((g) => group(g, NOTE[g], h('div.rows', rows.filter((_, i) => items[i].group === g))))], note: afford(hub, 'up', (x) => x.tab === 'gear'), sync: () => { rank.sync(hub.state); rows.forEach((r) => r.sync()); } };
}

export function vanPanel(hub) {
  const { state } = hub, items = UPGRADES.filter((u) => u.tab === 'van');
  const rows = items.map((u) => upgradeRow(hub, 'up', u, { firstVerb: '加装', verb: '改装' }));
  const rank = rankLine('车况', VAN_RANKS, VAN_COL, vanRank, vanLevels), spec = [
    ['载重', (s) => s.vanCap, (v) => fmt(v) + ' kg', 0, (v) => Math.log(v / 100) / Math.log(4500 / 100)],
    ['极速', (s) => s.topSpeed, (v) => pct(v), 1, (v) => (v - 0.6) / 0.8],
    ['耐久', (s) => s.armorHP, (v) => fmt(v), 2, (v) => v / 320],
    ['操控', (s) => s.handling, (v) => pct(v), 3, (v) => (v - 0.5) / 1.3],
    ['氮气', (s) => s.nitroCap, (v) => pct(v), 4, (v) => (v - 0.4) / 2.2],
  ].map(([n, get, f, , k]) => { const b = bar(''), v = h('b.num'); const el = h('div.spec', h('span', n), v, b); el.sync = (s) => { v.textContent = f(get(s)); b.set(k(get(s))); }; return el; });
  return {
    title: '车库', sub: '它看起来像送牛奶的，这就对了', note: afford(hub, 'up', (x) => x.tab === 'van'),
    body: [rank, h('div.specs', spec), h('div.rows', rows)],
    sync: () => { const s = state.stats(); rank.sync(state); spec.forEach((x) => x.sync(s)); rows.forEach((r) => r.sync()); },
  };
}

// ============================================================ 技能
export function skillPanel(hub) {
  const { state } = hub, rows = [];
  const pts = h('b.num'), hint = h('span');
  const cols = BRANCHES.map((b, i) => h('section.branch.b' + i, h('h3', icon(['push', 'calm', 'outlaw'][i]), b.key, h('small', b.desc)), h('div.rows', TALENTS.filter((t) => t.branch === b.key).map((t) => { const r = pointRow(hub, 'talent', t, '点'); rows.push(r); return r; }))));
  const mast = METHOD_ORDER.map((m) => {
    const b = bar(''), lv = h('b.num'), n = h('span.m-n.num'), eff = h('span.m-e');
    const el = h('div.mast', h('div.row-ic', icon(m)), h('div.m-main', h('div.m-top', h('span.m-name', METHODS[m].name), lv), b, h('div.m-low', n, eff)));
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
  const rows = CREW.map((c) => upgradeRow(hub, 'crew', c, { firstVerb: '雇佣', verb: '培训', pic: h('div.row-pic', crewPic(c.id, c.name)) }));
  return { title: '团队', sub: '他们会跟你一起冲进银行，安保来了也不停手', body: [h('div.rows', rows)], note: () => { const n = CREW.filter((c) => hub.state.lvl('crew', c.id)).length; return n ? `${n} 人在编` : '还没有人手'; }, sync: () => rows.forEach((r) => r.sync()) };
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
    const pic = h('div.row-pic', shopPic(b.id, b.name));
    if (!state.isListed('biz', b.id)) return soonRow(pic, b.name, `攻下「${BANKS[b.bank].name}」后开张`);
    const lv = h('span.row-lv.num'), inc = h('b.num.biz-inc'), next = h('span.biz-next'), mile = bar('');
    const btn = priceButton((el) => { const p = plan(b); if (state.d.cash < p.cost) return hub.tryBuy('biz', b.id, el, p.cost); let k = 0; while (k < p.n && state.buy('biz', b.id)) k++; if (k) hub.bought('biz', b.id, el, k); });
    const el = h('div.row.biz.haspic', { 'data-item': b.id }, pic, h('div.row-main', h('div.row-name', b.name, lv), h('div.row-desc', b.desc), h('div.biz-line', inc, next), mile), btn);
    let last = -1;
    el.sync = () => {
      const l = state.lvl('biz', b.id), p = plan(b), mult = state.stats().bizMult;
      if (l !== last) { if (last >= 0) { kick(el, 'bump'); if (!last) stampRow(el, '开张'); } last = l; lv.textContent = l ? `${l} 家` : ''; el.classList.toggle('owned', l > 0); mile.set((l % 25) / 25); }
      inc.textContent = l ? `${money(state.bizIncome(b.id))}/秒` : `每家 ${money(b.inc * mult)}/秒`;
      next.textContent = l ? `再开 ${25 - (l % 25)} 家，收入 +50%` : '满 25 家，收入 +50%';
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
      h('div.tro-img', trophyPic(b.id, own), own ? null : icon('lock')), h('b', own || seen ? b.trophy.name : '？？？'), h('span', own ? bonusText(b.trophy.bonus) : seen ? b.name : '未知'));
  });
  const got = new Set(d.ach);
  const ach = ACHIEVEMENTS.map((a) => h('div.ach' + (got.has(a.id) ? '.own' : ''), icon(got.has(a.id) ? 'medal' : 'lock'), h('div', h('b', a.name), h('span', a.desc))));
  const stat = [
    ['总收入', money(d.lifetime)], ['出动', `${fmt(S.runs)} 次`], ['成功撤离', `${fmt(S.success)} 次`], ['被捕', `${fmt(S.bust)} 次`], ['单次最高', money(S.bestHaul)], ['最高金塔', `${S.bestStack} 根`],
    ['搬走钞票', `${fmt(S.loot.cash || 0)} 捆`], ['搬走金条', `${fmt(S.loot.gold || 0)} 根`], ['投篮命中', `${fmt(S.hoops)} 袋`], ['撬开箱子', `${fmt(S.boxes)} 个`], ['擦车', `${fmt(S.nearMiss)} 次`], ['最高搬空', pct(S.bestClear)],
  ];
  return {
    title: '收藏', sub: '每一件都有故事', note: () => `成就加成 +${got.size}%`,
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
      body: [
        h('div.lg-lock', h('small', '退休证　尚未签发'), icon('tab_legend'), h('h2.mis', '还不到退休的时候'), h('p', `攻破「${BANKS[PRESTIGE.unlockBank].name}」之后，你可以选择金盆洗手，带着名声从头再来，换取永久的传奇特权。`),
          h('div.lg-steps', BANKS.map((b) => { const on = state.bank(b.id).wins > 0; return h('i' + (on ? '.on' : ''), h('span', bankUrl(b.id, !on)), on ? icon('check') : null); })), h('b', `已攻破 ${done} / ${BANKS.length} 家`)),
        group('传奇特权', '退休那天才发，永久有效', h('div.lg-soon', PERKS.map((p) => h('div', h('span.row-ic', icon(p.id)), h('div', h('b', p.name), h('span', p.eff(1)))))))], sync() {},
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
    body: [h('div.lg-cert', h('div.lg-top', h('div', h('span', '手里的传奇点'), have), h('div.plus', h('span', '现在退休可得'), gain)), h('div.lg-next', nb, next)), group('传奇特权', '永久有效', h('div.rows', rows))],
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

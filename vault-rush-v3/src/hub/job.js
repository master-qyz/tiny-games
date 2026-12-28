// 行动面板：六家银行的照片串 + 当前这家的案卷（照片、预计收益、安保、撤离、情报、悬赏）。
import { fill, h, money, fmt, clamp } from '../core/util.js';
import { BANKS, SEC, LOOT } from '../data/config.js';
import { icon } from '../ui/icons.js';
import { bankImage } from '../ui/bankart.js';
import { trophyPic } from '../ui/portraits.js';
import { bar, stars, kick, bonusText, stampMark } from '../ui/widgets.js';
import { estimateHaul, round2 } from './advice.js';

const KIND_ICON = { cash: 'cash', coin: 'toss', gold: 'gold', box: 'box', jewel: 'diamond', painting: 'fragile', pallet: 'push', statue: 'statue' };
const KIND_NAME = { box: '保管箱' };
const SHORT = ['信用社', '储蓄行', '珠宝行', '商业行', '博物馆', '储备库'];
const FEATURE = { camera: '摄像头', laser: '激光', patrol: '巡逻保安', gate: '深库闸门' };
const NO = ['一', '二', '三', '四', '五', '六'];
const url = (...a) => ({ style: { backgroundImage: `url(${bankImage(...a)})` } });

export function jobPanel(hub) {
  const { state } = hub;
  const nb = BANKS.find((b) => !state.bank(b.id).unlocked), prog = nb && h('i.st-prog');
  const stamps = BANKS.map((b) => {
    const open = state.bank(b.id).unlocked, wins = state.bank(b.id).wins, near = nb && b.id === nb.id;
    return h('button.stamp' + (open ? '.open' : '') + (near ? '.near' : ''), { type: 'button', 'aria-label': open || near ? b.name : '未知目标', onclick: () => { hub.selectBank(b.id); } },
      h('span.st-print', h('span.stamp-img', url(b.id, !open, 220, 168)), open ? null : h('span.stamp-lock', icon('lock')), near && prog),
      h('span.pin'), wins ? h('span.stamp-ok', icon('check')) : null,
      h('span.stamp-name', open || near ? SHORT[b.id] : '？？？'));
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
  return {
    title: '行动', sub: '挑一家，进去，搬空，跑路', body: [strip, detail], foot,
    note: () => `已攻破 ${BANKS.filter((b) => state.bank(b.id).wins).length} / ${BANKS.length}`,
    sync: () => { if (prog) prog.style.setProperty('--p', clamp(state.d.cash / nb.unlock, 0, 1)); if (hub.bankId !== shown) show(hub.bankId); else sync(); },
  };
}

const cell = (label, value, cls = '') => h('div.tc' + cls, h('span', label), value);
const sec1 = (t) => h('b.num', String(Math.round(t)), h('small', '秒'));
const chips = (b, { miss = [], fresh = [] } = {}) => h('div.inside', h('span.in-l', '里面有'), h('div.chips',
  b.loot.map((t) => h('span.chip' + (miss.includes(t) ? '.miss' : '') + (fresh.includes(t) ? '.new' : ''), icon(KIND_ICON[t]), KIND_NAME[t] || LOOT[t].name, fresh.includes(t) ? h('i', '新') : null)),
  b.features.map((f) => h('span.chip.warn', icon('siren'), FEATURE[f]))));
const prize = (b, own) => h('div.memo.tro' + (own ? '.own' : ''), trophyPic(b.id, true), h('div', h('span', own ? '镇馆之宝 · 已收进柜子' : '镇馆之宝'), h('b', b.trophy.name)), h('em', bonusText(b.trophy.bonus)));

function openBank(hub, id, detail, foot, again) {
  const { state } = hub, b = BANKS[id], rec = state.bank(id);
  const { intel, jobText, jobReward } = state.intel(id);
  const est = estimateHaul(state, id), st = state.stats();
  const time = Math.max(SEC.minTime, b.time + rec.sec * SEC.timePer + st.timeBonus + (intel.time || 0));
  const setSec = (d) => { const s = clamp(rec.sec + d, 0, rec.maxSec); if (s === rec.sec) { hub.sfx('deny'); return; } state.setSec(id, s); hub.sfx(d > 0 ? 'levelup' : 'click', 0.7); again(); };
  const minus = h('button.step' + (rec.sec <= 0 ? '.off' : ''), { type: 'button', 'aria-label': '降低安保等级', onclick: () => setSec(-1) }, icon('minus'));
  const plus = h('button.step' + (rec.sec < rec.maxSec ? '.hot' : '.off'), { type: 'button', 'aria-label': '提高安保等级', onclick: () => setSec(1) }, icon('plus'));
  const missing = b.loot.filter((t) => (t === 'pallet' && !st.hasJack) || (t === 'statue' && !st.hasWinch));
  const range = `${money(round2(est.lo))} – ${money(round2(est.hi)).slice(1)}`;
  fill(detail,
    h('div.file', { 'data-no': `案卷 ${NO[id]}` },
      h('div.photo', url(id, false, 1120, 240), h('div.photo-t', h('h2', b.name), h('p', rec.wins ? `得手 ${rec.wins} 次，最佳 ${money(rec.best)}` : b.sub)), rec.wins ? null : stampMark('首次行动')),
      h('div.tix',
        h('div.tc.main', h('span', '预计收益'), h('b.num' + (range.length > 12 ? '.long' : ''), range)),
        cell('安保到达', sec1(time)), cell('通缉', stars(est.stars)), cell('撤离', h('b', b.route.name)))),
    h('div.notes',
      h('div.memo.intel' + (intel.id === 'none' ? '.quiet' : ''), icon('intel'), h('div', h('span', '情报'), h('b', intel.name), h('p', intel.desc))),
      h('div.memo.bounty', icon('target'), h('div', h('span', '悬赏'), h('b', jobText), h('p', '办成另付 ', h('strong.num', '+' + money(jobReward)))))),
    h('div.sec', h('div.sec-l', h('b', '安保等级'), h('span', rec.maxSec ? `每级赃款 ×${SEC.valuePer}，时间 ${SEC.timePer} 秒` : '成功一次后可以挑战更高等级')),
      rec.maxSec ? h('div.stepper', minus, h('span.sec-n.num', h('b', String(rec.sec)), ` / ${rec.maxSec}`), plus) : h('div.stepper.none', icon('lock'))),
    chips(b, { miss: missing }),
    missing.length ? h('button.hint', { type: 'button', onclick: () => hub.setTab('gear', missing.includes('statue') ? 'winch' : 'jack') }, h('span', `${missing.map((t) => LOOT[t].name).join('、')}要有${missing.map((t) => (t === 'pallet' ? '液压地牛' : '车载绞盘')).join('、')}才搬得动`), icon('arrow')) : null,
    prize(b, state.d.trophies.includes(b.key)));
  const go = h('button.btn.go-btn', { type: 'button', 'data-coach': 'go', onclick: () => hub.depart(id) }, h('span', '出发'), h('small', b.name + (rec.sec ? ` · 安保 ${rec.sec} 级` : '')), icon('arrow'));
  fill(foot, go);
  return () => {};
}

function lockedBank(hub, id, detail, foot) {
  const { state } = hub, b = BANKS[id], prev = BANKS[id - 1], reach = state.bank(id - 1).unlocked;
  const pb = bar('.fat'), need = h('span.need'), have = h('b.num'), r1 = h('li.req'), r2 = h('li.req');
  const news = b.loot.filter((t) => !BANKS.slice(0, id).some((x) => x.loot.includes(t)));
  const black = (n) => h('i.redact', { style: { '--n': n } }); // 还没打听到的内容涂黑
  fill(detail,
    h('div.file.locked', { 'data-no': `案卷 ${NO[id]}` },
      h('div.photo', url(id, true, 1120, 240), h('i.beam'), h('i.beam.two'), h('div.photo-t', h('h2', reach ? b.name : '？？？'), h('p', reach ? b.sub : '线人还没松口')), h('div.photo-lock', icon('lock')), stampMark(reach ? '尚未立案' : '绝密')),
      h('div.tix', h('div.tc.main', h('span', '赃款倍率'), reach ? h('b.num', `×${fmt(b.mult)}`) : black(4)), cell('安保到达', reach ? sec1(b.time) : black(3)), cell('通缉', reach ? stars(b.stars) : black(5)), cell('撤离', reach ? h('b', b.route.name) : black(4)))),
    h('ul.reqs', h('li.req-h', '解锁条件', need), r1, r2, h('li.req-bar', pb)),
    reach ? [chips(b, { fresh: news }), prize(b, false)] : null);
  const btn = h('button.btn.gold.go-btn', { type: 'button', onclick: () => hub.unlock(id, btn) });
  fill(foot, btn);
  const mark = (li, ok, text, right) => { li.classList.toggle('ok', ok); fill(li, h('i.req-i', ok ? icon('check') : null), h('span', text), right); };
  let key = '';
  return () => {
    const cash = state.d.cash, can = state.canUnlock(id), wins = state.bank(id - 1).wins, rich = cash >= b.unlock;
    pb.set(cash / b.unlock);
    const k = can + '|' + money(cash) + '|' + reach;
    if (k === key) return; key = k;
    const lack = b.unlock - cash;
    have.textContent = money(cash);
    mark(r1, wins > 0, reach ? `在「${prev.name}」成功撤离一次` : `先攻下「${prev.name}」`, h('em', wins > 0 ? '办妥' : '未完成'));
    mark(r2, rich, '买通内线，拿到图纸', h('em.num', have, ` / ${money(b.unlock)}`));
    need.textContent = lack <= 0 ? '钱够了' : reach ? `还差 ${money(lack)}，大约再干 ${hub.runsFor(lack)} 单` : `还差 ${money(lack)}`;
    btn.classList.toggle('no', !can); btn.setAttribute('aria-disabled', !can);
    fill(btn, h('span', can ? '解锁' : reach ? (lack > 0 ? '钱不够' : '还没到时候') : '尚未开放'), h('small', can ? `${b.name} · ${money(b.unlock)}` : reach ? (lack > 0 ? `还差 ${money(lack)}` : '先成功撤离一次') : `先攻下「${prev.name}」`), icon(can ? 'arrow' : 'lock'));
  };
}

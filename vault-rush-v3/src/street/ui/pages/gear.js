// 装备、货车、技能三页：右边看的都是车库里的猫和车。版式照第二版 hub/panels.js 的装备、车库、技能；价钱、现在 → 以后都从 eco.next 来。
import { clamp, h, pct } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { GEAR, GEAR_GROUPS } from '../../../data/gear.js';
import { GEAR_RANKS, VAN_RANKS, gearLevels, gearRank, vanLevels, vanRank } from '../../../data/stages.js';
import { hoodRow } from '../hood.js';
import { BRANCHES, TALENTS } from '../../../data/talents.js';
import { SKILLS, SKILL_IDS } from '../../../data/skills.js';
import { left } from '../../../game/skills.js';
import { stats } from '../../../game/stats.js';
import { icon } from '../../../ui/icons.js';
import { bar, kick } from '../../../ui/widgets.js';
import { keyed } from '../../../core/keys.js';
import { CAT, VAN, canBuy, level } from '../model.js';
import { gearRow, pointRow } from '../rows.js';

export const group = (title, note, ...kids) => h('section.group', h('h3', title, note && h('small', note)), ...kids);
/** 面板右上角的小结：现在买得起几样 */
const afford = (U, ids) => () => { const n = ids.filter((id) => canBuy(U.state.d, 'gear:' + id).ok).length; return n ? L(`${n} 样买得起`, `${n} you can afford`) : ''; };
const NOTE = { carry: L('拿得多、拿得快', 'Take more, take it faster'), guard: L('多争取几秒', 'Buy a few more seconds') };

/** 称号进度：五档称号一条线，圆牌就是那一档的配色。底下一行写还差几次换样 */
function rankLine(label, table, cols, rank, levels) {
  const name = h('b'), next = h('span'), dots = table.map((t, i) => h('i', { style: { '--a': cols[i][0], '--b': cols[i][1] }, title: t[1] })), el = h('div.rank', h('small', label), name, next, h('div.rk', dots)); let last = -1;
  el.sync = (state) => {
    const r = rank(levels(state)); if (r.points === last) return; if (last >= 0 && r.name !== name.textContent) kick(el, 'up'); last = r.points;
    name.textContent = r.name; next.textContent = r.next ? L(`再换 ${r.next.need} 次新样，升为${r.next.name}`, `${r.next.need} new look${r.next.need > 1 ? 's' : ''} to ${r.next.name}`) : L('全部换齐，顶级配色', 'Every look unlocked'); el.style.setProperty('--p', (r.rank + r.k * (r.next ? 1 : 0)) / (table.length - 1)); dots.forEach((d, i) => { d.classList.toggle('on', i <= r.rank); d.classList.toggle('now', i === r.rank); });
  }; return el;
}
const VAN_COL = [['#fbecc9', '#e8401f'], ['#fff3d6', '#12847a'], ['#e2291a', '#241a1b'], ['#74837f', '#ffc21f'], ['#1b1412', '#ffc647']], GEAR_COL = [['#e8401f', '#c19a66'], ['#e8401f', '#1f8f87'], ['#ea432a', '#43343c'], ['#dc3a24', '#1d5552'], ['#a5161a', '#ffc23a']];

export function gearPage(U) {
  const rows = CAT.map((id) => gearRow(U, id, { first: L('购买', 'Buy'), verb: L('升级', 'Upgrade') })), rank = rankLine(L('行头', 'Outfit'), GEAR_RANKS, GEAR_COL, gearRank, gearLevels), groups = GEAR_GROUPS.filter((g) => CAT.some((id) => GEAR[id].group === g.id));
  return { title: L('装备', 'Gear'), sub: L('穿上就一直有用，不占格子', 'Always on. Takes no gadget slots'), body: [rank, hoodRow(U.S)?.el, ...groups.map((g) => group(g.name, NOTE[g.id], h('div.rows', rows.filter((_, i) => GEAR[CAT[i]].group === g.id))))], note: afford(U, CAT), start: () => pick(rows), sync() { rank.sync(U.state); for (const r of rows) r.sync(); } };
}
/** 仪表：车的五项，数从属性表来 */
const SPEC = [[L('车位', 'Van space'), 'vanSlots', (v) => String(Math.round(v)), (v) => (v - 6) / 47], [L('极速', 'Speed'), 'topSpeed', (v) => pct(v), (v) => (v - .7) / .7], [L('耐久', 'Armor'), 'armorHP', (v) => String(Math.round(v)), (v) => v / 320], [L('操控', 'Handling'), 'handling', (v) => pct(v), (v) => (v - .6) / 1.1], [L('氮气', 'Nitro'), 'nitroCap', (v) => pct(v), (v) => (v - .3) / 2.3]];
export function vanPage(U) {
  const rows = VAN.map((id) => gearRow(U, id, { first: L('加装', 'Install'), verb: L('改装', 'Upgrade') })), rank = rankLine(L('车况', 'Van'), VAN_RANKS, VAN_COL, vanRank, vanLevels);
  const spec = SPEC.map(([n, k, f, u]) => { const b = bar(''), v = h('b.num'), el = h('div.spec', h('span', n), v, b); el.sync = (s) => { v.textContent = f(s[k]); b.set(clamp(u(s[k]), .04, 1)); }; return el; });
  return { title: L('货车', 'Van'), sub: L('它看起来像送牛奶的，这就对了', 'Looks like a milk van. Good'), note: afford(U, VAN), body: [rank, h('div.specs', spec), h('div.rows', rows)], start: () => pick(rows), sync() { const s = stats(U.state.d); rank.sync(U.state); for (const x of spec) x.sync(s); for (const r of rows) r.sync(); } };
}
const pick = (rows) => (rows.find((r) => r.classList.contains('pick')) || rows.find((r) => r.btn.classList.contains('can')) || rows[0])?.btn;

const BIC = { haul: 'push', sneak: 'calm', outlaw: 'outlaw' };
export function skillPage(U) {
  const { state } = U, rows = [], pts = h('b.num'), hint = h('span'), lv = h('b.num'), xp = h('span'), b = bar('.xp');
  const cols = BRANCHES.map((br, i) => h('section.branch.b' + i, h('h3', icon(BIC[br.id] || 'star'), br.name, h('small', br.desc)), h('div.rows', Object.values(TALENTS).filter((t) => t.branch === br.id).map((t) => { const r = pointRow(U, t); rows.push(r); return r; }))));
  // 手艺：玩熟自动会，不花点数
  const crafts = SKILL_IDS.map((id) => { const t = SKILLS[id], p = bar(''), n = h('span.m-n.num'), el = h('div.mast', h('div.row-ic', icon({ slide: 'cash', brick: 'gold', bank: 'toss', spree: 'box', ride: 'push' }[id])), h('div.m-main', h('div.m-top', h('span.m-name', t.name)), p, h('div.m-low', n))); el.sync = () => { const has = state.d.skill.has.includes(id), q = left(state.d, id); p.set(has ? 1 : q.n / q.need); has ? n.replaceChildren(...keyed(t.tip)) : (n.textContent = `${q.n} / ${q.need}`); el.classList.toggle('zero', !has); }; return el; });
  return {
    title: L('技能', 'Skills'), sub: L('每升一级得 2 点', '2 points every level'), start: () => rows.find((r) => r.btn.classList.contains('can'))?.btn || rows[0].btn,
    body: [h('div.points', icon('tab_skill'), h('span', L('可用技能点', 'Skill points')), pts, hint), h('div.lvbar', h('span', L('等级', 'Level'), lv), b, xp), h('div.branches', cols), group(L('手艺', 'Moves'), L('玩熟了自己就会，不花点数', 'Learned by doing. No points needed'), h('div.masts', crafts))],
    sync() { const q = level(state.d); pts.textContent = q.points; hint.textContent = q.points ? '' : L(`再得 ${Math.ceil(q.need - q.xp)} 经验升级`, `${Math.ceil(q.need - q.xp)} XP to next level`); lv.textContent = q.lv; b.set(q.k); xp.textContent = `${Math.floor(q.xp)} / ${q.need}`; for (const r of rows) r.sync(); for (const c of crafts) c.sync(); },
  };
}

// 收藏：老物件（四套，凑齐开特殊地点）、六件镇店货、金猫的六件、作案记录。没到手的一律剪影，写去哪找。
import { ready } from '../../../data/ready.js';
import { fmt, h, money } from '../../../core/util.js';
import { L, plural } from '../../../i18n.js';
import { PARTS, PART_IDS, RELICS, SETS, SHOPS } from '../../../data/street.js';
import { SPECIALS } from '../../../data/special.js';
import { SPECIAL } from '../../../data/tune/special.js';
import { banks, placeOf } from '../../../data/places.js';
import { icon } from '../../../ui/icons.js';
import { trophyPic } from '../../../ui/portraits.js';
import { SHAPES } from '../../signpost.js';
import { group } from './gear.js';

/** 每套第几章起露面：没到章的不写，免得一上来就是一大串问号 */
const FROM = { band: 1, rich: 3, float: 4, boat: 5 };
const shape = (id) => { const p = SHAPES[id]; return p ? h('span.rl-svg', { html: `<svg viewBox="-60 -60 120 120" aria-hidden="true"><path d="M${p.map(([x, y]) => `${(x * 100).toFixed(1)} ${(-y * 100).toFixed(1)}`).join('L')}Z"/></svg>` }) : icon('rl_' + id); };

/** 凑齐的那套开了哪扇门：手里有它的卡就是今晚；没有卡写还差几单银行（卡一次只攒一张，满几单来一张） */
const door = (s, sp) => { const left = Math.max(1, SPECIAL.every - s.n); return s.card === sp.id ? L(`${sp.name}今晚就能去`, `${sp.name} is open tonight`) : s.card || !s.open.includes(sp.id) ? L(`${sp.name}的门开了`, `${sp.name} is open`) : L(`再抢 ${left} 单银行，又来一张特殊卡`, `Next special card in ${plural(left, 'bank')}`); };

export function trophyPage(U) {
  const { S, state } = U, { d } = state, { home, heard } = d.relics, st = d.stat, say = (t, k = 'info') => () => { U.audio.play('click'); U.ui.toast(t, k, 2600); };
  const relic = (id) => { const r = RELICS[id], got = !!home[id], near = !got && heard[id] > 0, from = placeOf(r.from), open = from.chapter <= d.story.ch && ready('place', from.id), at = r.home === 'plaza' ? L('摆在广场上', 'Out on the square') : L(`在${SHOPS[r.home].name}`, `At ${SHOPS[r.home].name}`), low = got ? at : near ? L('昨晚听见它了', 'You heard it last night') : open ? L(`藏在${from.name}`, `Hidden in ${from.name}`) : L('还没有消息', 'No word yet');
    return h('button.tro-card.rl' + (got ? '.own' : near ? '.near' : ''), { type: 'button', 'data-item': id, 'data-focus': 'rl-' + id, onclick: () => (got ? (U.audio.play('tab'), S.sight(r.home === 'plaza' ? 'over' : r.home)) : say(L('隔着门听，听见动静就开那扇门', 'Listen at the doors. If you hear it, open that one'))()) }, h('div.tro-img', shape(id), got ? null : icon('lock')), h('b', got || near || open ? r.name : '？？？'), h('span', low)); };
  const sets = Object.values(SETS).filter((s) => d.story.ch >= FROM[s.id] || s.items.some((i) => home[i])).map((s) => { const n = s.items.filter((i) => home[i]).length, full = n === s.items.length, sp = SPECIALS[s.opens], live = sp?.live !== false; return group(s.name, full ? (live && sp ? door(d.special, sp) : L('等着庙会那天', 'Waiting for the festival')) : L(`${n}/3，凑齐开${live ? sp?.name || '新地方' : '新地方'}`, `${n}/3. Finish it to open ${live ? sp?.name || 'a new place' : 'a new place'}`), h('div.tros', s.items.map(relic))); });
  const tro = banks().map((b) => { const own = !!d.places[b.id]?.jack, seen = b.chapter <= d.story.ch; return h('button.tro-card' + (own ? '.own' : ''), { type: 'button', 'data-focus': 'tr-' + b.id, onclick: () => { S.sight(null); say(own ? `${b.trophy.name} · ${b.trophy.desc}` : seen ? L(`藏在「${b.name}」最深处`, `Deep inside ${b.name}`) : L('还没打听到它的下落', 'No word on it yet'))(); } }, h('div.tro-img', trophyPic(b.skin, own), own ? null : icon('lock')), h('b', own || seen ? b.trophy.name : '？？？'), h('span', own ? L('收进柜子了', 'In the cabinet') : seen ? b.name : L('未知', 'Unknown'))); }), cups = banks().filter((b) => d.places[b.id]?.jack).length;
  const parts = PART_IDS.map((id, i) => { const p = PARTS[id], own = !!d.story.got[id], seen = i < d.story.ch; return h('div.ach' + (own ? '.own' : ''), icon(own ? 'medal' : 'lock'), h('div', h('b', own || seen ? p.name : '？？？'), h('span', own ? L('装回金猫身上了', 'Back on the cat') : seen ? L(`${placeOf(p.from).name}的大活`, `Big job at ${placeOf(p.from).name}`) : L('还没有消息', 'No word yet')))); }), have = PART_IDS.filter((id) => d.story.got[id]).length;
  const rows = [[L('总收入', 'Total earned'), money((st.pay || []).reduce((a, p) => a + (p[3] || 0), 0))], [L('出动', 'Jobs'), fmt(st.runs)], [L('成功撤离', 'Getaways'), fmt(st.wins)], [L('被捕', 'Busted'), fmt(st.busts)], [L('单次最高', 'Best job'), money(st.bestHaul || 0)], [L('最高金塔', 'Tallest stack'), L(`${st.bestStack || 0} 根`, `${st.bestStack || 0} bars`)], [L('搬走钞票', 'Cash moved'), L(`${fmt(st.loot?.cash || 0)} 捆`, fmt(st.loot?.cash || 0))], [L('搬走金条', 'Gold moved'), L(`${fmt(st.loot?.gold || 0)} 根`, fmt(st.loot?.gold || 0))], [L('投篮命中', 'Hoops'), fmt(st.hoops || 0)], [L('撬开箱子', 'Boxes opened'), fmt(st.boxes || 0)], [L('擦车', 'Near miss'), fmt(st.near || 0)], [L('飞车', 'Jumps'), fmt(st.jumps || 0)]];
  return {
    title: L('收藏', 'Finds'), sub: L('每一件都有故事', 'Every one has a story'), cls: '.p-finds', note: () => L(`老物件 ${Object.keys(home).length}/12`, `Keepsakes ${Object.keys(home).length}/12`),
    body: [h('div.memo.quiet.lead', icon('rl_any'), h('div', h('b', L('街上丢的东西，都在银行里', 'What this street lost is in the banks')), h('p', L('带回来，它自己会找到家；店也能升到三级', 'Bring it back and it finds its home. It lets the shop reach level 3')))), ...sets, group(L('每家的镇店货', 'Showpieces'), `${cups}/${tro.length}`, h('div.tros', tro)), group(L('金猫的六件', 'The Golden Cat'), `${have}/6`, h('div.achs', parts)), group(L('作案记录', 'Rap sheet'), '', h('dl.stats', rows.map(([k, v]) => h('div', h('dt', k), h('dd.num', v)))))],
    start: () => U.body.querySelector('.tro-card'), sync() {},
  };
}

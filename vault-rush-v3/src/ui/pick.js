// 试玩选关：网址后面加 ?pick 打开。任选一处、难度、道具，直接进；打完回到这一页再挑。
// 用的是一份只活在内存里的存档，玩家自己的进度一个字也不动。装备按“刚解锁这一家时该有的”给，所以手感和正常玩到那里差不多。
import { h, money } from '../core/util.js';
import { L } from '../i18n.js';
import { CREW, ITEMS, SCHOOLS } from '../data/kit.js';
import { KIT } from '../data/tune.js';
import { banks, placeOf, specials } from '../data/places.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { ready } from '../data/ready.js';
import { LAMP_TEN } from '../data/lamps.js';
import { bankImage } from './bankart.js';
import { duration, segment, stars } from './widgets.js';
import './pick.css';

const bigAt = (id) => Object.keys(BIGJOBS).find((k) => BIGJOBS[k].place === id), places = () => [...banks(), ...specials().filter((p) => p.live)].filter((p) => ready('place', p.id));
const want = { place: 'corner', tier: 1, way: 'plain', kit: '', end: '1' }; // 上次选的，打完回来还停在那
/** 零号金库那张卡能直接去的几段 */
const ENDS = () => [['1', L('四道关', 'Checkpoints')], ['2', L('拖猫出来', 'Haul the cat')], ['3', L('开车回家', 'Drive home')], ['home', L('金猫到家', 'Homecoming')], ['lamps', L('灯会那晚', 'Lantern night')]];
/** 直接去终局用的存档：六件拿齐、八家店开着、装备都有。step 见 ENDS */
export function endSave(d, step) {
  const f = d.story.finale; Object.assign(d.stat, { runs: 78, wins: 70 }); d.cash = 183000; d.xp = 9000; d.story.ch = 7; Object.assign(d.street, { tier: 4, visit: 66 }); d.gear = { ...d.gear, backpack: 8, gloves: 6, shoes: 6, cargo: 10, engine: 6, armor: 6, tires: 4 };
  for (const id in d.street.shops) d.street.shops[id] = 3; for (const p of banks()) d.places[p.id] = { runs: 9, wins: 8, best: 52000, jack: 1 }; for (const id of ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree']) d.street.plaza[id] = { at: 0, on: 1 };
  for (const p of ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw']) d.story.got[p] = 40; for (const r of ['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax', 'jukebox', 'engine', 'piano', 'tumbler', 'dragon', 'goose']) d.relics.home[r] = 30; d.story.staff = ['teller', 'guard', 'sales', 'clerk', 'guide', 'smith'];
  f.minis = ['mini1', 'mini2', 'mini3']; f.act = +step || 4; Object.assign(d.kit.sets[0], { items: ['mitts', 'score'], crew: [], seat: 'rabbit' });
  if (step === 'lamps') { d.story.ch = 8; d.story.home = 60; d.story.ended = true; d.street.tier = 5; d.look.gift = 2; LAMP_TEN.forEach((id, i) => { d.lamps[id] = 70 + i * 2; }); } return d;
}
/** 一派的道具装满六格，剩下的格子叫伙计 */
function bagOf(col) {
  const items = []; let left = KIT.max; for (const [id, x] of Object.entries(ITEMS)) if (x.col === col && x.size <= left) { items.push(id); left -= x.size; }
  const crew = Object.keys(CREW).filter((id) => id !== 'rabbit' && ready('kit', id)).slice(0, col === 'crew' ? left : 0); return { items, crew };
}
/** 选好的四样 → __vr.start 的写法 */
export function pickOf(w, seed) {
  const big = w.way === 'big' && bigAt(w.place), bank = banks().some((p) => p.id === w.place);
  return { place: w.place, seed, ch: (banks().find((p) => p.id === w.place)?.chapter ?? 6), ...(bank && { tier: big ? 1 : w.tier }), ...(big && { plan: { big, jackOff: true, cuts: false } }), ...(w.kit && { kit: bagOf(w.kit) }), relic: null };
}

/** last：刚打完的那一单。返回 Promise：{ o, road, end } road = 不进银行，直接上路；end = 零号金库去哪一段，不去是 false */
export function openPick(ctx, last = null) {
  return new Promise((res) => {
    const { ui, audio } = ctx, all = [...places(), ...(ready('place', 'zero') ? [placeOf('zero')] : [])]; let shut = null;
    const cards = all.map((p) => h('button.pk-card' + (p.id === want.place ? '.on' : ''), { type: 'button', 'aria-pressed': p.id === want.place, onclick: () => { want.place = p.id; audio.play('click'); mark(); } }, h('img', { src: bankImage(p.id, false, 240, 120), alt: '', draggable: false }), h('b', p.name)));
    const tier = segment(L('难度', 'Difficulty'), [[1, L('头一档', 'Easy')], [2, L('第二档', 'Harder')], [3, L('第三档', 'Hardest')]], want.tier, (v) => { want.tier = v; audio.play('click'); });
    const way = segment(L('打哪一段', 'Which Part'), [['plain', L('平常一单', 'Regular job')], ['big', L('大活', 'The Big Job')], ['road', L('直接撤离', 'Getaway only')]], want.way, (v) => { want.way = v; audio.play('click'); mark(); });
    const kit = segment(L('道具', 'Gadget'), [['', L('不带', 'None')], ...Object.entries(SCHOOLS).map(([k, s]) => [k, s.name])], want.kit, (v) => { want.kit = v; audio.play('click'); });
    const end = segment(L('打哪一段', 'Which Part'), ENDS(), want.end, (v) => { want.end = v; audio.play('click'); }); // 零号金库自己的一排，和上面那排换着露
    /** 特殊地点没有难度和大活：灰掉。零号金库没有难度，道具进门前那一页再配 */
    function mark() {
      const zero = want.place === 'zero'; end.hidden = !zero; way.hidden = tier.hidden = kit.hidden = zero;
      const bank = banks().some((p) => p.id === want.place), segs = way.querySelectorAll('.seg'); if (!bank && want.way === 'big') { want.way = 'plain'; segs[0].click(); return; }
      cards.forEach((b, i) => { const on = all[i].id === want.place; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); segs[1].disabled = !bank; for (const b of tier.querySelectorAll('.seg')) b.disabled = !bank || want.way !== 'plain';
    }
    const s = last?.sum, note = last && h('p.pk-last', h('b', last.run.place.name), s?.ok || last.run.escaped ? L('得手了', 'Clean Job') : L('没成', 'Missed'), last.run.stars ? stars(last.run.stars) : null, s?.total > 0 && h('b.num', money(s.total)), last.run.used > 0 && h('span', duration(last.run.used)));
    shut = ui.modal({ title: L('试玩选关', 'Test Drive'), cls: 'settings pick', onclose: null, start: () => cards[all.findIndex((p) => p.id === want.place)],
      body: h('div.pk', note, h('p.pk-say', L('想试哪一处就点哪一处。这里不记进度，你自己的存档不会动。', 'Pick any place and go. Nothing here is saved, and your own progress stays untouched.')), h('div.pk-grid', cards), way, end, tier, kit),
      buttons: [{ text: L('开始', 'Play'), act: () => { audio.play('board'); res({ o: { ...want }, road: want.way === 'road', end: want.place === 'zero' && want.end }); } }, { text: L('回正常游戏', 'Back to the real game'), kind: 'ghost', act: () => { const u = new URL(location.href); u.searchParams.delete('pick'); location.replace(u); return false; } }] }); mark();
  });
}

// 试玩选关：网址后面加 ?pick 打开。任选一处、难度、道具，直接进；打完回到这一页再挑。
// 用的是一份只活在内存里的存档，玩家自己的进度一个字也不动。装备按“刚解锁这一家时该有的”给，所以手感和正常玩到那里差不多。
import { h, money } from '../core/util.js';
import { L } from '../i18n.js';
import { CREW, ITEMS, SCHOOLS } from '../data/kit.js';
import { KIT } from '../data/tune.js';
import { banks, specials } from '../data/places.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { ready } from '../data/ready.js';
import { bankImage } from './bankart.js';
import { duration, segment, stars } from './widgets.js';
import './pick.css';

const bigAt = (id) => Object.keys(BIGJOBS).find((k) => BIGJOBS[k].place === id), places = () => [...banks(), ...specials().filter((p) => p.live)].filter((p) => ready('place', p.id));
const want = { place: 'corner', tier: 1, way: 'plain', kit: '' }; // 上次选的，打完回来还停在那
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

/** last：刚打完的那一单。返回 Promise：{ o, road } road = 不进银行，直接上路 */
export function openPick(ctx, last = null) {
  return new Promise((res) => {
    const { ui, audio } = ctx, all = places(); let shut = null;
    const cards = all.map((p) => h('button.pk-card' + (p.id === want.place ? '.on' : ''), { type: 'button', 'aria-pressed': p.id === want.place, onclick: () => { want.place = p.id; audio.play('click'); mark(); } }, h('img', { src: bankImage(p.id, false, 240, 120), alt: '', draggable: false }), h('b', p.name)));
    const tier = segment(L('难度', 'Difficulty'), [[1, L('头一档', 'Easy')], [2, L('第二档', 'Harder')], [3, L('第三档', 'Hardest')]], want.tier, (v) => { want.tier = v; audio.play('click'); });
    const way = segment(L('打哪一段', 'Which Part'), [['plain', L('平常一单', 'Regular job')], ['big', L('大活', 'The Big Job')], ['road', L('直接撤离', 'Getaway only')]], want.way, (v) => { want.way = v; audio.play('click'); mark(); });
    const kit = segment(L('道具', 'Gadget'), [['', L('不带', 'None')], ...Object.entries(SCHOOLS).map(([k, s]) => [k, s.name])], want.kit, (v) => { want.kit = v; audio.play('click'); });
    /** 特殊地点没有难度和大活：灰掉 */
    function mark() {
      const bank = banks().some((p) => p.id === want.place), segs = way.querySelectorAll('.seg'); if (!bank && want.way === 'big') { want.way = 'plain'; segs[0].click(); return; }
      cards.forEach((b, i) => { const on = all[i].id === want.place; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); segs[1].disabled = !bank; for (const b of tier.querySelectorAll('.seg')) b.disabled = !bank || want.way !== 'plain';
    }
    const s = last?.sum, note = last && h('p.pk-last', h('b', last.run.place.name), s?.ok || last.run.escaped ? L('得手了', 'Clean Job') : L('没成', 'Missed'), last.run.stars ? stars(last.run.stars) : null, s?.total > 0 && h('b.num', money(s.total)), last.run.used > 0 && h('span', duration(last.run.used)));
    shut = ui.modal({ title: L('试玩选关', 'Test Drive'), cls: 'settings pick', onclose: null, start: () => cards[all.findIndex((p) => p.id === want.place)],
      body: h('div.pk', note, h('p.pk-say', L('想试哪一处就点哪一处。这里不记进度，你自己的存档不会动。', 'Pick any place and go. Nothing here is saved, and your own progress stays untouched.')), h('div.pk-grid', cards), way, tier, kit),
      buttons: [{ text: L('开始', 'Play'), act: () => { audio.play('board'); res({ o: { ...want }, road: want.way === 'road' }); } }, { text: L('回正常游戏', 'Back to the real game'), kind: 'ghost', act: () => { const u = new URL(location.href); u.searchParams.delete('pick'); location.replace(u); return false; } }] }); mark();
  });
}

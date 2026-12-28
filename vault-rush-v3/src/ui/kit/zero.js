// 零号金库每一幕开始前的那一页（页面 id：zerokit）：上面八处关口，这一幕的四处写着“你带了 / 街坊来 / 慢慢来”，下面就是道具页，换一件关口跟着变；再下面两个钮。
// openZeroKit(ctx, { act, ok, help }) → Promise：true 走 | false 先回老街。在黑幕上开，不回老街；一幕打完、一幕没成、从今晚的卡点进来都先过这一页。
//   act 接下来打第几幕；ok 刚才那一幕成了没有（不给 = 第一次来）；help 没成时，新来帮忙的那位守的是哪一关（GATES 里的 id）
// 存档只改 save.kit（换了什么当场存），幕数、失手数在这之前 main.finale 已经记好了，这页关掉、关网页都不影响。
import { fill, h } from '../../core/util.js';
import { L } from '../../i18n.js';
import { ACT_FAIL, GATES, GATE_IDS } from '../../data/finale.js';
import { FOLK } from '../../data/folk.js';
import { SHOP_AT } from '../../data/town.js';
import { FINALE } from '../../data/tune.js';
import { TEXT } from '../../data/kit.js';
import { owned } from '../../game/kit.js';
import { gateState, planNight } from '../../game/story.js';
import { icon } from '../icons.js';
import { kick } from '../widgets.js';
import { mountKit } from './panel.js';
import './zero.css';

const ACTS = [['第一幕：四道关', 'Part One: Four Checkpoints'], ['第二幕：把猫拖出来', 'Part Two: Haul the Cat Out'], ['第三幕：送猫回家', 'Part Three: Drive the Cat Home']];
const HEAD = [['前面四道关。带对道具就快，没带也过得去，就是慢点', "Four checkpoints ahead. The right gadget makes each one quick. Without it you'll still get through, just slower"],
  ['还有四道关，边走边把猫拖出去', 'Four more checkpoints, with the cat in tow'], ['猫上车了，一路开回老街。这一段没有关口，道具带不带都行', "The cat's on the truck. Drive it back to Old Street. No checkpoints, so pack whatever you like"]];
const WAY = { kit: ['你带了', 'Packed'], friend: ['街坊来', 'Friend'], slow: ['慢慢来', 'Slow'] }, WAY_IC = { kit: 'check', friend: 'heart', slow: 'clock' };
/** 新来帮忙的是谁：[中, 英]。守门的店主；车库没有店主，来的是棕熊 */
const keeper = (g) => { const [zh, en] = !g ? ['', ''] : g.shop === 'garage' ? ['棕熊', 'Bear'] : FOLK[SHOP_AT[g.shop].who].name; return [zh, en.replace(/^t/, 'T')]; };
/** 陈伯给第三幕备了几发礼花：失手几次就几发，三单小活做完再多一发 */
const rockets = (f) => Math.min(FINALE.act3.rocket.max, f.fails[2] + (f.minis.length >= 3 ? 1 : 0));

export function openZeroKit(ctx, { act = 1, ok = null, help = null } = {}) {
  const { state, ui, audio } = ctx, d = state.d, f = d.story.finale, mine = GATE_IDS.filter((id) => GATES[id].act === act), rest = GATE_IDS.filter((id) => GATES[id].act !== act), { forbid } = planNight(d, 'zero', 0);
  const bag = () => d.kit.sets[d.kit.cur], own = () => owned(d).items; let ways = gateState(d, bag()), sel = GATES[help]?.act === act ? help : mine.find((id) => ways[id] === 'slow') || mine[0], K = null, gone = false;
  return new Promise((res) => {
    const strip = h('div.zk-gates', { role: 'group', 'aria-label': L('这一幕的四道关', 'Checkpoints in this part') }), tip = h('p.zk-tip', { 'aria-live': 'polite' }), others = h('div.zk-rest'), kit = h('div.zk-kit');
    const leave = (v) => { if (gone) return; gone = true; audio.play(v ? 'board' : 'click'); K?.dispose(); const end = () => shut(); if (ui.instant) end(); else setTimeout(end, 430); res(v); }; // 页面多留一会儿，等黑幕合上再撤，不露出底下那一帧
    const who = keeper(GATES[help]), n = rockets(f), said = ok === false ? L(...ACT_FAIL[act - 1]) : ok ? L('过了一段，不用重来', "One part down. You won't have to redo it") : null, more = ok === false && GATES[help] ? L(`这回${who[0]}来帮你过“${GATES[help].name[0]}”`, `${who[1]} is coming to help you with ${GATES[help].name[1].replace(/^The/, 'the')}`) : act === 3 && n ? L(`陈伯给你备了 ${n} 发礼花，路上放`, n === 1 ? 'Uncle Chen packed you a firework for the road' : `Uncle Chen packed you ${n} fireworks for the road`) : L(...HEAD[act - 1]);
    const go = h('button.btn.zk-go', { type: 'button', 'data-focus': 'go', 'data-coach': 'go', onclick: () => leave(true) }, ok === false ? L('再来', 'Again') : ok ? L('接着来', 'Keep going') : L('出发', 'Go'), icon('arrow')), home = h('button.btn.ghost', { type: 'button', 'data-focus': 'home', onclick: () => leave(false) }, L('先回老街', 'Back to Old Street'));
    const box = h('div.zk', h('div.zk-left', h('div.zk-top', said && h('b.zk-said' + (ok ? '.ok' : ''), said), h('p.zk-say', more), mine.length ? strip : null, mine.length ? tip : null, others), h('div.zk-btns', go, home)), kit);
    const shut = ui.modal({ title: L(...ACTS[act - 1]), body: box, cls: 'zk-page', onclose: null, start: () => go, back: () => K?.back() || leave(false), keys: { X: () => K?.keys.X?.(), Y: () => K?.keys.Y?.() } }), page = box.closest('.modal'); page.parentNode.classList.add('zk-wrap');

    /** 选中那一关怎么过。手里有对的道具却没带，直说带哪件 */
    function paintTip() {
      const g = GATES[sel]; if (!g) return; const w = ways[sel], have = w === 'slow' ? g.any.find((id) => own().includes(id) && !bag().items.includes(id)) : null, crew = w === 'slow' && g.crew && g.any.some((id) => bag().items.includes(id));
      fill(tip, icon('gate_' + sel), h('span', h('b', L(...g.name)), L(...g.tip[w]), crew ? h('em', L('再带一个伙计就更快', 'Bring one of the crew and it goes faster')) : have ? h('em', L(`你有“${TEXT[have].name}”，放进去就快了`, `You own the ${TEXT[have].name}. Pack it to speed this up`)) : null));
    }
    function paint() {
      const f0 = document.activeElement?.dataset?.focus; fill(strip, mine.map((id) => h('button.zk-gate' + (f.shots.includes(id) ? '.shot' : ''), { type: 'button', 'data-focus': 'gate-' + id, 'data-way': ways[id], 'aria-pressed': String(id === sel), onfocus: () => pick(id), onclick: () => { audio.play('click'); pick(id); } }, h('i', icon('gate_' + id)), h('b', L(...GATES[id].name)), h('small', icon(WAY_IC[ways[id]]), L(...WAY[ways[id]])))));
      if (f0?.startsWith('gate-')) strip.querySelector(`[data-focus="${f0}"]`)?.focus({ preventScroll: true }); paintTip();
      fill(others, [1, 2].filter((a) => a !== act).map((a) => h('span.zk-old' + (a < act ? '.done' : ''), a === 2 && act === 3 ? null : h('small', a < act ? L('已经过了', 'Done') : L('下一幕', 'Next part')), rest.filter((id) => GATES[id].act === a).map((id) => h('i', { title: L(...GATES[id].name), 'data-way': ways[id] }, icon('gate_' + id), a < act ? icon('check', 'ck') : null)))));
    }
    function pick(id) { if (sel === id) return; sel = id; for (const b of strip.children) b.setAttribute('aria-pressed', String(b.dataset.focus === 'gate-' + id)); paintTip(); }
    /** 换了道具：哪一关从慢变快，跳一下、响一声 */
    const changed = () => { state.touch(); const was = ways; ways = gateState(d, bag()); const up = mine.find((id) => ways[id] === 'kit' && was[id] !== 'kit'); if (up) sel = up; paint(); audio.play(up ? 'stepdone' : 'click'); if (up) kick(strip.querySelector(`[data-focus="gate-${up}"]`), 'in'); };
    paint(); if (help && ways[help]) kick(strip.querySelector(`[data-focus="gate-${help}"]`), 'glow');
    K = mountKit(kit, { save: d, onChange: changed, onNo: () => audio.play('deny'), embed: true, forbid, badge: (id) => { const g = mine.find((x) => GATES[x].any.includes(id)); return g ? 'gate_' + g : null; } });
    audio.music('title', 0.5);
  });
}

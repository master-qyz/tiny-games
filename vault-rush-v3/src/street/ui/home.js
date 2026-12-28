// 小票：一行一行打出来，最后一行合计跳数；演出一开始就收成左上角的小纸角，点那个角再打开。大丰收合计变金。
// lines(snap) 是纯函数：把一单的记录拆成要打的行，测试和页面用同一份。
import { h, fill, mmss, money } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L, plural } from '../../i18n.js';
import { placeOf } from '../../data/places.js';
import { LOOT } from '../../data/loot.js';
import { STREET } from '../../data/tune/street.js';
import { icon } from '../../ui/icons.js';
import { Roll, kick, stampMark } from '../../ui/widgets.js';

const text = (t) => (Array.isArray(t) ? L(...t) : t || '');
/** → [{ t 字, n 几件, v 钱, k 样子 }]，k：''|'plus'|'lost'|'note' */
export function lines(s) {
  if (!s) return []; const out = (s.lines || []).filter((r) => r.value > 0 || r.n > 0).map((r) => ({ t: text(r.name) || text(LOOT[r.type]?.name) || String(r.type), n: r.n || 0, v: Math.round(r.value || 0), k: '' }));
  for (const b of s.bonus || []) if (b.v) out.push({ t: text(b.label), n: 0, v: Math.round(b.v), k: b.v > 0 ? 'plus' : 'lost' }); if (s.job?.id) out.push({ t: text(s.job.text) || L('委托', 'Bounty'), n: 0, v: s.job.ok ? Math.round(s.job.v || 0) : 0, k: s.job.ok ? 'plus' : 'note' });
  if (s.lost > 0) out.push({ t: L('路上掉的', 'Lost on the road'), n: 0, v: -Math.round(s.lost), k: 'lost' }); const cut = Math.round((s.gross || 0) - (s.lost || 0) - (s.net ?? s.gross ?? 0)); if (cut > 0) out.push({ t: s.quit ? L('半路收工，少拿一些', 'Called it early') : L('失手，只留下六成', 'Busted: kept 60%'), n: 0, v: -cut, k: 'lost' }); if (s.nearCash > 0) out.push({ t: L(`擦车 ${s.near || 0} 次`, plural(s.near || 0, 'near miss', 'near misses')), n: 0, v: Math.round(s.nearCash), k: 'plus' }); return out;
}
const stamp = (s) => (s.ok ? (s.rich ? L('大丰收', 'Big Haul') : L('得手', 'Clean Job')) : s.quit ? L('收工', 'Called It') : L('失手', 'Busted'));

/** snap 哪一单；live = 回街时自动打的那张（不抢焦点、打完自己收走），否则是点小纸角翻出来看的 */
export function mountTicket(S, { snap = S.snap, live = false, sum: onSum = () => {}, done = () => {} } = {}) {
  if (!snap) { queueMicrotask(() => S.close()); return { update() {}, dispose() {} }; } const list = lines(snap), p = placeOf(snap.place), rows = h('div.tk-rows.scroll'), total = h('b.num'), sum = h('div.tk-sum' + (snap.rich ? '.rich' : ''), h('span', L('到手', 'Take-home')), total), roll = new Roll(total, 0, { rate: 4 / STREET.sumSec }), mark = h('div.tk-mark');
  const el = h('section.tk' + (live ? '.live' : ''), { 'aria-label': L('小票', 'Receipt') }, h('header', h('b', p?.name || ''), h('small', h('span.num', mmss(snap.secs || 0)), snap.stars ? h('span.tk-stars', { role: 'img', 'aria-label': L(`${snap.stars} 颗通缉星`, plural(snap.stars, 'wanted star')) }, Array.from({ length: snap.stars }, () => icon('star'))) : null)), rows, sum, h('div.tk-foot', snap.best && snap.ok ? h('p.tk-best', L('这儿最好的一单', 'Best run here')) : null, mark), live ? null : h('button.sp-x', { type: 'button', 'data-focus': 'shut', 'aria-label': L('关上', 'Close'), onclick: () => S.close() }, icon('close')));
  let i = 0, t = 0, end = false; const row = (r) => h('div.tk-row.' + (r.k || 'plain'), h('span', r.t, r.n > 1 ? h('i.num', '×' + r.n) : null), h('b.num', r.k === 'note' ? L('没成', 'Missed') : (r.v < 0 ? '−' : '') + money(Math.abs(r.v))));
  const finish = () => { if (end) return; end = true; fill(mark, stampMark(stamp(snap), '.in' + (snap.ok ? '.good' : ''))); if (live) { S.audio.play(snap.ok ? 'count' : 'close', { vol: .5 }); if (snap.rich) S.audio.play('bigwin', { vol: .5 }); } };
  const all = () => { while (i < list.length) rows.append(row(list[i++])); roll.set(snap.total || 0, true); finish(); }; const host = live ? S.el : S.host, rack = live ? h('div.st-pane.is-ticket.pass', el) : el; host.append(rack); let off = null;
  if (live) { const s = S.runner?.still; if (s) all(); } else { all(); off = focus.scope(el, { start: () => el.querySelector('.sp-x'), back: () => S.close() }); }
  return {
    el, lines: list,
    update(dt) { t += dt; roll.update(dt); if (!live) return; while (i < list.length && t >= .25 + i * STREET.rowSec) { rows.append(row(list[i++])); rows.scrollTop = 1e5; S.audio.play('count', { vol: .16, rate: 1 + i * .03 }); } const T = .25 + list.length * STREET.rowSec; if (t >= T && !end) { if (roll.to !== (snap.total || 0)) onSum(); roll.set(snap.total || 0); if (t >= T + STREET.sumSec) { finish(); kick(sum, 'pop'); } } if (t >= T + STREET.sumSec + STREET.ticketStay) done(); },
    dispose() { off?.(); if (live) { rack.classList.add('off'); setTimeout(() => rack.remove(), 260); } else rack.remove(); },
  };
}

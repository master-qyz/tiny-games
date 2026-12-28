// 路牌：几套老物件，各凑到第几件。到家的写名字、亮着；没到家的只给剪影，说一句去哪听。凑齐的那套告诉你开了哪。
import { h } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { RELICS, SETS, SHOPS } from '../../data/street.js';
import { SPECIALS } from '../../data/special.js';
import { SHAPES } from '../signpost.js';
import { icon } from '../../ui/icons.js';
import { sheet } from './parts.js';

/** 每套第几章起露面：没到章的不写，免得一上来就是一大串问号 */
const FROM = { band: 1, rich: 3, float: 4, boat: 5 };
const shape = (id) => { const p = SHAPES[id]; return p ? `<svg viewBox="-60 -60 120 120" aria-hidden="true"><path d="M${p.map(([x, y]) => `${(x * 100).toFixed(1)} ${(-y * 100).toFixed(1)}`).join('L')}Z"/></svg>` : null; };
const where = (r) => (r.home === 'plaza' ? L('摆在广场上', 'Out on the square') : L(`在${SHOPS[r.home].name}`, `At ${SHOPS[r.home].name}`));

export function mountRelics(S) {
  const { d } = S.state, { home, heard } = d.relics, row = (id) => { const r = RELICS[id], got = !!home[id], near = !got && heard[id] > 0, art = shape(id); return h('div.rl' + (got ? '.got' : ''), h('span.rl-pic', art ? { html: art } : null, art ? null : icon('rl_' + id)), h('span', h('b', got || near ? r.name : L('还空着', 'Still missing')), h('small', got ? where(r) : near ? L('昨晚听见它了', 'You heard it last night') : L('隔着门听。', 'Listen at the doors.')))); };
  const sets = Object.values(SETS).filter((s) => d.story.ch >= FROM[s.id] || s.items.some((i) => home[i])), sect = (s) => { const n = s.items.filter((i) => home[i]).length, full = n === s.items.length, open = full && SPECIALS[s.opens]; return h('section.rl-set' + (full ? '.full' : ''), h('h3', s.name, h('i.num', `${n}/${s.items.length}`)), s.items.map(row), full ? h('p.rl-on', icon('star'), open?.live === false ? L('等着庙会那天', 'Waiting for the festival') : L(`${open?.name || ''}的门开了`, `${open?.name || ''} is open`)) : null); };
  const sh = sheet({ title: L('街上的老物件', 'Keepsakes'), cls: '.relics', onclose: () => S.close(), body: [h('p.sp-say', L('街上丢的东西，都在银行里。带回来，它自己会找到家。', 'What this street lost is in the banks. Bring it back and it finds its own place.')), sets.map(sect)] });
  S.host.append(sh.el); S.cam.to('sign', .6); const off = focus.scope(sh.el, { start: sh.shut, back: () => S.close() }); return { el: sh.el, dispose() { off(); sh.el.remove(); } };
}

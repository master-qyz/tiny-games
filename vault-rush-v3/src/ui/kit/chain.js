// 不回家连环劫的那一页。一站打完、账已经落进钱包以后开：走了几家、钱在哪、车修到几成 →“再来一家”→ 三样里白拿一样 → 两家里挑一家 → 出发。
// openChain(ctx, { run }) → Promise：要打的那张卡（带 take）| null = 回老街。run 不给 = 停在两站之间关了网页，回来接着问。
// 走满四家、哪一站没成也开这一页，只有“回老街”一个钮：把前面几家的钱摆出来，没成的那家不影响它们。
// 存档只经过 game/chain.js 改：start 说了再来 / pick 拿了哪样 / goHome 回家。每走一步就落盘，关了网页还停在这一步。
import { clamp, easeOutCubic, fill, h, money } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { CASH, CHAIN, STORY } from '../../data/tune.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { bigReady } from '../../game/story.js';
import { variety } from '../../game/night.js';
import { BOUNTIES, EVENTS, MANIFESTS } from '../../data/deals.js';
import { TEXT } from '../../data/kit.js';
import { placeOf } from '../../data/places.js';
import { canStart, cards, goHome, mend, offers, pick, start, tempKit, tills } from '../../game/chain.js';
import { createRun } from '../../game/run.js';
import { icon } from '../icons.js';
import { bankImage } from '../bankart.js';
import { bar, kick, stampMark, stars } from '../widgets.js';
import { hueOf, pic } from './panel.js';
import { mountPick3 } from './pick3.js';
import './chain.css';

const pct = (v) => Math.round(v * 100) + '%', tidy = (n) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / p) * p; };
/** 该问、该往下走、走满了还是没成 */
const stepOf = (d, run) => (run ? (canStart(d, run) ? 'ask' : run.ok ? 'full' : 'over') : d.chain ? (d.chain.step === 'cards' ? 'cards' : 'ask') : null);

export function openChain(ctx, { run = null } = {}) {
  const { state, ui, audio } = ctx, d = state.d, first = stepOf(d, run); if (!first) return Promise.resolve(null);
  return new Promise((res) => {
    const box = h('div.cj'), live = first === 'ask' || first === 'cards'; let part = null, raf = 0, gone = false;
    const shut = ui.modal({ title: ' ', body: box, cls: 'cj-page', onclose: null, back: () => home(), start: () => box }), page = box.closest('.modal'), head = page.querySelector('h2');
    /** 换一步：上一步先收掉。start 是这一步默认停在哪个钮 */
    const show = (name, title, kids, to) => { cancelAnimationFrame(raf); part?.dispose?.(); part = null; head.textContent = title; page.dataset.step = name; page.parentNode.setAttribute('aria-label', title); fill(box, kids); page.scrollTop = 0; kick(box, 'in'); const t = to?.(); if (t) focus.set(t); };
    /** 离开：页面多留一会儿，等黑幕盖上来再撤，不露出底下那一帧 */
    const leave = (v) => { if (gone) return; gone = true; cancelAnimationFrame(raf); part?.dispose?.(); part = null; const end = () => shut(); if (ui.instant) end(); else setTimeout(end, 430); res(v); };
    const home = () => { if (gone) return; audio.play('click'); const n = live ? goHome(d) : run.chainN; if (d.chain) goHome(d); /* 回家就一定散伙，不留到下一单 */ state.touch(); state.bus.emit('chain:home', { stations: n }); leave(null); };
    const back = (text = L('回老街', 'Back to Old Street'), cls = '.ghost') => h('button.btn' + cls, { type: 'button', 'data-focus': 'home', onclick: home }, text);

    // ---------------------------------------------------------------- 一站打完
    /** 这一晚的四家：打完的写进了钱包多少，下一家写多给几成 */
    const road = (got, next, bad) => h('ol.cj-road', Array.from({ length: CHAIN.max }, (_, i) => { const k = i + 1, on = k <= got.length, fail = bad && k === got.length; return h('li' + (fail ? '.bad' : on ? '.on' : k === next ? '.next' : ''), { style: { '--i': i } }, h('i', fail ? icon('close') : on ? icon('check') : k), h('b', L(`第 ${k} 家`, `Stop ${k}`)), h('span.num', on ? '+' + money(got[i],true) : L(`多给 ${pct(CHAIN.bonus[i])}`, `+${pct(CHAIN.bonus[i])} pay`))); }));
    const count = (el, to, sound) => { if (ui.instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = money(to,true); return; } const t0 = performance.now(), secs = clamp(Math.log10(to / CASH + 10) * .2, .5, 1.3); let tick = 0; const go = (t) => { const k = clamp((t - t0) / 1000 / secs, 0, 1); el.textContent = money(to * easeOutCubic(k),true); if (k < 1) { if (t - tick > 60) { tick = t; audio.play('count', { vol: .4 }); } raf = requestAnimationFrame(go); } else { audio.play(sound); kick(el, 'slam'); } }; raf = requestAnimationFrame(go); };
    const purse = (got, text) => { const n = h('b.num', '$0'); return [h('div.cj-sum', icon('cash'), h('div', h('span', text), n)), () => count(n, got.reduce((a, v) => a + v, 0), got.length >= CHAIN.max ? 'bigwin' : 'total')]; };
    /** 借来的几样，今晚一直带着 */
    const bag = () => { const t = tempKit(d); return t.length ? h('div.cj-bag', h('span', L('借来的', 'On loan')), t.map((id) => h('i.cj-it', { style: { '--hue': hueOf(id) } }, pic(id), TEXT[id].name))) : null; };
    function ask() {
      const n = d.chain?.n || 2, got = tills(d, n - 1), dent = d.street.snap?.dent ?? 1, now = mend(dent), b = bar('.fat.cj-hp'), old = bar('.cj-was'), [sum, roll] = purse(got, L('今晚赚的，都在钱包里了', "Tonight's take, safe in your wallet"));
      const go = h('button.btn.cj-go', { type: 'button', 'data-focus': 'more', 'data-coach': 'more', onclick: () => { audio.play('board'); start(d); state.touch(); choose(); } }, h('span', L('再来一家', 'One more job')), h('small', L(`第 ${n} 家，多给 ${pct(CHAIN.bonus[n - 1])}`, `Stop ${n}, +${pct(CHAIN.bonus[n - 1])}`)), icon('arrow'));
      // 车库交工，或下一站就是已能接大活的那家、又没新规矩，建议先回街。续单照样能选。
      const garage = d.story.ch === 7 && d.street.show.some((x) => x.k === 'shop' && x.id === 'garage'), big = bigReady(d), first = big && cards(d)[0];
      const why = garage ? L('回街看新车库', 'See the new garage') : first && first.place === BIGJOBS[big].place && variety(d, first) < STORY.variety.lesson ? L('回街接大活', 'Back for the big job') : null;
      const homeBtn = why ? back(why, '.gold') : back(); if (why) homeBtn.dataset.recommend = 'home';
      show('ask', L('不回家，再来一家？', 'Skip home, hit another?'), [road(got, n), sum, h('p.cj-say', L('每一家的钱当场进钱包。后面就算失手，前面的一分也不少。', "Every job pays into your wallet right away. Get caught later and you still keep it all.")),
        h('div.cj-two', h('div.cj-memo', icon('backpack'), h('div', h('b', L('先白拿一样道具', 'Take a free item first')), h('span', L('三选一，先带新借的，原来的搭配不动', 'Pick one to pack first. Your saved set stays intact.')))),
          h('div.cj-memo', icon('tab_van'), h('div', h('b', dent > .97 ? L('车好好的', 'The van is fine') : L(`车修了修，${pct(dent)} → ${pct(now)}`, `Van patched up, ${pct(dent)} → ${pct(now)}`)), h('div.cj-bars', b, old))))
        , bag(), h('div.cj-btns', go, homeBtn)], () => why ? homeBtn : go);
      old.set(dent); b.set(dent); setTimeout(() => b.set(now), ui.instant ? 0 : 650); roll(); audio.music('result', .5);
    }

    // ---------------------------------------------------------------- 拿一样、挑一家
    function choose() {
      if (d.chain.step === 'cards') return where(); const ids = offers(d); if (!ids.length) { pick(d, null); state.touch(); return where(); }
      const slot = h('div.cj-p3', { style: { '--n': ids.length } }); show('pick', L('先拿一样，借到收工', 'Take one, yours for tonight'), [slot]); audio.play('open');
      part = mountPick3(slot, { ids, save: d, onPick: (id) => { audio.play('stepdone'); pick(d, id); state.touch(); setTimeout(() => { if (!gone) where(); }, ui.instant ? 0 : 420); } }); focus.set(slot.querySelectorAll('.p3-card')[ids.length >> 1]);
    }
    /** 这一家大概能赚多少：照最近几单和一般人的比，再算上这一站多给的 */
    const guess = (r) => { const last = d.street.snap?.rich, k = clamp(last > 0 ? last : .7, .4, 2); return tidy(r.par * (k + CHAIN.bonus[r.chainN - 1])); };
    function where() {
      const n = d.chain.n, list = cards(d), takes = new Set();
      const card = (c, i) => {
        const p = placeOf(c.place), r = createRun(d, c, { chain: true }), m = MANIFESTS[c.manifest] || MANIFESTS.plain, ev = EVENTS[c.hint], job = BOUNTIES[c.bounty], tick = h('i.cj-tick');
        const b = job && h('button.cj-job', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'data-focus': 'job' + i, onclick: () => { const on = !takes.has(c.id); takes[on ? 'add' : 'delete'](c.id); b.setAttribute('aria-checked', String(on)); fill(tick, on ? icon('check') : null); audio.play(on ? 'stepdone' : 'click'); } }, tick, h('span', h('b', L(...job.name)), L(...job.rule)), h('strong.num', '+' + money(c.pay,true)));
        return h('article.cj-card', { 'data-place': c.place, style: { '--i': i } }, h('div.cj-photo', { style: { backgroundImage: `url(${bankImage(c.place, false, 640, 260)})` } }, h('h3', p.name)),
          h('div.cj-tix', h('div', h('span', L('大约能赚', 'About')), h('b.num', money(guess(r),true))), h('div', h('span', L('安保到达', 'Guards in')), h('b.num', L(`${Math.round(r.time)} 秒`, `${Math.round(r.time)}s`))), h('div', h('span', L('通缉', 'Wanted')), stars(r.stars0))),
          h('p.cj-line' + (m === MANIFESTS.plain ? '.plain' : ''), icon(m.ic), h('span', h('b', L(m.zh[0], m.en[0])), L(m.zh[1], m.en[1]))), ev ? h('p.cj-line.warn', icon(ev.ic), h('span', L(...ev.may))) : null, b,
          h('button.btn.cj-this', { type: 'button', 'data-focus': 'go' + i, 'data-card': i, 'data-coach': i ? null : 'go', onclick: () => { if (gone) return; audio.play('board'); ctx.game?.prefetch?.('heist', c.place); leave({ ...c, take: takes.has(c.id) }); } }, L('去这家', 'Hit this one'), icon('arrow')));
      };
      const el = list.map(card); show('cards', L(`第 ${n} 家去哪？`, `Where's stop ${n}?`), [h('div.cj-cards', el), h('div.cj-low', bag(), back(L('算了，回老街', 'Head home')))], () => el[0]?.querySelector('.cj-this') || box.querySelector('[data-focus=home]')); audio.play('open');
    }

    // ---------------------------------------------------------------- 收工
    function last(ok) {
      const n = run.chainN, got = tills(d, n, run.quit || run.empty ? d.street.snap?.total || 0 : null), prev = n - 1, [sum, roll] = purse(got, ok ? L(`一晚 ${n} 家，全进钱包了`, `${n} jobs in one night, all banked`) : L('今晚一共进了钱包', 'Banked tonight'));
      show(ok ? 'full' : 'over', ok ? L(`一晚连抢 ${n} 家！`, `${n} in one night!`) : L(`第 ${n} 家没成`, `Stop ${n} went wrong`), [road(got, 0, !ok), sum, ok ? stampMark(L('满载而归', 'CLEAN SWEEP'), '.in') : h('p.cj-say', L(prev === 1 ? '前面那家的钱早就进钱包了，一分没少。' : `前面 ${prev} 家的钱早就进钱包了，一分没少。`, prev === 1 ? 'The first job was already banked. You keep every cent.' : `The first ${prev} jobs were already banked. You keep every cent.`)), tempKit(d).length ? null : h('p.cj-say.dim', L('借来的道具还回去了。', 'The borrowed gear has gone back.')), h('div.cj-btns', back(L('回老街', 'Back to Old Street'), ''))], () => box.querySelector('[data-focus=home]')); roll(); audio.music('result', ok ? .7 : .35); if (ok) audio.play('achieve');
    }
    if (first === 'ask') ask(); else if (first === 'cards') where(); else last(first === 'full');
  });
}

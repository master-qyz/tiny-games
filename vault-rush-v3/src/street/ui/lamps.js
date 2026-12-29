// 灯会那一页，从布告栏翻开：十盏灯摆成三排，亮了的有颜色，没亮的只有轮廓。点一盏，旁边写着去哪家、要做到什么、为什么难。
// 要亮着那一派的招牌才能出发，差几格当场说；没成过的那盏条件放宽，也写明从几降到几。没有期限，哪盏先哪盏后都行，同一盏能反复去。
import { fill, h, money } from '../../core/util.js';
import { boxOf } from '../../core/screen.js';
import { canBuy } from '../../game/eco.js';
import { L, plural } from '../../i18n.js';
import { focus } from '../../core/focus.js';
import { SCHOOLS } from '../../data/kit.js';
import { LAMP } from '../../data/tune.js';
import { LAMPS, LAMP_TEN } from '../../data/lamps.js';
import { bankImage } from '../../ui/bankart.js';
import { icon } from '../../ui/icons.js';
import { pic } from '../../ui/kit/panel.js';
import { kick } from '../../ui/widgets.js';
import { hoods, lampCard, litCount, shownLamps } from '../lampbook.js';
import { lampSvg } from '../lampart.js';
import { hoodRow } from './hood.js';
import './lamps.css';

/** 滚到看得见 e 为止，只滚装着它的那一层，免得带着外层页面一起滚 */
function show(e) {
  let p = e.parentElement; while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement; if (!p) return;
  const a = boxOf(e), b = boxOf(p), down = a.top + a.height + 8 - (b.top + b.height), up = b.top + 8 - a.top; if (down > 0) p.scrollTop += Math.min(down, Math.max(0, -up)); else if (up > 0) p.scrollTop -= up;
}

/**
 * 翻开灯会。S 老街场景（state ui audio open depart folk）；at 停在哪一盏；papers 有往期头版时给一个打开它的函数。返回关掉这一页的函数
 */
export function openLamps(S, { at = null, papers = null } = {}) {
  const { state, ui, audio } = S, { d } = state, ids = shownLamps(d), n = litCount(d), all = n === LAMP_TEN.length, cards = ids.map((id) => lampCard(d, id)); let sel = ids.includes(at) ? at : cards.find((c) => c.state !== 'lit')?.id || ids[0], shut = null;
  const lamp = (c) => h('button.lp-lamp.s-' + c.state, { type: 'button', 'data-focus': 'lamp-' + c.id, 'aria-label': `${c.name}${L('，', ', ')}${c.state === 'lit' ? L('亮了', 'lit') : L('没亮', 'not lit')}`, onclick: () => { audio.play('tab'); pick(c.id); const b = card.querySelector('.lp-go'); show(b || card); /* 小手机上卡片在下半截，点了灯就把“去点灯”露出来 */ if (b && focus.host.input?.device !== 'touch') focus.set(b); /* 手柄、键盘按下这盏灯就停到“去点灯”上：自己往右走会先路过别的灯，卡片跟着换 */ }, onfocus: () => pick(c.id) }, art(c.id, c.state === 'lit'), h('span', c.name));
  const btns = ids.map((id, i) => lamp(cards[i])), wall = h('div.lp-wall', { style: { '--n': ids.length } }, btns), card = h('div.lp-card');
  /** 看这一盏：点它、方向键走到它都算 */
  function pick(id) { if (id === sel) return; sel = id; draw(); kick(card, 'in'); }
  function draw() {
    const c = cards[ids.indexOf(sel)], s = c.school && SCHOOLS[c.school]; btns.forEach((b, i) => { b.classList.toggle('sel', ids[i] === sel); b.setAttribute('aria-pressed', String(ids[i] === sel)); }); card.dataset.state = c.state; card.style.setProperty('--hue', s?.hue || '#c8452a');
    const go = c.state === 'go' && h('button.btn.gold.lp-go', { type: 'button', 'data-focus': 'lamp-go', onclick: () => { shut(); S.depart(c.card); } }, h('span', L('去点灯 · 立即出发', 'Go Light It · Leave Now')), icon('arrow'));
    const kit = c.state === 'sign' && h('button.btn.gold.lp-go', { type: 'button', 'data-focus': 'lamp-kit', onclick: () => { shut(); S.open('kit'); } }, h('span', L('去带道具', 'Pack Gadgets')), icon('arrow'));
    fill(card,
      h('div.lp-photo', { style: { backgroundImage: `url(${bankImage(c.place.id, c.state === 'shut', 440, 168)})` } }, art(c.id, c.state === 'lit'), h('h3', c.name), h('span', c.place.name)),
      c.state === 'lit' ? h('p.lp-done', icon('check'), L(`第 ${c.at} 单点亮的，挂在街上了`, `Lit on job ${c.at}. It hangs over the street now`))
        : [h('div.lp-want', h('small', L('要做到', 'What it takes')), h('b', c.want), c.eased && h('em', c.eased)),
          h('p.lp-why', icon('siren'), h('span', c.why)),
          s && h('p.lp-sign' + (c.lack ? '.no' : '.ok'), h('i', { style: { '--hue': s.hue } }, pic('sch_' + c.school)), h('span', h('b', c.lack ? c.say : L(`${s.name}的道具带够了`, `Enough ${s.name} gadgets packed`)), h('small', L(`同一派带满 ${c.need} 格才出发`, `Needs ${plural(c.need, 'slot')} of one school`)))),
          c.state === 'shut' && h('p.lp-sign.no', h('i.lock', icon('lock')), h('span', h('b', c.say)))],
      LAMPS[sel].extra && h('b.lp-extra', L('额外灯，不计入十盏', 'Extra lamp · outside the ten')),
      go || kit || null, !go && !kit ? null : h('p.lp-safe', c.dim >= LAMP.dims ? L('还得带货逃回老街。条件已放到最宽。', 'Escape with loot. This is the easiest level.') : L('还得带货逃回老街。没点亮照常结账，下次放宽。', 'Escape with loot. Miss the goal? Normal pay, easier next try.')));
  }
  const hood = hoods(d).includes('gold') ? hoodRow(S) : null; draw();
  const extra = ids.length - LAMP_TEN.length, more = extra ? L(`最后 ${extra} 盏是额外灯，不计入十盏。`, ` The last ${extra} ${extra === 1 ? 'is' : 'are'} extra and outside the ten.`) : '';
  const goal = all ? L('十盏都亮了，整条街都看得见。', 'All ten are lit. You can see them from anywhere on the street.') : L(`点齐十盏拿金色帽兜（${n}/${LAMP_TEN.length}）。每亮 ${LAMP.issue} 盏上头版。金点能出发。`, `Golden Hood · ${n}/${LAMP_TEN.length} lit. Front page every ${LAMP.issue} lamps. Gold dots mean ready.`);
  const body = h('div.lp', h('p.lp-top', goal + more), hood?.el, h('div.lp-two', wall, card));
  audio.play('paperflip');
  shut = ui.modal({ title: L('灯会', 'Lantern Festival'), cls: 'lamps', body, start: () => btns[ids.indexOf(sel)], buttons: [...(S.replay ? [fair(S)] : []), ...(all && d.seen['lamp:all'] && S.replay ? [{ text: L('再看一遍灯会', 'Watch It Again'), kind: 'ghost', act: () => S.replay('lanterns') }] : []), ...(papers ? [{ text: L('看往期头版', 'Back Issues'), kind: 'ghost', act: papers }] : []), { text: L('回街上', 'Back to the Street'), kind: 'ghost' }] });
  return shut;
}
/** 花钱请全街办一场庙会，放到你说散场。按钮上讲清扣款和散场 */
const fair = (S) => { const r = canBuy(S.state.d, 'fest'); return { text: h('span.lp-fair', h('b', L(`办一场庙会 · 立即扣 ${money(r.cost)}`, `Street Fair · Pay ${money(r.cost)} Now`)), h('small', L('街坊全来，能逛能拍照，随时散场', 'Everyone comes. Stroll, take photos, leave anytime.'))), kind: 'ghost', act: () => { if (S.mode !== 'free' || S.game?.switching) return; /* 这会儿演不了，就别收钱 */ if (!S.state.buy('fest').ok) { S.audio.play('deny'); S.ui.toast(L('钱不够，再搬两趟', 'Not enough cash. A couple more jobs'), 'bad'); return false; } S.audio.play('buy'); S.replay('festival'); } }; };
/** 一盏灯的小图 */
const art = (id, on) => { const i = h('i.lp-art' + (on ? '.on' : ''), { 'aria-hidden': 'true', style: { '--hue': LAMPS[id].school ? SCHOOLS[LAMPS[id].school].hue : '#e8603f' } }); i.innerHTML = lampSvg(id, on); return i; };
/** 直接停到某一盏上（页面测试、提示气泡用） */
export const lampButton = (id) => { const b = document.querySelector(`.modal.lamps [data-focus="lamp-${id}"]`); if (b) focus.set(b); return b; };

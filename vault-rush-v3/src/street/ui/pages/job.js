import { tabs } from '../../../game/progress.js';
// 行动：上面一排照片（六家银行，今晚有活的挂红牌，特殊地点是金边），中间一份案卷：照片、预计收益、安保几秒到、几颗星、往哪逃；
// 下面接今晚的货单、委托、突发、带的道具，最底下一整条红色“出发”。版式照第二版 hub/job.js。今晚哪几张卡由 game/night.js 抽好，这里只读。
import { clamp, easeOutCubic, fill, h, money } from '../../../core/util.js';
import { L, plural } from '../../../i18n.js';
import { banks, placeOf } from '../../../data/places.js';
import { BOUNTIES, EVENTS, MANIFESTS } from '../../../data/deals.js';
import { BIGJOBS } from '../../../data/bigjobs.js';
import { MINIS, ZERO_CARD } from '../../../data/finale.js';
import { ITEMS, SCHOOLS, TEXT } from '../../../data/kit.js';
import { ready } from '../../../data/ready.js';
import { PLAZA } from '../../../data/street.js';
import { FINALE } from '../../../data/tune/story.js';
import { sheet } from '../../../game/layout.js';
import { peekRooms } from '../../../game/deal.js';
import { ECO } from '../../../data/tune/eco.js';
import { par, photoPay } from '../../../game/eco.js';
import { advice, fix, kitName } from '../../../game/kit.js';
import { guess } from '../../../game/guess.js';
import { ensure, flips } from '../../../game/night.js';
import { sites } from '../../../game/progress.js';
import { createRun, previewHand } from '../../../game/run.js';
import { hackHint } from '../../../game/special.js';
import { jobPick, photos } from '../../../game/invite.js';
import { INVITES, clue, keep, rule } from '../../../data/invite.js';
import { tag, waiting } from '../invite.js';
import { chapterOf } from '../../../game/story.js';
import { CALM, windOf } from '../../../escape/wind.js';
import { icon } from '../../../ui/icons.js';
import { bankImage } from '../../../ui/bankart.js';
import { trophyPic } from '../../../ui/portraits.js';
import { bar, kick, stampMark, stars } from '../../../ui/widgets.js';

const say = (t) => (Array.isArray(t) ? L(...t) : t || ''), url = (...a) => ({ style: { backgroundImage: `url(${bankImage(...a)})` } }), NO = L(['一', '二', '三', '四', '五', '六'], ['1', '2', '3', '4', '5', '6']);
const SHORT = { mini1: L('拖车', 'Flatbed'), mini2: L('拍照', 'Photo'), mini3: L('演习', 'Drill'), corner: L('信用社', 'Corner'), savings: L('储蓄行', 'Savings'), jewel: L('珠宝行', 'Jewels'), central: L('商业行', 'Central'), museum: L('博物馆', 'Museum'), reserve: L('储备库', 'Reserve'), casino: L('乐宫', 'Casino'), mansion: L('豪宅', 'Mansion'), mint: L('印钞厂', 'Mint'), port: L('码头', 'Harbor'), zero: L('零号', 'Zero') };
const FEATURE = { camera: L('摄像头', 'Cameras'), laser: L('激光', 'Lasers'), patrol: L('巡逻保安', 'Patrols'), gate: L('深库闸门', 'Vault gate') }, WHO = { guard: L('有保安', 'Guard inside'), laser: L('有激光', 'Lasers') };
/** 照片上的店名。英文有几家特别长，手机上小一号，两行放得下 */
const title = (t) => h('h2' + (t.length >= 20 ? '.long' : ''), t);
const cell = (label, value, cls = '') => h('div.tc' + cls, h('span', label), value), secs = (t) => h('b.num', String(Math.round(t)), h('small', L('秒', 's'))), tidy = (n) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / p) * p; };
const black = (n) => h('i.redact', { style: { '--n': n } }); // 还没打听到的内容涂黑
const gold = (c) => c && c.kind !== 'bank';

/** 预计收益那一格。数字全读 game/guess.js（照现在的装备、技能、店、带的道具估）；上回看到的数比现在小，就从旧数滚上来，旁边盖一个“+$1,500” */
function takeCell(S, d, c, kit, big) {
  if (big === 'fakecat') return { el: h('div.tc.main', h('span', L('用绞盘拖走', 'Use the winch')), h('div.tix-n', h('b.num', L('金猫', 'Golden Cat'))), h('small.tix-g', L('金猫不卖，另搬货才有钱', 'Keep the cat. Sell other loot.'))) };
  if (c.kind === 'big') return { el: h('div.tc.main', h('span', L('报馆买断独家照', 'Exclusive photo rights')), h('div.tix-n', h('b.num', money(photoPay(placeOf(c.place).chapter),true))), h('small.tix-g', L('交回零件就付，货款另算', 'Bring the part. Loot pays extra'))) };
  const G = guess(d, c, kit), k = G.mid ? [G.lo / G.mid, G.hi / G.mid] : [1, 1], memo = (S.takeSeen ||= {}), from = Math.min(G.mid, memo[c.id] ?? G.was), up = tidy(G.mid - from), rise = up >= G.mid * .03, num = h('b.num'), plus = h('em.tix-up.num', { hidden: true }, `+${money(up)}`), gear = tidy(G.gear); memo[c.id] = G.mid;
  const put = (v) => { const t = `${money(tidy(v * k[0]))} – ${money(tidy(v * k[1])).slice(1)}`; if (num.textContent === t) return; num.textContent = t; num.classList.toggle('long', t.length > 12); }; let t = 0; put(rise ? from : G.mid);
  const el = h('div.tc.main', h('span', L('预计收益', 'Expected take')), h('div.tix-n', num, plus), gear > 0 ? h('small.tix-g', L(`装备让你多拿约 ${money(gear)}`, `Your gear adds about ${money(gear)}`)) : null);
  return { el, update: rise ? (dt) => { if (t > 1.5) return; const was = t; t += dt; put(from + (G.mid - from) * easeOutCubic(clamp((t - .45) / .9, 0, 1))); if (was < 1.3 && t >= 1.3) { plus.hidden = false; kick(plus, 'pop'); S.audio.play('stepdone', { vol: .6 }); } } : null };
}

export function jobPage(U, o = {}) {
  const { S, state } = U, d0 = state.d, cards = ensure(d0) || [], list = photos(d0,cards), takes = (S.takes ||= new Set());
  let sel = jobPick(d0,cards,list,S.pick,o.id), sync = () => {}, tick = null;
  if (!list[sel].at.includes(S.pick)) S.pick = list[sel].at[0] ?? S.pick ?? 0;
  const pick = (i) => { if (i < 0) return; if (sel === i) return reveal(i); sel = i; U.audio.play('tab'); if (list[i].at.length) S.pick = list[i].at[0]; U.body.scrollTop = 0; show(); };
  const stamps = list.map((x, i) => {
    const wins = d0.places[x.p.id]?.wins || 0, c = cards[x.at[0]], g = x.at.some((k) => gold(cards[k])), near = !x.ticket && !x.open && i === list.findIndex((y) => !y.open);
    const label = c ? c.kind === 'big' ? L('大活','The Big Job') : !x.extra && d0.stat.runs && !d0.places[x.p.id]?.runs ? L('新地点','New') : L('今晚','Tonight') : x.ticket && x.open ? tag(x.ticket) : '';
    const name = x.open || near ? SHORT[c?.script?.mini || x.p.id] || x.p.name : '？？？', hint = x.open || near ? x.p.name : x.ticket ? clue : L('未知目标','Unknown target');
    const props = { type:'button', 'data-focus':'bank-' + (c?.script?.mini || x.p.id), 'data-card':x.at[0] ?? null, 'aria-label':hint + (label ? ' · ' + label : ''), onclick:() => pick(i) };
    if (x.finale) return h('button.seg.gold',props,icon(c.kind === 'mini' ? 'z_paw' : 'gate_three'),name);
    return h('button.stamp' + (x.open ? '.open' : '') + (near ? '.near' : '') + (g ? '.gold' : '') + (c ? '.tonight' : '') + (x.ticket ? '.visit' : ''),props,
      h('span.st-print', h('span.stamp-img', url(x.p.id,!x.open,220,168)),x.open ? null : h('span.stamp-lock',icon('lock'))), h('span.pin'), wins ? h('span.stamp-ok',icon('check')) : null,
      label ? h('span.stamp-now',label) : null, h('span.stamp-name',name));
  });
  // 小活和零号金库还是各点各的，单独占一行，不挤掉照片。
  const count = list.filter((x) => !x.finale).length, strip = h('div.strip',{ 'data-hscroll':'',style:{ '--n':count } },stamps.slice(0,count)), finale = count < list.length ? h('div.strip.pair.acts',stamps.slice(count)) : null, detail = h('div.bank'), foot = h('div.go');
  // 横屏排得下就不用指路。小屏两头隔得太远，给没露出来的活留个入口。
  const jumps = [-1,1].map((sign) => h('button.job-jump',{ type:'button',hidden:true,onclick:() => pick(off(sign)) },sign < 0 ? L('‹ 今晚','‹ Tonight') : L('今晚 ›','Tonight ›'))), tip = h('span',L('挑一家，进去，搬空，跑路','Pick one. Get in, empty it, get out'));
  function off(sign) {
    const edge = strip.scrollLeft + (sign > 0 ? strip.clientWidth : 0), outside = (s) => sign > 0 ? s.offsetLeft + s.offsetWidth > edge : s.offsetLeft < edge;
    return list.findIndex((x,i) => i < count && x.at.length && outside(stamps[i]));
  }
  function arrows() { jumps[0].hidden = off(-1) < 0; jumps[1].hidden = off(1) < 0; tip.hidden = !jumps[0].hidden || !jumps[1].hidden; }
  strip.onscroll = arrows;
  // 挂到面板以后才能量。先保选中，再尽量带上今晚有活的几家；玩家自己滑过就别拉回去。
  let width = 0;
  function reveal(i) {
    width = strip.clientWidth; if (!width) return; arrows(); if (strip.scrollWidth <= width) return;
    const active = stamps.slice(0,count).filter((s) => s.classList.contains('tonight')), here = i < count ? stamps[i] : active[0]; if (!here) return;
    const pad = parseFloat(getComputedStyle(strip).paddingLeft), left = (s) => s.offsetLeft - pad, right = (s) => s.offsetLeft + s.offsetWidth + pad;
    let lo = left(here), hi = right(here);
    for (const s of active.sort((a,b) => Math.abs(a.offsetLeft - here.offsetLeft) - Math.abs(b.offsetLeft - here.offsetLeft))) {
      const a = Math.min(lo,left(s)), b = Math.max(hi,right(s)); if (b - a <= width) { lo = a; hi = b; }
    }
    strip.scrollLeft = (lo + hi - width) / 2; arrows();
  }
  strip.addEventListener('focusin',(e) => { const i = stamps.indexOf(e.target); if (i >= 0 && e.target.matches(':focus-visible')) reveal(i); });
  function show(quiet = false) {
    const x = list[sel]; tick = null; stamps.forEach((s,i) => { s.classList.toggle(list[i].finale ? 'on' : 'sel',i === sel); s.setAttribute('aria-pressed',String(i === sel)); });
    if (!quiet) reveal(sel);
    if (x.at.length) { const c = cards[S.pick]; S.game.prefetch('heist',c.place,c); [sync,tick] = openCard(U,x,cards,c,detail,foot,() => show(true)); }
    else if (x.ticket) sync = closed(d0,x,detail,foot,() => pick(list.findIndex((y) => y.at.length)));
    else sync = x.open ? idle(U,x,cards,detail,foot,() => pick(list.findIndex((y) => y.at.length))) : locked(U,x,list,detail,foot);
    if (!quiet) kick(detail,'swap'); sync?.();
  }
  show(true);
  return {
    title: L('行动', 'Jobs'), sub: h('span.job-tip',tip,jumps), body: [strip, finale, detail], foot, cls: '.p-job', size: () => { if (width !== strip.clientWidth) reveal(sel); }, sync: () => { if (!width) reveal(sel); sync?.(); }, update: (dt) => tick?.(dt), note: () => { const ch = chapterOf(state.d); return L(`第 ${ch.n} 章 · ${say(ch.name)}`, `Ch. ${ch.n} · ${say(ch.name)}`); },
    start: () => foot.querySelector('.btn'), get card() { const c = list[sel].at.length ? cards[S.pick] : null; return c && { ...c, take: takes.has(c.id) }; },
    keys: { Y: () => detail.querySelector('.memo.bounty')?.click() },
  };
}

/** 两份活摆在一起时，一句话说清差在哪 */
const hint = (q) => (q.shadow ? L('有件旧东西', 'Something old') : q.bounty ? L(`委托 +${money(q.pay)}`, `Bounty +${money(q.pay)}`) : EVENTS[q.hint] ? L(...EVENTS[q.hint].name) : q.kind === 'big' ? L('金猫的一件', 'A piece of the cat') : L('没什么特别的', 'Nothing special'));
// 照片旁夹一张平面图，只画墙、柜台和门洞，不泄露盖板下的货。
function blueprint(hand) {
  if (!hand?.layout) return null;
  const m = sheet(hand.layout), w = m.rows[0].length, height = m.rows.length;
  const el = h('canvas.job-map', { width: w * 10, height: height * 10, role: 'img', 'aria-label': L('今晚的银行平面图', 'Tonight’s floor plan') }), g = el.getContext('2d');
  g.scale(10, 10);
  m.rows.forEach((s, z) => [...s].forEach((c, x) => {
    if (c === ' ') return;
    g.fillStyle = '#%'.includes(c) ? '#fff2cb' : c === 'V' ? '#ff674d' : ',@'.includes(c) ? '#173f49' : '.'.includes(c) ? '#247780' : '#19525e';
    g.fillRect(x, z, 1, 1);
  }));
  g.fillStyle = '#ffc13b';
  for (const [k, x, z, q] of m.props) if (k === 'counter') g.fillRect(x + (q % 2 ? .2 : 0), z + (q % 2 ? 0 : .2), q % 2 ? .6 : 1, q % 2 ? 1 : .6);
  return el;
}

/** 今晚打得了的那份案卷 */
function openCard(U, x, cards, c, detail, foot, again) {
  const { S, state } = U, { d } = state, b = x.p, rec = d.places[b.id] || {}, take = S.takes.has(c.id), kit = fix(d, d.kit.sets[d.kit.cur]), g = gold(c); let run = null; try { run = createRun(d, c, { take }); } catch { /* 没有地图的小活 */ }
  const flat = c.kind === 'zero' || c.kind === 'mini', road = flat && !run?.map, wait = flat ? FINALE[c.script?.mini || 'act' + (run?.plan.act || c.script?.act)]?.quiet : run?.mods.heist.length && run.time; // 零号金库和小活不靠搬货挣钱；road = 只有上路那一段，银行里的东西一样不提
  const take2 = flat ? { el: h('div.tc.main', h('span', c.kind === 'mini' ? L('街坊们凑的', 'From the Neighbors') : L('今晚带走', 'Tonight\'s haul')), h('div.tix-n', h('b.num', c.kind === 'mini' ? money(FINALE.miniPay * (run?.par || 0),true) : L('一只猫', 'One cat')))), update: null } : takeCell(S, d, c, kit, run?.plan.big), m = MANIFESTS[c.manifest] || MANIFESTS.plain, ev = EVENTS[c.hint], job = BOUNTIES[c.bounty], big = BIGJOBS[c.script?.big] || (c.kind === 'big' && Object.values(BIGJOBS).find((j) => j.place === c.place)), open = flips(kit, d), wins = rec.wins || 0, mini = c.kind === 'mini' && MINIS[run?.plan.mini || c.script?.mini];
  if (!flat && run?.notes) {
    const v = money(run.notes), old = b.kind === 'bank' && run.ch > b.chapter && run.notes > ECO.notes[b.chapter-1];
    const label = run.notes === ECO.change ? L(`零钞捆 ${v}`,`Small bills ${v}`) : old ? L(`换了大面额 · ${v} 一捆`,`Bigger bills · ${v} a bundle`) : L(`${v} 一捆`,`${v} a bundle`);
    take2.el.firstChild.append(h('span.tix-face', label));
  }
  const goods = c.kind === 'bank' ? [m.ic, L('今晚的货', 'Tonight\'s goods'), L(m.zh[0], m.en[0]), L(m.zh[1], m.en[1])] : c.kind === 'big' ? ['tab_trophy', L('大活', 'The Big Job'), big ? say(big.name) : b.sub, L('金猫身上的一件，拿到它', 'A piece of the golden cat. Get it')] : c.kind === 'zero' || mini ? [mini ? { mini1: 'tab_van', mini2: 'z_photo' }[mini.id] || 'z_paw' : 'gate_three', mini ? L('先练手的小活', 'A warm-up job') : L('最后一票', 'The last job'), mini ? L(...mini.sub) : L(...ZERO_CARD.sub), !mini || mini.id === 'mini1' ? L(...ZERO_CARD.ban) : L('街坊凑了点辛苦钱', 'The neighbors chipped in to pay for it')] : special(d, c.place);
  const chips = [c.shadow && h('span.chip.new', icon('rl_any'), L('有件老街的旧东西', 'Something from our street')), ev && h('span.chip.warn', icon(ev.ic), L(...ev.may)), ...(road ? [] : b.features).map((f) => FEATURE[f] && h('span.chip.warn', icon('siren'), FEATURE[f]))].filter(Boolean);
  let rooms = [], look = ''; if (open) try { rooms = c.kind === 'bank' ? peekRooms(c.place, previewHand(d, c), open) : []; look = c.kind === 'special' ? hackHint(c) : ''; } catch { /* 这家没有房间 */ }
  const same = x.at.every((i) => ['kind', 'manifest', 'hint', 'bounty', 'shadow'].every((k) => (cards[i][k] ?? null) === (c[k] ?? null))); // 两份一模一样就不用挑
  const two = x.at.length > 1 && !same ? h('div.pair', { role: 'radiogroup', 'aria-label': L('今晚这家有两份活', 'Two jobs here tonight') }, x.at.map((i) => { const q = cards[i], w = MANIFESTS[q.manifest] || MANIFESTS.plain, on = q === c; return h('button.seg' + (on ? '.on' : '') + (gold(q) ? '.gold' : ''), { type: 'button', role: 'radio', 'aria-checked': String(on), 'data-focus': 'card' + i, 'data-card': i, onclick: () => { if (on) return; U.audio.play('click'); S.pick = i; again(); } }, icon(gold(q) ? 'tab_trophy' : w.ic), h('span', h('b', q.kind === 'big' ? L('大活', 'The Big Job') : L(w.zh[0], w.en[0])), h('small', hint(q)))); })) : null;
  fill(detail, two,
    h('div.file' + (g ? '.gold' : ''), { 'data-no': x.extra ? L('特别案卷', 'Special file') : L(`案卷 ${NO[b.rank]}`, `File ${NO[b.rank]}`) },
      h('div.photo', url(b.id, false, 1120, 240), blueprint(run?.hand), h('div.photo-t', title(mini ? L(...mini.name) : b.name), h('p', mini ? b.name : wins ? L(`得手 ${wins} 次，最佳 ${money(rec.best || 0)}`, `${plural(wins, 'clean job')}, best ${money(rec.best || 0)}`) : b.sub)), c.kind === 'big' ? stampMark(L('大活', 'The Big Job')) : wins ? null : stampMark(L('首次行动', 'FIRST TIME'))),
      h('div.tix', { 'data-keep': '' }, take2.el, cell(L('安保到达', 'Guards in'), wait ? secs(wait) : h('b', '—')), cell(L('通缉', 'Wanted'), stars(run?.stars0 ?? b.stars)), cell(L('撤离', 'Getaway'), h('b', mini && !road ? '—' : (run?.route || b.route).name)))),
    heat(d, c),
    h('div.notes', h('div.memo.intel' + (c.kind === 'bank' && c.manifest === 'plain' ? '.quiet' : ''), icon(goods[0]), h('div', h('span', goods[1]), h('b', goods[2], c.kind === 'bank' ? h('small', goods[3]) : null), c.kind === 'bank' ? null : h('p', goods[3])), chips.length ? h('div.chips', chips) : null),
      job ? h('button.memo.bounty' + (take ? '.on' : ''), { type: 'button', role: 'checkbox', 'aria-checked': String(take), 'data-focus': 'job' + S.pick, 'data-card': S.pick, onclick: () => { take ? S.takes.delete(c.id) : S.takes.add(c.id); U.audio.play(take ? 'click' : 'stepdone'); again(); } }, h('i.tick-box', take ? icon('check') : null), h('div', h('span', take ? L('委托：接下了', 'Bounty: taken') : L('委托：点一下接下', 'Bounty: tap to take it')), h('b', L(...job.name)), h('p', L(...job.rule)), h('strong.num', '+' + money(c.pay)))) : null),
    rooms.length || look ? h('div.inside', h('span.in-l', L('黑客看到', 'Hacker saw')), h('div.chips', look ? h('span.chip', icon('hacker'), look) : rooms.map((r) => h('span.chip', say(r.name), r.empty ? h('i', L('空的', 'Empty')) : r.icons.map((k) => icon(k)), r.who ? h('i', WHO[r.who]) : null)))) : null,
    bag(U, kit, { ...c, take }, road), prize(b, !!rec.jack));
  fill(foot, h('button.btn.go-btn' + (g ? '.gold' : ''), { type: 'button', 'data-focus': 'go', 'data-coach': 'go', onclick: () => S.depart(d.stat.runs ? c : null, { take }) }, h('span', L('出发', 'Go')), h('small', c.kind === 'bank' ? L(`${b.name} · ${m.zh[0]}`, `${b.name} · ${m.en[0]}`) : c.kind === 'special' || c.kind === 'zero' ? b.name : mini ? L(...mini.name) : goods[2]), icon('arrow'))); return [() => {}, take2.update];
}
/** 特殊地点那一条：去过几次、头一回得手送什么、这张卡会不会过期。[图标, 小字, 标题, 说明] */
function special(d, place) {
  const n = d.places[place]?.runs || d.special.done[place] || 0, kit = Object.keys(ITEMS).find((id) => ITEMS[id].from?.[0] === place && ready('kit', id)), deco = Object.values(PLAZA).find((p) => p.gift === place && ready('plaza', p.id)), all = [kit && TEXT[kit].name, deco?.name].filter(Boolean).join(L('、', ' + '));
  const label = L(`特殊地点 · 去过 ${n} 次`,`Special place · ${plural(n,'visit')}`), won = d.special.done[place];
  return [!won && kit || 'star',label,!won && all ? L(`得手就送：${all}`,`Pull it off and keep: ${all}`) : L('票不过期，想去再去','No rush. This ticket keeps.'),INVITES[place].play + L('',' ') + (won ? rule(d.special.open.length > 1) : keep)];
}
/** 休息时也能翻到这份案卷。没接到过邀请，只留一个剪影。 */
function closed(d,x,detail,foot,back) {
  const b = x.p, rec = d.places[b.id] || {}, n = rec.runs || d.special.done[b.id] || 0, a = INVITES[b.id], t = x.ticket;
  const photo = h('div.photo',url(b.id,!x.open,1120,240),h('div.photo-t',title(x.open ? b.name : L('神秘来客','A mystery guest'))),x.open ? stampMark(t.left ? L('歇业中','CLOSED') : L('已留票','Reserved')) : h('div.photo-lock',icon('lock')));
  fill(detail,h('div.file.visit-file',photo,x.open ? h('div.visit-stats',cell(L('去过','Visits'),h('b',L(`${n} 次`,String(n)))),cell(L('最佳一单','Best run'),h('b.num',money(rec.best || 0))),cell(L('镇店货','The Showpiece'),h('b',rec.jack ? L('已到手','Got it') : L('未到手','Not yet')))) : null),
    h('div.memo.visit-wait',icon(x.open ? 'moon' : 'rl_any'),h('div',h('b',x.open ? waiting(d,b.id,t) : clue),h('p',x.open ? a.wait : L('在银行里找到老物件，带回老街。','Find relics in banks and bring them back to Old Street.')))),
    x.open ? h('p.visit-play',a.play) : null,x.open ? prize(b,!!rec.jack) : null);
  fill(foot,h('button.btn.go-btn.no',{ type:'button','data-focus':'go',onclick:back },h('span',L('看今晚的活',"Tonight's jobs")),icon('arrow')));
  return null;
}
/** 风声：这家搬过几次、车多显眼，路上警察就多几成，钱也多几成 */
function heat(d, c) { const w = c.kind === 'chain' ? CALM : windOf(d, c.place); if (!w.lv) return null; return h('div.sec.heat', icon('siren'), h('div.sec-l', h('b', L('风声', 'Heat'), h('small', w.name)), h('span', w.tip)), h('div.heat-r', h('i.heat-lv', { role: 'img', 'aria-label': `${w.lv}/${w.max}` }, Array.from({ length: w.max }, (_, i) => h('i' + (i < w.lv ? '.on' : '')))), h('small.heat-why', w.why.map((x) => x.text).join(L('，', '. '))))); }
/** 今晚带的道具：一条，点了去道具页；缺什么在下面说 */
function bag(U, kit, card, road) {
  const { d } = U.state, loan = d.street.loan, open = tabs(d).includes('kit'), ids = [...kit.items,kit.seat], miss = road ? [] : advice(d,kit,card); if (!open && !loan) return null;
  return h('button.sec.bagline.sh-kit', { type:'button', 'data-focus':'kit', onclick:() => U.S.open(open ? 'kit' : 'street',{ id:loan && ITEMS[loan].from[0] }) }, h('div.sec-l',h('b',loan ? L('借的 · ','Borrowed · ') + TEXT[loan].name : L('带上的道具','Packed gadgets'),h('small',kitName(d))),miss.length ? miss.map((t) => h('span.miss',L(...t))) : h('span',open ? L('点这里换','Tap to change') : L('自动带上，先用一晚','Packed for you. Try it tonight.'))),h('span.bag-ics',ids.map((id) => h('i',icon(id)))),icon('arrow'));
}
const prize = (b, own) => (b.trophy ? h('div.memo.tro' + (own ? '.own' : ''), trophyPic(b.skin, true), h('div', h('span', own ? L('镇店货，已收进柜子', 'The Showpiece, in your cabinet') : L('镇店货', 'The Showpiece')), h('b', b.trophy.name)), h('em', own ? '' : L('还没拿到', 'Not yours yet'))) : null);

/** 开着门、今晚没活的那几家 */
function idle(U, x, cards, detail, foot, back) {
  const { d } = U.state, b = x.p, rec = d.places[b.id] || {};
  fill(detail, h('div.file', { 'data-no': L(`案卷 ${NO[b.rank]}`, `File ${NO[b.rank]}`) }, h('div.photo', url(b.id, false, 1120, 240), h('div.photo-t', title(b.name), h('p', L(`得手 ${rec.wins || 0} 次，最佳 ${money(rec.best || 0)}`, `${plural(rec.wins || 0, 'clean job')}, best ${money(rec.best || 0)}`)))), h('div.tix', h('div.tc.main', h('span', L('最佳一单', 'Best run')), h('b.num', money(rec.best || 0))), cell(L('安保到达', 'Guards in'), secs(b.time)), cell(L('通缉', 'Wanted'), stars(b.stars)), cell(L('撤离', 'Getaway'), h('b', b.route.name)))),
    h('div.memo.quiet', icon('moon'), h('div', h('span', L('今晚这家没活', 'Quiet here tonight')), h('b', L('打完一单，就会换新的', 'New jobs come after your next one')), h('p', L('先挑挂红牌的那家', 'Pick one with a red tag')))), prize(b, !!rec.jack));
  fill(foot, h('button.btn.go-btn.no', { type: 'button', 'data-focus': 'go', onclick: back }, h('span', L('看今晚的活', "Tonight's jobs")), h('small', cards.map((c) => placeOf(c.place).name).filter((n, i, a) => a.indexOf(n) === i).join(L('、', ', '))), icon('arrow'))); return () => {};
}
/** 还没开张的那几家：条件一条一条列出来 */
function locked(U, x, list, detail, foot) {
  const { d } = U.state, b = x.p, at = list.indexOf(x), prev = banks().find((q) => q.chapter === b.chapter - 1), reach = prev && list.find((q) => q.p === prev)?.open, ch = chapterOf(d), big = Object.values(BIGJOBS).find((j) => j.ch === b.chapter - 1), have = sites(d), pb = bar('.fat'), soon = b.chapter <= d.story.ch && !ready('place', b.id), mark = (ok, text, right) => h('li.req' + (ok ? '.ok' : ''), h('i.req-i', ok ? icon('check') : null), h('span', text), h('em.num', right));
  const reqs = soon ? [h('li.req', h('i.req-i'), h('span', L('图纸还没到手，过阵子开', 'No blueprints yet. It opens later')))] : reach ? [mark(ch.streetLeft <= 0, L('把老街修起来', 'Fix up the street'), [h('b', String(Math.min(have, ch.need))), ` / ${ch.need}`]), mark(ch.beatsLeft <= 0, L(`在「${prev.name}」把门道摸熟`, `Learn the ropes at ${prev.name}`), ch.beatsLeft > 0 ? L(`还差 ${ch.beatsLeft} 单`, `${plural(ch.beatsLeft, 'job')} left`) : L('办妥', 'Done')), mark(false, L(`做成大活「${big ? say(big.name) : ''}」`, `Pull off the big job: ${big ? say(big.name) : ''}`), L('未完成', 'To do'))] : [mark(false, L(`先攻下「${prev?.name || ''}」`, `Crack ${prev?.name || ''} first`), L('未完成', 'To do'))]; pb.set(reach && ch.need ? have / ch.need : 0);
  fill(detail, h('div.file.locked', { 'data-no': L(`案卷 ${NO[b.rank]}`, `File ${NO[b.rank]}`) }, h('div.photo', url(b.id, true, 1120, 240), h('i.beam'), h('i.beam.two'), h('div.photo-t', title(reach ? b.name : '？？？'), h('p', reach ? b.sub : L('线人还没松口', 'No word on this one yet'))), h('div.photo-lock', icon('lock')), stampMark(reach ? L('尚未立案', 'NOT YET') : L('绝密', 'SECRET'))),
    h('div.tix', h('div.tc.main', h('span', L('一单大约', 'About')), reach ? h('b.num', money(tidy(par(b, 1, b.chapter)))) : black(4)), cell(L('安保到达', 'Guards in'), reach ? secs(b.time) : black(3)), cell(L('通缉', 'Wanted'), reach ? stars(b.stars) : black(5)), cell(L('撤离', 'Getaway'), reach ? h('b', b.route.name) : black(4)))),
    h('ul.reqs', h('li.req-h', L('怎样才会开', 'How to open it'), h('span.need', reach && !soon ? say(ch.say) : '')), reqs, reach && !soon ? h('li.req-bar', pb) : null), reach && b.features.length ? h('div.inside', h('span.in-l', L('打听到', 'Word is')), h('div.chips', b.features.map((f) => FEATURE[f] && h('span.chip.warn', icon('siren'), FEATURE[f])))) : null, reach ? prize(b, false) : null);
  const street = reach && !soon && ch.streetLeft > 0; fill(foot, h('button.btn.gold.go-btn' + (street ? '' : '.no'), { type: 'button', 'data-focus': 'go', onclick: () => (street ? U.S.open('street') : U.S.open('job')) }, h('span', street ? L('去修老街', 'Fix the street') : L('还没开放', 'Not open yet')), h('small', street ? L(`再修 ${ch.streetLeft} 处`, `${ch.streetLeft} more to fix`) : say(ch.say)), icon(street ? 'arrow' : 'lock'))); return () => {};
}

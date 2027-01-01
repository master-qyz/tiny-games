import { mult } from '../../game/eco.js';
import { CASH, ECO } from '../../data/tune/eco.js';
import { TEXT } from '../../data/kit.js';
// 结算小票：一张热敏纸，逐行蹦数 → 掉的、扣的、加的 → 到手大数字、盖章 → 另外付出去的（第一晚点灯的钱）→ 经验条涨、升级 → 两条金色建议。
// 第二版 hub/result.js 搬来的，数从 settle 的摘要（snap）来。右边是老街上刚停好的车、人和一车货。全部动画由 update(dt) 推进，点任意处跳过。
// lines(snap) 是纯函数：把一单拆成要打的行，测试和页面用同一份。
import { clamp, easeOutCubic, fill, fmt, h, makeRng, mmss, money } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { boxOf } from '../../core/screen.js';
import { watchFit } from '../../core/ui.js';
import { L, plural } from '../../i18n.js';
import { placeOf } from '../../data/places.js';
import { PLAZA, SHOPS } from '../../data/street.js';
import { points } from '../../game/level.js';
import { LOOT } from '../../data/loot.js';
import { MINIS } from '../../data/finale.js';
import { bar as xpBar } from '../../game/level.js';
import { openStreetPause } from '../../ui/settings.js';
import { icon } from '../../ui/icons.js';
import { bar, kick, stampMark, stars } from '../../ui/widgets.js';
import { goal, next, pageOf, tips } from './model.js';
import { mountHaul } from './haul.js';
import './result.css';

const say = (t) => (Array.isArray(t) ? L(...t) : t || '');
export const ICON = { coin: 'toss', jewel: 'diamond', painting: 'fragile', pallet: 'push', trophy: 'tab_trophy', part: 'tab_trophy', token: 'toss', brick: 'cash', junk: 'cash', piano: 'move', nest1: 'gem', nest2: 'gem', nest3: 'gem', nest4: 'gem', nest5: 'gem' }, PIC = { star: 'star', apprais: 'apprais', grocer: 'cash', gallery: 'fragile', plaza: 'tab_street', gift: 'heart' };
const SIDE = '(min-aspect-ratio: 1/1) and (max-height: 480px)'; // 手机横屏：小票收到左边，总额与按钮并排放底栏，建议进滚动区（与 result.css 一致）
/** → [{ t 字, n 几件, v 钱, k 样子, ic 图标 }]，k：'' | 'star' 镇店货 | 'plus' | 'lost' | 'cut' | 'note'。加起来就是到手的数 */
export function lines(s) {
  if (!s) return []; const out = (s.lines || []).filter((r) => r.value > 0 || r.n > 0).map((r) => ({ t: say(r.name) || say(LOOT[r.type]?.name) || String(r.type), n: r.n || 0, v: Math.round(r.value || 0), k: r.type === 'trophy' ? 'star' : '', ic: r.type }));
  for (const b of (s.bonus || []).filter((x) => x.v && !x.over)) out.push({ t: say(b.label), n: 0, v: Math.round(b.v), k: b.v > 0 ? 'plus' : 'lost', ic: PIC[b.id] || 'plus' });
  // 插件只写了整车倍率时补上差额。分项各自取整差一元时，尾差归到加价那行。
  const diff = (s.gross ?? 0) - out.reduce((v,x) => v + x.v,0);
  if (s.gross && diff) {
    const b = out.find(x => x.k === 'plus') || out[0];
    if (b && Math.abs(diff) === 1) b.v += diff;
    else out.push({ t:L('整车加价','Load bonus'), n:0, v:diff, k:diff>0?'plus':'lost', ic:'plus' });
  }
  // 小计只展示，不再加一遍。先按票面扣掉货损和罚没，余下的才交给收货人。
  const retained = s.retained ?? s.net ?? s.gross ?? 0, seized = (s.gross || 0) - (s.lost || 0) - retained, pct = Math.round((s.mult ?? 1) * 100);
  if (s.gross > 0) out.push({ t:L('货值','Cargo value'), v:0, subtotal:s.gross, k:'gross', ic:'cash' });
  if (s.lost > 0) out.push({ t: L('路上掉的', 'Lost on the road'), n: 0, v: -Math.round(s.lost), k: 'lost', ic: 'route' });
  if (seized > 0) out.push({ t: s.quit ? L('半路收工，少拿一些', 'Called it early') : L(`被没收，保住 ${Math.round((s.kept ?? .6) * 100)}%`, `Seized. You keep ${Math.round((s.kept ?? .6) * 100)}%`), n:0, v:-seized, k:'lost', ic:'siren' });
  if (retained && s.mult != null) out.push({ t:L(`收货的抽走 ${100-pct}%`,`The fence keeps ${100-pct}%`), v:s.net - retained, k:'cut', ic:'cash', cut:pct });
  for (const b of (s.bonus || []).filter((x) => x.v && x.over && x.id !== 'photo')) out.push({ t: say(b.label), n: 0, v: Math.round(b.v), k: 'plus', ic: PIC[b.id] || 'plus' });
  if (s.nearCash > 0) out.push({ t: L(`擦车 ${s.near || 0} 次`, plural(s.near || 0, 'near miss', 'near misses')), n: 0, v: Math.round(s.nearCash), k: 'plus', ic: 'near' });
  if (s.stuntCash > 0) out.push({ t: L(`车技 ${s.stunts || 1} 次`, plural(s.stunts || 1, 'stunt')), n: 0, v: Math.round(s.stuntCash), k: 'plus', ic: 'star' }); // 飞跃、顶住警车这些和擦车分开写，不然看着像擦两下给了几千
  if (s.job?.id) out.push({ t: L(`委托：${say(s.job.text) || '街坊的'}`, `Bounty: ${say(s.job.text) || 'from a neighbor'}`), n: 0, v: s.job.ok ? Math.round(s.job.v || 0) : 0, k: s.job.ok ? 'plus' : 'note', ic: 'target' });
  if (s.roof) { const { saved, dropped } = s.roof; out.push({ t: L(`车顶保住 ${saved} 件，撒了 ${dropped} 件`, `Roof · ${saved} kept, ${dropped} dropped`), n: 0, v: 0, k: 'roof', ic: 'tab_van' }); }
  // 照片款紧贴总额，手机上滚到余额和经验条时也看得见。
  const photo = s.bonus?.find((x) => x.id === 'photo' && x.over && x.v); if (photo) out.push({ t: say(photo.label), n: 0, v: Math.round(photo.v), k: 'plus', ic: 'z_photo' }); return out;
}
// 只合并印在纸上的零头，原始明细仍留在存档里。货值小计前后分开，优先并进同类的加减项。
function printed(s) {
  const all = lines(s), split = all.findIndex(r => r.k === 'gross'), tiny = r => r.v && Math.abs(r.v) < ECO.minCash;
  // 老小票的到手和各项各自换算到元，可能差一两元。只在印的时候把取整尾差一起并掉。
  const tail = s.total - all.reduce((v,r) => v + r.v,0);
  if (tail && Math.abs(tail) <= all.length / 2) all.push({ t:L('取整','Rounding'), v:tail, k:tail>0?'plus':'lost', ic:'cash' });
  for (const rows of [all.slice(0,split+1),all.slice(split+1)]) {
    const bits = rows.filter(tiny); if (!bits.length) continue;
    const change = bits.reduce((a,r) => a + r.v,0), fits = r => r.v && !tiny(r) && Math.abs(r.v + change) >= ECO.minCash;
    const to = rows.find(r => fits(r) && r.v * change > 0) || rows.find(fits) || all.find(fits);
    if (!to) continue;
    for (const b of bits) all.splice(all.indexOf(b),1);
    if (change) { to.v += change; to.t += L('（含零头）',' (incl. change)'); }
  }
  return all;
}
/** 新买的东西管什么：多搬 | 少掉货 | 卖得贵。对不上号的不提名字，不乱归功 */
const DOES = { more: ['gear:backpack', 'gear:gloves', 'gear:cargo', 'gear:exo', 'gear:shoes', 'tal:power', 'tal:combo'], care: ['gear:armor', 'gear:tires', 'tal:drift'], pay: ['tal:apprais'] };
const thanks = (s, kind) => { const u = (s.used || []).filter((x) => DOES[kind].includes(x.key)).sort((a, b) => (b.to - b.from) - (a.to - a.from) || DOES[kind].indexOf(a.key) - DOES[kind].indexOf(b.key))[0]; return u ? { s: L(`多亏${u.name}：${u.text}`, `Thanks to the ${u.name}: ${u.text}`), ic: u.icon } : { s: '', ic: 'plus' }; };
/** 和上一单比：多搬几样、少掉多少、多赚多少，后面跟着真管这件事的新东西。没进步的不提，不拿退步说事。→ { b, s, ic } | null */
export function better(s) {
  if (!s?.prev || !s.ok || s.empty) return null; const n = (s.pieces | 0) - (s.prev.pieces | 0), v = Math.round((s.total || 0) - (s.prev.total || 0)), safe = Math.round((s.prev.lost || 0) - (s.lost || 0)), care = thanks(s, 'care');
  if (n > 0) { const w = thanks(s, 'more'); return { b: L(`比上一单多搬了 ${n} 样`, `${plural(n, 'more thing')} than last time`), s: w.s || (v >= ECO.minCash ? L(`多赚 ${money(v)}`, `${money(v)} more`) : ''), ic: w.ic }; }
  if (safe >= ECO.minCash && care.s) return { b: L(`路上少掉了 ${money(safe)}`, `${money(safe)} less lost on the road`), ...care }; if (v >= ECO.minCash) return { b: L(`比上一单多赚 ${money(v)}`, `${money(v)} more than last time`), ...thanks(s, 'pay') }; return null;
}
/** 抬头和一句话 */
const headline = (s) => (s.todo && !s.quit && !s.empty ? [s.busted ? L('栽了', 'Busted') : L(`还差 ${s.todo} 张`, `${s.todo} to Go`), L('拍到的都留着，下回只补剩下的', 'You keep the photos you got. Just get the rest')] : s.mini && s.ok ? [L(...MINIS[s.mini].name), L(...MINIS[s.mini].done)] : s.head ? [say(s.head), L('这一件，值得记一笔', 'One for the books')] : s.empty ? [L('空手而归', 'Empty-Handed'), L('至少人没事', 'At least nobody got hurt')] : s.quit ? [L('提前收工', 'Called It'), L('东西少拿一点，人回来了', 'Less loot, all paws home')] : !s.ok ? (s.busted ? [L('栽了', 'Busted'), L('在金库里被按住了', 'Pinned down in the vault')] : [L('翻车了', 'Wrecked'), L('没能甩掉警察', "Couldn't shake the cops")])
  : s.rich >= 1.6 ? [L('大丰收', 'Big Haul'), L('车都快装不下了', 'The van could barely take it')] : s.stars >= 4 ? [L('全城通缉', 'Most Wanted'), L('今晚的新闻有你一份', "You're on tonight's news")] : s.lost > s.gross * .4 ? [L('有惊无险', 'Close Call'), L('钱撒了一路', 'Left a trail of cash')] : [L('得手了', 'Clean Job'), L('安全回到老街', 'Safe back on the street')]);
const nb = (t) => h('span.nb', t);

/**
 * live = 回街时自动出的那张：一行行打，完了让玩家选去哪；否则是翻出来再看一遍（全打好，只有“关上”）
 * done(to) 离开：to = {} 回老街 | { page, item } 直接去那一行 | { again:true } 再来一单。paid() 念到“到手”那一下，顶栏现金跟着跳
 */
export function mountResult(S, { snap, live = true, done, paid = () => {} }) {
  const { audio } = S, d = S.state.d, s = snap, rng = makeRng(d.seed ^ s.no), p = placeOf(s.place), bad = !s.ok && !s.empty && !s.quit, first = live && !!S.home?.first, [title, sub] = headline(s), tweens = [], queue = [], bill = s.bill || [];
  let paused = null;
  function pause() { if (gone || paused) return; S.update = () => {}; audio.duck(true); paused = openStreetPause(S, () => { paused = null; delete S.update; audio.duck(false); }); }
  let wait = .35, tick = 0, over = false, gone = false, mute = false, raining = 0, grow = null, side = null, off = null;
  const list = h('div.r-lines'), totalN = h('b.num', '$0'), total = h('div.r-total', { hidden: true }, h('span', bad || s.quit ? L('保住', 'Kept') : L('到手', 'Take-home')), totalN), more = h('div.r-more'), foot = h('div.r-foot', { hidden: true }), adv = h('div.r-adv'), body = h('div.r-body', list, total, more), seal = h('div.r-seal'), skipB = h('button.r-skip', { type: 'button', tabindex: -1 }, L('跳过', 'Skip'), icon('arrow'));
  const paper = h('div.r-paper', h('div.r-head' + (s.part ? '.part' : ''), h('div.r-kick', h('span', bad ? L('涉案财物清单', 'Evidence list') : L('赃款清点单', 'The count')), h('i.num', `No.${String(s.no || d.stat.runs).padStart(4, '0')}`)), h('h1', title), seal, h('p', h('b', p?.name || ''), h('span', sub)), s.empty ? null : h('div.r-stars', stars(s.stars), h('span.num', mmss(s.secs || 0)))), body, h('div.r-tail', h('i.r-code'), h('span', bad ? L('签字后移交证物室', 'Sign and hand over to evidence') : L('钱货两清　概不退换', 'All sales final. No refunds'))));
  const el = h('div.result' + (bad ? '.bad' : ''), { 'aria-label': L('结算小票', 'Receipt'), onclick: (e) => { if (!e.target.closest('.r-foot, .r-adv, .r-pause')) skip(); } }, h('div.r-panel', paper, h('div.r-wait', skipB), foot)); if (live) el.append(h('button.tb-gear.r-pause', { type: 'button', 'aria-label': L('暂停', 'Pause'), onclick: pause }, icon('pause'))); S.el.append(el); watchFit(body); place();

  function place() { const now = matchMedia(SIDE).matches; if (now === side) return; side = now; el.classList.toggle('side', side); if (side) { paper.after(total); more.after(adv); } else { more.before(total); foot.prepend(adv); } }
  // 刚添一行就读纸高会强制整页排版。等这一帧排好再卷纸，跳过时只卷最后一次。
  const bottom = () => { body.scrollTop = body.scrollHeight; };
  const settle = () => {
    if (side) return;
    body.scrollTop = live ? body.scrollHeight : 0;
    const firstRow = live && list.querySelector('.r-roof,.r-work');
    if (live && list.querySelector('.r-cut')) body.scrollTop = 0;
    else if (firstRow) body.scrollTop = Math.min(body.scrollTop, body.scrollTop + boxOf(firstRow).top - boxOf(body).top - 10);
  };
  const roll = globalThis.ResizeObserver && new ResizeObserver(() => { roll.disconnect(); if (over) settle(); else bottom(); });
  const scroll = () => { if (!mute) { if (roll) roll.observe(body); else bottom(); } };
  const sfx = (n, vol = 1) => { if (!mute) audio.play(n, { vol }); }, at = (delay, fn) => queue.push({ delay, fn }), tween = (node, from, to, dur, end) => tweens.push({ node, from, to, dur, t: 0, end });
  const put = (v) => (v < 0 ? '−' : '') + money(Math.abs(v), true), rain = (n) => { if (!mute && S.fx) { const v = S.town.van.root.position; S.fx.emit('cash', { x: v.x + (rng() - .5) * 2.6, y: 4.6, z: v.z + (rng() - .5) * 2.6 }, n, { speed: 1, up: .2, size: .5 }); } };
  function row(r, top) { if (r.k === 'roof') { list.append(h('div.r-note.r-roof', icon(r.ic), h('b', r.t))); scroll(); return; } const v = h('b.num', r.k === 'note' ? L('没成', 'Missed') : '$0'), em = r.k === 'star' ? h('em', s.firstJack ? L('首次到手，收进柜子', 'First time! Goes in the cabinet') : L('镇店货', 'The Showpiece')) : top ? h('em', L('最值钱', 'Top item')) : null; list.append(h('div.r-line' + ({ gross: '.gross', star: '.star', plus: '.plus', lost: '.minus', note: '.miss' }[r.k] || (top ? '.best' : '')), icon(ICON[r.ic] || r.ic), h('span.r-name', h('span', r.t), em), h('i.num', r.n > 0 ? `×${fmt(r.n)}` : ''), v)); const amount = r.subtotal ?? r.v; if (amount) { v.title = put(amount); tween(v, 0, amount, .36); }
    if (r.cut != null && live) {
      const up = s.returned === 'noodle' && !d.seen.buyer;
      if (up || !d.seen.fence) {
        const start = Math.round(mult('corner',1,1,ECO.start[0]) * 100), text = up ? L(`王婶给介绍了个厚道的买家。到手从 ${start}% 涨到 ${r.cut}%。`,`Auntie Wang found a fair buyer. Your cut went from ${start}% to ${r.cut}%.`) : L(`车上算的是货值。收货的抽完，你到手 ${r.cut}%，奖金全归你。`,`The van shows cargo value. You get ${r.cut}% of what makes it home, plus every dollar of bonuses.`);
        list.append(h('div.r-cut', text)); d.seen.fence = s.no || 1; if (up) d.seen.buyer = s.no || 1; S.state.touch();
      }
    }
    if (r.v > 0) rain(r.k === 'star' ? 6 : 2); if (r.k === 'star') sfx('achieve', .5); if (r.k === 'plus') sfx('stepdone', .6); if (r.k === 'lost') sfx('gold', .6); scroll(); }
  const stamp = () => { if (seal.firstChild) return; seal.append(stampMark(s.empty ? L('空车', 'EMPTY') : s.ok && !s.todo && s.total > 0 ? L('已入账', 'PAID') : s.quit || s.ok ? L('收工', 'DONE') : L('罚没', 'SEIZED'), '.in')); if (!mute) paper.classList.add('thud'); };
  /** 经验条涨，满了就升级 */
  function xp() {
    const q = s.xp; if (!q || !q.n) return; const b = bar('.xp'), lv = h('b.num', q.bar0.lv), t = h('span.num'), badge = h('div.tb-badge', h('span', h('small', 'Lv'), lv)), up = h('span.r-up', { hidden: true }); more.append(h('div.r-xp', badge, h('div', h('div.r-xpt', h('span', L('经验', 'XP')), up, t), b))); scroll(); b.firstChild.style.transition = 'none';
    let x = q.from, was = q.bar0.lv; const speed = q.n / clamp(.6 + q.ups * .4, .6, 2.2), paint = () => { const n = xpBar(x); b.set(n.k); badge.style.setProperty('--p', n.k); lv.textContent = n.lv; if (live) S.hud.holdLevel?.(x >= q.to ? null : { ...n, points: Math.max(0, points(d) - (xpBar(q.to).lv - n.lv) * 2) }); t.textContent = `+${fmt(Math.round(x - q.from))}`; if (n.lv > was) { was = n.lv; kick(badge, 'paid'); sfx('levelup'); up.hidden = false; up.textContent = L(`升级！技能点 +${(n.lv - q.bar0.lv) * 2}`, `Level up! +${(n.lv - q.bar0.lv) * 2} skill points`); } }; paint();
    grow = (dt) => { x = Math.min(q.to, x + speed * dt); if (x >= q.to - .01) { x = q.to; grow = null; } paint(); };
  }
  /** 付出去的：点亮面馆这种，不从“到手”里扣，单列一段写清楚还剩多少 */
  function paidOut() { if (!bill.length) return; more.append(h('div.r-bill', bill.map((b) => h('div.r-line.bill', icon('tab_street'), h('span.r-name', h('span', say(b.label))), h('i'), h('b.num', put(b.v)))), h('div.r-line.left', icon('cash'), h('span.r-name', h('span', d.street.owe > 0 ? L('还欠王婶', 'Still owed to Auntie Wang') : first && S.lit ? L('点灯后还剩', 'Left after lighting up') : L('手头现金', 'Cash on hand'))), h('i'), h('b.num', money(d.street.owe > 0 ? d.street.owe : s.cash.after,true))))); sfx('cash', .5); scroll(); }
  /** 小票会盖住顶栏的钱（iPad 横屏）：手头一共多少，小票上也写一行 */
  const have = () => { if (live && s.cash && !bill.length) { more.append(h('div.r-bill', h('div.r-line.left', icon('cash'), h('span.r-name', h('span', L('手头现金', 'Cash on hand'))), h('i'), h('b.num', money(s.cash.after,true))))); scroll(); } };
  const haul = live ? mountHaul(S, s) : null; let rows = 0;
  const paperRows = printed(s), gift = paperRows.find(r => r.ic === PIC.gift), R = paperRows.filter(r => r !== gift), top = R.filter((r) => !r.k).length > 2 ? R.filter((r) => !r.k).reduce((a, r) => (r.v > a.v ? r : a)) : null;
  if (!R.length && !s.mini) at(.2, () => row(s.fake ? { t: L('金猫留给老街，不卖', 'Golden Cat · Not for sale'), n: 0, v: 0, k: '', ic: 'tab_trophy' } : { t: L('车厢里什么都没有', 'Nothing in the van'), n: 0, v: 0, k: '', ic: 'close' })); for (const r of R) at(r.k ? .26 : .16, () => { row(r, r === top); haul?.set(++rows / R.length); }); if (gift) at(.4, () => row(gift));
  const work = { wok:L('打回','launched'), tray:L('卸下','unloaded'), hammer:L('砸出并装车','smashed and loaded') };
  for (const [id,u] of Object.entries(s.kitUse || {})) if (u.n && work[id]) at(.2, () => { list.append(h('div.r-note.nup.r-work',icon(id),h('div',h('b',L(`${TEXT[id].name}今晚${work[id]} ${u.n} 件`,`${TEXT[id].name} ${work[id]} ${u.n}`)),h('span',L(`已计入 ${money(u.value)}`,`${money(u.value)} included`))))); scroll(); });
  at(.4, () => { total.hidden = false; total.classList.add('in'); scroll(); const big = clamp(Math.log10(s.total / CASH + 10) * .2, .5, 1.5); raining = s.total > 0 ? big : 0; paid(); tween(totalN, 0, s.total || 0, big, () => { raining = 0; total.classList.add('slam'); stamp(); if (s.total > 0) sfx(s.rich >= 1.6 ? 'bigwin' : 'total'); haul?.cheer?.(); have(); }); });
  const up = better(s); if (up) at(1.4, () => { more.append(h('div.r-note.nup', icon(up.ic || 'plus'), h('div', h('b', up.b), up.s ? h('span', up.s) : null))); sfx('stepdone', .8); scroll(); }); if (s.folk) at(up ? .7 : 1.4, () => { const [k, id] = s.folk.split(':'), n = (k === 'shop' ? SHOPS : PLAZA)[id]?.name; if (!n) return; more.append(h('div.r-note.nfolk', icon('tab_street'), h('div', h('b', L(`街坊们凑钱动工了：${n}`, `The neighbors chipped in for ${n}`)), h('span', L('不用你掏钱，下一单回来揭幕', 'On them. It opens after your next job'))))); sfx('unlock', .6); scroll(); });
  if (s.best && s.ok) at(up || s.folk ? .7 : 1.4, () => { more.append(h('div.r-note.nach', icon('medal'), h('div', h('b', L('这儿最好的一单', 'Best run here')), h('span', p.name)))); sfx('unlock', .6); scroll(); }); if (bill.length) at(1.3, paidOut); at(bill.length || s.best || up || s.folk ? .6 : 1.4, xp); if (s.empty) at(.5, () => { more.append(h('div.r-note.nsec', icon('tab_van'), h('div', h('b', L('空车不算一次得手', "An empty van doesn't count")), h('span', L('今晚的牌还给你留着，往车尾的黄圈里搬点东西再走', 'Same cards tonight. Load something at the yellow ring first'))))); scroll(); }); at(.35, end);

  /** 念完了：两条金色建议、下一步、按钮 */
  function end() {
    roll?.disconnect(); over = true; skipB.parentElement.hidden = true; const g = live ? goal(d) : null, hot = live ? tips(d) : []; if (live) S.hud.holdLevel?.(null);
    const cards = hot.map(({ key, kind }) => { const x = next(d, key), shop = /^(shop|plaza):/.test(key); return kind === 'near' ? tip(x.icon, L('就差一点', 'Almost'), [L('再赚 ', ''), nb(money(x.price - d.cash)), shop ? L(` 就能修${x.name}`, ` more to fix ${x.name}`) : L(` 就能买${x.name}`, ` more for ${x.name}`)], key, '') : tip(x.icon, x.unit === 'pt' ? L('有技能点', 'Skill point') : shop ? L(`修得起了 · ${money(x.price)}`, `You can fix it now · ${money(x.price)}`) : L(`买得起 · ${money(x.price)}`, `You can afford it · ${money(x.price)}`), [h('b', x.name), x.gain ? h('span', x.gain) : null], key); });
    const w = g && h('button.r-goal', { type: 'button', 'data-focus': 'goal', onclick: () => leave({ page: g.go?.page, item: g.go?.key?.split(':').at(-1) }) }, first && S.lit && hot.length ? h('span', L('选这里或上方建议，跳过演出直接升级', 'Choose this or a tip to skip straight to upgrades')) : h('span', L('下一步：', 'Next: '), g.text), g.unit === 'cash' ? h('i.num', `${money(g.have)} / ${money(g.need)}`) : g.need > 1 ? h('i.num', `${g.have} / ${g.need}`) : icon('arrow'), g.need <= 1 ? null : (() => { const b = bar('.fat'); b.set(0); setTimeout(() => b.set(g.need ? g.have / g.need : 0), 60); return b; })());
    fill(adv, h('div.r-tips', cards), w); foot.append(h('div.r-btns', live ? [first || s.quit ? null : h('button.btn.ghost', { type: 'button', 'data-focus': 'again', onclick: () => leave({ again: true }) }, L('再干一单', 'Another job')), h('button.btn', { type: 'button', 'data-focus': 'back', 'data-coach': 'back', onclick: () => leave({}) }, first && S.lit ? L('回老街点灯', 'Light up Old Street') : L('回老街', 'Back to Old Street'))] : h('button.btn', { type: 'button', 'data-focus': 'back', onclick: () => leave({}) }, L('关上', 'Close')))); foot.hidden = false; foot.classList.add('in'); // 按钮出来后纸面会变短。刚结账时留在余额和升级那一行，翻旧小票才从头看。
    if (roll && live && !mute && S.engine.mobile) roll.observe(body); else settle();
    S.focusTo(el.querySelector('[data-focus=back]'));
  }
  const tip = (ic, k, text, to, cls = '.hot') => h('button.r-tip' + cls, { type: 'button', 'data-focus': 'tip-' + to, 'data-tip': to, onclick: () => { const q = pageOf(to); leave({ page: q.page, item: q.item }); } }, icon(ic), h('span', h('small', k), text), icon('arrow'));
  const leave = (to) => { if (gone) return; gone = true; audio.play('click'); done(to); };
  function flush() { for (const w of tweens.splice(0)) { w.node.textContent = put(w.to); w.end?.(); } grow?.(1e3); raining = 0; haul?.update(9); }
  function skip() { if (over) return; mute = true; let n = 0; while (queue.length && n++ < 60) { flush(); queue.shift().fn(); } flush(); mute = false; sfx('total', .8); }
  if (!live || S.runner?.still) skip();
  off = focus.scope(el, { start: () => el.querySelector('[data-focus=back]') || skipB, keys: live ? { MENU: pause, ESC: pause } : null, back: () => (over ? leave({}) : skip()) });
  return {
    el, lines: R, get over() { return over; }, skip, leave, size: place,
    freeRect(W, H) { place(); const o = boxOf(S.el), b = boxOf(el.querySelector('.r-panel')), x = b.right - o.left; return b.width < W * .9 ? { x, y: 0, w: Math.max(80, W - x), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, b.top - o.top) }; },
    update(dt) {
      haul?.update(dt);
      let busy = false; for (const w of [...tweens]) { w.t += dt; const k = clamp(w.t / w.dur, 0, 1); const v = w.from + (w.to - w.from) * easeOutCubic(k), text = put(k < 1 && Math.abs(v) < ECO.minCash ? 0 : v); if (w.text !== text) w.node.textContent = w.text = text; busy = true; if (k >= 1) { tweens.splice(tweens.indexOf(w), 1); w.end?.(); } }
      tick -= dt; if (busy && tick <= 0) { tick = .055; audio.play('count', { vol: .4, rate: .95 + rng() * .15 }); } if (raining && rng() < dt * 14 * raining) rain(1); grow?.(dt); if (!queue.length) return; wait -= dt; if (wait <= 0) { queue.shift().fn(); wait = queue[0]?.delay ?? 0; }
    },
    dispose() { roll?.disconnect(); paused?.(); off?.(); haul?.dispose(); el.remove(); },
  };
}

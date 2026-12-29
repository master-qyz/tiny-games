// 战书那两页。openWar：接一封（输 25 个字、看红纸、挑口袋、出发）和写一封（最近五单挑一单、抄短码）。openWarCard：打完摊开两张红纸，一行一行比。
// 布告栏上现在有三样东西能看，openBoard 先问看哪张。短码怎么排、怎么认都在 game/war.js，这里只管给人看。复制不了就把码写大，照着抄也行。
import { fill, h, mmss, money } from '../../core/util.js';
import { L, plural } from '../../i18n.js';
import { key } from '../../core/keys.js';
import { focus } from '../../core/focus.js';
import { BOUNTIES, EVENTS, MANIFESTS } from '../../data/deals.js';
import { CREW, TEXT } from '../../data/kit.js';
import { placeOf } from '../../data/places.js';
import { fix } from '../../game/kit.js';
import { CODE, cashOf, judge, mineOf, readWar, takeWar, warRun } from '../../game/war.js';
import { bankImage } from '../../ui/bankart.js';
import { icon } from '../../ui/icons.js';
import { pic } from '../../ui/kit/panel.js';
import { codeInput } from '../../ui/nameInput.js';
import { shopPic } from '../../ui/portraits.js';
import { kick, stampMark } from '../../ui/widgets.js';
import './war.css';

const five = (s) => s.match(/.{1,5}/g) || [];
const spent = (t) => { const m = Math.floor(t / 60), s = t % 60; return m && s ? L(`${m} 分 ${s} 秒`, mmss(t)) : m ? L(`${m} 分钟`, mmss(t)) : L(`${s} 秒`, mmss(t)); };
/** 被抓几次。码里最多记到 3，穿了防刺背心的能被抓更多次，所以到顶了就说“以上” */
const times = (n) => (n >= CODE.grabs ? L(`${n} 次以上`, `${n}+ times`) : L(`${n} 次`, plural(n, 'time')));
const goods = (w) => { const m = MANIFESTS[w.manifest]; return L(m.zh[0], m.en[0]); };
/** 发给朋友的那句话 */
export const letter = (w, s = w.score, code = w.code) => { const m = money(cashOf(w, s)), p = placeOf(w.place).name; return L(`我在${p}一单搬了 ${m}，用时 ${spent(s.secs)}。你来：${code}`, `I cleared ${m} at ${p} in ${mmss(s.secs)}. Your turn: ${code}`); };

const SAME = L('同一副牌，保安会随机应变。', 'Same deal. The guards improvise.');

// ---------- 红纸 ----------
/** 带了什么：道具、伙计、副驾驶一排小图 */
const bag = (k) => h('span.wr-bag', [...k.items, ...k.crew, k.seat].map((id) => h('i' + (id in CREW ? '.crew' : ''), { title: TEXT[id].name, role: 'img', 'aria-label': TEXT[id].name }, pic(id))));
const row = (ic, a, b) => h('li', icon(ic), h('span', h('b', a), b && h('small', b)));
/** 一封战书的样子：哪一家、什么货、什么条件、搬了多少。who 是谁的成绩 */
function sheet(w, who) {
  const p = placeOf(w.place), m = MANIFESTS[w.manifest], ev = EVENTS[w.ev], job = BOUNTIES[w.job], s = w.score;
  return h('article.wr-sheet', h('header', { style: { backgroundImage: `url(${bankImage(w.place, false, 520, 176)})` } }, h('b.wr-seal', L('战书', 'DARE')), h('h3', p.name)),
    h('div.wr-score', h('small', who), h('b.num', money(cashOf(w))), h('span', h('i', icon('clock'), spent(s.secs)), h('i', icon('siren'), s.grabs ? L(`被抓住 ${times(s.grabs)}`, `Grabbed ${times(s.grabs)}`) : L('没被抓住过', 'Never grabbed')))),
    h('ul.wr-cond', row(m.ic, goods(w), L(m.zh[1], m.en[1])), ev && row(ev.ic, L(...ev.name), L(...ev.may)), w.locks && row('rm_key', L('有门上了锁', 'Some doors are locked'), L('先找钥匙，或者带钻头', 'Find the key or bring a drill')), job && row(job.ic, L(...job.name), s.job ? L('这条做到了，你也试试', 'They pulled it off. Can you?') : L('这条没做到', "They didn't manage it"))));
}

// ---------- 剪贴板 ----------
/** 复制一段话。浏览器不让就返回 false */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 不许直接写，换老办法 */ }
  const was = document.activeElement, t = h('textarea.wr-off', { value: text, readOnly: true, tabIndex: -1 }); document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 也不行 */ } t.remove(); was?.focus?.({ preventScroll: true }); return ok;
}
/** 码写得大大的，五个一组；下面一个复制按钮。复制不了就请人照着抄 */
function slip(S, text, code, label) {
  const say = h('p.wr-said', { role: 'status' }), big = h('div.wr-code', { 'aria-label': code }, five(code.replaceAll('-', '')).map((x) => h('b', x)));
  const btn = h('button.btn.gold.wr-copy', { type: 'button', 'data-focus': 'war-copy', onclick: async () => { const ok = await copy(text); S.audio.play(ok ? 'stepdone' : 'deny'); say.className = 'wr-said ' + (ok ? 'ok' : 'no'); say.textContent = ok ? L('复制好了，发给朋友吧。', 'Copied. Send it to a friend.') : L('这里不让复制。照着上面 25 个字抄也行。', "Copying isn't allowed here. Write down the 25 characters above."); if (!ok) kick(big, 'look'); } }, icon('ledger'), h('span', label));
  return h('div.wr-slip', big, btn, say);
}

/** “把我的成绩写回去”：按一下换成回信那张码。打完当场能写；先回了街、关过网页，在接过的那封上还能写。m 是我的成绩，没得手的没有回信 → [按钮, 放码的地方] */
function answer(S, w, m) {
  const back = h('div.wr-back'), btn = m?.code && readWar(m.code).ok && h('button.btn.ghost.wr-reply', { type: 'button', 'data-focus': 'war-reply', onclick: () => { S.audio.play('paperflip'); btn.remove(); fill(back, slip(S, letter(w, m, m.code), m.code, L('复制回信', 'Copy the Reply'))); focus.set(back.querySelector('.wr-copy')); } }, L('把我的成绩写回去', 'Dare Them Back')); return [btn || null, back];
}

// ---------- 接一封 ----------
const WRONG = {
  len: (r) => (r.n > CODE.len ? L(`多了 ${r.n - CODE.len} 个字`, `${r.n - CODE.len} too many`) : L(`还差 ${CODE.len - r.n} 个字`, `${CODE.len - r.n} to go`)), char: (r) => L(`有个字不认识：${r.bad}`, `“${r.bad}” is never used in these codes`), sum: () => L('抄错了一个字？再对一遍', 'Check that again. One letter looks off'),
  new: () => L('这封是新版写的，更新游戏再来接', 'Written in a newer version. Update the game first'), soon: () => L('那家银行还没开门，过阵子再来接', "That bank isn't open yet. Save this one for later"),
};
/** 接过的那几封现在怎样 */
const state = (mine, w) => { const k = mine ? judge(mine, w.score).win : null; return k === null ? ['', L('还没打完', 'Not finished')] : k > 0 ? ['.win', L('赢了', 'Won')] : k < 0 ? ['.lose', L('输了', 'Lost')] : ['.even', L('平手', 'Tied')]; };
const strip = (w, small, tag, at) => h('button.wr-item', { type: 'button', ...at }, h('i', { style: { backgroundImage: `url(${bankImage(w.place, false, 120, 90)})` } }), h('span', h('b', placeOf(w.place).name), h('small', small)), tag);
function takeSide(S, o, go) {
  const { state: st, audio } = S, { d } = st, cells = h('div.wr-cells', { 'aria-hidden': 'true' }), say = h('p.wr-said', { role: 'status' }), paper = h('div.wr-paper'), act = h('div.wr-act'); let got = null, own = false, hold = null;
  const toGo = () => { const b = act.querySelector('.wr-go'); if (b) focus.set(b); return !!b; };
  const box = codeInput({ len: CODE.len, alphabet: CODE.abc, onchange: (v) => show(v), ondone: toGo }), inp = box.input; inp.placeholder = L('25 个字，不分大小写', '25 characters, any case'); inp.setAttribute('aria-label', L('朋友发来的 25 个字', "Your friend's code"));
  /** 塞进去一段字：整句话里挑出码，O 算 0，I、L 算 1。认不出的（多了、有怪字）照样填能填的，提示留到下一次改动 */
  const feed = (t) => { let r = readWar(t); if (r.n > CODE.len) { const cut = readWar(r.got.slice(0, CODE.len)); if (cut.ok) r = cut; /* 填满以后手滑多按了一下 */ } hold = !r.ok && (r.err === 'char' || r.n > CODE.len) ? r : null; box.value = r.got; return r; };
  box.addEventListener('input', (e) => { if (e.target !== inp) return; e.stopPropagation(); if (e.isComposing) return; /* 拼音还没选好，不插手 */ const end = inp.selectionStart === inp.value.length, at = readWar(inp.value.slice(0, inp.selectionStart)).got.length; feed(inp.value); if (!end) inp.setSelectionRange(at, at); }, true);
  box.addEventListener('compositionend', () => feed(inp.value));
  const paste = h('button.btn.ghost.wr-paste', { type: 'button', 'data-focus': 'war-paste', onclick: async () => {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch { /* 没给权限 */ } if (!t.trim()) { audio.play('click'); if (S.input.device === 'pad') { focus.set(box.querySelector('.code-grid button')); tell(L('没读到剪贴板，用字母格输入吧', 'Clipboard empty. Use the letter grid'), 'mid'); return; } inp.focus(); tell(L('点一下上面那格，自己贴进去就行', 'Tap the box above and paste it there'), 'mid'); return; } audio.play(feed(t).ok ? 'stepdone' : 'deny');
  } }, icon('ledger'), h('span', L('粘贴', 'Paste')));
  const tell = (t, cls) => { say.className = 'wr-said ' + cls; say.textContent = t; };
  /** 每动一个字都重看一遍 */
  function show(v) {
    const r = hold || readWar(v); hold = null; fill(cells, Array.from({ length: 5 }, (_, i) => { const t = v.slice(i * 5, i * 5 + 5); return h('b' + (t.length === 5 ? '.on' : ''), t.padEnd(5, '·')); }));
    if (!v && r.err !== 'char') tell(L('整句话贴进来也行，会自己挑出那 25 个字', "Paste the whole message if you like. We'll find the code"), ''); else if (r.ok) tell(r.old ? L('这封是旧版写的，牌可能不一样', 'Written in an older version. The deal may differ') : L('认出来了，往下选口袋应战', 'Got it. Pick a loadout below to take it on.'), r.old ? 'mid' : 'ok'); else tell(WRONG[r.err](r), r.err === 'len' && r.n < CODE.len ? 'mid' : 'no');
    if ((r.war?.code || '') === (got?.code || '') && paper.firstChild) return; got = r.war; draw(); if (got) { if (S.input.device === 'pad' && root.isConnected) toGo(); audio.play('paperflip'); S.game.prefetch?.('heist', got.place); }
  }
  function draw() {
    root.classList.toggle('ok', !!got); if (!got) { fill(act); fill(paper, blank(L('贴上朋友的 25 个字，或点“写战书”挑一单发给朋友。', "Paste a friend's 25 characters or pick Write a Dare to send a job."), L('同一副牌，比装车货值，差不多就比谁快。不跑撤离，不算单，也不发钱。', 'Same deal. Most loot in the van wins. Close scores go to the faster crew. No chase, pay or job credit.'))); return; }
    const mine = fix(d, d.kit.sets[d.kit.cur]), [reply, back] = answer(S, got, mineOf(d.wars.find((W) => W.code === got.code))), opt = (v, t, k) => h('button.wr-kit', { type: 'button', role: 'radio', 'aria-checked': String(own === v), 'data-focus': v ? 'war-own' : 'war-his', onclick: () => { if (own === v) return; own = v; audio.play('tab'); [...kits.children].forEach((b, i) => b.setAttribute('aria-checked', String(own === !!i))); } }, h('b', t), bag(k)), kits = h('div.wr-kits', { role: 'radiogroup', 'aria-label': L('带谁的口袋', 'Whose loadout') }, opt(false, L('用对方的口袋', 'Their loadout'), got.kit), opt(true, L('用我自己的', 'My loadout'), mine));
    fill(paper, sheet(got, L('对方的成绩', 'Their score')), h('p.wr-fine.wr-foot', SAME)); fill(act, kits, h('button.btn.wr-go', { type: 'button', 'data-focus': 'war-go', onclick: () => go(got, own) }, h('span', L('应战', 'Take It On')), icon('arrow')), h('p.wr-fine', L(`背包、货车按第 ${got.ch} 章的平均水平配，升没升级都一样。不赚钱，也不算单数。`, `Your gear is set to the chapter ${got.ch} average, whatever you own. No pay, and it doesn't count as a job.`)), reply, back); kick(paper, 'in');
  }
  const olds = d.wars.slice().reverse().map((W) => ({ W, w: readWar(W.code).war, m: mineOf(W) })).filter((x) => x.w), list = olds.length ? h('div.wr-list', h('h4', L('接过的', 'Dares so far')), olds.map(({ W, w, m }) => { const [cls, t] = state(m, w); return strip(w, [L(`对方 ${money(cashOf(w))}`, `Theirs ${money(cashOf(w))}`), m && L(` · 我 ${money(cashOf(w, m))}`, ` · Mine ${money(cashOf(w, m))}`)], h('em.wr-tag' + cls, t), { 'data-focus': 'war-old-' + W.code, onclick: () => { audio.play('tab'); hold = null; box.value = W.code; toGo(); } }); })) : null;
  const root = h('div.wr-two.take', h('div.wr-in', h('h4', L('朋友发来的 25 个字', "Your friend's code")), box, cells, h('div.wr-under', say, h('span.only-pad', key('x'), L('删一格', 'Delete')), paste)), paper, act, list); if (o.code) box.value = readWar(o.code).got; else show('');
  const typing = () => box.contains(document.activeElement); return { el: root, text: () => inp.value, start: () => act.querySelector('.wr-go') || (S.input.device !== 'pad' && (olds.length || !document.documentElement.dataset.nav) ? paste : box.querySelector('.code-grid button')), back: () => { if (S.input.device === 'pad' || got || !inp.value || !typing()) return false; box.pop(); return true; }, keys: { X: () => { if (typing() || S.input.device === 'pad' && inp.value) { box.pop(); if (S.input.device === 'pad' && !typing()) focus.set(box.querySelector('.code-grid button')); } } } };
}
/** 还没有红纸看的时候：一张空白的，旁边一句说明 */
const blank = (...say) => h('div.wr-blank', h('div.wr-ghost', { 'aria-hidden': 'true' }, h('b', L('战书', 'DARE'))), h('div', say.map((t, i) => h('p' + (i ? '.wr-fine' : ''), t))));

// ---------- 写一封 ----------
function writeSide(S) {
  const { state: st, audio } = S, all = st.d.recent.slice().reverse().map((c) => readWar(c).war).filter(Boolean), paper = h('div.wr-paper'), act = h('div.wr-act'); let sel = 0; const none = { back: () => false, keys: {} }, not = L('大活、特殊地点、连环劫的续单、点灯和碰上老物件的那几晚写不成。', 'No Big Jobs, special places, extra stops, lamps or keepsake nights.');
  if (!all.length) return { el: blank(L('还没有能写的。得手一单平常的银行，回来就能把它抄成 25 个字。', 'Nothing to write yet. Pull off a regular bank job and it will turn into 25 characters here.'), not), start: () => null, ...none };
  const btns = all.map((w, i) => strip(w, [goods(w), ' · ', spent(w.score.secs)], h('em.num', money(cashOf(w))), { 'data-focus': 'war-new-' + i, onclick: () => { if (sel === i) return; sel = i; audio.play('tab'); draw(); } }));
  const draw = () => { const w = all[sel]; btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel))); fill(paper, sheet(w, L('我的成绩', 'My score'))); fill(act, slip(S, letter(w), w.code, L('复制这封战书', 'Copy This Dare')), h('p.wr-fine', L('码里只有牌面、带的道具和成绩，没有名字。', 'The code holds the deal, the gadgets and the score. No names.'))); kick(paper, 'in'); }; draw();
  return { el: h('div.wr-two.write', h('div.wr-list', h('h4', L('最近得手的，挑一单', 'Pick one of your last jobs')), btns, h('p.wr-fine', not)), paper, act), start: () => act.querySelector('.wr-copy'), ...none };
}

/** 战书那一页。S 老街场景（state ui audio game depart）；side 'take' | 'write'；code 直接填好一封。返回关掉它的函数 */
export function openWar(S, { side = 'take', code = '' } = {}) {
  const { state: st, ui, audio } = S, host = h('div.wr-host'); let cur = null, shut = null;
  const go = (w, own) => { takeWar(st.d, w); st.touch(); st.save(); const r = warRun(w, st.d, own); shut(); S.depart(r.card, r.opt); };
  const TABS = [['take', L('接战书', 'Take a Dare')], ['write', L('写战书', 'Write a Dare')]], tabs = TABS.map(([id, t]) => h('button.seg', { type: 'button', role: 'tab', 'data-focus': 'war-tab-' + id, onclick: () => { if (side === id) return; audio.play('tab'); if (cur.text) code = cur.text(); /* 输了一半去看看另一页，回来还在 */ side = id; paint(); focus.set(cur.start() || tabs.find((b) => b.getAttribute('aria-selected') === 'true')); } }, t));
  const paint = () => { tabs.forEach((b, i) => { const on = TABS[i][0] === side; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }); cur = side === 'take' ? takeSide(S, { code }, go) : writeSide(S); fill(host, cur.el); };
  paint(); audio.play('paperflip');
  return (shut = ui.modal({ title: L('战书', 'Dare'), cls: 'war', body: h('div.wr', h('div.segs.wr-tabs', { role: 'tablist' }, tabs), host), start: () => cur.start() || tabs[0], tabs: () => tabs, back: () => cur.back() || shut(), keys: { X: () => cur.keys.X?.() }, buttons: [{ text: L('回街上', 'Back to the Street'), kind: 'ghost' }] }));
}

// ---------- 打完：两张红纸 ----------
const LINE = { cash: [L('搬走', 'Haul'), 'cash'], secs: [L('用时', 'Time'), 'clock'], grabs: [L('被抓住', 'Grabbed'), 'siren'] };
const WANG = { 1: L('赢了？加个蛋。', 'You won? Extra egg.'), '-1': L('输了？也加个蛋。', 'You lost? Extra egg anyway.'), 0: L('打平了？一人加一个蛋。', 'A tie? One extra egg each.') };
/**
 * 两张红纸摊开比。end = game/war.js 的 endWar 返回的那份。→ Promise：null 回老街 | true / false 再打一次（用不用自己的口袋）
 */
export function openWarCard(ctx, end) {
  const { ui, audio } = ctx, { war: w, mine, win, best } = end, show = { cash: (s) => money(cashOf(w, s)), secs: (s) => (s.pts ? spent(s.secs) : '—'), grabs: (s) => times(s.grabs) };
  return new Promise((res) => {
    let gone = false, shut = null; const leave = (v) => { if (gone) return; gone = true; audio.play(v === null ? 'click' : 'board'); const off = () => shut(); if (ui.instant) off(); else setTimeout(off, 430); res(v); }; // 多留一会儿，等黑幕合上再撤，不露出底下那一帧
    /** 一张红纸。side 1 是我、-1 是对方；比对方好的那行打勾 */
    const face = (s, side, who, by) => h('article.wr-face' + (win * side > 0 ? '.top' : ''), h('header', h('b', who), h('small', by)), h('dl', end.rows.map((r) => { const good = r.better * side > 0; return h('div.' + r.id + (good ? '.good' : ''), h('dt', icon(LINE[r.id][1]), LINE[r.id][0]), h('dd.num', show[r.id](s)), h('i.wr-tick', good && icon('check'))); })), win * side > 0 ? stampMark(L('赢家', 'WINNER')) : null);
    const papers = h('div.wr-faces', face(mine, 1, L('我', 'You'), !mine.pts ? L('什么都没带出来', 'Got nothing out') : w.own ? L('带自己的口袋', 'Own loadout') : L('带对方的口袋', 'Their loadout')), h('b.wr-vs', { 'aria-hidden': 'true' }, 'VS'), face(w.score, -1, L('对方', 'Them'), w.std ? L('应战打出来的', 'Playing a dare') : L('用自己的装备', 'With their own gear')));
    const [reply, back] = answer(ctx, w, mine);
    const again = h('button.btn.gold', { type: 'button', 'data-focus': 'war-again', onclick: () => leave(!!w.own) }, L('再打一次', 'Try Again')), home = h('button.btn', { type: 'button', 'data-focus': 'war-home', onclick: () => leave(null) }, L('回老街', 'Back to Old Street'));
    const J = BOUNTIES[w.job], both = [mine.job, w.score.job], job = J && L(`${J.name[0]}：${both[0] === both[1] ? (both[0] ? '你们俩都做到了' : '你们俩都没做到') : both[0] ? '你做到了，对方没有' : '对方做到了，你没有'}`, `${J.name[1]}: ${both[0] === both[1] ? (both[0] ? 'you both did it' : 'neither of you did it') : both[0] ? "you did it, they didn't" : "they did it, you didn't"}`); /* 红纸上问过“你也试试”，这里给个答复；不算进输赢 */
    const body = h('div.wr-end' + (win > 0 ? '.win' : win < 0 ? '.lose' : ''), h('p.wr-where', placeOf(w.place).name, ' · ', goods(w), job && h('small.wr-job', job), best ? null : h('small', L('上次打得更好，记着的还是那次', 'Your earlier try was better, so that one stays on record'))), papers, h('div.wr-wang', shopPic('noodle'), h('p', h('b', L('王婶', 'Auntie Wang')), WANG[win])), back, h('div.wr-btns', reply, again, home), h('p.wr-fine.wr-foot', SAME));
    shut = ui.modal({ title: L('比一比', 'Side by Side'), cls: 'war.card', body, start: () => home, back: () => leave(null), onclose: null }); audio.music('result', win < 0 ? .35 : .6); /* 人已经开走了，银行里那支曲子到此为止 */ audio.play(win > 0 ? 'partycannon' : 'paperflip'); kick(papers, 'in');
  });
}

// ---------- 布告栏上看哪张 ----------
/** S 老街场景；news 翻往期头版，fest 开灯会，没有就给 null。只剩战书就直接开战书 */
export function openBoard(S, { news = null, fest = null } = {}) {
  if (!news && !fest) return openWar(S); const { ui, audio } = S; let shut = null;
  const one = (id, ic, t, s, f) => f && h('button.wr-pin.' + id, { type: 'button', 'data-focus': 'board-' + id, onclick: () => { shut(); f(); } }, h('i', icon(ic)), h('span', h('b', t), h('small', s)), icon('arrow'));
  const body = h('div.wr-board', one('war', 'ledger', L('战书', 'Dare'), L('把一单抄给朋友，看谁搬得多', 'Send a friend your job and see who hauls more'), () => openWar(S)), one('fest', 'lantern', L('灯会', 'Lantern Festival'), L('十盏灯，等你去点亮', 'Ten lamps for you to light'), fest), one('news', 'chart', L('往期头版', 'Back Issues'), L('报纸上都怎么写你', 'What the papers said about you'), news)); audio.play('paperflip');
  return (shut = ui.modal({ title: L('布告栏', 'Notice Board'), cls: 'war.board', body, start: () => body.querySelector('button'), buttons: [{ text: L('回街上', 'Back to the Street'), kind: 'ghost' }] }));
}

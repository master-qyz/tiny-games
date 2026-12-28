// 小试玩的三页：开始页、结果页、十单成绩单。纯 DOM，换页时整页重建。
// 每页返回 { el 整页, panel 主要内容那一块（背景据此让位）, main 回车要按的按钮 }；to 是换页的一组函数 { start, result, sum, play }。
import { h, money } from '../core/util.js';
import { logo } from '../ui/logo.js';
import { icon } from '../ui/icons.js';
import { stampMark, stripes } from '../ui/widgets.js';
import { fullButton } from '../ui/fullscreen.js';
import { openSettings, confirmBox } from '../hub/settings.js';
import { watchFit } from '../core/ui.js';
import { ruleList, keyRow } from './help.js';
import { TEN, RATES, renew, rate, firstTen, extras, verdict, copyText, cutText, prizeText, secsText, takeText } from './log.js';

const btn = (text, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, text);
const corner = (ctx) => h('div.tc-corner', h('button.tc-round', { type: 'button', 'aria-label': '设置', onclick: () => openSettings(ctx) }, icon('gear')), fullButton(ctx, '.tc-round'));
const frame = () => [h('div.tc-shade'), h('div.tc-frame', h('i'), h('i'), h('i'), h('i'))];
const MARK = { leap: 'check', door: 'check', busted: 'close', empty: 'minus' };
/** 十个格子：打过的盖上结局，没打的写着第几单 */
const slots = (book) => { const ten = firstTen(book); return h('div.tc-slots', { role: 'img', 'aria-label': `打了 ${ten.length} 单，一共十单` }, Array.from({ length: TEN }, (_, i) => (ten[i] ? h('i.' + ten[i].how, icon(MARK[ten[i].how])) : h('i.num' + (i === ten.length ? '.next' : ''), String(i + 1))))); };

// ---------------------------------------------------------------- 开始页
export function startPage(ctx, book, to) {
  const n = book.n, touch = ctx.input.touch, over = n >= TEN;
  const main = h('button.tc-ticket', { type: 'button', onclick: to.play }, h('span', h('small', over ? '十单打完了，再打不算进总结' : n ? `打了 ${n} 单，还差 ${TEN - n} 单` : '一共十单，一单两分钟左右'), h('b', `开始第 ${n + 1} 单`)), h('i', icon('arrow')));
  const panel = h('div.tc-col',
    h('header.tc-top', h('div.tc-over', stripes(), h('span', '一家银行　只试逃跑')), h('h1.tc-name', { 'aria-label': '金库快搬 · 追逐小试玩' }, logo(['金库快搬']), h('span', '追逐小试玩')),
      h('p.tc-lead', '铃一响，抢在保安前头扑上车。只试这一段：没有基地，也没有开车甩警察。')),
    h('section.tc-sheet', h('div.tc-in', h('h2', '怎么玩'), ruleList(touch), h('h2', '怎么操作'), keyRow(ctx))),
    h('footer.tc-go', h('div.tc-cta', main, n ? btn(over ? '看总结' : '成绩单', to.sum, over ? '.gold' : '.ghost') : null), slots(book)));
  const el = h('div.tc.tc-start', frame(), panel, corner(ctx)); watchFit(panel.querySelector('.tc-in')); return { el, panel, main };
}

// ---------------------------------------------------------------- 结果页
const HEAD = {
  leap: (r) => ['扑上车了！', r.close ? '保安的手就差一点够着你' : '保安只能看着车尾灯', r.close ? '差一点' : '得手'],
  door: (r) => ['开走了', r.secs === null ? '铃都没响，人已经走了' : '从驾驶门上的车', '得手'],
  busted: () => ['被按住了', '这一单失手，车上的货保住六成', '失手'],
  empty: () => ['空手而归', '人没事，车上什么也没有', '空车'],
};
const tile = (label, value, unit, note, cls = '') => h('div.tc-tile' + cls, h('span', label), h('b' + (/^\d/.test(value) ? '.num' : '.txt'), value, unit ? h('small', unit) : null), note ? h('em', note) : null);
const fact = (ic, k, ...v) => h('div', icon(ic), h('dt', k), h('dd', v));
export function resultPage(ctx, book, to) {
  const r = book.runs.at(-1), [title, sub, seal] = HEAD[r.how](r), bust = r.how === 'busted', done = book.n >= TEN;
  const secs = r.secs !== null ? tile('响铃到开走', secsText(r), '秒', takeText(r)) : bust ? tile('响铃到开走', '没走成', '', '', '.dim') : tile('响铃到开走', '没响铃', '', '铃响以前就走了', '.dim');
  const prize = r.home && bust ? tile('镇店货', '在车上', '', '保住六成', '.dim') : r.home ? tile('镇店货到手了', `${Math.round((r.q ?? 1) * 100)}`, '%', '完好程度', '.gold') : r.took ? tile('镇店货', '丢了', '', '拿到过，没带上车', '.dim') : tile('镇店货', '没拿', '', '', '.dim');
  const rates = Object.entries(RATES).map(([k, t]) => h('button.tc-rate', { type: 'button', 'aria-pressed': r.rate === k, onclick: () => {
    rate(book, r, k); ctx.audio.play('click'); ctx.state.save(); for (const b of rates) b.setAttribute('aria-pressed', b.dataset.k === r.rate); // 再点一下就是收回
  }, 'data-k': k }, t));
  const again = btn('再来一单', to.play, done ? '.ghost' : ''), sum = btn(done ? '看十单总结' : `成绩单 ${book.n} / ${TEN}`, to.sum, done ? '' : '.ghost');
  const panel = h('div.tc-col',
    h('section.tc-slip', h('div.tc-in',
      h('div.tc-kick', h('span', '追逐记录'), h('i', `第 ${r.i} 单${r.i > TEN ? '（加玩）' : ''}`)),
      h('div.tc-head', h('h1', title), h('p', sub), stampMark(seal, '.in')),
      h('div.tc-tiles', secs, tile('被抓', String(r.grabs), '次', r.shield ? '镇店货挡了一下' : '', r.grabs ? '.red' : ''), prize),
      h('dl.tc-facts',
        fact('cash', '带走的钱', h('b.num', r.kept ? money(r.kept) : '没有'), bust && r.van ? h('small', `车上原有 ${money(r.van)}`) : null),
        fact('siren', '保安最近时', r.near === null ? h('b', '没追上来') : [h('b.num', r.near.toFixed(1)), ' 米']),
        fact('lock', '封的路', h('b', cutText(r)))),
      h('div.tc-ask', h('p', '这次逃跑怎么样？', h('small', '不答也行')), h('div', rates)))),
    h('footer.tc-go', h('div.tc-btns', done ? [again, sum] : [sum, again])));
  const el = h('div.tc.tc-res.is-' + r.how, frame(), panel, corner(ctx)); watchFit(panel.querySelector('.tc-in'));
  ctx.audio.play(bust ? 'lockfail' : r.how === 'empty' ? 'close' : 'total', { vol: 0.8 }); return { el, panel, main: done ? sum : again };
}

// ---------------------------------------------------------------- 成绩单
const STATE = { ok: ['check', '过了'], no: ['close', '没过'], wait: ['minus', '还没定'] };
/** 表格里地方小，手机上只写头两个字 */
const rateCell = (r) => (r.rate === 'tell' ? ['想讲', h('span.wide', '给别人听')] : RATES[r.rate] || h('span.nil', '没答'));
const row = (r) => h('tr.' + r.how, h('td', h('i.num', String(r.i))), h('td', r.cut ? cutText(r) : '没封'), h('td', r.how === 'busted' ? h('b.bad', '失手') : r.secs === null ? '没响铃' : [h('b.num', secsText(r)), ' 秒']), h('td', r.grabs ? [h('b.num.bad', String(r.grabs)), ' 次'] : '没有'), h('td', r.home && r.how === 'busted' ? '保六成' : prizeText(r)), h('td.num', r.kept ? money(r.kept) : '空手'), h('td', rateCell(r)));
/** 加玩的收成一行，免得十单总结要往下翻 */
const moreText = (more) => { const s = more.filter((r) => r.secs !== null).map((r) => r.secs), b = more.filter((r) => r.how === 'busted').length; return `又加玩了 ${more.length} 单${s.length ? `，最快 ${Math.min(...s).toFixed(1)} 秒` : ''}${b ? `，失手 ${b} 单` : ''}。不算进四条标准，「复制结果」里每一单都有。`; };
export function sumPage(ctx, book, to) {
  const { list, pass, done, ok } = verdict(book), more = extras(book), n = book.n, left = TEN - n;
  const goals = h('ul.tc-goals', list.map((x) => h('li.' + x.state, { 'aria-label': `${x.name}：${STATE[x.state][1]}` }, h('i', icon(STATE[x.state][0])), h('span', h('b', x.name), h('small', `标准：${x.need}`), x.note ? h('small.more', x.note) : null), h('em.num', String(x.n), h('small', x.unit)))));
  const blank = Array.from({ length: Math.max(0, left) }, (_, i) => h('tr.blank', h('td', h('i.num', String(n + i + 1))), h('td', { colSpan: 6 })));
  const again = btn(done ? '再来一单' : n ? `打第 ${n + 1} 单` : '开始第 1 单', to.play, done ? '.ghost' : ''), copy = btn('复制结果', () => copyOut(ctx, copyText(book, device(ctx))), done ? '' : '.ghost');
  const redo = btn('重新开始十单', async () => {
    ctx.audio.play('click'); if (!await confirmBox(ctx, { title: '重新开始十单？', body: h('p', `现在这 ${n} 单的成绩会清掉，找不回来。想留着就先点「复制结果」。`), yes: '清掉重来', no: '先留着' })) return;
    renew(to.book()); ctx.state.save(); ctx.audio.play('unlock'); to.start();
  }, '.ghost'); redo.disabled = copy.disabled = !n;
  const panel = h('div.tc-col',
    h('section.tc-slip', h('div.tc-in',
      h('div.tc-kick', h('span', '追逐小试玩'), h('i', done ? '总结只看前十单' : `打了 ${n} 单，还差 ${left} 单`)),
      h('div.tc-head', h('h1', '十单成绩单'), h('p', done ? (ok ? '四条标准全过' : `四条标准过了 ${pass} 条`) : '想怎么打就怎么打，打满十单出总结'), stampMark(done ? (ok ? '过关' : '没过关') : `${n} / ${TEN}`, done ? '.in' : '')),
      h('div.tc-two' + (done ? '' : '.one'), done ? h('div', h('h2', '四条标准'), goals) : null, // 没打满先不给看标准：知道了要几单、几秒，就会冲着数字打，测出来的不作数
        h('div', h('h2', '每一单'), h('table.tc-table', h('thead', h('tr', ['单', '封哪', [h('span.wide', '响铃到'), '开走'], '被抓', '镇店货', '带走', '评价'].map((t) => h('th', t)))), h('tbody', firstTen(book).map(row), blank)), more.length ? h('p.tc-more', moreText(more)) : null)))),
    h('footer.tc-go', h('div.tc-btns', btn('开始页', to.start, '.ghost'), redo, ...(done ? [again, copy] : [copy, again]))));
  const el = h('div.tc.tc-sum' + (done ? ok ? '.pass' : '.fail' : ''), frame(), panel, corner(ctx)); watchFit(panel.querySelector('.tc-in'));
  if (done) ctx.audio.play(ok ? 'achieve' : 'total'); return { el, panel, main: done ? copy : again };
}
const device = (ctx) => `（${ctx.input.touch ? '触屏' : '键盘'}，屏幕 ${innerWidth}×${innerHeight}，画质 ${{ low: '低', mid: '中', high: '高', ultra: '极致' }[ctx.engine.quality]}）`;
/** 复制。剪贴板用不了就把文字摊开，让人自己全选 */
async function copyOut(ctx, text) {
  let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; }
  if (ok) { ctx.audio.play('stepdone'); ctx.ui.toast('已复制，去聊天里粘贴就行', 'good'); return; }
  const box = h('textarea.save-box.tc-copy', { value: text, readOnly: true, spellcheck: false, 'aria-label': '十单成绩' }), pick = () => { box.focus(); box.setSelectionRange(0, text.length); box.scrollTop = 0; };
  ctx.audio.play('open'); ctx.ui.modal({ title: '手动复制', cls: 'settings', body: h('div', h('p', '这个浏览器不让网页自动复制。文字已经选中，长按或者按 Ctrl+C 复制就行。'), box), buttons: [{ text: '重新全选', kind: 'ghost', act: () => { pick(); return false; } }, { text: '好了' }] }); pick();
}

// 结算：赃款逐类清点 → 损失 / 加成 → 总额 → 镇馆之宝特写 → 经验、熟练度、成就 → 下一步建议。
// 全部动画由 update(dt) 推进，点击任意处可跳过。
import { h, money, fmt, clamp, easeOutCubic } from '../core/util.js';
import { METHODS, SEC, xpNeed, BANKS } from '../data/config.js';
import { icon } from '../ui/icons.js';
import { bar, stars, bonusText, kick, stampMark } from '../ui/widgets.js';
import { suggestions, runsFor } from './advice.js';
import { watchFit } from '../core/ui.js';

const TYPE_ICON = { coin: 'toss', jewel: 'diamond', painting: 'fragile', pallet: 'push', trophy: 'tab_trophy' };
const SIDE = '(min-aspect-ratio: 1/1) and (max-height: 480px)'; // 手机横屏：小票收到左边，总额与按钮并排放底栏，建议进滚动区（与 result.css 一致）
const headline = (s) => {
  if (s.empty) return ['空手而归', '至少人没事'];
  if (!s.ok) return s.busted ? ['栽了', '在金库里被按住了'] : ['翻车了', '没能甩掉警察'];
  if (s.clear >= 0.95) return ['寸草不留', '连地毯都想卷走'];
  if (s.stars >= 4) return ['全城通缉', '今晚的新闻有你一份'];
  if (s.lost > s.gross * 0.4) return ['有惊无险', '钱撒了一路'];
  return ['得手了', '安全回到车库'];
};

const nb = (t) => h('span.nb', t); // 金额和单位不拆行
export class ResultUI {
  /** done({tab,item,bank}) 进入基地；again() 直接再来一单 */
  constructor(ctx, garage, sum, { done, again }) {
    this.ctx = ctx; this.g = garage; this.s = sum; this.done = done; this.again = again; this.audio = ctx.audio; this.tweens = []; this.queue = []; this.wait = 0.45; this.tick = 0; this.over = false;
    const [title, sub] = headline(sum);
    const bad = !sum.ok && !sum.empty; this.bad = bad;
    this.lines = h('div.r-lines'); this.totalEl = h('b.num', '$0'); this.total = h('div.r-total', { hidden: true }, h('span', sum.ok || sum.empty ? '到手' : '保住'), this.totalEl);
    this.more = h('div.r-more'); this.foot = h('div.r-foot', { hidden: true }); this.adv = h('div.r-adv');
    this.body = h('div.r-body', this.lines, this.total, this.more);
    this.skipBtn = h('button.r-skip', { type: 'button' }, '跳过', icon('arrow'));
    this.el = h('div.result' + (sum.ok || sum.empty ? '' : '.bad'), { onclick: (e) => { if (!e.target.closest('.r-foot, .prize')) this.skip(); } },
      h('div.r-panel',
        // 一张热敏纸小票：抬头、逐项、合计、条码；印章在合计落定时盖上去
        this.paper = h('div.r-paper',
          h('div.r-head',
            h('div.r-kick', h('span', bad ? '涉案财物清单' : '赃款清点单'), h('i.num', `No.${String(ctx.state.d.stat.runs).padStart(4, '0')}`)),
            h('h1', title), this.seal = h('div.r-seal'),
            h('p', h('b', `${sum.bank.name}${sum.sec ? ` · 安保 ${sum.sec} 级` : ''}`), h('span', sub)),
            sum.empty ? null : h('div.r-stars', stars(sum.stars), h('span', sum.clear > 0 ? `搬空 ${Math.round(sum.clear * 100)}%` : ''))),
          this.body,
          h('div.r-tail', h('i.r-code'), h('span', bad ? '签字后移交证物室' : '钱货两清　概不退换'))),
        this.foot),
      this.skipBtn);
    ctx.ui.screen.replaceChildren(this.el); watchFit(this.body);
    this.place(); this.script();
  }
  dispose() { this.el.remove(); }
  /** 横屏手机把总额移到底栏、把建议移进滚动区；其余画面总额跟在明细后面、建议在按钮上方 */
  place() {
    const side = matchMedia(SIDE).matches; if (side === this.side) return;
    this.side = side; this.el.classList.toggle('side', side);
    if (side) { this.paper.after(this.total); this.more.after(this.adv); } else { this.more.before(this.total); this.foot.prepend(this.adv); }
  }
  freeRect(W, H) {
    this.place();
    if (this.showing) return { x: 0, y: H * 0.1, w: W, h: H * 0.56 }; // 镇馆之宝特写：上方留给宝物，下方是文字
    const p = this.el.querySelector('.r-panel'), x = p.offsetLeft + p.offsetWidth;
    return p.offsetWidth < W * 0.9 ? { x, y: 0, w: W - x, h: H } : { x: 0, y: 0, w: W, h: p.offsetTop };
  }

  // ---------- 剧本 ----------
  at(delay, fn) { this.queue.push({ delay, fn }); }
  script() {
    const s = this.s;
    if (!s.lines.length) this.at(0.2, () => this.row('close', '车厢里什么都没有', '', 0));
    const best = s.lines.length > 2 ? s.lines.reduce((a, l) => (l.value > a.value ? l : a)) : null;
    for (const l of s.lines) this.at(0.16, () => { this.row(TYPE_ICON[l.type] || l.type, l.name, `×${fmt(l.n)}`, l.value, l.type === 'trophy' ? 'star' : l === best ? 'best' : ''); if (l.type === 'trophy') this.sfx('achieve', 0.5); });
    if (s.lost > 0) this.at(0.34, () => { this.row('route', '撤离途中掉落', '', -s.lost, 'minus'); this.sfx('gold', 0.6); });
    if (s.kept < 1 && s.gross > 0) this.at(0.34, () => { this.row('siren', `被没收，只保住 ${Math.round(s.kept * 100)}%`, '', s.net - (s.gross - s.lost), 'minus'); this.sfx('lockfail', 0.8); });
    if (s.starCash > 0) this.at(0.3, () => { this.row('star', `${s.stars} 星通缉加成`, `×${s.starMult.toFixed(2)}`, s.starCash, 'plus'); this.sfx('stepdone', 0.7); });
    if (s.near > 0) this.at(0.26, () => { this.row('near', '擦车与特技', `×${s.nearMiss}`, s.near, 'plus'); this.sfx('stepdone', 0.7); });
    if (s.ok || s.job.ok) this.at(0.26, () => { this.row('target', `悬赏：${s.job.text}`, s.job.ok ? '' : '未完成', s.job.ok ? s.job.reward : 0, s.job.ok ? 'plus' : 'miss'); if (s.job.ok) this.sfx('stepdone'); });
    this.at(0.4, () => {
      this.total.hidden = false; kick(this.total, 'in'); this.scroll();
      const big = clamp(Math.log10(s.total + 10) * 0.2, 0.5, 1.5);
      this.g.freeze = false; this.g.refresh(); this.raining = s.total > 0 ? big : 0;
      this.tween(this.totalEl, 0, s.total, big, () => { this.raining = 0; kick(this.total, 'slam'); this.stamp(); if (s.total > 0) { this.sfx('total'); this.g.rig.kick(0.09); this.ctx.engine.shake(0.25); } });
    });
    if (s.trophy) this.at(1.7, () => this.prize());
    if (s.empty) this.at(0.7, () => { this.more.append(h('div.r-note.nsec', icon('tab_van'), h('div', h('b', '空车不算一次得手'), h('span', '没有经验，情报和悬赏还给你留着。往车尾的黄色区域搬点东西再走。')))); this.scroll(); });
    else this.at(s.trophy ? 0.2 : 1.5, () => this.xp());
    if (s.mast.length) this.at(0.55, () => { this.more.append(h('div.r-chips', s.mast.map((m) => h('span.r-chip', icon(m.method), h('b', METHODS[m.method].name), h('span.num', `Lv.${m.to}`), h('em', `价值 +${m.to * 3}%`))))); this.sfx('levelup', 0.6); this.scroll(); });
    if (s.secUp) this.at(0.5, () => { this.more.append(h('div.r-note.nsec', icon('siren'), h('div', h('b', `安保 ${s.sec + 1} 级已开放`), h('span', `赃款再 ×${SEC.valuePer}，更急也更险`)))); this.sfx('unlock', 0.7); this.scroll(); });
    for (const a of s.ach) this.at(0.5, () => { this.more.append(h('div.r-note.nach', icon('medal'), h('div', h('b', `成就：${a.name}`), h('span', `${a.desc} · 全部收益 +1%`)))); this.sfx('achieve'); this.scroll(); });
    this.at(0.35, () => this.next());
  }
  /** 合计落定：印章砸下来，纸跟着一震 */
  stamp() {
    if (this.seal.firstChild) return; const s = this.s;
    this.seal.append(stampMark(s.empty ? '空车' : s.ok ? '已入账' : s.kept > 0 ? '罚没' : '没收', '.in')); if (!this.mute) kick(this.paper, 'thud');
  }
  row(ic, name, n, value, cls = '') {
    const v = h('b.num', value ? '$0' : cls === 'miss' ? '—' : '$0');
    this.lines.append(h('div.r-line' + (cls ? '.' + cls : ''), icon(ic), h('span.r-name', h('span', name), cls === 'star' ? h('em', '只此一件') : cls === 'best' ? h('em', '最值钱') : null), h('i.num', n), v)); this.scroll();
    if (value) this.tween(v, 0, value, 0.36);
    if (value > 0 && (!cls || cls === 'best' || cls === 'star')) this.g.rain(cls ? 6 : 2);
  }
  xp() {
    const s = this.s, b = bar('.xp'), lv = h('b.num', s.before.level), t = h('span.num'), badge = h('div.tb-badge', h('span', h('small', 'Lv'), lv)), up = h('span.r-up', { hidden: true });
    this.more.append(h('div.r-xp', badge, h('div', h('div.r-xpt', h('span', '经验'), up, t), b))); this.scroll();
    b.firstChild.style.transition = 'none';
    let L = s.before.level, x = s.before.xp, left = s.xp; const speed = s.xp / clamp(0.5 + s.ups * 0.4, 0.5, 2);
    const paint = () => { b.set(x / xpNeed(L)); badge.style.setProperty('--p', x / xpNeed(L)); lv.textContent = L; t.textContent = `+${fmt(s.xp - left)}`; };
    paint();
    this.live = (dt) => {
      let d = Math.min(left, speed * dt); left -= d; x += d;
      while (x >= xpNeed(L)) { x -= xpNeed(L); L++; kick(badge, 'paid'); this.sfx('levelup'); up.hidden = false; up.textContent = `升级！技能点 +${(L - s.before.level) * 2}`; }
      if (left < 0.01) { left = 0; this.live = null; }
      paint();
    };
  }
  prize() {
    const s = this.s, i = BANKS.indexOf(s.bank); this.hold = true;
    this.ctx.ui.wipe(() => {
      this.el.classList.add('hide'); this.showing = true; this.g.showPrize(i); this.layout?.(true); this.sfx('achieve');
      this.pz = h('div.prize', h('p', h('span', '镇馆之宝')), h('h2', s.trophy.name), h('span', s.trophy.desc), h('b', bonusText(s.trophy.bonus)), h('button.btn.gold', { type: 'button', onclick: () => this.endPrize() }, '收进柜子'));
      this.el.append(this.pz);
    });
  }
  endPrize() {
    if (!this.pz) return; const p = this.pz; this.pz = null; this.sfx('close');
    this.ctx.ui.wipe(() => { p.remove(); this.el.classList.remove('hide'); this.showing = false; this.g.focus('result', true); this.layout?.(true); this.hold = false; });
  }
  next() {
    this.over = true; this.skipBtn.hidden = true;
    const { state } = this.ctx, list = suggestions(state), first = !this.s.empty && !state.d.seen.guide && state.d.stat.runs <= 1, tips = [];
    for (const x of list) {
      if (x.kind === 'bank') tips.push(this.tip('tab_job', '钱够了', `解锁「${BANKS[x.id].name}」`, { tab: 'job', bank: x.id }, 'hot'));
      else if (x.kind === 'buy') tips.push(this.tip(x.id, '买得起', [x.name + ' ', nb(money(x.cost)), x.more ? ['，', nb(`另有 ${x.more} 件`)] : ''], { tab: x.tab, item: x.id }, 'hot'));
      else if (x.kind === 'talent') tips.push(this.tip('tab_skill', '别忘了', `${x.n} 点技能还没用`, { tab: 'skill' }));
      else if (x.kind === 'almost') tips.push(this.tip(x.id, '就差一点', ['再赚 ', nb(money(x.need)), ` 就能买${x.name}`], { tab: x.tab, item: x.id }));
      else if (x.kind === 'legend') tips.push(this.tip('tab_legend', '传奇', `现在退休可得 ${fmt(x.n)} 点`, { tab: 'legend' }));
    }
    const sv = list.find((x) => x.kind === 'save');
    const goal = sv && h('button.r-goal', { type: 'button', onclick: () => this.leave({ tab: 'job', bank: sv.id }) }, h('span', sv.need > 0 ? `再赚 ${money(sv.need)} 解锁「${sv.bank.name}」` : `先在「${BANKS[sv.id - 1].name}」成功撤离一次`), sv.need > 0 ? h('i', `约 ${runsFor(state, sv.need)} 单`) : null, (() => { const b = bar('.fat'); setTimeout(() => b.set(sv.frac), 60); b.set(0); return b; })());
    this.adv.replaceChildren(h('div.r-tips', tips.slice(0, 2)), goal || '');
    this.btns = h('div.r-btns',
      first ? null : h('button.btn.ghost', { type: 'button', onclick: () => { if (this.gone) return; this.gone = true; this.sfx('engineStart'); this.again(); } }, '再来一单'),
      h('button.btn', { type: 'button', onclick: () => this.leave({}) }, '回安全屋'));
    this.foot.append(this.btns);
    this.foot.hidden = false; kick(this.foot, 'in'); this.scroll();
  }
  tip(ic, k, text, to, cls = '') { return h('button.r-tip' + (cls ? '.' + cls : ''), { type: 'button', onclick: () => this.leave(to) }, icon(ic), h('span', h('small', k), text), icon('arrow')); }
  leave(to) { if (this.gone) return; this.gone = true; this.sfx('click'); this.done(to); }

  // ---------- 推进 ----------
  sfx(n, vol = 1) { if (!this.mute) this.audio.play(n, { vol }); }
  scroll() { this.body.scrollTop = this.body.scrollHeight; }
  tween(el, from, to, dur, end) { this.tweens.push({ el, from, to, dur, t: 0, end }); }
  skip() {
    if (this.over || this.hold) return;
    this.mute = true; let guard = 0;
    while (this.queue.length && guard++ < 60) { this.flush(); if (this.hold) break; const q = this.queue.shift(); q.fn(); }
    this.flush(); this.mute = false;
    if (!this.hold) this.sfx('total', 0.8);
  }
  flush() { for (const w of this.tweens.splice(0)) { w.el.textContent = money(w.to); w.end?.(); } if (this.live) this.live(1e3); this.raining = 0; }
  update(dt) {
    let busy = false;
    for (const w of [...this.tweens]) {
      w.t += dt; const k = clamp(w.t / w.dur, 0, 1); w.el.textContent = money(w.from + (w.to - w.from) * easeOutCubic(k)); busy = true;
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(w), 1); w.end?.(); }
    }
    this.tick -= dt; if (busy && this.tick <= 0) { this.tick = 0.055; this.audio.play('count', { vol: 0.5, rate: 0.95 + Math.random() * 0.15 }); }
    if (this.raining && Math.random() < dt * 34 * this.raining) this.g.rain(2);
    this.live?.(dt);
    if (this.hold || !this.queue.length) return;
    this.wait -= dt;
    if (this.wait <= 0) { const q = this.queue.shift(); q.fn(); this.wait = this.queue[0]?.delay ?? 0; }
  }
}

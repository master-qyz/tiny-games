// 老街的司机：买、修、配口袋、选卡、出发。只碰玩家碰得到的东西——真按钮、真的手指位置、真的方向键和手柄键，从不直接改存档、不调场景里的函数。
// 在页面里跑（开发服务器）：await import('/tools/bots/street.js')，然后用 __street。脚本那头见 tools/bot-street.mjs、tools/bot-all.mjs。
//   how  'tap' 手指 / 鼠标（先看那个点上是不是真是它）　'keys' 只用方向键和 E　'pad' 只用十字键和 A / B（要 drive.mjs 开页时带 pad）
//   see()                 现在在哪、开着哪块、演到哪段、钱、焦点停在哪
//   press(选择器, 按多久, 到什么时候)  走到那个按钮上按下去，按够秒数（或者第三个函数说可以了）再松；→ true / 说不行的原因
//   title() home({ skip }) 从标题到第一单门口；把回街的演出看完（点灯、抛袋子、新解锁的大卡都自己来），skip 'one' 每段跳、'all' 全跳
//   shop({ policy, keep }) 该买的买，→ 买了哪些。policy plain 先街后装备 | saver 先装备 | street 只修街 | best 照界面上的“推荐”买 | random；keep 兜里至少留多少
//   points() pockets() depart(i)  点技能；开道具页把装得下的都带上；开行动页挑第 i 张出发
const V = () => globalThis.__vr, NAP = () => new Promise((r) => setTimeout(r, 0)), ARROW = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }, PADKEY = { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' };
const key = (t, code) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(t, { code, key: code === 'KeyE' ? 'e' : code, bubbles: true, cancelable: true }));
const F = async () => (await import('/src/core/focus.js')).focus, S = () => V().cur;

class Street {
  constructor() { this.how = 'tap'; this.log = []; this.keysMax = 0; this.n = 7; }
  rnd() { this.n = (this.n * 1103515245 + 12345) & 0x7fffffff; return this.n / 0x7fffffff; }
  async run(secs, f = null) { const n = Math.max(1, Math.round(secs * 30)); for (let i = 0; i < n; i++) { V().step(1 / 30); if (i % 6 === 5) await NAP(); if (f?.()) return true; } await NAP(); return !!f?.(); }
  see() { const s = S(), q = (x) => { const e = document.querySelector(x); return !!e && e.checkVisibility({ checkVisibilityCSS: true }); }; return { at: V().name, going: !!V().switching, mode: s?.mode, page: s?.page || null, show: s?.runner?.id || null, lamp: q('[data-lamp]'), toss: q('.sh-throw'), cash: V().state.d.cash, shown: document.querySelector('.tb-cash')?.textContent, bill: q('.result'), runs: V().state.d.stat.runs }; }

  // ---------- 三种按法 ----------
  /** 走焦点：一步步按方向键走到 n 上。先在图上找最短的路，走丢了重找 */
  async walk(n) {
    const f = await F(), same = (a, b) => a === b || !!(a?.rect && b?.rect && a.id === b.id), DIRS = ['up', 'down', 'left', 'right']; if (!f.cur()) await this.tick('down');
    for (let go = 0; go < 26; go++) {
      const from = f.cur(); if (same(from, n)) { this.keysMax = Math.max(this.keysMax, go); return true; } const q = [[from, null]], seen = [from]; let way = null;
      while (q.length && !way) { const [m, first] = q.shift(); for (const d of m.type === 'range' ? DIRS.slice(0, 2) : DIRS) { /* 停在滑杆上：左右是调它，上下照样能走开 */ const k = f.pick(m, d); if (!k || seen.some((x) => same(x, k))) continue; seen.push(k); if (same(k, n)) { way = first || d; break; } q.push([k, first || d]); } } if (!way) return false; await this.tick(way);
    } return false;
  }
  async tick(d) { if (this.how === 'pad') { __pad.set(PADKEY[d], 1); await this.run(.07); __pad.set(PADKEY[d], 0); } else { key('keydown', ARROW[d]); key('keyup', ARROW[d]); } await this.run(.07); }
  async ok(secs = .07, til = null) { if (this.how === 'pad') { __pad.set('A', 1); await this.run(secs, til); __pad.set('A', 0); } else { key('keydown', 'KeyE'); await this.run(secs, til); key('keyup', 'KeyE'); } await this.run(.07); }
  async back() { if (this.how === 'pad') { __pad.set('B', 1); await this.run(.07); __pad.set('B', 0); } else key('keydown', 'Escape'); await this.run(.4); }
  async press(sel, secs = .07, til = null) {
    const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return '没有这个按钮 ' + sel; if (!e.checkVisibility({ checkVisibilityCSS: true })) return '看不见 ' + sel; if (e.disabled) return '按不动 ' + sel;
    if (this.how !== 'tap') { if (!(await this.walk(e))) return '方向键走不到 ' + sel; await this.ok(secs, til); return true; }
    for (let i = 0; i < 24 && ['.panel', '.desk', '.result'].some((q) => e.closest(q)?.getAnimations({ subtree: false }).some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity)); i++) await new Promise((k) => setTimeout(k, 50)); /* 面板滑进滑出走的是真时间，等它停稳 */ e.scrollIntoViewIfNeeded?.(); const b = e.getBoundingClientRect(), x = Math.min(innerWidth - 3, Math.max(3, b.left + b.width / 2)), y = Math.min(innerHeight - 3, Math.max(3, b.top + b.height / 2)), hit = document.elementFromPoint(x, y); if (!hit || !(hit === e || e.contains(hit))) return `被挡住 ${typeof sel === 'string' ? sel : ''} ← ${[hit, hit?.parentElement, hit?.parentElement?.parentElement].map((n) => (n ? n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + '.' + (n.getAttribute('class') || '') : '-')).join(' < ')}`;
    const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, isPrimary: true, pointerType: V().input.touch ? 'touch' : 'mouse' }; hit.dispatchEvent(new PointerEvent('pointerdown', o)); await this.run(secs, til); hit.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 })); if (e.isConnected) hit.dispatchEvent(new MouseEvent('click', { ...o, detail: 1 })); await this.run(.07); return true;
  }
  /** 街上随便点一下（演出里 = 跳过） */
  async poke(secs = .05) { if (this.how !== 'tap') return this.ok(secs); const c = V().engine.canvas, o = { bubbles: true, cancelable: true, clientX: innerWidth * .4, clientY: innerHeight * .3, button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' }; c.dispatchEvent(new PointerEvent('pointerdown', o)); await this.run(secs); c.dispatchEvent(new PointerEvent('pointerup', o)); await this.run(.05); }

  // ---------- 一段一段 ----------
  /** 标题 → 开场 → 第一单。watch 看完整段。→ { secs 开场几秒 } */
  async title({ watch = false } = {}) {
    const r = await this.press('[data-start]'); if (r !== true) return { bad: r }; let secs = 0; const gone = () => S()?.mode !== 'opening' || V().switching; if (S().mode === 'opening') { await this.run(1.2, gone); secs = 1.2; if (!watch) await this.poke(.5); while (!gone() && secs < 36) { await this.run(.1); secs += .1; } }
    for (let i = 0; i < 400 && (V().switching || V().name === 'street' && S().mode !== 'free' && S().mode !== 'home'); i++) { await this.run(.1); await new Promise((x) => setTimeout(x, 25)); } return { secs: +secs.toFixed(1), at: V().name };
  }
  /** 回街：等停车、看小票、点灯、抛一袋……直到能随便逛。→ { secs, shows:[演过哪几段], taps 一共点了几下 } */
  async home({ skip = null, max = 90 } = {}) {
    const out = { secs: 0, shows: [], taps: 0, bad: [] }; for (const end = Date.now() + 6e4; Date.now() < end && (V().switching || V().name !== 'street');) { /* 机器忙的时候换场景要好几秒，按钟等，别按次数 */ await this.run(.05); await new Promise((x) => setTimeout(x, 15)); }
    while (out.secs < max && S().mode === 'home') {
      if (document.querySelector('.st > .result')) { await this.receipt(out, skip); continue; }
      const s = this.see(); if (s.show && s.show !== out.shows.at(-1)) out.shows.push(s.show); if (s.lamp) { const r = await this.press('[data-lamp]'); r === true ? out.taps++ : out.bad.push(r); } else if (s.toss) { const r = await this.press('.sh-throw', 1.4, () => !!document.querySelector('.sh-throw.lock')); r === true ? out.taps++ : out.bad.push(r); await this.run(1.2); out.secs += 1.7; /* 圈变金色就松手，和人一样 */ } else if (skip) await this.poke(skip === 'all' ? .5 : .05); if (out.bad.length > 4) break; await this.run(.2); out.secs += .2;
    } await this.run(.3); out.secs = +out.secs.toFixed(1); out.mode = S().mode; if (out.mode === 'free') out.cards = await this.cards(out.bad); return out;
  }
  /** 新解锁的大卡：能带的先带上，再关掉。→ 弹过哪几张 */
  async cards(bad = []) {
    const got = []; for (let i = 0; i < 5; i++) { await this.run(.3); const m = document.querySelector('.modal.unlock'); if (!m) break; got.push(m.querySelector('h2')?.textContent || '?'); const b = m.querySelector('.ul-row .btn.gold:not([disabled])'); if (b) { const r = await this.press(b); if (r !== true) bad.push(r); } const r = await this.press([...m.querySelectorAll('.modal-btns .btn')].at(-1)); if (r !== true) { bad.push(r); break; } await this.run(.4); } return got;
  }
  /** 看小票：念完再按“回老街”；skip 就先点一下跳过数钱 */
  async receipt(out, skip = null, to = '[data-focus=back]') {
    const el = () => document.querySelector('.st > .result'), foot = () => { const f = el()?.querySelector('.r-foot'); return f && !f.hidden; }; if (skip && !foot()) { await this.run(.3); el()?.click(); } for (let i = 0; i < 200 && el() && !foot(); i++) { await this.run(.1); out.secs += .1; }
    out.total = el()?.querySelector('.r-total b')?.textContent; out.tips = [...(el()?.querySelectorAll('.r-tip') || [])].map((x) => x.dataset.tip); const r = await this.press(`.st > .result ${to}`); if (r !== true) out.bad.push(r); await this.run(.2); out.secs += .3;
  }
  /** 收起面板：按把手；方向键、手柄按返回 */
  async shut() { for (let i = 0; i < 4 && S().page; i++) { if (this.how === 'tap') { if ((await this.press('.hub .fold')) !== true) S().close(); } else await this.back(); await this.run(.4); } }
  /** 去某一页：按左边（底下）的页签 */
  async tab(k) { if (S().page === k) return true; const r = await this.press(`[data-tab="${k}"]`); await this.run(.5); return r === true && S().page !== k ? '没到那一页 ' + k : r; }
  /** 走到街上一样东西跟前点它：点店门上的牌子 */
  async reach(id) {
    if (this.how !== 'tap') { await this.shut(); const n = S().nodes().find((x) => x.id === id); if (!n || !(await this.walk(n))) return '走不到 ' + id; await this.ok(); return true; }
    const pin = document.querySelector(`.sign[data-pin="${id}"]`); if (pin && !pin.hidden && pin.checkVisibility({ checkVisibilityCSS: true })) return this.press(pin); S().go(id); return true;
  }
  /** 买一样：页签 → 那一行右边的票根 */
  async buy(it) {
    const { d } = V().state, was = d.cash, pt = JSON.stringify(d.tal), page = it.kind === 'gear' ? ((await import('/src/data/gear.js')).ON_VAN.includes(it.id) ? 'van' : 'gear') : it.kind === 'tal' ? 'skill' : 'street', at = { gear: 'g-', tal: 't-', shop: 's-', plaza: 'pl-' }[it.kind] + it.id;
    let r = await this.tab(page); if (r === true) r = await this.press(`.panel [data-focus="${at}"]`, .5); await this.run(.3); return r !== true ? r : V().state.d.cash < was || JSON.stringify(V().state.d.tal) !== pt ? true : '按了没付成 ' + it.key;
  }
  /** 技能点花光 */
  async points() { const m = await import('/src/game/eco.js'), { TALENT_IDS } = await import('/src/data/talents.js'), got = []; for (let i = 0; i < 40; i++) { const id = TALENT_IDS.filter((x) => m.canBuy(V().state.d, 'tal:' + x).ok).sort((a, b) => V().state.d.tal[a] - V().state.d.tal[b])[0]; if (!id) break; const r = await this.buy({ kind: 'tal', id, key: 'tal:' + id }); if (r !== true) { (this.bad ||= []).push(r); break; } got.push('tal:' + id); } return got; }
  async shop({ policy = 'plain', keep = 0, max = 12 } = {}) {
    const got = [], no = new Set(); this.bad = []; while (got.length < max) {
      let l = S().api.list().filter((x) => x.ok && !no.has(x.key) && V().state.d.cash - x.cost >= keep); if (policy === 'street') l = l.filter((x) => x.kind !== 'gear'); if (policy === 'best') { const k = (await import('/src/street/ui/model.js')).best(V().state.d); l = l.filter((x) => x.key === k); /* 界面上挂“推荐”的那一样；它会留着修店的钱，没推荐就不买 */ } if (!l.length) break;
      const w = (x) => (policy === 'random' ? this.rnd() : (x.kind === 'gear' ? (policy === 'saver' ? 0 : 1e9) : policy === 'saver' ? 1e9 : 0) + x.cost); const it = l.map((x) => [w(x), x]).sort((a, b) => a[0] - b[0])[0][1], r = await this.buy(it); if (r === true) got.push(it.key); else { no.add(it.key); this.bad.push(r); }
    } return got;
  }
  /** 开道具页，装得下的都带上 */
  // 按指定搭配逐件点，换走一个道具时界面可能把上次替下的放回来。
  async pack(ids) {
    const tile = (id) => document.querySelector('.kp-tile[data-item="' + id + '"]');
    for (;;) { const b = [...document.querySelectorAll('.kp-tile[aria-pressed=true]')].find((x) => !ids.includes(x.dataset.item) && x.dataset.item !== V().state.d.kit.sets[V().state.d.kit.cur].seat); if (!b) break; await this.press(b); if (tile(b.dataset.item)?.getAttribute('aria-pressed') === 'true') throw Error('没能取下 ' + b.dataset.item); }
    for (const id of ids) { const b = tile(id); if (b?.getAttribute('aria-pressed') === 'false') await this.press(b); }
    const { d } = V().state; return d.kit.sets[d.kit.cur];
  }
  async pockets() {
    const r = await this.tab('kit'); if (r !== true) return r; const { d } = V().state;
    // 储备库要留车位装金条和大件。记分牌、捆货绳都不用换车，也不改跑速和闪光键。
    if (d.story.ended) return d.kit.sets[d.kit.cur];
    if (d.story.ch === 6) return this.pack(['score', 'strap']);
    const tried = new Set(); for (let i = 0; i < 10; i++) { const b = [...document.querySelectorAll('.kp .kp-tile[aria-pressed=false]')].find((x) => !tried.has(x.dataset.focus)); if (!b) break; tried.add(b.dataset.focus); await this.press(b); } return d.kit.sets[d.kit.cur];
  }
  /** 行动页：挑第 i 张、出发。→ 进了哪儿 */
  async depart(i = 0) {
    let r = await this.tab('job'); if (r !== true) return r; const n = V().state.d.night.cards?.length || 0; if (n > 1 && i < n && S().pick !== i) { r = await this.press(`.strip [data-card="${i}"]`) ; if (r !== true || S().pick !== i) { const place = V().state.d.night.cards[i].place; if (S().pick !== i) r = await this.press(`[data-focus="bank-${place}"]`); await this.run(.2); if (r === true && S().pick !== i) r = await this.press(`[data-focus="card${i}"]`); } if (r !== true) return r; await this.run(.2); }
    r = await this.press('.panel .go-btn'); if (r !== true) return r; for (let k = 0; k < 500 && (V().name === 'street' || V().switching); k++) { await this.run(.1); await new Promise((x) => setTimeout(x, 20)); } return V().name;
  }
}
globalThis.__street = new Street();
export default globalThis.__street;

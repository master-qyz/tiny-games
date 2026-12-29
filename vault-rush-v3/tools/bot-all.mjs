// 整局机器人：空存档一单接一单，打到金猫回家为止。每走一单记一行，最后给一张时间线；有一条规矩没守住退出码就是 1。
//   node tools/bot-all.mjs [--to=end|章号] [--seed=1] [--lang=en] [--policy=plain|saver|street|best|random] [--skill=normal]
//     --jobs=80   最多几单　--more=2 结局以后再打几单　--secs=100 到点存下来就停，下次用同一个 --dir 接着打（目录里 state.json 是进度，save-N.json 是第 N 单回来的存档）
//     --from=存档.json 从这份接着打　--fresh 不要上回的进度　--calm 不故意失手、不关网页　--v 每单多说几句
//     --web       用真浏览器打（慢十倍，查显卡报错、内存）；不写就用不开浏览器的模拟页面：tools/sim/page.mjs，要先装 happy-dom
//     --ui        只用手柄的十字键和 A、B 把界面走一遍（真浏览器）：标题 → 第一单 → 小票 → 七页 → 买 → 配口袋 → 出发 → 暂停框 → 每一张登记过的弹窗
// 故意找的麻烦（--calm 关掉）：第 6 单被抓，第 12 单半路退出，第三幕头一趟撞毁；每 7 单关一次网页，轮着在银行里、路上、街上关。
// 必须成立的规矩见 RULES。司机都在 tools/bots/，这里只管“碰上哪一页就按哪一页”。
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cli, isMain, launch, loadBots, registry, openPage, ROOT, SCREENS } from './drive.mjs';
import { kept } from './zh-live.mjs';

const BOTS = ['bank', 'road', 'kit', 'big', 'street', 'chase', 'scout', 'casino', 'mansion', 'mint', 'port', 'skill', 'night5', 'zero1', 'zero2', 'road3', 'home'];
/** 开机以前就挂上：英文模式里画进贴图的中文都记下来 */
const HOOK = () => { const H = /[\u3400-\u9fff]/, S = (globalThis.__zhDraw = new Set()), wrap = (o) => { for (const k of ['fillText', 'strokeText']) { const f = o[k]; o[k] = function (t, ...a) { if (H.test(t)) S.add(String(t)); return f.call(this, t, ...a); }; } }; const C = globalThis.CanvasRenderingContext2D; if (C?.prototype.fillText) { wrap(C.prototype); return; } const P = HTMLCanvasElement.prototype, get = P.getContext; P.getContext = function (k, ...a) { const x = get.call(this, k, ...a); if (k === '2d' && x && !x.__zh) { x.__zh = true; wrap(x); } return x; }; };

/** 装进页面的那一半。只按玩家按得到的键，从不直接改存档 */
const PAGE = ({ keep, sim, seed, policy, skill, lang }) => {
  const G = () => globalThis.__vr, Q = (s) => document.querySelector(s), nap = (ms = 0) => new Promise((r) => setTimeout(r, ms)), U = globalThis.__street, HAN = /[\u3400-\u9fff]/, ODD = /\{\w+\+?\}|\[object|\bundefined\b|\bNaN\b|L is not|=>/;
  U.n = seed * 7919 + 7; U.bad = []; keep = keep.sort((a, b) => b.length - a.length); const clean = (s) => { for (const k of keep) s = s.replaceAll(k, ''); return s; };
  const A = (globalThis.__all = {
    clock: 0, zh: new Set(), odd: new Set(), bad: [], seen: { shops: {}, feats: [], got: {}, ch: 1, plaza: {} }, spent: 0, buys: [],
    say(t) { t = String(t ?? ''); if (ODD.test(t)) A.odd.add(t.trim().slice(0, 80)); if (lang === 'en' && HAN.test(t) && HAN.test(clean(t))) A.zh.add(t.trim().replace(/\s+/g, ' ').slice(0, 60)); },
    /** 走到 f 成立。换场走的是真时间，只等；场景里 secs 秒还不成立 = 卡死 */
    async till(f, what, secs = 90) {
      const t0 = Date.now(); let t = 0, i = 0; for (;;) { const v = f(); if (v) return v; if (G().switching) { if (Date.now() - t0 > 3e5) throw new Error(`换场五分钟没完：${what}`); await nap(4); continue; } G().step(1 / 30); t += 1 / 30; if (i++ % 10 === 9) await nap(); if (t > secs) throw new Error(`卡死：等“${what}”等了 ${secs} 秒，停在 ${G().name} ${G().cur?.phase || G().cur?.mode || ''} 弹窗 ${G().ui.stack.length} ${Q('.modal')?.textContent.slice(0, 60) || ''}`); }
    },
    /** 现在轮到谁：bank 银行里能动了 | road 路上能开了 | pack 配道具页 | chain 不回家页 | ask 别的弹窗 | home 回街那段在演 | free 能逛 | title */
    at() { const g = G(), S = g.cur; if (g.switching) return null; if (Q('.zk-page')) return 'pack'; if (Q('.cj-page')) return 'chain'; if (g.name === 'street') return g.ui.stack.length && S.mode !== 'free' ? 'ask' : S.mode === 'home' ? 'home' : S.mode === 'free' ? 'free' : S.mode === 'title' ? 'title' : null; if (g.ui.stack.length) return 'ask'; if (A.done?.[0] === S.run && A.done[1] === g.name) return null; return g.name === 'heist' && S.phase === 'play' ? 'bank' : g.name === 'escape' && S.van && !S.over && !S.finished ? 'road' : null; },
    async press(sel) { const r = await U.press(sel); if (r !== true) throw new Error('按不了：' + r); },
    err(l) { for (const e of l || []) A.bad.push('司机报错 ' + String(e).slice(0, 400)); },

    // ---------- 一段一段 ----------
    async bank(o, leg) {
      const g = G(), S = g.cur, run = S.run, p = run.plan, B = globalThis.__bots; leg.place = run.place.id; leg.tier = run.night?.tier; for (const k of ['beat', 'treat', 'big', 'act', 'mini']) if (p[k]) leg[k] = p[k]; leg.kit = run.kit.items.join(' '); const mods = S.mods?.list?.map((m) => m.id).filter(Boolean) || []; leg.mods = mods.join(' '); let r;
      if (o.shut === 'bank') { A.err(B.run({ skill, seed: o.seed, max: 12 }).errors); return A.shut(leg); }
      if (o.quit) { A.err(B.run({ skill, seed: o.seed, max: 20, leave: 'never' }).errors); leg.quit = true; if (S.phase === 'play') g.abandon(); }
      else if (o.bust && !p.act && !p.mini) { A.err(B.run({ skill, seed: o.seed, max: 8, leave: 'never' }).errors); leg.bust = true; if (S.phase === 'play') S.busted(); }
      else if (S.api.coach) { // 第一单照着手指走，学会了自己开车门
        r = B.run({ skill, only: ['coach'], leave: 'never', max: 200, until: (S) => S.api.coach.step === 6 }); A.err(r.errors); const D = S.grid.van.door, body = new B.Body(S, { skill, seed: 1 }); for (let i = 0; i < 900 && S.phase === 'play'; i++) { const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; body.t += 1 / 30; if (body.go(b, D.x - .2, D.z, { near: .6 })) b.action = true; g.input.bot = b; g.step(1 / 30); } g.input.bot = null;
      } else {
        const only = p.act === 1 ? ['zero1'] : p.act === 2 || p.mini === 'mini3' ? ['zero2'] : p.mini === 'mini2' ? ['casing'] : p.big ? ['big', 'fakecat'] : undefined; r = B.run({ skill, seed: o.seed, only, leave: p.act || p.mini ? 'never' : 'auto', max: 300 }); A.err(r.errors); leg.stuck = r.stuck || undefined;
        if (!r.ended) { A.bad.push(`${leg.place} 五分钟没收工`); if (S.phase === 'play') g.abandon(); }
        A.done = [run, g.name]; if (g.name === 'heist' && !g.switching && (r.ended || S.phase === 'done')) g.finishHeist(run); // 司机把收场拦下了，这里接着走游戏自己的路
      }
      A.done = [run, g.name]; leg.cargo = run.cargo.length; leg.secs = Math.round(run.used || 0); leg.big1 = run.bigHome || undefined; leg.caught = !!run.busted && !leg.bust || undefined; await A.till(() => A.at() || g.name !== 'heist', '离开' + leg.place);
    },
    async road(o, leg) {
      const g = G(), E = g.cur, run = E.run, B = globalThis.__bots, act3 = run.plan.act === 3; leg.place ||= run.place.id; if (run.plan.act) leg.act = run.plan.act; if (run.plan.mini) leg.mini = run.plan.mini;
      if (o.shut === 'road') { A.err(B.run({ skill, seed: o.seed, max: 10 }).errors); return A.shut(leg); }
      if (act3 && o.wreck && !A.wrecked) { A.wrecked = true; leg.wreck = true; A.err(B.run({ skill, seed: o.seed, max: 6 }).errors); E.van.inv = 0; E.van.hp = 1; E.crash({ dmg: 99, loss: 0, shake: 0, at: [E.van.s, E.van.x, 1], side: 0, what: 'rail' }); }
      const r = B.run({ skill, road: o.road || skill, seed: o.seed, max: 300 }); A.err(r.errors); if (!r.ended) A.bad.push(`${leg.place} 那条路五分钟没开完`); A.done = [run, g.name]; leg.road = Math.round(run.roadSecs || E.t); leg.esc = !!run.escaped; if (g.name === 'escape' && !g.switching) { if (r.ended) g.finishEscape(run); else g.abandon(); }
      await A.till(() => A.at() || g.name !== 'escape', '路开完');
    },
    /** 零号金库每幕前配道具：能带的都带上，走 */
    async pack(leg) { leg.pack = [...document.querySelectorAll('.zk-gate')].map((b) => b.dataset.way).join(' ') || '没有关口'; A.scan(); await A.press('.zk-page [data-focus=go]'); await A.till(() => !Q('.zk-page') && !G().switching && A.at(), '配完道具出发'); },
    /** 不回家：三次应一次，交工或有大活时听回街建议。每一步都是页面上的钮 */
    async chain(leg) {
      const step = Q('.modal.cj-page').dataset.step, was = Q('.cj'); A.scan(); if (step === 'ask') { const go = (A.asked = (A.asked || 0) + 1) % 3 === 1 && !Q('.cj [data-recommend=home]'); leg.chain = go ? '再来一家' : '回家'; await A.press(`.cj [data-focus=${go ? 'more' : 'home'}]`); }
      else if (step === 'pick') await A.press('.p3-card'); else if (step === 'cards') await A.press('.cj [data-focus=go0]'); else { leg.chain = step; await A.press('.cj [data-focus=home]'); } void was; await A.till(() => { const m = Q('.modal.cj-page'); return m ? m.dataset.step !== step : A.at(); }, '不回家那页往下走');
    },
    async ask(leg) { const m = [...document.querySelectorAll('.modal')].at(-1), t = m?.querySelector('h2')?.textContent || '?', b = m && [...m.querySelectorAll('.modal-btns .btn')]; if (b && !b.length) b.push(...m.querySelectorAll('.btn')); (leg.asks ||= []).push(t); A.scan(); if (!b?.length) throw new Error('这个弹窗没有按钮：' + t); const n = G().ui.stack.length; await A.press(b[0]); await A.till(() => G().switching || G().ui.stack.length < n || G().name === 'street', '关掉弹窗 ' + t, 20); await A.till(() => A.at(), '弹窗关了以后', 90); },
    /** 关网页再打开：真浏览器里由外面刷新；模拟页面照开机那几步来一遍 */
    async shut(leg) {
      const g = G(); leg.shut = g.name; g.input.bot = null; if (!sim) return 'reload'; g.ui.closeAll(); g.state.away = false; g.state.load(); g.back = g.state.resumeOut(); await g.go('street', { mode: 'title' }); await A.till(() => A.at() === 'title', '重开停在标题'); return null;
    },
    /** 从现在一直走到能在街上逛。→ { legs:[每一段], reload:要外面刷新网页 } */
    async trip(o) {
      const legs = []; let leg = {}; legs.push(leg); A.done = null; const runs0 = G().state.d.stat.runs; for (let k = 0; k < 60; k++) {
        const w = await A.till(() => A.at(), '下一步'); if (w === 'free') { const S = G().cur; await A.till(() => !S.after, '章节横幅收起来', 10); await U.cards(A.bad); /* 横幅收了才弹送道具的大卡：先看完再去别处 */ break; } if (w === 'title') { await A.press('[data-start]'); await A.till(() => A.at() && A.at() !== 'title', '按开始'); continue; }
        if (w === 'bank') { if (leg.place || leg.pack && legs.length > 1) { leg = {}; legs.push(leg); } if ((await A.bank(o, leg)) === 'reload') return { legs, reload: true }; o = { ...o, seed: o.seed + 1, bust: false, quit: false }; if (o.shut === 'bank') o.shut = null; }
        else if (w === 'road') { if (leg.road !== undefined && !leg.asks || leg.act && leg.act !== G().cur.run.plan.act) { leg = {}; legs.push(leg); } if ((await A.road(o, leg)) === 'reload') return { legs, reload: true }; o = { ...o, seed: o.seed + 1 }; if (o.shut === 'road') o.shut = null; }
        else if (w === 'home') await A.home(leg); else await A[w](leg);
      }
      return { legs, runs: G().state.d.stat.runs - runs0 };
    },
    async home(leg) {
      const S = G().cur; await U.run(.3); if (/^home:/.test(S.runner?.id || '') || G().state.d.story.finale.act === 4 && !G().state.d.story.ended) { const r = await globalThis.__home.play({ way: 'push', max: 300 }); leg.homecoming = r.secs; leg.segs = r.segs; for (const b of r.bad) A.bad.push('回家那段：' + b); return; }
      const r = await U.home({ max: 150 }); leg.show = r.shows.join(' '); leg.total = r.total; leg.cards = r.cards; for (const b of r.bad) A.bad.push('回街：' + b); if (r.mode === 'home') throw new Error('回街没演完 ' + JSON.stringify(r).slice(0, 300));
    },

    // ---------- 街上 ----------
    async spend() {
      const g = G(), d = () => g.state.d, was = d().cash, buy = U.buy; U.bad = []; U.buy = async function (it) { const a = d().cash, r = await buy.call(U, it), paid = a - d().cash, want = it.kind === 'tal' ? 0 : it.cost; if (r === true && paid !== want) A.bad.push(`${it.key} 写着 ${want}，付了 ${paid}`); if (r === true && it.kind !== 'gear' && it.kind !== 'tal') { if (A.buys.includes(it.key + '>' + (d().street.build.find((b) => b.id === it.id)?.to ?? 1))) A.bad.push('重复付钱 ' + it.key); A.buys.push(it.key + '>' + (d().street.build.find((b) => b.id === it.id)?.to ?? 1)); } return r; };
      const got = await U.shop({ policy, max: 14 }); got.push(...(await U.points())); U.buy = buy; for (const b of U.bad) A.bad.push('买东西：' + b); const kit = await U.pockets(); A.spent = was - d().cash; A.scan(); return { got, kit: typeof kit === 'string' ? kit : kit.items.join(' '), spent: A.spent };
    },
    /** 挑卡：第二章照行动页走；有换地方的推荐就先换，其余按大活 → 小活 → 零号金库 → 没去成过的特殊地点 → 头一张（新银行）；前三章去成过的特殊地点每三单去一回，后期留着换口味。→ 今晚有哪几张、挑了哪张 */
    async go() {
      const g = G(), d = g.state.d; await U.tab('job'); await U.run(.2); A.scan(); const C = d.night.cards || [], f = (k) => C.findIndex(k), i = d.story.ch === 2 || (d.story.ch >= 3 && (await import('/src/game/night.js')).detour(d, C)) ? 0 : Math.max(0, [f((c) => c.kind === 'big'), f((c) => c.kind === 'mini'), f((c) => c.kind === 'zero'), f((c) => c.kind === 'special' && !d.special.done[c.place]), d.stat.runs % 3 || d.story.ch >= 4 ? -1 : f((c) => c.kind === 'special'), 0].find((x) => x >= 0)), S = g.cur;
      const cards = C.map((c) => [c.place, c.kind, c.tier, c.bounty || c.script?.mini || ''].filter(Boolean).join(':')); if (C.length > 1 && S.pick !== i) { await U.press(`.strip [data-card="${i}"]`); if (S.pick !== i) await U.press(`[data-focus="bank-${C[i].place}"]`); await U.run(.2); if (S.pick !== i) await U.press(`[data-focus="card${i}"]`); await U.run(.2); if (S.pick !== i) A.bad.push(`选不中第 ${i + 1} 张卡 ${cards[i]}`); }
      await A.press('.panel .go-btn'); await A.till(() => g.name !== 'street' || Q('.zk-page') || g.switching, '出发', 30); await A.till(() => !g.switching && A.at(), '进场'); return { cards, pick: cards[S.pick ?? i] };
    },
    async open() { if (G().cur.mode !== 'title') await G().go('street', { mode: 'title' }); await A.till(() => A.at() === 'title', '标题'); await U.run(.3); A.scan(); const r = await U.title({ watch: false }); if (r.bad) throw new Error('标题：' + r.bad); await A.till(() => A.at(), '第一单进门'); },

    // ---------- 查规矩 ----------
    /** 界面上、贴图里还有没有中文，有没有没换掉的键 */
    scan() { const w = document.createTreeWalker(document.getElementById('ui'), 5); while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) A.say(n.data); else for (const k of ['aria-label', 'title', 'placeholder']) { const v = n.getAttribute(k); if (v) A.say(v); } } for (const t of globalThis.__zhDraw || []) if (lang === 'en' && HAN.test(clean(t))) A.zh.add('贴图 ' + t.slice(0, 40)); globalThis.__zhDraw?.clear(); },
    async check() {
      const d = G().state.d, { parse } = await import('/src/game/save.js'), { feats, earned } = await import('/src/game/feats.js'), { sites } = await import('/src/game/progress.js'), out = A.bad.splice(0), b = A.seen, no = (m) => out.push(m);
      if (!(d.cash >= 0) || !Number.isFinite(d.cash)) no('钱不对 ' + d.cash); const same = (a, b, at) => { if (Object.is(a, b) || (a == null && b == null)) return; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) { no(`存档读回来变了 ${at}：${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`); return; } for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) same(a[k], b[k], at + '.' + k); }; same(JSON.parse(JSON.stringify(d)), parse(JSON.parse(JSON.stringify(d))), 'd');
      for (const [k, v] of Object.entries(b.shops)) if (!(d.street.shops[k] >= v)) no(`${k} 掉级了 ${v} → ${d.street.shops[k]}`); for (const k in b.got) if (d.story.got[k] !== b.got[k]) no(`${k} 又拿了一次`); if (d.story.ch < b.ch || d.story.ch > b.ch + 1) no(`章节跳了 ${b.ch} → ${d.story.ch}`); const f = feats(d), e = earned(d); for (const k of b.feats) if (!f.includes(k)) no('成就没了 ' + k);
      const unk = [...(G().audio._unk || [])]; if (unk.length) no('不认识的音效 ' + unk.join(' ')); A.scan(); for (const t of A.zh) no('英文里有中文：' + t); for (const t of A.odd) no('字没换好：' + t); A.zh.clear(); A.odd.clear(); A.seen = { shops: { ...d.street.shops }, got: { ...d.story.got }, ch: d.story.ch, feats: f };
      const m = G().engine.renderer.info.memory; return { bad: [...new Set(out)], ch: d.story.ch, cash: d.cash, sites: sites(d), feats: e.length ? e : f, got: Object.keys(d.story.got), runs: d.stat.runs, wins: d.stat.wins, clock: Math.round(A.clock), geo: m.geometries, tex: m.textures, ended: d.story.ended, act: d.story.finale.act, minis: d.story.finale.minis.length, home: Object.keys(d.relics.home).filter((k) => d.relics.home[k]).length, special: Object.keys(d.special.done), step: A.steps };
    },
  });
  const step = G().step.bind(G()); G().step = (dt) => { A.clock += dt; return step(dt); };
  for (const k of ['toast', 'banner', 'float']) { const o = G().ui[k].bind(G().ui); G().ui[k] = (...x) => { for (const t of x) if (typeof t === 'string') A.say(t); return o(...x); }; }
  new MutationObserver((l) => { for (const x of l) { if (x.type === 'characterData') A.say(x.target.data); for (const n of x.addedNodes || []) A.say(n.nodeType === 3 ? n.data : n.nodeType === 1 && !/^(STYLE|SCRIPT)$/.test(n.tagName) ? n.textContent : ''); } }).observe(document.getElementById('ui'), { subtree: true, childList: true, characterData: true });
  if (sim) { // 模拟页面没有排版：按钮直接点，只查它是不是藏着、灰着
    const live = (sel) => { const e = typeof sel === 'string' ? Q(sel) : sel; if (!e) return '没有这个按钮 ' + sel; for (let p = e; p && p !== document; p = p.parentNode) if (p.hidden) return '看不见 ' + sel; return e.disabled ? '按不动 ' + sel : e; }, ev = (t, up) => new PointerEvent(t, { bubbles: true, cancelable: true, clientX: 500, clientY: 200, button: 0, buttons: up ? 0 : 1, pointerId: 1, isPrimary: true, pointerType: 'mouse' });
    U.press = async (sel, secs = .07, til = null) => { const e = live(sel); if (typeof e === 'string') return e; e.dispatchEvent(ev('pointerdown')); await U.run(secs, til); e.dispatchEvent(ev('pointerup', true)); if (e.isConnected) e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); await U.run(.07); return true; };
    U.poke = async (secs = .05) => { const c = G().engine.canvas; c.dispatchEvent(ev('pointerdown')); await U.run(secs); c.dispatchEvent(ev('pointerup', true)); await U.run(.05); };
  }
  return true;
};

// ---------------------------------------------------------------- 整局
/** 全程走完以后要成立的：[规矩, 怎么查(行, 选项) → 真 | 说哪里不对] */
export const RULES = [
  ['八十单以内到结局', (R, o) => { const i = R.findIndex((r) => r.ended); return i < 0 ? '没到结局' : i + 1 <= 80 || `第 ${i + 1} 单才到`; }],
  ['七章按次序过', (R) => { let ch = 1; for (const r of R) { if (r.ch < ch || r.ch > ch + 1) return `第 ${r.n} 单 ${ch} → ${r.ch}`; ch = r.ch; } return ch === 8 || `停在第 ${ch} 章`; }],
  ['六件都拿回来了，一件一次', (R) => { const g = R.at(-1).got; return g.length === 6 || '拿到 ' + g.join(' '); }],
  ['结局时街上修好 25 处以上', (R) => { const r = R.find((x) => x.ended) || R.at(-1); return r.sites >= 25 || `${r.sites} 处`; }],
  ['成就记上了，只多不少', (R) => { const l = R.at(-1).feats; return ['first', 'coin', 'gulp', 'home'].every((x) => l.includes(x)) || l.join(' '); }],
  // 平时不画画面，上显卡的只有每单头版那张照片和几处演出：每种头一回见要占一块，全见过一遍大约两百多块，以后不该再涨。所以比的是后半程有没有还在往上走（每单漏一块，四十单就多四十块）。要一口气打（--secs 给大）才看得准，分段会从头数
  ['几何、贴图没越攒越多', (R) => { const top = (l, k) => Math.max(0, ...l.map((r) => r[k] || 0)), h = R.length >> 1, a = R.slice(0, h), b = R.slice(h), g = top(R, 'geo'), t = top(R, 'tex'), up = R.length >= 40 ? top(b, 'geo') - top(a, 'geo') : 0; return g <= 320 && t <= 90 && up <= 40 || `最多到过 几何 ${g} 贴图 ${t}，后半程比前半程多 ${up}`; }],
];
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const line = (r) => `第 ${r.n} 单  第 ${r.ch} 章  ${r.legs.map((l) => [l.place, l.big && '大活 ' + l.big + (l.big1 ? ' 带回来了' : ''), l.beat, l.mini, l.act && `第 ${l.act} 幕`, l.cargo && `搬 ${l.cargo} 样 ${l.secs} 秒`, l.road !== undefined && `路 ${l.road} 秒${l.esc ? '' : ' 没逃掉'}`, l.bust && '故意被抓', l.caught && '被抓了', l.quit && '故意退出', l.shut && `在${{ heist: '银行里', escape: '路上', street: '街上' }[l.shut] || l.shut}关了网页`, l.wreck && '故意撞毁', l.pack && `配道具（${l.pack}）`, l.chain, l.asks && '弹窗 ' + l.asks.join('、'), l.homecoming && `回家 ${l.homecoming} 秒`, l.show && '演 ' + l.show].filter(Boolean).join('，')).join(' ／ ')}  收 ${r.income}  花 ${r.spent}（${r.buy.join(' ') || '没买'}）  剩 ${r.cash}  街 ${r.sites} 处  ${mmss(r.clock)}${r.geo ? `  几何 ${r.geo} 贴图 ${r.tex}` : ''}`;

async function open(a, sim) {
  const v = SCREENS[a.view] || { w: 1280, h: 800 }, lang = a.lang || 'zh', o = { params: `debug&fresh&q=${a.q || 'low'}&noloop${a.web && !a.norender ? '' : '&norender'}`, w: v.w, h: v.h, scale: v.scale || 1, touch: !!v.touch, lang, pad: a.ui ? 'deck' : null, init: `(${HOOK})()` };
  const g = await (sim ? (await import(pathToFileURL(sim).href)).launch(o) : launch(o)); g.lang = lang; g.sim = !!sim; g.ev = (f, x) => g.page.evaluate(({ f, x }) => (0, eval)(`(${f})`)(x), { f: String(f), x });
  g.up = async () => { await loadBots(g.page, BOTS.filter((n) => existsSync(join(ROOT, 'tools/bots', n + '.js')))); await g.ev(() => import('/src/data/ready.js').then(({ SOON }) => { SOON.clear(); })); await g.ev(PAGE, { keep: kept(), sim: g.sim, seed: +a.seed || 1, policy: a.policy || 'plain', skill: a.skill || 'normal', lang }); };
  g.again = async () => { const u = new URL(g.page.url()); for (const k of ['fresh', 'mode']) u.searchParams.delete(k); await g.page.goto(String(u)); await g.page.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching, null, { timeout: 90000 }); await g.up(); };
  await g.up(); return g;
}
/** 模拟页面在哪：--sim=文件，或者 tools/sim/page.mjs。没有就用真浏览器 */
const simOf = (a) => (a.web || a.ui ? null : [a.sim, process.env.BOT_SIM, join(ROOT, 'tools/sim/page.mjs')].filter((f) => typeof f === 'string').map((f) => resolve(f)).find((f) => existsSync(f)) || null);

export async function whole(a, log = console.log) {
  const T0 = Date.now(), dir = resolve(ROOT, a.dir || `.shots/bot-all/${a.lang || 'zh'}-${a.policy || 'plain'}-${a.seed || 1}`), ST = join(dir, 'state.json'); mkdirSync(dir, { recursive: true });
  const st = !a.fresh && existsSync(ST) ? JSON.parse(readFileSync(ST, 'utf8')) : { n: 0, save: a.from ? readFileSync(a.from, 'utf8') : null, rows: [], out: false, clock: 0, bad: [], seen: null, wrecked: false }, max = +a.jobs || 80, more = a.more === undefined ? 2 : +a.more, to = a.to || 'end', seed = +a.seed || 1;
  if (st.done) { log('上回已经打完了，--fresh 重来'); return st; } const g = await open(a, simOf(a)), say = (s) => { log(s); appendFileSync(join(dir, 'log.txt'), s + '\n'); }, enough = () => a.secs && Date.now() - T0 > +a.secs * 1000;
  try {
    await g.ev(async ({ save, seed, clock, seen, wrecked }) => { const V = __vr, { fresh } = await import('/src/game/fresh.js'); if (save) { V.state.load(save); V.state.save(); } else V.state._swap(fresh(seed)); await V.go('street', { mode: save ? 'free' : 'title' }); __all.clock = clock; __all.wrecked = wrecked; if (seen) __all.seen = seen; }, { save: st.save, seed, clock: st.clock, seen: st.seen, wrecked: st.wrecked }); if (st.save) await g.ev(() => __all.till(() => __all.at() === 'free' || __all.at() === 'home', '接着打'));
    while (!enough() && st.n < max) {
      const n = st.n + 1, cash0 = await g.ev(() => __vr.state.d.cash), row = { n, cash0 }; let pick = null, r; const shut = !a.calm && n % 7 === 0 ? ['bank', 'road', 'street'][(n / 7 - 1) % 3] : null;
      try {
        if (!st.n && !st.save) await g.ev(() => __all.open()); else pick = await g.ev(() => __all.go());
        const o = { seed: seed * 1009 + n * 13, bust: !a.calm && n === 6, quit: !a.calm && n === 12, shut, wreck: !a.calm, road: a.road }; r = await g.ev((o) => __all.trip(o), o); if (r.reload) { await g.again(); const legs = r.legs; r = await g.ev((o) => __all.trip({ ...o, shut: null }), o); r.legs = [...legs, ...r.legs]; }
        const cash1 = await g.ev(() => __vr.state.d.cash), s = await g.ev(() => __all.spend()); if (shut === 'street') { const leg = await g.ev(async () => { const l = {}; const w = await __all.shut(l); return { l, w }; }); if (leg.w) await g.again(); r.legs.push({ shut: 'street' }); await g.ev(() => __all.trip({ seed: 1 })); }
        const c = await g.ev(() => __all.check()); Object.assign(row, { ...c, legs: r.legs.filter((l) => Object.keys(l).length), pick, income: cash1 - cash0, spent: s.spent, buy: s.got, kit: s.kit });
      } catch (e) { const c = await g.ev(() => __all.check()).catch(() => ({ bad: [] })); say(`!! 第 ${n} 单断了：${String(e.message || e).split('\n').slice(0, 3).join(' ')} ${JSON.stringify({ pick, legs: r?.legs, bad: c.bad }).slice(0, 900)}`); st.bad.push(`第 ${n} 单断了 ${String(e.message || e).split('\n')[0].slice(0, 200)}`); if (a.shots) await g.shot(join(resolve(ROOT, a.shots), `stop-${n}.jpg`)); break; }
      const err = [...new Set(g.errors.splice(0))].map((x) => '页面报错 ' + x.slice(0, 400)); row.bad.push(...err); st.n = n; st.clock = row.clock; say(line(row) + (pick && a.v ? `\n     今晚 [${pick.cards.join('　')}] 口袋 ${row.kit}` : '')); for (const b of row.bad) { say('     没守住：' + b); st.bad.push(`第 ${n} 单 ${b}`); }
      if (n === 1 || row.ended && !st.rows.at(-1)?.ended || row.ch !== (st.rows.at(-1)?.ch ?? 1)) say(`     ── ${row.ended ? '金猫回家了' : `第 ${row.ch} 章`}，累计 ${mmss(row.clock)}，成就 ${row.feats.length} 个：${row.feats.join(' ')}`);
      st.rows.push(row); const k = await g.ev(() => ({ save: JSON.stringify(__vr.state.d), seen: __all.seen, wrecked: !!__all.wrecked })); Object.assign(st, k); if (a.save !== 'no') writeFileSync(join(dir, `save-${n}.json`), k.save); writeFileSync(ST, JSON.stringify(st)); if (a.shots && !g.sim) await g.shot(join(resolve(ROOT, a.shots), `${String(n).padStart(2, '0')}.jpg`));
      const i = st.rows.findIndex((x) => x.ended); if (to === 'end' ? i >= 0 && st.n - 1 - i >= more : row.ch >= +to) { st.done = true; break; }
    }
  } finally { await g.close(); }
  st.broke = st.bad.some((x) => /断了/.test(x)); if (st.n >= max) st.done = true; writeFileSync(ST, JSON.stringify({ ...st, bad: st.bad.filter((x) => !/断了/.test(x)) })); return st;
}
/** 时间线：每章从第几单到第几单、打了几分钟、第一次见到什么 */
export function story(st, log = console.log) {
  const R = st.rows; if (!R.length) return; log('\n时间线'); let ch = 0, from = 0, t0 = 0; R.forEach((r, i) => { const now = i ? R[i - 1].ch : 1; if (now === ch) return; if (ch) log(`  第 ${ch} 章  第 ${from + 1}–${i} 单  ${mmss(R[i - 1].clock - t0)}  街 ${R[i - 1].sites} 处`); if (ch) t0 = R[i - 1].clock; ch = now; from = i; }); log(`  ${ch === 8 ? '结局以后' : `第 ${ch} 章`}  第 ${from + 1}–${R.length} 单  ${mmss(R.at(-1).clock - t0)}  街 ${R.at(-1).sites} 处`);
  const at = (f) => { const r = R.find(f); return r ? `第 ${r.n} 单` : '没有'; }; for (const [k, f] of [['拿回第一件', (r) => r.got.length], ['头一次特殊地点', (r) => r.special.length], ['头一回不回家', (r) => r.legs.some((l) => l.chain === '再来一家')], ['小活做完', (r) => r.minis === 3], ['零号金库第一幕过', (r) => r.act >= 2], ['第二幕过', (r) => r.act >= 3], ['金猫回家', (r) => r.ended]]) log(`  ${k}  ${at(f)}`);
  const L = R.flatMap((r) => r.legs), won = R.at(-1); log(`  一共 ${R.length} 单，得手 ${won.wins}/${won.runs}，没逃掉 ${L.filter((l) => l.esc === false && !l.wreck).length} 次，老物件 ${won.home} 件，剩 ${won.cash}，成就 ${won.feats.length} 个，游戏时间 ${mmss(won.clock)}`);
}
// ---------------------------------------------------------------- 只用手柄
/** 装进页面：一步步按十字键去每一个能停的地方，再按 B 退出去。只认焦点框停在哪，不看别的 */
const PADS = async ({ most, modal }) => {
  const F = (await import('/src/core/focus.js')).focus, U = globalThis.__street, V = globalThis.__vr, nm = (n) => (n.rect ? '◇' + (n.label || n.id) : (n.getAttribute('aria-label') || n.textContent || n.className || '').trim().replace(/\s+/g, ' ').slice(0, 20)); U.how = 'pad'; await U.run(.3);
  if (!F.top()) return { n: 0, bad: ['没有能停的地方'] }; if (!F.cur()) await U.tick('down'); const L = F.list(), go = L.length <= most ? L : L.filter((_, i) => i % Math.ceil(L.length / most) === 0 || i === L.length - 1), bad = []; let steps = 0;
  for (const n of go) { if (!n.rect && !n.isConnected) continue; U.keysMax = 0; if (await U.walk(n)) steps = Math.max(steps, U.keysMax); else if (n.rect || n.isConnected) bad.push('走不到 ' + nm(n)); if (bad.length > 4) break; }
  if (modal) { const n0 = V.ui.stack.length; for (let i = 0; i < 6 && V.ui.stack.length >= n0; i++) await U.back(); if (V.ui.stack.length >= n0) bad.push('按 B 退不出去'); } return { n: L.length, went: go.length, steps, bad };
};
/** 标题 → 第一单 → 小票 → 七页 → 花钱、配口袋 → 出发 → 暂停框，再把登记过的每一页走一遍。全程只有十字键、A、B、菜单键；搬东西那一段用推杆的司机代劳 */
export async function pads(a, log = console.log) {
  const g = await open({ ...a, ui: true, norender: !a.shots }, null), out = [], ok = (v, m, more = '') => { out.push([!!v, m]); log(`${v ? '过' : '没过'}  ${m}${v || !more ? '' : '  ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 500)}`); return !!v; }, T0 = Date.now(), over = () => a.secs && Date.now() - T0 > +a.secs * 1000;
  const shot = async (n) => { if (a.shots) await g.shot(join(resolve(ROOT, a.shots), `pad-${n}-${g.lang}.jpg`)); }, all = await registry('pages', a.only || ''), list = all.filter((p) => p.kind !== 'hud'); let from = +a.skip || 0;
  try {
    if (!a.only && !from) {
      const t = await g.ev(async () => { __street.how = 'pad'; const { fresh } = await import('/src/game/fresh.js'); __vr.state._swap(fresh(1)); await __vr.go('street', { mode: 'title' }); await __all.open(); return { at: __all.at(), pad: __vr.input.device || __vr.input.kind || null }; }); ok(t.at === 'bank', '标题按 A 进第一单', t);
      const p = await g.ev(async () => { const U = __street, V = __vr; __pad.set('MENU', 1); await U.run(.1); __pad.set('MENU', 0); const up = () => V.paused && !!document.querySelector('.modal'); for (let i = 0; i < 100 && !up(); i++) { await U.run(.03); await new Promise((r) => setTimeout(r, 50)); } return { open: up(), paused: V.paused, live: V.input.live, name: V.name }; }); ok(p.open, '菜单键开暂停框', p); await shot('pause'); if (p.open) { const q = await g.ev(PADS, { most: 12, modal: true }); ok(!q.bad.length && !(await g.ev(() => __vr.paused)), `暂停框 ${q.n} 个钮都走得到，B 退出接着玩`, q); }
      const r = await g.ev((o) => __all.trip(o), { seed: 1 }); ok(r.legs[0]?.show, `第一单打完，小票、点灯、抛一袋都用手柄按完：${r.legs[0]?.show}`, r); await shot('street');
      for (const k of ['job', 'gear', 'van', 'skill', 'kit', 'street', 'trophy']) { const q = await g.ev((k) => __street.tab(k), k); const w = q === true && await g.ev(PADS, { most: 14, modal: false }); ok(w && !w.bad.length, `${k} 页：${w?.n} 个，最远按 ${w?.steps} 下`, w || q); }
      const s = await g.ev(() => __all.spend()), c = await g.ev(() => __all.check()); ok(s.got.length && !c.bad.length, `买了 ${s.got.join(' ')}，口袋 ${s.kit}`, c.bad); const d = await g.ev(() => __all.go()); ok(d.pick, '挑卡、出发：' + d.pick); ok((await g.ev(() => __all.at())) === 'bank', '第二单进了门');
    }
    for (; from < list.length && !over(); from++) { const p = list[from]; let r; try { await openPage(g.page, p); r = await g.ev(PADS, { most: +a.most || 10, modal: p.kind === 'modal' }); } catch (e) { r = { bad: ['打不开 ' + e.message.split('\n')[0].slice(0, 200)] }; } ok(!r.bad.length, `${p.id}：${r.n} 个，走了 ${r.went} 个，最远 ${r.steps} 下`, r.bad); if (r.bad.length) await shot(p.id); }
    const err = [...new Set(g.errors)]; ok(!err.length, '页面没报错', err.slice(0, 4));
  } finally { await g.close(); }
  if (from < list.length) log(`到点了，下回加 --skip=${from}`); return out.filter((x) => !x[0]).length;
}
if (isMain(import.meta.url)) {
  const a = cli(); let bad = 0; if (a.ui) { bad = await pads(a); console.log(bad ? `\n没过 ${bad} 处` : '\n全过'); process.exit(bad ? 1 : 0); }
  const st = await whole(a); if (!st.done) { console.log(`\n先停在第 ${st.n} 单${st.broke ? '（断了）' : '，同一个 --dir 再跑一次接着打'}`); process.exit(st.broke ? 1 : 3); }
  story(st); console.log('\n规矩'); for (const [name, f] of RULES) { const r = f(st.rows, a); if (r !== true) bad++; console.log(`${r === true ? '过' : '没过'}  ${name}${r === true ? '' : '：' + r}`); }
  const own = [...new Set(st.bad)]; console.log(`${own.length ? '没过' : '过'}  每单都查的（钱、存档读回来、章节、成就、音效、漏翻、报错）${own.length ? `：${own.length} 处\n    ` + own.slice(0, 30).join('\n    ') : ''}`); process.exit(bad || own.length ? 1 : 0);
}
